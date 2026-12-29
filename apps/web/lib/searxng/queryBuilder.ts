import { parseTemporalIntent } from "../temporal";
import type {
  QueryIntent,
  SearxngSearchParams,
  SearxngTimeRange
} from "./types";

export const HACKATHON_DOMAINS = [
  "devpost.com",
  "dorahacks.io",
  "ethglobal.com",
  "mlh.io",
  "lablab.ai"
] as const;

export const JOB_DOMAINS = [
  "linkedin.com",
  "x.com",
  "ycombinator.com",
  "wellfound.com"
] as const;

export const OPEN_SOURCE_TOOL_DOMAINS = [
  "github.com",
  "huggingface.co",
  "x.com",
  "reddit.com"
] as const;

export const DEEP_TECHNICAL_DOMAINS = [
  "github.com",
  "reddit.com/r/programming",
  "reddit.com/r/systems",
  "reddit.com/r/MachineLearning",
  "reddit.com/r/LocalLLaMA",
  "news.ycombinator.com",
  "arxiv.org",
  "stackoverflow.com",
  "x.com"
] as const;

export const NOISE_EXCLUSIONS = [
  "-politics",
  "-election",
  "-celebrity",
  "-sports",
  "-gossip"
] as const;

const HACKATHON_KEYWORDS = [
  "hackathon",
  "hackathons",
  "devpost",
  "dorahacks",
  "ethglobal",
  "mlh",
  "lablab",
  "buildathon",
  "submission deadline",
  "prize pool"
];

// Strictly hiring/role intent only — never trigger on general "software engineering" or "AI engineering" technical topics.
const JOB_KEYWORDS = [
  "internship",
  "internships",
  "intern",
  "job",
  "jobs",
  "hiring",
  "career",
  "careers",
  "role",
  "roles",
  "fellowship",
  "residency",
  "opening",
  "openings",
  "apply",
  "apply to",
  "engineer position",
  "recruiting",
  "compensation",
  "salary"
];

const OPEN_SOURCE_TOOL_KEYWORDS = [
  "open source",
  "open-source",
  "github",
  "repo",
  "repository",
  "repositories",
  "library",
  "libraries",
  "framework",
  "frameworks",
  "sdk",
  "cli",
  "crate",
  "crates",
  "package",
  "packages",
  "tool",
  "tools",
  "devtools",
  "vector database",
  "vector db",
  "plugin",
  "starter",
  "boilerplate",
  "huggingface"
];

const DEEP_TECHNICAL_KEYWORDS = [
  // AI & ML Engineering
  "llm",
  "llms",
  "vllm",
  "sglang",
  "llama.cpp",
  "ollama",
  "rag",
  "fine-tuning",
  "finetuning",
  "lora",
  "qlora",
  "evals",
  "eval",
  "inference",
  "throughput",
  "quantization",
  "kv cache",
  "flash attention",
  "speculative decoding",
  "mlops",
  "transformer",
  "embeddings",
  "embedding",
  "benchmark",
  "benchmarks",
  "pytorch",
  "cuda",
  "triton",
  "tensorrt",
  "agent",
  "agents",
  "agentic",
  // Systems & Infrastructure
  "distributed",
  "consensus",
  "raft",
  "paxos",
  "database",
  "databases",
  "storage engine",
  "lsm",
  "b-tree",
  "btree",
  "mvcc",
  "wal",
  "networking",
  "tcp",
  "quic",
  "ebpf",
  "linux",
  "kernel",
  "operating system",
  "compiler",
  "compilers",
  "llvm",
  "rust",
  "golang",
  "c++",
  "zig",
  "python",
  "tokio",
  "async",
  "concurrency",
  "lock-free",
  "memory",
  "profiling",
  "observability",
  "opentelemetry",
  "prometheus",
  "performance",
  "latency",
  "implementation",
  "algorithm",
  "algorithms",
  "data structure",
  // Backend, Cloud & DevOps
  "microservice",
  "microservices",
  "api",
  "apis",
  "grpc",
  "graphql",
  "kubernetes",
  "k8s",
  "docker",
  "serverless",
  "ci/cd",
  "terraform",
  "cloud",
  "security",
  "cryptography",
  "sre",
  "reliability",
  "postmortem",
  "incident",
  "outage",
  "caching",
  "redis",
  "valkey",
  "postgres",
  "postgresql",
  "sqlite",
  "clickhouse",
  "kafka",
  "rocksdb",
  // Frontend, Mobile & Graphics
  "react",
  "typescript",
  "nextjs",
  "next.js",
  "web performance",
  "webgpu",
  "webgl",
  "shader",
  "shaders",
  "mobile",
  "flutter",
  "react native",
  "swift",
  "kotlin",
  "ui architecture",
  "browser",
  // Architecture & Research
  "architecture",
  "system design",
  "deep dive",
  "rfc",
  "arxiv",
  "paper",
  "papers",
  "debugging",
  "design doc",
  "engineering blog"
];

const PLATFORM_SITE_MAP: Record<string, string> = {
  reddit: "reddit.com",
  x: "x.com",
  linkedin: "linkedin.com",
  devpost: "devpost.com",
  github: "github.com",
  telegram: "t.me"
};

export interface BuildQueryOptions {
  platform?: string;
  category?: string;
  timeRange?: SearxngTimeRange;
  pageno?: number;
  engines?: string[];
  categories?: string[];
  language?: string;
}

const MAX_RAW_QUERY_LENGTH = 240;

/**
 * Removes inline Surf-only operators (e.g. platform:reddit, status:open)
 * while preserving phrases and exact technical terms.
 */
function sanitizeBaseQuery(rawQuery: string): string {
  const trimmed = rawQuery.trim().slice(0, MAX_RAW_QUERY_LENGTH);
  return trimmed
    .replace(/\b(?:platform|category|status|after|before):\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesKeyword(lower: string, kw: string): boolean {
  if (
    kw.includes(" ") ||
    kw.includes(".") ||
    kw.includes("-") ||
    kw.includes("/") ||
    kw.includes("+")
  ) {
    return lower.includes(kw);
  }
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(lower);
}

/**
 * Classifies query intent across the full software engineering spectrum.
 * Never forces job or hackathon terms onto technical, systems, or tool queries.
 */
export function classifyQueryIntent(
  rawQuery: string,
  category?: string
): QueryIntent {
  const lower = rawQuery.toLowerCase();

  // 1. Hackathons & competitions take priority when explicitly requested
  if (HACKATHON_KEYWORDS.some((kw) => matchesKeyword(lower, kw))) {
    return "hackathon";
  }

  // 2. Jobs & internships ONLY when hiring/role intent is explicit
  if (
    JOB_KEYWORDS.some((kw) => matchesKeyword(lower, kw)) ||
    category === "opportunity"
  ) {
    return "job";
  }

  // 3. Open-source projects, repos, libraries & developer tools
  if (
    OPEN_SOURCE_TOOL_KEYWORDS.some((kw) => matchesKeyword(lower, kw)) ||
    category === "repo" ||
    category === "project" ||
    category === "tool"
  ) {
    return "open_source_tools";
  }

  // 4. Deep technical / engineering knowledge, AI/ML, systems, infra, frontend, research
  if (
    DEEP_TECHNICAL_KEYWORDS.some((kw) => matchesKeyword(lower, kw)) ||
    category === "article" ||
    category === "deep-dive" ||
    category === "paper" ||
    category === "discussion"
  ) {
    return "deep_technical";
  }

  // 5. General software engineering fallback
  return "general_dev";
}

function formatSiteClause(domains: readonly string[]): string {
  return `(${domains.map((d) => `site:${d}`).join(" OR ")})`;
}

function inferTimeRange(
  rawQuery: string,
  explicit?: SearxngTimeRange
): SearxngTimeRange | undefined {
  if (explicit) return explicit;
  const lower = rawQuery.toLowerCase();
  const temporal = parseTemporalIntent(rawQuery);

  if (lower.includes("today") || lower.includes("last 24")) return "day";
  if (temporal.closingSoon || lower.includes("this week") || lower.includes("last 7 days")) {
    return "week";
  }
  if (temporal.recentlyPosted || lower.includes("this month") || lower.includes("latest")) {
    return "month";
  }
  return undefined;
}

function normalizePageNo(pageno?: number): number {
  if (!pageno || !Number.isFinite(pageno) || pageno < 1) return 1;
  return Math.min(Math.floor(pageno), 10);
}

/**
 * Transforms a raw Surf user query into a domain-scoped SearXNG API request
 * covering the full spectrum of software engineering.
 */
export function buildSearxngQuery(
  rawQuery: string,
  options: BuildQueryOptions = {}
): SearxngSearchParams {
  const cleaned = sanitizeBaseQuery(rawQuery);
  const intent = classifyQueryIntent(cleaned || rawQuery, options.category);
  const time_range = inferTimeRange(rawQuery, options.timeRange);
  const pageno = normalizePageNo(options.pageno);

  const explicitPlatform = options.platform?.toLowerCase();
  const explicitSite =
    explicitPlatform && explicitPlatform !== "all" && explicitPlatform !== "web"
      ? PLATFORM_SITE_MAP[explicitPlatform]
      : undefined;

  let appliedScopes: string[] = [];
  let expansionTerms = "";
  let defaultEngines: string[] = ["github", "stackoverflow", "arxiv", "reddit", "google", "duckduckgo", "brave"];
  let defaultCategories: string[] = ["general", "it"];
  const exclusions: string[] = [...NOISE_EXCLUSIONS];

  if (explicitSite) {
    appliedScopes = [explicitSite];
    if (intent === "hackathon") {
      expansionTerms = '("hackathon" OR "buildathon")';
    } else if (intent === "job") {
      expansionTerms = '("hiring" OR "software engineer" OR "AI engineer" OR "internship")';
    }
    if (explicitPlatform === "reddit") {
      defaultEngines = ["reddit", "google", "brave", "duckduckgo"];
      defaultCategories = ["general"];
    } else if (explicitPlatform === "github") {
      defaultEngines = ["github", "google", "brave", "duckduckgo"];
      defaultCategories = ["general", "it"];
    }
  } else {
    switch (intent) {
      case "hackathon":
        appliedScopes = [...HACKATHON_DOMAINS];
        expansionTerms = '("hackathon" OR "challenge" OR "deadline")';
        defaultEngines = ["google", "bing", "duckduckgo", "brave"];
        defaultCategories = ["general"];
        break;
      case "job":
        appliedScopes = [...JOB_DOMAINS];
        expansionTerms = '("hiring" OR "software engineer" OR "AI engineer" OR "internship")';
        defaultEngines = ["google", "bing", "duckduckgo", "brave"];
        defaultCategories = ["general"];
        break;
      case "open_source_tools":
        appliedScopes = [...OPEN_SOURCE_TOOL_DOMAINS];
        defaultEngines = ["github", "google", "bing", "duckduckgo", "brave", "reddit"];
        defaultCategories = ["general", "it"];
        break;
      case "deep_technical":
        appliedScopes = [...DEEP_TECHNICAL_DOMAINS];
        defaultEngines = ["github", "reddit", "arxiv", "stackoverflow", "google", "bing", "duckduckgo", "brave"];
        defaultCategories = ["general", "it"];
        break;
      case "general_dev":
      default:
        // Never overwrite or distort the user's core technical query on general SWE fallback
        appliedScopes = [];
        defaultEngines = ["github", "stackoverflow", "arxiv", "reddit", "google", "duckduckgo", "brave"];
        defaultCategories = ["general", "it"];
        break;
    }
  }

  const parts: string[] = [];
  if (cleaned) {
    const hasBooleanOp = /\b(OR|AND)\b/.test(cleaned);
    parts.push(hasBooleanOp ? `(${cleaned})` : cleaned);
  }
  if (appliedScopes.length > 0) {
    parts.push(formatSiteClause(appliedScopes));
  }

  // Only expand narrow opportunity queries (hackathon/job) — never dilute technical/tool queries.
  const tokenCount = cleaned.split(/\s+/).filter(Boolean).length;
  const hasQuotedPhrase = cleaned.includes('"');
  const shouldExpand =
    (intent === "hackathon" || intent === "job") &&
    Boolean(expansionTerms) &&
    !hasQuotedPhrase &&
    tokenCount >= 2 &&
    !(intent === "hackathon" && /\bhackathons?\b/i.test(cleaned) && tokenCount <= 3);

  if (shouldExpand) {
    const lowerCleaned = cleaned.toLowerCase();
    const alreadyExplicit =
      intent === "job"
        ? lowerCleaned.includes('"hiring"') || /\b(software engineer|ai engineer|ml engineer)\b/.test(lowerCleaned)
        : lowerCleaned.includes('"hackathon"');
    if (!alreadyExplicit) parts.push(expansionTerms);
  }

  parts.push(exclusions.join(" "));

  return {
    q: parts.join(" ").trim(),
    categories: options.categories && options.categories.length > 0
      ? options.categories
      : defaultCategories,
    engines: options.engines && options.engines.length > 0
      ? options.engines
      : defaultEngines,
    time_range,
    pageno,
    language: options.language ?? "en",
    rawQuery: rawQuery.trim(),
    intent,
    appliedScopes,
    exclusions
  };
}
