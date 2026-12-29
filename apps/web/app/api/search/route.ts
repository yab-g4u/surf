import { NextRequest, NextResponse } from "next/server";
import { searchWithLiveDiscovery, extractInterpretedChips } from "@/lib/search";
import { parseTemporalIntent } from "@/lib/temporal";
import { CategoryType } from "@/components/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").slice(0, 240);
  const category = (searchParams.get("category") ?? "all") as CategoryType;
  const platform = searchParams.get("platform") ?? "all";
  const status = (searchParams.get("status") ?? "all") as "all" | "open" | "closing_soon" | "this_week" | "this_month" | "remote";
  const personalize = searchParams.get("personalize") !== "false";
  const live = searchParams.get("live") !== "false";
  const debugFlag = searchParams.get("debug") === "true";
  const interestsParam = searchParams.get("interests");
  const userInterests = interestsParam
    ? interestsParam.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20)
    : undefined;

  const interpretedChips = q.trim() ? extractInterpretedChips(q) : [];
  const temporalIntent = q.trim() ? parseTemporalIntent(q) : undefined;

  const { results, liveDiscovery, debug } = await searchWithLiveDiscovery(q, {
    category,
    platform,
    statusFilter: status,
    userInterests,
    personalizationEnabled: personalize,
    enableLiveDiscovery: live,
    debug: debugFlag
  });

  return NextResponse.json({
    query: q,
    interpretedChips,
    temporalIntent,
    total: results.length,
    results,
    liveDiscovery,
    ...(debug ? { debug } : {})
  });
}
