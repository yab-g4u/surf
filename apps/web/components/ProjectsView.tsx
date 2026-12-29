"use client";

import { useEffect, useState } from "react";
import { FolderGit2, Search, ArrowUpRight, Star } from "lucide-react";
import { SearchResult } from "./types";

interface ProjectsViewProps {
  onSearchTag?: (tag: string) => void;
}

export function ProjectsView({ onSearchTag }: ProjectsViewProps) {
  const [projects, setProjects] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    let ignore = false;
    async function loadProjects() {
      setLoading(true);
      try {
        const res = await fetch("/api/search?category=project&live=false");
        if (!res.ok) throw new Error("Failed to load projects");
        const data = await res.json();
        if (!ignore) {
          setProjects(Array.isArray(data.results) ? data.results : []);
        }
      } catch {
        if (!ignore) setProjects([]);
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    loadProjects();
    return () => {
      ignore = true;
    };
  }, []);

  const filtered = projects.filter((p) => {
    if (!filter.trim()) return true;
    const needle = filter.toLowerCase();
    return (
      (p.title ?? "").toLowerCase().includes(needle) ||
      p.snippet.toLowerCase().includes(needle) ||
      p.tags.some((t) => t.toLowerCase().includes(needle))
    );
  });

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">Projects</h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              Discovered Codebases
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Open-source repositories, hackathon submissions, and prototypes indexed from real sources.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search projects by tech or name..."
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 pl-8 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-400"
          />
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3.5">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl border border-zinc-200 bg-zinc-50" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center">
          <FolderGit2 className="mx-auto h-6 w-6 text-zinc-400 mb-2" />
          <p className="text-sm font-medium text-zinc-800">No projects indexed yet</p>
          <p className="text-xs text-zinc-500 mt-1">
            Run a search or trigger SearXNG discovery to index real GitHub, Devpost, and builder projects.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((proj) => {
            const stars =
              proj.metadata && typeof proj.metadata.stars === "number"
                ? proj.metadata.stars
                : undefined;
            const href = proj.canonical_url ?? proj.url;
            return (
              <article
                key={proj.id}
                className="rounded-xl border border-zinc-200 bg-white p-5 shadow-subtle hover:border-zinc-300 transition"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono mb-1">
                      <span className="font-semibold text-zinc-700 capitalize">{proj.platform}</span>
                      {proj.author && (
                        <>
                          <span>·</span>
                          <span>{proj.author}</span>
                        </>
                      )}
                    </div>

                    <h2 className="text-base font-semibold text-zinc-950">
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-blue-600 transition inline-flex items-center gap-1.5"
                      >
                        <span>{proj.title ?? href}</span>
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

                      {proj.tags.map((t) => (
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
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition shrink-0"
                  >
                    Open Source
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
