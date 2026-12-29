import type { DocumentCategory, OpportunityStatus, PlatformType } from "../../components/types";
import { computeLocalEmbedding } from "../embeddings";
import { extractOpportunityDetails, REFERENCE_DATE } from "../temporal";
import { stripHtml } from "./relevanceFilter";
import type {
  DeadlineStatusSlug,
  EntityType,
  FilteredSearxngResult,
  GraphSignals
} from "./types";

const KNOWN_TECH_STACK = [
  "python",
  "rust",
  "typescript",
  "javascript",
  "go",
  "golang",
  "c++",
  "cuda",
  "triton",
  "pytorch",
  "tensorflow",
  "onnx",
  "wasm",
  "webassembly",
  "webgpu",
  "webgl",
  "llm",
  "llms",
  "vllm",
  "sglang",
  "llama.cpp",
  "ollama",
  "rag",
  "embeddings",
  "qdrant",
  "lancedb",
  "milvus",
  "faiss",
  "sqlite",
  "postgres",
  "postgresql",
  "clickhouse",
  "rocksdb",
  "redis",
  "valkey",
  "kafka",
  "raft",
  "paxos",
  "ebpf",
  "linux",
  "llvm",
  "docker",
  "kubernetes",
  "opentelemetry",
  "prometheus",
  "terraform",
  "grpc",
  "graphql",
  "nextjs",
  "next.js",
  "react",
  "flutter",
  "swift",
  "kotlin",
  "fastapi",
  "langchain",
  "huggingface",
  "agents",
  "nlp",
  "computer vision",
  "voice ai"
] as const;

const KNOWN_ORGS = [
  "OpenAI",
  "Anthropic",
  "DeepMind",
  "Google",
  "Meta",
  "Hugging Face",
  "Y Combinator",
  "Devpost",
  "DoraHacks",
  "ETHGlobal",
  "MLH",
  "LabLab.ai",
  "NVIDIA",
  "Mistral",
  "Cohere",
  "Modal",
  "Vercel",
  "Supabase",
  "Cloudflare",
  "Netflix",
  "Uber",
  "Stripe",
  "Tailscale",
  "Masakhane"
] as const;

export function classifySourcePlatform(rawUrl: string): PlatformType {
  let hostname = "";
  try {
    hostname = new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return "web";
  }

  if (hostname === "reddit.com" || hostname.endsWith(".reddit.com")) {
    return "reddit";
  }
  if (
    hostname === "x.com" ||
    hostname.endsWith(".x.com") ||
    hostname === "twitter.com" ||
    hostname.endsWith(".twitter.com")
  ) {
    return "x";
  }
  if (hostname === "linkedin.com" || hostname.endsWith(".linkedin.com")) {
    return "linkedin";
  }
  if (hostname === "devpost.com" || hostname.endsWith(".devpost.com")) {
    return "devpost";
  }
  if (hostname === "github.com" || hostname.endsWith(".github.com")) {
    return "github";
  }
  if (hostname === "t.me" || hostname.endsWith(".t.me")) {
    return "telegram";
  }
  return "web";
}

export function inferEntityType(
  title: string,
  body: string,
  url: string,
  source: PlatformType
): EntityType {
  const lowerUrl = url.toLowerCase();
  const text = `${title} ${body} ${lowerUrl}`.toLowerCase();
  let pathname = "";
  let hostname = "";
  try {
    const parsed = new URL(url);
    pathname = parsed.pathname.toLowerCase();
    hostname = parsed.hostname.toLowerCase();
  } catch {
    pathname = "";
  }

  // 1. Papers / research (arXiv, USENIX, ACM)
  if (
    hostname.includes("arxiv.org") ||
    hostname.includes("usenix.org") ||
    hostname.includes("dl.acm.org") ||
    /\b(arxiv:\d{4}\.\d+|research paper|whitepaper)\b/.test(text)
  ) {
    return "paper";
  }

  // 2. Hackathons & competitions (time-bound)
  if (
    source === "devpost" ||
    /dorahacks\.io|ethglobal\.com|mlh\.io|lablab\.ai/.test(lowerUrl) ||
    /\b(hackathon|buildathon|devpost|submission deadline)\b/.test(text)
  ) {
    if (!pathname.startsWith("/software/")) {
      return "hackathon";
    }
  }

  // 3. Jobs, internships, fellowships (time-bound — strict hiring signal)
  if (
    /\/jobs\/|\/careers\/|wellfound\.com\/jobs|workatastartup\.com/.test(lowerUrl) ||
    /\b(hiring|apply now|applications? (?:open|close|closed)|we are looking for|seeking an?|open role|internship|fellowship|residency)\b/.test(text)
  ) {
    // Avoid classifying discussion threads about interviews or general engineering guides as jobs
    const looksLikeGuide = /\b(implementation|tutorial|benchmark|deep dive|vs\.?|architecture)\b/.test(
      title.toLowerCase()
    );
    if (!looksLikeGuide || /\/jobs\/|\/careers\//.test(pathname)) {
      return "job";
    }
  }

  // 4. Conferences / time-bound events
  if (/\b(conference|summit|cfp|call for papers|workshop deadline)\b/.test(text)) {
    return "event";
  }

  // 5. People / profiles
  if (
    (source === "linkedin" && pathname.startsWith("/in/")) ||
    (source === "x" && /^\/[a-z0-9_]{1,20}$/i.test(pathname)) ||
    (source === "github" && /^\/[a-z0-9-]+$/i.test(pathname) && !pathname.startsWith("/topics"))
  ) {
    return "person";
  }

  // 6. Repositories (GitHub / GitLab repos)
  if (
    source === "github" &&
    /^\/[a-z0-9_.-]+\/[a-z0-9_.-]+/i.test(pathname) &&
    !pathname.startsWith("/topics/")
  ) {
    return "repo";
  }

  // 7. Tools / SDKs / packages / crates / models
  if (
    /crates\.io|pypi\.org|npmjs\.com|docs\.rs|huggingface\.co\/models/.test(lowerUrl) ||
    /\b(cli tool|devtools|developer tool|vector database|sdk|framework release|crate)\b/.test(text)
  ) {
    return "tool";
  }

  // 8. Community discussions
  if (
    source === "reddit" ||
    source === "telegram" ||
    hostname === "news.ycombinator.com" ||
    hostname.includes("stackoverflow.com") ||
    hostname.includes("stackexchange.com") ||
    (source === "x" && pathname.includes("/status/"))
  ) {
    return "discussion";
  }

  // 9. Engineering deep dives / postmortems / RFCs / benchmarks
  if (
    /\b(deep dive|postmortem|architecture|benchmark|benchmarks|implementation|internals|rfc|design doc|vs\.?|consensus)\b/.test(
      text
    )
  ) {
    return "deep-dive";
  }

  // 10. Open-source projects
  if (pathname.startsWith("/software/") || /\b(open[- ]source|release v?\d)\b/.test(text)) {
    return "project";
  }

  return "article";
}

export function mapEntityToCategory(entityType: EntityType): DocumentCategory {
  switch (entityType) {
    case "hackathon":
    case "job":
    case "event":
      return "opportunity";
    case "repo":
      return "repo";
    case "project":
      return "project";
    case "paper":
      return "paper";
    case "tool":
      return "tool";
    case "deep-dive":
      return "deep-dive";
    case "article":
      return "article";
    case "person":
      return "person";
    case "discussion":
    default:
      return "discussion";
  }
}

export function isTimeBoundEntityType(entityType: EntityType): boolean {
  return entityType === "hackathon" || entityType === "job" || entityType === "event";
}

export function toDeadlineStatusSlug(status?: OpportunityStatus): DeadlineStatusSlug {
  switch (status) {
    case "OPEN":
      return "open";
    case "CLOSING_SOON":
      return "closing-soon";
    case "ROLLING":
      return "rolling";
    case "CLOSED":
      return "closed";
    default:
      return "unknown";
  }
}

function inferDomainPillarTags(text: string): string[] {
  const lower = text.toLowerCase();
  const pillars: string[] = [];

  if (/\b(llm|llms|vllm|sglang|rag|fine-tuning|evals|inference|quantization|mlops|pytorch|ai|machine learning|embeddings|transformer)\b/.test(lower)) {
    pillars.push("AI / ML");
  }
  if (/\b(distributed|raft|paxos|consensus|database|storage engine|lsm|b-tree|mvcc|linux|kernel|compiler|llvm|ebpf|networking|quic|observability|opentelemetry)\b/.test(lower)) {
    pillars.push("Systems");
  }
  if (/\b(kubernetes|k8s|docker|microservice|grpc|serverless|ci\/cd|terraform|sre|postmortem|cloud|aws|gcp|azure|security|redis|valkey)\b/.test(lower)) {
    pillars.push("Backend & Infra");
  }
  if (/\b(react|typescript|nextjs|next\.js|webgpu|webgl|webassembly|wasm|web performance|flutter|react native|swift|kotlin|ui architecture)\b/.test(lower)) {
    pillars.push("Frontend & Graphics");
  }

  return pillars;
}

export function extractGraphSignals(
  title: string,
  body: string,
  url: string,
  source: PlatformType
): GraphSignals {
  const handles = new Set<string>();
  const organizations = new Set<string>();
  const techStack = new Set<string>();

  const combined = `${title} ${body}`;
  const lower = combined.toLowerCase();

  const handleMatches = combined.matchAll(/@([a-zA-Z0-9_]{2,30})\b/g);
  for (const m of handleMatches) {
    handles.add(`@${m[1]}`);
  }

  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (source === "github" && segments.length >= 1) {
      const reserved = new Set(["topics", "explore", "trending", "search", "features", "orgs"]);
      if (!reserved.has(segments[0].toLowerCase())) {
        handles.add(`@${segments[0]}`);
      }
    } else if (source === "x" && segments.length >= 1) {
      const reserved = new Set(["search", "explore", "hashtag", "i", "home"]);
      if (!reserved.has(segments[0].toLowerCase())) {
        handles.add(`@${segments[0]}`);
      }
    } else if (source === "telegram" && segments.length >= 1) {
      const channel = segments[0] === "s" && segments[1] ? segments[1] : segments[0];
      if (channel && channel.length >= 2) {
        handles.add(`@${channel}`);
      }
    }
  } catch {
    // ignore invalid URL
  }

  for (const org of KNOWN_ORGS) {
    if (lower.includes(org.toLowerCase())) {
      organizations.add(org);
    }
  }

  for (const tech of KNOWN_TECH_STACK) {
    const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches =
      tech.includes(" ") || tech.includes(".") || tech.includes("+")
        ? lower.includes(tech)
        : new RegExp(`\\b${escaped}\\b`, "i").test(lower);
    if (matches) {
      techStack.add(tech === "golang" ? "go" : tech);
    }
  }

  return {
    handles: Array.from(handles).slice(0, 6),
    organizations: Array.from(organizations).slice(0, 6),
    techStack: Array.from(techStack).slice(0, 10)
  };
}

function buildTags(
  source: PlatformType,
  entityType: EntityType,
  graphSignals: GraphSignals,
  pillarTags: string[],
  deadlineStatus?: DeadlineStatusSlug
): string[] {
  const tags = new Set<string>();
  const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  tags.add(capitalize(source));

  const entityLabelMap: Record<EntityType, string> = {
    hackathon: "Hackathon",
    job: "Hiring",
    event: "Event",
    repo: "Repo",
    project: "Project",
    paper: "Paper",
    tool: "Tool",
    "deep-dive": "Deep Dive",
    article: "Article",
    person: "People",
    discussion: "Discussion"
  };
  tags.add(entityLabelMap[entityType]);

  // Only emit deadline tags for time-bound items
  if (deadlineStatus === "closing-soon") tags.add("Closing Soon");
  else if (deadlineStatus === "rolling") tags.add("Rolling");
  else if (deadlineStatus === "closed") tags.add("Closed");
  else if (deadlineStatus === "open") tags.add("Open");

  for (const pillar of pillarTags.slice(0, 2)) {
    tags.add(pillar);
  }

  for (const tech of graphSignals.techStack.slice(0, 3)) {
    tags.add(tech.length <= 3 ? tech.toUpperCase() : capitalize(tech));
  }

  return Array.from(tags);
}

function createStableId(source: PlatformType, canonicalUrl: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonicalUrl.length; i++) {
    hash ^= canonicalUrl.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `sx:${source}:${hash.toString(16).padStart(8, "0")}`;
}

export interface NormalizedSearxngDocument {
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
  embedding: Float32Array;
  metadata: Record<string, unknown>;
  opportunity: ReturnType<typeof extractOpportunityDetails>;
}

/**
 * Normalizes a filtered SearXNG result into Surf's canonical Document shape.
 * Deadline extraction runs STRICTLY on time-bound entities (hackathon, job, event).
 */
export function normalizeSearxngResult(
  filtered: FilteredSearxngResult,
  referenceDate: Date = REFERENCE_DATE
): NormalizedSearxngDocument {
  const title = stripHtml(filtered.title ?? "").trim() || null;
  const body = stripHtml(filtered.content ?? "").trim() || title || "";
  const url = filtered.canonicalUrl;

  const source = classifySourcePlatform(url);
  const entityType = inferEntityType(title ?? "", body, url, source);
  const category = mapEntityToCategory(entityType);
  const graphSignals = extractGraphSignals(title ?? "", body, url, source);
  const pillarTags = inferDomainPillarTags(`${title ?? ""} ${body}`);

  const isTimeBound = isTimeBoundEntityType(entityType);
  const opportunity = isTimeBound
    ? extractOpportunityDetails(
        title,
        body,
        category,
        {
          source: "searxng",
          entity_type: entityType,
          application_url: url,
          organization: graphSignals.organizations[0]
        },
        referenceDate
      )
    : undefined;

  const deadlineStatus = isTimeBound ? toDeadlineStatusSlug(opportunity?.status) : undefined;
  const tags = buildTags(source, entityType, graphSignals, pillarTags, deadlineStatus);

  const primaryHandle = graphSignals.handles[0] ?? null;
  const author = primaryHandle ? primaryHandle.replace(/^@/, "") : null;
  const author_url =
    author && source === "github"
      ? `https://github.com/${author}`
      : author && source === "x"
        ? `https://x.com/${author}`
        : null;

  const created_at =
    filtered.publishedDate && !Number.isNaN(new Date(filtered.publishedDate).getTime())
      ? new Date(filtered.publishedDate).toISOString()
      : referenceDate.toISOString();

  const embeddingText = `${title ?? ""} ${body} ${tags.join(" ")} ${graphSignals.techStack.join(" ")}`;
  const embedding = computeLocalEmbedding(embeddingText);

  return {
    id: createStableId(source, url),
    platform: source,
    category,
    title,
    body,
    author,
    author_url,
    url,
    created_at,
    tags,
    embedding,
    opportunity,
    metadata: {
      source: "searxng",
      live_discovered: true,
      canonical_url: url,
      entity_type: entityType,
      ...(deadlineStatus ? { deadline_status: deadlineStatus } : {}),
      relevance_score: filtered.relevanceScore,
      relevance_reasons: filtered.relevanceReasons,
      searxng_engine: filtered.engine ?? filtered.engines?.[0] ?? "searxng",
      graph_signals: graphSignals
    }
  };
}
