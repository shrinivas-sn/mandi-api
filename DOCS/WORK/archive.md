# STATUS archive

Lines moved verbatim out of `DOCS/STATUS.md` when they were resolved or trimmed.

## 05/10/2026

From "Current state":
- Latest SEO commit `413043a`:
  - one meta description per page
  - real `dist/404.html`; catch-all rewrite removed from `vercel.json`
  - og:image / twitter:image on every page
  - Playground, Docs, Status page titles are `<h1>`
  - `postbuild` runs `scripts/verify-seo.mjs` (9 errors before, 0 after)
- Checked 05/10/2026 — Vercel deploy of `4107482` succeeded (commit status `success`), so the `postbuild` SEO check passed.
- Checked 05/10/2026 — `public-apis/public-apis` PR #6789 is merged. Other open PRs there (#7589, #7590) belong to other projects.

From "Pending":
- Unrelated to SEO (`DOCS/CONTEXT/FUTURE-PLAN.md`): 1-year data retention purge in `ingest.js`, more states, bulk CSV/JSON export, in-memory query caching.

From "Next steps":
None planned for the SEO work. The unrelated items under Pending are the only open work.

## 11/11/2026 — trimmed from STATUS.md

From "Current state":
- **Daily ingest fails from GitHub Actions.** Since about 09/10 runners get `UND_ERR_CONNECT_TIMEOUT` to data.gov.in, while a request from India worked on 13/10; the network cause is unconfirmed. A manual `npm run ingest` from the owner's PC on 13/10 saved 6,435 rows (data now 13/10). The 25/09–12/10 gap stays.
- Brief for `/` is drafted at `seo/briefs/home.md`, awaiting owner approval.
- Search Console (13/10): 3 of 8 pages indexed; 5 "Discovered - currently not indexed". No conflict with shrinivasn.com (all canonicals self-referencing).

From "Pending":
- Owner: Request indexing in Search Console for the 5 previously uncrawled pages and the new posts after deployment.
- Remaining SEO work: owner approval for `seo/briefs/home.md`; per-state live-data pages; older-page and playground briefs.

From "Next up (start here)":
1. Decide how the daily ingest runs from India (self-hosted runner or other); until then run `npm run ingest` in `backend/` by hand.
2. Re-export Search Console Performance ~27/10 into `seo/data/` and compare with `seo/data/perf-2026-10-13/`.
3. Monitor indexing of the new posts in Search Console; prepare the planned per-state live-data pages after the home brief decision.

## 28/11/2026 — trimmed from STATUS.md

From "Current state" (11/11/2026):
- **Daily ingest still fails from GitHub Actions (checked 11/11/2026).** Every scheduled run from 05/10 to 10/11 failed except 16/10; run 42901254871 (10/11): all 5 states `fetch failed (cause: UND_ERR_CONNECT_TIMEOUT)`. `api.data.gov.in` answers from the owner's PC. The live API's newest data is 16/10/2026; the site still says "daily" and `/playground` shows "Today's Closing Prices (Ingested: 12 Sept 2026)".
- The ingest used to swallow errors and exit 0, so Actions showed green with 0 records saved. Since `e5e7891` it logs the network cause and exits 1, so runs stay red until data.gov.in recovers. It catches up on its own after that.
- Stale-data UI (frontend only, no backend change): home rate-board notice plus a navbar pill (`DataFreshness.jsx`) shown only when the newest `arrival_date` is more than 3 days old (`STALE_AFTER_DAYS` in `frontend/src/utils.js`). The pill checks one state (Maharashtra).

From "Pending" (11/11/2026):
- Move the daily ingest to an Indian IP (e.g. self-hosted GitHub runner on the owner's PC); GitHub-hosted runners can't reach data.gov.in.
- `/v1/commodities` returned only 4 items (7 for Maharashtra) on 05/10; real crop count unconfirmed.

From "Next up (start here)" (11/11/2026):
1. Fix the daily ingest: run it from India (self-hosted runner on the owner's PC, or other); until then run `npm run ingest` in `backend/` by hand. The site's "daily" and "Today's" wording is wrong while it fails.
