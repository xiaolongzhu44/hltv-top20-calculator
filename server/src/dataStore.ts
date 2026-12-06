import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DataSourceMode, DataSourceStatus, PlayerRecord } from '../../shared/types';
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

export class PlayerDataStore {
  private snapshotPath: string;
  private snapshotPlayers: PlayerRecord[] = [];
  private currentPlayers: PlayerRecord[] = [];
  private dataSource: DataSourceStatus;

  constructor(snapshotPath?: string) {
    this.snapshotPath = resolveSnapshotPath(snapshotPath);
    this.dataSource = {
      mode: 'snapshot',
      label: '官方快照 (2025-2026)',
      lastUpdated: new Date().toISOString(),
      playerCount: 0,
      hltvReachable: null,
      lastSyncStatus: 'idle',
      snapshotVersion: '2025-2026-verified',
    };
    this.loadSnapshot();
  }

  public getSnapshotPath(): string {
    return this.snapshotPath;
  }

  public loadSnapshot(): PlayerRecord[] {
    if (!fs.existsSync(this.snapshotPath)) {
      this.snapshotPlayers = [];
      this.currentPlayers = [];
      this.dataSource = {
        ...this.dataSource,
        playerCount: 0,
        lastSyncMessage: `快照文件尚未就绪: ${this.snapshotPath}`,
      };
      return [];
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
        : '2025-2026-verified';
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
      label: '官方快照 (2025-2026)',
      lastUpdated: updatedAt,
      playerCount: this.currentPlayers.length,
      hltvReachable: this.dataSource.hltvReachable,
      lastSyncStatus: this.dataSource.lastSyncStatus ?? 'idle',
      lastSyncMessage: this.dataSource.lastSyncMessage,
      snapshotVersion: version,
    };

    return this.currentPlayers;
  }

  public ensureLoaded(): PlayerRecord[] {
    if (this.currentPlayers.length === 0 && fs.existsSync(this.snapshotPath)) {
      this.loadSnapshot();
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
      mode: 'hltv_live',
      label: 'HLTV 实时数据',
      lastUpdated: new Date().toISOString(),
      playerCount: this.currentPlayers.length,
      hltvReachable: true,
      lastSyncStatus: 'synced',
      lastSyncMessage: message,
    };
  }

  public recordSyncStatus(
    status: 'cloudflare_protected' | 'error',
    hltvReachable: boolean,
    message: string,
  ): void {
    this.ensureLoaded();
    this.dataSource = {
      ...this.dataSource,
      hltvReachable,
      lastSyncStatus: status,
      lastSyncMessage: message,
      playerCount: this.currentPlayers.length,
    };
  }

  public applyImport(
    incoming: PlayerRecord[],
    mode: 'merge' | 'replace',
    message: string,
  ): PlayerRecord[] {
    this.ensureLoaded();
    this.currentPlayers = mergePlayers(this.currentPlayers, incoming, mode);
    const nextMode: DataSourceMode =
      mode === 'replace' ? 'custom_import' : 'merged';
    this.dataSource = {
      ...this.dataSource,
      mode: nextMode,
      label:
        mode === 'replace' ? '自定义导入数据' : '官方快照 + 自定义导入',
      lastUpdated: new Date().toISOString(),
      playerCount: this.currentPlayers.length,
      lastSyncMessage: message,
    };
    return this.currentPlayers;
  }

  public resetToSnapshot(): PlayerRecord[] {
    return this.loadSnapshot();
  }
}
