import { NextResponse } from "next/server";
import { getKnowledgeGraph } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET() {
  const graph = getKnowledgeGraph();
  return NextResponse.json(graph);
}
