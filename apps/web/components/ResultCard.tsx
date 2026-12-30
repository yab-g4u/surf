"use client";

import { useState, useRef, useEffect } from "react";
import {
  Bookmark,
  BookmarkCheck,
  ArrowUpRight,
  Sparkles,
  Check,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  Zap,
  HelpCircle,
  X,
  Calendar,
  ExternalLink
} from "lucide-react";
import { PlatformType, SearchResult } from "./types";
import { safeHttpUrl } from "../lib/url-safety";

interface ResultCardProps {
  result: SearchResult;
  selected?: boolean;
  isSaved?: boolean;
  savedCollection?: string;
  collections?: string[];
  onSaveToggle?: (result: SearchResult, collection: string) => void;
  onRemoveSaved?: (id: string) => void;
  onSelectTag?: (tag: string) => void;
}

const PLATFORM_META: Record<
  PlatformType,
  { label: string; dot: string; textColor: string }
> = {
  reddit: { label: "Reddit", dot: "bg-orange-500", textColor: "text-orange-700" },
  telegram: { label: "Telegram", dot: "bg-sky-500", textColor: "text-sky-700" },
  devpost: { label: "Devpost", dot: "bg-teal-600", textColor: "text-teal-700" },
  x: { label: "X", dot: "bg-zinc-800", textColor: "text-zinc-800" },
  linkedin: { label: "LinkedIn", dot: "bg-blue-600", textColor: "text-blue-700" },
  github: { label: "GitHub", dot: "bg-emerald-600", textColor: "text-emerald-700" },
  hn: { label: "Hacker News", dot: "bg-amber-600", textColor: "text-amber-700" },
  devto: { label: "DEV.to", dot: "bg-indigo-600", textColor: "text-indigo-700" },
  stackoverflow: { label: "Stack Overflow", dot: "bg-orange-600", textColor: "text-orange-700" },
  arxiv: { label: "arXiv", dot: "bg-rose-600", textColor: "text-rose-700" },
  npm: { label: "npm", dot: "bg-red-500", textColor: "text-red-700" },
  jobs: { label: "Remote Jobs", dot: "bg-emerald-500", textColor: "text-emerald-700" },
  web: { label: "Web", dot: "bg-slate-600", textColor: "text-slate-700" }
};

const DEFAULT_COLLECTIONS = [
  "AI Jobs",
  "Hackathons",
  "People to Follow",
  "Projects",
  "Research",
  "Ideas"
];

export function ResultCard({
  result,
  selected = false,
  isSaved = false,
  savedCollection,
  collections,
  onSaveToggle,
  onRemoveSaved,
  onSelectTag
}: ResultCardProps) {
  const [showExplanation, setShowExplanation] = useState(false);
  const [showCollections, setShowCollections] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const collectionRef = useRef<HTMLDivElement | null>(null);

  const availableCollections = collections && collections.length > 0 ? collections : DEFAULT_COLLECTIONS;

  const platformInfo = PLATFORM_META[result.platform] ?? {
    label: result.platform,
    dot: "bg-zinc-400",
    textColor: "text-zinc-600"
  };

  useEffect(() => {
    if (!showExplanation) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShowExplanation(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showExplanation]);

  useEffect(() => {
    if (!showCollections) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (collectionRef.current && !collectionRef.current.contains(e.target as Node)) {
        setShowCollections(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showCollections]);

  const formattedDate = result.created_at
    ? new Date(result.created_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric"
      })
    : null;

  const opp = result.opportunity;

  const subreddit =
    result.metadata && typeof result.metadata.subreddit === "string"
      ? result.metadata.subreddit
      : null;
  const compensation =
    result.metadata && typeof result.metadata.compensation === "string"
      ? result.metadata.compensation
      : null;
  const prizes =
    result.metadata && typeof result.metadata.prizes === "string"
      ? result.metadata.prizes
      : null;
  const stars =
    result.metadata && typeof result.metadata.stars === "number"
      ? result.metadata.stars
      : null;
  const points =
    result.metadata && typeof result.metadata.points === "number"
      ? result.metadata.points
      : null;
  const comments =
    result.metadata && typeof result.metadata.comments === "number"
      ? result.metadata.comments
      : null;
  const safeUrl = safeHttpUrl(result.url, "#");

  return (
    <article
      id={`result-${result.id}`}
      className={`group relative rounded-xl border p-5 transition-all duration-150 ${
        selected
          ? "border-zinc-400 bg-white shadow-subtle ring-1 ring-zinc-300"
          : "border-zinc-200/80 bg-white hover:border-zinc-300 hover:shadow-subtle"
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        {/* Main Content Area */}
        <div className="min-w-0 flex-1">
          {/* Top Row: Source, author, timestamp, opportunity badges */}
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <div className="flex items-center gap-1.5 font-medium text-zinc-700">
              <span className={`h-1.5 w-1.5 rounded-full ${platformInfo.dot}`} />
              <span>{platformInfo.label}</span>
            </div>

            {subreddit && (
              <>
                <span className="text-zinc-300">·</span>
                <span>r/{subreddit}</span>
              </>
            )}

            {result.author && (
              <>
                <span className="text-zinc-300">·</span>
                <span>{result.author}</span>
              </>
            )}

            {formattedDate && (
              <>
                <span className="text-zinc-300">·</span>
                <span>{formattedDate}</span>
              </>
            )}

            {/* Category badge */}
            <span className="ml-1 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 uppercase tracking-wider">
              {result.category}
            </span>

            {/* Opportunity Status Pill (Highly Visible) */}
            {opp && (
              <>
                {opp.status === "OPEN" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    <span>OPEN</span>
                    {opp.days_remaining !== null && opp.days_remaining !== undefined && (
                      <span className="text-emerald-700/80 font-normal">
                        ({opp.days_remaining}d left)
                      </span>
                    )}
                  </span>
                )}

                {opp.status === "CLOSING_SOON" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-300/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900 animate-pulse">
                    <Clock className="h-3 w-3 text-amber-600" />
                    <span>CLOSING SOON</span>
                    {opp.days_remaining !== null && opp.days_remaining !== undefined && (
                      <span>({opp.days_remaining}d left)</span>
                    )}
                  </span>
                )}

                {opp.status === "CLOSED" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                    <XCircle className="h-3 w-3 text-rose-500" />
                    <span>CLOSED</span>
                    {opp.days_remaining !== null && opp.days_remaining !== undefined && (
                      <span className="text-rose-600/80">
                        (ended {Math.abs(opp.days_remaining)}d ago)
                      </span>
                    )}
                  </span>
                )}

                {opp.status === "ROLLING" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                    <Zap className="h-3 w-3 text-sky-600" />
                    <span>ROLLING APPLICATIONS</span>
                  </span>
                )}

                {opp.status === "UPCOMING" && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 border border-purple-200 px-2 py-0.5 text-[11px] font-medium text-purple-800">
                    <Calendar className="h-3 w-3 text-purple-600" />
                    <span>UPCOMING</span>
                  </span>
                )}

                {opp.status === "UNKNOWN" && opp.deadline_year_unclear && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800" title="Source text mentions a date without specifying the year">
                    <AlertTriangle className="h-3 w-3 text-amber-600" />
                    <span>DEADLINE YEAR UNCLEAR</span>
                  </span>
                )}

                {opp.remote && (
                  <span className="rounded bg-zinc-100 text-zinc-700 px-1.5 py-0.5 text-[10px] font-medium">
                    Remote
                  </span>
                )}
              </>
            )}

            {/* Compensation / prize badge */}
            {compensation && (
              <span className="rounded bg-emerald-50 text-emerald-700 border border-emerald-200/60 px-1.5 py-0.5 text-[10px] font-medium">
                {compensation}
              </span>
            )}
            {prizes && (
              <span className="rounded bg-amber-50 text-amber-800 border border-amber-200/60 px-1.5 py-0.5 text-[10px] font-medium">
                Prizes: {prizes}
              </span>
            )}
            {stars !== null && (
              <span className="font-mono text-[11px] text-zinc-500">
                ★ {stars.toLocaleString()}
              </span>
            )}
            {points !== null && (
              <span className="font-mono text-[11px] text-zinc-500">
                ▲ {points.toLocaleString()}{comments !== null ? ` · ${comments} comments` : ""}
              </span>
            )}
          </div>

          {/* Title */}
          <h2 className="mb-1.5 text-base font-semibold leading-snug text-zinc-950">
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-blue-600 transition-colors inline-flex items-center gap-1"
            >
              <span>{result.title ?? `${platformInfo.label} post by ${result.author ?? "developer"}`}</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 text-zinc-400 transition-opacity shrink-0" />
            </a>
          </h2>

          {/* Excerpt */}
          <p className="mb-3 text-sm leading-relaxed text-zinc-600 line-clamp-2">
            {result.snippet}
          </p>

          {/* Explicit Deadline Banner if Opportunity exists */}
          {opp && opp.deadline_display && opp.status !== "ROLLING" && (
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-zinc-50/80 px-3 py-1.5 text-xs text-zinc-700 border border-zinc-200/60 font-mono">
              <Calendar className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
              <span className="font-medium text-zinc-900">Deadline:</span>
              <span className="text-zinc-800">{opp.deadline_display}</span>
              {opp.deadline_confidence === "low" && (
                <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-amber-700 font-sans">
                  <AlertTriangle className="h-3 w-3" />
                  <span>Verify on source</span>
                </span>
              )}
            </div>
          )}

          {/* Bottom Bar: Tags & "Why this result?" */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {/* Tags */}
            <div className="flex flex-wrap items-center gap-1.5">
              {result.tags?.slice(0, 4).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag?.(tag)}
                  className="rounded bg-zinc-50 px-2 py-0.5 text-[11px] font-mono text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 transition"
                >
                  #{tag}
                </button>
              ))}
            </div>

            {/* "Why this result?" trigger with temporal transparency */}
            {result.match && (
              <div className="relative" ref={popoverRef}>
                <button
                  type="button"
                  onClick={() => setShowExplanation(!showExplanation)}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-700 transition"
                >
                  <Sparkles className="h-3 w-3 text-zinc-400" />
                  <span>Why this result?</span>
                </button>

                {/* Popover explaining Hybrid Search & Temporal Ranking */}
                {showExplanation && (
                  <div className="absolute right-0 bottom-full mb-2 z-30 w-80 rounded-xl border border-zinc-200 bg-white p-4 text-xs text-zinc-800 shadow-elevated animate-fade-in">
                    <div className="mb-2 flex items-center justify-between border-b border-zinc-100 pb-2">
                      <span className="font-semibold text-zinc-900">
                        Retrieval & Ranking Breakdown
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowExplanation(false)}
                        className="text-zinc-400 hover:text-zinc-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="space-y-2 py-1 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-500">Semantic match</span>
                        <span className="font-mono font-medium text-zinc-900">
                          {result.match.semanticScore}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-500">Keyword match (BM25)</span>
                        <span className="font-mono font-medium text-zinc-900">
                          {result.match.keywordScore}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-500">Fusion Algorithm</span>
                        <span className="font-mono font-medium text-zinc-900">
                          RRF (#{result.match.vectorRank} vec, #{result.match.lexicalRank} lex)
                        </span>
                      </div>

                      {/* Temporal Relevance Signal */}
                      {opp && (
                        <div className="flex items-center justify-between border-t border-zinc-100 pt-1.5">
                          <span className="text-zinc-500">Application Status</span>
                          <span className={`font-mono font-semibold ${
                            opp.status === "OPEN"
                              ? "text-emerald-700"
                              : opp.status === "CLOSING_SOON"
                              ? "text-amber-700"
                              : opp.status === "CLOSED"
                              ? "text-rose-700"
                              : "text-zinc-700"
                          }`}>
                            {opp.status}
                          </span>
                        </div>
                      )}

                      {result.match.temporalBoost && result.match.temporalBoost !== 1.0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-zinc-500">Temporal Multiplier</span>
                          <span className={`font-mono font-medium ${result.match.temporalBoost > 1 ? "text-emerald-700" : "text-rose-600"}`}>
                            {result.match.temporalBoost}x {result.match.temporalBoost > 1 ? "Boost" : "Demotion"}
                          </span>
                        </div>
                      )}

                      {result.match.personalizationBoost && (
                        <div className="flex items-center justify-between">
                          <span className="text-zinc-500">Personal Interest Match</span>
                          <span className="font-mono font-medium text-sky-700">
                            +{Math.round((result.match.personalizationBoost - 1) * 100)}%
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Evidence & Verification */}
                    {opp?.deadline_evidence && (
                      <div className="mt-2.5 rounded-lg bg-zinc-50 p-2 text-[11px] text-zinc-600 border border-zinc-100">
                        <span className="font-medium text-zinc-800">Deadline Evidence: </span>
                        <span className="italic">“{opp.deadline_evidence}”</span>
                      </div>
                    )}

                    {/* Ranking Signal Reasons */}
                    {result.match.reasons && result.match.reasons.length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-zinc-100 pt-2 text-[10.5px] text-zinc-500">
                        <p className="font-medium text-zinc-700">Ranking Factors:</p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {result.match.reasons.slice(-3).map((reason, i) => (
                            <li key={i}>{reason}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Direct link to original source verification */}
                    <div className="mt-3 border-t border-zinc-100 pt-2">
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700"
                      >
                        <span>Verify on original {platformInfo.label} source</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Action: Save Bookmark */}
        <div className="relative shrink-0" ref={collectionRef}>
          <button
            type="button"
            onClick={() => setShowCollections(!showCollections)}
            className={`rounded-lg border p-1.5 transition ${
              isSaved
                ? "border-amber-300 bg-amber-50 text-amber-700"
                : "border-zinc-200 bg-white text-zinc-400 hover:border-zinc-300 hover:text-zinc-700"
            }`}
            title={
              isSaved
                ? `Saved in ${savedCollection || "Saved"}`
                : "Save result to collection"
            }
          >
            {isSaved ? (
              <BookmarkCheck className="h-4 w-4 text-amber-600" />
            ) : (
              <Bookmark className="h-4 w-4" />
            )}
          </button>

          {/* Collection Picker Dropdown */}
          {showCollections && (
            <div className="absolute right-0 top-full mt-1.5 z-30 w-52 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-elevated animate-fade-in">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                {isSaved ? "Move to Collection" : "Save to Collection"}
              </p>
              <div className="max-h-56 overflow-y-auto space-y-0.5">
                {availableCollections.map((col) => {
                  const isCurrent = isSaved && savedCollection === col;
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => {
                        onSaveToggle?.(result, col);
                        setShowCollections(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition ${
                        isCurrent
                          ? "bg-amber-50 text-amber-900 font-medium"
                          : "text-zinc-700 hover:bg-zinc-100"
                      }`}
                    >
                      <span className="truncate">{col}</span>
                      {isCurrent && <Check className="h-3.5 w-3.5 shrink-0 text-amber-600" />}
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
                        onRemoveSaved(result.id);
                      } else if (savedCollection) {
                        onSaveToggle?.(result, savedCollection);
                      }
                      setShowCollections(false);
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
      </div>
    </article>
  );
}
