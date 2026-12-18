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
  DF: "#06B6D4",
  MF: "#10B981",
  FW: "#F59E0B",
  GK: "#F43F5E",
  SUB: "#94A3B8",
};

const POSITION_NAMES_ID: Record<PrimaryPosition, string> = {
  DF: "Bek (DF)",
  MF: "Gelandang (MF)",
  FW: "Penyerang (FW)",
  GK: "Kiper (GK)",
  SUB: "Pengganti (SUB)",
};

// "Julian Alvarez" must match "Julián Álvarez"; ø has no NFD decomposition.
function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ø/g, "o");
}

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
    { key: "primary_position", label: "Pos", align: "left" },
    { key: "games", label: "Main", align: "right" },
    { key: "minutes", label: "Menit", align: "right" },
    { key: "goals", label: "Gol", align: "right" },
    { key: "assists", label: "Ast", align: "right" },
    { key: "shots", label: "Shots", align: "right" },
    { key: "key_passes", label: "KP", align: "right" },
    { key: "xg", label: "xG", align: "right" },
    { key: "xa", label: "xA", align: "right" },
    { key: "xg_overperformance", label: "Gol - xG", align: "right" },
    { key: "goals_per_90", label: "G/90", align: "right" },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Pemain Aktif (minutes &gt; 0)</span>
            <Users className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">
            {kpis.totalPlayers}
          </div>
          <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
            {kpis.filteredOut} pemain cadangan (0 menit) disaring keluar
          </p>
        </div>

        <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Validitas Data Pemain</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-400">
            {kpis.validityPct}%
          </div>
          <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
            {audit.totalCells - audit.missingCells}/{audit.totalCells} sel valid
          </p>
        </div>

        <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Top Skor La Liga</span>
            <TrendingUp className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 truncate text-lg font-bold text-white">
            {kpis.topScorerName}
          </div>
          <p className="mt-1 font-mono text-xs text-cyan-400 tabular-nums">
            {kpis.topScorerMeta}
          </p>
        </div>

        <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Overperformer xG Tertinggi</span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 truncate text-lg font-bold text-white">
            {kpis.topOverName}
          </div>
          <p className="mt-1 font-mono text-xs tabular-nums text-emerald-400">
            {kpis.topOverVal} gol di atas xG
          </p>
        </div>
      </div>

      {/* Grafik 1: Komposisi Posisi Pemain (Horizontal Bar Chart, X-Axis starts at 0) */}
      <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Grafik 1 — Komposisi Posisi Pemain Aktif La Liga (minutes &gt; 0)
            </h2>
            <p className="text-xs text-slate-400">
              Distribusi pemain per posisi utama (DF, MF, FW, GK; SUB = hanya tampil sebagai pengganti) dengan sumbu X dimulai dari 0 untuk proporsi jujur.
            </p>
          </div>
          <span className="rounded border border-[#1F2A3C] bg-[#0B0F17] px-2.5 py-1 font-mono text-xs text-slate-300 tabular-nums">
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
                stroke="#1F2A3C"
                strokeDasharray="3 3"
                horizontal={false}
              />
              <XAxis
                type="number"
                domain={[0, "dataMax + 20"]}
                stroke="#94A3B8"
                fontSize={11}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={110}
                stroke="#E2E8F0"
                fontSize={11}
              />
              <Tooltip
                cursor={{ fill: "#1A2333" }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const item = payload[0].payload as (typeof positionData)[number];
                  return (
                    <div className="rounded-md border border-[#1F2A3C] bg-[#0B0F17] p-2.5 text-xs shadow-lg">
                      <div className="font-semibold text-white">{item.label}</div>
                      <div className="mt-1 font-mono text-cyan-400 tabular-nums">
                        Jumlah: {item.count} pemain ({item.pct}%)
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">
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
                  fill="#E2E8F0"
                  fontSize={11}
                  className="font-mono tabular-nums"
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Idempotency Audit Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#1F2A3C] bg-[#131A26] px-4 py-3">
        <div className="flex items-center gap-3">
          <CheckCircle2
            className={`h-5 w-5 shrink-0 ${
              idempotency.isIdempotent ? "text-emerald-400" : "text-rose-400"
            }`}
          />
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <span>Bukti Audit Pembersihan Idempoten (cleanPlayers)</span>
              <span
                className={`rounded px-2 py-0.5 font-mono text-xs ${
                  idempotency.isIdempotent
                    ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                    : "border border-rose-500/30 bg-rose-500/15 text-rose-400"
                }`}
              >
                {idempotency.isIdempotent ? "LULUS (IDENTIK 100%)" : "GAGAL"}
              </span>
            </div>
            <p className="mt-0.5 font-mono text-xs text-slate-400">
              cleanPlayers(raw) [{idempotency.firstPassCount} pemain] === cleanPlayers(cleanPlayers(raw)) [{idempotency.secondPassCount} pemain]
            </p>
          </div>
        </div>
        <div className="font-mono text-xs text-slate-400 tabular-nums">
          Duplikat dihapus: {audit.duplicateIdsRemoved} | Kolom diaudit: {audit.totalColumns}
        </div>
      </div>

      {/* Interactive Player Table */}
      <div className="rounded-lg border border-[#1F2A3C] bg-[#131A26]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2A3C] px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Inspektor Dataset Pemain Individu La Liga ({filteredAndSorted.length} ditampilkan)
            </h3>
            <p className="text-xs text-slate-400">
              Menampilkan 100 teratas sesuai urutan & filter aktif. Unduh CSV untuk seluruh {rows.length} baris.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-[#1F2A3C] bg-[#0B0F17] p-0.5 font-mono text-xs">
              {(["ALL", "FW", "MF", "DF", "GK", "SUB"] as const).map((pos) => (
                <button
                  key={pos}
                  onClick={() => setPosFilter(pos)}
                  className={`rounded px-2.5 py-1 transition-colors ${
                    posFilter === pos
                      ? "bg-cyan-500/20 text-cyan-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {pos === "ALL" ? "Semua" : pos}
                </button>
              ))}
            </div>
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-3 top-2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari pemain / klub..."
                aria-label="Cari pemain atau klub"
                className="w-full rounded-md border border-[#1F2A3C] bg-[#0B0F17] py-1.5 pl-9 pr-3 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#1F2A3C] bg-[#0B0F17]/60 text-slate-400">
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
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-white"
                    >
                      {col.label}
                      <ArrowDownUp className="h-3 w-3 opacity-50" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2A3C]">
              {filteredAndSorted.slice(0, 100).map((row) => (
                <tr
                  key={row.understat_id}
                  className="transition-colors hover:bg-[#1A2333]"
                >
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-white">
                    {row.player_name}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-300">
                    {row.team_title}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">
                    <span
                      className="rounded border border-[#1F2A3C] bg-[#0B0F17] px-1.5 py-0.5 text-[11px]"
                      style={{ color: POSITION_COLORS[row.primary_position] }}
                    >
                      {row.primary_position}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-300">
                    {row.games}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-300">
                    {row.minutes}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-white">
                    {row.goals}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-300">
                    {row.assists}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-300">
                    {row.shots}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-300">
                    {row.key_passes}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-cyan-400">
                    {row.xg.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-cyan-300">
                    {row.xa.toFixed(2)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono tabular-nums ${
                      row.xg_overperformance >= 0
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }`}
                  >
                    {row.xg_overperformance >= 0 ? "+" : ""}
                    {row.xg_overperformance.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-300">
                    {row.goals_per_90.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
