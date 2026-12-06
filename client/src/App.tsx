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
  DEFAULT_WEIGHTS,
  WEIGHT_PRESETS,
  calculateTop20,
  comparePlayers,
} from '@shared/scoring';
import type {
  DataSourceStatus,
  ImportPlayersResponse,
  PlayerOverride,
  PlayerRecord,
  SyncHltvResponse,
  Top20Weights,
  WeightPresetId,
} from '@shared/types';
import { fetchPlayers, importPlayersData, syncHltvData } from './services/api';
import { TopCommandBar } from './components/TopCommandBar';
import { WeightTunerBar } from './components/WeightTunerBar';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { PlayerHeroBanner } from './components/PlayerHeroBanner';
import { RadarChartShowcase } from './components/RadarChartShowcase';
import { CalculationVisualizer } from './components/CalculationVisualizer';
import { HeadToHeadPanel } from './components/HeadToHeadPanel';
import { WhatIfModal } from './components/WhatIfModal';
import { SyncImportModal } from './components/SyncImportModal';

interface StatusToast {
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail: string;
}

export default function App() {
  const [players, setPlayers] = useState<PlayerRecord[]>([]);
  const [dataSource, setDataSource] = useState<DataSourceStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Calculation controls
  const [weights, setWeights] = useState<Top20Weights>({ ...DEFAULT_WEIGHTS });
  const [activePreset, setActivePreset] = useState<WeightPresetId | 'custom'>(
    'hltv-official',
  );
  const [minBigEventMaps, setMinBigEventMaps] = useState<number>(0);
  const [overrides, setOverrides] = useState<Record<string, PlayerOverride>>({});

  // UI selections & modals
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [comparePlayerId, setComparePlayerId] = useState<string | null>(null);
  const [showWeightTuner, setShowWeightTuner] = useState(true);
  const [isWhatIfOpen, setIsWhatIfOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Sync status & toast
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<SyncHltvResponse | null>(
    null,
  );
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

  // Real-time local calculation (<16ms) via @shared/scoring
  const calcResult = useMemo(() => {
    return calculateTop20(
      players,
      weights,
      { minBigEventMaps },
      overrides,
    );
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
    setMinBigEventMaps(0);
  };

  const handleToggleCompare = (id: string) => {
    if (id === selectedPlayerId) {
      // If clicking compare on the primary player, ignore or clear compare
      return;
    }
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

  const handleSyncHltv = async () => {
    setIsSyncing(true);
    try {
      const res = await syncHltvData();
      setLastSyncResult(res);
      if (res.players && res.players.length > 0) {
        setPlayers(res.players);
      }
      if (res.dataSource) {
        setDataSource(res.dataSource);
      }

      if (res.status === 'synced') {
        setToast({
          kind: 'success',
          title: 'HLTV 实时数据同步成功',
          detail: res.message,
        });
      } else if (res.status === 'cloudflare_protected') {
        setToast({
          kind: 'warning',
          title: `HLTV 触发 Cloudflare 防护 (HTTP ${res.httpStatus ?? 403})`,
          detail: `${res.message} 如需导入最新统计，可点击「导入/编辑数据」粘贴 HTML/JSON/CSV。`,
        });
      } else {
        setToast({
          kind: 'error',
          title: 'HLTV 同步未完成',
          detail: res.message,
        });
      }
    } catch (err) {
      setToast({
        kind: 'error',
        title: '同步请求失败',
        detail: err instanceof Error ? err.message : '网络请求异常',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleImportPlayers = async (req: {
    format: 'auto' | 'json' | 'csv' | 'html';
    mode: 'merge' | 'replace';
    payload: string;
  }): Promise<ImportPlayersResponse> => {
    const res = await importPlayersData(req);
    setPlayers(res.players);
    setDataSource(res.dataSource);
    setToast({
      kind: 'success',
      title: '自定义数据导入成功',
      detail: `${res.message}，Top 20 排名与雷达图已实时更新。`,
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
        isSyncing={isSyncing}
        showWeightTuner={showWeightTuner}
        overrideCount={overrideCount}
        onSyncHltv={() => void handleSyncHltv()}
        onOpenImportModal={() => setIsImportModalOpen(true)}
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
              正在加载 HLTV 选手数据集并初始化 Top 20 评分引擎...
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

      {/* HLTV Sync & Data Import Modal */}
      <SyncImportModal
        isOpen={isImportModalOpen}
        isSyncing={isSyncing}
        lastSyncResult={lastSyncResult}
        onSyncHltv={handleSyncHltv}
        onImport={handleImportPlayers}
        onClose={() => setIsImportModalOpen(false)}
      />
    </div>
  );
}
