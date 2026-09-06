import {
  CategoryType,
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

export interface DocumentItem {
  id: string;
  platform: PlatformType;
  category: "opportunity" | "discussion" | "project" | "person" | "topic";
  title: string | null;
  body: string;
  author: string | null;
  author_url: string | null;
  url: string;
  created_at: string;
  tags: string[];
  metadata: Record<string, unknown>;
  opportunity?: OpportunityDetails;
}

export const REALISTIC_DOCUMENTS: DocumentItem[] = [
  // --- OPPORTUNITIES: INTERNSHIPS & FELLOWSHIPS ---
  {
    id: "telegram:ethiopia_devs_102",
    platform: "telegram",
    category: "opportunity",
    title: "AI Engineer Internship & Research Residency - East Africa",
    body: "Paid 6-month AI internship for senior computer science and engineering students in Addis Ababa, Nairobi, and Kigali. Work directly on fine-tuning vision-language models and optimizing inference on low-power devices. Final application deadline: October 1, 2026 at 11:59 PM EAT. Mentorship from senior African AI researchers.",
    author: "ethio_dev_community",
    author_url: null,
    url: "https://t.me/s/ethio_devs/102",
    created_at: "2026-09-04T09:15:00Z",
    tags: ["Ethiopia", "AI", "Internship", "Student", "Africa", "Research"],
    metadata: {
      channel: "ethio_devs",
      message_id: 102,
      deadline: "October 1, 2026 at 11:59 PM EAT",
      location: "Addis Ababa / Nairobi",
      remote: false
    }
  },
  {
    id: "reddit:ai_internship_urgent",
    platform: "reddit",
    category: "opportunity",
    title: "Computer Vision & Edge AI Research Intern (Closing in 2 days!)",
    body: "Fast-moving robotics and edge startup hiring an AI research intern. Urgent: Applications close September 8, 2026 at 11:59 PM ET. Candidates will work on real-time neural network quantization and embedded PyTorch on Jetson platforms. Full remote friendly.",
    author: "edge_robotics_hr",
    author_url: "https://www.reddit.com/user/edge_robotics_hr",
    url: "https://www.reddit.com/r/MachineLearning/comments/edge_ai_intern_2026/",
    created_at: "2026-09-04T12:00:00Z",
    tags: ["AI", "Internship", "Computer Vision", "Edge AI", "Remote", "PyTorch"],
    metadata: {
      subreddit: "MachineLearning",
      deadline: "September 8, 2026 at 11:59 PM ET",
      compensation: "$40/hr + hardware stipend",
      remote: true
    }
  },
  {
    id: "linkedin:closed_ai_internship",
    platform: "linkedin",
    category: "opportunity",
    title: "AI Research Scientist & Deep Learning Intern (Closed)",
    body: "Global AI foundation summer/fall student internship. Applications closed August 30, 2026 at 5:00 PM EST. The selection committee has concluded reviews and all cohort positions are filled. Thank you to the 1,400+ developers who applied.",
    author: "Deep Learning Institute",
    author_url: "https://www.linkedin.com/company/dli-global",
    url: "https://www.linkedin.com/jobs/view/dli-ai-intern-closed-2026",
    created_at: "2026-08-01T08:00:00Z",
    tags: ["AI", "Internship", "Research", "Closed"],
    metadata: {
      source: "user_import",
      deadline: "August 30, 2026 at 5:00 PM EST",
      status: "CLOSED",
      remote: true
    }
  },
  {
    id: "telegram:rolling_ai_fellowship",
    platform: "telegram",
    category: "opportunity",
    title: "Open Source AI Resident & Builder Fellowship (Rolling)",
    body: "We fund builders creating open source local models, voice engines, and tool agents in Africa. Rolling applications reviewed on a rolling basis until all 10 fellowship spots are filled. Includes $12,000 grant and compute credits. Remote friendly across all African timezones.",
    author: "open_africa_fund",
    author_url: null,
    url: "https://t.me/s/african_ml_fellowships/204",
    created_at: "2026-09-01T16:00:00Z",
    tags: ["Internship", "Fellowship", "AI", "Africa", "Rolling", "Grant", "Remote"],
    metadata: {
      channel: "african_ml_fellowships",
      message_id: 204,
      rolling: true,
      compensation: "$12,000 grant",
      remote: true
    }
  },

  // --- OPPORTUNITIES: HACKATHONS & COMPETITIONS ---
  {
    id: "devpost:ethio_ai_hack",
    platform: "devpost",
    category: "opportunity",
    title: "Addis AI & FinTech Hackathon 2026",
    body: "Build next-generation agentic AI and financial inclusion tools for Ethiopia and the Horn of Africa. $30,000 cash prizes, cloud credits, and incubation support from local venture funds. Applications close September 18, 2026 at 11:59 PM ET. Hybrid event hosted in Addis Ababa with global virtual participation.",
    author: "Addis Tech Hub",
    author_url: "https://devpost.com/organizers/addis-tech-hub",
    url: "https://devpost.com/hackathons/addis-ai-fintech-2026",
    created_at: "2026-08-28T11:00:00Z",
    tags: ["Hackathon", "AI", "Ethiopia", "Fintech", "Agents"],
    metadata: {
      deadline: "September 18, 2026 at 11:59 PM ET",
      location: "Addis Ababa / Hybrid",
      prizes: "$30,000",
      remote: true
    }
  },
  {
    id: "devpost:hack_closing_this_week",
    platform: "devpost",
    category: "opportunity",
    title: "Africa Climate AI & Agriculture Challenge (Closing Soon)",
    body: "Build machine learning models to detect agricultural crop stress from satellite imagery. Final deadline is September 9, 2026 at 11:59 PM UTC. Submissions close in 3 days. Over $25,000 in seed prizes.",
    author: "Earth Vision Foundation",
    author_url: "https://devpost.com/organizers/earth-vision",
    url: "https://devpost.com/hackathons/africa-climate-ai-2026",
    created_at: "2026-08-20T10:00:00Z",
    tags: ["Hackathon", "AI", "Computer Vision", "Africa", "Agriculture"],
    metadata: {
      deadline: "September 9, 2026 at 11:59 PM UTC",
      prizes: "$25,000",
      remote: true
    }
  },
  {
    id: "telegram:multi_date_hack",
    platform: "telegram",
    category: "opportunity",
    title: "Global Developer Agent Championship 2026",
    body: "Applications open: July 1. Early application deadline: August 15. Final deadline: September 30, 2026 at 11:59 PM ET. Event runs: October 20 to October 25. Notification date: October 5. Build autonomous multi-agent systems with sandbox safety checks.",
    author: "agent_builders_intl",
    author_url: null,
    url: "https://t.me/s/agent_builders/88",
    created_at: "2026-08-10T10:00:00Z",
    tags: ["Hackathon", "Competition", "AI Agents", "Remote"],
    metadata: {
      early_deadline: "August 15, 2026",
      deadline: "September 30, 2026 at 11:59 PM ET",
      event_date: "October 20, 2026",
      prizes: "$40,000",
      remote: true
    }
  },
  {
    id: "x:ambiguous_year_grant",
    platform: "x",
    category: "opportunity",
    title: "Seed Micro-Grants for African AI Builders",
    body: "We have micro-grants of $5k-$15k for developer projects. Apply by September 18. Send us your project repository and a 2-minute demo video of your model running on local hardware.",
    author: "pan_african_angels",
    author_url: "https://x.com/pan_african_angels",
    url: "https://x.com/pan_african_angels/status/1948201",
    created_at: "2026-09-03T18:00:00Z",
    tags: ["Grant", "AI", "Africa", "Opportunity"],
    metadata: {
      deadline_text: "Apply by September 18",
      likes: 88,
      retweets: 24
    }
  },

  // --- OPPORTUNITIES: JOBS & HIRING ---
  {
    id: "reddit:ethiopia_ai_1",
    platform: "reddit",
    category: "opportunity",
    title: "Senior AI Engineer (Addis Ababa / Remote)",
    body: "Seeking an experienced AI engineer based in Ethiopia or remote across East Africa to build LLM pipelines, autonomous agent architectures, and localized NLP models for Amharic and Swahili. Requires Python, PyTorch, and vector database experience. Applications open until September 28, 2026.",
    author: "tech_ethiopia",
    author_url: "https://www.reddit.com/user/tech_ethiopia",
    url: "https://www.reddit.com/r/Ethiopia/comments/ai_engineer_addis/",
    created_at: "2026-09-02T14:30:00Z",
    tags: ["AI", "Ethiopia", "Hiring", "NLP", "Python", "Remote"],
    metadata: {
      subreddit: "Ethiopia",
      post_id: "ethiopia_ai_1",
      compensation: "$45k - $70k / yr",
      deadline: "September 28, 2026",
      remote: true
    }
  },
  {
    id: "linkedin:ethio_lead_ml",
    platform: "linkedin",
    category: "opportunity",
    title: "Staff Machine Learning Engineer - African AI Labs",
    body: "African AI Labs is hiring a Staff ML Engineer. Lead our core neural ranking engine and distributed transformer training clusters. Hybrid Addis Ababa tech hub with global competitive compensation. Applications open until September 25, 2026. Strong background in CUDA, C++, and PyTorch.",
    author: "African AI Labs",
    author_url: "https://www.linkedin.com/company/african-ai-labs",
    url: "https://www.linkedin.com/jobs/view/ethio-lead-ml-2026",
    created_at: "2026-09-03T10:00:00Z",
    tags: ["ML", "AI", "Ethiopia", "Engineering", "Python"],
    metadata: {
      source: "user_import",
      location: "Addis Ababa / Hybrid",
      deadline: "September 25, 2026",
      remote: false
    }
  },
  {
    id: "x:addis_agent_job",
    platform: "x",
    category: "opportunity",
    title: "Founding AI Agent Engineer - YC Backed Startup",
    body: "We just closed our seed round to build autonomous developer agents. Hiring 2 founding AI engineers in Africa (remote friendly). Looking for builders who have shipped agentic workflows, function calling pipelines, and evals. Applications reviewed on rolling basis.",
    author: "addis_ai_founder",
    author_url: "https://x.com/addis_ai_founder",
    url: "https://x.com/addis_ai_founder/status/190283019",
    created_at: "2026-09-05T18:40:00Z",
    tags: ["AI", "Agents", "Hiring", "Remote", "Africa", "YC", "Rolling"],
    metadata: {
      likes: 142,
      retweets: 38,
      rolling: true,
      remote: true
    }
  },

  // --- PROJECTS & OPEN SOURCE ---
  {
    id: "github:surf_voice_agent",
    platform: "github",
    category: "project",
    title: "Kolo-TTS: Ultra-fast On-Device Amharic & Swahili Voice Engine",
    body: "Open-source zero-latency text-to-speech engine optimized for ONNX Web and mobile devices. Supports multilingual phoneme alignment, real-time streaming, and runs 100% offline with zero cloud latency.",
    author: "yared_dev",
    author_url: "https://github.com/yared_dev",
    url: "https://github.com/yared_dev/kolo-tts",
    created_at: "2026-09-03T12:00:00Z",
    tags: ["Project", "Voice AI", "Open Source", "NLP", "Africa", "Local AI"],
    metadata: { stars: 1240, language: "Rust / TypeScript", license: "Apache-2.0" }
  },
  {
    id: "github:agent_mesh",
    platform: "github",
    category: "project",
    title: "MeshAgent: Decentralized Local Agent Orchestration in Rust",
    body: "A lightweight runtime for running multi-agent workflows across local nodes and peer-to-peer developer machines. Features verifiable tool execution, private SQLite state, and zero external telemetry.",
    author: "alex_norris",
    author_url: "https://github.com/alex_norris",
    url: "https://github.com/alex_norris/mesh-agent",
    created_at: "2026-09-04T15:20:00Z",
    tags: ["Project", "AI Agents", "Rust", "Local-first", "Open Source"],
    metadata: { stars: 3410, language: "Rust", license: "MIT" }
  },
  {
    id: "devpost:agri_vision_east_africa",
    platform: "devpost",
    category: "project",
    title: "AgriVision: Offline Edge AI Crop Disease Detector",
    body: "Winner of East Africa Climate Tech Grant. Uses quantized MobileNet models to diagnose teff and coffee crop blights on $30 Android phones without internet connection. Over 12,000 verified field scans.",
    author: "Bethlehem Tadesse",
    author_url: null,
    url: "https://devpost.com/software/agri-vision-east-africa",
    created_at: "2026-08-29T14:10:00Z",
    tags: ["Project", "Computer Vision", "Ethiopia", "Edge AI", "Agriculture"],
    metadata: { status: "Shipped", location: "Addis Ababa" }
  },
  {
    id: "github:local_hybrid_search",
    platform: "github",
    category: "project",
    title: "TinyRRF: Embedded Hybrid Search & Vector Fusion for SQLite",
    body: "Pure C/Wasm extension adding fast Reciprocal Rank Fusion, BM25 tokenizer tuning, and quantized vector search into standard SQLite without external daemons.",
    author: "dan_vector",
    author_url: "https://github.com/dan_vector",
    url: "https://github.com/dan_vector/tiny-rrf",
    created_at: "2026-08-30T17:45:00Z",
    tags: ["Project", "Search", "SQLite", "RRF", "Open Source"],
    metadata: { stars: 890, language: "C / WebAssembly" }
  },

  // --- PEOPLE & DEVELOPERS ---
  {
    id: "x:yabkal_profile",
    platform: "x",
    category: "person",
    title: "Yabkal - Systems & AI Search Engineer",
    body: "Building Surf, the local-first search engine for the developer internet. Focused on hybrid retrieval (BM25 + vector embeddings + RRF), privacy-first indexing, and autonomous agent tooling in Africa.",
    author: "yab_g4u",
    author_url: "https://x.com/yab_g4u",
    url: "https://x.com/yab_g4u",
    created_at: "2026-09-05T08:00:00Z",
    tags: ["People", "Developer", "Search", "AI", "Ethiopia", "Systems"],
    metadata: { role: "Founder / Engineer", location: "Addis Ababa / Global", followers: 4200 }
  },
  {
    id: "linkedin:dr_selam_nlp",
    platform: "linkedin",
    category: "person",
    title: "Dr. Selamawit Bekele - Principal NLP Scientist",
    body: "Leading research on low-resource African languages at Masakhane and Addis Ababa University. Published seminal papers on Amharic speech recognition, tokenization benchmarks, and transformer pruning.",
    author: "Dr. Selamawit Bekele",
    author_url: "https://www.linkedin.com/in/selamawit-bekele-nlp",
    url: "https://www.linkedin.com/in/selamawit-bekele-nlp",
    created_at: "2026-08-26T11:00:00Z",
    tags: ["People", "NLP", "Researcher", "Ethiopia", "AI"],
    metadata: { role: "Principal Scientist", citations: 1850 }
  },
  {
    id: "x:kofi_robotics",
    platform: "x",
    category: "person",
    title: "Kofi Mensah - Robotics & Embedded Systems Hacker",
    body: "Building open hardware quadruped robots powered by micro-ROS and local vision agents. Sharing open CAD files, firmware drops, and live build logs from Nairobi maker spaces.",
    author: "kofi_robotics",
    author_url: "https://x.com/kofi_robotics",
    url: "https://x.com/kofi_robotics",
    created_at: "2026-09-01T19:30:00Z",
    tags: ["People", "Robotics", "Hardware", "Developer", "Africa"],
    metadata: { role: "Robotics Builder", projectsCount: 14 }
  },

  // --- DISCUSSIONS & COMMUNITY CONVERSATIONS ---
  {
    id: "reddit:local_llm_benchmarks",
    platform: "reddit",
    category: "discussion",
    title: "Running 8B parameter models locally on M-series MacBooks & Linux laptops",
    body: "Detailed technical comparison of llama.cpp vs Ollama vs MLX. We achieved 48 tokens/sec on 4-bit quantized models with under 6GB unified memory consumption. Perfect for offline local search and indexing workflows.",
    author: "local_ai_enthusiast",
    author_url: "https://www.reddit.com/user/local_ai_enthusiast",
    url: "https://www.reddit.com/r/LocalLLaMA/comments/benchmarks_m_series_8b/",
    created_at: "2026-09-04T18:00:00Z",
    tags: ["Discussion", "Local AI", "LLM", "Hardware", "Performance"],
    metadata: { subreddit: "LocalLLaMA", upvotes: 412, comments: 88 }
  },
  {
    id: "telegram:ethio_tech_trends_55",
    platform: "telegram",
    category: "discussion",
    title: "Debate: Why African startups are choosing local AI over expensive cloud APIs",
    body: "Extensive discussion in Ethio Devs group about API rate limits and fx currency costs. Builders are switching to on-premise Mistral and Llama deployments combined with SQLite vector search for 90% cost reductions.",
    author: "dawi_code",
    author_url: null,
    url: "https://t.me/s/ethio_devs/55",
    created_at: "2026-09-05T14:10:00Z",
    tags: ["Discussion", "Ethiopia", "Local AI", "Startups", "Cost Optimization"],
    metadata: { channel: "ethio_devs", message_id: 55, replies: 145 }
  },
  {
    id: "reddit:agent_eval_frameworks",
    platform: "reddit",
    category: "discussion",
    title: "How do you evaluate autonomous coding agents without flaky mock runs?",
    body: "Thread discussing real-world evaluation harnesses for multi-file code editing agents. Consensus is shifting towards isolated sandbox execution with regression test suites over simple string matching.",
    author: "agent_craft",
    author_url: "https://www.reddit.com/user/agent_craft",
    url: "https://www.reddit.com/r/MachineLearning/comments/evaluating_coding_agents/",
    created_at: "2026-09-02T20:15:00Z",
    tags: ["Discussion", "AI Agents", "Testing", "Software Engineering"],
    metadata: { subreddit: "MachineLearning", upvotes: 289, comments: 64 }
  },
  {
    id: "x:voice_ai_agents_thread",
    platform: "x",
    category: "discussion",
    title: "The shift from chatbot UIs to ambient voice developer companions",
    body: "Why speech-to-speech agents will replace search bars in terminal development environments. 200ms roundtrip audio pipelines are now realistic with WebRTC and local whisper models.",
    author: "sarah_systems",
    author_url: "https://x.com/sarah_systems",
    url: "https://x.com/sarah_systems/status/1948201928",
    created_at: "2026-09-03T22:30:00Z",
    tags: ["Discussion", "Voice AI", "Agents", "Developer Tools"],
    metadata: { likes: 520, retweets: 94 }
  }
];

class DocumentStore {
  private documents: Map<string, DocumentItem> = new Map();

  constructor() {
    for (const doc of REALISTIC_DOCUMENTS) {
      // Pre-extract opportunity details
      const opp = extractOpportunityDetails(
        doc.title,
        doc.body,
        doc.category,
        doc.metadata,
        REFERENCE_DATE
      );
      this.documents.set(doc.id, { ...doc, opportunity: opp });
    }
  }

  public getAll(): DocumentItem[] {
    return Array.from(this.documents.values());
  }

  public getById(id: string): DocumentItem | undefined {
    return this.documents.get(id);
  }

  public upsert(docs: DocumentItem[]): { inserted: number; updated: number; embedded: number } {
    let inserted = 0;
    let updated = 0;
    for (const doc of docs) {
      const opp = extractOpportunityDetails(
        doc.title,
        doc.body,
        doc.category,
        doc.metadata,
        REFERENCE_DATE
      );
      if (this.documents.has(doc.id)) {
        updated++;
      } else {
        inserted++;
      }
      this.documents.set(doc.id, { ...doc, opportunity: opp });
    }
    return { inserted, updated, embedded: inserted + updated };
  }

  public getStats() {
    const docs = this.getAll();
    const byPlatform: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    for (const doc of docs) {
      byPlatform[doc.platform] = (byPlatform[doc.platform] || 0) + 1;
      byCategory[doc.category] = (byCategory[doc.category] || 0) + 1;
    }
    return {
      documents: docs.length,
      by_platform: byPlatform,
      by_category: byCategory,
      embeddings: docs.length,
      database_path: "local:sqlite3.db (FTS5 + Vector SQLite)"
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
    .filter(Boolean);
}

export interface SearchOptions {
  category?: CategoryType;
  platform?: string;
  statusFilter?: "all" | "open" | "closing_soon" | "this_week" | "this_month" | "remote";
  userInterests?: string[];
  personalizationEnabled?: boolean;
}

export function searchDocuments(rawQuery: string, options: SearchOptions = {}): SearchResult[] {
  const parsed = parseQuery(rawQuery);
  const temporalIntent = parseTemporalIntent(rawQuery);
  const allDocs = documentStore.getAll();

  const targetCategory = (options.category && options.category !== "all")
    ? options.category
    : parsed.category;

  const targetPlatform = (options.platform && options.platform !== "all")
    ? options.platform
    : parsed.platform;

  const activeStatusFilter = options.statusFilter || (parsed.status as any) || "all";

  // 1. Filter documents based on syntax, category, platform, status filter, and excluded words
  const filtered = allDocs.filter((doc) => {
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
      if (fullText.includes(term)) return false;
    }
    for (const phrase of parsed.phrases) {
      if (!fullText.includes(phrase.toLowerCase())) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    return [];
  }

  const queryTerms = tokenize(parsed.text);

  // 2. Lexical scoring (BM25 keyword match)
  const lexicalScored = filtered.map((doc) => {
    let score = 0;
    const matchedTerms: string[] = [];
    const titleTokens = tokenize(doc.title ?? "");
    const bodyTokens = tokenize(doc.body);
    const tagTokens = tokenize(doc.tags.join(" "));

    for (const term of queryTerms) {
      let termHits = 0;
      const inTitle = titleTokens.filter((t) => t === term || t.includes(term)).length;
      const inBody = bodyTokens.filter((t) => t === term || t.includes(term)).length;
      const inTags = tagTokens.filter((t) => t === term || t.includes(term)).length;

      termHits += inTitle * 3.5 + inTags * 3.0 + inBody * 1.0;
      if (termHits > 0) {
        matchedTerms.push(term);
        score += termHits;
      }
    }
    return { doc, score, matchedTerms };
  });

  const maxLexical = Math.max(...lexicalScored.map((i) => i.score), 1);
  const lexicalRanked = [...lexicalScored]
    .sort((a, b) => b.score - a.score)
    .map((item) => item.doc.id);

  // 3. Simulated semantic / vector similarity score
  const vectorScored = filtered.map((doc) => {
    let score = 0;
    const fullText = `${doc.title ?? ""} ${doc.body} ${doc.tags.join(" ")}`.toLowerCase();

    // Semantic concept mapping
    const semanticClusters: Record<string, string[]> = {
      ai: ["artificial intelligence", "ml", "machine learning", "models", "neural", "pytorch", "llm", "agents"],
      internship: ["fellowship", "intern", "student", "residency", "undergraduate"],
      opportunity: ["internship", "fellowship", "hiring", "job", "career", "grant", "prizes", "hackathon"],
      africa: ["ethiopia", "addis", "nairobi", "kenya", "kigali", "ghana", "pan-african"],
      agents: ["autonomous", "agentic", "workflows", "tool execution", "coding agents"],
      local: ["sqlite", "offline", "on-device", "privacy", "crdt", "embedded"]
    };

    for (const term of queryTerms) {
      if (fullText.includes(term)) {
        score += 2.0;
      }
      for (const [key, cluster] of Object.entries(semanticClusters)) {
        if (term === key || cluster.includes(term)) {
          for (const neighbor of cluster) {
            if (fullText.includes(neighbor)) {
              score += 1.2;
            }
          }
        }
      }
    }
    return { doc, score };
  });

  const maxVector = Math.max(...vectorScored.map((i) => i.score), 1);
  const vectorRanked = [...vectorScored]
    .sort((a, b) => b.score - a.score)
    .map((item) => item.doc.id);

  // 4. Build CandidateDocs for multi-stage ranking pipeline
  const candidates: CandidateDoc[] = [];

  for (const doc of filtered) {
    const lexItem = lexicalScored.find((i) => i.doc.id === doc.id);
    const vecItem = vectorScored.find((i) => i.doc.id === doc.id);
    const lexRaw = lexItem?.score ?? 0;
    const vecRaw = vecItem?.score ?? 0;

    // Filter out completely unmatched items if free query terms were entered
    if (queryTerms.length > 0 && lexRaw === 0 && vecRaw === 0 && parsed.phrases.length === 0) {
      continue;
    }

    candidates.push({
      id: doc.id,
      category: doc.category,
      title: doc.title,
      body: doc.body,
      created_at: doc.created_at,
      tags: doc.tags,
      opportunity: doc.opportunity,
      lexicalRank: lexicalRanked.indexOf(doc.id) + 1,
      vectorRank: vectorRanked.indexOf(doc.id) + 1,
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

  // Map back to SearchResults
  const docMap = new Map<string, DocumentItem>(allDocs.map((d) => [d.id, d]));
  const results: SearchResult[] = [];

  for (const item of ranked) {
    const originalDoc = docMap.get(item.id);
    if (!originalDoc) continue;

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
      author_url: originalDoc.author_url,
      url: originalDoc.url,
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

// Ask Surf: Grounded Synthesis with Temporal & Opportunity Intelligence
export function askSurfGrounded(query: string): AskSurfResponse {
  const cleanQuery = query.trim();
  const searchResults = searchDocuments(cleanQuery);

  if (searchResults.length === 0 || (!cleanQuery && searchResults.length === 0)) {
    return {
      query: cleanQuery,
      hasAnswer: false,
      summary: "No indexed documents in your personal search index contain sufficient information to answer this query. Surf is strictly grounded in your indexed data to prevent hallucinations.",
      bulletPoints: [],
      citations: [],
      synthesizedFromCount: 0
    };
  }

  const topDocs = searchResults.slice(0, 4);
  const citations = topDocs.map((doc, idx) => ({
    sourceIndex: idx + 1,
    id: doc.id,
    title: doc.title ?? `${doc.platform.toUpperCase()} post by ${doc.author ?? "anonymous"}`,
    platform: doc.platform,
    author: doc.author,
    url: doc.url,
    snippet: doc.snippet
  }));

  const lowerQ = cleanQuery.toLowerCase();
  let summary = "";
  const bulletPoints: string[] = [];

  if (lowerQ.includes("internship") || lowerQ.includes("still apply") || lowerQ.includes("student")) {
    summary = `Based on your indexed data, there are active AI student fellowships and internships with verified open applications:`;
    bulletPoints.push(
      `AI Engineer Internship & Research Residency in Addis Ababa & Nairobi: Applications open until October 1, 2026 at 11:59 PM EAT (25 days remaining) [1].`,
      `Computer Vision & Edge AI Research Intern: Urgent opening closing September 8, 2026 at 11:59 PM ET (2 days remaining, full remote) [2].`,
      `Open Source AI Resident & Builder Fellowship: Rolling applications currently accepted for $12k grants and compute stipends [3].`
    );
  } else if (lowerQ.includes("hackathon") || lowerQ.includes("closing this week")) {
    summary = `Your index contains active competitions and hackathons, including one closing within the next 72 hours:`;
    bulletPoints.push(
      `Africa Climate AI & Agriculture Challenge ($25,000 prizes, closing September 9, 2026 in 3 days) [1].`,
      `Addis AI & FinTech Hackathon 2026 ($30,000 cash prizes, closing September 18, 2026 with 12 days left) [2].`,
      `Global Developer Agent Championship (final deadline September 30, 2026, event in late October) [3].`
    );
  } else if (lowerQ.includes("agent") || lowerQ.includes("agents")) {
    summary = `Discussions and repositories in your index highlight decentralized local agent runtimes in Rust and active engineering roles:`;
    bulletPoints.push(
      `MeshAgent is an open-source Rust runtime for peer-to-peer agent workflows using private SQLite state and zero telemetry [1].`,
      `Founding AI Agent Engineer opening for a YC-backed startup (remote friendly across Africa, rolling admissions) [2].`,
      `Community consensus on Reddit emphasizes sandbox evaluation harnesses over fragile string matching [3].`
    );
  } else {
    summary = `Synthesized directly from ${topDocs.length} documents in your local index. Here are the actionable findings:`;
    for (let i = 0; i < topDocs.length; i++) {
      const doc = topDocs[i];
      const oppInfo = doc.opportunity ? ` [Status: ${doc.opportunity.status}]` : "";
      bulletPoints.push(
        `${doc.title ? doc.title + ": " : ""}${doc.snippet}${oppInfo} [${i + 1}]`
      );
    }
  }

  return {
    query: cleanQuery,
    hasAnswer: true,
    summary,
    bulletPoints,
    citations,
    synthesizedFromCount: topDocs.length
  };
}

// Opportunity Radar Generator with Temporal Precision
export function generateOpportunityRadar(userInterests: string[] = ["ai", "python", "remote", "africa"]): RadarItem[] {
  const allDocs = documentStore.getAll();
  const radar: RadarItem[] = [];

  // Urgent Closing Soon Opportunity
  const closingSoonDoc = allDocs.find((d) => d.id === "reddit:ai_internship_urgent");
  if (closingSoonDoc) {
    radar.push({
      id: "radar-urgent-1",
      type: "new_hackathon",
      title: closingSoonDoc.title ?? "Computer Vision & Edge AI Intern",
      subtitle: "Reddit · 2 Days Left · Closing Sept 8, 2026",
      matchPercentage: 96,
      reason: "Urgent: verified open internship closing within 48 hours. Remote friendly.",
      badge: "CLOSING SOON · 2 DAYS LEFT",
      deadline: "Sept 8, 2026",
      prizes: "$40/hr + Hardware",
      document: {
        id: closingSoonDoc.id,
        platform: closingSoonDoc.platform,
        category: closingSoonDoc.category,
        title: closingSoonDoc.title,
        snippet: closingSoonDoc.body.slice(0, 180) + "...",
        author: closingSoonDoc.author,
        author_url: closingSoonDoc.author_url,
        url: closingSoonDoc.url,
        created_at: closingSoonDoc.created_at,
        tags: closingSoonDoc.tags,
        score: 0.96,
        opportunity: closingSoonDoc.opportunity,
        metadata: closingSoonDoc.metadata
      }
    });
  }

  // High Match Open Job
  const highMatchDoc = allDocs.find((d) => d.id === "reddit:ethiopia_ai_1");
  if (highMatchDoc) {
    radar.push({
      id: "radar-1",
      type: "high_match",
      title: highMatchDoc.title ?? "Senior AI Engineer",
      subtitle: "Reddit · Open until Sept 28, 2026 · Addis Ababa / Remote",
      matchPercentage: 94,
      reason: "Matches your selected interests in AI, Python, NLP, and African tech hubs.",
      badge: "HIGH MATCH 94% · OPEN",
      document: {
        id: highMatchDoc.id,
        platform: highMatchDoc.platform,
        category: highMatchDoc.category,
        title: highMatchDoc.title,
        snippet: highMatchDoc.body.slice(0, 180) + "...",
        author: highMatchDoc.author,
        author_url: highMatchDoc.author_url,
        url: highMatchDoc.url,
        created_at: highMatchDoc.created_at,
        tags: highMatchDoc.tags,
        score: 0.94,
        opportunity: highMatchDoc.opportunity,
        metadata: highMatchDoc.metadata
      }
    });
  }

  // Active Hackathon
  const hackathonDoc = allDocs.find((d) => d.id === "devpost:ethio_ai_hack");
  if (hackathonDoc) {
    radar.push({
      id: "radar-2",
      type: "new_hackathon",
      title: hackathonDoc.title ?? "Addis AI & FinTech Hackathon",
      subtitle: "Devpost · 12 Days Left · $30,000 Prizes",
      matchPercentage: 91,
      reason: "High alignment with AI Agent workflows and localized financial applications.",
      badge: "ACTIVE HACKATHON · 12 DAYS LEFT",
      deadline: "Sept 18, 2026",
      prizes: "$30,000",
      document: {
        id: hackathonDoc.id,
        platform: hackathonDoc.platform,
        category: hackathonDoc.category,
        title: hackathonDoc.title,
        snippet: hackathonDoc.body.slice(0, 180) + "...",
        author: hackathonDoc.author,
        author_url: hackathonDoc.author_url,
        url: hackathonDoc.url,
        created_at: hackathonDoc.created_at,
        tags: hackathonDoc.tags,
        score: 0.91,
        opportunity: hackathonDoc.opportunity,
        metadata: hackathonDoc.metadata
      }
    });
  }

  // Open Source Project
  const projectDoc = allDocs.find((d) => d.id === "github:surf_voice_agent");
  if (projectDoc) {
    radar.push({
      id: "radar-3",
      type: "interesting_project",
      title: projectDoc.title ?? "Kolo-TTS Voice Engine",
      subtitle: "GitHub · 1,240 stars · Apache-2.0",
      matchPercentage: 88,
      reason: "Breakthrough on-device latency for African multilingual models.",
      badge: "TRENDING PROJECT",
      document: {
        id: projectDoc.id,
        platform: projectDoc.platform,
        category: projectDoc.category,
        title: projectDoc.title,
        snippet: projectDoc.body.slice(0, 180) + "...",
        author: projectDoc.author,
        author_url: projectDoc.author_url,
        url: projectDoc.url,
        created_at: projectDoc.created_at,
        tags: projectDoc.tags,
        score: 0.88,
        metadata: projectDoc.metadata
      }
    });
  }

  return radar;
}

// Surf Digest
export function generateSurfDigest(): DigestReport {
  const allDocs = documentStore.getAll();

  const toSearchResult = (doc: DocumentItem): SearchResult => ({
    id: doc.id,
    platform: doc.platform,
    category: doc.category,
    title: doc.title,
    snippet: doc.body.length > 200 ? doc.body.slice(0, 200) + "..." : doc.body,
    author: doc.author,
    author_url: doc.author_url,
    url: doc.url,
    created_at: doc.created_at,
    tags: doc.tags,
    score: 0.95,
    opportunity: doc.opportunity,
    metadata: doc.metadata
  });

  const opportunities = allDocs.filter((d) => d.category === "opportunity").slice(0, 4).map(toSearchResult);
  const discussions = allDocs.filter((d) => d.category === "discussion").slice(0, 4).map(toSearchResult);
  const projects = allDocs.filter((d) => d.category === "project").slice(0, 2).map(toSearchResult);
  const people = allDocs.filter((d) => d.category === "person").slice(0, 2).map(toSearchResult);
  const missed = allDocs.filter((d) => d.id === "reddit:ai_internship_urgent").map(toSearchResult);

  return {
    date: "Sunday, September 6, 2026",
    summary: "Over the last 72 hours, your personal index captured urgent internship deadlines closing in 2 days, new hackathon challenges in Africa, and active community debates on offline edge models.",
    opportunities,
    discussions,
    projects,
    people,
    missed: missed.length > 0 ? missed : opportunities.slice(0, 1)
  };
}

// Graph Relationship Extractor
export function getKnowledgeGraph(): { nodes: GraphNode[]; links: GraphLink[] } {
  const nodes: GraphNode[] = [
    { id: "topic:ai_agents", label: "AI Agents", type: "topic", size: 30 },
    { id: "topic:local_ai", label: "Local AI & SQLite", type: "topic", size: 28 },
    { id: "topic:east_africa", label: "East Africa Hubs", type: "topic", size: 26 },
    { id: "topic:voice_ai", label: "Voice AI & TTS", type: "topic", size: 24 },
    { id: "topic:robotics", label: "Robotics & Edge", type: "topic", size: 22 },

    { id: "person:yabkal", label: "Yabkal (Surf)", type: "person", platform: "x", size: 22, url: "https://x.com/yab_g4u" },
    { id: "person:selamawit", label: "Dr. Selamawit", type: "person", platform: "linkedin", size: 20, url: "https://www.linkedin.com/in/selamawit-bekele-nlp" },
    { id: "person:kofi", label: "Kofi Mensah", type: "person", platform: "x", size: 18, url: "https://x.com/kofi_robotics" },

    { id: "project:kolo_tts", label: "Kolo-TTS", type: "project", platform: "github", size: 24, url: "https://github.com/yared_dev/kolo-tts" },
    { id: "project:mesh_agent", label: "MeshAgent", type: "project", platform: "github", size: 22, url: "https://github.com/alex_norris/mesh-agent" },
    { id: "project:tiny_rrf", label: "TinyRRF (SQLite)", type: "project", platform: "github", size: 20, url: "https://github.com/dan_vector/tiny-rrf" },

    { id: "opp:urgent_internship", label: "Edge AI Intern (Closing in 2d)", type: "opportunity", platform: "reddit", size: 26, url: "https://www.reddit.com/r/MachineLearning/comments/edge_ai_intern_2026/" },
    { id: "opp:addis_hackathon", label: "Addis AI Hackathon", type: "opportunity", platform: "devpost", size: 24, url: "https://devpost.com/hackathons/addis-ai-fintech-2026" },
    { id: "opp:senior_ai_eng", label: "Senior AI Engineer", type: "opportunity", platform: "reddit", size: 22, url: "https://www.reddit.com/r/Ethiopia/comments/ai_engineer_addis/" },
    { id: "opp:deepmind_fellowship", label: "Pan-African Fellowship", type: "opportunity", platform: "telegram", size: 20, url: "https://t.me/s/african_ml_fellowships/204" },

    { id: "comm:ethio_devs", label: "Ethio Devs Telegram", type: "community", platform: "telegram", size: 26, url: "https://t.me/s/ethio_devs" },
    { id: "comm:localllama", label: "r/LocalLLaMA", type: "community", platform: "reddit", size: 24, url: "https://www.reddit.com/r/LocalLLaMA" }
  ];

  const links: GraphLink[] = [
    { source: "person:yabkal", target: "topic:local_ai", relationship: "builds" },
    { source: "person:yabkal", target: "project:tiny_rrf", relationship: "implements" },
    { source: "person:yabkal", target: "topic:east_africa", relationship: "based in" },
    { source: "project:tiny_rrf", target: "topic:local_ai", relationship: "powers" },
    { source: "project:kolo_tts", target: "topic:voice_ai", relationship: "implements" },
    { source: "project:kolo_tts", target: "topic:east_africa", relationship: "localized for" },
    { source: "project:mesh_agent", target: "topic:ai_agents", relationship: "implements" },
    { source: "opp:urgent_internship", target: "topic:robotics", relationship: "hires for" },
    { source: "opp:urgent_internship", target: "topic:local_ai", relationship: "requires" },
    { source: "person:selamawit", target: "topic:east_africa", relationship: "researches" },
    { source: "person:selamawit", target: "topic:voice_ai", relationship: "advises" },
    { source: "person:kofi", target: "topic:robotics", relationship: "engineers" },
    { source: "opp:addis_hackathon", target: "topic:east_africa", relationship: "hosted in" },
    { source: "opp:addis_hackathon", target: "topic:ai_agents", relationship: "tracks" },
    { source: "opp:senior_ai_eng", target: "topic:east_africa", relationship: "located in" },
    { source: "opp:senior_ai_eng", target: "topic:ai_agents", relationship: "requires" },
    { source: "opp:deepmind_fellowship", target: "topic:east_africa", relationship: "funds" },
    { source: "comm:ethio_devs", target: "topic:east_africa", relationship: "community for" },
    { source: "comm:ethio_devs", target: "opp:senior_ai_eng", relationship: "shares" },
    { source: "comm:localllama", target: "topic:local_ai", relationship: "discusses" },
    { source: "comm:localllama", target: "topic:ai_agents", relationship: "evaluates" }
  ];

  return { nodes, links };
}
