import fs from "node:fs";
import path from "node:path";
import { cleanPlayers, verifyPlayersIdempotency } from "./analytics/cleaning";
import type {
  CleanPlayerRow,
  DataQualityAudit,
  IdempotencyVerification,
  RawPlayerInput,
} from "./analytics/types";
import { getSupabaseAdmin, isSupabaseConfigured } from "./supabase";

const DATA_DIR = path.join(process.cwd(), "data");
export const CSV_PATH = path.join(DATA_DIR, "laliga_players.csv");
export const METADATA_PATH = path.join(DATA_DIR, "metadata.json");

export interface DatasetMetadata {
  source: "supabase" | "csv_fallback";
  source_url: string;
  season: string;
  scraped_at: string;
  status: "success" | "partial" | "fallback" | "error";
  rows_count: number;
  notes: string;
}

export interface LoadedDataset {
  rows: CleanPlayerRow[];
  audit: DataQualityAudit;
  idempotency: IdempotencyVerification;
  source: "supabase" | "csv_fallback";
  metadata: DatasetMetadata;
}

const CSV_HEADERS: (keyof CleanPlayerRow)[] = [
  "season",
  "understat_id",
  "player_name",
  "team_title",
  "position_raw",
  "primary_position",
  "games",
  "minutes",
  "goals",
  "assists",
  "shots",
  "key_passes",
  "yellow_cards",
  "red_cards",
  "npg",
  "xg",
  "xa",
  "npxg",
  "xg_chain",
  "xg_buildup",
  "xg_overperformance",
  "goals_per_90",
  "xg_per_90",
  "shots_per_90",
  "shot_conversion_pct",
  "source_url",
  "scraped_at",
];

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function serializeRowsToCsv(rows: CleanPlayerRow[]): string {
  const lines = [CSV_HEADERS.join(",")];
  for (const row of rows) {
    lines.push(CSV_HEADERS.map((h) => escapeCsvCell(row[h])).join(","));
  }
  return lines.join("\n") + "\n";
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

export function parseCsvToRawRows(csvText: string): RawPlayerInput[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const rows: RawPlayerInput[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      record[headers[c]] = values[c] ?? "";
    }
    rows.push(record as unknown as RawPlayerInput);
  }
  return rows;
}

export function saveDatasetLocally(
  rows: CleanPlayerRow[],
  metadata: Omit<DatasetMetadata, "rows_count">
): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CSV_PATH, serializeRowsToCsv(rows), "utf8");
  const fullMeta: DatasetMetadata = {
    ...metadata,
    rows_count: rows.length,
  };
  fs.writeFileSync(METADATA_PATH, JSON.stringify(fullMeta, null, 2), "utf8");
}

export function readLocalMetadata(): DatasetMetadata | null {
  try {
    if (!fs.existsSync(METADATA_PATH)) return null;
    const raw = fs.readFileSync(METADATA_PATH, "utf8");
    return JSON.parse(raw) as DatasetMetadata;
  } catch {
    return null;
  }
}

/**
 * Loads the latest season's active players from Supabase first (if configured & populated),
 * then falls back to local `data/laliga_players.csv`,
 * and throws when neither holds data: the dashboard must never show invented players.
 */
export async function loadDataset(): Promise<LoadedDataset> {
  const localMeta = readLocalMetadata();

  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabaseAdmin();
      if (supabase) {
        const { data: latest } = await supabase
          .from("laliga_players")
          .select("season")
          .order("season", { ascending: false })
          .limit(1)
          .maybeSingle();
        const { data, error } = await supabase
          .from("laliga_players")
          .select("*")
          .eq("season", latest?.season ?? "")
          .gt("minutes", 0)
          .order("goals", { ascending: false })
          .limit(1000);

        if (!error && data && data.length > 0) {
          const rawRows = data as RawPlayerInput[];
          const { rows, audit } = cleanPlayers(rawRows);
          const idempotency = verifyPlayersIdempotency(rawRows);
          return {
            rows,
            audit,
            idempotency,
            source: "supabase",
            metadata: {
              source: "supabase",
              source_url:
                rows[0]?.source_url ?? "https://understat.com/league/La_liga",
              season: rows[0]?.season ?? "2024",
              scraped_at: rows[0]?.scraped_at ?? new Date().toISOString(),
              status: "success",
              rows_count: rows.length,
              notes: "Loaded from Supabase laliga_players",
            },
          };
        }
      }
    } catch {
      // Fall through to local CSV fallback
    }
  }

  if (fs.existsSync(CSV_PATH)) {
    const csvText = fs.readFileSync(CSV_PATH, "utf8");
    const rawRows = parseCsvToRawRows(csvText);
    if (rawRows.length > 0) {
      const { rows, audit } = cleanPlayers(rawRows);
      const idempotency = verifyPlayersIdempotency(rawRows);
      return {
        rows,
        audit,
        idempotency,
        source: "csv_fallback",
        metadata: localMeta ?? {
          source: "csv_fallback",
          source_url:
            rows[0]?.source_url ?? "https://understat.com/league/La_liga",
          season: rows[0]?.season ?? "2024",
          scraped_at: rows[0]?.scraped_at ?? new Date().toISOString(),
          status: "fallback",
          rows_count: rows.length,
          notes: "Loaded from local data/laliga_players.csv",
        },
      };
    }
  }

  throw new Error(
    "Dataset pemain tidak tersedia. Jalankan `npm run scrape` untuk mengambil data asli."
  );
}

export async function syncPlayersToSupabase(
  rows: CleanPlayerRow[],
  audit: DataQualityAudit,
  status: "success" | "partial" | "fallback" | "error",
  notes: string,
  sourceUrl = "https://understat.com/league/La_liga"
): Promise<{ synced: boolean; error?: string }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { synced: false, error: "Supabase credentials not configured" };
  }

  try {
    if (rows.length > 0) {
      // Batch upsert in chunks of 200 for reliability
      const chunkSize = 200;
      for (let i = 0; i < rows.length; i += chunkSize) {
        const chunk = rows.slice(i, i + chunkSize);
        const { error: upsertError } = await supabase
          .from("laliga_players")
          .upsert(chunk, { onConflict: "season,understat_id" });

        if (upsertError) {
          return { synced: false, error: upsertError.message };
        }
      }
    }

    await supabase.from("scrape_logs").insert({
      source_url: sourceUrl,
      status,
      rows_scraped: rows.length,
      missing_cells: audit.missingCells,
      validity_pct: audit.validityPct,
      notes,
    });

    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      error: err instanceof Error ? err.message : "Unknown Supabase sync error",
    };
  }
}

export async function logClassificationToSupabase(entry: {
  input_payload: Record<string, unknown>;
  prediction: string;
  p_positive: number;
  p_negative: number;
  http_status: number;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  try {
    await supabase.from("classification_logs").insert(entry);
  } catch {
    // Non-blocking audit log
  }
}
