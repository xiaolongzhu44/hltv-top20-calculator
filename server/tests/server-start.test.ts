import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer } from '../src/index';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const requireFromHere = createRequire(import.meta.url);

describe('Programmatic startServer & Static SPA Serving', () => {
  let tmpDir: string;
  let tmpClientDir: string;
  let tmpDataPath: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hltv-top20-test-'));
    tmpClientDir = path.join(tmpDir, 'client-dist');
    fs.mkdirSync(path.join(tmpClientDir, 'assets'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpClientDir, 'index.html'),
      '<!doctype html><html><head><title>HLTV Top 20 SPA Test</title></head><body><div id="root"></div></body></html>',
      'utf-8',
    );
    fs.writeFileSync(
      path.join(tmpClientDir, 'assets', 'app.js'),
      'console.log("hltv-top20-bundle");',
      'utf-8',
    );

    const realSnapshot = path.resolve(
      __dirname,
      '../../data/players-snapshot.json',
    );
    tmpDataPath = path.join(tmpDir, 'custom-snapshot.json');
    fs.copyFileSync(realSnapshot, tmpDataPath);
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('starts on ephemeral port 0, serves /api/health, static assets, SPA fallback, API 404, and closes cleanly', async () => {
    const started = await startServer({
      port: 0,
      host: '127.0.0.1',
      clientDistDir: tmpClientDir,
      dataFilePath: tmpDataPath,
    });

    try {
      expect(started.port).toBeGreaterThan(0);
      expect(started.url).toBe(`http://127.0.0.1:${started.port}`);

      const healthRes = await fetch(`${started.url}/api/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as {
        ok: boolean;
        playerCount: number;
        clientDistServing: boolean;
      };
      expect(health.ok).toBe(true);
      expect(health.playerCount).toBeGreaterThanOrEqual(20);
      expect(health.clientDistServing).toBe(true);

      const indexRes = await fetch(`${started.url}/`);
      expect(indexRes.status).toBe(200);
      const indexHtml = await indexRes.text();
      expect(indexHtml).toContain('HLTV Top 20 SPA Test');

      const assetRes = await fetch(`${started.url}/assets/app.js`);
      expect(assetRes.status).toBe(200);
      expect(await assetRes.text()).toContain('hltv-top20-bundle');

      const spaRes = await fetch(`${started.url}/players/zywoo/radar`);
      expect(spaRes.status).toBe(200);
      expect(await spaRes.text()).toContain('HLTV Top 20 SPA Test');

      const api404Res = await fetch(`${started.url}/api/unknown-route`);
      expect(api404Res.status).toBe(404);
      const api404Json = (await api404Res.json()) as { ok: boolean };
      expect(api404Json.ok).toBe(false);
    } finally {
      await started.close();
    }

    expect(started.server.listening).toBe(false);
  });

  it('runs cleanly from compiled server/dist/server.cjs when built', async () => {
    const distCjsPath = path.resolve(__dirname, '../dist/server.cjs');
    if (!fs.existsSync(distCjsPath)) {
      return;
    }

    const compiled = requireFromHere(distCjsPath) as {
      startServer: typeof startServer;
    };
    const started = await compiled.startServer({
      port: 0,
      host: '127.0.0.1',
      clientDistDir: tmpClientDir,
      dataFilePath: tmpDataPath,
    });

    try {
      const healthRes = await fetch(`${started.url}/api/health`);
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as {
        ok: boolean;
        playerCount: number;
        clientDistServing: boolean;
      };
      expect(health.ok).toBe(true);
      expect(health.playerCount).toBeGreaterThanOrEqual(20);
      expect(health.clientDistServing).toBe(true);

      const indexRes = await fetch(`${started.url}/`);
      expect(indexRes.status).toBe(200);
      expect(await indexRes.text()).toContain('HLTV Top 20 SPA Test');
    } finally {
      await started.close();
    }

    expect(started.server.listening).toBe(false);
  });
});
