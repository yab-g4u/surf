"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Shield, AlertTriangle, Globe, Database } from "lucide-react";
import { ConnectedSource, PlatformType } from "./types";

interface StatsResponse {
  documents: number;
  by_platform: Record<string, number>;
  by_category: Record<string, number>;
  database_path: string;
  search_grounding_enabled: boolean;
  connectors: ConnectedSource[];
}

export function SourceManagement() {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadStats = async () => {
    try {
      const res = await fetch("/api/stats", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load stats");
      const data: StatsResponse = await res.json();
      setStats(data);
    } catch {
      setMessage("Unable to fetch live connector statistics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handleSync = async (id: PlatformType | "all") => {
    setSyncingId(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/index/${id}`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Sync failed");
      }
      const inserted = data?.stats?.inserted ?? 0;
      const updated = data?.stats?.updated ?? 0;
      const warn = Array.isArray(data?.warnings) && data.warnings.length > 0
        ? ` (Warnings: ${data.warnings.join("; ")})`
        : "";
      setMessage(`Synced ${id.toUpperCase()}: ${inserted} new, ${updated} updated.${warn}`);
      await loadStats();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncingId(null);
    }
  };

  const sources = stats?.connectors ?? [];
  const totalDocs = stats?.documents ?? 0;
  const activeCount = sources.filter((s) => s.status === "active").length;

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="border-b border-zinc-200 pb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">
              Connected Sources
            </h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              Live Connectors
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Real developer APIs and live Google Search grounding feeds powering Surf.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleSync("all")}
          disabled={syncingId !== null}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncingId === "all" ? "animate-spin" : ""}`} />
          <span>{syncingId === "all" ? "Syncing All..." : "Sync Direct APIs"}</span>
        </button>
      </div>

      {message && (
        <div className="rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs text-zinc-700 shadow-subtle">
          {message}
        </div>
      )}

      {/* Index Analytics Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Indexed Live Docs
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            {totalDocs.toLocaleString()}
          </p>
          <span className="text-[11px] text-zinc-500">Current session cache</span>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Active Feeds
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            {activeCount} / {sources.length || 9}
          </p>
          <span className="text-[11px] text-zinc-500">Synced this session</span>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Web Grounding
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            {stats?.search_grounding_enabled ? "Enabled" : "Offline"}
          </p>
          <span className="text-[11px] text-zinc-500">Google Search tool</span>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Search Mode
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            Hybrid RRF
          </p>
          <span className="text-[11px] text-zinc-500">BM25 + Semantic + Live</span>
        </div>
      </div>

      {/* Sources List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-900">
            Connectors
          </h2>
          <span className="text-xs text-zinc-400 font-mono">
            {stats?.database_path ?? "Loading..."}
          </span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl border border-zinc-200 bg-zinc-50" />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {sources.map((source) => {
              const isSyncing = syncingId === source.id || syncingId === "all";
              const dotColor =
                source.status === "active"
                  ? "bg-emerald-500"
                  : source.status === "error"
                    ? "bg-rose-500"
                    : "bg-zinc-400";

              return (
                <div
                  key={source.id}
                  className="rounded-xl border border-zinc-200 bg-white p-5 shadow-subtle flex flex-wrap items-center justify-between gap-4 hover:border-zinc-300 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                      <h3 className="text-base font-semibold text-zinc-950">
                        {source.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-mono text-zinc-600">
                        {source.mode === "direct_api" ? (
                          <>
                            <Database className="h-2.5 w-2.5" />
                            <span>DIRECT API</span>
                          </>
                        ) : (
                          <>
                            <Globe className="h-2.5 w-2.5" />
                            <span>SEARCH GROUNDING</span>
                          </>
                        )}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-600 mb-2">
                      {source.description}
                    </p>

                    {source.error && (
                      <p className="mb-2 inline-flex items-center gap-1 text-[11px] text-rose-700">
                        <AlertTriangle className="h-3 w-3" />
                        <span>{source.error}</span>
                      </p>
                    )}

                    <div className="flex items-center gap-4 text-[11px] font-mono text-zinc-400">
                      <span>
                        Cached:{" "}
                        <strong className="text-zinc-700 font-semibold">
                          {source.documentCount.toLocaleString()}
                        </strong>{" "}
                        docs
                      </span>
                      <span>·</span>
                      <span>Last sync: {source.lastSync}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSync(source.id)}
                    disabled={isSyncing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 text-zinc-500 ${isSyncing ? "animate-spin" : ""}`}
                    />
                    <span>{isSyncing ? "Syncing..." : "Sync Now"}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs text-zinc-600 flex items-start gap-3">
        <Shield className="h-4 w-4 text-zinc-700 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-zinc-900">Real Live Retrieval: </span>
          <span>
            Every search and sync hits live external APIs (Devpost, GitHub, Hacker News, DEV.to) and server-side Google Search grounding for Reddit, X, LinkedIn, Telegram, and open web opportunities—with zero hardcoded mock documents.
          </span>
        </div>
      </div>
    </div>
  );
}
