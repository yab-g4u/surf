import {
  AskSurfCitation,
  AskSurfResponse,
  CategoryType,
  ConnectedSource,
  DigestReport,
  GraphLink,
  GraphNode,
  InterpretedChip,
  PlatformType,
  RadarItem,
  RadarResponse,
  SearchResult
} from "@/components/types";
import { hasGeminiApiKey, runWithSearchGrounding } from "./gemini";
import {
  DocumentItem,
  detectPlatformFromUrl,
  fetchArxivPapers,
  fetchDevpostHackathons,
  fetchDevToArticles,
  fetchGitHubRepos,
  fetchGitHubUsers,
  fetchHackerNews,
  fetchNpmPackages,
  fetchRemotiveJobs,
  fetchStackOverflow,
  fetchWebGroundedResults
} from "./live-sources";
import { CandidateDoc, rankCandidates } from "./ranking";
import { extractOpportunityDetails, getReferenceDate, parseTemporalIntent } from "./temporal";
import { isSafeHttpUrl } from "./url-safety";

export type { DocumentItem };

interface ConnectorMeta {
  id: PlatformType;
  name: string;
  description: string;
  mode: "direct_api" | "web_grounding";
  lastSyncIso: string | null;
  status: "active" | "syncing" | "idle" | "error";
  error?: string;
}

const CONNECTOR_DEFINITIONS: Omit<ConnectorMeta, "lastSyncIso" | "status" | "error">[] = [
  {
    id: "devpost",
    name: "Devpost",
    mode: "direct_api",
    description: "Live Devpost Hackathons API: open, upcoming, and global AI/developer challenges with deadlines and prizes"
  },
  {
    id: "github",
    name: "GitHub",
    mode: "direct_api",
    description: "Live GitHub Search API: open-source repositories, releases, stars, and developer profiles"
  },
  {
    id: "hn",
    name: "Hacker News",
    mode: "direct_api",
    description: "Live Algolia HN Search API: developer discussions, Show HN launches, Ask HN, and hiring threads"
  },
  {
    id: "devto",
    name: "DEV.to",
    mode: "direct_api",
    description: "Live DEV.to Articles API: engineering write-ups, tutorials, and community posts"
  },
  {
    id: "jobs",
    name: "Remote Jobs",
    mode: "direct_api",
    description: "Live Remotive Remote Jobs API: active remote engineering, AI, and internship roles"
  },
  {
    id: "stackoverflow",
    name: "Stack Overflow",
    mode: "direct_api",
    description: "Live Stack Exchange Search API: technical developer Q&A, solutions, and votes"
  },
  {
    id: "arxiv",
    name: "arXiv",
    mode: "direct_api",
    description: "Live arXiv API: latest AI, machine learning, and computer science research preprints"
  },
  {
    id: "npm",
    name: "npm Registry",
    mode: "direct_api",
    description: "Live npm Search API: open-source packages with real monthly download counts"
  },
  {
    id: "reddit",
    name: "Reddit",
    mode: "web_grounding",
    description: "Live web search across reddit.com developer communities via Google Search grounding"
  },
  {
    id: "telegram",
    name: "Telegram",
    mode: "web_grounding",
    description: "Live web search across public t.me channels via Google Search grounding"
  },
  {
    id: "x",
    name: "X (Twitter)",
    mode: "web_grounding",
    description: "Live web search across x.com developer discussions via Google Search grounding"
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    mode: "web_grounding",
    description: "Live web search across linkedin.com engineering roles and profiles via Google Search grounding"
  },
  {
    id: "web",
    name: "Open Web",
    mode: "web_grounding",
    description: "Live Google Search grounding across job boards, fellowships, scholarships, and developer sites"
  }
];

class LiveDocumentStore {
  private documents: Map<string, DocumentItem> = new Map();
  private urlToId: Map<string, string> = new Map();
  private connectors: Map<PlatformType, ConnectorMeta> = new Map();
  private lastBootstrapMs = 0;

  constructor() {
    for (const def of CONNECTOR_DEFINITIONS) {
      this.connectors.set(def.id, {
        ...def,
        lastSyncIso: null,
        status: def.mode === "direct_api" ? "idle" : (hasGeminiApiKey() ? "idle" : "error"),
        error: def.mode === "web_grounding" && !hasGeminiApiKey()
          ? "GEMINI_API_KEY not configured"
          : undefined
      });
    }
  }

  public getAll(): DocumentItem[] {
    return Array.from(this.documents.values());
  }

  public getById(id: string): DocumentItem | undefined {
    return this.documents.get(id);
  }

  public markConnectorSync(id: PlatformType, ok: boolean, error?: string) {
    const existing = this.connectors.get(id);
    if (!existing) return;
    this.connectors.set(id, {
      ...existing,
      lastSyncIso: ok ? new Date().toISOString() : existing.lastSyncIso,
      status: ok ? "active" : "error",
      error: ok ? undefined : error
    });
  }

  public upsert(docs: DocumentItem[]): { inserted: number; updated: number; embedded: number } {
    let inserted = 0;
    let updated = 0;
    const refDate = getReferenceDate();

    for (const doc of docs) {
      if (!isSafeHttpUrl(doc.url)) continue;

      const canonicalId = this.urlToId.get(doc.url) ?? doc.id;
      const opp = doc.opportunity ?? extractOpportunityDetails(
        doc.title,
        doc.body,
        doc.category,
        doc.metadata,
        refDate
      );

      if (this.documents.has(canonicalId)) {
        updated++;
      } else {
        inserted++;
      }

      const normalized: DocumentItem = {
        ...doc,
        id: canonicalId,
        opportunity: opp
      };

      this.documents.set(canonicalId, normalized);
      this.urlToId.set(doc.url, canonicalId);
    }

    return { inserted, updated, embedded: inserted + updated };
  }

  public shouldBootstrap(): boolean {
    return this.documents.size === 0 || Date.now() - this.lastBootstrapMs > 10 * 60 * 1000;
  }

  public markBootstrapped() {
    this.lastBootstrapMs = Date.now();
  }

  public getStats() {
    const docs = this.getAll();
    const byPlatform: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    for (const doc of docs) {
      byPlatform[doc.platform] = (byPlatform[doc.platform] || 0) + 1;
      byCategory[doc.category] = (byCategory[doc.category] || 0) + 1;
    }

    const connectors: ConnectedSource[] = Array.from(this.connectors.values()).map((c) => ({
      id: c.id,
      name: c.name,
      documentCount: byPlatform[c.id] || 0,
      lastSync: c.lastSyncIso ? formatRelativeTime(c.lastSyncIso) : "Not synced yet",
      status: c.status,
      description: c.description,
      mode: c.mode,
      error: c.error
    }));

    return {
      documents: docs.length,
      by_platform: byPlatform,
      by_category: byCategory,
      embeddings: docs.length,
      database_path: "live:in-memory-index (BM25 + RRF + Live Connectors)",
      search_grounding_enabled: hasGeminiApiKey(),
      connectors
    };
  }
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export const documentStore = new LiveDocumentStore();

// Short-lived query result cache to keep interactive typing & filters snappy
const queryFetchCache = new Map<string, { ts: number; ids: string[]; sourcesQueried: string[]; warnings: string[] }>();
const CACHE_TTL_MS = 60 * 1000;

export function extractInterpretedChips(query: string): InterpretedChip[] {
  const chips: InterpretedChip[] = [];
  const lower = query.toLowerCase();

  const temporalIntent = parseTemporalIntent(query);
  if (temporalIntent.actionableOnly && !temporalIntent.closingSoon) {
    chips.push({
      id: "chip-temp-open",
      type: "temporal",
      label: "Status: Open",
      value: "open",
      active: true
    });
  } else if (temporalIntent.closingSoon) {
    chips.push({
      id: "chip-temp-closing",
      type: "temporal",
      label: "Status: Closing Soon",
      value: "closing_soon",
      active: true
    });
  }
  if (temporalIntent.daysRemainingRange?.min) {
    chips.push({
      id: "chip-temp-range",
      type: "temporal",
      label: `≥ ${temporalIntent.daysRemainingRange.min} days left`,
      value: `${temporalIntent.daysRemainingRange.min}_days`,
      active: true
    });
  }

  const rules: { regex: RegExp; chip: Omit<InterpretedChip, "id" | "active"> }[] = [
    { regex: /\b(ai|artificial intelligence|ml|machine learning)\b/, chip: { type: "tag", label: "AI", value: "ai" } },
    { regex: /\b(ethiopia|addis|addis ababa)\b/, chip: { type: "location", label: "Ethiopia", value: "ethiopia" } },
    { regex: /\b(africa|african|east africa)\b/, chip: { type: "location", label: "Africa", value: "africa" } },
    { regex: /\b(internship|internships|intern|fellowship)\b/, chip: { type: "category", label: "Internship", value: "internship" } },
    { regex: /\b(student|students|undergrad)\b/, chip: { type: "role", label: "Student", value: "student" } },
    { regex: /\b(engineer|engineering|developer|builders|people)\b/, chip: { type: "role", label: "Engineer", value: "engineer" } },
    { regex: /\b(remote|work from home|wfh)\b/, chip: { type: "intent", label: "Remote", value: "remote" } },
    { regex: /\b(agent|agents|agentic)\b/, chip: { type: "tag", label: "Agents", value: "agents" } },
    { regex: /\b(hackathon|hackathons|prizes|grant)\b/, chip: { type: "category", label: "Hackathon", value: "hackathon" } },
    { regex: /\b(nlp|language models|llm|llms)\b/, chip: { type: "tag", label: "NLP / LLM", value: "nlp" } },
    { regex: /\b(robotics|robot|hardware)\b/, chip: { type: "tag", label: "Robotics", value: "robotics" } },
    { regex: /\b(vision|computer vision|cv)\b/, chip: { type: "tag", label: "Computer Vision", value: "vision" } },
    { regex: /\b(voice|speech|tts|audio)\b/, chip: { type: "tag", label: "Voice AI", value: "voice" } },
    { regex: /\b(local|local-first|offline|edge)\b/, chip: { type: "intent", label: "Local-First", value: "local" } },
    { regex: /\b(project|projects|open source|repo|github)\b/, chip: { type: "category", label: "Projects", value: "project" } },
    { regex: /\b(job|jobs|hiring|career|careers)\b/, chip: { type: "category", label: "Hiring", value: "hiring" } }
  ];

  let idCounter = 1;
  for (const { regex, chip } of rules) {
    if (regex.test(lower)) {
      chips.push({
        id: `chip-${idCounter++}`,
        active: true,
        ...chip
      });
    }
  }

  return chips;
}

export function parseQuery(query: string) {
  let working = query.trim();
  const phraseRegex = /"([^"]+)"/g;
  const phrases: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = phraseRegex.exec(working)) !== null) {
    phrases.push(match[1]);
  }
  working = working.replace(phraseRegex, "");

  const filters: Record<string, string> = {};
  const excludedTerms: string[] = [];
  const freeTerms: string[] = [];

  for (const token of working.split(/\s+/)) {
    if (!token) continue;
    if (token.startsWith("-") && token.length > 1) {
      excludedTerms.push(token.slice(1).toLowerCase());
      continue;
    }
    if (token.includes(":")) {
      const idx = token.indexOf(":");
      const key = token.slice(0, idx).toLowerCase();
      const val = token.slice(idx + 1);
      if (["platform", "category", "author", "tag", "after", "before", "status"].includes(key) && val) {
        filters[key] = val;
        continue;
      }
    }
    freeTerms.push(token);
  }

  return {
    text: freeTerms.join(" ").trim(),
    phrases,
    excludedTerms,
    platform: filters["platform"],
    category: filters["category"],
    author: filters["author"],
    tag: filters["tag"],
    status: filters["status"]
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

const STOP_QUERY_TOKENS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "can", "still",
  "have", "has", "not", "but", "what", "which", "who", "how", "when", "where",
  "into", "about", "there", "their", "your", "our", "you", "they", "them",
  "will", "would", "could", "should", "apply", "least", "left"
]);

export interface SearchOptions {
  category?: CategoryType;
  platform?: string;
  statusFilter?: "all" | "open" | "closing_soon" | "this_week" | "this_month" | "remote";
  userInterests?: string[];
  personalizationEnabled?: boolean;
  includeWebGrounding?: boolean;
}

function rankDocuments(
  docs: DocumentItem[],
  rawQuery: string,
  options: SearchOptions
): SearchResult[] {
  const parsed = parseQuery(rawQuery);
  const temporalIntent = parseTemporalIntent(rawQuery);
  const refDate = getReferenceDate();

  const targetCategory = options.category && options.category !== "all"
    ? options.category
    : parsed.category;

  const targetPlatform = options.platform && options.platform !== "all"
    ? options.platform
    : parsed.platform;

  const activeStatusFilter = options.statusFilter || (parsed.status as SearchOptions["statusFilter"]) || "all";

  const filtered = docs.filter((doc) => {
    if (targetPlatform && targetPlatform !== "all") {
      if (doc.platform.toLowerCase() !== targetPlatform.toLowerCase()) return false;
    }
    if (targetCategory && targetCategory !== "all") {
      if (doc.category.toLowerCase() !== targetCategory.toLowerCase()) return false;
    }
    if (parsed.author) {
      if (!doc.author || !doc.author.toLowerCase().includes(parsed.author.toLowerCase())) {
        return false;
      }
    }
    if (parsed.tag) {
      const hasTag = doc.tags.some((t) => t.toLowerCase() === parsed.tag?.toLowerCase());
      if (!hasTag) return false;
    }

    if (activeStatusFilter !== "all") {
      const opp = doc.opportunity;
      if (activeStatusFilter === "remote") {
        const lowerBody = `${doc.title ?? ""} ${doc.body} ${doc.tags.join(" ")}`.toLowerCase();
        if (!opp?.remote && !/\b(remote|online|virtual|global)\b/.test(lowerBody)) return false;
      } else {
        if (!opp) return false;
        if (activeStatusFilter === "open") {
          if (opp.status !== "OPEN" && opp.status !== "CLOSING_SOON" && opp.status !== "ROLLING" && opp.status !== "UPCOMING") {
            return false;
          }
        } else if (activeStatusFilter === "closing_soon") {
          if (
            opp.status !== "CLOSING_SOON" &&
            !(opp.days_remaining !== null && opp.days_remaining !== undefined && opp.days_remaining <= 7 && opp.days_remaining >= 0)
          ) {
            return false;
          }
        } else if (activeStatusFilter === "this_week") {
          if (opp.days_remaining === null || opp.days_remaining === undefined || opp.days_remaining > 7 || opp.days_remaining < 0) {
            return false;
          }
        } else if (activeStatusFilter === "this_month") {
          if (opp.days_remaining === null || opp.days_remaining === undefined || opp.days_remaining > 31 || opp.days_remaining < 0) {
            return false;
          }
        }
      }
    }

    if (temporalIntent.daysRemainingRange?.min !== undefined) {
      const opp = doc.opportunity;
      if (
        opp &&
        opp.days_remaining !== null &&
        opp.days_remaining !== undefined &&
        opp.days_remaining < temporalIntent.daysRemainingRange.min
      ) {
        return false;
      }
    }

    const fullText = `${doc.title ?? ""} ${doc.body} ${doc.tags.join(" ")}`.toLowerCase();
    for (const term of parsed.excludedTerms) {
      if (fullText.includes(term)) return false;
    }
    for (const phrase of parsed.phrases) {
      if (!fullText.includes(phrase.toLowerCase())) return false;
    }
    return true;
  });

  if (filtered.length === 0) return [];

  const queryTerms = tokenize(parsed.text).filter((t) => !STOP_QUERY_TOKENS.has(t));

  // Lexical BM25-like scoring
  const lexicalScored = filtered.map((doc) => {
    let score = 0;
    const matchedTerms: string[] = [];
    const titleTokens = tokenize(doc.title ?? "");
    const bodyTokens = tokenize(doc.body);
    const tagTokens = tokenize(doc.tags.join(" "));

    for (const term of queryTerms) {
      const inTitle = titleTokens.filter((t) => t === term || t.includes(term)).length;
      const inBody = bodyTokens.filter((t) => t === term || t.includes(term)).length;
      const inTags = tagTokens.filter((t) => t === term || t.includes(term)).length;

      const termHits = inTitle * 3.5 + inTags * 3.0 + inBody * 1.0;
      if (termHits > 0) {
        matchedTerms.push(term);
        score += termHits;
      }
    }

    // Small trust bump for direct API structured items that have rich metadata
    if (doc.metadata?.source !== "google_search_grounding") {
      score += 0.2;
    }

    return { doc, score, matchedTerms };
  });

  const maxLexical = Math.max(...lexicalScored.map((i) => i.score), 1);
  const lexicalRanked = [...lexicalScored]
    .sort((a, b) => b.score - a.score)
    .map((item) => item.doc.id);

  // Semantic concept expansion scoring
  const semanticClusters: Record<string, string[]> = {
    ai: ["artificial intelligence", "ml", "machine learning", "models", "neural", "pytorch", "llm", "agents", "genai"],
    internship: ["fellowship", "intern", "student", "residency", "undergraduate", "apprenticeship"],
    opportunity: ["internship", "fellowship", "hiring", "job", "career", "grant", "prizes", "hackathon"],
    africa: ["ethiopia", "addis", "nairobi", "kenya", "kigali", "ghana", "nigeria", "pan-african", "emea"],
    agents: ["autonomous", "agentic", "workflows", "tool", "mcp", "coding agents", "llm"],
    hackathon: ["devpost", "prize", "prizes", "challenge", "competition", "submissions"],
    local: ["sqlite", "offline", "on-device", "privacy", "embedded", "ollama", "llama"]
  };

  const vectorScored = filtered.map((doc) => {
    let score = 0;
    const fullText = `${doc.title ?? ""} ${doc.body} ${doc.tags.join(" ")}`.toLowerCase();

    for (const term of queryTerms) {
      if (fullText.includes(term)) {
        score += 2.0;
      }
      for (const [key, cluster] of Object.entries(semanticClusters)) {
        if (term === key || cluster.includes(term)) {
          for (const neighbor of cluster) {
            if (fullText.includes(neighbor)) {
              score += 1.0;
            }
          }
        }
      }
    }

    // Grounded web hits were directly retrieved by Google Search for this query
    if (doc.metadata?.source === "google_search_grounding") {
      score += 2.5;
    }

    return { doc, score };
  });

  const maxVector = Math.max(...vectorScored.map((i) => i.score), 1);
  const vectorRanked = [...vectorScored]
    .sort((a, b) => b.score - a.score)
    .map((item) => item.doc.id);

  const candidates: CandidateDoc[] = filtered.map((doc) => {
    const lexItem = lexicalScored.find((i) => i.doc.id === doc.id);
    const vecItem = vectorScored.find((i) => i.doc.id === doc.id);

    return {
      id: doc.id,
      category: doc.category,
      title: doc.title,
      body: doc.body,
      created_at: doc.created_at,
      tags: doc.tags,
      opportunity: doc.opportunity,
      lexicalRank: lexicalRanked.indexOf(doc.id) + 1,
      vectorRank: vectorRanked.indexOf(doc.id) + 1,
      lexicalRaw: lexItem?.score ?? 0,
      vectorRaw: vecItem?.score ?? 0,
      matchedTerms: lexItem?.matchedTerms ?? []
    };
  });

  const userInterests = options.userInterests ?? [];
  const personalizationOn = options.personalizationEnabled !== false;

  const { ranked } = rankCandidates(
    candidates,
    maxLexical,
    maxVector,
    temporalIntent,
    userInterests,
    personalizationOn,
    refDate
  );

  const docMap = new Map<string, DocumentItem>(filtered.map((d) => [d.id, d]));

  return ranked
    .map((item): SearchResult | null => {
      const orig = docMap.get(item.id);
      if (!orig) return null;

      const snippet = orig.body.length > 240 ? `${orig.body.slice(0, 240)}...` : orig.body;

      return {
        id: orig.id,
        platform: orig.platform,
        category: orig.category,
        title: orig.title,
        snippet,
        body: orig.body,
        author: orig.author,
        author_url: orig.author_url,
        url: orig.url,
        created_at: orig.created_at,
        tags: orig.tags,
        score: item.finalScore,
        match: item.match,
        opportunity: orig.opportunity,
        metadata: orig.metadata
      };
    })
    .filter((r): r is SearchResult => r !== null);
}

/**
 * Live federated search across real developer APIs and Gemini Google Search Grounding.
 * Zero mock data.
 */
export async function searchLive(
  rawQuery: string,
  options: SearchOptions = {}
): Promise<{ results: SearchResult[]; sourcesQueried: string[]; warnings: string[] }> {
  const parsed = parseQuery(rawQuery);
  const temporalIntent = parseTemporalIntent(rawQuery);
  const cleanQuery = rawQuery.trim();
  const targetPlatform = options.platform && options.platform !== "all"
    ? options.platform.toLowerCase()
    : (parsed.platform?.toLowerCase() || "all");
  const targetCategory = options.category && options.category !== "all"
    ? options.category
    : ((parsed.category as CategoryType) || "all");

  const cacheKey = `${cleanQuery.toLowerCase()}|${targetPlatform}|${targetCategory}|${temporalIntent.actionableOnly}|${temporalIntent.recentlyPosted}`;
  const cached = queryFetchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    const cachedDocs = cached.ids
      .map((id) => documentStore.getById(id))
      .filter((d): d is DocumentItem => Boolean(d));
    return {
      results: rankDocuments(cachedDocs, cleanQuery, options),
      sourcesQueried: cached.sourcesQueried,
      warnings: cached.warnings
    };
  }

  const tasks: { name: PlatformType; label: string; run: () => Promise<DocumentItem[]> }[] = [];
  const lower = cleanQuery.toLowerCase();
  const wantsHackathon = /\b(hackathon|hackathons|competition|challenge|prize|prizes)\b/.test(lower);
  const wantsPeople = targetCategory === "person" || /\b(people|developer|developers|engineer|engineers|researcher|researchers|founder|founders)\b/.test(lower);
  const wantsProjects = targetCategory === "project" || /\b(project|projects|repo|repository|open source|library|framework|cli|tool|benchmark)\b/.test(lower);
  const wantsWebOnlySource = ["reddit", "telegram", "x", "linkedin", "web"].includes(targetPlatform);

  const effectiveQuery = parsed.text || (
    targetCategory === "project" ? "ai open source" :
    targetCategory === "person" ? "ai engineer" :
    targetCategory === "opportunity" ? "ai hackathon internship" :
    targetCategory === "discussion" ? "ai engineering" :
    "ai developer"
  );

  // Direct API connectors
  if (targetPlatform === "all" || targetPlatform === "devpost") {
    if (targetCategory === "all" || targetCategory === "opportunity" || targetPlatform === "devpost" || wantsHackathon) {
      tasks.push({
        name: "devpost",
        label: "Devpost",
        run: () => fetchDevpostHackathons(
          wantsHackathon ? effectiveQuery.replace(/hackathons?/gi, "").trim() : effectiveQuery,
          { limit: targetPlatform === "devpost" ? 12 : 6, openOnly: temporalIntent.actionableOnly || targetPlatform === "devpost" }
        )
      });
    }
  }

  if (targetPlatform === "all" || targetPlatform === "github") {
    if (targetCategory === "all" || targetCategory === "project" || targetPlatform === "github" || wantsProjects) {
      tasks.push({
        name: "github",
        label: "GitHub Repos",
        run: () => fetchGitHubRepos(effectiveQuery, targetPlatform === "github" ? 12 : 6)
      });
    }
    if (wantsPeople) {
      tasks.push({
        name: "github",
        label: "GitHub Users",
        run: () => fetchGitHubUsers(effectiveQuery, targetCategory === "person" ? 12 : 5)
      });
    }
  }

  if (targetPlatform === "all" || targetPlatform === "hn") {
    if (targetCategory !== "person") {
      tasks.push({
        name: "hn",
        label: "Hacker News",
        run: () => fetchHackerNews(effectiveQuery, {
          limit: targetPlatform === "hn" ? 15 : 8,
          latest: Boolean(temporalIntent.recentlyPosted)
        })
      });
    }
  }

  if (targetPlatform === "all" || targetPlatform === "devto") {
    if (targetCategory === "all" || targetCategory === "discussion" || targetCategory === "project" || targetPlatform === "devto") {
      tasks.push({
        name: "devto",
        label: "DEV.to",
        run: () => fetchDevToArticles(effectiveQuery, targetPlatform === "devto" ? 12 : 5)
      });
    }
  }

  if (targetPlatform === "all" || targetPlatform === "jobs") {
    if (targetCategory === "all" || targetCategory === "opportunity" || targetPlatform === "jobs") {
      tasks.push({
        name: "jobs",
        label: "Remote Jobs",
        run: () => fetchRemotiveJobs(effectiveQuery, targetPlatform === "jobs" ? 12 : 6)
      });
    }
  }

  if (targetPlatform === "all" || targetPlatform === "stackoverflow") {
    if (targetCategory === "all" || targetCategory === "discussion" || targetPlatform === "stackoverflow") {
      tasks.push({
        name: "stackoverflow",
        label: "Stack Overflow",
        run: () => fetchStackOverflow(effectiveQuery, targetPlatform === "stackoverflow" ? 12 : 5)
      });
    }
  }

  if (targetPlatform === "all" || targetPlatform === "arxiv") {
    if (targetCategory === "all" || targetCategory === "discussion" || targetCategory === "topic" || targetPlatform === "arxiv") {
      tasks.push({
        name: "arxiv",
        label: "arXiv",
        run: () => fetchArxivPapers(effectiveQuery, targetPlatform === "arxiv" ? 10 : 4)
      });
    }
  }

  if (targetPlatform === "all" || targetPlatform === "npm") {
    if (targetCategory === "all" || targetCategory === "project" || targetPlatform === "npm") {
      tasks.push({
        name: "npm",
        label: "npm",
        run: () => fetchNpmPackages(effectiveQuery, targetPlatform === "npm" ? 12 : 4)
      });
    }
  }

  // Gemini Google Search Grounding for live web + Reddit / X / LinkedIn / Telegram
  const shouldRunWebGrounding =
    options.includeWebGrounding !== false &&
    hasGeminiApiKey() &&
    (wantsWebOnlySource || (targetPlatform === "all" && cleanQuery.length > 0));

  if (shouldRunWebGrounding) {
    const webPlatform = wantsWebOnlySource ? targetPlatform : undefined;
    const groundingLabel = wantsWebOnlySource
      ? `${targetPlatform.toUpperCase()} (Google Search)`
      : "Web Search Grounding";
    const groundingName: PlatformType = wantsWebOnlySource
      ? (targetPlatform as PlatformType)
      : "web";

    tasks.push({
      name: groundingName,
      label: groundingLabel,
      run: () => fetchWebGroundedResults(cleanQuery || effectiveQuery, {
        platform: webPlatform,
        category: targetCategory,
        limit: wantsWebOnlySource ? 10 : 7
      })
    });
  }

  const warnings: string[] = [];
  if (wantsWebOnlySource && !hasGeminiApiKey()) {
    warnings.push(`GEMINI_API_KEY is not configured; live ${targetPlatform} web search requires Gemini Search Grounding.`);
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.run()));
  const fetchedDocs: DocumentItem[] = [];
  const sourcesQueried: string[] = [];

  settled.forEach((outcome, idx) => {
    const task = tasks[idx];
    if (outcome.status === "fulfilled") {
      sourcesQueried.push(task.label);
      documentStore.markConnectorSync(task.name, true);
      fetchedDocs.push(...outcome.value);
    } else {
      const msg = outcome.reason instanceof Error ? outcome.reason.message : "Request failed";
      documentStore.markConnectorSync(task.name, false, msg);
      warnings.push(`${task.label}: ${msg}`);
    }
  });

  // Deduplicate by URL and persist in live documentStore
  const deduped = new Map<string, DocumentItem>();
  for (const doc of fetchedDocs) {
    if (!isSafeHttpUrl(doc.url)) continue;
    if (!deduped.has(doc.url)) {
      deduped.set(doc.url, doc);
    }
  }
  const uniqueBatch = Array.from(deduped.values());
  documentStore.upsert(uniqueBatch);

  const canonicalIds = uniqueBatch
    .map((d) => documentStore.getAll().find((x) => x.url === d.url)?.id)
    .filter((id): id is string => Boolean(id));

  queryFetchCache.set(cacheKey, {
    ts: Date.now(),
    ids: canonicalIds,
    sourcesQueried,
    warnings
  });

  // Limit cache size
  if (queryFetchCache.size > 50) {
    const oldestKey = queryFetchCache.keys().next().value;
    if (oldestKey) queryFetchCache.delete(oldestKey);
  }

  const results = rankDocuments(uniqueBatch, cleanQuery, options);
  return { results, sourcesQueried, warnings };
}

/**
 * Sync a specific live connector on demand.
 */
export async function syncConnector(connector: string): Promise<{
  connector: string;
  stats: { inserted: number; updated: number; embedded: number };
  warnings?: string[];
}> {
  const warnings: string[] = [];
  const docs: DocumentItem[] = [];

  const runOne = async (id: PlatformType, fn: () => Promise<DocumentItem[]>) => {
    try {
      const batch = await fn();
      docs.push(...batch);
      documentStore.markConnectorSync(id, true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sync failed";
      documentStore.markConnectorSync(id, false, msg);
      warnings.push(`${id}: ${msg}`);
    }
  };

  const supported = ["all", "devpost", "github", "hn", "devto", "jobs", "stackoverflow", "arxiv", "npm", "reddit", "telegram", "x", "linkedin", "web"];
  if (!supported.includes(connector)) {
    throw new Error(`Unknown connector: ${connector}`);
  }

  const jobs: Promise<void>[] = [];
  if (connector === "all" || connector === "devpost") {
    jobs.push(runOne("devpost", () => fetchDevpostHackathons("ai", { limit: 10, openOnly: true })));
  }
  if (connector === "all" || connector === "github") {
    jobs.push(runOne("github", () => fetchGitHubRepos("ai agents", 8)));
    jobs.push(runOne("github", () => fetchGitHubUsers("ai developer", 6)));
  }
  if (connector === "all" || connector === "hn") {
    jobs.push(runOne("hn", () => fetchHackerNews("ai", { limit: 12, latest: true })));
  }
  if (connector === "all" || connector === "devto") {
    jobs.push(runOne("devto", () => fetchDevToArticles("ai", 8)));
  }
  if (connector === "all" || connector === "jobs") {
    jobs.push(runOne("jobs", () => fetchRemotiveJobs("ai engineer", 8)));
  }
  if (connector === "all" || connector === "stackoverflow") {
    jobs.push(runOne("stackoverflow", () => fetchStackOverflow("ai agents", 6)));
  }
  if (connector === "all" || connector === "arxiv") {
    jobs.push(runOne("arxiv", () => fetchArxivPapers("ai agents", 5)));
  }
  if (connector === "all" || connector === "npm") {
    jobs.push(runOne("npm", () => fetchNpmPackages("ai agents", 6)));
  }
  if (connector === "reddit" || connector === "telegram" || connector === "x" || connector === "linkedin" || connector === "web") {
    jobs.push(runOne(connector as PlatformType, () =>
      fetchWebGroundedResults("AI engineering jobs internships hackathons 2026 2027", {
        platform: connector === "web" ? undefined : connector,
        limit: 8
      })
    ));
  }

  await Promise.all(jobs);
  const stats = documentStore.upsert(docs);
  if (connector === "all") documentStore.markBootstrapped();
  return { connector, stats, warnings: warnings.length > 0 ? warnings : undefined };
}

/**
 * Ask Surf: Live web-grounded synthesis backed by Gemini + real Surf connector results.
 */
export async function askSurfLive(query: string): Promise<AskSurfResponse> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return {
      query: cleanQuery,
      hasAnswer: false,
      summary: "Please enter a question to search live sources.",
      bulletPoints: [],
      citations: [],
      synthesizedFromCount: 0
    };
  }

  // Gather live evidence from direct developer APIs first (fast & structured)
  const liveData = await searchLive(cleanQuery, {
    includeWebGrounding: false
  });
  const topDocs = liveData.results.slice(0, 6);

  if (!hasGeminiApiKey()) {
    return {
      query: cleanQuery,
      hasAnswer: false,
      summary: "GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets to enable AI synthesis.",
      bulletPoints: [],
      citations: topDocs.map((doc, idx) => ({
        sourceIndex: idx + 1,
        id: doc.id,
        title: doc.title ?? doc.url,
        platform: doc.platform,
        author: doc.author,
        url: doc.url,
        snippet: doc.snippet
      })),
      synthesizedFromCount: topDocs.length,
      error: "Missing GEMINI_API_KEY"
    };
  }

  const todayStr = getReferenceDate().toISOString().slice(0, 10);
  const evidenceContext = topDocs.length > 0
    ? topDocs
        .map((doc, idx) => {
          const oppNote = doc.opportunity?.deadline_display
            ? ` | Deadline: ${doc.opportunity.deadline_display} | Status: ${doc.opportunity.status}`
            : "";
          return `[D${idx + 1}] (${doc.platform.toUpperCase()}) ${doc.title ?? "Untitled"} — ${doc.snippet}${oppNote} | URL: ${doc.url}`;
        })
        .join("\n")
    : "No direct API hits yet — rely on live Google Search results.";

  const prompt = [
    `Today is ${todayStr}.`,
    `User question: "${cleanQuery}"`,
    ``,
    `Live developer API findings gathered right now:`,
    evidenceContext,
    ``,
    `Using BOTH the live findings above AND live Google Search for up-to-date facts, write a concise, strictly factual research brief.`,
    `Format your response strictly as:`,
    `SUMMARY: <1-2 sentence direct answer>`,
    `BULLET: <Key finding with explicit dates/status/metrics if known>`,
    `BULLET: <Key finding ...>`,
    `(3 to 5 BULLET lines maximum. Do not invent URLs, fake names, or unverified claims.)`
  ].join("\n");

  let text = "";
  let webSources: { url: string; title: string; domain: string }[] = [];
  try {
    const out = await runWithSearchGrounding(
      prompt,
      "You are Surf's live developer research synthesizer. Every statement must be grounded in either the provided live API findings or live Google Search results. Be crisp, factual, and honest about deadlines and uncertainty."
    );
    text = out.text;
    webSources = out.sources;
  } catch (err) {
    const message = err instanceof Error ? err.message : "AI synthesis unavailable";
    return {
      query: cleanQuery,
      hasAnswer: false,
      summary: `AI synthesis unavailable (${message}). Showing ${topDocs.length} live source results retrieved directly below.`,
      bulletPoints: [],
      citations: topDocs.map((doc, idx) => ({
        sourceIndex: idx + 1,
        id: doc.id,
        title: doc.title ?? `${doc.platform.toUpperCase()} result`,
        platform: doc.platform,
        author: doc.author,
        url: doc.url,
        snippet: doc.snippet
      })),
      synthesizedFromCount: topDocs.length,
      error: message
    };
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let summary = "";
  const bulletPoints: string[] = [];

  for (const line of lines) {
    if (/^SUMMARY:/i.test(line)) {
      summary = line.replace(/^SUMMARY:\s*/i, "").trim();
    } else if (/^BULLET:/i.test(line) || /^[-*•]\s+/.test(line)) {
      bulletPoints.push(line.replace(/^(BULLET:\s*|[-*•]\s+)/i, "").trim());
    } else if (!summary) {
      summary = line;
    } else if (bulletPoints.length < 6) {
      bulletPoints.push(line);
    }
  }

  // Merge real citations (deduped by URL)
  const seenUrls = new Set<string>();
  const citations: AskSurfCitation[] = [];

  for (const doc of topDocs) {
    if (seenUrls.has(doc.url) || !isSafeHttpUrl(doc.url)) continue;
    seenUrls.add(doc.url);
    citations.push({
      sourceIndex: citations.length + 1,
      id: doc.id,
      title: doc.title ?? `${doc.platform.toUpperCase()} result`,
      platform: doc.platform,
      author: doc.author,
      url: doc.url,
      snippet: doc.snippet
    });
  }

  for (const src of webSources) {
    if (seenUrls.has(src.url) || !isSafeHttpUrl(src.url) || citations.length >= 10) continue;
    seenUrls.add(src.url);
    const plat = detectPlatformFromUrl(src.url);
    citations.push({
      sourceIndex: citations.length + 1,
      id: `web:${plat}:${citations.length}`,
      title: src.title || src.domain,
      platform: plat,
      author: src.domain,
      url: src.url,
      snippet: `Live web source from ${src.domain}`
    });
  }

  return {
    query: cleanQuery,
    hasAnswer: Boolean(summary || bulletPoints.length > 0),
    summary: summary || "No live sources matched this query.",
    bulletPoints,
    citations,
    synthesizedFromCount: topDocs.length + webSources.length,
    groundedWebCount: webSources.length
  };
}

/**
 * Live Opportunity Radar: Fetches real open Devpost hackathons, live Remotive remote jobs,
 * and live HN/GitHub signals tailored to user interests.
 */
export async function generateOpportunityRadarLive(
  userInterests: string[] = ["ai", "python", "remote"]
): Promise<RadarResponse> {
  const seenInterest = new Set<string>();
  const interestsLower: string[] = [];
  for (const raw of userInterests) {
    const clean = raw.trim().toLowerCase();
    if (clean && !seenInterest.has(clean)) {
      seenInterest.add(clean);
      interestsLower.push(clean);
    }
  }

  const effectiveInterests = interestsLower.length > 0 ? interestsLower : ["ai", "python", "remote"];
  const devpostQuery =
    effectiveInterests.find((i) => !["remote", "hackathons", "hackathon", "jobs"].includes(i)) || "ai";
  // Remotive's search parameter does naive substring matching, so short terms like "ai" return unrelated jobs ("sales", "rails").
  const jobsQuery =
    effectiveInterests.find(
      (i) =>
        i.length >= 4 &&
        !["remote", "hackathons", "hackathon", "africa", "ethiopia", "jobs", "local ai"].includes(i)
    ) ||
    (effectiveInterests.includes("ai") ? "machine learning" : "developer");
  const hnQuery = `${devpostQuery} hiring`;
  const ghQuery = effectiveInterests.filter((i) => i !== "remote" && i !== "hackathons").slice(0, 2).join(" ") || "ai";

  const [devpostRes, jobsRes, hnRes, ghRes] = await Promise.allSettled([
    fetchDevpostHackathons(devpostQuery, { limit: 8, openOnly: true }),
    fetchRemotiveJobs(jobsQuery, 8),
    fetchHackerNews(hnQuery, { limit: 6, latest: true }),
    fetchGitHubRepos(ghQuery, 5)
  ]);

  const sourcesQueried: string[] = [];
  const warnings: string[] = [];
  const allDocs: DocumentItem[] = [];

  const handleSettled = (
    sourceName: PlatformType,
    label: string,
    result: PromiseSettledResult<DocumentItem[]>
  ) => {
    if (result.status === "fulfilled") {
      sourcesQueried.push(sourceName);
      documentStore.markConnectorSync(sourceName, true);
      allDocs.push(...result.value);
    } else {
      const msg = result.reason instanceof Error ? result.reason.message : "Request failed";
      documentStore.markConnectorSync(sourceName, false, msg);
      warnings.push(`${label}: ${msg}`);
    }
  };

  handleSettled("devpost", "Devpost", devpostRes);
  handleSettled("jobs", "Remotive Jobs", jobsRes);
  handleSettled("hn", "Hacker News", hnRes);
  handleSettled("github", "GitHub", ghRes);

  // Deduplicate by normalized URL
  const seenUrls = new Set<string>();
  const uniqueDocs: DocumentItem[] = [];
  for (const doc of allDocs) {
    if (!isSafeHttpUrl(doc.url)) continue;
    const normUrl = doc.url.trim().toLowerCase().replace(/\/+$/, "");
    if (seenUrls.has(normUrl)) continue;
    seenUrls.add(normUrl);
    uniqueDocs.push(doc);
  }

  documentStore.upsert(uniqueDocs);

  const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const interestMatchers = effectiveInterests.map((interest) => ({
    interest,
    regex: new RegExp(`(?:^|[^a-z0-9])${escapeRegex(interest)}(?:[^a-z0-9]|$)`, "i")
  }));

  const scoredItems = uniqueDocs
    .map((doc): RadarItem => {
      const text = `${doc.title ?? ""} ${doc.body} ${doc.tags.join(" ")} ${doc.opportunity?.location ?? ""}`;
      const matched = interestMatchers
        .filter((m) => m.regex.test(text))
        .map((m) => m.interest);

      const baseScore =
        doc.platform === "devpost"
          ? 70
          : doc.platform === "jobs"
            ? 68
            : doc.category === "opportunity"
              ? 64
              : doc.category === "project"
                ? 60
                : 56;
      const urgencyBonus = doc.opportunity?.status === "CLOSING_SOON" ? 6 : 0;
      const matchPercentage = Math.min(98, baseScore + matched.length * 7 + urgencyBonus);

      const type: RadarItem["type"] =
        doc.platform === "devpost"
          ? "new_hackathon"
          : doc.category === "project"
            ? "interesting_project"
            : doc.category === "opportunity"
              ? "high_match"
              : "emerging_discussion";

      const daysLeft = doc.opportunity?.days_remaining;
      const subtitleParts = [
        doc.platform === "jobs" ? "REMOTE JOBS" : doc.platform.toUpperCase(),
        daysLeft !== null && daysLeft !== undefined && daysLeft >= 0
          ? `${daysLeft}d left`
          : doc.opportunity?.location || "",
        typeof doc.metadata?.compensation === "string" ? doc.metadata.compensation : "",
        typeof doc.metadata?.stars === "number" ? `★ ${doc.metadata.stars.toLocaleString()}` : "",
        typeof doc.metadata?.points === "number" ? `▲ ${doc.metadata.points.toLocaleString()}` : "",
        typeof doc.metadata?.prizes === "string" ? doc.metadata.prizes : ""
      ].filter(Boolean);

      return {
        id: `radar:${doc.id}`,
        type,
        title: doc.title ?? doc.url,
        subtitle: subtitleParts.join(" · "),
        matchPercentage,
        reason:
          matched.length > 0
            ? `Matches your tracked interests: ${matched.slice(0, 4).join(", ")}.`
            : `Active live ${doc.category} discovered on ${doc.platform === "jobs" ? "Remotive Jobs" : doc.platform.toUpperCase()}.`,
        badge:
          doc.opportunity?.status === "CLOSING_SOON"
            ? "CLOSING SOON"
            : doc.platform === "devpost"
              ? "LIVE HACKATHON"
              : doc.platform === "jobs"
                ? "LIVE JOB"
                : doc.category.toUpperCase(),
        deadline: doc.opportunity?.deadline_display ?? undefined,
        prizes: typeof doc.metadata?.prizes === "string" ? doc.metadata.prizes : undefined,
        matchedInterests: matched,
        document: {
          id: doc.id,
          platform: doc.platform,
          category: doc.category,
          title: doc.title,
          snippet: doc.body.length > 220 ? `${doc.body.slice(0, 220)}...` : doc.body,
          author: doc.author,
          author_url: doc.author_url,
          url: doc.url,
          created_at: doc.created_at,
          tags: doc.tags,
          score: matchPercentage / 100,
          opportunity: doc.opportunity,
          metadata: doc.metadata
        }
      };
    })
    .sort((a, b) => b.matchPercentage - a.matchPercentage);

  // Reserve balanced representation across all live sources (up to 6 per platform, max 24 total)
  const perPlatformCount = new Map<string, number>();
  const balanced: RadarItem[] = [];
  for (const item of scoredItems) {
    const plat = item.document.platform;
    const count = perPlatformCount.get(plat) ?? 0;
    if (count < 6) {
      perPlatformCount.set(plat, count + 1);
      balanced.push(item);
    }
    if (balanced.length >= 24) break;
  }

  return {
    radar: balanced.sort((a, b) => b.matchPercentage - a.matchPercentage),
    sourcesQueried,
    warnings,
    updatedAt: new Date().toISOString()
  };
}

/**
 * Live Surf Digest: Pulls today's real open hackathons, latest HN discussions, trending GitHub repos & users.
 */
export async function generateSurfDigestLive(): Promise<DigestReport> {
  const refDate = getReferenceDate();
  const formattedDate = refDate.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });

  const [devpostRes, hnRes, ghReposRes, ghUsersRes] = await Promise.allSettled([
    fetchDevpostHackathons("ai", { limit: 4, openOnly: true }),
    fetchHackerNews("ai", { limit: 6, latest: true }),
    fetchGitHubRepos("ai agents", 4),
    fetchGitHubUsers("ai developer", 4)
  ]);

  const toSearchResult = (doc: DocumentItem): SearchResult => ({
    id: doc.id,
    platform: doc.platform,
    category: doc.category,
    title: doc.title,
    snippet: doc.body.length > 200 ? `${doc.body.slice(0, 200)}...` : doc.body,
    author: doc.author,
    author_url: doc.author_url,
    url: doc.url,
    created_at: doc.created_at,
    tags: doc.tags,
    score: 0.9,
    opportunity: doc.opportunity,
    metadata: doc.metadata
  });

  const oppDocs = devpostRes.status === "fulfilled" ? devpostRes.value : [];
  const discDocs = hnRes.status === "fulfilled" ? hnRes.value : [];
  const projDocs = ghReposRes.status === "fulfilled" ? ghReposRes.value : [];
  const pplDocs = ghUsersRes.status === "fulfilled" ? ghUsersRes.value : [];

  documentStore.upsert([...oppDocs, ...discDocs, ...projDocs, ...pplDocs]);

  const urgentDocs = oppDocs.filter((d) => d.opportunity?.status === "CLOSING_SOON");

  let summary = `Live briefing compiled on ${formattedDate} from ${oppDocs.length} active Devpost hackathons, ${discDocs.length} recent Hacker News threads, ${projDocs.length} trending GitHub repositories, and ${pplDocs.length} developer profiles.`;

  if (oppDocs.length > 0 && hasGeminiApiKey()) {
    try {
      const titles = [
        ...oppDocs.slice(0, 3).map((d) => `Hackathon: ${d.title}`),
        ...discDocs.slice(0, 3).map((d) => `HN: ${d.title}`),
        ...projDocs.slice(0, 2).map((d) => `Repo: ${d.title}`)
      ].join("; ");
      const { text } = await runWithSearchGrounding(
        `Write a crisp 2-sentence executive summary for a developer news digest based strictly on these live items: ${titles}. Do not invent any facts or dates.`,
        "You are a concise technical editor. Stick strictly to the listed items."
      );
      if (text) summary = text.replace(/\n+/g, " ").trim();
    } catch {
      // Keep factual summary count string
    }
  }

  return {
    date: formattedDate,
    summary,
    opportunities: oppDocs.map(toSearchResult),
    discussions: discDocs.slice(0, 4).map(toSearchResult),
    projects: projDocs.map(toSearchResult),
    people: pplDocs.map(toSearchResult),
    missed: (urgentDocs.length > 0 ? urgentDocs : oppDocs.slice(0, 1)).map(toSearchResult)
  };
}

/**
 * Dynamic Knowledge Graph built strictly from real indexed documents.
 */
export async function getKnowledgeGraphLive(): Promise<{ nodes: GraphNode[]; links: GraphLink[] }> {
  if (documentStore.shouldBootstrap()) {
    await syncConnector("all");
  }

  const docs = documentStore.getAll().slice(0, 40);
  const nodeMap = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  const linkSeen = new Set<string>();

  const addNode = (node: GraphNode) => {
    if (!nodeMap.has(node.id)) {
      nodeMap.set(node.id, node);
    }
  };

  const addLink = (source: string, target: string, relationship: string) => {
    const key = `${source}->${target}`;
    if (linkSeen.has(key) || source === target) return;
    linkSeen.add(key);
    links.push({ source, target, relationship });
  };

  // Count tag frequencies so we connect around the top real topics
  const tagCounts = new Map<string, number>();
  for (const doc of docs) {
    for (const rawTag of doc.tags.slice(0, 4)) {
      const clean = rawTag.trim();
      if (!clean || clean.length < 2) continue;
      tagCounts.set(clean, (tagCounts.get(clean) || 0) + 1);
    }
  }

  const topTopics = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({ name, count }));

  for (const t of topTopics) {
    addNode({
      id: `topic:${t.name.toLowerCase()}`,
      label: t.name,
      type: "topic",
      size: Math.min(30, 18 + t.count * 2)
    });
  }

  const selectedDocs = docs.slice(0, 18);
  for (const doc of selectedDocs) {
    const nodeType: GraphNode["type"] =
      doc.category === "opportunity" ? "opportunity" :
      doc.category === "project" ? "project" :
      doc.category === "person" ? "person" :
      "community";

    const shortLabel = (doc.title ?? doc.platform).slice(0, 28);
    addNode({
      id: doc.id,
      label: shortLabel,
      type: nodeType,
      platform: doc.platform,
      size: nodeType === "opportunity" ? 22 : nodeType === "project" ? 20 : 17,
      docId: doc.id,
      url: doc.url
    });

    const platformNodeId = `platform:${doc.platform}`;
    addNode({
      id: platformNodeId,
      label: doc.platform.toUpperCase(),
      type: "community",
      platform: doc.platform,
      size: 23
    });
    addLink(doc.id, platformNodeId, "indexed from");

    for (const tag of doc.tags) {
      const topicId = `topic:${tag.trim().toLowerCase()}`;
      if (nodeMap.has(topicId)) {
        addLink(doc.id, topicId, nodeType === "opportunity" ? "focuses on" : "tagged");
      }
    }
  }

  return {
    nodes: Array.from(nodeMap.values()),
    links
  };
}
