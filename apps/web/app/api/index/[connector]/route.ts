import { NextRequest, NextResponse } from "next/server";
import { documentStore, ingestFromSearxng } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: { connector: string } }
) {
  const connector = params.connector;

  if (connector === "searxng") {
    let customQueries: string[] | undefined;
    try {
      const body = await request.json();
      if (Array.isArray(body?.queries)) {
        customQueries = body.queries
          .filter((q: unknown): q is string => typeof q === "string" && q.trim().length > 0)
          .map((q: string) => q.trim().slice(0, 240))
          .slice(0, 10);
      }
    } catch {
      // Optional JSON body omitted or invalid — fall back to default Radar queries
    }

    const report = await ingestFromSearxng(customQueries);
    return NextResponse.json({ connector: "searxng", report });
  }

  if (connector === "all") {
    const all = documentStore.getAll();
    const stats = documentStore.upsert(all);
    return NextResponse.json({ connector: "all", stats });
  }

  const supported = ["reddit", "telegram", "devpost", "x", "linkedin", "github", "web"];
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
