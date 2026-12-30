import { NextRequest, NextResponse } from "next/server";
import { generateOpportunityRadarLive } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const interestsParam = searchParams.get("interests");
    const interests = interestsParam
      ? interestsParam.split(",").map((s) => s.trim()).filter(Boolean)
      : ["ai", "python", "remote"];

    const response = await generateOpportunityRadarLive(interests);
    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load live radar";
    return NextResponse.json(
      {
        radar: [],
        sourcesQueried: [],
        warnings: [],
        updatedAt: new Date().toISOString(),
        error: message
      },
      { status: 500 }
    );
  }
}
