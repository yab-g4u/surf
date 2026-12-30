import { NextRequest, NextResponse } from "next/server";
import { syncConnector } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  { params }: { params: { connector: string } }
) {
  const connector = params.connector;
  const supported = ["all", "devpost", "github", "hn", "devto", "jobs", "stackoverflow", "arxiv", "npm", "reddit", "telegram", "x", "linkedin", "web"];

  if (!supported.includes(connector)) {
    return NextResponse.json(
      { error: `unknown connector: ${connector}` },
      { status: 400 }
    );
  }

  try {
    const result = await syncConnector(connector);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Connector sync failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
