import React from 'react';
import { ArrowLeftRight, GitCompare, Trophy, X } from 'lucide-react';
import { formatRoundSwing, getRating30, getRoundSwing } from '@shared/scoring';
import type { HeadToHeadComparison } from '@shared/types';
import { PlayerAvatar } from './PlayerAvatar';
import { formatScore, formatSigned } from '../utils/format';

interface HeadToHeadPanelProps {
  comparison: HeadToHeadComparison;
  onSwap: () => void;
  onClose: () => void;
}

export const HeadToHeadPanel: React.FC<HeadToHeadPanelProps> = ({
  comparison,
  onSwap,
  onClose,
}) => {
  const { playerA, playerB, scoreDiff, stepDiffs, metricDiffs, summaryText } =
    comparison;

  const maxAbsStepDiff = Math.max(
    1,
    ...stepDiffs.map((d) => Math.abs(d.contributionDiff)),
  );

  return (
    <section className="rounded-2xl bg-[#111827]/95 border border-amber-500/40 shadow-panel overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#243248] bg-gradient-to-r from-sky-500/10 via-[#151e2e] to-amber-500/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitCompare className="w-4 h-4 text-amber-400" />
          <h2 className="text-sm font-bold text-slate-100">
            双人 Head-to-Head 公式差异拆解
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSwap}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#0b1120] hover:bg-[#1b263b] text-slate-300 border border-[#243248] transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
            互换主/对比位
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-[#0b1120] hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 border border-[#243248] transition-colors"
            title="退出双人对比模式"
          >
            <X className="w-3.5 h-3.5" />
            关闭对比
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {/* Matchup Header Cards */}
        <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
          {/* Player A */}
          <div className="md:col-span-5 rounded-xl bg-[#0e182b] border border-sky-500/45 p-3 flex items-center gap-3">
            <PlayerAvatar
              nickname={playerA.player.nickname}
              teamTag={playerA.player.teamTag}
              teamColor={playerA.player.teamColor}
              countryCode={playerA.player.countryCode}
              photoUrl={playerA.player.photoUrl}
              size="md"
              highlight="sky"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-sky-400 tabular-nums">
                  #{playerA.rank}
                </span>
                <span className="text-sm font-extrabold text-slate-50 truncate">
                  {playerA.player.nickname}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                  {playerA.player.teamTag}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                R3.0 {getRating30(playerA.player.stats).toFixed(2)} · RS{' '}
                {formatRoundSwing(getRoundSwing(playerA.player.stats))} ·{' '}
                {playerA.player.mvps.length} MVP / {playerA.player.evps.length}{' '}
                EVP
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-lg font-black text-sky-300 tabular-nums">
                {formatScore(playerA.finalScore)}
              </div>
              <div className="text-[10px] text-slate-400">总分</div>
            </div>
          </div>

          {/* Center Delta */}
          <div className="md:col-span-1 flex flex-col items-center justify-center text-center py-1">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
              VS
            </span>
            <span
              className={`mt-0.5 px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums border ${
                scoreDiff > 0
                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                  : scoreDiff < 0
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-slate-700/30 text-slate-300 border-slate-600'
              }`}
            >
              {formatSigned(scoreDiff, 2)}
            </span>
          </div>

          {/* Player B */}
          <div className="md:col-span-5 rounded-xl bg-[#1b1711] border border-amber-500/45 p-3 flex items-center gap-3">
            <PlayerAvatar
              nickname={playerB.player.nickname}
              teamTag={playerB.player.teamTag}
              teamColor={playerB.player.teamColor}
              countryCode={playerB.player.countryCode}
              photoUrl={playerB.player.photoUrl}
              size="md"
              highlight="gold"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-amber-400 tabular-nums">
                  #{playerB.rank}
                </span>
                <span className="text-sm font-extrabold text-slate-50 truncate">
                  {playerB.player.nickname}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {playerB.player.teamTag}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                R3.0 {getRating30(playerB.player.stats).toFixed(2)} · RS{' '}
                {formatRoundSwing(getRoundSwing(playerB.player.stats))} ·{' '}
                {playerB.player.mvps.length} MVP / {playerB.player.evps.length}{' '}
                EVP
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-lg font-black text-amber-300 tabular-nums">
                {formatScore(playerB.finalScore)}
              </div>
              <div className="text-[10px] text-slate-400">总分</div>
            </div>
          </div>
        </div>

        {/* Verdict Summary Banner */}
        <div className="rounded-xl bg-[#0b1120] border border-[#243248] px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
          <Trophy className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{summaryText}</span>
        </div>

        {/* 5-Stage Contribution Diff Diverging Bars */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-200">
            五阶段得分差拆解 (
            <span className="text-sky-300">{playerA.player.nickname}</span> vs{' '}
            <span className="text-amber-300">{playerB.player.nickname}</span>)
          </div>

          <div className="space-y-2">
            {stepDiffs.map((d) => {
              const barPct = Math.min(
                100,
                (Math.abs(d.contributionDiff) / maxAbsStepDiff) * 100,
              );
              const aWins = d.contributionDiff > 0;
              const bWins = d.contributionDiff < 0;
              return (
                <div
                  key={d.stepId}
                  className="rounded-lg bg-[#0d1526] border border-[#1f2e47] px-3 py-2"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-200">
                      {d.title}
                    </span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="text-sky-300 font-semibold">
                        {d.contributionA.toFixed(2)}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                          aWins
                            ? 'bg-sky-500/15 text-sky-300'
                            : bWins
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {formatSigned(d.contributionDiff, 2)} 分
                      </span>
                      <span className="text-amber-300 font-semibold">
                        {d.contributionB.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Diverging bar from center */}
                  <div className="grid grid-cols-2 gap-1 h-2 items-center">
                    <div className="flex justify-end bg-[#080d18] rounded-l-full h-full overflow-hidden">
                      {aWins && (
                        <div
                          className="h-full bg-sky-400 rounded-l-full transition-all duration-300"
                          style={{ width: `${barPct}%` }}
                        />
                      )}
                    </div>
                    <div className="flex justify-start bg-[#080d18] rounded-r-full h-full overflow-hidden">
                      {bWins && (
                        <div
                          className="h-full bg-amber-400 rounded-r-full transition-all duration-300"
                          style={{ width: `${barPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Core Raw Metrics Side-by-Side Table */}
        <div className="overflow-x-auto rounded-xl border border-[#243248]">
          <table className="w-full text-xs border-collapse tabular-nums">
            <thead>
              <tr className="bg-[#151e2e] text-[11px] text-slate-400 border-b border-[#243248]">
                <th className="py-2 px-3 text-left font-semibold">核心指标</th>
                <th className="py-2 px-3 text-right font-semibold text-sky-300">
                  {playerA.player.nickname}
                </th>
                <th className="py-2 px-3 text-center font-semibold">差值 (A-B)</th>
                <th className="py-2 px-3 text-left font-semibold text-amber-300">
                  {playerB.player.nickname}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1a263b]">
              {metricDiffs.map((m) => (
                <tr key={m.key} className="hover:bg-[#131d30]/70">
                  <td className="py-1.5 px-3 text-slate-300 font-medium">
                    {m.label}
                  </td>
                  <td
                    className={`py-1.5 px-3 text-right font-bold ${
                      m.winner === 'A' ? 'text-sky-300' : 'text-slate-400'
                    }`}
                  >
                    {m.formattedA}
                  </td>
                  <td className="py-1.5 px-3 text-center">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        m.winner === 'A'
                          ? 'bg-sky-500/15 text-sky-300'
                          : m.winner === 'B'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'text-slate-500'
                      }`}
                    >
                      {m.diffFormatted}
                    </span>
                  </td>
                  <td
                    className={`py-1.5 px-3 text-left font-bold ${
                      m.winner === 'B' ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    {m.formattedB}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
