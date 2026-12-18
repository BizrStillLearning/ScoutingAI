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
import { AlertTriangle, CheckCircle2, ShieldAlert, Sparkles } from "lucide-react";
import type { GaussianNBMetrics } from "@/lib/analytics/types";

interface ClassifierTabProps {
  metrics: GaussianNBMetrics;
}

interface ClassifyApiResponse {
  player_name?: string;
  scout_score_pct?: number;
  recommendation?: string;
  error?: string;
  field_errors?: Partial<Record<string, string[]>>;
}

const FIELDS = [
  { id: "minutes", label: "Menit bermain", hint: "0 sampai 3420" },
  { id: "shots", label: "Tembakan", hint: "0 sampai 250" },
  { id: "xg", label: "Gol harapan (xG)", hint: "Perkiraan gol dari peluangnya" },
  { id: "key_passes", label: "Umpan kunci", hint: "Umpan yang berujung tembakan" },
  { id: "assists", label: "Assist", hint: "0 sampai 50" },
] as const;

type FormValues = Record<(typeof FIELDS)[number]["id"] | "player_name", string>;

const VALID_EXAMPLE: FormValues = {
  player_name: "Contoh Penyerang",
  minutes: "1200",
  xg: "8.5",
  shots: "42",
  key_passes: "22",
  assists: "5",
};

const IMPOSSIBLE_EXAMPLE: FormValues = {
  player_name: "Contoh Angka Mustahil",
  minutes: "5000",
  xg: "-3",
  shots: "-1",
  key_passes: "10",
  assists: "0",
};

export function ClassifierTab({ metrics }: ClassifierTabProps) {
  const [values, setValues] = useState(VALID_EXAMPLE);
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [result, setResult] = useState<ClassifyApiResponse | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(form: FormValues) {
    setValues(form);
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          player_name: form.player_name.trim() || undefined,
          ...Object.fromEntries(FIELDS.map(({ id }) => [id, Number(form[id])])),
        }),
      });
      const data = (await res.json()) as ClassifyApiResponse;
      setHttpStatus(res.status);
      setResult(data);
    } catch {
      setHttpStatus(null);
      setResult({ error: "Server tidak bisa dihubungi. Coba lagi sebentar lagi." });
    } finally {
      setIsSubmitting(false);
    }
  }

  // Never show 0% or 100%: the model only ever estimates.
  const score = Math.min(99, Math.max(1, Math.round(result?.scout_score_pct ?? 0)));

  const cm = metrics.confusionMatrix;

  // Grafik 8: Grouped Bar Chart comparing Model Accuracy, Trivial Baseline, Precision, Recall
  const metricChartData = [
    {
      name: "Akurasi Model",
      pct: Number((metrics.accuracy * 100).toFixed(1)),
      color: "#047857",
    },
    {
      name: "Baseline Trivial",
      pct: Number((metrics.trivialBaselineAccuracy * 100).toFixed(1)),
      color: "#B45309",
    },
    {
      name: "Precision (PPV)",
      pct: Number((metrics.precisionPPV * 100).toFixed(1)),
      color: "#2563EB",
    },
    {
      name: "Recall",
      pct: Number((metrics.recall * 100).toFixed(1)),
      color: "#BE123C",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <h2 className="text-xl font-bold text-slate-900">
          Apakah pemain ini berpotensi menjadi pencetak gol teratas?
        </h2>
        <p className="mt-1 text-base text-slate-700">
          Isi statistik satu musim, lalu AI memperkirakan peluangnya mencetak minimal{" "}
          {metrics.d9GoalsThreshold} gol, batas kelompok pencetak gol teratas di liga.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(values);
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="player_name" className="text-sm font-medium text-slate-800">
                Nama pemain (boleh kosong)
              </label>
              <input
                type="text"
                id="player_name"
                maxLength={80}
                value={values.player_name}
                onChange={(e) => setValues({ ...values, player_name: e.target.value })}
                className="mt-1 min-h-11 w-full rounded-lg border border-control bg-surface px-3 text-base text-slate-900"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {FIELDS.map(({ id, label, hint }) => {
                const error = result?.field_errors?.[id]?.[0];
                return (
                  <div key={id}>
                    <label htmlFor={id} className="text-sm font-medium text-slate-800">
                      {label}
                    </label>
                    <input
                      type="number"
                      required
                      step={id === "xg" ? "any" : 1}
                      id={id}
                      value={values[id]}
                      onChange={(e) => setValues({ ...values, [id]: e.target.value })}
                      aria-invalid={Boolean(error)}
                      aria-describedby={`${id}-hint`}
                      className={`mt-1 min-h-11 w-full rounded-lg border bg-surface px-3 text-base text-slate-900 ${
                        error ? "border-rose-700" : "border-control"
                      }`}
                    />
                    <p
                      id={`${id}-hint`}
                      className={`mt-1 text-sm ${error ? "text-rose-800" : "text-slate-600"}`}
                    >
                      {error ?? hint}
                    </p>
                  </div>
                );
              })}
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-11 w-full rounded-lg bg-blue-600 px-4 text-base font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {isSubmitting ? "Memproses..." : "Nilai pemain ini"}
            </button>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => submit(VALID_EXAMPLE)}
                disabled={isSubmitting}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-control px-3 text-sm text-slate-800 hover:bg-slate-100 disabled:opacity-50"
              >
                <CheckCircle2 aria-hidden className="h-4 w-4 text-emerald-800" />
                Coba contoh pemain
              </button>
              <button
                type="button"
                onClick={() => submit(IMPOSSIBLE_EXAMPLE)}
                disabled={isSubmitting}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-control px-3 text-sm text-slate-800 hover:bg-slate-100 disabled:opacity-50"
              >
                <ShieldAlert aria-hidden className="h-4 w-4 text-rose-800" />
                Coba angka mustahil
              </button>
            </div>
          </form>

          <div className="space-y-4">
            <div role="status">
              {!result && (
                <p className="rounded-2xl bg-page p-5 text-base text-slate-700">
                  Hasil penilaian akan muncul di sini.
                </p>
              )}
              {result && httpStatus === 200 && (
                <div key={score} className="animate-rise rounded-2xl bg-blue-50 p-5">
                  <p className="flex items-center gap-2 text-base font-semibold text-slate-900">
                    <Sparkles aria-hidden className="h-5 w-5 text-blue-800" />
                    {result.player_name}
                  </p>
                  <p className="mt-3 text-4xl font-bold text-blue-800">
                    {score}%
                  </p>
                  <p className="text-sm text-slate-700">
                    perkiraan peluang mencetak minimal {metrics.d9GoalsThreshold} gol semusim
                  </p>
                  <div aria-hidden className="mt-3 h-3 overflow-hidden rounded-full bg-blue-200">
                    <div
                      className="h-full origin-left animate-grow rounded-full bg-blue-600"
                      style={{ width: `${score}%` }}
                    />
                  </div>
                  <p className="mt-3 text-base text-slate-800">{result.recommendation}</p>
                  <p className="mt-3 text-sm text-slate-600">
                    Ini perkiraan, bukan kepastian. AI hanya melihat lima angka di form ini.
                  </p>
                </div>
              )}
              {result && httpStatus !== 200 && (
                <div className="rounded-2xl bg-rose-50 p-5 text-base text-rose-900">
                  {result.field_errors
                    ? "Ada angka yang tidak masuk akal. Perbaiki kolom yang ditandai merah."
                    : (result.error ?? "Penilaian gagal. Coba lagi.")}
                </div>
              )}
            </div>
            {result && (
              <details className="text-sm text-slate-700">
                <summary className="cursor-pointer py-2 font-medium text-blue-800 hover:underline">
                  Lihat respons teknis (POST /api/classify
                  {httpStatus !== null && `, HTTP ${httpStatus}`})
                </summary>
                <pre className="max-h-72 overflow-auto rounded-lg border border-line bg-page p-3 font-mono text-slate-800">
                  {JSON.stringify(result, null, 2)}
                </pre>
              </details>
            )}
          </div>
        </div>
      </div>

      {/* Grafik 8: Confusion Matrix 2x2 + Grouped Bar Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-line bg-surface p-4 lg:col-span-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Confusion Matrix 2×2 — GaussianNBScratch
          </h2>
          <p className="mt-0.5 font-mono text-sm text-slate-600 tabular-nums">
            Train 70%: {metrics.trainSize} | Test 30%: {metrics.testSize} | Ambang D9: ≥ {metrics.d9GoalsThreshold} gol
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2.5 font-mono text-sm tabular-nums">
            <div className="rounded border border-emerald-500/40 bg-emerald-500/15 p-3">
              <div className="text-emerald-800">True Positive (TP)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{cm.tp}</div>
              <div className="text-xs text-slate-600">Prediksi Elit, Aktual Elit</div>
            </div>
            <div className="rounded border border-amber-500/40 bg-amber-500/15 p-3">
              <div className="text-amber-800">False Positive (FP)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{cm.fp}</div>
              <div className="text-xs text-slate-600">Prediksi Elit, Aktual Standar</div>
            </div>
            <div className="rounded border border-rose-500/40 bg-rose-500/15 p-3">
              <div className="text-rose-800">False Negative (FN)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{cm.fn}</div>
              <div className="text-xs text-slate-600">Prediksi Standar, Aktual Elit</div>
            </div>
            <div className="rounded border border-blue-500/40 bg-blue-500/15 p-3">
              <div className="text-blue-800">True Negative (TN)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{cm.tn}</div>
              <div className="text-xs text-slate-600">Prediksi Standar, Aktual Standar</div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-3 font-mono text-sm text-slate-600 tabular-nums">
            <span>Base Rate Train: {(metrics.trainingBaseRate * 100).toFixed(1)}%</span>
            <span>PPV Train: {(metrics.trainingPrecisionPPV * 100).toFixed(1)}%</span>
            <span>F1: {(metrics.f1Score * 100).toFixed(1)}%</span>
            <span>
              Brier: {metrics.brierScore.toFixed(3)} (sebelum kalibrasi{" "}
              {metrics.uncalibratedBrierScore.toFixed(3)})
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 lg:col-span-7">
          <h3 className="text-sm font-semibold text-slate-900">
            Grafik 8 — Perbandingan Akurasi Model, Baseline Trivial, Precision (PPV) & Recall
          </h3>
          <div className="mt-3 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metricChartData}
                margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
              >
                <CartesianGrid
                  stroke="#D5DFEE"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis dataKey="name" stroke="#475569" fontSize={12} interval={0} angle={-30} textAnchor="end" height={70} />
                <YAxis domain={[0, 100]} stroke="#475569" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#D5DFEE",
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

          <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm leading-relaxed text-amber-800">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-800">
              <AlertTriangle className="h-4 w-4" />
              Jebakan Akurasi pada Kelas Tidak Seimbang:
            </div>
            {metrics.accuracyParadoxNote}
          </div>
        </div>
      </div>

    </div>
  );
}
