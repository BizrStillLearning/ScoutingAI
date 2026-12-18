"use client";

import React, { useMemo, useRef, useState } from "react";
import { Plus, Search, Star, X } from "lucide-react";
import type { CleanPlayerRow } from "@/lib/analytics/types";
import {
  SCOUT_NEEDS,
  SCOUT_POSITIONS,
  findPlayers,
  leaguePercentile,
  playerClubs,
  playerPositions,
  strengthThresholds,
  type ScoutFilters,
  type ScoutNeed,
  type ScoutPosition,
} from "@/lib/scouting";
import { PhotoCredit, PlayerPhoto } from "./PlayerPhoto";

const NO_FILTERS: ScoutFilters = {
  name: "",
  position: "",
  club: "",
  minMinutes: 0,
  need: "goals",
};
const PAGE_SIZE = 12;
const MAX_COMPARED = 3;
const NEEDS = Object.keys(SCOUT_NEEDS) as ScoutNeed[];

const QUICK_PICKS: { label: string; filters: Partial<ScoutFilters> }[] = [
  { label: "Penyerang tajam", filters: { position: "F", need: "goals" } },
  { label: "Gelandang kreatif", filters: { position: "M", need: "creator" } },
  { label: "Bek andalan", filters: { position: "D", need: "regular" } },
];

const FIELD_CLASS =
  "mt-1.5 w-full min-h-11 rounded-lg border border-control bg-surface px-3 py-2.5 text-base text-slate-900 placeholder-slate-500 focus:border-blue-600";

function summarize(p: CleanPlayerRow): string {
  const played = `Bermain ${p.games} laga`;
  if (p.goals === 0) return `${played}, belum mencetak gol.`;
  return `${played} dan mencetak ${p.goals} gol, rata-rata satu gol tiap ${Math.round(p.minutes / p.goals)} menit.`;
}

function describeFinishing(p: CleanPlayerRow): string {
  const diff = Math.abs(p.xg_overperformance).toFixed(1).replace(".", ",");
  if (diff === "0,0") return "Jumlah golnya sesuai dengan peluang yang didapat.";
  return p.xg_overperformance > 0
    ? `Mencetak ${diff} gol lebih banyak dari perkiraan peluangnya.`
    : `Mencetak ${diff} gol lebih sedikit dari perkiraan peluangnya.`;
}

export function StatBar({
  label,
  value,
  percentile,
  best = false,
}: {
  label: string;
  value: number;
  percentile: number;
  best?: boolean;
}) {
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm text-slate-800">
        <span>{label}</span>
        <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
          {best && <Star role="img" aria-label="Tertinggi" className="h-3.5 w-3.5 fill-current text-emerald-800" />}
          {value.toLocaleString("id-ID", { maximumFractionDigits: 1 })}
        </span>
      </div>
      <div aria-hidden className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-200">
        <div
          className="h-full origin-left animate-grow rounded-full bg-blue-600"
          style={{ width: `${percentile}%` }}
        />
      </div>
      <p className="mt-0.5 text-xs text-slate-600">
        Lebih tinggi dari {percentile}% pemain liga
      </p>
    </div>
  );
}

function ChoiceButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-11 rounded-full border px-4 py-2 text-sm font-medium transition active:scale-95 ${
        selected
          ? "border-blue-600 bg-blue-600 text-white"
          : "border-control bg-page text-slate-800 hover:border-blue-600"
      }`}
    >
      {children}
    </button>
  );
}

export function ScoutTab({ rows }: { rows: CleanPlayerRow[] }) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [comparedIds, setComparedIds] = useState<string[]>([]);
  const resultsRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const compared = comparedIds.flatMap(
    (id) => rows.find((p) => p.understat_id === id) ?? []
  );

  const clubs = useMemo(
    () => [...new Set(rows.flatMap(playerClubs))].sort((a, b) => a.localeCompare(b)),
    [rows]
  );
  const thresholds = useMemo(() => strengthThresholds(rows), [rows]);
  const players = useMemo(() => findPlayers(rows, filters), [rows, filters]);

  const update = (change: Partial<ScoutFilters>) => {
    setFilters({ ...filters, ...change });
    setVisibleCount(PAGE_SIZE);
  };

  const applyQuickPick = (pick: Partial<ScoutFilters>) => {
    setFilters({ ...NO_FILTERS, ...pick });
    setVisibleCount(PAGE_SIZE);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultsRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  };

  const toggleCompared = (id: string) =>
    setComparedIds(
      comparedIds.includes(id)
        ? comparedIds.filter((other) => other !== id)
        : [...comparedIds, id]
    );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="grid overflow-hidden rounded-3xl bg-blue-900 text-white md:grid-cols-2">
        <div className="order-last p-6 sm:p-8 md:order-first md:py-12">
          <h2 className="text-3xl font-bold text-balance">
            Pemain seperti apa yang Anda cari?
          </h2>
          <p className="mt-3 text-base text-blue-100">
            Mulai dari pilihan cepat, atau atur sendiri kriterianya di bawah.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {QUICK_PICKS.map((pick) => (
              <button
                key={pick.label}
                type="button"
                onClick={() => applyQuickPick(pick.filters)}
                className="min-h-11 rounded-full bg-white px-5 text-sm font-semibold text-blue-900 transition hover:bg-amber-200 focus-visible:outline-white active:scale-95"
              >
                {pick.label}
              </button>
            ))}
          </div>
        </div>
        <img
          src="/cover.svg"
          alt="Ilustrasi pemandu bakat mengamati pemain di stadion lewat teropong"
          width={800}
          height={480}
          className="h-48 w-full object-cover md:h-full"
        />
      </section>

      <div className="space-y-5 rounded-2xl border border-line bg-surface p-4 sm:p-6">
        <div>
          <label htmlFor="scout-name" className="text-sm font-medium text-slate-800">
            Nama pemain
          </label>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-5 h-5 w-5 text-slate-600" />
            <input
              id="scout-name"
              type="search"
              value={filters.name}
              onChange={(e) => update({ name: e.target.value })}
              placeholder="Contoh: Lamine Yamal"
              className={`${FIELD_CLASS} pl-10`}
            />
          </div>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-slate-800">Posisi</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <ChoiceButton
              selected={filters.position === ""}
              onClick={() => update({ position: "" })}
            >
              Semua posisi
            </ChoiceButton>
            {(Object.keys(SCOUT_POSITIONS) as ScoutPosition[]).map((position) => (
              <ChoiceButton
                key={position}
                selected={filters.position === position}
                onClick={() => update({ position })}
              >
                {SCOUT_POSITIONS[position]}
              </ChoiceButton>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium text-slate-800">
            Yang paling dibutuhkan
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {NEEDS.map((need) => (
              <ChoiceButton
                key={need}
                selected={filters.need === need}
                onClick={() => update({ need })}
              >
                {SCOUT_NEEDS[need].label}
              </ChoiceButton>
            ))}
          </div>
          <p className="mt-2 text-sm text-slate-600">
            {SCOUT_NEEDS[filters.need].hint}.
          </p>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="scout-club" className="text-sm font-medium text-slate-800">
              Klub
            </label>
            <select
              id="scout-club"
              value={filters.club}
              onChange={(e) => update({ club: e.target.value })}
              className={FIELD_CLASS}
            >
              <option value="">Semua klub</option>
              {clubs.map((club) => (
                <option key={club}>{club}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="scout-minutes" className="text-sm font-medium text-slate-800">
              Pengalaman bermain musim ini
            </label>
            <select
              id="scout-minutes"
              value={filters.minMinutes}
              onChange={(e) => update({ minMinutes: Number(e.target.value) })}
              className={FIELD_CLASS}
            >
              <option value={0}>Semua pemain</option>
              <option value={900}>Minimal setara 10 laga penuh</option>
              <option value={1800}>Minimal setara 20 laga penuh</option>
              <option value={2700}>Minimal setara 30 laga penuh</option>
            </select>
          </div>
        </div>

        {(filters.position === "GK" || filters.position === "D") && (
          <p className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800">
            {filters.position === "GK"
              ? "Data ini tidak memuat penyelamatan atau kebobolan. Untuk kiper, gunakan \"Andalan tim\" sebagai petunjuk awal."
              : "Data ini tidak memuat tekel atau sapuan, jadi kemampuan bertahan seorang bek perlu dinilai langsung."}
          </p>
        )}
      </div>

      <div
        ref={resultsRef}
        className="flex scroll-mt-40 flex-wrap items-center justify-between gap-3 lg:scroll-mt-24"
      >
        <p aria-live="polite" className="text-base font-semibold text-slate-900">
          {players.length} pemain ditemukan
        </p>
        <button
          type="button"
          onClick={() => update(NO_FILTERS)}
          className="min-h-11 rounded-lg border border-control bg-surface px-4 py-2 text-sm text-slate-800 hover:border-blue-600"
        >
          Mulai ulang pencarian
        </button>
      </div>

      {players.length === 0 && (
        <p className="rounded-2xl border border-line bg-surface p-6 text-base text-slate-700">
          Tidak ada pemain yang cocok. Periksa ejaan nama, atau kurangi kriterianya.
        </p>
      )}

      <ul className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {players.slice(0, visibleCount).map((p) => {
          const strengths = NEEDS.filter(
            (need) => SCOUT_NEEDS[need].value(p) >= thresholds[need]
          );
          const isCompared = comparedIds.includes(p.understat_id);
          const positions = playerPositions(p).map((code) => SCOUT_POSITIONS[code]);
          return (
            <li
              key={`${p.season}-${p.understat_id}`}
              className="flex animate-rise flex-col rounded-2xl border border-line bg-surface p-5 shadow-sm transition hover:-translate-y-1 hover:border-blue-600 hover:shadow-lg"
            >
              <div className="flex items-center gap-4">
                <PlayerPhoto player={p} className="h-20 w-20 rounded-2xl" />
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-slate-900">{p.player_name}</h3>
                  <p className="text-sm text-slate-700">{playerClubs(p).join(" dan ")}</p>
                  <p className="text-sm text-blue-800">
                    {positions.length > 0
                      ? positions.join(", ")
                      : "Pemain pengganti (posisi tidak tercatat)"}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-800">{summarize(p)}</p>

              {strengths.length > 0 && (
                <ul aria-label="Keunggulan" className="mt-3 flex flex-wrap gap-1.5">
                  {strengths.map((need) => (
                    <li
                      key={need}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-sm font-medium text-emerald-800"
                    >
                      <Star className="h-3 w-3 fill-current" aria-hidden />
                      {SCOUT_NEEDS[need].strength}
                    </li>
                  ))}
                </ul>
              )}

              <dl className="mt-auto grid grid-cols-3 gap-2 pt-4 text-center">
                {[
                  ["Gol", p.goals],
                  ["Assist", p.assists],
                  ["Laga", p.games],
                ].map(([label, value]) => (
                  <div key={label} className="flex flex-col-reverse rounded-2xl bg-page py-2">
                    <dt className="text-sm text-slate-600">{label}</dt>
                    <dd className="text-xl font-bold text-slate-900">{value}</dd>
                  </div>
                ))}
              </dl>

              <details className="mt-3 text-sm text-slate-700">
                <summary className="cursor-pointer py-2 font-medium text-blue-800 hover:underline">
                  Lihat detail
                </summary>
                <div className="mt-2 space-y-3">
                  {NEEDS.map((need) => (
                    <StatBar
                      key={need}
                      label={SCOUT_NEEDS[need].stat}
                      value={SCOUT_NEEDS[need].value(p)}
                      percentile={leaguePercentile(rows, SCOUT_NEEDS[need].value, SCOUT_NEEDS[need].value(p))}
                    />
                  ))}
                </div>
                <ul className="mt-4 space-y-1">
                  {p.shots > 0 && (
                    <li>{Math.round(p.shot_conversion_pct)}% tembakannya menjadi gol</li>
                  )}
                  <li>
                    Kartu: {p.yellow_cards} kuning, {p.red_cards} merah
                  </li>
                  <li>{describeFinishing(p)}</li>
                </ul>
                <div className="mt-3">
                  <PhotoCredit player={p} />
                </div>
              </details>
              <button
                type="button"
                aria-pressed={isCompared}
                aria-label={`Bandingkan ${p.player_name}`}
                disabled={!isCompared && compared.length >= MAX_COMPARED}
                onClick={() => toggleCompared(p.understat_id)}
                className={`mt-2 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-4 text-sm font-medium transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 ${
                  isCompared
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-control bg-surface text-slate-800 hover:border-blue-600"
                }`}
              >
                {isCompared ? <X aria-hidden className="h-4 w-4" /> : <Plus aria-hidden className="h-4 w-4" />}
                {isCompared ? "Batal bandingkan" : "Bandingkan"}
              </button>
            </li>
          );
        })}
      </ul>

      {players.length > visibleCount && (
        <button
          type="button"
          onClick={() => setVisibleCount(visibleCount + PAGE_SIZE)}
          className="mx-auto block min-h-11 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800"
        >
          Tampilkan lebih banyak
        </button>
      )}

      <p className="text-sm text-slate-600">
        Tanda bintang berarti pemain termasuk 10% teratas di liga untuk hal tersebut.
        Angka ini membantu menyaring calon, bukan pengganti pengamatan langsung.
        Foto dari Wikimedia Commons; nama fotografer ada di &quot;Lihat detail&quot;.
      </p>

      {compared.length > 0 && (
        <div className="sticky bottom-4 z-20 flex animate-rise flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 p-4 text-white shadow-lg">
          <p role="status" className="min-w-0 text-sm">
            {compared.map((p) => p.player_name).join(", ")}
            {compared.length === 1 && ". Pilih satu pemain lagi untuk dibandingkan."}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setComparedIds([])}
              className="min-h-11 rounded-lg px-4 text-sm hover:bg-slate-700 focus-visible:outline-white"
            >
              Hapus
            </button>
            <button
              type="button"
              disabled={compared.length < 2}
              onClick={() => dialogRef.current?.showModal()}
              className="min-h-11 rounded-lg bg-white px-4 text-sm font-semibold text-slate-900 transition hover:bg-amber-200 focus-visible:outline-white active:scale-95 disabled:opacity-50"
            >
              Lihat perbandingan
            </button>
          </div>
        </div>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="compare-title"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto w-[calc(100%-2rem)] max-w-4xl rounded-2xl bg-surface text-slate-800 backdrop:bg-black/50 open:animate-rise"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="compare-title" className="text-xl font-bold text-slate-900">
              Perbandingan pemain
            </h2>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Tutup perbandingan"
              className="rounded-lg p-3 hover:bg-slate-100"
            >
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
          <div className={`mt-4 grid gap-6 ${compared.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
            {compared.map((p) => (
              <div key={p.understat_id} className="rounded-2xl bg-page p-4">
                <div className="flex items-center gap-3">
                  <PlayerPhoto player={p} className="h-16 w-16 rounded-2xl" />
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-slate-900">{p.player_name}</h3>
                    <p className="text-sm text-slate-700">{playerClubs(p).join(" dan ")}</p>
                  </div>
                </div>
                <div className="mt-4 space-y-4">
                  {NEEDS.map((need) => {
                    const { stat, value } = SCOUT_NEEDS[need];
                    return (
                      <StatBar
                        key={need}
                        label={stat}
                        value={value(p)}
                        percentile={leaguePercentile(rows, value, value(p))}
                        best={value(p) === Math.max(...compared.map(value))}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-slate-600">
            Bintang menandai angka tertinggi di antara pemain yang dibandingkan.
          </p>
        </div>
      </dialog>
    </div>
  );
}
