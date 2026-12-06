import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_WEIGHTS,
  WEIGHT_PRESETS,
  calculateTop20,
  comparePlayers,
  round2,
} from '../../shared/scoring';
import type { CalculationResponse, PlayerRecord } from '../../shared/types';
import { createApp } from '../src/app';
import { DEFAULT_SNAPSHOT_PATH, PlayerDataStore } from '../src/dataStore';
import {
  detectFormat,
  mergePlayers,
  parseCsvPlayers,
  parseHltvStatsHtml,
  parseJsonPlayers,
} from '../src/hltvParser';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function makePlayer(
  idx: number,
  overrides: Omit<Partial<PlayerRecord>, 'stats'> & {
    stats?: Partial<PlayerRecord['stats']>;
  } = {},
): PlayerRecord {
  const baseRating = Number((1.36 - idx * 0.012).toFixed(2));
  const id = overrides.id ?? `player-${idx + 1}`;
  const nickname = overrides.nickname ?? `Star${idx + 1}`;

  return {
    id,
    nickname,
    realName: overrides.realName ?? `Player ${idx + 1}`,
    countryCode: overrides.countryCode ?? 'EU',
    countryName: overrides.countryName ?? 'Europe',
    age: overrides.age ?? 21,
    team: overrides.team ?? `Team ${idx + 1}`,
    teamTag: overrides.teamTag ?? `T${idx + 1}`,
    teamColor: overrides.teamColor ?? '#38bdf8',
    role: overrides.role ?? 'Rifler',
    photoUrl: overrides.photoUrl,
    hltvProfileUrl: overrides.hltvProfileUrl,
    stats: {
      rating21: baseRating,
      dpr: Number((0.57 + idx * 0.005).toFixed(2)),
      kast: Number((77.5 - idx * 0.35).toFixed(1)),
      impact: Number((1.44 - idx * 0.015).toFixed(2)),
      adr: Number((92.0 - idx * 0.85).toFixed(1)),
      kpr: Number((0.88 - idx * 0.009).toFixed(2)),
      kdRatio: Number((1.45 - idx * 0.015).toFixed(2)),
      headshotPct: 51.0,
      mapsPlayed: 110 - idx,
      bigEventMaps: Math.max(35, 95 - idx * 2),
      bigEventRating: Number((baseRating - 0.01).toFixed(2)),
      majorRating: Number((baseRating - 0.015).toFixed(2)),
      arenaPlayoffRating: Number((baseRating - 0.02).toFixed(2)),
      vsTop5Rating: Number((baseRating - 0.04).toFixed(2)),
      vsTop10Rating: Number((baseRating - 0.025).toFixed(2)),
      vsTop20Rating: Number((baseRating - 0.01).toFixed(2)),
      mapsAbove100Pct: Number((84 - idx * 1.1).toFixed(1)),
      mapsAbove115Pct: Number((68 - idx * 1.4).toFixed(1)),
      openingKillRating: Number((1.28 - idx * 0.012).toFixed(2)),
      clutchesWon: Math.max(12, 48 - idx),
      ...(overrides.stats ?? {}),
    },
    mvps:
      overrides.mvps ??
      (idx === 0
        ? [
            { event: 'Major Championship', tier: 'major', rating: 1.41 },
            { event: 'IEM Katowice', tier: 'super_elite', rating: 1.38 },
          ]
        : idx === 1
          ? [{ event: 'IEM Cologne', tier: 'super_elite', rating: 1.34 }]
          : idx < 5
            ? [{ event: 'BLAST Premier Final', tier: 'elite', rating: 1.25 }]
            : []),
    evps:
      overrides.evps ??
      (idx < 10
        ? [
            { event: 'Major Championship', tier: 'major', rating: 1.2 },
            { event: 'ESL Pro League', tier: 'big_event', rating: 1.18 },
          ]
        : idx < 18
          ? [{ event: 'IEM Dallas', tier: 'big_event', rating: 1.14 }]
          : []),
    notableEvents: overrides.notableEvents ?? [
      {
        event: 'Major Championship',
        tier: 'major',
        placement: idx < 4 ? '1st' : 'Top 8',
        rating: baseRating,
        maps: 14,
      },
    ],
  };
}

function createFixturePool(): PlayerRecord[] {
  const pool: PlayerRecord[] = [];
  for (let i = 0; i < 25; i++) {
    pool.push(makePlayer(i));
  }
  // Make player #2 a Major/Arena specialist and player #3 a raw firepower monster for weight sensitivity tests
  pool[1] = makePlayer(1, {
    id: 'major-specialist',
    nickname: 'MajorKing',
    stats: {
      rating21: 1.24,
      impact: 1.26,
      adr: 82.0,
      bigEventRating: 1.31,
      majorRating: 1.42,
      arenaPlayoffRating: 1.39,
      vsTop5Rating: 1.28,
      vsTop10Rating: 1.29,
      mapsAbove100Pct: 86.0,
      mapsAbove115Pct: 68.0,
      bigEventMaps: 105,
    },
    mvps: [
      { event: 'Austin Major', tier: 'major', rating: 1.42 },
      { event: 'IEM Cologne', tier: 'super_elite', rating: 1.35 },
    ],
    evps: [{ event: 'IEM Katowice', tier: 'super_elite', rating: 1.26 }],
  });

  pool[2] = makePlayer(2, {
    id: 'firepower-demon',
    nickname: 'AimDemon',
    stats: {
      rating21: 1.38,
      impact: 1.52,
      adr: 98.5,
      kast: 76.0,
      dpr: 0.62,
      bigEventRating: 1.23,
      majorRating: 1.12,
      arenaPlayoffRating: 1.11,
      vsTop5Rating: 1.19,
      vsTop10Rating: 1.22,
      mapsAbove100Pct: 71.0,
      mapsAbove115Pct: 55.0,
      bigEventMaps: 60,
    },
    mvps: [{ event: 'PGL Studio Cup', tier: 'big_event', rating: 1.36 }],
    evps: [],
  });

  return pool;
}

describe('HLTV Top 20 Scoring Engine', () => {
  const fixturePool = createFixturePool();

  it('guarantees exact step-sum === finalScore across all presets and arbitrary weights', () => {
    const weightSets = [
      DEFAULT_WEIGHTS,
      ...WEIGHT_PRESETS.map((p) => p.weights),
      {
        baseRating: 17,
        eventPrestige: 29,
        opposition: 13,
        accolades: 21,
        consistency: 7,
      },
    ];

    for (const weights of weightSets) {
      const result = calculateTop20(fixturePool, weights);
      expect(result.rankedPlayers.length).toBe(25);
      expect(result.top20.length).toBe(20);
      expect(result.bubblePlayers.length).toBe(5);

      const weightPctSum = round2(
        Object.values(result.normalizedWeightPcts).reduce((a, b) => a + b, 0),
      );
      expect(weightPctSum).toBe(100);

      for (const ranked of result.rankedPlayers) {
        expect(ranked.steps).toHaveLength(5);
        const stepSum = round2(
          ranked.steps.reduce((acc, st) => acc + st.contribution, 0),
        );
        expect(stepSum).toBe(ranked.finalScore);
        expect(ranked.finalScore).toBeGreaterThanOrEqual(0);
        expect(ranked.finalScore).toBeLessThanOrEqual(100);

        for (const step of ranked.steps) {
          expect(step.normalizedScore).toBeGreaterThanOrEqual(0);
          expect(step.normalizedScore).toBeLessThanOrEqual(100);
          expect(step.formula.length).toBeGreaterThan(5);
          expect(step.substitutedFormula.length).toBeGreaterThan(5);
        }
      }
    }
  });

  it('orders Top 20 players sanely in descending finalScore order', () => {
    const result = calculateTop20(fixturePool, DEFAULT_WEIGHTS);

    for (let i = 1; i < result.rankedPlayers.length; i++) {
      expect(result.rankedPlayers[i - 1].finalScore).toBeGreaterThanOrEqual(
        result.rankedPlayers[i].finalScore,
      );
      expect(result.rankedPlayers[i].rank).toBe(i + 1);
    }

    // Top player (#1) has substantially higher score than bubble player (#25)
    expect(result.rankedPlayers[0].finalScore).toBeGreaterThan(
      result.rankedPlayers[24].finalScore + 25,
    );
    expect(result.rankedPlayers[0].isTop20).toBe(true);
    expect(result.rankedPlayers[20].isTop20).toBe(false);
  });

  it('produces valid 8-axis formulaRadar and 6-axis gameplayRadar strictly within [0, 100]', () => {
    const result = calculateTop20(fixturePool, DEFAULT_WEIGHTS);

    expect(result.poolStats.top20AverageRadar.formulaRadar).toHaveLength(8);
    expect(result.poolStats.top20AverageRadar.gameplayRadar).toHaveLength(6);

    for (const ranked of result.rankedPlayers) {
      expect(ranked.radar.formulaRadar).toHaveLength(8);
      expect(ranked.radar.gameplayRadar).toHaveLength(6);

      for (const axis of [
        ...ranked.radar.formulaRadar,
        ...ranked.radar.gameplayRadar,
      ]) {
        expect(axis.score).toBeGreaterThanOrEqual(0);
        expect(axis.score).toBeLessThanOrEqual(100);
        expect(axis.poolAvg).toBeGreaterThanOrEqual(0);
        expect(axis.poolAvg).toBeLessThanOrEqual(100);
        expect(axis.percentile).toBeGreaterThanOrEqual(0);
        expect(axis.percentile).toBeLessThanOrEqual(100);
        expect(axis.rank).toBeGreaterThanOrEqual(1);
        expect(axis.rank).toBeLessThanOrEqual(fixturePool.length);
      }
    }
  });

  it('demonstrates clear weight sensitivity and accurate rankDelta tracking', () => {
    const majorPreset = WEIGHT_PRESETS.find((p) => p.id === 'major-arena')!;
    const firepowerPreset = WEIGHT_PRESETS.find((p) => p.id === 'firepower')!;

    const majorResult = calculateTop20(fixturePool, majorPreset.weights);
    const firepowerResult = calculateTop20(fixturePool, firepowerPreset.weights);

    const mkInMajor = majorResult.rankedPlayers.find(
      (r) => r.player.id === 'major-specialist',
    )!;
    const adInMajor = majorResult.rankedPlayers.find(
      (r) => r.player.id === 'firepower-demon',
    )!;
    const mkInFire = firepowerResult.rankedPlayers.find(
      (r) => r.player.id === 'major-specialist',
    )!;
    const adInFire = firepowerResult.rankedPlayers.find(
      (r) => r.player.id === 'firepower-demon',
    )!;

    // Major specialist beats AimDemon under Major-priority, while AimDemon closes the gap or surpasses under Firepower-priority
    expect(mkInMajor.finalScore).toBeGreaterThan(adInMajor.finalScore);
    expect(adInFire.finalScore - mkInFire.finalScore).toBeGreaterThan(
      adInMajor.finalScore - mkInMajor.finalScore,
    );

    for (const r of firepowerResult.rankedPlayers) {
      expect(r.rankDelta).toBe(r.baselineRank - r.rank);
    }
  });

  it('supports What-If overrides and reflects rank gains immediately', () => {
    const base = calculateTop20(fixturePool, DEFAULT_WEIGHTS);
    const target = base.rankedPlayers[14];

    const simulated = calculateTop20(fixturePool, DEFAULT_WEIGHTS, undefined, {
      [target.player.id]: {
        stats: {
          rating21: 1.38,
          majorRating: 1.4,
          arenaPlayoffRating: 1.36,
        },
        addMvps: [{ event: 'Major Sim MVP', tier: 'major', rating: 1.4 }],
      },
    });

    const updated = simulated.rankedPlayers.find(
      (r) => r.player.id === target.player.id,
    )!;

    expect(updated.hasOverride).toBe(true);
    expect(updated.finalScore).toBeGreaterThan(target.finalScore);
    expect(updated.rank).toBeLessThan(target.rank);
    expect(updated.rankDelta).toBe(target.rank - updated.rank);
  });

  it('computes accurate head-to-head comparison via comparePlayers', () => {
    const result = calculateTop20(fixturePool, DEFAULT_WEIGHTS);
    const playerA = result.rankedPlayers[0];
    const playerB = result.rankedPlayers[5];

    const cmp = comparePlayers(playerA, playerB);
    expect(cmp.winner).toBe('A');
    expect(cmp.scoreDiff).toBe(round2(playerA.finalScore - playerB.finalScore));
    expect(cmp.rankDiff).toBe(playerB.rank - playerA.rank);
    expect(cmp.stepDiffs).toHaveLength(5);

    const stepDiffSum = round2(
      cmp.stepDiffs.reduce((sum, d) => sum + d.contributionDiff, 0),
    );
    expect(stepDiffSum).toBe(cmp.scoreDiff);
    expect(cmp.radarDiffs.formula).toHaveLength(8);
    expect(cmp.radarDiffs.gameplay).toHaveLength(6);
    expect(cmp.summaryText).toContain(playerA.player.nickname);
    expect(cmp.summaryText).toContain(playerB.player.nickname);
  });
});

describe('Import & HLTV HTML Parsers', () => {
  const existing = createFixturePool().slice(0, 3);

  it('detects JSON, CSV, and HTML formats accurately', () => {
    expect(detectFormat('[{"nickname":"donk"}]')).toBe('json');
    expect(detectFormat('<table><tr><td>donk</td></tr></table>')).toBe('html');
    expect(detectFormat('nickname,rating21\ndonk,1.35')).toBe('csv');
  });

  it('parses HLTV stats HTML table with cheerio and merges cleanly', () => {
    const sampleHtml = `
      <table class="stats-table player-ratings-table">
        <tbody>
          <tr>
            <td class="playerCol"><a href="/stats/players/21167/donk">donk</a></td>
            <td class="teamCol"><img class="team-logo" title="Spirit" /></td>
            <td class="statsDetail">120</td>
            <td class="statsDetail">2500</td>
            <td class="statsDetail">1.44</td>
            <td class="ratingCol">1.37</td>
          </tr>
        </tbody>
      </table>
    `;
    const parsed = parseHltvStatsHtml(sampleHtml, existing, 'imported');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].nickname).toBe('donk');
    expect(parsed[0].team).toBe('Team Spirit');
    expect(parsed[0].stats.rating21).toBe(1.37);
    expect(parsed[0].stats.mapsPlayed).toBe(120);
    expect(parsed[0].hltvProfileUrl).toBe(
      'https://www.hltv.org/stats/players/21167/donk',
    );
  });

  it('parses CSV and JSON payloads and merges without duplicating players', () => {
    const csv = `nickname,team,rating21,adr,kast\nStar1,Spirit,1.40,95.2,78.5\nNewStar,NAVI,1.21,82.4,73.1`;
    const fromCsv = parseCsvPlayers(csv, existing);
    expect(fromCsv).toHaveLength(2);
    expect(fromCsv[0].stats.rating21).toBe(1.4);

    const merged = mergePlayers(existing, fromCsv, 'merge');
    expect(merged).toHaveLength(4);
    expect(merged.find((p) => p.nickname === 'Star1')?.stats.rating21).toBe(1.4);

    const fromJson = parseJsonPlayers(
      JSON.stringify([{ nickname: 'NewStar', stats: { rating21: 1.25 } }]),
      merged,
    );
    expect(fromJson[0].stats.rating21).toBe(1.25);
  });
});

describe('Snapshot Data Integration (if snapshot exists)', () => {
  it('validates real data/players-snapshot.json when present', () => {
    const snapshotPath = path.resolve(
      __dirname,
      '../../data/players-snapshot.json',
    );
    if (!fs.existsSync(snapshotPath) && !fs.existsSync(DEFAULT_SNAPSHOT_PATH)) {
      return;
    }

    const raw = JSON.parse(fs.readFileSync(snapshotPath, 'utf-8')) as
      | PlayerRecord[]
      | { players: PlayerRecord[] };
    const players = Array.isArray(raw) ? raw : raw.players;

    expect(players.length).toBeGreaterThanOrEqual(20);

    const result = calculateTop20(players, DEFAULT_WEIGHTS);
    expect(result.top20).toHaveLength(20);

    for (const ranked of result.rankedPlayers) {
      const stepSum = round2(
        ranked.steps.reduce((acc, st) => acc + st.contribution, 0),
      );
      expect(stepSum).toBe(ranked.finalScore);
      for (const ax of [
        ...ranked.radar.formulaRadar,
        ...ranked.radar.gameplayRadar,
      ]) {
        expect(ax.score).toBeGreaterThanOrEqual(0);
        expect(ax.score).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('Express REST API Endpoints', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const store = new PlayerDataStore();
    const app = createApp(store);
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('serves GET /api/health and GET /api/players', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; playerCount: number };
    expect(health.ok).toBe(true);
    expect(health.playerCount).toBeGreaterThanOrEqual(20);

    const playersRes = await fetch(`${baseUrl}/api/players`);
    expect(playersRes.status).toBe(200);
    const data = (await playersRes.json()) as { players: PlayerRecord[] };
    expect(data.players.length).toBe(health.playerCount);
  });

  it('computes Top 20 via POST /api/calculate with custom weights', async () => {
    const res = await fetch(`${baseUrl}/api/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        weights: {
          baseRating: 40,
          eventPrestige: 25,
          opposition: 15,
          accolades: 10,
          consistency: 10,
        },
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as CalculationResponse;
    expect(body.top20).toHaveLength(20);
    const first = body.top20[0];
    const sum = round2(first.steps.reduce((acc, st) => acc + st.contribution, 0));
    expect(sum).toBe(first.finalScore);
  });

  it('imports players via POST /api/import and restores via POST /api/players/reset', async () => {
    const impRes = await fetch(`${baseUrl}/api/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        format: 'csv',
        mode: 'merge',
        payload: 'nickname,team,rating21,adr\nTestPro,TestTeam,1.29,88.5',
      }),
    });
    expect(impRes.status).toBe(200);
    const impBody = (await impRes.json()) as {
      ok: boolean;
      importedCount: number;
      formatDetected: string;
      players: PlayerRecord[];
    };
    expect(impBody.ok).toBe(true);
    expect(impBody.importedCount).toBe(1);
    expect(impBody.formatDetected).toBe('csv');
    expect(impBody.players.some((p) => p.nickname === 'TestPro')).toBe(true);

    const resetRes = await fetch(`${baseUrl}/api/players/reset`, {
      method: 'POST',
    });
    expect(resetRes.status).toBe(200);
    const resetBody = (await resetRes.json()) as { players: PlayerRecord[] };
    expect(resetBody.players.some((p) => p.nickname === 'TestPro')).toBe(false);
  });

  it('returns 404 from GET /api/photo-proxy for disallowed hosts or missing url', async () => {
    const missingRes = await fetch(`${baseUrl}/api/photo-proxy`);
    expect(missingRes.status).toBe(404);

    const disallowedRes = await fetch(
      `${baseUrl}/api/photo-proxy?url=${encodeURIComponent('https://example.com/evil.png')}`,
    );
    expect(disallowedRes.status).toBe(404);
  });
});
