import React, { useMemo, useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  GitCompare,
  Search,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { formatRoundSwing, getRating30, getRoundSwing } from '@shared/scoring';
import type { RankedPlayer } from '@shared/types';
import { PlayerAvatar } from './PlayerAvatar';
import { formatPct, formatRating, formatScore } from '../utils/format';

interface LeaderboardPanelProps {
  top20: RankedPlayer[];
  bubblePlayers: RankedPlayer[];
  selectedPlayerId: string | null;
  comparePlayerId: string | null;
  onSelectPlayer: (id: string) => void;
  onToggleCompare: (id: string) => void;
}

function renderRankMedal(rank: number) {
  if (rank === 1) {
    return (
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 text-[#0b1120] font-black text-sm flex items-center justify-center shadow-glow-gold tabular-nums shrink-0">
        #1
      </div>
    );
  }
  if (rank === 2) {
    return (
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-slate-100 via-slate-300 to-slate-400 text-[#0b1120] font-black text-sm flex items-center justify-center tabular-nums shrink-0">
        #2
      </div>
    );
  }
  if (rank === 3) {
    return (
      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-500 via-amber-700 to-orange-800 text-amber-50 font-black text-sm flex items-center justify-center tabular-nums shrink-0">
        #3
      </div>
    );
  }
  return (
    <div
      className={`w-8 h-8 rounded-lg font-bold text-xs flex items-center justify-center tabular-nums shrink-0 border ${
        rank <= 20
          ? 'bg-[#0e1626] text-slate-200 border-[#243248]'
          : 'bg-[#0b1120] text-slate-400 border-slate-800'
      }`}
    >
      #{rank}
    </div>
  );
}

function renderRankDelta(rp: RankedPlayer) {
  if (rp.isNewToTop20) {
    return (
      <span className="inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 tracking-wide">
        NEW
      </span>
    );
  }
  if (rp.rankDelta > 0) {
    return (
      <span className="inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
        ▲ +{rp.rankDelta}
      </span>
    );
  }
  if (rp.rankDelta < 0) {
    return (
      <span className="inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums bg-rose-500/15 text-rose-400 border border-rose-500/30">
        ▼ {rp.rankDelta}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center whitespace-nowrap px-1.5 py-0.5 rounded text-[10px] font-medium tabular-nums text-slate-500">
      —
    </span>
  );
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  top20,
  bubblePlayers,
  selectedPlayerId,
  comparePlayerId,
  onSelectPlayer,
  onToggleCompare,
}) => {
  const [showBubble, setShowBubble] = useState(false);
  const [query, setQuery] = useState('');

  const normalizedQuery = query.trim().toLowerCase();

  const visibleTop20 = useMemo(() => {
    if (!normalizedQuery) return top20;
    return top20.filter((rp) => {
      const hay =
        `${rp.player.nickname} ${rp.player.realName} ${rp.player.team} ${rp.player.teamTag} ${rp.player.countryCode}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [top20, normalizedQuery]);

  const visibleBubble = useMemo(() => {
    if (!normalizedQuery) return bubblePlayers;
    return bubblePlayers.filter((rp) => {
      const hay =
        `${rp.player.nickname} ${rp.player.realName} ${rp.player.team} ${rp.player.teamTag} ${rp.player.countryCode}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [bubblePlayers, normalizedQuery]);

  const renderCard = (rp: RankedPlayer) => {
    const isSelected = rp.player.id === selectedPlayerId;
    const isCompared = rp.player.id === comparePlayerId;
    const { player } = rp;
    const mvpCount = player.mvps.length;
    const evpCount = player.evps.length;

    return (
      <div
        key={player.id}
        role="button"
        tabIndex={0}
        onClick={() => onSelectPlayer(player.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectPlayer(player.id);
          }
        }}
        className={`group relative rounded-xl p-3 border transition-all cursor-pointer ${
          isSelected
            ? 'bg-[#162236] border-sky-400/80 shadow-glow-sky'
            : isCompared
              ? 'bg-[#1a1f2e] border-amber-400/75 shadow-glow-gold'
              : 'bg-[#111827]/90 hover:bg-[#151e2e] border-[#243248] hover:border-[#334866]'
        }`}
      >
        {/* Top row */}
        <div className="flex items-center gap-2.5">
          {/* Rank & Delta */}
          <div className="flex flex-col items-center gap-1 w-12 min-w-[48px] shrink-0">
            {renderRankMedal(rp.rank)}
            {renderRankDelta(rp)}
          </div>

          {/* Photo / Jersey SVG Avatar */}
          <PlayerAvatar
            nickname={player.nickname}
            teamTag={player.teamTag}
            teamColor={player.teamColor}
            countryCode={player.countryCode}
            photoUrl={player.photoUrl}
            rank={rp.rank}
            size="md"
            highlight={isSelected ? 'sky' : isCompared ? 'gold' : 'none'}
          />

          {/* Player identity */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-sm text-slate-50 truncate">
                {player.nickname}
              </span>
              <span
                className="px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase border"
                style={{
                  backgroundColor: `${player.teamColor}22`,
                  borderColor: `${player.teamColor}55`,
                  color: '#e2e8f0',
                }}
              >
                {player.teamTag}
              </span>
              <span className="text-[10px] font-semibold uppercase text-slate-400 bg-[#0b1120] px-1.5 py-0.5 rounded border border-slate-800">
                {player.countryCode}
              </span>
              {rp.hasOverride && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  title="What-If 模拟数据生效中"
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  模拟
                </span>
              )}
            </div>

            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {player.realName} · {player.role}
            </div>

            {/* MVP / EVP & Mini Stats */}
            <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
              {mvpCount > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 tabular-nums">
                  <Award className="w-2.5 h-2.5" />
                  {mvpCount} MVP
                </span>
              )}
              {evpCount > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/35 tabular-nums">
                  <Star className="w-2.5 h-2.5" />
                  {evpCount} EVP
                </span>
              )}
              <span className="text-[10px] text-slate-400 tabular-nums">
                KAST {formatPct(player.stats.kast, 1)} · ADR{' '}
                {player.stats.adr.toFixed(1)} · RS{' '}
                <span
                  className={
                    getRoundSwing(player.stats) >= 0
                      ? 'text-emerald-300 font-semibold'
                      : 'text-rose-300 font-semibold'
                  }
                >
                  {formatRoundSwing(getRoundSwing(player.stats))}
                </span>
              </span>
            </div>
          </div>

          {/* Right metrics + Compare button */}
          <div className="flex flex-col items-end gap-1 shrink-0">
            <div className="text-right">
              <div className="text-base font-extrabold tabular-nums text-sky-300 leading-none">
                {formatScore(rp.finalScore)}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums mt-1">
                R3.0{' '}
                <span className="text-slate-100 font-semibold">
                  {formatRating(getRating30(player.stats))}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompare(player.id);
              }}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                isCompared
                  ? 'bg-amber-500/25 text-amber-200 border-amber-400/70'
                  : 'bg-[#0b1120]/80 hover:bg-[#1b263b] text-slate-300 border-[#243248]'
              }`}
              title={isCompared ? '取消对比该选手' : '加入双人对比雷达与公式拆解'}
            >
              <GitCompare className="w-2.5 h-2.5" />
              {isCompared ? '对比中' : '对比'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <aside className="rounded-2xl bg-[#111827]/85 border border-[#243248] shadow-panel flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[#243248] bg-[#151e2e]/80 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold text-slate-100">
              Top 20 实时榜单
            </h2>
            <span className="px-1.5 py-0.5 rounded text-[11px] font-semibold tabular-nums bg-sky-500/15 text-sky-300 border border-sky-500/30">
              {top20.length} 人
            </span>
          </div>

          <span className="text-[11px] text-slate-400">
            点击查看拆解 · 对比看差异
          </span>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索选手 ID / 姓名 / 战队 / 国家..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-[#0b1120] border border-[#243248] focus:border-sky-400/70 focus:outline-none text-slate-100 placeholder:text-slate-500"
          />
        </div>
      </div>

      {/* Ranked list */}
      <div className="p-3 space-y-2 overflow-y-auto max-h-[calc(100vh-195px)] min-h-[540px]">
        {visibleTop20.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            没有符合当前筛选条件的 Top 20 选手
          </div>
        ) : (
          visibleTop20.map(renderCard)
        )}

        {/* Bubble #21–#30 Toggle */}
        {bubblePlayers.length > 0 && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowBubble((prev) => !prev)}
              className="w-full py-2 px-3 rounded-xl border border-dashed border-[#2c3d59] hover:border-sky-400/50 bg-[#0e1626] hover:bg-[#141f34] text-xs font-semibold text-slate-300 flex items-center justify-between transition-colors"
            >
              <span>
                候补观察区 (#21 – #{20 + bubblePlayers.length}，共{' '}
                {bubblePlayers.length} 人)
              </span>
              {showBubble ? (
                <ChevronUp className="w-4 h-4 text-sky-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {(showBubble || normalizedQuery.length > 0) && (
              <div className="mt-2 space-y-2">
                {visibleBubble.map(renderCard)}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
