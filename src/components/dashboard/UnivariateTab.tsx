"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, CheckCircle2, Eye } from "lucide-react";
import type {
  CleanPlayerRow,
  NumericPlayerField,
  UnivariateVariableStats,
} from "@/lib/analytics/types";

interface UnivariateTabProps {
  variables: UnivariateVariableStats[];
  rows: CleanPlayerRow[];
}

export function UnivariateTab({ variables, rows }: UnivariateTabProps) {
  const [selectedField, setSelectedField] =
    useState<NumericPlayerField>("goals");

  const active = useMemo(
    () => variables.find((v) => v.field === selectedField) ?? variables[0],
    [variables, selectedField]
  );

  // Grafik 2: Histogram Distribusi Gol Pemain (0, 1, 2, ...) + Pagar Atas Tukey
  const goalsStats = useMemo(
    () => variables.find((v) => v.field === "goals") ?? variables[0],
    [variables]
  );

  const goalsHistogramData = useMemo(() => {
    if (!goalsStats) return [];
    const maxGoal = Math.max(
      10,
      ...goalsStats.values.map((v) => Math.round(v.value))
    );
    const bins: {
      goal: string;
      goalNum: number;
      count: number;
      isOutlier: boolean;
      samplePlayers: string[];
    }[] = [];

    for (let g = 0; g <= maxGoal; g++) {
      const playersInBin = goalsStats.values.filter(
        (v) => Math.round(v.value) === g
      );
      if (playersInBin.length === 0 && g > 12) continue;
      bins.push({
        goal: String(g),
        goalNum: g,
        count: playersInBin.length,
        isOutlier: g > goalsStats.tukeyUpperFence,
        samplePlayers: playersInBin
          .slice(0, 5)
          .map((p) => `${p.player_name} (${p.team_title})`),
      });
    }
    return bins;
  }, [goalsStats]);

  // Find the first bin label >= tukeyUpperFence for vertical ReferenceLine
  const tukeyRefLabel = useMemo(() => {
    if (!goalsStats || goalsHistogramData.length === 0) return undefined;
    const found = goalsHistogramData.find(
      (b) => b.goalNum > goalsStats.tukeyUpperFence
    );
    return found?.goal;
  }, [goalsStats, goalsHistogramData]);

  // Grafik 3: Audit Visualisasi Jujur — Top 5 Pencetak Gol La Liga
  const top5Scorers = useMemo(() => {
    return [...rows]
      .sort((a, b) => b.goals - a.goals || b.xg - a.xg)
      .slice(0, 5)
      .map((r) => ({
        player:
          r.player_name.length > 14
            ? r.player_name.slice(0, 13) + "…"
            : r.player_name,
        fullName: r.player_name,
        team: r.team_title,
        goals: r.goals,
      }));
  }, [rows]);

  const truncatedMin = useMemo(() => {
    if (top5Scorers.length === 0) return 0;
    const minG = Math.min(...top5Scorers.map((p) => p.goals));
    return Math.max(0, minG - 2);
  }, [top5Scorers]);

  if (!active || !goalsStats) return null;

  return (
    <div className="space-y-6">
      {/* Field Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Lab Univariat, Desil D9 & Deteksi Outlier Pagar Tukey ({rows.length} Pemain)
          </h2>
          <p className="text-xs text-slate-400">
            Pilih variabel statistik pemain untuk meninjau outlier Pagar Tukey dan statistik deskriptif.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {variables.map((v) => (
            <button
              key={v.field}
              onClick={() => setSelectedField(v.field)}
              className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                v.field === active.field
                  ? "border border-cyan-500/40 bg-cyan-500/20 text-cyan-300"
                  : "border border-[#1F2A3C] bg-[#0B0F17] text-slate-400 hover:text-white"
              }`}
            >
              {v.field}
            </button>
          ))}
        </div>
      </div>

      {/* Descriptive Stats Table */}
      <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26]">
        <div className="border-b border-[#1F2A3C] px-4 py-3">
          <h3 className="text-sm font-semibold text-white">
            Tabel Statistik Deskriptif 7 Variabel Pemain (Koreksi Bessel n - 1)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#1F2A3C] bg-[#0B0F17]/60 text-slate-400">
                <th className="px-3 py-2.5">Variabel</th>
                <th className="px-3 py-2.5 text-right">Mean</th>
                <th className="px-3 py-2.5 text-right">Median</th>
                <th className="px-3 py-2.5 text-right">Modus</th>
                <th className="px-3 py-2.5 text-right">Var (n-1)</th>
                <th className="px-3 py-2.5 text-right">SD</th>
                <th className="px-3 py-2.5 text-right">Q1</th>
                <th className="px-3 py-2.5 text-right">Q3</th>
                <th className="px-3 py-2.5 text-right">IQR</th>
                <th className="px-3 py-2.5 text-right text-amber-400">D9 (P90)</th>
                <th className="px-3 py-2.5 text-right">Skewness</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2A3C]">
              {variables.map((v) => (
                <tr
                  key={v.field}
                  onClick={() => setSelectedField(v.field)}
                  className={`cursor-pointer transition-colors hover:bg-[#1A2333] ${
                    v.field === active.field ? "bg-cyan-500/5" : ""
                  }`}
                >
                  <td className="px-3 py-2.5 font-medium text-white">
                    <span className="font-mono text-cyan-400">{v.field}</span>{" "}
                    <span className="text-slate-400">— {v.label}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-white">
                    {v.mean.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                    {v.median.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-400">
                    {v.mode.length > 0 ? v.mode.slice(0, 2).join(", ") : "-"}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                    {v.sampleVariance.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                    {v.stdDev.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                    {v.q1.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                    {v.q3.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                    {v.iqr.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-amber-400">
                    {v.d9.toFixed(2)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                      Math.abs(v.skewness) > 1 ? "text-amber-400" : "text-emerald-400"
                    }`}
                  >
                    {v.skewness.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Grafik 2: Histogram Distribusi Gol Pemain + Pagar Atas Tukey */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4 lg:col-span-7">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-white">
              Grafik 2 — Histogram Distribusi Gol Pemain + Pagar Atas Tukey
            </h3>
            <p className="font-mono text-xs text-slate-400 tabular-nums">
              Q1={goalsStats.q1.toFixed(1)}, Q3={goalsStats.q3.toFixed(1)}, IQR={goalsStats.iqr.toFixed(1)} | Pagar Atas Tukey (Q3 + 1.5×IQR) = {goalsStats.tukeyUpperFence.toFixed(2)} gol
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={goalsHistogramData}
                margin={{ top: 18, right: 16, left: 0, bottom: 5 }}
              >
                <CartesianGrid
                  stroke="#1F2A3C"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis dataKey="goal" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: "#1A2333" }}
                  content={({ active: isActive, payload }) => {
                    if (!isActive || !payload || payload.length === 0)
                      return null;
                    const d = payload[0]
                      .payload as (typeof goalsHistogramData)[number];
                    return (
                      <div className="max-w-xs rounded-md border border-[#1F2A3C] bg-[#0B0F17] p-2.5 text-xs shadow-lg">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono font-bold text-white">
                            {d.goal} Gol
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                              d.isOutlier
                                ? "bg-rose-500/20 text-rose-300"
                                : "bg-cyan-500/20 text-cyan-300"
                            }`}
                          >
                            {d.isOutlier ? "Outlier (Keep)" : "Distribusi Normal"}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-slate-300 tabular-nums">
                          Jumlah pemain: {d.count}
                        </div>
                        {d.samplePlayers.length > 0 && (
                          <div className="mt-1.5 border-t border-[#1F2A3C] pt-1 text-[11px] text-slate-400">
                            Contoh: {d.samplePlayers.join(", ")}
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                  {goalsHistogramData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.isOutlier ? "#F43F5E" : "#06B6D4"}
                    />
                  ))}
                </Bar>
                {tukeyRefLabel && (
                  <ReferenceLine
                    x={tukeyRefLabel}
                    stroke="#F59E0B"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    label={{
                      value: `Pagar Tukey (${goalsStats.tukeyUpperFence.toFixed(1)})`,
                      fill: "#F59E0B",
                      fontSize: 10,
                      position: "top",
                    }}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Outlier List with explicit Keep decision */}
        <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              Outlier Pagar Tukey ({active.field}) — {active.outliers.length} Pemain
            </h3>
            <span className="rounded border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
              Pertahankan (Keep)
            </span>
          </div>
          <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
            Pagar Atas: {active.tukeyUpperFence.toFixed(2)} | D9 (Persentil 90): {active.d9.toFixed(2)}
          </p>

          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
            {active.outliers.length === 0 ? (
              <div className="rounded border border-[#1F2A3C] bg-[#0B0F17] p-3 text-xs text-slate-400">
                Tidak ada outlier Tukey pada variabel{" "}
                <span className="font-mono text-white">{active.field}</span>.
              </div>
            ) : (
              active.outliers.slice(0, 15).map((out) => (
                <div
                  key={out.understat_id}
                  className="rounded border border-rose-500/30 bg-rose-500/5 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      {out.player_name}{" "}
                      <span className="font-normal text-slate-400">
                        ({out.team_title} · {out.primary_position})
                      </span>
                    </span>
                    <span className="font-mono font-bold text-rose-300 tabular-nums">
                      {out.value}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-400">
                    Keputusan: {out.decision} — Sinyal performa elit nyata.
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Grafik 3: Audit Visualisasi Jujur (Top 5 Pencetak Gol La Liga) */}
      <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">
              Grafik 3 — Audit Visualisasi Jujur: Top 5 Pencetak Gol La Liga (Terpotong vs Mulai 0)
            </h3>
          </div>
          <span className="font-mono text-xs text-slate-400">
            Selisih Persepsi Visual
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Left: Misleading Truncated Y-Axis */}
          <div className="rounded-md border border-rose-500/30 bg-[#0B0F17] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                MENYESATKAN — Sumbu Y Terpotong
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                domain=[{truncatedMin}, auto]
              </span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={top5Scorers}>
                  <CartesianGrid
                    stroke="#1F2A3C"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis dataKey="player" stroke="#94A3B8" fontSize={10} />
                  <YAxis
                    domain={[truncatedMin, "auto"]}
                    stroke="#F43F5E"
                    fontSize={10}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#131A26",
                      borderColor: "#1F2A3C",
                      fontSize: "12px",
                    }}
                    formatter={(val) => [`${val ?? 0} gol`, "Gol"]}
                  />
                  <Bar dataKey="goals" fill="#F43F5E" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Pemotongan sumbu Y mulai dari {truncatedMin} membuat pencetak gol peringkat ke-5 terlihat seolah hanya mencetak sebagian kecil gol dibanding peringkat ke-1 (distorsi rasio batang).
            </p>
          </div>

          {/* Right: Honest Zero-Baseline Y-Axis */}
          <div className="rounded-md border border-emerald-500/30 bg-[#0B0F17] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                JUJUR — Sumbu Y Mulai dari 0
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                domain=[0, auto]
              </span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={top5Scorers}>
                  <CartesianGrid
                    stroke="#1F2A3C"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis dataKey="player" stroke="#94A3B8" fontSize={10} />
                  <YAxis domain={[0, "auto"]} stroke="#10B981" fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#131A26",
                      borderColor: "#1F2A3C",
                      fontSize: "12px",
                    }}
                    formatter={(val) => [`${val ?? 0} gol`, "Gol"]}
                  />
                  <Bar dataKey="goals" fill="#10B981" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Dengan baseline 0, perbandingan tinggi batang proporsional secara matematis terhadap jumlah gol aktual masing-masing pemain.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
