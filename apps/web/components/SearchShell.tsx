"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  X,
  ArrowRight,
  Shield,
  Clock,
  ExternalLink,
  ChevronRight,
  Menu,
  Layers,
  AlertTriangle,
  CheckCircle2,
  XCircle
} from "lucide-react";
import { ResultCard } from "./ResultCard";
import { AskSurfView } from "./AskSurfView";
import { OpportunityRadar } from "./OpportunityRadar";
import { SurfDigest } from "./SurfDigest";
import { SavedView } from "./SavedView";
import { PeopleView } from "./PeopleView";
import { ProjectsView } from "./ProjectsView";
import { RelationshipGraph } from "./RelationshipGraph";
import { SourceManagement } from "./SourceManagement";
import { CommandPalette } from "./CommandPalette";
import { LocalFirstPopover } from "./LocalFirstPopover";
import { PersonalizationModal } from "./PersonalizationModal";
import {
  CategoryType,
  InterpretedChip,
  PlatformType,
  SavedItem,
  SearchResponse,
  SearchResult,
  TemporalIntentInfo
} from "./types";
import { isSafeHttpUrl, safeHttpUrl } from "../lib/url-safety";

export const DEFAULT_COLLECTIONS = [
  "AI Jobs",
  "Hackathons",
  "Projects",
  "People to Follow",
  "Research",
  "Ideas",
  "Opportunity Radar",
  "Digest Opportunities"
];

const PLATFORMS = [
  { id: "all", label: "All Sources" },
  { id: "devpost", label: "Devpost" },
  { id: "jobs", label: "Jobs" },
  { id: "github", label: "GitHub" },
  { id: "hn", label: "Hacker News" },
  { id: "stackoverflow", label: "Stack Overflow" },
  { id: "arxiv", label: "arXiv" },
  { id: "npm", label: "npm" },
  { id: "devto", label: "DEV.to" },
  { id: "reddit", label: "Reddit" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "x", label: "X" },
  { id: "telegram", label: "Telegram" }
] as const;

const CATEGORIES: { id: CategoryType; label: string }[] = [
  { id: "all", label: "All" },
  { id: "opportunity", label: "Opportunities" },
  { id: "discussion", label: "Discussions" },
  { id: "project", label: "Projects" },
  { id: "person", label: "People" },
  { id: "topic", label: "Topics" }
];

const HERO_EXAMPLES = [
  "AI internships I can still apply to",
  "Hackathons closing this week",
  "Remote AI jobs in East Africa",
  "Hackathons with at least two weeks left",
  "People building AI agents",
  "Local LLM performance benchmarks"
];

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState<T>(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function SearchShell() {
  const [activeTab, setActiveTab] = useState<
    "search" | "ask" | "radar" | "saved" | "digest" | "people" | "projects" | "graph" | "sources"
  >("search");

  // Search State
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<string>("all");
  const [category, setCategory] = useState<CategoryType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "closing_soon" | "this_week" | "this_month" | "remote">("all");
  const [groupByUrgency, setGroupByUrgency] = useState<boolean>(false);
  const [temporalIntent, setTemporalIntent] = useState<TemporalIntentInfo | null>(null);
  const [sortBy, setSortBy] = useState<"relevance" | "latest">("relevance");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [total, setTotal] = useState(0);
  const [interpretedChips, setInterpretedChips] = useState<InterpretedChip[]>([]);
  const [removedChipIds, setRemovedChipIds] = useState<Set<string>>(new Set());
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchWarnings, setSearchWarnings] = useState<string[]>([]);
  const [sourcesQueried, setSourcesQueried] = useState<string[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Command palette & Local Popover
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isLocalPopoverOpen, setIsLocalPopoverOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // User Personalization
  const [userRole, setUserRole] = useState("AI Engineer");
  const [userLocation, setUserLocation] = useState("Addis Ababa, Ethiopia");
  const [userInterests, setUserInterests] = useState<string[]>([
    "AI",
    "Python",
    "Remote",
    "Africa",
    "Ethiopia",
    "Hackathons",
    "Agents"
  ]);
  const [personalizationEnabled, setPersonalizationEnabled] = useState(true);

  // Saved items & collections
  const [savedItems, setSavedItems] = useState<SavedItem[]>([]);
  const [customCollections, setCustomCollections] = useState<string[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);

  // Load from localStorage on mount with defensive validation
  useEffect(() => {
    try {
      const storedSaved = localStorage.getItem("surf_saved_items");
      if (storedSaved) {
        const parsed: unknown = JSON.parse(storedSaved);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (item): item is SavedItem =>
              Boolean(item) &&
              typeof item === "object" &&
              typeof (item as SavedItem).id === "string" &&
              Boolean((item as SavedItem).result) &&
              isSafeHttpUrl((item as SavedItem).result?.url)
          );
          setSavedItems(valid);
        }
      }
      const storedCollections = localStorage.getItem("surf_saved_collections");
      if (storedCollections) {
        const parsedCols: unknown = JSON.parse(storedCollections);
        if (Array.isArray(parsedCols)) {
          setCustomCollections(
            parsedCols
              .filter((c): c is string => typeof c === "string")
              .map((c) => c.trim())
              .filter((c) => c.length > 0 && c !== "All Items")
          );
        }
      }
      const storedInterests = localStorage.getItem("surf_user_interests");
      if (storedInterests) {
        const parsedInterests: unknown = JSON.parse(storedInterests);
        if (Array.isArray(parsedInterests)) {
          setUserInterests(
            parsedInterests.filter((i): i is string => typeof i === "string" && i.trim().length > 0)
          );
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }, []);

  const persistSavedItems = (items: SavedItem[]) => {
    setSavedItems(items);
    try {
      localStorage.setItem("surf_saved_items", JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  };

  const persistCustomCollections = (cols: string[]) => {
    setCustomCollections(cols);
    try {
      localStorage.setItem("surf_saved_collections", JSON.stringify(cols));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleSaveToggle = (result: SearchResult, collection: string) => {
    const targetCollection = collection.trim() || "Research";
    const existing = savedItems.find((s) => s.id === result.id);
    if (existing) {
      // If picking a different collection, move the item instead of deleting it
      if (existing.collection !== targetCollection) {
        persistSavedItems(
          savedItems.map((s) =>
            s.id === result.id ? { ...s, collection: targetCollection } : s
          )
        );
      } else {
        persistSavedItems(savedItems.filter((s) => s.id !== result.id));
      }
    } else {
      const newItem: SavedItem = {
        id: result.id,
        result,
        savedAt: new Date().toISOString(),
        collection: targetCollection
      };
      persistSavedItems([newItem, ...savedItems]);
    }
  };

  const handleMoveSavedItem = (id: string, collection: string) => {
    const target = collection.trim() || "Research";
    persistSavedItems(
      savedItems.map((s) => (s.id === id ? { ...s, collection: target } : s))
    );
  };

  const handleRemoveSavedItem = (id: string) => {
    persistSavedItems(savedItems.filter((s) => s.id !== id));
  };

  const handleRestoreSavedItem = (item: SavedItem) => {
    if (savedItems.some((s) => s.id === item.id)) return;
    persistSavedItems([item, ...savedItems]);
  };

  const handleUpdateNotes = (id: string, notes: string) => {
    persistSavedItems(
      savedItems.map((s) => (s.id === id ? { ...s, notes } : s))
    );
  };

  const handleCreateCollection = (name: string) => {
    const clean = name.trim();
    if (!clean || clean === "All Items") return false;
    const lower = clean.toLowerCase();
    const exists =
      DEFAULT_COLLECTIONS.some((c) => c.toLowerCase() === lower) ||
      customCollections.some((c) => c.toLowerCase() === lower);
    if (exists) return false;
    persistCustomCollections([...customCollections, clean]);
    return true;
  };

  const handleDeleteCollection = (name: string) => {
    if (DEFAULT_COLLECTIONS.includes(name)) return;
    persistCustomCollections(customCollections.filter((c) => c !== name));
    // Reassign items from the deleted folder so no saved items are lost
    persistSavedItems(
      savedItems.map((s) => (s.collection === name ? { ...s, collection: "Research" } : s))
    );
  };

  const handleImportSavedItems = (incoming: SavedItem[]): { added: number; skipped: number } => {
    const existingIds = new Set(savedItems.map((s) => s.id));
    const existingUrls = new Set(
      savedItems.map((s) => s.result.url.trim().toLowerCase().replace(/\/+$/, ""))
    );
    const toAdd: SavedItem[] = [];
    const newCols = new Set(customCollections);
    let skipped = 0;

    for (const item of incoming) {
      if (!item?.id || !item?.result || !isSafeHttpUrl(item.result.url)) {
        skipped++;
        continue;
      }
      const normUrl = item.result.url.trim().toLowerCase().replace(/\/+$/, "");
      if (existingIds.has(item.id) || existingUrls.has(normUrl)) {
        skipped++;
        continue;
      }
      existingIds.add(item.id);
      existingUrls.add(normUrl);
      const col = (item.collection || "Research").trim() || "Research";
      if (!DEFAULT_COLLECTIONS.includes(col) && col !== "All Items") {
        newCols.add(col);
      }
      toAdd.push({
        id: item.id,
        result: item.result,
        savedAt: item.savedAt || new Date().toISOString(),
        collection: col,
        notes: typeof item.notes === "string" ? item.notes : undefined
      });
    }

    if (toAdd.length > 0) {
      persistSavedItems([...toAdd, ...savedItems]);
      if (newCols.size !== customCollections.length) {
        persistCustomCollections(Array.from(newCols));
      }
    }
    return { added: toAdd.length, skipped };
  };

  const handleClearAllSaved = () => {
    persistSavedItems([]);
  };

  const handleUpdateInterests = (interests: string[]) => {
    setUserInterests(interests);
    try {
      localStorage.setItem("surf_user_interests", JSON.stringify(interests));
    } catch {
      // ignore
    }
  };

  const savedIds = useMemo(() => new Set(savedItems.map((s) => s.id)), [savedItems]);
  const savedById = useMemo(
    () => new Map(savedItems.map((s) => [s.id, s.collection])),
    [savedItems]
  );
  const allCollections = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const col of [
      ...DEFAULT_COLLECTIONS,
      ...customCollections,
      ...savedItems.map((s) => s.collection)
    ]) {
      const clean = col.trim();
      if (!clean || clean === "All Items") continue;
      if (!seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    }
    return list;
  }, [customCollections, savedItems]);

  const debouncedQuery = useDebounced(query, 380);

  // Global Keyboard Shortcuts (⌘K, /, arrows)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      } else if (
        e.key === "/" &&
        document.activeElement !== inputRef.current &&
        activeTab === "search" &&
        !isCommandOpen
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      } else if (activeTab === "search" && !isCommandOpen) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setSelectedIndex((prev) => Math.min(prev + 1, Math.max(0, results.length - 1)));
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setSelectedIndex((prev) => Math.max(prev - 1, 0));
        } else if (e.key === "Enter" && document.activeElement !== inputRef.current) {
          const selected = results[selectedIndex];
          const url = selected ? safeHttpUrl(selected.url, "") : "";
          if (url) {
            window.open(url, "_blank", "noopener,noreferrer");
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeTab, isCommandOpen, results, selectedIndex]);

  // Execute Search
  useEffect(() => {
    const controller = new AbortController();

    async function runSearch() {
      if (!debouncedQuery.trim() && category === "all" && platform === "all") {
        setResults([]);
        setTotal(0);
        setInterpretedChips([]);
        setHasSearched(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      setHasSearched(true);
      setSearchError(null);
      setSearchWarnings([]);

      try {
        const params = new URLSearchParams();
        if (debouncedQuery.trim()) {
          params.set("q", debouncedQuery.trim());
        }
        if (category !== "all") {
          params.set("category", category);
        }
        if (platform !== "all") {
          params.set("platform", platform);
        }
        if (statusFilter !== "all") {
          params.set("status", statusFilter);
        }
        params.set("personalize", personalizationEnabled ? "true" : "false");
        if (userInterests.length > 0) {
          params.set("interests", userInterests.join(","));
        }

        const res = await fetch(`/api/search?${params.toString()}`, {
          signal: controller.signal
        });
        const data: SearchResponse & { error?: string } = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Live search failed");
        }
        setResults(data.results || []);
        setTotal(data.total || 0);
        setInterpretedChips(data.interpretedChips || []);
        setTemporalIntent(data.temporalIntent || null);
        setSourcesQueried(data.sourcesQueried || []);
        setSearchWarnings(data.warnings || []);
        setSelectedIndex(0);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setResults([]);
        setTotal(0);
        setSearchError(err instanceof Error ? err.message : "Live search request failed");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    runSearch();
    return () => controller.abort();
  }, [debouncedQuery, category, platform, statusFilter, personalizationEnabled, userInterests]);

  const sortedResults = useMemo(() => {
    if (sortBy === "latest") {
      return [...results].sort((a, b) => {
        const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
        const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
        return bTime - aTime;
      });
    }
    return results;
  }, [results, sortBy]);

  const hasOpportunities = useMemo(() => {
    return (
      results.some((r) => !!r.opportunity) ||
      category === "opportunity" ||
      (temporalIntent?.isTemporalQuery ?? false)
    );
  }, [results, category, temporalIntent]);

  const urgencyGroups = useMemo(() => {
    if (!groupByUrgency) return null;
    const closingSoon: SearchResult[] = [];
    const open: SearchResult[] = [];
    const unclear: SearchResult[] = [];
    const closed: SearchResult[] = [];
    const other: SearchResult[] = [];

    for (const r of sortedResults) {
      if (!r.opportunity) {
        other.push(r);
        continue;
      }
      if (r.opportunity.status === "CLOSING_SOON") {
        closingSoon.push(r);
      } else if (r.opportunity.status === "OPEN" || r.opportunity.status === "ROLLING") {
        open.push(r);
      } else if (r.opportunity.status === "UNKNOWN" || r.opportunity.deadline_year_unclear) {
        unclear.push(r);
      } else if (r.opportunity.status === "CLOSED") {
        closed.push(r);
      } else {
        other.push(r);
      }
    }

    return { closingSoon, open, unclear, closed, other };
  }, [sortedResults, groupByUrgency]);

  const handleSelectExample = (example: string) => {
    setQuery(example);
    setActiveTab("search");
    inputRef.current?.focus();
  };

  const handleRemoveChip = (chip: InterpretedChip) => {
    setRemovedChipIds((prev) => new Set([...prev, chip.id]));
    const regex = new RegExp(`\\b${chip.value}\\b`, "gi");
    setQuery((prev) => prev.replace(regex, "").replace(/\s+/g, " ").trim());
  };

  const navItems = [
    { id: "search", label: "Search", icon: Search, badge: null },
    { id: "ask", label: "Ask Surf", icon: Sparkles, badge: "AI" },
    { id: "radar", label: "Radar", icon: Compass, badge: "Feed" },
    { id: "saved", label: "Saved", icon: Bookmark, badge: savedItems.length || null },
    { id: "digest", label: "Digest", icon: Newspaper, badge: null },
    { id: "people", label: "People", icon: Users, badge: null },
    { id: "projects", label: "Projects", icon: FolderGit2, badge: null },
    { id: "graph", label: "Graph", icon: Share2, badge: null },
    { id: "sources", label: "Sources", icon: HardDrive, badge: null }
  ] as const;

  return (
    <div className="min-h-screen bg-[#fafafa] text-zinc-900 flex flex-col antialiased">
      {/* Top Application Header */}
      <header className="sticky top-0 z-40 h-14 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between">
        {/* Left: Brand mark */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="md:hidden p-1 text-zinc-500 hover:text-zinc-900"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div
            onClick={() => {
              setActiveTab("search");
              setQuery("");
            }}
            className="cursor-pointer flex items-center gap-2.5 select-none"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-white font-bold text-sm tracking-tighter shadow-subtle">
              S
            </div>
            <span className="font-semibold tracking-tight text-zinc-900 text-base">
              Surf
            </span>
          </div>

          {/* Local indicator badge */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsLocalPopoverOpen(!isLocalPopoverOpen)}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-mono text-zinc-600 hover:border-zinc-300 hover:bg-zinc-100 transition"
              title="Click to view Local-First guarantees"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>Live Search</span>
            </button>
            <LocalFirstPopover
              isOpen={isLocalPopoverOpen}
              onClose={() => setIsLocalPopoverOpen(false)}
            />
          </div>
        </div>

        {/* Center / Quick mode buttons */}
        <div className="hidden sm:flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100/70 p-0.5 text-xs font-medium text-zinc-600">
          <button
            type="button"
            onClick={() => setActiveTab("search")}
            className={`rounded-md px-3 py-1 transition ${
              activeTab === "search"
                ? "bg-white text-zinc-950 font-semibold shadow-subtle"
                : "hover:text-zinc-900"
            }`}
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ask")}
            className={`rounded-md px-3 py-1 transition ${
              activeTab === "ask"
                ? "bg-white text-zinc-950 font-semibold shadow-subtle"
                : "hover:text-zinc-900"
            }`}
          >
            Ask Surf
          </button>
        </div>

        {/* Right tools: Command palette & Personalization */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCommandOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-500 hover:border-zinc-300 hover:text-zinc-800 transition shadow-subtle"
            title="Open command palette"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline font-mono text-[11px]">⌘K</span>
          </button>

          <button
            type="button"
            onClick={() => setIsProfileOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 hover:border-zinc-300 hover:text-zinc-900 transition shadow-subtle"
            title="Configure profile and interest weights"
          >
            <Sliders className="h-3.5 w-3.5 text-zinc-500" />
            <span className="hidden sm:inline">Profile</span>
          </button>
        </div>
      </header>

      {/* Main Layout: Compact Sidebar + Content Container */}
      <div className="flex-1 flex w-full max-w-7xl mx-auto">
        {/* Compact Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-30 w-56 transform border-r border-zinc-200 bg-white p-3 pt-16 transition-transform duration-200 ease-in-out md:static md:translate-x-0 md:pt-4 md:block shrink-0 ${
            isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id as any);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs transition font-medium ${
                    isActive
                      ? "bg-zinc-100 text-zinc-950 font-semibold"
                      : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 ${
                        isActive ? "text-zinc-900" : "text-zinc-400"
                      }`}
                    />
                    <span>{item.label}</span>
                  </div>

                  {item.badge !== null && (
                    <span className="rounded bg-zinc-200/70 px-1.5 py-0.2 text-[10px] font-mono text-zinc-700">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Sidebar Footer */}
          <div className="mt-8 border-t border-zinc-100 pt-4 px-2">
            <div className="text-[11px] text-zinc-400 space-y-1">
              <div className="flex items-center justify-between">
                <span>Sources</span>
                <span className="font-mono text-zinc-600">Live APIs</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Retrieval</span>
                <span className="font-mono text-zinc-600">BM25 + RRF</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Search engine</span>
                <span className="text-emerald-600 font-medium">Online</span>
              </div>
            </div>
          </div>
        </aside>

        {/* Mobile menu backdrop */}
        {isMobileMenuOpen && (
          <div
            className="fixed inset-0 z-20 bg-black/20 md:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}

        {/* Main Content Pane */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">
          {/* TAB 1: SEARCH (HERO & EDITORIAL LIST) */}
          {activeTab === "search" && (
            <div className="space-y-6">
              {/* If no search has been entered yet, show the minimal Hero Search Experience */}
              {!hasSearched && query.length === 0 ? (
                <section className="py-16 sm:py-24 text-center max-w-2xl mx-auto space-y-6 animate-fade-in">
                  <div className="space-y-2">
                    <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950">
                      What are you looking for?
                    </h1>
                    <p className="text-sm text-zinc-500">
                      Search live across Devpost, GitHub, Hacker News, DEV.to, Reddit, LinkedIn, X, Telegram, and the web with hybrid RRF ranking.
                    </p>
                  </div>

                  {/* Hero Search Box */}
                  <div
                    className={`relative mx-auto transition-all duration-200 ${
                      isFocused ? "scale-[1.01]" : ""
                    }`}
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      value={query}
                      onFocus={() => setIsFocused(true)}
                      onBlur={() => setIsFocused(false)}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setRemovedChipIds(new Set());
                      }}
                      placeholder="Search your internet..."
                      className={`w-full rounded-2xl border bg-white px-5 py-4 pl-12 pr-20 text-base text-zinc-950 placeholder-zinc-400 outline-none transition-all shadow-subtle ${
                        isFocused
                          ? "border-zinc-400 ring-2 ring-zinc-200 shadow-elevated"
                          : "border-zinc-300 hover:border-zinc-400"
                      }`}
                    />
                    <Search className="absolute left-4 top-4 h-5 w-5 text-zinc-400" />
                    <div className="absolute right-3.5 top-3.5 flex items-center gap-1 rounded bg-zinc-100 px-2 py-1 text-[11px] font-mono text-zinc-500">
                      <span>⌘K</span>
                    </div>
                  </div>

                  {/* Rotating / Suggested Natural Prompts */}
                  <div className="pt-2 text-xs">
                    <p className="text-zinc-400 mb-2 font-medium">Try searching for:</p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {HERO_EXAMPLES.map((ex) => (
                        <button
                          key={ex}
                          type="button"
                          onClick={() => handleSelectExample(ex)}
                          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-900 transition shadow-subtle"
                        >
                          {ex}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              ) : (
                /* Active Search Bar & Editorial Results */
                <div className="space-y-5">
                  {/* Compact Header Search Bar */}
                  <div className="rounded-xl border border-zinc-200 bg-white p-3.5 shadow-subtle">
                    <div className="relative mb-2.5">
                      <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setRemovedChipIds(new Set());
                        }}
                        placeholder="Search your internet..."
                        className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3.5 py-2.5 pl-9 pr-16 text-sm text-zinc-900 placeholder-zinc-400 outline-none transition focus:border-zinc-400 focus:bg-white"
                      />
                      <Search className="absolute left-3 top-3 h-4 w-4 text-zinc-400" />
                      {query && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuery("");
                            inputRef.current?.focus();
                          }}
                          className="absolute right-9 top-3 text-zinc-400 hover:text-zinc-700"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                      <span className="absolute right-2.5 top-2.5 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
                        /
                      </span>
                    </div>

                    {/* Interpreted Filter Chips */}
                    {interpretedChips.length > 0 && (
                      <div className="mb-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-[11px] text-zinc-400">Filtered:</span>
                        {interpretedChips
                          .filter((chip) => !removedChipIds.has(chip.id))
                          .map((chip) => (
                            <span
                              key={chip.id}
                              className="inline-flex items-center gap-1 rounded bg-zinc-100 border border-zinc-200 px-2 py-0.5 text-xs text-zinc-700 font-mono"
                            >
                              <span className="text-zinc-400">{chip.type}:</span>
                              <span className="font-semibold text-zinc-800">{chip.label}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveChip(chip)}
                                className="text-zinc-400 hover:text-zinc-700"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                      </div>
                    )}

                    {/* Filter Bar: Platform pills & Category facets */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 pt-2.5">
                      {/* Platform pills */}
                      <div className="flex flex-wrap items-center gap-1 text-xs">
                        {PLATFORMS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPlatform(opt.id)}
                            className={`rounded-md px-2.5 py-1 transition ${
                              platform === opt.id
                                ? "bg-zinc-900 text-white font-medium"
                                : "text-zinc-600 hover:bg-zinc-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {/* Category and Sort */}
                      <div className="flex items-center gap-3 text-xs">
                        <div className="flex items-center gap-1">
                          <span className="text-zinc-400">Type:</span>
                          <select
                            value={category}
                            onChange={(e) => setCategory(e.target.value as CategoryType)}
                            className="rounded border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-800 outline-none"
                          >
                            {CATEGORIES.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1">
                          <span className="text-zinc-400">Sort:</span>
                          <select
                            value={sortBy}
                            onChange={(e) =>
                              setSortBy(e.target.value as "relevance" | "latest")
                            }
                            className="rounded border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-800 outline-none"
                          >
                            <option value="relevance">Relevance (RRF)</option>
                            <option value="latest">Latest</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Intent Summary Banner */}
                  {temporalIntent?.detectedIntentSummary && (
                    <div className="flex items-center gap-2 rounded-xl bg-blue-50/70 border border-blue-200/80 px-3.5 py-2 text-xs text-blue-900">
                      <Sparkles className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                      <span>
                        <strong>Temporal Intelligence:</strong> {temporalIntent.detectedIntentSummary}
                      </span>
                    </div>
                  )}

                  {/* Dynamic Deadline-Aware Opportunity Bar */}
                  {hasOpportunities && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-zinc-200/90 p-2.5 shadow-subtle text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-zinc-600 flex items-center gap-1 text-[11px] uppercase tracking-wider pl-1 pr-1">
                          <Clock className="h-3 w-3 text-zinc-500" />
                          Deadlines:
                        </span>
                        {[
                          { id: "all", label: "All" },
                          { id: "open", label: "✓ Open" },
                          { id: "closing_soon", label: "⚠ Closing Soon" },
                          { id: "this_week", label: "This Week" },
                          { id: "this_month", label: "This Month" },
                          { id: "remote", label: "Remote Only" }
                        ].map((btn) => (
                          <button
                            key={btn.id}
                            type="button"
                            onClick={() => setStatusFilter(btn.id as any)}
                            className={`rounded-md px-2.5 py-1 text-xs transition font-medium ${
                              statusFilter === btn.id
                                ? "bg-zinc-900 text-white shadow-subtle"
                                : "bg-zinc-50 border border-zinc-200/70 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                            }`}
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>

                      {/* Group by Urgency Toggle */}
                      <button
                        type="button"
                        onClick={() => setGroupByUrgency(!groupByUrgency)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium border transition ${
                          groupByUrgency
                            ? "bg-zinc-900 text-white border-zinc-900 shadow-subtle"
                            : "bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>{groupByUrgency ? "Grouped by Urgency" : "Group by Urgency"}</span>
                      </button>
                    </div>
                  )}

                  {/* Results Count & Keyboard Shortcut Info */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 font-mono px-1">
                    <span>
                      {loading ? (
                        "Searching live sources across the developer internet..."
                      ) : (
                        `${total} live results found${query ? ` for “${query}”` : ""}${sourcesQueried.length > 0 ? ` · via ${sourcesQueried.join(", ")}` : ""}`
                      )}
                    </span>
                    <span className="hidden sm:inline">
                      Use <kbd className="text-zinc-600 font-mono">↑↓</kbd> to select,{" "}
                      <kbd className="text-zinc-600 font-mono">Enter</kbd> to open
                    </span>
                  </div>

                  {/* Live Error Banner */}
                  {searchError && !loading && (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                      <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                      <span>{searchError}</span>
                    </div>
                  )}

                  {/* Partial Source Warnings */}
                  {!searchError && searchWarnings.length > 0 && !loading && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-[11px] text-amber-900">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                      <span>Some sources returned warnings: {searchWarnings.join(" · ")}</span>
                    </div>
                  )}

                  {/* Skeleton Loading State */}
                  {loading && (
                    <div className="space-y-4">
                      {[1, 2, 3].map((i) => (
                        <div
                          key={i}
                          className="rounded-xl border border-zinc-200 bg-white p-5 space-y-2.5 animate-pulse shadow-subtle"
                        >
                          <div className="h-3 w-24 bg-zinc-200 rounded" />
                          <div className="h-5 w-3/4 bg-zinc-200 rounded" />
                          <div className="h-3 w-full bg-zinc-100 rounded" />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Editorial List of Results */}
                  {!loading && (
                    <div>
                      {/* Urgency Grouped View */}
                      {groupByUrgency && urgencyGroups ? (
                        <div className="space-y-6">
                          {/* Closing Soon */}
                          {urgencyGroups.closingSoon.length > 0 && (
                            <section className="space-y-3">
                              <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 uppercase tracking-wider">
                                <Clock className="h-3.5 w-3.5 text-amber-600" />
                                <span>Closing Soon (Urgent Action Required)</span>
                                <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-mono">
                                  {urgencyGroups.closingSoon.length}
                                </span>
                              </div>
                              <div className="space-y-3">
                                {urgencyGroups.closingSoon.map((result) => (
                                  <ResultCard
                                    key={result.id}
                                    result={result}
                                    isSaved={savedIds.has(result.id)}
                                    savedCollection={savedById.get(result.id)}
                                    collections={allCollections}
                                    onSaveToggle={handleSaveToggle}
                                    onRemoveSaved={handleRemoveSavedItem}
                                    onSelectTag={(t) => setQuery(t)}
                                  />
                                ))}
                              </div>
                            </section>
                          )}

                          {/* Open & Actionable */}
                          {urgencyGroups.open.length > 0 && (
                            <section className="space-y-3">
                              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900 uppercase tracking-wider">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                <span>Open & Actionable</span>
                                <span className="rounded bg-emerald-100 px-1.5 py-0.2 text-[10px] font-mono">
                                  {urgencyGroups.open.length}
                                </span>
                              </div>
                              <div className="space-y-3">
                                {urgencyGroups.open.map((result) => (
                                  <ResultCard
                                    key={result.id}
                                    result={result}
                                    isSaved={savedIds.has(result.id)}
                                    savedCollection={savedById.get(result.id)}
                                    collections={allCollections}
                                    onSaveToggle={handleSaveToggle}
                                    onRemoveSaved={handleRemoveSavedItem}
                                    onSelectTag={(t) => setQuery(t)}
                                  />
                                ))}
                              </div>
                            </section>
                          )}

                          {/* Deadline Unclear */}
                          {urgencyGroups.unclear.length > 0 && (
                            <section className="space-y-3">
                              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 uppercase tracking-wider">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                                <span>Deadline Unclear (Verify on Source)</span>
                                <span className="rounded bg-zinc-200 px-1.5 py-0.2 text-[10px] font-mono">
                                  {urgencyGroups.unclear.length}
                                </span>
                              </div>
                              <div className="space-y-3">
                                {urgencyGroups.unclear.map((result) => (
                                  <ResultCard
                                    key={result.id}
                                    result={result}
                                    isSaved={savedIds.has(result.id)}
                                    savedCollection={savedById.get(result.id)}
                                    collections={allCollections}
                                    onSaveToggle={handleSaveToggle}
                                    onRemoveSaved={handleRemoveSavedItem}
                                    onSelectTag={(t) => setQuery(t)}
                                  />
                                ))}
                              </div>
                            </section>
                          )}

                          {/* Closed */}
                          {urgencyGroups.closed.length > 0 && (
                            <section className="space-y-3">
                              <div className="flex items-center gap-2 text-xs font-semibold text-rose-900 uppercase tracking-wider">
                                <XCircle className="h-3.5 w-3.5 text-rose-500" />
                                <span>Closed Opportunities</span>
                                <span className="rounded bg-rose-100 px-1.5 py-0.2 text-[10px] font-mono">
                                  {urgencyGroups.closed.length}
                                </span>
                              </div>
                              <div className="space-y-3">
                                {urgencyGroups.closed.map((result) => (
                                  <ResultCard
                                    key={result.id}
                                    result={result}
                                    isSaved={savedIds.has(result.id)}
                                    savedCollection={savedById.get(result.id)}
                                    collections={allCollections}
                                    onSaveToggle={handleSaveToggle}
                                    onRemoveSaved={handleRemoveSavedItem}
                                    onSelectTag={(t) => setQuery(t)}
                                  />
                                ))}
                              </div>
                            </section>
                          )}

                          {/* Other / Non-Opportunity */}
                          {urgencyGroups.other.length > 0 && (
                            <section className="space-y-3">
                              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-600 uppercase tracking-wider">
                                <span>Other Related Results</span>
                                <span className="rounded bg-zinc-200 px-1.5 py-0.2 text-[10px] font-mono">
                                  {urgencyGroups.other.length}
                                </span>
                              </div>
                              <div className="space-y-3">
                                {urgencyGroups.other.map((result) => (
                                  <ResultCard
                                    key={result.id}
                                    result={result}
                                    isSaved={savedIds.has(result.id)}
                                    savedCollection={savedById.get(result.id)}
                                    collections={allCollections}
                                    onSaveToggle={handleSaveToggle}
                                    onRemoveSaved={handleRemoveSavedItem}
                                    onSelectTag={(t) => setQuery(t)}
                                  />
                                ))}
                              </div>
                            </section>
                          )}
                        </div>
                      ) : (
                        /* Standard Ranked View */
                        <div className="space-y-3.5">
                          {sortedResults.map((result, idx) => (
                            <ResultCard
                              key={result.id}
                              result={result}
                              selected={selectedIndex === idx}
                              isSaved={savedIds.has(result.id)}
                              savedCollection={savedById.get(result.id)}
                              collections={allCollections}
                              onSaveToggle={handleSaveToggle}
                              onRemoveSaved={handleRemoveSavedItem}
                              onSelectTag={(t) => setQuery(t)}
                            />
                          ))}
                        </div>
                      )}

                      {sortedResults.length === 0 && (
                        <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-12 text-center text-xs text-zinc-500">
                          <Search className="mx-auto h-7 w-7 text-zinc-300 mb-2" />
                          <p className="text-sm font-semibold text-zinc-800">
                            No results found in your indexed internet
                          </p>
                          <p className="mt-1 text-zinc-500">
                            Try broadening your search term or clearing the active filters.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setQuery("");
                              setCategory("all");
                              setPlatform("all");
                              setStatusFilter("all");
                              setGroupByUrgency(false);
                            }}
                            className="mt-4 rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs text-zinc-700 hover:border-zinc-300 shadow-subtle"
                          >
                            Clear All Filters
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ASK SURF */}
          {activeTab === "ask" && (
            <AskSurfView
              savedIds={savedIds}
              onSaveToggle={handleSaveToggle}
              onSearchQuery={(q) => {
                setQuery(q);
                setActiveTab("search");
              }}
            />
          )}

          {/* TAB 3: RADAR */}
          {activeTab === "radar" && (
            <OpportunityRadar
              userInterests={userInterests}
              onUpdateInterests={handleUpdateInterests}
              savedIds={savedIds}
              savedById={savedById}
              collections={allCollections}
              onSaveToggle={handleSaveToggle}
              onRemoveSaved={handleRemoveSavedItem}
            />
          )}

          {/* TAB 4: SAVED ITEMS */}
          {activeTab === "saved" && (
            <SavedView
              savedItems={savedItems}
              collections={allCollections}
              customCollections={customCollections}
              defaultCollections={DEFAULT_COLLECTIONS}
              onRemoveItem={handleRemoveSavedItem}
              onRestoreItem={handleRestoreSavedItem}
              onUpdateNotes={handleUpdateNotes}
              onMoveItem={handleMoveSavedItem}
              onCreateCollection={handleCreateCollection}
              onDeleteCollection={handleDeleteCollection}
              onImportItems={handleImportSavedItems}
              onClearAll={handleClearAllSaved}
            />
          )}

          {/* TAB 5: DIGEST */}
          {activeTab === "digest" && (
            <SurfDigest savedIds={savedIds} onSaveToggle={handleSaveToggle} />
          )}

          {/* TAB 6: PEOPLE */}
          {activeTab === "people" && (
            <PeopleView
              onSearchTopic={(t) => {
                setQuery(t);
                setActiveTab("search");
              }}
            />
          )}

          {/* TAB 7: PROJECTS */}
          {activeTab === "projects" && (
            <ProjectsView
              onSearchTag={(t) => {
                setQuery(t);
                setActiveTab("search");
              }}
            />
          )}

          {/* TAB 8: GRAPH */}
          {activeTab === "graph" && (
            <RelationshipGraph
              onSearchTopic={(term) => {
                setQuery(term);
                setActiveTab("search");
              }}
            />
          )}

          {/* TAB 9: SOURCES & SETTINGS */}
          {activeTab === "sources" && <SourceManagement />}
        </main>
      </div>

      {/* Global Command Palette */}
      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
        onNavigate={(v) => setActiveTab(v as any)}
        onExecuteSearch={(q) => {
          setQuery(q);
          setActiveTab("search");
        }}
      />

      {/* Personalization Profile Modal */}
      <PersonalizationModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        userRole={userRole}
        onUpdateRole={setUserRole}
        userLocation={userLocation}
        onUpdateLocation={setUserLocation}
        userInterests={userInterests}
        onUpdateInterests={handleUpdateInterests}
        personalizationEnabled={personalizationEnabled}
        onTogglePersonalization={setPersonalizationEnabled}
      />
    </div>
  );
}
