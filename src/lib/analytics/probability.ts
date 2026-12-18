import { quantile } from "./univariate";
import type {
  BayesContingencyResult,
  CleanPlayerRow,
  DistributionFittingResult,
  DynamicBayesResult,
  LlnPoint,
  LlnSimulationResult,
  PmfComparisonPoint,
} from "./types";

function round(val: number, decimals = 4): number {
  if (!Number.isFinite(val)) return 0;
  const f = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * f) / f;
}

export function logFactorial(n: number): number {
  if (n <= 1) return 0;
  let sum = 0;
  for (let i = 2; i <= n; i++) {
    sum += Math.log(i);
  }
  return sum;
}

export function poissonPMF(k: number, lambda: number): number {
  if (k < 0 || !Number.isInteger(k) || lambda <= 0) {
    return k === 0 && lambda === 0 ? 1 : 0;
  }
  const logP = k * Math.log(lambda) - lambda - logFactorial(k);
  const p = Math.exp(logP);
  return Number.isFinite(p) ? p : 0;
}

export function binomialPMF(k: number, n: number, p: number): number {
  if (k < 0 || k > n || !Number.isInteger(k) || !Number.isInteger(n)) return 0;
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  const logComb = logFactorial(n) - logFactorial(k) - logFactorial(n - k);
  const logP = logComb + k * Math.log(p) + (n - k) * Math.log(1 - p);
  const prob = Math.exp(logP);
  return Number.isFinite(prob) ? prob : 0;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return function () {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 2x2 Contingency table on active La Liga players:
 * Event A = Elite_Scorer (goals >= D9)
 * Event B = High_xG_Signal (xg >= D9 of xg)
 */
export function computeDatasetBayesContingency(
  rows: CleanPlayerRow[]
): BayesContingencyResult {
  const n = rows.length;
  if (n === 0) {
    return {
      conditionA: "Elite_Scorer (Goals >= D9)",
      conditionB: "High_xG_Signal (xG >= D9)",
      total: 0,
      counts: { tp: 0, fp: 0, fn: 0, tn: 0 },
      pA: 0,
      pB: 0,
      pJoint: 0,
      pUnion: 0,
      pAGivenB: 0,
      pBGivenA: 0,
      isIndependent: true,
      independenceDiff: 0,
    };
  }

  const goalsSorted = rows.map((r) => r.goals).sort((a, b) => a - b);
  const xgSorted = rows.map((r) => r.xg).sort((a, b) => a - b);
  const goalsD9 = Math.max(1, quantile(goalsSorted, 0.9));
  const xgD9 = Math.max(0.5, quantile(xgSorted, 0.9));

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (const r of rows) {
    const isA = r.goals >= goalsD9;
    const isB = r.xg >= xgD9;
    if (isA && isB) tp++;
    else if (!isA && isB) fp++;
    else if (isA && !isB) fn++;
    else tn++;
  }

  const pA = (tp + fn) / n;
  const pB = (tp + fp) / n;
  const pJoint = tp / n;
  const pUnion = pA + pB - pJoint;
  const pAGivenB = tp + fp > 0 ? tp / (tp + fp) : 0;
  const pBGivenA = tp + fn > 0 ? tp / (tp + fn) : 0;
  const independenceDiff = Math.abs(pAGivenB - pA);

  return {
    conditionA: `Elite_Scorer (Goals >= ${round(goalsD9, 1)})`,
    conditionB: `High_xG_Signal (xG >= ${round(xgD9, 1)})`,
    total: n,
    counts: { tp, fp, fn, tn },
    pA: round(pA, 4),
    pB: round(pB, 4),
    pJoint: round(pJoint, 4),
    pUnion: round(pUnion, 4),
    pAGivenB: round(pAGivenB, 4),
    pBGivenA: round(pBGivenA, 4),
    isIndependent: independenceDiff < 0.01,
    independenceDiff: round(independenceDiff, 4),
  };
}

export function computeDynamicBayes(
  prevalence: number,
  sensitivity: number,
  specificity: number
): DynamicBayesResult {
  const prev = Math.max(0.0001, Math.min(0.9999, prevalence));
  const sens = Math.max(0, Math.min(1, sensitivity));
  const spec = Math.max(0, Math.min(1, specificity));
  const fpr = 1 - spec;

  const truePos = prev * sens;
  const falsePos = (1 - prev) * fpr;
  const ppv = truePos + falsePos > 0 ? truePos / (truePos + falsePos) : 0;

  const trueNeg = (1 - prev) * spec;
  const falseNeg = prev * (1 - sens);
  const npv = trueNeg + falseNeg > 0 ? trueNeg / (trueNeg + falseNeg) : 0;

  const priorOdds = prev / (1 - prev);
  const posteriorOdds = ppv < 1 ? ppv / (1 - ppv) : 9999;

  let baseRateWarning =
    "Prevalensi (base rate) cukup seimbang sehingga sinyal positif relatif informatif.";
  if (prev < 0.15 && ppv < 0.5) {
    baseRateWarning = `Base-Rate Neglect Alert: Meskipun sensitivitas ${(sens * 100).toFixed(1)}% & spesifisitas ${(spec * 100).toFixed(1)}%, prevalensi rendah (${(prev * 100).toFixed(1)}%) membuat PPV hanya ${(ppv * 100).toFixed(1)}% (mayoritas sinyal positif adalah False Positive).`;
  } else if (ppv >= 0.75) {
    baseRateWarning = `Posterior kuat: Dengan base rate ${(prev * 100).toFixed(1)}%, peluang talenta elit sejati (PPV) mencapai ${(ppv * 100).toFixed(1)}%.`;
  }

  return {
    prevalence: round(prev, 4),
    sensitivity: round(sens, 4),
    specificity: round(spec, 4),
    falsePositiveRate: round(fpr, 4),
    ppv: round(ppv, 4),
    npv: round(npv, 4),
    priorOdds: round(priorOdds, 4),
    posteriorOdds: round(posteriorOdds, 4),
    baseRateWarning,
  };
}

/**
 * Fits Poisson(lambdaHat) on individual player `goals` and Binomial(n = max_games, pHat) on `games`.
 * Computes Over-Dispersion ratio (empirical_var / model_var) and PMF overlays.
 */
export function fitDistributions(
  rows: CleanPlayerRow[]
): DistributionFittingResult {
  const n = rows.length;
  const goals = rows.map((r) => Math.max(0, Math.round(r.goals)));
  const games = rows.map((r) => Math.max(1, Math.round(r.games)));
  const maxGames = n > 0 ? Math.max(...games) : 38;

  // Poisson fit on Goals
  const empiricalGoalsMean = n > 0 ? goals.reduce((s, v) => s + v, 0) / n : 0;
  const empiricalGoalsVariance =
    n > 1
      ? goals.reduce((s, v) => s + (v - empiricalGoalsMean) ** 2, 0) / (n - 1)
      : 0;

  const lambdaHat = Math.max(0.01, empiricalGoalsMean);
  const poissonVar = lambdaHat;
  const poissonOverDisp =
    poissonVar > 0 ? empiricalGoalsVariance / poissonVar : 1;

  const maxGoalK = n > 0 ? Math.min(35, Math.max(...goals)) : 20;
  const goalCountMap = new Map<number, number>();
  for (const g of goals) {
    const capped = Math.min(maxGoalK, g);
    goalCountMap.set(capped, (goalCountMap.get(capped) ?? 0) + 1);
  }

  const pmfOverlay: PmfComparisonPoint[] = [];
  for (let k = 0; k <= maxGoalK; k++) {
    const count = goalCountMap.get(k) ?? 0;
    pmfOverlay.push({
      k,
      empiricalCount: count,
      empiricalProb: n > 0 ? round(count / n, 5) : 0,
      poissonProb: round(poissonPMF(k, lambdaHat), 5),
      binomialProb: round(
        binomialPMF(k, maxGames, Math.min(0.99, lambdaHat / maxGames)),
        5
      ),
    });
  }

  // Binomial fit on Games Played
  const empiricalGamesMean = n > 0 ? games.reduce((s, v) => s + v, 0) / n : 0;
  const empiricalGamesVariance =
    n > 1
      ? games.reduce((s, v) => s + (v - empiricalGamesMean) ** 2, 0) / (n - 1)
      : 0;
  const pHat = Math.max(
    0.001,
    Math.min(0.999, empiricalGamesMean / Math.max(1, maxGames))
  );
  const binomialVar = maxGames * pHat * (1 - pHat);
  const binomialOverDisp =
    binomialVar > 0 ? empiricalGamesVariance / binomialVar : 1;

  const gamesCountMap = new Map<number, number>();
  for (const g of games) {
    gamesCountMap.set(g, (gamesCountMap.get(g) ?? 0) + 1);
  }

  const binomialOverlay: PmfComparisonPoint[] = [];
  for (let k = 1; k <= maxGames; k++) {
    const count = gamesCountMap.get(k) ?? 0;
    binomialOverlay.push({
      k,
      empiricalCount: count,
      empiricalProb: n > 0 ? round(count / n, 5) : 0,
      poissonProb: round(poissonPMF(k, Math.max(0.01, empiricalGamesMean)), 5),
      binomialProb: round(binomialPMF(k, maxGames, pHat), 5),
    });
  }

  return {
    poissonMetricName: "Distribusi Gol Pemain Individu (Goals)",
    binomialMetricName: `Distribusi Penampilan Bermain (Games, n = ${maxGames})`,
    sampleSize: n,
    empiricalGoalsMean: round(empiricalGoalsMean, 4),
    empiricalGoalsVariance: round(empiricalGoalsVariance, 4),
    poisson: {
      lambdaHat: round(lambdaHat, 4),
      modelVariance: round(poissonVar, 4),
      overDispersionRatio: round(poissonOverDisp, 4),
      isOverDispersed: poissonOverDisp > 1.25,
    },
    binomial: {
      nTrials: maxGames,
      pHat: round(pHat, 4),
      empiricalMean: round(empiricalGamesMean, 4),
      empiricalVariance: round(empiricalGamesVariance, 4),
      modelVariance: round(binomialVar, 4),
      overDispersionRatio: round(binomialOverDisp, 4),
      isOverDispersed: binomialOverDisp > 1.25,
    },
    pmfOverlay,
    binomialOverlay,
  };
}

export function simulateLLN(
  n = 2000,
  p = 0.4,
  seed = 2025
): LlnSimulationResult {
  const safeN = Math.max(10, Math.min(20000, Math.round(n)));
  const safeP = Math.max(0.01, Math.min(0.99, p));
  const safeSeed = Math.round(seed);

  const rand = mulberry32(safeSeed);
  let successes = 0;
  const points: LlnPoint[] = [];
  const stride = Math.max(1, Math.floor(safeN / 200));

  for (let step = 1; step <= safeN; step++) {
    if (rand() < safeP) successes++;
    if (step === 1 || step === safeN || step % stride === 0) {
      const prop = successes / step;
      const se = Math.sqrt((safeP * (1 - safeP)) / step);
      points.push({
        step,
        runningProportion: round(prop, 5),
        upper1SE: round(Math.min(1, safeP + se), 5),
        lower1SE: round(Math.max(0, safeP - se), 5),
        upper2SE: round(Math.min(1, safeP + 2 * se), 5),
        lower2SE: round(Math.max(0, safeP - 2 * se), 5),
      });
    }
  }

  const finalProportion = successes / safeN;
  const theoreticalSE = Math.sqrt((safeP * (1 - safeP)) / safeN);

  return {
    n: safeN,
    p: round(safeP, 4),
    seed: safeSeed,
    finalProportion: round(finalProportion, 5),
    absoluteError: round(Math.abs(finalProportion - safeP), 5),
    theoreticalSE: round(theoreticalSE, 5),
    points,
  };
}
