import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  Accolade,
  BatchEventAccoladesRequest,
  DataSourceMode,
  DataSourceStatus,
  EventTier,
  ImportTargetSplit,
  PlayerRecord,
  UpdatePlayerAccoladesRequest,
} from '../../shared/types';
import { areSameEvent } from './accoladesSync';
import { mergePlayers } from './hltvParser';

function getCurrentDir(): string {
  // Support both CJS bundled output (__dirname) and ESM (import.meta.url)
  if (typeof __dirname === 'string' && __dirname.length > 0) {
    return __dirname;
  }
  try {
    if (typeof import.meta !== 'undefined' && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // Fallback below
  }
  return process.cwd();
}

export const DEFAULT_SNAPSHOT_PATH = path.resolve(
  getCurrentDir(),
  '../../data/players-snapshot.json',
);

export function resolveSnapshotPath(dataFilePath?: string): string {
  if (dataFilePath && dataFilePath.trim().length > 0) {
    return path.resolve(dataFilePath.trim());
  }
  if (process.env.DATA_FILE_PATH && process.env.DATA_FILE_PATH.trim().length > 0) {
    return path.resolve(process.env.DATA_FILE_PATH.trim());
  }

  const candidates = [
    DEFAULT_SNAPSHOT_PATH,
    path.resolve(process.cwd(), 'data/players-snapshot.json'),
    path.resolve(process.cwd(), '../data/players-snapshot.json'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return DEFAULT_SNAPSHOT_PATH;
}

export function resolveWritableDataPath(writableDataPath?: string): string | null {
  if (writableDataPath && writableDataPath.trim().length > 0) {
    return path.resolve(writableDataPath.trim());
  }
  if (
    process.env.DATA_WRITABLE_PATH &&
    process.env.DATA_WRITABLE_PATH.trim().length > 0
  ) {
    return path.resolve(process.env.DATA_WRITABLE_PATH.trim());
  }
  return null;
}

const MODE_LABELS: Record<DataSourceMode, string> = {
  snapshot: '2026 官方基线快照',
  open_sync: 'Valve VRS 实时阵容',
  hltv_capture: 'HLTV 实时采集',
  live_hltv: 'HLTV 实时同步',
  custom_import: '自定义导入',
};

export const SNAPSHOT_VERSION = '2026-12-14-sg-major';

interface PersistedOverrideFile {
  baseSnapshotVersion?: string;
  savedAt: string;
  dataSource: Partial<DataSourceStatus>;
  players: PlayerRecord[];
}

export class PlayerDataStore {
  private snapshotPath: string;
  private writableDataPath: string | null;
  private currentSnapshotVersion: string = SNAPSHOT_VERSION;
  private snapshotPlayers: PlayerRecord[] = [];
  private currentPlayers: PlayerRecord[] = [];
  private dataSource: DataSourceStatus;

  constructor(snapshotPath?: string, writableDataPath?: string) {
    this.snapshotPath = resolveSnapshotPath(snapshotPath);
    this.writableDataPath = resolveWritableDataPath(writableDataPath);
    this.dataSource = {
      mode: 'snapshot',
      label: MODE_LABELS.snapshot,
      lastUpdated: new Date().toISOString(),
      playerCount: 0,
      hltvReachable: null,
      lastSyncStatus: 'idle',
      snapshotVersion: SNAPSHOT_VERSION,
    };
    this.loadSnapshot(true);
  }

  public getSnapshotPath(): string {
    return this.snapshotPath;
  }

  public getWritableDataPath(): string | null {
    return this.writableDataPath;
  }

  private persistWritableData(): void {
    if (!this.writableDataPath) return;
    try {
      const dir = path.dirname(this.writableDataPath);
      fs.mkdirSync(dir, { recursive: true });
      const payload: PersistedOverrideFile = {
        baseSnapshotVersion: this.currentSnapshotVersion,
        savedAt: new Date().toISOString(),
        dataSource: {
          ...this.dataSource,
          snapshotVersion: this.currentSnapshotVersion,
          playerCount: this.currentPlayers.length,
        },
        players: this.currentPlayers,
      };
      const tmpPath = `${this.writableDataPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
      fs.renameSync(tmpPath, this.writableDataPath);
    } catch {
      // Do not crash requests if disk persistence fails
    }
  }

  private clearWritableData(): void {
    if (!this.writableDataPath) return;
    try {
      if (fs.existsSync(this.writableDataPath)) {
        fs.unlinkSync(this.writableDataPath);
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  private tryLoadWritableOverride(): boolean {
    if (!this.writableDataPath || !fs.existsSync(this.writableDataPath)) {
      return false;
    }
    try {
      const raw = fs.readFileSync(this.writableDataPath, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedOverrideFile | PlayerRecord[];

      // Only load persisted overrides whose baseSnapshotVersion matches the
      // current built-in snapshot version; discard stale overrides from older
      // app releases (e.g. v1.1.0) so upgraded MVPs/rosters/Rating 3.0 take effect.
      const savedVersion = !Array.isArray(parsed)
        ? (parsed?.baseSnapshotVersion ?? parsed?.dataSource?.snapshotVersion)
        : undefined;

      if (!savedVersion || savedVersion !== this.currentSnapshotVersion) {
        this.clearWritableData();
        return false;
      }

      const players = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.players)
          ? parsed.players
          : [];
      if (players.length === 0) {
        this.clearWritableData();
        return false;
      }

      this.currentPlayers = players.map((p) => ({ ...p }));
      if (!Array.isArray(parsed) && parsed.dataSource) {
        const mode = parsed.dataSource.mode ?? 'custom_import';
        this.dataSource = {
          ...this.dataSource,
          ...parsed.dataSource,
          mode,
          label: parsed.dataSource.label ?? MODE_LABELS[mode] ?? MODE_LABELS.custom_import,
          snapshotVersion: this.currentSnapshotVersion,
          playerCount: this.currentPlayers.length,
        };
      } else {
        this.dataSource = {
          ...this.dataSource,
          mode: 'custom_import',
          label: MODE_LABELS.custom_import,
          snapshotVersion: this.currentSnapshotVersion,
          playerCount: this.currentPlayers.length,
        };
      }
      return true;
    } catch {
      this.clearWritableData();
      return false;
    }
  }

  public loadSnapshot(allowWritableOverride = false): PlayerRecord[] {
    if (!fs.existsSync(this.snapshotPath)) {
      this.snapshotPlayers = [];
      this.currentPlayers = [];
      this.dataSource = {
        ...this.dataSource,
        mode: 'snapshot',
        label: MODE_LABELS.snapshot,
        playerCount: 0,
        lastSyncMessage: `快照文件尚未就绪: ${this.snapshotPath}`,
      };
      if (allowWritableOverride) {
        this.tryLoadWritableOverride();
      }
      return this.currentPlayers;
    }

    const raw = fs.readFileSync(this.snapshotPath, 'utf-8');
    const parsed = JSON.parse(raw) as
      | PlayerRecord[]
      | { players: PlayerRecord[]; version?: string; updatedAt?: string };

    const players: PlayerRecord[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.players)
        ? parsed.players
        : [];

    const version =
      !Array.isArray(parsed) && typeof parsed?.version === 'string'
        ? parsed.version
        : !Array.isArray(parsed) &&
            typeof (parsed as { snapshotVersion?: string })?.snapshotVersion === 'string'
          ? (parsed as { snapshotVersion?: string }).snapshotVersion!
          : SNAPSHOT_VERSION;
    this.currentSnapshotVersion = version;
    const updatedAt =
      !Array.isArray(parsed) && typeof parsed?.updatedAt === 'string'
        ? parsed.updatedAt
        : fs.statSync(this.snapshotPath).mtime.toISOString();

    this.snapshotPlayers = players.map((p) => ({
      ...p,
      source: p.source ?? 'snapshot',
    }));
    this.currentPlayers = this.snapshotPlayers.map((p) => ({ ...p }));
    this.dataSource = {
      mode: 'snapshot',
      label: MODE_LABELS.snapshot,
      lastUpdated: updatedAt,
      playerCount: this.currentPlayers.length,
      hltvReachable: this.dataSource.hltvReachable,
      lastSyncStatus: 'idle',
      snapshotVersion: version,
    };

    if (allowWritableOverride) {
      this.tryLoadWritableOverride();
    }

    return this.currentPlayers;
  }

  public ensureLoaded(): PlayerRecord[] {
    if (this.currentPlayers.length === 0 && fs.existsSync(this.snapshotPath)) {
      this.loadSnapshot(true);
    }
    return this.currentPlayers;
  }

  public getPlayers(): PlayerRecord[] {
    return this.ensureLoaded();
  }

  public getDataSource(): DataSourceStatus {
    this.ensureLoaded();
    return {
      ...this.dataSource,
      playerCount: this.currentPlayers.length,
    };
  }

  public applyLiveSyncSuccess(incoming: PlayerRecord[], message: string): void {
    this.ensureLoaded();
    this.currentPlayers = mergePlayers(this.currentPlayers, incoming, 'merge');
    this.dataSource = {
      ...this.dataSource,
      mode: 'live_hltv',
      label: MODE_LABELS.live_hltv,
      lastUpdated: new Date().toISOString(),
      playerCount: this.currentPlayers.length,
      hltvReachable: true,
      lastSyncStatus: 'synced',
      lastSyncMessage: message,
    };
    this.persistWritableData();
  }

  public applyOpenSync(
    updatedPlayers: PlayerRecord[],
    meta: {
      status: 'synced' | 'partial';
      vrsFile?: string;
      rostersUpdated: number;
      message: string;
    },
  ): PlayerRecord[] {
    this.ensureLoaded();
    this.currentPlayers = updatedPlayers.map((p) => ({ ...p }));
    this.dataSource = {
      ...this.dataSource,
      mode:
        this.dataSource.mode === 'hltv_capture'
          ? 'hltv_capture'
          : 'open_sync',
      label:
        this.dataSource.mode === 'hltv_capture'
          ? MODE_LABELS.hltv_capture
          : MODE_LABELS.open_sync,
      lastUpdated: new Date().toISOString(),
      playerCount: this.currentPlayers.length,
      lastSyncStatus: meta.status,
      lastSyncMessage: meta.message,
      vrsStandingsFile: meta.vrsFile ?? this.dataSource.vrsStandingsFile,
      syncedRostersCount: meta.rostersUpdated,
    };
    this.persistWritableData();
    return this.currentPlayers;
  }

  public applyAccoladesSync(
    updatedPlayers: PlayerRecord[],
    meta: {
      message: string;
    },
  ): PlayerRecord[] {
    this.ensureLoaded();
    this.currentPlayers = updatedPlayers.map((p) => ({ ...p }));
    const preserveCapture = this.dataSource.mode === 'hltv_capture';
    this.dataSource = {
      ...this.dataSource,
      mode: preserveCapture ? 'hltv_capture' : 'open_sync',
      label: preserveCapture ? MODE_LABELS.hltv_capture : MODE_LABELS.open_sync,
      lastUpdated: new Date().toISOString(),
      playerCount: this.currentPlayers.length,
      lastSyncStatus: 'synced',
      lastSyncMessage: meta.message,
    };
    this.persistWritableData();
    return this.currentPlayers;
  }

  public updatePlayerAccolades(
    playerIdOrNick: string,
    patch: UpdatePlayerAccoladesRequest,
  ): { updatedPlayer: PlayerRecord; players: PlayerRecord[] } | null {
    this.ensureLoaded();
    const targetKey = playerIdOrNick.trim().toLowerCase();
    const idx = this.currentPlayers.findIndex(
      (p) =>
        p.id.toLowerCase() === targetKey ||
        p.nickname.toLowerCase() === targetKey,
    );
    if (idx === -1) return null;

    const validTiers: EventTier[] = ['major', 'super_elite', 'elite', 'big_event'];
    const sanitizeList = (list: Accolade[]): Accolade[] =>
      list
        .filter((item) => item && typeof item.event === 'string' && item.event.trim().length > 0)
        .map((item) => {
          const tier: EventTier = validTiers.includes(item.tier)
            ? item.tier
            : 'big_event';
          const rating =
            typeof item.rating === 'number' && Number.isFinite(item.rating)
              ? Number(Math.max(0.5, Math.min(2.2, item.rating)).toFixed(2))
              : 1.25;
          return {
            event: item.event.trim(),
            tier,
            rating,
          };
        });

    const current = this.currentPlayers[idx];
    const nextPlayer: PlayerRecord = {
      ...current,
      mvps: patch.mvps !== undefined ? sanitizeList(patch.mvps) : current.mvps,
      evps: patch.evps !== undefined ? sanitizeList(patch.evps) : current.evps,
      updatedAt: new Date().toISOString(),
    };

    this.currentPlayers = this.currentPlayers.map((p, i) =>
      i === idx ? nextPlayer : p,
    );

    const nextMode: DataSourceMode =
      this.dataSource.mode === 'snapshot' ? 'custom_import' : this.dataSource.mode;
    this.dataSource = {
      ...this.dataSource,
      mode: nextMode,
      label: MODE_LABELS[nextMode],
      lastUpdated: new Date().toISOString(),
      playerCount: this.currentPlayers.length,
      lastSyncStatus: 'synced',
      lastSyncMessage: `已更新 ${nextPlayer.nickname} 的个人荣誉（${nextPlayer.mvps.length} MVP / ${nextPlayer.evps.length} EVP）。`,
    };
    this.persistWritableData();

    return {
      updatedPlayer: nextPlayer,
      players: this.currentPlayers,
    };
  }

  public applyBatchEventAccolades(
    req: BatchEventAccoladesRequest,
  ): { updatedPlayers: string[]; players: PlayerRecord[] } {
    this.ensureLoaded();
    const eventName = req.event.trim();
    const validTiers: EventTier[] = ['major', 'super_elite', 'elite', 'big_event'];
    const tier: EventTier = validTiers.includes(req.tier) ? req.tier : 'big_event';

    const now = new Date().toISOString();
    const updatedNames: string[] = [];

    const evpMap = new Map<string, number | undefined>();
    for (const entry of req.evpEntries ?? []) {
      if (entry && typeof entry.playerId === 'string' && entry.playerId.trim().length > 0) {
        evpMap.set(entry.playerId.trim().toLowerCase(), entry.rating);
      }
    }

    const mvpKey = req.mvpPlayerId?.trim().toLowerCase();

    const upsertByEvent = (list: Accolade[], accolade: Accolade): Accolade[] => {
      const next = list.map((item) => ({ ...item }));
      const existingIdx = next.findIndex((item) => areSameEvent(item.event, accolade.event));
      if (existingIdx !== -1) {
        next[existingIdx] = accolade;
      } else {
        next.unshift(accolade);
      }
      return next;
    };

    this.currentPlayers = this.currentPlayers.map((player) => {
      const idKey = player.id.toLowerCase();
      const nickKey = player.nickname.toLowerCase();
      const isMvp = Boolean(mvpKey && (idKey === mvpKey || nickKey === mvpKey));
      const evpMatchedKey = evpMap.has(idKey)
        ? idKey
        : evpMap.has(nickKey)
          ? nickKey
          : undefined;

      if (!isMvp && !evpMatchedKey) {
        return player;
      }

      let nextMvps = player.mvps;
      let nextEvps = player.evps;

      if (isMvp) {
        const ratingVal =
          typeof req.mvpRating === 'number' && Number.isFinite(req.mvpRating)
            ? Number(Math.max(0.5, Math.min(2.2, req.mvpRating)).toFixed(2))
            : Number(
                Math.max(
                  1.2,
                  Math.min(1.65, (player.stats.rating30 ?? player.stats.rating21) + 0.05),
                ).toFixed(2),
              );
        nextMvps = upsertByEvent(nextMvps, {
          event: eventName,
          tier,
          rating: ratingVal,
        });
        // Avoid holding both MVP and EVP for the exact same tournament
        nextEvps = nextEvps.filter((item) => !areSameEvent(item.event, eventName));
      } else if (evpMatchedKey !== undefined) {
        const rawEvpRating = evpMap.get(evpMatchedKey);
        const ratingVal =
          typeof rawEvpRating === 'number' && Number.isFinite(rawEvpRating)
            ? Number(Math.max(0.5, Math.min(2.2, rawEvpRating)).toFixed(2))
            : Number(
                Math.max(
                  1.12,
                  Math.min(1.55, (player.stats.rating30 ?? player.stats.rating21) + 0.02),
                ).toFixed(2),
              );
        nextEvps = upsertByEvent(nextEvps, {
          event: eventName,
          tier,
          rating: ratingVal,
        });
      }

      updatedNames.push(player.nickname);
      return {
        ...player,
        mvps: nextMvps,
        evps: nextEvps,
        updatedAt: now,
      };
    });

    if (updatedNames.length > 0) {
      const nextMode: DataSourceMode =
        this.dataSource.mode === 'snapshot' ? 'custom_import' : this.dataSource.mode;
      this.dataSource = {
        ...this.dataSource,
        mode: nextMode,
        label: MODE_LABELS[nextMode],
        lastUpdated: now,
        playerCount: this.currentPlayers.length,
        lastSyncStatus: 'synced',
        lastSyncMessage: `已保存赛事「${eventName}」荣誉并更新 ${updatedNames.length} 名选手。`,
      };
      this.persistWritableData();
    }

    return {
      updatedPlayers: updatedNames,
      players: this.currentPlayers,
    };
  }

  public recordSyncStatus(
    status: 'cloudflare_protected' | 'error',
    hltvReachable: boolean | null,
    message: string,
  ): void {
    this.ensureLoaded();
    this.dataSource = {
      ...this.dataSource,
      hltvReachable: hltvReachable ?? this.dataSource.hltvReachable,
      lastSyncStatus: status,
      lastSyncMessage: message,
      playerCount: this.currentPlayers.length,
    };
  }

  public applyImport(
    incoming: PlayerRecord[],
    mode: 'merge' | 'replace',
    message: string,
    meta?: {
      formatDetected?: 'json' | 'csv' | 'html' | 'hltv-rows';
      targetSplit?: ImportTargetSplit;
    },
  ): PlayerRecord[] {
    this.ensureLoaded();
    this.currentPlayers = mergePlayers(this.currentPlayers, incoming, mode);

    const isHltvCapture = meta?.formatDetected === 'hltv-rows';
    const nextMode: DataSourceMode = isHltvCapture
      ? 'hltv_capture'
      : 'custom_import';

    const prevSplits = this.dataSource.capturedSplits ?? [];
    const nextSplits =
      meta?.targetSplit && (isHltvCapture || meta?.formatDetected === 'html')
        ? Array.from(new Set([...prevSplits, meta.targetSplit]))
        : prevSplits.length > 0
          ? prevSplits
          : undefined;

    this.dataSource = {
      ...this.dataSource,
      mode: nextMode,
      label: MODE_LABELS[nextMode],
      lastUpdated: new Date().toISOString(),
      playerCount: this.currentPlayers.length,
      lastSyncStatus: 'synced',
      lastSyncMessage: message,
      capturedSplits: nextSplits,
    };
    this.persistWritableData();
    return this.currentPlayers;
  }

  public resetToSnapshot(): PlayerRecord[] {
    this.clearWritableData();
    return this.loadSnapshot(false);
  }
}
