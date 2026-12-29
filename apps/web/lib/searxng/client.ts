import type {
  SearxngApiResponse,
  SearxngClientResult,
  SearxngErrorCode,
  SearxngHealthResult,
  SearxngSearchParams
} from "./types";

interface CacheEntry {
  expiresAt: number;
  value: SearxngClientResult;
}

const DEFAULT_TIMEOUT_MS = 6000;
const HEALTH_TIMEOUT_MS = 4000;
const DEFAULT_CACHE_TTL_MS = 120_000; // 2 minutes
const MAX_CACHE_ENTRIES = 100;
const MAX_RAW_RESULTS_PER_QUERY = 50;

export interface SearxngClientConfig {
  baseUrl?: string;
  timeoutMs?: number;
  cacheTtlMs?: number;
  fetchImpl?: typeof fetch;
}

export interface ResolvedBaseUrl {
  url: string | null;
  errorCode?: SearxngErrorCode;
  error?: string;
}

/**
 * Validates and resolves the configured SearXNG base URL strictly from
 * SEARXNG_BASE_URL (or legacy SEARXNG_URL). Never falls back to a hardcoded
 * public instance or localhost guess.
 * Only http: and https: schemes are permitted.
 */
export function resolveSearxngBaseUrlDetailed(explicit?: string): ResolvedBaseUrl {
  const raw =
    explicit !== undefined
      ? explicit.trim()
      : (process.env.SEARXNG_BASE_URL?.trim() || process.env.SEARXNG_URL?.trim() || "");

  if (!raw) {
    return {
      url: null,
      errorCode: "NOT_CONFIGURED",
      error: "SEARXNG_BASE_URL is not configured. Set SEARXNG_BASE_URL in your server environment to point to a SearXNG instance with JSON format enabled."
    };
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        url: null,
        errorCode: "INVALID_URL",
        error: "SEARXNG_BASE_URL must use http:// or https://."
      };
    }
    return {
      url: parsed.origin + parsed.pathname.replace(/\/+$/, "")
    };
  } catch {
    return {
      url: null,
      errorCode: "INVALID_URL",
      error: "SEARXNG_BASE_URL is not a valid URL."
    };
  }
}

export function resolveSearxngBaseUrl(explicit?: string): string | null {
  return resolveSearxngBaseUrlDetailed(explicit).url;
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
   * Executes a JSON search against the configured SearXNG instance.
   * Logs outgoing URL, HTTP status, and raw result count on the server only.
   * Never throws or substitutes fake/mock results on failure.
   */
  public async search(params: SearxngSearchParams): Promise<SearxngClientResult> {
    const start = Date.now();
    const resolved = resolveSearxngBaseUrlDetailed(this.explicitBaseUrl);

    if (!resolved.url) {
      const error = resolved.error ?? "SEARXNG_BASE_URL is not configured.";
      console.warn(`[searxng] SKIPPED (${resolved.errorCode}): ${error}`);
      return {
        ok: false,
        results: [],
        cached: false,
        latencyMs: 0,
        rawCount: 0,
        errorCode: resolved.errorCode ?? "NOT_CONFIGURED",
        error
      };
    }

    const requestUrl = this.buildRequestUrl(resolved.url, params);
    const cached = this.getCached(requestUrl);
    if (cached) {
      console.info(
        `[searxng] CACHE HIT category=${params.categories?.join(",") ?? "general"} page=${params.pageno ?? 1} | raw_results=${cached.results.length}`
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
          "User-Agent": "Surf-Search/1.0 (+searxng-integration)"
        },
        redirect: "error",
        signal: controller.signal
      });

      const latencyMs = Date.now() - start;
      const contentType = response.headers.get("content-type") ?? "";

      if (!response.ok) {
        const error = `SearXNG returned HTTP ${response.status}${
          contentType && !contentType.toLowerCase().includes("json")
            ? ` (received ${contentType.split(";")[0]}, expected application/json)`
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
          errorCode: "HTTP_ERROR",
          error
        };
      }

      if (contentType && !contentType.toLowerCase().includes("json")) {
        const error = `Expected JSON from SearXNG /search?format=json but received ${contentType.split(";")[0]}. Verify JSON format is enabled in SearXNG settings.`;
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
          errorCode: "NON_JSON",
          error
        };
      }

      const payload = (await response.json()) as SearxngApiResponse;
      const allRaw = Array.isArray(payload?.results) ? payload.results : [];
      const rawResults = allRaw
        .filter((r) => r && typeof r.url === "string")
        .slice(0, MAX_RAW_RESULTS_PER_QUERY);

      const suggestions = Array.isArray(payload?.suggestions)
        ? payload.suggestions.filter((s): s is string => typeof s === "string").slice(0, 8)
        : [];

      const unresponsiveEngines = Array.isArray(payload?.unresponsive_engines)
        ? payload.unresponsive_engines.map((pair) => String(pair?.[0] ?? "")).filter(Boolean)
        : [];

      console.info(
        `[searxng] GET ${requestUrl} -> HTTP ${response.status} | raw_results=${allRaw.length} | usable=${rawResults.length} | unresponsive=${unresponsiveEngines.length} | ${latencyMs}ms`
      );

      const result: SearxngClientResult = {
        ok: true,
        results: rawResults,
        suggestions,
        numberOfResults:
          typeof payload?.number_of_results === "number" && Number.isFinite(payload.number_of_results)
            ? payload.number_of_results
            : undefined,
        cached: false,
        latencyMs,
        requestUrl,
        statusCode: response.status,
        rawCount: allRaw.length,
        unresponsiveEngines: unresponsiveEngines.length > 0 ? unresponsiveEngines : undefined
      };

      this.setCached(requestUrl, result);
      return result;
    } catch (err) {
      const latencyMs = Date.now() - start;
      const isTimeout = err instanceof Error && err.name === "AbortError";
      const message = isTimeout
        ? `SearXNG request timed out after ${this.timeoutMs}ms`
        : err instanceof Error
          ? err.message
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
        errorCode: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        error: message
      };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Probes the configured SearXNG instance without exposing the private
   * SEARXNG_BASE_URL value to frontend clients.
   */
  public async healthCheck(): Promise<SearxngHealthResult> {
    const start = Date.now();
    const checkedAt = new Date().toISOString();
    const resolved = resolveSearxngBaseUrlDetailed(this.explicitBaseUrl);

    if (!resolved.url) {
      const isUnconfigured = resolved.errorCode === "NOT_CONFIGURED";
      return {
        status: isUnconfigured ? "unconfigured" : "unreachable",
        ok: false,
        configured: !isUnconfigured,
        rawResults: 0,
        latencyMs: 0,
        message: isUnconfigured
          ? "SearXNG Not Configured (set SEARXNG_BASE_URL)"
          : `SearXNG Configuration Invalid: ${resolved.error}`,
        errorCode: resolved.errorCode,
        error: resolved.error,
        checkedAt
      };
    }

    const probeUrl = `${resolved.url}/search?q=test&format=json`;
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
        const error = `SearXNG returned HTTP ${response.status}`;
        console.error(`[searxng:health] ${probeUrl} -> HTTP ${response.status} (${latencyMs}ms)`);
        return {
          status: "unreachable",
          ok: false,
          configured: true,
          statusCode: response.status,
          rawResults: 0,
          latencyMs,
          message: `SearXNG Unreachable: HTTP ${response.status}`,
          errorCode: "HTTP_ERROR",
          error,
          checkedAt
        };
      }

      if (contentType && !contentType.toLowerCase().includes("json")) {
        const error = `Expected JSON response, got ${contentType.split(";")[0]}. Ensure json format is enabled in SearXNG.`;
        console.error(`[searxng:health] ${probeUrl} -> non-JSON ${contentType} (${latencyMs}ms)`);
        return {
          status: "unreachable",
          ok: false,
          configured: true,
          statusCode: response.status,
          rawResults: 0,
          latencyMs,
          message: `SearXNG Unreachable: non-JSON response`,
          errorCode: "NON_JSON",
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
        `[searxng:health] ${probeUrl} -> HTTP ${response.status} | raw_results=${rawResults} | ${latencyMs}ms`
      );

      return {
        status: "connected",
        ok: true,
        configured: true,
        statusCode: response.status,
        rawResults,
        latencyMs,
        message: "Live SearXNG Connected",
        unresponsiveEngines: unresponsiveEngines && unresponsiveEngines.length > 0 ? unresponsiveEngines : undefined,
        checkedAt
      };
    } catch (err) {
      const latencyMs = Date.now() - start;
      const isTimeout = err instanceof Error && err.name === "AbortError";
      const error = isTimeout
        ? `Timed out after ${Math.min(this.timeoutMs, HEALTH_TIMEOUT_MS)}ms`
        : err instanceof Error
          ? err.message
          : "Connection failed";
      console.error(`[searxng:health] ${probeUrl} -> FAILED (${error}) | ${latencyMs}ms`);
      return {
        status: "unreachable",
        ok: false,
        configured: true,
        rawResults: 0,
        latencyMs,
        message: `SearXNG Unreachable: ${error}`,
        errorCode: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        error,
        checkedAt
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const defaultSearxngClient = new SearxngClient();
