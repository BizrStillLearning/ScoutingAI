"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  Cpu,
  Download,
  GitBranch,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Search,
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
import { ScoutTab } from "./ScoutTab";
import { UnivariateTab } from "./UnivariateTab";
import { BivariateTab } from "./BivariateTab";
import { DEFAULT_PROBABILITY_PARAMS, ProbabilityTab } from "./ProbabilityTab";
import { ClassifierTab } from "./ClassifierTab";

type TabId = "scout" | "overview" | "univariate" | "bivariate" | "probability" | "classifier";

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
  const [activeTab, setActiveTab] = useState<TabId>("scout");
  const [probabilityParams, setProbabilityParams] = useState(
    DEFAULT_PROBABILITY_PARAMS
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isScraping, setIsScraping] = useState(false);
  const [scrapeMessage, setScrapeMessage] = useState<string | null>(null);

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const menuButton = menuButtonRef.current;
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileNavOpen(false);
    };
    closeButtonRef.current?.focus();
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      menuButton?.focus();
    };
  }, [mobileNavOpen]);

  const navItems: { id: TabId; label: string; icon: React.ReactNode; subtitle: string }[] = [
    {
      id: "scout",
      label: "Cari Pemain",
      subtitle: "Temukan pemain sesuai kebutuhan",
      icon: <Search className="h-4 w-4" />,
    },
    {
      id: "overview",
      label: "Ringkasan Liga",
      subtitle: "Angka utama dan tabel pemain",
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: "univariate",
      label: "Sebaran Statistik",
      subtitle: "Lab univariat dan outlier",
      icon: <BarChart3 className="h-4 w-4" />,
    },
    {
      id: "bivariate",
      label: "Hubungan Statistik",
      subtitle: "Lab bivariat dan regresi",
      icon: <GitBranch className="h-4 w-4" />,
    },
    {
      id: "probability",
      label: "Peluang dan Simulasi",
      subtitle: "Lab probabilitas, LLN, dan Bayes",
      icon: <Sigma className="h-4 w-4" />,
    },
    {
      id: "classifier",
      label: "Penilai Pemain AI",
      subtitle: "Perkirakan peluang mencetak gol",
      icon: <Cpu className="h-4 w-4" />,
    },
  ];

  async function handleScrapeAndRefresh() {
    setIsScraping(true);
    setScrapeMessage("Mengambil data pemain terbaru...");
    try {
      let scrapeRes = await fetch("/api/scrape", { method: "POST" });
      if (scrapeRes.status === 401) {
        const token = window.prompt("Masukkan SCRAPE_TOKEN untuk memperbarui data:");
        if (!token) {
          setScrapeMessage("Pembaruan dibatalkan. Data tidak berubah.");
          return;
        }
        scrapeRes = await fetch("/api/scrape", {
          method: "POST",
          headers: { Authorization: `Bearer ${encodeURIComponent(token)}` },
        });
      }
      // A proxy timeout answers with HTML, not JSON.
      const scrapeJson = await scrapeRes.json().catch(() => ({}));
      if (!scrapeRes.ok) {
        throw new Error(
          `Data belum bisa diperbarui, jadi data lama tetap dipakai. ${scrapeJson.detail ?? scrapeJson.error ?? ""}`
        );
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
          label: "Data dari database",
          cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-800",
        }
      : data.metadata.status === "success"
        ? {
            label: "Data terbaru",
            cls: "border-blue-500/40 bg-blue-500/15 text-blue-800",
          }
        : {
            label: "Data tersimpan",
            cls: "border-amber-500/40 bg-amber-500/15 text-amber-800",
          };

  return (
    <div className="flex min-h-screen bg-page text-slate-800">
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-line bg-surface transition-transform duration-150 lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "invisible -translate-x-full lg:visible"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-blue-500/40 bg-blue-500/15 text-blue-800">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-900">
                ScoutingAI
              </div>
              <div className="font-mono text-xs text-slate-600">
                Pemain La Liga
              </div>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-3 text-slate-600 hover:text-slate-900 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Menu utama" className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <React.Fragment key={item.id}>
              {item.id === "overview" && (
                <p className="px-3 pb-1 pt-4 text-xs font-semibold text-slate-600">
                  Lab statistik (lanjutan)
                </p>
              )}
              <button
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                  window.scrollTo(0, 0);
                }}
                className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                  isActive
                    ? "border border-blue-500/40 bg-blue-500/10 text-slate-900"
                    : "border border-transparent text-slate-600 hover:bg-surface hover:text-slate-800"
                }`}
              >
                <span className={`mt-0.5 ${isActive ? "text-blue-800" : "text-slate-600"}`}>
                  {item.icon}
                </span>
                <div>
                  <div className="text-sm font-semibold">{item.label}</div>
                  <div className="text-xs text-slate-600">{item.subtitle}</div>
                </div>
              </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="border-t border-line p-3 text-xs text-slate-600">
          <div className="font-mono text-slate-600">
            {data.rows.length} pemain
          </div>
          <div>Sumber data: Understat</div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-72">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              ref={menuButtonRef}
              onClick={() => setMobileNavOpen(true)}
              aria-expanded={mobileNavOpen}
              className="rounded-lg border border-line bg-surface p-3 text-slate-700 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-semibold text-slate-900">
                  Pencarian & Analisis Pemain La Liga
                </h1>
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-xs font-medium ${sourceBadge.cls}`}
                >
                  {sourceBadge.label}
                </span>
              </div>
              <p className="font-mono text-xs text-slate-600 tabular-nums">
                Data per:{" "}
                {new Date(data.metadata.scraped_at).toLocaleDateString("id-ID", {
                  dateStyle: "long",
                  timeZone: "Asia/Jakarta",
                })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleScrapeAndRefresh}
              disabled={isScraping}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/15 min-h-11 px-3 py-1.5 text-sm font-medium text-blue-800 transition-colors hover:bg-blue-500/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isScraping ? "animate-spin" : ""}`} />
              {isScraping ? "Memperbarui..." : "Perbarui data"}
            </button>
            <a
              href="/api/dataset?format=csv"
              download="laliga_players.csv"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface min-h-11 px-3 py-1.5 text-sm font-medium text-slate-800 transition-colors hover:border-slate-600 hover:text-slate-900"
            >
              <Download className="h-3.5 w-3.5 text-emerald-800" />
              Unduh data (CSV)
            </a>
          </div>
        </header>

        {scrapeMessage && (
          <div className="flex items-center justify-between gap-3 border-b border-line bg-blue-50 px-4 py-2 text-sm text-blue-900">
            <p role="status">{scrapeMessage}</p>
            <button
              type="button"
              onClick={() => setScrapeMessage(null)}
              className="rounded-lg p-3 hover:bg-blue-100"
              aria-label="Tutup pesan"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <main className="flex-1 p-4 md:p-6">
          {/* Stays mounted so the search survives a visit to another tab */}
          <div hidden={activeTab !== "scout"}>
            <ScoutTab rows={data.rows} />
          </div>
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
            <ClassifierTab metrics={data.modelMetrics} rows={data.rows} />
          )}
        </main>
      </div>
    </div>
  );
}
