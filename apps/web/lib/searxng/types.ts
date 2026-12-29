import type { PlatformType } from "../../components/types";

export type SearxngTimeRange = "day" | "week" | "month" | "year";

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
  cached: boolean;
  latencyMs: number;
  requestUrl?: string;
  statusCode?: number;
  rawCount?: number;
  error?: string;
  unresponsiveEngines?: string[];
}

export interface SearxngHealthResult {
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
  requestUrl?: string;
  statusCode?: number;
  statusLabel?: string;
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
