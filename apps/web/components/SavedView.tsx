"use client";

import { useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Folder,
  Trash2,
  ExternalLink,
  Edit3,
  Search,
  Download,
  Upload,
  Plus,
  X,
  CheckCircle2,
  Clock,
  XCircle,
  Zap,
  Calendar,
  RotateCcw,
  FolderPlus
} from "lucide-react";
import { SavedItem } from "./types";
import { isSafeHttpUrl, safeHttpUrl } from "../lib/url-safety";

interface SavedViewProps {
  savedItems: SavedItem[];
  collections: string[];
  customCollections: string[];
  defaultCollections: string[];
  onRemoveItem: (id: string) => void;
  onRestoreItem: (item: SavedItem) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onMoveItem: (id: string, collection: string) => void;
  onCreateCollection: (name: string) => boolean;
  onDeleteCollection: (name: string) => void;
  onImportItems: (items: SavedItem[]) => { added: number; skipped: number };
  onClearAll: () => void;
}

type SavedSort = "newest" | "oldest" | "deadline" | "platform" | "title";
type SavedStatusFilter = "all" | "open" | "closing_soon" | "notes";

function getDeadlineSortValue(item: SavedItem): number {
  const days = item.result.opportunity?.days_remaining;
  if (typeof days === "number" && days >= 0) return days;
  if (item.result.opportunity?.status === "CLOSING_SOON") return 1;
  if (item.result.opportunity?.status === "ROLLING") return 9999;
  return 99999;
}

export function SavedView({
  savedItems,
  collections,
  customCollections,
  defaultCollections,
  onRemoveItem,
  onRestoreItem,
  onUpdateNotes,
  onMoveItem,
  onCreateCollection,
  onDeleteCollection,
  onImportItems,
  onClearAll
}: SavedViewProps) {
  const [selectedCollection, setSelectedCollection] = useState<string>("All Items");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<SavedStatusFilter>("all");
  const [sortBy, setSortBy] = useState<SavedSort>("newest");

  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [tempNotes, setTempNotes] = useState("");

  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [folderError, setFolderError] = useState<string | null>(null);

  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [lastRemoved, setLastRemoved] = useState<SavedItem | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const folderList = useMemo(() => {
    const unique = new Set<string>(collections);
    savedItems.forEach((s) => {
      if (s.collection && s.collection !== "All Items") {
        unique.add(s.collection);
      }
    });
    return ["All Items", ...Array.from(unique)];
  }, [collections, savedItems]);

  const activeCollection = folderList.includes(selectedCollection)
    ? selectedCollection
    : "All Items";

  const collectionFiltered = useMemo(
    () =>
      activeCollection === "All Items"
        ? savedItems
        : savedItems.filter((item) => item.collection === activeCollection),
    [savedItems, activeCollection]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = collectionFiltered.filter((item) => {
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "open" &&
          (item.result.opportunity?.status === "OPEN" ||
            item.result.opportunity?.status === "ROLLING")) ||
        (statusFilter === "closing_soon" &&
          item.result.opportunity?.status === "CLOSING_SOON") ||
        (statusFilter === "notes" && Boolean(item.notes && item.notes.trim().length > 0));

      if (!matchesStatus) return false;
      if (!q) return true;

      return (
        (item.result.title ?? "").toLowerCase().includes(q) ||
        (item.result.snippet ?? "").toLowerCase().includes(q) ||
        item.result.platform.toLowerCase().includes(q) ||
        (item.result.author ?? "").toLowerCase().includes(q) ||
        (item.notes ?? "").toLowerCase().includes(q) ||
        (item.result.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });

    const sorted = [...list];
    switch (sortBy) {
      case "oldest":
        sorted.sort(
          (a, b) => new Date(a.savedAt).getTime() - new Date(b.savedAt).getTime()
        );
        break;
      case "deadline":
        sorted.sort((a, b) => getDeadlineSortValue(a) - getDeadlineSortValue(b));
        break;
      case "platform":
        sorted.sort((a, b) => a.result.platform.localeCompare(b.result.platform));
        break;
      case "title":
        sorted.sort((a, b) =>
          (a.result.title || a.result.url).localeCompare(b.result.title || b.result.url)
        );
        break;
      default:
        sorted.sort(
          (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
        );
    }
    return sorted;
  }, [collectionFiltered, searchQuery, statusFilter, sortBy]);

  const statusCounts = useMemo(() => {
    return {
      all: collectionFiltered.length,
      open: collectionFiltered.filter(
        (i) =>
          i.result.opportunity?.status === "OPEN" ||
          i.result.opportunity?.status === "ROLLING"
      ).length,
      closing_soon: collectionFiltered.filter(
        (i) => i.result.opportunity?.status === "CLOSING_SOON"
      ).length,
      notes: collectionFiltered.filter((i) => Boolean(i.notes && i.notes.trim().length > 0))
        .length
    };
  }, [collectionFiltered]);

  const handleRemove = (item: SavedItem) => {
    setLastRemoved(item);
    onRemoveItem(item.id);
  };

  const handleUndoRemove = () => {
    if (!lastRemoved) return;
    onRestoreItem(lastRemoved);
    setLastRemoved(null);
  };

  const handleCreateFolderSubmit = () => {
    const clean = newFolderName.trim();
    if (!clean) {
      setFolderError("Enter a folder name.");
      return;
    }
    if (clean === "All Items") {
      setFolderError("Reserved name.");
      return;
    }
    const ok = onCreateCollection(clean);
    if (!ok) {
      setFolderError("Collection already exists.");
      return;
    }
    setFolderError(null);
    setNewFolderName("");
    setShowNewFolder(false);
    setSelectedCollection(clean);
  };

  const exportMarkdown = () => {
    const content = filteredItems
      .map((item) => {
        const title = item.result.title || item.result.url;
        const url = safeHttpUrl(item.result.url, "");
        const deadline = item.result.opportunity?.deadline_display;
        const lines = [
          `### ${title}`,
          `- **Source**: ${item.result.platform}${url ? ` (${url})` : ""}`,
          `- **Collection**: ${item.collection}`,
          `- **Saved**: ${new Date(item.savedAt).toLocaleDateString()}`
        ];
        if (deadline) lines.push(`- **Deadline**: ${deadline}`);
        lines.push(`- **Notes**: ${item.notes || "None"}`);
        lines.push("", `> ${item.result.snippet}`, "");
        return lines.join("\n");
      })
      .join("\n---\n\n");

    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `surf-saved-${activeCollection.toLowerCase().replace(/\s+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(filteredItems, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `surf-saved-${activeCollection.toLowerCase().replace(/\s+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        setImportNotice("Invalid backup file: expected a JSON array of saved items.");
        return;
      }
      const valid = parsed.filter(
        (entry): entry is SavedItem =>
          Boolean(entry) &&
          typeof entry === "object" &&
          typeof (entry as SavedItem).id === "string" &&
          Boolean((entry as SavedItem).result) &&
          isSafeHttpUrl((entry as SavedItem).result?.url)
      );
      const { added, skipped } = onImportItems(valid);
      setImportNotice(
        `Imported ${added} ${added === 1 ? "item" : "items"}${
          skipped > 0 ? ` (${skipped} duplicate or invalid skipped)` : ""
        }.`
      );
    } catch {
      setImportNotice("Could not read JSON file. Please export a valid Surf backup first.");
    }
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || statusFilter !== "all";

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">Saved</h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              {savedItems.length} {savedItems.length === 1 ? "Item" : "Items"}
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Your local research notebook, organized across folders and stored privately in this browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition"
            title="Import saved items from JSON backup"
          >
            <Upload className="h-3.5 w-3.5 text-zinc-500" />
            <span>Import</span>
          </button>

          {filteredItems.length > 0 && (
            <>
              <button
                type="button"
                onClick={exportJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition"
                title="Export visible items as JSON backup"
              >
                <Download className="h-3.5 w-3.5 text-zinc-500" />
                <span>JSON</span>
              </button>

              <button
                type="button"
                onClick={exportMarkdown}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition"
                title="Export visible items as Markdown notes"
              >
                <Download className="h-3.5 w-3.5 text-zinc-500" />
                <span>Markdown</span>
              </button>
            </>
          )}

          {savedItems.length > 0 &&
            (confirmClearAll ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs">
                <span className="text-rose-800 font-medium">Clear all?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClearAll(false);
                  }}
                  className="rounded bg-rose-600 px-2 py-0.5 text-white hover:bg-rose-700 font-medium"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="text-rose-700 hover:text-rose-900"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 transition"
                title="Remove all saved items"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            ))}
        </div>
      </div>

      {/* Import feedback banner */}
      {importNotice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
          <span>{importNotice}</span>
          <button
            type="button"
            onClick={() => setImportNotice(null)}
            className="text-emerald-700 hover:text-emerald-950"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Undo delete banner */}
      {lastRemoved && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-900 px-4 py-2 text-xs text-white shadow-subtle">
          <span className="truncate">
            Removed “{lastRemoved.result.title || lastRemoved.result.url}”
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleUndoRemove}
              className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => setLastRemoved(null)}
              className="text-zinc-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Two-column layout: Collections Sidebar + Items */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {/* Left: Folders */}
        <div className="md:col-span-1 space-y-1">
          <div className="flex items-center justify-between px-2 mb-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Collections
            </p>
            <button
              type="button"
              onClick={() => {
                setShowNewFolder(!showNewFolder);
                setFolderError(null);
              }}
              className="inline-flex items-center gap-0.5 text-[11px] text-zinc-500 hover:text-zinc-900 transition"
              title="Create new collection"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>New</span>
            </button>
          </div>

          {showNewFolder && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreateFolderSubmit();
              }}
              className="mb-2 space-y-1.5 rounded-lg border border-zinc-200 bg-white p-2 shadow-subtle"
            >
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => {
                    setNewFolderName(e.target.value);
                    setFolderError(null);
                  }}
                  placeholder="Collection name"
                  className="min-w-0 flex-1 rounded border border-zinc-200 px-2 py-1 text-xs text-zinc-900 outline-none focus:border-zinc-400"
                  autoFocus
                />
                <button
                  type="submit"
                  className="rounded bg-zinc-900 p-1 text-white hover:bg-zinc-800"
                  title="Create"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {folderError && (
                <p className="text-[10px] text-rose-600">{folderError}</p>
              )}
            </form>
          )}

          {folderList.map((col) => {
            const count =
              col === "All Items"
                ? savedItems.length
                : savedItems.filter((i) => i.collection === col).length;
            const isSelected = activeCollection === col;
            const isCustom =
              col !== "All Items" &&
              customCollections.includes(col) &&
              !defaultCollections.includes(col);

            return (
              <div key={col} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedCollection(col)}
                  className={`flex flex-1 min-w-0 items-center justify-between rounded-lg px-3 py-2 text-xs transition ${
                    isSelected
                      ? "bg-zinc-900 font-medium text-white shadow-subtle"
                      : "text-zinc-600 hover:bg-zinc-100"
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Folder
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelected ? "text-white" : "text-zinc-400"
                      }`}
                    />
                    <span className="truncate">{col}</span>
                  </div>
                  <span
                    className={`font-mono text-[10px] ml-2 ${
                      isSelected ? "text-zinc-300" : "text-zinc-400"
                    }`}
                  >
                    {count}
                  </span>
                </button>
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCollection(col);
                      if (selectedCollection === col) {
                        setSelectedCollection("All Items");
                      }
                    }}
                    className="rounded p-1 text-zinc-300 opacity-0 group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 transition"
                    title={`Delete "${col}" (items move to Research)`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: Items list */}
        <div className="md:col-span-3 space-y-4">
          {/* Search, Status filter & Sort controls */}
          <div className="space-y-2.5">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Filter items in ${activeCollection}...`}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 pl-9 pr-8 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-400"
              />
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-400" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-2.5 text-zinc-400 hover:text-zinc-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: "all", label: "All", count: statusCounts.all },
                    { id: "open", label: "Open / Rolling", count: statusCounts.open },
                    {
                      id: "closing_soon",
                      label: "Closing Soon",
                      count: statusCounts.closing_soon
                    },
                    { id: "notes", label: "With Notes", count: statusCounts.notes }
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      statusFilter === opt.id
                        ? "bg-zinc-900 text-white"
                        : "bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`font-mono text-[10px] ${
                        statusFilter === opt.id ? "text-zinc-300" : "text-zinc-400"
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-zinc-400">Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SavedSort)}
                  className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-800 outline-none focus:border-zinc-400"
                >
                  <option value="newest">Recently Saved</option>
                  <option value="oldest">Oldest Saved</option>
                  <option value="deadline">Deadline Soonest</option>
                  <option value="platform">Source</option>
                  <option value="title">Title A–Z</option>
                </select>
              </div>
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-10 text-center text-xs text-zinc-400">
              <Bookmark className="mx-auto h-6 w-6 text-zinc-300 mb-2" />
              <p className="font-medium text-zinc-700">
                {savedItems.length === 0
                  ? "No saved items yet"
                  : hasActiveFilters
                    ? "No saved items match your filters"
                    : `No saved items in “${activeCollection}”`}
              </p>
              <p className="mt-1 text-zinc-400">
                {savedItems.length === 0
                  ? "Bookmark results from Search, Radar, Ask Surf, or Digest to organize them here."
                  : hasActiveFilters
                    ? "Clear your search or status filter to see saved items."
                    : "Save a result into this folder or move an existing item here."}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                  }}
                  className="mt-3 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => {
                const safeUrl = safeHttpUrl(item.result.url, "#");
                const opp = item.result.opportunity;
                const moveOptions = folderList.filter((c) => c !== "All Items");

                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle hover:border-zinc-300 transition"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {/* Meta & Opportunity status badges */}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400 font-mono mb-1.5">
                          <span className="uppercase font-semibold text-zinc-600">
                            {item.result.platform}
                          </span>
                          <span>·</span>
                          <span>
                            Saved {new Date(item.savedAt).toLocaleDateString()}
                          </span>

                          {opp?.status === "OPEN" && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-sans font-medium text-emerald-800">
                              <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600" />
                              <span>OPEN</span>
                              {opp.days_remaining !== null &&
                                opp.days_remaining !== undefined && (
                                  <span>({opp.days_remaining}d left)</span>
                                )}
                            </span>
                          )}

                          {opp?.status === "CLOSING_SOON" && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-300/80 px-1.5 py-0.5 text-[10px] font-sans font-semibold text-amber-900">
                              <Clock className="h-2.5 w-2.5 text-amber-600" />
                              <span>CLOSING SOON</span>
                              {opp.days_remaining !== null &&
                                opp.days_remaining !== undefined && (
                                  <span>({opp.days_remaining}d left)</span>
                                )}
                            </span>
                          )}

                          {opp?.status === "ROLLING" && (
                            <span className="inline-flex items-center gap-1 rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[10px] font-sans font-medium text-sky-800">
                              <Zap className="h-2.5 w-2.5 text-sky-600" />
                              <span>ROLLING</span>
                            </span>
                          )}

                          {opp?.status === "CLOSED" && (
                            <span className="inline-flex items-center gap-1 rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10px] font-sans font-medium text-rose-700">
                              <XCircle className="h-2.5 w-2.5 text-rose-500" />
                              <span>CLOSED</span>
                            </span>
                          )}

                          {opp?.remote && (
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-sans font-medium text-zinc-700">
                              Remote
                            </span>
                          )}
                        </div>

                        <h2 className="text-sm font-semibold text-zinc-950">
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-blue-600 transition inline-flex items-center gap-1"
                          >
                            <span>{item.result.title || item.result.url}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-zinc-400" />
                          </a>
                        </h2>

                        <p className="text-xs text-zinc-600 mt-1 line-clamp-2">
                          {item.result.snippet}
                        </p>

                        {opp?.deadline_display && opp.status !== "ROLLING" && (
                          <div className="mt-2 inline-flex items-center gap-1.5 rounded bg-zinc-50 border border-zinc-200/70 px-2 py-0.5 text-[11px] font-mono text-zinc-700">
                            <Calendar className="h-3 w-3 text-zinc-400" />
                            <span>Deadline: {opp.deadline_display}</span>
                          </div>
                        )}

                        {/* Collection move control */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                          <label className="text-zinc-400">Folder:</label>
                          <select
                            value={item.collection}
                            onChange={(e) => onMoveItem(item.id, e.target.value)}
                            className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-700 outline-none focus:border-zinc-400 focus:bg-white"
                          >
                            {moveOptions.map((col) => (
                              <option key={col} value={col}>
                                {col}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Personal Notes Box */}
                        <div className="mt-3 rounded-lg bg-zinc-50 border border-zinc-100 p-2.5 text-xs">
                          {editingNotesId === item.id ? (
                            <div className="space-y-2">
                              <textarea
                                value={tempNotes}
                                onChange={(e) => setTempNotes(e.target.value)}
                                onKeyDown={(e) => {
                                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                                    e.preventDefault();
                                    onUpdateNotes(item.id, tempNotes);
                                    setEditingNotesId(null);
                                  } else if (e.key === "Escape") {
                                    setEditingNotesId(null);
                                  }
                                }}
                                placeholder="Add personal thoughts, project ideas, or application notes... (Ctrl/⌘+Enter to save)"
                                className="w-full rounded border border-zinc-300 bg-white p-2 text-xs text-zinc-800 outline-none focus:border-zinc-500"
                                rows={2}
                                autoFocus
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingNotesId(null)}
                                  className="text-zinc-500 hover:text-zinc-700"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onUpdateNotes(item.id, tempNotes);
                                    setEditingNotesId(null);
                                  }}
                                  className="rounded bg-zinc-900 px-2.5 py-1 text-white font-medium hover:bg-zinc-800"
                                >
                                  Save Note
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div
                              onClick={() => {
                                setEditingNotesId(item.id);
                                setTempNotes(item.notes || "");
                              }}
                              className="cursor-pointer group/note flex items-start justify-between gap-2"
                            >
                              <p className="text-zinc-600 italic whitespace-pre-wrap">
                                {item.notes ? (
                                  `Note: ${item.notes}`
                                ) : (
                                  <span className="text-zinc-400 not-italic">
                                    + Click to add personal research note
                                  </span>
                                )}
                              </p>
                              <Edit3 className="h-3 w-3 shrink-0 opacity-0 group-hover/note:opacity-100 text-zinc-400 transition" />
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemove(item)}
                        className="text-zinc-400 hover:text-rose-600 transition p-1 rounded hover:bg-rose-50"
                        title="Remove from saved"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
