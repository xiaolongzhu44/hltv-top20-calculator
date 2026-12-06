import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '..');
const distDir = path.join(serverRoot, 'dist');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// 1. Self-contained CommonJS bundle (bundles server/src, shared/, express, cors, cheerio)
//    Zero external npm runtime dependencies — ideal for Electron, Node SEA, or standalone Node.
await build({
  entryPoints: [path.join(serverRoot, 'src/index.ts')],
  outfile: path.join(distDir, 'server.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: true,
  logLevel: 'info',
  define: {
    'import.meta.url': 'undefined',
  },
});

// 2. ESM entry wrapper (`server/dist/index.js`) so both `node server/dist/index.js`
//    and `import { startServer } from '../server/dist/index.js'` work cleanly under `"type": "module"`.
const esmWrapper = `import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import serverModule from './server.cjs';

export const {
  startServer,
  createApp,
  PlayerDataStore,
  DEFAULT_SNAPSHOT_PATH,
  DEFAULT_CLIENT_DIST_DIR,
  resolveSnapshotPath,
  resolveClientDistDir,
  resolveWritableDataPath,
} = serverModule;

export default serverModule;

function normalizeForCompare(p) {
  try {
    const real = fs.realpathSync(p);
    return process.platform === 'win32' ? real.toLowerCase() : real;
  } catch {
    const resolved = path.resolve(p);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && normalizeForCompare(process.argv[1]) === normalizeForCompare(currentFile)) {
  startServer()
    .then(({ url }) => {
      const ds = new PlayerDataStore().getDataSource();
      console.log(
        \`[HLTV Top 20 Server] Running at \${url} | Players loaded: \${ds.playerCount} (\${ds.mode})\`,
      );
    })
    .catch((err) => {
      console.error('[HLTV Top 20 Server] Failed to start:', err);
      process.exitCode = 1;
    });
}
`;

fs.writeFileSync(path.join(distDir, 'index.js'), esmWrapper, 'utf-8');
console.log('[server build] Emitted dist/server.cjs and dist/index.js');
