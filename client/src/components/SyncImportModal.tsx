import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  Globe,
  MonitorDown,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import type {
  DataSourceStatus,
  ImportPlayersRequest,
  ImportPlayersResponse,
  ImportTargetSplit,
  OpenSyncResponse,
  SyncHltvResponse,
} from '@shared/types';
import {
  HLTV_SPLIT_PRESETS,
  SPLIT_LABEL_MAP,
  buildBookmarkletHref,
  buildHltvExtractorScript,
} from '../utils/hltvPresets';

export type DataCenterTab = 'capture' | 'open_sync' | 'bookmarklet' | 'manual';

interface SyncImportModalProps {
  isOpen: boolean;
  initialTab?: DataCenterTab;
  isDesktop: boolean;
  dataSource: DataSourceStatus | null;
  isSyncingOpen: boolean;
  isSyncingHltv: boolean;
  isResetting: boolean;
  lastOpenSyncResult: OpenSyncResponse | null;
  lastHltvSyncResult: SyncHltvResponse | null;
  onOpenDesktopCapture: (opts: {
    split: ImportTargetSplit;
    url: string;
  }) => Promise<void>;
  onSyncOpen: () => Promise<void>;
  onSyncHltv: () => Promise<void>;
  onImport: (req: ImportPlayersRequest) => Promise<ImportPlayersResponse>;
  onResetSnapshot: () => Promise<void>;
  onClose: () => void;
}

const SAMPLE_JSON = JSON.stringify(
  [
    {
      id: 'zywoo',
      nickname: 'ZywOo',
      realName: 'Mathieu Herbaut',
      countryCode: 'FR',
      countryName: '法国',
      age: 26,
      team: 'Team Vitality',
      teamTag: 'VIT',
      teamColor: '#eab308',
      role: 'AWPer',
      stats: {
        rating30: 1.36,
        rating21: 1.36,
        roundSwing: 3.18,
        dpr: 0.58,
        kast: 77.2,
        impact: 1.4,
        adr: 88.2,
        kpr: 0.85,
        kdRatio: 1.46,
        headshotPct: 43.2,
        mapsPlayed: 144,
        bigEventMaps: 122,
        bigEventRating: 1.36,
        majorRating: 1.34,
        arenaPlayoffRating: 1.35,
        vsTop5Rating: 1.3,
        vsTop10Rating: 1.33,
        vsTop20Rating: 1.35,
        mapsAbove100Pct: 84.5,
        mapsAbove115Pct: 68.0,
        openingKillRating: 1.27,
        clutchesWon: 66,
      },
      mvps: [],
      evps: [],
      notableEvents: [],
    },
  ],
  null,
  2,
);

const SAMPLE_CSV = `nickname,team,teamTag,countryCode,rating30,roundSwing,bigEventRating,majorRating,arenaPlayoffRating,vsTop5Rating,vsTop10Rating,adr,kast,dpr,mapsPlayed,bigEventMaps
ropz,Team Vitality,VIT,EE,1.21,2.05,1.21,1.23,1.24,1.18,1.2,80.4,75.6,0.61,138,118`;

const SAMPLE_HTML = `<table class="stats-table">
  <tbody>
    <tr>
      <td class="playerCol"><a href="/stats/players/11893/zywoo">ZywOo</a></td>
      <td class="teamCol"><img title="Vitality" /></td>
      <td class="statsDetail">142</td>
      <td class="statsDetail">3220</td>
      <td class="kdDiffCol">+890</td>
      <td class="statsDetail">1.42</td>
      <td class="ratingCol">1.36</td>
    </tr>
  </tbody>
</table>`;

const ALL_SPLITS: ImportTargetSplit[] = [
  'overall',
  'bigEvents',
  'majors',
  'arena',
  'vsTop10',
  'vsTop5',
  'vsTop20',
];

export const SyncImportModal: React.FC<SyncImportModalProps> = ({
  isOpen,
  initialTab,
  isDesktop,
  dataSource,
  isSyncingOpen,
  isSyncingHltv,
  isResetting,
  lastOpenSyncResult,
  lastHltvSyncResult,
  onOpenDesktopCapture,
  onSyncOpen,
  onSyncHltv,
  onImport,
  onResetSnapshot,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<DataCenterTab>(
    initialTab ?? (isDesktop ? 'capture' : 'open_sync'),
  );

  // Tab 3 (Bookmarklet) state
  const [bookmarkletSplit, setBookmarkletSplit] =
    useState<ImportTargetSplit>('overall');
  const [bookmarkletOnlyExisting, setBookmarkletOnlyExisting] = useState(true);
  const [copiedScript, setCopiedScript] = useState(false);
  const bookmarkletAnchorRef = useRef<HTMLAnchorElement | null>(null);

  // Tab 4 (Manual import) state
  const [format, setFormat] = useState<
    'auto' | 'json' | 'csv' | 'html' | 'hltv-rows'
  >('auto');
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [targetSplit, setTargetSplit] = useState<ImportTargetSplit>('overall');
  const [onlyUpdateExisting, setOnlyUpdateExisting] = useState(true);
  const [payload, setPayload] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Compute server endpoint for bookmarklet (works on both dev :3001 and packaged ephemeral port)
  const importEndpoint = useMemo(() => {
    if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
      const { hostname, port } = window.location;
      if (port === '5173') {
        return `http://${hostname}:3001/api/import`;
      }
      return `${window.location.origin}/api/import`;
    }
    return 'http://localhost:3001/api/import';
  }, []);

  const extractorScript = useMemo(
    () =>
      buildHltvExtractorScript(
        bookmarkletSplit,
        importEndpoint,
        bookmarkletOnlyExisting,
      ),
    [bookmarkletSplit, importEndpoint, bookmarkletOnlyExisting],
  );

  const bookmarkletHref = useMemo(
    () =>
      buildBookmarkletHref(
        bookmarkletSplit,
        importEndpoint,
        bookmarkletOnlyExisting,
      ),
    [bookmarkletSplit, importEndpoint, bookmarkletOnlyExisting],
  );

  // Set javascript: href imperatively to avoid React 18 console warning
  useEffect(() => {
    if (activeTab === 'bookmarklet' && bookmarkletAnchorRef.current) {
      bookmarkletAnchorRef.current.setAttribute('href', bookmarkletHref);
    }
  }, [activeTab, bookmarkletHref, isOpen]);

  if (!isOpen) return null;

  const capturedSet = new Set(dataSource?.capturedSplits ?? []);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(extractorScript);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2200);
    } catch {
      // Fallback
      window.prompt('请手动复制以下控制台脚本：', extractorScript);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payload.trim()) {
      setImportFeedback({
        type: 'error',
        text: '请先粘贴 JSON、CSV 或 HLTV 统计表格 HTML 代码，或点击上方填充示例。',
      });
      return;
    }

    setIsImporting(true);
    setImportFeedback(null);
    try {
      const res = await onImport({
        format,
        mode,
        targetSplit,
        onlyUpdateExisting: mode === 'merge' ? onlyUpdateExisting : false,
        payload,
      });
      const skippedText =
        res.skippedUnmatchedCount && res.skippedUnmatchedCount > 0
          ? `，自动过滤 ${res.skippedUnmatchedCount} 名非一线选手${
              res.skippedSampleNames?.length
                ? ` (${res.skippedSampleNames.slice(0, 4).join(', ')}${res.skippedUnmatchedCount > 4 ? ' 等' : ''})`
                : ''
            }`
          : '';
      setImportFeedback({
        type: 'success',
        text: `已更新 ${res.importedCount} 名一线选手${skippedText}（识别格式: ${res.formatDetected.toUpperCase()}，目标维度: ${SPLIT_LABEL_MAP[res.targetSplit] ?? res.targetSplit}，当前共 ${res.totalPlayers} 人）`,
      });
    } catch (err) {
      setImportFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : '数据导入失败，请检查格式。',
      });
    } finally {
      setIsImporting(false);
    }
  };

  const tabs: Array<{
    id: DataCenterTab;
    label: string;
    badge?: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'capture',
      label: '桌面端 HLTV 采集',
      badge: isDesktop ? '推荐' : '.exe',
      icon: <MonitorDown className="w-3.5 h-3.5" />,
    },
    {
      id: 'open_sync',
      label: 'Valve VRS 自动同步',
      badge: '直连',
      icon: <Globe className="w-3.5 h-3.5" />,
    },
    {
      id: 'bookmarklet',
      label: '浏览器一键书签脚本',
      icon: <Bookmark className="w-3.5 h-3.5" />,
    },
    {
      id: 'manual',
      label: '手动导入 (多维度)',
      icon: <Upload className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-[#0e1626] border border-[#243248] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#243248] bg-[#151e2e] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/35 flex items-center justify-center text-sky-400">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                HLTV 实时数据中心 (v1.3 · Rating 3.0 四方案全支持)
              </h2>
              <p className="text-[11px] text-slate-400">
                100% 合规实时更新：桌面端大赛采集 · Valve VRS 官方阵容 · 浏览器书签脚本 · 一线池多维度导入
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#0b1120] hover:bg-[#1c283d] text-slate-400 hover:text-slate-100 border border-[#243248]"
            aria-label="关闭数据中心"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4-Tab Navigation Bar */}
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
                    ? 'bg-[#0e1626] text-sky-300 border-[#243248] -mb-px'
                    : 'bg-transparent text-slate-400 hover:text-slate-200 border-transparent'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                      active
                        ? 'bg-sky-500/20 text-sky-300'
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

        {/* Tab Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* TAB 1: Electron Desktop Visible-Window Capture */}
          {activeTab === 'capture' && (
            <div className="space-y-4">
              {isDesktop ? (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-3.5 text-xs text-emerald-100 flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold text-emerald-200">
                      桌面端实时采集窗口已就绪 (Electron v{window.hltvDesktop?.version ?? '1.3.0'})
                    </div>
                    <p className="text-[11px] text-emerald-100/85 leading-relaxed">
                      点击下方任意 2026 维度按钮将打开真实的 HLTV 可见浏览器窗口。若出现 Cloudflare 验证请直接手动勾选，待表格显示后点击顶部「提取当前页数据」，主界面将自动合并并实时重算 Top 20！
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-4 space-y-2.5">
                  <div className="flex items-start gap-2.5 text-xs text-amber-200">
                    <MonitorDown className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold">
                        当前处于 Web 浏览器模式 — 桌面端采集窗口仅在 Windows `.exe` 应用内可用
                      </div>
                      <p className="text-[11px] text-amber-100/85 leading-relaxed">
                        使用独立打包版 <code className="px-1 py-0.5 rounded bg-black/30">HLTV-Top20-Calculator-1.3.0.exe</code> 可一键打开内置可见 HLTV 窗口直接采集（默认 Big Events 过滤二三线刷分）；在浏览器中，推荐直接使用「方案 2：Valve VRS 自动同步」或「方案 3：浏览器一键书签脚本」！
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pl-6">
                    <button
                      type="button"
                      onClick={() => setActiveTab('bookmarklet')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/50 transition-colors"
                    >
                      前往方案 3：浏览器一键书签脚本
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('open_sync')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#151e2e] hover:bg-[#1f2e47] text-cyan-300 border border-cyan-500/35 transition-colors"
                    >
                      前往方案 2：Valve VRS 同步
                    </button>
                  </div>
                </div>
              )}

              {/* 6 Primary Preset Capture Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {HLTV_SPLIT_PRESETS.slice(0, 6).map((preset) => {
                  const captured = capturedSet.has(preset.split);
                  return (
                    <div
                      key={preset.split}
                      className="rounded-xl bg-[#111827] border border-[#243248] hover:border-sky-500/45 p-3.5 flex flex-col justify-between gap-3 transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-100">
                            {preset.label}
                          </span>
                          {captured && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                              <Check className="w-2.5 h-2.5" />
                              已采集
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {preset.description}
                        </p>
                        <div className="text-[10px] text-sky-300/90 font-medium">
                          更新字段: {preset.fieldsUpdated}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isDesktop ? (
                          <button
                            type="button"
                            onClick={() =>
                              void onOpenDesktopCapture({
                                split: preset.split,
                                url: preset.url,
                              })
                            }
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#2d7ff9] hover:bg-[#38bdf8] text-white transition-colors"
                          >
                            <MonitorDown className="w-3.5 h-3.5" />
                            打开采集窗口
                          </button>
                        ) : (
                          <a
                            href={preset.url}
                            target="_blank"
                            rel="noreferrer"
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#151e2e] hover:bg-[#1f2e47] text-sky-300 border border-[#243248] transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            在浏览器打开 HLTV 页面
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: Valve VRS + Liquipedia Auto Live Sync */}
          {activeTab === 'open_sync' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#111827] border border-cyan-500/35 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                      <Globe className="w-4 h-4 text-cyan-400" />
                      Valve VRS 官方排名仓库 + Liquipedia CS2 自动同步
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      直连 GitHub 官方 <code className="text-cyan-300">ValveSoftware/counter-strike_regional_standings</code> 2026 实时榜单，零 Cloudflare 拦截，自动同步最新 5 人主力阵容、战队标签与缺失选手头像。
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void onSyncOpen()}
                    disabled={isSyncingOpen}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 text-[#07101f] transition-all disabled:opacity-60 shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSyncingOpen ? 'animate-spin' : ''}`}
                    />
                    {isSyncingOpen ? '正在拉取最新 VRS 榜单...' : '立即同步最新阵容'}
                  </button>
                </div>

                {/* VRS Sync Result & Detailed Roster Diff List */}
                {lastOpenSyncResult && (
                  <div className="space-y-3 pt-1">
                    <div
                      className={`rounded-lg p-3 text-xs flex items-start gap-2.5 border ${
                        lastOpenSyncResult.status === 'synced'
                          ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                          : lastOpenSyncResult.status === 'partial'
                            ? 'bg-amber-500/12 border-amber-500/35 text-amber-200'
                            : 'bg-rose-500/12 border-rose-500/35 text-rose-200'
                      }`}
                    >
                      {lastOpenSyncResult.status === 'synced' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="font-bold">
                          {lastOpenSyncResult.message}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] opacity-90 tabular-nums">
                          {lastOpenSyncResult.vrsFile && (
                            <span>
                              VRS 数据文件:{' '}
                              <code className="px-1 py-0.2 rounded bg-black/30">
                                {lastOpenSyncResult.vrsFile}
                              </code>
                            </span>
                          )}
                          <span>阵容变动: {lastOpenSyncResult.rostersUpdated} 项</span>
                          <span>头像补全: {lastOpenSyncResult.portraitsUpdated} 项</span>
                          <span>
                            同步时间:{' '}
                            {new Date(
                              lastOpenSyncResult.dataSource.lastUpdated,
                            ).toLocaleString('zh-CN')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {lastOpenSyncResult.changes.length > 0 ? (
                      <div className="rounded-xl bg-[#0b1120] border border-[#243248] overflow-hidden">
                        <div className="px-3 py-2 border-b border-[#1f2e47] bg-[#131d30] text-[11px] font-bold text-slate-300">
                          本次阵容 / 资料变更明细 ({lastOpenSyncResult.changes.length})
                        </div>
                        <div className="divide-y divide-[#1a263b] max-h-48 overflow-y-auto">
                          {lastOpenSyncResult.changes.map((c, idx) => (
                            <div
                              key={`${c.nickname}-${c.field}-${idx}`}
                              className="px-3 py-2 text-xs flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sky-300">
                                  {c.nickname}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 uppercase">
                                  {c.field}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px]">
                                <span className="text-slate-400 line-through">
                                  {c.from}
                                </span>
                                <ArrowRight className="w-3 h-3 text-emerald-400" />
                                <span className="font-bold text-emerald-300">
                                  {c.to}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 px-1">
                        当前所有选手的战队阵容已与最新 Valve VRS 榜单完全一致，无需变更。
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Secondary: Direct HLTV Probe */}
              <div className="rounded-xl bg-[#111827] border border-[#243248] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-200">
                      辅助探测：测试直连 HLTV 公开统计页 (`POST /api/sync/hltv`)
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      以标准 HTTP GET 探测 HLTV 连通性（遵循合规原则，不绕过 Cloudflare）
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onSyncHltv()}
                    disabled={isSyncingHltv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#151e2e] hover:bg-[#1f2e47] text-slate-200 border border-[#243248] transition-colors disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSyncingHltv ? 'animate-spin' : ''}`}
                    />
                    {isSyncingHltv ? '探测中...' : '测试 HLTV 直连'}
                  </button>
                </div>

                {lastHltvSyncResult && (
                  <div
                    className={`rounded-lg p-3 text-xs flex items-start gap-2.5 border ${
                      lastHltvSyncResult.status === 'synced'
                        ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                        : lastHltvSyncResult.status === 'cloudflare_protected'
                          ? 'bg-amber-500/12 border-amber-500/35 text-amber-200'
                          : 'bg-rose-500/12 border-rose-500/35 text-rose-200'
                    }`}
                  >
                    {lastHltvSyncResult.status === 'synced' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : lastHltvSyncResult.status === 'cloudflare_protected' ? (
                      <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <div className="font-bold">
                        {lastHltvSyncResult.status === 'synced'
                          ? 'HLTV 实时直连同步成功'
                          : lastHltvSyncResult.status === 'cloudflare_protected'
                            ? `HLTV 启用了 Cloudflare 防护 (HTTP ${lastHltvSyncResult.httpStatus ?? 403})`
                            : 'HLTV 探测未成功'}
                      </div>
                      <p className="text-[11px] opacity-90 leading-relaxed">
                        {lastHltvSyncResult.message}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Browser Bookmarklet + Console Script */}
          {activeTab === 'bookmarklet' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#111827] border border-[#243248] p-4 space-y-3.5">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                    <Bookmark className="w-4 h-4 text-amber-400" />
                    浏览器一键书签脚本 (Bookmarklet) — 在你日常 Chrome/Edge 中直接提取 HLTV 数据
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    选择要更新的目标统计维度后，将下方蓝色书签按钮<strong>拖拽到浏览器书签栏</strong>，或复制脚本在 HLTV 页面 F12 控制台运行。若浏览器拦截 HTTPS→localhost 直连，脚本会自动将提取的 JSON 复制到剪贴板以便粘贴导入。
                  </p>
                </div>

                {/* Target split selector */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-300">
                    目标同步维度:
                  </span>
                  {ALL_SPLITS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setBookmarkletSplit(sp)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        bookmarkletSplit === sp
                          ? 'bg-sky-500/20 text-sky-200 border-sky-400/70'
                          : 'bg-[#0b1120] text-slate-400 hover:text-slate-200 border-[#243248]'
                      }`}
                    >
                      {SPLIT_LABEL_MAP[sp]}
                    </button>
                  ))}
                </div>

                {/* Tier-1 filter toggle for Bookmarklet */}
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={bookmarkletOnlyExisting}
                    onChange={(e) => setBookmarkletOnlyExisting(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-600 bg-[#0b1120] accent-sky-400"
                  />
                  <span>
                    仅更新一线 Top 30 候选池（自动过滤二三线刷分选手）
                  </span>
                </label>

                {/* Draggable Bookmarklet + Copy Script Button */}
                <div className="rounded-xl bg-[#0b1120] border border-sky-500/35 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] text-slate-400">
                      拖拽此按钮到浏览器书签栏（目标: {SPLIT_LABEL_MAP[bookmarkletSplit]}）:
                    </div>
                    <a
                      ref={bookmarkletAnchorRef}
                      onClick={(e) => e.preventDefault()}
                      draggable
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold bg-gradient-to-r from-[#2d7ff9] to-[#38bdf8] text-white shadow-glow-sky cursor-grab active:cursor-grabbing select-none"
                      title="请将此按钮拖拽至浏览器书签栏，在 HLTV 统计页点击运行"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      同步 HLTV 数据到 Top20 ({SPLIT_LABEL_MAP[bookmarkletSplit]})
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyScript()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#151e2e] hover:bg-[#1f2e47] text-amber-300 border border-amber-500/40 transition-colors"
                  >
                    {copiedScript ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        已复制控制台脚本
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        一键复制控制台脚本
                      </>
                    )}
                  </button>
                </div>

                {/* Script preview */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Terminal className="w-3 h-3 text-slate-500" />
                      脚本预览 (POST → {importEndpoint})
                    </span>
                    <span>自动解析 table.stats-table · 含剪贴板降级</span>
                  </div>
                  <pre className="rounded-lg bg-[#080d18] border border-[#1f2e47] p-3 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-28">
                    {extractorScript}
                  </pre>
                </div>

                {/* Quick links to open HLTV 2026 pages */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  <span className="text-slate-400 font-semibold">
                    快速打开 2026 HLTV 统计页:
                  </span>
                  {HLTV_SPLIT_PRESETS.slice(0, 5).map((p) => (
                    <a
                      key={p.split}
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#151e2e] hover:bg-[#1f2e47] text-sky-300 border border-[#243248]"
                    >
                      {p.shortLabel}
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Manual Multi-Split Import + Reset */}
          {activeTab === 'manual' && (
            <form onSubmit={handleManualSubmit} className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-100">
                  粘贴 JSON / CSV / HLTV Stats HTML 表格（支持按维度增量合并）
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setFormat('json');
                      setPayload(SAMPLE_JSON);
                      setImportFeedback(null);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] bg-[#151e2e] hover:bg-[#1f2e47] text-sky-300 border border-[#243248]"
                  >
                    <FileJson className="w-3 h-3" />
                    JSON 示例
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormat('csv');
                      setPayload(SAMPLE_CSV);
                      setImportFeedback(null);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] bg-[#151e2e] hover:bg-[#1f2e47] text-emerald-300 border border-[#243248]"
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    CSV 示例
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormat('html');
                      setPayload(SAMPLE_HTML);
                      setImportFeedback(null);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] bg-[#151e2e] hover:bg-[#1f2e47] text-amber-300 border border-[#243248]"
                  >
                    <Code2 className="w-3 h-3" />
                    HTML 示例
                  </button>
                </div>
              </div>

              {/* Target Split + Format + Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl bg-[#111827] border border-[#243248] p-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    目标更新维度 (targetSplit)
                  </span>
                  <select
                    value={targetSplit}
                    onChange={(e) =>
                      setTargetSplit(e.target.value as ImportTargetSplit)
                    }
                    className="w-full rounded-lg bg-[#0b1120] border border-[#243248] focus:border-sky-400/70 focus:outline-none px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    {HLTV_SPLIT_PRESETS.map((p) => (
                      <option key={p.split} value={p.split}>
                        {p.label} ({p.fieldsUpdated})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    输入格式
                  </span>
                  <select
                    value={format}
                    onChange={(e) =>
                      setFormat(
                        e.target.value as
                          | 'auto'
                          | 'json'
                          | 'csv'
                          | 'html'
                          | 'hltv-rows',
                      )
                    }
                    className="w-full rounded-lg bg-[#0b1120] border border-[#243248] focus:border-sky-400/70 focus:outline-none px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="auto">自动识别 (Auto)</option>
                    <option value="json">JSON 选手数组</option>
                    <option value="hltv-rows">HLTV 书签采集行 (hltv-rows)</option>
                    <option value="html">HLTV 统计页 HTML 表格</option>
                    <option value="csv">CSV 文本表格</option>
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400 block">
                    写入模式
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMode('merge')}
                      className={`py-1.5 rounded-lg text-[11px] font-semibold border ${
                        mode === 'merge'
                          ? 'bg-sky-500/20 text-sky-200 border-sky-400/60'
                          : 'bg-[#0b1120] text-slate-400 border-[#243248]'
                      }`}
                    >
                      合并更新
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('replace')}
                      className={`py-1.5 rounded-lg text-[11px] font-semibold border ${
                        mode === 'replace'
                          ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                          : 'bg-[#0b1120] text-slate-400 border-[#243248]'
                      }`}
                    >
                      完全替换
                    </button>
                  </div>
                </div>
              </div>

              {/* Tier-1 candidate pool protection toggle */}
              {mode === 'merge' && (
                <label className="flex items-center gap-2 rounded-xl bg-[#111827] border border-emerald-500/30 px-3.5 py-2.5 text-xs text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={onlyUpdateExisting}
                    onChange={(e) => setOnlyUpdateExisting(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-600 bg-[#0b1120] accent-emerald-400"
                  />
                  <span className="font-medium">
                    仅更新一线 Top 30 候选池（自动过滤二三线刷分选手）
                  </span>
                </label>
              )}

              <textarea
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
                rows={7}
                placeholder="在此粘贴选手 JSON 数组、书签脚本复制的 HLTV JSON、CSV 文本，或浏览器复制的 HLTV Stats 页面 HTML 表格..."
                className="w-full rounded-xl bg-[#080d18] border border-[#243248] focus:border-sky-400/70 focus:outline-none p-3 font-mono text-xs text-slate-200 placeholder:text-slate-500 resize-y"
              />

              {importFeedback && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs border ${
                    importFeedback.type === 'success'
                      ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40'
                      : 'bg-rose-500/15 text-rose-200 border-rose-500/40'
                  }`}
                >
                  {importFeedback.text}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void onResetSnapshot()}
                  disabled={isResetting}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/12 hover:bg-rose-500/22 text-rose-300 border border-rose-500/35 transition-colors disabled:opacity-50"
                >
                  <RotateCcw
                    className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`}
                  />
                  {isResetting ? '正在恢复...' : '恢复 2026 默认快照'}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#151e2e] hover:bg-[#1f2e47] text-slate-300 border border-[#243248]"
                  >
                    关闭
                  </button>
                  <button
                    type="submit"
                    disabled={isImporting}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-[#2d7ff9] hover:bg-[#38bdf8] text-white transition-colors disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {isImporting ? '解析导入中...' : '导入并立即重算 Top 20'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
