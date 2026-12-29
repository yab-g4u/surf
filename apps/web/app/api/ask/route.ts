import { NextRequest, NextResponse } from "next/server";
import { askSurfGrounded, searchWithLiveDiscovery } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const query = typeof body?.query === "string" ? body.query.trim().slice(0, 240) : "";
    const enableLiveDiscovery = body?.live !== false;

    if (!query) {
      return NextResponse.json(
        { error: "Query is required" },
        { status: 400 }
      );
    }

    // Attempt live SearXNG discovery so Ask Surf grounds strictly in fresh real sources
    const { liveDiscovery } = await searchWithLiveDiscovery(query, {
      enableLiveDiscovery
    });

    const answer = askSurfGrounded(query);
    return NextResponse.json({
      ...answer,
      liveDiscovery
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to process query";
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
