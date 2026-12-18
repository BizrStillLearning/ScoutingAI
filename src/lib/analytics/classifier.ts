import { mulberry32 } from "./probability";
import { quantile } from "./univariate";
import type {
  ClassificationPrediction,
  CleanPlayerRow,
  GaussianNBMetrics,
  PlayerTierLabel,
} from "./types";

function round(val: number, decimals = 4): number {
  if (!Number.isFinite(val)) return 0;
  const f = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * f) / f;
}

export interface PlayerClassifierFeatures {
  minutes: number;
  xg: number;
  shots: number;
  key_passes: number;
  assists: number;
}

interface LabeledSample {
  features: number[];
  label: PlayerTierLabel;
}

interface ClassStats {
  priorLog: number;
  means: number[];
  vars: number[];
}

const FEATURE_KEYS: (keyof PlayerClassifierFeatures)[] = [
  "minutes",
  "xg",
  "shots",
  "key_passes",
  "assists",
];
const POSITIVE_CLASS: PlayerTierLabel = "Talenta Elit (Elite Scorer)";
const NEGATIVE_CLASS: PlayerTierLabel = "Pemain Standar (Standard)";
const CALIBRATION_FOLDS = 5;

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

// Naive Bayes log-odds reach the hundreds because the features are correlated; compress them before scaling.
function compress(logOdds: number): number {
  return Math.sign(logOdds) * Math.log1p(Math.abs(logOdds));
}

/**
 * Pure TypeScript Gaussian Naive Bayes Classifier (ScoutPulse AI)
 * Trained on active La Liga players (~450-550 rows) with deterministic 70/30 split (seed = 2025).
 * Target: is_elite_scorer (goals >= D9, natural ~10% imbalanced positive class).
 */
export class GaussianNBScratch {
  private classStats = new Map<PlayerTierLabel, ClassStats>();
  private calibration = { slope: 1, intercept: 0 };
  private isTrained = false;
  private metrics: GaussianNBMetrics | null = null;
  private varianceSmoothing = 1e-4;

  public fitAndEvaluate(
    rows: CleanPlayerRow[],
    seed = 2025,
    trainRatio = 0.7
  ): GaussianNBMetrics {
    if (rows.length < 20) {
      throw new Error(
        "Minimal 20 pemain aktif diperlukan untuk melatih GaussianNBScratch."
      );
    }

    const goalsSorted = rows.map((r) => r.goals).sort((a, b) => a - b);
    const d9Threshold = Math.max(1, quantile(goalsSorted, 0.9));

    const labeled = rows.map((r) => {
      const label: PlayerTierLabel =
        r.goals >= d9Threshold ? POSITIVE_CLASS : NEGATIVE_CLASS;
      return {
        features: [r.minutes, r.xg, r.shots, r.key_passes, r.assists],
        label,
      };
    });

    // Deterministic Fisher-Yates shuffle with Mulberry32 (seed = 2025)
    const rand = mulberry32(seed);
    const indices = labeled.map((_, idx) => idx);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }

    const splitIdx = Math.round(indices.length * trainRatio);
    const trainSet = indices.slice(0, splitIdx).map((i) => labeled[i]);
    const testSet = indices.slice(splitIdx).map((i) => labeled[i]);

    this.fitCalibrated(trainSet);

    let squaredError = 0;
    let uncalibratedSquaredError = 0;
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let tn = 0;

    for (const sample of testSet) {
      const pred = this.predictVector(sample.features);
      const actualPos = sample.label === POSITIVE_CLASS;
      const predPos = pred.prediction === POSITIVE_CLASS;
      const outcome = actualPos ? 1 : 0;
      squaredError += (pred.p_elite - outcome) ** 2;
      uncalibratedSquaredError +=
        (sigmoid(this.logOdds(sample.features)) - outcome) ** 2;

      if (actualPos && predPos) tp++;
      else if (!actualPos && predPos) fp++;
      else if (actualPos && !predPos) fn++;
      else tn++;
    }

    const trainPosCount = trainSet.filter(
      (s) => s.label === POSITIVE_CLASS
    ).length;
    const trainingBaseRate =
      trainSet.length > 0 ? trainPosCount / trainSet.length : 0;

    let trainTp = 0;
    let trainFp = 0;
    for (const s of trainSet) {
      const pred = this.predictVector(s.features);
      if (pred.prediction === POSITIVE_CLASS) {
        if (s.label === POSITIVE_CLASS) trainTp++;
        else trainFp++;
      }
    }
    const trainingPrecisionPPV =
      trainTp + trainFp > 0 ? trainTp / (trainTp + trainFp) : 0;

    const testTotal = testSet.length;
    const testPosCount = tp + fn;
    const testNegCount = tn + fp;
    const majorityClass: PlayerTierLabel =
      testNegCount >= testPosCount ? NEGATIVE_CLASS : POSITIVE_CLASS;
    const trivialBaselineAccuracy =
      testTotal > 0 ? Math.max(testPosCount, testNegCount) / testTotal : 0;
    const accuracy = testTotal > 0 ? (tp + tn) / testTotal : 0;
    const precisionPPV = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1Score =
      precisionPPV + recall > 0
        ? (2 * precisionPPV * recall) / (precisionPPV + recall)
        : 0;

    // Refit on full active player dataset for live API inference
    this.fitCalibrated(labeled);

    this.metrics = {
      trainSize: trainSet.length,
      testSize: testSet.length,
      seed,
      d9GoalsThreshold: round(d9Threshold, 2),
      features: ["minutes", "xg", "shots", "key_passes", "assists"],
      confusionMatrix: { tp, fp, fn, tn },
      accuracy: round(accuracy, 4),
      trivialBaselineAccuracy: round(trivialBaselineAccuracy, 4),
      majorityClass,
      precisionPPV: round(precisionPPV, 4),
      recall: round(recall, 4),
      f1Score: round(f1Score, 4),
      brierScore: round(squaredError / testTotal, 4),
      uncalibratedBrierScore: round(uncalibratedSquaredError / testTotal, 4),
      trainingBaseRate: round(trainingBaseRate, 4),
      trainingPrecisionPPV: round(trainingPrecisionPPV, 4),
      accuracyParadoxNote: `Karena kelas positif (Pencetak Gol Elit >= ${d9Threshold.toFixed(1)} gol) hanya sekitar ${(trainingBaseRate * 100).toFixed(1)}% populasi, baseline trivial ("Selalu Standar") otomatis meraih akurasi ${(trivialBaselineAccuracy * 100).toFixed(1)}%. Oleh sebab itu akurasi saja menyesatkan; Precision/PPV (${(precisionPPV * 100).toFixed(1)}%) dan Recall (${(recall * 100).toFixed(1)}%) adalah metrik utama evaluasi scouting.`,
    };

    return this.metrics;
  }

  /** Platt scaling on out-of-fold log-odds, so 80% means about 8 in 10. */
  private fitCalibrated(samples: LabeledSample[]): void {
    const points: { z: number; positive: boolean }[] = [];
    for (let fold = 0; fold < CALIBRATION_FOLDS; fold++) {
      this.fitRaw(samples.filter((_, i) => i % CALIBRATION_FOLDS !== fold));
      samples.forEach((s, i) => {
        if (i % CALIBRATION_FOLDS !== fold) return;
        points.push({
          z: compress(this.logOdds(s.features)),
          positive: s.label === POSITIVE_CLASS,
        });
      });
    }
    this.fitRaw(samples);

    // Platt's smoothed targets keep the fit finite when the classes separate perfectly.
    const positives = points.filter((p) => p.positive).length;
    const positiveTarget = (positives + 1) / (positives + 2);
    const negativeTarget = 1 / (points.length - positives + 2);

    let slope = 0;
    let intercept = Math.log((positives + 1) / (points.length - positives + 1));
    for (let iter = 0; iter < 50; iter++) {
      let gradSlope = 0;
      let gradIntercept = 0;
      let hSlope = 1e-9;
      let hCross = 0;
      let hIntercept = 1e-9;
      for (const { z, positive } of points) {
        const p = sigmoid(slope * z + intercept);
        const error = p - (positive ? positiveTarget : negativeTarget);
        const weight = p * (1 - p);
        gradSlope += error * z;
        gradIntercept += error;
        hSlope += weight * z * z;
        hCross += weight * z;
        hIntercept += weight;
      }
      const det = hSlope * hIntercept - hCross * hCross;
      slope -= (hIntercept * gradSlope - hCross * gradIntercept) / det;
      intercept -= (hSlope * gradIntercept - hCross * gradSlope) / det;
    }
    this.calibration = { slope, intercept };
  }

  private fitRaw(samples: LabeledSample[]): void {
    const total = samples.length;
    const groups = new Map<PlayerTierLabel, number[][]>([
      [POSITIVE_CLASS, []],
      [NEGATIVE_CLASS, []],
    ]);

    for (const s of samples) {
      groups.get(s.label)?.push(s.features);
    }

    this.classStats.clear();
    const numFeatures = FEATURE_KEYS.length;

    for (const [label, vectors] of groups.entries()) {
      const count = vectors.length;
      const prior = Math.max(1e-6, count / Math.max(1, total));
      const means = new Array<number>(numFeatures).fill(0);
      const vars = new Array<number>(numFeatures).fill(this.varianceSmoothing);

      if (count > 0) {
        for (let f = 0; f < numFeatures; f++) {
          let sum = 0;
          for (const vec of vectors) sum += vec[f];
          means[f] = sum / count;
        }
        for (let f = 0; f < numFeatures; f++) {
          let sq = 0;
          for (const vec of vectors) {
            const d = vec[f] - means[f];
            sq += d * d;
          }
          const variance = count > 1 ? sq / (count - 1) : 1.0;
          vars[f] = Math.max(this.varianceSmoothing, variance);
        }
      }

      this.classStats.set(label, {
        priorLog: Math.log(prior),
        means,
        vars,
      });
    }

    this.isTrained = true;
  }

  private logGaussianPdf(x: number, mean: number, variance: number): number {
    const safeVar = Math.max(this.varianceSmoothing, variance);
    return (
      -0.5 * Math.log(2 * Math.PI * safeVar) -
      ((x - mean) ** 2) / (2 * safeVar)
    );
  }

  private logOdds(vector: number[]): number {
    if (!this.isTrained) {
      throw new Error("Model GaussianNBScratch belum dilatih.");
    }

    const posStats = this.classStats.get(POSITIVE_CLASS)!;
    const negStats = this.classStats.get(NEGATIVE_CLASS)!;

    let logPos = posStats.priorLog;
    let logNeg = negStats.priorLog;

    for (let f = 0; f < FEATURE_KEYS.length; f++) {
      logPos += this.logGaussianPdf(vector[f], posStats.means[f], posStats.vars[f]);
      logNeg += this.logGaussianPdf(vector[f], negStats.means[f], negStats.vars[f]);
    }

    return logPos - logNeg;
  }

  public predictVector(vector: number[]): {
    prediction: PlayerTierLabel;
    p_elite: number;
    p_standard: number;
  } {
    const { slope, intercept } = this.calibration;
    const pElite = sigmoid(slope * compress(this.logOdds(vector)) + intercept);
    const pStandard = 1 - pElite;

    return {
      prediction: pElite >= pStandard ? POSITIVE_CLASS : NEGATIVE_CLASS,
      p_elite: round(pElite, 6),
      p_standard: round(pStandard, 6),
    };
  }

  public predict(input: PlayerClassifierFeatures): ClassificationPrediction {
    const res = this.predictVector([
      input.minutes,
      input.xg,
      input.shots,
      input.key_passes,
      input.assists,
    ]);
    const pElite = res.p_elite;
    const pStandard = round(1 - pElite, 6);
    const scoutScorePct = round(pElite * 100, 2);

    const recommendation =
      pElite >= 0.7
        ? "Prioritas tinggi: statistiknya mirip pencetak gol teratas. Pantau langsung sebelum memutuskan."
        : pElite >= 0.35
          ? "Potensial: tanda-tandanya cukup baik, tetapi belum pasti. Pantau secara berkala."
          : "Belum menonjol sebagai pencetak gol. Pemain ini mungkin unggul di peran lain.";

    return {
      prediction: res.prediction,
      probabilities: {
        p_elite: pElite,
        p_standard: pStandard,
      },
      scout_score_pct: scoutScorePct,
      training_base_rate: this.metrics?.trainingBaseRate ?? 0,
      training_precision_ppv: this.metrics?.trainingPrecisionPPV ?? 0,
      model_accuracy: this.metrics?.accuracy ?? 0,
      trivial_baseline_accuracy: this.metrics?.trivialBaselineAccuracy ?? 0,
      recommendation,
    };
  }

  public getMetrics(): GaussianNBMetrics {
    if (!this.metrics) {
      throw new Error("Model belum dievaluasi.");
    }
    return this.metrics;
  }
}

export function trainGaussianNBFromDataset(
  rows: CleanPlayerRow[],
  seed = 2025
): { model: GaussianNBScratch; metrics: GaussianNBMetrics } {
  const model = new GaussianNBScratch();
  const metrics = model.fitAndEvaluate(rows, seed);
  return { model, metrics };
}
