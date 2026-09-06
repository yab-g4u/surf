"use client";

import { useState } from "react";
import { Users, Search, ArrowUpRight, Check, MapPin, Tag } from "lucide-react";
import { PlatformType } from "./types";

interface DeveloperProfile {
  id: string;
  name: string;
  role: string;
  bio: string;
  platforms: PlatformType[];
  location?: string;
  recentTopic: string;
  url: string;
  tags: string[];
}

const INDEXED_PEOPLE: DeveloperProfile[] = [
  {
    id: "p1",
    name: "Dr. Henok Tadesse",
    role: "NLP Research Fellow",
    bio: "Pioneering low-resource Amharic and Ge'ez language model architectures and tokenizers.",
    platforms: ["telegram", "reddit", "linkedin"],
    location: "Addis Ababa, Ethiopia",
    recentTopic: "Amharic LLM Tokenizer benchmark with BPE",
    url: "https://linkedin.com",
    tags: ["NLP", "Amharic", "LLMs", "Research"]
  },
  {
    id: "p2",
    name: "Yonas Mekonnen",
    role: "Computer Vision & Edge Engineer",
    bio: "Building offline embedded agricultural drone analysis models using YOLOv11 and Raspberry Pi.",
    platforms: ["devpost", "telegram", "github"],
    location: "Hawassa / Remote",
    recentTopic: "AgriVision AI Hackathon Project",
    url: "https://devpost.com",
    tags: ["Computer Vision", "Edge AI", "PyTorch", "Drones"]
  },
  {
    id: "p3",
    name: "Abebe Kebede",
    role: "Autonomous Agent Architect",
    bio: "Creating local multi-agent tool execution loops in Rust and Python with strict privacy boundaries.",
    platforms: ["x", "reddit", "github"],
    location: "Addis Ababa / Remote",
    recentTopic: "Local-first Agent framework without OpenAI dependencies",
    url: "https://github.com",
    tags: ["AI Agents", "Python", "Rust", "Local AI"]
  },
  {
    id: "p4",
    name: "Selamawit Girma",
    role: "FinTech Machine Learning Lead",
    bio: "Designing real-time fraud scoring and credit risk evaluation models for digital micro-lending.",
    platforms: ["linkedin", "telegram"],
    location: "Addis Ababa",
    recentTopic: "Payment fraud detection graph neural networks",
    url: "https://linkedin.com",
    tags: ["FinTech", "GNN", "Fraud Detection"]
  }
];

interface PeopleViewProps {
  onSearchTopic?: (topic: string) => void;
}

export function PeopleView({ onSearchTopic }: PeopleViewProps) {
  const [filter, setFilter] = useState("");

  const filtered = INDEXED_PEOPLE.filter(
    (p) =>
      !filter.trim() ||
      p.name.toLowerCase().includes(filter.toLowerCase()) ||
      p.role.toLowerCase().includes(filter.toLowerCase()) ||
      p.bio.toLowerCase().includes(filter.toLowerCase()) ||
      p.tags.some((t) => t.toLowerCase().includes(filter.toLowerCase()))
  );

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
            Engineers, researchers, and builders discovered across indexed developer internet discussions.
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((person) => (
          <article
            key={person.id}
            className="rounded-xl border border-zinc-200 bg-white p-5 shadow-subtle hover:border-zinc-300 transition flex flex-col justify-between"
          >
            <div>
              {/* Header: Name and external link */}
              <div className="flex items-start justify-between gap-2 mb-1">
                <div>
                  <h2 className="text-base font-semibold text-zinc-950">
                    {person.name}
                  </h2>
                  <p className="text-xs font-medium text-zinc-700">
                    {person.role}
                  </p>
                </div>
                <a
                  href={person.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded border border-zinc-200 p-1 text-zinc-400 hover:text-zinc-700 hover:border-zinc-300 transition"
                  title="View Profile"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>

              {/* Bio */}
              <p className="text-xs text-zinc-600 mt-2 leading-relaxed">
                {person.bio}
              </p>

              {/* Location & Recent Topic */}
              <div className="mt-3 space-y-1 text-[11px] text-zinc-500">
                {person.location && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3 w-3 text-zinc-400" />
                    <span>{person.location}</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Tag className="h-3 w-3 text-zinc-400" />
                  <span className="line-clamp-1">Recent: {person.recentTopic}</span>
                </div>
              </div>
            </div>

            {/* Cross-Platform Presence Bar */}
            <div className="mt-4 border-t border-zinc-100 pt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 text-[11px] text-zinc-400">
                <span>Active on:</span>
                <span className="font-medium text-zinc-700 capitalize">
                  {person.platforms.join(" · ")}
                </span>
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
    </div>
  );
}
