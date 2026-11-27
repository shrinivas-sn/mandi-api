# Design

## System design
- **Architecture:** `backend/scripts/ingest.js` pulls daily agricultural prices from `data.gov.in` (resource `9ef84268-d588-465a-a308-a864a43d0070`) for 5 states and upserts into Supabase (`mandi_prices`). `backend/src/index.js` (Express 4 on Render) serves read-only `/health`, `/v1/states`, `/v1/commodities`, `/v1/markets`, `/v1/prices`, and `/v1/prices/history`. `frontend/` (React + Vite on Vercel) consumes those endpoints.
- **Scale & growth:** ~4,200+ rows/day (~1.5M rows/year; Supabase free tier 500 MB). At 10× volume or >1,000 rows per state/series, unpaginated `.select()` calls silently truncate at PostgREST's 1,000-row default limit; we paginate reads with `.range(offset, offset + 999)` via a shared helper (`backend/src/db.js` or `fetchAllRows` utility) capped safely so queries never return partial alphabets (`Ajwan`..`Bajra` only).
- **Risky dependencies & fallbacks:**
  - `api.data.gov.in`: drops TCP connections from US GitHub Actions runner IPs (`UND_ERR_CONNECT_TIMEOUT`). Fix `fetchWithRetry` with `AbortSignal.timeout(20000)` to fail fast and support running from an Indian IP (local `npm run ingest` / Indian runner / Vercel `bom1` Mumbai endpoint if reachable).
  - Supabase database: query errors previously returned `200 { success: true, data: [] }`. Controllers will return `500` (`DB_ERROR`) via `sendError` so Render/callers detect outages instead of caching empty responses.

## Interfaces
- `GET /health` -> `200 { status: "ok", service: "Mandi Price API", version: "v1", timestamp }`
- `GET /v1/states` -> `200 { success: true, data: string[], meta: { count, description } }`
- `GET /v1/commodities?state=&market=` -> `200 { success: true, data: string[], meta: { count, state, market } }` (paginated past 1,000 rows; `404 INVALID_STATE`; `500 DB_ERROR`)
- `GET /v1/markets?state=` -> `200 { success: true, data: Array<{market, district}>, meta: { count, state } }` (`400 MISSING_PARAM`; `404 INVALID_STATE`; `500 DB_ERROR`)
- `GET /v1/prices?state=&commodity=&market=&variety=&date=` -> `200 { success: true, data: Row[], meta: { count, ..., latest_fetched_at } }` (`400`/`404`/`500`)
- `GET /v1/prices/history?state=&commodity=&market=&from=&to=` -> `200 { success: true, data: Point[], meta: { count, ..., mode, latest_fetched_at } }` (paginated past 1,000 rows; `400`/`404`/`500`)
- `backend/src/index.js`: exports `createApp({ supabaseClient })` (with `if (require.main === module) app.listen(PORT)` so tests import without binding a port).

## Impact
- **Callers of `/v1/commodities`, `/v1/markets`, `/v1/prices/history`:** Existing response shapes and field names stay identical (`success`, `data`, `meta`), so existing clients keep working while receiving full lists instead of 1,000-row-truncated results.
- **Error callers:** Database failures now return HTTP `500` JSON (`DB_ERROR`) instead of `200 []`, protecting caches and clients from mistaking outages for empty markets.
- **Stored data (`mandi_prices`):** Trimming whitespace in `ingest.js` avoids future trailing-space duplicates without requiring destructive migration of existing rows.
- **Test/build tooling:** Chosen Node built-in `node --test` + `assert/strict` (already standard across sibling `E:\OSC` API repos, zero new dependencies, checked 2026-11-27).
