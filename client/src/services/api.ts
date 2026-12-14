import type {
  BatchEventAccoladesRequest,
  CalculationFilters,
  CalculationResponse,
  DataSourceStatus,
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
} from '@shared/types';

export interface PlayersApiResponse {
  players: PlayerRecord[];
  dataSource: DataSourceStatus;
  message?: string;
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof (data as { message?: unknown }).message === 'string'
        ? (data as { message: string }).message
        : typeof (data as { error?: unknown }).error === 'string'
          ? (data as { error: string }).error
          : `请求失败 (HTTP ${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export async function fetchPlayers(): Promise<PlayersApiResponse> {
  const res = await fetch('/api/players');
  return handleJson<PlayersApiResponse>(res);
}

export async function syncOpenData(): Promise<OpenSyncResponse> {
  const res = await fetch('/api/sync/open', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return handleJson<OpenSyncResponse>(res);
}

export async function syncHltvData(): Promise<SyncHltvResponse> {
  const res = await fetch('/api/sync/hltv', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return handleJson<SyncHltvResponse>(res);
}

export async function syncOnlineAccolades(
  year = 2026,
  replaceMode: 'merge' | 'authoritative' = 'merge',
): Promise<SyncAccoladesResponse> {
  const res = await fetch('/api/sync/accolades', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ year, replaceMode }),
  });
  return handleJson<SyncAccoladesResponse>(res);
}

export async function updatePlayerAccolades(
  playerId: string,
  payload: UpdatePlayerAccoladesRequest,
): Promise<UpdateAccoladesResponse> {
  const res = await fetch(
    `/api/players/${encodeURIComponent(playerId)}/accolades`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return handleJson<UpdateAccoladesResponse>(res);
}

export async function recordEventAccolades(
  payload: BatchEventAccoladesRequest,
): Promise<UpdateAccoladesResponse> {
  const res = await fetch('/api/accolades/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<UpdateAccoladesResponse>(res);
}

export async function importPlayersData(
  req: ImportPlayersRequest,
): Promise<ImportPlayersResponse> {
  const res = await fetch('/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  return handleJson<ImportPlayersResponse>(res);
}

export async function resetPlayersSnapshot(): Promise<PlayersApiResponse> {
  const res = await fetch('/api/players/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return handleJson<PlayersApiResponse>(res);
}

export async function calculateOnServer(body: {
  weights?: Partial<Top20Weights>;
  filters?: CalculationFilters;
  overrides?: Record<string, PlayerOverride>;
}): Promise<CalculationResponse> {
  const res = await fetch('/api/calculate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return handleJson<CalculationResponse>(res);
}
