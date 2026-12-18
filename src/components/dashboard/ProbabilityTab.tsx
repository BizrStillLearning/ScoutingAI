"use client";

import React, { useMemo } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, Calculator, Shuffle } from "lucide-react";
import {
  computeDynamicBayes,
  simulateLLN,
} from "@/lib/analytics/probability";
import type {
  BayesContingencyResult,
  DistributionFittingResult,
} from "@/lib/analytics/types";

export const DEFAULT_PROBABILITY_PARAMS = {
  nTrials: 2000,
  pProb: 0.4,
  seed: 2025,
  prevalence: 0.1,
  sensitivity: 0.85,
  specificity: 0.85,
};

export type ProbabilityParams = typeof DEFAULT_PROBABILITY_PARAMS;

interface ProbabilityTabProps {
  distributions: DistributionFittingResult;
  contingency: BayesContingencyResult;
  params: ProbabilityParams;
  onParamsChange: (params: ProbabilityParams) => void;
}

export function ProbabilityTab({
  distributions,
  contingency,
  params,
  onParamsChange,
}: ProbabilityTabProps) {
  const { nTrials, pProb, seed, prevalence, sensitivity, specificity } = params;
  const setParam = (change: Partial<ProbabilityParams>) =>
    onParamsChange({ ...params, ...change });

  const llnData = useMemo(
    () => simulateLLN(nTrials, pProb, seed),
    [nTrials, pProb, seed]
  );
  const bayesCalc = computeDynamicBayes(prevalence, sensitivity, specificity);

  // Prepare LLN points with shaded ±1 SE band array [lower1SE, upper1SE]
  const llnChartPoints = llnData.points.map((pt) => ({
    ...pt,
    seBand: [pt.lower1SE, pt.upper1SE] as [number, number],
  }));

  return (
    <div className="space-y-6">
      {/* Grafik 6: Overlay PMF Empiris vs Fitted Poisson (goals) & Binomial */}
      <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Grafik 6 — Overlay PMF Empiris vs Fitted Poisson(λ̂) pada Gol Pemain ({distributions.sampleSize} Pemain)
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
              Empiris Mean = {distributions.empiricalGoalsMean.toFixed(3)} | Empiris Var ={" "}
              {distributions.empiricalGoalsVariance.toFixed(3)} | Poisson λ̂ ={" "}
              {distributions.poisson.lambdaHat.toFixed(3)} | Binomial Games (n={distributions.binomial.nTrials}, p̂={distributions.binomial.pHat.toFixed(3)})
            </p>
          </div>
          <span
            className={`rounded border px-2.5 py-1 font-mono text-xs tabular-nums ${
              distributions.poisson.isOverDispersed
                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
            }`}
          >
            Over-Dispersion Gol (Var/λ̂): {distributions.poisson.overDispersionRatio.toFixed(2)}x
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={distributions.pmfOverlay}
              margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
            >
              <CartesianGrid
                stroke="#1F2A3C"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis dataKey="k" stroke="#94A3B8" fontSize={11} />
              <YAxis stroke="#94A3B8" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0B0F17",
                  borderColor: "#1F2A3C",
                  borderRadius: "6px",
                  fontSize: "12px",
                }}
                formatter={(value, name) => [
                  typeof value === "number" ? value.toFixed(4) : String(value ?? ""),
                  String(name ?? ""),
                ]}
              />
              <Bar
                dataKey="empiricalProb"
                name="Proporsi Empiris"
                fill="#06B6D4"
                fillOpacity={0.5}
                radius={[3, 3, 0, 0]}
              />
              <Line
                type="monotone"
                dataKey="poissonProb"
                name="PMF Poisson(λ̂)"
                stroke="#10B981"
                strokeWidth={2}
                dot={{ r: 3, fill: "#10B981" }}
              />
              <Line
                type="monotone"
                dataKey="binomialProb"
                name="PMF Binomial"
                stroke="#F59E0B"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* PMF Verification Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[#1F2A3C] text-slate-400">
                <th className="px-2 py-1.5">Gol (k)</th>
                <th className="px-2 py-1.5 text-right">Jumlah Pemain</th>
                <th className="px-2 py-1.5 text-right">Empiris P(X=k)</th>
                <th className="px-2 py-1.5 text-right text-emerald-400">Poisson PMF</th>
                <th className="px-2 py-1.5 text-right text-amber-400">Selisih |Emp - Pois|</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2A3C]">
              {distributions.pmfOverlay
                .filter((row) => row.empiricalCount > 0)
                .map((row) => (
                <tr key={row.k} className="hover:bg-[#1A2333]">
                  <td className="px-2 py-1.5 text-white">{row.k}</td>
                  <td className="px-2 py-1.5 text-right text-slate-300">
                    {row.empiricalCount}
                  </td>
                  <td className="px-2 py-1.5 text-right text-cyan-300">
                    {row.empiricalProb.toFixed(4)}
                  </td>
                  <td className="px-2 py-1.5 text-right text-emerald-300">
                    {row.poissonProb.toFixed(4)}
                  </td>
                  <td className="px-2 py-1.5 text-right text-slate-400">
                    {Math.abs(row.empiricalProb - row.poissonProb).toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Grafik 7: Kurva Konvergensi Monte Carlo LLN (Line + Shaded Area ±1 SE) */}
      <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shuffle className="h-4 w-4 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Grafik 7 — Kurva Konvergensi Monte Carlo Hukum Bilangan Besar (LLN)
              </h3>
              <p className="font-mono text-xs text-slate-400 tabular-nums">
                Proporsi Akhir: {llnData.finalProportion.toFixed(4)} | Target p: {llnData.p.toFixed(2)} | Galat: {llnData.absoluteError.toFixed(4)} | ±1 SE: {llnData.theoreticalSE.toFixed(4)}
              </p>
            </div>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-4 rounded-md border border-[#1F2A3C] bg-[#0B0F17] p-3 md:grid-cols-3">
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Jumlah Percobaan (N)</span>
              <span className="font-mono text-white tabular-nums">{nTrials}</span>
            </div>
            <input
              type="range"
              min={100}
              max={5000}
              step={100}
              value={nTrials}
              aria-label="Jumlah Percobaan (N)"
              onChange={(e) => setParam({ nTrials: Number(e.target.value) })}
              className="mt-2 w-full accent-cyan-400"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Probabilitas Sejati (p)</span>
              <span className="font-mono text-white tabular-nums">{pProb.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.95}
              step={0.05}
              value={pProb}
              aria-label="Probabilitas Sejati (p)"
              onChange={(e) => setParam({ pProb: Number(e.target.value) })}
              className="mt-2 w-full accent-emerald-400"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Seed Mulberry32</span>
              <span className="font-mono text-white tabular-nums">{seed}</span>
            </div>
            <input
              type="number"
              value={seed}
              aria-label="Seed Mulberry32"
              onChange={(e) => setParam({ seed: Number(e.target.value) || 2025 })}
              className="mt-1.5 w-full rounded border border-[#1F2A3C] bg-[#131A26] px-2.5 py-1 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={llnChartPoints}
              margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
            >
              <CartesianGrid stroke="#1F2A3C" strokeDasharray="3 3" />
              <XAxis dataKey="step" stroke="#94A3B8" fontSize={11} />
              <YAxis domain={[0, 1]} stroke="#94A3B8" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0B0F17",
                  borderColor: "#1F2A3C",
                  borderRadius: "6px",
                  fontSize: "12px",
                }}
                formatter={(value, name) => {
                  if (Array.isArray(value)) {
                    return [
                      `[${Number(value[0]).toFixed(4)}, ${Number(value[1]).toFixed(4)}]`,
                      "Pita ±1 SE",
                    ];
                  }
                  return [
                    typeof value === "number" ? value.toFixed(4) : String(value ?? ""),
                    String(name ?? ""),
                  ];
                }}
              />
              <ReferenceLine y={llnData.p} stroke="#10B981" strokeDasharray="4 4" />
              <Area
                type="monotone"
                dataKey="seBand"
                name="Pita ±1 SE"
                fill="#F59E0B"
                fillOpacity={0.14}
                stroke="#F59E0B"
                strokeOpacity={0.45}
                strokeWidth={1}
              />
              <Line
                type="monotone"
                dataKey="runningProportion"
                name="Running Proportion"
                stroke="#06B6D4"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bayes Contingency (Player Data) + Dynamic Bayes Calculator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4 lg:col-span-5">
          <h3 className="text-sm font-semibold text-white">
            Tabel Kontingensi 2×2 Data Pemain
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            A: {contingency.conditionA} | B: {contingency.conditionB}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
            <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-3">
              <div className="text-slate-400">TP (A=1, B=1)</div>
              <div className="mt-1 text-lg font-bold text-emerald-300">
                {contingency.counts.tp}
              </div>
            </div>
            <div className="rounded border border-amber-500/30 bg-amber-500/10 p-3">
              <div className="text-slate-400">FP (A=0, B=1)</div>
              <div className="mt-1 text-lg font-bold text-amber-300">
                {contingency.counts.fp}
              </div>
            </div>
            <div className="rounded border border-rose-500/30 bg-rose-500/10 p-3">
              <div className="text-slate-400">FN (A=1, B=0)</div>
              <div className="mt-1 text-lg font-bold text-rose-300">
                {contingency.counts.fn}
              </div>
            </div>
            <div className="rounded border border-[#1F2A3C] bg-[#0B0F17] p-3">
              <div className="text-slate-400">TN (A=0, B=0)</div>
              <div className="mt-1 text-lg font-bold text-slate-200">
                {contingency.counts.tn}
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-1.5 font-mono text-xs tabular-nums text-slate-300">
            <div className="flex justify-between">
              <span>Joint P(A ∩ B):</span>
              <span className="text-white">{contingency.pJoint.toFixed(4)}</span>
            </div>
            <div className="flex justify-between">
              <span>Union P(A ∪ B):</span>
              <span className="text-white">{contingency.pUnion.toFixed(4)}</span>
            </div>
            <div className="flex justify-between">
              <span>Posterior PPV P(A | B):</span>
              <span className="font-semibold text-cyan-400">
                {contingency.pAGivenB.toFixed(4)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Uji Independensi |P(A|B) - P(A)|:</span>
              <span className="text-emerald-400">
                {contingency.independenceDiff.toFixed(4)} ({contingency.isIndependent ? "Independen" : "Dependen"})
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4 lg:col-span-7">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">
              Kalkulator Teorema Bayes & Efek Base-Rate Neglect
            </h3>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Prevalensi P(A)</span>
                <span className="font-mono text-white tabular-nums">
                  {(prevalence * 100).toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={0.01}
                max={0.9}
                step={0.01}
                value={prevalence}
                aria-label="Prevalensi P(A)"
                onChange={(e) => setParam({ prevalence: Number(e.target.value) })}
                className="mt-2 w-full accent-cyan-400"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Sensitivitas P(B|A)</span>
                <span className="font-mono text-white tabular-nums">
                  {(sensitivity * 100).toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.99}
                step={0.01}
                value={sensitivity}
                aria-label="Sensitivitas P(B|A)"
                onChange={(e) => setParam({ sensitivity: Number(e.target.value) })}
                className="mt-2 w-full accent-emerald-400"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-400">Spesifisitas P(¬B|¬A)</span>
                <span className="font-mono text-white tabular-nums">
                  {(specificity * 100).toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.99}
                step={0.01}
                value={specificity}
                aria-label="Spesifisitas P(¬B|¬A)"
                onChange={(e) => setParam({ specificity: Number(e.target.value) })}
                className="mt-2 w-full accent-amber-400"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 font-mono tabular-nums sm:grid-cols-4">
            <div className="rounded border border-cyan-500/30 bg-cyan-500/10 p-3">
              <div className="text-[11px] text-slate-400">Posterior PPV</div>
              <div className="mt-1 text-xl font-bold text-cyan-300">
                {(bayesCalc.ppv * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded border border-[#1F2A3C] bg-[#0B0F17] p-3">
              <div className="text-[11px] text-slate-400">NPV</div>
              <div className="mt-1 text-xl font-bold text-emerald-400">
                {(bayesCalc.npv * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded border border-[#1F2A3C] bg-[#0B0F17] p-3">
              <div className="text-[11px] text-slate-400">False Pos Rate</div>
              <div className="mt-1 text-xl font-bold text-rose-400">
                {(bayesCalc.falsePositiveRate * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded border border-[#1F2A3C] bg-[#0B0F17] p-3">
              <div className="text-[11px] text-slate-400">Posterior Odds</div>
              <div className="mt-1 text-xl font-bold text-white">
                {bayesCalc.posteriorOdds.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>{bayesCalc.baseRateWarning}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
