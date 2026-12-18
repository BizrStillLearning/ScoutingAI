import { NextRequest, NextResponse } from "next/server";
import { loadDataset, serializeRowsToCsv } from "@/lib/dataset-store";

export async function GET(req: NextRequest) {
  const format = req.nextUrl.searchParams.get("format");
  const dataset = await loadDataset();

  if (format === "csv") {
    const csv = serializeRowsToCsv(dataset.rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="laliga_players.csv"',
      },
    });
  }

  return NextResponse.json({
    source: dataset.source,
    metadata: dataset.metadata,
    audit: dataset.audit,
    idempotency: dataset.idempotency,
    rows: dataset.rows,
  });
}
