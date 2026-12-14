import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  PlayerRecord,
  SyncAccoladesResponse,
  UpdateAccoladesResponse,
} from '../../shared/types';
import {
  areSameEvent,
  classifyEventTier,
  mergeSyncedMvpAwards,
  parseLiquipediaMvpAwards,
} from '../src/accoladesSync';
import { startServer } from '../src/index';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SNAPSHOT_PATH = path.resolve(__dirname, '../../data/players-snapshot.json');

const SAMPLE_WIKITEXT = `
==''Counter-Strike 2'' (2023 – ''Present'')==
==={{hiddenSort|2026}}===
{| class="wikitable sortable"
|-
! colspan=5 | 2026
|-
! colspan=2 | Event !! Date !! Team !! Player
|-
|-class="valvemajor-highlighted"
| [[PGL/2026/Singapore|PGL Major Singapore 2026]] || <ref>[https://www.hltv.org/events/8302/pgl-major-singapore-2026]</ref> || 2026-12-13 || {{TeamIcon|furia}} || Danil "'''[[molodoy]]'''" Golubenko
|-
| [[Intel_Extreme_Masters/2026/Kraków|IEM Kraków 2026]] || <ref>[x]</ref> || 2026-02-08 || {{TeamIcon|vitality}} || Mathieu "'''[[ZywOo]]'''" Herbaut
|-
| [[BLAST/Open/2026/Fall|BLAST Open Fall 2026]] || <ref>[x]</ref> || 2026-09-06 || {{TeamIcon|spirit}} || Danil "'''[[donk]]'''" Kryshkovets
|-
| [[Intel Extreme Masters/2026/Beijing|IEM Beijing 2026]] || <ref>[x]</ref> || 2026-11-08 || {{TeamIcon|mouz}} || Dorian "'''[[xertioN]]'''" Berman
|}
==={{hiddenSort|2025}}===
{| class="wikitable sortable"
|-
| [[IEM Katowice 2025]] || <ref>[x]</ref> || 2025-02-09 || {{TeamIcon|vitality}} || Mathieu "'''[[ZywOo]]'''" Herbaut
|}
`;

describe('Liquipedia HLTV/MVP_Awards Parser & Canonical Deduplication', () => {
  it('parses only the requested year, detects Major highlight, tiers, dates, and player nicknames', () => {
    const awards = parseLiquipediaMvpAwards(SAMPLE_WIKITEXT, 2026);
    expect(awards).toHaveLength(4);

    expect(awards[0]).toMatchObject({
      event: 'PGL Major Singapore 2026',
      tier: 'major',
      date: '2026-12-13',
      nickname: 'molodoy',
      teamHint: 'furia',
      isMajor: true,
    });
    expect(awards[1]).toMatchObject({
      event: 'IEM Kraków 2026',
      tier: 'super_elite',
      nickname: 'ZywOo',
    });
    expect(awards[2]).toMatchObject({
      event: 'BLAST Open Fall 2026',
      tier: 'elite',
      nickname: 'donk',
    });
    expect(awards[3]).toMatchObject({
      event: 'IEM Beijing 2026',
      tier: 'big_event',
      nickname: 'xertioN',
    });
  });

  it('classifies event tiers and deduplicates alternate tournament spellings cleanly', () => {
    expect(classifyEventTier('PGL Major Singapore 2026', false)).toBe('major');
    expect(classifyEventTier('IEM Kraków 2026', false)).toBe('super_elite');
    expect(classifyEventTier('ESL Pro League Season 24', false)).toBe('elite');
    expect(classifyEventTier('IEM Beijing 2026', false)).toBe('big_event');

    expect(areSameEvent('IEM Kraków 2026', 'Intel Extreme Masters Krakow 2026')).toBe(true);
    expect(areSameEvent('BLAST Open Fall 2026', 'BLAST Open Porto 2026')).toBe(true);
    expect(areSameEvent('BLAST Rivals Spring 2026', 'BLAST Rivals 2026 Season 1')).toBe(true);
    expect(areSameEvent('ESL Pro League Season 24', 'EPL S24')).toBe(true);
    expect(areSameEvent('IEM Rio 2026', 'IEM Beijing 2026')).toBe(false);
  });

  it('adds missing MVPs without duplicating existing ones or overwriting known ratings', () => {
    const snapshot = JSON.parse(
      fs.readFileSync(SNAPSHOT_PATH, 'utf-8'),
    ) as PlayerRecord[];
    const molodoyWithoutMajor: PlayerRecord = {
      ...snapshot.find((p) => p.nickname === 'molodoy')!,
      mvps: [],
    };
    const zywooWithAlias: PlayerRecord = {
      ...snapshot.find((p) => p.nickname === 'ZywOo')!,
      mvps: [
        { event: 'Intel Extreme Masters Krakow 2026', tier: 'super_elite', rating: 1.59 },
      ],
    };

    const awards = parseLiquipediaMvpAwards(SAMPLE_WIKITEXT, 2026);
    const merged = mergeSyncedMvpAwards([molodoyWithoutMajor, zywooWithAlias], awards, 'merge');

    expect(merged.matchedPlayers).toBe(2);
    expect(merged.addedCount).toBe(1);
    expect(merged.changes).toHaveLength(1);
    expect(merged.changes[0]).toMatchObject({
      nickname: 'molodoy',
      type: 'mvp',
      action: 'added',
      event: 'PGL Major Singapore 2026',
      tier: 'major',
    });

    // ZywOo's IEM Krakow MVP was recognized as same event and preserved its 1.59 rating
    const zywooOut = merged.updatedPlayers.find((p) => p.nickname === 'ZywOo')!;
    expect(zywooOut.mvps).toHaveLength(1);
    expect(zywooOut.mvps[0].rating).toBe(1.59);
  });
});

describe('Live Online Honors Sync & Persistent Accolades APIs', () => {
  let tmpDir: string;
  let writablePath: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hltv-top20-v130-'));
    writablePath = path.join(tmpDir, 'players-live-override.json');
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('syncs live 2026 HLTV MVPs via POST /api/sync/accolades with 0 duplicates on the post-Singapore snapshot', async () => {
    const srv = await startServer({
      port: 0,
      host: '127.0.0.1',
      dataFilePath: SNAPSHOT_PATH,
      writableDataPath: writablePath,
    });

    try {
      const res = await fetch(`${srv.url}/api/sync/accolades`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year: 2026 }),
      });
      expect(res.status).toBe(200);
      const body = (await res.json()) as SyncAccoladesResponse;

      expect(body.ok).toBe(true);
      expect(body.status).toBe('synced');
      expect(body.source).toBe('liquipedia_hltv_mvp');
      expect(body.year).toBe(2026);
      expect(body.totalAwardsParsed).toBeGreaterThanOrEqual(20);
      expect(body.matchedPlayers).toBeGreaterThanOrEqual(10);
      expect(body.addedCount).toBe(0);

      const molodoy = body.players.find((p) => p.nickname === 'molodoy');
      const zywoo = body.players.find((p) => p.nickname === 'ZywOo');
      const donk = body.players.find((p) => p.nickname === 'donk');
      const kscerato = body.players.find((p) => p.nickname === 'KSCERATO');
      const spinx = body.players.find((p) => p.nickname === 'Spinx');
      const xertion = body.players.find((p) => p.nickname === 'xertioN');

      expect(
        molodoy?.mvps.some(
          (m) => m.tier === 'major' && /singapore/i.test(m.event),
        ),
      ).toBe(true);
      expect(zywoo?.mvps).toHaveLength(6);
      expect(donk?.mvps).toHaveLength(3);
      expect(kscerato?.mvps).toHaveLength(2);
      expect(spinx?.mvps).toHaveLength(1);
      expect(xertion?.mvps).toHaveLength(1);

      await fetch(`${srv.url}/api/players/reset`, { method: 'POST' });
    } finally {
      await srv.close();
    }
  });

  it('persists PATCH /api/players/:id/accolades and POST /api/accolades/event across restarts', async () => {
    const srv1 = await startServer({
      port: 0,
      host: '127.0.0.1',
      dataFilePath: SNAPSHOT_PATH,
      writableDataPath: writablePath,
    });

    try {
      // 1. Batch-assign a brand-new tournament's MVP + EVPs
      const batchRes = await fetch(`${srv1.url}/api/accolades/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'BLAST World Final 2026',
          tier: 'elite',
          mvpPlayerId: 'donk',
          mvpRating: 1.48,
          evpEntries: [
            { playerId: 'zywoo', rating: 1.32 },
            { playerId: 'molodoy', rating: 1.29 },
          ],
        }),
      });
      expect(batchRes.status).toBe(200);
      const batchBody = (await batchRes.json()) as UpdateAccoladesResponse;
      expect(batchBody.ok).toBe(true);
      expect(batchBody.updatedPlayers).toEqual(
        expect.arrayContaining(['donk', 'ZywOo', 'molodoy']),
      );

      // Re-submitting the same event updates cleanly without duplicating
      const batchRes2 = await fetch(`${srv1.url}/api/accolades/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'BLAST World Final 2026',
          tier: 'elite',
          mvpPlayerId: 'donk',
          mvpRating: 1.51,
        }),
      });
      const batchBody2 = (await batchRes2.json()) as UpdateAccoladesResponse;
      const donkAfterBatch = batchBody2.players.find((p) => p.nickname === 'donk')!;
      const worldFinalMvps = donkAfterBatch.mvps.filter((m) =>
        /blast world final 2026/i.test(m.event),
      );
      expect(worldFinalMvps).toHaveLength(1);
      expect(worldFinalMvps[0].rating).toBe(1.51);

      // 2. Patch a single player's EVPs directly
      const patchRes = await fetch(`${srv1.url}/api/players/sh1ro/accolades`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evps: [
            { event: 'BLAST World Final 2026', tier: 'elite', rating: 1.26 },
          ],
        }),
      });
      expect(patchRes.status).toBe(200);
      const patchBody = (await patchRes.json()) as UpdateAccoladesResponse;
      expect(patchBody.ok).toBe(true);
      expect(patchBody.updatedPlayers).toEqual(['sh1ro']);
    } finally {
      await srv1.close();
    }

    // 3. Reboot server on same writableDataPath -> edits must persist!
    const srv2 = await startServer({
      port: 0,
      host: '127.0.0.1',
      dataFilePath: SNAPSHOT_PATH,
      writableDataPath: writablePath,
    });

    try {
      const data = (await (await fetch(`${srv2.url}/api/players`)).json()) as {
        players: PlayerRecord[];
      };
      const donkPersisted = data.players.find((p) => p.nickname === 'donk')!;
      const sh1roPersisted = data.players.find((p) => p.nickname === 'sh1ro')!;
      expect(
        donkPersisted.mvps.some((m) => /blast world final 2026/i.test(m.event)),
      ).toBe(true);
      expect(sh1roPersisted.evps).toHaveLength(1);
      expect(sh1roPersisted.evps[0].event).toBe('BLAST World Final 2026');

      await fetch(`${srv2.url}/api/players/reset`, { method: 'POST' });
    } finally {
      await srv2.close();
    }
  });
});
