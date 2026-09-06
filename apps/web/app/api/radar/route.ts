import { NextRequest, NextResponse } from "next/server";
import { generateOpportunityRadar } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const interestsParam = searchParams.get("interests");
  const interests = interestsParam
    ? interestsParam.split(",").map((s) => s.trim())
    : ["ai", "python", "remote", "africa"];

  const radarItems = generateOpportunityRadar(interests);
  return NextResponse.json({ radar: radarItems });
}
