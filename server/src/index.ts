import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_CLIENT_DIST_DIR,
  createApp,
  resolveClientDistDir,
  type CreateAppOptions,
} from './app';
import {
  DEFAULT_SNAPSHOT_PATH,
  PlayerDataStore,
  resolveSnapshotPath,
  resolveWritableDataPath,
} from './dataStore';

export {
  DEFAULT_CLIENT_DIST_DIR,
  DEFAULT_SNAPSHOT_PATH,
  PlayerDataStore,
  createApp,
  resolveClientDistDir,
  resolveSnapshotPath,
  resolveWritableDataPath,
  type CreateAppOptions,
};

export interface StartServerOptions {
  port?: number;
  host?: string;
  clientDistDir?: string;
  dataFilePath?: string;
  writableDataPath?: string;
}

export interface StartedServer {
  server: http.Server;
  port: number;
  url: string;
  close: () => Promise<void>;
}

export async function startServer(
  options: StartServerOptions = {},
): Promise<StartedServer> {
  const requestedPort =
    options.port !== undefined
      ? options.port
      : Number(process.env.PORT ?? 3001);
  const explicitHost = options.host ?? process.env.HOST;

  const store = new PlayerDataStore(
    options.dataFilePath,
    options.writableDataPath,
  );
  const app = createApp({
    store,
    clientDistDir: options.clientDistDir,
    dataFilePath: options.dataFilePath,
    writableDataPath: options.writableDataPath,
  });

  const server = http.createServer(app);

  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);

    if (explicitHost) {
      server.listen(requestedPort, explicitHost);
    } else {
      server.listen(requestedPort);
    }
  });

  const address = server.address() as AddressInfo | null;
  const actualPort = address?.port ?? requestedPort;
  const displayHost =
    explicitHost && explicitHost !== '0.0.0.0' && explicitHost !== '::'
      ? explicitHost
      : '127.0.0.1';
  const url = `http://${displayHost}:${actualPort}`;

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) reject(err);
        else resolve();
      });
      if (typeof server.closeAllConnections === 'function') {
        server.closeAllConnections();
      }
    });
  };

  return {
    server,
    port: actualPort,
    url,
    close,
  };
}

function normalizePathForCompare(p: string): string {
  try {
    const real = fs.realpathSync(p);
    return process.platform === 'win32' ? real.toLowerCase() : real;
  } catch {
    const resolved = path.resolve(p);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  }
}

function isDirectRun(): boolean {
  // CJS check (for bundled server/dist/server.cjs)
  if (typeof require !== 'undefined' && typeof module !== 'undefined') {
    if (require.main === module) return true;
  }

  // ESM / tsx check
  const argv1 = process.argv?.[1];
  if (!argv1) return false;

  try {
    if (typeof import.meta !== 'undefined' && import.meta.url) {
      const currentFile = fileURLToPath(import.meta.url);
      return normalizePathForCompare(argv1) === normalizePathForCompare(currentFile);
    }
  } catch {
    // ignore
  }

  if (typeof __filename === 'string' && __filename.length > 0) {
    return normalizePathForCompare(argv1) === normalizePathForCompare(__filename);
  }

  return false;
}

if (isDirectRun()) {
  startServer()
    .then(({ url }) => {
      const store = new PlayerDataStore();
      const ds = store.getDataSource();
      console.log(
        `[HLTV Top 20 Server v1.1.0] Running at ${url} | Players loaded: ${ds.playerCount} (${ds.mode})`,
      );
    })
    .catch((err) => {
      console.error('[HLTV Top 20 Server] Failed to start:', err);
      process.exitCode = 1;
    });
}
