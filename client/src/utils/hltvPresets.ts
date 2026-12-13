import type { ImportTargetSplit } from '@shared/types';

export interface HltvSplitPreset {
  split: ImportTargetSplit;
  label: string;
  shortLabel: string;
  description: string;
  url: string;
  fieldsUpdated: string;
}

export const HLTV_SPLIT_PRESETS: HltvSplitPreset[] = [
  {
    split: 'overall',
    label: '2026 大赛总榜 (Big Events · 推荐)',
    shortLabel: '大赛总榜',
    description: '2026 大型线下赛事 Rating 3.0 总览（自动屏蔽二三线杯赛刷分）',
    url: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&matchType=BigEvents',
    fieldsUpdated: 'Rating 3.0 · Maps · K/D · 战队',
  },
  {
    split: 'bigEvents',
    label: '2026 Big Events 专项',
    shortLabel: 'Big Events',
    description: '大型顶级线下赛事表现与大赛地图样本数',
    url: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&matchType=BigEvents',
    fieldsUpdated: 'Big Event Rating · 大赛地图数',
  },
  {
    split: 'majors',
    label: '2026 Majors',
    shortLabel: 'Majors',
    description: '2026 Major 特锦赛核心舞台数据',
    url: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&matchType=Majors',
    fieldsUpdated: 'Major Rating',
  },
  {
    split: 'arena',
    label: '2026 淘汰赛/场馆',
    shortLabel: '淘汰赛/场馆',
    description: 'Big Events 淘汰赛大场面发挥',
    url: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&matchType=BigEvents&playoffMatchType=PLAYOFFS',
    fieldsUpdated: 'Arena / Playoff Rating',
  },
  {
    split: 'vsTop10',
    label: '2026 vs Top 10',
    shortLabel: 'vs Top 10',
    description: '对阵世界排名前 10 强队表现',
    url: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&rankingFilter=Top10',
    fieldsUpdated: 'vs Top 10 Rating',
  },
  {
    split: 'vsTop5',
    label: '2026 vs Top 5',
    shortLabel: 'vs Top 5',
    description: '对阵世界前 5 争冠强队表现',
    url: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&rankingFilter=Top5',
    fieldsUpdated: 'vs Top 5 Rating',
  },
  {
    split: 'vsTop20',
    label: '2026 vs Top 20',
    shortLabel: 'vs Top 20',
    description: '对阵世界前 20 战队表现',
    url: 'https://www.hltv.org/stats/players?startDate=2026-01-01&endDate=2026-12-31&rankingFilter=Top20',
    fieldsUpdated: 'vs Top 20 Rating',
  },
];

export const SPLIT_LABEL_MAP: Record<ImportTargetSplit, string> = {
  overall: '大赛总榜',
  bigEvents: 'Big Events',
  majors: 'Majors',
  arena: '淘汰赛/场馆',
  vsTop5: 'vs Top 5',
  vsTop10: 'vs Top 10',
  vsTop20: 'vs Top 20',
};

/**
 * Generates a compact JavaScript extractor snippet for any hltv.org/stats/players page.
 * Extracts table.stats-table rows into HltvCapturedRow[], attempts POST to local server
 * with onlyUpdateExisting (default true so Tier-2 farmers are filtered out),
 * and falls back to copying JSON payload to clipboard if browser blocks HTTPS -> localhost fetch.
 */
export function buildHltvExtractorScript(
  targetSplit: ImportTargetSplit,
  endpoint = 'http://localhost:3001/api/import',
  onlyUpdateExisting = true,
): string {
  const splitJson = JSON.stringify(targetSplit);
  const endpointJson = JSON.stringify(endpoint);
  const onlyExistingJson = JSON.stringify(Boolean(onlyUpdateExisting));
  return `(async()=>{const tbl=document.querySelector('table.stats-table');if(!tbl){alert('未检测到 HLTV 统计表格 (table.stats-table)，请先打开 hltv.org/stats/players 页面并等待表格加载。');return;}const rows=[];tbl.querySelectorAll('tbody tr').forEach(tr=>{const a=tr.querySelector('td.playerCol a');const nick=a?a.textContent.trim():'';if(!nick)return;const href=a.getAttribute('href')||'';const hltvProfileUrl=href?(href.startsWith('http')?href:'https://www.hltv.org'+href):undefined;const teamImg=tr.querySelector('td.teamCol img');const team=teamImg?(teamImg.getAttribute('title')||teamImg.getAttribute('alt')||'').trim():undefined;const details=Array.from(tr.querySelectorAll('td.statsDetail')).map(td=>td.textContent.trim());const mapsPlayed=parseInt((details[0]||'').replace(/[^0-9]/g,''),10);const kdRatio=parseFloat(details[details.length-1]||'');const kdEl=tr.querySelector('td.kdDiffCol');const kdDiff=kdEl?parseInt(kdEl.textContent.trim().replace(/[^0-9-]/g,''),10):undefined;const ratEl=tr.querySelector('td.ratingCol');const rating=ratEl?parseFloat(ratEl.textContent.trim()):undefined;rows.push({nickname:nick,team:team||undefined,mapsPlayed:Number.isFinite(mapsPlayed)?mapsPlayed:undefined,kdDiff:Number.isFinite(kdDiff)?kdDiff:undefined,kdRatio:Number.isFinite(kdRatio)?kdRatio:undefined,rating:Number.isFinite(rating)?rating:undefined,hltvProfileUrl});});if(!rows.length){alert('未能解析到任何选手数据行，请确认页面已显示完整统计表。');return;}const body={format:'hltv-rows',targetSplit:${splitJson},mode:'merge',onlyUpdateExisting:${onlyExistingJson},payload:rows};try{const res=await fetch(${endpointJson},{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await res.json();if(!res.ok)throw new Error(data.message||('HTTP '+res.status));const skippedMsg=data.skippedUnmatchedCount?('，自动过滤 '+data.skippedUnmatchedCount+' 名非一线选手'):'';alert('已更新 '+data.importedCount+' 名一线选手到 Top 20 计算引擎（维度: '+${splitJson}+skippedMsg+'）！请切回应用查看最新排名。');}catch(err){const jsonStr=JSON.stringify(rows,null,2);try{await navigator.clipboard.writeText(jsonStr);alert('浏览器拦截了 HTTPS->localhost 直连请求，已自动将 '+rows.length+' 条 HLTV 选手 JSON 复制到剪贴板！请回到应用「手动导入」标签页粘贴导入。');}catch(e){window.prompt('复制以下 JSON 并粘贴到应用「手动导入」标签页：',jsonStr);}}})();`;
}

export function buildBookmarkletHref(
  targetSplit: ImportTargetSplit,
  endpoint = 'http://localhost:3001/api/import',
  onlyUpdateExisting = true,
): string {
  return `javascript:${encodeURIComponent(buildHltvExtractorScript(targetSplit, endpoint, onlyUpdateExisting))}`;
}
