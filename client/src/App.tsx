import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  DEFAULT_FILTERS,
  DEFAULT_WEIGHTS,
  WEIGHT_PRESETS,
  calculateTop20,
  comparePlayers,
} from '@shared/scoring';
import type {
  BatchEventAccoladesRequest,
  DataSourceStatus,
  ImportPlayersRequest,
  ImportPlayersResponse,
  ImportTargetSplit,
  OpenSyncResponse,
  PlayerOverride,
  PlayerRecord,
  SyncAccoladesResponse,
  SyncHltvResponse,
  Top20Weights,
  UpdateAccoladesResponse,
  UpdatePlayerAccoladesRequest,
  WeightPresetId,
} from '@shared/types';
import {
  fetchPlayers,
  importPlayersData,
  recordEventAccolades,
  resetPlayersSnapshot,
  syncHltvData,
  syncOnlineAccolades,
  syncOpenData,
  updatePlayerAccolades,
} from './services/api';
import { TopCommandBar } from './components/TopCommandBar';
import { WeightTunerBar } from './components/WeightTunerBar';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { PlayerHeroBanner } from './components/PlayerHeroBanner';
import { RadarChartShowcase } from './components/RadarChartShowcase';
import { CalculationVisualizer } from './components/CalculationVisualizer';
import { HeadToHeadPanel } from './components/HeadToHeadPanel';
import { WhatIfModal } from './components/WhatIfModal';
import {
  SyncImportModal,
  type DataCenterTab,
} from './components/SyncImportModal';
import { HonorsModal, type HonorsTab } from './components/HonorsModal';
import { HLTV_SPLIT_PRESETS, SPLIT_LABEL_MAP } from './utils/hltvPresets';

interface StatusToast {
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail: string;
}

export default function App() {
  const isDesktop = Boolean(
    typeof window !== 'undefined' && window.hltvDesktop?.isDesktop,
  );

  const [players, setPlayers] = useState<PlayerRecord[]>([]);
  const [dataSource, setDataSource] = useState<DataSourceStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Calculation controls
  const [weights, setWeights] = useState<Top20Weights>({ ...DEFAULT_WEIGHTS });
  const [activePreset, setActivePreset] = useState<WeightPresetId | 'custom'>(
    'hltv-official',
  );
  const [minBigEventMaps, setMinBigEventMaps] = useState<number>(
    DEFAULT_FILTERS.minBigEventMaps ?? 30,
  );
  const [overrides, setOverrides] = useState<Record<string, PlayerOverride>>({});

  // UI selections & modals
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [comparePlayerId, setComparePlayerId] = useState<string | null>(null);
  const [showWeightTuner, setShowWeightTuner] = useState(true);
  const [isWhatIfOpen, setIsWhatIfOpen] = useState(false);
  const [isDataCenterOpen, setIsDataCenterOpen] = useState(false);
  const [dataCenterTab, setDataCenterTab] = useState<DataCenterTab | undefined>(
    undefined,
  );
  const [isHonorsOpen, setIsHonorsOpen] = useState(false);
  const [honorsTab, setHonorsTab] = useState<HonorsTab>('sync');
  const [honorsPlayerId, setHonorsPlayerId] = useState<string | null>(null);

  // Live sync states & toast
  const [isSyncingOpen, setIsSyncingOpen] = useState(false);
  const [isSyncingHltv, setIsSyncingHltv] = useState(false);
  const [isSyncingAccolades, setIsSyncingAccolades] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [lastOpenSyncResult, setLastOpenSyncResult] =
    useState<OpenSyncResponse | null>(null);
  const [lastHltvSyncResult, setLastHltvSyncResult] =
    useState<SyncHltvResponse | null>(null);
  const [lastSyncAccoladesResult, setLastSyncAccoladesResult] =
    useState<SyncAccoladesResponse | null>(null);
  const [toast, setToast] = useState<StatusToast | null>(null);

  const loadInitialPlayers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchPlayers();
      setPlayers(data.players);
      setDataSource(data.dataSource);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : '无法连接到后端 API (http://localhost:3001)',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialPlayers();
  }, [loadInitialPlayers]);

  // Subscribe to Electron visible-window HLTV capture events
  useEffect(() => {
    const bridge = typeof window !== 'undefined' ? window.hltvDesktop : undefined;
    if (!bridge?.onHltvCaptured) return;

    const unsubscribe = bridge.onHltvCaptured((payload) => {
      if (payload.players && payload.players.length > 0) {
        setPlayers(payload.players);
      }
      if (payload.dataSource) {
        setDataSource(payload.dataSource);
      }
      const splitLabel = SPLIT_LABEL_MAP[payload.split] ?? payload.split;
      const skippedNote =
        payload.skippedUnmatchedCount && payload.skippedUnmatchedCount > 0
          ? `，自动过滤 ${payload.skippedUnmatchedCount} 名非一线选手`
          : '';
      setToast({
        kind: 'success',
        title: `HLTV 实时采集成功 (${splitLabel} · 更新 ${payload.count} 人)`,
        detail:
          payload.message ||
          `已更新 ${payload.count} 名一线选手${skippedNote}并实时重算 Top 20 榜单与雷达图。`,
      });
    });

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  // Real-time local calculation (<16ms) via @shared/scoring
  const calcResult = useMemo(() => {
    return calculateTop20(players, weights, { minBigEventMaps }, overrides);
  }, [players, weights, minBigEventMaps, overrides]);

  // Keep selected player valid as filters/data change
  useEffect(() => {
    if (calcResult.rankedPlayers.length === 0) {
      setSelectedPlayerId(null);
      return;
    }
    const stillExists =
      selectedPlayerId &&
      calcResult.rankedPlayers.some((rp) => rp.player.id === selectedPlayerId);
    if (!stillExists) {
      setSelectedPlayerId(calcResult.rankedPlayers[0].player.id);
    }
  }, [calcResult.rankedPlayers, selectedPlayerId]);

  // Keep compare player valid & distinct from primary
  useEffect(() => {
    if (!comparePlayerId) return;
    const stillExists = calcResult.rankedPlayers.some(
      (rp) => rp.player.id === comparePlayerId,
    );
    if (!stillExists || comparePlayerId === selectedPlayerId) {
      setComparePlayerId(null);
    }
  }, [calcResult.rankedPlayers, comparePlayerId, selectedPlayerId]);

  const selectedRanked = useMemo(() => {
    if (!selectedPlayerId) return calcResult.rankedPlayers[0] ?? null;
    return (
      calcResult.rankedPlayers.find((rp) => rp.player.id === selectedPlayerId) ??
      calcResult.rankedPlayers[0] ??
      null
    );
  }, [calcResult.rankedPlayers, selectedPlayerId]);

  const compareRanked = useMemo(() => {
    if (!comparePlayerId) return null;
    return (
      calcResult.rankedPlayers.find((rp) => rp.player.id === comparePlayerId) ??
      null
    );
  }, [calcResult.rankedPlayers, comparePlayerId]);

  const comparison = useMemo(() => {
    if (!selectedRanked || !compareRanked) return null;
    return comparePlayers(selectedRanked, compareRanked);
  }, [selectedRanked, compareRanked]);

  const handleSelectPreset = (presetId: WeightPresetId) => {
    const found = WEIGHT_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setWeights({ ...found.weights });
    setActivePreset(presetId);
  };

  const handleChangeWeight = (key: keyof Top20Weights, value: number) => {
    setWeights((prev) => ({ ...prev, [key]: value }));
    setActivePreset('custom');
  };

  const handleResetDefault = () => {
    setWeights({ ...DEFAULT_WEIGHTS });
    setActivePreset('hltv-official');
    setMinBigEventMaps(DEFAULT_FILTERS.minBigEventMaps ?? 30);
  };

  const handleToggleCompare = (id: string) => {
    if (id === selectedPlayerId) return;
    setComparePlayerId((prev) => (prev === id ? null : id));
  };

  const handleSwapCompare = () => {
    if (!selectedPlayerId || !comparePlayerId) return;
    const oldPrimary = selectedPlayerId;
    const oldCompare = comparePlayerId;
    setSelectedPlayerId(oldCompare);
    setComparePlayerId(oldPrimary);
  };

  const handleUpdateOverride = (
    playerId: string,
    next: PlayerOverride | undefined,
  ) => {
    setOverrides((prev) => {
      const copy = { ...prev };
      if (!next) {
        delete copy[playerId];
      } else {
        copy[playerId] = next;
      }
      return copy;
    });
  };

  const handleOpenDesktopCapture = async (opts?: {
    split?: ImportTargetSplit;
    url?: string;
  }) => {
    const bridge = window.hltvDesktop;
    if (!bridge?.openHltvCapture) {
      setDataCenterTab('capture');
      setIsDataCenterOpen(true);
      return;
    }
    const defaultPreset = HLTV_SPLIT_PRESETS[0];
    try {
      await bridge.openHltvCapture({
        split: opts?.split ?? defaultPreset.split,
        url: opts?.url ?? defaultPreset.url,
      });
    } catch (err) {
      setToast({
        kind: 'error',
        title: '无法打开 HLTV 采集窗口',
        detail: err instanceof Error ? err.message : '桌面端 IPC 调用失败',
      });
    }
  };

  const handleSyncOpen = async () => {
    setIsSyncingOpen(true);
    try {
      const res = await syncOpenData();
      setLastOpenSyncResult(res);
      if (res.players && res.players.length > 0) {
        setPlayers(res.players);
      }
      if (res.dataSource) {
        setDataSource(res.dataSource);
      }

      const diffPreview =
        res.changes.length > 0
          ? ` 变更示例: ${res.changes
              .slice(0, 3)
              .map((c) => `${c.nickname} (${c.from} → ${c.to})`)
              .join('、')}${res.changes.length > 3 ? ' 等' : ''}。`
          : ' 所有主力阵容均已是最新状态。';

      setToast({
        kind: res.status === 'error' ? 'error' : 'success',
        title:
          res.status === 'error'
            ? 'Valve VRS 阵容同步失败'
            : `Valve VRS 实时阵容同步完成 (${res.rostersUpdated} 项阵容变动)`,
        detail: `${res.message}${diffPreview}`,
      });
    } catch (err) {
      setToast({
        kind: 'error',
        title: 'Valve VRS 同步请求失败',
        detail: err instanceof Error ? err.message : '网络请求异常',
      });
    } finally {
      setIsSyncingOpen(false);
    }
  };

  const handleSyncHltv = async () => {
    setIsSyncingHltv(true);
    try {
      const res = await syncHltvData();
      setLastHltvSyncResult(res);
      if (res.players && res.players.length > 0) {
        setPlayers(res.players);
      }
      if (res.dataSource) {
        setDataSource(res.dataSource);
      }

      if (res.status === 'synced') {
        setToast({
          kind: 'success',
          title: 'HLTV 实时直连同步成功',
          detail: res.message,
        });
      } else if (res.status === 'cloudflare_protected') {
        setToast({
          kind: 'warning',
          title: `HLTV 触发 Cloudflare 防护 (HTTP ${res.httpStatus ?? 403})`,
          detail: `${res.message} 建议使用桌面端实时采集窗口、Valve VRS 自动同步或浏览器一键书签脚本。`,
        });
      } else {
        setToast({
          kind: 'error',
          title: 'HLTV 探测未完成',
          detail: res.message,
        });
      }
    } catch (err) {
      setToast({
        kind: 'error',
        title: 'HLTV 探测请求失败',
        detail: err instanceof Error ? err.message : '网络请求异常',
      });
    } finally {
      setIsSyncingHltv(false);
    }
  };

  const handleImportPlayers = async (
    req: ImportPlayersRequest,
  ): Promise<ImportPlayersResponse> => {
    const res = await importPlayersData(req);
    setPlayers(res.players);
    setDataSource(res.dataSource);
    const skippedText =
      res.skippedUnmatchedCount && res.skippedUnmatchedCount > 0
        ? `，自动过滤 ${res.skippedUnmatchedCount} 名非一线选手`
        : '';
    setToast({
      kind: 'success',
      title: `数据导入成功 (${SPLIT_LABEL_MAP[res.targetSplit] ?? res.targetSplit})`,
      detail: `已更新 ${res.importedCount} 名一线选手${skippedText}，Top 20 排名与雷达图已实时更新。`,
    });
    return res;
  };

  const handleResetSnapshot = async () => {
    setIsResetting(true);
    try {
      const res = await resetPlayersSnapshot();
      setPlayers(res.players);
      setDataSource(res.dataSource);
      setOverrides({});
      setLastOpenSyncResult(null);
      setLastSyncAccoladesResult(null);
      setToast({
        kind: 'success',
        title: '已恢复 2026-12-14 最新基线快照（含新加坡 Major · molodoy MVP / ZywOo 6 MVP / donk 3 MVP）',
        detail: `已重新加载 ${res.players.length} 名一线选手基线数据并清除本地持久化覆盖。`,
      });
    } catch (err) {
      setToast({
        kind: 'error',
        title: '恢复快照失败',
        detail: err instanceof Error ? err.message : '请求异常',
      });
    } finally {
      setIsResetting(false);
    }
  };

  const handleSyncAccolades = async (year = 2026) => {
    setIsSyncingAccolades(true);
    try {
      const res = await syncOnlineAccolades(year, 'merge');
      setLastSyncAccoladesResult(res);
      if (res.players && res.players.length > 0) {
        setPlayers(res.players);
      }
      if (res.dataSource) {
        setDataSource(res.dataSource);
      }
      setToast({
        kind: res.status === 'synced' ? 'success' : 'error',
        title:
          res.status === 'synced'
            ? `HLTV ${res.year} 荣誉在线同步完成（新增 ${res.addedCount} 项 MVP）`
            : 'HLTV 荣誉在线同步失败',
        detail: res.message,
      });
    } catch (err) {
      setToast({
        kind: 'error',
        title: 'HLTV 荣誉在线同步失败',
        detail: err instanceof Error ? err.message : '网络请求异常',
      });
    } finally {
      setIsSyncingAccolades(false);
    }
  };

  const handleUpdatePlayerAccolades = async (
    playerId: string,
    payload: UpdatePlayerAccoladesRequest,
  ): Promise<UpdateAccoladesResponse> => {
    const res = await updatePlayerAccolades(playerId, payload);
    if (res.players && res.players.length > 0) {
      setPlayers(res.players);
    }
    if (res.dataSource) {
      setDataSource(res.dataSource);
    }
    setToast({
      kind: 'success',
      title: '选手 MVP / EVP 荣誉已更新并持久保存',
      detail: `${res.message}，Top 20 排名与 Step 4 荣誉拆解已实时重算。`,
    });
    return res;
  };

  const handleRecordEventAccolades = async (
    payload: BatchEventAccoladesRequest,
  ): Promise<UpdateAccoladesResponse> => {
    const res = await recordEventAccolades(payload);
    if (res.players && res.players.length > 0) {
      setPlayers(res.players);
    }
    if (res.dataSource) {
      setDataSource(res.dataSource);
    }
    setToast({
      kind: 'success',
      title: `赛事「${payload.event}」荣誉已保存`,
      detail: `${res.message}，Top 20 排名已实时重算。`,
    });
    return res;
  };

  const overrideCount = Object.keys(overrides).length;

  return (
    <div className="min-h-screen flex flex-col text-slate-100">
      {/* 1. Top Command Bar */}
      <TopCommandBar
        dataSource={dataSource}
        playerCount={players.length}
        eligibleCount={calcResult.rankedPlayers.length}
        isDesktop={isDesktop}
        isSyncingOpen={isSyncingOpen}
        isResetting={isResetting}
        showWeightTuner={showWeightTuner}
        overrideCount={overrideCount}
        onSyncOpen={() => void handleSyncOpen()}
        onResetSnapshot={() => void handleResetSnapshot()}
        onOpenDesktopCapture={() => void handleOpenDesktopCapture()}
        onOpenHonors={() => {
          setHonorsTab('sync');
          setHonorsPlayerId(selectedRanked?.player.id ?? null);
          setIsHonorsOpen(true);
        }}
        onOpenDataCenter={() => {
          setDataCenterTab(isDesktop ? 'capture' : 'open_sync');
          setIsDataCenterOpen(true);
        }}
        onToggleWeightTuner={() => setShowWeightTuner((v) => !v)}
        onOpenWhatIf={() => setIsWhatIfOpen(true)}
      />

      {/* 2. Collapsible Real-Time Weight Tuner & Presets Bar */}
      {showWeightTuner && (
        <WeightTunerBar
          weights={weights}
          normalizedWeightPcts={calcResult.normalizedWeightPcts}
          activePreset={activePreset}
          minBigEventMaps={minBigEventMaps}
          filteredOutCount={calcResult.filteredOutCount}
          onSelectPreset={handleSelectPreset}
          onChangeWeight={handleChangeWeight}
          onChangeMinMaps={setMinBigEventMaps}
          onResetDefault={handleResetDefault}
        />
      )}

      {/* Optional Toast / Sync Banner */}
      {toast && (
        <div className="max-w-[1640px] w-full mx-auto px-4 lg:px-6 pt-3">
          <div
            className={`rounded-xl px-4 py-2.5 border flex items-start justify-between gap-3 text-xs ${
              toast.kind === 'success'
                ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-200'
                : toast.kind === 'warning'
                  ? 'bg-amber-500/12 border-amber-500/40 text-amber-200'
                  : toast.kind === 'error'
                    ? 'bg-rose-500/12 border-rose-500/40 text-rose-200'
                    : 'bg-sky-500/12 border-sky-500/40 text-sky-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {toast.kind === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : toast.kind === 'warning' ? (
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-bold">{toast.title}</div>
                <div className="opacity-90 mt-0.5 leading-relaxed">
                  {toast.detail}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 rounded hover:bg-white/10 shrink-0"
              aria-label="关闭通知"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1640px] w-full mx-auto px-4 lg:px-6 py-4">
        {loading ? (
          <div className="h-[65vh] flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
            <div className="text-sm font-semibold text-slate-200">
              正在加载 2026 HLTV 选手数据集并初始化 Top 20 评分引擎...
            </div>
          </div>
        ) : loadError ? (
          <div className="max-w-lg mx-auto my-20 rounded-2xl bg-[#111827] border border-rose-500/40 p-6 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
            <h2 className="text-base font-bold text-slate-100">数据加载失败</h2>
            <p className="text-xs text-slate-400">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadInitialPlayers()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#2d7ff9] hover:bg-[#38bdf8] text-white"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              重新加载
            </button>
          </div>
        ) : calcResult.rankedPlayers.length === 0 ? (
          <div className="max-w-lg mx-auto my-20 rounded-2xl bg-[#111827] border border-[#243248] p-6 text-center space-y-3">
            <h2 className="text-base font-bold text-slate-100">
              当前筛选条件下没有合格选手
            </h2>
            <p className="text-xs text-slate-400">
              请调低「最少大赛图数」门槛，或点击重置默认权重与筛选条件。
            </p>
            <button
              type="button"
              onClick={handleResetDefault}
              className="px-4 py-2 rounded-lg text-xs font-bold bg-[#2d7ff9] text-white"
            >
              重置筛选条件
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Top 20 Leaderboard */}
            <div className="lg:col-span-4 xl:col-span-4">
              <LeaderboardPanel
                top20={calcResult.top20}
                bubblePlayers={calcResult.bubblePlayers}
                selectedPlayerId={selectedRanked?.player.id ?? null}
                comparePlayerId={compareRanked?.player.id ?? null}
                onSelectPlayer={(id) => {
                  setSelectedPlayerId(id);
                  if (comparePlayerId === id) {
                    setComparePlayerId(null);
                  }
                }}
                onToggleCompare={handleToggleCompare}
              />
            </div>

            {/* Right Column: Hero + Radar Chart + H2H Diff + 5-Step Calculation Visualizer */}
            <div className="lg:col-span-8 xl:col-span-8 space-y-5 min-w-0">
              {selectedRanked && (
                <>
                  <PlayerHeroBanner
                    rankedPlayer={selectedRanked}
                    isComparing={!!compareRanked}
                    onOpenWhatIf={() => setIsWhatIfOpen(true)}
                    onEditHonors={() => {
                      setHonorsTab('player');
                      setHonorsPlayerId(selectedRanked.player.id);
                      setIsHonorsOpen(true);
                    }}
                    onClearPlayerOverride={() =>
                      handleUpdateOverride(selectedRanked.player.id, undefined)
                    }
                    onClearCompare={() => setComparePlayerId(null)}
                  />

                  {/* Highlight #1: Interactive Data Radar Chart */}
                  <RadarChartShowcase
                    primaryPlayer={selectedRanked}
                    comparePlayer={compareRanked}
                    top20AverageRadar={calcResult.poolStats.top20AverageRadar}
                  />

                  {/* Dual-Player Head-to-Head Diff Panel (when comparing) */}
                  {comparison && (
                    <HeadToHeadPanel
                      comparison={comparison}
                      onSwap={handleSwapCompare}
                      onClose={() => setComparePlayerId(null)}
                    />
                  )}

                  {/* Highlight #2: Top 20 5-Step Calculation Process Visualizer */}
                  <CalculationVisualizer
                    rankedPlayer={selectedRanked}
                    eligiblePlayers={calcResult.poolStats.eligiblePlayers}
                  />
                </>
              )}
            </div>
          </div>
        )}
      </main>

      {/* What-If Simulator Drawer */}
      {selectedRanked && (
        <WhatIfModal
          isOpen={isWhatIfOpen}
          rankedPlayer={selectedRanked}
          override={overrides[selectedRanked.player.id]}
          onUpdateOverride={handleUpdateOverride}
          onResetAllOverrides={() => setOverrides({})}
          totalOverrideCount={overrideCount}
          onClose={() => setIsWhatIfOpen(false)}
        />
      )}

      {/* 4-Tab Live Data Center Modal */}
      <SyncImportModal
        isOpen={isDataCenterOpen}
        initialTab={dataCenterTab}
        isDesktop={isDesktop}
        dataSource={dataSource}
        isSyncingOpen={isSyncingOpen}
        isSyncingHltv={isSyncingHltv}
        isResetting={isResetting}
        lastOpenSyncResult={lastOpenSyncResult}
        lastHltvSyncResult={lastHltvSyncResult}
        onOpenDesktopCapture={handleOpenDesktopCapture}
        onSyncOpen={handleSyncOpen}
        onSyncHltv={handleSyncHltv}
        onImport={handleImportPlayers}
        onResetSnapshot={handleResetSnapshot}
        onClose={() => setIsDataCenterOpen(false)}
      />

      {/* Online Honors Center & Persistent MVP/EVP Editor Modal */}
      <HonorsModal
        isOpen={isHonorsOpen}
        initialTab={honorsTab}
        initialPlayerId={honorsPlayerId}
        players={players}
        isSyncingAccolades={isSyncingAccolades}
        lastSyncAccoladesResult={lastSyncAccoladesResult}
        onSyncAccolades={handleSyncAccolades}
        onRecordEventAccolades={handleRecordEventAccolades}
        onUpdatePlayerAccolades={handleUpdatePlayerAccolades}
        onClose={() => setIsHonorsOpen(false)}
      />
    </div>
  );
}
