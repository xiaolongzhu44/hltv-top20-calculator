import React from 'react';
import {
  Award,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { formatRoundSwing, getRating30, getRoundSwing } from '@shared/scoring';
import type {
  Accolade,
  EventTier,
  PlayerOverride,
  PlayerStats,
  RankedPlayer,
} from '@shared/types';
import { PlayerAvatar } from './PlayerAvatar';
import { formatScore, formatSigned } from '../utils/format';

interface WhatIfModalProps {
  isOpen: boolean;
  rankedPlayer: RankedPlayer;
  override?: PlayerOverride;
  onUpdateOverride: (playerId: string, next: PlayerOverride | undefined) => void;
  onResetAllOverrides: () => void;
  totalOverrideCount: number;
  onClose: () => void;
}

const STAT_SLIDERS: Array<{
  key: 'rating30' | 'roundSwing' | 'bigEventRating' | 'majorRating' | 'arenaPlayoffRating' | 'vsTop10Rating' | 'adr';
  label: string;
  min: number;
  max: number;
  step: number;
  read: (stats: PlayerStats) => number;
  format: (v: number) => string;
  formatDiff: (d: number) => string;
}> = [
  {
    key: 'rating30',
    label: 'Rating 3.0 (全年总评)',
    min: 0.9,
    max: 1.55,
    step: 0.01,
    read: (s) => getRating30(s),
    format: (v) => v.toFixed(2),
    formatDiff: (d) => formatSigned(d, 2),
  },
  {
    key: 'roundSwing',
    label: 'Round Swing (RS · 回合胜率增量)',
    min: -2.0,
    max: 4.5,
    step: 0.05,
    read: (s) => getRoundSwing(s),
    format: (v) => formatRoundSwing(v),
    formatDiff: (d) => `${formatSigned(d, 2)}%`,
  },
  {
    key: 'bigEventRating',
    label: 'Big Event Rating (大赛)',
    min: 0.9,
    max: 1.55,
    step: 0.01,
    read: (s) => s.bigEventRating,
    format: (v) => v.toFixed(2),
    formatDiff: (d) => formatSigned(d, 2),
  },
  {
    key: 'majorRating',
    label: 'Major Rating (特锦赛)',
    min: 0.85,
    max: 1.6,
    step: 0.01,
    read: (s) => s.majorRating,
    format: (v) => v.toFixed(2),
    formatDiff: (d) => formatSigned(d, 2),
  },
  {
    key: 'arenaPlayoffRating',
    label: 'Arena / Playoff Rating (场馆淘汰赛)',
    min: 0.85,
    max: 1.6,
    step: 0.01,
    read: (s) => s.arenaPlayoffRating,
    format: (v) => v.toFixed(2),
    formatDiff: (d) => formatSigned(d, 2),
  },
  {
    key: 'vsTop10Rating',
    label: 'vs Top 10 Rating (强敌对位)',
    min: 0.85,
    max: 1.55,
    step: 0.01,
    read: (s) => s.vsTop10Rating,
    format: (v) => v.toFixed(2),
    formatDiff: (d) => formatSigned(d, 2),
  },
  {
    key: 'adr',
    label: 'ADR (场均伤害)',
    min: 60,
    max: 110,
    step: 0.5,
    read: (s) => s.adr,
    format: (v) => v.toFixed(1),
    formatDiff: (d) => formatSigned(d, 1),
  },
];

const TIER_OPTIONS: Array<{ tier: EventTier; label: string; mvpPts: number; evpPts: number }> = [
  { tier: 'major', label: 'Major', mvpPts: 10.0, evpPts: 4.5 },
  { tier: 'super_elite', label: 'Super-Elite (卡托/科隆)', mvpPts: 7.5, evpPts: 3.5 },
  { tier: 'elite', label: 'Elite (精英赛)', mvpPts: 5.5, evpPts: 2.5 },
  { tier: 'big_event', label: 'Big Event (大型赛)', mvpPts: 4.0, evpPts: 1.75 },
];

export const WhatIfModal: React.FC<WhatIfModalProps> = ({
  isOpen,
  rankedPlayer,
  override,
  onUpdateOverride,
  onResetAllOverrides,
  totalOverrideCount,
  onClose,
}) => {
  if (!isOpen) return null;

  const { player, originalPlayer } = rankedPlayer;
  const currentStats = player.stats;
  const currentMvps = player.mvps;
  const currentEvps = player.evps;

  const updateStat = (
    key: 'rating30' | 'roundSwing' | 'bigEventRating' | 'majorRating' | 'arenaPlayoffRating' | 'vsTop10Rating' | 'adr',
    val: number,
  ) => {
    const nextStats: Partial<PlayerStats> = {
      ...(override?.stats ?? {}),
      [key]: val,
      ...(key === 'rating30' ? { rating21: val } : {}),
    };
    onUpdateOverride(player.id, {
      ...override,
      stats: nextStats,
    });
  };

  const adjustAccolade = (
    kind: 'mvp' | 'evp',
    tier: EventTier,
    delta: 1 | -1,
  ) => {
    const sourceList: Accolade[] =
      kind === 'mvp' ? [...currentMvps] : [...currentEvps];

    if (delta === 1) {
      const tierLabel =
        TIER_OPTIONS.find((t) => t.tier === tier)?.label ?? tier;
      sourceList.push({
        event: `What-If 模拟 ${tierLabel}`,
        tier,
        rating: Number(Math.max(1.18, getRating30(currentStats)).toFixed(2)),
      });
    } else {
      // Remove last matching tier item
      const idx = [...sourceList]
        .reverse()
        .findIndex((item) => item.tier === tier);
      if (idx === -1) return;
      const realIdx = sourceList.length - 1 - idx;
      sourceList.splice(realIdx, 1);
    }

    onUpdateOverride(player.id, {
      ...override,
      mvps: kind === 'mvp' ? sourceList : override?.mvps ?? currentMvps,
      evps: kind === 'evp' ? sourceList : override?.evps ?? currentEvps,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full bg-[#0d1424] border-l border-[#243248] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#243248] bg-[#151e2e] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                What-If 假设推演模拟器
              </h2>
              <p className="text-[11px] text-slate-400">
                临时微调数据或增减 MVP/EVP，实时观察排名与公式变化
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#0b1120] hover:bg-[#1c283d] text-slate-400 hover:text-slate-100 border border-[#243248]"
            aria-label="关闭模拟器"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Impact Summary Banner */}
        <div className="px-5 py-3.5 border-b border-[#1f2e47] bg-[#111a2d] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar
              nickname={player.nickname}
              teamTag={player.teamTag}
              teamColor={player.teamColor}
              countryCode={player.countryCode}
              photoUrl={player.photoUrl}
              size="md"
              highlight="gold"
            />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-50 truncate">
                {player.nickname}{' '}
                <span className="text-xs font-medium text-slate-400">
                  ({player.teamTag})
                </span>
              </div>
              <div className="text-xs text-slate-300 tabular-nums mt-0.5">
                实时排名:{' '}
                <strong className="text-amber-300">#{rankedPlayer.rank}</strong>
                <span className="text-slate-500 mx-1.5">|</span>
                基准: #{rankedPlayer.baselineRank}
                {rankedPlayer.rankDelta !== 0 && (
                  <span
                    className={`ml-1.5 font-bold ${
                      rankedPlayer.rankDelta > 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    ({rankedPlayer.rankDelta > 0 ? '▲ +' : '▼ '}
                    {rankedPlayer.rankDelta})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="text-right tabular-nums shrink-0">
            <div className="text-lg font-black text-sky-300">
              {formatScore(rankedPlayer.finalScore)}
            </div>
            <div
              className={`text-[11px] font-bold ${
                rankedPlayer.scoreDelta > 0
                  ? 'text-emerald-400'
                  : rankedPlayer.scoreDelta < 0
                    ? 'text-rose-400'
                    : 'text-slate-400'
              }`}
            >
              {formatSigned(rankedPlayer.scoreDelta, 2)} 分
            </div>
          </div>
        </div>

        {/* Scrollable Controls */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Stat Sliders */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-200 uppercase tracking-wider">
              1. 核心竞技指标推演
            </div>

            {STAT_SLIDERS.map((cfg) => {
              const currentVal = cfg.read(currentStats);
              const origVal = cfg.read(originalPlayer.stats);
              const diff = currentVal - origVal;
              return (
                <div
                  key={cfg.key}
                  className="rounded-xl bg-[#111827] border border-[#243248] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      {cfg.label}
                    </span>
                    <div className="flex items-center gap-2 tabular-nums">
                      {Math.abs(diff) > 0.001 && (
                        <span
                          className={`text-[11px] font-bold ${
                            diff > 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {cfg.formatDiff(diff)}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-[#0b1120] border border-[#243248] font-bold text-amber-300">
                        {cfg.format(currentVal)}
                      </span>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={cfg.min}
                    max={cfg.max}
                    step={cfg.step}
                    value={currentVal}
                    onChange={(e) => updateStat(cfg.key, Number(e.target.value))}
                    className="tactical-slider slider-gold w-full"
                  />

                  <div className="flex justify-between text-[10px] text-slate-500 tabular-nums">
                    <span>原始值: {cfg.format(origVal)}</span>
                    <span>
                      范围 {cfg.format(cfg.min)} – {cfg.format(cfg.max)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* MVP / EVP Accolade Editor */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-200 uppercase tracking-wider">
              2. 个人荣誉增减 (MVP / EVP)
            </div>

            <div className="space-y-2">
              {TIER_OPTIONS.map((t) => {
                const mvpCount = currentMvps.filter((m) => m.tier === t.tier).length;
                const evpCount = currentEvps.filter((e) => e.tier === t.tier).length;
                return (
                  <div
                    key={t.tier}
                    className="rounded-xl bg-[#111827] border border-[#243248] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-100">
                        {t.label}
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        MVP +{t.mvpPts}分 · EVP +{t.evpPts}分
                      </div>
                    </div>

                    <div className="flex items-center gap-3 tabular-nums">
                      {/* MVP Counter */}
                      <div className="flex items-center gap-1.5 bg-[#0b1120] rounded-lg px-2 py-1 border border-amber-500/35">
                        <Award className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-[11px] text-amber-200 font-semibold">
                          MVP
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustAccolade('mvp', t.tier, -1)}
                          disabled={mvpCount === 0}
                          className="w-5 h-5 rounded bg-[#151e2e] hover:bg-[#1f2e47] flex items-center justify-center text-slate-200 disabled:opacity-35"
                          aria-label={`减少 ${t.label} MVP`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-4 text-center text-xs font-bold text-amber-300">
                          {mvpCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustAccolade('mvp', t.tier, 1)}
                          className="w-5 h-5 rounded bg-amber-500/25 hover:bg-amber-500/40 flex items-center justify-center text-amber-200"
                          aria-label={`增加 ${t.label} MVP`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      {/* EVP Counter */}
                      <div className="flex items-center gap-1.5 bg-[#0b1120] rounded-lg px-2 py-1 border border-sky-500/35">
                        <Star className="w-3.5 h-3.5 text-sky-400" />
                        <span className="text-[11px] text-sky-200 font-semibold">
                          EVP
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustAccolade('evp', t.tier, -1)}
                          disabled={evpCount === 0}
                          className="w-5 h-5 rounded bg-[#151e2e] hover:bg-[#1f2e47] flex items-center justify-center text-slate-200 disabled:opacity-35"
                          aria-label={`减少 ${t.label} EVP`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-4 text-center text-xs font-bold text-sky-300">
                          {evpCount}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustAccolade('evp', t.tier, 1)}
                          className="w-5 h-5 rounded bg-sky-500/25 hover:bg-sky-500/40 flex items-center justify-center text-sky-200"
                          aria-label={`增加 ${t.label} EVP`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live 5-Step Score Preview */}
          <div className="rounded-xl bg-[#111827] border border-sky-500/35 p-3.5 space-y-2">
            <div className="text-xs font-bold text-sky-300">
              推演后实时公式结果
            </div>
            <div className="font-mono text-xs text-slate-200 tabular-nums leading-relaxed">
              {rankedPlayer.equationSummary}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#243248] bg-[#151e2e] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateOverride(player.id, undefined)}
              disabled={!rankedPlayer.hasOverride}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0b1120] hover:bg-[#1c283d] text-slate-300 border border-[#243248] disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              还原此选手
            </button>
            {totalOverrideCount > 1 && (
              <button
                type="button"
                onClick={onResetAllOverrides}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/35"
              >
                清除全部 ({totalOverrideCount})
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#2d7ff9] hover:bg-[#38bdf8] text-white transition-colors"
          >
            应用并查看主面板
          </button>
        </div>
      </div>
    </div>
  );
};
