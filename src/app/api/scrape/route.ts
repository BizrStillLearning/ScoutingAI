import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { trainGaussianNBFromDataset } from "@/lib/analytics/classifier";
import { runUnderstatPlayerScraper } from "@/lib/scraper/understat";

const sha256 = (text: string) => createHash("sha256").update(text).digest();

// shortcut: one scrape at a time per server process, use a shared lock when running several instances
let isRunning = false;

export async function POST(req: NextRequest) {
  const token = process.env.SCRAPE_TOKEN;
  if (token) {
    const expected = `Bearer ${encodeURIComponent(token)}`;
    const received = req.headers.get("authorization") ?? "";
    if (!timingSafeEqual(sha256(received), sha256(expected))) {
      return NextResponse.json(
        { error: "SCRAPE_TOKEN salah atau tidak disertakan." },
        { status: 401 }
      );
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      {
        error:
          "Scrape lewat web dinonaktifkan. Isi SCRAPE_TOKEN di .env.local, atau jalankan `npm run scrape`.",
      },
      { status: 503 }
    );
  }

  if (isRunning) {
    return NextResponse.json(
      { error: "Scraping lain masih berjalan." },
      { status: 409 }
    );
  }
  isRunning = true;
  try {
    const scrapeResult = await runUnderstatPlayerScraper();
    const { metrics } = trainGaussianNBFromDataset(scrapeResult.rows, 2025);

    return NextResponse.json({
      status: scrapeResult.status,
      source_url: scrapeResult.source_url,
      rows_scraped: scrapeResult.rows_scraped,
      filtered_out_inactive: scrapeResult.filtered_out_inactive,
      audit: scrapeResult.audit,
      supabase_synced: scrapeResult.supabase_synced,
      notes: scrapeResult.notes,
      model_retrained: {
        accuracy: metrics.accuracy,
        precisionPPV: metrics.precisionPPV,
        recall: metrics.recall,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Gagal menjalankan proses scraping Understat",
        detail: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  } finally {
    isRunning = false;
  }
}
