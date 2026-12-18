import { NextResponse } from "next/server";
import { trainGaussianNBFromDataset } from "@/lib/analytics/classifier";
import { loadDataset } from "@/lib/dataset-store";

export async function GET() {
  const dataset = await loadDataset();
  const { metrics } = trainGaussianNBFromDataset(dataset.rows, 2025);

  return NextResponse.json({
    source: dataset.source,
    modelName: "GaussianNBScratch (Pure TypeScript)",
    metrics,
  });
}
