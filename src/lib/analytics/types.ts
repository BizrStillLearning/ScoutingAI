export type NumericPlayerField =
  | "minutes"
  | "goals"
  | "xg"
  | "assists"
  | "xa"
  | "shots"
  | "key_passes";

export const ANALYTICS_NUMERIC_FIELDS: NumericPlayerField[] = [
  "minutes",
  "goals",
  "xg",
  "assists",
  "xa",
  "shots",
  "key_passes",
];

export const FIELD_LABELS_ID: Record<NumericPlayerField, string> = {
  minutes: "Menit Bermain (Minutes)",
  goals: "Gol (Goals)",
  xg: "Expected Goals (xG)",
  assists: "Assist (Assists)",
  xa: "Expected Assists (xA)",
  shots: "Total Tembakan (Shots)",
  key_passes: "Operan Kunci (Key Passes)",
};

export type PrimaryPosition = "FW" | "MF" | "DF" | "GK" | "SUB";

export interface RawPlayerInput {
  id?: string | number | null;
  understat_id?: string | number | null;
  season?: string | number | null;
  player_name?: string | null;
  team_title?: string | null;
  position?: string | null;
  position_raw?: string | null;
  primary_position?: string | null;
  games?: string | number | null;
  time?: string | number | null;
  minutes?: string | number | null;
  goals?: string | number | null;
  assists?: string | number | null;
  shots?: string | number | null;
  key_passes?: string | number | null;
  yellow_cards?: string | number | null;
  red_cards?: string | number | null;
  npg?: string | number | null;
  xG?: string | number | null;
  xg?: string | number | null;
  xA?: string | number | null;
  xa?: string | number | null;
  npxG?: string | number | null;
  npxg?: string | number | null;
  xGChain?: string | number | null;
  xg_chain?: string | number | null;
  xGBuildup?: string | number | null;
  xg_buildup?: string | number | null;
  source_url?: string | null;
  scraped_at?: string | null;
}

export interface CleanPlayerRow {
  season: string;
  understat_id: string;
  player_name: string;
  team_title: string;
  position_raw: string;
  primary_position: PrimaryPosition;
  games: number;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  key_passes: number;
  yellow_cards: number;
  red_cards: number;
  npg: number;
  xg: number;
  xa: number;
  npxg: number;
  xg_chain: number;
  xg_buildup: number;
  xg_overperformance: number;
  goals_per_90: number;
  xg_per_90: number;
  shots_per_90: number;
  shot_conversion_pct: number;
  source_url: string;
  scraped_at: string;
}

export interface DataQualityAudit {
  totalRows: number;
  filteredOutInactive: number;
  totalColumns: number;
  totalCells: number;
  missingCells: number;
  validityPct: number;
  duplicateIdsRemoved: number;
}

export interface CleaningResult {
  rows: CleanPlayerRow[];
  audit: DataQualityAudit;
}

export interface IdempotencyVerification {
  isIdempotent: boolean;
  firstPassCount: number;
  secondPassCount: number;
  mismatchDetails: string[];
}

export interface FiveNumberSummary {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
}

export interface TukeyOutlier {
  understat_id: string;
  player_name: string;
  team_title: string;
  primary_position: PrimaryPosition;
  value: number;
  direction: "high" | "low";
  decision: "Pertahankan (Keep)";
  reason: string;
}

export interface UnivariateVariableStats {
  field: NumericPlayerField;
  label: string;
  n: number;
  mean: number;
  median: number;
  mode: number[];
  sampleVariance: number;
  stdDev: number;
  q1: number;
  q3: number;
  iqr: number;
  deciles: Record<`D${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`, number>;
  d9: number;
  skewness: number;
  fiveNumberSummary: FiveNumberSummary;
  tukeyLowerFence: number;
  tukeyUpperFence: number;
  outliers: TukeyOutlier[];
  values: {
    understat_id: string;
    player_name: string;
    team_title: string;
    primary_position: PrimaryPosition;
    value: number;
  }[];
}

export interface CorrelationCell {
  x: NumericPlayerField;
  y: NumericPlayerField;
  r: number;
}

export interface ScatterPlayerPoint {
  understat_id: string;
  player_name: string;
  team_title: string;
  primary_position: PrimaryPosition;
  minutes: number;
  goals: number;
  xg: number;
  shots: number;
  xg_overperformance: number;
  x: number;
  y: number;
  predictedY: number;
  residual: number;
}

export interface LinearRegressionResult {
  xField: NumericPlayerField;
  yField: NumericPlayerField;
  xLabel: string;
  yLabel: string;
  slope: number;
  intercept: number;
  r: number;
  rSquared: number;
  points: ScatterPlayerPoint[];
}

export interface MulticollinearityPair {
  varA: NumericPlayerField;
  varB: NumericPlayerField;
  r: number;
  absR: number;
  severity: "Tinggi (|r| >= 0.85)" | "Sedang (0.60 <= |r| < 0.85)";
  recommendation: string;
}

export interface BivariateAnalysisResult {
  fields: NumericPlayerField[];
  correlationMatrix: CorrelationCell[];
  regressions: {
    xgVsGoals: LinearRegressionResult;
    shotsVsGoals: LinearRegressionResult;
  };
  multicollinearityWarnings: MulticollinearityPair[];
}

export interface BayesContingencyResult {
  conditionA: string;
  conditionB: string;
  total: number;
  counts: {
    tp: number;
    fp: number;
    fn: number;
    tn: number;
  };
  pA: number;
  pB: number;
  pJoint: number;
  pUnion: number;
  pAGivenB: number;
  pBGivenA: number;
  isIndependent: boolean;
  independenceDiff: number;
}

export interface DynamicBayesResult {
  prevalence: number;
  sensitivity: number;
  specificity: number;
  falsePositiveRate: number;
  ppv: number;
  npv: number;
  priorOdds: number;
  posteriorOdds: number;
  baseRateWarning: string;
}

export interface PmfComparisonPoint {
  k: number;
  empiricalProb: number;
  empiricalCount: number;
  poissonProb: number;
  binomialProb: number;
}

export interface DistributionFittingResult {
  poissonMetricName: string;
  binomialMetricName: string;
  sampleSize: number;
  empiricalGoalsMean: number;
  empiricalGoalsVariance: number;
  poisson: {
    lambdaHat: number;
    modelVariance: number;
    overDispersionRatio: number;
    isOverDispersed: boolean;
  };
  binomial: {
    nTrials: number;
    pHat: number;
    empiricalMean: number;
    empiricalVariance: number;
    modelVariance: number;
    overDispersionRatio: number;
    isOverDispersed: boolean;
  };
  pmfOverlay: PmfComparisonPoint[];
  binomialOverlay: PmfComparisonPoint[];
}

export interface LlnPoint {
  step: number;
  runningProportion: number;
  upper1SE: number;
  lower1SE: number;
  upper2SE: number;
  lower2SE: number;
}

export interface LlnSimulationResult {
  n: number;
  p: number;
  seed: number;
  finalProportion: number;
  absoluteError: number;
  theoreticalSE: number;
  points: LlnPoint[];
}

export type PlayerTierLabel =
  | "Talenta Elit (Elite Scorer)"
  | "Pemain Standar (Standard)";

export interface GaussianNBMetrics {
  trainSize: number;
  testSize: number;
  seed: number;
  d9GoalsThreshold: number;
  features: ("minutes" | "xg" | "shots" | "key_passes" | "assists")[];
  confusionMatrix: {
    tp: number;
    fp: number;
    fn: number;
    tn: number;
  };
  accuracy: number;
  trivialBaselineAccuracy: number;
  majorityClass: PlayerTierLabel;
  precisionPPV: number;
  recall: number;
  f1Score: number;
  /** Mean squared error of the test-set probabilities; lower is better. */
  brierScore: number;
  uncalibratedBrierScore: number;
  trainingBaseRate: number;
  trainingPrecisionPPV: number;
  accuracyParadoxNote: string;
}

export interface ClassificationPrediction {
  prediction: PlayerTierLabel;
  probabilities: {
    p_elite: number;
    p_standard: number;
  };
  scout_score_pct: number;
  training_base_rate: number;
  training_precision_ppv: number;
  model_accuracy: number;
  trivial_baseline_accuracy: number;
  recommendation: string;
}
