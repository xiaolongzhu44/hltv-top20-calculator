import React from 'react';
import {
  Award,
  Edit3,
  ExternalLink,
  GitCompare,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import { formatRoundSwing, getRating30, getRoundSwing } from '@shared/scoring';
import type { RankedPlayer } from '@shared/types';
import { PlayerAvatar } from './PlayerAvatar';
import { TIER_LABELS, formatPct, formatRating, formatScore } from '../utils/format';

interface PlayerHeroBannerProps {
  rankedPlayer: RankedPlayer;
  isComparing: boolean;
  onOpenWhatIf: () => void;
  onEditHonors: () => void;
  onClearPlayerOverride: () => void;
  onClearCompare: () => void;
}

export const PlayerHeroBanner: React.FC<PlayerHeroBannerProps> = ({
  rankedPlayer,
  isComparing,
  onOpenWhatIf,
  onEditHonors,
  onClearPlayerOverride,
  onClearCompare,
}) => {
  const { player } = rankedPlayer;
  const s = player.stats;
  const r30 = getRating30(s);
  const rs = getRoundSwing(s);

  const kpis = [
    {
      label: 'Rating 3.0',
      value: formatRating(r30),
      accent: 'text-sky-300',
      tooltip: 'HLTV 官方当前为 Rating 3.0（含 2026 校准与 Round Swing，尚未单独命名 3.1）',
    },
    {
      label: 'Round Swing (RS)',
      value: formatRoundSwing(rs),
      accent: rs >= 0 ? 'text-emerald-300' : 'text-rose-300',
      tooltip: 'Rating 3.0 核心子指标：每回合动作带来的胜率增量（取代旧版 Impact）',
    },
    { label: 'Big Event', value: formatRating(s.bigEventRating), accent: 'text-indigo-300' },
    { label: 'Major', value: formatRating(s.majorRating), accent: 'text-amber-300' },
    { label: '淘汰赛/场馆', value: formatRating(s.arenaPlayoffRating), accent: 'text-purple-300' },
    { label: 'vs Top 5', value: formatRating(s.vsTop5Rating), accent: 'text-teal-300' },
  ];

  return (
    <section className="rounded-2xl bg-gradient-to-br from-[#131d31] via-[#111827] to-[#0d1526] border border-[#243248] shadow-panel p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        {/* Left: Avatar + Identity */}
        <div className="flex items-center gap-4 min-w-0">
          <PlayerAvatar
            nickname={player.nickname}
            teamTag={player.teamTag}
            teamColor={player.teamColor}
            countryCode={player.countryCode}
            photoUrl={player.photoUrl}
            rank={rankedPlayer.rank}
            size="xl"
            highlight="sky"
          />

          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded-md text-xs font-black tabular-nums ${
                  rankedPlayer.rank === 1
                    ? 'bg-amber-400 text-[#0b1120]'
                    : rankedPlayer.rank === 2
                      ? 'bg-slate-200 text-[#0b1120]'
                      : rankedPlayer.rank === 3
                        ? 'bg-amber-600 text-amber-50'
                        : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                }`}
              >
                Top #{rankedPlayer.rank}
              </span>

              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-50">
                {player.nickname}
              </h2>

              <span
                className="px-2 py-0.5 rounded-md text-xs font-bold border"
                style={{
                  backgroundColor: `${player.teamColor}26`,
                  borderColor: `${player.teamColor}60`,
                  color: '#f8fafc',
                }}
              >
                {player.team}
              </span>

              {rankedPlayer.rankDelta !== 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums border ${
                    rankedPlayer.rankDelta > 0
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                  }`}
                >
                  {rankedPlayer.rankDelta > 0
                    ? `▲ +${rankedPlayer.rankDelta}`
                    : `▼ ${rankedPlayer.rankDelta}`}{' '}
                  (基准 #{rankedPlayer.baselineRank})
                </span>
              )}

              {rankedPlayer.hasOverride && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/45">
                  <Sparkles className="w-3 h-3" />
                  What-If 模拟生效中
                </span>
              )}
            </div>

            <div className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
              <span className="text-slate-200 font-medium">{player.realName}</span>
              <span>·</span>
              <span>
                {player.countryName} ({player.countryCode})
              </span>
              <span>·</span>
              <span>{player.age} 岁</span>
              <span>·</span>
              <span>{player.role}</span>
              <span>·</span>
              <span className="tabular-nums">
                大赛 {s.bigEventMaps} 图 / 总计 {s.mapsPlayed} 图 · ADR {s.adr.toFixed(1)} · KAST {formatPct(s.kast, 1)}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap pt-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35 tabular-nums">
                <Award className="w-3 h-3" />
                {player.mvps.length} MVP
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/35 tabular-nums">
                <Star className="w-3 h-3" />
                {player.evps.length} EVP
              </span>
              <button
                type="button"
                onClick={onEditHonors}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#151e2e] hover:bg-amber-500/20 text-amber-200 border border-amber-500/35 transition-colors"
                title={`管理 ${player.nickname} 的永久 MVP / EVP 荣誉`}
              >
                <Edit3 className="w-3 h-3 text-amber-300" />
                编辑荣誉
              </button>
              {player.hltvProfileUrl && (
                <a
                  href={player.hltvProfileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-sky-300 transition-colors"
                >
                  HLTV 主页
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Right: Score + Actions */}
        <div className="flex items-center gap-3 ml-auto">
          <div className="rounded-xl bg-[#0b1120] border border-sky-500/35 px-4 py-2 text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Top 20 综合评分
            </div>
            <div className="text-2xl font-black text-sky-300 tabular-nums leading-tight">
              {formatScore(rankedPlayer.finalScore)}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={onOpenWhatIf}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/45 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              What-If 推演
            </button>

            {rankedPlayer.hasOverride && (
              <button
                type="button"
                onClick={onClearPlayerOverride}
                className="px-3 py-1 rounded-lg text-[11px] font-medium bg-[#0b1120] hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 border border-[#243248] transition-colors"
              >
                还原此选手数据
              </button>
            )}

            {isComparing && (
              <button
                type="button"
                onClick={onClearCompare}
                className="inline-flex items-center justify-center gap-1 px-3 py-1 rounded-lg text-[11px] font-medium bg-[#0b1120] hover:bg-[#1b263b] text-amber-300 border border-amber-500/35 transition-colors"
              >
                <GitCompare className="w-3 h-3" />
                退出对比
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {kpis.map((k) => (
          <div
            key={k.label}
            title={k.tooltip}
            className="rounded-xl bg-[#0b1120]/85 border border-[#1f2e47] px-3 py-2"
          >
            <div className="text-[10px] text-slate-400 font-medium">{k.label}</div>
            <div className={`text-sm font-extrabold tabular-nums mt-0.5 ${k.accent}`}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Notable Events Strip */}
      {player.notableEvents && player.notableEvents.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap pt-0.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
            <Trophy className="w-3 h-3 text-amber-400" />
            代表赛事:
          </span>
          {player.notableEvents.slice(0, 5).map((ev, idx) => {
            const tierMeta = TIER_LABELS[ev.tier] ?? TIER_LABELS.big_event;
            return (
              <span
                key={`${ev.event}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] bg-[#0b1120] border border-[#22314a] text-slate-200 tabular-nums"
              >
                <span className={`px-1 rounded text-[9px] border ${tierMeta.badgeClass}`}>
                  {ev.placement}
                </span>
                <span>{ev.event}</span>
                <span className="text-sky-300 font-bold">{ev.rating.toFixed(2)}</span>
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
};
