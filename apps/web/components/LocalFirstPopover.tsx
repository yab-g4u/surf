"use client";

import { useEffect, useRef } from "react";
import { HardDrive, Cpu, Search, Database, X } from "lucide-react";

interface LocalFirstPopoverProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LocalFirstPopover({ isOpen, onClose }: LocalFirstPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={popoverRef}
      className="absolute right-0 top-full z-40 mt-2 w-80 rounded-xl border border-zinc-200 bg-white p-4 text-xs text-zinc-900 shadow-elevated animate-fade-in"
    >
      <div className="mb-3 flex items-start justify-between border-b border-zinc-100 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-semibold text-zinc-900">Live Hybrid Architecture</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-zinc-400 hover:text-zinc-600"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mb-3.5 text-zinc-600 leading-relaxed text-[11px]">
        Surf queries real developer APIs and Google Search grounding on demand, then ranks live results with BM25, semantic overlap, and Reciprocal Rank Fusion.
      </p>

      <div className="space-y-2 rounded-lg border border-zinc-100 bg-zinc-50 p-2.5 font-mono text-[11px]">
        <div className="flex items-center justify-between">
          <span className="text-zinc-500 flex items-center gap-1.5">
            <Database className="h-3 w-3 text-zinc-400" /> Direct APIs
          </span>
          <span className="font-medium text-zinc-800">Devpost, Remotive, GitHub, HN, SO, arXiv, npm</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-zinc-500 flex items-center gap-1.5">
            <Search className="h-3 w-3 text-zinc-400" /> Web Search
          </span>
          <span className="font-medium text-zinc-800">Google Search Grounding</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-zinc-500 flex items-center gap-1.5">
            <Cpu className="h-3 w-3 text-zinc-400" /> Fusion
          </span>
          <span className="font-medium text-zinc-800">Reciprocal Rank Fusion</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-zinc-500 flex items-center gap-1.5">
            <HardDrive className="h-3 w-3 text-zinc-400" /> Saved Items
          </span>
          <span className="font-medium text-zinc-800">Browser localStorage</span>
        </div>
      </div>
    </div>
  );
}
