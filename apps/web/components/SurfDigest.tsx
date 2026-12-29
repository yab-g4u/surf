"use client";

import { useEffect, useState } from "react";
import {
  Newspaper,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  RefreshCw,
  Sparkles,
  TrendingUp,
  MessageSquare,
  FolderGit2,
  Users
} from "lucide-react";
import { DigestReport, SearchResult } from "./types";

interface SurfDigestProps {
  savedIds?: Set<string>;
  onSaveToggle?: (result: SearchResult, collection: string) => void;
}

export function SurfDigest({ savedIds, onSaveToggle }: SurfDigestProps) {
  const [digest, setDigest] = useState<DigestReport | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchDigest = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/digest");
      if (!res.ok) throw new Error("Failed to load digest");
      const data = await res.json();
      setDigest(data);
    } catch {
      setDigest(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDigest();
  }, []);

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Digest Header */}
      <div className="border-b border-zinc-200 pb-6 flex items-start justify-between">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-zinc-400 mb-1">
            {digest?.date ?? "Today's Briefing"}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">Digest</h1>
          <p className="text-sm text-zinc-500 mt-1">
            What changed in your personal developer internet across indexed sources.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchDigest}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition disabled:opacity-40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="space-y-6">
          <div className="h-24 animate-pulse rounded-xl border border-zinc-200 bg-zinc-50" />
          <div className="h-48 animate-pulse rounded-xl border border-zinc-200 bg-zinc-50" />
        </div>
      ) : digest ? (
        <div className="space-y-8">
          {/* Executive Summary Card */}
          <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-subtle">
            <div className="flex items-center gap-2 mb-2 text-xs font-mono uppercase tracking-wider text-zinc-400">
              <Sparkles className="h-3.5 w-3.5 text-zinc-600" />
              <span>Executive Briefing</span>
            </div>
            <p className="text-base text-zinc-800 leading-relaxed font-serif">
              {digest.summary}
            </p>

            {/* Micro stats banner */}
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-zinc-100 pt-3 text-xs">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-zinc-500" />
                <span className="font-semibold text-zinc-900">{digest.opportunities.length}</span>
                <span className="text-zinc-500">opportunities</span>
              </div>
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-zinc-500" />
                <span className="font-semibold text-zinc-900">{digest.discussions.length}</span>
                <span className="text-zinc-500">discussions</span>
              </div>
              <div className="flex items-center gap-2">
                <FolderGit2 className="h-4 w-4 text-zinc-500" />
                <span className="font-semibold text-zinc-900">{digest.projects.length}</span>
                <span className="text-zinc-500">projects</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-zinc-500" />
                <span className="font-semibold text-zinc-900">{digest.people.length}</span>
                <span className="text-zinc-500">people</span>
              </div>
            </div>
          </div>

          {digest.opportunities.length === 0 &&
          digest.discussions.length === 0 &&
          digest.projects.length === 0 &&
          digest.people.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
              <Newspaper className="mx-auto mb-3 h-7 w-7 text-zinc-300" />
              <p className="text-sm font-medium text-zinc-800">Your digest is empty</p>
              <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                Run live discovery from Sources or perform a search with SearXNG configured to generate your briefing from real indexed sources.
              </p>
            </div>
          ) : (
            <>
          {/* Section 1: OPPORTUNITIES */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-zinc-200 pb-2">
              <TrendingUp className="h-4 w-4 text-zinc-700" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-900">
                Opportunities
              </h2>
            </div>

            {digest.opportunities.length === 0 ? (
              <p className="text-xs text-zinc-500 py-3">No opportunities indexed yet.</p>
            ) : (
            <div className="space-y-3">
              {digest.opportunities.map((opp) => (
                <article
                  key={opp.id}
                  className="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-mono uppercase text-zinc-400">
                        {opp.platform} · {opp.metadata?.location as string || "Remote"}
                      </span>
                      <h3 className="text-sm font-semibold text-zinc-950 mt-0.5">
                        <a
                          href={opp.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-blue-600 transition inline-flex items-center gap-1"
                        >
                          <span>{opp.title}</span>
                          <ArrowUpRight className="h-3 w-3 text-zinc-400" />
                        </a>
                      </h3>
                      <p className="text-xs text-zinc-600 mt-1 line-clamp-2">
                        {opp.snippet}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSaveToggle?.(opp, "Digest Opportunities")}
                      className="rounded-lg border border-zinc-200 p-1.5 text-zinc-400 hover:text-zinc-700 hover:border-zinc-300 transition shrink-0"
                    >
                      {savedIds?.has(opp.id) ? (
                        <BookmarkCheck className="h-4 w-4 text-amber-600" />
                      ) : (
                        <Bookmark className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </article>
              ))}
            </div>
            )}
          </section>

          {/* Section 2: DISCUSSIONS */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-zinc-200 pb-2">
              <MessageSquare className="h-4 w-4 text-zinc-700" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-900">
                Debates & Conversations
              </h2>
            </div>

            {digest.discussions.length === 0 ? (
              <p className="text-xs text-zinc-500 py-3">No discussions indexed yet.</p>
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {digest.discussions.map((disc) => (
                <article
                  key={disc.id}
                  className="rounded-xl border border-zinc-200 bg-white p-4 flex flex-col justify-between hover:border-zinc-300 transition"
                >
                  <div>
                    <span className="text-[11px] font-mono text-zinc-400">
                      {disc.platform.toUpperCase()} · {disc.author}
                    </span>
                    <h3 className="text-xs font-semibold text-zinc-950 mt-1 line-clamp-2">
                      <a
                        href={disc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-blue-600 transition"
                      >
                        {disc.title}
                      </a>
                    </h3>
                    <p className="text-xs text-zinc-600 mt-1.5 line-clamp-2">
                      {disc.snippet}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2 text-[11px] text-zinc-400">
                    <span>{disc.tags?.slice(0, 2).map((t) => `#${t}`).join(" ")}</span>
                    <a
                      href={disc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-zinc-700 hover:underline flex items-center gap-0.5 font-medium"
                    >
                      <span>Read thread</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
            )}
          </section>

          {/* Section 3: PROJECTS */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-zinc-200 pb-2">
              <FolderGit2 className="h-4 w-4 text-zinc-700" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-900">
                New Developer Projects
              </h2>
            </div>

            {digest.projects.length === 0 ? (
              <p className="text-xs text-zinc-500 py-3">No projects indexed yet.</p>
            ) : (
            <div className="space-y-3">
              {digest.projects.map((proj) => (
                <article
                  key={proj.id}
                  className="rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 transition"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-[11px] font-mono text-zinc-400">
                        {proj.platform.toUpperCase()} · {proj.author}
                      </span>
                      <h3 className="text-sm font-semibold text-zinc-950 mt-0.5">
                        <a
                          href={proj.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-blue-600 transition inline-flex items-center gap-1"
                        >
                          <span>{proj.title}</span>
                          <ArrowUpRight className="h-3 w-3 text-zinc-400" />
                        </a>
                      </h3>
                      <p className="text-xs text-zinc-600 mt-1">
                        {proj.snippet}
                      </p>
                    </div>

                    <a
                      href={proj.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 transition shrink-0"
                    >
                      View Code
                    </a>
                  </div>
                </article>
              ))}
            </div>
            )}
          </section>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
