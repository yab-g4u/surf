"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Calendar,
  Sliders,
  Check,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  XCircle,
  EyeOff,
  RotateCcw,
  Plus,
  X,
  ChevronDown,
  Zap
} from "lucide-react";
import { RadarItem, RadarResponse, SearchResult } from "./types";
import { safeHttpUrl } from "../lib/url-safety";

interface OpportunityRadarProps {
  userInterests: string[];
  onUpdateInterests: (interests: string[]) => void;
  savedIds?: Set<string>;
  savedById?: Map<string, string>;
  collections?: string[];
  onSaveToggle?: (result: SearchResult, collection: string) => void;
  onRemoveSaved?: (id: string) => void;
}

const DEFAULT_INTERESTS = [
  "AI",
  "Python",
  "Remote",
  "Africa",
  "Ethiopia",
  "Hackathons",
  "Agents"
];

const AVAILABLE_INTERESTS = [
  "AI",
  "Python",
  "Remote",
  "Africa",
  "Ethiopia",
  "Hackathons",
  "Agents",
  "Robotics",
  "Local AI",
  "Voice AI",
  "Rust",
  "Machine Learning"
];

const FALLBACK_COLLECTIONS = [
  "AI Jobs",
  "Hackathons",
  "Projects",
  "Research",
  "Ideas",
  "Opportunity Radar"
];

type RadarFilter =
  | "all"
  | "hackathon"
  | "job"
  | "project"
  | "discussion"
  | "closing_soon"
  | "open"
  | "remote";

type RadarSort = "match" | "deadline" | "newest";

function inferDefaultCollection(item: RadarItem): string {
  if (item.document.platform === "devpost" || item.type === "new_hackathon") {
    return "Hackathons";
  }
  if (
    item.document.platform === "jobs" ||
    item.document.opportunity?.opportunity_type === "job" ||
    item.document.opportunity?.opportunity_type === "internship"
  ) {
    return "AI Jobs";
  }
  if (item.type === "interesting_project" || item.document.category === "project") {
    return "Projects";
  }
  return "Opportunity Radar";
}

function getDeadlineSortValue(item: RadarItem): number {
  const days = item.document.opportunity?.days_remaining;
  if (typeof days === "number" && days >= 0) return days;
  if (item.document.opportunity?.status === "CLOSING_SOON") return 1;
  if (item.document.opportunity?.status === "ROLLING") return 9999;
  return 99999;
}

export function OpportunityRadar({
  userInterests,
  onUpdateInterests,
  savedIds,
  savedById,
  collections,
  onSaveToggle,
  onRemoveSaved
}: OpportunityRadarProps) {
  const [radarItems, setRadarItems] = useState<RadarItem[]>([]);
  const [sourcesQueried, setSourcesQueried] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showConfig, setShowConfig] = useState(false);
  const [customInterestInput, setCustomInterestInput] = useState("");
  const [filter, setFilter] = useState<RadarFilter>("all");
  const [sortBy, setSortBy] = useState<RadarSort>("match");
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [openPickerId, setOpenPickerId] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  const availableCollections =
    collections && collections.length > 0 ? collections : FALLBACK_COLLECTIONS;

  // Load dismissed radar items from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem("surf_radar_dismissed");
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setDismissedIds(new Set(parsed.filter((v): v is string => typeof v === "string")));
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }, []);

  // Close collection picker on outside click
  useEffect(() => {
    if (!openPickerId) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setOpenPickerId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [openPickerId]);

  const persistDismissed = (next: Set<string>) => {
    setDismissedIds(next);
    try {
      localStorage.setItem("surf_radar_dismissed", JSON.stringify(Array.from(next)));
    } catch {
      // ignore
    }
  };

  const fetchRadar = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const query = userInterests.join(",");
        const res = await fetch(`/api/radar?interests=${encodeURIComponent(query)}`, {
          signal,
          cache: "no-store"
        });
        const data: RadarResponse = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load live Radar feed");
        }
        if (signal?.aborted) return;
        setRadarItems(Array.isArray(data.radar) ? data.radar : []);
        setSourcesQueried(Array.isArray(data.sourcesQueried) ? data.sourcesQueried : []);
        setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
        setUpdatedAt(data.updatedAt || new Date().toISOString());
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setRadarItems([]);
        setSourcesQueried([]);
        setWarnings([]);
        setError(err instanceof Error ? err.message : "Failed to load live Radar feed");
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [userInterests]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchRadar(controller.signal);
    return () => controller.abort();
  }, [fetchRadar]);

  const toggleInterest = (tag: string) => {
    const exists = userInterests.some((i) => i.toLowerCase() === tag.toLowerCase());
    if (exists) {
      onUpdateInterests(userInterests.filter((i) => i.toLowerCase() !== tag.toLowerCase()));
    } else {
      onUpdateInterests([...userInterests, tag]);
    }
  };

  const handleAddCustomInterest = () => {
    const clean = customInterestInput.trim();
    if (!clean) return;
    if (userInterests.some((i) => i.toLowerCase() === clean.toLowerCase())) {
      setCustomInterestInput("");
      return;
    }
    onUpdateInterests([...userInterests, clean]);
    setCustomInterestInput("");
  };

  const handleDismiss = (id: string) => {
    const next = new Set(dismissedIds);
    next.add(id);
    persistDismissed(next);
  };

  const handleRestoreDismissed = () => {
    persistDismissed(new Set());
  };

  const visibleBase = useMemo(
    () => radarItems.filter((item) => !dismissedIds.has(item.id)),
    [radarItems, dismissedIds]
  );

  const dismissedInFeedCount = radarItems.length - visibleBase.length;

  const filterCounts = useMemo(() => {
    return {
      all: visibleBase.length,
      hackathon: visibleBase.filter(
        (i) => i.document.platform === "devpost" || i.type === "new_hackathon"
      ).length,
      job: visibleBase.filter(
        (i) =>
          i.document.platform === "jobs" ||
          i.document.opportunity?.opportunity_type === "job" ||
          i.document.opportunity?.opportunity_type === "internship"
      ).length,
      project: visibleBase.filter(
        (i) => i.type === "interesting_project" || i.document.category === "project"
      ).length,
      discussion: visibleBase.filter(
        (i) => i.type === "emerging_discussion" || i.document.category === "discussion"
      ).length,
      closing_soon: visibleBase.filter(
        (i) => i.document.opportunity?.status === "CLOSING_SOON"
      ).length,
      open: visibleBase.filter(
        (i) =>
          i.document.opportunity?.status === "OPEN" ||
          i.document.opportunity?.status === "ROLLING"
      ).length,
      remote: visibleBase.filter((i) => Boolean(i.document.opportunity?.remote)).length
    };
  }, [visibleBase]);

  const filteredItems = useMemo(() => {
    const matches = visibleBase.filter((item) => {
      switch (filter) {
        case "hackathon":
          return item.document.platform === "devpost" || item.type === "new_hackathon";
        case "job":
          return (
            item.document.platform === "jobs" ||
            item.document.opportunity?.opportunity_type === "job" ||
            item.document.opportunity?.opportunity_type === "internship"
          );
        case "project":
          return item.type === "interesting_project" || item.document.category === "project";
        case "discussion":
          return (
            item.type === "emerging_discussion" || item.document.category === "discussion"
          );
        case "closing_soon":
          return item.document.opportunity?.status === "CLOSING_SOON";
        case "open":
          return (
            item.document.opportunity?.status === "OPEN" ||
            item.document.opportunity?.status === "ROLLING"
          );
        case "remote":
          return Boolean(item.document.opportunity?.remote);
        default:
          return true;
      }
    });

    const sorted = [...matches];
    if (sortBy === "deadline") {
      sorted.sort((a, b) => {
        const diff = getDeadlineSortValue(a) - getDeadlineSortValue(b);
        return diff !== 0 ? diff : b.matchPercentage - a.matchPercentage;
      });
    } else if (sortBy === "newest") {
      sorted.sort((a, b) => {
        const aTime = a.document.created_at ? new Date(a.document.created_at).getTime() : 0;
        const bTime = b.document.created_at ? new Date(b.document.created_at).getTime() : 0;
        return bTime - aTime;
      });
    } else {
      sorted.sort((a, b) => b.matchPercentage - a.matchPercentage);
    }
    return sorted;
  }, [visibleBase, filter, sortBy]);

  const customInterests = useMemo(
    () =>
      userInterests.filter(
        (tag) => !AVAILABLE_INTERESTS.some((p) => p.toLowerCase() === tag.toLowerCase())
      ),
    [userInterests]
  );

  const filterOptions: { id: RadarFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: filterCounts.all },
    { id: "hackathon", label: "Hackathons", count: filterCounts.hackathon },
    { id: "job", label: "Jobs", count: filterCounts.job },
    { id: "project", label: "Projects", count: filterCounts.project },
    { id: "discussion", label: "Discussions", count: filterCounts.discussion },
    { id: "closing_soon", label: "Closing Soon", count: filterCounts.closing_soon },
    { id: "open", label: "Open / Rolling", count: filterCounts.open },
    { id: "remote", label: "Remote", count: filterCounts.remote }
  ];

  const formattedUpdatedAt = updatedAt
    ? new Date(updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">Radar</h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              {loading ? "Scanning..." : `${filteredItems.length} Live Matches`}
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Live opportunities across Devpost, Remotive Jobs, Hacker News, and GitHub tuned to your interest sensors.
          </p>
          {formattedUpdatedAt && !loading && (
            <p className="mt-1 text-[11px] font-mono text-zinc-400">
              Updated {formattedUpdatedAt}
              {sourcesQueried.length > 0 ? ` · via ${sourcesQueried.join(", ")}` : ""}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchRadar()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition disabled:opacity-50"
            title="Refresh live Radar feed"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-zinc-500 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setShowConfig(!showConfig)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition ${
              showConfig
                ? "border-zinc-900 bg-zinc-900 text-white"
                : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Sensors ({userInterests.length})</span>
          </button>
        </div>
      </div>

      {/* Interest Sensors Drawer */}
      {showConfig && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle space-y-3 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-800">
              Active Interest Sensors (changes refresh live matches automatically)
            </p>
            <button
              type="button"
              onClick={() => onUpdateInterests(DEFAULT_INTERESTS)}
              className="text-[11px] text-zinc-500 hover:text-zinc-900 underline"
            >
              Reset defaults
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {AVAILABLE_INTERESTS.map((tag) => {
              const active = userInterests.some(
                (i) => i.toLowerCase() === tag.toLowerCase()
              );
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleInterest(tag)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs transition ${
                    active
                      ? "border-zinc-800 bg-zinc-900 text-white font-medium"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                  }`}
                >
                  {active && <Check className="h-3 w-3" />}
                  <span>{tag}</span>
                </button>
              );
            })}

            {customInterests.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-900"
              >
                <span>{tag}</span>
                <button
                  type="button"
                  onClick={() => toggleInterest(tag)}
                  className="text-blue-600 hover:text-blue-900"
                  title={`Remove ${tag}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>

          {/* Add Custom Sensor */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAddCustomInterest();
            }}
            className="flex items-center gap-2 pt-2 border-t border-zinc-100"
          >
            <input
              type="text"
              value={customInterestInput}
              onChange={(e) => setCustomInterestInput(e.target.value)}
              placeholder="Add custom sensor (e.g. TypeScript, Solana, Climate, Kenya)..."
              className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-1.5 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-400 focus:bg-white"
            />
            <button
              type="submit"
              disabled={!customInterestInput.trim()}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 transition disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </form>
        </div>
      )}

      {/* Filter & Sort Bar */}
      {!error && (radarItems.length > 0 || !loading) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-white p-2.5 shadow-subtle">
          <div className="flex flex-wrap items-center gap-1">
            {filterOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition font-medium ${
                  filter === opt.id
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`font-mono text-[10px] ${
                    filter === opt.id ? "text-zinc-300" : "text-zinc-400"
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-zinc-400">Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as RadarSort)}
              className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-800 outline-none focus:border-zinc-400"
            >
              <option value="match">Best Match</option>
              <option value="deadline">Deadline Soonest</option>
              <option value="newest">Newest</option>
            </select>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {error && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchRadar()}
            className="rounded-lg border border-rose-300 bg-white px-3 py-1 font-medium text-rose-800 hover:bg-rose-100 transition"
          >
            Retry
          </button>
        </div>
      )}

      {/* Partial Warnings */}
      {!error && warnings.length > 0 && !loading && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-[11px] text-amber-900">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
          <span>Partial source warning: {warnings.join(" · ")}</span>
        </div>
      )}

      {/* Dismissed Items Notice */}
      {dismissedInFeedCount > 0 && !loading && (
        <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-[11px] text-zinc-500">
          <span>
            {dismissedInFeedCount} {dismissedInFeedCount === 1 ? "item" : "items"} hidden from your Radar feed.
          </span>
          <button
            type="button"
            onClick={handleRestoreDismissed}
            className="inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-zinc-950"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Restore hidden</span>
          </button>
        </div>
      )}

      {/* Radar Feed */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-zinc-200 bg-white p-5 space-y-2.5 animate-pulse shadow-subtle"
            >
              <div className="flex items-center gap-2">
                <div className="h-4 w-20 bg-zinc-200 rounded" />
                <div className="h-4 w-16 bg-zinc-100 rounded" />
              </div>
              <div className="h-5 w-2/3 bg-zinc-200 rounded" />
              <div className="h-3 w-full bg-zinc-100 rounded" />
              <div className="h-3 w-4/5 bg-zinc-100 rounded" />
            </div>
          ))}
        </div>
      ) : !error && filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-10 text-center text-xs text-zinc-500">
          <AlertTriangle className="mx-auto h-6 w-6 text-zinc-300 mb-2" />
          <p className="text-sm font-semibold text-zinc-800">
            {radarItems.length === 0
              ? "No live Radar matches returned"
              : visibleBase.length === 0
                ? "All current Radar matches are hidden"
                : "No matches in this filter"}
          </p>
          <p className="mt-1 text-zinc-400">
            {radarItems.length === 0
              ? "Try broadening your interest sensors or refreshing the live feed."
              : visibleBase.length === 0
                ? "Restore hidden items or refresh to discover new matches."
                : "Switch back to All or adjust your active sensors."}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            {filter !== "all" && (
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Show All Matches
              </button>
            )}
            {dismissedInFeedCount > 0 && (
              <button
                type="button"
                onClick={handleRestoreDismissed}
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Restore Hidden ({dismissedInFeedCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchRadar()}
              className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
            >
              Refresh Feed
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => {
            const isSaved = savedIds?.has(item.document.id) ?? false;
            const savedCollection = savedById?.get(item.document.id);
            const defaultCol = inferDefaultCollection(item);
            const safeUrl = safeHttpUrl(item.document.url, "#");
            const opp = item.document.opportunity;

            return (
              <div
                key={item.id}
                className="group rounded-xl border border-zinc-200 bg-white p-5 shadow-subtle hover:border-zinc-300 transition-all"
              >
                {/* Match percentage & Status pills */}
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono font-semibold text-zinc-800">
                      {item.matchPercentage}% MATCH
                    </span>

                    <span className="rounded bg-zinc-50 border border-zinc-200/80 px-2 py-0.5 text-[10px] font-mono text-zinc-600 uppercase">
                      {item.badge}
                    </span>

                    {opp?.status === "OPEN" && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        <span>OPEN</span>
                        {opp.days_remaining !== null && opp.days_remaining !== undefined && (
                          <span className="font-normal text-emerald-700/80">
                            ({opp.days_remaining}d left)
                          </span>
                        )}
                      </span>
                    )}

                    {opp?.status === "CLOSING_SOON" && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-300/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                        <Clock className="h-3 w-3 text-amber-600" />
                        <span>CLOSING SOON</span>
                        {opp.days_remaining !== null && opp.days_remaining !== undefined && (
                          <span>({opp.days_remaining}d left)</span>
                        )}
                      </span>
                    )}

                    {opp?.status === "ROLLING" && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                        <Zap className="h-3 w-3 text-sky-600" />
                        <span>ROLLING</span>
                      </span>
                    )}

                    {opp?.remote && (
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700">
                        Remote
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] text-zinc-400 font-mono">
                    {item.subtitle}
                  </span>
                </div>

                {/* Title */}
                <h2 className="text-base font-semibold text-zinc-950 mb-1.5">
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-blue-600 transition"
                  >
                    {item.title}
                  </a>
                </h2>

                {/* Reason */}
                <p className="text-xs text-zinc-600 mb-2">
                  <span className="font-medium text-zinc-800">Why it matters: </span>
                  {item.reason}
                </p>

                {/* Excerpt */}
                <p className="text-sm text-zinc-500 line-clamp-2 mb-4">
                  {item.document.snippet}
                </p>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3 text-zinc-500 font-mono text-[11px]">
                    {item.deadline && (
                      <span className="flex items-center gap-1 text-zinc-700">
                        <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                        {item.deadline}
                      </span>
                    )}
                    {item.prizes && <span>Prizes: {item.prizes}</span>}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDismiss(item.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-1 text-xs text-zinc-400 hover:border-zinc-200 hover:bg-zinc-50 hover:text-zinc-700 transition"
                      title="Hide this item from Radar"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Hide</span>
                    </button>

                    {/* Split Save / Collection Picker */}
                    <div
                      className="relative inline-flex"
                      ref={openPickerId === item.id ? pickerRef : null}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (isSaved) {
                            setOpenPickerId(openPickerId === item.id ? null : item.id);
                          } else {
                            onSaveToggle?.(item.document, defaultCol);
                          }
                        }}
                        className={`inline-flex items-center gap-1 rounded-l-lg border px-2.5 py-1 text-xs transition ${
                          isSaved
                            ? "border-amber-300 bg-amber-50 text-amber-800 font-medium"
                            : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900"
                        }`}
                        title={
                          isSaved
                            ? `Saved in ${savedCollection || defaultCol}`
                            : `Save to ${defaultCol}`
                        }
                      >
                        {isSaved ? (
                          <>
                            <BookmarkCheck className="h-3.5 w-3.5 text-amber-600" />
                            <span>{savedCollection || "Saved"}</span>
                          </>
                        ) : (
                          <>
                            <Bookmark className="h-3.5 w-3.5" />
                            <span>Save</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenPickerId(openPickerId === item.id ? null : item.id)
                        }
                        className={`rounded-r-lg border border-l-0 px-1.5 py-1 transition ${
                          isSaved
                            ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100"
                            : "border-zinc-200 bg-white text-zinc-400 hover:border-zinc-300 hover:text-zinc-700"
                        }`}
                        title="Choose collection"
                      >
                        <ChevronDown className="h-3 w-3" />
                      </button>

                      {openPickerId === item.id && (
                        <div className="absolute right-0 bottom-full mb-1.5 z-30 w-52 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-elevated animate-fade-in">
                          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                            {isSaved ? "Move to Collection" : "Save to Collection"}
                          </p>
                          <div className="max-h-52 overflow-y-auto space-y-0.5">
                            {availableCollections.map((col) => {
                              const isCurrent = isSaved && savedCollection === col;
                              return (
                                <button
                                  key={col}
                                  type="button"
                                  onClick={() => {
                                    onSaveToggle?.(item.document, col);
                                    setOpenPickerId(null);
                                  }}
                                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition ${
                                    isCurrent
                                      ? "bg-amber-50 text-amber-900 font-medium"
                                      : "text-zinc-700 hover:bg-zinc-100"
                                  }`}
                                >
                                  <span className="truncate">{col}</span>
                                  {isCurrent && (
                                    <Check className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          {isSaved && (
                            <div className="mt-1 border-t border-zinc-100 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  if (onRemoveSaved) {
                                    onRemoveSaved(item.document.id);
                                  } else if (savedCollection) {
                                    onSaveToggle?.(item.document, savedCollection);
                                  }
                                  setOpenPickerId(null);
                                }}
                                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-rose-600 hover:bg-rose-50 transition"
                              >
                                <span>Remove from Saved</span>
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1 text-xs font-medium text-white hover:bg-zinc-800 transition"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
