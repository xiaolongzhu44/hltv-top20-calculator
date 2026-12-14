import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Globe,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  Accolade,
  BatchEventAccoladesRequest,
  EventTier,
  PlayerRecord,
  SyncAccoladesResponse,
  UpdateAccoladesResponse,
  UpdatePlayerAccoladesRequest,
} from '@shared/types';
import { TIER_LABELS } from '../utils/format';

export type HonorsTab = 'sync' | 'event' | 'player';

interface HonorsModalProps {
  isOpen: boolean;
  initialTab?: HonorsTab;
  initialPlayerId?: string | null;
  players: PlayerRecord[];
  isSyncingAccolades: boolean;
  lastSyncAccoladesResult: SyncAccoladesResponse | null;
  onSyncAccolades: (year?: number) => Promise<void>;
  onRecordEventAccolades: (
    payload: BatchEventAccoladesRequest,
  ) => Promise<UpdateAccoladesResponse>;
  onUpdatePlayerAccolades: (
    playerId: string,
    payload: UpdatePlayerAccoladesRequest,
  ) => Promise<UpdateAccoladesResponse>;
  onClose: () => void;
}

const TIER_OPTIONS: Array<{
  value: EventTier;
  label: string;
  ptsHint: string;
}> = [
  { value: 'major', label: 'Major 特锦赛', ptsHint: 'MVP 10.0 / EVP 4.5' },
  {
    value: 'super_elite',
    label: 'Super-Elite (卡托/科隆/克拉科夫)',
    ptsHint: 'MVP 7.5 / EVP 3.5',
  },
  {
    value: 'elite',
    label: 'Elite 精英赛 (EPL/BLAST/EWC)',
    ptsHint: 'MVP 5.5 / EVP 2.5',
  },
  { value: 'big_event', label: 'Big Event 大型赛', ptsHint: 'MVP 4.0 / EVP 1.75' },
];

const QUICK_EVENTS: Array<{ name: string; tier: EventTier }> = [
  { name: 'PGL Major Singapore 2026', tier: 'major' },
  { name: 'IEM Cologne Major 2026', tier: 'major' },
  { name: 'IEM Kraków 2026', tier: 'super_elite' },
  { name: 'BLAST Rivals Fall 2026', tier: 'elite' },
  { name: 'ESL Pro League Season 24', tier: 'elite' },
];

export const HonorsModal: React.FC<HonorsModalProps> = ({
  isOpen,
  initialTab = 'sync',
  initialPlayerId,
  players,
  isSyncingAccolades,
  lastSyncAccoladesResult,
  onSyncAccolades,
  onRecordEventAccolades,
  onUpdatePlayerAccolades,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<HonorsTab>(initialTab);
  const [syncYear, setSyncYear] = useState<number>(2026);

  // Tab 2: Batch event assignment state
  const [eventName, setEventName] = useState('');
  const [eventTier, setEventTier] = useState<EventTier>('major');
  const [mvpPlayerId, setMvpPlayerId] = useState('');
  const [mvpRating, setMvpRating] = useState('1.35');
  const [evpSelections, setEvpSelections] = useState<Record<string, string>>({});
  const [evpSearch, setEvpSearch] = useState('');
  const [isSavingEvent, setIsSavingEvent] = useState(false);
  const [eventFeedback, setEventFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Tab 3: Single-player honors editor state
  const [selectedEditPlayerId, setSelectedEditPlayerId] = useState<string>('');
  const [newKind, setNewKind] = useState<'mvp' | 'evp'>('evp');
  const [newEventName, setNewEventName] = useState('');
  const [newTier, setNewTier] = useState<EventTier>('major');
  const [newRating, setNewRating] = useState('1.25');
  const [isSavingPlayer, setIsSavingPlayer] = useState(false);
  const [playerFeedback, setPlayerFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setEventFeedback(null);
      setPlayerFeedback(null);
      if (initialPlayerId) {
        setSelectedEditPlayerId(initialPlayerId);
      } else if (!selectedEditPlayerId && players.length > 0) {
        setSelectedEditPlayerId(players[0].id);
      }
    }
  }, [isOpen, initialTab, initialPlayerId, players, selectedEditPlayerId]);

  const sortedPlayers = useMemo(() => {
    return [...players].sort((a, b) => a.nickname.localeCompare(b.nickname));
  }, [players]);

  const filteredEvpPlayers = useMemo(() => {
    const q = evpSearch.trim().toLowerCase();
    if (!q) return sortedPlayers;
    return sortedPlayers.filter((p) =>
      `${p.nickname} ${p.team} ${p.teamTag}`.toLowerCase().includes(q),
    );
  }, [sortedPlayers, evpSearch]);

  const editPlayer = useMemo(() => {
    return (
      players.find((p) => p.id === selectedEditPlayerId) ?? players[0] ?? null
    );
  }, [players, selectedEditPlayerId]);

  if (!isOpen) return null;

  const toggleEvpPlayer = (playerId: string) => {
    setEvpSelections((prev) => {
      const next = { ...prev };
      if (next[playerId] !== undefined) {
        delete next[playerId];
      } else {
        next[playerId] = '1.22';
      }
      return next;
    });
  };

  const handleSubmitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEvent = eventName.trim();
    const evpIds = Object.keys(evpSelections);
    if (!trimmedEvent) {
      setEventFeedback({ type: 'error', text: '请输入或选择赛事名称。' });
      return;
    }
    if (!mvpPlayerId && evpIds.length === 0) {
      setEventFeedback({
        type: 'error',
        text: '请至少选择 1 名 MVP 或 1 名 EVP 选手。',
      });
      return;
    }

    setIsSavingEvent(true);
    setEventFeedback(null);
    try {
      const parsedMvpRating = parseFloat(mvpRating);
      const res = await onRecordEventAccolades({
        event: trimmedEvent,
        tier: eventTier,
        mvpPlayerId: mvpPlayerId || undefined,
        mvpRating: Number.isFinite(parsedMvpRating) ? parsedMvpRating : undefined,
        evpEntries: evpIds.map((pid) => {
          const r = parseFloat(evpSelections[pid]);
          return {
            playerId: pid,
            rating: Number.isFinite(r) ? r : undefined,
          };
        }),
      });
      setEventFeedback({
        type: 'success',
        text: `${res.message}（已持久化并实时重算 Top 20）`,
      });
      setEvpSelections({});
      setMvpPlayerId('');
    } catch (err) {
      setEventFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : '保存赛事荣誉失败',
      });
    } finally {
      setIsSavingEvent(false);
    }
  };

  const handleAddSingleAccolade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPlayer) return;
    const trimmed = newEventName.trim();
    if (!trimmed) {
      setPlayerFeedback({ type: 'error', text: '请输入赛事名称。' });
      return;
    }
    const parsedRating = parseFloat(newRating);
    const entry: Accolade = {
      event: trimmed,
      tier: newTier,
      rating: Number.isFinite(parsedRating) ? parsedRating : 1.25,
    };

    const nextMvps =
      newKind === 'mvp' ? [...editPlayer.mvps, entry] : [...editPlayer.mvps];
    const nextEvps =
      newKind === 'evp' ? [...editPlayer.evps, entry] : [...editPlayer.evps];

    setIsSavingPlayer(true);
    setPlayerFeedback(null);
    try {
      const res = await onUpdatePlayerAccolades(editPlayer.id, {
        mvps: nextMvps,
        evps: nextEvps,
      });
      setPlayerFeedback({
        type: 'success',
        text: `已为 ${editPlayer.nickname} 添加 ${newKind.toUpperCase()}（${trimmed}）并持久保存。${res.message ? '' : ''}`,
      });
      setNewEventName('');
    } catch (err) {
      setPlayerFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : '保存失败',
      });
    } finally {
      setIsSavingPlayer(false);
    }
  };

  const handleRemoveSingleAccolade = async (
    kind: 'mvp' | 'evp',
    index: number,
  ) => {
    if (!editPlayer) return;
    const nextMvps =
      kind === 'mvp'
        ? editPlayer.mvps.filter((_, i) => i !== index)
        : [...editPlayer.mvps];
    const nextEvps =
      kind === 'evp'
        ? editPlayer.evps.filter((_, i) => i !== index)
        : [...editPlayer.evps];

    setIsSavingPlayer(true);
    setPlayerFeedback(null);
    try {
      await onUpdatePlayerAccolades(editPlayer.id, {
        mvps: nextMvps,
        evps: nextEvps,
      });
      setPlayerFeedback({
        type: 'success',
        text: `已移除 ${editPlayer.nickname} 的该项 ${kind.toUpperCase()} 并实时重算排名。`,
      });
    } catch (err) {
      setPlayerFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : '删除失败',
      });
    } finally {
      setIsSavingPlayer(false);
    }
  };

  const tabs: Array<{
    id: HonorsTab;
    label: string;
    badge?: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'sync',
      label: '一键在线同步 HLTV MVP',
      badge: '直连',
      icon: <Globe className="w-3.5 h-3.5" />,
    },
    {
      id: 'event',
      label: '按赛事批量录入 MVP / EVP',
      icon: <Trophy className="w-3.5 h-3.5" />,
    },
    {
      id: 'player',
      label: '单选手 MVP / EVP 精细管理',
      icon: <UserCheck className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-[#0e1626] border border-amber-500/35 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#243248] bg-gradient-to-r from-amber-500/12 via-[#151e2e] to-[#151e2e] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/45 flex items-center justify-center text-amber-300">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                HLTV 个人荣誉中心 · MVP &amp; EVP 实时更新
              </h2>
              <p className="text-[11px] text-slate-400">
                在线同步 Liquipedia 官方 HLTV MVP 榜单，或永久录入最新 Major / 大赛 MVP 与 EVP
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#0b1120] hover:bg-[#1c283d] text-slate-400 hover:text-slate-100 border border-[#243248]"
            aria-label="关闭荣誉中心"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Tab Nav */}
        <div className="px-5 pt-3 pb-0 border-b border-[#243248] bg-[#111827] flex items-center gap-1.5 overflow-x-auto">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-t-xl text-xs font-semibold border-t border-x whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#0e1626] text-amber-300 border-[#243248] -mb-px'
                    : 'bg-transparent text-slate-400 hover:text-slate-200 border-transparent'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                      active
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* TAB 1: Live Liquipedia HLTV MVP Auto-Sync */}
          {activeTab === 'sync' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#111827] border border-amber-500/35 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                      <Award className="w-4 h-4 text-amber-400" />
                      直连 Liquipedia `HLTV/MVP_Awards` 公开 API（免 Cloudflare）
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      自动拉取并解析当年所有 HLTV 官方 MVP（含 Major 高亮标识与赛事分级），与当前一线候选池智能去重合并并持久化。
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={syncYear}
                      onChange={(e) => setSyncYear(Number(e.target.value))}
                      aria-label="同步年份"
                      className="rounded-lg bg-[#0b1120] border border-[#243248] px-2.5 py-2 text-xs font-bold text-slate-100 tabular-nums"
                    >
                      <option value={2026}>2026 赛季</option>
                      <option value={2025}>2025 赛季</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void onSyncAccolades(syncYear)}
                      disabled={isSyncingAccolades}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-[#0b1120] shadow-glow-gold transition-all disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isSyncingAccolades ? 'animate-spin' : ''}`}
                      />
                      {isSyncingAccolades
                        ? '正在拉取最新 MVP...'
                        : `立即在线同步 ${syncYear} HLTV MVP`}
                    </button>
                  </div>
                </div>

                {/* Sync Result Banner & Diff */}
                {lastSyncAccoladesResult && (
                  <div className="space-y-3 pt-1">
                    <div
                      className={`rounded-lg p-3 text-xs flex items-start gap-2.5 border ${
                        lastSyncAccoladesResult.status === 'synced'
                          ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                          : 'bg-rose-500/12 border-rose-500/35 text-rose-200'
                      }`}
                    >
                      {lastSyncAccoladesResult.status === 'synced' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="font-bold">
                          {lastSyncAccoladesResult.message}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] opacity-90 tabular-nums">
                          <span>
                            解析 {lastSyncAccoladesResult.year} MVP 总数:{' '}
                            <strong>{lastSyncAccoladesResult.totalAwardsParsed}</strong>
                          </span>
                          <span>
                            匹配候选选手:{' '}
                            <strong>{lastSyncAccoladesResult.matchedPlayers}</strong> 人
                          </span>
                          <span>
                            新增 MVP:{' '}
                            <strong className="text-amber-300">
                              +{lastSyncAccoladesResult.addedCount}
                            </strong>
                          </span>
                          {lastSyncAccoladesResult.pageTimestamp && (
                            <span>
                              Liquipedia 更新时间:{' '}
                              {new Date(
                                lastSyncAccoladesResult.pageTimestamp,
                              ).toLocaleString('zh-CN')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {lastSyncAccoladesResult.changes.length > 0 ? (
                      <div className="rounded-xl bg-[#0b1120] border border-[#243248] overflow-hidden">
                        <div className="px-3 py-2 border-b border-[#1f2e47] bg-[#131d30] text-[11px] font-bold text-slate-300">
                          本次新增 / 变更 MVP 明细 ({lastSyncAccoladesResult.changes.length})
                        </div>
                        <div className="divide-y divide-[#1a263b] max-h-48 overflow-y-auto">
                          {lastSyncAccoladesResult.changes.map((c, idx) => {
                            const tierInfo =
                              TIER_LABELS[c.tier] ?? TIER_LABELS.big_event;
                            return (
                              <div
                                key={`${c.nickname}-${c.event}-${idx}`}
                                className="px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-emerald-400">
                                    {c.action === 'added' ? '+' : '•'}
                                  </span>
                                  <span className="font-bold text-amber-300">
                                    {c.nickname}
                                  </span>
                                  <span className="text-slate-200">{c.event}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${tierInfo.badgeClass}`}
                                  >
                                    {tierInfo.label} MVP
                                  </span>
                                  {c.date && (
                                    <span className="text-[10px] text-slate-400 tabular-nums">
                                      {c.date}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 px-1">
                        当前所有一线选手的 {lastSyncAccoladesResult.year} MVP 荣誉已与 Liquipedia 官方榜单保持最新一致（0 重复）。
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Helpful note about EVP */}
              <div className="rounded-xl bg-[#111827] border border-[#243248] p-3.5 text-xs text-slate-300 leading-relaxed flex items-start justify-between gap-3 flex-wrap">
                <div className="space-y-1 flex-1 min-w-[260px]">
                  <div className="font-bold text-sky-300">
                    关于 HLTV MVP 与 EVP 的更新说明
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Liquipedia 官方维护完整的实时 HLTV MVP 总表（大型赛事结束数小时内即更新，一键直连即可同步）；而 HLTV EVP 榜单以专题文章形式陆续发布，你可以在「按赛事批量录入」标签页一次性勾选本赛事 MVP + 多名 EVP，永久保存并实时重算 Top 20！
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('event')}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/40 shrink-0"
                >
                  前往批量录入 EVP →
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: Batch Event MVP/EVP Recorder */}
          {activeTab === 'event' && (
            <form onSubmit={handleSubmitEvent} className="space-y-4">
              {/* Quick Event Chips */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-400 mr-1">
                  快速填充 2026 赛事:
                </span>
                {QUICK_EVENTS.map((ev) => (
                  <button
                    key={ev.name}
                    type="button"
                    onClick={() => {
                      setEventName(ev.name);
                      setEventTier(ev.tier);
                    }}
                    className="px-2 py-1 rounded-md text-[11px] bg-[#151e2e] hover:bg-[#1f2e47] text-sky-300 border border-[#243248] transition-colors"
                  >
                    {ev.name}
                  </button>
                ))}
              </div>

              {/* Event Name & Tier */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl bg-[#111827] border border-[#243248] p-3.5">
                <label className="sm:col-span-7 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    赛事名称 (Event Name)
                  </span>
                  <input
                    type="text"
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="例如：PGL Major Singapore 2026"
                    className="w-full rounded-lg bg-[#0b1120] border border-[#243248] focus:border-amber-400/70 focus:outline-none px-3 py-1.5 text-xs text-slate-100"
                  />
                </label>

                <label className="sm:col-span-5 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    赛事级别 (Tier)
                  </span>
                  <select
                    value={eventTier}
                    onChange={(e) => setEventTier(e.target.value as EventTier)}
                    className="w-full rounded-lg bg-[#0b1120] border border-[#243248] focus:border-amber-400/70 focus:outline-none px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    {TIER_OPTIONS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label} ({t.ptsHint})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* MVP Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl bg-[#111827] border border-amber-500/30 p-3.5">
                <label className="sm:col-span-8 space-y-1">
                  <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" />
                    本赛事 MVP 选手 (可选)
                  </span>
                  <select
                    value={mvpPlayerId}
                    onChange={(e) => setMvpPlayerId(e.target.value)}
                    className="w-full rounded-lg bg-[#0b1120] border border-[#243248] focus:border-amber-400/70 focus:outline-none px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="">— 不修改/暂不指定 MVP —</option>
                    {sortedPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nickname} ({p.teamTag})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-4 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    MVP 赛事 Rating 3.0
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.80"
                    max="2.00"
                    value={mvpRating}
                    onChange={(e) => setMvpRating(e.target.value)}
                    className="w-full rounded-lg bg-[#0b1120] border border-[#243248] focus:border-amber-400/70 focus:outline-none px-3 py-1.5 text-xs text-amber-300 font-bold tabular-nums"
                  />
                </label>
              </div>

              {/* Multi-Select EVP Pills */}
              <div className="rounded-xl bg-[#111827] border border-[#243248] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1">
                    <Star className="w-3.5 h-3.5" />
                    勾选本赛事 EVP 选手 (已选 {Object.keys(evpSelections).length} 人)
                  </span>

                  <div className="relative w-48">
                    <Search className="w-3 h-3 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={evpSearch}
                      onChange={(e) => setEvpSearch(e.target.value)}
                      placeholder="筛选选手..."
                      className="w-full pl-7 pr-2 py-1 rounded-md text-[11px] bg-[#0b1120] border border-[#243248] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
                  {filteredEvpPlayers.map((p) => {
                    const selected = evpSelections[p.id] !== undefined;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleEvpPlayer(p.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
                          selected
                            ? 'bg-sky-500/25 text-sky-100 border-sky-400/80 shadow-sm'
                            : 'bg-[#0b1120] hover:bg-[#162236] text-slate-300 border-[#243248]'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 text-sky-300" />}
                        <span>{p.nickname}</span>
                        <span className="text-[10px] text-slate-400">
                          {p.teamTag}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected EVP Rating Tweaks */}
                {Object.keys(evpSelections).length > 0 && (
                  <div className="pt-2 border-t border-[#1f2e47] flex flex-wrap gap-2">
                    {Object.entries(evpSelections).map(([pid, rVal]) => {
                      const pl = players.find((p) => p.id === pid);
                      if (!pl) return null;
                      return (
                        <div
                          key={`evp-r-${pid}`}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#0b1120] border border-sky-500/35 text-[11px]"
                        >
                          <span className="font-bold text-sky-200">
                            {pl.nickname}
                          </span>
                          <span className="text-slate-500">R3.0</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0.80"
                            max="2.00"
                            value={rVal}
                            onChange={(e) =>
                              setEvpSelections((prev) => ({
                                ...prev,
                                [pid]: e.target.value,
                              }))
                            }
                            className="w-14 bg-[#111827] border border-[#243248] rounded px-1 py-0.5 text-center text-sky-300 font-bold tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => toggleEvpPlayer(pid)}
                            className="text-slate-400 hover:text-rose-400"
                            aria-label={`取消 ${pl.nickname}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {eventFeedback && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs border ${
                    eventFeedback.type === 'success'
                      ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40'
                      : 'bg-rose-500/15 text-rose-200 border-rose-500/40'
                  }`}
                >
                  {eventFeedback.text}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#151e2e] hover:bg-[#1f2e47] text-slate-300 border border-[#243248]"
                >
                  关闭
                </button>
                <button
                  type="submit"
                  disabled={isSavingEvent}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-[#0b1120] transition-all disabled:opacity-60"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  {isSavingEvent ? '保存中...' : '保存赛事荣誉并实时重算'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: Single-Player Persistent MVP/EVP Editor */}
          {activeTab === 'player' && editPlayer && (
            <div className="space-y-4">
              {/* Player Selector */}
              <div className="rounded-xl bg-[#111827] border border-[#243248] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 flex-1 min-w-[220px]">
                  <span className="text-xs font-bold text-slate-300 shrink-0">
                    选择选手:
                  </span>
                  <select
                    value={editPlayer.id}
                    onChange={(e) => {
                      setSelectedEditPlayerId(e.target.value);
                      setPlayerFeedback(null);
                    }}
                    className="flex-1 rounded-lg bg-[#0b1120] border border-[#243248] focus:border-sky-400/70 focus:outline-none px-3 py-1.5 text-xs font-bold text-slate-100"
                  >
                    {sortedPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nickname} ({p.teamTag}) — {p.mvps.length} MVP /{' '}
                        {p.evps.length} EVP
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex items-center gap-2 text-xs tabular-nums">
                  <span className="px-2 py-1 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/35 font-bold">
                    {editPlayer.mvps.length} MVP
                  </span>
                  <span className="px-2 py-1 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/35 font-bold">
                    {editPlayer.evps.length} EVP
                  </span>
                </div>
              </div>

              {/* Existing MVPs & EVPs Lists */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* MVPs */}
                <div className="rounded-xl bg-[#111827] border border-amber-500/30 p-3.5 space-y-2">
                  <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" />
                    MVP 荣誉 ({editPlayer.mvps.length})
                  </div>
                  {editPlayer.mvps.length === 0 ? (
                    <div className="text-[11px] text-slate-500 py-3">
                      暂无 MVP 记录
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {editPlayer.mvps.map((m, idx) => {
                        const tierInfo =
                          TIER_LABELS[m.tier] ?? TIER_LABELS.big_event;
                        return (
                          <div
                            key={`p-mvp-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-lg bg-[#0b1120] border border-[#243248] px-2.5 py-1.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-100 truncate">
                                {m.event}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span
                                  className={`px-1 py-0.2 rounded text-[9px] border ${tierInfo.badgeClass}`}
                                >
                                  {tierInfo.label}
                                </span>
                                <span className="text-[10px] text-amber-300 font-bold tabular-nums">
                                  R3.0 {m.rating.toFixed(2)}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isSavingPlayer}
                              onClick={() =>
                                void handleRemoveSingleAccolade('mvp', idx)
                              }
                              className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 shrink-0"
                              title="删除该 MVP"
                              aria-label={`删除 ${m.event} MVP`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* EVPs */}
                <div className="rounded-xl bg-[#111827] border border-sky-500/30 p-3.5 space-y-2">
                  <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5" />
                    EVP 荣誉 ({editPlayer.evps.length})
                  </div>
                  {editPlayer.evps.length === 0 ? (
                    <div className="text-[11px] text-slate-500 py-3">
                      暂无 EVP 记录
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {editPlayer.evps.map((ev, idx) => {
                        const tierInfo =
                          TIER_LABELS[ev.tier] ?? TIER_LABELS.big_event;
                        return (
                          <div
                            key={`p-evp-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-lg bg-[#0b1120] border border-[#243248] px-2.5 py-1.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-100 truncate">
                                {ev.event}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span
                                  className={`px-1 py-0.2 rounded text-[9px] border ${tierInfo.badgeClass}`}
                                >
                                  {tierInfo.label}
                                </span>
                                <span className="text-[10px] text-sky-300 font-bold tabular-nums">
                                  R3.0 {ev.rating.toFixed(2)}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isSavingPlayer}
                              onClick={() =>
                                void handleRemoveSingleAccolade('evp', idx)
                              }
                              className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 shrink-0"
                              title="删除该 EVP"
                              aria-label={`删除 ${ev.event} EVP`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Inline Add Form */}
              <form
                onSubmit={handleAddSingleAccolade}
                className="rounded-xl bg-[#111827] border border-[#243248] p-3.5 space-y-3"
              >
                <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-emerald-400" />
                  为 {editPlayer.nickname} 新增一项永久荣誉
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-2 space-y-1">
                    <span className="text-[10px] text-slate-400 block">类型</span>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => setNewKind('mvp')}
                        className={`py-1.5 rounded-lg text-[11px] font-bold border ${
                          newKind === 'mvp'
                            ? 'bg-amber-500/25 text-amber-200 border-amber-400'
                            : 'bg-[#0b1120] text-slate-400 border-[#243248]'
                        }`}
                      >
                        MVP
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewKind('evp')}
                        className={`py-1.5 rounded-lg text-[11px] font-bold border ${
                          newKind === 'evp'
                            ? 'bg-sky-500/25 text-sky-200 border-sky-400'
                            : 'bg-[#0b1120] text-slate-400 border-[#243248]'
                        }`}
                      >
                        EVP
                      </button>
                    </div>
                  </div>

                  <label className="sm:col-span-4 space-y-1">
                    <span className="text-[10px] text-slate-400 block">
                      赛事名称
                    </span>
                    <input
                      type="text"
                      value={newEventName}
                      onChange={(e) => setNewEventName(e.target.value)}
                      placeholder="如 PGL Major Singapore 2026"
                      className="w-full rounded-lg bg-[#0b1120] border border-[#243248] focus:border-sky-400/70 focus:outline-none px-2.5 py-1.5 text-xs text-slate-100"
                    />
                  </label>

                  <label className="sm:col-span-3 space-y-1">
                    <span className="text-[10px] text-slate-400 block">
                      赛事级别
                    </span>
                    <select
                      value={newTier}
                      onChange={(e) => setNewTier(e.target.value as EventTier)}
                      className="w-full rounded-lg bg-[#0b1120] border border-[#243248] px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="major">Major</option>
                      <option value="super_elite">Super-Elite</option>
                      <option value="elite">Elite</option>
                      <option value="big_event">Big Event</option>
                    </select>
                  </label>

                  <label className="sm:col-span-1 space-y-1">
                    <span className="text-[10px] text-slate-400 block">
                      Rating
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.80"
                      max="2.00"
                      value={newRating}
                      onChange={(e) => setNewRating(e.target.value)}
                      className="w-full rounded-lg bg-[#0b1120] border border-[#243248] px-1.5 py-1.5 text-xs text-sky-300 font-bold text-center tabular-nums"
                    />
                  </label>

                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={isSavingPlayer}
                      className="w-full py-1.5 px-2.5 rounded-lg text-xs font-bold bg-[#2d7ff9] hover:bg-[#38bdf8] text-white transition-colors disabled:opacity-60"
                    >
                      {isSavingPlayer ? '保存...' : '添加并保存'}
                    </button>
                  </div>
                </div>
              </form>

              {playerFeedback && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs border ${
                    playerFeedback.type === 'success'
                      ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40'
                      : 'bg-rose-500/15 text-rose-200 border-rose-500/40'
                  }`}
                >
                  {playerFeedback.text}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
