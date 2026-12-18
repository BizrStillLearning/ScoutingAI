import {
  ANALYTICS_NUMERIC_FIELDS,
  FIELD_LABELS_ID,
  type BivariateAnalysisResult,
  type CleanPlayerRow,
  type CorrelationCell,
  type LinearRegressionResult,
  type MulticollinearityPair,
  type NumericPlayerField,
} from "./types";

function round(val: number, decimals = 4): number {
  if (!Number.isFinite(val)) return 0;
  const f = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * f) / f;
}

export function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  const denom = Math.sqrt(denX * denY);
  if (denom === 0) return 0;
  return Math.max(-1, Math.min(1, num / denom));
}

export function fitOLSRegression(
  rows: CleanPlayerRow[],
  xField: NumericPlayerField,
  yField: NumericPlayerField
): LinearRegressionResult {
  const n = rows.length;
  const xs = rows.map((r) => Number(r[xField]));
  const ys = rows.map((r) => Number(r[yField]));

  if (n === 0) {
    return {
      xField,
      yField,
      xLabel: FIELD_LABELS_ID[xField],
      yLabel: FIELD_LABELS_ID[yField],
      slope: 0,
      intercept: 0,
      r: 0,
      rSquared: 0,
      points: [],
    };
  }

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    sxx += dx * dx;
    sxy += dx * (ys[i] - meanY);
  }

  const slope = sxx > 0 ? sxy / sxx : 0;
  const intercept = meanY - slope * meanX;
  const r = pearsonCorrelation(xs, ys);
  const rSquared = r * r;

  const points = rows.map((row) => {
    const x = Number(row[xField]);
    const y = Number(row[yField]);
    const predictedY = slope * x + intercept;
    return {
      understat_id: row.understat_id,
      player_name: row.player_name,
      team_title: row.team_title,
      primary_position: row.primary_position,
      minutes: row.minutes,
      goals: row.goals,
      xg: row.xg,
      shots: row.shots,
      xg_overperformance: row.xg_overperformance,
      x: round(x, 2),
      y: round(y, 2),
      predictedY: round(predictedY, 2),
      residual: round(y - predictedY, 2),
    };
  });

  return {
    xField,
    yField,
    xLabel: FIELD_LABELS_ID[xField],
    yLabel: FIELD_LABELS_ID[yField],
    slope: round(slope, 4),
    intercept: round(intercept, 4),
    r: round(r, 4),
    rSquared: round(rSquared, 4),
    points,
  };
}

export function analyzeBivariate(rows: CleanPlayerRow[]): BivariateAnalysisResult {
  const fields = [...ANALYTICS_NUMERIC_FIELDS];
  const correlationMatrix: CorrelationCell[] = [];
  const multicollinearityWarnings: MulticollinearityPair[] = [];

  for (let i = 0; i < fields.length; i++) {
    for (let j = 0; j < fields.length; j++) {
      const fX = fields[i];
      const fY = fields[j];
      const xs = rows.map((r) => Number(r[fX]));
      const ys = rows.map((r) => Number(r[fY]));
      const r = i === j ? 1 : round(pearsonCorrelation(xs, ys), 4);
      correlationMatrix.push({ x: fX, y: fY, r });

      if (i < j) {
        const absR = Math.abs(r);
        if (absR >= 0.6) {
          const isHigh = absR >= 0.85;
          multicollinearityWarnings.push({
            varA: fX,
            varB: fY,
            r,
            absR: round(absR, 4),
            severity: isHigh
              ? "Tinggi (|r| >= 0.85)"
              : "Sedang (0.60 <= |r| < 0.85)",
            recommendation: isHigh
              ? `Korelasi sangat tinggi antara ${fX} dan ${fY}. Pertimbangkan regularisasi atau seleksi fitur agar koefisien regresi tetap stabil.`
              : `Korelasi moderat-kuat antara ${fX} dan ${fY}. Pantau VIF bila kedua fitur masuk ke model linear secara bersamaan.`,
          });
        }
      }
    }
  }

  multicollinearityWarnings.sort((a, b) => b.absR - a.absR);

  return {
    fields,
    correlationMatrix,
    regressions: {
      xgVsGoals: fitOLSRegression(rows, "xg", "goals"),
      shotsVsGoals: fitOLSRegression(rows, "shots", "goals"),
    },
    multicollinearityWarnings,
  };
}
