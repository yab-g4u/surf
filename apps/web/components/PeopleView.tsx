"use client";

import { useEffect, useState } from "react";
import { Search, ArrowUpRight, Loader2, Tag } from "lucide-react";
import { SearchResult } from "./types";
import { safeHttpUrl } from "../lib/url-safety";

interface PeopleViewProps {
  onSearchTopic?: (topic: string) => void;
}

export function PeopleView({ onSearchTopic }: PeopleViewProps) {
  const [query, setQuery] = useState("ai engineer");
  const [inputValue, setInputValue] = useState("");
  const [people, setPeople] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    async function loadPeople() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ category: "person", q: query });
        const res = await fetch(`/api/search?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load live developers");
        if (!ignore) {
          setPeople(data.results || []);
        }
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Failed to load live developers");
          setPeople([]);
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    loadPeople();
    return () => {
      ignore = true;
    };
  }, [query]);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">People</h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              Live Profiles
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Real developers, researchers, and engineers discovered live on GitHub and the open web.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(inputValue.trim() || "ai engineer");
          }}
          className="relative w-full sm:w-64"
        >
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Search people or skills (Enter)..."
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
          Searching live developer profiles...
        </div>
      ) : people.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-10 text-center text-xs text-zinc-500">
          No live profiles found for “{query}”. Try another query and press Enter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {people.map((person) => {
            const safeUrl = safeHttpUrl(person.url, "#");
            return (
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
                      <p className="text-xs font-medium text-zinc-500 uppercase font-mono">
                        {person.platform}
                      </p>
                    </div>
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded border border-zinc-200 p-1 text-zinc-400 hover:text-zinc-700 hover:border-zinc-300 transition"
                      title="View Profile"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
                    {person.snippet}
                  </p>

                  {person.author && (
                    <div className="mt-3 flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <Tag className="h-3 w-3 text-zinc-400" />
                      <span className="line-clamp-1">{person.author}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 border-t border-zinc-100 pt-3 flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-medium text-zinc-700 hover:underline"
                  >
                    Open profile
                  </a>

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
            );
          })}
        </div>
      )}
    </div>
  );
}
