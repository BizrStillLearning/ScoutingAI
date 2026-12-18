"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import type { CleanPlayerRow, GaussianNBMetrics } from "@/lib/analytics/types";
import { findPlayers, leaguePercentile, playerClubs } from "@/lib/scouting";
import { PhotoCredit, PlayerPhoto } from "./PlayerPhoto";
import { StatBar } from "./ScoutTab";

interface ClassifierTabProps {
  metrics: GaussianNBMetrics;
  rows: CleanPlayerRow[];
}

const FIELDS = [
  { id: "minutes", label: "Menit bermain", hint: "0 sampai 3420" },
  { id: "shots", label: "Tembakan", hint: "0 sampai 250" },
  { id: "xg", label: "Gol harapan (xG)", hint: "Perkiraan gol dari peluangnya" },
  { id: "key_passes", label: "Umpan kunci", hint: "Umpan yang berujung tembakan" },
  { id: "assists", label: "Assist", hint: "0 sampai 50" },
] as const;

type FieldId = (typeof FIELDS)[number]["id"];
type FormValues = Record<FieldId | "player_name", string>;

interface ClassifyApiResponse {
  player_name?: string;
  /** Present only on success. */
  input?: Record<FieldId, number>;
  scout_score_pct?: number;
  recommendation?: string;
  error?: string;
  field_errors?: Partial<Record<string, string[]>>;
}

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

const MAX_CHOICES = 6;

function toFormValues(p: CleanPlayerRow): FormValues {
  return {
    player_name: p.player_name,
    minutes: String(p.minutes),
    xg: String(p.xg),
    shots: String(p.shots),
    key_passes: String(p.key_passes),
    assists: String(p.assists),
  };
}

export function ClassifierTab({ metrics, rows }: ClassifierTabProps) {
  const [values, setValues] = useState(VALID_EXAMPLE);
  const [mode, setMode] = useState<"pick" | "manual">("pick");
  const [search, setSearch] = useState("");
  const [response, setResponse] = useState<{ status: number; body: unknown } | null>(null);
  const [result, setResult] = useState<
    (ClassifyApiResponse & { player?: CleanPlayerRow }) | null
  >(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showTechnical, setShowTechnical] = useState(false);
  const requestId = useRef(0);
  const resultRef = useRef<HTMLDivElement>(null);

  const matches = useMemo(
    () =>
      findPlayers(rows, { name: search, position: "", club: "", minMinutes: 0, need: "goals" }),
    [rows, search]
  );

  // On phones the result sits below the player list.
  useEffect(() => {
    if (!result || window.matchMedia("(min-width: 1024px)").matches) return;
    resultRef.current?.scrollIntoView();
  }, [result]);

  async function submit(form: FormValues, player?: CleanPlayerRow) {
    const id = ++requestId.current;
    setValues(form);
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/classify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          player_name: form.player_name.trim() || undefined,
          ...Object.fromEntries(FIELDS.map((field) => [field.id, Number(form[field.id])])),
        }),
      });
      const body = (await res.json()) as ClassifyApiResponse;
      // A slower answer for an earlier click must not replace the latest one.
      if (id !== requestId.current) return;
      setResponse({ status: res.status, body });
      setResult({ ...body, player });
    } catch {
      if (id !== requestId.current) return;
      setResponse(null);
      setResult({ error: "Server tidak bisa dihubungi. Coba lagi sebentar lagi." });
    } finally {
      if (id === requestId.current) setIsSubmitting(false);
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
      <section className="rounded-3xl border border-line bg-surface p-4 sm:p-6">
        <h2 className="text-2xl font-bold text-slate-900">
          Tanya AI: seberapa besar peluang pemain ini mencetak banyak gol?
        </h2>
        <p className="mt-1 text-base text-slate-700">
          Pilih pemain, dan AI langsung memperkirakan peluangnya mencetak minimal{" "}
          {metrics.d9GoalsThreshold} gol dalam satu musim.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              {(
                [
                  ["pick", "Pilih pemain"],
                  ["manual", "Isi angka sendiri"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={mode === id}
                  onClick={() => setMode(id)}
                  className={`min-h-11 rounded-lg px-3 text-sm font-semibold transition ${
                    mode === id ? "bg-surface text-blue-800 shadow-sm" : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === "pick" ? (
              <div className="mt-4">
                <label htmlFor="ai-player" className="text-sm font-medium text-slate-800">
                  Cari nama pemain
                </label>
                <input
                  id="ai-player"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Contoh: Pedri"
                  className="mt-1 min-h-11 w-full rounded-lg border border-control bg-surface px-3 text-base text-slate-900"
                />
                <p aria-live="polite" className="mt-3 text-sm text-slate-600">
                  {search.trim() === ""
                    ? "Atau pilih salah satu pencetak gol terbanyak:"
                    : matches.length === 0
                      ? "Nama tidak ditemukan. Periksa ejaannya, atau isi angka sendiri."
                      : matches.length > MAX_CHOICES
                        ? `${matches.length} pemain cocok. Ketik lebih lengkap untuk mempersempit.`
                        : `${matches.length} pemain cocok. Klik untuk menilai.`}
                </p>
                <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {matches.slice(0, MAX_CHOICES).map((p) => (
                    <li key={p.understat_id}>
                      <button
                        type="button"
                        aria-pressed={result?.player?.understat_id === p.understat_id}
                        onClick={() => submit(toFormValues(p), p)}
                        className="flex h-full w-full flex-col overflow-hidden rounded-2xl border-2 border-line bg-surface text-left transition hover:-translate-y-1 hover:border-blue-600 hover:shadow-lg active:scale-95 aria-pressed:border-blue-600 aria-pressed:bg-blue-50"
                      >
                        <PlayerPhoto player={p} className="h-28 w-full" />
                        <span className="block p-3">
                          <span className="block text-sm font-semibold text-slate-900">{p.player_name}</span>
                          <span className="block text-xs text-slate-600">{playerClubs(p).join(" dan ")}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-slate-600">
                  Foto dari Wikimedia Commons. Nama fotografer tampil di hasil penilaian.
                </p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(values);
                }}
                className="mt-4 space-y-4"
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
            )}
          </div>

          <div ref={resultRef} className="scroll-mt-40 space-y-4 lg:scroll-mt-24">
            <div role="status">
              {!result && (
                <div className="rounded-2xl bg-page p-6 text-center text-base text-slate-700">
                  <PlayerPhoto className="mx-auto h-28 w-28 rounded-full" />
                  <p className="mt-4 font-semibold text-slate-900">Belum ada pemain yang dinilai</p>
                  <p className="mt-1">Pilih seorang pemain, lalu hasilnya muncul di sini.</p>
                </div>
              )}
              {result?.input && (
                <div key={requestId.current} className="animate-rise rounded-2xl bg-blue-50 p-5">
                  <div className="flex items-center gap-4">
                    <PlayerPhoto
                      player={result.player}
                      alt={result.player?.player_name}
                      className="h-28 w-28 rounded-2xl"
                    />
                    <div className="min-w-0">
                      <h3 className="text-xl font-bold text-slate-900">{result.player_name}</h3>
                      {result.player && (
                        <>
                          <p className="text-sm text-slate-700">
                            {playerClubs(result.player).join(" dan ")}
                          </p>
                          <PhotoCredit player={result.player} />
                        </>
                      )}
                    </div>
                  </div>

                  <p className="mt-5 text-2xl font-bold text-blue-800">
                    {score >= 70
                      ? "Kemungkinan besar"
                      : score >= 35
                        ? "Bisa jadi"
                        : "Kemungkinan kecil"}
                    : {score}%
                  </p>
                  <div aria-hidden className="mt-2 h-4 overflow-hidden rounded-full bg-blue-200">
                    <div
                      className="h-full origin-left animate-grow rounded-full bg-blue-600"
                      style={{ width: `${score}%` }}
                    />
                  </div>
                  <p className="mt-3 text-base text-slate-800">
                    Artinya, dari 100 pemain dengan angka serupa, sekitar {score} mencetak minimal{" "}
                    {metrics.d9GoalsThreshold} gol semusim.
                  </p>
                  <p className="mt-2 text-base text-slate-800">{result.recommendation}</p>
                  {result.player && (
                    <p className="mt-3 rounded-lg bg-surface p-3 text-sm text-slate-800">
                      Kenyataannya: <strong>{result.player.goals} gol</strong> di musim{" "}
                      {result.player.season}/{Number(result.player.season) + 1}.
                    </p>
                  )}

                  <h4 className="mt-5 text-base font-semibold text-slate-900">
                    Angka yang dilihat AI
                  </h4>
                  <div className="mt-3 space-y-3">
                    {FIELDS.map(({ id, label }) => (
                      <StatBar
                        key={id}
                        label={label}
                        value={result.input![id]}
                        percentile={leaguePercentile(rows, (p) => p[id], result.input![id])}
                      />
                    ))}
                  </div>
                  <p className="mt-4 text-sm text-slate-600">
                    Ini perkiraan, bukan kepastian. AI tidak melihat usia, cedera, atau gaya bermain.
                  </p>
                </div>
              )}
              {result && !result.input && (
                <div className="rounded-2xl bg-rose-50 p-5 text-base text-rose-900">
                  {result.field_errors
                    ? "Ada angka yang tidak masuk akal. Perbaiki kolom yang ditandai merah."
                    : (result.error ?? "Penilaian gagal. Coba lagi.")}
                </div>
              )}
            </div>
            {response && (
              <details className="text-sm text-slate-700">
                <summary className="cursor-pointer py-2 font-medium text-blue-800 hover:underline">
                  Lihat respons teknis (POST /api/classify, HTTP {response.status})
                </summary>
                <pre className="max-h-72 overflow-auto rounded-lg border border-line bg-page p-3 font-mono text-slate-800">
                  {JSON.stringify(response.body, null, 2)}
                </pre>
              </details>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-line bg-surface p-4 sm:p-6">
        <h2 className="text-xl font-bold text-slate-900">Seberapa bisa dipercaya?</h2>
        <p className="mt-1 text-base text-slate-700">
          AI diuji pada {metrics.testSize} pemain yang belum pernah dilihatnya.
        </p>
        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            [`${cm.tp + cm.tn} dari ${metrics.testSize}`, "tebakannya benar."],
            [
              `${cm.tp} dari ${cm.tp + cm.fp}`,
              "pemain yang diberi peluang 50% atau lebih memang mencetak banyak gol.",
            ],
            [
              `${cm.fn} dari ${cm.tp + cm.fn}`,
              "pencetak gol teratas terlewat, jadi tetap amati pemain secara langsung.",
            ],
          ].map(([count, text]) => (
            <li key={text} className="rounded-2xl bg-page p-4">
              <span className="block text-2xl font-bold text-blue-800">{count}</span>
              <span className="text-sm text-slate-700">{text}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          aria-expanded={showTechnical}
          onClick={() => setShowTechnical(!showTechnical)}
          className="mt-4 min-h-11 rounded-lg border border-control px-4 text-sm font-medium text-slate-800 transition hover:border-blue-600 active:scale-95"
        >
          {showTechnical ? "Sembunyikan rincian statistik" : "Lihat rincian statistik (Grafik 8)"}
        </button>
      </section>

      {/* Grafik 8: Confusion Matrix 2x2 + Grouped Bar Chart */}
      {showTechnical && (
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
      )}
    </div>
  );
}
