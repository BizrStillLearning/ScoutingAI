"use client";

import React, { useMemo, useState } from "react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle } from "lucide-react";
import type {
  BivariateAnalysisResult,
  ScatterPlayerPoint,
} from "@/lib/analytics/types";

interface BivariateTabProps {
  data: BivariateAnalysisResult;
}

function getHeatmapColor(r: number): string {
  const abs = Math.abs(r);
  if (r >= 0) {
    if (abs >= 0.85) return "bg-emerald-500/45 text-emerald-800 border-emerald-500/60";
    if (abs >= 0.6) return "bg-emerald-500/25 text-emerald-800 border-emerald-500/40";
    if (abs >= 0.3) return "bg-blue-500/15 text-slate-800 border-line";
    return "bg-page text-slate-600 border-line";
  } else {
    if (abs >= 0.6) return "bg-rose-500/35 text-rose-800 border-rose-500/50";
    if (abs >= 0.3) return "bg-rose-500/15 text-slate-800 border-line";
    return "bg-page text-slate-600 border-line";
  }
}

export function BivariateTab({ data }: BivariateTabProps) {
  const [scatterMode, setScatterMode] = useState<"xg" | "shots">("xg");

  const activeReg =
    scatterMode === "xg"
      ? data.regressions.xgVsGoals
      : data.regressions.shotsVsGoals;

  // Separate points into Overperformer (goals > xg) vs Undervalued (xg >= goals)
  const { overperformers, undervalued, lineEndpoints } = useMemo(() => {
    const over: ScatterPlayerPoint[] = [];
    const under: ScatterPlayerPoint[] = [];
    for (const pt of activeReg.points) {
      if (pt.goals > pt.xg) over.push(pt);
      else under.push(pt);
    }

    const sortedX = [...activeReg.points].sort((a, b) => a.x - b.x);
    const endpoints =
      sortedX.length >= 2
        ? [sortedX[0], sortedX[sortedX.length - 1]]
        : sortedX;

    return {
      overperformers: over,
      undervalued: under,
      // Recharts stretches the Y axis below 0 for a negative prediction, so start the line where it crosses y = 0.
      lineEndpoints: endpoints.map((pt) =>
        pt.predictedY < 0
          ? { ...pt, x: -activeReg.intercept / activeReg.slope, predictedY: 0 }
          : pt
      ),
    };
  }, [activeReg]);

  const getCell = (x: string, y: string) =>
    data.correlationMatrix.find((c) => c.x === x && c.y === y)?.r ?? 0;

  return (
    <div className="space-y-6">
      {/* Grafik 4: Heatmap Matriks Korelasi Pearson 7x7 */}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Grafik 4 — Heatmap Matriks Korelasi Pearson 7×7 (Pemain Aktif)
            </h2>
            <p className="text-sm text-slate-600">
              Korelasi linear antar 7 variabel utama pemain. Pasangan dengan |r| ≥ 0.60 ditandai sebagai risiko multikolinearitas.
            </p>
          </div>
          <span className="rounded border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 font-mono text-sm text-amber-800 tabular-nums">
            {data.multicollinearityWarnings.length} Pasangan |r| ≥ 0.60
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-center font-mono text-sm tabular-nums">
            <thead>
              <tr>
                <th className="p-2 text-left text-slate-600">Variabel</th>
                {data.fields.map((f) => (
                  <th key={f} className="p-2 text-slate-700">
                    {f}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.fields.map((rowField) => (
                <tr key={rowField}>
                  <td className="p-2 text-left font-semibold text-slate-700">
                    {rowField}
                  </td>
                  {data.fields.map((colField) => {
                    const r = getCell(rowField, colField);
                    const isFlagged = rowField !== colField && Math.abs(r) >= 0.6;
                    return (
                      <td key={colField} className="p-1">
                        <div
                          className={`relative rounded border px-2 py-2 ${getHeatmapColor(
                            r
                          )}`}
                        >
                          {r.toFixed(2)}
                          {isFlagged && (
                            <span
                              title="Risiko Multikolinearitas (|r| >= 0.60)"
                              className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-700 align-top"
                            />
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Grafik 5: Scatter Plot xG vs Goals & Shots vs Goals + Garis Regresi OLS */}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Grafik 5 — Scatter Plot {scatterMode === "xg" ? "xG vs Gol" : "Tembakan vs Gol"} + Garis Regresi OLS
            </h3>
            <p className="mt-0.5 font-mono text-sm text-slate-600 tabular-nums">
              ŷ = {activeReg.slope.toFixed(3)}x {activeReg.intercept >= 0 ? "+" : "-"}{" "}
              {Math.abs(activeReg.intercept).toFixed(3)} | r = {activeReg.r.toFixed(4)} | R² ={" "}
              {activeReg.rSquared.toFixed(4)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-line bg-page p-0.5 font-mono text-sm">
              <button
                aria-pressed={scatterMode === "xg"}
                onClick={() => setScatterMode("xg")}
                className={`rounded px-3 py-1.5 transition-colors ${
                  scatterMode === "xg"
                    ? "bg-blue-500/20 text-blue-800"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                xG vs Gol
              </button>
              <button
                aria-pressed={scatterMode === "shots"}
                onClick={() => setScatterMode("shots")}
                className={`rounded px-3 py-1.5 transition-colors ${
                  scatterMode === "shots"
                    ? "bg-blue-500/20 text-blue-800"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Tembakan vs Gol
              </button>
            </div>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap gap-4 text-sm">
          <span className="inline-flex items-center gap-1.5 text-emerald-800">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-700" />
            Overperformer (Gol &gt; xG): {overperformers.length} pemain
          </span>
          <span className="inline-flex items-center gap-1.5 text-blue-800">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            Undervalued / Standar (xG ≥ Gol): {undervalued.length} pemain
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-800">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-amber-700" />
            Garis Regresi OLS
          </span>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
              <CartesianGrid stroke="#D5DFEE" strokeDasharray="3 3" />
              <XAxis
                dataKey="x"
                type="number"
                domain={[0, "auto"]}
                stroke="#475569"
                fontSize={12}
                name={scatterMode === "xg" ? "xG" : "Shots"}
              />
              <YAxis
                dataKey="y"
                type="number"
                domain={[0, "auto"]}
                stroke="#475569"
                fontSize={12}
                name="Gol"
              />
              <Tooltip
                cursor={{ strokeDasharray: "3 3", stroke: "#64748B" }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const pt = payload[0].payload as ScatterPlayerPoint;
                  return (
                    <div className="rounded-lg border border-line bg-page p-2.5 text-sm shadow-lg">
                      <div className="font-semibold text-slate-900">
                        {pt.player_name}
                      </div>
                      <div className="text-xs text-slate-600">
                        {pt.team_title} · {pt.primary_position} · {pt.minutes} menit
                      </div>
                      <div className="mt-1.5 space-y-0.5 font-mono tabular-nums">
                        <div className="text-slate-900">Gol Aktual: {pt.goals}</div>
                        <div className="text-blue-800">
                          xG: {pt.xg.toFixed(2)} | Shots: {pt.shots}
                        </div>
                        <div
                          className={
                            pt.xg_overperformance >= 0
                              ? "text-emerald-800"
                              : "text-rose-800"
                          }
                        >
                          Efisiensi (Gol - xG):{" "}
                          {pt.xg_overperformance >= 0 ? "+" : ""}
                          {pt.xg_overperformance.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
              <Scatter
                name="Overperformer (Gol > xG)"
                data={overperformers}
                fill="#047857"
                fillOpacity={0.8}
              />
              <Scatter
                name="Undervalued (xG >= Gol)"
                data={undervalued}
                fill="#2563EB"
                fillOpacity={0.65}
              />
              <Line
                data={lineEndpoints}
                type="linear"
                dataKey="predictedY"
                stroke="#B45309"
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
                activeDot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Multicollinearity Diagnostics */}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-800" />
          <h3 className="text-sm font-semibold text-slate-900">
            Diagnostik Risiko Multikolinearitas (|r| ≥ 0.60)
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {data.multicollinearityWarnings.map((w) => (
            <div
              key={`${w.varA}-${w.varB}`}
              className="rounded-lg border border-line bg-page p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-semibold text-slate-900">
                  {w.varA} ↔ {w.varB}
                </span>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-xs ${
                    w.absR >= 0.85
                      ? "border border-rose-500/30 bg-rose-500/15 text-rose-800"
                      : "border border-amber-500/30 bg-amber-500/15 text-amber-800"
                  }`}
                >
                  r = {w.r.toFixed(3)}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {w.recommendation}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
