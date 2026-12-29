import type { PlatformType } from "../../components/types";

export type SearxngTimeRange = "day" | "week" | "month" | "year";

export type SearxngWebCategory = "general" | "news" | "images" | "it";

export type SearxngErrorCode =
  | "NOT_CONFIGURED"
  | "INVALID_URL"
  | "INVALID_QUERY"
  | "TIMEOUT"
  | "HTTP_ERROR"
  | "NON_JSON"
  | "NETWORK_ERROR";

export type QueryIntent =
  | "deep_technical"
  | "open_source_tools"
  | "hackathon"
  | "job"
  | "general_dev";

export type EntityType =
  | "article"
  | "deep-dive"
  | "repo"
  | "project"
  | "paper"
  | "discussion"
  | "tool"
  | "hackathon"
  | "job"
  | "event"
  | "person";

export type DeadlineStatusSlug =
  | "open"
  | "closing-soon"
  | "rolling"
  | "closed"
  | "unknown";

export interface SearxngSearchParams {
  q: string;
  categories?: string[];
  engines?: string[];
  time_range?: SearxngTimeRange;
  pageno?: number;
  language?: string;
  rawQuery: string;
  intent: QueryIntent;
  appliedScopes: string[];
  exclusions: string[];
}

export interface SearxngRawResult {
  url: string;
  title?: string;
  content?: string;
  engine?: string;
  engines?: string[];
  category?: string;
  publishedDate?: string | null;
  score?: number;
  img_src?: string;
  thumbnail_src?: string;
  thumbnail?: string;
  source?: string;
  template?: string;
}

export interface SearxngApiResponse {
  query?: string;
  number_of_results?: number;
  results?: SearxngRawResult[];
  suggestions?: string[];
  unresponsive_engines?: [string, string][];
}

export interface SearxngClientResult {
  ok: boolean;
  results: SearxngRawResult[];
  suggestions?: string[];
  numberOfResults?: number;
  cached: boolean;
  latencyMs: number;
  requestUrl?: string;
  statusCode?: number;
  rawCount?: number;
  errorCode?: SearxngErrorCode;
  error?: string;
  unresponsiveEngines?: string[];
}

export interface SearxngHealthResult {
  status: "unconfigured" | "connected" | "unreachable";
  ok: boolean;
  configured: boolean;
  statusCode?: number;
  rawResults: number;
  latencyMs: number;
  message: string;
  unresponsiveEngines?: string[];
  errorCode?: SearxngErrorCode;
  error?: string;
  checkedAt: string;
}

export interface WebSearchRequest {
  query: string;
  category?: SearxngWebCategory;
  page?: number;
  language?: string;
  limit?: number;
  timeRange?: SearxngTimeRange;
}

export interface NormalizedWebResult {
  id: string;
  title: string;
  url: string;
  sourceDomain: string;
  snippet: string;
  category: SearxngWebCategory;
  engine: string;
  engines: string[];
  publishedDate: string | null;
  score: number | null;
  imageUrl: string | null;
  thumbnailUrl: string | null;
  sourceName: string | null;
}

export interface WebSearchResponse {
  ok: boolean;
  query: string;
  category: SearxngWebCategory;
  page: number;
  limit: number;
  language: string;
  timeRange?: SearxngTimeRange;
  totalReturned: number;
  estimatedTotal: number | null;
  hasMore: boolean;
  results: NormalizedWebResult[];
  suggestions: string[];
  unresponsiveEngines: string[];
  cached: boolean;
  latencyMs: number;
  errorCode?: SearxngErrorCode;
  error?: string;
}

export interface RelevanceResult {
  accepted: boolean;
  canonicalUrl: string;
  score: number;
  reasons: string[];
  rejectedReason?: string;
}

export interface FilteredSearxngResult extends SearxngRawResult {
  canonicalUrl: string;
  relevanceScore: number;
  relevanceReasons: string[];
}

export interface GraphSignals {
  handles: string[];
  organizations: string[];
  techStack: string[];
}

export interface NormalizedSearxngMeta {
  source: PlatformType;
  entityType: EntityType;
  deadlineStatus?: DeadlineStatusSlug;
  canonicalUrl: string;
  graphSignals: GraphSignals;
}

export interface LiveDiscoveryMeta {
  enabled: boolean;
  ok: boolean;
  fetched: number;
  accepted: number;
  ingested: number;
  cached: boolean;
  latencyMs: number;
  intent?: QueryIntent;
  statusCode?: number;
  statusLabel?: string;
  errorCode?: SearxngErrorCode;
  error?: string;
}

export interface IngestionRunReport {
  ok: boolean;
  queriesRun: number;
  totalFetched: number;
  totalAccepted: number;
  inserted: number;
  updated: number;
  embedded: number;
  errors: string[];
  ranAt: string;
}
