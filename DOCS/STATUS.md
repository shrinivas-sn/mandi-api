# Project status

Single running log — update in place each session; trimmed lines live in `DOCS/WORK/archive.md`.

Project/worktree: `E:\OSC\api-projects\projects\mandi-api` (repo `shrinivas-sn/mandi-api`, branch `main`). Last updated 28/11/2026.

## Current state
- **Daily CI & Live Data — WORKING (`27/11/2026`):** GitHub Actions run `46047934623` succeeded across all 5 states (**4,259 rows saved**: MH `1121`, UP `339`, PB `760`, MP `1991`, KA `48`) via the `INGEST_RELAY_SECRET`-authenticated Vercel `bom1` Mumbai relay (`frontend/api/data-gov.js`, `frontend/vercel.json`).
- **Live Render API (`e737863`):** Pagination past `1,000` rows (`fetchAllRows` `.order('id')`, `50k` cap), read-side `.trim()`, sanitized `500`s, `400 INVALID_PARAM` array-param guard, and `trust proxy` are live: `/v1/commodities?state=Maharashtra` returns `125` (`19.1s`), `/v1/markets?state=Maharashtra` returns `566` (`11.2s`), `/v1/prices` & `/v1/prices/history` return through `2026-11-27`. *(Individual mandis not reported upstream on a given day, e.g. Belgaum APMC on `27/11`, fall back to their newest saved date.)*
- **Frontend (`0fd6766` pushed to `main`):** `DataFreshness.jsx` shows green `Updated <date>` within `STALE_AFTER_DAYS = 3` (amber when older) and `HomePage.jsx` highlights the rate-board footer strip (`Current · <date>`). `npm --prefix backend test` (`28/28`) passed; `npm --prefix frontend run build` passed (`0` SEO errors, `3` known title/desc/`<lastmod>` warnings).
- **Workflow (`DOCS/PRODUCT/`):** `wf state` `checks: { unlocked: 0, changed: 9, never-run: 0, failing: 0, stale: 1, fresh: 17 }`, `approvals: { plan: valid, design: skipped, result: missing }`, `na: [J1/live/data-gov-in-api, J1/live/supabase-database, J2/live/supabase-database, J3/live/supabase-database]`; `wf next` shows `stage: build` due to `reproduce-first` on baseline-passing checks (logged in `DOCS/PRODUCT/progress.md` `#2`); Verify `re-review` at `7629d97` closed all findings (`0` open).
- **SEO & Monthly Review:** `03/12/2026` monthly Search Console review due next; `seo/briefs/home.md` & GSC `.xlsx`/`.zip` remain local uncommitted workspace files.

## Pending
- Optional performance follow-up: replace 50-page `.range()` scan on `/v1/commodities` (`11.8–19.1s`) & `/v1/markets` (`11.2s`) with a fast `SELECT DISTINCT` Supabase RPC view (`<300ms`).
- Owner SEO decisions & cleanup: proposed titles (`seo/briefs/`), untrack `seo/plan.md` & `seo/briefs/home.md`, post drafts, link `shrinivasn.com/blog/mandi-api`.
- Non-breaking mobile/roadmap polish: `DOCS/CONTEXT/FUTURE-PLAN.md` (30-day retention, bulk export) and minor UI polish notes.

## Next up (start here)
1. Confirm Vercel live deployment of `0fd6766` (green navbar pill & rate-board footer on `https://mandi-api.vercel.app`) and decide if you want the `<300ms` Supabase `DISTINCT` RPC optimization for `/v1/commodities` & `/v1/markets`.
2. **03/12/2026:** Export Search Console Performance CSVs and run monthly `/seo review` (also check `/playground` indexing).
3. Approve/decide `seo/briefs/` title updates and clean up tracked `seo/` draft files when ready.
