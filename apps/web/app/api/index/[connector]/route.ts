import { NextRequest, NextResponse } from "next/server";
import { documentStore } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  { params }: { params: { connector: string } }
) {
  const connector = params.connector;

  if (connector === "all") {
    const all = documentStore.getAll();
    const stats = documentStore.upsert(all);
    return NextResponse.json({ connector: "all", stats });
  }

  const supported = ["reddit", "telegram", "devpost", "x", "linkedin"];
  if (!supported.includes(connector)) {
    return NextResponse.json(
      { error: `unknown connector: ${connector}` },
      { status: 400 }
    );
  }

  const docs = documentStore.getAll().filter((d) => d.platform === connector);
  const stats = documentStore.upsert(docs);
  return NextResponse.json({ connector, stats });
}
