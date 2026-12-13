import type { OpenSyncChange, PlayerRecord } from '../../shared/types';

export interface TeamMeta {
  team: string;
  teamTag: string;
  teamColor: string;
}

export interface VrsTeamEntry {
  standing: number;
  points: number;
  teamName: string;
  roster: string[];
}

export interface OpenSyncResult {
  ok: boolean;
  status: 'synced' | 'partial' | 'error';
  message: string;
  vrsFile?: string;
  rostersUpdated: number;
  portraitsUpdated: number;
  changes: OpenSyncChange[];
  updatedPlayers: PlayerRecord[];
}

const VRS_CONTENTS_API_2026 =
  'https://api.github.com/repos/ValveSoftware/counter-strike_regional_standings/contents/live/2026';

const VRS_TREE_WEB_2026 =
  'https://github.com/ValveSoftware/counter-strike_regional_standings/tree/main/live/2026';

const VRS_RAW_BASE_2026 =
  'https://raw.githubusercontent.com/ValveSoftware/counter-strike_regional_standings/main/live/2026';

const LIQUIPEDIA_API_URL = 'https://liquipedia.net/counterstrike/api.php';

const POLITE_USER_AGENT =
  'HLTV-Top20-Calculator/1.1 (+https://github.com/xiaolongzhu44/hltv-top20-calculator)';

export const TEAM_METADATA_MAP: Record<string, TeamMeta> = {
  mouz: { team: 'MOUZ', teamTag: 'MOUZ', teamColor: '#ef4444' },
  vitality: { team: 'Team Vitality', teamTag: 'VIT', teamColor: '#eab308' },
  'team vitality': { team: 'Team Vitality', teamTag: 'VIT', teamColor: '#eab308' },
  furia: { team: 'FURIA', teamTag: 'FUR', teamColor: '#14b8a6' },
  aurora: { team: 'Aurora Gaming', teamTag: 'AUR', teamColor: '#6366f1' },
  'aurora gaming': { team: 'Aurora Gaming', teamTag: 'AUR', teamColor: '#6366f1' },
  spirit: { team: 'Team Spirit', teamTag: 'TS', teamColor: '#38bdf8' },
  'team spirit': { team: 'Team Spirit', teamTag: 'TS', teamColor: '#38bdf8' },
  betboom: { team: 'BetBoom', teamTag: 'BB', teamColor: '#ec4899' },
  falcons: { team: 'Team Falcons', teamTag: 'FLC', teamColor: '#10b981' },
  'team falcons': { team: 'Team Falcons', teamTag: 'FLC', teamColor: '#10b981' },
  g2: { team: 'G2 Esports', teamTag: 'G2', teamColor: '#e11d48' },
  'g2 esports': { team: 'G2 Esports', teamTag: 'G2', teamColor: '#e11d48' },
  'natus vincere': { team: 'Natus Vincere', teamTag: 'NAVI', teamColor: '#facc15' },
  navi: { team: 'Natus Vincere', teamTag: 'NAVI', teamColor: '#facc15' },
  astralis: { team: 'Astralis', teamTag: 'AST', teamColor: '#dc2626' },
  'ninjas in pyjamas': { team: 'Ninjas in Pyjamas', teamTag: 'NIP', teamColor: '#a3e635' },
  nip: { team: 'Ninjas in Pyjamas', teamTag: 'NIP', teamColor: '#a3e635' },
  parivision: { team: 'PARIVISION', teamTag: 'PARI', teamColor: '#38bdf8' },
  'the mongolz': { team: 'The MongolZ', teamTag: 'MGLZ', teamColor: '#a855f7' },
  mongolz: { team: 'The MongolZ', teamTag: 'MGLZ', teamColor: '#a855f7' },
  heroic: { team: 'HEROIC', teamTag: 'HERO', teamColor: '#f43f5e' },
  mibr: { team: 'MIBR', teamTag: 'MIBR', teamColor: '#eab308' },
  faze: { team: 'FaZe Clan', teamTag: 'FAZE', teamColor: '#f97316' },
  'faze clan': { team: 'FaZe Clan', teamTag: 'FAZE', teamColor: '#f97316' },
  liquid: { team: 'Team Liquid', teamTag: 'TL', teamColor: '#2563eb' },
  'team liquid': { team: 'Team Liquid', teamTag: 'TL', teamColor: '#2563eb' },
  'eternal fire': { team: 'Eternal Fire', teamTag: 'EF', teamColor: '#f97316' },
  '100 thieves': { team: '100 Thieves', teamTag: '100T', teamColor: '#dc2626' },
  'virtus.pro': { team: 'Virtus.pro', teamTag: 'VP', teamColor: '#f97316' },
  complexity: { team: 'Complexity', teamTag: 'COL', teamColor: '#2563eb' },
  gamerlegion: { team: 'GamerLegion', teamTag: 'GL', teamColor: '#0ea5e9' },
  fnatic: { team: 'fnatic', teamTag: 'FNC', teamColor: '#f97316' },
  b8: { team: 'B8', teamTag: 'B8', teamColor: '#22d3ee' },
  '3dmax': { team: '3DMAX', teamTag: '3DM', teamColor: '#ef4444' },
  pain: { team: 'paiN Gaming', teamTag: 'PAIN', teamColor: '#dc2626' },
  'pain gaming': { team: 'paiN Gaming', teamTag: 'PAIN', teamColor: '#dc2626' },
  m80: { team: 'M80', teamTag: 'M80', teamColor: '#22c55e' },
  legacy: { team: 'Legacy', teamTag: 'LGC', teamColor: '#facc15' },
  nemiga: { team: 'Nemiga', teamTag: 'NEM', teamColor: '#38bdf8' },
  '1win': { team: '1win', teamTag: '1WIN', teamColor: '#3b82f6' },
  fut: { team: 'FUT', teamTag: 'FUT', teamColor: '#94a3b8' },
  '9z': { team: '9z', teamTag: '9Z', teamColor: '#8b5cf6' },
  saw: { team: 'SAW', teamTag: 'SAW', teamColor: '#ef4444' },
  big: { team: 'BIG', teamTag: 'BIG', teamColor: '#cbd5e1' },
  ence: { team: 'ENCE', teamTag: 'ENCE', teamColor: '#fb923c' },
  cloud9: { team: 'Cloud9', teamTag: 'C9', teamColor: '#38bdf8' },
  og: { team: 'OG', teamTag: 'OG', teamColor: '#3b82f6' },
  imperial: { team: 'Imperial', teamTag: 'IMP', teamColor: '#22c55e' },
};

const FALLBACK_COLORS = [
  '#38bdf8',
  '#818cf8',
  '#2dd4bf',
  '#f59e0b',
  '#f43f5e',
  '#a78bfa',
  '#10b981',
];

export function normalizeTeamKey(teamName: string): string {
  return teamName.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function resolveTeamMetadata(
  rawTeamName: string,
  fallbackColor?: string,
): TeamMeta {
  const key = normalizeTeamKey(rawTeamName);
  if (TEAM_METADATA_MAP[key]) {
    return TEAM_METADATA_MAP[key];
  }

  const trimmed = rawTeamName.trim() || 'Unknown';
  const cleanedTag =
    trimmed
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 4)
      .toUpperCase() || 'CS2';

  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  const color = fallbackColor || FALLBACK_COLORS[hash % FALLBACK_COLORS.length];

  return {
    team: trimmed,
    teamTag: cleanedTag,
    teamColor: color,
  };
}

export function parseValveVrsMarkdown(markdown: string): {
  teams: VrsTeamEntry[];
  playerToTeam: Map<string, VrsTeamEntry>;
} {
  const teams: VrsTeamEntry[] = [];
  const playerToTeam = new Map<string, VrsTeamEntry>();

  const lines = markdown.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith('|')) continue;

    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());

    if (cells.length < 4) continue;

    const standing = Number.parseInt(cells[0], 10);
    const points = Number.parseInt(cells[1], 10);
    const teamName = cells[2];
    const rosterRaw = cells[3];

    if (!Number.isFinite(standing) || !Number.isFinite(points) || !teamName || !rosterRaw) {
      continue;
    }

    const roster = rosterRaw
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name.length > 0);

    if (roster.length === 0) continue;

    const entry: VrsTeamEntry = {
      standing,
      points,
      teamName,
      roster,
    };
    teams.push(entry);

    for (const playerNick of roster) {
      const key = playerNick.toLowerCase();
      if (!playerToTeam.has(key)) {
        playerToTeam.set(key, entry);
      }
    }
  }

  return { teams, playerToTeam };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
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
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': POLITE_USER_AGENT,
        Accept: 'text/html, text/plain, text/markdown, */*',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

interface GitHubContentItem {
  name: string;
  download_url?: string;
}

export function extractLatestVrsFilenameFromHtml(html: string): string | null {
  const matches = html.match(/standings_global_\d{4}_\d{2}_\d{2}\.md/gi);
  if (!matches || matches.length === 0) return null;
  const uniqueSorted = Array.from(
    new Set(matches.map((m) => m.toLowerCase())),
  ).sort((a, b) => b.localeCompare(a));
  return uniqueSorted[0] ?? null;
}

export async function fetchLatestValveVrs(): Promise<{
  fileName: string;
  markdown: string;
}> {
  let apiError: unknown = null;

  // Primary: GitHub Contents API
  try {
    const files = await fetchJsonWithTimeout<GitHubContentItem[]>(
      VRS_CONTENTS_API_2026,
      6000,
    );

    const globalFiles = files
      .filter((f) => /^standings_global_.*\.md$/i.test(f.name) && Boolean(f.download_url))
      .sort((a, b) => b.name.localeCompare(a.name));

    const latest = globalFiles[0];
    if (latest?.download_url) {
      const markdown = await fetchTextWithTimeout(latest.download_url, 7000);
      return {
        fileName: latest.name,
        markdown,
      };
    }
  } catch (err) {
    apiError = err;
  }

  // Rate-limit-proof fallback: public GitHub tree HTML + raw.githubusercontent.com
  const treeHtml = await fetchTextWithTimeout(VRS_TREE_WEB_2026, 7000);
  const latestFileName = extractLatestVrsFilenameFromHtml(treeHtml);
  if (!latestFileName) {
    const reason = apiError instanceof Error ? apiError.message : '未找到 standings_global_*.md';
    throw new Error(`无法获取最新 Valve VRS 文件列表（${reason}）`);
  }

  const rawUrl = `${VRS_RAW_BASE_2026}/${latestFileName}`;
  const markdown = await fetchTextWithTimeout(rawUrl, 7000);
  return {
    fileName: latestFileName,
    markdown,
  };
}

interface LiquipediaImageResponse {
  query?: {
    pages?: Record<
      string,
      {
        original?: {
          source?: string;
        };
      }
    >;
  };
}

export async function fetchLiquipediaPortrait(
  nickname: string,
): Promise<string | undefined> {
  const url = `${LIQUIPEDIA_API_URL}?action=query&titles=${encodeURIComponent(
    nickname,
  )}&prop=pageimages&piprop=original&format=json&redirects=1`;
  try {
    const data = await fetchJsonWithTimeout<LiquipediaImageResponse>(url, 3500);
    const pages = data?.query?.pages;
    if (!pages) return undefined;
    for (const page of Object.values(pages)) {
      const src = page?.original?.source;
      if (typeof src === 'string' && src.startsWith('https://liquipedia.net/')) {
        return src;
      }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function applyVrsToPlayers(
  players: PlayerRecord[],
  playerToTeam: Map<string, VrsTeamEntry>,
): {
  updatedPlayers: PlayerRecord[];
  changes: OpenSyncChange[];
  rostersUpdated: number;
} {
  const now = new Date().toISOString();
  const changes: OpenSyncChange[] = [];
  let rostersUpdated = 0;

  const updatedPlayers = players.map((player) => {
    const vrsEntry = playerToTeam.get(player.nickname.toLowerCase());
    if (!vrsEntry) {
      return { ...player };
    }

    const nextMeta = resolveTeamMetadata(vrsEntry.teamName);
    const currentMeta = resolveTeamMetadata(player.team, player.teamColor);

    const teamChanged =
      normalizeTeamKey(currentMeta.team) !== normalizeTeamKey(nextMeta.team) ||
      player.teamTag.toUpperCase() !== nextMeta.teamTag.toUpperCase();

    if (!teamChanged) {
      return { ...player };
    }

    rostersUpdated += 1;
    changes.push({
      nickname: player.nickname,
      field: 'team',
      from: `${player.team} (${player.teamTag})`,
      to: `${nextMeta.team} (${nextMeta.teamTag})`,
    });

    return {
      ...player,
      team: nextMeta.team,
      teamTag: nextMeta.teamTag,
      teamColor: nextMeta.teamColor,
      updatedAt: now,
    };
  });

  return { updatedPlayers, changes, rostersUpdated };
}

export async function syncFromOpenSources(
  players: PlayerRecord[],
  options?: {
    skipLiquipedia?: boolean;
    vrsLoader?: () => Promise<{ fileName: string; markdown: string }>;
    portraitLoader?: (nickname: string) => Promise<string | undefined>;
  },
): Promise<OpenSyncResult> {
  try {
    const loadVrs = options?.vrsLoader ?? fetchLatestValveVrs;
    const { fileName, markdown } = await loadVrs();
    const { teams, playerToTeam } = parseValveVrsMarkdown(markdown);

    if (teams.length === 0) {
      return {
        ok: false,
        status: 'error',
        message: `Valve VRS 文件 ${fileName} 未解析出有效战队阵容，已保持当前数据不变。`,
        vrsFile: fileName,
        rostersUpdated: 0,
        portraitsUpdated: 0,
        changes: [],
        updatedPlayers: players,
      };
    }

    const { updatedPlayers, changes, rostersUpdated } = applyVrsToPlayers(
      players,
      playerToTeam,
    );

    let portraitsUpdated = 0;
    let liquipediaPartial = false;

    if (!options?.skipLiquipedia) {
      const missingPortraitPlayers = updatedPlayers
        .filter((p) => !p.photoUrl || p.photoUrl.trim().length === 0)
        .slice(0, 4);

      const loadPortrait = options?.portraitLoader ?? fetchLiquipediaPortrait;
      for (const player of missingPortraitPlayers) {
        try {
          const photo = await loadPortrait(player.nickname);
          if (photo) {
            player.photoUrl = photo;
            portraitsUpdated += 1;
            changes.push({
              nickname: player.nickname,
              field: 'photoUrl',
              from: '(无头像)',
              to: 'Liquipedia 官方肖像',
            });
          }
        } catch {
          liquipediaPartial = true;
        }
      }
    }

    const summaryParts: string[] = [
      `已同步 Valve 官方 VRS（${fileName}，解析 ${teams.length} 支战队）`,
    ];
    if (rostersUpdated > 0) {
      summaryParts.push(`更新 ${rostersUpdated} 名选手最新战队阵容`);
    } else {
      summaryParts.push('当前全部选手战队阵容均已为最新');
    }
    if (portraitsUpdated > 0) {
      summaryParts.push(`通过 Liquipedia 补全 ${portraitsUpdated} 张肖像`);
    }

    return {
      ok: true,
      status: liquipediaPartial ? 'partial' : 'synced',
      message: `${summaryParts.join('，')}。`,
      vrsFile: fileName,
      rostersUpdated,
      portraitsUpdated,
      changes,
      updatedPlayers,
    };
  } catch (err) {
    const detail =
      err instanceof Error
        ? err.name === 'AbortError'
          ? '请求超时'
          : err.message
        : '网络异常';
    return {
      ok: false,
      status: 'error',
      message: `同步 Valve VRS 公开数据源失败（${detail}），已保留当前选手数据。`,
      rostersUpdated: 0,
      portraitsUpdated: 0,
      changes: [],
      updatedPlayers: players,
    };
  }
}
