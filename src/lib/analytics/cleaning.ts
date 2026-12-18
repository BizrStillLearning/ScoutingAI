import type {
  CleanPlayerRow,
  CleaningResult,
  IdempotencyVerification,
  PrimaryPosition,
  RawPlayerInput,
} from "./types";

const AUDIT_COLUMNS = [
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
] as const;

function roundTo(val: number, decimals: number): number {
  if (!Number.isFinite(val)) return 0;
  const factor = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

function parseNumeric(
  value: string | number | null | undefined,
  fallback = 0
): { num: number; wasMissing: boolean } {
  if (value === null || value === undefined || value === "") {
    return { num: fallback, wasMissing: true };
  }
  if (typeof value === "number") {
    return Number.isFinite(value)
      ? { num: value, wasMissing: false }
      : { num: fallback, wasMissing: true };
  }
  const cleaned = String(value).replace(/,/g, "").trim();
  if (!cleaned) return { num: fallback, wasMissing: true };
  const parsed = Number(cleaned);
  return Number.isFinite(parsed)
    ? { num: parsed, wasMissing: false }
    : { num: fallback, wasMissing: true };
}

export function normalizePrimaryPosition(posRaw: string): PrimaryPosition {
  const token = posRaw.trim().split(/\s+/)[0]?.toUpperCase() ?? "";
  if (token === "FW" || token === "F") return "FW";
  if (token === "MF" || token === "M") return "MF";
  if (token === "DF" || token === "D") return "DF";
  if (token === "GK") return "GK";
  // Understat lists only "S" for players who never started, so their position is unknown.
  if (token === "S" || token === "SUB") return "SUB";
  return "MF";
}

/**
 * Idempotent player dataset cleaner:
 * - Strictly keeps only active players (games > 0 and minutes > 0)
 * - Normalizes numeric types, extracts primary_position (FW, MF, DF, GK, SUB)
 * - Computes derived per-90 & efficiency metrics
 * - Deduplicates by (season, understat_id) and sorts deterministically
 */
export function cleanPlayers(rawRows: RawPlayerInput[]): CleaningResult {
  let missingCells = 0;
  let filteredOutInactive = 0;
  let duplicateIdsRemoved = 0;
  const seen = new Map<string, CleanPlayerRow>();
  const totalColumns = AUDIT_COLUMNS.length;
  let activeInputCount = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const raw = rawRows[i];
    const playerName = String(raw.player_name ?? "").trim();
    const uid = String(raw.understat_id ?? raw.id ?? "").trim();
    const gamesParsed = parseNumeric(raw.games, 0);
    const minutesParsed = parseNumeric(raw.minutes ?? raw.time, 0);

    const gamesInt = Math.max(0, Math.round(gamesParsed.num));
    const minutesInt = Math.max(0, Math.round(minutesParsed.num));

    if (!playerName || !uid || gamesInt <= 0 || minutesInt <= 0) {
      filteredOutInactive++;
      continue;
    }

    activeInputCount++;

    const season = String(raw.season ?? "2024").trim() || "2024";
    const teamTitle = String(raw.team_title ?? "Unknown").trim() || "Unknown";
    const posRaw = String(raw.position_raw ?? raw.position ?? "").trim();
    const primaryPos = normalizePrimaryPosition(
      posRaw || String(raw.primary_position ?? "")
    );

    const goals = parseNumeric(raw.goals, 0);
    const assists = parseNumeric(raw.assists, 0);
    const shots = parseNumeric(raw.shots, 0);
    const keyPasses = parseNumeric(raw.key_passes, 0);
    const yellowCards = parseNumeric(raw.yellow_cards, 0);
    const redCards = parseNumeric(raw.red_cards, 0);
    const npg = parseNumeric(raw.npg, 0);
    const xg = parseNumeric(raw.xg ?? raw.xG, 0);
    const xa = parseNumeric(raw.xa ?? raw.xA, 0);
    const npxg = parseNumeric(raw.npxg ?? raw.npxG, 0);
    const xgChain = parseNumeric(raw.xg_chain ?? raw.xGChain, 0);
    const xgBuildup = parseNumeric(raw.xg_buildup ?? raw.xGBuildup, 0);

    if (!raw.season) missingCells++;
    if (!posRaw) missingCells++;
    if (gamesParsed.wasMissing) missingCells++;
    if (minutesParsed.wasMissing) missingCells++;
    if (goals.wasMissing) missingCells++;
    if (assists.wasMissing) missingCells++;
    if (shots.wasMissing) missingCells++;
    if (keyPasses.wasMissing) missingCells++;
    if (yellowCards.wasMissing) missingCells++;
    if (redCards.wasMissing) missingCells++;
    if (npg.wasMissing) missingCells++;
    if (xg.wasMissing) missingCells++;
    if (xa.wasMissing) missingCells++;
    if (npxg.wasMissing) missingCells++;
    if (xgChain.wasMissing) missingCells++;
    if (xgBuildup.wasMissing) missingCells++;

    const goalsInt = Math.max(0, Math.round(goals.num));
    const assistsInt = Math.max(0, Math.round(assists.num));
    const shotsInt = Math.max(0, Math.round(shots.num));
    const keyPassesInt = Math.max(0, Math.round(keyPasses.num));
    const yellowInt = Math.max(0, Math.round(yellowCards.num));
    const redInt = Math.max(0, Math.round(redCards.num));
    const npgInt = Math.max(0, Math.round(npg.num));

    const xgVal = roundTo(Math.max(0, xg.num), 3);
    const xaVal = roundTo(Math.max(0, xa.num), 3);
    const npxgVal = roundTo(Math.max(0, npxg.num), 3);
    const xgChainVal = roundTo(Math.max(0, xgChain.num), 3);
    const xgBuildupVal = roundTo(Math.max(0, xgBuildup.num), 3);

    const xgOver = roundTo(goalsInt - xgVal, 3);
    const goalsPer90 = roundTo((goalsInt / minutesInt) * 90, 3);
    const xgPer90 = roundTo((xgVal / minutesInt) * 90, 3);
    const shotsPer90 = roundTo((shotsInt / minutesInt) * 90, 3);
    const shotConvPct =
      shotsInt > 0 ? roundTo((goalsInt / shotsInt) * 100, 2) : 0;

    const cleanRow: CleanPlayerRow = {
      season,
      understat_id: uid,
      player_name: playerName,
      team_title: teamTitle,
      position_raw: posRaw || primaryPos,
      primary_position: primaryPos,
      games: gamesInt,
      minutes: minutesInt,
      goals: goalsInt,
      assists: assistsInt,
      shots: shotsInt,
      key_passes: keyPassesInt,
      yellow_cards: yellowInt,
      red_cards: redInt,
      npg: npgInt,
      xg: xgVal,
      xa: xaVal,
      npxg: npxgVal,
      xg_chain: xgChainVal,
      xg_buildup: xgBuildupVal,
      xg_overperformance: xgOver,
      goals_per_90: goalsPer90,
      xg_per_90: xgPer90,
      shots_per_90: shotsPer90,
      shot_conversion_pct: shotConvPct,
      source_url:
        String(raw.source_url ?? "").trim() ||
        "https://understat.com/league/La_liga",
      scraped_at:
        String(raw.scraped_at ?? "").trim() || "2025-05-01T00:00:00.000Z",
    };

    const key = `${season}::${uid}`;
    if (seen.has(key)) {
      duplicateIdsRemoved++;
    }
    seen.set(key, cleanRow);
  }

  const rows = Array.from(seen.values()).sort((a, b) => {
    if (b.goals !== a.goals) return b.goals - a.goals;
    if (b.xg !== a.xg) return b.xg - a.xg;
    if (b.minutes !== a.minutes) return b.minutes - a.minutes;
    return a.understat_id.localeCompare(b.understat_id);
  });

  const totalCells = activeInputCount * totalColumns;
  const validityPct =
    totalCells > 0
      ? roundTo(((totalCells - missingCells) / totalCells) * 100, 2)
      : 100;

  return {
    rows,
    audit: {
      totalRows: rows.length,
      filteredOutInactive,
      totalColumns,
      totalCells,
      missingCells,
      validityPct,
      duplicateIdsRemoved,
    },
  };
}

/**
 * Verifies idempotency: cleanPlayers(rows) === cleanPlayers(cleanPlayers(rows).rows)
 */
export function verifyPlayersIdempotency(
  rawRows: RawPlayerInput[]
): IdempotencyVerification {
  const firstPass = cleanPlayers(rawRows);
  const secondPass = cleanPlayers(firstPass.rows);

  const mismatchDetails: string[] = [];

  if (firstPass.rows.length !== secondPass.rows.length) {
    mismatchDetails.push(
      `Row count mismatch: ${firstPass.rows.length} vs ${secondPass.rows.length}`
    );
  }

  const len = Math.min(firstPass.rows.length, secondPass.rows.length);
  for (let i = 0; i < len; i++) {
    const a = JSON.stringify(firstPass.rows[i]);
    const b = JSON.stringify(secondPass.rows[i]);
    if (a !== b) {
      mismatchDetails.push(
        `Player ${i} (${firstPass.rows[i].player_name}) differs on second pass.`
      );
    }
  }

  return {
    isIdempotent: mismatchDetails.length === 0,
    firstPassCount: firstPass.rows.length,
    secondPassCount: secondPass.rows.length,
    mismatchDetails,
  };
}
