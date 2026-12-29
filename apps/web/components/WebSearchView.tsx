"use client";

import { useState } from "react";
import {
  Search,
  Globe,
  Newspaper,
  Image as ImageIcon,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  AlertTriangle,
  Loader2,
  X
} from "lucide-react";
import type {
  NormalizedWebResult,
  SearxngTimeRange,
  SearxngWebCategory,
  WebSearchResponse
} from "@/lib/searxng/types";

const CATEGORIES: { id: SearxngWebCategory; label: string; icon: typeof Globe }[] = [
  { id: "general", label: "Web", icon: Globe },
  { id: "news", label: "News", icon: Newspaper },
  { id: "images", label: "Images", icon: ImageIcon }
];

const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "all", label: "All languages" },
  { value: "fr", label: "French" },
  { value: "es", label: "Spanish" },
  { value: "de", label: "German" },
  { value: "pt", label: "Portuguese" },
  { value: "ar", label: "Arabic" },
  { value: "zh", label: "Chinese" },
  { value: "ja", label: "Japanese" },
  { value: "am", label: "Amharic" }
] as const;

const TIME_RANGES: { value: "" | SearxngTimeRange; label: string }[] = [
  { value: "", label: "Any time" },
  { value: "day", label: "Past 24 hours" },
  { value: "week", label: "Past week" },
  { value: "month", label: "Past month" },
  { value: "year", label: "Past year" }
];

const LIMITS = [10, 20, 30] as const;

function getSafeHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function WebSearchView() {
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [category, setCategory] = useState<SearxngWebCategory>("general");
  const [language, setLanguage] = useState("en");
  const [timeRange, setTimeRange] = useState<"" | SearxngTimeRange>("");
  const [limit, setLimit] = useState<number>(20);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<WebSearchResponse | null>(null);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);

  const runSearch = async (opts: {
    q: string;
    cat: SearxngWebCategory;
    pg: number;
    lang: string;
    range: "" | SearxngTimeRange;
    lim: number;
  }) => {
    const trimmed = opts.q.trim();
    if (!trimmed) {
      setError({ code: "INVALID_QUERY", message: "Please enter a search query." });
      setData(null);
      return;
    }

    setLoading(true);
    setError(null);
    setSubmittedQuery(trimmed);

    try {
      const params = new URLSearchParams({
        q: trimmed,
        category: opts.cat,
        page: String(opts.pg),
        language: opts.lang,
        limit: String(opts.lim)
      });
      if (opts.range) {
        params.set("time_range", opts.range);
      }

      const res = await fetch(`/api/web-search?${params.toString()}`, {
        cache: "no-store"
      });
      const payload = (await res.json()) as WebSearchResponse;

      if (!res.ok || !payload.ok) {
        setData(null);
        setError({
          code: payload.errorCode,
          message: payload.error ?? `Search failed with HTTP ${res.status}`
        });
        return;
      }

      setData(payload);
    } catch (err) {
      setData(null);
      setError({
        code: "NETWORK_ERROR",
        message: err instanceof Error ? err.message : "Failed to reach search API"
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    runSearch({
      q: query,
      cat: category,
      pg: 1,
      lang: language,
      range: timeRange,
      lim: limit
    });
  };

  const handleCategoryChange = (next: SearxngWebCategory) => {
    setCategory(next);
    setPage(1);
    if (submittedQuery || query.trim()) {
      runSearch({
        q: query.trim() || submittedQuery,
        cat: next,
        pg: 1,
        lang: language,
        range: timeRange,
        lim: limit
      });
    }
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || loading) return;
    setPage(nextPage);
    runSearch({
      q: submittedQuery || query,
      cat: category,
      pg: nextPage,
      lang: language,
      range: timeRange,
      lim: limit
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const formatDate = (iso: string | null) => {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric"
      });
    } catch {
      return null;
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="border-b border-zinc-200 pb-4">
        <div className="flex items-center gap-2 mb-1">
          <h1 className="text-xl font-bold tracking-tight text-zinc-950">Web Search</h1>
          <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
            SearXNG
          </span>
        </div>
        <p className="text-sm text-zinc-500">
          Direct web, news, and image search powered by your configured SearXNG instance.
        </p>
      </div>

      {/* Search Controls Card */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle space-y-3">
        <form onSubmit={handleSubmit} className="relative flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the web, news, or images..."
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3.5 py-2.5 pl-9 pr-9 text-sm text-zinc-900 placeholder-zinc-400 outline-none transition focus:border-zinc-400 focus:bg-white"
            />
            <Search className="absolute left-3 top-3 h-4 w-4 text-zinc-400" />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 top-3 text-zinc-400 hover:text-zinc-700"
                aria-label="Clear search query"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 transition disabled:opacity-40 shrink-0"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Searching...</span>
              </>
            ) : (
              <span>Search</span>
            )}
          </button>
        </form>

        {/* Category Tabs + Language / Time Range / Limit */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3">
          <div className="flex items-center gap-1">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-zinc-900 text-white shadow-subtle"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={language}
              onChange={(e) => {
                const next = e.target.value;
                setLanguage(next);
                if (submittedQuery) {
                  setPage(1);
                  runSearch({
                    q: submittedQuery,
                    cat: category,
                    pg: 1,
                    lang: next,
                    range: timeRange,
                    lim: limit
                  });
                }
              }}
              aria-label="Language"
              className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-700 outline-none focus:border-zinc-400"
            >
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>

            <select
              value={timeRange}
              onChange={(e) => {
                const next = e.target.value as "" | SearxngTimeRange;
                setTimeRange(next);
                if (submittedQuery) {
                  setPage(1);
                  runSearch({
                    q: submittedQuery,
                    cat: category,
                    pg: 1,
                    lang: language,
                    range: next,
                    lim: limit
                  });
                }
              }}
              aria-label="Time range"
              className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-700 outline-none focus:border-zinc-400"
            >
              {TIME_RANGES.map((t) => (
                <option key={t.value || "any"} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>

            <select
              value={limit}
              onChange={(e) => {
                const next = Number(e.target.value);
                setLimit(next);
                if (submittedQuery) {
                  setPage(1);
                  runSearch({
                    q: submittedQuery,
                    cat: category,
                    pg: 1,
                    lang: language,
                    range: timeRange,
                    lim: next
                  });
                }
              }}
              aria-label="Result limit"
              className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-700 outline-none focus:border-zinc-400"
            >
              {LIMITS.map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-zinc-200 bg-white p-5 space-y-2 animate-pulse"
            >
              <div className="h-3 w-36 rounded bg-zinc-200" />
              <div className="h-5 w-2/3 rounded bg-zinc-200" />
              <div className="h-3 w-full rounded bg-zinc-100" />
            </div>
          ))}
        </div>
      )}

      {/* Error / Not Configured State */}
      {!loading && error && (
        <div
          className={`rounded-xl border p-5 text-sm ${
            error.code === "NOT_CONFIGURED"
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          <div className="flex items-start gap-3">
            {error.code === "NOT_CONFIGURED" ? (
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="font-semibold">
                {error.code === "NOT_CONFIGURED"
                  ? "SearXNG is not configured"
                  : error.code === "INVALID_QUERY"
                    ? "Invalid search query"
                    : "Search request failed"}
              </p>
              <p className="text-xs leading-relaxed opacity-90">{error.message}</p>
            </div>
          </div>
        </div>
      )}

      {/* Unavailable Engine Notice */}
      {!loading && data && data.unresponsiveEngines.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs text-amber-800">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            Some engines were temporarily unavailable: {data.unresponsiveEngines.join(", ")}
          </span>
        </div>
      )}

      {/* Results Header */}
      {!loading && data && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 font-mono px-1">
          <span>
            {data.totalReturned} {data.totalReturned === 1 ? "result" : "results"} on page{" "}
            {data.page} for “{data.query}”
            {data.cached ? " (cached)" : ""}
          </span>
          <span>{data.latencyMs}ms</span>
        </div>
      )}

      {/* Empty Results */}
      {!loading && data && data.results.length === 0 && (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
          <Search className="mx-auto mb-3 h-7 w-7 text-zinc-300" />
          <p className="text-sm font-medium text-zinc-800">No results returned</p>
          <p className="mt-1 text-xs text-zinc-500">
            Try a different query, category, language, or time range.
          </p>
        </div>
      )}

      {/* Image Grid Results */}
      {!loading && data && data.results.length > 0 && category === "images" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {data.results.map((item: NormalizedWebResult) => {
            const href = getSafeHttpsUrl(item.url);
            const imgSrc = getSafeHttpsUrl(item.thumbnailUrl ?? item.imageUrl);
            if (!href) return null;
            return (
              <a
                key={item.id}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="group overflow-hidden rounded-xl border border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-subtle transition flex flex-col"
              >
                <div className="aspect-square bg-zinc-100 overflow-hidden flex items-center justify-center">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform"
                    />
                  ) : (
                    <ImageIcon className="h-6 w-6 text-zinc-300" />
                  )}
                </div>
                <div className="p-2.5 text-xs space-y-0.5">
                  <p className="font-medium text-zinc-900 line-clamp-1">{item.title}</p>
                  <p className="font-mono text-[10px] text-zinc-400 truncate">
                    {item.sourceDomain}
                  </p>
                </div>
              </a>
            );
          })}
        </div>
      )}

      {/* Web & News List Results */}
      {!loading && data && data.results.length > 0 && category !== "images" && (
        <div className="space-y-3">
          {data.results.map((item: NormalizedWebResult) => {
            const href = getSafeHttpsUrl(item.url);
            if (!href) return null;
            const dateLabel = formatDate(item.publishedDate);
            return (
              <article
                key={item.id}
                className="group rounded-xl border border-zinc-200/80 bg-white p-5 hover:border-zinc-300 hover:shadow-subtle transition"
              >
                <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-500">
                  <span className="text-zinc-700 font-medium">{item.sourceDomain}</span>
                  <span className="text-zinc-300">·</span>
                  <span>{item.engine}</span>
                  {dateLabel && (
                    <>
                      <span className="text-zinc-300">·</span>
                      <span>{dateLabel}</span>
                    </>
                  )}
                </div>

                <h2 className="text-base font-semibold text-zinc-950 mb-1">
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-blue-600 transition-colors"
                  >
                    <span>{item.title}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 text-zinc-400 shrink-0 transition-opacity" />
                  </a>
                </h2>

                {item.snippet && (
                  <p className="text-sm text-zinc-600 leading-relaxed line-clamp-3">
                    {item.snippet}
                  </p>
                )}

                <p className="mt-2 font-mono text-[11px] text-zinc-400 truncate">{href}</p>
              </article>
            );
          })}
        </div>
      )}

      {/* Suggestions */}
      {!loading && data && data.suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs pt-2">
          <span className="text-zinc-400">Related:</span>
          {data.suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setQuery(s);
                setPage(1);
                runSearch({
                  q: s,
                  cat: category,
                  pg: 1,
                  lang: language,
                  range: timeRange,
                  lim: limit
                });
              }}
              className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 transition"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Pagination */}
      {!loading && data && (data.page > 1 || data.hasMore) && (
        <div className="flex items-center justify-between border-t border-zinc-200 pt-4">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => handlePageChange(page - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Previous</span>
          </button>

          <span className="font-mono text-xs text-zinc-500">Page {page}</span>

          <button
            type="button"
            disabled={!data.hasMore}
            onClick={() => handlePageChange(page + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition disabled:opacity-40"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
