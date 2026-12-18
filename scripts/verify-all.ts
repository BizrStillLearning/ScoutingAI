import assert from "node:assert/strict";
import dotenv from "dotenv";
import path from "node:path";
import { NextRequest } from "next/server";
import { analyzeBivariate } from "../src/lib/analytics/bivariate";
import {
  normalizePrimaryPosition,
  verifyPlayersIdempotency,
} from "../src/lib/analytics/cleaning";
import { trainGaussianNBFromDataset } from "../src/lib/analytics/classifier";
import {
  binomialPMF,
  computeDatasetBayesContingency,
  computeDynamicBayes,
  fitDistributions,
  poissonPMF,
  simulateLLN,
} from "../src/lib/analytics/probability";
import { analyzeAllUnivariate } from "../src/lib/analytics/univariate";
import playerPhotos from "../data/player_photos.json";
import { loadDataset } from "../src/lib/dataset-store";
import { findPlayers, leaguePercentile, strengthThresholds, type ScoutFilters } from "../src/lib/scouting";
import { extractPlayersFromHtml } from "../src/lib/scraper/understat";
import { POST as bayesPost } from "../src/app/api/analytics/bayes/route";
import { POST as classifyPost } from "../src/app/api/classify/route";
import { POST as scrapePost } from "../src/app/api/scrape/route";

dotenv.config({ path: path.join(process.cwd(), ".env.local") });
dotenv.config({ path: path.join(process.cwd(), ".env") });

function assertNoNaN(obj: unknown, pathStr = "root"): void {
  if (typeof obj === "number") {
    assert.ok(
      Number.isFinite(obj),
      `Ditemukan NaN/Infinity pada ${pathStr}: ${obj}`
    );
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertNoNaN(item, `${pathStr}[${idx}]`));
    return;
  }
  if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj)) {
      assertNoNaN(v, `${pathStr}.${k}`);
    }
  }
}

async function main() {
  console.log("=== ScoutingAI Player Pipeline Verification ===");

  // 1. Load active players & verify cleanPlayers idempotency
  const dataset = await loadDataset();
  assert.ok(
    dataset.rows.length >= 300,
    `Dataset pemain aktif harus >= 300 baris, didapat ${dataset.rows.length}`
  );
  assert.ok(
    dataset.rows.every((r) => r.minutes > 0 && r.games > 0),
    "Seluruh baris harus pemain aktif (minutes > 0 & games > 0)"
  );
  assert.ok(
    !dataset.rows.some((r) => /^La Liga Player \d+$/.test(r.player_name)),
    "Dataset tidak boleh berisi pemain buatan"
  );
  const [parsedPlayer] = extractPlayersFromHtml(
    String.raw`playersData = JSON.parse('\x5B\x7B\x22player_name\x22\x3A\x22Eto\x26\x23039\x3Bo\x22\x7D\x5D')`,
    "2024",
    "test",
    "test"
  );
  assert.equal(parsedPlayer.player_name, "Eto'o");
  assert.deepEqual(extractPlayersFromHtml("We will come back soon", "2024", "", ""), []);
  assert.equal(normalizePrimaryPosition("S"), "SUB");
  assert.equal(normalizePrimaryPosition("F S"), "FW");
  const idem = verifyPlayersIdempotency(dataset.rows);
  assert.equal(idem.isIdempotent, true, "cleanPlayers harus idempoten 100%");
  console.log(
    `[PASS] 1. Idempotensi cleanPlayers (${dataset.rows.length} pemain aktif, validitas ${dataset.audit.validityPct}%)`
  );

  // 2. Univariate, 7x7 Correlation, OLS, PMF, LLN, Bayes
  const univariate = analyzeAllUnivariate(dataset.rows);
  assert.equal(univariate.length, 7);
  assertNoNaN(univariate, "univariate");

  const bivariate = analyzeBivariate(dataset.rows);
  assert.equal(bivariate.fields.length, 7);
  assertNoNaN(bivariate, "bivariate");

  const dist = fitDistributions(dataset.rows);
  assertNoNaN(dist, "distributions");
  assert.ok(poissonPMF(1, dist.poisson.lambdaHat) > 0);
  assert.ok(binomialPMF(10, dist.binomial.nTrials, dist.binomial.pHat) > 0);

  const lln = simulateLLN(2000, 0.4, 2025);
  assert.ok(lln.points.length > 10);
  assertNoNaN(lln, "lln");

  const contingency = computeDatasetBayesContingency(dataset.rows);
  const dynBayes = computeDynamicBayes(0.1, 0.85, 0.85);
  assertNoNaN({ contingency, dynBayes }, "bayes");
  console.log(
    "[PASS] 2. Univariat 7 variabel, Korelasi 7x7, OLS, PMF Poisson/Binomial, LLN & Bayes valid tanpa NaN"
  );

  // 3. GaussianNBScratch 70/30 split & probability sum = 1.0
  const { model, metrics } = trainGaussianNBFromDataset(dataset.rows, 2025);
  assertNoNaN(metrics, "modelMetrics");
  assert.ok(metrics.testSize >= 100, `Test set 30% harus >= 100 pemain, didapat ${metrics.testSize}`);
  const pred = model.predict({
    minutes: 1200,
    xg: 8.5,
    shots: 42,
    key_passes: 22,
    assists: 5,
  });
  assert.ok(
    metrics.brierScore < metrics.uncalibratedBrierScore,
    "Kalibrasi harus membuat probabilitas lebih akurat di data uji"
  );
  assert.ok(
    pred.probabilities.p_elite > 0.5 && pred.probabilities.p_elite < 0.95,
    `Contoh harus condong elit tanpa terlalu yakin, didapat ${pred.probabilities.p_elite}`
  );
  const probSum = pred.probabilities.p_elite + pred.probabilities.p_standard;
  assert.ok(
    Math.abs(probSum - 1.0) < 1e-5,
    `Probabilitas harus berjumlah 1.0, didapat ${probSum}`
  );
  console.log(
    `[PASS] 3. GaussianNBScratch (Train: ${metrics.trainSize}, Test: ${metrics.testSize}, Akurasi: ${(metrics.accuracy * 100).toFixed(1)}%, P_elite + P_std = ${probSum.toFixed(6)})`
  );

  // 4. POST /api/classify Zod guard: 200 on valid, 422 on out-of-range
  const validReq = new NextRequest("http://localhost:3000/api/classify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      player_name: "Test Elite Player",
      minutes: 1200,
      xg: 8.5,
      shots: 42,
      key_passes: 22,
      assists: 5,
    }),
  });
  const validRes = await classifyPost(validReq);
  assert.equal(validRes.status, 200, "Input valid harus mengembalikan HTTP 200");
  const validJson = await validRes.json();
  assert.ok(validJson.prediction);
  assert.ok(validJson.probabilities);

  const invalidReq = new NextRequest("http://localhost:3000/api/classify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      player_name: "Impossible Player",
      minutes: 5000,
      xg: -3,
      shots: -1,
      key_passes: 10,
      assists: 0,
    }),
  });
  const invalidRes = await classifyPost(invalidReq);
  assert.equal(
    invalidRes.status,
    422,
    "Input di luar rentang harus mengembalikan HTTP 422"
  );
  for (const impossible of [
    { minutes: 0, xg: 1, shots: 5, key_passes: 0, assists: 0 },
    { minutes: 900, xg: 6, shots: 5, key_passes: 0, assists: 0 },
  ]) {
    const res = await classifyPost(
      new NextRequest("http://localhost:3000/api/classify", {
        method: "POST",
        body: JSON.stringify(impossible),
      })
    );
    assert.equal(res.status, 422, "Kombinasi mustahil harus HTTP 422");
  }
  console.log(
    "[PASS] 4. Guard validasi Zod POST /api/classify mengembalikan HTTP 200 (valid) & HTTP 422 (di luar rentang)"
  );

  // 5. Bayes body guard & scrape authorization (both checks return before any scraping starts)
  const post = (body?: string, headers?: Record<string, string>) =>
    new NextRequest("http://localhost:3000/api", { method: "POST", body, headers });
  assert.equal((await bayesPost(post("null"))).status, 422);
  assert.equal((await bayesPost(post())).status, 200);
  Object.assign(process.env, { SCRAPE_TOKEN: "rahasia" });
  assert.equal((await scrapePost(post())).status, 401);
  assert.equal(
    (await scrapePost(post(undefined, { authorization: "Bearer salah" }))).status,
    401
  );
  Object.assign(process.env, { SCRAPE_TOKEN: "", NODE_ENV: "production" });
  assert.equal((await scrapePost(post())).status, 503);
  console.log("[PASS] 5. Guard body Bayes (422) & otorisasi POST /api/scrape (401/503)");

  // 6. Scout search
  const base = dataset.rows[0];
  const squad = [
    { ...base, understat_id: "a", player_name: "Julián Álvarez", team_title: "Osasuna,Getafe", position_raw: "F S", goals: 5, minutes: 1000 },
    { ...base, understat_id: "b", player_name: "Federico Valverde", team_title: "Real Madrid", position_raw: "D F M S", goals: 6, minutes: 3000 },
    { ...base, understat_id: "c", player_name: "Cadangan", team_title: "Getafe", position_raw: "S", goals: 0, minutes: 10 },
  ];
  const search = (change: Partial<ScoutFilters>) =>
    findPlayers(squad, { name: "", position: "", club: "", minMinutes: 0, need: "goals", ...change })
      .map((p) => p.understat_id)
      .join("");
  assert.equal(search({}), "bac");
  assert.equal(search({ name: "alvarez julian" }), "a");
  assert.equal(search({ position: "M" }), "b");
  assert.equal(search({ position: "F" }), "ba");
  assert.equal(search({ club: "Getafe" }), "ac");
  assert.equal(search({ minMinutes: 1000, need: "regular" }), "ba");
  assert.equal(leaguePercentile(squad, (p) => p.goals, 6), 66);
  assert.equal(leaguePercentile(squad, (p) => p.goals, 0), 0);
  assertNoNaN(strengthThresholds(dataset.rows), "strengthThresholds");
  console.log("[PASS] 6. Pencarian pemain (nama tanpa aksen, posisi, klub, menit, kebutuhan)");

  // 7. Every photo needs a Wikimedia source and the credit its licence requires
  for (const [id, photo] of Object.entries(playerPhotos)) {
    assert.match(photo.src, /^https:\/\/(upload|thumb)\.wikimedia\.org\//, `Sumber foto ${id}`);
    assert.ok(photo.author && photo.license && photo.page, `Kredit foto ${id} tidak lengkap`);
  }
  console.log(`[PASS] 7. Kredit ${Object.keys(playerPhotos).length} foto pemain lengkap`);

  console.log("=== ALL PLAYER PIPELINE VERIFICATIONS PASSED ===");
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
