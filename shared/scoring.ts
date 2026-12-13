import type {
  Accolade,
  CalculationFilters,
  CalculationResponse,
  CalculationStep,
  EventTier,
  HeadToHeadComparison,
  HeadToHeadMetricDiff,
  HeadToHeadRadarDiff,
  HeadToHeadStepDiff,
  PlayerOverride,
  PlayerRadarData,
  PlayerRecord,
  PlayerStats,
  PoolMetricStats,
  PoolStatistics,
  RadarAxisPoint,
  RankedPlayer,
  StepId,
  StepMetricBreakdown,
  Top20Weights,
  WeightPreset,
} from './types';

export const DEFAULT_WEIGHTS: Top20Weights = {
  baseRating: 32,
  eventPrestige: 26,
  opposition: 16,
  accolades: 16,
  consistency: 10,
};

export const DEFAULT_FILTERS: CalculationFilters = {
  minBigEventMaps: 30,
};

export const WEIGHT_PRESETS: WeightPreset[] = [
  {
    id: 'hltv-official',
    name: 'HLTV 官方风格均衡',
    shortName: 'HLTV 官方均衡',
    description:
      '复刻 HLTV 年度 Top 20 核心评估模型：综合基础 Rating 3.0 与 Round Swing (RS)、大赛与 Major 表现、强敌交手、MVP/EVP 荣誉与全年稳定性。',
    weights: { ...DEFAULT_WEIGHTS },
  },
  {
    id: 'major-arena',
    name: '大赛与 Major 优先',
    shortName: '大赛/Major优先',
    description:
      '大幅提升 Major、场馆淘汰赛及大赛荣誉权重，偏向奖励大场面先生与冠军核心。',
    weights: {
      baseRating: 22,
      eventPrestige: 38,
      opposition: 14,
      accolades: 18,
      consistency: 8,
    },
  },
  {
    id: 'firepower',
    name: '极致火力优先',
    shortName: '极致火力',
    description:
      '聚焦个人硬实力上限：高权重倾斜 Rating 3.0、Round Swing (RS)、ADR 与高强敌对位表现。',
    weights: {
      baseRating: 48,
      eventPrestige: 18,
      opposition: 16,
      accolades: 10,
      consistency: 8,
    },
  },
  {
    id: 'consistency',
    name: '稳定性与下限优先',
    shortName: '稳定性优先',
    description:
      '强调大样本出勤率、地图 Rating ≥ 1.00/1.15 稳定比例与对阵强队时的稳定输出下限。',
    weights: {
      baseRating: 24,
      eventPrestige: 20,
      opposition: 18,
      accolades: 10,
      consistency: 28,
    },
  },
];

export const ACCOLADE_POINTS: Record<'mvp' | 'evp', Record<EventTier, number>> = {
  mvp: {
    major: 10.0,
    super_elite: 7.5,
    elite: 5.5,
    big_event: 4.0,
  },
  evp: {
    major: 4.5,
    super_elite: 3.5,
    elite: 2.5,
    big_event: 1.75,
  },
};

export const STEP_META: Record<
  StepId,
  {
    stepNumber: number;
    weightKey: keyof Top20Weights;
    title: string;
    shortTitle: string;
    subtitle: string;
    color: string;
  }
> = {
  base_rating: {
    stepNumber: 1,
    weightKey: 'baseRating',
    title: '基础 Rating 3.0 与核心数据',
    shortTitle: '基础',
    subtitle: 'Rating 3.0 / Round Swing (RS) / ADR / KAST / DPR 五维综合评估',
    color: '#38bdf8',
  },
  event_prestige: {
    stepNumber: 2,
    weightKey: 'eventPrestige',
    title: '赛事含金量与大赛表现',
    shortTitle: '大赛',
    subtitle: 'Big Event / Major / Arena 淘汰赛核心舞台评分',
    color: '#818cf8',
  },
  opposition: {
    stepNumber: 3,
    weightKey: 'opposition',
    title: '对手强度修正',
    shortTitle: '强敌',
    subtitle: '对阵世界前 5 / 前 10 / 前 20 强队表现加权',
    color: '#2dd4bf',
  },
  accolades: {
    stepNumber: 4,
    weightKey: 'accolades',
    title: '个人荣誉积分',
    shortTitle: '荣誉',
    subtitle: 'Major / 超级精英 / 精英 / 大型赛事 MVP & EVP 阶梯计分',
    color: '#f59e0b',
  },
  consistency: {
    stepNumber: 5,
    weightKey: 'consistency',
    title: '样本量与稳定性修正',
    shortTitle: '稳定',
    subtitle: '大赛地图样本置信度及 Rating ≥ 1.00 / ≥ 1.15 稳定比例',
    color: '#a78bfa',
  },
};

const STEP_ORDER: StepId[] = [
  'base_rating',
  'event_prestige',
  'opposition',
  'accolades',
  'consistency',
];

const Z_CENTER = 56;
const Z_SCALE = 15.5;

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function getRating30(stats: PlayerStats): number {
  if (typeof stats.rating30 === 'number' && Number.isFinite(stats.rating30)) {
    return stats.rating30;
  }
  return stats.rating21;
}

export function getRoundSwing(stats: PlayerStats): number {
  if (typeof stats.roundSwing === 'number' && Number.isFinite(stats.roundSwing)) {
    return stats.roundSwing;
  }
  return round2((stats.impact - 1.0) * 6.5);
}

export function formatRoundSwing(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe > 0 ? '+' : '';
  return `${sign}${safe.toFixed(2)}%`;
}

export function normalizeWeights(
  input?: Partial<Top20Weights>,
): { weights: Top20Weights; pcts: Record<StepId, number> } {
  const weights: Top20Weights = {
    baseRating: Math.max(0, input?.baseRating ?? DEFAULT_WEIGHTS.baseRating),
    eventPrestige: Math.max(
      0,
      input?.eventPrestige ?? DEFAULT_WEIGHTS.eventPrestige,
    ),
    opposition: Math.max(0, input?.opposition ?? DEFAULT_WEIGHTS.opposition),
    accolades: Math.max(0, input?.accolades ?? DEFAULT_WEIGHTS.accolades),
    consistency: Math.max(0, input?.consistency ?? DEFAULT_WEIGHTS.consistency),
  };

  const total =
    weights.baseRating +
    weights.eventPrestige +
    weights.opposition +
    weights.accolades +
    weights.consistency;

  if (total <= 0) {
    return {
      weights: { ...DEFAULT_WEIGHTS },
      pcts: {
        base_rating: DEFAULT_WEIGHTS.baseRating,
        event_prestige: DEFAULT_WEIGHTS.eventPrestige,
        opposition: DEFAULT_WEIGHTS.opposition,
        accolades: DEFAULT_WEIGHTS.accolades,
        consistency: DEFAULT_WEIGHTS.consistency,
      },
    };
  }

  const rawPcts: Record<StepId, number> = {
    base_rating: round2((weights.baseRating / total) * 100),
    event_prestige: round2((weights.eventPrestige / total) * 100),
    opposition: round2((weights.opposition / total) * 100),
    accolades: round2((weights.accolades / total) * 100),
    consistency: round2((weights.consistency / total) * 100),
  };

  const pctSum = round2(
    STEP_ORDER.reduce((sum, id) => sum + rawPcts[id], 0),
  );
  const diff = round2(100 - pctSum);
  if (Math.abs(diff) > 0) {
    let largestId: StepId = 'base_rating';
    for (const id of STEP_ORDER) {
      if (rawPcts[id] > rawPcts[largestId]) {
        largestId = id;
      }
    }
    rawPcts[largestId] = round2(rawPcts[largestId] + diff);
  }

  return { weights, pcts: rawPcts };
}

function normalizeTier(tier: string): EventTier {
  if (
    tier === 'major' ||
    tier === 'super_elite' ||
    tier === 'elite' ||
    tier === 'big_event'
  ) {
    return tier;
  }
  return 'big_event';
}

export function calculateAccoladePoints(
  mvps: Accolade[],
  evps: Accolade[],
): {
  total: number;
  mvpPoints: number;
  evpPoints: number;
  breakdownText: string;
  tierCounts: {
    mvp: Record<EventTier, number>;
    evp: Record<EventTier, number>;
  };
} {
  const tierCounts = {
    mvp: { major: 0, super_elite: 0, elite: 0, big_event: 0 },
    evp: { major: 0, super_elite: 0, elite: 0, big_event: 0 },
  };

  let mvpPoints = 0;
  for (const mvp of mvps || []) {
    const t = normalizeTier(mvp.tier);
    tierCounts.mvp[t] += 1;
    mvpPoints += ACCOLADE_POINTS.mvp[t];
  }

  let evpPoints = 0;
  for (const evp of evps || []) {
    const t = normalizeTier(evp.tier);
    tierCounts.evp[t] += 1;
    evpPoints += ACCOLADE_POINTS.evp[t];
  }

  mvpPoints = round2(mvpPoints);
  evpPoints = round2(evpPoints);
  const total = round2(mvpPoints + evpPoints);

  const parts: string[] = [];
  const tierLabels: Record<EventTier, string> = {
    major: 'Major',
    super_elite: '超级精英',
    elite: '精英赛',
    big_event: '大赛',
  };

  for (const tier of ['major', 'super_elite', 'elite', 'big_event'] as EventTier[]) {
    if (tierCounts.mvp[tier] > 0) {
      parts.push(
        `${tierLabels[tier]} MVP×${tierCounts.mvp[tier]}(${round2(tierCounts.mvp[tier] * ACCOLADE_POINTS.mvp[tier])})`,
      );
    }
  }
  for (const tier of ['major', 'super_elite', 'elite', 'big_event'] as EventTier[]) {
    if (tierCounts.evp[tier] > 0) {
      parts.push(
        `${tierLabels[tier]} EVP×${tierCounts.evp[tier]}(${round2(tierCounts.evp[tier] * ACCOLADE_POINTS.evp[tier])})`,
      );
    }
  }

  return {
    total,
    mvpPoints,
    evpPoints,
    breakdownText: parts.length > 0 ? parts.join(' + ') : '暂无大型赛事 MVP/EVP 荣誉 (0 分)',
    tierCounts,
  };
}

export function applyPlayerOverride(
  player: PlayerRecord,
  override?: PlayerOverride,
): { merged: PlayerRecord; hasOverride: boolean } {
  if (!override) {
    return { merged: player, hasOverride: false };
  }

  const hasStatOverride =
    override.stats && Object.keys(override.stats).length > 0;
  const hasMvpOverride =
    override.mvps !== undefined || (override.addMvps && override.addMvps.length > 0);
  const hasEvpOverride =
    override.evps !== undefined || (override.addEvps && override.addEvps.length > 0);

  if (!hasStatOverride && !hasMvpOverride && !hasEvpOverride) {
    return { merged: player, hasOverride: false };
  }

  const statPatch: Partial<PlayerStats> = { ...(override.stats ?? {}) };
  if (statPatch.rating30 !== undefined && statPatch.rating21 === undefined) {
    statPatch.rating21 = statPatch.rating30;
  } else if (statPatch.rating21 !== undefined && statPatch.rating30 === undefined) {
    statPatch.rating30 = statPatch.rating21;
  }

  const mergedStats: PlayerStats = {
    ...player.stats,
    ...statPatch,
  };

  const baseMvps = override.mvps !== undefined ? [...override.mvps] : [...player.mvps];
  const baseEvps = override.evps !== undefined ? [...override.evps] : [...player.evps];

  if (override.addMvps?.length) {
    baseMvps.push(...override.addMvps);
  }
  if (override.addEvps?.length) {
    baseEvps.push(...override.addEvps);
  }

  return {
    hasOverride: true,
    merged: {
      ...player,
      stats: mergedStats,
      mvps: baseMvps,
      evps: baseEvps,
    },
  };
}

function computePoolMetricStats(values: number[]): PoolMetricStats {
  if (values.length === 0) {
    return { mean: 0, stdDev: 1, min: 0, max: 0 };
  }
  let sum = 0;
  let min = values[0];
  let max = values[0];
  for (const v of values) {
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const mean = sum / values.length;
  let varianceSum = 0;
  for (const v of values) {
    const d = v - mean;
    varianceSum += d * d;
  }
  const stdDev = Math.sqrt(varianceSum / values.length);

  return {
    mean: round2(mean),
    stdDev: round2(stdDev),
    min: round2(min),
    max: round2(max),
  };
}

function zToScore(
  rawValue: number,
  stats: PoolMetricStats,
  higherIsBetter = true,
): { zScore: number; normalizedScore: number } {
  const safeStd = stats.stdDev > 0.0001 ? stats.stdDev : 1;
  const rawZ = (rawValue - stats.mean) / safeStd;
  const z = higherIsBetter ? rawZ : -rawZ;
  const score = clamp(Z_CENTER + Z_SCALE * z, 0, 100);
  return {
    zScore: round2(z),
    normalizedScore: round2(score),
  };
}

function computeSampleConfidence(bigEventMaps: number): number {
  if (bigEventMaps <= 0) return 0;
  const ratio = Math.min(bigEventMaps, 110) / 110;
  return round2(clamp(100 * Math.pow(ratio, 0.7), 0, 100));
}

function formatMetricValue(key: string, value: number): string {
  switch (key) {
    case 'roundSwing':
      return formatRoundSwing(value);
    case 'kast':
    case 'mapsAbove100Pct':
    case 'mapsAbove115Pct':
    case 'headshotPct':
      return `${value.toFixed(1)}%`;
    case 'adr':
      return value.toFixed(1);
    case 'bigEventMaps':
    case 'mapsPlayed':
    case 'clutchesWon':
      return `${Math.round(value)}`;
    default:
      return value.toFixed(2);
  }
}

interface InternalPlayerEvaluation {
  player: PlayerRecord;
  originalPlayer: PlayerRecord;
  hasOverride: boolean;
  accoladeRawPoints: number;
  steps: CalculationStep[];
  finalScore: number;
  equationSummary: string;
  formulaRawAxes: Array<{
    key: string;
    label: string;
    shortLabel: string;
    score: number;
    rawValue: string;
  }>;
  gameplayRawAxes: Array<{
    key: string;
    label: string;
    shortLabel: string;
    score: number;
    rawValue: string;
  }>;
}

const TRACKED_DIRECT_STAT_KEYS: Array<
  Exclude<keyof PlayerStats, 'rating30' | 'roundSwing'>
> = [
  'rating21',
  'dpr',
  'kast',
  'impact',
  'adr',
  'kpr',
  'kdRatio',
  'headshotPct',
  'mapsPlayed',
  'bigEventMaps',
  'bigEventRating',
  'majorRating',
  'arenaPlayoffRating',
  'vsTop5Rating',
  'vsTop10Rating',
  'vsTop20Rating',
  'mapsAbove100Pct',
  'mapsAbove115Pct',
  'openingKillRating',
  'clutchesWon',
];

function filterPlayers(
  players: PlayerRecord[],
  filters?: CalculationFilters,
): PlayerRecord[] {
  if (!filters) return players;

  return players.filter((p) => {
    if (
      filters.minBigEventMaps !== undefined &&
      p.stats.bigEventMaps < filters.minBigEventMaps
    ) {
      return false;
    }
    if (
      filters.minTotalMaps !== undefined &&
      p.stats.mapsPlayed < filters.minTotalMaps
    ) {
      return false;
    }
    if (filters.teams && filters.teams.length > 0) {
      const teamSet = new Set(filters.teams.map((t) => t.toLowerCase()));
      if (
        !teamSet.has(p.team.toLowerCase()) &&
        !teamSet.has(p.teamTag.toLowerCase())
      ) {
        return false;
      }
    }
    if (filters.roles && filters.roles.length > 0) {
      const roleSet = new Set(filters.roles.map((r) => r.toLowerCase()));
      if (!roleSet.has(p.role.toLowerCase())) {
        return false;
      }
    }
    if (filters.search && filters.search.trim().length > 0) {
      const q = filters.search.trim().toLowerCase();
      const hay = `${p.nickname} ${p.realName} ${p.team} ${p.teamTag} ${p.countryName}`.toLowerCase();
      if (!hay.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

function buildPoolMetrics(
  records: PlayerRecord[],
): Record<string, PoolMetricStats> {
  const poolMetrics: Record<string, PoolMetricStats> = {};
  for (const key of TRACKED_DIRECT_STAT_KEYS) {
    poolMetrics[key] = computePoolMetricStats(records.map((p) => p.stats[key]));
  }
  poolMetrics.rating30 = computePoolMetricStats(
    records.map((p) => getRating30(p.stats)),
  );
  poolMetrics.roundSwing = computePoolMetricStats(
    records.map((p) => getRoundSwing(p.stats)),
  );

  const clutchRates = records.map(
    (p) => (p.stats.clutchesWon / Math.max(p.stats.mapsPlayed, 1)) * 100,
  );
  poolMetrics.clutchRatePer100Maps = computePoolMetricStats(clutchRates);

  const accoladeRawValues = records.map(
    (p) => calculateAccoladePoints(p.mvps, p.evps).total,
  );
  poolMetrics.accoladeRawPoints = computePoolMetricStats(accoladeRawValues);

  return poolMetrics;
}

function makeMetricBreakdownFromValue(
  key: string,
  label: string,
  rawValue: number,
  poolMetrics: Record<string, PoolMetricStats>,
  subWeight: number,
  higherIsBetter = true,
): StepMetricBreakdown {
  const pStat = poolMetrics[key] ?? {
    mean: rawValue,
    stdDev: 1,
    min: rawValue,
    max: rawValue,
  };
  const { zScore, normalizedScore } = zToScore(rawValue, pStat, higherIsBetter);
  const subContribution = round2(normalizedScore * subWeight);
  return {
    key,
    label,
    rawValue,
    formattedValue: formatMetricValue(key, rawValue),
    poolMean: pStat.mean,
    poolStdDev: pStat.stdDev,
    poolMin: pStat.min,
    poolMax: pStat.max,
    zScore,
    normalizedScore,
    subWeight,
    subContribution,
    higherIsBetter,
  };
}

function makeMetricBreakdown(
  key: Exclude<keyof PlayerStats, 'rating30' | 'roundSwing'>,
  label: string,
  stats: PlayerStats,
  poolMetrics: Record<string, PoolMetricStats>,
  subWeight: number,
  higherIsBetter = true,
): StepMetricBreakdown {
  return makeMetricBreakdownFromValue(
    key,
    label,
    stats[key],
    poolMetrics,
    subWeight,
    higherIsBetter,
  );
}

function evaluatePlayersInternal(
  entries: Array<{
    merged: PlayerRecord;
    original: PlayerRecord;
    hasOverride: boolean;
  }>,
  pcts: Record<StepId, number>,
): {
  evaluations: InternalPlayerEvaluation[];
  poolMetrics: Record<string, PoolMetricStats>;
} {
  const poolMetrics = buildPoolMetrics(entries.map((e) => e.merged));
  const accoladeRefMax = Math.max(poolMetrics.accoladeRawPoints?.max ?? 0, 20);

  const evaluations: InternalPlayerEvaluation[] = entries.map(
    ({ merged: player, original: originalPlayer, hasOverride }) => {
      const s = player.stats;
      const rating30Val = getRating30(s);
      const roundSwingVal = getRoundSwing(s);

      // STEP 1: Base Rating 3.0 & Core Metrics
      const mRating30 = makeMetricBreakdownFromValue(
        'rating30',
        'Rating 3.0',
        rating30Val,
        poolMetrics,
        0.45,
        true,
      );
      const mRoundSwing = makeMetricBreakdownFromValue(
        'roundSwing',
        'Round Swing (RS)',
        roundSwingVal,
        poolMetrics,
        0.2,
        true,
      );
      const mAdr = makeMetricBreakdown(
        'adr',
        'ADR 场均伤害',
        s,
        poolMetrics,
        0.15,
        true,
      );
      const mKast = makeMetricBreakdown(
        'kast',
        'KAST 协同率',
        s,
        poolMetrics,
        0.12,
        true,
      );
      const mDpr = makeMetricBreakdown(
        'dpr',
        'DPR 场均死亡 (越低越优)',
        s,
        poolMetrics,
        0.08,
        false,
      );

      const step1Metrics = [mRating30, mRoundSwing, mAdr, mKast, mDpr];
      const step1Normalized = round2(
        clamp(
          step1Metrics.reduce((acc, m) => acc + m.normalizedScore * m.subWeight, 0),
          0,
          100,
        ),
      );
      const step1Contribution = round2(
        (step1Normalized * pcts.base_rating) / 100,
      );

      const step1: CalculationStep = {
        id: 'base_rating',
        stepNumber: STEP_META.base_rating.stepNumber,
        title: STEP_META.base_rating.title,
        shortTitle: STEP_META.base_rating.shortTitle,
        subtitle: STEP_META.base_rating.subtitle,
        color: STEP_META.base_rating.color,
        formula:
          'S₁ = 0.45·Z(Rating3.0) + 0.20·Z(RoundSwing) + 0.15·Z(ADR) + 0.12·Z(KAST) + 0.08·Z(-DPR)',
        substitutedFormula: `${step1Normalized.toFixed(2)} = 0.45×${mRating30.normalizedScore.toFixed(1)} + 0.20×${mRoundSwing.normalizedScore.toFixed(1)} + 0.15×${mAdr.normalizedScore.toFixed(1)} + 0.12×${mKast.normalizedScore.toFixed(1)} + 0.08×${mDpr.normalizedScore.toFixed(1)} → ×${pcts.base_rating.toFixed(1)}% = ${step1Contribution.toFixed(2)}`,
        rawSummary: `Rating 3.0 ${rating30Val.toFixed(2)} · RS ${formatRoundSwing(roundSwingVal)} · ADR ${s.adr.toFixed(1)} · KAST ${s.kast.toFixed(1)}% · DPR ${s.dpr.toFixed(2)}`,
        normalizedScore: step1Normalized,
        weightPct: pcts.base_rating,
        contribution: step1Contribution,
        metrics: step1Metrics,
      };

      // STEP 2: Event Prestige & Big Stage Performance
      const mBigEvent = makeMetricBreakdown(
        'bigEventRating',
        'Big Event Rating',
        s,
        poolMetrics,
        0.4,
        true,
      );
      const mMajor = makeMetricBreakdown(
        'majorRating',
        'Major Rating',
        s,
        poolMetrics,
        0.3,
        true,
      );
      const mArena = makeMetricBreakdown(
        'arenaPlayoffRating',
        '淘汰赛/场馆 Rating',
        s,
        poolMetrics,
        0.3,
        true,
      );

      const step2Metrics = [mBigEvent, mMajor, mArena];
      const step2Normalized = round2(
        clamp(
          step2Metrics.reduce((acc, m) => acc + m.normalizedScore * m.subWeight, 0),
          0,
          100,
        ),
      );
      const step2Contribution = round2(
        (step2Normalized * pcts.event_prestige) / 100,
      );

      const step2: CalculationStep = {
        id: 'event_prestige',
        stepNumber: STEP_META.event_prestige.stepNumber,
        title: STEP_META.event_prestige.title,
        shortTitle: STEP_META.event_prestige.shortTitle,
        subtitle: STEP_META.event_prestige.subtitle,
        color: STEP_META.event_prestige.color,
        formula:
          'S₂ = 0.40·Z(BigEvent) + 0.30·Z(Major) + 0.30·Z(ArenaPlayoff)',
        substitutedFormula: `${step2Normalized.toFixed(2)} = 0.40×${mBigEvent.normalizedScore.toFixed(1)} + 0.30×${mMajor.normalizedScore.toFixed(1)} + 0.30×${mArena.normalizedScore.toFixed(1)} → ×${pcts.event_prestige.toFixed(1)}% = ${step2Contribution.toFixed(2)}`,
        rawSummary: `大赛 ${s.bigEventRating.toFixed(2)} · Major ${s.majorRating.toFixed(2)} · 场馆淘汰赛 ${s.arenaPlayoffRating.toFixed(2)}`,
        normalizedScore: step2Normalized,
        weightPct: pcts.event_prestige,
        contribution: step2Contribution,
        metrics: step2Metrics,
      };

      // STEP 3: Opposition Strength
      const mVsTop5 = makeMetricBreakdown(
        'vsTop5Rating',
        'vs Top 5 Rating',
        s,
        poolMetrics,
        0.45,
        true,
      );
      const mVsTop10 = makeMetricBreakdown(
        'vsTop10Rating',
        'vs Top 10 Rating',
        s,
        poolMetrics,
        0.35,
        true,
      );
      const mVsTop20 = makeMetricBreakdown(
        'vsTop20Rating',
        'vs Top 20 Rating',
        s,
        poolMetrics,
        0.2,
        true,
      );

      const step3Metrics = [mVsTop5, mVsTop10, mVsTop20];
      const step3Normalized = round2(
        clamp(
          step3Metrics.reduce((acc, m) => acc + m.normalizedScore * m.subWeight, 0),
          0,
          100,
        ),
      );
      const step3Contribution = round2(
        (step3Normalized * pcts.opposition) / 100,
      );

      const step3: CalculationStep = {
        id: 'opposition',
        stepNumber: STEP_META.opposition.stepNumber,
        title: STEP_META.opposition.title,
        shortTitle: STEP_META.opposition.shortTitle,
        subtitle: STEP_META.opposition.subtitle,
        color: STEP_META.opposition.color,
        formula:
          'S₃ = 0.45·Z(vsTop5) + 0.35·Z(vsTop10) + 0.20·Z(vsTop20)',
        substitutedFormula: `${step3Normalized.toFixed(2)} = 0.45×${mVsTop5.normalizedScore.toFixed(1)} + 0.35×${mVsTop10.normalizedScore.toFixed(1)} + 0.20×${mVsTop20.normalizedScore.toFixed(1)} → ×${pcts.opposition.toFixed(1)}% = ${step3Contribution.toFixed(2)}`,
        rawSummary: `vs Top 5: ${s.vsTop5Rating.toFixed(2)} · vs Top 10: ${s.vsTop10Rating.toFixed(2)} · vs Top 20: ${s.vsTop20Rating.toFixed(2)}`,
        normalizedScore: step3Normalized,
        weightPct: pcts.opposition,
        contribution: step3Contribution,
        metrics: step3Metrics,
      };

      // STEP 4: Personal Accolades (MVP & EVP)
      const acc = calculateAccoladePoints(player.mvps, player.evps);
      const step4Normalized =
        acc.total <= 0
          ? 0
          : round2(clamp(100 * Math.pow(acc.total / accoladeRefMax, 0.78), 0, 100));
      const step4Contribution = round2(
        (step4Normalized * pcts.accolades) / 100,
      );

      const accPoolStat = poolMetrics.accoladeRawPoints ?? {
        mean: acc.total,
        stdDev: 1,
        min: 0,
        max: accoladeRefMax,
      };
      const accZ =
        accPoolStat.stdDev > 0.0001
          ? round2((acc.total - accPoolStat.mean) / accPoolStat.stdDev)
          : 0;

      const step4Metrics: StepMetricBreakdown[] = [
        {
          key: 'mvpPoints',
          label: `MVP 荣誉分 (${player.mvps.length} 座)`,
          rawValue: acc.mvpPoints,
          formattedValue: `${acc.mvpPoints.toFixed(2)} 分`,
          poolMean: accPoolStat.mean,
          poolStdDev: accPoolStat.stdDev,
          poolMin: accPoolStat.min,
          poolMax: accPoolStat.max,
          zScore: accZ,
          normalizedScore:
            acc.mvpPoints <= 0
              ? 0
              : round2(
                  clamp(
                    100 * Math.pow(acc.mvpPoints / accoladeRefMax, 0.78),
                    0,
                    100,
                  ),
                ),
          subWeight: acc.total > 0 ? round2(acc.mvpPoints / acc.total) : 0,
          subContribution:
            acc.total > 0
              ? round2(step4Normalized * (acc.mvpPoints / acc.total))
              : 0,
          higherIsBetter: true,
        },
        {
          key: 'evpPoints',
          label: `EVP 荣誉分 (${player.evps.length} 次)`,
          rawValue: acc.evpPoints,
          formattedValue: `${acc.evpPoints.toFixed(2)} 分`,
          poolMean: accPoolStat.mean,
          poolStdDev: accPoolStat.stdDev,
          poolMin: accPoolStat.min,
          poolMax: accPoolStat.max,
          zScore: accZ,
          normalizedScore:
            acc.evpPoints <= 0
              ? 0
              : round2(
                  clamp(
                    100 * Math.pow(acc.evpPoints / accoladeRefMax, 0.78),
                    0,
                    100,
                  ),
                ),
          subWeight: acc.total > 0 ? round2(acc.evpPoints / acc.total) : 0,
          subContribution:
            acc.total > 0
              ? round2(step4Normalized * (acc.evpPoints / acc.total))
              : 0,
          higherIsBetter: true,
        },
      ];

      const step4: CalculationStep = {
        id: 'accolades',
        stepNumber: STEP_META.accolades.stepNumber,
        title: STEP_META.accolades.title,
        shortTitle: STEP_META.accolades.shortTitle,
        subtitle: STEP_META.accolades.subtitle,
        color: STEP_META.accolades.color,
        formula:
          'S₄ = 100 · (荣誉原始分 / 基准上限)^0.78，其中 Major MVP=10 / 超精英=7.5 / 精英=5.5 / 大赛=4.0',
        substitutedFormula: `${step4Normalized.toFixed(2)} = 100 × (${acc.total.toFixed(2)} / ${accoladeRefMax.toFixed(2)})^0.78 → ×${pcts.accolades.toFixed(1)}% = ${step4Contribution.toFixed(2)}`,
        rawSummary: acc.breakdownText,
        normalizedScore: step4Normalized,
        weightPct: pcts.accolades,
        contribution: step4Contribution,
        metrics: step4Metrics,
      };

      // STEP 5: Sample Size & Consistency
      const sampleConfidenceScore = computeSampleConfidence(s.bigEventMaps);
      const mapPoolStat = poolMetrics.bigEventMaps ?? {
        mean: s.bigEventMaps,
        stdDev: 1,
        min: s.bigEventMaps,
        max: s.bigEventMaps,
      };
      const mapZ =
        mapPoolStat.stdDev > 0.0001
          ? round2((s.bigEventMaps - mapPoolStat.mean) / mapPoolStat.stdDev)
          : 0;

      const mBigMaps: StepMetricBreakdown = {
        key: 'bigEventMaps',
        label: '大赛地图样本置信度',
        rawValue: s.bigEventMaps,
        formattedValue: `${Math.round(s.bigEventMaps)} 图`,
        poolMean: mapPoolStat.mean,
        poolStdDev: mapPoolStat.stdDev,
        poolMin: mapPoolStat.min,
        poolMax: mapPoolStat.max,
        zScore: mapZ,
        normalizedScore: sampleConfidenceScore,
        subWeight: 0.3,
        subContribution: round2(sampleConfidenceScore * 0.3),
        higherIsBetter: true,
      };
      const mAbove100 = makeMetricBreakdown(
        'mapsAbove100Pct',
        'Rating ≥ 1.00 地图占比',
        s,
        poolMetrics,
        0.4,
        true,
      );
      const mAbove115 = makeMetricBreakdown(
        'mapsAbove115Pct',
        'Rating ≥ 1.15 高光图占比',
        s,
        poolMetrics,
        0.3,
        true,
      );

      const step5Metrics = [mBigMaps, mAbove100, mAbove115];
      const step5Normalized = round2(
        clamp(
          step5Metrics.reduce((accVal, m) => accVal + m.normalizedScore * m.subWeight, 0),
          0,
          100,
        ),
      );
      const step5Contribution = round2(
        (step5Normalized * pcts.consistency) / 100,
      );

      const step5: CalculationStep = {
        id: 'consistency',
        stepNumber: STEP_META.consistency.stepNumber,
        title: STEP_META.consistency.title,
        shortTitle: STEP_META.consistency.shortTitle,
        subtitle: STEP_META.consistency.subtitle,
        color: STEP_META.consistency.color,
        formula:
          'S₅ = 0.30·Conf(BigMaps) + 0.40·Z(Maps≥1.00%) + 0.30·Z(Maps≥1.15%)',
        substitutedFormula: `${step5Normalized.toFixed(2)} = 0.30×${mBigMaps.normalizedScore.toFixed(1)} + 0.40×${mAbove100.normalizedScore.toFixed(1)} + 0.30×${mAbove115.normalizedScore.toFixed(1)} → ×${pcts.consistency.toFixed(1)}% = ${step5Contribution.toFixed(2)}`,
        rawSummary: `大赛 ${s.bigEventMaps} 图 · ≥1.00占比 ${s.mapsAbove100Pct.toFixed(1)}% · ≥1.15占比 ${s.mapsAbove115Pct.toFixed(1)}%`,
        normalizedScore: step5Normalized,
        weightPct: pcts.consistency,
        contribution: step5Contribution,
        metrics: step5Metrics,
      };

      const steps = [step1, step2, step3, step4, step5];
      const finalScore = round2(
        steps.reduce((sum, st) => sum + st.contribution, 0),
      );

      const equationSummary = `总分 ${finalScore.toFixed(2)} = 基础 ${step1Contribution.toFixed(2)} + 大赛 ${step2Contribution.toFixed(2)} + 强敌 ${step3Contribution.toFixed(2)} + 荣誉 ${step4Contribution.toFixed(2)} + 稳定 ${step5Contribution.toFixed(2)}`;

      // Gameplay Radar sub-scores
      const kprScore = zToScore(s.kpr, poolMetrics.kpr, true).normalizedScore;
      const kdScore = zToScore(s.kdRatio, poolMetrics.kdRatio, true).normalizedScore;
      const openingScore = zToScore(
        s.openingKillRating,
        poolMetrics.openingKillRating,
        true,
      ).normalizedScore;
      const clutchRawScore = zToScore(
        s.clutchesWon,
        poolMetrics.clutchesWon,
        true,
      ).normalizedScore;
      const clutchRate = (s.clutchesWon / Math.max(s.mapsPlayed, 1)) * 100;
      const clutchRateScore = zToScore(
        clutchRate,
        poolMetrics.clutchRatePer100Maps,
        true,
      ).normalizedScore;

      const firepowerScore = round2(
        clamp(
          0.45 * mAdr.normalizedScore +
            0.35 * kprScore +
            0.2 * mRating30.normalizedScore,
          0,
          100,
        ),
      );
      const openingAxisScore = round2(
        clamp(0.7 * openingScore + 0.3 * mRoundSwing.normalizedScore, 0, 100),
      );
      const clutchAxisScore = round2(
        clamp(0.55 * clutchRawScore + 0.45 * clutchRateScore, 0, 100),
      );
      const survivalAxisScore = round2(
        clamp(0.65 * mDpr.normalizedScore + 0.35 * kdScore, 0, 100),
      );
      const floorAxisScore = round2(
        clamp(
          0.6 * mAbove100.normalizedScore + 0.4 * mAbove115.normalizedScore,
          0,
          100,
        ),
      );

      // 8-Axis Formula Radar (HLTV Rating 3.0 + Round Swing)
      const formulaRawAxes = [
        {
          key: 'rating30',
          label: 'Rating 3.0',
          shortLabel: 'Rating 3.0',
          score: mRating30.normalizedScore,
          rawValue: rating30Val.toFixed(2),
        },
        {
          key: 'bigEvent',
          label: '大赛表现',
          shortLabel: '大赛',
          score: mBigEvent.normalizedScore,
          rawValue: s.bigEventRating.toFixed(2),
        },
        {
          key: 'major',
          label: 'Major发挥',
          shortLabel: 'Major',
          score: mMajor.normalizedScore,
          rawValue: s.majorRating.toFixed(2),
        },
        {
          key: 'arena',
          label: '淘汰赛/场馆',
          shortLabel: '淘汰赛',
          score: mArena.normalizedScore,
          rawValue: s.arenaPlayoffRating.toFixed(2),
        },
        {
          key: 'vsTop10',
          label: '对阵Top10',
          shortLabel: 'vs Top10',
          score: mVsTop10.normalizedScore,
          rawValue: s.vsTop10Rating.toFixed(2),
        },
        {
          key: 'roundSwing',
          label: 'Round Swing (RS)',
          shortLabel: 'RS',
          score: mRoundSwing.normalizedScore,
          rawValue: formatRoundSwing(roundSwingVal),
        },
        {
          key: 'accolades',
          label: 'MVP/EVP荣誉',
          shortLabel: '荣誉',
          score: step4Normalized,
          rawValue: `${player.mvps.length} MVP / ${player.evps.length} EVP`,
        },
        {
          key: 'consistency',
          label: '稳定性',
          shortLabel: '稳定性',
          score: step5Normalized,
          rawValue: `${s.mapsAbove100Pct.toFixed(1)}% (≥1.00)`,
        },
      ];

      // 6-Axis Gameplay Radar
      const gameplayRawAxes = [
        {
          key: 'firepower',
          label: '火力输出',
          shortLabel: '火力',
          score: firepowerScore,
          rawValue: `${s.adr.toFixed(1)} ADR / ${s.kpr.toFixed(2)} KPR`,
        },
        {
          key: 'opening',
          label: '首杀与RS',
          shortLabel: '首杀/RS',
          score: openingAxisScore,
          rawValue: `${s.openingKillRating.toFixed(2)} OKR / ${formatRoundSwing(roundSwingVal)}`,
        },
        {
          key: 'kast',
          label: '协同KAST',
          shortLabel: '协同',
          score: mKast.normalizedScore,
          rawValue: `${s.kast.toFixed(1)}%`,
        },
        {
          key: 'clutch',
          label: '残局能力',
          shortLabel: '残局',
          score: clutchAxisScore,
          rawValue: `${Math.round(s.clutchesWon)} 次残局`,
        },
        {
          key: 'survival',
          label: '存活效率',
          shortLabel: '存活',
          score: survivalAxisScore,
          rawValue: `${s.dpr.toFixed(2)} DPR / ${s.kdRatio.toFixed(2)} K/D`,
        },
        {
          key: 'floor',
          label: '稳定下限',
          shortLabel: '下限',
          score: floorAxisScore,
          rawValue: `${s.mapsAbove100Pct.toFixed(1)}% / ${s.mapsAbove115Pct.toFixed(1)}%`,
        },
      ];

      return {
        player,
        originalPlayer,
        hasOverride,
        accoladeRawPoints: acc.total,
        steps,
        finalScore,
        equationSummary,
        formulaRawAxes,
        gameplayRawAxes,
      };
    },
  );

  evaluations.sort((a, b) => {
    if (b.finalScore !== a.finalScore) return b.finalScore - a.finalScore;
    const rB = getRating30(b.player.stats);
    const rA = getRating30(a.player.stats);
    if (rB !== rA) return rB - rA;
    if (b.player.stats.bigEventRating !== a.player.stats.bigEventRating) {
      return b.player.stats.bigEventRating - a.player.stats.bigEventRating;
    }
    if (b.accoladeRawPoints !== a.accoladeRawPoints) {
      return b.accoladeRawPoints - a.accoladeRawPoints;
    }
    return a.player.nickname.localeCompare(b.player.nickname);
  });

  return { evaluations, poolMetrics };
}

function attachRadarMeta(
  evaluations: InternalPlayerEvaluation[],
): {
  radarById: Map<string, PlayerRadarData>;
  top20AverageRadar: PlayerRadarData;
} {
  const n = evaluations.length;
  const top20Slice = evaluations.slice(0, Math.min(20, n));

  const buildAxes = (
    extractor: (e: InternalPlayerEvaluation) => InternalPlayerEvaluation['formulaRawAxes'],
  ): {
    byPlayer: Map<string, RadarAxisPoint[]>;
    avgAxes: RadarAxisPoint[];
  } => {
    const byPlayer = new Map<string, RadarAxisPoint[]>();
    if (n === 0) return { byPlayer, avgAxes: [] };

    const template = extractor(evaluations[0]);
    const axisCount = template.length;

    const avgByIndex: number[] = [];
    const sortedScoresByIndex: number[][] = [];

    for (let i = 0; i < axisCount; i++) {
      const top20Scores = top20Slice.map((e) => extractor(e)[i].score);
      const avg =
        top20Scores.length > 0
          ? round2(
              top20Scores.reduce((acc, v) => acc + v, 0) / top20Scores.length,
            )
          : 0;
      avgByIndex.push(avg);

      const allScores = evaluations
        .map((e) => extractor(e)[i].score)
        .sort((a, b) => b - a);
      sortedScoresByIndex.push(allScores);
    }

    for (const ev of evaluations) {
      const rawAxes = extractor(ev);
      const points: RadarAxisPoint[] = rawAxes.map((axis, i) => {
        const sorted = sortedScoresByIndex[i];
        const higherCount = sorted.filter((sc) => sc > axis.score).length;
        const rank = higherCount + 1;
        const lowerOrEqualCount = sorted.filter((sc) => sc <= axis.score).length;
        const percentile =
          n <= 1
            ? 100
            : round2(clamp(((lowerOrEqualCount - 1) / (n - 1)) * 100, 0, 100));

        return {
          key: axis.key,
          label: axis.label,
          shortLabel: axis.shortLabel,
          score: round2(clamp(axis.score, 0, 100)),
          poolAvg: avgByIndex[i],
          percentile,
          rank,
          rawValue: axis.rawValue,
        };
      });
      byPlayer.set(ev.player.id, points);
    }

    const avgAxes: RadarAxisPoint[] = template.map((axis, i) => ({
      key: axis.key,
      label: axis.label,
      shortLabel: axis.shortLabel,
      score: avgByIndex[i],
      poolAvg: avgByIndex[i],
      percentile: 50,
      rank: Math.max(1, Math.round(top20Slice.length / 2)),
      rawValue: 'Top 20 均值',
    }));

    return { byPlayer, avgAxes };
  };

  const formulaResult = buildAxes((e) => e.formulaRawAxes);
  const gameplayResult = buildAxes((e) => e.gameplayRawAxes);

  const radarById = new Map<string, PlayerRadarData>();
  for (const ev of evaluations) {
    radarById.set(ev.player.id, {
      formulaRadar: formulaResult.byPlayer.get(ev.player.id) ?? [],
      gameplayRadar: gameplayResult.byPlayer.get(ev.player.id) ?? [],
    });
  }

  return {
    radarById,
    top20AverageRadar: {
      formulaRadar: formulaResult.avgAxes,
      gameplayRadar: gameplayResult.avgAxes,
    },
  };
}

export function calculateTop20(
  players: PlayerRecord[],
  weightsInput?: Partial<Top20Weights>,
  filters?: CalculationFilters,
  overrides?: Record<string, PlayerOverride>,
): CalculationResponse {
  const { weights, pcts } = normalizeWeights(weightsInput);
  const { pcts: defaultPcts } = normalizeWeights(DEFAULT_WEIGHTS);
  const effectiveFilters: CalculationFilters = {
    ...DEFAULT_FILTERS,
    ...(filters ?? {}),
  };

  // Baseline calculation: same players without overrides, under DEFAULT_WEIGHTS and same filters
  const baselineEligible = filterPlayers(players, effectiveFilters);
  const baselineEntries = baselineEligible.map((p) => ({
    merged: p,
    original: p,
    hasOverride: false,
  }));
  const baselineResult = evaluatePlayersInternal(baselineEntries, defaultPcts);

  const baselineMap = new Map<string, { rank: number; score: number }>();
  baselineResult.evaluations.forEach((ev, idx) => {
    baselineMap.set(ev.player.id, {
      rank: idx + 1,
      score: ev.finalScore,
    });
  });

  // Current calculation: apply overrides first, then filters so What-If map overrides work naturally
  const overriddenEntries = players.map((p) => {
    const { merged, hasOverride } = applyPlayerOverride(p, overrides?.[p.id]);
    return { merged, original: p, hasOverride };
  });

  const filteredIds = new Set(
    filterPlayers(
      overriddenEntries.map((e) => e.merged),
      effectiveFilters,
    ).map((p) => p.id),
  );
  const eligibleEntries = overriddenEntries.filter((e) =>
    filteredIds.has(e.merged.id),
  );

  const currentResult = evaluatePlayersInternal(eligibleEntries, pcts);
  const { radarById, top20AverageRadar } = attachRadarMeta(
    currentResult.evaluations,
  );

  const rankedPlayers: RankedPlayer[] = currentResult.evaluations.map(
    (ev, idx) => {
      const rank = idx + 1;
      const base = baselineMap.get(ev.player.id);
      const baselineRank = base ? base.rank : rank;
      const baselineScore = base ? base.score : ev.finalScore;
      const rankDelta = baselineRank - rank;
      const isTop20 = rank <= 20;
      const isNewToTop20 = isTop20 && baselineRank > 20;

      return {
        rank,
        baselineRank,
        rankDelta,
        isTop20,
        isNewToTop20,
        hasOverride: ev.hasOverride,
        finalScore: ev.finalScore,
        baselineScore,
        scoreDelta: round2(ev.finalScore - baselineScore),
        equationSummary: ev.equationSummary,
        accoladeRawPoints: ev.accoladeRawPoints,
        player: ev.player,
        originalPlayer: ev.originalPlayer,
        steps: ev.steps,
        radar: radarById.get(ev.player.id) ?? {
          formulaRadar: [],
          gameplayRadar: [],
        },
      };
    },
  );

  const poolStats: PoolStatistics = {
    totalPlayers: players.length,
    eligiblePlayers: rankedPlayers.length,
    metrics: currentResult.poolMetrics,
    top20AverageRadar,
  };

  return {
    calculatedAt: new Date().toISOString(),
    weights,
    normalizedWeightPcts: pcts,
    filters: effectiveFilters,
    poolStats,
    rankedPlayers,
    top20: rankedPlayers.slice(0, 20),
    bubblePlayers: rankedPlayers.slice(20),
    filteredOutCount: Math.max(0, players.length - rankedPlayers.length),
  };
}

export function comparePlayers(
  playerA: RankedPlayer,
  playerB: RankedPlayer,
): HeadToHeadComparison {
  const scoreDiff = round2(playerA.finalScore - playerB.finalScore);
  const rankDiff = playerB.rank - playerA.rank;
  const winner: 'A' | 'B' | 'tie' =
    scoreDiff > 0 ? 'A' : scoreDiff < 0 ? 'B' : 'tie';

  const stepDiffs: HeadToHeadStepDiff[] = playerA.steps.map((stepA, i) => {
    const stepB = playerB.steps[i];
    const contributionDiff = round2(stepA.contribution - stepB.contribution);
    return {
      stepId: stepA.id,
      title: stepA.title,
      shortTitle: stepA.shortTitle,
      color: stepA.color,
      scoreA: stepA.normalizedScore,
      scoreB: stepB.normalizedScore,
      contributionA: stepA.contribution,
      contributionB: stepB.contribution,
      contributionDiff,
      winner:
        contributionDiff > 0 ? 'A' : contributionDiff < 0 ? 'B' : 'tie',
    };
  });

  const metricSpecs: Array<{
    key: string;
    label: string;
    higherIsBetter: boolean;
    extract: (stats: PlayerStats) => number;
  }> = [
    {
      key: 'rating30',
      label: 'Rating 3.0',
      higherIsBetter: true,
      extract: (s) => getRating30(s),
    },
    {
      key: 'bigEventRating',
      label: 'Big Event Rating',
      higherIsBetter: true,
      extract: (s) => s.bigEventRating,
    },
    {
      key: 'majorRating',
      label: 'Major Rating',
      higherIsBetter: true,
      extract: (s) => s.majorRating,
    },
    {
      key: 'arenaPlayoffRating',
      label: '场馆淘汰赛 Rating',
      higherIsBetter: true,
      extract: (s) => s.arenaPlayoffRating,
    },
    {
      key: 'vsTop5Rating',
      label: 'vs Top 5 Rating',
      higherIsBetter: true,
      extract: (s) => s.vsTop5Rating,
    },
    {
      key: 'vsTop10Rating',
      label: 'vs Top 10 Rating',
      higherIsBetter: true,
      extract: (s) => s.vsTop10Rating,
    },
    {
      key: 'roundSwing',
      label: 'Round Swing (RS)',
      higherIsBetter: true,
      extract: (s) => getRoundSwing(s),
    },
    {
      key: 'adr',
      label: 'ADR 场均伤害',
      higherIsBetter: true,
      extract: (s) => s.adr,
    },
    {
      key: 'kast',
      label: 'KAST 协同率',
      higherIsBetter: true,
      extract: (s) => s.kast,
    },
    {
      key: 'dpr',
      label: 'DPR 场均死亡',
      higherIsBetter: false,
      extract: (s) => s.dpr,
    },
    {
      key: 'openingKillRating',
      label: '首杀评分 OKR',
      higherIsBetter: true,
      extract: (s) => s.openingKillRating,
    },
    {
      key: 'mapsAbove100Pct',
      label: '≥1.00 地图占比',
      higherIsBetter: true,
      extract: (s) => s.mapsAbove100Pct,
    },
  ];

  const metricDiffs: HeadToHeadMetricDiff[] = metricSpecs.map((spec) => {
    const valA = spec.extract(playerA.player.stats);
    const valB = spec.extract(playerB.player.stats);
    const rawDiff = round2(valA - valB);
    const effectiveDiff = spec.higherIsBetter ? rawDiff : -rawDiff;
    const isRoundSwing = spec.key === 'roundSwing';
    const isPct = spec.key === 'kast' || spec.key === 'mapsAbove100Pct';
    const isOneDec = isPct || spec.key === 'adr';
    const sign = rawDiff > 0 ? '+' : '';
    const diffFormatted = isRoundSwing
      ? `${sign}${rawDiff.toFixed(2)}%`
      : isPct
        ? `${sign}${rawDiff.toFixed(1)}%`
        : isOneDec
          ? `${sign}${rawDiff.toFixed(1)}`
          : `${sign}${rawDiff.toFixed(2)}`;

    return {
      key: spec.key,
      label: spec.label,
      valueA: valA,
      valueB: valB,
      formattedA: formatMetricValue(spec.key, valA),
      formattedB: formatMetricValue(spec.key, valB),
      diffFormatted,
      higherIsBetter: spec.higherIsBetter,
      winner: effectiveDiff > 0 ? 'A' : effectiveDiff < 0 ? 'B' : 'tie',
    };
  });

  const formulaRadarDiffs: HeadToHeadRadarDiff[] =
    playerA.radar.formulaRadar.map((axA, i) => {
      const axB = playerB.radar.formulaRadar[i];
      return {
        key: axA.key,
        label: axA.label,
        scoreA: axA.score,
        scoreB: axB?.score ?? 0,
        diff: round2(axA.score - (axB?.score ?? 0)),
      };
    });

  const gameplayRadarDiffs: HeadToHeadRadarDiff[] =
    playerA.radar.gameplayRadar.map((axA, i) => {
      const axB = playerB.radar.gameplayRadar[i];
      return {
        key: axA.key,
        label: axA.label,
        scoreA: axA.score,
        scoreB: axB?.score ?? 0,
        diff: round2(axA.score - (axB?.score ?? 0)),
      };
    });

  const sortedByImpact = [...stepDiffs].sort(
    (x, y) => Math.abs(y.contributionDiff) - Math.abs(x.contributionDiff),
  );
  const topAdvantages = sortedByImpact
    .filter((d) => (winner === 'B' ? d.contributionDiff < 0 : d.contributionDiff > 0))
    .slice(0, 2);

  let summaryText = '';
  if (winner === 'tie') {
    summaryText = `${playerA.player.nickname} 与 ${playerB.player.nickname} 当前总分完全持平（${playerA.finalScore.toFixed(2)} 分）。`;
  } else {
    const leadPlayer = winner === 'A' ? playerA : playerB;
    const trailPlayer = winner === 'A' ? playerB : playerA;
    const absDiff = Math.abs(scoreDiff).toFixed(2);
    const reasonText = topAdvantages
      .map(
        (d) =>
          `「${d.title}」(+${Math.abs(d.contributionDiff).toFixed(2)} 分)`,
      )
      .join(' 与 ');
    summaryText = `${leadPlayer.player.nickname} (#${leadPlayer.rank}) 总分领先 ${trailPlayer.player.nickname} (#${trailPlayer.rank}) ${absDiff} 分，核心优势来自 ${reasonText || '各维度综合微弱领先'}。`;
  }

  return {
    playerA,
    playerB,
    scoreDiff,
    rankDiff,
    winner,
    stepDiffs,
    metricDiffs,
    radarDiffs: {
      formula: formulaRadarDiffs,
      gameplay: gameplayRadarDiffs,
    },
    summaryText,
  };
}
