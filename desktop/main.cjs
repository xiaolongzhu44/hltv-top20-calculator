const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const {
  app,
  BrowserWindow,
  WebContentsView,
  Menu,
  shell,
  dialog,
  ipcMain,
} = require('electron');

const APP_VERSION = '1.3.0';
const APP_TITLE = 'HLTV Top 20 实时计算引擎';
const CAPTURE_TITLE = 'HLTV 官方数据实时采集窗口';
const TOOLBAR_HEIGHT = 76;

const HLTV_PRESET_URLS = {
  // Default "overall" preset uses BigEvents so unfiltered Tier-2 cups (e.g. s1mple) do not pollute Top 20
  overall: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&matchType=BigEvents',
  bigEvents: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&matchType=BigEvents',
  majors: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&matchType=Majors',
  arena: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&matchType=BigEvents&playoffMatchType=PLAYOFFS',
  vsTop10: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&rankingFilter=Top10',
  vsTop5: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&rankingFilter=Top5',
  vsTop20: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&rankingFilter=Top20',
};

const SPLIT_LABELS = {
  overall: '2026 大赛总榜',
  bigEvents: 'Big Events',
  majors: 'Majors',
  arena: '淘汰赛/场馆',
  vsTop10: 'vs Top 10',
  vsTop5: 'vs Top 5',
  vsTop20: 'vs Top 20',
};

const isSmokeTest =
  process.argv.includes('--smoke-test') || process.env.HLTV_SMOKE_TEST === '1';
const smokeOutArg = process.argv.find((a) => a.startsWith('--smoke-test-out='));
const smokeOutFile = smokeOutArg
  ? smokeOutArg.slice('--smoke-test-out='.length)
  : process.env.HLTV_SMOKE_TEST_OUT || '';

let mainWindow = null;
let serverHandle = null;
let isShuttingDown = false;
let smokeWritablePath = '';

// Active HLTV user-assisted capture window state
let captureCtx = null;

function writeSmokeReport(report) {
  const payload = JSON.stringify(report, null, 2);
  console.log('[smoke-test]', payload);
  if (smokeOutFile) {
    fs.mkdirSync(path.dirname(path.resolve(smokeOutFile)), { recursive: true });
    fs.writeFileSync(path.resolve(smokeOutFile), payload, 'utf-8');
  }
}

function resolveRuntimePaths() {
  const writableDataPath = isSmokeTest
    ? path.join(os.tmpdir(), `hltv-top20-smoke-override-${process.pid}.json`)
    : path.join(app.getPath('userData'), 'players-live-override.json');

  if (isSmokeTest) {
    smokeWritablePath = writableDataPath;
    if (fs.existsSync(writableDataPath)) {
      try {
        fs.unlinkSync(writableDataPath);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  if (app.isPackaged) {
    return {
      serverBundlePath: path.join(__dirname, 'dist', 'server', 'server.cjs'),
      clientDistDir: path.join(process.resourcesPath, 'client-dist'),
      dataFilePath: path.join(process.resourcesPath, 'data', 'players-snapshot.json'),
      writableDataPath,
      iconPath: path.join(__dirname, 'assets', 'icon.png'),
    };
  }
  const rootDir = path.resolve(__dirname, '..');
  return {
    serverBundlePath: path.join(rootDir, 'server', 'dist', 'server.cjs'),
    clientDistDir: path.join(rootDir, 'client', 'dist'),
    dataFilePath: path.join(rootDir, 'data', 'players-snapshot.json'),
    writableDataPath,
    iconPath: path.join(__dirname, 'assets', 'icon.png'),
  };
}

function isExternalUrl(targetUrl, appOrigin) {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return parsed.origin !== appOrigin;
  } catch {
    return false;
  }
}

function cleanChromeUserAgent(rawUa) {
  return String(rawUa || '')
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s*hltv-top20-desktop\/[^\s]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

async function shutdownServer() {
  if (smokeWritablePath && fs.existsSync(smokeWritablePath)) {
    try {
      fs.unlinkSync(smokeWritablePath);
    } catch {
      // Ignore cleanup errors
    }
  }
  if (!serverHandle || isShuttingDown) return;
  isShuttingDown = true;
  const handle = serverHandle;
  serverHandle = null;
  try {
    await handle.close();
  } catch (err) {
    console.error('[desktop] Error closing embedded server:', err);
  }
}

function pushCaptureState(patch) {
  if (!captureCtx) return;
  captureCtx.state = { ...captureCtx.state, ...patch };
  if (
    captureCtx.toolbarView &&
    !captureCtx.toolbarView.webContents.isDestroyed()
  ) {
    captureCtx.toolbarView.webContents.send(
      'hltv-capture:state',
      captureCtx.state
    );
  }
}

function inferSplitFromUrl(rawUrl, fallbackSplit) {
  try {
    const u = new URL(rawUrl);
    const ranking = (u.searchParams.get('rankingFilter') || '').toLowerCase();
    const matchType = (u.searchParams.get('matchType') || '').toLowerCase();
    const playoff = (u.searchParams.get('playoffMatchType') || '').toLowerCase();
    if (ranking === 'top5') return 'vsTop5';
    if (ranking === 'top10') return 'vsTop10';
    if (ranking === 'top20') return 'vsTop20';
    if (playoff === 'playoffs') return 'arena';
    if (matchType === 'majors') return 'majors';
    // Keep 'overall' when user explicitly chose the BigEvents overall preset
    if (matchType === 'bigevents' && fallbackSplit !== 'overall') {
      return 'bigEvents';
    }
  } catch {
    // Ignore malformed URLs
  }
  return fallbackSplit;
}

function openHltvCaptureWindow(opts = {}) {
  const requestedSplit =
    opts && opts.split && HLTV_PRESET_URLS[opts.split]
      ? opts.split
      : 'overall';
  const targetUrl =
    opts && typeof opts.url === 'string' && opts.url.startsWith('https://')
      ? opts.url
      : HLTV_PRESET_URLS[requestedSplit];

  if (captureCtx && captureCtx.win && !captureCtx.win.isDestroyed()) {
    captureCtx.win.show();
    captureCtx.win.focus();
    pushCaptureState({
      split: requestedSplit,
      statusText: `正在加载 ${SPLIT_LABELS[requestedSplit] || requestedSplit}...`,
      statusTone: '',
    });
    captureCtx.webView.webContents.loadURL(targetUrl);
    return { ok: true };
  }

  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: CAPTURE_TITLE,
    backgroundColor: '#0b1120',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    parent: undefined,
  });

  win.on('page-title-updated', (event) => {
    event.preventDefault();
    win.setTitle(CAPTURE_TITLE);
  });

  const toolbarView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'capture-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const webView = new WebContentsView({
    webPreferences: {
      partition: 'persist:hltv-capture',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const standardUa = cleanChromeUserAgent(webView.webContents.getUserAgent());
  if (standardUa) {
    webView.webContents.setUserAgent(standardUa);
  }

  win.contentView.addChildView(toolbarView);
  win.contentView.addChildView(webView);

  const layoutViews = () => {
    if (win.isDestroyed()) return;
    const { width, height } = win.getContentBounds();
    toolbarView.setBounds({ x: 0, y: 0, width, height: TOOLBAR_HEIGHT });
    webView.setBounds({
      x: 0,
      y: TOOLBAR_HEIGHT,
      width,
      height: Math.max(0, height - TOOLBAR_HEIGHT),
    });
  };

  layoutViews();
  win.on('resize', layoutViews);

  captureCtx = {
    win,
    toolbarView,
    webView,
    state: {
      split: requestedSplit,
      onlyUpdateExisting: true,
      url: targetUrl,
      statusText: `正在加载 ${SPLIT_LABELS[requestedSplit] || requestedSplit}...`,
      statusTone: '',
    },
  };

  webView.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.hostname.endsWith('hltv.org')) {
        webView.webContents.loadURL(url);
        return { action: 'deny' };
      }
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        shell.openExternal(url);
      }
    } catch {
      // Ignore
    }
    return { action: 'deny' };
  });

  webView.webContents.on('did-start-loading', () => {
    pushCaptureState({ statusText: '页面加载中...', statusTone: '' });
  });

  webView.webContents.on('did-finish-load', () => {
    const currentUrl = webView.webContents.getURL();
    const detectedSplit = inferSplitFromUrl(
      currentUrl,
      captureCtx ? captureCtx.state.split : requestedSplit
    );
    pushCaptureState({
      url: currentUrl,
      split: detectedSplit,
      statusText: `页面就绪（${SPLIT_LABELS[detectedSplit] || detectedSplit}），可点击提取`,
      statusTone: '',
    });
  });

  webView.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    if (errorCode === -3) return; // Ignore user-aborted navigation
    pushCaptureState({
      statusText: `加载受阻 (${errorCode}): ${errorDescription}`,
      statusTone: 'warn',
    });
  });

  win.on('closed', () => {
    captureCtx = null;
  });

  toolbarView.webContents.loadFile(path.join(__dirname, 'capture-toolbar.html'));
  webView.webContents.loadURL(targetUrl);

  return { ok: true };
}

async function extractCurrentHltvPage() {
  if (!captureCtx || !captureCtx.webView || captureCtx.webView.webContents.isDestroyed()) {
    return { ok: false, count: 0, skippedUnmatchedCount: 0, message: '采集窗口未打开' };
  }
  if (!serverHandle) {
    return { ok: false, count: 0, skippedUnmatchedCount: 0, message: '本地计算引擎未就绪' };
  }

  const targetSplit = captureCtx.state.split || 'overall';
  const onlyUpdateExisting = captureCtx.state.onlyUpdateExisting !== false;

  // Extract visible HLTV stats table rows cleanly from the user-rendered DOM
  const rows = await captureCtx.webView.webContents.executeJavaScript(`
    (() => {
      const tables = Array.from(document.querySelectorAll('table.stats-table, table'));
      let targetRows = [];
      for (const table of tables) {
        const trs = Array.from(table.querySelectorAll('tbody tr'));
        if (trs.some((tr) => tr.querySelector('a[href*="/stats/players/"]'))) {
          targetRows = trs;
          break;
        }
      }
      const parsed = [];
      for (const tr of targetRows) {
        const playerLink =
          tr.querySelector('td.playerCol a[href*="/stats/players/"]') ||
          tr.querySelector('a[href*="/stats/players/"]');
        if (!playerLink) continue;
        const nickname = (playerLink.textContent || '').trim();
        if (!nickname) continue;

        const hltvProfileUrl = playerLink.href || '';

        const teamImg =
          tr.querySelector('td.teamCol img[alt]') ||
          tr.querySelector('td.teamCol img[title]') ||
          tr.querySelector('img.team-logo');
        const team = teamImg
          ? (teamImg.getAttribute('alt') || teamImg.getAttribute('title') || '').trim()
          : ((tr.querySelector('td.teamCol')?.textContent) || '').trim();

        const ratingEl = tr.querySelector('td.ratingCol');
        const kdDiffEl = tr.querySelector('td.kdDiffCol');
        const detailCells = Array.from(tr.querySelectorAll('td.statsDetail')).map((td) =>
          (td.textContent || '').trim()
        );

        const toNum = (v) => {
          if (typeof v !== 'string') return undefined;
          const cleaned = v.replace(/,/g, '').replace(/\\+/g, '').trim();
          const n = Number(cleaned);
          return Number.isFinite(n) ? n : undefined;
        };

        let mapsPlayed;
        let kdRatio;
        for (const cell of detailCells) {
          if (/^\\d+$/.test(cell) && mapsPlayed === undefined) {
            mapsPlayed = parseInt(cell, 10);
          } else if (/^\\d+\\.\\d+$/.test(cell)) {
            kdRatio = parseFloat(cell);
          }
        }

        const kdDiff = kdDiffEl ? toNum(kdDiffEl.textContent) : undefined;
        let rating = ratingEl ? toNum(ratingEl.textContent) : undefined;

        if (rating === undefined) {
          const allTds = Array.from(tr.querySelectorAll('td')).map((td) =>
            (td.textContent || '').trim()
          );
          const lastVal = toNum(allTds[allTds.length - 1]);
          if (lastVal !== undefined && lastVal >= 0.4 && lastVal <= 2.5) {
            rating = lastVal;
          }
        }

        if (rating === undefined) continue;

        const row = { nickname, rating };
        if (team) row.team = team;
        if (mapsPlayed !== undefined) row.mapsPlayed = mapsPlayed;
        if (kdDiff !== undefined) row.kdDiff = kdDiff;
        if (kdRatio !== undefined) row.kdRatio = kdRatio;
        if (hltvProfileUrl) row.hltvProfileUrl = hltvProfileUrl;
        parsed.push(row);
      }
      return parsed;
    })()
  `);

  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      ok: false,
      count: 0,
      skippedUnmatchedCount: 0,
      message: '未检测到 HLTV 选手表格，请确认验证已通过且页面已加载完成',
    };
  }

  const resp = await fetch(`${serverHandle.url}/api/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      format: 'hltv-rows',
      targetSplit,
      mode: 'merge',
      onlyUpdateExisting,
      payload: rows,
    }),
  });

  const data = await resp.json();
  if (!resp.ok || !data.ok) {
    return {
      ok: false,
      count: 0,
      skippedUnmatchedCount: 0,
      message: data.error || data.message || `导入失败 (HTTP ${resp.status})`,
    };
  }

  const count =
    typeof data.importedCount === 'number'
      ? data.importedCount
      : rows.length;
  const skippedUnmatchedCount =
    typeof data.skippedUnmatchedCount === 'number'
      ? data.skippedUnmatchedCount
      : 0;
  const splitLabel = SPLIT_LABELS[targetSplit] || targetSplit;
  const message =
    skippedUnmatchedCount > 0
      ? `已更新 ${count} 名一线选手（${splitLabel}），自动过滤 ${skippedUnmatchedCount} 名非一线选手`
      : data.message || `已采集 ${count} 条 ${splitLabel} 数据并实时更新排行榜`;

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('hltv-captured', {
      split: targetSplit,
      count,
      skippedUnmatchedCount,
      message,
      players: data.players || [],
      dataSource: data.dataSource,
    });
  }

  return { ok: true, count, skippedUnmatchedCount, message };
}

function registerIpcHandlers() {
  ipcMain.handle('hltv:open-capture', (_event, opts) => {
    return openHltvCaptureWindow(opts);
  });

  ipcMain.handle('hltv-capture:get-state', () => {
    return captureCtx
      ? captureCtx.state
      : { split: 'overall', onlyUpdateExisting: true, statusText: '' };
  });

  ipcMain.handle('hltv-capture:navigate-preset', (_event, split) => {
    if (!captureCtx || !HLTV_PRESET_URLS[split]) return { ok: false };
    const url = HLTV_PRESET_URLS[split];
    pushCaptureState({
      split,
      url,
      statusText: `正在加载 ${SPLIT_LABELS[split] || split}...`,
      statusTone: '',
    });
    captureCtx.webView.webContents.loadURL(url);
    return { ok: true };
  });

  ipcMain.handle('hltv-capture:set-split', (_event, split) => {
    if (!captureCtx || !SPLIT_LABELS[split]) return { ok: false };
    pushCaptureState({
      split,
      statusText: `目标写入维度已切换为：${SPLIT_LABELS[split]}`,
      statusTone: '',
    });
    return { ok: true };
  });

  ipcMain.handle('hltv-capture:set-only-existing', (_event, enabled) => {
    if (!captureCtx) return { ok: false };
    const onlyUpdateExisting = Boolean(enabled);
    pushCaptureState({
      onlyUpdateExisting,
      statusText: onlyUpdateExisting
        ? '已开启一线候选池过滤（自动跳过二三线选手）'
        : '已关闭过滤：将导入页面全部选手（受大赛地图门槛限制）',
      statusTone: onlyUpdateExisting ? '' : 'warn',
    });
    return { ok: true };
  });

  ipcMain.handle('hltv-capture:reload', () => {
    if (captureCtx && !captureCtx.webView.webContents.isDestroyed()) {
      captureCtx.webView.webContents.reload();
    }
    return { ok: true };
  });

  ipcMain.handle('hltv-capture:back', () => {
    if (
      captureCtx &&
      !captureCtx.webView.webContents.isDestroyed() &&
      captureCtx.webView.webContents.navigationHistory.canGoBack()
    ) {
      captureCtx.webView.webContents.navigationHistory.goBack();
    }
    return { ok: true };
  });

  ipcMain.handle('hltv-capture:extract', async () => {
    return extractCurrentHltvPage();
  });
}

function createWindow(serverUrl, iconPath) {
  const appOrigin = new URL(serverUrl).origin;

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    title: APP_TITLE,
    backgroundColor: '#0b1120',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.on('page-title-updated', (event) => {
    event.preventDefault();
    win.setTitle(APP_TITLE);
  });

  win.once('ready-to-show', () => {
    if (!isSmokeTest) {
      win.show();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalUrl(url, appOrigin)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (isExternalUrl(url, appOrigin)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  win.on('closed', () => {
    mainWindow = null;
    if (captureCtx && captureCtx.win && !captureCtx.win.isDestroyed()) {
      captureCtx.win.close();
    }
  });

  win.loadURL(serverUrl);
  return win;
}

async function runSmokeCheck(win, handle) {
  const timeoutMs = 15000;
  const startTime = Date.now();
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Timed out waiting for page did-finish-load')),
        timeoutMs
      );
      win.webContents.once('did-finish-load', () => {
        clearTimeout(timer);
        resolve();
      });
      win.webContents.once('did-fail-load', (_e, code, desc) => {
        clearTimeout(timer);
        reject(new Error(`Page failed to load: ${code} ${desc}`));
      });
    });

    await new Promise((r) => setTimeout(r, 1500));

    const healthResp = await fetch(`${handle.url}/api/health`);
    const healthJson = await healthResp.json();

    const playersResp = await fetch(`${handle.url}/api/players`);
    const playersPayload = await playersResp.json();
    const players = Array.isArray(playersPayload)
      ? playersPayload
      : Array.isArray(playersPayload.players)
        ? playersPayload.players
        : [];

    const zywoo = players.find((p) => String(p.nickname || '').toLowerCase() === 'zywoo');
    const donk = players.find((p) => String(p.nickname || '').toLowerCase() === 'donk');
    const kscerato = players.find((p) => String(p.nickname || '').toLowerCase() === 'kscerato');
    const molodoy = players.find((p) => String(p.nickname || '').toLowerCase() === 'molodoy');
    const hasS1mple = players.some((p) => String(p.nickname || '').toLowerCase() === 's1mple');

    const zywooMvps = zywoo && Array.isArray(zywoo.mvps) ? zywoo.mvps.length : -1;
    const donkMvps = donk && Array.isArray(donk.mvps) ? donk.mvps.length : -1;
    const ksceratoMvps = kscerato && Array.isArray(kscerato.mvps) ? kscerato.mvps.length : -1;
    const molodoyMajorMvp = Boolean(
      molodoy &&
        Array.isArray(molodoy.mvps) &&
        molodoy.mvps.some(
          (m) =>
            m &&
            m.tier === 'major' &&
            /pgl\s+major\s+singapore\s+2026/i.test(String(m.event || ''))
        )
    );
    const snapshotVersion = healthJson?.dataSource?.snapshotVersion || '';

    const domSummary = await win.webContents.executeJavaScript(`
      (() => {
        const root = document.getElementById('root');
        const text = (root && root.innerText) ? root.innerText : '';
        const bridge = window.hltvDesktop || null;
        return {
          title: document.title,
          rootChildren: root ? root.children.length : 0,
          textLength: text.length,
          hasZywOo: text.includes('ZywOo'),
          hasDonk: text.includes('donk'),
          hasMolodoy: text.includes('molodoy'),
          has2026: text.includes('2026'),
          hasRating30: text.includes('Rating 3.0') || text.includes('R3.0'),
          hasUpdateHonors: text.includes('更新荣誉'),
          hasS1mpleInDom: /\\bs1mple\\b/i.test(text),
          hasSvgRadar: document.querySelectorAll('svg').length > 0,
          desktopBridge: bridge
            ? {
                isDesktop: bridge.isDesktop === true,
                version: bridge.version,
                hasOpenHltvCapture: typeof bridge.openHltvCapture === 'function',
                hasOnHltvCaptured: typeof bridge.onHltvCaptured === 'function',
              }
            : null,
        };
      })()
    `);

    const bridgeOk =
      Boolean(domSummary.desktopBridge) &&
      domSummary.desktopBridge.isDesktop === true &&
      domSummary.desktopBridge.version === APP_VERSION &&
      domSummary.desktopBridge.hasOpenHltvCapture &&
      domSummary.desktopBridge.hasOnHltvCaptured;

    const dataAudit = {
      snapshotVersion,
      zywooMvps,
      donkMvps,
      ksceratoMvps,
      molodoyMajorMvp,
      hasS1mple,
    };

    const ok =
      healthResp.status === 200 &&
      healthJson.status === 'ok' &&
      healthJson.version === APP_VERSION &&
      healthJson.playerCount >= 20 &&
      snapshotVersion === '2026-12-14-sg-major' &&
      zywooMvps === 6 &&
      donkMvps === 3 &&
      ksceratoMvps === 2 &&
      molodoyMajorMvp &&
      !hasS1mple &&
      domSummary.rootChildren > 0 &&
      domSummary.hasZywOo &&
      domSummary.hasDonk &&
      domSummary.hasMolodoy &&
      domSummary.has2026 &&
      domSummary.hasRating30 &&
      domSummary.hasUpdateHonors &&
      !domSummary.hasS1mpleInDom &&
      domSummary.hasSvgRadar &&
      bridgeOk;

    writeSmokeReport({
      ok,
      version: APP_VERSION,
      packaged: app.isPackaged,
      serverUrl: handle.url,
      port: handle.port,
      health: healthJson,
      dataAudit,
      dom: domSummary,
      elapsedMs: Date.now() - startTime,
    });

    await shutdownServer();
    app.exit(ok ? 0 : 1);
  } catch (err) {
    writeSmokeReport({
      ok: false,
      version: APP_VERSION,
      packaged: app.isPackaged,
      error: err instanceof Error ? err.message : String(err),
      elapsedMs: Date.now() - startTime,
    });
    await shutdownServer();
    app.exit(1);
  }
}

if (!isSmokeTest) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
    });
  }
}

app.whenReady().then(async () => {
  try {
    Menu.setApplicationMenu(null);
    registerIpcHandlers();

    const {
      serverBundlePath,
      clientDistDir,
      dataFilePath,
      writableDataPath,
      iconPath,
    } = resolveRuntimePaths();

    const { startServer } = require(serverBundlePath);
    serverHandle = await startServer({
      port: 0,
      host: '127.0.0.1',
      clientDistDir,
      dataFilePath,
      writableDataPath,
    });

    mainWindow = createWindow(serverHandle.url, iconPath);

    if (isSmokeTest) {
      await runSmokeCheck(mainWindow, serverHandle);
    }
  } catch (err) {
    const message = err instanceof Error ? err.stack || err.message : String(err);
    console.error('[desktop] Failed to start application:', message);
    if (isSmokeTest) {
      writeSmokeReport({ ok: false, version: APP_VERSION, packaged: app.isPackaged, error: message });
      app.exit(1);
    } else {
      dialog.showErrorBox('启动失败 - HLTV Top 20 实时计算引擎', message);
      app.quit();
    }
  }
});

app.on('before-quit', (event) => {
  if (serverHandle && !isShuttingDown) {
    event.preventDefault();
    shutdownServer().finally(() => {
      app.quit();
    });
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
