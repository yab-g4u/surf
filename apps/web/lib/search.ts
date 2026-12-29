import {
  CategoryType,
  DocumentCategory,
  InterpretedChip,
  MatchBreakdown,
  PlatformType,
  SearchResult,
  AskSurfResponse,
  RadarItem,
  DigestReport,
  GraphNode,
  GraphLink,
  OpportunityDetails
} from "@/components/types";
import {
  extractOpportunityDetails,
  parseTemporalIntent,
  REFERENCE_DATE,
  TemporalIntentInfo
} from "./temporal";
import { CandidateDoc, rankCandidates } from "./ranking";
import { computeLocalEmbedding, cosineSimilarity } from "./embeddings";
import {
  buildSearxngQuery,
  canonicalizeUrl,
  classifySourcePlatform,
  discoverAndIngest,
  ensureSearxngScheduler,
  isSafeHttpsUrl,
  runRadarIngestionBatch,
  type GraphSignals,
  type IngestionRunReport,
  type LiveDiscoveryMeta,
  type SearxngClient
} from "./searxng";

export interface DocumentItem {
  id: string;
  platform: PlatformType;
  category: DocumentCategory;
  title: string | null;
  body: string;
  author: string | null;
  author_url: string | null;
  url: string;
  created_at: string;
  tags: string[];
  metadata: Record<string, unknown>;
  opportunity?: OpportunityDetails;
  embedding?: Float32Array;
}

// No seeded mock data — Surf starts empty and populates exclusively from live discovery / indexed sources.
export const REALISTIC_DOCUMENTS: DocumentItem[] = [];

class DocumentStore {
  private documents: Map<string, DocumentItem> = new Map();
  private canonicalUrlIndex: Set<string> = new Set();

  constructor() {
    for (const doc of REALISTIC_DOCUMENTS) {
      this.indexOne(doc);
    }
  }

  public clear(): void {
    this.documents.clear();
    this.canonicalUrlIndex.clear();
  }

  private indexOne(doc: DocumentItem): void {
    const opp =
      doc.opportunity ??
      extractOpportunityDetails(
        doc.title,
        doc.body,
        doc.category,
        doc.metadata,
        REFERENCE_DATE
      );
    const embedding =
      doc.embedding ??
      computeLocalEmbedding(`${doc.title ?? ""} ${doc.body} ${doc.tags.join(" ")}`);
    const canon = canonicalizeUrl(doc.url);
    if (canon) {
      this.canonicalUrlIndex.add(canon);
    }
    this.documents.set(doc.id, { ...doc, opportunity: opp, embedding });
  }

  public getAll(): DocumentItem[] {
    return Array.from(this.documents.values());
  }

  public getById(id: string): DocumentItem | undefined {
    return this.documents.get(id);
  }

  public hasCanonicalUrl(url: string): boolean {
    const canon = canonicalizeUrl(url);
    return canon ? this.canonicalUrlIndex.has(canon) : false;
  }

  public getCanonicalUrlSet(): Set<string> {
    return new Set(this.canonicalUrlIndex);
  }

  public upsert(docs: DocumentItem[]): { inserted: number; updated: number; embedded: number } {
    let inserted = 0;
    let updated = 0;
    for (const doc of docs) {
      if (this.documents.has(doc.id)) {
        updated++;
      } else {
        inserted++;
      }
      this.indexOne(doc);
    }
    return { inserted, updated, embedded: inserted + updated };
  }

  public getStats() {
    const docs = this.getAll();
    const byPlatform: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    let liveDiscovered = 0;
    for (const doc of docs) {
      byPlatform[doc.platform] = (byPlatform[doc.platform] || 0) + 1;
      byCategory[doc.category] = (byCategory[doc.category] || 0) + 1;
      if (doc.metadata?.live_discovered) liveDiscovered++;
    }
    return {
      documents: docs.length,
      live_discovered: liveDiscovered,
      by_platform: byPlatform,
      by_category: byCategory,
      embeddings: docs.length,
      database_path: "in-memory index + live SearXNG"
    };
  }
}

export const documentStore = new DocumentStore();

export function extractInterpretedChips(query: string): InterpretedChip[] {
  const chips: InterpretedChip[] = [];
  const lower = query.toLowerCase();

  // Temporal chips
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
    { regex: /\b(ai|artificial intelligence|ml|machine learning|mlops)\b/, chip: { type: "tag", label: "AI / ML", value: "ai" } },
    { regex: /\b(llm|llms|vllm|sglang|llama\.cpp|inference|quantization|fine-tuning|lora|rag|evals)\b/, chip: { type: "tag", label: "LLM & Inference", value: "llm" } },
    { regex: /\b(distributed|consensus|raft|paxos|storage engine|lsm|mvcc|ebpf|kernel|linux|compiler|compilers|llvm)\b/, chip: { type: "tag", label: "Systems", value: "systems" } },
    { regex: /\b(database|databases|postgres|postgresql|sqlite|clickhouse|rocksdb|vector database|hnsw|qdrant|milvus|lancedb)\b/, chip: { type: "tag", label: "Databases", value: "database" } },
    { regex: /\b(kubernetes|k8s|docker|microservice|microservices|serverless|ci\/cd|terraform|sre|postmortem|observability|opentelemetry|grpc)\b/, chip: { type: "tag", label: "Backend & Infra", value: "infra" } },
    { regex: /\b(react|typescript|nextjs|next\.js|webgpu|webgl|webassembly|wasm|web performance|flutter|swift|kotlin)\b/, chip: { type: "tag", label: "Frontend & Graphics", value: "frontend" } },
    { regex: /\b(arxiv|paper|papers|rfc|deep dive|architecture|system design|benchmark|benchmarks)\b/, chip: { type: "category", label: "Research & Deep Dive", value: "deep-dive" } },
    { regex: /\b(repo|repository|open source|open-source|github|crate|sdk|cli|library|framework|tool|tools)\b/, chip: { type: "category", label: "Open Source & Tools", value: "repo" } },
    { regex: /\b(ethiopia|addis|addis ababa)\b/, chip: { type: "location", label: "Ethiopia", value: "ethiopia" } },
    { regex: /\b(africa|african|east africa)\b/, chip: { type: "location", label: "Africa", value: "africa" } },
    { regex: /\b(internship|internships|intern|fellowship)\b/, chip: { type: "category", label: "Internship", value: "internship" } },
    { regex: /\b(remote|work from home|wfh)\b/, chip: { type: "intent", label: "Remote", value: "remote" } },
    { regex: /\b(agent|agents|agentic)\b/, chip: { type: "tag", label: "Agents", value: "agents" } },
    { regex: /\b(hackathon|hackathons|buildathon|prizes|grant)\b/, chip: { type: "category", label: "Hackathon", value: "hackathon" } },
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

const SEARCH_STOP_WORDS = new Set([
  "a", "an", "and", "any", "are", "as", "at", "be", "been", "being", "but", "by",
  "can", "do", "does", "for", "from", "had", "has", "have", "how", "i", "if",
  "in", "into", "is", "it", "its", "just", "me", "more", "my", "no", "not", "of",
  "on", "or", "our", "out", "should", "so", "some", "still", "than", "that",
  "the", "their", "them", "they", "this", "to", "was", "we", "were", "what",
  "when", "where", "which", "who", "why", "will", "with", "would", "you", "your"
]);

function matchesWordToken(token: string, term: string): boolean {
  if (token === term) return true;
  // Allow morphological prefix matching only for meaningful terms >= 4 chars
  // (e.g., "intern" -> "internship", "agent" -> "agents", "hackathon" -> "hackathons").
  // Short tokens like "ai", "ml", "go" MUST match whole tokens only.
  if (term.length >= 4 && token.startsWith(term) && token.length - term.length <= 6) {
    return true;
  }
  // Handle simple pluralization for 3-char terms like "llm" -> "llms", "api" -> "apis"
  if (term.length === 3 && token === `${term}s`) {
    return true;
  }
  return false;
}

function containsWholeTerm(text: string, term: string): boolean {
  if (term.includes(" ") || term.includes(".") || term.includes("-")) {
    return text.includes(term);
  }
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function tokenizeQuery(text: string): string[] {
  const tokens = tokenize(text);
  const meaningful = tokens.filter((t) => !SEARCH_STOP_WORDS.has(t));
  // Keep original tokens only if query consisted exclusively of stop words
  return meaningful.length > 0 ? meaningful : tokens;
}

export interface SearchOptions {
  category?: CategoryType;
  platform?: string;
  statusFilter?: "all" | "open" | "closing_soon" | "this_week" | "this_month" | "remote";
  userInterests?: string[];
  personalizationEnabled?: boolean;
  debug?: boolean;
}

const MIN_VECTOR_SIMILARITY_FLOOR = 0.22;

export function searchDocuments(rawQuery: string, options: SearchOptions = {}): SearchResult[] {
  const parsed = parseQuery(rawQuery);
  const temporalIntent = parseTemporalIntent(rawQuery);
  const allDocs = documentStore.getAll();

  const targetCategory = (options.category && options.category !== "all")
    ? options.category
    : parsed.category;

  const targetPlatform = (options.platform && options.platform !== "all")
    ? options.platform.toLowerCase()
    : parsed.platform?.toLowerCase();

  const activeStatusFilter = options.statusFilter || (parsed.status as any) || "all";

  // 1. Filter documents based on syntax, category, canonical source/platform, status filter, and excluded words
  const filtered = allDocs.filter((doc) => {
    const canonUrl = canonicalizeUrl(doc.url);
    if (!canonUrl || !isSafeHttpsUrl(canonUrl)) return false;

    if (targetPlatform && targetPlatform !== "all") {
      const canonicalPlatform = classifySourcePlatform(canonUrl);
      if (
        doc.platform.toLowerCase() !== targetPlatform ||
        canonicalPlatform.toLowerCase() !== targetPlatform
      ) {
        return false;
      }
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

    // Explicit Status Filter from UI or syntax (e.g. status:open, [Open], [Closing soon])
    if (activeStatusFilter !== "all") {
      const opp = doc.opportunity;
      if (!opp) return false;

      if (activeStatusFilter === "open") {
        if (opp.status !== "OPEN" && opp.status !== "CLOSING_SOON" && opp.status !== "ROLLING") {
          return false;
        }
      } else if (activeStatusFilter === "closing_soon") {
        if (opp.status !== "CLOSING_SOON" && !(opp.days_remaining !== null && opp.days_remaining !== undefined && opp.days_remaining <= 7 && opp.days_remaining > 0)) {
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
      } else if (activeStatusFilter === "remote") {
        if (!opp.remote) return false;
      }
    }

    // If query has explicit days remaining requirement (e.g., "at least two weeks left")
    if (temporalIntent.daysRemainingRange?.min !== undefined) {
      const opp = doc.opportunity;
      if (!opp || opp.days_remaining === null || opp.days_remaining === undefined || opp.days_remaining < temporalIntent.daysRemainingRange.min) {
        return false;
      }
    }

    const fullText = `${doc.title ?? ""} ${doc.body} ${doc.tags.join(" ")}`.toLowerCase();
    for (const term of parsed.excludedTerms) {
      if (containsWholeTerm(fullText, term)) return false;
    }
    for (const phrase of parsed.phrases) {
      if (!fullText.includes(phrase.toLowerCase())) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    return [];
  }

  const queryTerms = tokenizeQuery(parsed.text);

  // 2. Lexical scoring (BM25 keyword match with whole-word / safe prefix matching)
  const lexicalMap = new Map<string, { score: number; matchedTerms: string[] }>();
  const lexicalScored = filtered.map((doc) => {
    let score = 0;
    const matchedTerms: string[] = [];
    const titleTokens = tokenize(doc.title ?? "");
    const bodyTokens = tokenize(doc.body);
    const tagTokens = tokenize(doc.tags.join(" "));

    for (const term of queryTerms) {
      const inTitle = titleTokens.filter((t) => matchesWordToken(t, term)).length;
      const inBody = bodyTokens.filter((t) => matchesWordToken(t, term)).length;
      const inTags = tagTokens.filter((t) => matchesWordToken(t, term)).length;

      const termHits = inTitle * 3.5 + inTags * 3.0 + inBody * 1.0;
      if (termHits > 0) {
        matchedTerms.push(term);
        score += termHits;
      }
    }
    lexicalMap.set(doc.id, { score, matchedTerms });
    return { doc, score, matchedTerms };
  });

  const maxLexical = Math.max(...lexicalScored.map((i) => i.score), 0);
  const lexicalRanked = new Map<string, number>();
  [...lexicalScored]
    .sort((a, b) => b.score - a.score)
    .forEach((item, idx) => lexicalRanked.set(item.doc.id, idx + 1));

  // 3. Hybrid semantic score (local 384-dim cosine similarity with noise floor + exact domain clusters)
  const semanticQueryText = queryTerms.join(" ");
  const queryEmbedding = semanticQueryText ? computeLocalEmbedding(semanticQueryText) : null;
  const vectorMap = new Map<string, { score: number; rawSim: number; clusterHits: number }>();

  const semanticClusters: Record<string, string[]> = {
    ai: ["artificial intelligence", "ml", "machine learning", "neural", "pytorch", "llm", "llms", "agents"],
    llm: ["llms", "vllm", "sglang", "llama.cpp", "ollama", "inference", "quantization", "transformer"],
    vllm: ["sglang", "inference", "throughput", "kv cache", "llm", "benchmarks"],
    sglang: ["vllm", "inference", "throughput", "kv cache", "llm", "benchmarks"],
    consensus: ["raft", "paxos", "distributed", "replication", "leader election", "state machine"],
    raft: ["paxos", "consensus", "distributed", "etcd", "replication"],
    paxos: ["raft", "consensus", "distributed", "replication"],
    database: ["databases", "postgres", "sqlite", "lsm", "b-tree", "mvcc", "storage engine", "vector database"],
    vector: ["embeddings", "hnsw", "qdrant", "lancedb", "milvus", "faiss", "ann"],
    kubernetes: ["k8s", "docker", "containers", "helm", "devops", "sre"],
    compiler: ["compilers", "llvm", "parser", "codegen", "ast", "wasm"],
    internship: ["fellowship", "intern", "student", "residency", "undergraduate"],
    internships: ["fellowship", "intern", "internship", "student", "residency"],
    hackathon: ["hackathons", "buildathon", "devpost", "dorahacks", "prizes"],
    hackathons: ["hackathon", "buildathon", "devpost", "dorahacks", "prizes"],
    opportunity: ["internship", "fellowship", "hiring", "job", "career", "grant", "prizes", "hackathon"],
    africa: ["ethiopia", "addis", "nairobi", "kenya", "kigali", "ghana", "pan-african"],
    agents: ["autonomous", "agentic", "workflows", "tool execution", "coding agents"],
    local: ["sqlite", "offline", "on-device", "privacy", "crdt", "embedded"]
  };

  const vectorScored = filtered.map((doc) => {
    let score = 0;
    let rawSim = 0;
    let clusterHits = 0;
    const fullText = `${doc.title ?? ""} ${doc.body} ${doc.tags.join(" ")}`.toLowerCase();

    if (queryEmbedding && doc.embedding) {
      rawSim = cosineSimilarity(queryEmbedding, doc.embedding);
      if (rawSim >= MIN_VECTOR_SIMILARITY_FLOOR) {
        score += rawSim * 6.0;
      }
    }

    for (const term of queryTerms) {
      if (containsWholeTerm(fullText, term)) {
        score += 2.0;
      }
      const cluster = semanticClusters[term];
      if (cluster) {
        for (const neighbor of cluster) {
          if (containsWholeTerm(fullText, neighbor)) {
            score += 1.2;
            clusterHits++;
          }
        }
      }
    }

    vectorMap.set(doc.id, { score, rawSim, clusterHits });
    return { doc, score };
  });

  const maxVector = Math.max(...vectorScored.map((i) => i.score), 0);
  const vectorRanked = new Map<string, number>();
  [...vectorScored]
    .sort((a, b) => b.score - a.score)
    .forEach((item, idx) => vectorRanked.set(item.doc.id, idx + 1));

  // 4. Build CandidateDocs with post-retrieval relevance gate
  const candidates: CandidateDoc[] = [];

  for (const doc of filtered) {
    const lexItem = lexicalMap.get(doc.id);
    const vecItem = vectorMap.get(doc.id);
    const lexRaw = lexItem?.score ?? 0;
    const vecRaw = vecItem?.score ?? 0;
    const rawSim = vecItem?.rawSim ?? 0;
    const clusterHits = vecItem?.clusterHits ?? 0;

    // Post-retrieval relevance gate: drop low-confidence / off-topic docs
    // instead of padding the UI with unrelated items.
    if (queryTerms.length > 0 && parsed.phrases.length === 0) {
      const hasLexicalMatch = lexRaw > 0;
      const hasSemanticMatch = clusterHits > 0 || rawSim >= MIN_VECTOR_SIMILARITY_FLOOR;
      if (!hasLexicalMatch && !hasSemanticMatch) {
        continue;
      }
    }

    candidates.push({
      id: doc.id,
      category: doc.category,
      title: doc.title,
      body: doc.body,
      created_at: doc.created_at,
      tags: doc.tags,
      opportunity: doc.opportunity,
      lexicalRank: lexicalRanked.get(doc.id) ?? filtered.length,
      vectorRank: vectorRanked.get(doc.id) ?? filtered.length,
      lexicalRaw: lexRaw,
      vectorRaw: vecRaw,
      matchedTerms: lexItem?.matchedTerms ?? []
    });
  }

  // 5. Multi-stage ranking: BM25 + Semantic Search -> RRF -> Temporal Relevance -> Personal Relevance -> Final Ranking
  const userInterests = options.userInterests || ["ai", "python", "remote", "africa", "hackathons", "agents"];
  const personalizationOn = options.personalizationEnabled !== false;

  const { ranked } = rankCandidates(
    candidates,
    maxLexical,
    maxVector,
    temporalIntent,
    userInterests,
    personalizationOn,
    REFERENCE_DATE
  );

  // Map back strictly by immutable parent document ID (prevents any record-to-URL mismatch)
  const docMap = new Map<string, DocumentItem>(allDocs.map((d) => [d.id, d]));
  const results: SearchResult[] = [];

  for (const item of ranked) {
    const originalDoc = docMap.get(item.id);
    if (!originalDoc) continue;

    const canonUrl = canonicalizeUrl(originalDoc.url);
    if (!canonUrl || !isSafeHttpsUrl(canonUrl)) continue;

    const snippet = originalDoc.body.length > 220
      ? `${originalDoc.body.slice(0, 220)}...`
      : originalDoc.body;

    results.push({
      id: originalDoc.id,
      platform: originalDoc.platform,
      category: originalDoc.category,
      title: originalDoc.title,
      snippet,
      body: originalDoc.body,
      author: originalDoc.author,
      author_url: originalDoc.author_url && isSafeHttpsUrl(originalDoc.author_url) ? originalDoc.author_url : null,
      url: canonUrl,
      canonical_url: canonUrl,
      created_at: originalDoc.created_at,
      tags: originalDoc.tags,
      score: item.finalScore,
      match: item.match,
      opportunity: originalDoc.opportunity,
      metadata: originalDoc.metadata
    });
  }

  return results;
}

export interface LiveSearchOptions extends SearchOptions {
  enableLiveDiscovery?: boolean;
  searxngClient?: SearxngClient;
  timeRange?: "day" | "week" | "month" | "year";
  pageno?: number;
}

export async function ingestFromSearxng(
  queries?: string[],
  client?: SearxngClient
): Promise<IngestionRunReport> {
  return runRadarIngestionBatch({
    queries,
    client,
    existingCanonicalUrls: documentStore.getCanonicalUrlSet(),
    onDocuments: (docs) => documentStore.upsert(docs)
  });
}

export interface SearchDebugTrace {
  rawQuery: string;
  expandedSearxngQuery?: string;
  intent?: string;
  timeRange?: string;
  topCandidates: {
    doc_id: string;
    source: PlatformType;
    canonical_url: string;
    bm25_score: number;
    vector_score: number;
    rrf_score: number;
    final_score: number;
  }[];
}

/**
 * Hybrid search with live SearXNG discovery augmentation, optional debug trace,
 * and graceful fallback:
 * 1. Runs local hybrid retrieval (BM25 + 384-dim embeddings + RRF) immediately.
 * 2. Concurrently queries SearXNG (when configured) to discover, filter,
 *    normalize, embed, and merge fresh external results into the RRF pipeline.
 * 3. If SearXNG is offline or unconfigured, returns local results cleanly.
 */
export async function searchWithLiveDiscovery(
  rawQuery: string,
  options: LiveSearchOptions = {}
): Promise<{
  results: SearchResult[];
  liveDiscovery: LiveDiscoveryMeta;
  debug?: SearchDebugTrace;
}> {
  const localResults = searchDocuments(rawQuery, options);
  const shouldQueryLive =
    options.enableLiveDiscovery !== false && rawQuery.trim().length > 0;
  const includeDebug = options.debug === true || process.env.SURF_DEBUG_SEARCH === "true";

  const builtParams = rawQuery.trim()
    ? buildSearxngQuery(rawQuery, {
        platform: options.platform,
        category: options.category,
        timeRange: options.timeRange,
        pageno: options.pageno
      })
    : undefined;

  const buildDebug = (finalResults: SearchResult[]): SearchDebugTrace => ({
    rawQuery,
    expandedSearxngQuery: builtParams?.q,
    intent: builtParams?.intent,
    timeRange: builtParams?.time_range,
    topCandidates: finalResults.slice(0, 8).map((r) => ({
      doc_id: r.id,
      source: r.platform,
      canonical_url: r.canonical_url ?? r.url,
      bm25_score: r.match?.keywordScore ?? 0,
      vector_score: r.match?.semanticScore ?? 0,
      rrf_score: r.match?.rrfScore ?? 0,
      final_score: Number(r.score.toFixed(4))
    }))
  });

  if (!shouldQueryLive) {
    const debug = includeDebug ? buildDebug(localResults) : undefined;
    return {
      results: localResults,
      liveDiscovery: {
        enabled: false,
        ok: false,
        fetched: 0,
        accepted: 0,
        ingested: 0,
        cached: false,
        latencyMs: 0
      },
      debug
    };
  }

  ensureSearxngScheduler(() => ingestFromSearxng());

  const discovery = await discoverAndIngest(rawQuery, {
    client: options.searxngClient,
    platform: options.platform,
    category: options.category,
    timeRange: options.timeRange,
    pageno: options.pageno,
    existingCanonicalUrls: documentStore.getCanonicalUrlSet(),
    onDocuments: (docs) => documentStore.upsert(docs)
  });

  const finalResults =
    discovery.meta.ingested > 0 ? searchDocuments(rawQuery, options) : localResults;

  const debug = includeDebug ? buildDebug(finalResults) : undefined;
  if (debug && process.env.SURF_DEBUG_SEARCH === "true") {
    console.info("[surf:search:debug]", JSON.stringify(debug));
  }

  return { results: finalResults, liveDiscovery: discovery.meta, debug };
}

/**
 * Formats retrieved documents into numbered context blocks so any synthesizer
 * cites strictly by [1], [2] indices rather than reconstructing URLs.
 */
export function buildGroundedSourceBlocks(docs: SearchResult[]): string {
  return docs
    .map((doc, idx) => {
      const title = doc.title ?? `${doc.platform.toUpperCase()} post by ${doc.author ?? "developer"}`;
      const url = doc.canonical_url ?? doc.url;
      return `[${idx + 1}] ${title} | ${doc.platform} | URL: ${url} | Snippet: ${doc.snippet}`;
    })
    .join("\n");
}

/**
 * Deterministically validates inline [n] citations against the exact retrieved
 * citation array: strips any fabricated/out-of-range index and removes any raw
 * URLs emitted inside synthesized prose.
 */
export function resolveAndValidateCitations(
  text: string,
  citations: { sourceIndex: number; url: string }[]
): string {
  const validIndices = new Set(citations.map((c) => c.sourceIndex));
  return text
    // Remove raw inline URLs so links only resolve via verified citation cards
    .replace(/https?:\/\/\S+/gi, "")
    // Strip any [n] citation index that does not exist in the retrieved source array
    .replace(/\[(\d+)\]/g, (full, numStr) => {
      const idx = Number.parseInt(numStr, 10);
      return validIndices.has(idx) ? full : "";
    })
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,;:])/g, "$1")
    .trim();
}

// Ask Surf: Strictly Grounded Synthesis with Exact 1-to-1 Citation Resolution
export function askSurfGrounded(query: string): AskSurfResponse {
  const cleanQuery = query.trim();
  const searchResults = searchDocuments(cleanQuery);

  if (!cleanQuery || searchResults.length === 0) {
    return {
      query: cleanQuery,
      hasAnswer: false,
      summary: "No indexed documents in your personal search index contain sufficient information to answer this query. Surf is strictly grounded in your indexed data to prevent hallucinations.",
      bulletPoints: [],
      citations: [],
      synthesizedFromCount: 0
    };
  }

  // Strictly pair each citation [sourceIndex] with its immutable document record
  const topDocs = searchResults
    .filter((doc) => isSafeHttpsUrl(doc.canonical_url ?? doc.url))
    .slice(0, 5);

  if (topDocs.length === 0) {
    return {
      query: cleanQuery,
      hasAnswer: false,
      summary: "No verified HTTPS sources matched this query in your index.",
      bulletPoints: [],
      citations: [],
      synthesizedFromCount: 0
    };
  }

  const citations = topDocs.map((doc, idx) => {
    const exactUrl = doc.canonical_url ?? doc.url;
    return {
      sourceIndex: idx + 1,
      id: doc.id,
      title: doc.title ?? `${doc.platform.toUpperCase()} post by ${doc.author ?? "anonymous"}`,
      platform: doc.platform,
      category: doc.category,
      author: doc.author,
      url: exactUrl,
      canonicalUrl: exactUrl,
      snippet: doc.snippet
    };
  });

  // Synthesize bullets directly from topDocs[i] so [i + 1] ALWAYS matches the exact claim & URL
  const bulletPoints = topDocs.map((doc, i) => {
    const citationIdx = i + 1;
    const title = doc.title ?? `${doc.platform.toUpperCase()} post`;
    const oppDetails: string[] = [];

    if (doc.opportunity) {
      oppDetails.push(`Status: ${doc.opportunity.status}`);
      if (doc.opportunity.deadline_display) {
        oppDetails.push(`Deadline: ${doc.opportunity.deadline_display}`);
      } else if (
        doc.opportunity.days_remaining !== null &&
        doc.opportunity.days_remaining !== undefined
      ) {
        oppDetails.push(`${doc.opportunity.days_remaining} days left`);
      }
    }

    const suffix = oppDetails.length > 0 ? ` (${oppDetails.join(" · ")})` : "";
    const rawBullet = `${title}: ${doc.snippet}${suffix} [${citationIdx}]`;
    return resolveAndValidateCitations(rawBullet, citations);
  });

  const summary = `Synthesized directly from ${topDocs.length} verified ${
    topDocs.length === 1 ? "source" : "sources"
  } in your Surf index:`;

  return {
    query: cleanQuery,
    hasAnswer: true,
    summary,
    bulletPoints,
    citations,
    synthesizedFromCount: topDocs.length
  };
}

// Opportunity Radar Generator — strictly backed by real indexed/discovered documents
export function generateOpportunityRadar(userInterests: string[] = []): RadarItem[] {
  const allDocs = documentStore.getAll();
  const normalizedInterests = userInterests.map((i) => i.trim().toLowerCase()).filter(Boolean);

  const candidates = allDocs.filter(
    (d) =>
      d.category === "opportunity" &&
      d.opportunity?.status !== "CLOSED" &&
      isSafeHttpsUrl(canonicalizeUrl(d.url))
  );

  const scored = candidates.map((doc) => {
    const haystack = `${doc.title ?? ""} ${doc.body} ${doc.tags.join(" ")}`.toLowerCase();
    const matchedInterests = normalizedInterests.filter((interest) =>
      containsWholeTerm(haystack, interest)
    );
    const baseScore =
      typeof doc.metadata?.relevance_score === "number"
        ? doc.metadata.relevance_score
        : 0.5;
    const urgencyBonus = doc.opportunity?.status === "CLOSING_SOON" ? 0.25 : 0;
    const interestBonus = Math.min(matchedInterests.length * 0.08, 0.3);
    const combined = Math.min(1, baseScore + urgencyBonus + interestBonus);
    return { doc, matchedInterests, combined };
  });

  scored.sort((a, b) => b.combined - a.combined);

  return scored.slice(0, 12).map(({ doc, matchedInterests, combined }) => {
    const canonUrl = canonicalizeUrl(doc.url) ?? doc.url;
    const statusLabel = doc.opportunity?.status ?? "UNKNOWN";
    const entityType = String(doc.metadata?.entity_type ?? "opportunity");
    const matchPct = Math.round(combined * 100);
    const reason =
      matchedInterests.length > 0
        ? `Matches your interests: ${matchedInterests.slice(0, 3).join(", ")}.`
        : "Indexed opportunity from a connected developer source.";

    return {
      id: `radar-${doc.id}`,
      type: entityType === "hackathon" ? "new_hackathon" : "high_match",
      title: doc.title ?? `${doc.platform.toUpperCase()} Opportunity`,
      subtitle: `${doc.platform.toUpperCase()} · ${statusLabel}`,
      matchPercentage: matchPct,
      reason,
      badge: `${statusLabel} · ${matchPct}% MATCH`,
      deadline: doc.opportunity?.deadline_display ?? undefined,
      document: {
        id: doc.id,
        platform: doc.platform,
        category: doc.category,
        title: doc.title,
        snippet: doc.body.length > 180 ? `${doc.body.slice(0, 180)}...` : doc.body,
        author: doc.author,
        author_url: doc.author_url,
        url: canonUrl,
        canonical_url: canonUrl,
        created_at: doc.created_at,
        tags: doc.tags,
        score: Number(combined.toFixed(3)),
        opportunity: doc.opportunity,
        metadata: doc.metadata
      }
    };
  });
}

// Surf Digest — strictly generated from real indexed/discovered documents
export function generateSurfDigest(): DigestReport {
  const allDocs = documentStore
    .getAll()
    .filter((d) => isSafeHttpsUrl(canonicalizeUrl(d.url)))
    .sort((a, b) => {
      const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
      return bTime - aTime;
    });

  const toSearchResult = (doc: DocumentItem): SearchResult => {
    const canonUrl = canonicalizeUrl(doc.url) ?? doc.url;
    return {
      id: doc.id,
      platform: doc.platform,
      category: doc.category,
      title: doc.title,
      snippet: doc.body.length > 200 ? `${doc.body.slice(0, 200)}...` : doc.body,
      author: doc.author,
      author_url: doc.author_url,
      url: canonUrl,
      canonical_url: canonUrl,
      created_at: doc.created_at,
      tags: doc.tags,
      score: typeof doc.metadata?.relevance_score === "number" ? doc.metadata.relevance_score : 1,
      opportunity: doc.opportunity,
      metadata: doc.metadata
    };
  };

  const opportunities = allDocs.filter((d) => d.category === "opportunity").slice(0, 6).map(toSearchResult);
  const discussions = allDocs
    .filter((d) => ["discussion", "article", "deep-dive", "paper"].includes(d.category))
    .slice(0, 6)
    .map(toSearchResult);
  const projects = allDocs
    .filter((d) => ["project", "repo", "tool"].includes(d.category))
    .slice(0, 6)
    .map(toSearchResult);
  const people = allDocs.filter((d) => d.category === "person").slice(0, 4).map(toSearchResult);
  const missed = allDocs
    .filter((d) => d.opportunity?.status === "CLOSING_SOON")
    .slice(0, 3)
    .map(toSearchResult);

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  });

  const summary =
    allDocs.length === 0
      ? "No documents are indexed yet. Connect SearXNG and run discovery to populate your digest with live software engineering updates."
      : `Briefing generated from ${allDocs.length} indexed ${
          allDocs.length === 1 ? "document" : "documents"
        }: ${opportunities.length} opportunities, ${discussions.length} articles/discussions, ${projects.length} repos/tools, and ${people.length} people.`;

  return {
    date: today,
    summary,
    opportunities,
    discussions,
    projects,
    people,
    missed
  };
}

// Graph Relationship Extractor — strictly built from real indexed documents & extracted signals
export function getKnowledgeGraph(): { nodes: GraphNode[]; links: GraphLink[] } {
  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];
  const nodeIds = new Set<string>();
  const allDocs = documentStore
    .getAll()
    .filter((d) => isSafeHttpsUrl(canonicalizeUrl(d.url)))
    .slice(0, 40);

  for (const doc of allDocs) {
    const canonUrl = canonicalizeUrl(doc.url) ?? doc.url;
    const signals = doc.metadata?.graph_signals as GraphSignals | undefined;
    const nodeType: GraphNode["type"] =
      doc.category === "opportunity"
        ? "opportunity"
        : doc.category === "project" || doc.category === "repo" || doc.category === "tool"
          ? "project"
          : doc.category === "person"
            ? "person"
            : "topic";

    if (!nodeIds.has(doc.id)) {
      nodeIds.add(doc.id);
      nodes.push({
        id: doc.id,
        label: (doc.title ?? canonUrl).slice(0, 36),
        type: nodeType,
        platform: doc.platform,
        size: 18,
        docId: doc.id,
        url: canonUrl
      });
    }

    const techList = signals?.techStack ?? doc.tags.slice(0, 2);
    for (const tech of techList.slice(0, 3)) {
      const normalized = tech.toLowerCase().trim();
      if (!normalized) continue;
      const topicId = `topic:${normalized.replace(/\s+/g, "_")}`;
      if (!nodeIds.has(topicId)) {
        nodeIds.add(topicId);
        nodes.push({
          id: topicId,
          label: tech,
          type: "topic",
          size: 20
        });
      }
      links.push({ source: doc.id, target: topicId, relationship: "mentions" });
    }

    const handles = signals?.handles ?? (doc.author ? [`@${doc.author}`] : []);
    for (const handle of handles.slice(0, 1)) {
      const personId = `person:${handle.toLowerCase()}`;
      if (!nodeIds.has(personId)) {
        nodeIds.add(personId);
        nodes.push({
          id: personId,
          label: handle,
          type: "person",
          platform: doc.platform,
          size: 16
        });
      }
      links.push({ source: personId, target: doc.id, relationship: "authored" });
    }
  }

  return { nodes, links };
}
