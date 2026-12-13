import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  ImportPlayersResponse,
  OpenSyncResponse,
  PlayerRecord,
} from '../../shared/types';
import {
  parseHltvCapturedRows,
  parseHltvStatsHtml,
} from '../src/hltvParser';
import { startServer } from '../src/index';
import {
  applyVrsToPlayers,
  extractLatestVrsFilenameFromHtml,
  parseValveVrsMarkdown,
  syncFromOpenSources,
} from '../src/openSync';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SAMPLE_VRS_MARKDOWN = `### Standings as of 2026_11_02<br />
<br />

| Standing | Points | Team Name            | Roster                                               | |
| :- | -: | :- | :- | :- |
| 1        |   1960 | MOUZ                 | PR, Spinx, torzsi, xelex, xertioN                    | [details](x.md) |
| 2        |   1922 | Vitality             | flameZ, jL, mezii, ropz, ZywOo                       | [details](x.md) |
| 5        |   1842 | Spirit               | donk, magixx, sh1ro, tN1R, zont1x                    | [details](x.md) |
| 18       |   1548 | HEROIC               | Brollan, Chr1zN, MartinezSa, nilo, susp              | [details](x.md) |
`;

function makeMockPlayer(
  id: string,
  nickname: string,
  team: string,
  teamTag: string,
  photoUrl?: string,
): PlayerRecord {
  return {
    id,
    nickname,
    realName: nickname,
    countryCode: 'EU',
    countryName: 'Europe',
    age: 22,
    team,
    teamTag,
    teamColor: '#38bdf8',
    role: 'Rifler',
    photoUrl,
    stats: {
      rating21: 1.2,
      dpr: 0.62,
      kast: 74.0,
      impact: 1.22,
      adr: 82.0,
      kpr: 0.78,
      kdRatio: 1.25,
      headshotPct: 50.0,
      mapsPlayed: 100,
      bigEventMaps: 80,
      bigEventRating: 1.18,
      majorRating: 1.16,
      arenaPlayoffRating: 1.15,
      vsTop5Rating: 1.1,
      vsTop10Rating: 1.13,
      vsTop20Rating: 1.17,
      mapsAbove100Pct: 74.0,
      mapsAbove115Pct: 52.0,
      openingKillRating: 1.12,
      clutchesWon: 25,
    },
    mvps: [{ event: 'Test Major', tier: 'major', rating: 1.28 }],
    evps: [],
    notableEvents: [],
  };
}

describe('Valve VRS & Liquipedia Open Sync', () => {
  it('extracts the latest standings_global_*.md filename from GitHub directory HTML fallback', () => {
    const sampleTreeHtml = `
      <script type="application/json">{"items":[
        {"name":"standings_global_2026_10_05.md"},
        {"name":"standings_global_2026_12_07.md"},
        {"name":"standings_global_2026_11_02.md"}
      ]}</script>
    `;
    expect(extractLatestVrsFilenameFromHtml(sampleTreeHtml)).toBe(
      'standings_global_2026_12_07.md',
    );
    expect(extractLatestVrsFilenameFromHtml('<html>no files</html>')).toBeNull();
  });

  it('parses Valve VRS markdown standings and rosters accurately', () => {
    const { teams, playerToTeam } = parseValveVrsMarkdown(SAMPLE_VRS_MARKDOWN);
    expect(teams).toHaveLength(4);
    expect(teams[0].teamName).toBe('MOUZ');
    expect(teams[0].standing).toBe(1);
    expect(teams[0].points).toBe(1960);
    expect(teams[0].roster).toEqual(['PR', 'Spinx', 'torzsi', 'xelex', 'xertioN']);

    expect(playerToTeam.get('jl')?.teamName).toBe('Vitality');
    expect(playerToTeam.get('zywoo')?.teamName).toBe('Vitality');
    expect(playerToTeam.get('brollan')?.teamName).toBe('HEROIC');
  });

  it('updates stale rosters and records exact changes while enriching missing portraits gracefully', async () => {
    const initial: PlayerRecord[] = [
      makeMockPlayer('zywoo', 'ZywOo', 'Team Vitality', 'VIT', 'https://liquipedia.net/commons/images/z.jpg'),
      makeMockPlayer('jl', 'jL', 'Natus Vincere', 'NAVI', 'https://liquipedia.net/commons/images/jl.jpg'),
      makeMockPlayer('brollan', 'Brollan', 'MOUZ', 'MOUZ', ''),
    ];

    const vrsCheck = applyVrsToPlayers(
      initial,
      parseValveVrsMarkdown(SAMPLE_VRS_MARKDOWN).playerToTeam,
    );
    expect(vrsCheck.rostersUpdated).toBe(2);
    expect(vrsCheck.changes.map((c) => c.nickname)).toEqual(['jL', 'Brollan']);
    expect(vrsCheck.updatedPlayers[1].team).toBe('Team Vitality');
    expect(vrsCheck.updatedPlayers[1].teamTag).toBe('VIT');
    expect(vrsCheck.updatedPlayers[2].team).toBe('HEROIC');
    expect(vrsCheck.updatedPlayers[2].teamTag).toBe('HERO');

    const fullSync = await syncFromOpenSources(initial, {
      vrsLoader: async () => ({
        fileName: 'standings_global_2026_11_02.md',
        markdown: SAMPLE_VRS_MARKDOWN,
      }),
      portraitLoader: async (nick) =>
        nick === 'Brollan'
          ? 'https://liquipedia.net/commons/images/brollan.jpg'
          : undefined,
    });

    expect(fullSync.ok).toBe(true);
    expect(fullSync.status).toBe('synced');
    expect(fullSync.rostersUpdated).toBe(2);
    expect(fullSync.portraitsUpdated).toBe(1);
    expect(fullSync.updatedPlayers[2].photoUrl).toBe(
      'https://liquipedia.net/commons/images/brollan.jpg',
    );
  });
});

describe('Multi-Split HLTV Import (hltv-rows & HTML)', () => {
  const basePlayers = [
    makeMockPlayer('donk', 'donk', 'Team Spirit', 'TS', 'https://liquipedia.net/donk.jpg'),
  ];

  it('updates only the targeted split fields while preserving other stats & accolades', () => {
    const overall = parseHltvCapturedRows(
      [{ nickname: 'donk', team: 'Spirit', mapsPlayed: 145, kdRatio: 1.48, rating: 1.41 }],
      basePlayers,
      'overall',
    );
    expect(overall[0].stats.rating21).toBe(1.41);
    expect(overall[0].stats.mapsPlayed).toBe(145);
    expect(overall[0].stats.kdRatio).toBe(1.48);
    expect(overall[0].stats.bigEventRating).toBe(1.18);
    expect(overall[0].mvps).toHaveLength(1);

    const bigEvents = parseHltvCapturedRows(
      [{ nickname: 'donk', mapsPlayed: 112, rating: 1.38 }],
      overall,
      'bigEvents',
    );
    expect(bigEvents[0].stats.bigEventRating).toBe(1.38);
    expect(bigEvents[0].stats.bigEventMaps).toBe(112);
    expect(bigEvents[0].stats.rating21).toBe(1.41);

    const majors = parseHltvCapturedRows(
      [{ nickname: 'donk', rating: 1.35 }],
      bigEvents,
      'majors',
    );
    expect(majors[0].stats.majorRating).toBe(1.35);
    expect(majors[0].stats.bigEventRating).toBe(1.38);

    const vsTop10Html = `
      <table class="stats-table player-ratings-table">
        <tbody>
          <tr>
            <td class="playerCol"><a href="/stats/players/21167/donk">donk</a></td>
            <td class="teamCol"><img class="team-logo" title="Spirit" /></td>
            <td class="statsDetail">48</td>
            <td class="statsDetail">1100</td>
            <td class="statsDetail">1.35</td>
            <td class="ratingCol">1.33</td>
          </tr>
        </tbody>
      </table>
    `;
    const vsTop10 = parseHltvStatsHtml(vsTop10Html, majors, 'imported', 'vsTop10');
    expect(vsTop10[0].stats.vsTop10Rating).toBe(1.33);
    expect(vsTop10[0].stats.majorRating).toBe(1.35);
    expect(vsTop10[0].stats.rating21).toBe(1.41);
  });
});

describe('Writable Data Persistence & POST /api/sync/open Integration', () => {
  let tmpDir: string;
  let writablePath: string;
  let snapshotPath: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hltv-top20-v110-'));
    writablePath = path.join(tmpDir, 'players-live-override.json');
    snapshotPath = path.resolve(__dirname, '../../data/players-snapshot.json');
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('persists hltv-rows multi-split imports across server restarts and clears on reset', async () => {
    const srv1 = await startServer({
      port: 0,
      host: '127.0.0.1',
      dataFilePath: snapshotPath,
      writableDataPath: writablePath,
    });

    try {
      const imp1 = await fetch(`${srv1.url}/api/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: 'hltv-rows',
          targetSplit: 'bigEvents',
          mode: 'merge',
          payload: [{ nickname: 'ZywOo', rating: 1.44, mapsPlayed: 128 }],
        }),
      });
      expect(imp1.status).toBe(200);
      const body1 = (await imp1.json()) as ImportPlayersResponse;
      expect(body1.ok).toBe(true);
      expect(body1.formatDetected).toBe('hltv-rows');
      expect(body1.targetSplit).toBe('bigEvents');
      expect(body1.dataSource.mode).toBe('hltv_capture');
      expect(body1.dataSource.capturedSplits).toContain('bigEvents');
      expect(fs.existsSync(writablePath)).toBe(true);
    } finally {
      await srv1.close();
    }

    // Boot a brand-new server pointing to the same writableDataPath
    const srv2 = await startServer({
      port: 0,
      host: '127.0.0.1',
      dataFilePath: snapshotPath,
      writableDataPath: writablePath,
    });

    try {
      const playersRes = await fetch(`${srv2.url}/api/players`);
      const data = (await playersRes.json()) as {
        players: PlayerRecord[];
        dataSource: { mode: string; capturedSplits?: string[] };
      };
      const zywoo = data.players.find((p) => p.nickname === 'ZywOo');
      expect(zywoo?.stats.bigEventRating).toBe(1.44);
      expect(zywoo?.stats.bigEventMaps).toBe(128);
      expect(data.dataSource.mode).toBe('hltv_capture');
      expect(data.dataSource.capturedSplits).toContain('bigEvents');

      // Reset clears writable override file and restores snapshot
      const resetRes = await fetch(`${srv2.url}/api/players/reset`, {
        method: 'POST',
      });
      expect(resetRes.status).toBe(200);
      expect(fs.existsSync(writablePath)).toBe(false);

      const afterReset = (await (await fetch(`${srv2.url}/api/players`)).json()) as {
        dataSource: { mode: string };
      };
      expect(afterReset.dataSource.mode).toBe('snapshot');
    } finally {
      await srv2.close();
    }
  });

  it('executes live POST /api/sync/open against Valve official VRS repository', async () => {
    const srv = await startServer({
      port: 0,
      host: '127.0.0.1',
      dataFilePath: snapshotPath,
      writableDataPath: writablePath,
    });

    try {
      const res = await fetch(`${srv.url}/api/sync/open`, { method: 'POST' });
      expect(res.status).toBe(200);
      const body = (await res.json()) as OpenSyncResponse;
      expect(body.ok).toBe(true);
      expect(body.vrsFile).toMatch(/^standings_global_.*\.md$/);
      expect(body.dataSource.vrsStandingsFile).toBe(body.vrsFile);
      expect(body.players.length).toBeGreaterThanOrEqual(20);
    } finally {
      await srv.close();
    }
  });
});
