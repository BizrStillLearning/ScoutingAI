import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import {
  computeDatasetBayesContingency,
  computeDynamicBayes,
} from "@/lib/analytics/probability";
import { loadDataset } from "@/lib/dataset-store";
import { bayesInputSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = bayesInputSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validasi parameter Bayes gagal",
          issues: z.flattenError(parsed.error).fieldErrors,
        },
        { status: 422 }
      );
    }

    const dataset = await loadDataset();
    const contingency = computeDatasetBayesContingency(dataset.rows);
    const dynamicCalculator = computeDynamicBayes(
      parsed.data.prevalence,
      parsed.data.sensitivity,
      parsed.data.specificity
    );

    return NextResponse.json({
      source: dataset.source,
      contingency,
      dynamicCalculator,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Gagal menghitung Teorema Bayes",
        detail: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}
