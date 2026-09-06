import { NextRequest, NextResponse } from "next/server";
import { askSurfGrounded } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const query = body?.query ?? "";

    if (!query.trim()) {
      return NextResponse.json(
        { error: "Query is required" },
        { status: 400 }
      );
    }

    const answer = askSurfGrounded(query);
    return NextResponse.json(answer);
  } catch {
    return NextResponse.json(
      { error: "Failed to process query" },
      { status: 500 }
    );
  }
}
