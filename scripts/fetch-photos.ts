import { writeFile } from "node:fs/promises";
import path from "node:path";
import { loadDataset } from "../src/lib/dataset-store";
import { normalizeSearch, playerClubs } from "../src/lib/scouting";

// Wikidata ids of the 2024/25 clubs, keyed by Understat's club names.
// shortcut: other seasons need their promoted clubs added here.
const CLUB_IDS: Record<string, string> = {
  Alaves: "Q223620",
  "Athletic Club": "Q8687",
  "Atletico Madrid": "Q8701",
  Barcelona: "Q7156",
  "Celta Vigo": "Q8749",
  Espanyol: "Q8780",
  Getafe: "Q8806",
  Girona: "Q11945",
  "Las Palmas": "Q11979",
  Leganes: "Q856119",
  Mallorca: "Q8835",
  Osasuna: "Q10286",
  "Rayo Vallecano": "Q10300",
  "Real Betis": "Q8723",
  "Real Madrid": "Q8682",
  "Real Sociedad": "Q10315",
  "Real Valladolid": "Q10319",
  Sevilla: "Q10329",
  Valencia: "Q10333",
  Villarreal: "Q12297",
};
const HEADERS = { "User-Agent": "laliga-player-photos/1.0" };
const COMMONS_BATCH = 50;

interface Candidate {
  id: string;
  file: string;
  clubs: Set<string>;
  names: Set<string>;
}

interface CommonsPage {
  title: string;
  imageinfo?: {
    thumburl: string;
    descriptionurl: string;
    extmetadata: Record<string, { value: string } | undefined>;
  }[];
}

async function getJson(url: string, retries = 3) {
  const res = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(60_000),
  });
  if (res.status === 429 && retries > 0) {
    const seconds = Number(res.headers.get("retry-after")) || 15;
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    return getJson(url, retries - 1);
  }
  if (!res.ok) throw new Error(`${new URL(url).host} menjawab HTTP ${res.status}`);
  return res.json();
}

const toWords = (name: string) =>
  normalizeSearch(name).split(/[^\p{L}]+/u).filter(Boolean);
const stripHtml = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

async function fetchCandidates(): Promise<Candidate[]> {
  const clubs = Object.values(CLUB_IDS).map((id) => `wd:${id}`).join(" ");
  const query = `SELECT ?player ?club ?image ?name WHERE {
    VALUES ?club { ${clubs} }
    ?player p:P54 ?stint ; wdt:P18 ?image ; wdt:P21 wd:Q6581097 ; wdt:P569 ?born .
    ?stint ps:P54 ?club .
    OPTIONAL { ?stint pq:P582 ?left }
    FILTER(YEAR(?born) >= 1980 && (!BOUND(?left) || !isLiteral(?left) || YEAR(?left) >= 2024))
    ?player rdfs:label|skos:altLabel ?name .
    FILTER(LANG(?name) IN ("en", "es", "mul"))
  }`;
  const json = await getJson(
    `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`
  );
  const byId = new Map<string, Candidate>();
  for (const row of json.results.bindings) {
    const id: string = row.player.value;
    const candidate = byId.get(id) ?? {
      id,
      file: decodeURIComponent(row.image.value.split("/Special:FilePath/")[1]),
      clubs: new Set(),
      names: new Set(),
    };
    candidate.clubs.add(row.club.value.split("/").pop());
    candidate.names.add(toWords(row.name.value).join(" "));
    byId.set(id, candidate);
  }
  return [...byId.values()];
}

/** Exact name first, then "Kylian Mbappe-Lottin" ⊃ "Kylian Mbappé"; always within the same club, and only if unambiguous. */
function findCandidate(name: string, squad: Candidate[]): Candidate | undefined {
  const words = toWords(name);
  const exact = squad.filter((c) => c.names.has(words.join(" ")));
  if (exact.length > 0) return exact.length === 1 ? exact[0] : undefined;
  const partial = squad.filter((c) =>
    [...c.names].some((other) => {
      const [short, long] = [words, other.split(" ")].sort((a, b) => a.length - b.length);
      // In sequence: "Francisco Javier Hernández González" is not "Francisco González".
      return short.length >= 2 && ` ${long.join(" ")} `.includes(` ${short.join(" ")} `);
    })
  );
  return partial.length === 1 ? partial[0] : undefined;
}

async function main() {
  const { rows } = await loadDataset();
  const candidates = await fetchCandidates();

  const matches = rows.flatMap((player) => {
    const clubIds = playerClubs(player).map((club) => CLUB_IDS[club]);
    const squad = candidates.filter((c) => clubIds.some((id) => c.clubs.has(id)));
    const match = findCandidate(player.player_name, squad);
    return match ? [{ id: player.understat_id, name: player.player_name, match }] : [];
  });

  const info = new Map<string, NonNullable<CommonsPage["imageinfo"]>[number]>();
  const files = [...new Set(matches.map((m) => m.match.file))];
  for (let i = 0; i < files.length; i += COMMONS_BATCH) {
    const titles = files.slice(i, i + COMMONS_BATCH).map((f) => `File:${f}`).join("|");
    const json = await getJson(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=330&iiextmetadatafilter=Artist|LicenseShortName&titles=${encodeURIComponent(titles)}`
    );
    for (const page of json.query.pages as CommonsPage[]) {
      if (page.imageinfo) info.set(page.title.slice("File:".length), page.imageinfo[0]);
    }
  }

  const photos: Record<string, { src: string; page: string; author: string; license: string }> = {};
  for (const { id, match } of matches) {
    const image = info.get(match.file.replace(/_/g, " "));
    const license = image?.extmetadata.LicenseShortName?.value ?? "";
    // Only licences that allow reuse; the author is shown next to the photo.
    if (!image || !/^(CC|Public domain|GODL|Attribution)/i.test(license)) continue;
    photos[id] = {
      src: image.thumburl.split("?")[0],
      page: image.descriptionurl,
      author: stripHtml(image.extmetadata.Artist?.value ?? "").slice(0, 80) || "Wikimedia Commons",
      license,
    };
  }

  await writeFile(
    path.join(process.cwd(), "data", "player_photos.json"),
    `${JSON.stringify(photos, null, 1)}\n`
  );
  console.log(`Foto ditemukan untuk ${Object.keys(photos).length} dari ${rows.length} pemain.`);
  if (process.argv.includes("--list")) {
    for (const { id, name, match } of matches) {
      console.log(photos[id] ? "OK  " : "SKIP", name, "=>", match.file, "|", photos[id]?.license ?? "");
    }
  }
}

main().catch((err) => {
  console.error("Gagal mengambil foto, data foto lama tidak diubah:", err);
  process.exitCode = 1;
});
