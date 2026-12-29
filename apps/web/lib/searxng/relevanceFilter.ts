import type {
  FilteredSearxngResult,
  RelevanceResult,
  SearxngRawResult
} from "./types";

/**
 * High-signal technical, builder, research, and opportunity domains.
 */
export const ALLOWLIST_DOMAINS = [
  "github.com",
  "gitlab.com",
  "huggingface.co",
  "arxiv.org",
  "stackoverflow.com",
  "stackexchange.com",
  "devpost.com",
  "dorahacks.io",
  "ethglobal.com",
  "mlh.io",
  "lablab.ai",
  "news.ycombinator.com",
  "ycombinator.com",
  "wellfound.com",
  "linkedin.com",
  "x.com",
  "t.me",
  "reddit.com",
  "pypi.org",
  "npmjs.com",
  "crates.io",
  "docs.rs",
  "pytorch.org",
  "openai.com",
  "anthropic.com",
  "deepmind.google",
  "ai.google.dev",
  "langchain.com",
  "modal.com",
  "vercel.com",
  "supabase.com",
  "cloudflare.com",
  "engineering.fb.com",
  "netflixtechblog.com",
  "eng.uber.com",
  "engineering.atspotify.com",
  "dropbox.tech",
  "stripe.com",
  "fly.io",
  "tailscale.com",
  "martinfowler.com",
  "jvns.ca",
  "brendangregg.com",
  "danluu.com",
  "simonwillison.net",
  "lilianweng.github.io",
  "postgresql.org",
  "kubernetes.io",
  "rust-lang.org",
  "go.dev",
  "developer.mozilla.org",
  "web.dev",
  "react.dev",
  "typescriptlang.org",
  "ietf.org",
  "usenix.org",
  "acm.org",
  "raft.github.io"
] as const;

/**
 * Hard blocklist for mainstream politics, general news, tabloids,
 * sports, entertainment, shopping, and low-signal SEO farms.
 */
export const BLOCKLIST_DOMAINS = [
  "cnn.com",
  "foxnews.com",
  "msnbc.com",
  "bbc.com",
  "bbc.co.uk",
  "nytimes.com",
  "washingtonpost.com",
  "politico.com",
  "thehill.com",
  "reuters.com",
  "apnews.com",
  "breitbart.com",
  "huffpost.com",
  "vox.com",
  "slate.com",
  "dailymail.co.uk",
  "nypost.com",
  "theguardian.com",
  "usatoday.com",
  "nbcnews.com",
  "cbsnews.com",
  "abcnews.go.com",
  "tmz.com",
  "people.com",
  "usmagazine.com",
  "pagesix.com",
  "buzzfeed.com",
  "espn.com",
  "bleacherreport.com",
  "cbssports.com",
  "si.com",
  "skysports.com",
  "goal.com",
  "amazon.com",
  "ebay.com",
  "walmart.com",
  "aliexpress.com",
  "temu.com",
  "pinterest.com",
  "tiktok.com",
  "instagram.com",
  "facebook.com",
  "quora.com"
] as const;

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "dclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "igshid",
  "ref",
  "ref_src",
  "ref_url",
  "source",
  "spm",
  "si",
  "feature",
  "sa",
  "ved",
  "usg",
  "rut",
  "ntb"
]);

const REQUIRED_ID_PARAMS = new Set([
  "id",
  "v",
  "p",
  "q",
  "job",
  "jobId",
  "job_id",
  "currentJobId",
  "post",
  "page"
]);

const DOMAIN_TAXONOMY: { term: string; weight: number }[] = [
  // AI & ML Engineering
  { term: "ai", weight: 0.14 },
  { term: "artificial intelligence", weight: 0.22 },
  { term: "machine learning", weight: 0.24 },
  { term: "ml", weight: 0.12 },
  { term: "mlops", weight: 0.24 },
  { term: "llm", weight: 0.24 },
  { term: "llms", weight: 0.24 },
  { term: "transformer", weight: 0.2 },
  { term: "pytorch", weight: 0.22 },
  { term: "tensorflow", weight: 0.18 },
  { term: "onnx", weight: 0.18 },
  { term: "inference", weight: 0.2 },
  { term: "throughput", weight: 0.16 },
  { term: "quantization", weight: 0.22 },
  { term: "fine-tuning", weight: 0.22 },
  { term: "lora", weight: 0.18 },
  { term: "evals", weight: 0.18 },
  { term: "kv cache", weight: 0.22 },
  { term: "rag", weight: 0.18 },
  { term: "embeddings", weight: 0.2 },
  { term: "vector database", weight: 0.26 },
  { term: "hnsw", weight: 0.22 },
  { term: "qdrant", weight: 0.2 },
  { term: "lancedb", weight: 0.2 },
  { term: "milvus", weight: 0.2 },
  { term: "neural", weight: 0.16 },
  { term: "nlp", weight: 0.2 },
  { term: "computer vision", weight: 0.2 },
  { term: "agent", weight: 0.16 },
  { term: "agents", weight: 0.16 },
  { term: "agentic", weight: 0.2 },
  { term: "local llm", weight: 0.26 },
  { term: "ollama", weight: 0.22 },
  { term: "llama.cpp", weight: 0.24 },
  { term: "vllm", weight: 0.24 },
  { term: "sglang", weight: 0.24 },
  { term: "cuda", weight: 0.2 },
  { term: "triton", weight: 0.18 },
  { term: "benchmark", weight: 0.18 },
  { term: "benchmarks", weight: 0.18 },
  // Systems & Infrastructure
  { term: "distributed systems", weight: 0.28 },
  { term: "distributed", weight: 0.16 },
  { term: "consensus", weight: 0.22 },
  { term: "raft", weight: 0.22 },
  { term: "paxos", weight: 0.22 },
  { term: "database", weight: 0.2 },
  { term: "databases", weight: 0.2 },
  { term: "storage engine", weight: 0.24 },
  { term: "lsm", weight: 0.2 },
  { term: "b-tree", weight: 0.22 },
  { term: "mvcc", weight: 0.22 },
  { term: "rocksdb", weight: 0.2 },
  { term: "clickhouse", weight: 0.2 },
  { term: "postgres", weight: 0.2 },
  { term: "postgresql", weight: 0.22 },
  { term: "sqlite", weight: 0.2 },
  { term: "kafka", weight: 0.18 },
  { term: "networking", weight: 0.18 },
  { term: "quic", weight: 0.2 },
  { term: "ebpf", weight: 0.24 },
  { term: "linux", weight: 0.18 },
  { term: "kernel", weight: 0.2 },
  { term: "operating system", weight: 0.22 },
  { term: "compiler", weight: 0.24 },
  { term: "compilers", weight: 0.24 },
  { term: "llvm", weight: 0.22 },
  { term: "concurrency", weight: 0.2 },
  { term: "observability", weight: 0.2 },
  { term: "opentelemetry", weight: 0.22 },
  { term: "prometheus", weight: 0.18 },
  { term: "profiling", weight: 0.18 },
  { term: "latency", weight: 0.16 },
  { term: "performance", weight: 0.14 },
  // Backend, Cloud & DevOps
  { term: "microservice", weight: 0.2 },
  { term: "microservices", weight: 0.2 },
  { term: "grpc", weight: 0.2 },
  { term: "graphql", weight: 0.18 },
  { term: "docker", weight: 0.18 },
  { term: "kubernetes", weight: 0.22 },
  { term: "k8s", weight: 0.2 },
  { term: "serverless", weight: 0.18 },
  { term: "ci/cd", weight: 0.18 },
  { term: "terraform", weight: 0.2 },
  { term: "sre", weight: 0.2 },
  { term: "reliability", weight: 0.14 },
  { term: "postmortem", weight: 0.24 },
  { term: "security", weight: 0.14 },
  { term: "cryptography", weight: 0.2 },
  { term: "redis", weight: 0.18 },
  { term: "valkey", weight: 0.18 },
  // Frontend, Mobile & Graphics
  { term: "react", weight: 0.18 },
  { term: "typescript", weight: 0.2 },
  { term: "nextjs", weight: 0.18 },
  { term: "next.js", weight: 0.18 },
  { term: "webgpu", weight: 0.24 },
  { term: "webgl", weight: 0.22 },
  { term: "webassembly", weight: 0.22 },
  { term: "wasm", weight: 0.2 },
  { term: "web performance", weight: 0.24 },
  { term: "flutter", weight: 0.18 },
  { term: "react native", weight: 0.2 },
  { term: "swift", weight: 0.14 },
  { term: "kotlin", weight: 0.16 },
  { term: "ui architecture", weight: 0.22 },
  // Software Engineering, Open Source & Research
  { term: "software engineer", weight: 0.24 },
  { term: "software engineering", weight: 0.26 },
  { term: "ai engineer", weight: 0.24 },
  { term: "ml engineer", weight: 0.24 },
  { term: "developer", weight: 0.14 },
  { term: "engineering", weight: 0.12 },
  { term: "architecture", weight: 0.16 },
  { term: "system design", weight: 0.22 },
  { term: "deep dive", weight: 0.18 },
  { term: "implementation", weight: 0.14 },
  { term: "algorithm", weight: 0.18 },
  { term: "rfc", weight: 0.18 },
  { term: "arxiv", weight: 0.2 },
  { term: "paper", weight: 0.12 },
  { term: "open source", weight: 0.22 },
  { term: "open-source", weight: 0.22 },
  { term: "github", weight: 0.16 },
  { term: "repository", weight: 0.14 },
  { term: "rust", weight: 0.2 },
  { term: "python", weight: 0.16 },
  { term: "golang", weight: 0.2 },
  { term: "api", weight: 0.12 },
  { term: "sdk", weight: 0.14 },
  { term: "cli", weight: 0.14 },
  { term: "crate", weight: 0.16 },
  // Hackathons & Opportunities
  { term: "hackathon", weight: 0.28 },
  { term: "buildathon", weight: 0.26 },
  { term: "internship", weight: 0.24 },
  { term: "intern", weight: 0.14 },
  { term: "fellowship", weight: 0.22 },
  { term: "residency", weight: 0.16 },
  { term: "hiring", weight: 0.18 },
  { term: "grant", weight: 0.16 },
  { term: "grants", weight: 0.16 },
  { term: "prize", weight: 0.12 },
  { term: "deadline", weight: 0.14 },
  { term: "apply", weight: 0.1 },
  { term: "remote", weight: 0.1 }
];

const NOISE_KEYWORDS = [
  "election",
  "elections",
  "senate",
  "congress",
  "parliament",
  "president",
  "presidential",
  "prime minister",
  "white house",
  "democrat",
  "republican",
  "gop",
  "campaign trail",
  "polling",
  "politician",
  "celebrity",
  "kardashian",
  "taylor swift",
  "hollywood",
  "red carpet",
  "gossip",
  "horoscope",
  "astrology",
  "nfl",
  "nba",
  "mlb",
  "premier league",
  "fifa",
  "touchdown",
  "playoffs",
  "recipe",
  "coupon code",
  "black friday deal"
];

const TECHNICAL_SUBDOMAIN_PREFIXES = [
  "engineering.",
  "eng.",
  "tech.",
  "ai.",
  "research.",
  "developers.",
  "developer.",
  "dev.",
  "labs."
];

export const DEFAULT_MIN_RELEVANCE_SCORE = 0.35;

/**
 * Strips HTML tags safely from untrusted search snippets.
 */
export function stripHtml(input: string): string {
  return input
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hostMatches(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

/**
 * Checks that a URL is a well-formed https:// URL (blocks javascript:, data:, http:, etc.).
 */
export function isSafeHttpsUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "https:" && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function decodeBingUParam(encoded: string): string | null {
  try {
    // Bing prefixes base64url payloads with "a1"
    const stripped = encoded.startsWith("a1") ? encoded.slice(2) : encoded;
    if (!stripped) return null;
    const base64 = stripped.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const decoded =
      typeof Buffer !== "undefined"
        ? Buffer.from(padded, "base64").toString("utf-8")
        : atob(padded);
    return decoded.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Unwraps common search-engine redirect wrappers so Surf always stores
 * the true destination URL instead of a proxy/tracking wrapper:
 * - Google: /url?q=... or /url?url=...
 * - Bing: /ck/a?...&u=a1<base64url>
 * - DuckDuckGo: /l/?uddg=...
 * - Yahoo: /RU=<encoded>/RK=...
 */
export function unwrapRedirectUrl(rawUrl: string): string {
  let current = rawUrl.trim();

  for (let depth = 0; depth < 3; depth++) {
    let parsed: URL;
    try {
      parsed = new URL(current);
    } catch {
      return current;
    }

    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    let target: string | null = null;

    // Google redirect wrapper
    if ((host === "google.com" || host.endsWith(".google.com")) && path === "/url") {
      target = parsed.searchParams.get("q") || parsed.searchParams.get("url");
    }
    // Bing redirect wrapper (/ck/a?...&u=a1...)
    else if ((host === "bing.com" || host.endsWith(".bing.com")) && path.startsWith("/ck/a")) {
      const u = parsed.searchParams.get("u");
      if (u) target = decodeBingUParam(u);
    }
    // DuckDuckGo redirect wrapper (/l/?uddg=...)
    else if (
      (host === "duckduckgo.com" || host.endsWith(".duckduckgo.com")) &&
      (path === "/l" || path === "/l/")
    ) {
      target = parsed.searchParams.get("uddg");
    }
    // Yahoo redirect wrapper (/RU=<encoded>/RK=...)
    else if (host.endsWith(".search.yahoo.com") || host === "r.search.yahoo.com") {
      const match = /\/RU=([^/]+)\//i.exec(parsed.pathname);
      if (match?.[1]) {
        try {
          target = decodeURIComponent(match[1]);
        } catch {
          target = null;
        }
      }
    }

    if (!target || target === current) break;
    current = target.trim();
  }

  return current;
}

/**
 * Validates and canonicalizes an external URL:
 * - Unwraps Google, Bing, DuckDuckGo, and Yahoo redirect wrappers
 * - Strictly requires a well-formed https:// URL (rejects javascript:, data:, http:, etc.)
 * - Normalizes twitter.com / mobile.twitter.com -> x.com
 * - Strips tracking query params (utm_*, fbclid, gclid, ref, etc.) while preserving required IDs
 * - Removes fragments and trailing slashes
 */
export function canonicalizeUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;

  const unwrapped = unwrapRedirectUrl(rawUrl);

  let parsed: URL;
  try {
    parsed = new URL(unwrapped);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") {
    return null;
  }

  let hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "twitter.com" ||
    hostname === "www.twitter.com" ||
    hostname === "mobile.twitter.com" ||
    hostname === "mobile.x.com" ||
    hostname === "www.x.com"
  ) {
    hostname = "x.com";
  } else if (hostname === "old.reddit.com" || hostname === "np.reddit.com") {
    hostname = "www.reddit.com";
  } else if (hostname === "m.linkedin.com") {
    hostname = "www.linkedin.com";
  }

  parsed.hostname = hostname;
  parsed.hash = "";

  // Strip tracking params while preserving meaningful IDs (?id=, ?v=, etc.)
  const keysToDelete: string[] = [];
  parsed.searchParams.forEach((_val, key) => {
    const lowerKey = key.toLowerCase();
    if (REQUIRED_ID_PARAMS.has(key) || REQUIRED_ID_PARAMS.has(lowerKey)) {
      return;
    }
    if (lowerKey.startsWith("utm_") || TRACKING_PARAMS.has(lowerKey)) {
      keysToDelete.push(key);
    }
  });
  for (const key of keysToDelete) {
    parsed.searchParams.delete(key);
  }

  // Sort query params deterministically
  parsed.searchParams.sort();

  // Remove trailing slash on non-root paths
  if (parsed.pathname.length > 1 && parsed.pathname.endsWith("/")) {
    parsed.pathname = parsed.pathname.replace(/\/+$/, "");
  }

  return parsed.toString();
}

function containsTerm(text: string, term: string): boolean {
  if (term.includes(" ") || term.includes(".") || term.includes("-")) {
    return text.includes(term);
  }
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}

export function evaluateRelevance(
  result: SearxngRawResult,
  minScore: number = DEFAULT_MIN_RELEVANCE_SCORE
): RelevanceResult {
  const canonicalUrl = canonicalizeUrl(result.url);
  if (!canonicalUrl) {
    return {
      accepted: false,
      canonicalUrl: "",
      score: 0,
      reasons: [],
      rejectedReason: "Invalid or unsupported URL scheme"
    };
  }

  const parsed = new URL(canonicalUrl);
  const hostname = parsed.hostname.toLowerCase();
  const title = stripHtml(result.title ?? "");
  const content = stripHtml(result.content ?? "");
  const combinedText = `${title} ${content} ${parsed.pathname}`.toLowerCase();

  // 1. Hard blocklist check (allow explicit technical subdomains through)
  const isBlockedDomain = BLOCKLIST_DOMAINS.some((d) => hostMatches(hostname, d));
  const isTechSubdomain = TECHNICAL_SUBDOMAIN_PREFIXES.some((prefix) =>
    hostname.startsWith(prefix)
  );
  if (isBlockedDomain && !isTechSubdomain) {
    return {
      accepted: false,
      canonicalUrl,
      score: 0,
      reasons: [],
      rejectedReason: `Blocked non-developer domain: ${hostname}`
    };
  }

  // 2. Domain allowlist bonus
  const reasons: string[] = [];
  let score = 0;

  const isAllowlisted = ALLOWLIST_DOMAINS.some((d) => hostMatches(hostname, d));
  if (isAllowlisted) {
    score += 0.24;
    reasons.push(`Trusted developer source: ${hostname}`);
  } else if (isTechSubdomain) {
    score += 0.14;
    reasons.push(`Technical subdomain: ${hostname}`);
  }

  // 3. Domain taxonomy scoring
  let taxonomyHits = 0;
  for (const { term, weight } of DOMAIN_TAXONOMY) {
    if (containsTerm(combinedText, term)) {
      score += weight;
      taxonomyHits++;
      if (taxonomyHits <= 4) {
        reasons.push(`Matched domain term: ${term}`);
      }
    }
  }

  // 4. Noise keyword penalty
  let noiseHits = 0;
  for (const noise of NOISE_KEYWORDS) {
    if (containsTerm(combinedText, noise)) {
      noiseHits++;
      score -= 0.35;
      reasons.push(`Noise penalty: ${noise}`);
    }
  }

  if (noiseHits >= 2) {
    return {
      accepted: false,
      canonicalUrl,
      score: Math.max(0, Number(score.toFixed(3))),
      reasons,
      rejectedReason: "Rejected due to off-topic/political/news keywords"
    };
  }

  const clampedScore = Math.max(0, Math.min(1, Number(score.toFixed(3))));
  if (clampedScore < minScore) {
    return {
      accepted: false,
      canonicalUrl,
      score: clampedScore,
      reasons,
      rejectedReason: `Below relevance threshold (${clampedScore} < ${minScore})`
    };
  }

  return {
    accepted: true,
    canonicalUrl,
    score: clampedScore,
    reasons
  };
}

export interface FilterBatchOptions {
  minScore?: number;
  existingCanonicalUrls?: Set<string>;
}

/**
 * Filters a batch of raw SearXNG results, canonicalizes URLs, removes noise,
 * and deduplicates both within the batch and against Surf's existing index.
 */
export function filterAndDeduplicateResults(
  results: SearxngRawResult[],
  options: FilterBatchOptions = {}
): FilteredSearxngResult[] {
  const minScore = options.minScore ?? DEFAULT_MIN_RELEVANCE_SCORE;
  const seen = new Set<string>(options.existingCanonicalUrls ?? []);
  const accepted: FilteredSearxngResult[] = [];

  for (const raw of results) {
    const evaluation = evaluateRelevance(raw, minScore);
    if (!evaluation.accepted) continue;
    if (seen.has(evaluation.canonicalUrl)) continue;

    seen.add(evaluation.canonicalUrl);
    accepted.push({
      ...raw,
      url: evaluation.canonicalUrl,
      title: raw.title ? stripHtml(raw.title) : undefined,
      content: raw.content ? stripHtml(raw.content) : undefined,
      canonicalUrl: evaluation.canonicalUrl,
      relevanceScore: evaluation.score,
      relevanceReasons: evaluation.reasons
    });
  }

  accepted.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return accepted;
}
