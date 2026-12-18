import {
  ANALYTICS_NUMERIC_FIELDS,
  FIELD_LABELS_ID,
  type CleanPlayerRow,
  type NumericPlayerField,
  type TukeyOutlier,
  type UnivariateVariableStats,
} from "./types";

function round(val: number, decimals = 4): number {
  if (!Number.isFinite(val)) return 0;
  const f = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * f) / f;
}

export function quantile(sorted: number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0];
  const clamped = Math.max(0, Math.min(1, p));
  const idx = (n - 1) * clamped;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function computeMode(values: number[]): number[] {
  if (values.length === 0) return [];
  const freq = new Map<number, number>();
  let maxFreq = 0;
  for (const v of values) {
    const rounded = round(v, 2);
    const count = (freq.get(rounded) ?? 0) + 1;
    freq.set(rounded, count);
    if (count > maxFreq) maxFreq = count;
  }
  if (maxFreq <= 1) return [];
  const modes: number[] = [];
  for (const [val, count] of freq.entries()) {
    if (count === maxFreq) modes.push(val);
  }
  return modes.sort((a, b) => a - b);
}

export function analyzeUnivariateField(
  rows: CleanPlayerRow[],
  field: NumericPlayerField
): UnivariateVariableStats {
  const pairs = rows
    .map((r) => ({
      understat_id: r.understat_id,
      player_name: r.player_name,
      team_title: r.team_title,
      primary_position: r.primary_position,
      value: Number(r[field]),
    }))
    .filter((p) => Number.isFinite(p.value));

  const n = pairs.length;
  const rawValues = pairs.map((p) => p.value);
  const sorted = [...rawValues].sort((a, b) => a - b);

  const mean = n > 0 ? rawValues.reduce((s, v) => s + v, 0) / n : 0;
  const median = quantile(sorted, 0.5);
  const mode = computeMode(rawValues);

  const sqDiffSum = rawValues.reduce((s, v) => s + (v - mean) ** 2, 0);
  const sampleVariance = n > 1 ? sqDiffSum / (n - 1) : 0;
  const stdDev = Math.sqrt(sampleVariance);

  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;

  const deciles = {
    D1: round(quantile(sorted, 0.1), 4),
    D2: round(quantile(sorted, 0.2), 4),
    D3: round(quantile(sorted, 0.3), 4),
    D4: round(quantile(sorted, 0.4), 4),
    D5: round(quantile(sorted, 0.5), 4),
    D6: round(quantile(sorted, 0.6), 4),
    D7: round(quantile(sorted, 0.7), 4),
    D8: round(quantile(sorted, 0.8), 4),
    D9: round(quantile(sorted, 0.9), 4),
  };

  let skewness = 0;
  if (n >= 3 && stdDev > 0) {
    const m3 = rawValues.reduce((s, v) => s + ((v - mean) / stdDev) ** 3, 0);
    skewness = (n / ((n - 1) * (n - 2))) * m3;
  }

  const tukeyLowerFence = q1 - 1.5 * iqr;
  const tukeyUpperFence = q3 + 1.5 * iqr;

  const outliers: TukeyOutlier[] = [];
  for (const item of pairs) {
    if (item.value > tukeyUpperFence) {
      outliers.push({
        understat_id: item.understat_id,
        player_name: item.player_name,
        team_title: item.team_title,
        primary_position: item.primary_position,
        value: round(item.value, 2),
        direction: "high",
        decision: "Pertahankan (Keep)",
        reason: `Nilai ${round(item.value, 2)} melampaui Pagar Atas Tukey (${round(tukeyUpperFence, 2)}). Merepresentasikan performa pemain elit nyata di lapangan, wajib dipertahankan.`,
      });
    } else if (item.value < tukeyLowerFence) {
      outliers.push({
        understat_id: item.understat_id,
        player_name: item.player_name,
        team_title: item.team_title,
        primary_position: item.primary_position,
        value: round(item.value, 2),
        direction: "low",
        decision: "Pertahankan (Keep)",
        reason: `Nilai ${round(item.value, 2)} di bawah Pagar Bawah Tukey (${round(tukeyLowerFence, 2)}). Dipertahankan untuk integritas populasi pemain.`,
      });
    }
  }

  outliers.sort((a, b) => b.value - a.value);

  return {
    field,
    label: FIELD_LABELS_ID[field],
    n,
    mean: round(mean, 4),
    median: round(median, 4),
    mode,
    sampleVariance: round(sampleVariance, 4),
    stdDev: round(stdDev, 4),
    q1: round(q1, 4),
    q3: round(q3, 4),
    iqr: round(iqr, 4),
    deciles,
    d9: deciles.D9,
    skewness: round(skewness, 4),
    fiveNumberSummary: {
      min: n > 0 ? round(sorted[0], 4) : 0,
      q1: round(q1, 4),
      median: round(median, 4),
      q3: round(q3, 4),
      max: n > 0 ? round(sorted[n - 1], 4) : 0,
    },
    tukeyLowerFence: round(tukeyLowerFence, 4),
    tukeyUpperFence: round(tukeyUpperFence, 4),
    outliers,
    values: pairs.sort((a, b) => a.value - b.value),
  };
}

export function analyzeAllUnivariate(
  rows: CleanPlayerRow[]
): UnivariateVariableStats[] {
  return ANALYTICS_NUMERIC_FIELDS.map((field) =>
    analyzeUnivariateField(rows, field)
  );
}
