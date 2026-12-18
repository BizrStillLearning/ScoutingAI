import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { trainGaussianNBFromDataset } from "@/lib/analytics/classifier";
import { loadDataset, logClassificationToSupabase } from "@/lib/dataset-store";
import { classifyInputSchema } from "@/lib/validation";

export async function POST(req: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      {
        error: "Payload JSON tidak valid",
        http_status: 422,
      },
      { status: 422 }
    );
  }

  const parsed = classifyInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    await logClassificationToSupabase({
      input_payload:
        typeof rawBody === "object" && rawBody !== null
          ? (rawBody as Record<string, unknown>)
          : { raw: String(rawBody) },
      prediction: "REJECTED_VALIDATION_422",
      p_positive: 0,
      p_negative: 0,
      http_status: 422,
    });

    return NextResponse.json(
      {
        error: "Validasi Zod gagal: input di luar rentang atau tidak valid.",
        http_status: 422,
        field_errors: fieldErrors,
        issues: parsed.error.issues.map((iss) => ({
          field: iss.path.join("."),
          message: iss.message,
        })),
      },
      { status: 422 }
    );
  }

  const dataset = await loadDataset();
  const { model } = trainGaussianNBFromDataset(dataset.rows, 2025);
  const result = model.predict({
    minutes: parsed.data.minutes,
    xg: parsed.data.xg,
    shots: parsed.data.shots,
    key_passes: parsed.data.key_passes,
    assists: parsed.data.assists,
  });

  await logClassificationToSupabase({
    input_payload: parsed.data,
    prediction: result.prediction,
    p_positive: result.probabilities.p_elite,
    p_negative: result.probabilities.p_standard,
    http_status: 200,
  });

  return NextResponse.json(
    {
      http_status: 200,
      player_name: parsed.data.player_name ?? "Kandidat Pemain La Liga",
      input: {
        minutes: parsed.data.minutes,
        xg: parsed.data.xg,
        shots: parsed.data.shots,
        key_passes: parsed.data.key_passes,
        assists: parsed.data.assists,
      },
      ...result,
    },
    { status: 200 }
  );
}
