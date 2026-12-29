import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  buildSearxngQuery,
  classifyQueryIntent,
  NOISE_EXCLUSIONS
} from "../queryBuilder";
import {
  canonicalizeUrl,
  evaluateRelevance,
  filterAndDeduplicateResults,
  isSafeHttpsUrl,
  unwrapRedirectUrl
} from "../relevanceFilter";
import {
  classifySourcePlatform,
  extractGraphSignals,
  normalizeSearxngResult
} from "../normalizer";
import { resolveSearxngBaseUrlDetailed, SearxngClient } from "../client";
import { executeSearxngWebSearch } from "../service";
import {
  askSurfGrounded,
  buildGroundedSourceBlocks,
  documentStore,
  generateOpportunityRadar,
  generateSurfDigest,
  getKnowledgeGraph,
  resolveAndValidateCitations,
  searchDocuments,
  searchWithLiveDiscovery,
  type DocumentItem
} from "../../search";
import { computeLocalEmbedding } from "../../embeddings";
import { REFERENCE_DATE } from "../../temporal";

function makeFixtureDoc(
  overrides: Omit<Partial<DocumentItem>, "embedding" | "metadata"> & {
    id: string;
    url: string;
    title: string;
    body: string;
    platform: DocumentItem["platform"];
    category: DocumentItem["category"];
    metadata?: Record<string, unknown>;
  }
): DocumentItem {
  const created = overrides.created_at ?? "2026-09-05T10:00:00Z";
  return {
    author: "builder",
    author_url: null,
    tags: [],
    metadata: {},
    ...overrides,
    created_at: created,
    embedding: computeLocalEmbedding(`${overrides.title} ${overrides.body}`)
  };
}

const TEST_FIXTURES: DocumentItem[] = [
  makeFixtureDoc({
    id: "fix-reddit-intern",
    platform: "reddit",
    title: "Remote AI Engineering Internships Open for Fall 2026",
    body: "Curated thread listing remote AI engineering internships still accepting applications in Python and PyTorch.",
    url: "https://www.reddit.com/r/MachineLearning/comments/test_ai_internships_2026",
    author: "u/ml_curator",
    category: "opportunity",
    tags: ["ai", "internship", "remote", "python"],
    opportunity: {
      is_opportunity: true,
      type: "internship",
      status: "OPEN",
      deadline: "2026-10-15T23:59:00Z",
      days_remaining: 39,
      urgency_score: 0.75,
      label: "Open"
    },
    metadata: { deadline_status: "open", entity_type: "internship" }
  }),
  makeFixtureDoc({
    id: "fix-devpost-hack",
    platform: "devpost",
    title: "Global AI Agents Hackathon 2026",
    body: "Build autonomous AI agents using Rust or Python. Submissions closing soon this week.",
    url: "https://devpost.com/hackathons/global-ai-agents-2026",
    author: "devpost",
    category: "opportunity",
    tags: ["ai", "agents", "hackathon", "rust"],
    opportunity: {
      is_opportunity: true,
      type: "hackathon",
      status: "CLOSING_SOON",
      deadline: "2026-09-10T23:59:00Z",
      days_remaining: 4,
      urgency_score: 0.96,
      label: "Closing soon"
    },
    metadata: { deadline_status: "closing-soon", entity_type: "hackathon" }
  }),
  makeFixtureDoc({
    id: "fix-github-kolo",
    platform: "github",
    title: "Kolo-TTS: Open-Source Low-Latency Speech Synthesis",
    body: "Lightweight Rust and Python TTS runtime for local AI voice agents.",
    url: "https://github.com/yared_dev/kolo-tts",
    author: "yared_dev",
    category: "project",
    tags: ["rust", "python", "tts", "ai", "agents"]
  }),
  makeFixtureDoc({
    id: "fix-github-mesh",
    platform: "github",
    title: "MeshAgent: Local LLM Agent Runtime in Rust",
    body: "Fast local LLM agent orchestration written in Rust with BM25 and vector retrieval.",
    url: "https://github.com/alex_norris/mesh-agent",
    author: "alex_norris",
    category: "project",
    tags: ["rust", "llm", "agents", "ai"]
  })
];

describe("Empty Initial Index (No Mock Data)", () => {
  beforeEach(() => {
    documentStore.clear();
  });

  it("starts completely empty with no seeded mock documents or fake graph/radar/digest entries", () => {
    assert.equal(documentStore.getAll().length, 0);
    assert.deepEqual(searchDocuments("AI internships"), []);
    const ask = askSurfGrounded("AI internships");
    assert.equal(ask.hasAnswer, false);
    assert.deepEqual(ask.citations, []);
    assert.deepEqual(generateOpportunityRadar(["AI"]), []);
    const digest = generateSurfDigest();
    assert.deepEqual(digest.opportunities, []);
    assert.deepEqual(digest.discussions, []);
    assert.deepEqual(digest.projects, []);
    assert.deepEqual(digest.people, []);
    assert.deepEqual(getKnowledgeGraph(), { nodes: [], links: [] });
  });
});

describe("SearXNG Query Builder & Source Routing", () => {
  it("scopes hackathon queries to hackathon platforms and sets week time range for closing soon", () => {
    const params = buildSearxngQuery("Hackathons closing this week");
    assert.equal(params.intent, "hackathon");
    assert.ok(params.q.includes("site:devpost.com"));
    assert.ok(params.q.includes("site:dorahacks.io"));
    assert.ok(params.q.includes("site:ethglobal.com"));
    assert.ok(params.q.includes("site:mlh.io"));
    assert.ok(params.q.includes("site:lablab.ai"));
    assert.equal(params.time_range, "week");
    for (const excl of NOISE_EXCLUSIONS) {
      assert.ok(params.q.includes(excl));
    }
  });

  it("scopes job and internship queries to LinkedIn, X, YC, and Wellfound", () => {
    const params = buildSearxngQuery("Remote AI jobs in East Africa");
    assert.equal(params.intent, "job");
    assert.ok(params.q.includes("site:linkedin.com"));
    assert.ok(params.q.includes("site:x.com"));
    assert.ok(params.q.includes("site:ycombinator.com"));
    assert.ok(params.q.includes("site:wellfound.com"));
    assert.ok(params.q.includes('"hiring"'));
    assert.ok(params.q.includes('"AI engineer"'));
    assert.ok(params.q.includes('"internship"'));
    // Ensure no duplicate site: entries or invalid https:// prefixes
    assert.ok(!params.q.includes("site:https://"));
  });

  it("routes full software engineering queries to appropriate intents without forcing job/hackathon terms", () => {
    const raft = buildSearxngQuery("distributed consensus raft vs paxos implementation");
    assert.equal(raft.intent, "deep_technical");
    assert.ok(raft.q.includes("site:github.com"));
    assert.ok(raft.q.includes("site:reddit.com/r/programming"));
    assert.ok(raft.q.includes("site:reddit.com/r/systems"));
    assert.ok(raft.q.includes("site:news.ycombinator.com"));
    assert.ok(raft.q.includes("site:arxiv.org"));
    assert.ok(raft.q.includes("site:stackoverflow.com"));
    assert.ok(!raft.q.includes('"hiring"'));
    assert.ok(!raft.q.includes('"hackathon"'));

    const vllm = buildSearxngQuery("vllm vs sglang inference throughput benchmarks");
    assert.equal(vllm.intent, "deep_technical");
    assert.ok(vllm.q.includes("site:reddit.com/r/MachineLearning"));
    assert.ok(vllm.q.includes("site:reddit.com/r/LocalLLaMA"));
    assert.ok(!vllm.q.includes('"hiring"'));

    const vecdb = buildSearxngQuery("open source rust vector database github");
    assert.equal(vecdb.intent, "open_source_tools");
    assert.ok(vecdb.q.includes("site:github.com"));
    assert.ok(vecdb.q.includes("site:huggingface.co"));
    assert.ok(!vecdb.q.includes('"hiring"'));

    const hack = buildSearxngQuery("AI engineering hackathons");
    assert.equal(hack.intent, "hackathon");
    assert.ok(hack.q.includes("site:devpost.com"));
    assert.ok(hack.q.includes("site:dorahacks.io"));
  });

  it("appends negative noise exclusions on general developer queries without distorting terms", () => {
    assert.equal(classifyQueryIntent("writing clean unit assertions"), "general_dev");
    const params = buildSearxngQuery("writing clean unit assertions", { pageno: 2 });
    assert.equal(params.intent, "general_dev");
    assert.equal(params.pageno, 2);
    assert.ok(params.q.startsWith("writing clean unit assertions"));
    assert.ok(params.q.includes("-politics"));
    assert.ok(params.q.includes("-election"));
    assert.ok(params.q.includes("-celebrity"));
    assert.ok(params.q.includes("-sports"));
    assert.ok(params.q.includes("-gossip"));
  });
});

describe("SearXNG Relevance Filter & Deduplication", () => {
  it("rejects political/general news domains and off-topic keywords", () => {
    const politics = evaluateRelevance({
      url: "https://www.cnn.com/2026/09/01/politics/senate-election-poll",
      title: "Senate Election Polling Update from White House",
      content: "Democrats and Republicans debate campaign trail polling numbers ahead of the election."
    });
    assert.equal(politics.accepted, false);

    const celebrity = evaluateRelevance({
      url: "https://example-blog.com/entertainment/gossip",
      title: "Celebrity Red Carpet Gossip & Hollywood Election Drama",
      content: "Taylor Swift, Kardashian news, and presidential election gossip."
    });
    assert.equal(celebrity.accepted, false);
  });

  it("rejects unsafe URL schemes", () => {
    assert.equal(canonicalizeUrl("javascript:alert(1)"), null);
    assert.equal(canonicalizeUrl("data:text/html,<script>alert(1)</script>"), null);
    const bad = evaluateRelevance({
      url: "javascript:alert(1)",
      title: "AI Engineer Hackathon",
      content: "Apply now"
    });
    assert.equal(bad.accepted, false);
  });

  it("canonicalizes twitter.com to x.com, strips tracking params, and deduplicates", () => {
    const normalized = canonicalizeUrl(
      "https://mobile.twitter.com/yab_g4u/status/123?utm_source=share&utm_medium=web&ref=home#top"
    );
    assert.equal(normalized, "https://x.com/yab_g4u/status/123");

    const filtered = filterAndDeduplicateResults(
      [
        {
          url: "https://twitter.com/ai_builder/status/999?utm_source=rss",
          title: "Hiring AI Engineer for local LLM agent startup",
          content: "Remote Python and Rust role building autonomous AI agents. Rolling applications."
        },
        {
          url: "https://x.com/ai_builder/status/999",
          title: "Duplicate tweet",
          content: "Hiring AI Engineer for local LLM agent startup"
        },
        {
          url: "https://www.foxnews.com/politics/election-night",
          title: "AI mentioned in election coverage",
          content: "Election news and senate race."
        }
      ],
      { existingCanonicalUrls: new Set(["https://github.com/already/indexed"]) }
    );

    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].canonicalUrl, "https://x.com/ai_builder/status/999");
  });
});

describe("SearXNG Normalizer & Deadline Status Parsing", () => {
  it("maps hostnames to Surf sources accurately", () => {
    assert.equal(classifySourcePlatform("https://www.reddit.com/r/LocalLLaMA/comments/abc"), "reddit");
    assert.equal(classifySourcePlatform("https://x.com/user/status/1"), "x");
    assert.equal(classifySourcePlatform("https://www.linkedin.com/jobs/view/123"), "linkedin");
    assert.equal(classifySourcePlatform("https://devpost.com/hackathons/ai-2026"), "devpost");
    assert.equal(classifySourcePlatform("https://github.com/org/repo"), "github");
    assert.equal(classifySourcePlatform("https://t.me/s/ethio_devs/102"), "telegram");
    assert.equal(classifySourcePlatform("https://arxiv.org/abs/2601.00001"), "web");
  });

  it("parses open, closing-soon, rolling, and closed deadline statuses", () => {
    const makeDoc = (url: string, title: string, content: string) =>
      normalizeSearxngResult(
        {
          url,
          title,
          content,
          canonicalUrl: url,
          relevanceScore: 0.9,
          relevanceReasons: ["test"]
        },
        REFERENCE_DATE
      );

    const openHack = makeDoc(
      "https://devpost.com/hackathons/open-ai-2026",
      "Open AI Builders Hackathon",
      "Build autonomous AI agents with Python and Rust. Deadline: October 15, 2026 at 11:59 PM UTC."
    );
    assert.equal(openHack.metadata.entity_type, "hackathon");
    assert.equal(openHack.metadata.deadline_status, "open");
    assert.equal(openHack.opportunity?.status, "OPEN");

    const closingSoon = makeDoc(
      "https://devpost.com/hackathons/urgent-ai-2026",
      "Urgent Edge AI Hackathon",
      "Final submissions closes in 3 days! Build local LLM inference tools."
    );
    assert.equal(closingSoon.metadata.deadline_status, "closing-soon");
    assert.equal(closingSoon.opportunity?.status, "CLOSING_SOON");

    const rollingJob = makeDoc(
      "https://www.linkedin.com/jobs/view/rolling-ai-eng",
      "AI Engineer - Rolling",
      "We are hiring an AI engineer. Applications reviewed on a rolling basis for remote Python builders."
    );
    assert.equal(rollingJob.metadata.entity_type, "job");
    assert.equal(rollingJob.metadata.deadline_status, "rolling");
    assert.equal(rollingJob.opportunity?.status, "ROLLING");

    const closedJob = makeDoc(
      "https://www.linkedin.com/jobs/view/closed-ai-intern",
      "AI Internship (Closed)",
      "Applications closed August 20, 2026. No longer accepting applications."
    );
    assert.equal(closedJob.metadata.deadline_status, "closed");
    assert.equal(closedJob.opportunity?.status, "CLOSED");

    // Evergreen engineering articles, repos, and papers must NEVER receive deadline status
    const raftDeepDive = makeDoc(
      "https://raft.github.io/raft-notes",
      "Raft vs Paxos Consensus Implementation for Software Engineers",
      "Deep dive comparing leader election, log replication, and role transitions in distributed systems."
    );
    assert.equal(raftDeepDive.opportunity, undefined);
    assert.equal(raftDeepDive.metadata.deadline_status, undefined);

    const rustRepo = makeDoc(
      "https://github.com/qdrant/qdrant",
      "Qdrant: Open Source Rust Vector Database",
      "High-performance vector similarity search engine written in Rust for software engineers."
    );
    assert.equal(rustRepo.category, "repo");
    assert.equal(rustRepo.opportunity, undefined);
    assert.equal(rustRepo.metadata.deadline_status, undefined);

    const arxivPaper = makeDoc(
      "https://arxiv.org/abs/2601.12345",
      "SGLang vs vLLM Inference Throughput Benchmarks",
      "Empirical comparison of KV cache scheduling and throughput latency on modern GPUs."
    );
    assert.equal(arxivPaper.category, "paper");
    assert.equal(arxivPaper.opportunity, undefined);
  });

  it("extracts graph signals (handles, organizations, tech stack) and 384-dim embeddings", () => {
    const signals = extractGraphSignals(
      "MeshAgent by @alex_norris",
      "Open-source Rust and Python runtime for Hugging Face LLM agents with SQLite.",
      "https://github.com/alex_norris/mesh-agent",
      "github"
    );
    assert.ok(signals.handles.includes("@alex_norris"));
    assert.ok(signals.organizations.includes("Hugging Face"));
    assert.ok(signals.techStack.includes("rust"));
    assert.ok(signals.techStack.includes("python"));
    assert.ok(signals.techStack.includes("sqlite"));

    const doc = normalizeSearxngResult(
      {
        url: "https://github.com/alex_norris/mesh-agent",
        title: "MeshAgent by @alex_norris",
        content: "Open-source Rust runtime for local LLM agents.",
        canonicalUrl: "https://github.com/alex_norris/mesh-agent",
        relevanceScore: 0.92,
        relevanceReasons: ["Trusted developer source"]
      },
      REFERENCE_DATE
    );
    assert.equal(doc.embedding.length, 384);
  });
});

describe("SearXNG Client & Graceful Fallback", () => {
  beforeEach(() => {
    documentStore.clear();
    documentStore.upsert(TEST_FIXTURES);
  });

  afterEach(() => {
    documentStore.clear();
  });

  it("falls back gracefully when SearXNG is unreachable or returns HTTP 500", async () => {
    const failingClient = new SearxngClient({
      baseUrl: "http://127.0.0.1:8080",
      fetchImpl: async () => {
        throw new Error("connect ECONNREFUSED 127.0.0.1:8080");
      }
    });

    const { results, liveDiscovery } = await searchWithLiveDiscovery(
      "AI internships I can still apply to",
      { searxngClient: failingClient }
    );
    assert.equal(liveDiscovery.enabled, true);
    assert.equal(liveDiscovery.ok, false);
    assert.ok(liveDiscovery.error?.includes("ECONNREFUSED"));
    assert.ok(liveDiscovery.statusLabel?.startsWith("SearXNG Unreachable:"));
    // Local hybrid index still returns valid results seamlessly
    assert.ok(results.length > 0);

    const html404Client = new SearxngClient({
      baseUrl: "http://127.0.0.1:8080",
      fetchImpl: async () =>
        new Response("<!DOCTYPE html><html>404</html>", {
          status: 404,
          headers: { "Content-Type": "text/html" }
        })
    });
    const health = await html404Client.healthCheck();
    assert.equal(health.status, "unreachable");
    assert.equal(health.ok, false);
    assert.equal(health.statusCode, 404);
    assert.equal(health.errorCode, "HTTP_ERROR");
    assert.ok(health.message.includes("SearXNG Unreachable"));
    assert.equal("url" in health, false);
    assert.equal("requestUrl" in health, false);
    assert.equal("requestUrl" in liveDiscovery, false);

    const emptyClient = new SearxngClient({
      baseUrl: "http://127.0.0.1:8080",
      fetchImpl: async () =>
        new Response(JSON.stringify({ results: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        })
    });
    const emptyRes = await searchWithLiveDiscovery("raft consensus", {
      searxngClient: emptyClient
    });
    assert.equal(emptyRes.liveDiscovery.ok, true);
    assert.equal(emptyRes.liveDiscovery.fetched, 0);
    assert.equal(emptyRes.liveDiscovery.statusLabel, "0 live matches");

    const serverErrorClient = new SearxngClient({
      baseUrl: "http://127.0.0.1:8080",
      fetchImpl: async () => new Response("Internal Error", { status: 500 })
    });
    const res500 = await serverErrorClient.search(buildSearxngQuery("rust llm"));
    assert.equal(res500.ok, false);
    assert.equal(res500.results.length, 0);
    assert.ok(res500.error?.includes("500"));
  });

  it("caches successful SearXNG responses within TTL and merges live hits via RRF", async () => {
    let calls = 0;
    const mockClient = new SearxngClient({
      baseUrl: "http://127.0.0.1:8080",
      cacheTtlMs: 60_000,
      fetchImpl: async () => {
        calls++;
        return new Response(
          JSON.stringify({
            results: [
              {
                url: "https://github.com/test-org/quantum-rrf-search?utm_source=searxng",
                title: "QuantumRRF: Fast Local AI Hybrid Search Engine in Rust",
                content: "Open-source Rust benchmark for BM25 + embeddings RRF search and local LLM agents.",
                engine: "github"
              },
              {
                url: "https://www.cnn.com/politics/breaking-election",
                title: "Breaking Political Election Debate",
                content: "Senate candidates debate election polls."
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
    });

    const first = await searchWithLiveDiscovery("QuantumRRF local LLM Rust", {
      searxngClient: mockClient
    });
    assert.equal(first.liveDiscovery.ok, true);
    assert.equal(first.liveDiscovery.fetched, 2);
    assert.equal(first.liveDiscovery.accepted, 1); // Politics filtered out
    assert.equal(first.liveDiscovery.ingested, 1);
    assert.equal(first.liveDiscovery.cached, false);
    assert.ok(first.results.some((r) => r.url === "https://github.com/test-org/quantum-rrf-search"));

    // Second identical query should hit the TTL cache
    const second = await searchWithLiveDiscovery("QuantumRRF local LLM Rust", {
      searxngClient: mockClient
    });
    assert.equal(calls, 1);
    assert.equal(second.liveDiscovery.cached, true);
  });
});

describe("Redirect Unwrapping, Canonical URL Integrity & Ask Surf Citations", () => {
  beforeEach(() => {
    documentStore.clear();
    documentStore.upsert(TEST_FIXTURES);
  });

  afterEach(() => {
    documentStore.clear();
  });

  it("unwraps Google, Bing, DuckDuckGo, and Yahoo redirect wrappers to exact https:// URLs", () => {
    const googleUrl =
      "https://www.google.com/url?q=https%3A%2F%2Fdevpost.com%2Fhackathons%2Fai-2026%3Futm_source%3Dgoogle%26id%3D42&sa=U&ved=2ah";
    assert.equal(
      canonicalizeUrl(googleUrl),
      "https://devpost.com/hackathons/ai-2026?id=42"
    );

    const bingTarget = "https://www.linkedin.com/jobs/view/12345?utm_medium=social&ref=bing";
    const bingEncoded = "a1" + Buffer.from(bingTarget, "utf-8").toString("base64url");
    const bingUrl = `https://www.bing.com/ck/a?!&&p=abc&u=${bingEncoded}&ntb=1`;
    assert.equal(
      canonicalizeUrl(bingUrl),
      "https://www.linkedin.com/jobs/view/12345"
    );

    const ddgUrl =
      "https://duckduckgo.com/l/?uddg=https%3A%2F%2Fmobile.twitter.com%2Fyab_g4u%2Fstatus%2F98765%3Ffbclid%3Dxyz&rut=123";
    assert.equal(
      canonicalizeUrl(ddgUrl),
      "https://x.com/yab_g4u/status/98765"
    );

    const yahooUrl =
      "https://r.search.yahoo.com/_ylt=abc/RV=2/RE=123/RO=10/RU=https%3a%2f%2fgithub.com%2fyared_dev%2fkolo-tts/RK=2";
    assert.equal(
      unwrapRedirectUrl(yahooUrl),
      "https://github.com/yared_dev/kolo-tts"
    );
    assert.equal(
      canonicalizeUrl(yahooUrl),
      "https://github.com/yared_dev/kolo-tts"
    );

    // Reject non-https URLs strictly
    assert.equal(isSafeHttpsUrl("http://example.com/page"), false);
    assert.equal(canonicalizeUrl("http://example.com/page"), null);
    assert.equal(canonicalizeUrl("javascript:alert(1)"), null);
    assert.equal(canonicalizeUrl("data:text/html,hi"), null);
  });

  it("keeps short specific queries crisp and parenthesizes OR groups with site: scopes", () => {
    const specific = buildSearxngQuery('"AI agents" Rust');
    assert.ok(specific.q.includes("(site:github.com"));
    // Quoted phrases must not be diluted with generic keyword soup
    assert.ok(!specific.q.includes('("hiring" OR'));

    const orQuery = buildSearxngQuery("PyTorch OR TensorFlow hackathon");
    assert.ok(orQuery.q.includes("(PyTorch OR TensorFlow hackathon)"));
    assert.ok(orQuery.q.includes("(site:devpost.com OR site:dorahacks.io"));
  });

  it("pairs every SearchResult URL/title/snippet to its exact parent record and drops off-topic queries", () => {
    const offTopic = searchDocuments("sourdough croissant baking recipe");
    assert.equal(offTopic.length, 0);

    const results = searchDocuments("AI internships I can still apply to", {
      platform: "reddit"
    });
    assert.ok(results.length > 0);
    for (const r of results) {
      const parent = documentStore.getById(r.id);
      assert.ok(parent, `Parent doc must exist for ${r.id}`);
      assert.equal(r.title, parent.title);
      assert.equal(r.canonical_url, canonicalizeUrl(parent.url));
      assert.equal(r.url, r.canonical_url);
      assert.equal(classifySourcePlatform(r.url), "reddit");
      assert.ok(r.body && r.snippet.startsWith(r.body.slice(0, 60)));
    }
  });

  it("resolves Ask Surf [n] citations 1-to-1 to exact source URLs and strips fabricated indices", () => {
    for (const q of [
      "AI internships I can still apply to",
      "Hackathons closing this week",
      "AI agents Rust"
    ]) {
      const answer = askSurfGrounded(q);
      assert.equal(answer.hasAnswer, true);
      assert.equal(answer.bulletPoints.length, answer.citations.length);

      for (let i = 0; i < answer.citations.length; i++) {
        const c = answer.citations[i];
        const parent = documentStore.getById(c.id);
        assert.ok(parent);
        assert.equal(c.sourceIndex, i + 1);
        assert.equal(c.title, parent.title ?? `${parent.platform.toUpperCase()} post by ${parent.author ?? "anonymous"}`);
        assert.equal(c.url, canonicalizeUrl(parent.url));
        assert.equal(c.category, parent.category);
        assert.ok(answer.bulletPoints[i].includes(`[${c.sourceIndex}]`));
        assert.ok(!answer.bulletPoints[i].includes("https://"));
        if (parent.title) {
          assert.ok(answer.bulletPoints[i].includes(parent.title));
        }
      }
    }

    const sampleCitations = [
      { sourceIndex: 1, url: "https://devpost.com/hackathons/a" },
      { sourceIndex: 2, url: "https://github.com/org/b" }
    ];
    const sanitized = resolveAndValidateCitations(
      "See project [1] and fake link https://evil.example/phish plus bad cite [9] and valid [2].",
      sampleCitations
    );
    assert.ok(sanitized.includes("[1]"));
    assert.ok(sanitized.includes("[2]"));
    assert.ok(!sanitized.includes("[9]"));
    assert.ok(!sanitized.includes("https://evil.example/phish"));

    const contextBlocks = buildGroundedSourceBlocks(
      searchDocuments("Kolo-TTS").slice(0, 1)
    );
    assert.ok(contextBlocks.startsWith("[1] "));
    assert.ok(contextBlocks.includes("URL: https://github.com/yared_dev/kolo-tts"));
  });

  it("emits optional debug telemetry with doc_id, source, canonical_url, bm25, vector, and rrf scores", async () => {
    const { results, debug } = await searchWithLiveDiscovery("MeshAgent Rust", {
      enableLiveDiscovery: false,
      debug: true
    });
    assert.ok(results.length > 0);
    assert.ok(debug);
    assert.equal(debug.rawQuery, "MeshAgent Rust");
    assert.ok(debug.expandedSearxngQuery?.includes("site:"));
    assert.ok(debug.topCandidates.length > 0);
    const top = debug.topCandidates[0];
    assert.equal(top.doc_id, results[0].id);
    assert.equal(top.canonical_url, results[0].canonical_url);
    assert.equal(typeof top.bm25_score, "number");
    assert.equal(typeof top.vector_score, "number");
    assert.equal(typeof top.rrf_score, "number");
  });
});

describe("SearXNG Modular Web Search Service (general / news / images / pagination / language)", () => {
  const prevBaseUrl = process.env.SEARXNG_BASE_URL;
  const prevLegacyUrl = process.env.SEARXNG_URL;

  afterEach(() => {
    if (prevBaseUrl === undefined) delete process.env.SEARXNG_BASE_URL;
    else process.env.SEARXNG_BASE_URL = prevBaseUrl;
    if (prevLegacyUrl === undefined) delete process.env.SEARXNG_URL;
    else process.env.SEARXNG_URL = prevLegacyUrl;
  });

  it("returns NOT_CONFIGURED without fabricating results when SEARXNG_BASE_URL is unset", async () => {
    delete process.env.SEARXNG_BASE_URL;
    delete process.env.SEARXNG_URL;

    const resolved = resolveSearxngBaseUrlDetailed();
    assert.equal(resolved.url, null);
    assert.equal(resolved.errorCode, "NOT_CONFIGURED");

    const client = new SearxngClient();
    const health = await client.healthCheck();
    assert.equal(health.status, "unconfigured");
    assert.equal(health.ok, false);
    assert.equal(health.configured, false);
    assert.equal(health.errorCode, "NOT_CONFIGURED");
    assert.equal("url" in health, false);

    const res = await executeSearxngWebSearch({ query: "distributed systems" }, client);
    assert.equal(res.ok, false);
    assert.equal(res.errorCode, "NOT_CONFIGURED");
    assert.deepEqual(res.results, []);

    const { liveDiscovery } = await searchWithLiveDiscovery("distributed systems", {
      searxngClient: client
    });
    assert.equal(liveDiscovery.ok, false);
    assert.equal(liveDiscovery.errorCode, "NOT_CONFIGURED");
    assert.equal(liveDiscovery.statusLabel, "SearXNG Not Configured");
    assert.equal("requestUrl" in liveDiscovery, false);
  });

  it("validates empty, control-char, and overlong queries", async () => {
    const mockClient = new SearxngClient({
      baseUrl: "https://search.example.test",
      fetchImpl: async () => {
        throw new Error("Should not call upstream for invalid query");
      }
    });

    const empty = await executeSearxngWebSearch({ query: "   \u0000\u0007  " }, mockClient);
    assert.equal(empty.ok, false);
    assert.equal(empty.errorCode, "INVALID_QUERY");

    const tooLong = await executeSearxngWebSearch({ query: "a".repeat(245) }, mockClient);
    assert.equal(tooLong.ok, false);
    assert.equal(tooLong.errorCode, "INVALID_QUERY");
  });

  it("normalizes general, news, and image results with HTTPS enforcement, pagination, language, limits, and unresponsive engines", async () => {
    const capturedUrls: URL[] = [];
    const mockClient = new SearxngClient({
      baseUrl: "https://search.example.test",
      cacheTtlMs: 0,
      fetchImpl: async (input) => {
        const u = new URL(String(input));
        capturedUrls.push(u);
        const cat = u.searchParams.get("categories");
        if (cat === "images") {
          return new Response(
            JSON.stringify({
              number_of_results: 42,
              results: [
                {
                  url: "https://example.org/arch-page",
                  title: "System Diagram",
                  img_src: "https://cdn.example.org/arch.png",
                  thumbnail_src: "https://cdn.example.org/arch-thumb.png",
                  engine: "unsplash"
                },
                {
                  url: "https://example.org/insecure-img",
                  title: "Insecure HTTP Image",
                  img_src: "http://cdn.example.org/http-only.png",
                  thumbnail_src: "http://cdn.example.org/http-only-thumb.png",
                  engine: "bing"
                }
              ]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            number_of_results: 120,
            suggestions: ["raft consensus paper"],
            unresponsive_engines: [["brave", "timeout"]],
            results: [
              {
                url: "https://news.example.org/story-1?utm_source=sx",
                title: "<b>Kernel</b> Release",
                content: "<p>Linux 7.0 ships scheduler improvements.</p>",
                engine: "duckduckgo",
                engines: ["duckduckgo", "google"],
                publishedDate: "2026-12-01T12:00:00Z",
                source: "Kernel News"
              },
              {
                url: "http://insecure.example.org/drop-me",
                title: "HTTP link",
                content: "Should be dropped"
              },
              {
                url: "https://news.example.org/story-2",
                title: "Second Story",
                content: "Should be trimmed by limit=1",
                engine: "google"
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
    });

    const news = await executeSearxngWebSearch(
      { query: "linux\t\nkernel", category: "news", page: 2, limit: 1, language: "fr", timeRange: "week" },
      mockClient
    );
    assert.equal(news.ok, true);
    assert.equal(news.query, "linux kernel");
    assert.equal(news.category, "news");
    assert.equal(news.page, 2);
    assert.equal(news.limit, 1);
    assert.equal(news.language, "fr");
    assert.equal(news.totalReturned, 1);
    assert.equal(news.results[0].title, "Kernel Release");
    assert.equal(news.results[0].snippet, "Linux 7.0 ships scheduler improvements.");
    assert.equal(news.results[0].url, "https://news.example.org/story-1");
    assert.equal(news.results[0].sourceName, "Kernel News");
    assert.equal(news.hasMore, true);
    assert.deepEqual(news.suggestions, ["raft consensus paper"]);
    assert.deepEqual(news.unresponsiveEngines, ["brave"]);

    assert.equal(capturedUrls[0].searchParams.get("format"), "json");
    assert.equal(capturedUrls[0].searchParams.get("categories"), "news");
    assert.equal(capturedUrls[0].searchParams.get("pageno"), "2");
    assert.equal(capturedUrls[0].searchParams.get("language"), "fr");
    assert.equal(capturedUrls[0].searchParams.get("time_range"), "week");

    const images = await executeSearxngWebSearch(
      { query: "architecture", category: "images", language: "all" },
      mockClient
    );
    assert.equal(images.ok, true);
    assert.equal(capturedUrls[1].searchParams.get("language"), null);
    assert.equal(images.results[0].imageUrl, "https://cdn.example.org/arch.png");
    assert.equal(images.results[0].thumbnailUrl, "https://cdn.example.org/arch-thumb.png");
    assert.equal(images.results[1].imageUrl, null);
    assert.equal(images.results[1].thumbnailUrl, null);
  });

  it("maps timeouts and non-JSON responses to explicit error codes", async () => {
    const timeoutClient = new SearxngClient({
      baseUrl: "https://search.example.test",
      timeoutMs: 20,
      fetchImpl: async () => {
        const err = new Error("aborted");
        err.name = "AbortError";
        throw err;
      }
    });
    const tRes = await executeSearxngWebSearch({ query: "rust" }, timeoutClient);
    assert.equal(tRes.ok, false);
    assert.equal(tRes.errorCode, "TIMEOUT");

    const htmlClient = new SearxngClient({
      baseUrl: "https://search.example.test",
      fetchImpl: async () =>
        new Response("<html><body>JSON disabled</body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html" }
        })
    });
    const hRes = await executeSearxngWebSearch({ query: "rust" }, htmlClient);
    assert.equal(hRes.ok, false);
    assert.equal(hRes.errorCode, "NON_JSON");
  });
});

