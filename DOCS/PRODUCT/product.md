# Product

## Problem
Developers and agri-tech tools need free, keyless JSON access to daily Indian wholesale agricultural market (mandi) prices from `data.gov.in` without dealing with API keys, pagination timeouts, or inconsistent upstream filtering.

## Users
Developers building agricultural dashboards, price trackers, or voice/AI tools, plus portal visitors exploring daily Indian mandi rates across Maharashtra, Uttar Pradesh, Punjab, Madhya Pradesh, and Karnataka.

## Journeys

### J1 — Daily Mandi Price Ingestion
- Who: Scheduled ingestion job (`backend/scripts/ingest.js`, `.github/workflows/daily-ingest.yml`, `frontend/api/data-gov.js`)
- Steps: Fetch paginated records for the 5 supported states from `data.gov.in` resource `9ef84268-d588-465a-a308-a864a43d0070` via the `INGEST_RELAY_SECRET`-protected Vercel `bom1` Mumbai relay (`/api/data-gov`) when `DATA_GOV_RELAY_URL` is configured (or directly from Indian hosts); trim fields before defaults, convert dates, validate numbers, and upsert into Supabase `mandi_prices`
- Release: v1
- Depends on: data.gov.in API; Supabase database
- Empty, error and edge cases: Network timeouts (fresh per-retry `AbortSignal.timeout`), unauthorized/misconfigured relay (`401`/`503`/missing `INGEST_RELAY_SECRET`), partial-batch upsert errors, trailing spaces in upstream `market`/`commodity`/`variety`, non-numeric price strings, non-`DD/MM/YYYY` dates, or zero saved states exit 1 without leaking API keys in logs (except a late duplicate run: every state returns 0 records with no error and each saved rows in the last 30 hours, which exits 0)
- Features: none — single-purpose open-data ETL job with no user accounts or payments
- Not needed: who-may — scheduled internal pipeline with no user roles; twice-or-together — single serialized run

### J2 — Query Supported States, Commodities & Markets
- Who: API caller or frontend selector calling `/v1/states`, `/v1/commodities`, `/v1/markets`
- Steps: Request supported states (`/v1/states`), distinct trimmed commodities (`/v1/commodities`), or trimmed markets in a state (`/v1/markets?state=...`) using deterministic `.order('id')` `.range()` pagination up to 50,000 rows; receive standardized JSON `{ success: true, data, meta }`
- Release: v1
- Depends on: Supabase database
- Empty, error and edge cases: Missing `state` on `/v1/markets` returns 400 `MISSING_PARAM`; unknown `state` returns 404 `INVALID_STATE`; pagination beyond 1,000 rows (capped at 50,000 rows / 50 pages); historical trailing-space DB rows deduplicated cleanly on read; DB errors log internally and return sanitized `500` JSON
- Features: none — read-only unauthenticated reference endpoints
- Not needed: who-may — intentionally keyless open API; data-life — read-only reference queries, writes happen only in J1

### J3 — Query Latest Prices & Price History
- Who: API caller or playground user calling `/v1/prices` and `/v1/prices/history`
- Steps: Filter latest prices by `state` or `commodity` (`/v1/prices`) or daily trends by `state` and `commodity` (`/v1/prices/history`) using deterministic `.order('id')` `.range()` pagination up to 50,000 rows; receive sorted records or state-averaged daily series
- Release: v1
- Depends on: Supabase database
- Empty, error and edge cases: Missing required params return 400 `MISSING_PARAM`; invalid dates return 400 `INVALID_DATE`; `/v1/prices` caps at 200 rows; `/v1/prices/history` paginates past 1,000 rows up to 50,000 rows; DB errors log internally and return sanitized `500` JSON
- Features: none — read-only unauthenticated price query endpoints
- Not needed: who-may — intentionally keyless open API; data-life — read-only queries, writes happen only in J1

## Scope
- `v1`: 5 supported Indian states (`Maharashtra`, `Uttar Pradesh`, `Punjab`, `Madhya Pradesh`, `Karnataka`), daily ingestion from `data.gov.in` into Supabase, 5 `/v1` JSON endpoints (`/states`, `/commodities`, `/markets`, `/prices`, `/prices/history`), and prerendered React portal.
- `later`: Additional Indian states, 30-day rolling retention cleanup, bulk export.

## Similar products
- none: size small fix job on existing live product

## Never
- Never require an API key from callers or expose `DATA_GOV_API_KEY` / `SUPABASE_SERVICE_KEY` to the frontend.
- Never fabricate or hardcode fake mandi price data when upstream or database fails.
- Never create a local database or over-engineer infrastructure beyond the existing Supabase + Express + Vite stack.

## Risks
- `api.data.gov.in` drops connections from US GitHub-hosted runner IPs (`UND_ERR_CONNECT_TIMEOUT`); mitigated by routing CI fetches through the authenticated Vercel `bom1` Mumbai GET relay (`frontend/api/data-gov.js` + `frontend/vercel.json`) while preserving direct fetches from Indian hosts.
- Unpaginated Supabase queries hit PostgREST's 1,000-row default limit, silently dropping commodities, markets, and history rows; `.range()` pagination without `.order('id')` risks page drift, and unbounded loops risk runaway scans on ~4,200+ rows/day.
- Historical trailing whitespace in `mandi_prices` causes duplicates if read-side `.trim()` is omitted.

## Open questions
- none

## Changes
- Add authenticated Vercel `bom1` Mumbai GET relay (`frontend/api/data-gov.js` + `frontend/vercel.json` `{ "regions": ["bom1"] }`) verified by `INGEST_RELAY_SECRET` (`crypto.timingSafeEqual`), strict `state`/`offset`/`limit` validation, `x-data-gov-api-key` header forwarding, `8s` `AbortSignal.timeout`, and no SSRF/secret leaks.
- Wire `DATA_GOV_RELAY_URL` (default `https://mandi-api.vercel.app/api/data-gov`) and `INGEST_RELAY_SECRET` in `.github/workflows/daily-ingest.yml`.
- Harden `backend/scripts/ingest.js`: relay support with fail-fast startup check for paired `DATA_GOV_RELAY_URL`/`INGEST_RELAY_SECRET`, fresh `AbortSignal.timeout(20000)` per retry attempt, `api-key` log redaction, trim-before-default (`market`, `commodity`, `variety`, `grade`), strict `Number.isFinite` price parsing, strict `DD/MM/YYYY` validation, and failing any state on non-`PGRST205` batch upsert error.
- Add `fetchAllRows` in `backend/src/db.js` (paginating 1,000-row `.range()` slices with `.order('id', { ascending: true })` tiebreaker up to `MAX_PAGINATION_ROWS = 50000`) and apply it in `/v1/commodities`, `/v1/markets`, and `/v1/prices/history`; apply `.trim()` on read in `commodities.js` and `markets.js` for historical DB rows.
- Stop masking Supabase query errors as `200 { success: true, data: [] }` in `/v1/commodities`, `/v1/markets`, and `/v1/prices`; log internal details server-side and return sanitized `500` (`DB_ERROR` / `SERVER_ERROR`) JSON via `sendError`.
- Configure `app.set('trust proxy', 1)` and export `createApp({ supabaseClient })` without auto-binding `PORT` on `require()` in `backend/src/index.js`, upgrade vulnerable prod deps if resolvable cleanly, and add automated `node --test` tests for ingestion, relay, and all `/v1` routes.

## Owner said
- 27/11/2026 "ok can you check the mandi api daily ci or whatever teh ci is running daily or hourly i don't know daily i am getting email of mandi api fail , i mean i ws told that the data.gov.in is not updating the mandi api prices either they are not updteing or we are not up to date if they have made some changes in their data set can you debug into this make sure you don't miss any edgecases, and also make sure you check what is missing in this data why its not getting updated teh logic and the core idea of this api is good but i don't know where i am missing so can you help me here"
- 27/11/2026 "ok what is the issue you found here can you tell me /short and tehn go ahead with your enxt steps properly and make sure you use proper wf or whatever you need to complete this fix"
- 27/11/2026 "and ha the supabase is not in the shrinusn2001@gmail.com, its in my secondary account so just work on the project we can test that on remote or either you can check or make work on the ci so that you get an idea properly what issue neesd to be fix, and don't hardcode for the sake of this fix got it jsut saying don't make any complixity or too much hardcoding like locally creating db or whatever you told i don't know i am just flagging you don't overengineer things if they can be manyally reviewd for your referece if you can't do that i will give you waht you need"
- 27/11/2026 "ok go with your recommended properly \"go ahead\""
- 05/12/2026 "Skip if saved (Recommended)" — to: "Ingest exits 0 with a note when every state returns 0 rows but today's or yesterday's rows are already stored. A real outage (nothing stored for 2 days) still goes red."
