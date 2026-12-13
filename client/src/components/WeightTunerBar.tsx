import React from 'react';
import { Filter, RotateCcw, Sliders } from 'lucide-react';
import {
  DEFAULT_FILTERS,
  DEFAULT_WEIGHTS,
  STEP_META,
  WEIGHT_PRESETS,
} from '@shared/scoring';
import type { StepId, Top20Weights, WeightPresetId } from '@shared/types';

interface WeightTunerBarProps {
  weights: Top20Weights;
  normalizedWeightPcts: Record<StepId, number>;
  activePreset: WeightPresetId | 'custom';
  minBigEventMaps: number;
  filteredOutCount: number;
  onSelectPreset: (presetId: WeightPresetId) => void;
  onChangeWeight: (key: keyof Top20Weights, value: number) => void;
  onChangeMinMaps: (maps: number) => void;
  onResetDefault: () => void;
}

const SLIDER_SPECS: Array<{
  stepId: StepId;
  weightKey: keyof Top20Weights;
  label: string;
  hint: string;
  accent: string;
}> = [
  {
    stepId: 'base_rating',
    weightKey: 'baseRating',
    label: '基础 Rating 3.0',
    hint: 'Rating 3.0 / RS / ADR / KAST / DPR',
    accent: STEP_META.base_rating.color,
  },
  {
    stepId: 'event_prestige',
    weightKey: 'eventPrestige',
    label: '赛事含金量',
    hint: 'Big Event / Major / Arena',
    accent: STEP_META.event_prestige.color,
  },
  {
    stepId: 'opposition',
    weightKey: 'opposition',
    label: '对手强度',
    hint: 'vs Top 5 / 10 / 20',
    accent: STEP_META.opposition.color,
  },
  {
    stepId: 'accolades',
    weightKey: 'accolades',
    label: '个人荣誉',
    hint: 'MVP / EVP 阶梯计分',
    accent: STEP_META.accolades.color,
  },
  {
    stepId: 'consistency',
    weightKey: 'consistency',
    label: '样本与稳定',
    hint: '地图数 & ≥1.00/1.15占比',
    accent: STEP_META.consistency.color,
  },
];

export const WeightTunerBar: React.FC<WeightTunerBarProps> = ({
  weights,
  normalizedWeightPcts,
  activePreset,
  minBigEventMaps,
  filteredOutCount,
  onSelectPreset,
  onChangeWeight,
  onChangeMinMaps,
  onResetDefault,
}) => {
  const defaultMinMaps = DEFAULT_FILTERS.minBigEventMaps ?? 30;
  const isDefault =
    activePreset === 'hltv-official' &&
    minBigEventMaps === defaultMinMaps &&
    weights.baseRating === DEFAULT_WEIGHTS.baseRating &&
    weights.eventPrestige === DEFAULT_WEIGHTS.eventPrestige &&
    weights.opposition === DEFAULT_WEIGHTS.opposition &&
    weights.accolades === DEFAULT_WEIGHTS.accolades &&
    weights.consistency === DEFAULT_WEIGHTS.consistency;

  return (
    <section className="border-b border-[#243248] bg-[#0e1626]/95">
      <div className="max-w-[1640px] mx-auto px-4 lg:px-6 py-3.5 space-y-3.5">
        {/* Preset chips row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 mr-1">
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              评分模型预设:
            </span>
            {WEIGHT_PRESETS.map((preset) => {
              const active = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  title={preset.description}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                    active
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/70 shadow-sm'
                      : 'bg-[#151e2e] hover:bg-[#1c283d] text-slate-300 border-[#243248]'
                  }`}
                >
                  {preset.shortName}
                </button>
              );
            })}
            {activePreset === 'custom' && (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/35">
                自定义权重
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onResetDefault}
            disabled={isDefault}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#151e2e] hover:bg-[#1c283d] text-slate-300 border border-[#243248] transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            重置默认
          </button>
        </div>

        {/* Sliders grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {SLIDER_SPECS.map((spec) => {
            const rawVal = weights[spec.weightKey];
            const pct = normalizedWeightPcts[spec.stepId] ?? 0;
            return (
              <div
                key={spec.stepId}
                className="rounded-xl bg-[#131d2f] border border-[#243248] px-3 py-2.5 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: spec.accent }}
                      />
                      <span className="text-xs font-semibold text-slate-100">
                        {spec.label}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                      {spec.hint}
                    </p>
                  </div>
                  <span
                    className="text-xs font-bold tabular-nums px-1.5 py-0.5 rounded bg-[#0b1120] border border-[#243248]"
                    style={{ color: spec.accent }}
                  >
                    {pct.toFixed(1)}%
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={1}
                    value={rawVal}
                    aria-label={spec.label}
                    onChange={(e) =>
                      onChangeWeight(spec.weightKey, Number(e.target.value))
                    }
                    className="tactical-slider w-full"
                  />
                  <span className="text-[11px] text-slate-400 tabular-nums w-6 text-right">
                    {rawVal}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Min Big Event Maps filter (Tier-1 Eligibility Gate) */}
          <div className="rounded-xl bg-[#131d2f] border border-[#243248] px-3 py-2.5 flex flex-col justify-between gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <Filter className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-100">
                    大赛资格门槛
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {filteredOutCount > 0
                    ? `已过滤 ${filteredOutCount} 名大赛样本不足选手`
                    : '默认 ≥ 30 大赛图，过滤二线样本'}
                </p>
              </div>
              <span className="text-xs font-bold tabular-nums px-1.5 py-0.5 rounded bg-[#0b1120] border border-[#243248] text-amber-300 whitespace-nowrap">
                ≥ {minBigEventMaps} 图
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={120}
                step={5}
                value={minBigEventMaps}
                aria-label="大赛资格门槛（最少大赛图数）"
                onChange={(e) => onChangeMinMaps(Number(e.target.value))}
                className="tactical-slider slider-gold w-full"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
