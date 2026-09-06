"use client";

import { useState } from "react";
import {
  HardDrive,
  RefreshCw,
  CheckCircle2,
  Database,
  Cpu,
  Layers,
  ArrowUpRight,
  Shield,
  Plus
} from "lucide-react";
import { ConnectedSource, PlatformType } from "./types";

const INITIAL_SOURCES: ConnectedSource[] = [
  {
    id: "reddit",
    name: "Reddit",
    documentCount: 12482,
    lastSync: "8 minutes ago",
    status: "active",
    description: "Subreddits: r/MachineLearning, r/Ethiopia, r/LocalLLaMA, r/cscareerquestionsEU"
  },
  {
    id: "telegram",
    name: "Telegram",
    documentCount: 8294,
    lastSync: "21 minutes ago",
    status: "active",
    description: "Channels: @EthiopianTechCommunity, @AddisDevelopersHub, @AI_Ethiopia"
  },
  {
    id: "devpost",
    name: "Devpost",
    documentCount: 4128,
    lastSync: "Yesterday",
    status: "idle",
    description: "Hackathon portal: Global, EMEA, and African AI innovation challenges"
  },
  {
    id: "x",
    name: "X (Twitter)",
    documentCount: 6810,
    lastSync: "1 hour ago",
    status: "active",
    description: "Exported bookmarks and developer discussion threads"
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    documentCount: 2314,
    lastSync: "3 hours ago",
    status: "idle",
    description: "Hiring posts and technical engineering announcements archive"
  },
  {
    id: "github",
    name: "GitHub",
    documentCount: 5120,
    lastSync: "32 minutes ago",
    status: "active",
    description: "Starred repositories, releases, and developer issue discussions"
  }
];

export function SourceManagement() {
  const [sources, setSources] = useState<ConnectedSource[]>(INITIAL_SOURCES);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const totalDocs = sources.reduce((acc, s) => acc + s.documentCount, 0);

  const handleSync = (id: PlatformType) => {
    setSyncingId(id);
    setTimeout(() => {
      setSources((prev) =>
        prev.map((s) =>
          s.id === id
            ? { ...s, lastSync: "Just now", documentCount: s.documentCount + 42 }
            : s
        )
      );
      setSyncingId(null);
    }, 1200);
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="border-b border-zinc-200 pb-4">
        <div className="flex items-center gap-2 mb-1">
          <h1 className="text-xl font-bold tracking-tight text-zinc-950">
            Connected Sources
          </h1>
          <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
            Local SQLite Store
          </span>
        </div>
        <p className="text-sm text-zinc-500">
          Manage the developer communities, channels, and platform exports indexed in your local search database.
        </p>
      </div>

      {/* Index Analytics Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Total Documents
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            {totalDocs.toLocaleString()}
          </p>
          <span className="text-[11px] text-zinc-500">Across 6 local feeds</span>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Local Storage
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            2.4 GB
          </p>
          <span className="text-[11px] text-zinc-500">SQLite + FTS5</span>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle">
          <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
            Embedding Dimension
          </span>
          <p className="text-xl font-bold text-zinc-950 mt-1 font-mono">
            384-dim
          </p>
          <span className="text-[11px] text-zinc-500">Sentence-Transformers</span>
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
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-900">
            Active Connectors
          </h2>
          <span className="text-xs text-zinc-400 font-mono">
            All data stored in ./data/surf.db
          </span>
        </div>

        <div className="space-y-3">
          {sources.map((source) => {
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
                        source.status === "active" ? "bg-emerald-500" : "bg-zinc-400"
                      }`}
                    />
                    <h3 className="text-base font-semibold text-zinc-950">
                      {source.name}
                    </h3>
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-mono text-zinc-600">
                      {source.status.toUpperCase()}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-600 mb-2">
                    {source.description}
                  </p>

                  <div className="flex items-center gap-4 text-[11px] font-mono text-zinc-400">
                    <span>
                      Indexed:{" "}
                      <strong className="text-zinc-700 font-semibold">
                        {source.documentCount.toLocaleString()}
                      </strong>{" "}
                      docs
                    </span>
                    <span>·</span>
                    <span>Last sync: {source.lastSync}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSync(source.id)}
                    disabled={isSyncing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 text-zinc-500 ${
                        isSyncing ? "animate-spin" : ""
                      }`}
                    />
                    <span>{isSyncing ? "Indexing..." : "Sync Now"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Local Security & Privacy Guarantee */}
      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs text-zinc-600 flex items-start gap-3">
        <Shield className="h-4 w-4 text-zinc-700 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-zinc-900">Privacy & Architecture: </span>
          <span>
            Surf runs all retrieval within your local process. When you connect platforms or import archives, raw text and vectors are saved directly to local SQLite without syncing to any hosted cloud databases.
          </span>
        </div>
      </div>
    </div>
  );
}
