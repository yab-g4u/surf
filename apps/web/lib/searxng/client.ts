import type {
  SearxngApiResponse,
  SearxngClientResult,
  SearxngHealthResult,
  SearxngSearchParams
} from "./types";

interface CacheEntry {
  expiresAt: number;
  value: SearxngClientResult;
}

export const DEFAULT_SEARXNG_URL = "http://localhost:8080";
const DEFAULT_TIMEOUT_MS = 5000;
const HEALTH_TIMEOUT_MS = 3500;
const DEFAULT_CACHE_TTL_MS = 120_000; // 2 minutes
const MAX_CACHE_ENTRIES = 100;
const MAX_RESULTS_PER_QUERY = 25;

export interface SearxngClientConfig {
  baseUrl?: string;
  timeoutMs?: number;
  cacheTtlMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Validates and normalizes the configured SearXNG base URL.
 * Defaults to http://localhost:8080 when SEARXNG_URL is not set.
 * Passing an explicit empty string disables SearXNG (useful in unit tests).
 * Only http: and https: schemes are permitted.
 */
export function resolveSearxngBaseUrl(explicit?: string): string | null {
  const raw =
    explicit !== undefined
      ? explicit.trim()
      : (process.env.SEARXNG_URL?.trim() || DEFAULT_SEARXNG_URL);

  if (!raw) return null;

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function resolvePositiveInt(val: string | undefined, fallback: number, max: number): number {
  if (!val) return fallback;
  const parsed = Number.parseInt(val, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
}

export class SearxngClient {
  private readonly explicitBaseUrl?: string;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly cache = new Map<string, CacheEntry>();

  constructor(config: SearxngClientConfig = {}) {
    this.explicitBaseUrl = config.baseUrl;
    this.timeoutMs =
      config.timeoutMs ??
      resolvePositiveInt(process.env.SEARXNG_TIMEOUT_MS, DEFAULT_TIMEOUT_MS, 20_000);
    this.cacheTtlMs =
      config.cacheTtlMs ??
      resolvePositiveInt(process.env.SEARXNG_CACHE_TTL_MS, DEFAULT_CACHE_TTL_MS, 3_600_000);
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  public isConfigured(): boolean {
    return resolveSearxngBaseUrl(this.explicitBaseUrl) !== null;
  }

  public getBaseUrl(): string | null {
    return resolveSearxngBaseUrl(this.explicitBaseUrl);
  }

  public clearCache(): void {
    this.cache.clear();
  }

  private buildRequestUrl(baseUrl: string, params: SearxngSearchParams): string {
    const url = new URL(`${baseUrl}/search`);
    url.searchParams.set("q", params.q);
    url.searchParams.set("format", "json");
    if (params.categories && params.categories.length > 0) {
      url.searchParams.set("categories", params.categories.join(","));
    }
    if (params.engines && params.engines.length > 0) {
      url.searchParams.set("engines", params.engines.join(","));
    }
    if (params.time_range) {
      url.searchParams.set("time_range", params.time_range);
    }
    if (params.pageno && params.pageno > 1) {
      url.searchParams.set("pageno", String(params.pageno));
    }
    if (params.language) {
      url.searchParams.set("language", params.language);
    }
    return url.toString();
  }

  private getCached(key: string): SearxngClientResult | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    this.cache.delete(key);
    this.cache.set(key, entry);
    return { ...entry.value, cached: true };
  }

  private setCached(key: string, value: SearxngClientResult): void {
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) this.cache.delete(oldestKey);
    }
    this.cache.set(key, {
      expiresAt: Date.now() + this.cacheTtlMs,
      value
    });
  }

  /**
   * Executes a JSON search against self-hosted SearXNG.
   * Logs outgoing URL, HTTP status, and raw result count on every live call.
   * Never throws or substitutes mock data on failure.
   */
  public async search(params: SearxngSearchParams): Promise<SearxngClientResult> {
    const start = Date.now();
    const baseUrl = resolveSearxngBaseUrl(this.explicitBaseUrl);

    if (!baseUrl) {
      const error = "SearXNG URL is invalid or disabled";
      console.warn(`[searxng] SKIPPED: ${error}`);
      return {
        ok: false,
        results: [],
        cached: false,
        latencyMs: 0,
        rawCount: 0,
        error
      };
    }

    const requestUrl = this.buildRequestUrl(baseUrl, params);
    const cached = this.getCached(requestUrl);
    if (cached) {
      console.info(
        `[searxng] CACHE HIT ${requestUrl} | raw_results=${cached.results.length}`
      );
      return cached;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(requestUrl, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "Surf-Search/1.0 (+local-engineering-discovery)"
        },
        redirect: "error",
        signal: controller.signal
      });

      const latencyMs = Date.now() - start;
      const contentType = response.headers.get("content-type") ?? "";

      if (!response.ok) {
        const error = `HTTP ${response.status}${
          contentType && !contentType.includes("application/json")
            ? ` (received ${contentType.split(";")[0]}, expected application/json from SearXNG)`
            : ""
        }`;
        console.error(
          `[searxng] GET ${requestUrl} -> HTTP ${response.status} | raw_results=0 | ${latencyMs}ms | ${error}`
        );
        return {
          ok: false,
          results: [],
          cached: false,
          latencyMs,
          requestUrl,
          statusCode: response.status,
          rawCount: 0,
          error
        };
      }

      if (contentType && !contentType.toLowerCase().includes("json")) {
        const error = `Expected JSON from SearXNG /search?format=json but received ${contentType.split(";")[0]}`;
        console.error(
          `[searxng] GET ${requestUrl} -> HTTP ${response.status} | raw_results=0 | ${latencyMs}ms | ${error}`
        );
        return {
          ok: false,
          results: [],
          cached: false,
          latencyMs,
          requestUrl,
          statusCode: response.status,
          rawCount: 0,
          error
        };
      }

      const payload = (await response.json()) as SearxngApiResponse;
      const allRaw = Array.isArray(payload?.results) ? payload.results : [];
      const rawResults = allRaw
        .filter((r) => r && typeof r.url === "string")
        .slice(0, MAX_RESULTS_PER_QUERY);

      const unresponsiveEngines = Array.isArray(payload?.unresponsive_engines)
        ? payload.unresponsive_engines.map((pair) => String(pair?.[0] ?? "")).filter(Boolean)
        : undefined;

      console.info(
        `[searxng] GET ${requestUrl} -> HTTP ${response.status} | raw_results=${allRaw.length} | usable=${rawResults.length} | ${latencyMs}ms`
      );

      const result: SearxngClientResult = {
        ok: true,
        results: rawResults,
        cached: false,
        latencyMs,
        requestUrl,
        statusCode: response.status,
        rawCount: allRaw.length,
        unresponsiveEngines
      };

      this.setCached(requestUrl, result);
      return result;
    } catch (err) {
      const latencyMs = Date.now() - start;
      const message =
        err instanceof Error
          ? err.name === "AbortError"
            ? `Request timed out after ${this.timeoutMs}ms`
            : err.message
          : "SearXNG unreachable";

      console.error(
        `[searxng] GET ${requestUrl} -> FAILED (${message}) | raw_results=0 | ${latencyMs}ms`
      );

      return {
        ok: false,
        results: [],
        cached: false,
        latencyMs,
        requestUrl,
        rawCount: 0,
        error: message
      };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Probes the live SearXNG instance and returns structured connection status.
   */
  public async healthCheck(): Promise<SearxngHealthResult> {
    const start = Date.now();
    const checkedAt = new Date().toISOString();
    const baseUrl = resolveSearxngBaseUrl(this.explicitBaseUrl);

    if (!baseUrl) {
      const error = "SEARXNG_URL is not configured or invalid";
      return {
        status: "unreachable",
        ok: false,
        configured: false,
        url: null,
        rawResults: 0,
        latencyMs: 0,
        message: `SearXNG Unreachable: ${error}`,
        error,
        checkedAt
      };
    }

    const probeUrl = `${baseUrl}/search?q=software+engineering&format=json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(this.timeoutMs, HEALTH_TIMEOUT_MS));

    try {
      const response = await this.fetchImpl(probeUrl, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "Surf-Search/1.0 (+health-check)"
        },
        redirect: "error",
        signal: controller.signal
      });
      const latencyMs = Date.now() - start;
      const contentType = response.headers.get("content-type") ?? "";

      if (!response.ok) {
        const error = `HTTP ${response.status} from ${probeUrl}`;
        console.error(`[searxng:health] ${error} (${latencyMs}ms)`);
        return {
          status: "unreachable",
          ok: false,
          configured: true,
          url: baseUrl,
          requestUrl: probeUrl,
          statusCode: response.status,
          contentType: contentType || undefined,
          rawResults: 0,
          latencyMs,
          message: `SearXNG Unreachable: HTTP ${response.status}`,
          error,
          checkedAt
        };
      }

      if (contentType && !contentType.toLowerCase().includes("json")) {
        const error = `Expected JSON response, got ${contentType.split(";")[0]} (check that search.formats includes json in searxng/settings.yml and SEARXNG_URL points to SearXNG)`;
        console.error(`[searxng:health] ${error} (${latencyMs}ms)`);
        return {
          status: "unreachable",
          ok: false,
          configured: true,
          url: baseUrl,
          requestUrl: probeUrl,
          statusCode: response.status,
          contentType,
          rawResults: 0,
          latencyMs,
          message: `SearXNG Unreachable: ${error}`,
          error,
          checkedAt
        };
      }

      const payload = (await response.json()) as SearxngApiResponse;
      const rawResults = Array.isArray(payload?.results) ? payload.results.length : 0;
      const unresponsiveEngines = Array.isArray(payload?.unresponsive_engines)
        ? payload.unresponsive_engines.map((pair) => String(pair?.[0] ?? "")).filter(Boolean)
        : undefined;

      console.info(
        `[searxng:health] GET ${probeUrl} -> HTTP ${response.status} | raw_results=${rawResults} | ${latencyMs}ms`
      );

      return {
        status: "connected",
        ok: true,
        configured: true,
        url: baseUrl,
        requestUrl: probeUrl,
        statusCode: response.status,
        contentType: contentType || "application/json",
        rawResults,
        latencyMs,
        message: "Live SearXNG Connected",
        unresponsiveEngines,
        checkedAt
      };
    } catch (err) {
      const latencyMs = Date.now() - start;
      const error =
        err instanceof Error
          ? err.name === "AbortError"
            ? `Timed out after ${Math.min(this.timeoutMs, HEALTH_TIMEOUT_MS)}ms`
            : err.message
          : "Connection failed";
      console.error(`[searxng:health] GET ${probeUrl} -> FAILED (${error}) | ${latencyMs}ms`);
      return {
        status: "unreachable",
        ok: false,
        configured: true,
        url: baseUrl,
        requestUrl: probeUrl,
        rawResults: 0,
        latencyMs,
        message: `SearXNG Unreachable: ${error}`,
        error,
        checkedAt
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const defaultSearxngClient = new SearxngClient();
