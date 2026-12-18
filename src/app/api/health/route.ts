import { NextResponse } from "next/server";
import { loadDataset } from "@/lib/dataset-store";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  const configured = isSupabaseConfigured();
  let supabaseConnected = false;

  if (configured) {
    try {
      const supabase = getSupabaseAdmin();
      if (supabase) {
        const { error } = await supabase
          .from("laliga_players")
          .select("id")
          .limit(1);
        supabaseConnected = !error;
      }
    } catch {
      supabaseConnected = false;
    }
  }

  const dataset = await loadDataset();

  return NextResponse.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    supabase: {
      configured,
      connected: supabaseConnected,
    },
    dataset: {
      source: dataset.source,
      rows: dataset.rows.length,
      lastScrapedAt: dataset.metadata.scraped_at,
      sourceUrl: dataset.metadata.source_url,
    },
  });
}
