# Product

## Problem
Developers and agri-tech tools need free, keyless JSON access to daily Indian wholesale agricultural market (mandi) prices from `data.gov.in` without dealing with API keys, pagination timeouts, or inconsistent upstream filtering.

## Users
Developers building agricultural dashboards, price trackers, or voice/AI tools, plus portal visitors exploring daily Indian mandi rates across Maharashtra, Uttar Pradesh, Punjab, Madhya Pradesh, and Karnataka.

## Journeys

### J1 — Daily Mandi Price Ingestion
- Who: Scheduled ingestion job (`backend/scripts/ingest.js`, `.github/workflows/daily-ingest.yml`)
- Steps: Fetch paginated records for the 5 supported states from `data.gov.in` resource `9ef84268-d588-465a-a308-a864a43d0070`; convert dates and deduplicate; upsert into Supabase `mandi_prices` (observed)
- Release: v1
- Depends on: data.gov.in API; Supabase database
- Empty, error and edge cases: Network timeouts or zero saved states exit 1; trailing spaces in upstream `market` names; non-`DD/MM/YYYY` date strings
- Features: none — single-purpose open-data ETL job with no user accounts or payments
- Not needed: who-may — scheduled internal pipeline with no user roles; twice-or-together — single serialized run

### J2 — Query Supported States, Commodities & Markets
- Who: API caller or frontend selector calling `/v1/states`, `/v1/commodities`, `/v1/markets`
- Steps: Request supported states (`/v1/states`), distinct commodities (`/v1/commodities`), or markets in a state (`/v1/markets?state=...`); receive standardized JSON `{ success: true, data, meta }` (observed)
- Release: v1
- Depends on: Supabase database
- Empty, error and edge cases: Missing `state` on `/v1/markets` returns 400 `MISSING_PARAM`; unknown `state` returns 404 `INVALID_STATE`; currently truncated by Supabase's 1,000-row cap (returning only 7 Maharashtra commodities) and DB errors silently return `200 []`
- Features: none — read-only unauthenticated reference endpoints
- Not needed: who-may — intentionally keyless open API; data-life — read-only reference queries, writes happen only in J1

### J3 — Query Latest Prices & Price History
- Who: API caller or playground user calling `/v1/prices` and `/v1/prices/history`
- Steps: Filter latest prices by `state` or `commodity` (`/v1/prices`) or daily trends by `state` and `commodity` (`/v1/prices/history`); receive sorted records or state-averaged daily series (observed)
- Release: v1
- Depends on: Supabase database
- Empty, error and edge cases: Missing required params return 400 `MISSING_PARAM`; invalid dates return 400 `INVALID_DATE`; `/v1/prices` caps at 200 rows; `/v1/prices/history` hits Supabase's 1,000-row cap on large series; DB errors return `200 []`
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
- `api.data.gov.in` drops connections from US GitHub-hosted runner IPs (`UND_ERR_CONNECT_TIMEOUT`), leaving daily ingestion broken unless run from a reachable/Indian IP (e.g., Vercel `bom1` Mumbai proxy/relay or Indian host/runner).
- Unpaginated Supabase queries hit PostgREST's 1,000-row default limit, silently dropping commodities, markets, and history rows.
- Trailing whitespace in upstream `market`/`commodity` strings causes inconsistent matches or duplicate keys.

## Open questions
- Which reachable execution path should run daily ingestion going forward (e.g., testing/using a Vercel `bom1` Mumbai trigger/relay vs running `npm run ingest` from an Indian IP / self-hosted runner)?

## Changes
- Fix `ingest.js` reliability and hygiene: add per-request `AbortSignal.timeout` to `fetchWithRetry`, `.trim()` upstream string fields before deduplicating/upserting, validate `YYYY-MM-DD` dates in `convertDate`, and add a reachable Indian/Mumbai ingestion trigger or workflow option so scheduled runs stop timing out on US GitHub runners.
- Fix Supabase 1,000-row truncation in `/v1/commodities`, `/v1/markets`, and `/v1/prices/history` using paginated `.range()` reads so complete commodity, market, and history lists are returned.
- Stop masking Supabase query errors as `200 { success: true, data: [] }` in `/v1/commodities`, `/v1/markets`, and `/v1/prices`; return `500` JSON errors via `sendError`.
- Refactor `backend/src/index.js` to export `createApp` without auto-binding `PORT` on `require()`, and add automated `node --test` unit/integration tests for ingestion and all `/v1` routes.

## Owner said
- 27/11/2026 "ok can you check the mandi api daily ci or whatever teh ci is running daily or hourly i don't know daily i am getting email of mandi api fail , i mean i ws told that the data.gov.in is not updating the mandi api prices either they are not updteing or we are not up to date if they have made some changes in their data set can you debug into this make sure you don't miss any edgecases, and also make sure you check what is missing in this data why its not getting updated teh logic and the core idea of this api is good but i don't know where i am missing so can you help me here"
- 27/11/2026 "ok what is the issue you found here can you tell me /short and tehn go ahead with your enxt steps properly and make sure you use proper wf or whatever you need to complete this fix"
- 27/11/2026 "and ha the supabase is not in the shrinusn2001@gmail.com, its in my secondary account so just work on the project we can test that on remote or either you can check or make work on the ci so that you get an idea properly what issue neesd to be fix, and don't hardcode for the sake of this fix got it jsut saying don't make any complixity or too much hardcoding like locally creating db or whatever you told i don't know i am just flagging you don't overengineer things if they can be manyally reviewd for your referece if you can't do that i will give you waht you need"
