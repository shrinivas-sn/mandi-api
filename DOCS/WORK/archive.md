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
