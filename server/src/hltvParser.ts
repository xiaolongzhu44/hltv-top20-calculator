import * as cheerio from 'cheerio';
import type {
  Accolade,
  EventTier,
  HltvCapturedRow,
  ImportTargetSplit,
  PlayerRecord,
  PlayerStats,
  TournamentRecord,
} from '../../shared/types';
import { resolveTeamMetadata } from './openSync';

export const VALID_TARGET_SPLITS: readonly ImportTargetSplit[] = [
  'overall',
  'bigEvents',
  'majors',
  'arena',
  'vsTop5',
  'vsTop10',
  'vsTop20',
] as const;

export function normalizeTargetSplit(input?: unknown): ImportTargetSplit {
  if (
    typeof input === 'string' &&
    (VALID_TARGET_SPLITS as readonly string[]).includes(input)
  ) {
    return input as ImportTargetSplit;
  }
  return 'overall';
}

function slugifyId(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `player-${Date.now()}`
  );
}

function toNum(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[%,\s]/g, '').replace(/^\+/, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

/**
 * Builds conservative default stats for a newly discovered player NOT in the
 * verified Tier-1 snapshot. Crucially, NEVER fabricates Big Event maps, Major
 * ratings, Arena ratings, or vs Top 5/10/20 splits — bigEventMaps defaults to 0
 * so Tier-2/3 farmers (e.g. s1mple in unfiltered HLTV tables) cannot bypass the
 * Tier-1 eligibility gate (minBigEventMaps >= 30).
 */
export function defaultStatsFromRating(
  rating30: number,
  maps = 70,
  kd = 1.15,
): PlayerStats {
  const r = Number.isFinite(rating30) ? rating30 : 1.05;
  const clampedR = Math.max(0.6, Math.min(1.8, r));
  const roundedR = Number(clampedR.toFixed(2));
  return {
    rating30: roundedR,
    rating21: roundedR,
    roundSwing: Number(
      Math.max(-4.0, Math.min(4.0, (clampedR - 1.0) * 6.5)).toFixed(2),
    ),
    dpr: Number(
      Math.max(0.52, Math.min(0.78, 0.76 - (clampedR - 0.95) * 0.32)).toFixed(2),
    ),
    kast: Number(
      Math.max(62, Math.min(82, 68 + (clampedR - 1.0) * 26)).toFixed(1),
    ),
    impact: Number(Math.max(0.75, Math.min(1.65, clampedR + 0.03)).toFixed(2)),
    adr: Number(
      Math.max(60, Math.min(102, 70 + (clampedR - 1.0) * 52)).toFixed(1),
    ),
    kpr: Number(
      Math.max(0.55, Math.min(0.95, 0.65 + (clampedR - 1.0) * 0.55)).toFixed(2),
    ),
    kdRatio: Number(kd.toFixed(2)),
    headshotPct: 48.0,
    mapsPlayed: Math.max(1, Math.round(maps)),
    bigEventMaps: 0,
    bigEventRating: 0.95,
    majorRating: 0.95,
    arenaPlayoffRating: 0.95,
    vsTop5Rating: 0.95,
    vsTop10Rating: 0.98,
    vsTop20Rating: 1.0,
    mapsAbove100Pct: Number(
      Math.max(40, Math.min(92, 58 + (clampedR - 1.0) * 85)).toFixed(1),
    ),
    mapsAbove115Pct: Number(
      Math.max(20, Math.min(82, 34 + (clampedR - 1.0) * 105)).toFixed(1),
    ),
    openingKillRating: Number(
      Math.max(0.85, Math.min(1.45, clampedR - 0.02)).toFixed(2),
    ),
    clutchesWon: Math.max(5, Math.round(maps * 0.35)),
  };
}

export function applySplitToStats(
  baseStats: PlayerStats,
  incoming: { rating?: number; mapsPlayed?: number; kdRatio?: number },
  targetSplit: ImportTargetSplit,
): PlayerStats {
  const next: PlayerStats = { ...baseStats };
  const validRating =
    typeof incoming.rating === 'number' &&
    Number.isFinite(incoming.rating) &&
    incoming.rating >= 0.4 &&
    incoming.rating <= 2.2
      ? Number(incoming.rating.toFixed(2))
      : undefined;
  const validMaps =
    typeof incoming.mapsPlayed === 'number' &&
    Number.isFinite(incoming.mapsPlayed) &&
    incoming.mapsPlayed > 0
      ? Math.round(incoming.mapsPlayed)
      : undefined;
  const validKd =
    typeof incoming.kdRatio === 'number' &&
    Number.isFinite(incoming.kdRatio) &&
    incoming.kdRatio > 0
      ? Number(incoming.kdRatio.toFixed(2))
      : undefined;

  switch (targetSplit) {
    case 'overall':
      if (validRating !== undefined) {
        next.rating30 = validRating;
        next.rating21 = validRating;
      }
      if (validMaps !== undefined) next.mapsPlayed = validMaps;
      if (validKd !== undefined) next.kdRatio = validKd;
      break;
    case 'bigEvents':
      if (validRating !== undefined) next.bigEventRating = validRating;
      if (validMaps !== undefined) next.bigEventMaps = validMaps;
      break;
    case 'majors':
      if (validRating !== undefined) next.majorRating = validRating;
      break;
    case 'arena':
      if (validRating !== undefined) next.arenaPlayoffRating = validRating;
      break;
    case 'vsTop5':
      if (validRating !== undefined) next.vsTop5Rating = validRating;
      break;
    case 'vsTop10':
      if (validRating !== undefined) next.vsTop10Rating = validRating;
      break;
    case 'vsTop20':
      if (validRating !== undefined) next.vsTop20Rating = validRating;
      break;
  }

  return next;
}

function findMatchingExisting(
  candidate: { id?: string; nickname?: string },
  existingPlayers: PlayerRecord[],
): PlayerRecord | undefined {
  if (candidate.id) {
    const byId = existingPlayers.find(
      (p) => p.id.toLowerCase() === candidate.id!.toLowerCase(),
    );
    if (byId) return byId;
  }
  if (candidate.nickname) {
    const byNick = existingPlayers.find(
      (p) => p.nickname.toLowerCase() === candidate.nickname!.toLowerCase(),
    );
    if (byNick) return byNick;
  }
  return undefined;
}

export function filterToExistingPlayers(
  incoming: PlayerRecord[],
  existingPlayers: PlayerRecord[],
): {
  matched: PlayerRecord[];
  skippedUnmatchedCount: number;
  skippedSampleNames: string[];
} {
  const matched: PlayerRecord[] = [];
  const skippedNames: string[] = [];

  for (const player of incoming) {
    const exists = findMatchingExisting(
      { id: player.id, nickname: player.nickname },
      existingPlayers,
    );
    if (exists) {
      matched.push(player);
    } else {
      skippedNames.push(player.nickname);
    }
  }

  return {
    matched,
    skippedUnmatchedCount: skippedNames.length,
    skippedSampleNames: skippedNames.slice(0, 8),
  };
}

function normalizeAccolades(raw: unknown): Accolade[] {
  if (!Array.isArray(raw)) return [];
  const validTiers: EventTier[] = ['major', 'super_elite', 'elite', 'big_event'];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const tierStr = String(item.tier ?? 'big_event').toLowerCase();
      const tier: EventTier = validTiers.includes(tierStr as EventTier)
        ? (tierStr as EventTier)
        : 'big_event';
      return {
        event: String(item.event ?? 'Big Event'),
        tier,
        rating: toNum(item.rating, 1.2),
      };
    });
}

function normalizeEvents(raw: unknown): TournamentRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      event: String(item.event ?? 'Tournament'),
      tier: String(item.tier ?? 'big_event'),
      placement: String(item.placement ?? 'Top 8'),
      rating: toNum(item.rating, 1.15),
      maps: Math.round(toNum(item.maps, 10)),
    }));
}

export function detectFormat(
  payload: string | PlayerRecord[] | HltvCapturedRow[],
  hint?: 'auto' | 'json' | 'csv' | 'html' | 'hltv-rows',
): 'json' | 'csv' | 'html' | 'hltv-rows' {
  if (hint && hint !== 'auto') return hint;
  if (Array.isArray(payload)) {
    const first = payload[0] as unknown as Record<string, unknown> | undefined;
    if (first && typeof first === 'object' && !('stats' in first) && 'rating' in first) {
      return 'hltv-rows';
    }
    return 'json';
  }
  if (typeof payload !== 'string') return 'json';
  const trimmed = payload.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return 'json';
  if (/<(table|tr|td|tbody|html|div|a)\b/i.test(trimmed)) return 'html';
  return 'csv';
}

export function parseHltvCapturedRows(
  payload: string | HltvCapturedRow[] | unknown,
  existingPlayers: PlayerRecord[],
  targetSplit: ImportTargetSplit = 'overall',
  sourceTag: 'hltv_live' | 'imported' = 'imported',
): PlayerRecord[] {
  const parsedRaw = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const rows: unknown[] = Array.isArray(parsedRaw)
    ? parsedRaw
    : parsedRaw &&
        typeof parsedRaw === 'object' &&
        Array.isArray((parsedRaw as Record<string, unknown>).rows)
      ? ((parsedRaw as Record<string, unknown>).rows as unknown[])
      : parsedRaw &&
          typeof parsedRaw === 'object' &&
          Array.isArray((parsedRaw as Record<string, unknown>).players)
        ? ((parsedRaw as Record<string, unknown>).players as unknown[])
        : [];

  const now = new Date().toISOString();
  const result: PlayerRecord[] = [];
  const seen = new Set<string>();

  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const nickname = String(row.nickname ?? row.player ?? row.name ?? '').trim();
    if (!nickname) continue;

    const dedupeKey = nickname.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const ratingVal = toNum(row.rating ?? row.rating30 ?? row.rating21, NaN);
    const mapsVal = toNum(row.mapsPlayed ?? row.maps, NaN);
    const kdVal = toNum(row.kdRatio ?? row.kd, NaN);

    if (!Number.isFinite(ratingVal) && !Number.isFinite(mapsVal)) continue;

    const existing = findMatchingExisting({ nickname }, existingPlayers);
    const baseStats =
      existing?.stats ??
      defaultStatsFromRating(
        Number.isFinite(ratingVal) ? ratingVal : 1.05,
        Number.isFinite(mapsVal) && mapsVal > 0 ? mapsVal : 70,
        Number.isFinite(kdVal) && kdVal > 0 ? kdVal : 1.15,
      );

    const updatedStats = applySplitToStats(
      baseStats,
      {
        rating: Number.isFinite(ratingVal) ? ratingVal : undefined,
        mapsPlayed: Number.isFinite(mapsVal) ? mapsVal : undefined,
        kdRatio: Number.isFinite(kdVal) ? kdVal : undefined,
      },
      targetSplit,
    );

    const rawTeam = typeof row.team === 'string' ? row.team.trim() : '';
    const shouldUpdateTeam = rawTeam.length > 0 && (targetSplit === 'overall' || !existing);
    const resolvedTeam = shouldUpdateTeam
      ? resolveTeamMetadata(rawTeam, existing?.teamColor)
      : existing
        ? {
            team: existing.team,
            teamTag: existing.teamTag,
            teamColor: existing.teamColor,
          }
        : resolveTeamMetadata('Unknown');

    const rawProfileUrl =
      typeof row.hltvProfileUrl === 'string' && row.hltvProfileUrl.trim().length > 0
        ? row.hltvProfileUrl.trim()
        : undefined;

    result.push({
      id: existing?.id ?? slugifyId(nickname),
      nickname: existing?.nickname ?? nickname,
      realName: existing?.realName ?? nickname,
      countryCode: existing?.countryCode ?? 'EU',
      countryName: existing?.countryName ?? 'International',
      age: existing?.age ?? 22,
      team: resolvedTeam.team,
      teamTag: resolvedTeam.teamTag,
      teamColor: resolvedTeam.teamColor,
      role: existing?.role ?? 'Rifler',
      photoUrl: existing?.photoUrl,
      hltvProfileUrl: rawProfileUrl ?? existing?.hltvProfileUrl,
      stats: updatedStats,
      mvps: existing?.mvps ?? [],
      evps: existing?.evps ?? [],
      notableEvents: existing?.notableEvents ?? [],
      source: sourceTag,
      updatedAt: now,
    });
  }

  return result;
}

export function parseJsonPlayers(
  payload: string | unknown,
  existingPlayers: PlayerRecord[],
  targetSplit: ImportTargetSplit = 'overall',
): PlayerRecord[] {
  const parsed = typeof payload === 'string' ? JSON.parse(payload) : payload;
  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).players)
      ? ((parsed as Record<string, unknown>).players as unknown[])
      : parsed && typeof parsed === 'object'
        ? [parsed]
        : [];

  const now = new Date().toISOString();
  const result: PlayerRecord[] = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const nickname = String(obj.nickname ?? obj.name ?? obj.player ?? '').trim();
    if (!nickname) continue;

    const existing = findMatchingExisting(
      { id: typeof obj.id === 'string' ? obj.id : undefined, nickname },
      existingPlayers,
    );

    const rawStats = (
      obj.stats && typeof obj.stats === 'object'
        ? obj.stats
        : obj
    ) as Record<string, unknown>;

    const ratingVal = toNum(
      rawStats.rating30 ?? rawStats.rating21 ?? rawStats.rating,
      existing?.stats.rating30 ?? existing?.stats.rating21 ?? 1.05,
    );
    const mapsVal = toNum(
      rawStats.mapsPlayed ?? rawStats.maps,
      existing?.stats.mapsPlayed ?? 70,
    );
    const kdVal = toNum(
      rawStats.kdRatio ?? rawStats.kd,
      existing?.stats.kdRatio ?? 1.15,
    );
    const baseStats = existing?.stats ?? defaultStatsFromRating(ratingVal, mapsVal, kdVal);

    let stats: PlayerStats;
    if (targetSplit !== 'overall' && !(obj.stats && typeof obj.stats === 'object')) {
      stats = applySplitToStats(
        baseStats,
        {
          rating: toNum(rawStats.rating ?? rawStats.rating30 ?? rawStats.rating21, NaN),
          mapsPlayed: toNum(rawStats.mapsPlayed ?? rawStats.maps, NaN),
          kdRatio: toNum(rawStats.kdRatio ?? rawStats.kd, NaN),
        },
        targetSplit,
      );
    } else {
      const syncedRating = toNum(
        rawStats.rating30 ?? rawStats.rating21 ?? rawStats.rating,
        baseStats.rating30 ?? baseStats.rating21,
      );
      stats = {
        rating30: syncedRating,
        rating21: syncedRating,
        roundSwing: toNum(
          rawStats.roundSwing ?? rawStats.rs,
          baseStats.roundSwing ?? Number(((baseStats.impact - 1.0) * 6.5).toFixed(2)),
        ),
        dpr: toNum(rawStats.dpr, baseStats.dpr),
        kast: toNum(rawStats.kast, baseStats.kast),
        impact: toNum(rawStats.impact, baseStats.impact),
        adr: toNum(rawStats.adr, baseStats.adr),
        kpr: toNum(rawStats.kpr, baseStats.kpr),
        kdRatio: toNum(rawStats.kdRatio ?? rawStats.kd, baseStats.kdRatio),
        headshotPct: toNum(rawStats.headshotPct ?? rawStats.hs, baseStats.headshotPct),
        mapsPlayed: Math.round(toNum(rawStats.mapsPlayed ?? rawStats.maps, baseStats.mapsPlayed)),
        bigEventMaps: Math.round(toNum(rawStats.bigEventMaps, baseStats.bigEventMaps)),
        bigEventRating: toNum(rawStats.bigEventRating, baseStats.bigEventRating),
        majorRating: toNum(rawStats.majorRating, baseStats.majorRating),
        arenaPlayoffRating: toNum(rawStats.arenaPlayoffRating, baseStats.arenaPlayoffRating),
        vsTop5Rating: toNum(rawStats.vsTop5Rating, baseStats.vsTop5Rating),
        vsTop10Rating: toNum(rawStats.vsTop10Rating, baseStats.vsTop10Rating),
        vsTop20Rating: toNum(rawStats.vsTop20Rating, baseStats.vsTop20Rating),
        mapsAbove100Pct: toNum(rawStats.mapsAbove100Pct, baseStats.mapsAbove100Pct),
        mapsAbove115Pct: toNum(rawStats.mapsAbove115Pct, baseStats.mapsAbove115Pct),
        openingKillRating: toNum(rawStats.openingKillRating, baseStats.openingKillRating),
        clutchesWon: Math.round(toNum(rawStats.clutchesWon, baseStats.clutchesWon)),
      };
    }

    const rawTeam = typeof obj.team === 'string' ? obj.team.trim() : '';
    const teamMeta = rawTeam
      ? resolveTeamMetadata(rawTeam, existing?.teamColor)
      : existing
        ? {
            team: existing.team,
            teamTag: existing.teamTag,
            teamColor: existing.teamColor,
          }
        : { team: 'Free Agent', teamTag: 'FA', teamColor: '#38bdf8' };

    result.push({
      id: String(obj.id ?? existing?.id ?? slugifyId(nickname)),
      nickname: existing?.nickname ?? nickname,
      realName: String(obj.realName ?? existing?.realName ?? nickname),
      countryCode: String(obj.countryCode ?? existing?.countryCode ?? 'EU').toUpperCase(),
      countryName: String(obj.countryName ?? existing?.countryName ?? 'Europe'),
      age: Math.round(toNum(obj.age, existing?.age ?? 22)),
      team: teamMeta.team,
      teamTag: String(obj.teamTag ?? teamMeta.teamTag),
      teamColor: String(obj.teamColor ?? teamMeta.teamColor),
      role: String(obj.role ?? existing?.role ?? 'Rifler'),
      photoUrl: typeof obj.photoUrl === 'string' ? obj.photoUrl : existing?.photoUrl,
      hltvProfileUrl:
        typeof obj.hltvProfileUrl === 'string'
          ? obj.hltvProfileUrl
          : existing?.hltvProfileUrl,
      stats,
      mvps: obj.mvps !== undefined ? normalizeAccolades(obj.mvps) : (existing?.mvps ?? []),
      evps: obj.evps !== undefined ? normalizeAccolades(obj.evps) : (existing?.evps ?? []),
      notableEvents:
        obj.notableEvents !== undefined
          ? normalizeEvents(obj.notableEvents)
          : (existing?.notableEvents ?? []),
      source: 'imported',
      updatedAt: now,
    });
  }

  return result;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === ',' || ch === '\t') && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsvPlayers(
  csvText: string,
  existingPlayers: PlayerRecord[],
  targetSplit: ImportTargetSplit = 'overall',
): PlayerRecord[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map((h) =>
    h.toLowerCase().replace(/[\s_-]+/g, ''),
  );

  const headerMap: Record<string, string> = {
    id: 'id',
    nickname: 'nickname',
    player: 'nickname',
    name: 'nickname',
    realname: 'realName',
    country: 'countryCode',
    countrycode: 'countryCode',
    countryname: 'countryName',
    age: 'age',
    team: 'team',
    teamtag: 'teamTag',
    teamcolor: 'teamColor',
    role: 'role',
    rating: 'rating30',
    rating30: 'rating30',
    rating21: 'rating21',
    rating20: 'rating21',
    roundswing: 'roundSwing',
    rs: 'roundSwing',
    dpr: 'dpr',
    kast: 'kast',
    impact: 'impact',
    adr: 'adr',
    kpr: 'kpr',
    kd: 'kdRatio',
    kdratio: 'kdRatio',
    hs: 'headshotPct',
    headshotpct: 'headshotPct',
    maps: 'mapsPlayed',
    mapsplayed: 'mapsPlayed',
    bigeventmaps: 'bigEventMaps',
    bigeventrating: 'bigEventRating',
    majorrating: 'majorRating',
    arenaplayoffrating: 'arenaPlayoffRating',
    arenarating: 'arenaPlayoffRating',
    playoffrating: 'arenaPlayoffRating',
    vstop5: 'vsTop5Rating',
    vstop5rating: 'vsTop5Rating',
    vstop10: 'vsTop10Rating',
    vstop10rating: 'vsTop10Rating',
    vstop20: 'vsTop20Rating',
    vstop20rating: 'vsTop20Rating',
    mapsabove100pct: 'mapsAbove100Pct',
    mapsabove115pct: 'mapsAbove115Pct',
    openingkillrating: 'openingKillRating',
    okr: 'openingKillRating',
    clutcheswon: 'clutchesWon',
    clutches: 'clutchesWon',
  };

  const rawObjects: Record<string, unknown>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    if (cells.length === 0) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      const target = headerMap[h];
      if (target && cells[idx] !== undefined && cells[idx] !== '') {
        obj[target] = cells[idx];
      }
    });
    if (obj.nickname) {
      rawObjects.push(obj);
    }
  }

  return parseJsonPlayers(rawObjects, existingPlayers, targetSplit);
}

export function parseHltvStatsHtml(
  html: string,
  existingPlayers: PlayerRecord[],
  sourceTag: 'hltv_live' | 'imported' = 'imported',
  targetSplit: ImportTargetSplit = 'overall',
): PlayerRecord[] {
  const $ = cheerio.load(html);

  // Primary HLTV stats table selector, with generic fallback
  let rows = $('table.stats-table.player-ratings-table tbody tr');
  if (rows.length === 0) {
    rows = $('table.stats-table tbody tr');
  }
  if (rows.length === 0) {
    rows = $('table tbody tr');
  }

  const capturedRows: HltvCapturedRow[] = [];
  const seen = new Set<string>();

  rows.each((_idx, el) => {
    const row = $(el);
    const playerLink = row.find('td.playerCol a, a[href*="/stats/players/"]').first();
    let nickname = playerLink.text().trim();
    if (!nickname) {
      nickname = row.find('td').first().text().trim();
    }
    if (!nickname || nickname.toLowerCase() === 'player') return;

    const key = nickname.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);

    const href = playerLink.attr('href');
    const hltvProfileUrl = href
      ? href.startsWith('http')
        ? href
        : `https://www.hltv.org${href}`
      : undefined;

    const teamImg = row.find('td.teamCol img, img.team-logo').first();
    const teamFromHtml =
      teamImg.attr('title')?.trim() ||
      teamImg.attr('alt')?.trim() ||
      row.find('td.teamCol').text().trim();

    const ratingText =
      row.find('td.ratingCol').first().text().trim() ||
      row.find('td').last().text().trim();
    const ratingVal = toNum(ratingText, NaN);
    if (!Number.isFinite(ratingVal) || ratingVal < 0.4 || ratingVal > 2.2) return;

    const statsDetailCells = row.find('td.statsDetail');
    const mapsVal = toNum(statsDetailCells.eq(0).text().trim(), NaN);
    const kdVal = toNum(
      statsDetailCells.length >= 3
        ? statsDetailCells.eq(2).text().trim()
        : statsDetailCells.last().text().trim(),
      NaN,
    );

    capturedRows.push({
      nickname,
      team: teamFromHtml || undefined,
      mapsPlayed: Number.isFinite(mapsVal) && mapsVal > 0 ? Math.round(mapsVal) : undefined,
      kdRatio: Number.isFinite(kdVal) && kdVal > 0 ? kdVal : undefined,
      rating: ratingVal,
      hltvProfileUrl,
    });
  });

  return parseHltvCapturedRows(capturedRows, existingPlayers, targetSplit, sourceTag);
}

export function mergePlayers(
  base: PlayerRecord[],
  incoming: PlayerRecord[],
  mode: 'merge' | 'replace',
): PlayerRecord[] {
  if (mode === 'replace') {
    return incoming;
  }

  const byId = new Map<string, PlayerRecord>();
  const byNick = new Map<string, string>();
  const order: string[] = [];

  for (const p of base) {
    byId.set(p.id, p);
    byNick.set(p.nickname.toLowerCase(), p.id);
    order.push(p.id);
  }

  for (const inc of incoming) {
    const existingId = byId.has(inc.id)
      ? inc.id
      : byNick.get(inc.nickname.toLowerCase());
    if (existingId) {
      byId.set(existingId, { ...inc, id: existingId });
    } else {
      byId.set(inc.id, inc);
      byNick.set(inc.nickname.toLowerCase(), inc.id);
      order.push(inc.id);
    }
  }

  return order.map((id) => byId.get(id)!).filter(Boolean);
}
