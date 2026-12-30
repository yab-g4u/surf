import { NextRequest, NextResponse } from "next/server";
import { searchLive, extractInterpretedChips } from "@/lib/search";
import { parseTemporalIntent } from "@/lib/temporal";
import { CategoryType } from "@/components/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") ?? "";
    const category = (searchParams.get("category") ?? "all") as CategoryType;
    const platform = searchParams.get("platform") ?? "all";
    const status = (searchParams.get("status") ?? "all") as
      | "all"
      | "open"
      | "closing_soon"
      | "this_week"
      | "this_month"
      | "remote";
    const personalize = searchParams.get("personalize") !== "false";
    const interestsParam = searchParams.get("interests");
    const userInterests = interestsParam
      ? interestsParam.split(",").map((s) => s.trim()).filter(Boolean)
      : undefined;

    const interpretedChips = q.trim() ? extractInterpretedChips(q) : [];
    const temporalIntent = q.trim() ? parseTemporalIntent(q) : undefined;

    const { results, sourcesQueried, warnings } = await searchLive(q, {
      category,
      platform,
      statusFilter: status,
      userInterests,
      personalizationEnabled: personalize
    });

    return NextResponse.json({
      query: q,
      interpretedChips,
      temporalIntent,
      total: results.length,
      results,
      sourcesQueried,
      warnings: warnings.length > 0 ? warnings : undefined
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Live search failed";
    return NextResponse.json(
      { error: message, results: [], total: 0, interpretedChips: [] },
      { status: 500 }
    );
  }
}
