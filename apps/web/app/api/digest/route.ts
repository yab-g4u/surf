import { NextResponse } from "next/server";
import { generateSurfDigestLive } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const digest = await generateSurfDigestLive();
    return NextResponse.json(digest);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate live digest";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
