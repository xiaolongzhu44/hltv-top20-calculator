export type EventTier = 'major' | 'super_elite' | 'elite' | 'big_event';

export interface Accolade {
  event: string;
  tier: EventTier;
  rating: number;
}

export interface TournamentRecord {
  event: string;
  tier: EventTier | string;
  placement: string;
  rating: number;
  maps: number;
}

export interface PlayerStats {
  rating30?: number;
  rating21: number;
  roundSwing?: number;
  dpr: number;
  kast: number;
  impact: number;
  adr: number;
  kpr: number;
  kdRatio: number;
  headshotPct: number;
  mapsPlayed: number;
  bigEventMaps: number;
  bigEventRating: number;
  majorRating: number;
  arenaPlayoffRating: number;
  vsTop5Rating: number;
  vsTop10Rating: number;
  vsTop20Rating: number;
  mapsAbove100Pct: number;
  mapsAbove115Pct: number;
  openingKillRating: number;
  clutchesWon: number;
}

export interface PlayerRecord {
  id: string;
  nickname: string;
  realName: string;
  countryCode: string;
  countryName: string;
  age: number;
  team: string;
  teamTag: string;
  teamColor: string;
  role: string;
  photoUrl?: string;
  hltvProfileUrl?: string;
  stats: PlayerStats;
  mvps: Accolade[];
  evps: Accolade[];
  notableEvents: TournamentRecord[];
  source?: 'snapshot' | 'hltv_live' | 'imported';
  updatedAt?: string;
}

export type StepId =
  | 'base_rating'
  | 'event_prestige'
  | 'opposition'
  | 'accolades'
  | 'consistency';

export interface Top20Weights {
  baseRating: number;
  eventPrestige: number;
  opposition: number;
  accolades: number;
  consistency: number;
}

export type WeightPresetId =
  | 'hltv-official'
  | 'major-arena'
  | 'firepower'
  | 'consistency';

export interface WeightPreset {
  id: WeightPresetId;
  name: string;
  shortName: string;
  description: string;
  weights: Top20Weights;
}

export interface CalculationFilters {
  minBigEventMaps?: number;
  minTotalMaps?: number;
  teams?: string[];
  roles?: string[];
  search?: string;
}

export interface PlayerOverride {
  stats?: Partial<PlayerStats>;
  mvps?: Accolade[];
  evps?: Accolade[];
  addMvps?: Accolade[];
  addEvps?: Accolade[];
}

export interface StepMetricBreakdown {
  key: string;
  label: string;
  rawValue: number;
  formattedValue: string;
  poolMean: number;
  poolStdDev: number;
  poolMin: number;
  poolMax: number;
  zScore: number;
  normalizedScore: number;
  subWeight: number;
  subContribution: number;
  higherIsBetter: boolean;
}

export interface CalculationStep {
  id: StepId;
  stepNumber: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  color: string;
  formula: string;
  substitutedFormula: string;
  rawSummary: string;
  normalizedScore: number;
  weightPct: number;
  contribution: number;
  metrics: StepMetricBreakdown[];
}

export interface RadarAxisPoint {
  key: string;
  label: string;
  shortLabel: string;
  score: number;
  poolAvg: number;
  percentile: number;
  rank: number;
  rawValue: string;
}

export interface PlayerRadarData {
  formulaRadar: RadarAxisPoint[];
  gameplayRadar: RadarAxisPoint[];
}

export interface PoolMetricStats {
  mean: number;
  stdDev: number;
  min: number;
  max: number;
}

export interface PoolStatistics {
  totalPlayers: number;
  eligiblePlayers: number;
  metrics: Record<string, PoolMetricStats>;
  top20AverageRadar: PlayerRadarData;
}

export interface RankedPlayer {
  rank: number;
  baselineRank: number;
  rankDelta: number;
  isTop20: boolean;
  isNewToTop20: boolean;
  hasOverride: boolean;
  finalScore: number;
  baselineScore: number;
  scoreDelta: number;
  equationSummary: string;
  accoladeRawPoints: number;
  player: PlayerRecord;
  originalPlayer: PlayerRecord;
  steps: CalculationStep[];
  radar: PlayerRadarData;
}

export interface HeadToHeadStepDiff {
  stepId: StepId;
  title: string;
  shortTitle: string;
  color: string;
  scoreA: number;
  scoreB: number;
  contributionA: number;
  contributionB: number;
  contributionDiff: number;
  winner: 'A' | 'B' | 'tie';
}

export interface HeadToHeadMetricDiff {
  key: string;
  label: string;
  valueA: number;
  valueB: number;
  formattedA: string;
  formattedB: string;
  diffFormatted: string;
  higherIsBetter: boolean;
  winner: 'A' | 'B' | 'tie';
}

export interface HeadToHeadRadarDiff {
  key: string;
  label: string;
  scoreA: number;
  scoreB: number;
  diff: number;
}

export interface HeadToHeadComparison {
  playerA: RankedPlayer;
  playerB: RankedPlayer;
  scoreDiff: number;
  rankDiff: number;
  winner: 'A' | 'B' | 'tie';
  stepDiffs: HeadToHeadStepDiff[];
  metricDiffs: HeadToHeadMetricDiff[];
  radarDiffs: {
    formula: HeadToHeadRadarDiff[];
    gameplay: HeadToHeadRadarDiff[];
  };
  summaryText: string;
}

export type ImportTargetSplit =
  | 'overall'
  | 'bigEvents'
  | 'majors'
  | 'arena'
  | 'vsTop5'
  | 'vsTop10'
  | 'vsTop20';

export interface HltvCapturedRow {
  nickname: string;
  team?: string;
  mapsPlayed?: number;
  kdDiff?: number;
  kdRatio?: number;
  rating?: number;
  hltvProfileUrl?: string;
}

export type DataSourceMode =
  | 'live_hltv'
  | 'open_sync'
  | 'hltv_capture'
  | 'snapshot'
  | 'custom_import';

export interface DataSourceStatus {
  mode: DataSourceMode;
  label: string;
  lastUpdated: string;
  playerCount: number;
  hltvReachable: boolean | null;
  lastSyncStatus?: 'idle' | 'synced' | 'partial' | 'cloudflare_protected' | 'error';
  lastSyncMessage?: string;
  snapshotVersion?: string;
  vrsStandingsFile?: string;
  syncedRostersCount?: number;
  capturedSplits?: ImportTargetSplit[];
}

export interface CalculationResponse {
  calculatedAt: string;
  weights: Top20Weights;
  normalizedWeightPcts: Record<StepId, number>;
  filters: CalculationFilters;
  poolStats: PoolStatistics;
  rankedPlayers: RankedPlayer[];
  top20: RankedPlayer[];
  bubblePlayers: RankedPlayer[];
  filteredOutCount: number;
  dataSource?: DataSourceStatus;
}

export interface SyncHltvResponse {
  ok: boolean;
  status: 'synced' | 'cloudflare_protected' | 'error';
  httpStatus?: number;
  message: string;
  syncedCount?: number;
  dataSource: DataSourceStatus;
  players: PlayerRecord[];
}

export interface OpenSyncChange {
  nickname: string;
  field: string;
  from: string;
  to: string;
}

export interface OpenSyncResponse {
  ok: boolean;
  status: 'synced' | 'partial' | 'error';
  message: string;
  vrsFile?: string;
  rostersUpdated: number;
  portraitsUpdated: number;
  changes: OpenSyncChange[];
  dataSource: DataSourceStatus;
  players: PlayerRecord[];
}

export interface ImportPlayersRequest {
  format?: 'auto' | 'json' | 'csv' | 'html' | 'hltv-rows';
  mode?: 'merge' | 'replace';
  targetSplit?: ImportTargetSplit;
  onlyUpdateExisting?: boolean;
  payload: string | PlayerRecord[] | HltvCapturedRow[];
}

export interface ImportPlayersResponse {
  ok: boolean;
  importedCount: number;
  totalPlayers: number;
  skippedUnmatchedCount?: number;
  skippedSampleNames?: string[];
  formatDetected: 'json' | 'csv' | 'html' | 'hltv-rows';
  mode: 'merge' | 'replace';
  targetSplit: ImportTargetSplit;
  message: string;
  dataSource: DataSourceStatus;
  players: PlayerRecord[];
}

export interface AccoladeSyncChange {
  nickname: string;
  type: 'mvp' | 'evp';
  action: 'added' | 'updated' | 'removed';
  event: string;
  tier: EventTier;
  date?: string;
}

export interface SyncAccoladesResponse {
  ok: boolean;
  status: 'synced' | 'error';
  source: 'liquipedia_hltv_mvp';
  year: number;
  pageTimestamp?: string;
  totalAwardsParsed: number;
  matchedPlayers: number;
  addedCount: number;
  changes: AccoladeSyncChange[];
  message: string;
  dataSource: DataSourceStatus;
  players: PlayerRecord[];
}

export interface UpdatePlayerAccoladesRequest {
  mvps?: Accolade[];
  evps?: Accolade[];
}

export interface BatchEventAccoladesRequest {
  event: string;
  tier: EventTier;
  mvpPlayerId?: string;
  mvpRating?: number;
  evpEntries?: Array<{ playerId: string; rating?: number }>;
}

export interface UpdateAccoladesResponse {
  ok: boolean;
  message: string;
  updatedPlayers: string[];
  dataSource: DataSourceStatus;
  players: PlayerRecord[];
}
