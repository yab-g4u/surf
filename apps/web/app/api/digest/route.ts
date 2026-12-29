import { NextRequest, NextResponse } from "next/server";
import { generateSurfDigest, ingestFromSearxng } from "@/lib/search";
import { ensureSearxngScheduler } from "@/lib/searxng";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  ensureSearxngScheduler(() => ingestFromSearxng());

  if (searchParams.get("refresh") === "true") {
    await ingestFromSearxng();
  }

  const digest = generateSurfDigest();
  return NextResponse.json(digest);
}
