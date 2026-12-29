export type PlatformType = "reddit" | "telegram" | "x" | "devpost" | "linkedin" | "github" | "web";
export type DocumentCategory =
  | "article"
  | "deep-dive"
  | "repo"
  | "project"
  | "paper"
  | "discussion"
  | "tool"
  | "opportunity"
  | "person"
  | "topic";
export type CategoryType = "all" | DocumentCategory;

export type OpportunityStatus = "OPEN" | "CLOSING_SOON" | "CLOSED" | "UPCOMING" | "ROLLING" | "UNKNOWN";

export type OpportunityType =
  | "job"
  | "internship"
  | "fellowship"
  | "hackathon"
  | "competition"
  | "grant"
  | "scholarship"
  | "conference"
  | "event"
  | "application"
  | "other";

export interface OpportunityDetails {
  opportunity_type: OpportunityType;
  organization?: string;
  role_or_title?: string;
  location?: string;
  remote?: boolean;
  application_url?: string;
  status: OpportunityStatus;
  posted_at?: string;
  deadline?: string | null;
  deadline_display?: string | null;
  deadline_timezone?: string;
  deadline_evidence?: string;
  deadline_confidence: "high" | "medium" | "low";
  deadline_year_unclear?: boolean;
  start_date?: string;
  end_date?: string;
  registration_deadline?: string;
  days_remaining?: number | null;
  hours_remaining?: number | null;
  is_actionable: boolean;
  source?: string;
}

export interface MatchBreakdown {
  semanticScore: number; // 0 - 100
  keywordScore: number;  // 0 - 100
  rrfScore: number;
  lexicalRank: number;
  vectorRank: number;
  temporalScore?: number;
  temporalBoost?: number;
  status?: OpportunityStatus;
  deadlineEvidence?: string;
  personalizationBoost?: number;
  matchedTerms: string[];
  reasons: string[];
}

export interface SearchResult {
  id: string;
  platform: PlatformType;
  category: DocumentCategory;
  title: string | null;
  snippet: string;
  body?: string;
  author: string | null;
  author_url: string | null;
  url: string;
  canonical_url?: string;
  created_at: string | null;
  tags: string[];
  score: number;
  match?: MatchBreakdown;
  opportunity?: OpportunityDetails;
  metadata?: Record<string, unknown>;
}

export interface InterpretedChip {
  id: string;
  type: "category" | "tag" | "platform" | "location" | "role" | "intent" | "temporal";
  label: string;
  value: string;
  active: boolean;
}

export interface TemporalIntentInfo {
  isTemporalQuery: boolean;
  actionableOnly: boolean;
  closingSoon: boolean;
  recentlyPosted?: boolean;
  opportunityTypes?: OpportunityType[];
  daysRemainingRange?: { min?: number; max?: number };
  detectedStatus?: OpportunityStatus;
  detectedIntentSummary?: string;
}

export interface SearchResponse {
  query: string;
  interpretedChips: InterpretedChip[];
  temporalIntent?: TemporalIntentInfo;
  total: number;
  results: SearchResult[];
  liveDiscovery?: {
    enabled: boolean;
    ok: boolean;
    fetched: number;
    accepted: number;
    ingested: number;
    cached: boolean;
    latencyMs: number;
    intent?: string;
    requestUrl?: string;
    statusCode?: number;
    statusLabel?: string;
    error?: string;
  };
  debug?: {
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
  };
}

export interface SavedItem {
  id: string;
  result: SearchResult;
  savedAt: string;
  collection: string;
  notes?: string;
}

export interface AskSurfCitation {
  sourceIndex: number;
  id: string;
  title: string;
  platform: PlatformType;
  category: DocumentCategory;
  author: string | null;
  url: string;
  canonicalUrl?: string;
  snippet: string;
}

export interface AskSurfResponse {
  query: string;
  hasAnswer: boolean;
  summary: string;
  bulletPoints: string[];
  citations: AskSurfCitation[];
  synthesizedFromCount: number;
  liveDiscovery?: SearchResponse["liveDiscovery"];
}

export interface SearxngHealthInfo {
  status: "connected" | "unreachable";
  ok: boolean;
  configured: boolean;
  url: string | null;
  requestUrl?: string;
  statusCode?: number;
  contentType?: string;
  rawResults: number;
  latencyMs: number;
  message: string;
  unresponsiveEngines?: string[];
  error?: string;
  checkedAt: string;
}

export interface RadarItem {
  id: string;
  type: "high_match" | "new_hackathon" | "interesting_project" | "emerging_discussion";
  title: string;
  subtitle: string;
  matchPercentage: number;
  reason: string;
  badge: string;
  document: SearchResult;
  deadline?: string;
  prizes?: string;
}

export interface DigestReport {
  date: string;
  summary: string;
  opportunities: SearchResult[];
  discussions: SearchResult[];
  projects: SearchResult[];
  people: SearchResult[];
  missed: SearchResult[];
}

export interface GraphNode {
  id: string;
  label: string;
  type: "person" | "project" | "topic" | "community" | "opportunity";
  platform?: string;
  size: number;
  docId?: string;
  url?: string;
}

export interface GraphLink {
  source: string;
  target: string;
  relationship: string;
}

export interface ConnectedSource {
  id: PlatformType;
  name: string;
  documentCount: number;
  lastSync: string;
  status: "active" | "syncing" | "idle";
  description: string;
}

export interface PersonProfile {
  id: string;
  name: string;
  title: string;
  description: string;
  platforms: PlatformType[];
  location?: string;
  url: string;
  tags: string[];
}


