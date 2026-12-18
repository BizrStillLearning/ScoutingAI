import type { CleanPlayerRow } from "./analytics/types";
import { quantile } from "./analytics/univariate";

// "Julian Alvarez" must match "Julián Álvarez"; ø has no NFD decomposition.
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ø/g, "o");
}

export const SCOUT_NEEDS = {
  goals: {
    label: "Pencetak gol",
    stat: "Gol",
    hint: "Urut dari gol terbanyak",
    strength: "Produktif mencetak gol",
    value: (p: CleanPlayerRow) => p.goals,
  },
  creator: {
    label: "Pemberi umpan",
    stat: "Umpan kunci",
    hint: "Urut dari umpan terbanyak yang membuat rekan bisa menembak",
    strength: "Pandai memberi umpan",
    value: (p: CleanPlayerRow) => p.key_passes,
  },
  finisher: {
    label: "Penyelesai peluang",
    stat: "Gol di atas perkiraan",
    hint: "Urut dari yang paling banyak mencetak gol di atas perkiraan peluangnya",
    strength: "Penyelesaian tajam",
    value: (p: CleanPlayerRow) => p.xg_overperformance,
  },
  shooter: {
    label: "Rajin menembak",
    stat: "Tembakan",
    hint: "Urut dari tembakan terbanyak",
    strength: "Rajin menembak",
    value: (p: CleanPlayerRow) => p.shots,
  },
  regular: {
    label: "Andalan tim",
    stat: "Menit bermain",
    hint: "Urut dari menit bermain terbanyak",
    strength: "Andalan tim",
    value: (p: CleanPlayerRow) => p.minutes,
  },
} as const;

export type ScoutNeed = keyof typeof SCOUT_NEEDS;

// Codes as written in Understat's position list, e.g. "D F M S".
export const SCOUT_POSITIONS = {
  F: "Penyerang",
  M: "Gelandang",
  D: "Bek",
  GK: "Kiper",
} as const;

export type ScoutPosition = keyof typeof SCOUT_POSITIONS;

export function playerPositions(player: CleanPlayerRow): ScoutPosition[] {
  const codes = player.position_raw.split(/\s+/);
  return (Object.keys(SCOUT_POSITIONS) as ScoutPosition[]).filter((code) =>
    codes.includes(code)
  );
}

/** A player who moved mid-season has both clubs, e.g. "Osasuna,Real Valladolid". */
export function playerClubs(player: CleanPlayerRow): string[] {
  return player.team_title.split(",").map((club) => club.trim());
}

export interface ScoutFilters {
  name: string;
  position: ScoutPosition | "";
  club: string;
  minMinutes: number;
  need: ScoutNeed;
}

export function findPlayers(
  rows: CleanPlayerRow[],
  { name, position, club, minMinutes, need }: ScoutFilters
): CleanPlayerRow[] {
  const words = normalizeSearch(name).split(/\s+/).filter(Boolean);
  const { value } = SCOUT_NEEDS[need];
  return rows
    .filter((p) => {
      const playerName = normalizeSearch(p.player_name);
      return (
        words.every((word) => playerName.includes(word)) &&
        (!position || playerPositions(p).includes(position)) &&
        (!club || playerClubs(p).includes(club)) &&
        p.minutes >= minMinutes
      );
    })
    .sort((a, b) => value(b) - value(a) || b.minutes - a.minutes);
}

/** Share of the league (0-100) with a lower value than this player. */
export function leaguePercentile(
  rows: CleanPlayerRow[],
  player: CleanPlayerRow,
  need: ScoutNeed
): number {
  const { value } = SCOUT_NEEDS[need];
  const own = value(player);
  return Math.floor(
    (rows.filter((p) => value(p) < own).length / rows.length) * 100
  );
}

/** Lowest value that still belongs to the league's top 10%, per need. */
export function strengthThresholds(
  rows: CleanPlayerRow[]
): Record<ScoutNeed, number> {
  const needs = Object.keys(SCOUT_NEEDS) as ScoutNeed[];
  return Object.fromEntries(
    needs.map((need) => [
      need,
      quantile(
        rows.map(SCOUT_NEEDS[need].value).sort((a, b) => a - b),
        0.9
      ),
    ])
  ) as Record<ScoutNeed, number>;
}
