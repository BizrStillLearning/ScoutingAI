"use client";

import React, { useState } from "react";
import {
  Activity,
  BarChart3,
  Cpu,
  Download,
  GitBranch,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Sigma,
  X,
} from "lucide-react";
import type {
  BivariateAnalysisResult,
  BayesContingencyResult,
  CleanPlayerRow,
  DataQualityAudit,
  DistributionFittingResult,
  GaussianNBMetrics,
  IdempotencyVerification,
  UnivariateVariableStats,
} from "@/lib/analytics/types";
import type { DatasetMetadata } from "@/lib/dataset-store";
import { OverviewTab } from "./OverviewTab";
import { UnivariateTab } from "./UnivariateTab";
import { BivariateTab } from "./BivariateTab";
import { DEFAULT_PROBABILITY_PARAMS, ProbabilityTab } from "./ProbabilityTab";
import { ClassifierTab } from "./ClassifierTab";

type TabId = "overview" | "univariate" | "bivariate" | "probability" | "classifier";

export interface DashboardInitialData {
  source: "supabase" | "csv_fallback";
  metadata: DatasetMetadata;
  rows: CleanPlayerRow[];
  audit: DataQualityAudit;
  idempotency: IdempotencyVerification;
  univariate: UnivariateVariableStats[];
  bivariate: BivariateAnalysisResult;
  distributions: DistributionFittingResult;
  contingency: BayesContingencyResult;
  modelMetrics: GaussianNBMetrics;
}

export function DashboardClient({ initial }: { initial: DashboardInitialData }) {
  const [data, setData] = useState<DashboardInitialData>(initial);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [probabilityParams, setProbabilityParams] = useState(
    DEFAULT_PROBABILITY_PARAMS
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isScraping, setIsScraping] = useState(false);
  const [scrapeMessage, setScrapeMessage] = useState<string | null>(null);

  const navItems: { id: TabId; label: string; icon: React.ReactNode; subtitle: string }[] = [
    {
      id: "overview",
      label: "Ringkasan & Pemain",
      subtitle: "Posisi, KPI & Idempotensi",
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: "univariate",
      label: "Lab Univariat & Outlier",
      subtitle: "Histogram Gol, Tukey & Audit",
      icon: <BarChart3 className="h-4 w-4" />,
    },
    {
      id: "bivariate",
      label: "Lab Bivariat & Regresi",
      subtitle: "Heatmap 7×7, Scatter & OLS",
      icon: <GitBranch className="h-4 w-4" />,
    },
    {
      id: "probability",
      label: "Probabilitas & LLN",
      subtitle: "PMF Gol, Monte Carlo & Bayes",
      icon: <Sigma className="h-4 w-4" />,
    },
    {
      id: "classifier",
      label: "ScoutPulse AI & API",
      subtitle: "GaussianNBScratch & Zod 422",
      icon: <Cpu className="h-4 w-4" />,
    },
  ];

  async function handleScrapeAndRefresh() {
    setIsScraping(true);
    setScrapeMessage("Mengambil data pemain aktif La Liga (minutes > 0) dari Understat...");
    try {
      let scrapeRes = await fetch("/api/scrape", { method: "POST" });
      if (scrapeRes.status === 401) {
        const token = window.prompt("Masukkan SCRAPE_TOKEN untuk memperbarui data:");
        if (token) {
          scrapeRes = await fetch("/api/scrape", {
            method: "POST",
            headers: { Authorization: `Bearer ${encodeURIComponent(token)}` },
          });
        }
      }
      const scrapeJson = await scrapeRes.json();
      if (!scrapeRes.ok) {
        throw new Error(scrapeJson.detail ?? scrapeJson.error);
      }

      const [dsRes, uniRes, biRes, distRes, bayesRes, modRes] =
        await Promise.all([
          fetch("/api/dataset"),
          fetch("/api/analytics/univariate"),
          fetch("/api/analytics/bivariate"),
          fetch("/api/analytics/distributions"),
          fetch("/api/analytics/bayes", { method: "POST" }),
          fetch("/api/model/metrics"),
        ]);

      if (
        [dsRes, uniRes, biRes, distRes, bayesRes, modRes].some(
          (res) => !res.ok
        )
      ) {
        throw new Error(
          "Dataset diperbarui, tetapi gagal memuat ulang analitik. Muat ulang halaman."
        );
      }

      const [ds, uni, bi, dist, bayes, mod] = await Promise.all([
        dsRes.json(),
        uniRes.json(),
        biRes.json(),
        distRes.json(),
        bayesRes.json(),
        modRes.json(),
      ]);

      setData({
        source: ds.source,
        metadata: ds.metadata,
        rows: ds.rows,
        audit: ds.audit,
        idempotency: ds.idempotency,
        univariate: uni.variables,
        bivariate: bi,
        distributions: dist,
        contingency: bayes.contingency,
        modelMetrics: mod.metrics,
      });

      setScrapeMessage(
        scrapeJson.notes || `Berhasil memperbarui ${ds.rows.length} pemain aktif.`
      );
    } catch (err) {
      setScrapeMessage(
        err instanceof Error ? err.message : "Gagal memperbarui dataset pemain."
      );
    } finally {
      setIsScraping(false);
    }
  }

  const sourceBadge =
    data.source === "supabase"
      ? {
          label: "Supabase Synced",
          cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
        }
      : data.metadata.status === "success"
        ? {
            label: "Understat Live",
            cls: "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
          }
        : {
            label: "CSV Snapshot",
            cls: "border-amber-500/40 bg-amber-500/15 text-amber-300",
          };

  return (
    <div className="flex min-h-screen bg-[#0B0F17] text-slate-200">
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-[#1F2A3C] bg-[#0B0F17] transition-transform duration-150 lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#1F2A3C] px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-cyan-500/40 bg-cyan-500/15 text-cyan-400">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">
                ScoutingAI
              </div>
              <div className="font-mono text-[10px] text-slate-400">
                LA LIGA PLAYERS
              </div>
            </div>
          </div>
          <button
            onClick={() => setMobileNavOpen(false)}
            className="rounded p-1 text-slate-400 hover:text-white lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                  isActive
                    ? "border border-cyan-500/40 bg-cyan-500/10 text-white"
                    : "border border-transparent text-slate-400 hover:bg-[#131A26] hover:text-slate-200"
                }`}
              >
                <span className={`mt-0.5 ${isActive ? "text-cyan-400" : "text-slate-500"}`}>
                  {item.icon}
                </span>
                <div>
                  <div className="text-xs font-semibold">{item.label}</div>
                  <div className="text-[11px] text-slate-500">{item.subtitle}</div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#1F2A3C] p-3 text-[11px] text-slate-500">
          <div className="font-mono text-slate-400">
            Populasi: {data.rows.length} Pemain Aktif
          </div>
          <div>Understat · Pure TypeScript</div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2A3C] bg-[#0B0F17]/95 px-4 py-3 backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md border border-[#1F2A3C] bg-[#131A26] p-1.5 text-slate-300 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm font-semibold text-white">
                  Analitik Statistik & Scouting Pemain Individu La Liga (minutes &gt; 0)
                </h1>
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${sourceBadge.cls}`}
                >
                  {sourceBadge.label}
                </span>
              </div>
              <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                Data per:{" "}
                {new Date(data.metadata.scraped_at).toLocaleString("id-ID", {
                  timeZone: "Asia/Jakarta",
                })}{" "}
                WIB
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleScrapeAndRefresh}
              disabled={isScraping}
              className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-300 transition-colors hover:bg-cyan-500/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isScraping ? "animate-spin" : ""}`} />
              {isScraping ? "Memperbarui..." : "Scrape & Update Pemain"}
            </button>
            <a
              href="/api/dataset?format=csv"
              download="laliga_players.csv"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#1F2A3C] bg-[#131A26] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              Download CSV
            </a>
          </div>
        </header>

        {scrapeMessage && (
          <div className="border-b border-[#1F2A3C] bg-[#131A26] px-4 py-2 text-xs text-cyan-300">
            <span className="font-mono">[Status]</span> {scrapeMessage}
          </div>
        )}

        <main className="flex-1 p-4 md:p-6">
          {activeTab === "overview" && (
            <OverviewTab
              rows={data.rows}
              audit={data.audit}
              idempotency={data.idempotency}
            />
          )}
          {activeTab === "univariate" && (
            <UnivariateTab variables={data.univariate} rows={data.rows} />
          )}
          {activeTab === "bivariate" && <BivariateTab data={data.bivariate} />}
          {activeTab === "probability" && (
            <ProbabilityTab
              distributions={data.distributions}
              contingency={data.contingency}
              params={probabilityParams}
              onParamsChange={setProbabilityParams}
            />
          )}
          {activeTab === "classifier" && (
            <ClassifierTab metrics={data.modelMetrics} />
          )}
        </main>
      </div>
    </div>
  );
}
