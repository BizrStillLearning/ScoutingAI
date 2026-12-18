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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Lab Univariat, Desil D9 & Deteksi Outlier Pagar Tukey ({rows.length} Pemain)
          </h2>
          <p className="text-sm text-slate-600">
            Pilih variabel statistik pemain untuk meninjau outlier Pagar Tukey dan statistik deskriptif.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {variables.map((v) => (
            <button
              key={v.field}
              aria-pressed={v.field === active.field}
              onClick={() => setSelectedField(v.field)}
              className={`rounded-lg px-3 py-1.5 font-mono text-sm font-medium transition-colors ${
                v.field === active.field
                  ? "border border-blue-500/40 bg-blue-500/20 text-blue-800"
                  : "border border-line bg-page text-slate-600 hover:text-slate-900"
              }`}
            >
              {v.field}
            </button>
          ))}
        </div>
      </div>

      {/* Descriptive Stats Table */}
      <div className="rounded-2xl border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Tabel Statistik Deskriptif 7 Variabel Pemain (Koreksi Bessel n - 1)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-page/60 text-slate-600">
                <th className="px-3 py-2.5">Variabel</th>
                <th className="px-3 py-2.5 text-right">Mean</th>
                <th className="px-3 py-2.5 text-right">Median</th>
                <th className="px-3 py-2.5 text-right">Modus</th>
                <th className="px-3 py-2.5 text-right">Var (n-1)</th>
                <th className="px-3 py-2.5 text-right">SD</th>
                <th className="px-3 py-2.5 text-right">Q1</th>
                <th className="px-3 py-2.5 text-right">Q3</th>
                <th className="px-3 py-2.5 text-right">IQR</th>
                <th className="px-3 py-2.5 text-right text-amber-800">D9 (P90)</th>
                <th className="px-3 py-2.5 text-right">Skewness</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {variables.map((v) => (
                <tr
                  key={v.field}
                  onClick={() => setSelectedField(v.field)}
                  className={`cursor-pointer transition-colors hover:bg-slate-100 ${
                    v.field === active.field ? "bg-blue-500/5" : ""
                  }`}
                >
                  <td className="px-3 py-2.5 font-medium text-slate-900">
                    <span className="font-mono text-blue-800">{v.field}</span>{" "}
                    <span className="text-slate-600">— {v.label}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {v.mean.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                    {v.median.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">
                    {v.mode.length > 0 ? v.mode.slice(0, 2).join(", ") : "-"}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {v.sampleVariance.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-800">
                    {v.stdDev.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {v.q1.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {v.q3.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {v.iqr.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-amber-800">
                    {v.d9.toFixed(2)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                      Math.abs(v.skewness) > 1 ? "text-amber-800" : "text-emerald-800"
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
        <div className="rounded-2xl border border-line bg-surface p-4 lg:col-span-7">
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Grafik 2 — Histogram Distribusi Gol Pemain + Pagar Atas Tukey
            </h3>
            <p className="font-mono text-sm text-slate-600 tabular-nums">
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
                  stroke="#D5DFEE"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis dataKey="goal" stroke="#475569" fontSize={12} />
                <YAxis stroke="#475569" fontSize={12} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: "#E2E8F0" }}
                  content={({ active: isActive, payload }) => {
                    if (!isActive || !payload || payload.length === 0)
                      return null;
                    const d = payload[0]
                      .payload as (typeof goalsHistogramData)[number];
                    return (
                      <div className="max-w-xs rounded-lg border border-line bg-page p-2.5 text-sm shadow-lg">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono font-bold text-slate-900">
                            {d.goal} Gol
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-xs ${
                              d.isOutlier
                                ? "bg-rose-500/20 text-rose-800"
                                : "bg-blue-500/20 text-blue-800"
                            }`}
                          >
                            {d.isOutlier ? "Outlier (Keep)" : "Di dalam pagar"}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-slate-700 tabular-nums">
                          Jumlah pemain: {d.count}
                        </div>
                        {d.samplePlayers.length > 0 && (
                          <div className="mt-1.5 border-t border-line pt-1 text-xs text-slate-600">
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
                      fill={entry.isOutlier ? "#BE123C" : "#2563EB"}
                    />
                  ))}
                </Bar>
                {tukeyRefLabel && (
                  <ReferenceLine
                    x={tukeyRefLabel}
                    stroke="#B45309"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    label={{
                      value: `Pagar Tukey (${goalsStats.tukeyUpperFence.toFixed(1)})`,
                      fill: "#B45309",
                      fontSize: 12,
                      position: "top",
                    }}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Outlier List with explicit Keep decision */}
        <div className="rounded-2xl border border-line bg-surface p-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Outlier Pagar Tukey ({active.field}) — {active.outliers.length} Pemain
            </h3>
            <span className="rounded border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-xs text-emerald-800">
              Pertahankan (Keep)
            </span>
          </div>
          <p className="mt-0.5 font-mono text-sm text-slate-600 tabular-nums">
            Pagar Atas: {active.tukeyUpperFence.toFixed(2)} | D9 (Persentil 90): {active.d9.toFixed(2)}
          </p>

          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
            {active.outliers.length === 0 ? (
              <div className="rounded border border-line bg-page p-3 text-sm text-slate-600">
                Tidak ada outlier Tukey pada variabel{" "}
                <span className="font-mono text-slate-900">{active.field}</span>.
              </div>
            ) : (
              active.outliers.slice(0, 15).map((out) => (
                <div
                  key={out.understat_id}
                  className="rounded border border-rose-500/30 bg-rose-500/5 p-2.5 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {out.player_name}{" "}
                      <span className="font-normal text-slate-600">
                        ({out.team_title} · {out.primary_position})
                      </span>
                    </span>
                    <span className="font-mono font-bold text-rose-800 tabular-nums">
                      {out.value}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-emerald-800">
                    Keputusan: {out.decision} — Sinyal performa elit nyata.
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Grafik 3: Audit Visualisasi Jujur (Top 5 Pencetak Gol La Liga) */}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-blue-800" />
            <h3 className="text-sm font-semibold text-slate-900">
              Grafik 3 — Audit Visualisasi Jujur: Top 5 Pencetak Gol La Liga (Terpotong vs Mulai 0)
            </h3>
          </div>
          <span className="font-mono text-sm text-slate-600">
            Selisih Persepsi Visual
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Left: Misleading Truncated Y-Axis */}
          <div className="rounded-lg border border-rose-500/30 bg-page p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-rose-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                MENYESATKAN — Sumbu Y Terpotong
              </span>
              <span className="font-mono text-xs text-slate-600">
                domain=[{truncatedMin}, auto]
              </span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={top5Scorers}>
                  <CartesianGrid
                    stroke="#D5DFEE"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis dataKey="player" stroke="#475569" fontSize={12} interval={0} angle={-30} textAnchor="end" height={70} />
                  <YAxis
                    domain={[truncatedMin, "auto"]}
                    stroke="#BE123C"
                    fontSize={12}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#D5DFEE",
                      fontSize: "12px",
                    }}
                    formatter={(val) => [`${val ?? 0} gol`, "Gol"]}
                  />
                  <Bar dataKey="goals" fill="#BE123C" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Pemotongan sumbu Y mulai dari {truncatedMin} membuat pencetak gol peringkat ke-5 terlihat seolah hanya mencetak sebagian kecil gol dibanding peringkat ke-1 (distorsi rasio batang).
            </p>
          </div>

          {/* Right: Honest Zero-Baseline Y-Axis */}
          <div className="rounded-lg border border-emerald-500/30 bg-page p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                JUJUR — Sumbu Y Mulai dari 0
              </span>
              <span className="font-mono text-xs text-slate-600">
                domain=[0, auto]
              </span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={top5Scorers}>
                  <CartesianGrid
                    stroke="#D5DFEE"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis dataKey="player" stroke="#475569" fontSize={12} interval={0} angle={-30} textAnchor="end" height={70} />
                  <YAxis domain={[0, "auto"]} stroke="#047857" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#D5DFEE",
                      fontSize: "12px",
                    }}
                    formatter={(val) => [`${val ?? 0} gol`, "Gol"]}
                  />
                  <Bar dataKey="goals" fill="#047857" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Dengan baseline 0, perbandingan tinggi batang proporsional secara matematis terhadap jumlah gol aktual masing-masing pemain.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
