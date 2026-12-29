import { buildSearxngQuery, BuildQueryOptions } from "./queryBuilder";
import { filterAndDeduplicateResults, DEFAULT_MIN_RELEVANCE_SCORE } from "./relevanceFilter";
import { normalizeSearxngResult, NormalizedSearxngDocument } from "./normalizer";
import { defaultSearxngClient, SearxngClient } from "./client";
import type { IngestionRunReport, LiveDiscoveryMeta } from "./types";
import { REFERENCE_DATE } from "../temporal";

export const DEFAULT_RADAR_QUERIES = [
  "distributed consensus raft vs paxos implementation",
  "vllm vs sglang inference throughput benchmarks",
  "open source rust vector database github",
  "AI engineering hackathons",
  "software engineer backend systems postmortem architecture"
] as const;

export interface DiscoveryIngestOptions extends BuildQueryOptions {
  client?: SearxngClient;
  minRelevanceScore?: number;
  existingCanonicalUrls?: Set<string>;
  onDocuments?: (docs: NormalizedSearxngDocument[]) => {
    inserted: number;
    updated: number;
    embedded: number;
  };
  referenceDate?: Date;
}

export interface DiscoveryIngestResult {
  meta: LiveDiscoveryMeta;
  documents: NormalizedSearxngDocument[];
}

/**
 * Runs a single domain-scoped SearXNG query -> relevance filter -> normalizer
 * (with local 384-dim embeddings) -> optional upsert into Surf's local store.
 * Surfaces exact HTTP/connection errors transparently without ever substituting mock data.
 */
export async function discoverAndIngest(
  rawQuery: string,
  options: DiscoveryIngestOptions = {}
): Promise<DiscoveryIngestResult> {
  const client = options.client ?? defaultSearxngClient;
  const trimmed = rawQuery.trim();

  if (!trimmed || !client.isConfigured()) {
    const error = !trimmed
      ? "Empty query"
      : "SEARXNG_BASE_URL is not configured. Set SEARXNG_BASE_URL in your server environment.";
    return {
      meta: {
        enabled: client.isConfigured(),
        ok: false,
        fetched: 0,
        accepted: 0,
        ingested: 0,
        cached: false,
        latencyMs: 0,
        statusLabel: client.isConfigured() ? "0 live matches" : "SearXNG Not Configured",
        errorCode: !trimmed ? "INVALID_QUERY" : "NOT_CONFIGURED",
        error
      },
      documents: []
    };
  }

  const params = buildSearxngQuery(trimmed, {
    platform: options.platform,
    category: options.category,
    timeRange: options.timeRange,
    pageno: options.pageno,
    engines: options.engines,
    categories: options.categories,
    language: options.language
  });

  const response = await client.search(params);
  if (!response.ok) {
    const errorMsg = response.error ?? "Unknown SearXNG error";
    const isUnconfigured = response.errorCode === "NOT_CONFIGURED";
    return {
      meta: {
        enabled: !isUnconfigured,
        ok: false,
        fetched: 0,
        accepted: 0,
        ingested: 0,
        cached: response.cached,
        latencyMs: response.latencyMs,
        intent: params.intent,
        statusCode: response.statusCode,
        statusLabel: isUnconfigured
          ? "SearXNG Not Configured"
          : `SearXNG Unreachable: ${errorMsg}`,
        errorCode: response.errorCode,
        error: errorMsg
      },
      documents: []
    };
  }

  const filtered = filterAndDeduplicateResults(response.results, {
    minScore: options.minRelevanceScore ?? DEFAULT_MIN_RELEVANCE_SCORE,
    existingCanonicalUrls: options.existingCanonicalUrls
  });

  const refDate = options.referenceDate ?? REFERENCE_DATE;
  const normalized = filtered.map((item) => normalizeSearxngResult(item, refDate));

  let ingested = 0;
  if (normalized.length > 0 && options.onDocuments) {
    const stats = options.onDocuments(normalized);
    ingested = stats.inserted + stats.updated;
  }

  const statusLabel =
    response.results.length === 0 || filtered.length === 0
      ? "0 live matches"
      : "Live SearXNG Connected";

  return {
    meta: {
      enabled: true,
      ok: true,
      fetched: response.results.length,
      accepted: filtered.length,
      ingested,
      cached: response.cached,
      latencyMs: response.latencyMs,
      intent: params.intent,
      statusCode: response.statusCode,
      statusLabel
    },
    documents: normalized
  };
}

export interface RadarIngestionOptions {
  queries?: string[];
  client?: SearxngClient;
  existingCanonicalUrls?: Set<string>;
  onDocuments?: DiscoveryIngestOptions["onDocuments"];
  minRelevanceScore?: number;
}

/**
 * Executes saved Radar / Digest discovery queries through SearXNG and
 * persists high-signal developer matches into Surf's local index.
 */
export async function runRadarIngestionBatch(
  options: RadarIngestionOptions = {}
): Promise<IngestionRunReport> {
  const queries =
    options.queries && options.queries.length > 0
      ? options.queries.slice(0, 10)
      : [...DEFAULT_RADAR_QUERIES];

  let totalFetched = 0;
  let totalAccepted = 0;
  let inserted = 0;
  let updated = 0;
  let embedded = 0;
  const errors: string[] = [];

  const seenUrls = new Set<string>(options.existingCanonicalUrls ?? []);

  for (const query of queries) {
    const res = await discoverAndIngest(query, {
      client: options.client,
      timeRange: "month",
      minRelevanceScore: options.minRelevanceScore,
      existingCanonicalUrls: seenUrls,
      onDocuments: (docs) => {
        for (const doc of docs) seenUrls.add(doc.url);
        if (options.onDocuments) {
          const stats = options.onDocuments(docs);
          inserted += stats.inserted;
          updated += stats.updated;
          embedded += stats.embedded;
          return stats;
        }
        return { inserted: 0, updated: 0, embedded: 0 };
      }
    });

    totalFetched += res.meta.fetched;
    totalAccepted += res.meta.accepted;
    if (!res.meta.ok && res.meta.error) {
      errors.push(`${query}: ${res.meta.error}`);
    }
  }

  return {
    ok: errors.length < queries.length,
    queriesRun: queries.length,
    totalFetched,
    totalAccepted,
    inserted,
    updated,
    embedded,
    errors,
    ranAt: new Date().toISOString()
  };
}

const DEFAULT_INGEST_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const MIN_INGEST_INTERVAL_MS = 60 * 1000; // 1 minute safety floor

interface SchedulerState {
  timer: ReturnType<typeof setInterval> | null;
  running: boolean;
  lastRun: IngestionRunReport | null;
}

const globalForSearxng = globalThis as typeof globalThis & {
  __surfSearxngScheduler?: SchedulerState;
};

function getSchedulerState(): SchedulerState {
  if (!globalForSearxng.__surfSearxngScheduler) {
    globalForSearxng.__surfSearxngScheduler = {
      timer: null,
      running: false,
      lastRun: null
    };
  }
  return globalForSearxng.__surfSearxngScheduler;
}

export function getIngestionSchedulerStatus() {
  const state = getSchedulerState();
  return {
    configured: defaultSearxngClient.isConfigured(),
    scheduled: state.timer !== null,
    running: state.running,
    lastRun: state.lastRun
  };
}

/**
 * Starts the periodic background ingestion worker (idempotent across reloads).
 * Only activates when SEARXNG_URL is configured.
 */
export function ensureSearxngScheduler(
  runJob: () => Promise<IngestionRunReport>
): boolean {
  if (!defaultSearxngClient.isConfigured()) return false;
  const state = getSchedulerState();
  if (state.timer !== null) return true;

  const rawInterval = Number.parseInt(
    process.env.SEARXNG_INGEST_INTERVAL_MS ?? "",
    10
  );
  const intervalMs =
    Number.isFinite(rawInterval) && rawInterval >= MIN_INGEST_INTERVAL_MS
      ? rawInterval
      : DEFAULT_INGEST_INTERVAL_MS;

  const execute = async () => {
    if (state.running) return;
    state.running = true;
    try {
      state.lastRun = await runJob();
    } catch {
      // Never crash the Node process on background ingestion failure
    } finally {
      state.running = false;
    }
  };

  state.timer = setInterval(execute, intervalMs);
  if (typeof state.timer.unref === "function") {
    state.timer.unref();
  }
  return true;
}
