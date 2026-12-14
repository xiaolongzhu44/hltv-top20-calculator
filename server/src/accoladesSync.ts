import { getRating30 } from '../../shared/scoring';
import type {
  Accolade,
  AccoladeSyncChange,
  EventTier,
  PlayerRecord,
} from '../../shared/types';

export interface ParsedMvpAward {
  event: string;
  tier: EventTier;
  date: string;
  nickname: string;
  teamHint?: string;
  isMajor: boolean;
}

export interface AccoladesSyncExecutionResult {
  ok: boolean;
  status: 'synced' | 'error';
  source: 'liquipedia_hltv_mvp';
  year: number;
  pageTimestamp?: string;
  totalAwardsParsed: number;
  matchedPlayers: number;
  addedCount: number;
  changes: AccoladeSyncChange[];
  message: string;
  updatedPlayers: PlayerRecord[];
}

const LIQUIPEDIA_MVP_API_URL =
  'https://liquipedia.net/counterstrike/api.php?action=query&titles=HLTV/MVP_Awards&prop=revisions&rvprop=content|timestamp&format=json';

const POLITE_USER_AGENT =
  'HLTV-Top20-Calculator/1.3 (+https://github.com/xiaolongzhu44/hltv-top20-calculator)';

export function classifyEventTier(
  eventName: string,
  isMajorRow = false,
): EventTier {
  if (isMajorRow || /\bmajor\b/i.test(eventName)) {
    return 'major';
  }
  if (
    /\b(?:iem|intel extreme masters)\s+(?:katowice|cologne|krak[oó]w)\b/i.test(
      eventName,
    )
  ) {
    return 'super_elite';
  }
  if (
    /\b(?:esl pro league|epl\s*s?\d+|esports world cup|ewc\b|blast\s+(?:open|rivals|bounty|premier\b.*\bfinal))/i.test(
      eventName,
    )
  ) {
    return 'elite';
  }
  return 'big_event';
}

export function canonicalEventKey(eventName: string): string {
  let norm = eventName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/intel extreme masters/g, 'iem')
    .replace(/esl pro league\s+season\s*/g, 'epl s')
    .replace(/esl pro league\s+s/g, 'epl s')
    .replace(/esports world cup/g, 'ewc')
    .replace(/starladder\s+starseries/g, 'starseries')
    .replace(/blast\s+open\s+(?:rotterdam|spring)\s*(\d{4})?/g, 'blast open spring $1')
    .replace(/blast\s+open\s+(?:porto|fall)\s*(\d{4})?/g, 'blast open fall $1')
    .replace(
      /blast\s+rivals\s*(?:\d{4}\s*)?(?:season\s*1|s1|spring)\s*(\d{4})?/g,
      'blast rivals spring 2026',
    )
    .replace(
      /blast\s+rivals\s*(?:\d{4}\s*)?(?:season\s*2|s2|fall|hong\s*kong)\s*(\d{4})?/g,
      'blast rivals fall 2026',
    )
    .replace(
      /blast\s+bounty\s*(?:\d{4}\s*)?(?:season\s*1|s1|winter)\s*(\d{4})?/g,
      'blast bounty winter 2026',
    )
    .replace(
      /blast\s+bounty\s*(?:\d{4}\s*)?(?:season\s*2|s2|summer)\s*(\d{4})?/g,
      'blast bounty summer 2026',
    );

  // Clean redundant year duplicates introduced by alias expansion
  norm = norm.replace(/\b(20\d{2})\s+\1\b/g, '$1');
  return norm.replace(/[^a-z0-9]+/g, ' ').trim();
}

export function areSameEvent(eventA: string, eventB: string): boolean {
  const keyA = canonicalEventKey(eventA);
  const keyB = canonicalEventKey(eventB);
  if (!keyA || !keyB) return false;
  if (keyA === keyB) return true;

  // Handle minor year suffix omissions (e.g. "EPL S24" vs "ESL Pro League Season 24 2026")
  const stripYear = (k: string) => k.replace(/\b20\d{2}\b/g, '').replace(/\s+/g, ' ').trim();
  const baseA = stripYear(keyA);
  const baseB = stripYear(keyB);
  if (baseA.length >= 5 && baseA === baseB) return true;

  return false;
}

function extractWikiLinkLabel(cell: string): string {
  const linkMatch = cell.match(/\[\[([^|\]]+)\|([^\]]+)\]\]/);
  if (linkMatch) {
    return linkMatch[2].replace(/''+/g, '').trim();
  }
  const simpleMatch = cell.match(/\[\[([^\]]+)\]\]/);
  if (simpleMatch) {
    return simpleMatch[1].replace(/''+/g, '').trim();
  }
  return cell
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/''+/g, '')
    .replace(/\{\{[^}]+\}\}/g, '')
    .trim();
}

function extractPlayerNickname(cell: string): string {
  // Primary pattern: First "'''[[Page|Nickname]]'''" Last or First "'''[[Nickname]]'''" Last
  const boldLinkMatch = cell.match(/'''\s*\[\[(?:[^|\]]+\|)?([^\]]+)\]\]\s*'''/);
  if (boldLinkMatch) {
    return boldLinkMatch[1].trim();
  }
  // Fallback: any wikilink in the player cell
  const anyLinkMatch = cell.match(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/);
  if (anyLinkMatch) {
    return anyLinkMatch[1].trim();
  }
  // Fallback: quoted nickname
  const quoteMatch = cell.match(/"([^"]+)"/);
  if (quoteMatch) {
    return quoteMatch[1].replace(/''+/g, '').trim();
  }
  return '';
}

function extractTeamHint(cell: string): string | undefined {
  const iconMatch = cell.match(/\{\{\s*TeamIcon\s*\|([^|}]+)/i);
  if (iconMatch) return iconMatch[1].trim();
  return undefined;
}

export function parseLiquipediaMvpAwards(
  wikitext: string,
  year = 2026,
): ParsedMvpAward[] {
  const yearSectionRegex = new RegExp(
    `===\\s*(?:\\{\\{hiddenSort\\|${year}\\}\\}|${year})\\s*===`,
    'i',
  );
  const startMatch = yearSectionRegex.exec(wikitext);
  if (!startMatch) {
    return [];
  }

  const afterHeader = wikitext.slice(startMatch.index + startMatch[0].length);
  const tableEndIdx = afterHeader.indexOf('|}');
  const nextHeaderMatch = /\n===\s*/.exec(afterHeader);

  let endIdx = afterHeader.length;
  if (tableEndIdx !== -1 && tableEndIdx < endIdx) endIdx = tableEndIdx;
  if (nextHeaderMatch && nextHeaderMatch.index < endIdx) {
    endIdx = nextHeaderMatch.index;
  }

  const sectionBlock = afterHeader.slice(0, endIdx);
  const lines = sectionBlock.split(/\r?\n/);

  const awards: ParsedMvpAward[] = [];
  let nextRowIsMajor = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('|-')) {
      if (/valvemajor-highlighted/i.test(line)) {
        nextRowIsMajor = true;
      } else if (line === '|-') {
        // Note: Liquipedia sometimes writes `|-` immediately followed by `|-class="valvemajor-highlighted"`
        // so reset to false here; if the next line has valvemajor-highlighted, it sets true again.
        nextRowIsMajor = false;
      } else {
        nextRowIsMajor = false;
      }
      continue;
    }

    if (line.startsWith('{|') || line.startsWith('!') || line.startsWith('|}')) {
      continue;
    }

    if (!line.startsWith('|')) continue;

    const stripped = line.replace(/^\|+\s*/, '');
    const cells = stripped.split('||').map((c) => c.trim());
    if (cells.length < 4) continue;

    const eventCell = cells[0];
    const dateCell =
      cells.find((c) => /\b\d{4}-\d{2}-\d{2}\b/.test(c)) ?? cells[2] ?? '';
    const dateMatch = dateCell.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const date = dateMatch ? dateMatch[1] : `${year}-01-01`;

    const playerCell = cells[cells.length - 1];
    const teamCell = cells.length >= 5 ? cells[cells.length - 2] : '';

    const event = extractWikiLinkLabel(eventCell);
    const nickname = extractPlayerNickname(playerCell);

    if (!event || !nickname) {
      nextRowIsMajor = false;
      continue;
    }

    const tier = classifyEventTier(event, nextRowIsMajor);
    awards.push({
      event,
      tier,
      date,
      nickname,
      teamHint: extractTeamHint(teamCell),
      isMajor: tier === 'major',
    });

    nextRowIsMajor = false;
  }

  return awards;
}

function estimateMvpRating(player: PlayerRecord, tier: EventTier): number {
  const base = getRating30(player.stats);
  const bump = tier === 'major' ? 0.06 : tier === 'super_elite' ? 0.05 : 0.04;
  return Number(Math.max(1.18, Math.min(1.65, base + bump)).toFixed(2));
}

export function mergeSyncedMvpAwards(
  players: PlayerRecord[],
  awards: ParsedMvpAward[],
  replaceMode: 'merge' | 'authoritative' = 'merge',
): {
  updatedPlayers: PlayerRecord[];
  matchedPlayers: number;
  addedCount: number;
  changes: AccoladeSyncChange[];
} {
  const awardsByNick = new Map<string, ParsedMvpAward[]>();
  for (const award of awards) {
    const key = award.nickname.toLowerCase();
    const list = awardsByNick.get(key) ?? [];
    list.push(award);
    awardsByNick.set(key, list);
  }

  const now = new Date().toISOString();
  const changes: AccoladeSyncChange[] = [];
  let matchedPlayers = 0;
  let addedCount = 0;

  const updatedPlayers = players.map((player) => {
    const playerAwards = awardsByNick.get(player.nickname.toLowerCase());
    if (!playerAwards || playerAwards.length === 0) {
      if (replaceMode === 'authoritative' && player.mvps.length > 0) {
        for (const removed of player.mvps) {
          changes.push({
            nickname: player.nickname,
            type: 'mvp',
            action: 'removed',
            event: removed.event,
            tier: removed.tier,
          });
        }
        return { ...player, mvps: [], updatedAt: now };
      }
      return { ...player };
    }

    matchedPlayers += 1;

    if (replaceMode === 'authoritative') {
      const nextMvps: Accolade[] = [];
      const matchedExistingIndices = new Set<number>();

      for (const award of playerAwards) {
        const existingIdx = player.mvps.findIndex(
          (m, idx) => !matchedExistingIndices.has(idx) && areSameEvent(m.event, award.event),
        );
        if (existingIdx !== -1) {
          matchedExistingIndices.add(existingIdx);
          const existing = player.mvps[existingIdx];
          if (existing.tier !== award.tier) {
            changes.push({
              nickname: player.nickname,
              type: 'mvp',
              action: 'updated',
              event: award.event,
              tier: award.tier,
              date: award.date,
            });
          }
          nextMvps.push({
            event: existing.event,
            tier: award.tier,
            rating: existing.rating,
          });
        } else {
          addedCount += 1;
          changes.push({
            nickname: player.nickname,
            type: 'mvp',
            action: 'added',
            event: award.event,
            tier: award.tier,
            date: award.date,
          });
          nextMvps.push({
            event: award.event,
            tier: award.tier,
            rating: estimateMvpRating(player, award.tier),
          });
        }
      }

      player.mvps.forEach((oldMvp, idx) => {
        if (!matchedExistingIndices.has(idx)) {
          changes.push({
            nickname: player.nickname,
            type: 'mvp',
            action: 'removed',
            event: oldMvp.event,
            tier: oldMvp.tier,
          });
        }
      });

      return { ...player, mvps: nextMvps, updatedAt: now };
    }

    // Default 'merge' mode: preserve existing MVPs/ratings, add any missing ones cleanly
    const nextMvps: Accolade[] = player.mvps.map((m) => ({ ...m }));
    let playerChanged = false;

    for (const award of playerAwards) {
      const existing = nextMvps.find((m) => areSameEvent(m.event, award.event));
      if (existing) {
        if (existing.tier !== award.tier) {
          existing.tier = award.tier;
          playerChanged = true;
          changes.push({
            nickname: player.nickname,
            type: 'mvp',
            action: 'updated',
            event: award.event,
            tier: award.tier,
            date: award.date,
          });
        }
      } else {
        addedCount += 1;
        playerChanged = true;
        nextMvps.unshift({
          event: award.event,
          tier: award.tier,
          rating: estimateMvpRating(player, award.tier),
        });
        changes.push({
          nickname: player.nickname,
          type: 'mvp',
          action: 'added',
          event: award.event,
          tier: award.tier,
          date: award.date,
        });
      }
    }

    return playerChanged ? { ...player, mvps: nextMvps, updatedAt: now } : { ...player };
  });

  return {
    updatedPlayers,
    matchedPlayers,
    addedCount,
    changes,
  };
}

interface LiquipediaRevisionResponse {
  query?: {
    pages?: Record<
      string,
      {
        revisions?: Array<{
          timestamp?: string;
          '*'?: string;
        }>;
      }
    >;
  };
}

export async function fetchLiquipediaMvpWikitext(): Promise<{
  wikitext: string;
  pageTimestamp?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(LIQUIPEDIA_MVP_API_URL, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': POLITE_USER_AGENT,
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate, br',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json = (await res.json()) as LiquipediaRevisionResponse;
    const pages = json?.query?.pages;
    if (!pages) {
      throw new Error('Liquipedia 返回数据结构为空');
    }
    const page = Object.values(pages)[0];
    const rev = page?.revisions?.[0];
    const wikitext = rev?.['*'];
    if (!wikitext) {
      throw new Error('Liquipedia HLTV/MVP_Awards 页面内容为空');
    }
    return {
      wikitext,
      pageTimestamp: rev?.timestamp,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAndSyncLiquipediaAccolades(
  players: PlayerRecord[],
  options?: {
    year?: number;
    replaceMode?: 'merge' | 'authoritative';
    wikitextLoader?: () => Promise<{ wikitext: string; pageTimestamp?: string }>;
  },
): Promise<AccoladesSyncExecutionResult> {
  const year = options?.year ?? 2026;
  const replaceMode = options?.replaceMode ?? 'merge';

  try {
    const loader = options?.wikitextLoader ?? fetchLiquipediaMvpWikitext;
    const { wikitext, pageTimestamp } = await loader();
    const parsedAwards = parseLiquipediaMvpAwards(wikitext, year);

    if (parsedAwards.length === 0) {
      return {
        ok: false,
        status: 'error',
        source: 'liquipedia_hltv_mvp',
        year,
        pageTimestamp,
        totalAwardsParsed: 0,
        matchedPlayers: 0,
        addedCount: 0,
        changes: [],
        message: `未在 Liquipedia HLTV/MVP_Awards 页面解析到 ${year} 年 MVP 记录。`,
        updatedPlayers: players,
      };
    }

    const { updatedPlayers, matchedPlayers, addedCount, changes } =
      mergeSyncedMvpAwards(players, parsedAwards, replaceMode);

    const summary =
      addedCount > 0
        ? `已从 Liquipedia 同步 ${year} 年 ${parsedAwards.length} 项 HLTV MVP（匹配 ${matchedPlayers} 名候选池选手，新增 ${addedCount} 项 MVP 荣誉）。`
        : changes.length > 0
          ? `已从 Liquipedia 同步 ${year} 年 ${parsedAwards.length} 项 HLTV MVP（匹配 ${matchedPlayers} 名选手，更新 ${changes.length} 项荣誉等级）。`
          : `已校验 Liquipedia ${year} 年 ${parsedAwards.length} 项 HLTV MVP（匹配 ${matchedPlayers} 名选手），当前候选池 MVP 荣誉均已为最新！`;

    return {
      ok: true,
      status: 'synced',
      source: 'liquipedia_hltv_mvp',
      year,
      pageTimestamp,
      totalAwardsParsed: parsedAwards.length,
      matchedPlayers,
      addedCount,
      changes,
      message: summary,
      updatedPlayers,
    };
  } catch (err) {
    const detail =
      err instanceof Error
        ? err.name === 'AbortError'
          ? '请求超时（10 秒）'
          : err.message
        : '网络异常';
    return {
      ok: false,
      status: 'error',
      source: 'liquipedia_hltv_mvp',
      year,
      totalAwardsParsed: 0,
      matchedPlayers: 0,
      addedCount: 0,
      changes: [],
      message: `在线同步 Liquipedia HLTV MVP 失败（${detail}），已保留当前荣誉数据。`,
      updatedPlayers: players,
    };
  }
}
