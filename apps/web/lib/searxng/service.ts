import { defaultSearxngClient, SearxngClient } from "./client";
import { canonicalizeUrl, isSafeHttpsUrl, stripHtml } from "./relevanceFilter";
import type {
  NormalizedWebResult,
  SearxngRawResult,
  SearxngTimeRange,
  SearxngWebCategory,
  WebSearchRequest,
  WebSearchResponse
} from "./types";

const ALLOWED_CATEGORIES = new Set<SearxngWebCategory>(["general", "news", "images", "it"]);
const ALLOWED_TIME_RANGES = new Set<SearxngTimeRange>(["day", "week", "month", "year"]);
const MAX_QUERY_LENGTH = 240;
const MIN_LIMIT = 1;
const MAX_LIMIT = 50;
const MAX_PAGE = 20;
const LANGUAGE_PATTERN = /^[a-z]{2}(?:-[A-Z]{2})?$|^all$/;

function getDefaultLimit(): number {
  const parsed = Number.parseInt(process.env.SEARXNG_DEFAULT_LIMIT ?? "", 10);
  if (Number.isFinite(parsed) && parsed >= MIN_LIMIT && parsed <= MAX_LIMIT) {
    return parsed;
  }
  return 20;
}

function getDefaultLanguage(): string {
  const raw = (process.env.SEARXNG_DEFAULT_LANG ?? "").trim();
  if (raw && LANGUAGE_PATTERN.test(raw)) return raw;
  return "en";
}

function stableResultId(category: SearxngWebCategory, canonicalUrl: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonicalUrl.length; i++) {
    hash ^= canonicalUrl.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `sxw:${category}:${hash.toString(16).padStart(8, "0")}`;
}

function sanitizeQuery(raw: string): string {
  // Strip ASCII control characters and collapse whitespace to prevent malformed queries
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function safeImageUrl(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function normalizeWebCategory(input?: string | null): SearxngWebCategory {
  if (!input) return "general";
  const lower = input.toLowerCase().trim() as SearxngWebCategory;
  return ALLOWED_CATEGORIES.has(lower) ? lower : "general";
}

export function normalizeTimeRange(input?: string | null): SearxngTimeRange | undefined {
  if (!input) return undefined;
  const lower = input.toLowerCase().trim() as SearxngTimeRange;
  return ALLOWED_TIME_RANGES.has(lower) ? lower : undefined;
}

export function normalizeLanguage(input?: string | null): string {
  if (!input) return getDefaultLanguage();
  const trimmed = input.trim();
  if (trimmed.toLowerCase() === "all") return "all";
  // Support forms like "en", "fr", "en-US"
  const parts = trimmed.split("-");
  const normalized =
    parts.length === 2
      ? `${parts[0].toLowerCase()}-${parts[1].toUpperCase()}`
      : parts[0].toLowerCase();
  return LANGUAGE_PATTERN.test(normalized) ? normalized : getDefaultLanguage();
}

export function normalizeWebResult(
  raw: SearxngRawResult,
  category: SearxngWebCategory
): NormalizedWebResult | null {
  const canonicalUrl = canonicalizeUrl(raw.url);
  if (!canonicalUrl || !isSafeHttpsUrl(canonicalUrl)) {
    return null;
  }

  let sourceDomain = "";
  try {
    sourceDomain = new URL(canonicalUrl).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }

  const title = stripHtml(raw.title ?? "").trim() || sourceDomain;
  const snippet = stripHtml(raw.content ?? "").trim();
  const engines = Array.isArray(raw.engines)
    ? raw.engines.filter((e): e is string => typeof e === "string" && e.length > 0)
    : raw.engine
      ? [raw.engine]
      : [];

  const publishedDate =
    raw.publishedDate && !Number.isNaN(new Date(raw.publishedDate).getTime())
      ? new Date(raw.publishedDate).toISOString()
      : null;

  const thumbnailUrl = safeImageUrl(raw.thumbnail_src) ?? safeImageUrl(raw.thumbnail);
  const imageUrl = safeImageUrl(raw.img_src) ?? thumbnailUrl;

  return {
    id: stableResultId(category, canonicalUrl),
    title,
    url: canonicalUrl,
    sourceDomain,
    snippet,
    category,
    engine: raw.engine ?? engines[0] ?? "searxng",
    engines,
    publishedDate,
    score:
      typeof raw.score === "number" && Number.isFinite(raw.score)
        ? Number(raw.score.toFixed(4))
        : null,
    imageUrl,
    thumbnailUrl,
    sourceName: typeof raw.source === "string" && raw.source.trim() ? stripHtml(raw.source) : null
  };
}

/**
 * Independent, modular Node.js search service wrapping SearXNG JSON search
 * for general web, news, images, and IT search with pagination, language
 * preferences, result limits, validation, and graceful unavailable-engine handling.
 */
export async function executeSearxngWebSearch(
  req: WebSearchRequest,
  client: SearxngClient = defaultSearxngClient
): Promise<WebSearchResponse> {
  const category = normalizeWebCategory(req.category);
  const language = normalizeLanguage(req.language);
  const timeRange = normalizeTimeRange(req.timeRange);
  const page =
    typeof req.page === "number" && Number.isFinite(req.page)
      ? Math.max(1, Math.min(Math.floor(req.page), MAX_PAGE))
      : 1;
  const limit =
    typeof req.limit === "number" && Number.isFinite(req.limit)
      ? Math.max(MIN_LIMIT, Math.min(Math.floor(req.limit), MAX_LIMIT))
      : getDefaultLimit();

  const cleanedQuery = sanitizeQuery(req.query ?? "");

  if (!cleanedQuery) {
    return {
      ok: false,
      query: "",
      category,
      page,
      limit,
      language,
      timeRange,
      totalReturned: 0,
      estimatedTotal: null,
      hasMore: false,
      results: [],
      suggestions: [],
      unresponsiveEngines: [],
      cached: false,
      latencyMs: 0,
      errorCode: "INVALID_QUERY",
      error: "Please enter a non-empty search query."
    };
  }

  if (cleanedQuery.length > MAX_QUERY_LENGTH) {
    return {
      ok: false,
      query: cleanedQuery.slice(0, MAX_QUERY_LENGTH),
      category,
      page,
      limit,
      language,
      timeRange,
      totalReturned: 0,
      estimatedTotal: null,
      hasMore: false,
      results: [],
      suggestions: [],
      unresponsiveEngines: [],
      cached: false,
      latencyMs: 0,
      errorCode: "INVALID_QUERY",
      error: `Query exceeds maximum length of ${MAX_QUERY_LENGTH} characters.`
    };
  }

  const response = await client.search({
    q: cleanedQuery,
    categories: [category],
    time_range: timeRange,
    pageno: page,
    language: language === "all" ? undefined : language,
    rawQuery: cleanedQuery,
    intent: "general_dev",
    appliedScopes: [],
    exclusions: []
  });

  if (!response.ok) {
    return {
      ok: false,
      query: cleanedQuery,
      category,
      page,
      limit,
      language,
      timeRange,
      totalReturned: 0,
      estimatedTotal: null,
      hasMore: false,
      results: [],
      suggestions: [],
      unresponsiveEngines: response.unresponsiveEngines ?? [],
      cached: response.cached,
      latencyMs: response.latencyMs,
      errorCode: response.errorCode ?? "NETWORK_ERROR",
      error: response.error ?? "Unable to reach SearXNG instance."
    };
  }

  const seenUrls = new Set<string>();
  const normalized: NormalizedWebResult[] = [];
  for (const raw of response.results) {
    const item = normalizeWebResult(raw, category);
    if (!item) continue;
    if (seenUrls.has(item.url)) continue;
    seenUrls.add(item.url);
    normalized.push(item);
    if (normalized.length >= limit) break;
  }

  const hasMore = response.results.length >= Math.min(limit, 10) && page < MAX_PAGE;

  return {
    ok: true,
    query: cleanedQuery,
    category,
    page,
    limit,
    language,
    timeRange,
    totalReturned: normalized.length,
    estimatedTotal: response.numberOfResults ?? null,
    hasMore,
    results: normalized,
    suggestions: response.suggestions ?? [],
    unresponsiveEngines: response.unresponsiveEngines ?? [],
    cached: response.cached,
    latencyMs: response.latencyMs
  };
}
