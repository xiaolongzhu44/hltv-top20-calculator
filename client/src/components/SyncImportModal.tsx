import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  FileJson,
  FileSpreadsheet,
  RefreshCw,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import type {
  ImportPlayersResponse,
  SyncHltvResponse,
} from '@shared/types';

interface SyncImportModalProps {
  isOpen: boolean;
  isSyncing: boolean;
  lastSyncResult: SyncHltvResponse | null;
  onSyncHltv: () => Promise<void>;
  onImport: (req: {
    format: 'auto' | 'json' | 'csv' | 'html';
    mode: 'merge' | 'replace';
    payload: string;
  }) => Promise<ImportPlayersResponse>;
  onClose: () => void;
}

const SAMPLE_JSON = JSON.stringify(
  [
    {
      id: 's1mple-custom',
      nickname: 's1mple',
      realName: 'Oleksandr Kostyliev',
      countryCode: 'UA',
      countryName: '乌克兰',
      age: 28,
      team: 'NAVI Legends',
      teamTag: 'NAVI',
      teamColor: '#facc15',
      role: 'AWPer',
      stats: {
        rating21: 1.29,
        dpr: 0.59,
        kast: 75.8,
        impact: 1.36,
        adr: 86.4,
        kpr: 0.84,
        kdRatio: 1.42,
        headshotPct: 41.2,
        mapsPlayed: 112,
        bigEventMaps: 88,
        bigEventRating: 1.28,
        majorRating: 1.31,
        arenaPlayoffRating: 1.3,
        vsTop5Rating: 1.24,
        vsTop10Rating: 1.26,
        vsTop20Rating: 1.28,
        mapsAbove100Pct: 81.2,
        mapsAbove115Pct: 62.5,
        openingKillRating: 1.25,
        clutchesWon: 58,
      },
      mvps: [{ event: 'IEM Katowice (Custom)', tier: 'super_elite', rating: 1.34 }],
      evps: [{ event: 'Major Championship (Custom)', tier: 'major', rating: 1.29 }],
      notableEvents: [],
    },
  ],
  null,
  2,
);

const SAMPLE_CSV = `nickname,team,teamTag,countryCode,rating21,bigEventRating,majorRating,arenaPlayoffRating,vsTop5Rating,vsTop10Rating,impact,adr,kast,dpr,mapsPlayed,bigEventMaps
customStar,FaZe Clan,FaZe,EU,1.24,1.23,1.26,1.25,1.19,1.21,1.29,85.2,74.8,0.63,115,92`;

const SAMPLE_HTML = `<table>
  <tbody>
    <tr>
      <td class="playerCol"><a href="/stats/players/11893/zywoo">ZywOo</a></td>
      <td class="teamCol"><img title="Vitality" /></td>
      <td class="statsDetail">138</td>
      <td class="statsDetail">3100</td>
      <td class="kdDiffCol">+840</td>
      <td class="statsDetail">1.41</td>
      <td class="ratingCol">1.35</td>
    </tr>
  </tbody>
</table>`;

export const SyncImportModal: React.FC<SyncImportModalProps> = ({
  isOpen,
  isSyncing,
  lastSyncResult,
  onSyncHltv,
  onImport,
  onClose,
}) => {
  const [format, setFormat] = useState<'auto' | 'json' | 'csv' | 'html'>('auto');
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [payload, setPayload] = useState('');
  const [isImporting, setIsImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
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
      const res = await onImport({ format, mode, payload });
      setImportFeedback({
        type: 'success',
        text: `${res.message}（识别格式: ${res.formatDetected.toUpperCase()}，导入 ${res.importedCount} 人，当前总计 ${res.totalPlayers} 人）`,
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-[#0e1626] border border-[#243248] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-[#243248] bg-[#151e2e] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/35 flex items-center justify-center text-sky-400">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                HLTV 在线同步与自定义数据导入
              </h2>
              <p className="text-[11px] text-slate-400">
                支持合规抓取 HLTV 公开统计页，或直接粘贴 JSON / CSV / HLTV Stats HTML 片段
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#0b1120] hover:bg-[#1c283d] text-slate-400 hover:text-slate-100 border border-[#243248]"
            aria-label="关闭弹窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Live Sync Box */}
          <div className="rounded-xl bg-[#111827] border border-[#243248] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-100">
                  方式一：在线尝试同步 HLTV 公开统计页
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  后端使用标准 HTTP GET 请求 `hltv.org/stats/players`（不绕过任何 Cloudflare 防护）
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onSyncHltv()}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2d7ff9] hover:bg-[#38bdf8] text-white transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? '正在请求 HLTV...' : '立即同步 HLTV'}
              </button>
            </div>

            {lastSyncResult && (
              <div
                className={`rounded-lg p-3 text-xs flex items-start gap-2.5 border ${
                  lastSyncResult.status === 'synced'
                    ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
                    : lastSyncResult.status === 'cloudflare_protected'
                      ? 'bg-amber-500/12 border-amber-500/35 text-amber-200'
                      : 'bg-rose-500/12 border-rose-500/35 text-rose-200'
                }`}
              >
                {lastSyncResult.status === 'synced' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : lastSyncResult.status === 'cloudflare_protected' ? (
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="font-bold">
                    {lastSyncResult.status === 'synced'
                      ? 'HLTV 实时数据同步成功'
                      : lastSyncResult.status === 'cloudflare_protected'
                        ? `HLTV 启用了 Cloudflare 防护 (HTTP ${lastSyncResult.httpStatus ?? 403})`
                        : '同步请求失败'}
                  </div>
                  <p className="text-[11px] opacity-90 leading-relaxed">
                    {lastSyncResult.message}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Manual Import Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-100">
                方式二：粘贴 JSON / CSV / HLTV Stats HTML 表格导入
              </div>

              {/* Quick sample buttons */}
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
                  填入 JSON 示例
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

            {/* Format & Mode Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">格式:</span>
                {(['auto', 'json', 'csv', 'html'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFormat(f)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold uppercase border ${
                      format === f
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/60'
                        : 'bg-[#0b1120] text-slate-400 border-[#243248]'
                    }`}
                  >
                    {f === 'auto' ? '自动识别' : f}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">模式:</span>
                <button
                  type="button"
                  onClick={() => setMode('merge')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                    mode === 'merge'
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/60'
                      : 'bg-[#0b1120] text-slate-400 border-[#243248]'
                  }`}
                >
                  合并更新现有选手池
                </button>
                <button
                  type="button"
                  onClick={() => setMode('replace')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                    mode === 'replace'
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                      : 'bg-[#0b1120] text-slate-400 border-[#243248]'
                  }`}
                >
                  完全替换
                </button>
              </div>
            </div>

            <textarea
              value={payload}
              onChange={(e) => setPayload(e.target.value)}
              rows={8}
              placeholder="在此粘贴选手 JSON 数组、CSV 文本，或浏览器复制的 HLTV Stats 页面 HTML 表格..."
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

            <div className="flex items-center justify-end gap-2 pt-1">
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
          </form>
        </div>
      </div>
    </div>
  );
};
