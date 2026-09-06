import { NextRequest, NextResponse } from "next/server";
import { searchDocuments, extractInterpretedChips } from "@/lib/search";
import { parseTemporalIntent } from "@/lib/temporal";
import { CategoryType } from "@/components/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  const category = (searchParams.get("category") ?? "all") as CategoryType;
  const platform = searchParams.get("platform") ?? "all";
  const status = (searchParams.get("status") ?? "all") as any;
  const personalize = searchParams.get("personalize") !== "false";
  const interestsParam = searchParams.get("interests");
  const userInterests = interestsParam ? interestsParam.split(",").map((s) => s.trim()) : undefined;

  const interpretedChips = q.trim() ? extractInterpretedChips(q) : [];
  const temporalIntent = q.trim() ? parseTemporalIntent(q) : undefined;

  const results = searchDocuments(q, {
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
    results
  });
}
