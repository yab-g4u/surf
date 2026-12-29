"use client";

import { useState, useEffect } from "react";
import {
  Compass,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Calendar,
  Sliders,
  Check,
  Sparkles,
  CheckCircle2,
  Clock,
  AlertTriangle
} from "lucide-react";
import { RadarItem, SearchResult } from "./types";

interface OpportunityRadarProps {
  userInterests: string[];
  onUpdateInterests: (interests: string[]) => void;
  savedIds?: Set<string>;
  onSaveToggle?: (result: SearchResult, collection: string) => void;
}

const AVAILABLE_INTERESTS = [
  "Systems",
  "Distributed Systems",
  "Databases",
  "Backend",
  "Kubernetes",
  "Frontend",
  "TypeScript",
  "AI",
  "LLMs",
  "Inference",
  "RAG",
  "Open Source",
  "Rust",
  "Go",
  "Python",
  "Remote",
  "Hackathons"
];

export function OpportunityRadar({
  userInterests,
  onUpdateInterests,
  savedIds,
  onSaveToggle
}: OpportunityRadarProps) {
  const [radarItems, setRadarItems] = useState<RadarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showConfig, setShowConfig] = useState(false);

  useEffect(() => {
    let ignore = false;
    async function fetchRadar() {
      setLoading(true);
      try {
        const query = userInterests.join(",");
        const res = await fetch(`/api/radar?interests=${encodeURIComponent(query)}`);
        if (!res.ok) throw new Error("Failed to load radar");
        const data = await res.json();
        if (!ignore) {
          setRadarItems(data.radar || []);
        }
      } catch {
        if (!ignore) setRadarItems([]);
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    fetchRadar();
    return () => {
      ignore = true;
    };
  }, [userInterests]);

  const toggleInterest = (tag: string) => {
    const exists = userInterests.some((i) => i.toLowerCase() === tag.toLowerCase());
    if (exists) {
      onUpdateInterests(userInterests.filter((i) => i.toLowerCase() !== tag.toLowerCase()));
    } else {
      onUpdateInterests([...userInterests, tag]);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">Radar</h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              Personalized Feed
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Opportunities Surf thinks you should see based on your developer interest profile.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowConfig(!showConfig)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition"
        >
          <Sliders className="h-3.5 w-3.5 text-zinc-500" />
          <span>Interest Sensors ({userInterests.length})</span>
        </button>
      </div>

      {/* Interest Sensors Drawer */}
      {showConfig && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle animate-fade-in">
          <p className="text-xs font-semibold text-zinc-800 mb-2">
            Active Interest Sensors (Toggles re-evaluate matches instantly):
          </p>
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
          </div>
        </div>
      )}

      {/* Radar Cards Feed */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-xl border border-zinc-200 bg-zinc-50"
            />
          ))}
        </div>
      ) : radarItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
          <Compass className="mx-auto mb-3 h-7 w-7 text-zinc-300" />
          <p className="text-sm font-medium text-zinc-800">No opportunities indexed yet</p>
          <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
            Configure SearXNG and run live discovery from Sources or search to populate your Radar with real hackathons, jobs, and internships.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {radarItems.map((item) => {
            const isSaved = savedIds?.has(item.document.id);
            return (
              <div
                key={item.id}
                className="group rounded-xl border border-zinc-200 bg-white p-5 shadow-subtle hover:border-zinc-300 transition-all"
              >
                {/* Match percentage & Status pills */}
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono font-semibold text-zinc-800">
                      {item.matchPercentage}% MATCH
                    </span>

                    {item.document.opportunity && (
                      <>
                        {item.document.opportunity.status === "OPEN" && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            <span>OPEN</span>
                            {item.document.opportunity.days_remaining !== null && (
                              <span className="font-normal text-emerald-700/80">
                                ({item.document.opportunity.days_remaining}d left)
                              </span>
                            )}
                          </span>
                        )}

                        {item.document.opportunity.status === "CLOSING_SOON" && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-300/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900 animate-pulse">
                            <Clock className="h-3 w-3 text-amber-600" />
                            <span>CLOSING SOON</span>
                            {item.document.opportunity.days_remaining !== null && (
                              <span>({item.document.opportunity.days_remaining}d left)</span>
                            )}
                          </span>
                        )}

                        {item.document.opportunity.status === "ROLLING" && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                            ROLLING
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  <span className="text-xs text-zinc-400 font-mono">
                    {item.subtitle}
                  </span>
                </div>

                {/* Title */}
                <h2 className="text-base font-semibold text-zinc-950 mb-1.5">
                  <a
                    href={item.document.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-blue-600 transition"
                  >
                    {item.title}
                  </a>
                </h2>

                {/* Reason */}
                <p className="text-xs text-zinc-600 mb-2.5">
                  <span className="font-medium text-zinc-800">Why it matters: </span>
                  {item.reason}
                </p>

                {/* Excerpt */}
                <p className="text-sm text-zinc-500 line-clamp-2 mb-4">
                  {item.document.snippet}
                </p>

                {/* Actions */}
                <div className="flex items-center justify-between border-t border-zinc-100 pt-3 text-xs">
                  <div className="flex items-center gap-3 text-zinc-500 font-mono text-[11px]">
                    {item.deadline && (
                      <span className="flex items-center gap-1 text-zinc-700">
                        <Calendar className="h-3.5 w-3.5" />
                        Deadline: {item.deadline}
                      </span>
                    )}
                    {item.prizes && <span>Prizes: {item.prizes}</span>}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSaveToggle?.(item.document, "Opportunity Radar")}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition ${
                        isSaved
                          ? "border-amber-300 bg-amber-50 text-amber-800 font-medium"
                          : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                      }`}
                    >
                      {isSaved ? (
                        <>
                          <BookmarkCheck className="h-3.5 w-3.5 text-amber-600" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Bookmark className="h-3.5 w-3.5" />
                          <span>Save</span>
                        </>
                      )}
                    </button>

                    <a
                      href={item.document.url}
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
