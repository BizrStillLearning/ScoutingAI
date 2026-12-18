import { NextRequest, NextResponse } from "next/server";
import { simulateLLN } from "@/lib/analytics/probability";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const nParam = Number(sp.get("n") ?? 2000);
  const pParam = Number(sp.get("p") ?? 0.4);
  const seedParam = Number(sp.get("seed") ?? 2025);

  const n = Number.isFinite(nParam) ? nParam : 2000;
  const p = Number.isFinite(pParam) ? pParam : 0.4;
  const seed = Number.isFinite(seedParam) ? seedParam : 2025;

  const result = simulateLLN(n, p, seed);
  return NextResponse.json(result);
}
