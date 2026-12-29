import { NextRequest, NextResponse } from "next/server";
import { executeSearxngWebSearch } from "@/lib/searxng/service";
import type { SearxngTimeRange, SearxngWebCategory } from "@/lib/searxng/types";

export const dynamic = "force-dynamic";

function parsePositiveInt(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return parsed;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";
  const category = (searchParams.get("category") ?? "general") as SearxngWebCategory;
  const page = parsePositiveInt(searchParams.get("page") ?? searchParams.get("pageno"), 1);
  const limit = parsePositiveInt(searchParams.get("limit"), 20);
  const language = searchParams.get("language") ?? searchParams.get("lang") ?? "en";
  const timeRange = (searchParams.get("time_range") ?? searchParams.get("timeRange") ?? undefined) as
    | SearxngTimeRange
    | undefined;

  const result = await executeSearxngWebSearch({
    query,
    category,
    page,
    limit,
    language,
    timeRange
  });

  if (!result.ok) {
    const status =
      result.errorCode === "INVALID_QUERY"
        ? 400
        : result.errorCode === "NOT_CONFIGURED" || result.errorCode === "INVALID_URL"
          ? 503
          : 502;
    return NextResponse.json(result, {
      status,
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  }

  return NextResponse.json(result, {
    status: 200,
    headers: { "Cache-Control": "no-store, max-age=0" }
  });
}
