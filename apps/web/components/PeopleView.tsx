"use client";

import { useEffect, useState } from "react";
import { Users, Search, ArrowUpRight, Tag } from "lucide-react";
import { SearchResult } from "./types";

interface PeopleViewProps {
  onSearchTopic?: (topic: string) => void;
}

export function PeopleView({ onSearchTopic }: PeopleViewProps) {
  const [people, setPeople] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    let ignore = false;
    async function loadPeople() {
      setLoading(true);
      try {
        const res = await fetch("/api/search?category=person&live=false");
        if (!res.ok) throw new Error("Failed to load people");
        const data = await res.json();
        if (!ignore) {
          setPeople(Array.isArray(data.results) ? data.results : []);
        }
      } catch {
        if (!ignore) setPeople([]);
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    loadPeople();
    return () => {
      ignore = true;
    };
  }, []);

  const filtered = people.filter((p) => {
    if (!filter.trim()) return true;
    const needle = filter.toLowerCase();
    return (
      (p.title ?? "").toLowerCase().includes(needle) ||
      (p.author ?? "").toLowerCase().includes(needle) ||
      p.snippet.toLowerCase().includes(needle) ||
      p.tags.some((t) => t.toLowerCase().includes(needle))
    );
  });

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">People</h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              Cross-Platform Identity
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Engineers, researchers, and builders discovered across indexed developer sources.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by name, topic, or skill..."
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 pl-8 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-400"
          />
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-xl border border-zinc-200 bg-zinc-50" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center">
          <Users className="mx-auto h-6 w-6 text-zinc-400 mb-2" />
          <p className="text-sm font-medium text-zinc-800">No people indexed yet</p>
          <p className="text-xs text-zinc-500 mt-1">
            Run a search or sync live discovery via SearXNG to populate developer profiles.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((person) => (
            <article
              key={person.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 shadow-subtle hover:border-zinc-300 transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-950">
                      {person.title ?? person.author ?? "Developer"}
                    </h2>
                    {person.author && (
                      <p className="text-xs font-medium text-zinc-600">@{person.author}</p>
                    )}
                  </div>
                  <a
                    href={person.canonical_url ?? person.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded border border-zinc-200 p-1 text-zinc-400 hover:text-zinc-700 hover:border-zinc-300 transition"
                    title="View Profile"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>

                <p className="text-xs text-zinc-600 mt-2 leading-relaxed line-clamp-3">
                  {person.snippet}
                </p>
              </div>

              <div className="mt-4 border-t border-zinc-100 pt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 text-[11px] text-zinc-400">
                  <Tag className="h-3 w-3 text-zinc-400" />
                  <span className="font-medium text-zinc-700 capitalize">{person.platform}</span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {person.tags.slice(0, 3).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onSearchTopic?.(t)}
                      className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-mono text-zinc-600 hover:bg-zinc-200"
                    >
                      #{t}
                    </button>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
