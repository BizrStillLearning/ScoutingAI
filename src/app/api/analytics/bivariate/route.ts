import { NextResponse } from "next/server";
import { analyzeBivariate } from "@/lib/analytics/bivariate";
import { loadDataset } from "@/lib/dataset-store";

export async function GET() {
  const dataset = await loadDataset();
  const analysis = analyzeBivariate(dataset.rows);

  return NextResponse.json({
    source: dataset.source,
    sampleSize: dataset.rows.length,
    ...analysis,
  });
}
