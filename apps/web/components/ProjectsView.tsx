"use client";

import { useEffect, useState } from "react";
import { Search, ArrowUpRight, Star, Loader2 } from "lucide-react";
import { SearchResult } from "./types";
import { safeHttpUrl } from "../lib/url-safety";

interface ProjectsViewProps {
  onSearchTag?: (tag: string) => void;
}

export function ProjectsView({ onSearchTag }: ProjectsViewProps) {
  const [query, setQuery] = useState("ai open source");
  const [inputValue, setInputValue] = useState("");
  const [projects, setProjects] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    async function loadProjects() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ category: "project", q: query });
        const res = await fetch(`/api/search?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load live projects");
        if (!ignore) {
          setProjects(data.results || []);
        }
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load live projects");
          setProjects([]);
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    loadProjects();
    return () => {
      ignore = true;
    };
  }, [query]);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">Projects</h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              Live Repositories
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Real open-source repositories, Show HN launches, and projects fetched live from GitHub and the developer web.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(inputValue.trim() || "ai open source");
          }}
          className="relative w-full sm:w-64"
        >
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Search live projects (Enter)..."
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 pl-8 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-400"
          />
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center text-xs text-zinc-500">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-zinc-500 mb-2" />
          Fetching live projects from GitHub &amp; Hacker News...
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-10 text-center text-xs text-zinc-500">
          No live projects found for “{query}”. Try another topic and press Enter.
        </div>
      ) : (
        <div className="space-y-3.5">
          {projects.map((proj) => {
            const stars = typeof proj.metadata?.stars === "number" ? proj.metadata.stars : undefined;
            const safeUrl = safeHttpUrl(proj.url, "#");
            const updatedLabel = proj.created_at
              ? new Date(proj.created_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric"
                })
              : "Live";

            return (
              <article
                key={proj.id}
                className="rounded-xl border border-zinc-200 bg-white p-5 shadow-subtle hover:border-zinc-300 transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono mb-1">
                      <span className="font-semibold text-zinc-700 uppercase">{proj.platform}</span>
                      <span>·</span>
                      <span>{updatedLabel}</span>
                    </div>

                    <h2 className="text-base font-semibold text-zinc-950">
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-blue-600 transition inline-flex items-center gap-1.5"
                      >
                        <span>{proj.title ?? proj.url}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
                      </a>
                    </h2>

                    <p className="text-sm text-zinc-600 mt-1 leading-relaxed">
                      {proj.snippet}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {stars !== undefined && (
                        <span className="flex items-center gap-1 rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-700">
                          <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
                          <span>{stars.toLocaleString()}</span>
                        </span>
                      )}

                      {proj.tags.slice(0, 4).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => onSearchTag?.(t)}
                          className="rounded bg-zinc-50 border border-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 transition"
                        >
                          #{t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition shrink-0"
                  >
                    Inspect Repo
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
