import { NextResponse } from "next/server";
import { fitDistributions } from "@/lib/analytics/probability";
import { loadDataset } from "@/lib/dataset-store";

export async function GET() {
  const dataset = await loadDataset();
  const distributions = fitDistributions(dataset.rows);

  return NextResponse.json({
    source: dataset.source,
    ...distributions,
  });
}
