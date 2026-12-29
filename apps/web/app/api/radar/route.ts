import { NextRequest, NextResponse } from "next/server";
import { generateOpportunityRadar, ingestFromSearxng } from "@/lib/search";
import { ensureSearxngScheduler } from "@/lib/searxng";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const interestsParam = searchParams.get("interests");
  const interests = interestsParam
    ? interestsParam.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20)
    : ["ai", "python", "remote", "africa"];

  ensureSearxngScheduler(() => ingestFromSearxng());

  if (searchParams.get("refresh") === "true") {
    await ingestFromSearxng();
  }

  const radarItems = generateOpportunityRadar(interests);
  return NextResponse.json({ radar: radarItems });
}
