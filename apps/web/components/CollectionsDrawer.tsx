"use client";

import { useState } from "react";
import {
  Bookmark,
  Trash2,
  Download,
  FolderPlus,
  Search,
  ExternalLink,
  Tag,
  StickyNote,
  X
} from "lucide-react";
import { SavedItem } from "./types";

interface CollectionsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  savedItems: SavedItem[];
  onRemoveItem: (id: string) => void;
  onUpdateNotes: (id: string, notes: string) => void;
}

export function CollectionsDrawer({
  isOpen,
  onClose,
  savedItems,
  onRemoveItem,
  onUpdateNotes
}: CollectionsDrawerProps) {
  const [selectedCollection, setSelectedCollection] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  if (!isOpen) return null;

  const collections = ["All", ...Array.from(new Set(savedItems.map((s) => s.collection)))];

  const filteredItems = savedItems.filter((item) => {
    if (selectedCollection !== "All" && item.collection !== selectedCollection) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = item.result.title?.toLowerCase().includes(q);
      const matchSnippet = item.result.snippet.toLowerCase().includes(q);
      const matchNotes = item.notes?.toLowerCase().includes(q);
      return matchTitle || matchSnippet || matchNotes;
    }
    return true;
  });

  const exportAsJson = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(savedItems, null, 2));
    const dl = document.createElement("a");
    dl.setAttribute("href", dataStr);
    dl.setAttribute("download", `surf_saved_items_${new Date().toISOString().slice(0, 10)}.json`);
    dl.click();
  };

  const exportAsMarkdown = () => {
    let md = `# Surf Saved Collections\nExported on ${new Date().toLocaleDateString()}\n\n`;
    for (const item of savedItems) {
      md += `### [${item.result.title ?? item.result.id}](${item.result.url})\n`;
      md += `* **Collection:** ${item.collection} | **Platform:** ${item.result.platform}\n`;
      if (item.notes) md += `* **Notes:** ${item.notes}\n`;
      md += `\n> ${item.result.snippet}\n\n---\n\n`;
    }
    const dataStr = "data:text/markdown;charset=utf-8," + encodeURIComponent(md);
    const dl = document.createElement("a");
    dl.setAttribute("href", dataStr);
    dl.setAttribute("download", `surf_saved_${new Date().toISOString().slice(0, 10)}.md`);
    dl.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-[#203248] bg-[#0c1420] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1b2b40] p-5">
          <div className="flex items-center gap-2.5">
            <Bookmark className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold">Saved Items & Collections</h2>
              <p className="text-xs text-slate-400">
                {savedItems.length} items saved in your local store
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportAsMarkdown}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10"
              title="Export as Markdown"
            >
              <Download className="h-3 w-3" />
              <span>MD</span>
            </button>
            <button
              type="button"
              onClick={exportAsJson}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10"
              title="Export as JSON"
            >
              <Download className="h-3 w-3" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 p-1 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Collection Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#1b2b40] bg-[#080d14] px-5 py-2.5">
          {collections.map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => setSelectedCollection(col)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                selectedCollection === col
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {col}
            </button>
          ))}
        </div>

        {/* Search within saved items */}
        <div className="p-4 border-b border-[#1b2b40]">
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved items by title, notes, keywords..."
              className="w-full rounded-lg border border-[#1e2f47] bg-[#070c14] px-3.5 py-2 pl-9 text-xs text-slate-200 outline-none focus:border-amber-500/50"
            />
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          </div>
        </div>

        {/* Saved Items List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {filteredItems.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500">
              No saved items in this collection yet. Click the bookmark icon on any result card to save it.
            </div>
          ) : (
            filteredItems.map((item) => (
              <div
                key={item.id}
                className="group rounded-xl border border-[#1c2c40] bg-[#0d1724] p-4 text-xs transition hover:border-[#2b4260]"
              >
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                      {item.collection}
                    </span>
                    <span className="uppercase text-[10px] text-slate-400 font-mono">
                      {item.result.platform}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <a
                      href={item.result.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded p-1 text-slate-400 hover:text-white"
                      title="Open source"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      className="rounded p-1 text-slate-400 hover:text-rose-400"
                      title="Remove from saved"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <h4 className="mb-1 text-sm font-semibold text-slate-100">
                  <a
                    href={item.result.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-amber-300 transition"
                  >
                    {item.result.title ?? item.result.snippet.slice(0, 50)}
                  </a>
                </h4>

                <p className="mb-2 text-slate-300/80 line-clamp-2">{item.result.snippet}</p>

                {/* Personal Notes */}
                <div className="mt-2 rounded border border-white/5 bg-[#080d14] p-2">
                  {editingNoteId === item.id ? (
                    <div className="space-y-1.5">
                      <textarea
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Add personal thoughts, interview notes, or ideas..."
                        className="w-full rounded border border-[#23354d] bg-[#05080e] p-1.5 text-xs text-slate-200 outline-none"
                        rows={2}
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingNoteId(null)}
                          className="rounded px-2 py-0.5 text-[10px] text-slate-400 hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateNotes(item.id, noteDraft);
                            setEditingNoteId(null);
                          }}
                          className="rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 text-[10px]"
                        >
                          Save Note
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] text-slate-400 italic">
                        {item.notes ? item.notes : "No personal notes yet"}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(item.id);
                          setNoteDraft(item.notes ?? "");
                        }}
                        className="inline-flex items-center gap-1 text-[10px] text-amber-400 hover:underline"
                      >
                        <StickyNote className="h-2.5 w-2.5" />
                        <span>{item.notes ? "Edit Note" : "Add Note"}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
