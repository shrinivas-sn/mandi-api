# Work Log — 2026-11-28

## Scope
Fix `mandi-api` daily CI ingestion failure, Supabase 1,000-row query truncation, silent `200 []` DB errors, missing backend test suite, and frontend fresh-data highlighting under `software-workflow` (`DOCS/PRODUCT/`).

## Completed Work

1. **Authenticated Vercel `bom1` (Mumbai) relay & CI ingestion (`J1`):**
   - Added `frontend/vercel.json` (`{"regions":["bom1"]}`, no URL rewrites) and `frontend/api/data-gov.js` (`INGEST_RELAY_SECRET` bearer check via `crypto.timingSafeEqual`, `x-data-gov-api-key` header forwarding, `5` supported states / numeric `offset` & `limit` validation, fixed `data.gov.in` host, `8s` `AbortSignal.timeout`).
   - Wired `DATA_GOV_RELAY_URL` (default `https://mandi-api.vercel.app/api/data-gov`) and `INGEST_RELAY_SECRET` in `.github/workflows/daily-ingest.yml`.
   - Hardened `backend/scripts/ingest.js`: paired relay env startup check, fresh `AbortSignal.timeout(20000)` per retry, secret/key log redaction, strict `DD/MM/YYYY` validation, trim-before-default (`'FAQ'`), `Number.isFinite` price parsing, missing `records` guard, and failing states on non-`PGRST205` batch upsert errors.
2. **Backend pagination, read-side trim & error/security hardening (`J2`, `J3`):**
   - Added `fetchAllRows` in `backend/src/db.js` (`.order('id', { ascending: true })` `.range()` slices capped at `MAX_PAGINATION_ROWS = 50000`).
   - Updated `commodities.js`, `markets.js`, and `prices.js` to paginate past `1,000` rows, apply `.trim()` on read for historical DB rows, log raw DB errors internally and return sanitized `500` JSON (`DB_ERROR` / `SERVER_ERROR`), handle whitespace-only `market` consistently in `getPriceHistory`, and reject repeated array query params (`400 INVALID_PARAM`) via `validators.js` & `states.config.js`.
   - Exported `createApp({ supabaseClient })` without auto-listening on `require()`, set `app.set('trust proxy', 1)` in `backend/src/index.js`, added `npm test` (`node --test`), ran `npm audit fix` (0 high/critical prod vulns), and wrote `28` `node --test` boundary tests in `backend/test/`.
3. **Frontend fresh-data highlighting (`0fd6766`):**
   - Updated `frontend/src/components/DataFreshness.jsx` (green `Updated <date>` pill when within `STALE_AFTER_DAYS = 3`, amber `Prices as of <date>` when stale) and `frontend/src/pages/HomePage.jsx` (highlighted rate-board footer bar + `Current · <date>` badge).
4. **Live & test verification:**
   - Local workflow run `wf check --all` passed `27/27` at `e0951d4` / `7629d97`; `npm --prefix backend test` passed `28/28` and `npm --prefix frontend run build` passed (`0` SEO errors, `3` pre-existing warnings) after `0fd6766`.
   - Live GitHub Actions run `46047934623` succeeded across all 5 states (`4,259` rows saved through `2026-11-27`).
   - Live Render (`e737863`) verified: `/v1/commodities?state=Maharashtra` (`125` items, `19.1s`), `/v1/markets?state=Maharashtra` (`566` markets, `11.2s`), `/v1/prices?state=Maharashtra&commodity=Onion` (`200` rows, `2026-11-27`), `/v1/prices/history?state=Maharashtra&commodity=Onion` (`60` points `2026-07-28..2026-11-27`, `1.4s`).
