import React, { useState } from 'react';
import {
  Award,
  Calculator,
  ChevronDown,
  ChevronRight,
  Layers,
  Sigma,
  Star,
} from 'lucide-react';
import type { CalculationStep, RankedPlayer } from '@shared/types';
import { TIER_LABELS, formatScore, formatSigned } from '../utils/format';

interface CalculationVisualizerProps {
  rankedPlayer: RankedPlayer;
  eligiblePlayers: number;
}

export const CalculationVisualizer: React.FC<CalculationVisualizerProps> = ({
  rankedPlayer,
  eligiblePlayers,
}) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    base_rating: true,
    event_prestige: true,
    opposition: false,
    accolades: false,
    consistency: false,
  });

  const allExpanded = rankedPlayer.steps.every((s) => expandedIds[s.id]);

  const toggleStep = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAll = () => {
    const nextVal = !allExpanded;
    const nextState: Record<string, boolean> = {};
    for (const s of rankedPlayer.steps) {
      nextState[s.id] = nextVal;
    }
    setExpandedIds(nextState);
  };

  const stepSum = rankedPlayer.steps.reduce((acc, s) => acc + s.contribution, 0);
  const { player } = rankedPlayer;

  return (
    <section className="rounded-2xl bg-[#111827]/90 border border-[#243248] shadow-panel overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#243248] bg-[#151e2e]/85 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-bold text-slate-100">
                Top 20 五步实时计算过程拆解
              </h2>
              <span
                className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/12 text-sky-300 border border-sky-500/30 cursor-help"
                title="HLTV 官方当前为 Rating 3.0（含 2026 校准与 Round Swing，尚未单独命名 3.1）"
              >
                HLTV Rating 3.0 + Round Swing
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              基于 {eligiblePlayers} 名合格一线选手池 Z-Score 标准化与权重加权 · 每步精确可验算
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleAll}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#0b1120] hover:bg-[#1b263b] text-slate-300 border border-[#243248] transition-colors"
        >
          <Layers className="w-3.5 h-3.5 text-sky-400" />
          {allExpanded ? '收起全部步骤' : '展开全部 5 步'}
        </button>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {/* 1. Live Substituted Formula Banner */}
        <div className="rounded-xl bg-gradient-to-r from-[#0e182b] via-[#122038] to-[#0e182b] border border-sky-500/35 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300">
              <Sigma className="w-4 h-4" />
              实时总分代入公式 ({player.nickname} · #{rankedPlayer.rank})
            </div>
            <div className="flex items-center gap-2 text-xs tabular-nums">
              {rankedPlayer.scoreDelta !== 0 && (
                <span
                  className={`px-2 py-0.5 rounded font-semibold border ${
                    rankedPlayer.scoreDelta > 0
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                  }`}
                >
                  较默认权重 {formatSigned(rankedPlayer.scoreDelta, 2)} 分
                </span>
              )}
              <span className="px-2 py-0.5 rounded bg-[#0b1120] text-slate-300 border border-[#243248]">
                加和校验: {stepSum.toFixed(2)} = {rankedPlayer.finalScore.toFixed(2)}
              </span>
            </div>
          </div>

          {/* Color-coded live equation chips */}
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs sm:text-sm tabular-nums bg-[#080d18] rounded-lg px-3.5 py-2.5 border border-[#1f2e47]">
            <span className="font-extrabold text-amber-300">
              总分 {formatScore(rankedPlayer.finalScore)}
            </span>
            <span className="text-slate-500">=</span>
            {rankedPlayer.steps.map((step, idx) => (
              <React.Fragment key={step.id}>
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-[#0f1729]"
                  style={{
                    borderColor: `${step.color}55`,
                    color: step.color,
                  }}
                >
                  <span className="text-slate-300 text-[11px] font-sans">
                    {step.shortTitle}
                  </span>
                  <span className="font-bold">{step.contribution.toFixed(2)}</span>
                </span>
                {idx < rankedPlayer.steps.length - 1 && (
                  <span className="text-slate-500 font-bold">+</span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* 2. Score Contribution Waterfall / Stacked Bar */}
        <div className="rounded-xl bg-[#0d1424] border border-[#243248] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">
              五阶段得分贡献瀑布条 (总分上限 100.00)
            </span>
            <span className="text-slate-400 tabular-nums">
              已获 <strong className="text-sky-300">{rankedPlayer.finalScore.toFixed(2)}</strong> / 100 分
            </span>
          </div>

          {/* Stacked Bar */}
          <div className="h-7 rounded-lg bg-[#080d18] border border-[#1f2e47] p-1 flex items-center gap-0.5 overflow-hidden">
            {rankedPlayer.steps.map((step) => {
              const widthPct = Math.max(0, Math.min(100, step.contribution));
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  title={`${step.title}: +${step.contribution.toFixed(2)} 分 (权重 ${step.weightPct.toFixed(1)}%)`}
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: step.color,
                  }}
                  className="h-full rounded-[4px] flex items-center justify-center text-[10px] font-extrabold text-[#0b1120] tabular-nums transition-all duration-300 hover:brightness-110 overflow-hidden px-1"
                >
                  {widthPct >= 7 ? step.contribution.toFixed(1) : ''}
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-0.5">
            {rankedPlayer.steps.map((step) => (
              <div
                key={`leg-${step.id}`}
                className="flex items-center justify-between gap-1 text-[11px] bg-[#111827] rounded-lg px-2 py-1 border border-[#1e2c44]"
              >
                <span className="inline-flex items-center gap-1.5 text-slate-300 truncate">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: step.color }}
                  />
                  {step.shortTitle}
                </span>
                <span
                  className="font-bold tabular-nums shrink-0"
                  style={{ color: step.color }}
                >
                  +{step.contribution.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 3. 5-Step Expandable Calculation Pipeline */}
        <div className="space-y-2.5">
          {rankedPlayer.steps.map((step: CalculationStep) => {
            const isOpen = !!expandedIds[step.id];
            return (
              <div
                key={step.id}
                className="rounded-xl bg-[#0e1626] border border-[#243248] overflow-hidden transition-colors"
              >
                {/* Step Summary Header */}
                <button
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#141f35] transition-colors text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-slate-400">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-sky-400" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </span>

                    <span
                      className="px-2 py-0.5 rounded-md text-[11px] font-extrabold tabular-nums border shrink-0"
                      style={{
                        backgroundColor: `${step.color}20`,
                        borderColor: `${step.color}55`,
                        color: step.color,
                      }}
                    >
                      Step {step.stepNumber}
                    </span>

                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                        {step.title}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {step.rawSummary}
                      </div>
                    </div>
                  </div>

                  {/* Normalized score + Weight + Earned Points */}
                  <div className="flex items-center gap-3 sm:gap-4 shrink-0 ml-auto tabular-nums">
                    <div className="hidden sm:flex flex-col items-end w-24">
                      <span className="text-[10px] text-slate-400">
                        环节得分 {step.normalizedScore.toFixed(1)}/100
                      </span>
                      <div className="w-full h-1.5 rounded-full bg-[#080d18] mt-1 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, step.normalizedScore)}%`,
                            backgroundColor: step.color,
                          }}
                        />
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] text-slate-400">
                        权重 {step.weightPct.toFixed(1)}%
                      </div>
                      <div
                        className="text-sm font-extrabold"
                        style={{ color: step.color }}
                      >
                        +{step.contribution.toFixed(2)} 分
                      </div>
                    </div>
                  </div>
                </button>

                {/* Step Expanded Mathematical Details */}
                {isOpen && (
                  <div className="px-4 pb-4 pt-1 border-t border-[#1c2940] space-y-3 bg-[#0b1120]/70">
                    {/* Formula + Substituted calculation */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 pt-2">
                      <div className="rounded-lg bg-[#111a2d] border border-[#22314a] p-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1">
                          数学公式 (Z-Score 标准化映射: 56 + 15.5×Z)
                        </div>
                        <div className="font-mono text-xs text-slate-200 break-words leading-relaxed">
                          {step.formula}
                        </div>
                      </div>

                      <div className="rounded-lg bg-[#111a2d] border border-[#22314a] p-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-sky-400 font-semibold mb-1">
                          实时数值代入验算
                        </div>
                        <div className="font-mono text-xs text-sky-200 tabular-nums break-words leading-relaxed">
                          {step.substitutedFormula}
                        </div>
                      </div>
                    </div>

                    {/* Metrics Breakdown Table */}
                    <div className="overflow-x-auto rounded-lg border border-[#1f2e47]">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="bg-[#131d30] text-[11px] text-slate-400 border-b border-[#1f2e47]">
                            <th className="py-2 px-3 font-semibold">细项指标</th>
                            <th className="py-2 px-2.5 font-semibold text-right">原始值</th>
                            <th className="py-2 px-2.5 font-semibold text-right">池均值 ± 标准差</th>
                            <th className="py-2 px-2.5 font-semibold text-right">Z-Score</th>
                            <th className="py-2 px-2.5 font-semibold text-right">标准分 (0–100)</th>
                            <th className="py-2 px-2.5 font-semibold text-right">子权重</th>
                            <th className="py-2 px-3 font-semibold text-right">子项贡献</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1a263b] tabular-nums">
                          {step.metrics.map((m) => (
                            <tr key={m.key} className="hover:bg-[#121b2d]/60">
                              <td className="py-2 px-3 font-medium text-slate-200">
                                {m.label}
                              </td>
                              <td className="py-2 px-2.5 text-right font-bold text-slate-50">
                                {m.formattedValue}
                              </td>
                              <td className="py-2 px-2.5 text-right text-slate-400">
                                {m.poolMean.toFixed(2)} ± {m.poolStdDev.toFixed(2)}
                              </td>
                              <td
                                className={`py-2 px-2.5 text-right font-semibold ${
                                  m.zScore >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {formatSigned(m.zScore, 2)}
                              </td>
                              <td className="py-2 px-2.5 text-right font-semibold text-sky-300">
                                {m.normalizedScore.toFixed(1)}
                              </td>
                              <td className="py-2 px-2.5 text-right text-slate-400">
                                {(m.subWeight * 100).toFixed(0)}%
                              </td>
                              <td className="py-2 px-3 text-right font-bold text-slate-100">
                                {m.subContribution.toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Extra Accolades Medal Showcase inside Step 4 */}
                    {step.id === 'accolades' && (
                      <div className="rounded-lg bg-[#111a2d] border border-[#22314a] p-3 space-y-2">
                        <div className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                          <span>赛季个人荣誉明细 (MVP / EVP)</span>
                          <span className="text-amber-300 tabular-nums">
                            原始荣誉分: {rankedPlayer.accoladeRawPoints.toFixed(2)}
                          </span>
                        </div>
                        {player.mvps.length === 0 && player.evps.length === 0 ? (
                          <div className="text-[11px] text-slate-500">
                            本赛季暂无大型赛事 MVP / EVP 记录
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {player.mvps.map((m, idx) => {
                              const tierInfo =
                                TIER_LABELS[m.tier] ?? TIER_LABELS.big_event;
                              return (
                                <span
                                  key={`mvp-${idx}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-200 border border-amber-500/40"
                                >
                                  <Award className="w-3 h-3 text-amber-400" />
                                  MVP · {m.event}
                                  <span
                                    className={`ml-0.5 px-1 py-0.2 rounded text-[9px] border ${tierInfo.badgeClass}`}
                                  >
                                    {tierInfo.label}
                                  </span>
                                  <span className="text-amber-300 tabular-nums">
                                    ({m.rating.toFixed(2)})
                                  </span>
                                </span>
                              );
                            })}
                            {player.evps.map((e, idx) => {
                              const tierInfo =
                                TIER_LABELS[e.tier] ?? TIER_LABELS.big_event;
                              return (
                                <span
                                  key={`evp-${idx}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-sky-500/12 text-sky-200 border border-sky-500/35"
                                >
                                  <Star className="w-3 h-3 text-sky-400" />
                                  EVP · {e.event}
                                  <span
                                    className={`ml-0.5 px-1 py-0.2 rounded text-[9px] border ${tierInfo.badgeClass}`}
                                  >
                                    {tierInfo.label}
                                  </span>
                                  <span className="text-sky-300 tabular-nums">
                                    ({e.rating.toFixed(2)})
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
