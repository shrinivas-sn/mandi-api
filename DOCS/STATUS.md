# Project status

Single running log — update in place each session, don't fork new files or append
without pruning stale lines. This is the primary source `/recap` reads for "where
things stand." Trimmed lines go to `DOCS/WORK/archive.md`.

Project/worktree: `E:\OSC\api-projects\projects\mandi-api` (repo `shrinivas-sn/mandi-api`, branch `main`). Last updated 11/11/2026.

## Current state
- Frontend `frontend/` (React + Vite, prerendered per route for SEO). Backend `backend/` on Render, data in Supabase (separate account, not connected to Claude).
- **Daily ingest still fails from GitHub Actions (checked 11/11/2026).** Every scheduled run from 05/10 to 10/11 failed except 16/10; run 42901254871 (10/11): all 5 states `fetch failed (cause: UND_ERR_CONNECT_TIMEOUT)`. `api.data.gov.in` answers from the owner's PC. The live API's newest data is 16/10/2026; the site still says "daily" and `/playground` shows "Today's Closing Prices (Ingested: 12 Sept 2026)".
- The ingest used to swallow errors and exit 0, so Actions showed green with 0 records saved. Since `e5e7891` it logs the network cause and exits 1, so runs stay red until data.gov.in recovers. It catches up on its own after that.
- Stale-data UI (frontend only, no backend change): home rate-board notice plus a navbar pill (`DataFreshness.jsx`) shown only when the newest `arrival_date` is more than 3 days old (`STALE_AFTER_DAYS` in `frontend/src/utils.js`). The pill checks one state (Maharashtra).
- Navbar (`ae88009`) has no width breakpoints: `useFitMode` in `Navbar.jsx` measures what fits and picks a mode (`wide`, `links`, `menu`, `tight`), which sets the pill label (full date, "Prices 24 Sept", date only) and the hamburger. "API Live" moves into the menu when collapsed. Owner checked mobile on the live site: looks good.
- Mobile: sideways overflow fixed on all 8 routes (probe: 32/32 pass at 320, 390, 768 and 844 landscape). Root cause: `.container` auto margins inside the flex column let `<main>` grow to its widest code line.
- SEO plan `seo/plan.md` is owner-approved (05/10/2026). The Agmarknet 2.0 API post is built; per-state "mandi price today" pages remain planned (each must show its own live data). The mandi prices dataset page is deferred until bulk export exists.
- SEO pass 13/10 (see `WORK/2026-10-13`): Agmarknet post retitled for "agmarknet api key", home "Guides" links, meta trimmed. `verify-seo --dist`: 0 errors, 3 warnings (home title/description kept on purpose: best CTR).
- SEO content 14/10 (see `WORK/2026-10-14`): five new posts cover Agmarknet 2.0, Python, Agmarknet versus e-NAM, data freshness and voice agents. Eight posts total; internal links and article Open Graph metadata added. Production build prerenders 13 routes; five new routes passed 320/390px checks. Extracted examples passed syntax and live API checks; voice handler passed 16 edge cases. Deployed site passed live SEO verification (0 errors, 3 known warnings).
- **SEO Diagnose and Review, 11/11/2026** (report: `seo/review-2026-11-11.md`, git-ignored). `/playground`: indexable (`verify-seo --page` 0 errors), but "URL is unknown to Google"; indexing requested 11/11. Review compared Search Console 13/10–09/11 with 15/09–12/10 (`seo/data/google/2026-11-09/`, `2026-10-12/`): home clicks 129 → 92; the two Agmarknet posts compete for "agmarknet api". Owner said yes to all 7 fixes; none applied.
- Proposed text, waiting for owner approval: `seo/briefs/playground.md` (new, target "mandi rate api"), and new sections in `seo/briefs/agmarknet-api-alternative.md`, `agmarknet-2-api.md`, `home.md` (no change proposed for home).
- **Monthly SEO review, manual.** Every month on the 3rd: export Search Console Performance (Pages and Queries CSV) for the last 28 days and the 28 before into `seo/data/google/<end date>/`, then run `/seo review`. Next: **03/12/2026**. The scheduled job (`$DEV_RECIPES_ROOT/tools/scheduled-jobs/seo-monthly-review.md`) is written but not switched on (owner, 11/11/2026): the PC is not always on and exports are by hand until Search Console is connected.

## Pending
- Move the daily ingest to an Indian IP (e.g. self-hosted GitHub runner on the owner's PC); GitHub-hosted runners can't reach data.gov.in.
- Owner: approve or change the proposed titles and descriptions (briefs above); then the text is written and fact-checked.
- Owner: link shrinivasn.com/blog/mandi-api to `/docs` and `/playground`; its "365-day purge" claim is not built.
- `seo/plan.md` and `seo/briefs/home.md` are tracked in this public repo; owner to untrack.
- Remaining SEO work: per-state live-data pages (they would take "mandi price chart" if the `/playground` target moves).
- Show HN and r/developersIndia drafts exist but are not posted. Space them out, not the same day.
- Mobile probe findings not fixed (no layout break): footer text 12.8–13.6px, logo `<img>` has no width/height, animations ignore reduced motion, docs sidebar is 83% of the height in phone landscape.
- `DOCS/CONTEXT/FUTURE-PLAN.md`: 30-day retention cap counted from the newest `arrival_date` (not today), more states, bulk export, query caching.
- `/v1/commodities` returned only 4 items (7 for Maharashtra) on 05/10; real crop count unconfirmed.

## Next up (start here)
1. Fix the daily ingest: run it from India (self-hosted runner on the owner's PC, or other); until then run `npm run ingest` in `backend/` by hand. The site's "daily" and "Today's" wording is wrong while it fails.
2. Owner decision on the proposed titles and the `/playground` target (briefs listed above); then write the text.
3. 03/12/2026: monthly SEO review (export, then `/seo review`); also check whether `/playground` is indexed.
