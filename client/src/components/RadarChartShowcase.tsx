import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Info, Radar } from 'lucide-react';
import type { PlayerRadarData, RadarAxisPoint, RankedPlayer } from '@shared/types';
import { formatSigned } from '../utils/format';

interface RadarChartShowcaseProps {
  primaryPlayer: RankedPlayer;
  comparePlayer: RankedPlayer | null;
  top20AverageRadar: PlayerRadarData;
}

type RadarMode = 'formula' | 'gameplay';

const VIEW_W = 516;
const VIEW_H = 388;
const CX = 258;
const CY = 194;
const RADIUS = 122;
const RINGS = [20, 40, 60, 80, 100];

function polarToCartesian(angleRad: number, radius: number) {
  return {
    x: CX + radius * Math.cos(angleRad),
    y: CY + radius * Math.sin(angleRad),
  };
}

function buildPolygonPoints(scores: number[], axisCount: number): string {
  return scores
    .map((score, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / axisCount;
      const r = (Math.max(0, Math.min(100, score)) / 100) * RADIUS;
      const pt = polarToCartesian(angle, r);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');
}

export const RadarChartShowcase: React.FC<RadarChartShowcaseProps> = ({
  primaryPlayer,
  comparePlayer,
  top20AverageRadar,
}) => {
  const [mode, setMode] = useState<RadarMode>('formula');
  const [showPrimary, setShowPrimary] = useState(true);
  const [showAverage, setShowAverage] = useState(true);
  const [showCompare, setShowCompare] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const primaryAxes: RadarAxisPoint[] =
    mode === 'formula'
      ? primaryPlayer.radar.formulaRadar
      : primaryPlayer.radar.gameplayRadar;

  const avgAxes: RadarAxisPoint[] =
    mode === 'formula'
      ? top20AverageRadar.formulaRadar
      : top20AverageRadar.gameplayRadar;

  const compareAxes: RadarAxisPoint[] | null = comparePlayer
    ? mode === 'formula'
      ? comparePlayer.radar.formulaRadar
      : comparePlayer.radar.gameplayRadar
    : null;

  const axisCount = primaryAxes.length || 1;

  const vertices = useMemo(() => {
    return primaryAxes.map((axis, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / axisCount;
      const outer = polarToCartesian(angle, RADIUS);
      const labelPos = polarToCartesian(angle, RADIUS + 28);
      const primaryPt = polarToCartesian(angle, (axis.score / 100) * RADIUS);
      const avgScore = avgAxes[i]?.score ?? axis.poolAvg;
      const avgPt = polarToCartesian(angle, (avgScore / 100) * RADIUS);
      const compAxis = compareAxes?.[i] ?? null;
      const compPt = compAxis
        ? polarToCartesian(angle, (compAxis.score / 100) * RADIUS)
        : null;

      const cos = Math.cos(angle);
      const textAnchor: 'start' | 'middle' | 'end' =
        cos > 0.25 ? 'start' : cos < -0.25 ? 'end' : 'middle';

      return {
        index: i,
        axis,
        avgScore,
        compAxis,
        outer,
        labelPos,
        primaryPt,
        avgPt,
        compPt,
        textAnchor,
      };
    });
  }, [primaryAxes, avgAxes, compareAxes, axisCount]);

  const primaryPolygon = useMemo(
    () =>
      buildPolygonPoints(
        primaryAxes.map((a) => a.score),
        axisCount,
      ),
    [primaryAxes, axisCount],
  );

  const avgPolygon = useMemo(
    () =>
      buildPolygonPoints(
        primaryAxes.map((a, i) => avgAxes[i]?.score ?? a.poolAvg),
        axisCount,
      ),
    [primaryAxes, avgAxes, axisCount],
  );

  const comparePolygon = useMemo(
    () =>
      compareAxes
        ? buildPolygonPoints(
            compareAxes.map((a) => a.score),
            axisCount,
          )
        : '',
    [compareAxes, axisCount],
  );

  const activeVertex = hoveredIdx !== null ? vertices[hoveredIdx] ?? null : null;

  return (
    <section className="rounded-2xl bg-[#111827]/90 border border-[#243248] shadow-panel overflow-hidden">
      {/* Header + Mode Switcher */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#243248] bg-[#151e2e]/85 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/35 flex items-center justify-center text-sky-400">
            <Radar className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-100">
              多维数据雷达图谱
            </h2>
            <p className="text-[11px] text-slate-400">
              0–100 标准化能力映射 · 悬停维度查看精确分位与原始数据
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex rounded-xl bg-[#0b1120] p-1 border border-[#243248]">
          <button
            type="button"
            onClick={() => {
              setMode('formula');
              setHoveredIdx(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              mode === 'formula'
                ? 'bg-[#2d7ff9] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Top 20 评分模型 (8维)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('gameplay');
              setHoveredIdx(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              mode === 'gameplay'
                ? 'bg-[#2d7ff9] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            HLTV 赛场风格 (6维)
          </button>
        </div>
      </div>

      {/* Layer Toggles */}
      <div className="px-4 sm:px-5 py-2.5 border-b border-[#1c283d] bg-[#0e1626]/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowPrimary((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
              showPrimary
                ? 'bg-sky-500/15 text-sky-200 border-sky-400/50'
                : 'bg-[#0b1120] text-slate-500 border-slate-800'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" />
            <span>
              {primaryPlayer.player.nickname} (#{primaryPlayer.rank})
            </span>
            {showPrimary ? (
              <Eye className="w-3 h-3 opacity-75" />
            ) : (
              <EyeOff className="w-3 h-3 opacity-75" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowAverage((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
              showAverage
                ? 'bg-slate-700/35 text-slate-200 border-slate-500/50'
                : 'bg-[#0b1120] text-slate-500 border-slate-800'
            }`}
          >
            <span className="w-3 h-0 border-t-2 border-dashed border-slate-400" />
            <span>Top 20 均值基准线</span>
            {showAverage ? (
              <Eye className="w-3 h-3 opacity-75" />
            ) : (
              <EyeOff className="w-3 h-3 opacity-75" />
            )}
          </button>

          {comparePlayer && (
            <button
              type="button"
              onClick={() => setShowCompare((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                showCompare
                  ? 'bg-amber-500/15 text-amber-200 border-amber-400/55'
                  : 'bg-[#0b1120] text-slate-500 border-slate-800'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
              <span>
                对比: {comparePlayer.player.nickname} (#{comparePlayer.rank})
              </span>
              {showCompare ? (
                <Eye className="w-3 h-3 opacity-75" />
              ) : (
                <EyeOff className="w-3 h-3 opacity-75" />
              )}
            </button>
          )}
        </div>

        <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
          <Info className="w-3 h-3 text-slate-500" />
          同心环刻度: 20 / 40 / 60 / 80 / 100
        </span>
      </div>

      {/* Main Radar Canvas + Live Hover Inspector */}
      <div className="p-4 sm:p-5 bg-tactical-grid">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-center">
          {/* SVG Radar */}
          <div className="xl:col-span-7 flex flex-col items-center justify-center relative">
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              className="w-full max-w-[490px] h-auto overflow-visible select-none"
              role="img"
              aria-label={`${primaryPlayer.player.nickname} 多维数据雷达图`}
            >
              <defs>
                <radialGradient id="radar-sky-fill" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.42" />
                  <stop offset="100%" stopColor="#2d7ff9" stopOpacity="0.16" />
                </radialGradient>
                <radialGradient id="radar-gold-fill" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#d97706" stopOpacity="0.12" />
                </radialGradient>
                <filter id="radar-glow-sky" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Concentric Polygon Rings */}
              {RINGS.map((ring) => {
                const pts = buildPolygonPoints(
                  Array(axisCount).fill(ring),
                  axisCount,
                );
                return (
                  <g key={ring}>
                    <polygon
                      points={pts}
                      fill={ring === 100 ? 'rgba(15, 23, 42, 0.55)' : 'none'}
                      stroke={ring === 100 ? '#334866' : '#1f2e47'}
                      strokeWidth={ring === 100 ? 1.4 : 1}
                    />
                    <text
                      x={CX + 4}
                      y={CY - (ring / 100) * RADIUS + 3}
                      fill="#64748b"
                      fontSize="9.5"
                      fontWeight="600"
                      className="tabular-nums"
                    >
                      {ring}
                    </text>
                  </g>
                );
              })}

              {/* Radial Spokes */}
              {vertices.map((v) => {
                const isHovered = hoveredIdx === v.index;
                return (
                  <line
                    key={`spoke-${v.axis.key}`}
                    x1={CX}
                    y1={CY}
                    x2={v.outer.x}
                    y2={v.outer.y}
                    stroke={isHovered ? '#38bdf8' : '#243248'}
                    strokeWidth={isHovered ? 1.6 : 1}
                  />
                );
              })}

              {/* Layer 1: Top 20 Average Benchmark (Dashed Slate) */}
              {showAverage && avgPolygon && (
                <polygon
                  points={avgPolygon}
                  fill="rgba(148, 163, 184, 0.08)"
                  stroke="#94a3b8"
                  strokeWidth="1.7"
                  strokeDasharray="5 4"
                  className="radar-polygon"
                />
              )}

              {/* Layer 2: Compare Player B (Amber/Gold) */}
              {comparePlayer && showCompare && comparePolygon && (
                <g>
                  <polygon
                    points={comparePolygon}
                    fill="url(#radar-gold-fill)"
                    stroke="#f59e0b"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    className="radar-polygon"
                  />
                  {vertices.map(
                    (v) =>
                      v.compPt && (
                        <circle
                          key={`comp-pt-${v.axis.key}`}
                          cx={v.compPt.x}
                          cy={v.compPt.y}
                          r={hoveredIdx === v.index ? 5.5 : 3.6}
                          fill="#f59e0b"
                          stroke="#0b1120"
                          strokeWidth="1.5"
                          className="radar-point cursor-pointer"
                          onMouseEnter={() => setHoveredIdx(v.index)}
                          onMouseLeave={() => setHoveredIdx(null)}
                        />
                      ),
                  )}
                </g>
              )}

              {/* Layer 3: Primary Player A (Sky Blue) */}
              {showPrimary && primaryPolygon && (
                <g>
                  <polygon
                    points={primaryPolygon}
                    fill="url(#radar-sky-fill)"
                    stroke="#38bdf8"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    filter="url(#radar-glow-sky)"
                    className="radar-polygon"
                  />
                  {vertices.map((v) => (
                    <circle
                      key={`pri-pt-${v.axis.key}`}
                      cx={v.primaryPt.x}
                      cy={v.primaryPt.y}
                      r={hoveredIdx === v.index ? 6 : 4}
                      fill="#38bdf8"
                      stroke="#0b1120"
                      strokeWidth="1.6"
                      className="radar-point cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(v.index)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                  ))}
                </g>
              )}

              {/* Axis Labels & Interactive Hit Targets */}
              {vertices.map((v) => {
                const isHovered = hoveredIdx === v.index;
                return (
                  <g
                    key={`lbl-${v.axis.key}`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(v.index)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <text
                      x={v.labelPos.x}
                      y={v.labelPos.y - 2}
                      textAnchor={v.textAnchor}
                      fill={isHovered ? '#7dd3fc' : '#e2e8f0'}
                      fontSize="11.5"
                      fontWeight={isHovered ? '800' : '600'}
                    >
                      {v.axis.label}
                    </text>
                    <text
                      x={v.labelPos.x}
                      y={v.labelPos.y + 12}
                      textAnchor={v.textAnchor}
                      fill={isHovered ? '#38bdf8' : '#94a3b8'}
                      fontSize="10"
                      fontWeight="700"
                      className="tabular-nums"
                    >
                      {v.axis.score.toFixed(1)}
                      {v.compAxis ? ` / ${v.compAxis.score.toFixed(1)}` : ''}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Right side: Focused Dimension Tooltip Card + Dimension Summary */}
          <div className="xl:col-span-5 space-y-3">
            {/* Interactive Tooltip / Inspector Card */}
            <div className="rounded-xl bg-[#0b1120]/90 border border-[#243248] p-3.5 h-[152px] flex flex-col justify-center overflow-hidden">
              {activeVertex ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-sky-300">
                      {activeVertex.axis.label}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-sky-500/15 text-sky-200 border border-sky-500/30 tabular-nums">
                      第 #{activeVertex.axis.rank} 名 · PR{' '}
                      {activeVertex.axis.percentile.toFixed(0)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-[#111827] border border-[#243248] p-2">
                      <div className="text-[10px] text-slate-400">
                        {primaryPlayer.player.nickname}
                      </div>
                      <div className="text-base font-extrabold text-sky-300 tabular-nums">
                        {activeVertex.axis.score.toFixed(1)}
                        <span className="text-[10px] font-normal text-slate-400 ml-1">
                          / 100
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-300 tabular-nums mt-0.5">
                        原始值: {activeVertex.axis.rawValue}
                      </div>
                    </div>

                    {activeVertex.compAxis && comparePlayer ? (
                      <div className="rounded-lg bg-[#111827] border border-amber-500/35 p-2">
                        <div className="text-[10px] text-amber-300/90">
                          {comparePlayer.player.nickname}
                        </div>
                        <div className="text-base font-extrabold text-amber-300 tabular-nums">
                          {activeVertex.compAxis.score.toFixed(1)}
                          <span className="text-[10px] font-semibold ml-1.5 text-slate-300">
                            ({formatSigned(activeVertex.axis.score - activeVertex.compAxis.score, 1)})
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-300 tabular-nums mt-0.5">
                          原始值: {activeVertex.compAxis.rawValue}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg bg-[#111827] border border-[#243248] p-2">
                        <div className="text-[10px] text-slate-400">
                          Top 20 均值基准
                        </div>
                        <div className="text-base font-extrabold text-slate-200 tabular-nums">
                          {activeVertex.avgScore.toFixed(1)}
                        </div>
                        <div className="text-[10px] tabular-nums mt-0.5 text-emerald-400">
                          差值:{' '}
                          {formatSigned(
                            activeVertex.axis.score - activeVertex.avgScore,
                            1,
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col justify-center space-y-1.5">
                  <div className="text-xs font-bold text-slate-200">
                    {mode === 'formula'
                      ? 'Top 20 评分模型 (8 维全景)'
                      : 'HLTV 赛场风格画像 (6 维战力)'}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    将鼠标悬停在雷达顶点或下方维度卡片上，可即时查看{' '}
                    <span className="text-sky-300 font-semibold">
                      {primaryPlayer.player.nickname}
                    </span>{' '}
                    在该维度的原始数据、Top 20 均值差值及选手池百分位排名。
                  </p>
                  <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400 tabular-nums">
                    <span>
                      均值最高轴:{' '}
                      <strong className="text-sky-300">
                        {
                          [...primaryAxes].sort((a, b) => b.score - a.score)[0]
                            ?.label
                        }
                      </strong>
                    </span>
                    <span>
                      相对短板:{' '}
                      <strong className="text-amber-300">
                        {
                          [...primaryAxes].sort((a, b) => a.score - b.score)[0]
                            ?.label
                        }
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Compact Dimension Score Grid */}
            <div className="grid grid-cols-2 gap-2">
              {vertices.map((v) => {
                const isHovered = hoveredIdx === v.index;
                const diffAvg = v.axis.score - v.avgScore;
                const diffComp = v.compAxis
                  ? v.axis.score - v.compAxis.score
                  : null;
                return (
                  <div
                    key={`card-${v.axis.key}`}
                    onMouseEnter={() => setHoveredIdx(v.index)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className={`rounded-xl px-2.5 py-2 border transition-all cursor-pointer ${
                      isHovered
                        ? 'bg-[#162338] border-sky-400/75'
                        : 'bg-[#0e1626]/90 border-[#243248] hover:border-[#334866]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-slate-200 truncate">
                        {v.axis.label}
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                        #{v.axis.rank} · {v.axis.percentile.toFixed(0)}%
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-1 mt-1">
                      <span className="text-sm font-extrabold text-sky-300 tabular-nums">
                        {v.axis.score.toFixed(1)}
                      </span>
                      {diffComp !== null ? (
                        <span
                          className={`text-[10px] font-bold tabular-nums ${
                            diffComp >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          vs B {formatSigned(diffComp, 1)}
                        </span>
                      ) : (
                        <span
                          className={`text-[10px] font-semibold tabular-nums ${
                            diffAvg >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          均 {formatSigned(diffAvg, 1)}
                        </span>
                      )}
                    </div>

                    {/* Mini progress bar */}
                    <div className="mt-1.5 h-1.5 rounded-full bg-[#090f1d] overflow-hidden relative">
                      {/* Top 20 Avg tick */}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-slate-400/80 z-10"
                        style={{ left: `${Math.min(100, v.avgScore)}%` }}
                      />
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#2d7ff9] to-[#38bdf8] transition-all duration-300"
                        style={{ width: `${Math.min(100, v.axis.score)}%` }}
                      />
                    </div>

                    <div className="text-[10px] text-slate-400 tabular-nums mt-1 truncate">
                      {v.axis.rawValue}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
