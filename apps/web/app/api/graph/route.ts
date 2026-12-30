import { NextResponse } from "next/server";
import { getKnowledgeGraphLive } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const graph = await getKnowledgeGraphLive();
    return NextResponse.json(graph);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to build live knowledge graph";
    return NextResponse.json({ nodes: [], links: [], error: message }, { status: 500 });
  }
}
