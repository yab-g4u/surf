"use client";

import { useState } from "react";
import {
  Bookmark,
  Folder,
  Trash2,
  ExternalLink,
  Edit3,
  Search,
  Download,
  Check,
  Plus
} from "lucide-react";
import { SavedItem } from "./types";

interface SavedViewProps {
  savedItems: SavedItem[];
  onRemoveItem: (id: string) => void;
  onUpdateNotes: (id: string, notes: string) => void;
}

const PRESET_COLLECTIONS = [
  "All Items",
  "AI Jobs",
  "Hackathons",
  "Projects",
  "People",
  "Research",
  "Ideas"
];

export function SavedView({
  savedItems,
  onRemoveItem,
  onUpdateNotes
}: SavedViewProps) {
  const [selectedCollection, setSelectedCollection] = useState<string>("All Items");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingNotesId, setEditingNotesId] = useState<string | null>(null);
  const [tempNotes, setTempNotes] = useState("");

  const filteredItems = savedItems.filter((item) => {
    const matchesCol =
      selectedCollection === "All Items" || item.collection === selectedCollection;
    const matchesSearch =
      !searchQuery.trim() ||
      item.result.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.result.snippet.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.notes && item.notes.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCol && matchesSearch;
  });

  const exportMarkdown = () => {
    const content = filteredItems
      .map(
        (item) =>
          `### ${item.result.title}\n- **Source**: ${item.result.platform} (${item.result.url})\n- **Collection**: ${item.collection}\n- **Notes**: ${item.notes || "None"}\n\n> ${item.result.snippet}\n`
      )
      .join("\n---\n\n");

    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `surf-saved-${selectedCollection.toLowerCase().replace(/\s+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">Saved</h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              {savedItems.length} Items
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Your personal research notebook and organized collections.
          </p>
        </div>

        {savedItems.length > 0 && (
          <button
            type="button"
            onClick={exportMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50 transition"
          >
            <Download className="h-3.5 w-3.5 text-zinc-500" />
            <span>Export Markdown</span>
          </button>
        )}
      </div>

      {/* Two-column layout: Collections Folder List on left, Items on right */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {/* Left: Folders */}
        <div className="md:col-span-1 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2 px-2">
            Collections
          </p>
          {PRESET_COLLECTIONS.map((col) => {
            const count =
              col === "All Items"
                ? savedItems.length
                : savedItems.filter((i) => i.collection === col).length;
            const isSelected = selectedCollection === col;

            return (
              <button
                key={col}
                type="button"
                onClick={() => setSelectedCollection(col)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs transition ${
                  isSelected
                    ? "bg-zinc-900 font-medium text-white shadow-subtle"
                    : "text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <Folder
                    className={`h-3.5 w-3.5 ${
                      isSelected ? "text-white" : "text-zinc-400"
                    }`}
                  />
                  <span className="truncate">{col}</span>
                </div>
                <span
                  className={`font-mono text-[10px] ${
                    isSelected ? "text-zinc-400" : "text-zinc-400"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Items list */}
        <div className="md:col-span-3 space-y-4">
          {/* Search within saved items */}
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Filter items in ${selectedCollection}...`}
              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 pl-9 text-xs text-zinc-900 placeholder-zinc-400 outline-none focus:border-zinc-400"
            />
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-400" />
          </div>

          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-200 p-10 text-center text-xs text-zinc-400">
              <Bookmark className="mx-auto h-6 w-6 text-zinc-300 mb-2" />
              <p className="font-medium text-zinc-700">No saved items in this folder</p>
              <p className="mt-1 text-zinc-400">
                Click the bookmark icon on any search result to organize it here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-zinc-200 bg-white p-4 shadow-subtle hover:border-zinc-300 transition"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] text-zinc-400 font-mono mb-1">
                        <span className="uppercase">{item.result.platform}</span>
                        <span>·</span>
                        <span>{item.collection}</span>
                        <span>·</span>
                        <span>
                          Saved {new Date(item.savedAt).toLocaleDateString()}
                        </span>
                      </div>

                      <h2 className="text-sm font-semibold text-zinc-950">
                        <a
                          href={item.result.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-blue-600 transition inline-flex items-center gap-1"
                        >
                          <span>{item.result.title}</span>
                          <ExternalLink className="h-3 w-3 text-zinc-400" />
                        </a>
                      </h2>

                      <p className="text-xs text-zinc-600 mt-1 line-clamp-2">
                        {item.result.snippet}
                      </p>

                      {/* Personal Notes Box */}
                      <div className="mt-3 rounded-lg bg-zinc-50 border border-zinc-100 p-2.5 text-xs">
                        {editingNotesId === item.id ? (
                          <div className="space-y-2">
                            <textarea
                              value={tempNotes}
                              onChange={(e) => setTempNotes(e.target.value)}
                              placeholder="Add personal thoughts, project ideas, or interview notes..."
                              className="w-full rounded border border-zinc-300 bg-white p-2 text-xs text-zinc-800 outline-none"
                              rows={2}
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
                                className="rounded bg-zinc-900 px-2.5 py-1 text-white font-medium"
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
                            className="cursor-pointer group flex items-start justify-between gap-2"
                          >
                            <p className="text-zinc-600 italic">
                              {item.notes ? (
                                `Note: ${item.notes}`
                              ) : (
                                <span className="text-zinc-400 not-italic">
                                  + Click to add personal research note
                                </span>
                              )}
                            </p>
                            <Edit3 className="h-3 w-3 opacity-0 group-hover:opacity-100 text-zinc-400" />
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      className="text-zinc-400 hover:text-red-600 transition p-1"
                      title="Remove from saved"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
