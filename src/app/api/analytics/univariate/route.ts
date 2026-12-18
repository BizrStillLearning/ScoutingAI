import { NextResponse } from "next/server";
import { analyzeAllUnivariate } from "@/lib/analytics/univariate";
import { loadDataset } from "@/lib/dataset-store";

export async function GET() {
  const dataset = await loadDataset();
  const variables = analyzeAllUnivariate(dataset.rows);

  return NextResponse.json({
    source: dataset.source,
    sampleSize: dataset.rows.length,
    variables,
  });
}
