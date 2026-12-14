import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { calculateTop20 } from '../../shared/scoring';
import type {
  BatchEventAccoladesRequest,
  CalculationFilters,
  ImportPlayersRequest,
  ImportPlayersResponse,
  OpenSyncResponse,
  PlayerOverride,
  PlayerRecord,
  SyncAccoladesResponse,
  SyncHltvResponse,
  Top20Weights,
  UpdateAccoladesResponse,
  UpdatePlayerAccoladesRequest,
} from '../../shared/types';
import { fetchAndSyncLiquipediaAccolades } from './accoladesSync';
import { PlayerDataStore } from './dataStore';
import {
  detectFormat,
  filterToExistingPlayers,
  normalizeTargetSplit,
  parseCsvPlayers,
  parseHltvCapturedRows,
  parseHltvStatsHtml,
  parseJsonPlayers,
} from './hltvParser';
import { syncFromOpenSources } from './openSync';

const ALLOWED_PHOTO_HOSTS = new Set([
  'img-cdn.hltv.org',
  'static.hltv.org',
  'liquipedia.net',
]);

const HLTV_STATS_URL = 'https://www.hltv.org/stats/players';

const SPLIT_LABELS: Record<string, string> = {
  overall: '总榜 Rating 3.0',
  bigEvents: 'Big Events 大赛',
  majors: 'Major 赛事',
  arena: '淘汰赛/场馆',
  vsTop5: '对阵 Top 5',
  vsTop10: '对阵 Top 10',
  vsTop20: '对阵 Top 20',
};

function getCurrentDir(): string {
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

export const DEFAULT_CLIENT_DIST_DIR = path.resolve(
  getCurrentDir(),
  '../../client/dist',
);

export interface CreateAppOptions {
  store?: PlayerDataStore;
  clientDistDir?: string;
  dataFilePath?: string;
  writableDataPath?: string;
}

export function resolveClientDistDir(clientDistDir?: string): string | null {
  const explicit =
    clientDistDir !== undefined
      ? clientDistDir
      : process.env.CLIENT_DIST_DIR;

  if (explicit !== undefined) {
    const trimmed = explicit.trim();
    if (!trimmed) return null;
    const resolved = path.resolve(trimmed);
    return fs.existsSync(path.join(resolved, 'index.html')) ? resolved : null;
  }

  const candidates = [
    DEFAULT_CLIENT_DIST_DIR,
    path.resolve(process.cwd(), 'client/dist'),
    path.resolve(process.cwd(), '../client/dist'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }

  return null;
}

function isCloudflareBlocked(
  status: number,
  body: string,
  headers: Headers,
): boolean {
  if (status === 403 || status === 429 || status === 503) return true;
  if (headers.get('cf-mitigated') === 'challenge') return true;
  const lower = body.slice(0, 4000).toLowerCase();
  return (
    lower.includes('just a moment') ||
    lower.includes('challenge-platform') ||
    lower.includes('cf-browser-verification') ||
    lower.includes('attention required! | cloudflare')
  );
}

export function createApp(
  storeOrOptions?: PlayerDataStore | CreateAppOptions,
): Express {
  const isStoreInstance = storeOrOptions instanceof PlayerDataStore;
  const options: CreateAppOptions = isStoreInstance
    ? { store: storeOrOptions }
    : (storeOrOptions ?? {});

  const store =
    options.store ??
    new PlayerDataStore(options.dataFilePath, options.writableDataPath);
  const resolvedClientDistDir = resolveClientDistDir(options.clientDistDir);

  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  app.use(
    express.text({
      limit: '5mb',
      type: ['text/plain', 'text/csv', 'text/html'],
    }),
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    const players = store.getPlayers();
    res.json({
      ok: true,
      status: 'ok',
      version: '1.3.0',
      timestamp: new Date().toISOString(),
      playerCount: players.length,
      clientDistServing: Boolean(resolvedClientDistDir),
      dataSource: store.getDataSource(),
    });
  });

  app.get('/api/players', (_req: Request, res: Response) => {
    const players = store.getPlayers();
    res.json({
      players,
      dataSource: store.getDataSource(),
    });
  });

  app.post('/api/players/reset', (_req: Request, res: Response) => {
    const players = store.resetToSnapshot();
    res.json({
      ok: true,
      message: `已恢复为 2026 官方基线快照（共 ${players.length} 名选手）。`,
      players,
      dataSource: store.getDataSource(),
    });
  });

  app.post('/api/calculate', (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        weights?: Partial<Top20Weights>;
        filters?: CalculationFilters;
        overrides?: Record<string, PlayerOverride>;
        players?: PlayerRecord[];
      };

      const sourcePlayers =
        Array.isArray(body.players) && body.players.length > 0
          ? body.players
          : store.getPlayers();

      const result = calculateTop20(
        sourcePlayers,
        body.weights,
        body.filters,
        body.overrides,
      );

      res.json({
        ...result,
        dataSource: store.getDataSource(),
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : '计算失败',
      });
    }
  });

  app.post('/api/sync/open', async (_req: Request, res: Response) => {
    const currentPlayers = store.getPlayers();
    const syncResult = await syncFromOpenSources(currentPlayers);

    if (syncResult.ok && (syncResult.status === 'synced' || syncResult.status === 'partial')) {
      const players = store.applyOpenSync(syncResult.updatedPlayers, {
        status: syncResult.status,
        vrsFile: syncResult.vrsFile,
        rostersUpdated: syncResult.rostersUpdated,
        message: syncResult.message,
      });

      const response: OpenSyncResponse = {
        ok: true,
        status: syncResult.status,
        message: syncResult.message,
        vrsFile: syncResult.vrsFile,
        rostersUpdated: syncResult.rostersUpdated,
        portraitsUpdated: syncResult.portraitsUpdated,
        changes: syncResult.changes,
        dataSource: store.getDataSource(),
        players,
      };
      res.json(response);
      return;
    }

    store.recordSyncStatus('error', null, syncResult.message);
    const response: OpenSyncResponse = {
      ok: false,
      status: 'error',
      message: syncResult.message,
      vrsFile: syncResult.vrsFile,
      rostersUpdated: 0,
      portraitsUpdated: 0,
      changes: [],
      dataSource: store.getDataSource(),
      players: store.getPlayers(),
    };
    res.json(response);
  });

  app.post('/api/sync/accolades', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      year?: number;
      replaceMode?: 'merge' | 'authoritative';
    };
    const year =
      typeof body.year === 'number' && body.year >= 2013 && body.year <= 2030
        ? Math.round(body.year)
        : 2026;
    const replaceMode =
      body.replaceMode === 'authoritative' ? 'authoritative' : 'merge';

    const currentPlayers = store.getPlayers();
    const result = await fetchAndSyncLiquipediaAccolades(currentPlayers, {
      year,
      replaceMode,
    });

    if (result.ok) {
      const players = store.applyAccoladesSync(result.updatedPlayers, {
        message: result.message,
      });
      const response: SyncAccoladesResponse = {
        ok: true,
        status: 'synced',
        source: result.source,
        year: result.year,
        pageTimestamp: result.pageTimestamp,
        totalAwardsParsed: result.totalAwardsParsed,
        matchedPlayers: result.matchedPlayers,
        addedCount: result.addedCount,
        changes: result.changes,
        message: result.message,
        dataSource: store.getDataSource(),
        players,
      };
      res.json(response);
      return;
    }

    store.recordSyncStatus('error', null, result.message);
    const response: SyncAccoladesResponse = {
      ok: false,
      status: 'error',
      source: result.source,
      year: result.year,
      pageTimestamp: result.pageTimestamp,
      totalAwardsParsed: 0,
      matchedPlayers: 0,
      addedCount: 0,
      changes: [],
      message: result.message,
      dataSource: store.getDataSource(),
      players: store.getPlayers(),
    };
    res.json(response);
  });

  app.patch('/api/players/:id/accolades', (req: Request, res: Response) => {
    const playerId = String(req.params.id ?? '').trim();
    const body = (req.body ?? {}) as UpdatePlayerAccoladesRequest;

    if (!playerId) {
      res.status(400).json({ ok: false, message: '缺少选手 ID。' });
      return;
    }

    if (body.mvps !== undefined && !Array.isArray(body.mvps)) {
      res.status(400).json({ ok: false, message: 'mvps 必须为数组。' });
      return;
    }
    if (body.evps !== undefined && !Array.isArray(body.evps)) {
      res.status(400).json({ ok: false, message: 'evps 必须为数组。' });
      return;
    }
    if (body.mvps === undefined && body.evps === undefined) {
      res.status(400).json({ ok: false, message: '请提供要更新的 mvps 或 evps 列表。' });
      return;
    }

    const updated = store.updatePlayerAccolades(playerId, body);
    if (!updated) {
      res.status(404).json({ ok: false, message: `未找到选手: ${playerId}` });
      return;
    }

    const response: UpdateAccoladesResponse = {
      ok: true,
      message: `已保存 ${updated.updatedPlayer.nickname} 的荣誉（${updated.updatedPlayer.mvps.length} MVP / ${updated.updatedPlayer.evps.length} EVP）。`,
      updatedPlayers: [updated.updatedPlayer.nickname],
      dataSource: store.getDataSource(),
      players: updated.players,
    };
    res.json(response);
  });

  app.post('/api/accolades/event', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as BatchEventAccoladesRequest;
    const eventName = typeof body.event === 'string' ? body.event.trim() : '';

    if (!eventName) {
      res.status(400).json({ ok: false, message: '请填写赛事名称。' });
      return;
    }

    const hasMvp = Boolean(body.mvpPlayerId && body.mvpPlayerId.trim().length > 0);
    const hasEvps = Array.isArray(body.evpEntries) && body.evpEntries.length > 0;

    if (!hasMvp && !hasEvps) {
      res.status(400).json({
        ok: false,
        message: '请至少选择一名 MVP 或 EVP 选手。',
      });
      return;
    }

    const result = store.applyBatchEventAccolades(body);
    if (result.updatedPlayers.length === 0) {
      res.status(404).json({
        ok: false,
        message: '未在当前选手池中匹配到所选选手 ID。',
      });
      return;
    }

    const response: UpdateAccoladesResponse = {
      ok: true,
      message: `已保存「${eventName}」赛事荣誉，更新了 ${result.updatedPlayers.join('、')} 共 ${result.updatedPlayers.length} 名选手。`,
      updatedPlayers: result.updatedPlayers,
      dataSource: store.getDataSource(),
      players: result.players,
    };
    res.json(response);
  });

  app.post('/api/sync/hltv', async (_req: Request, res: Response) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(HLTV_STATS_URL, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'HLTV-Top20-Calculator/1.1 (+https://github.com/xiaolongzhu44/hltv-top20-calculator)',
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });

      const html = await response.text();

      if (isCloudflareBlocked(response.status, html, response.headers)) {
        const message = `HLTV 官网当前启用了 Cloudflare 防护（HTTP ${response.status}），无法直接自动抓取。已保留当前数据；请使用「同步最新阵容」(Valve VRS)、桌面端「HLTV 实时采集」窗口或浏览器书签脚本导入实时统计。`;
        store.recordSyncStatus('cloudflare_protected', false, message);

        const payload: SyncHltvResponse = {
          ok: false,
          status: 'cloudflare_protected',
          httpStatus: response.status,
          message,
          dataSource: store.getDataSource(),
          players: store.getPlayers(),
        };
        res.json(payload);
        return;
      }

      if (!response.ok) {
        const message = `HLTV 返回异常状态码 HTTP ${response.status}，已保持当前数据不变。`;
        store.recordSyncStatus('error', false, message);

        const payload: SyncHltvResponse = {
          ok: false,
          status: 'error',
          httpStatus: response.status,
          message,
          dataSource: store.getDataSource(),
          players: store.getPlayers(),
        };
        res.json(payload);
        return;
      }

      const parsed = parseHltvStatsHtml(html, store.getPlayers(), 'hltv_live', 'overall');
      if (parsed.length === 0) {
        const message =
          'HLTV 返回页面未包含可解析的选手统计表格（可能触发了站点校验或结构变更），已保留当前数据。';
        store.recordSyncStatus('cloudflare_protected', false, message);

        const payload: SyncHltvResponse = {
          ok: false,
          status: 'cloudflare_protected',
          httpStatus: response.status,
          message,
          dataSource: store.getDataSource(),
          players: store.getPlayers(),
        };
        res.json(payload);
        return;
      }

      const message = `已成功从 HLTV 实时同步 ${parsed.length} 名选手的最新基础数据并合并至计算池。`;
      store.applyLiveSyncSuccess(parsed, message);

      const payload: SyncHltvResponse = {
        ok: true,
        status: 'synced',
        httpStatus: response.status,
        syncedCount: parsed.length,
        message,
        dataSource: store.getDataSource(),
        players: store.getPlayers(),
      };
      res.json(payload);
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      const detail = isTimeout
        ? '请求超时（6 秒）'
        : err instanceof Error
          ? err.message
          : '网络错误';
      const message = `连接 HLTV 失败（${detail}），已保留当前选手数据。`;
      store.recordSyncStatus('error', false, message);

      const payload: SyncHltvResponse = {
        ok: false,
        status: 'error',
        message,
        dataSource: store.getDataSource(),
        players: store.getPlayers(),
      };
      res.json(payload);
    } finally {
      clearTimeout(timer);
    }
  });

  app.post('/api/import', (req: Request, res: Response) => {
    try {
      let body: ImportPlayersRequest;
      if (typeof req.body === 'string') {
        body = { format: 'auto', mode: 'merge', targetSplit: 'overall', payload: req.body };
      } else {
        body = (req.body ?? {}) as ImportPlayersRequest;
      }

      if (
        body.payload === undefined ||
        body.payload === null ||
        (typeof body.payload === 'string' && body.payload.trim().length === 0) ||
        (Array.isArray(body.payload) && body.payload.length === 0)
      ) {
        res.status(400).json({
          ok: false,
          message: '请提供 JSON、CSV、HLTV 表格 HTML 或采集行数据。',
        });
        return;
      }

      const mode = body.mode === 'replace' ? 'replace' : 'merge';
      const targetSplit = normalizeTargetSplit(body.targetSplit);
      const formatDetected = detectFormat(body.payload, body.format);
      const existing = store.getPlayers();

      let imported: PlayerRecord[] = [];
      if (formatDetected === 'hltv-rows') {
        imported = parseHltvCapturedRows(body.payload, existing, targetSplit, 'imported');
      } else if (formatDetected === 'json') {
        imported = parseJsonPlayers(body.payload, existing, targetSplit);
      } else if (formatDetected === 'html') {
        imported = parseHltvStatsHtml(
          String(body.payload),
          existing,
          'imported',
          targetSplit,
        );
      } else {
        imported = parseCsvPlayers(String(body.payload), existing, targetSplit);
      }

      if (imported.length === 0) {
        res.status(400).json({
          ok: false,
          formatDetected,
          targetSplit,
          message: `未能从 ${formatDetected.toUpperCase()} 内容中解析出有效选手数据，请检查字段格式（至少需包含 nickname 与 rating30/rating）。`,
        });
        return;
      }

      const defaultOnlyExisting =
        mode === 'merge' &&
        (formatDetected === 'hltv-rows' || formatDetected === 'html');
      const onlyUpdateExisting =
        body.onlyUpdateExisting !== undefined
          ? Boolean(body.onlyUpdateExisting)
          : defaultOnlyExisting;

      let skippedUnmatchedCount = 0;
      let skippedSampleNames: string[] = [];

      if (onlyUpdateExisting && mode === 'merge') {
        const filtered = filterToExistingPlayers(imported, existing);
        imported = filtered.matched;
        skippedUnmatchedCount = filtered.skippedUnmatchedCount;
        skippedSampleNames = filtered.skippedSampleNames;
      }

      if (imported.length === 0) {
        const sampleSuffix =
          skippedSampleNames.length > 0
            ? `（如 ${skippedSampleNames.slice(0, 4).join('、')}）`
            : '';
        const response: ImportPlayersResponse = {
          ok: false,
          importedCount: 0,
          totalPlayers: existing.length,
          skippedUnmatchedCount,
          skippedSampleNames,
          formatDetected,
          mode,
          targetSplit,
          message: `未匹配到一线 Top 30 候选池选手，已自动过滤 ${skippedUnmatchedCount} 名非一线选手${sampleSuffix}；如需强制添加新选手，请取消勾选「仅更新一线候选池」。`,
          dataSource: store.getDataSource(),
          players: existing,
        };
        res.json(response);
        return;
      }

      const modeText = mode === 'replace' ? '替换' : '合并';
      const splitLabel = SPLIT_LABELS[targetSplit] ?? targetSplit;
      const skippedNote =
        skippedUnmatchedCount > 0
          ? `，自动过滤 ${skippedUnmatchedCount} 名非一线选手`
          : '';
      const message =
        onlyUpdateExisting && mode === 'merge'
          ? `已更新 ${imported.length} 名一线候选选手（${formatDetected.toUpperCase()} · ${splitLabel}）${skippedNote}。`
          : `已成功解析 ${imported.length} 名选手（${formatDetected.toUpperCase()} · ${splitLabel}）并${modeText}到计算池${skippedNote}。`;
      const updatedPlayers = store.applyImport(imported, mode, message, {
        formatDetected,
        targetSplit,
      });

      const response: ImportPlayersResponse = {
        ok: true,
        importedCount: imported.length,
        totalPlayers: updatedPlayers.length,
        skippedUnmatchedCount,
        skippedSampleNames,
        formatDetected,
        mode,
        targetSplit,
        message,
        dataSource: store.getDataSource(),
        players: updatedPlayers,
      };
      res.json(response);
    } catch (err) {
      res.status(400).json({
        ok: false,
        message: `导入解析失败：${err instanceof Error ? err.message : '格式错误'}`,
      });
    }
  });

  app.get('/api/photo-proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(404).end();
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      res.status(404).end();
      return;
    }

    if (
      (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') ||
      !ALLOWED_PHOTO_HOSTS.has(parsedUrl.hostname.toLowerCase())
    ) {
      res.status(404).end();
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    try {
      const upstream = await fetch(parsedUrl.toString(), {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': 'HLTV-Top20-Calculator/1.1 (+https://localhost)',
          Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
        },
      });

      const contentType = upstream.headers.get('content-type') ?? '';
      if (!upstream.ok || !contentType.toLowerCase().startsWith('image/')) {
        res.status(404).end();
        return;
      }

      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (buffer.length === 0) {
        res.status(404).end();
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch {
      res.status(404).end();
    } finally {
      clearTimeout(timer);
    }
  });

  // Never fall through unknown /api/* routes to SPA index.html
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'API route not found' });
  });

  // Static frontend serving + SPA fallback for production / packaged desktop mode
  if (resolvedClientDistDir) {
    const indexHtmlPath = path.join(resolvedClientDistDir, 'index.html');
    app.use(
      express.static(resolvedClientDistDir, {
        index: 'index.html',
      }),
    );
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  return app;
}
