import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  DEFAULT_WEIGHTS,
  WEIGHT_PRESETS,
  calculateTop20,
  getRating30,
  getRoundSwing,
  round2,
} from '../../shared/scoring';
import type {
  DataSourceStatus,
  ImportPlayersResponse,
  PlayerRecord,
} from '../../shared/types';
import { SNAPSHOT_VERSION } from '../src/dataStore';
import {
  defaultStatsFromRating,
  parseHltvCapturedRows,
} from '../src/hltvParser';
import { startServer } from '../src/index';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SNAPSHOT_PATH = path.resolve(__dirname, '../../data/players-snapshot.json');

describe('v1.2.0 Tier-2 Import Guard (s1mple Regression)', () => {
  let tmpDir: string;
  let writablePath: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hltv-top20-v120-'));
    writablePath = path.join(tmpDir, 'players-live-override.json');
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('never fabricates Big Event / Major / vs Top 5 stats for newly imported players', () => {
    const stats = defaultStatsFromRating(1.38, 120, 1.45);
    expect(stats.rating30).toBe(1.38);
    expect(stats.rating21).toBe(1.38);
    expect(stats.bigEventMaps).toBe(0);
    expect(stats.bigEventRating).toBeLessThanOrEqual(1.0);
    expect(stats.majorRating).toBeLessThanOrEqual(1.0);
    expect(stats.arenaPlayoffRating).toBeLessThanOrEqual(1.0);
    expect(stats.vsTop5Rating).toBeLessThanOrEqual(1.0);
  });

  it('skips s1mple by default on hltv-rows import (onlyUpdateExisting=true) and blocks him via minBigEventMaps even if force-added', async () => {
    const srv = await startServer({
      port: 0,
      host: '127.0.0.1',
      dataFilePath: SNAPSHOT_PATH,
      writableDataPath: writablePath,
    });

    try {
      // 1. Default behavior: onlyUpdateExisting defaults to true for hltv-rows
      const res1 = await fetch(`${srv.url}/api/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: 'hltv-rows',
          targetSplit: 'overall',
          mode: 'merge',
          payload: [
            { nickname: 's1mple', team: 'BC.Game', mapsPlayed: 95, rating: 1.38 },
            { nickname: 'ZywOo', team: 'Vitality', mapsPlayed: 162, rating: 1.36 },
          ],
        }),
      });
      expect(res1.status).toBe(200);
      const body1 = (await res1.json()) as ImportPlayersResponse;
      expect(body1.ok).toBe(true);
      expect(body1.importedCount).toBe(1);
      expect(body1.skippedUnmatchedCount).toBe(1);
      expect(body1.skippedSampleNames).toContain('s1mple');
      expect(body1.players.some((p) => p.nickname.toLowerCase() === 's1mple')).toBe(
        false,
      );
      const zywoo = body1.players.find((p) => p.nickname === 'ZywOo')!;
      expect(zywoo.stats.rating30).toBe(1.36);
      expect(zywoo.stats.rating21).toBe(1.36);

      // 2. Even if caller explicitly passes onlyUpdateExisting: false, s1mple gets bigEventMaps=0
      //    and is automatically excluded from Top 20 by DEFAULT_FILTERS (minBigEventMaps: 30)
      const res2 = await fetch(`${srv.url}/api/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format: 'hltv-rows',
          targetSplit: 'overall',
          mode: 'merge',
          onlyUpdateExisting: false,
          payload: [
            { nickname: 's1mple', team: 'BC.Game', mapsPlayed: 95, rating: 1.38 },
          ],
        }),
      });
      expect(res2.status).toBe(200);
      const body2 = (await res2.json()) as ImportPlayersResponse;
      const simpleRecord = body2.players.find(
        (p) => p.nickname.toLowerCase() === 's1mple',
      );
      expect(simpleRecord).toBeDefined();
      expect(simpleRecord!.stats.bigEventMaps).toBe(0);

      const calc = calculateTop20(body2.players);
      expect(calc.filters.minBigEventMaps).toBe(DEFAULT_FILTERS.minBigEventMaps);
      expect(
        calc.rankedPlayers.some(
          (r) => r.player.nickname.toLowerCase() === 's1mple',
        ),
      ).toBe(false);
      expect(calc.filteredOutCount).toBeGreaterThanOrEqual(1);

      // Clean up
      await fetch(`${srv.url}/api/players/reset`, { method: 'POST' });
    } finally {
      await srv.close();
    }
  });

  it('keeps rating30 and rating21 synced when parsing overall hltv-rows', () => {
    const existing = JSON.parse(
      fs.readFileSync(SNAPSHOT_PATH, 'utf-8'),
    ) as PlayerRecord[];
    const updated = parseHltvCapturedRows(
      [{ nickname: 'donk', rating: 1.43, mapsPlayed: 150 }],
      existing,
      'overall',
    );
    expect(updated).toHaveLength(1);
    expect(updated[0].stats.rating30).toBe(1.43);
    expect(updated[0].stats.rating21).toBe(1.43);
  });
});

describe('v1.2.0 Rating 3.0 + Round Swing Engine & Dec 2026 Snapshot Audit', () => {
  it('validates Dec 2026 snapshot MVPs (ZywOo=6, donk=3), absence of s1mple, Rating 3.0 + RS fields, and exact step-sums', () => {
    const players = JSON.parse(
      fs.readFileSync(SNAPSHOT_PATH, 'utf-8'),
    ) as PlayerRecord[];

    expect(players.length).toBe(30);
    expect(players.some((p) => p.nickname.toLowerCase() === 's1mple')).toBe(false);

    const zywoo = players.find((p) => p.nickname === 'ZywOo');
    const donk = players.find((p) => p.nickname === 'donk');
    expect(zywoo).toBeDefined();
    expect(donk).toBeDefined();
    expect(zywoo!.mvps).toHaveLength(6);
    expect(donk!.mvps).toHaveLength(3);

    for (const p of players) {
      expect(p.stats.bigEventMaps).toBeGreaterThanOrEqual(30);
      expect(typeof p.stats.rating30).toBe('number');
      expect(typeof p.stats.roundSwing).toBe('number');
      expect(getRating30(p.stats)).toBe(p.stats.rating30);
      expect(getRoundSwing(p.stats)).toBe(p.stats.roundSwing);
    }

    for (const preset of WEIGHT_PRESETS) {
      const calc = calculateTop20(players, preset.weights);
      expect(calc.top20).toHaveLength(20);
      for (const r of calc.rankedPlayers) {
        const sum = round2(r.steps.reduce((acc, s) => acc + s.contribution, 0));
        expect(sum).toBe(r.finalScore);
        expect(r.steps[0].title).toContain('Rating 3.0');
        expect(r.steps[0].formula).toContain('RoundSwing');
        expect(r.radar.formulaRadar[0].key).toBe('rating30');
        expect(r.radar.formulaRadar[5].key).toBe('roundSwing');
        expect(r.player.stats.bigEventMaps).toBeGreaterThanOrEqual(30);
      }
    }

    const defaultCalc = calculateTop20(players, DEFAULT_WEIGHTS);
    expect(defaultCalc.top20[0].player.nickname).toBe('ZywOo');
    expect(defaultCalc.top20[1].player.nickname).toBe('donk');
  });

  it('auto-invalidates stale v1.1.0 players-live-override.json on boot and preserves valid v1.2.0 overrides across restart', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hltv-top20-stale-'));
    const staleOverridePath = path.join(tmpDir, 'players-live-override.json');

    try {
      const freshSnapshot = JSON.parse(
        fs.readFileSync(SNAPSHOT_PATH, 'utf-8'),
      ) as PlayerRecord[];
      const staleZywoo: PlayerRecord = {
        ...freshSnapshot.find((p) => p.nickname === 'ZywOo')!,
        mvps: freshSnapshot.find((p) => p.nickname === 'ZywOo')!.mvps.slice(0, 4),
      };
      const staleSimple: PlayerRecord = {
        ...staleZywoo,
        id: 's1mple',
        nickname: 's1mple',
        mvps: [],
      };

      // Write stale v1.1.0 override (no baseSnapshotVersion, old snapshotVersion, 4 MVPs, s1mple present)
      fs.writeFileSync(
        staleOverridePath,
        JSON.stringify(
          {
            savedAt: '2026-12-06T12:00:00Z',
            dataSource: {
              mode: 'hltv_capture',
              label: 'HLTV 实时采集',
              snapshotVersion: '2026-12-baseline',
            },
            players: [staleZywoo, staleSimple],
          },
          null,
          2,
        ),
        'utf-8',
      );

      // 1. Boot server -> stale override must be discarded & deleted, loading fresh v1.2.0 snapshot
      const srv1 = await startServer({
        port: 0,
        host: '127.0.0.1',
        dataFilePath: SNAPSHOT_PATH,
        writableDataPath: staleOverridePath,
      });

      try {
        expect(fs.existsSync(staleOverridePath)).toBe(false);
        const res = await fetch(`${srv1.url}/api/players`);
        const data = (await res.json()) as {
          players: PlayerRecord[];
          dataSource: DataSourceStatus;
        };
        expect(data.dataSource.mode).toBe('snapshot');
        expect(data.dataSource.snapshotVersion).toBe(SNAPSHOT_VERSION);
        expect(data.players.find((p) => p.nickname === 'ZywOo')?.mvps).toHaveLength(6);
        expect(data.players.find((p) => p.nickname === 'donk')?.mvps).toHaveLength(3);
        expect(data.players.some((p) => p.nickname.toLowerCase() === 's1mple')).toBe(false);

        // 2. Save a valid v1.2.0 override -> persists baseSnapshotVersion === SNAPSHOT_VERSION
        const impRes = await fetch(`${srv1.url}/api/import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            format: 'hltv-rows',
            targetSplit: 'overall',
            mode: 'merge',
            payload: [{ nickname: 'ZywOo', rating: 1.42, mapsPlayed: 170 }],
          }),
        });
        expect(impRes.status).toBe(200);
        expect(fs.existsSync(staleOverridePath)).toBe(true);

        const savedJson = JSON.parse(
          fs.readFileSync(staleOverridePath, 'utf-8'),
        ) as { baseSnapshotVersion?: string };
        expect(savedJson.baseSnapshotVersion).toBe(SNAPSHOT_VERSION);
      } finally {
        await srv1.close();
      }

      // 3. Reboot server -> matching v1.2.0 override DOES survive restart
      const srv2 = await startServer({
        port: 0,
        host: '127.0.0.1',
        dataFilePath: SNAPSHOT_PATH,
        writableDataPath: staleOverridePath,
      });

      try {
        const res = await fetch(`${srv2.url}/api/players`);
        const data = (await res.json()) as {
          players: PlayerRecord[];
          dataSource: DataSourceStatus;
        };
        expect(data.dataSource.mode).toBe('hltv_capture');
        expect(data.dataSource.snapshotVersion).toBe(SNAPSHOT_VERSION);
        const zywoo = data.players.find((p) => p.nickname === 'ZywOo')!;
        expect(zywoo.stats.rating30).toBe(1.42);
        expect(zywoo.mvps).toHaveLength(6);
      } finally {
        await srv2.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
