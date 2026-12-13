export const STAGE_META: Record<
  string,
  {
    shortLabel: string;
    color: string;
    bgClass: string;
    borderClass: string;
    textClass: string;
    barClass: string;
  }
> = {
  base_rating: {
    shortLabel: '基础数据',
    color: '#38bdf8',
    bgClass: 'bg-sky-500/15',
    borderClass: 'border-sky-500/35',
    textClass: 'text-sky-300',
    barClass: 'bg-sky-400',
  },
  event_prestige: {
    shortLabel: '赛事含金量',
    color: '#818cf8',
    bgClass: 'bg-indigo-500/15',
    borderClass: 'border-indigo-500/35',
    textClass: 'text-indigo-300',
    barClass: 'bg-indigo-400',
  },
  opposition: {
    shortLabel: '强敌修正',
    color: '#34d399',
    bgClass: 'bg-emerald-500/15',
    borderClass: 'border-emerald-500/35',
    textClass: 'text-emerald-300',
    barClass: 'bg-emerald-400',
  },
  accolades: {
    shortLabel: '个人荣誉',
    color: '#f59e0b',
    bgClass: 'bg-amber-500/15',
    borderClass: 'border-amber-500/35',
    textClass: 'text-amber-300',
    barClass: 'bg-amber-400',
  },
  consistency: {
    shortLabel: '稳定与样本',
    color: '#f472b6',
    bgClass: 'bg-pink-500/15',
    borderClass: 'border-pink-500/35',
    textClass: 'text-pink-300',
    barClass: 'bg-pink-400',
  },
};

export const TIER_LABELS: Record<string, { label: string; badgeClass: string }> = {
  major: {
    label: 'Major',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  super_elite: {
    label: 'Super-Elite',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
  elite: {
    label: 'Elite',
    badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
  },
  big_event: {
    label: 'Big Event',
    badgeClass: 'bg-slate-600/30 text-slate-300 border-slate-500/40',
  },
};

export function formatRating(val: number): string {
  return Number.isFinite(val) ? val.toFixed(2) : '0.00';
}

export function formatScore(val: number): string {
  return Number.isFinite(val) ? val.toFixed(2) : '0.00';
}

export function formatPct(val: number, digits = 1): string {
  return Number.isFinite(val) ? `${val.toFixed(digits)}%` : '0.0%';
}

export function formatSigned(val: number, digits = 2): string {
  if (!Number.isFinite(val)) return '0.00';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(digits)}`;
}

export function formatRoundSwing(val: number): string {
  if (!Number.isFinite(val)) return '+0.00%';
  const sign = val >= 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}%`;
}

export function getStageMeta(stepId: string) {
  return (
    STAGE_META[stepId] ?? {
      shortLabel: stepId,
      color: '#38bdf8',
      bgClass: 'bg-sky-500/15',
      borderClass: 'border-sky-500/35',
      textClass: 'text-sky-300',
      barClass: 'bg-sky-400',
    }
  );
}
