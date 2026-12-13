import type {
  DataSourceStatus,
  ImportTargetSplit,
  PlayerRecord,
} from '@shared/types';

export interface HltvCapturedEventPayload {
  split: ImportTargetSplit;
  count: number;
  skippedUnmatchedCount?: number;
  message: string;
  players: PlayerRecord[];
  dataSource: DataSourceStatus;
}

export interface HltvDesktopBridge {
  isDesktop: true;
  version: string;
  openHltvCapture: (opts?: {
    split?: ImportTargetSplit;
    url?: string;
  }) => Promise<{ ok: boolean }>;
  onHltvCaptured: (
    cb: (payload: HltvCapturedEventPayload) => void,
  ) => () => void;
}

declare global {
  interface Window {
    hltvDesktop?: HltvDesktopBridge;
  }
}

export {};
