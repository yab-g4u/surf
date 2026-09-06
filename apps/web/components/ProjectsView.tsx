"use client";

import { useState } from "react";
import { FolderGit2, Search, ArrowUpRight, Star, GitFork, ExternalLink } from "lucide-react";

interface ProjectItem {
  id: string;
  name: string;
  type: "Open Source" | "Hackathon Project" | "Research Tool";
  source: "GitHub" | "Devpost" | "Reddit";
  description: string;
  stars?: number;
  tags: string[];
  url: string;
  lastUpdated: string;
}

const INDEXED_PROJECTS: ProjectItem[] = [
  {
    id: "proj-1",
    name: "TinyRRF",
    type: "Open Source",
    source: "GitHub",
    description: "Ultra-fast, zero-dependency C++ and Python bindings for Reciprocal Rank Fusion over SQLite FTS5 lexical indexes and embeddings.",
    stars: 342,
    tags: ["Search", "RRF", "SQLite", "Embeddings"],
    url: "https://github.com",
    lastUpdated: "2 days ago"
  },
  {
    id: "proj-2",
    name: "AgriVision AI",
    type: "Hackathon Project",
    source: "Devpost",
    description: "Real-time crop disease detection on low-power edge devices trained on East African coffee and wheat field data.",
    stars: 128,
    tags: ["Computer Vision", "Edge AI", "PyTorch"],
    url: "https://devpost.com",
    lastUpdated: "1 week ago"
  },
  {
    id: "proj-3",
    name: "Ge'ez-BERT",
    type: "Research Tool",
    source: "GitHub",
    description: "Pre-trained contextual transformer checkpoint specialized for ancient Ge'ez manuscripts and contemporary Amharic syntax.",
    stars: 520,
    tags: ["NLP", "Transformers", "Amharic"],
    url: "https://github.com",
    lastUpdated: "3 days ago"
  },
  {
    id: "proj-4",
    name: "VoiceAgent CLI",
    type: "Open Source",
    source: "GitHub",
    description: "Sub-200ms latency duplex voice communication assistant running purely on consumer Apple Silicon or Nvidia RTX with local Whisper + Llama 3.",
    stars: 890,
    tags: ["Voice AI", "Local LLM", "Rust"],
    url: "https://github.com",
    lastUpdated: "Yesterday"
  }
];

interface ProjectsViewProps {
  onSearchTag?: (tag: string) => void;
}

export function ProjectsView({ onSearchTag }: ProjectsViewProps) {
  const [filter, setFilter] = useState("");

  const filtered = INDEXED_PROJECTS.filter(
    (p) =>
      !filter.trim() ||
      p.name.toLowerCase().includes(filter.toLowerCase()) ||
      p.description.toLowerCase().includes(filter.toLowerCase()) ||
      p.tags.some((t) => t.toLowerCase().includes(filter.toLowerCase()))
  );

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
            Open-source repositories, hackathon winners, and research prototypes indexed from communities.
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

      <div className="space-y-3.5">
        {filtered.map((proj) => (
          <article
            key={proj.id}
            className="rounded-xl border border-zinc-200 bg-white p-5 shadow-subtle hover:border-zinc-300 transition"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono mb-1">
                  <span className="font-semibold text-zinc-700">{proj.type}</span>
                  <span>·</span>
                  <span>{proj.source}</span>
                  <span>·</span>
                  <span>Updated {proj.lastUpdated}</span>
                </div>

                <h2 className="text-base font-semibold text-zinc-950">
                  <a
                    href={proj.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-blue-600 transition inline-flex items-center gap-1.5"
                  >
                    <span>{proj.name}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
                  </a>
                </h2>

                <p className="text-sm text-zinc-600 mt-1 leading-relaxed">
                  {proj.description}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {proj.stars !== undefined && (
                    <span className="flex items-center gap-1 rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-700">
                      <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
                      <span>{proj.stars.toLocaleString()}</span>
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
                href={proj.url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition shrink-0"
              >
                Inspect Repo
              </a>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
