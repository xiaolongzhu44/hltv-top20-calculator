import React from 'react';
import {
  Activity,
  Database,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Upload,
} from 'lucide-react';
import type { DataSourceStatus } from '@shared/types';

interface TopCommandBarProps {
  dataSource: DataSourceStatus | null;
  playerCount: number;
  eligibleCount: number;
  isSyncing: boolean;
  showWeightTuner: boolean;
  overrideCount: number;
  onSyncHltv: () => void;
  onOpenImportModal: () => void;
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
    case 'hltv_live':
      return {
        label: 'Live HLTV 实时数据',
        dotClass: 'bg-emerald-400 animate-pulse',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      };
    case 'custom_import':
      return {
        label: '自定义导入数据',
        dotClass: 'bg-amber-400',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      };
    case 'merged':
      return {
        label: '快照 + 自定义合并',
        dotClass: 'bg-indigo-400',
        badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
      };
    case 'snapshot':
    default:
      return {
        label: '官方验证快照 (2025–26)',
        dotClass: 'bg-sky-400',
        badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
      };
  }
}

export const TopCommandBar: React.FC<TopCommandBarProps> = ({
  dataSource,
  playerCount,
  eligibleCount,
  isSyncing,
  showWeightTuner,
  overrideCount,
  onSyncHltv,
  onOpenImportModal,
  onToggleWeightTuner,
  onOpenWhatIf,
}) => {
  const sourceBadge = getSourceBadge(dataSource);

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
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-[#151e2e] text-sky-300 border border-[#243248]">
                <Activity className="w-3 h-3" />
                CS2 Analytics
              </span>
            </div>

            <div className="flex items-center gap-2.5 mt-0.5 flex-wrap text-xs text-slate-400">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${sourceBadge.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${sourceBadge.dotClass}`} />
                {sourceBadge.label}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums text-[11px] text-slate-400">
                <Database className="w-3 h-3 text-slate-500" />
                选手池 {eligibleCount}/{playerCount} 人
              </span>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onSyncHltv}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#151e2e] hover:bg-[#1c283d] text-sky-300 border border-sky-500/35 transition-colors disabled:opacity-60 disabled:cursor-wait"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? '同步中...' : '同步 HLTV 数据'}
          </button>

          <button
            type="button"
            onClick={onOpenImportModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#151e2e] hover:bg-[#1c283d] text-slate-200 border border-[#243248] transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-slate-400" />
            导入/编辑数据
          </button>

          <button
            type="button"
            onClick={onOpenWhatIf}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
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
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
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
