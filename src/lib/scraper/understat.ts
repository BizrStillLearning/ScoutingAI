import { chromium } from "playwright";
import { cleanPlayers } from "../analytics/cleaning";
import type {
  CleanPlayerRow,
  DataQualityAudit,
  RawPlayerInput,
} from "../analytics/types";
import {
  CSV_PATH,
  saveDatasetLocally,
  syncPlayersToSupabase,
} from "../dataset-store";

export interface UnderstatScrapeResult {
  status: "success" | "partial" | "fallback" | "error";
  source_url: string;
  season: string;
  rows_scraped: number;
  filtered_out_inactive: number;
  audit: DataQualityAudit;
  supabase_synced: boolean;
  csv_path: string;
  notes: string;
  rows: CleanPlayerRow[];
}

const BASE_URL = "https://understat.com/league/La_liga";
const DEFAULT_SEASON = "2024";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36";

/**
 * Decodes Understat hex-escaped string literals (\xXX) inside JSON.parse('...')
 */
function decodeUnderstatHexString(encoded: string): string {
  return encoded.replace(/\\x([0-9A-Fa-f]{2})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16))
  );
}

/** Understat HTML-escapes names, e.g. "Eto&#039;o". */
function decodeEntities(text: string): string {
  return text
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}

/**
 * Extracts `playersData = JSON.parse('...')` from Understat HTML.
 */
export function extractPlayersFromHtml(
  html: string,
  season: string,
  sourceUrl: string,
  scrapedAt: string
): RawPlayerInput[] {
  const match = html.match(/playersData\s*=\s*JSON\.parse\('([^']+)'\)/);
  if (!match || !match[1]) {
    return [];
  }

  const decoded = decodeUnderstatHexString(match[1]);
  const parsed = JSON.parse(decoded) as Record<string, unknown>[];
  if (!Array.isArray(parsed)) return [];

  return parsed.map((item) => ({
    ...(item as RawPlayerInput),
    player_name: decodeEntities(String(item.player_name ?? "")),
    season,
    source_url: sourceUrl,
    scraped_at: scrapedAt,
  }));
}

/**
 * Three-tier Understat scraper. Throws when every tier fails, leaving the saved dataset untouched:
 * Priority 1: Direct fetch + hex-escaped JSON.parse('...') decoding.
 * Priority 2: Playwright Chromium fallback evaluating window.playersData.
 * Priority 3: Wayback Machine copy of the same Understat page (real data, as of the capture date).
 */
export async function runUnderstatPlayerScraper(
  season = DEFAULT_SEASON
): Promise<UnderstatScrapeResult> {
  let targetUrl = `${BASE_URL}/${season}`;
  let scrapedAt = new Date().toISOString();

  let rawPlayers: RawPlayerInput[] = [];
  let status: UnderstatScrapeResult["status"] = "success";
  let notes = "";
  let failureReason = "";

  // Priority 1: Direct Fetch + JSON Decode
  try {
    const response = await fetch(targetUrl, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(20000),
    });

    if (response.ok) {
      const html = await response.text();
      const extracted = extractPlayersFromHtml(
        html,
        season,
        targetUrl,
        scrapedAt
      );
      if (extracted.length > 0) {
        rawPlayers = extracted;
        notes = `Prioritas 1 (Direct Fetch + Hex JSON Decode) berhasil mengekstrak ${extracted.length} total pemain dari Understat.`;
      } else {
        failureReason = "playersData tidak ditemukan pada HTML direct fetch.";
      }
    } else {
      failureReason = `HTTP ${response.status} ${response.statusText}`;
    }
  } catch (err) {
    failureReason =
      err instanceof Error ? err.message : "Direct fetch error";
  }

  // Priority 2: Playwright Fallback evaluating window.playersData
  if (rawPlayers.length === 0) {
    let browser;
    try {
      const headless = process.env.SCRAPE_HEADLESS !== "false";
      browser = await chromium.launch({
        headless,
        args: ["--disable-blink-features=AutomationControlled", "--no-sandbox"],
      });
      const context = await browser.newContext({
        userAgent: USER_AGENT,
        viewport: { width: 1440, height: 900 },
      });
      const page = await context.newPage();
      await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.waitForTimeout(2500);

      const evaluated = await page.evaluate(() => {
        const w = window as unknown as { playersData?: unknown[] };
        return Array.isArray(w.playersData) ? w.playersData : null;
      });

      if (evaluated && evaluated.length > 0) {
        rawPlayers = evaluated.map((item) => ({
          ...(item as RawPlayerInput),
          player_name: decodeEntities(
            String((item as RawPlayerInput).player_name ?? "")
          ),
          season,
          source_url: targetUrl,
          scraped_at: scrapedAt,
        }));
        notes = `Prioritas 2 (Playwright window.playersData) berhasil mengekstrak ${rawPlayers.length} total pemain dari Understat.`;
      }
    } catch (pwErr) {
      failureReason = `${failureReason} | Playwright: ${
        pwErr instanceof Error ? pwErr.message : "launch error"
      }`;
    } finally {
      if (browser) await browser.close().catch(() => undefined);
    }
  }

  // Priority 3: Wayback Machine snapshot nearest to the end of the season
  if (rawPlayers.length === 0) {
    try {
      const response = await fetch(
        `https://web.archive.org/web/${Number(season) + 1}0801id_/${targetUrl}`,
        { signal: AbortSignal.timeout(45000) }
      );
      const ts = response.url.match(
        /\/web\/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})id_\//
      );
      if (!response.ok || !ts) {
        throw new Error(`HTTP ${response.status}`);
      }
      const capturedAt = `${ts[1]}-${ts[2]}-${ts[3]}T${ts[4]}:${ts[5]}:${ts[6]}.000Z`;
      rawPlayers = extractPlayersFromHtml(
        await response.text(),
        season,
        response.url,
        capturedAt
      );
      if (rawPlayers.length === 0) {
        throw new Error("playersData tidak ditemukan pada arsip.");
      }
      status = "fallback";
      targetUrl = response.url;
      scrapedAt = capturedAt;
      notes = `Understat tidak menyajikan data saat ini. Memakai arsip asli Understat (Wayback Machine) per ${capturedAt.slice(0, 10)}: ${rawPlayers.length} pemain.`;
    } catch (archiveErr) {
      failureReason = `${failureReason} | Arsip: ${
        archiveErr instanceof Error ? archiveErr.message : "fetch error"
      }`;
    }
  }

  if (rawPlayers.length === 0) {
    const message = `Semua sumber Understat gagal (${failureReason}). Dataset tersimpan tidak diubah.`;
    await syncPlayersToSupabase(
      [],
      cleanPlayers([]).audit,
      "error",
      message,
      targetUrl
    );
    throw new Error(message);
  }

  const { rows, audit } = cleanPlayers(rawPlayers);

  saveDatasetLocally(rows, {
    source: "csv_fallback",
    source_url: targetUrl,
    season: rows[0]?.season ?? season,
    scraped_at: scrapedAt,
    status,
    notes,
  });

  const syncRes = await syncPlayersToSupabase(
    rows,
    audit,
    status,
    notes,
    targetUrl
  );

  return {
    status,
    source_url: targetUrl,
    season: rows[0]?.season ?? season,
    rows_scraped: rows.length,
    filtered_out_inactive: audit.filteredOutInactive,
    audit,
    supabase_synced: syncRes.synced,
    csv_path: CSV_PATH,
    notes: syncRes.synced
      ? `${notes} Tersinkronisasi ke Supabase (laliga_players).`
      : `${notes} (Supabase sync dilewati: ${syncRes.error ?? "belum dikonfigurasi"})`,
    rows,
  };
}
