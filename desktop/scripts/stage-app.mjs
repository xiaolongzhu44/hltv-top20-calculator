import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DESKTOP_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(DESKTOP_DIR, '..');

const serverBundleSrc = path.join(ROOT_DIR, 'server', 'dist', 'server.cjs');
const clientIndexSrc = path.join(ROOT_DIR, 'client', 'dist', 'index.html');
const snapshotSrc = path.join(ROOT_DIR, 'data', 'players-snapshot.json');

for (const required of [serverBundleSrc, clientIndexSrc, snapshotSrc]) {
  if (!fs.existsSync(required)) {
    console.error(`[stage-app] Missing required build artifact: ${required}`);
    console.error('[stage-app] Run "npm run build" in the repository root first.');
    process.exit(1);
  }
}

const stagedServerDir = path.join(DESKTOP_DIR, 'dist', 'server');
fs.mkdirSync(stagedServerDir, { recursive: true });
const stagedServerDest = path.join(stagedServerDir, 'server.cjs');
fs.copyFileSync(serverBundleSrc, stagedServerDest);

const sizeMB = (fs.statSync(stagedServerDest).size / (1024 * 1024)).toFixed(2);
console.log(`[stage-app] Staged ${stagedServerDest} (${sizeMB} MB)`);
console.log(`[stage-app] Verified client dist: ${path.dirname(clientIndexSrc)}`);
console.log(`[stage-app] Verified snapshot: ${snapshotSrc}`);
