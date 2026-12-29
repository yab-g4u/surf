"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Shield } from "lucide-react";
import { PlatformType } from "./types";

interface IndexStats {
  documents: number;
  live_discovered?: number;
  embeddings: number;
  by_platform: Record<string, number>;
  by_category: Record<string, number>;
}

const SOURCE_DEFS: { id: PlatformType; name: string; description: string }[] = [
  { id: "reddit", name: "Reddit", description: "Developer subreddits indexed via SearXNG or imports" },
  { id: "telegram", name: "Telegram", description: "Public developer channels and communities" },
  { id: "devpost", name: "Devpost", description: "Hackathon portals and innovation challenges" },
  { id: "x", name: "X", description: "Builder threads, job posts, and developer bookmarks" },
  { id: "linkedin", name: "LinkedIn", description: "Engineering hiring announcements and roles" },
  { id: "github", name: "GitHub", description: "Repositories, releases, and open-source tools" },
  { id: "web", name: "Web", description: "Technical docs, papers (arXiv), and developer portals" }
];

export function SourceManagement() {
  const [stats, setStats] = useState<IndexStats | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const fetchStats = async () => {
    try {
      const res = await fetch("/api/stats");
      if (!res.ok) throw new Error("Failed to load stats");
      const data: IndexStats = await res.json();
      setStats(data);
    } catch {
      setStats({
        documents: 0,
        live_discovered: 0,
        embeddings: 0,
        by_platform: {},
        by_category: {}
      });
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const handleSyncConnector = async (id: PlatformType) => {
    setSyncingId(id);
    setSyncMessage(null);
    try {
      const res = await fetch(`/api/index/${id}`, { method: "POST" });
      if (!res.ok) throw new Error("Sync failed");
      await fetchStats();
      setSyncMessage(`Synced ${id} index.`);
    } catch {
      setSyncMessage(`Unable to sync ${id}.`);
    } finally {
      setSyncingId(null);
    }
  };

  const handleRunDiscovery = async () => {
    setSyncingId("searxng");
    setSyncMessage(null);
    try {
      const res = await fetch("/api/index/searxng", { method: "POST" });
      const data = await res.json();
      const report = data?.report;
      await fetchStats();
      if (report?.ok) {
        setSyncMessage(
          `Discovered ${report.totalAccepted} relevant items (${report.inserted} new, ${report.updated} updated).`
        );
      } else {
        setSyncMessage(
          report?.errors?.[0] ?? "SearXNG is not configured or unreachable."
        );
      }
    } catch {
      setSyncMessage("SearXNG discovery request failed.");
    } finally {
      setSyncingId(null);
    }
  };

  const totalDocs = stats?.documents ?? 0;
  const totalEmbeddings = stats?.embeddings ?? 0;
  const liveCount = stats?.live_discovered ?? 0;

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div className="border-b border-zinc-200 pb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">
              Connected Sources
            </h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              Live Index
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Manage developer sources indexed from self-hosted SearXNG discovery and imports.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunDiscovery}
          disabled={syncingId !== null}
          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncingId === "searxng" ? "animate-spin" : ""}`} />
          <span>{syncingId === "searxng" ? "Discovering..." : "Run Live Discovery"}</span>
        </button>
      </div>

      {syncMessage && (
        <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs text-zinc-700">
          {syncMessage}
        </div>
      )}

      {/* Real Index Analytics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Indexed Documents
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            {totalDocs.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Live Discovered
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            {liveCount.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Embeddings
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            {totalEmbeddings.toLocaleString()}
          </p>
          <span className="text-[11px] text-zinc-500">384-dim local</span>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Search Mode
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            Hybrid RRF
          </p>
          <span className="text-[11px] text-zinc-500">BM25 + Cosine</span>
        </div>
      </div>

      {/* Sources List */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-900">
          Connectors
        </h2>

        {SOURCE_DEFS.map((source) => {
          const count = stats?.by_platform?.[source.id] ?? 0;
          const isSyncing = syncingId === source.id;
          return (
            <div
              key={source.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 shadow-subtle flex flex-wrap items-center justify-between gap-4 hover:border-zinc-300 transition"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      count > 0 ? "bg-emerald-500" : "bg-zinc-300"
                    }`}
                  />
                  <h3 className="text-base font-semibold text-zinc-950">
                    {source.name}
                  </h3>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-mono text-zinc-600">
                    {count > 0 ? "INDEXED" : "IDLE"}
                  </span>
                </div>

                <p className="text-xs text-zinc-600 mb-2">{source.description}</p>

                <div className="text-[11px] font-mono text-zinc-400">
                  Indexed:{" "}
                  <strong className="text-zinc-700 font-semibold">
                    {count.toLocaleString()}
                  </strong>{" "}
                  docs
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleSyncConnector(source.id)}
                disabled={isSyncing || syncingId !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 text-zinc-500 ${isSyncing ? "animate-spin" : ""}`}
                />
                <span>{isSyncing ? "Indexing..." : "Re-index"}</span>
              </button>
            </div>
          );
        })}
      </section>

      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs text-zinc-600 flex items-start gap-3">
        <Shield className="h-4 w-4 text-zinc-700 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-zinc-900">Privacy & Architecture: </span>
          <span>
            Configure <code>SEARXNG_URL</code> in your server environment to enable live discovery. Surf filters, embeds, and indexes only verified developer results locally.
          </span>
        </div>
      </div>
    </div>
  );
}
