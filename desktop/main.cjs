const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');

const APP_TITLE = 'HLTV Top 20 实时计算引擎';

const isSmokeTest =
  process.argv.includes('--smoke-test') || process.env.HLTV_SMOKE_TEST === '1';
const smokeOutArg = process.argv.find((a) => a.startsWith('--smoke-test-out='));
const smokeOutFile = smokeOutArg
  ? smokeOutArg.slice('--smoke-test-out='.length)
  : process.env.HLTV_SMOKE_TEST_OUT || '';

let mainWindow = null;
let serverHandle = null;
let isShuttingDown = false;

function writeSmokeReport(report) {
  const payload = JSON.stringify(report, null, 2);
  console.log('[smoke-test]', payload);
  if (smokeOutFile) {
    fs.mkdirSync(path.dirname(path.resolve(smokeOutFile)), { recursive: true });
    fs.writeFileSync(path.resolve(smokeOutFile), payload, 'utf-8');
  }
}

function resolveRuntimePaths() {
  if (app.isPackaged) {
    return {
      serverBundlePath: path.join(__dirname, 'dist', 'server', 'server.cjs'),
      clientDistDir: path.join(process.resourcesPath, 'client-dist'),
      dataFilePath: path.join(process.resourcesPath, 'data', 'players-snapshot.json'),
      iconPath: path.join(__dirname, 'assets', 'icon.png'),
    };
  }
  const rootDir = path.resolve(__dirname, '..');
  return {
    serverBundlePath: path.join(rootDir, 'server', 'dist', 'server.cjs'),
    clientDistDir: path.join(rootDir, 'client', 'dist'),
    dataFilePath: path.join(rootDir, 'data', 'players-snapshot.json'),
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

async function shutdownServer() {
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

  // Ensure window title remains branded unless explicitly updated
  win.on('page-title-updated', (event) => {
    event.preventDefault();
    win.setTitle(APP_TITLE);
  });

  win.once('ready-to-show', () => {
    if (!isSmokeTest) {
      win.show();
    }
  });

  // Open external links in default system browser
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

    // Wait briefly for React hydration & /api/players + /api/calculate render
    await new Promise((r) => setTimeout(r, 1500));

    const healthResp = await fetch(`${handle.url}/api/health`);
    const healthJson = await healthResp.json();

    const domSummary = await win.webContents.executeJavaScript(`
      (() => {
        const root = document.getElementById('root');
        const text = (root && root.innerText) ? root.innerText : '';
        return {
          title: document.title,
          rootChildren: root ? root.children.length : 0,
          textLength: text.length,
          hasZywOo: text.includes('ZywOo'),
          hasDonk: text.includes('donk'),
          hasSvgRadar: document.querySelectorAll('svg').length > 0
        };
      })()
    `);

    const ok =
      healthResp.status === 200 &&
      healthJson.status === 'ok' &&
      domSummary.rootChildren > 0 &&
      domSummary.hasZywOo &&
      domSummary.hasDonk &&
      domSummary.hasSvgRadar;

    writeSmokeReport({
      ok,
      packaged: app.isPackaged,
      serverUrl: handle.url,
      port: handle.port,
      health: healthJson,
      dom: domSummary,
      elapsedMs: Date.now() - startTime,
    });

    await shutdownServer();
    app.exit(ok ? 0 : 1);
  } catch (err) {
    writeSmokeReport({
      ok: false,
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
    const { serverBundlePath, clientDistDir, dataFilePath, iconPath } =
      resolveRuntimePaths();

    const { startServer } = require(serverBundlePath);
    serverHandle = await startServer({
      port: 0,
      host: '127.0.0.1',
      clientDistDir,
      dataFilePath,
    });

    mainWindow = createWindow(serverHandle.url, iconPath);

    if (isSmokeTest) {
      await runSmokeCheck(mainWindow, serverHandle);
    }
  } catch (err) {
    const message = err instanceof Error ? err.stack || err.message : String(err);
    console.error('[desktop] Failed to start application:', message);
    if (isSmokeTest) {
      writeSmokeReport({ ok: false, packaged: app.isPackaged, error: message });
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
