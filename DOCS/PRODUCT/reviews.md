# Reviews

## Plan findings

| Lens | Plan | Finding | Severity | Status |
|---|---|---|---|---|
| product | 594eb9f0f93d | J1: product.md ## Changes commits to a reachable Indian/Mumbai ingestion trigger or workflow option while ## Open questions leaves the execution path undecided (without `(blocking)`), design.md defines no trigger or workflow interface for it, and checks.json has no check exercising .github/workflows/daily-ingest.yml (though data-pipeline/freshness-alert lists it in covers). | major | closed |
| product | 594eb9f0f93d | J2: design.md ## Impact leaves existing mandi_prices rows with trailing spaces unmigrated, but commodities.js and markets.js deduplicate raw strings without .trim() on read and J2-1 only tests clean DB fixtures, so historical trailing-space duplicates still surface to API callers; design.md also mentions a safe pagination cap without stating the limit in checks.json or ## Open questions. | major | closed |
| security | 594eb9f0f93d | J1: design.md proposes a Vercel bom1 Mumbai HTTP trigger/endpoint without specifying authentication (e.g. CRON_SECRET bearer check) or a check in checks.json, leaving ingestion open to unauthenticated public triggering; ingest.js also puts DATA_GOV_API_KEY in the fetch URL query string with no assertion in J1-F1 that error logs redact the key. | major | closed |
| security | 594eb9f0f93d | J2, J3: J2-F1, J3-F1, and design.md return HTTP 500 DB_ERROR on Supabase failures and existing controllers return err.message in SERVER_ERROR responses without specifying or checking that internal Postgres/PostgREST details are logged server-side and sanitized in public 500 JSON; backend/src/index.js also omits app.set('trust proxy', 1) for express-rate-limit v7 behind Render. | minor | closed |
| reliability | 594eb9f0f93d | J2, J3: design.md plans .range() pagination across /v1/commodities, /v1/markets, and /v1/prices/history without a deterministic tiebreaker (.order('id')), risking skipped or duplicated rows across pages in Postgres (and helpers.js createFakeSupabase does not catch missing order); at ~4,200 rows/day (~1.5M/year), unfiltered /v1/commodities or large-range queries with no defined pagination cap will issue hundreds of sequential PostgREST round-trips per request. | major | closed |
| reliability | 594eb9f0f93d | J1: ingest.js logs non-PGRST205 batch upsert errors and continues without failing the state if an earlier batch succeeded (silent partial data loss exiting 0, untested by J1-F3); fetchWithRetry needs a fresh AbortSignal.timeout per retry attempt, and ingest.js needs trim-before-default on whitespace-only strings (e.g. variety) plus Number.isFinite checks for non-numeric price strings. | major | closed |
| owner | 594eb9f0f93d | J1: ## Owner said asks to debug and make the daily CI work and offers to provide what is needed ("if you can't do that i will give you waht you need"), while forbidding local DBs and over-engineering. The plan honors the no-local-DB constraint, but leaves the US-runner UND_ERR_CONNECT_TIMEOUT execution path as a non-blocking open question with no concrete CI/Mumbai trigger interface or check for J1, so building this plan leaves daily CI failing unless the owner's decision on J1 execution is settled first. (resolved in `J1`, `J1-1`, `J1-F1`) | blocker | closed |
| product | c0658a4e54b7 | none found | none | closed |
| security | c0658a4e54b7 | none found | none | closed |
| reliability | c0658a4e54b7 | none found | none | closed |
| owner | c0658a4e54b7 | none found | none | closed |
| owner | 50b50cf0a3e7 | J1: J1 text and J1-F2 still said zero-saved runs exit 1, conflicting with the freshness-alert exception; per-state excuse was broader than the owner's "every state returns 0 rows" (fixed: excuse needs every state empty; J1, J1-F2, freshness-alert aligned) | minor | closed |
| owner | 70b236211c55 | none found | none | closed |

## Findings

| Lens | Head | Finding | Severity | Status |
|---|---|---|---|---|
| security | 7a4f5bd | Repeated array query params (such as `?state=Maharashtra&state=Punjab` or `?commodity=a&commodity=b`) pass an Array to `.trim()` in `normalizeState` (`backend/scripts/states.config.js`), `backend/src/controllers/commodities.js`, and `backend/src/controllers/prices.js`, throwing a caught `TypeError` that returns sanitized HTTP `500 SERVER_ERROR` instead of `400`/`404` (unlike `frontend/api/data-gov.js` which checks `typeof ... === 'string'`); `npm audit --omit=dev` reports 0 high/critical and 2 moderate `qs` advisories (`GHSA-4mjr-xmp4-gh2g`, `GHSA-6pq8-jhm2-2vcw` via `express`). | minor | closed |
| code | 7a4f5bd | In `backend/src/controllers/prices.js` (`getPriceHistory`), line 151 gates the `.ilike('market', ...)` filter on `trimmedMarket` while line 166 gates `MARKET_SPECIFIC` mode on raw `market`, so whitespace-only `?market=%20%20` skips market filtering yet returns raw unfiltered rows as `MARKET_SPECIFIC` instead of `STATE_AVERAGE`; also `README.md` line 76 still describes `frontend/vercel.json` as a SPA rewrite config rather than `{ "regions": ["bom1"] }`. | minor | closed |
| reliability | 7a4f5bd | none found | none | closed |
| product | 7a4f5bd | none found | none | closed |
| owner | 7a4f5bd | none found | none | closed |
| security | 7629d97 | none found | none | closed |
| code | 7629d97 | none found | none | closed |
| reliability | 7629d97 | none found | none | closed |
| product | 7629d97 | none found | none | closed |
| owner | 7629d97 | none found | none | closed |
