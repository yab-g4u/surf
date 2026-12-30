import { NextRequest, NextResponse } from "next/server";
import { askSurfLive } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const query = typeof body?.query === "string" ? body.query : "";

    if (!query.trim()) {
      return NextResponse.json(
        { error: "Query is required" },
        { status: 400 }
      );
    }

    const answer = await askSurfLive(query);
    return NextResponse.json(answer);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to synthesize live answer";
    return NextResponse.json(
      {
        query: "",
        hasAnswer: false,
        summary: message,
        bulletPoints: [],
        citations: [],
        synthesizedFromCount: 0,
        error: message
      },
      { status: 502 }
    );
  }
}
