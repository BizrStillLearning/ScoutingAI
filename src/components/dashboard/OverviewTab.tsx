"use client";

import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownUp,
  CheckCircle2,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import type {
  CleanPlayerRow,
  DataQualityAudit,
  IdempotencyVerification,
  PrimaryPosition,
} from "@/lib/analytics/types";
import { normalizeSearch } from "@/lib/scouting";

interface OverviewTabProps {
  rows: CleanPlayerRow[];
  audit: DataQualityAudit;
  idempotency: IdempotencyVerification;
}

type SortKey =
  | "player_name"
  | "team_title"
  | "primary_position"
  | "games"
  | "minutes"
  | "goals"
  | "assists"
  | "shots"
  | "key_passes"
  | "xg"
  | "xa"
  | "xg_overperformance"
  | "goals_per_90";

const POSITION_COLORS: Record<PrimaryPosition, string> = {
  DF: "#2563EB",
  MF: "#047857",
  FW: "#B45309",
  GK: "#BE123C",
  SUB: "#475569",
};

const POSITION_NAMES_ID: Record<PrimaryPosition, string> = {
  DF: "Bek (DF)",
  MF: "Gelandang (MF)",
  FW: "Penyerang (FW)",
  GK: "Kiper (GK)",
  SUB: "Pengganti (SUB)",
};

export function OverviewTab({ rows, audit, idempotency }: OverviewTabProps) {
  const [search, setSearch] = useState("");
  const [posFilter, setPosFilter] = useState<PrimaryPosition | "ALL">("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("goals");
  const [sortAsc, setSortAsc] = useState(false);

  const kpis = useMemo(() => {
    const n = rows.length || 1;
    const totalGoals = rows.reduce((s, r) => s + r.goals, 0);
    const totalXg = rows.reduce((s, r) => s + r.xg, 0);
    const topScorer = [...rows].sort((a, b) => b.goals - a.goals)[0];
    const topOver = [...rows].sort(
      (a, b) => b.xg_overperformance - a.xg_overperformance
    )[0];

    return {
      totalPlayers: rows.length,
      filteredOut: audit.filteredOutInactive,
      validityPct: audit.validityPct,
      avgGoals: (totalGoals / n).toFixed(2),
      avgXg: (totalXg / n).toFixed(2),
      topScorerName: topScorer?.player_name ?? "-",
      topScorerMeta: topScorer
        ? `${topScorer.goals} gol (${topScorer.team_title})`
        : "-",
      topOverName: topOver?.player_name ?? "-",
      topOverVal: topOver
        ? `${topOver.xg_overperformance >= 0 ? "+" : ""}${topOver.xg_overperformance.toFixed(2)}`
        : "0.00",
    };
  }, [rows, audit]);

  // Chart 1: Horizontal Bar Chart of Position Composition (X-axis MUST start at 0)
  const positionData = useMemo(() => {
    const total = rows.length || 1;
    const order: PrimaryPosition[] = ["DF", "MF", "FW", "GK", "SUB"];
    return order
      .map((pos) => {
        const subset = rows.filter((r) => r.primary_position === pos);
        const count = subset.length;
        const pct = Number(((count / total) * 100).toFixed(1));
        const rawBreakdown = subset.reduce<Record<string, number>>((acc, r) => {
          acc[r.position_raw] = (acc[r.position_raw] ?? 0) + 1;
          return acc;
        }, {});
        const topRaw = Object.entries(rawBreakdown)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ");

        return {
          pos,
          label: POSITION_NAMES_ID[pos],
          count,
          pct,
          countLabel: `${count} (${pct}%)`,
          topRaw: topRaw || "-",
          color: POSITION_COLORS[pos],
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [rows]);

  const filteredAndSorted = useMemo(() => {
    const q = normalizeSearch(search.trim());
    const filtered = rows.filter((r) => {
      if (posFilter !== "ALL" && r.primary_position !== posFilter) return false;
      if (!q) return true;
      return (
        normalizeSearch(r.player_name).includes(q) ||
        normalizeSearch(r.team_title).includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "string" && typeof bv === "string") {
        return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      const na = Number(av);
      const nb = Number(bv);
      return sortAsc ? na - nb : nb - na;
    });
  }, [rows, search, posFilter, sortKey, sortAsc]);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === "player_name" || key === "team_title");
    }
  }

  const columns: { key: SortKey; label: string; align?: "left" | "right" }[] = [
    { key: "player_name", label: "Pemain", align: "left" },
    { key: "team_title", label: "Klub", align: "left" },
    { key: "primary_position", label: "Posisi", align: "left" },
    { key: "games", label: "Laga", align: "right" },
    { key: "minutes", label: "Menit", align: "right" },
    { key: "goals", label: "Gol", align: "right" },
    { key: "assists", label: "Assist", align: "right" },
    { key: "shots", label: "Tembakan", align: "right" },
    { key: "key_passes", label: "Umpan kunci", align: "right" },
    { key: "xg", label: "xG", align: "right" },
    { key: "xa", label: "xA", align: "right" },
    { key: "xg_overperformance", label: "Gol - xG", align: "right" },
    { key: "goals_per_90", label: "Gol per 90 menit", align: "right" },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-sm font-medium text-slate-600">
            <span>Pemain yang bermain musim ini</span>
            <Users className="h-4 w-4 text-blue-800" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {kpis.totalPlayers}
          </div>
          <p className="mt-1 font-mono text-sm text-slate-600 tabular-nums">
            {kpis.filteredOut} pemain tanpa menit bermain tidak dihitung
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-sm font-medium text-slate-600">
            <span>Kelengkapan data</span>
            <ShieldCheck className="h-4 w-4 text-emerald-800" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-800">
            {kpis.validityPct}%
          </div>
          <p className="mt-1 font-mono text-sm text-slate-600 tabular-nums">
            {audit.totalCells - audit.missingCells}/{audit.totalCells} sel valid
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-sm font-medium text-slate-600">
            <span>Pencetak gol terbanyak</span>
            <TrendingUp className="h-4 w-4 text-amber-800" />
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900">
            {kpis.topScorerName}
          </div>
          <p className="mt-1 font-mono text-sm text-blue-800 tabular-nums">
            {kpis.topScorerMeta}
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-sm font-medium text-slate-600">
            <span>Penyelesaian paling tajam</span>
            <TrendingUp className="h-4 w-4 text-emerald-800" />
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900">
            {kpis.topOverName}
          </div>
          <p className="mt-1 font-mono text-sm tabular-nums text-emerald-800">
            {kpis.topOverVal} gol di atas perkiraan (xG)
          </p>
        </div>
      </div>

      {/* Grafik 1: Komposisi Posisi Pemain (Horizontal Bar Chart, X-Axis starts at 0) */}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Grafik 1 — Komposisi Posisi Pemain Aktif La Liga (minutes &gt; 0)
            </h2>
            <p className="text-sm text-slate-600">
              Distribusi pemain per posisi utama (DF, MF, FW, GK; SUB = hanya tampil sebagai pengganti) dengan sumbu X dimulai dari 0 untuk proporsi jujur.
            </p>
          </div>
          <span className="rounded border border-line bg-page px-2.5 py-1 font-mono text-sm text-slate-700 tabular-nums">
            Total: {rows.length} Pemain
          </span>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={positionData}
              layout="vertical"
              margin={{ top: 5, right: 80, left: 20, bottom: 5 }}
            >
              <CartesianGrid
                stroke="#D5DFEE"
                strokeDasharray="3 3"
                horizontal={false}
              />
              <XAxis
                type="number"
                domain={[0, "dataMax + 20"]}
                stroke="#475569"
                fontSize={12}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={110}
                stroke="#1E293B"
                fontSize={12}
              />
              <Tooltip
                cursor={{ fill: "#E2E8F0" }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const item = payload[0].payload as (typeof positionData)[number];
                  return (
                    <div className="rounded-lg border border-line bg-page p-2.5 text-sm shadow-lg">
                      <div className="font-semibold text-slate-900">{item.label}</div>
                      <div className="mt-1 font-mono text-blue-800 tabular-nums">
                        Jumlah: {item.count} pemain ({item.pct}%)
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        Sub-posisi terbanyak: {item.topRaw}
                      </div>
                    </div>
                  );
                }}
              />
              <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={26}>
                {positionData.map((entry) => (
                  <Cell key={entry.pos} fill={entry.color} />
                ))}
                <LabelList
                  dataKey="countLabel"
                  position="right"
                  fill="#1E293B"
                  fontSize={12}
                  className="font-mono tabular-nums"
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Idempotency Audit Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3">
        <div className="flex items-center gap-3">
          <CheckCircle2
            className={`h-5 w-5 shrink-0 ${
              idempotency.isIdempotent ? "text-emerald-800" : "text-rose-800"
            }`}
          />
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <span>Bukti Audit Pembersihan Idempoten (cleanPlayers)</span>
              <span
                className={`rounded px-2 py-0.5 font-mono text-sm ${
                  idempotency.isIdempotent
                    ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-800"
                    : "border border-rose-500/30 bg-rose-500/15 text-rose-800"
                }`}
              >
                {idempotency.isIdempotent ? "LULUS (IDENTIK 100%)" : "GAGAL"}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-sm text-slate-600">
              cleanPlayers(raw) [{idempotency.firstPassCount} pemain] === cleanPlayers(cleanPlayers(raw)) [{idempotency.secondPassCount} pemain]
            </p>
          </div>
        </div>
        <div className="font-mono text-sm text-slate-600 tabular-nums">
          Duplikat dihapus: {audit.duplicateIdsRemoved} | Kolom diaudit: {audit.totalColumns}
        </div>
      </div>

      {/* Interactive Player Table */}
      <div className="rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Tabel Semua Pemain ({filteredAndSorted.length} cocok)
            </h3>
            <p className="text-sm text-slate-600">
              Klik judul kolom untuk mengurutkan. Tabel memuat paling banyak 100 pemain; unduh data untuk melihat semua {rows.length} pemain.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap rounded-lg border border-line bg-page p-0.5 font-mono text-sm">
              {(["ALL", "FW", "MF", "DF", "GK", "SUB"] as const).map((pos) => (
                <button
                  key={pos}
                  aria-pressed={posFilter === pos}
                  onClick={() => setPosFilter(pos)}
                  className={`rounded px-2.5 py-1 transition-colors ${
                    posFilter === pos
                      ? "bg-blue-500/20 text-blue-800"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {pos === "ALL" ? "Semua" : POSITION_NAMES_ID[pos]}
                </button>
              ))}
            </div>
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-3 top-2 h-4 w-4 text-slate-600" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari pemain / klub..."
                aria-label="Cari pemain atau klub"
                className="w-full rounded-lg border border-line bg-page py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-500 focus:border-blue-600"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-page/60 text-slate-600">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    aria-sort={
                      sortKey !== col.key
                        ? undefined
                        : sortAsc
                          ? "ascending"
                          : "descending"
                    }
                    className={`whitespace-nowrap px-3 py-2.5 font-medium ${
                      col.align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-slate-900"
                    >
                      {col.label}
                      <ArrowDownUp className="h-3 w-3 opacity-50" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredAndSorted.slice(0, 100).map((row) => (
                <tr
                  key={row.understat_id}
                  className="transition-colors hover:bg-slate-100"
                >
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">
                    {row.player_name}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                    {row.team_title}
                  </td>
                  <td className="px-3 py-2 font-mono text-sm">
                    <span
                      className="rounded border border-line bg-page px-1.5 py-0.5 text-xs"
                      style={{ color: POSITION_COLORS[row.primary_position] }}
                    >
                      {row.primary_position}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                    {row.games}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                    {row.minutes}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-slate-900">
                    {row.goals}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                    {row.assists}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                    {row.shots}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                    {row.key_passes}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-blue-800">
                    {row.xg.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-blue-800">
                    {row.xa.toFixed(2)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono tabular-nums ${
                      row.xg_overperformance >= 0
                        ? "text-emerald-800"
                        : "text-rose-800"
                    }`}
                  >
                    {row.xg_overperformance >= 0 ? "+" : ""}
                    {row.xg_overperformance.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-800">
                    {row.goals_per_90.toFixed(2)}
                  </td>
                </tr>
              ))}
              {filteredAndSorted.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="px-3 py-6 text-slate-700">
                    Tidak ada pemain yang cocok. Periksa ejaan atau pilih posisi lain.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
