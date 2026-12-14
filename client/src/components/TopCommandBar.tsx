import React from 'react';
import {
  Activity,
  Database,
  Globe,
  MonitorDown,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { DataSourceStatus } from '@shared/types';
import { SPLIT_LABEL_MAP } from '../utils/hltvPresets';

interface TopCommandBarProps {
  dataSource: DataSourceStatus | null;
  playerCount: number;
  eligibleCount: number;
  isDesktop: boolean;
  isSyncingOpen: boolean;
  isResetting: boolean;
  showWeightTuner: boolean;
  overrideCount: number;
  onSyncOpen: () => void;
  onResetSnapshot: () => void;
  onOpenDesktopCapture: () => void;
  onOpenHonors: () => void;
  onOpenDataCenter: () => void;
  onToggleWeightTuner: () => void;
  onOpenWhatIf: () => void;
}

function getSourceBadge(dataSource: DataSourceStatus | null) {
  if (!dataSource) {
    return {
      label: '加载数据源...',
      dotClass: 'bg-slate-400',
      badgeClass: 'bg-slate-800/80 text-slate-300 border-slate-700',
    };
  }
  switch (dataSource.mode) {
    case 'live_hltv':
      return {
        label: 'HLTV 实时同步',
        dotClass: 'bg-emerald-400 animate-pulse',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      };
    case 'hltv_capture':
      return {
        label: 'HLTV 实时采集',
        dotClass: 'bg-emerald-400 animate-pulse',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
      };
    case 'open_sync':
      return {
        label: 'Valve VRS 实时阵容',
        dotClass: 'bg-cyan-400 animate-pulse',
        badgeClass: 'bg-cyan-500/15 text-cyan-200 border-cyan-500/40',
      };
    case 'custom_import':
      return {
        label: '自定义导入',
        dotClass: 'bg-amber-400',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      };
    case 'snapshot':
    default:
      return {
        label: '2026 官方基线快照',
        dotClass: 'bg-sky-400',
        badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
      };
  }
}

export const TopCommandBar: React.FC<TopCommandBarProps> = ({
  dataSource,
  playerCount,
  eligibleCount,
  isDesktop,
  isSyncingOpen,
  isResetting,
  showWeightTuner,
  overrideCount,
  onSyncOpen,
  onResetSnapshot,
  onOpenDesktopCapture,
  onOpenHonors,
  onOpenDataCenter,
  onToggleWeightTuner,
  onOpenWhatIf,
}) => {
  const sourceBadge = getSourceBadge(dataSource);
  const capturedSplits = dataSource?.capturedSplits ?? [];

  return (
    <header className="sticky top-0 z-30 border-b border-[#243248] bg-[#0b1120]/95 backdrop-blur-md">
      <div className="max-w-[1640px] mx-auto px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Brand + Status */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2d7ff9] via-[#38bdf8] to-[#0ea5e9] p-[1px] shadow-glow-sky shrink-0">
            <div className="w-full h-full rounded-[11px] bg-[#0b1120] flex items-center justify-center">
              <Trophy className="w-5 h-5 text-amber-400" />
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-50 truncate">
                HLTV Top 20 实时计算引擎
              </h1>
              <span
                className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold tracking-wide bg-[#151e2e] text-sky-300 border border-[#243248] cursor-help"
                title="HLTV 官方当前为 Rating 3.0（含 2026 校准与 Round Swing，尚未单独命名 3.1）"
              >
                <Activity className="w-3 h-3" />
                Rating 3.0 · v1.3
              </span>
            </div>

            <div className="flex items-center gap-2 mt-0.5 flex-wrap text-xs text-slate-400">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${sourceBadge.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${sourceBadge.dotClass}`} />
                {sourceBadge.label}
              </span>

              {dataSource && dataSource.mode !== 'snapshot' && (
                <button
                  type="button"
                  onClick={onResetSnapshot}
                  disabled={isResetting}
                  title="清除本地同步/采集缓存，立即恢复 2026-12-13 最新基线快照"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold bg-rose-500/12 hover:bg-rose-500/22 text-rose-300 border-rose-500/35 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <RotateCcw
                    className={`w-2.5 h-2.5 ${isResetting ? 'animate-spin' : ''}`}
                  />
                  {isResetting ? '重置中...' : '重置基线'}
                </button>
              )}

              {capturedSplits.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-300 border border-emerald-500/30 text-[11px] font-medium">
                  已采集:{' '}
                  {capturedSplits
                    .map((sp) => SPLIT_LABEL_MAP[sp] ?? sp)
                    .join(' / ')}
                </span>
              )}

              <span className="inline-flex items-center gap-1 tabular-nums text-[11px] text-slate-400">
                <Database className="w-3 h-3 text-slate-500" />
                选手池 {eligibleCount}/{playerCount} 人
              </span>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {isDesktop && (
            <button
              type="button"
              onClick={onOpenDesktopCapture}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap bg-gradient-to-r from-emerald-500/25 to-sky-500/25 hover:from-emerald-500/35 hover:to-sky-500/35 text-emerald-200 border border-emerald-400/55 shadow-sm transition-all"
            >
              <MonitorDown className="w-3.5 h-3.5 text-emerald-300" />
              HLTV 实时采集
            </button>
          )}

          <button
            type="button"
            onClick={onOpenHonors}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:from-amber-500/30 hover:to-yellow-500/30 text-amber-200 border border-amber-400/55 shadow-sm transition-all"
            title="在线同步 Liquipedia 官方 HLTV MVP 或永久编辑 MVP / EVP 荣誉"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-300" />
            更新荣誉
          </button>

          <button
            type="button"
            onClick={onSyncOpen}
            disabled={isSyncingOpen}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-[#151e2e] hover:bg-[#1c283d] text-cyan-300 border border-cyan-500/40 transition-colors disabled:opacity-60 disabled:cursor-wait"
            title="从 Valve VRS 官方仓库与 Liquipedia 同步最新 2026 战队阵容"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isSyncingOpen ? 'animate-spin' : ''}`}
            />
            {isSyncingOpen ? '同步阵容中...' : '同步最新阵容'}
          </button>

          <button
            type="button"
            onClick={onOpenDataCenter}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap bg-[#151e2e] hover:bg-[#1c283d] text-slate-200 border border-[#243248] transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-sky-400" />
            数据中心 / 导入
          </button>

          <button
            type="button"
            onClick={onOpenWhatIf}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
              overrideCount > 0
                ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/45'
                : 'bg-[#151e2e] hover:bg-[#1c283d] text-amber-300/90 border-[#243248]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            What-If 模拟
            {overrideCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-500/30 text-amber-200 text-[10px] tabular-nums">
                {overrideCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleWeightTuner}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-all ${
              showWeightTuner
                ? 'bg-[#2d7ff9] text-white border-[#38bdf8] shadow-glow-sky'
                : 'bg-[#151e2e] hover:bg-[#1c283d] text-slate-200 border-[#243248]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            算法权重调参
          </button>
        </div>
      </div>
    </header>
  );
};
