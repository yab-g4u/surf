"use client";

import { useEffect, useState, useRef } from "react";
import {
  Search,
  Sparkles,
  Compass,
  Bookmark,
  Newspaper,
  Users,
  FolderGit2,
  Share2,
  HardDrive,
  Sliders,
  ArrowRight,
  CornerDownLeft,
  X,
  Globe
} from "lucide-react";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (view: string) => void;
  onExecuteSearch: (query: string) => void;
}

interface CommandItem {
  id: string;
  title: string;
  subtitle?: string;
  category: "Navigation" | "Suggested Searches" | "Tools";
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  onNavigate,
  onExecuteSearch
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const allCommands: CommandItem[] = [
    {
      id: "nav-search",
      title: "Search your internet",
      subtitle: "Hybrid BM25 + semantic local retrieval",
      category: "Navigation",
      icon: Search,
      action: () => {
        onNavigate("search");
        onClose();
      }
    },
    {
      id: "nav-web",
      title: "Web Search (SearXNG)",
      subtitle: "Live web, news, and image search with pagination",
      category: "Navigation",
      icon: Globe,
      action: () => {
        onNavigate("web");
        onClose();
      }
    },
    {
      id: "nav-ask",
      title: "Ask Surf",
      subtitle: "Grounded AI research over indexed documents",
      category: "Navigation",
      icon: Sparkles,
      action: () => {
        onNavigate("ask");
        onClose();
      }
    },
    {
      id: "nav-radar",
      title: "Opportunity Radar",
      subtitle: "High-match jobs, hackathons, and signal",
      category: "Navigation",
      icon: Compass,
      action: () => {
        onNavigate("radar");
        onClose();
      }
    },
    {
      id: "nav-saved",
      title: "Saved Items & Collections",
      subtitle: "Bookmarked research, jobs, and notes",
      category: "Navigation",
      icon: Bookmark,
      action: () => {
        onNavigate("saved");
        onClose();
      }
    },
    {
      id: "nav-digest",
      title: "Surf Digest",
      subtitle: "Editorial briefing of what changed in your internet",
      category: "Navigation",
      icon: Newspaper,
      action: () => {
        onNavigate("digest");
        onClose();
      }
    },
    {
      id: "nav-people",
      title: "People & Developers",
      subtitle: "Discover engineers and researchers across sources",
      category: "Navigation",
      icon: Users,
      action: () => {
        onNavigate("people");
        onClose();
      }
    },
    {
      id: "nav-projects",
      title: "Projects & Repositories",
      subtitle: "Explore open-source developer tooling and hackathons",
      category: "Navigation",
      icon: FolderGit2,
      action: () => {
        onNavigate("projects");
        onClose();
      }
    },
    {
      id: "nav-graph",
      title: "Knowledge Graph",
      subtitle: "Explore relationships between entities and topics",
      category: "Navigation",
      icon: Share2,
      action: () => {
        onNavigate("graph");
        onClose();
      }
    },
    {
      id: "nav-sources",
      title: "Connected Sources & Live Discovery",
      subtitle: "Manage SearXNG discovery, GitHub, Reddit, X, LinkedIn, Devpost, and Telegram",
      category: "Tools",
      icon: HardDrive,
      action: () => {
        onNavigate("sources");
        onClose();
      }
    },
    {
      id: "nav-settings",
      title: "Personalization Profile",
      subtitle: "Configure developer role, region, and interest weights",
      category: "Tools",
      icon: Sliders,
      action: () => {
        onNavigate("settings");
        onClose();
      }
    },
    {
      id: "q-ai-ethiopia",
      title: "AI opportunities in Ethiopia",
      subtitle: "Search query",
      category: "Suggested Searches",
      icon: Search,
      action: () => {
        onExecuteSearch("AI opportunities in Ethiopia");
        onClose();
      }
    },
    {
      id: "q-agents",
      title: "People building AI agents",
      subtitle: "Search query",
      category: "Suggested Searches",
      icon: Search,
      action: () => {
        onExecuteSearch("people building AI agents");
        onClose();
      }
    },
    {
      id: "q-remote-internships",
      title: "Remote ML internships",
      subtitle: "Search query",
      category: "Suggested Searches",
      icon: Search,
      action: () => {
        onExecuteSearch("remote ML internships");
        onClose();
      }
    },
    {
      id: "q-hackathons",
      title: "Interesting hackathons",
      subtitle: "Search query",
      category: "Suggested Searches",
      icon: Search,
      action: () => {
        onExecuteSearch("interesting hackathons");
        onClose();
      }
    }
  ];

  const filteredCommands = allCommands.filter((cmd) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      cmd.title.toLowerCase().includes(q) ||
      (cmd.subtitle && cmd.subtitle.toLowerCase().includes(q)) ||
      cmd.category.toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          Math.min(prev + 1, Math.max(0, filteredCommands.length - 1))
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (filteredCommands[selectedIndex]) {
          filteredCommands[selectedIndex].action();
        } else if (query.trim()) {
          onExecuteSearch(query.trim());
          onClose();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, filteredCommands, selectedIndex, query, onClose, onExecuteSearch]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 sm:pt-24 bg-black/25 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-command animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input Bar */}
        <div className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3.5">
          <Search className="h-4 w-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search your internet..."
            className="w-full bg-transparent text-sm text-zinc-900 placeholder-zinc-400 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-zinc-400 hover:text-zinc-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-mono text-zinc-500 uppercase">
            esc
          </span>
        </div>

        {/* Commands List */}
        <div className="max-h-[380px] overflow-y-auto p-2 space-y-1">
          {filteredCommands.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              No matching commands. Press{" "}
              <kbd className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-zinc-700">
                Enter
              </kbd>{" "}
              to search “{query}” in Surf.
            </div>
          ) : (
            filteredCommands.map((cmd, idx) => {
              const Icon = cmd.icon;
              const isSelected = selectedIndex === idx;
              return (
                <div
                  key={cmd.id}
                  onClick={cmd.action}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-xs transition-colors ${
                    isSelected
                      ? "bg-zinc-100 text-zinc-900 font-medium"
                      : "text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isSelected ? "text-zinc-900" : "text-zinc-400"
                      }`}
                    />
                    <div className="truncate">
                      <span className="text-zinc-900">{cmd.title}</span>
                      {cmd.subtitle && (
                        <span className="ml-2 text-[11px] text-zinc-400 font-normal truncate">
                          {cmd.subtitle}
                        </span>
                      )}
                    </div>
                  </div>

                  {isSelected && (
                    <div className="flex items-center gap-1 text-[10px] text-zinc-400 shrink-0">
                      <span>Jump</span>
                      <CornerDownLeft className="h-3 w-3" />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer shortcuts info */}
        <div className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50/70 px-4 py-2 text-[11px] text-zinc-400">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="font-mono text-zinc-600">↑↓</kbd> navigate
            </span>
            <span>
              <kbd className="font-mono text-zinc-600">↵</kbd> select
            </span>
          </div>
          <span className="font-mono text-[10px]">Surf Command Bar</span>
        </div>
      </div>
    </div>
  );
}
