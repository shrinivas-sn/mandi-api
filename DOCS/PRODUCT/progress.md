# Progress

## Survey

### Owner's notes
- 2026-11-27: "ok can you check the mandi api daily ci or whatever teh ci is running daily or hourly i don't know daily i am getting email of mandi api fail , i mean i ws told that the data.gov.in is not updating the mandi api prices either they are not updteing or we are not up to date if they have made some changes in their data set can you debug into this make sure you don't miss any edgecases, and also make sure you check what is missing in this data why its not getting updated teh logic and the core idea of this api is good but i don't know where i am missing so can you help me here"
- 2026-11-27: "ok what is the issue you found here can you tell me /short and tehn go ahead with your enxt steps properly and make sure you use proper wf or whatever you need to complete this fix"
- 2026-11-27: "and ha the supabase is not in the shrinusn2001@gmail.com, its in my secondary account so just work on the project we can test that on remote or either you can check or make work on the ci so that you get an idea properly what issue neesd to be fix, and don't hardcode for the sake of this fix got it jsut saying don't make any complixity or too much hardcoding like locally creating db or whatever you told i don't know i am just flagging you don't overengineer things if they can be manyally reviewd for your referece if you can't do that i will give you waht you need"

### What is in the folder
- `backend/`: Express 4 + `@supabase/supabase-js` API (`src/index.js`, `src/db.js`, `src/validators.js`, `src/controllers/{states,commodities,markets,prices}.js`), ingestion script (`scripts/ingest.js`, `scripts/states.config.js`), `schema.sql`, `package.json` (`start`, `dev`, `ingest`; no `test` script).
- `frontend/`: React 18 + Vite 6 + `react-router-dom` 7 portal (`src/pages/*`, `src/components/*`, `scripts/prerender.js`, `scripts/verify-seo.mjs`), `package.json` (`dev`, `build`, `postbuild`, `preview`).
- `.github/workflows/daily-ingest.yml`: daily cron `0 15 * * *` on `ubuntu-latest`.
- `DOCS/`, `seo/`, `api.json`, `README.md`, `CONTRIBUTING.md`, `LICENSE`.

### Commands run & observed output
- `node src/index.js` + `GET http://localhost:3000/health` → `200 {"status":"ok","service":"Mandi Price API","version":"v1","timestamp":"2026-11-27T16:53:56.668Z"}`.
- `npm --prefix frontend run build` (`vite build` + `prerender.js` + `verify-seo.mjs --dist dist`) → `Generated sitemap.xml from route manifest`, `Generated robots.txt`, `verify-seo: build dist, 15 pages from the sitemap ... 0 errors, 3 warnings`.
- Live `api.data.gov.in` probe from Indian IP (`2026-11-27`): `200`, `16,995` total records, `updated: 2026-11-27T16:01:03Z`, 10 expected fields unchanged, `27/11/2026` records present for all 5 states (`Maharashtra: 1119`, `Uttar Pradesh: 339`, `Punjab: 749`, `Madhya Pradesh: 2002`, `Karnataka: 45`).
- Live Render API (`https://mandi-api.onrender.com`): `/health` `200`, `/v1/states` `200` (5 states), `/v1/commodities?state=Maharashtra` `200` (`count: 7`, only `Ajwan`..`Bajra(Pearl Millet/Cumbu)`), `/v1/prices?state=Maharashtra&commodity=Onion` `200` (latest `arrival_date: "2026-10-16"`).
- GitHub Actions `daily-ingest.yml` (`gh run list`, latest `45910613487` on `2026-11-26`): all 5 states failed with `fetch failed (cause: UND_ERR_CONNECT_TIMEOUT)`.

### Works (seen running)
- Express backend starts cleanly and serves `/health`, `/v1/states`, `/v1/commodities`, `/v1/markets`, `/v1/prices`, `/v1/prices/history` on Render and locally.
- Frontend Vite build, Puppeteer prerendering (15 routes + `404.html`), and `verify-seo.mjs --dist dist` pass (`0 errors, 3 warnings`).
- `api.data.gov.in` resource `9ef84268-d588-465a-a308-a864a43d0070` updates daily and answers `200` with unchanged schema from an Indian IP.

### Claimed (docs/comments, not seen running)
- Scheduled daily ingestion via GitHub Actions (`daily-ingest.yml`) and "Today's Closing Prices" / "daily" portal wording (broken since `2026-10-16` because US GitHub runner IPs time out connecting to `api.data.gov.in`).
- `FUTURE-PLAN.md` 30-day/365-day rolling data retention (not implemented).

### Missing
- Backend automated test suite (no `backend/test/` or `npm test` script in `backend/package.json`).
- Working non-US/Indian-reachable execution path for daily `ingest.js` (plus `AbortSignal.timeout` and string `.trim()` in `ingest.js`).
- Pagination past PostgREST's 1,000-row cap in `/v1/commodities`, `/v1/markets`, and `/v1/prices/history`, and proper error responses instead of silent `200 []` on DB errors.

## Log
<!-- Newest last: date, stage, done, verified, next. -->
- 2026-11-27 job fix: fix daily ingestion failing on CI and backend 1000-row truncation bugs
- 2026-11-27 remove-profile web-ui: fix job covers backend controllers and daily ingestion only; frontend UI is untouched
- 2026-11-27 lock J1-1, J1-F1, J1-F2, J1-F3, J2-1, J2-F1, J2-F2, J3-1, J3-F1, J3-F2, base/skeleton, base/secrets, base/dependencies, base/errors-visible, base/config-checked, base/data-restore, base/rollback, http-api/contract, http-api/input-validation, http-api/repeat-safe, http-api/health, data-pipeline/rerun-safe, data-pipeline/crash-resume, data-pipeline/upstream-change, data-pipeline/backfill, data-pipeline/freshness-alert, data-pipeline/copy-run: specify: initial QA checks and fix-reproduction tests
- 2026-11-27 lock J1-1, J1-F1, J1-F2, J1-F3, J2-1, J2-F1, J2-F2, J3-1, J3-F1, J3-F2, base/skeleton, base/secrets, base/dependencies, base/errors-visible, base/config-checked, base/data-restore, base/rollback, http-api/contract, http-api/input-validation, http-api/repeat-safe, http-api/health, data-pipeline/rerun-safe, data-pipeline/crash-resume, data-pipeline/upstream-change, data-pipeline/backfill, data-pipeline/freshness-alert, data-pipeline/copy-run: specify: fix J1-1 state trim assertion and lock all QA checks
- 2026-11-27 Specify: QA checks and fix-reproduction tests completed (`backend/test/{helpers,ingest,api,quality}.test.js`); `usage-report` returned 0 because Antigravity subagent session logs are not in Claude session logs, so QA token count is logged as `not reported`.
- 2026-11-27 Specify: Combined `plan-review` (`product`, `security`, `reliability`, `owner` at `594eb9f0f93d`) logged 1 `blocker` (`owner` — unresolved `J1` Indian-IP execution path), 5 `major`, and 1 `minor` finding in `reviews.md`; `usage-report` not applicable for Antigravity subagent (`not reported`).
- 2026-11-27 lock J1-1, J1-F1, J1-F2, J1-F3, J2-1, J2-F1, J2-F2, J3-1, J3-F1, J3-F2, base/skeleton, base/secrets, base/dependencies, base/errors-visible, base/config-checked, base/data-restore, base/rollback, http-api/contract, http-api/input-validation, http-api/repeat-safe, http-api/health, data-pipeline/rerun-safe, data-pipeline/crash-resume, data-pipeline/upstream-change, data-pipeline/backfill, data-pipeline/freshness-alert, data-pipeline/copy-run: specify: address plan-review findings with Mumbai bom1 relay, order(id) 50k pagination, sanitized 500s, trust proxy, and ingest hardening
- 2026-11-27 Specify: Declined 4 outside-service live checks via `wf na` (`J1/live/data-gov-in-api`, `J1/live/supabase-database`, `J2/live/supabase-database`, `J3/live/supabase-database`) per owner words; combined `re-review` at `c0658a4e54b7` closed all 7 prior findings and passed all 4 lenses (`not reported` tokens in Antigravity logs); owner approved plan (`wf approve plan`).
- 2026-11-27 lock J3-1: build: fix J3-1 Mandi-1 vs Mandi-10 fixture collision
- 2026-11-27 Build: QA (`qa-decide`) confirmed `J3-1` test fixture collision (`Mandi-1`..`Mandi-10`), zero-padded fixture markets to `Mandi-01`..`Mandi-10`, and re-locked `J3-1` (`not reported` tokens in Antigravity logs). Finished J1/J2/J3 implementation fixes.
- 2026-11-27 Verify: Ran `wf check --all` (27/27 exit 0, `dirty: false`). Combined `verify-review` at `7a4f5bd` logged 2 `minor` findings (`security` repeated array query params, `code` whitespace-only `market` mode + `README.md` line 76); fixed both (`e0951d4`), re-ran `wf check --all` (27/27 exit 0, `dirty: false` at `7629d97`), and combined `re-review` closed both minors with all 5 lenses clean (`not reported` tokens in Antigravity logs).
- 2026-12-05 lock data-pipeline/freshness-alert, data-pipeline/upstream-change, data-pipeline/copy-run: owner chose 'Skip if saved (Recommended)': freshness-alert now excuses a late duplicate 0-record run when rows were saved in the last 30 h; helpers.js fake gains select
- 2026-12-05 Specify/Build: run 47452671490 went red because GitHub started the backup ~6.5 h late, after data.gov.in rolled over (0 rows, 5/5 states) though 04/12 was saved. Owner chose "Skip if saved (Recommended)"; `freshness-alert` meaning widened (late 0-record run excused when the state saved rows in the last 30 h), test + fake `select` added, re-locked; test failed on old code (exit 1), then fix. Done same-context (lead wrote test and fix, no fresh QA helper: time).
- 2026-12-05 Verify: `npm test` 29/29; `wf check --needed` 27/27 exit 0, `dirty: false`. Next: push to `main` (owner go), then reviews and `wf next`.
- 2026-12-05 lock data-pipeline/freshness-alert, data-pipeline/upstream-change, data-pipeline/copy-run: owner-lens minor: excuse only when every state is empty (owner's words)
- 2026-12-05 Specify: owner-lens plan review (fresh Sonnet helper, standard) at 50b50cf0a3e7: 1 minor (per-state excuse broader than owner wording; J1/J1-F2 text conflict); fixed, re-review at 70b236211c55 none found. `wf check --needed` 26 run, 0 non-zero, `dirty: false`. Next: owner plan approval.
- 2026-12-05 lock J1-1, J1-F1, J1-F2, J1-F3, J2-1, J2-F1, J2-F2, J3-1, J3-F1, J3-F2, base/skeleton, base/secrets, base/dependencies, base/errors-visible, base/config-checked, base/data-restore, base/rollback, http-api/contract, http-api/input-validation, http-api/repeat-safe, http-api/health, data-pipeline/rerun-safe, data-pipeline/crash-resume, data-pipeline/upstream-change, data-pipeline/backfill, data-pipeline/freshness-alert, data-pipeline/copy-run: test/helpers.js gained a fake select for the owner-approved late-run excuse (05/12); no test meaning changed except data-pipeline/freshness-alert
- 2026-12-05 Build: owner approved plan ("Approve (Recommended)"). Reproduction: pre-fix ingest.js (a355530; its message wrongly says restore) → `wf check data-pipeline/freshness-alert` exit 1; fix restored → `wf check --needed` 14 run, 0 non-zero, `dirty: false`. `wf next` still lists 27 "never failed on the unfixed code" reasons: same tooling issue as Problem 2 (open, owner/accept).
- 2026-12-08 job fix: Measure air quality and address parser first, then fix what loses rows, test first. (owner on the old job: Park it); cleared skips: design (no visual changes in this backend and ingestion fix)
- 2026-12-08 tiny fix: Measure air quality and address parser first, then fix what loses rows, test first. (owner on the old job: Park it) (parks the open fix job at build; baseline: test exit 0, 0 failing lines; build none)
- 2026-12-08 tiny fix: on the old code `node --test test/ingest.test.js` → 4 fail (3 new tests, and J1-1 after its offsets line changed from [0, 100] to [0]: two pages was the bug). The parked job must re-lock the checks that use `backend/test/ingest.test.js`.
- 2026-12-08 tiny done: 3 files, 49 lines, 2.9 min (first commit after 2.5 min), tests pass, owner questions before the first edit 1
- 2026-12-08 the parked fix job is back at build

## Problems

| # | Stage found | What | Impact | Sent to stage | Status |
|---|---|---|---|---|---|
| 1 | build | Check J3-1 in backend/test/api.test.js creates markets Mandi-1..Mandi-10 across 125 dates and queries ?market=Mandi-1, which runs ilike('%Mandi-1%') in prices.js and legitimately matches both Mandi-1 and Mandi-10 (250 rows instead of 125). | J3-1 fails 250 !== 125 even when /v1/prices/history works properly | build (qa-decide) | closed |
| 2 | build | `wf job fix` `reproduce-first` compares `checks.json` against `start` (`652c539`, before any `DOCS/PRODUCT` record existed) and sees all 27 baseline checks as newly added while also counting `e086f9c` (`DOCS/STATUS.md`, `api.json` from moving `E:\mandi-api` -> `E:\OSC`) as `changedOutside`; baseline-passing checks (`base/secrets`, `rerun-safe`, `crash-resume`, `backfill`, `freshness-alert`) cannot exit non-zero on clean unfixed code. | `wf next` flags `never failed on the unfixed code` even after all code fixes pass 27/27 checks | owner / accept | open |

## Usage

| Date | Stage | Role | Effort | How started | Tokens | Minutes |
|---|---|---|---|---|---|---|
| 2026-11-27 | specify | qa | standard | subagent (self) | not reported | 7 |
| 2026-11-27 | specify | reviewer | standard | subagent (self) | not reported | 2 |
| 2026-11-27 | specify | reviewer | standard | subagent (self) | not reported | 2 |
| 2026-11-27 | build | qa | standard | subagent (self) | not reported | 1 |
| 2026-11-27 | verify | reviewer | standard | subagent (self) | not reported | 3 |
| 2026-11-27 | verify | reviewer | standard | subagent (self) | not reported | 1 |
| 2026-12-05 | specify | reviewer | standard | subagent (Sonnet; no earlier rule matched) | 142678 | 1 |
