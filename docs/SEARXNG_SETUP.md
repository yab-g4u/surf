# SearXNG Setup & Configuration Guide

Surf integrates with [SearXNG](https://docs.searxng.org/) as its live search backend using the existing Next.js Node.js API routes (`apps/web/app/api/*`). No Docker runtime or separate Python service is required inside Google AI Studio.

Private server settings (including `SEARXNG_BASE_URL` and raw outgoing request URLs) remain strictly server-side and are never returned to the browser.

---

## 1. Obtain a SearXNG Instance

Google AI Studio does not run Docker or a local SearXNG daemon inside the preview sandbox. To enable live web, news, and image search, point Surf to an external SearXNG instance that you control:

- **Self-hosted on a VPS / cloud container / home server (recommended):** Deploy SearXNG on any host you manage (Render, Fly.io, Railway, DigitalOcean, EC2, or a private machine with HTTPS reverse proxy).
- **Important note on public instances:** Public SearXNG instances frequently disable JSON output (`format=json`), apply aggressive rate limits or CAPTCHAs, or go offline without notice. Surf intentionally does **not** hardcode any public instance URL.

---

## 2. Enable JSON Output in SearXNG

By default, many SearXNG deployments disable JSON responses. In your SearXNG instance's `settings.yml`, make sure `json` is enabled under `search.formats`:

```yaml
search:
  formats:
    - html
    - json
```

After updating `settings.yml`, restart your SearXNG instance and confirm JSON is returned directly:

```bash
curl -sS "https://your-searxng-instance.example/search?q=rust&format=json" | head -c 400
```

You should see JSON starting with `{ "query": "rust", ... }` and a `Content-Type: application/json` header (not HTML).

---

## 3. Configure `SEARXNG_BASE_URL`

Set the environment variable in your server environment (for example, your local `.env.local` or deployment environment variables):

```env
SEARXNG_BASE_URL=https://your-searxng-instance.example
```

Optional server-side tuning variables (all listed in `.env.example`):

| Variable | Default | Description |
| --- | --- | --- |
| `SEARXNG_BASE_URL` | *(unset)* | Required base URL of your SearXNG instance (`http://` or `https://`). Legacy `SEARXNG_URL` is also recognized as a fallback if `SEARXNG_BASE_URL` is unset. |
| `SEARXNG_TIMEOUT_MS` | `6000` | Upstream request timeout in milliseconds (capped at `20000`). |
| `SEARXNG_CACHE_TTL_MS` | `120000` | In-memory server cache TTL for identical queries (ms). |
| `SEARXNG_DEFAULT_LIMIT` | `20` | Default maximum results per page (`1`–`50`). |
| `SEARXNG_DEFAULT_LANG` | `en` | Default language preference (e.g., `en`, `fr`, `de`, `all`). |
| `SEARXNG_INGEST_INTERVAL_MS` | *(optional)* | Interval for optional background ingestion runs. |

If `SEARXNG_BASE_URL` is empty or invalid, Surf surfaces a clear `NOT_CONFIGURED` / `INVALID_URL` state in the UI and API rather than returning fabricated or mock results.

---

## 4. How the Backend Connects

The integration is modular and isolated under `apps/web/lib/searxng/`:

- `client.ts` — Validates `SEARXNG_BASE_URL`, executes JSON requests with timeouts, handles HTTP/network/non-JSON failures, caches responses in memory, and tracks `unresponsive_engines`. Outgoing URLs are logged server-side only.
- `service.ts` — Dedicated search service (`executeSearxngWebSearch`) that sanitizes queries, enforces query length limits, clamps `page` (`1`–`20`) and `limit` (`1`–`50`), normalizes `general`, `news`, `images`, and `it` results, validates `https://` links and image URLs, and unwraps redirect wrappers.
- `GET /api/health/searxng` — Reports `{ status: "connected" | "unconfigured" | "unreachable", ok, configured, latencyMs, rawResults, unresponsiveEngines, errorCode, message }` without exposing `SEARXNG_BASE_URL`.
- `GET /api/web-search` — Public application endpoint accepting:
  - `q` (required search query, max 240 chars)
  - `category` (`general` | `news` | `images` | `it`, default `general`)
  - `page` (default `1`)
  - `limit` (default `SEARXNG_DEFAULT_LIMIT` or `20`, max `50`)
  - `language` (e.g. `en`, `es`, `fr`, `all`)
  - `time_range` (`day` | `week` | `month` | `year`)
- `GET /api/search` & `POST /api/ask` — Also reuse the same configured SearXNG client for live developer discovery and grounded citations.

---

## 5. Testing the Search API

Once your app is running on port `3000` (with or without `SEARXNG_BASE_URL` configured):

### Health check
```bash
curl -sS http://127.0.0.1:3000/api/health/searxng
```
- When unconfigured: HTTP `200` with `"status": "unconfigured"`, `"errorCode": "NOT_CONFIGURED"`.
- When connected: HTTP `200` with `"status": "connected"`, `"ok": true`.

### General web search
```bash
curl -sS "http://127.0.0.1:3000/api/web-search?q=distributed+systems&category=general&page=1&limit=10&language=en"
```

### News search with time range
```bash
curl -sS "http://127.0.0.1:3000/api/web-search?q=AI+engineering&category=news&time_range=week&limit=10"
```

### Image search with pagination
```bash
curl -sS "http://127.0.0.1:3000/api/web-search?q=system+architecture+diagram&category=images&page=2&limit=12"
```

### Validation check (empty query)
```bash
curl -i -sS "http://127.0.0.1:3000/api/web-search?q="
```
Returns HTTP `400` with `"errorCode": "INVALID_QUERY"`.

---

## 6. Troubleshooting

| Symptom / Error Code | Cause | Fix |
| --- | --- | --- |
| `NOT_CONFIGURED` (HTTP `503`) / amber pill **"SearXNG Not Configured"** | `SEARXNG_BASE_URL` is not set in the server environment. | Set `SEARXNG_BASE_URL=https://your-instance.example` and restart the server. |
| `INVALID_URL` (HTTP `503`) | `SEARXNG_BASE_URL` is malformed or does not use `http://` / `https://`. | Provide a valid absolute URL without trailing junk (e.g., `https://search.example.com`). |
| `NON_JSON` (HTTP `502`) | The target URL returned HTML (e.g., a wrong port, login page, or JSON format disabled). | Confirm `json` is enabled in SearXNG `search.formats` and test `/search?q=test&format=json` directly. |
| `HTTP_ERROR` (HTTP `502`) with `403` / `404` / `429` | Instance blocked JSON requests, wrong base path, or rate-limited you. | Check reverse proxy rules, base URL path, limiter settings, and bot protection on your instance. |
| `TIMEOUT` (HTTP `502`) | Upstream SearXNG took longer than `SEARXNG_TIMEOUT_MS`. | Check network connectivity and increase `SEARXNG_TIMEOUT_MS` (up to `20000`) if needed. |
| `NETWORK_ERROR` (HTTP `502`) | DNS failure, TLS error, refused connection, or unexpected redirect. | Verify the host is reachable from the app server and `SEARXNG_BASE_URL` points to the final URL (redirects are blocked). |
| Notice showing **unavailable engines** | SearXNG responded `200`, but one or more upstream engines failed or timed out. | Inspect those engines in your SearXNG instance logs or disable flaky engines in `settings.yml`. |
| Missing results in `Images` tab | Some upstream engines return `http://` image URLs or omit thumbnails. | Surf filters image/result URLs strictly to `https://` for safety; enable HTTPS-compatible image engines in SearXNG. |
