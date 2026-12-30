"use client";

import { useState } from "react";
import {
  Sparkles,
  Search,
  ArrowRight,
  ArrowUpRight,
  ShieldCheck,
  FileText,
  AlertCircle,
  ExternalLink,
  Loader2
} from "lucide-react";
import { AskSurfCitation, AskSurfResponse, SearchResult } from "./types";
import { ResultCard } from "./ResultCard";
import { safeHttpUrl } from "../lib/url-safety";

const SAMPLE_RESEARCH_PROMPTS = [
  "What AI opportunities appeared recently?",
  "What are people discussing about AI agents?",
  "Which hackathons are relevant to me?",
  "Summarize the most interesting ML discussions",
  "What projects are people building around voice AI?"
];

interface AskSurfViewProps {
  onSearchQuery?: (q: string) => void;
  savedIds?: Set<string>;
  onSaveToggle?: (result: SearchResult, collection: string) => void;
}

export function AskSurfView({
  savedIds,
  onSaveToggle
}: AskSurfViewProps) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<AskSurfResponse | null>(null);
  const [activeCitation, setActiveCitation] = useState<AskSurfCitation | null>(null);

  const handleAsk = async (promptToAsk: string) => {
    if (!promptToAsk.trim()) return;
    setQuestion(promptToAsk);
    setLoading(true);
    setActiveCitation(null);

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: promptToAsk })
      });
      const data: AskSurfResponse = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || data?.summary || "Live synthesis failed");
      }
      setResponse(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error querying live search sources.";
      setResponse({
        query: promptToAsk,
        hasAnswer: false,
        summary: message,
        bulletPoints: [],
        citations: [],
        synthesizedFromCount: 0,
        error: message
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Research Header & Question Bar */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-subtle">
        <div className="mb-4">
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">Ask Surf</h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              Evidence-based
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Synthesize answers and discover patterns strictly grounded in your personal indexed internet.
          </p>
        </div>

        {/* Input bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk(question);
          }}
          className="relative mb-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask anything about indexed opportunities, developers, or discussions..."
            className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3.5 pl-10 pr-24 text-sm text-zinc-950 placeholder-zinc-400 outline-none transition focus:border-zinc-500 focus:ring-1 focus:ring-zinc-400"
          />
          <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-zinc-400" />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="absolute right-2 top-2 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-40"
          >
            {loading ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Reading...</span>
              </>
            ) : (
              <>
                <span>Synthesize</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </form>

        {/* Prompt suggestions */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="text-zinc-400">Try asking:</span>
          {SAMPLE_RESEARCH_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => handleAsk(p)}
              className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-zinc-600 hover:border-zinc-300 hover:bg-zinc-100 transition"
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Loading state: Step-by-step progress */}
      {loading && (
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center shadow-subtle">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-zinc-700 mb-3" />
          <p className="text-xs font-medium text-zinc-800">
            Searching live developer APIs &amp; Google Search → Comparing sources → Synthesizing brief
          </p>
          <p className="text-[11px] text-zinc-400 mt-1">
            Grounding claims in real citations from Devpost, GitHub, HN, DEV.to &amp; the web
          </p>
        </div>
      )}

      {/* Research Output Document */}
      {!loading && response && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-subtle space-y-6">
          {/* Header Summary */}
          <div className="border-b border-zinc-100 pb-4">
            <div className="flex items-center justify-between text-xs text-zinc-400 font-mono mb-2">
              <span className="uppercase tracking-wider">Research Brief</span>
              <span>Synthesized from {response.synthesizedFromCount} indexed documents</span>
            </div>
            <h2 className="text-lg font-semibold text-zinc-950 leading-relaxed">
              {response.summary}
            </h2>
          </div>

          {/* Bulleted Insights with Clickable Inline Citations */}
          {response.bulletPoints.length > 0 && (
            <div className="space-y-3 text-sm text-zinc-700 leading-relaxed">
              {response.bulletPoints.map((bullet, idx) => (
                <div key={idx} className="flex items-start gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-400" />
                  <div>{bullet}</div>
                </div>
              ))}
            </div>
          )}

          {!response.hasAnswer && (
            <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                Surf is strictly grounded in your personal indexed data to prevent hallucinations. No local documents contain verified claims for this topic.
              </span>
            </div>
          )}

          {/* Citations section */}
          {response.citations.length > 0 && (
            <div className="border-t border-zinc-100 pt-5">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Substantiating Sources (Click to inspect)
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {response.citations.map((c) => {
                  const isSelected = activeCitation?.id === c.id;
                  return (
                    <div
                      key={c.id}
                      onClick={() =>
                        setActiveCitation((prev) => (prev?.id === c.id ? null : c))
                      }
                      className={`cursor-pointer rounded-xl border p-3.5 transition ${
                        isSelected
                          ? "border-zinc-900 bg-zinc-50 shadow-subtle"
                          : "border-zinc-200 bg-white hover:border-zinc-300"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-mono font-semibold text-zinc-800">
                          [{c.sourceIndex}] {c.platform.toUpperCase()}
                        </span>
                        <a
                          href={safeHttpUrl(c.url, "#")}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-zinc-400 hover:text-zinc-900"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      </div>
                      <p className="font-semibold text-xs text-zinc-900 line-clamp-1 mb-1">
                        {c.title}
                      </p>
                      <p className="text-[11px] text-zinc-500 line-clamp-2">
                        {c.snippet}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active Citation Full Inspection */}
          {activeCitation && (
            <div className="mt-4 pt-4 border-t border-zinc-100">
              <p className="text-xs font-semibold text-zinc-500 mb-2">
                Inspecting Source [{activeCitation.sourceIndex}]:
              </p>
              <ResultCard
                result={{
                  id: activeCitation.id,
                  platform: activeCitation.platform as any,
                  category: "opportunity",
                  title: activeCitation.title,
                  snippet: activeCitation.snippet,
                  author: activeCitation.author,
                  author_url: null,
                  url: activeCitation.url,
                  created_at: null,
                  tags: ["cited"],
                  score: 1.0
                }}
                isSaved={savedIds?.has(activeCitation.id)}
                onSaveToggle={onSaveToggle}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
