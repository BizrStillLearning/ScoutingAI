import dotenv from "dotenv";
import path from "node:path";
import { runUnderstatPlayerScraper } from "../src/lib/scraper/understat";

// Load .env.local first, with fallback to .env
dotenv.config({ path: path.join(process.cwd(), ".env.local") });
dotenv.config({ path: path.join(process.cwd(), ".env") });

async function main() {
  const seasonArg = process.argv[2];
  console.log(
    `[ScoutingAI Player Scraper] Mengambil data pemain aktif La Liga (minutes > 0) dari Understat${
      seasonArg ? ` (musim ${seasonArg})` : ""
    }...`
  );

  const result = await runUnderstatPlayerScraper(seasonArg);
  console.log(
    JSON.stringify(
      {
        status: result.status,
        source_url: result.source_url,
        season: result.season,
        active_players_scraped: result.rows_scraped,
        filtered_out_inactive: result.filtered_out_inactive,
        validity_pct: result.audit.validityPct,
        missing_cells: result.audit.missingCells,
        supabase_synced: result.supabase_synced,
        csv_path: result.csv_path,
        notes: result.notes,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("[ScoutingAI Player Scraper] Fatal error:", err);
  process.exitCode = 1;
});
