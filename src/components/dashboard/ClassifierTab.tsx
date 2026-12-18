"use client";

import React, { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, CheckCircle2, Play, ShieldAlert, Sparkles } from "lucide-react";
import type { GaussianNBMetrics } from "@/lib/analytics/types";

interface ClassifierTabProps {
  metrics: GaussianNBMetrics;
}

interface ClassifyApiResponse {
  http_status?: number;
  player_name?: string;
  prediction?: string;
  probabilities?: { p_elite: number; p_standard: number };
  scout_score_pct?: number;
  recommendation?: string;
  error?: string;
}

export function ClassifierTab({ metrics }: ClassifierTabProps) {
  const [playerName, setPlayerName] = useState("Kandidat Penyerang La Liga");
  const [minutes, setMinutes] = useState("1200");
  const [xg, setXg] = useState("8.5");
  const [shots, setShots] = useState("42");
  const [keyPasses, setKeyPasses] = useState("22");
  const [assists, setAssists] = useState("5");

  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [responseJson, setResponseJson] = useState<string>("");
  const [parsedResult, setParsedResult] = useState<ClassifyApiResponse | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submitPayload(payload: Record<string, unknown>) {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setHttpStatus(res.status);
      const data = (await res.json()) as ClassifyApiResponse;
      setParsedResult(data);
      setResponseJson(JSON.stringify(data, null, 2));
    } catch (err) {
      setHttpStatus(500);
      setParsedResult(null);
      setResponseJson(
        JSON.stringify(
          { error: err instanceof Error ? err.message : "Network error" },
          null,
          2
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleValidPreset() {
    setPlayerName("Pemain Elit Valid (Preset 200)");
    setMinutes("1200");
    setXg("8.5");
    setShots("42");
    setKeyPasses("22");
    setAssists("5");
    submitPayload({
      player_name: "Pemain Elit Valid (Preset 200)",
      minutes: 1200,
      xg: 8.5,
      shots: 42,
      key_passes: 22,
      assists: 5,
    });
  }

  function handleInvalidPreset422() {
    setPlayerName("Input Mustahil (Preset 422)");
    setMinutes("5000");
    setXg("-3");
    setShots("-1");
    setKeyPasses("10");
    setAssists("0");
    submitPayload({
      player_name: "Input Mustahil (Preset 422)",
      minutes: 5000,
      xg: -3,
      shots: -1,
      key_passes: 10,
      assists: 0,
    });
  }

  const cm = metrics.confusionMatrix;

  // Grafik 8: Grouped Bar Chart comparing Model Accuracy, Trivial Baseline, Precision, Recall
  const metricChartData = [
    {
      name: "Akurasi Model",
      pct: Number((metrics.accuracy * 100).toFixed(1)),
      color: "#10B981",
    },
    {
      name: "Baseline Trivial",
      pct: Number((metrics.trivialBaselineAccuracy * 100).toFixed(1)),
      color: "#F59E0B",
    },
    {
      name: "Precision (PPV)",
      pct: Number((metrics.precisionPPV * 100).toFixed(1)),
      color: "#06B6D4",
    },
    {
      name: "Recall",
      pct: Number((metrics.recall * 100).toFixed(1)),
      color: "#F43F5E",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Grafik 8: Confusion Matrix 2x2 + Grouped Bar Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4 lg:col-span-5">
          <h2 className="text-sm font-semibold text-white">
            Confusion Matrix 2×2 — GaussianNBScratch
          </h2>
          <p className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
            Train 70%: {metrics.trainSize} | Test 30%: {metrics.testSize} | Ambang D9: ≥ {metrics.d9GoalsThreshold} gol
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2.5 font-mono text-xs tabular-nums">
            <div className="rounded border border-emerald-500/40 bg-emerald-500/15 p-3">
              <div className="text-emerald-300">True Positive (TP)</div>
              <div className="mt-1 text-2xl font-bold text-white">{cm.tp}</div>
              <div className="text-[11px] text-slate-400">Prediksi Elit, Aktual Elit</div>
            </div>
            <div className="rounded border border-amber-500/40 bg-amber-500/15 p-3">
              <div className="text-amber-300">False Positive (FP)</div>
              <div className="mt-1 text-2xl font-bold text-white">{cm.fp}</div>
              <div className="text-[11px] text-slate-400">Prediksi Elit, Aktual Standar</div>
            </div>
            <div className="rounded border border-rose-500/40 bg-rose-500/15 p-3">
              <div className="text-rose-300">False Negative (FN)</div>
              <div className="mt-1 text-2xl font-bold text-white">{cm.fn}</div>
              <div className="text-[11px] text-slate-400">Prediksi Standar, Aktual Elit</div>
            </div>
            <div className="rounded border border-cyan-500/40 bg-cyan-500/15 p-3">
              <div className="text-cyan-300">True Negative (TN)</div>
              <div className="mt-1 text-2xl font-bold text-white">{cm.tn}</div>
              <div className="text-[11px] text-slate-400">Prediksi Standar, Aktual Standar</div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-3 font-mono text-xs text-slate-400 tabular-nums">
            <span>Base Rate Train: {(metrics.trainingBaseRate * 100).toFixed(1)}%</span>
            <span>PPV Train: {(metrics.trainingPrecisionPPV * 100).toFixed(1)}%</span>
            <span>F1: {(metrics.f1Score * 100).toFixed(1)}%</span>
          </div>
        </div>

        <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4 lg:col-span-7">
          <h3 className="text-sm font-semibold text-white">
            Grafik 8 — Perbandingan Akurasi Model, Baseline Trivial, Precision (PPV) & Recall
          </h3>
          <div className="mt-3 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metricChartData}
                margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
              >
                <CartesianGrid
                  stroke="#1F2A3C"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis dataKey="name" stroke="#94A3B8" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0B0F17",
                    borderColor: "#1F2A3C",
                    fontSize: "12px",
                  }}
                  formatter={(val) => [`${val ?? 0}%`, "Skor"]}
                />
                <Bar dataKey="pct" radius={[4, 4, 0, 0]} barSize={44}>
                  {metricChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              Jebakan Akurasi pada Kelas Tidak Seimbang:
            </div>
            {metrics.accuracyParadoxNote}
          </div>
        </div>
      </div>

      {/* ScoutPulse AI API Playground */}
      <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Playground ScoutPulse AI — <span className="font-mono text-cyan-400">POST /api/classify</span>
            </h3>
            <p className="text-xs text-slate-400">
              Guard Zod menolak angka negatif, minutes &gt; 3420, shots &gt; 250, xg &gt; 60, xg &gt; shots, atau statistik tanpa menit bermain dengan HTTP 422.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleValidPreset}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Uji Pemain Elit Valid (HTTP 200)
            </button>
            <button
              type="button"
              onClick={handleInvalidPreset422}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Uji Input Mustahil (HTTP 422)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitPayload({
                player_name: playerName.trim() || undefined,
                minutes: Number(minutes),
                xg: Number(xg),
                shots: Number(shots),
                key_passes: Number(keyPasses),
                assists: Number(assists),
              });
            }}
            className="space-y-3 lg:col-span-5"
          >
            <div>
              <label htmlFor="player_name" className="block text-xs text-slate-400">Nama Pemain</label>
              <input
                type="text"
                id="player_name"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="mt-1 w-full rounded border border-[#1F2A3C] bg-[#0B0F17] px-3 py-1.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="minutes" className="block font-mono text-xs text-slate-400">minutes (0–3420)</label>
                <input
                  type="number"
                  required
                  id="minutes"
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  className="mt-1 w-full rounded border border-[#1F2A3C] bg-[#0B0F17] px-3 py-1.5 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="xg" className="block font-mono text-xs text-slate-400">xg (0–60)</label>
                <input
                  type="number"
                  required
                  step="any"
                  id="xg"
                  value={xg}
                  onChange={(e) => setXg(e.target.value)}
                  className="mt-1 w-full rounded border border-[#1F2A3C] bg-[#0B0F17] px-3 py-1.5 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="shots" className="block font-mono text-xs text-slate-400">shots (0–250)</label>
                <input
                  type="number"
                  required
                  id="shots"
                  value={shots}
                  onChange={(e) => setShots(e.target.value)}
                  className="mt-1 w-full rounded border border-[#1F2A3C] bg-[#0B0F17] px-3 py-1.5 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="key_passes" className="block font-mono text-xs text-slate-400">key_passes (0–250)</label>
                <input
                  type="number"
                  required
                  id="key_passes"
                  value={keyPasses}
                  onChange={(e) => setKeyPasses(e.target.value)}
                  className="mt-1 w-full rounded border border-[#1F2A3C] bg-[#0B0F17] px-3 py-1.5 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div className="col-span-2">
                <label htmlFor="assists" className="block font-mono text-xs text-slate-400">assists (0–50)</label>
                <input
                  type="number"
                  required
                  id="assists"
                  value={assists}
                  onChange={(e) => setAssists(e.target.value)}
                  className="mt-1 w-full rounded border border-[#1F2A3C] bg-[#0B0F17] px-3 py-1.5 font-mono text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {isSubmitting ? "Memproses..." : "Analisis dengan ScoutPulse AI"}
            </button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            {parsedResult && httpStatus === 200 && (
              <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <Sparkles className="h-4 w-4" />
                    Rekomendasi ScoutPulse AI — {parsedResult.prediction}
                  </div>
                  <span className="font-mono text-xs font-bold text-white tabular-nums">
                    Scout Score: {parsedResult.scout_score_pct}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-200">
                  {parsedResult.recommendation}
                </p>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between rounded-t-md border border-b-0 border-[#1F2A3C] bg-[#0B0F17] px-3 py-2">
                <span className="font-mono text-xs text-slate-400">
                  Respons JSON Server
                </span>
                {httpStatus !== null && (
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-xs font-bold ${
                      httpStatus === 200
                        ? "border border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                        : "border border-rose-500/40 bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    HTTP {httpStatus}
                  </span>
                )}
              </div>
              <pre className="h-52 overflow-auto rounded-b-md border border-[#1F2A3C] bg-[#0B0F17] p-3 font-mono text-xs text-slate-200">
                {responseJson ||
                  '// Klik "Uji Pemain Elit Valid (HTTP 200)" atau "Uji Input Mustahil (HTTP 422)" untuk demo langsung'}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
