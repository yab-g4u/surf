import { CategoryType, OpportunityDetails, PlatformType } from "@/components/types";
import { hasGeminiApiKey, runWithSearchGrounding, GroundedSource } from "./gemini";
import { computeOpportunityStatus, extractOpportunityDetails, getReferenceDate, parseDateString } from "./temporal";
import { isSafeHttpUrl } from "./url-safety";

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

const STOP_WORDS = new Set([
  "i", "me", "my", "can", "still", "to", "for", "with", "at", "least", "the", "a", "an",
  "in", "on", "of", "and", "or", "is", "are", "this", "that", "what", "which", "who",
  "where", "when", "how", "about", "find", "show", "get", "me", "apply", "open", "now",
  "currently", "closing", "soon", "week", "month", "left", "days", "weeks", "latest",
  "recent", "newest", "best", "top", "good", "interesting", "people", "building", "making",
  "around", "any", "some", "from", "by", "into", "over", "under"
]);

export function extractKeywords(rawQuery: string): string {
  const cleaned = rawQuery
    .replace(/"([^"]+)"/g, "$1")
    .replace(/\b(platform|category|author|tag|after|before|status):\S+/gi, "")
    .replace(/(?:^|\s)-\S+/g, "")
    .replace(/[^\w\s+#.-]/g, " ")
    .trim();

  const words = cleaned
    .split(/\s+/)
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w.toLowerCase()));

  return (words.length > 0 ? words : cleaned.split(/\s+/).filter(Boolean))
    .slice(0, 6)
    .join(" ")
    .trim();
}

export function stripHtml(input: string): string {
  return input
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function detectPlatformFromUrl(url: string): PlatformType {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    if (host.includes("reddit.com") || host === "redd.it") return "reddit";
    if (host === "t.me" || host.endsWith(".t.me") || host.includes("telegram.")) return "telegram";
    if (host === "x.com" || host === "twitter.com" || host.endsWith(".x.com")) return "x";
    if (host.includes("devpost.com")) return "devpost";
    if (host.includes("linkedin.com")) return "linkedin";
    if (host.includes("github.com") || host.endsWith(".github.io")) return "github";
    if (host.includes("news.ycombinator.com")) return "hn";
    if (host === "dev.to") return "devto";
    return "web";
  } catch {
    return "web";
  }
}

export function classifyCategory(
  title: string,
  body: string,
  platform: PlatformType,
  requestedCategory?: CategoryType
): DocumentItem["category"] {
  if (requestedCategory && requestedCategory !== "all" && requestedCategory !== "topic") {
    return requestedCategory;
  }
  const lower = `${title} ${body}`.toLowerCase();

  if (platform === "devpost") return "opportunity";
  if (
    /\b(hiring|job|internship|intern|fellowship|hackathon|grant|scholarship|apply by|applications? (?:open|close)|who is hiring|bounty|residency|role)\b/.test(lower)
  ) {
    return "opportunity";
  }
  if (
    platform === "github" ||
    /\b(show hn|open source|repository|github\.com\/[\w-]+\/[\w-]+|release v\d)\b/.test(lower)
  ) {
    return "project";
  }
  if (
    platform === "linkedin" && /\b(profile|engineer|researcher|founder|developer)\b/.test(lower)
  ) {
    return "person";
  }
  return "discussion";
}

function buildGithubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Surf-Developer-Search/1.0"
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 1. Devpost Live Hackathons API
 */
export async function fetchDevpostHackathons(
  rawQuery: string,
  options: { limit?: number; openOnly?: boolean } = {}
): Promise<DocumentItem[]> {
  const limit = options.limit ?? 10;
  const keywords = extractKeywords(rawQuery);
  const params = new URLSearchParams();
  if (keywords) params.set("search", keywords);
  params.set("per_page", String(limit));
  if (options.openOnly) {
    params.append("status[]", "open");
    params.append("status[]", "upcoming");
  }

  const res = await fetchWithTimeout(
    `https://devpost.com/api/hackathons?${params.toString()}`,
    { headers: { "User-Agent": "Surf-Developer-Search/1.0", Accept: "application/json" } },
    8000
  );

  if (!res.ok) {
    throw new Error(`Devpost API returned HTTP ${res.status}`);
  }

  const json = await res.json();
  const hackathons: any[] = Array.isArray(json?.hackathons) ? json.hackathons : [];
  const refDate = getReferenceDate();

  return hackathons
    .filter((h) => isSafeHttpUrl(h?.url))
    .map((h): DocumentItem => {
      const title = stripHtml(String(h.title ?? "Devpost Hackathon"));
      const location = h?.displayed_location?.location ? String(h.displayed_location.location) : "Online";
      const isRemote = /online|global|virtual|remote/i.test(location);
      const prizeText = h?.prize_amount ? stripHtml(String(h.prize_amount)) : "";
      const themes: string[] = Array.isArray(h?.themes)
        ? h.themes.map((t: any) => String(t?.name ?? "").trim()).filter(Boolean)
        : [];
      const org = h?.organization_name ? String(h.organization_name) : "Devpost";
      const periodDates = h?.submission_period_dates ? String(h.submission_period_dates) : "";
      const timeLeft = h?.time_left_to_submission ? String(h.time_left_to_submission) : "";
      const openState = String(h?.open_state ?? "").toLowerCase();

      // Parse end date from "Dec 01, 2026 - Jan 25, 2027"
      let deadlineIso: string | null = null;
      let deadlineDisplay: string | null = timeLeft || periodDates || null;
      let yearUnclear = false;
      let confidence: "high" | "medium" | "low" = "medium";

      if (periodDates) {
        const parts = periodDates.split(/\s*-\s*/);
        const endPart = parts[parts.length - 1]?.trim();
        if (endPart) {
          const parsed = parseDateString(endPart, refDate);
          if (parsed) {
            deadlineIso = parsed.isoString;
            deadlineDisplay = `${parsed.displayString}${timeLeft ? ` (${timeLeft})` : ""}`;
            yearUnclear = parsed.yearUnclear;
            confidence = parsed.yearUnclear ? "low" : "high";
          }
        }
      }

      const computed = computeOpportunityStatus(deadlineIso, false, yearUnclear, undefined, refDate);
      let status = computed.status;
      let isActionable = computed.isActionable;
      if (openState === "ended") {
        status = "CLOSED";
        isActionable = false;
      } else if (openState === "upcoming") {
        status = "UPCOMING";
        isActionable = true;
      } else if (openState === "open" && status === "UNKNOWN") {
        status = "OPEN";
        isActionable = true;
      }

      const registrations = typeof h?.registrations_count === "number" ? h.registrations_count : undefined;
      const bodyParts = [
        `${org} hackathon (${location}).`,
        prizeText && prizeText !== "$0" ? `Prizes: ${prizeText}.` : "",
        periodDates ? `Submission period: ${periodDates}.` : "",
        timeLeft ? `Status: ${timeLeft}.` : "",
        registrations ? `${registrations.toLocaleString()} registered builders.` : "",
        themes.length > 0 ? `Themes: ${themes.join(", ")}.` : ""
      ].filter(Boolean);

      const opportunity: OpportunityDetails = {
        opportunity_type: "hackathon",
        organization: org,
        role_or_title: title,
        location,
        remote: isRemote,
        application_url: h.url,
        status,
        deadline: deadlineIso,
        deadline_display: deadlineDisplay,
        deadline_evidence: periodDates || timeLeft || `Devpost status: ${openState || "listed"}`,
        deadline_confidence: confidence,
        deadline_year_unclear: yearUnclear,
        days_remaining: computed.daysRemaining,
        hours_remaining: computed.hoursRemaining,
        is_actionable: isActionable,
        source: "devpost_api"
      };

      return {
        id: `devpost:${h.id}`,
        platform: "devpost",
        category: "opportunity",
        title,
        body: bodyParts.join(" "),
        author: org,
        author_url: null,
        url: String(h.url),
        created_at: refDate.toISOString(),
        tags: ["Hackathon", ...themes.slice(0, 4)],
        metadata: {
          location,
          remote: isRemote,
          prizes: prizeText && prizeText !== "$0" ? prizeText : undefined,
          registrations,
          open_state: openState,
          deadline: periodDates || undefined
        },
        opportunity
      };
    });
}

const githubCache = new Map<string, { ts: number; docs: DocumentItem[] }>();
const GITHUB_CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * 2. GitHub Live Repositories Search API (cached 5m to respect unauthenticated IP limits)
 */
export async function fetchGitHubRepos(rawQuery: string, limit = 8): Promise<DocumentItem[]> {
  const keywords = extractKeywords(rawQuery) || "ai agents";
  const cacheKey = `repo:${keywords.toLowerCase()}:${limit}`;
  const cached = githubCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < GITHUB_CACHE_TTL_MS) {
    return cached.docs;
  }

  const params = new URLSearchParams({
    q: keywords,
    sort: "stars",
    order: "desc",
    per_page: String(limit)
  });

  const res = await fetchWithTimeout(
    `https://api.github.com/search/repositories?${params.toString()}`,
    { headers: buildGithubHeaders() },
    8000
  );

  if (!res.ok) {
    throw new Error(`GitHub Repos API returned HTTP ${res.status}`);
  }

  const json = await res.json();
  const items: any[] = Array.isArray(json?.items) ? json.items : [];

  const docs = items
    .filter((repo) => isSafeHttpUrl(repo?.html_url))
    .map((repo): DocumentItem => {
      const topics: string[] = Array.isArray(repo?.topics) ? repo.topics.slice(0, 5) : [];
      const language = repo?.language ? String(repo.language) : undefined;
      const description = repo?.description ? String(repo.description) : "Open-source GitHub repository.";
      const stars = typeof repo?.stargazers_count === "number" ? repo.stargazers_count : 0;
      const forks = typeof repo?.forks_count === "number" ? repo.forks_count : 0;

      return {
        id: `github:repo:${repo.id}`,
        platform: "github",
        category: "project",
        title: String(repo.full_name ?? repo.name),
        body: `${description}${language ? ` Built with ${language}.` : ""} ${stars.toLocaleString()} stars · ${forks.toLocaleString()} forks.`,
        author: repo?.owner?.login ? String(repo.owner.login) : null,
        author_url: isSafeHttpUrl(repo?.owner?.html_url) ? String(repo.owner.html_url) : null,
        url: String(repo.html_url),
        created_at: String(repo?.pushed_at ?? repo?.updated_at ?? repo?.created_at ?? getReferenceDate().toISOString()),
        tags: [
          "Open Source",
          ...(language ? [language] : []),
          ...topics.slice(0, 3)
        ],
        metadata: {
          stars,
          forks,
          language,
          open_issues: repo?.open_issues_count,
          license: repo?.license?.spdx_id
        }
      };
    });

  githubCache.set(cacheKey, { ts: Date.now(), docs });
  return docs;
}

/**
 * 3. GitHub Live Developers/Users Search API (cached 5m)
 */
export async function fetchGitHubUsers(rawQuery: string, limit = 8): Promise<DocumentItem[]> {
  const keywords = extractKeywords(rawQuery) || "ai developer";
  const cacheKey = `user:${keywords.toLowerCase()}:${limit}`;
  const cached = githubCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < GITHUB_CACHE_TTL_MS) {
    return cached.docs;
  }

  const params = new URLSearchParams({
    q: keywords,
    per_page: String(limit)
  });

  const res = await fetchWithTimeout(
    `https://api.github.com/search/users?${params.toString()}`,
    { headers: buildGithubHeaders() },
    8000
  );

  if (!res.ok) {
    throw new Error(`GitHub Users API returned HTTP ${res.status}`);
  }

  const json = await res.json();
  const items: any[] = Array.isArray(json?.items) ? json.items : [];

  const docs = items
    .filter((u) => isSafeHttpUrl(u?.html_url))
    .map((u): DocumentItem => ({
      id: `github:user:${u.id}`,
      platform: "github",
      category: "person",
      title: String(u.login),
      body: `GitHub ${u.type === "Organization" ? "organization" : "developer"} profile (@${u.login}) matched for “${keywords}”.`,
      author: String(u.login),
      author_url: String(u.html_url),
      url: String(u.html_url),
      created_at: getReferenceDate().toISOString(),
      tags: ["Developer", u.type === "Organization" ? "Org" : "GitHub", ...keywords.split(/\s+/).slice(0, 2)],
      metadata: {
        type: u.type,
        avatar_url: isSafeHttpUrl(u.avatar_url) ? u.avatar_url : undefined
      }
    }));

  githubCache.set(cacheKey, { ts: Date.now(), docs });
  return docs;
}

/**
 * 4. Hacker News Algolia Live Search API
 */
export async function fetchHackerNews(
  rawQuery: string,
  options: { limit?: number; latest?: boolean } = {}
): Promise<DocumentItem[]> {
  const limit = options.limit ?? 10;
  const keywords = extractKeywords(rawQuery);
  const endpoint = options.latest
    ? "https://hn.algolia.com/api/v1/search_by_date"
    : "https://hn.algolia.com/api/v1/search";

  const params = new URLSearchParams({
    tags: "story",
    hitsPerPage: String(limit)
  });
  if (keywords) params.set("query", keywords);

  const res = await fetchWithTimeout(`${endpoint}?${params.toString()}`, {
    headers: { "User-Agent": "Surf-Developer-Search/1.0" }
  }, 8000);

  if (!res.ok) {
    throw new Error(`Hacker News API returned HTTP ${res.status}`);
  }

  const json = await res.json();
  const hits: any[] = Array.isArray(json?.hits) ? json.hits : [];
  const refDate = getReferenceDate();

  return hits
    .map((hit): DocumentItem | null => {
      const hnUrl = `https://news.ycombinator.com/item?id=${hit.objectID}`;
      const targetUrl = isSafeHttpUrl(hit?.url) ? String(hit.url) : hnUrl;
      const title = stripHtml(String(hit?.title ?? "")).trim();
      if (!title) return null;

      const storyText = hit?.story_text ? stripHtml(String(hit.story_text)) : "";
      const points = typeof hit?.points === "number" ? hit.points : 0;
      const comments = typeof hit?.num_comments === "number" ? hit.num_comments : 0;
      const body = storyText
        ? storyText.slice(0, 420)
        : `Hacker News discussion with ${points} points and ${comments} comments by ${hit.author ?? "community"}.`;

      const category = classifyCategory(title, body, "hn");
      const createdAt = hit?.created_at ? String(hit.created_at) : refDate.toISOString();
      const opportunity = category === "opportunity"
        ? extractOpportunityDetails(title, body, category, { posted_at: createdAt, source: "hacker_news" }, refDate)
        : undefined;

      const tags = ["HN"];
      if (/^show hn/i.test(title)) tags.push("Show HN");
      if (/^ask hn/i.test(title)) tags.push("Ask HN");
      if (/hiring/i.test(title)) tags.push("Hiring");
      if (category === "project") tags.push("Project");

      return {
        id: `hn:${hit.objectID}`,
        platform: "hn",
        category,
        title,
        body,
        author: hit?.author ? String(hit.author) : null,
        author_url: hit?.author ? `https://news.ycombinator.com/user?id=${encodeURIComponent(String(hit.author))}` : null,
        url: targetUrl,
        created_at: createdAt,
        tags,
        metadata: {
          points,
          comments,
          hn_discussion_url: hnUrl
        },
        opportunity
      };
    })
    .filter((d): d is DocumentItem => d !== null);
}

/**
 * 5. DEV.to Live Developer Articles API
 */
export async function fetchDevToArticles(rawQuery: string, limit = 8): Promise<DocumentItem[]> {
  const keywords = extractKeywords(rawQuery);
  const firstTag = keywords
    .toLowerCase()
    .split(/\s+/)
    .find((w) => /^[a-z0-9]+$/.test(w) && w.length >= 2);

  const params = new URLSearchParams({ per_page: String(limit) });
  if (firstTag) params.set("tag", firstTag);

  const res = await fetchWithTimeout(
    `https://dev.to/api/articles?${params.toString()}`,
    { headers: { "User-Agent": "Surf-Developer-Search/1.0", Accept: "application/json" } },
    8000
  );

  if (!res.ok) {
    throw new Error(`DEV.to API returned HTTP ${res.status}`);
  }

  const articles: any[] = await res.json();
  if (!Array.isArray(articles)) return [];

  return articles
    .filter((a) => isSafeHttpUrl(a?.url))
    .map((a): DocumentItem => {
      const tags: string[] = Array.isArray(a?.tag_list) ? a.tag_list.slice(0, 4) : [];
      const title = stripHtml(String(a.title ?? "DEV.to Article"));
      const body = stripHtml(String(a.description ?? "")).trim() ||
        `Developer article on DEV.to by ${a?.user?.name ?? a?.user?.username ?? "author"}.`;

      return {
        id: `devto:${a.id}`,
        platform: "devto",
        category: classifyCategory(title, body, "devto"),
        title,
        body,
        author: a?.user?.name ? String(a.user.name) : (a?.user?.username ? String(a.user.username) : null),
        author_url: a?.user?.username ? `https://dev.to/${encodeURIComponent(String(a.user.username))}` : null,
        url: String(a.url),
        created_at: String(a?.published_timestamp ?? getReferenceDate().toISOString()),
        tags: tags.length > 0 ? tags : ["DEV.to"],
        metadata: {
          reactions: a?.public_reactions_count,
          comments: a?.comments_count,
          reading_time_minutes: a?.reading_time_minutes
        }
      };
    });
}

/**
 * 6. Live Web Search via Gemini Google Search Grounding
 * Covers Reddit, X, LinkedIn, Telegram public channels, job boards, fellowships, internships, and the open developer web.
 */
export async function fetchWebGroundedResults(
  rawQuery: string,
  options: {
    platform?: string;
    category?: CategoryType;
    limit?: number;
  } = {}
): Promise<DocumentItem[]> {
  if (!hasGeminiApiKey()) {
    throw new Error("GEMINI_API_KEY is not configured for live web search grounding.");
  }

  const trimmed = rawQuery.trim();
  if (!trimmed) return [];

  const todayStr = getReferenceDate().toISOString().slice(0, 10);
  const siteFilterMap: Record<string, string> = {
    reddit: "site:reddit.com",
    telegram: "site:t.me",
    x: "site:x.com OR site:twitter.com",
    linkedin: "site:linkedin.com",
    devpost: "site:devpost.com",
    github: "site:github.com",
    hn: "site:news.ycombinator.com",
    devto: "site:dev.to"
  };
  const siteHint = options.platform && siteFilterMap[options.platform]
    ? ` Focus specifically on ${siteFilterMap[options.platform]}.`
    : " Include relevant results across developer communities (Reddit, GitHub, Devpost, LinkedIn, X, Telegram public channels, Hacker News, official job/internship/hackathon pages).";

  const categoryHint = options.category && options.category !== "all"
    ? ` Prioritize ${options.category} results.`
    : "";

  const prompt = [
    `Today is ${todayStr}. Perform a live web search for: "${trimmed}".${siteHint}${categoryHint}`,
    `Return up to ${options.limit ?? 8} distinct, real, current findings directly from your search results.`,
    `Format EACH item as a single line using pipe separators exactly like:`,
    `ITEM | <Title> | <Concise 1-2 sentence summary including any explicit deadline, location, compensation, or open/closed status> | <Author or Organization> | <Tags comma-separated>`,
    `Do not invent URLs, fake deadlines, or fabricated entries. Only report items supported by your live search results.`
  ].join("\n");

  const { text, sources } = await runWithSearchGrounding(
    prompt,
    "You are a factual web search index extractor. Report only real findings grounded in live Google Search results with accurate dates and details."
  );

  const refDate = getReferenceDate();
  const parsedLines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter((line) => line.toUpperCase().startsWith("ITEM |"));

  const items: DocumentItem[] = [];
  const usedUrls = new Set<string>();

  const matchSourceForLine = (title: string, summary: string, fallbackIndex: number): GroundedSource | undefined => {
    const tokens = `${title} ${summary}`
      .toLowerCase()
      .split(/\W+/)
      .filter((t) => t.length >= 4 && !STOP_WORDS.has(t));

    let best: GroundedSource | undefined;
    let bestScore = 0;

    for (const src of sources) {
      if (usedUrls.has(src.url)) continue;
      const hay = `${src.title} ${src.domain} ${src.url}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score++;
      }
      if (score > bestScore) {
        bestScore = score;
        best = src;
      }
    }

    if (best && bestScore > 0) return best;
    const candidate = sources[fallbackIndex];
    if (candidate && !usedUrls.has(candidate.url)) return candidate;
    return sources.find((s) => !usedUrls.has(s.url));
  };

  parsedLines.forEach((line, idx) => {
    const parts = line.split("|").map((p) => p.trim());
    const title = parts[1] || "";
    const summary = parts[2] || "";
    const author = parts[3] || null;
    const rawTags = parts[4] || "";
    if (!title || !summary) return;

    const matchedSource = matchSourceForLine(title, summary, idx);
    if (!matchedSource || !isSafeHttpUrl(matchedSource.url)) return;
    usedUrls.add(matchedSource.url);

    const platform = detectPlatformFromUrl(matchedSource.url);
    const category = classifyCategory(title, summary, platform, options.category);
    const tags = rawTags
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t.length > 0 && t.length <= 28)
      .slice(0, 5);

    const opportunity = category === "opportunity"
      ? extractOpportunityDetails(title, summary, category, { source: "google_search" }, refDate)
      : undefined;

    items.push({
      id: `web:${platform}:${hashSimple(matchedSource.url)}`,
      platform,
      category,
      title,
      body: summary,
      author: author && author !== "N/A" && author !== "Unknown" ? author : matchedSource.domain,
      author_url: null,
      url: matchedSource.url,
      created_at: refDate.toISOString(),
      tags: tags.length > 0 ? tags : [platform.toUpperCase()],
      metadata: {
        domain: matchedSource.domain,
        source: "google_search_grounding"
      },
      opportunity
    });
  });

  // Include any remaining verified url_citation sources directly so zero grounded citations are lost
  for (const src of sources) {
    if (usedUrls.has(src.url) || items.length >= (options.limit ?? 10)) continue;
    usedUrls.add(src.url);
    const platform = detectPlatformFromUrl(src.url);
    const category = classifyCategory(src.title, src.domain, platform, options.category);
    items.push({
      id: `web:${platform}:${hashSimple(src.url)}`,
      platform,
      category,
      title: src.title || src.domain,
      body: `Live search result from ${src.domain} matching “${trimmed}”.`,
      author: src.domain,
      author_url: null,
      url: src.url,
      created_at: refDate.toISOString(),
      tags: [platform.toUpperCase(), "Web"],
      metadata: {
        domain: src.domain,
        source: "google_search_grounding"
      }
    });
  }

  return items;
}

/**
 * 7. Remotive Live Remote Jobs API (free, no API key required)
 */
export async function fetchRemotiveJobs(rawQuery: string, limit = 8): Promise<DocumentItem[]> {
  const keywords = extractKeywords(rawQuery) || "developer";
  const params = new URLSearchParams({
    search: keywords,
    limit: String(limit)
  });

  const res = await fetchWithTimeout(
    `https://remotive.com/api/remote-jobs?${params.toString()}`,
    { headers: { "User-Agent": "Surf-Developer-Search/1.0", Accept: "application/json" } },
    8000
  );

  if (!res.ok) {
    throw new Error(`Remotive Jobs API returned HTTP ${res.status}`);
  }

  const json = await res.json();
  const jobs: any[] = Array.isArray(json?.jobs) ? json.jobs.slice(0, limit) : [];
  const refDate = getReferenceDate();

  return jobs
    .filter((j) => isSafeHttpUrl(j?.url))
    .map((j): DocumentItem => {
      const title = stripHtml(String(j.title ?? "Remote Role"));
      const company = stripHtml(String(j.company_name ?? "Company"));
      const loc = stripHtml(String(j.candidate_required_location ?? "Remote"));
      const salary = j?.salary ? stripHtml(String(j.salary)) : undefined;
      const descText = stripHtml(String(j.description ?? "")).slice(0, 380);
      const postedAt = j?.publication_date ? new Date(String(j.publication_date)).toISOString() : refDate.toISOString();
      const jobType = j?.job_type ? String(j.job_type).replace(/_/g, " ") : "remote";
      const tags = Array.isArray(j?.tags) ? j.tags.map(String).slice(0, 4) : [];

      const opportunity: OpportunityDetails = {
        opportunity_type: /intern/i.test(title) ? "internship" : "job",
        organization: company,
        role_or_title: title,
        location: loc,
        remote: true,
        application_url: String(j.url),
        status: "ROLLING",
        posted_at: postedAt,
        deadline: null,
        deadline_display: "Rolling applications",
        deadline_evidence: `Listed live on Remotive (${postedAt.slice(0, 10)})`,
        deadline_confidence: "medium",
        days_remaining: null,
        hours_remaining: null,
        is_actionable: true,
        source: "remotive_api"
      };

      return {
        id: `jobs:remotive:${j.id}`,
        platform: "jobs",
        category: "opportunity",
        title: `${title} — ${company}`,
        body: descText || `${company} is hiring (${jobType}, ${loc}).`,
        author: company,
        author_url: null,
        url: String(j.url),
        created_at: postedAt,
        tags: ["Job", "Remote", ...tags].slice(0, 5),
        metadata: {
          location: loc,
          remote: true,
          compensation: salary || undefined,
          job_type: jobType,
          source: "remotive_api"
        },
        opportunity
      };
    });
}

/**
 * 8. Stack Exchange / Stack Overflow Live Search API
 */
export async function fetchStackOverflow(rawQuery: string, limit = 8): Promise<DocumentItem[]> {
  const keywords = extractKeywords(rawQuery) || "ai agents";
  const params = new URLSearchParams({
    order: "desc",
    sort: "relevance",
    q: keywords,
    site: "stackoverflow",
    pagesize: String(limit)
  });

  const res = await fetchWithTimeout(
    `https://api.stackexchange.com/2.3/search/advanced?${params.toString()}`,
    { headers: { "User-Agent": "Surf-Developer-Search/1.0", Accept: "application/json" } },
    8000
  );

  if (!res.ok) {
    throw new Error(`Stack Overflow API returned HTTP ${res.status}`);
  }

  const json = await res.json();
  const items: any[] = Array.isArray(json?.items) ? json.items : [];
  const refDate = getReferenceDate();

  return items
    .filter((q) => isSafeHttpUrl(q?.link))
    .map((q): DocumentItem => {
      const title = stripHtml(String(q.title ?? "Stack Overflow Question"));
      const score = typeof q?.score === "number" ? q.score : 0;
      const answers = typeof q?.answer_count === "number" ? q.answer_count : 0;
      const tags: string[] = Array.isArray(q?.tags) ? q.tags.map(String).slice(0, 4) : [];
      const createdAt = typeof q?.creation_date === "number"
        ? new Date(q.creation_date * 1000).toISOString()
        : refDate.toISOString();

      return {
        id: `so:${q.question_id}`,
        platform: "stackoverflow",
        category: "discussion",
        title,
        body: `Stack Overflow Q&A · ${score} votes · ${answers} answers${q.is_answered ? " (answered)" : ""}. Tags: ${tags.join(", ")}.`,
        author: q?.owner?.display_name ? stripHtml(String(q.owner.display_name)) : null,
        author_url: isSafeHttpUrl(q?.owner?.link) ? String(q.owner.link) : null,
        url: String(q.link),
        created_at: createdAt,
        tags: tags.length > 0 ? tags : ["Stack Overflow"],
        metadata: {
          points: score,
          comments: answers,
          is_answered: Boolean(q?.is_answered)
        }
      };
    });
}

/**
 * 9. arXiv Live Research Papers API
 */
export async function fetchArxivPapers(rawQuery: string, limit = 6): Promise<DocumentItem[]> {
  const keywords = extractKeywords(rawQuery) || "artificial intelligence";
  const searchQuery = `all:${keywords.replace(/\s+/g, "+AND+all:")}`;
  const res = await fetchWithTimeout(
    `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(searchQuery).replace(/%2B/g, "+")}&sortBy=submittedDate&sortOrder=descending&max_results=${limit}`,
    { headers: { "User-Agent": "Surf-Developer-Search/1.0" } },
    8000
  );

  if (!res.ok) {
    throw new Error(`arXiv API returned HTTP ${res.status}`);
  }

  const xml = await res.text();
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  const refDate = getReferenceDate();

  return entries
    .map((entry): DocumentItem | null => {
      const idMatch = entry.match(/<id>([^<]+)<\/id>/);
      const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
      const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);
      const publishedMatch = entry.match(/<published>([^<]+)<\/published>/);
      const authorMatches = Array.from(entry.matchAll(/<name>([^<]+)<\/name>/g)).map((m) => m[1].trim());
      const categoryMatches = Array.from(entry.matchAll(/<category[^>]*term="([^"]+)"/g)).map((m) => m[1].trim());

      const url = idMatch?.[1]?.trim() ?? "";
      if (!isSafeHttpUrl(url)) return null;

      const title = stripHtml(titleMatch?.[1] ?? "arXiv Preprint");
      const summary = stripHtml(summaryMatch?.[1] ?? "").slice(0, 420);
      const author = authorMatches.slice(0, 3).join(", ") || "arXiv";
      const createdAt = publishedMatch?.[1]?.trim() ?? refDate.toISOString();

      return {
        id: `arxiv:${hashSimple(url)}`,
        platform: "arxiv",
        category: "discussion",
        title,
        body: summary || `Research paper by ${author}.`,
        author,
        author_url: null,
        url,
        created_at: createdAt,
        tags: ["Research", "arXiv", ...categoryMatches.slice(0, 2)],
        metadata: {
          authors_count: authorMatches.length,
          source: "arxiv_api"
        }
      };
    })
    .filter((d): d is DocumentItem => d !== null);
}

/**
 * 10. npm Registry Live Packages Search API
 */
export async function fetchNpmPackages(rawQuery: string, limit = 6): Promise<DocumentItem[]> {
  const keywords = extractKeywords(rawQuery) || "ai agents";
  const params = new URLSearchParams({
    text: keywords,
    size: String(limit)
  });

  const res = await fetchWithTimeout(
    `https://registry.npmjs.org/-/v1/search?${params.toString()}`,
    { headers: { "User-Agent": "Surf-Developer-Search/1.0", Accept: "application/json" } },
    8000
  );

  if (!res.ok) {
    throw new Error(`npm Registry API returned HTTP ${res.status}`);
  }

  const json = await res.json();
  const objects: any[] = Array.isArray(json?.objects) ? json.objects : [];
  const refDate = getReferenceDate();

  return objects
    .map((obj): DocumentItem | null => {
      const pkg = obj?.package;
      const npmLink = pkg?.links?.npm || (pkg?.name ? `https://www.npmjs.com/package/${pkg.name}` : "");
      if (!isSafeHttpUrl(npmLink)) return null;

      const name = String(pkg.name ?? "npm package");
      const desc = pkg.description ? stripHtml(String(pkg.description)) : "Open-source npm package.";
      const monthlyDownloads = typeof obj?.downloads?.monthly === "number" ? obj.downloads.monthly : undefined;
      const keywordsList: string[] = Array.isArray(pkg?.keywords) ? pkg.keywords.map(String).slice(0, 3) : [];
      const version = pkg?.version ? `v${pkg.version}` : "";

      return {
        id: `npm:${name}`,
        platform: "npm",
        category: "project",
        title: `${name}${version ? ` (${version})` : ""}`,
        body: `${desc}${monthlyDownloads ? ` · ${monthlyDownloads.toLocaleString()} monthly downloads.` : ""}`,
        author: pkg?.publisher?.username ? String(pkg.publisher.username) : null,
        author_url: isSafeHttpUrl(pkg?.links?.repository) ? String(pkg.links.repository) : null,
        url: isSafeHttpUrl(pkg?.links?.repository) ? String(pkg.links.repository) : npmLink,
        created_at: String(pkg?.date ?? obj?.updated ?? refDate.toISOString()),
        tags: ["npm", "Open Source", ...keywordsList].slice(0, 5),
        metadata: {
          version: pkg?.version,
          downloads_monthly: monthlyDownloads,
          npm_url: npmLink
        }
      };
    })
    .filter((d): d is DocumentItem => d !== null);
}

function hashSimple(str: string): string {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) ^ str.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}
