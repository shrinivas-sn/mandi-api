<!-- docs-structure: v1 -->
# DOCS index

One row per `WORK/<date>/` folder. Keep this updated in place — don't let it drift
from what's actually in `WORK/`. Add a row the same session a new day-folder is created.

Dates in this table are written **DD/MM/YYYY** (user is India-based). This is display
text only — the `WORK/<date>/` folder name underneath stays YYYY-MM-DD, since that's
the only format that sorts correctly on disk and in `git log`.

| Date | Summary | Status | Load-bearing | Touches | Continues |
|---|---|---|---|---|---|
| 28/11/2026 | Fixed daily CI timeout via authenticated Vercel `bom1` Mumbai relay, fixed Supabase 1,000-row truncation and silent `200 []` DB errors, added 28 backend tests, added green fresh-data UI highlight; live CI (`46047934623`) and Render (`e737863`) verified | active | yes | `frontend/api/data-gov.js`, `frontend/vercel.json`, `frontend/src/`, `backend/`, `.github/workflows/daily-ingest.yml`, `DOCS/` | 14/10/2026 |
| 14/10/2026 | Added five researched SEO posts, linked them across the blog, tested mobile routes and code examples | active | yes | `frontend/src/blogRoutes.js`, `frontend/src/pages/blog/`, `frontend/src/components/Seo.jsx`, `DOCS/` | 13/10/2026 |
| 13/10/2026 | SEO pass from Search Console data (Agmarknet post retitled, home links to posts, meta trimmed); portfolio canonical check; catch-up ingest from India after GitHub runners lost access to data.gov.in | active | yes | `frontend/src/`, `frontend/scripts/prerender.js`, `seo/`, `.gitignore` | 05/10/2026 |
| 05/10/2026 | Merged SEO branch work into `main`, added STATUS and DECISIONS; found ingest silently failing since 25/09 (data.gov.in outage), made it fail loudly, added stale-data UI, fixed mobile overflow | active | yes | `frontend/scripts/`, `frontend/src/`, `backend/scripts/ingest.js`, `seo/`, `DOCS/` | — |

See `STATUS.md` for where things stand and `CONTEXT/` for architecture,
backend/frontend design, build-spec docs, and the decisions log.

**Status** — `active` (in progress), `done` (finished, not touched again), `superseded`
(a later entry replaced this approach), `abandoned` (started, dropped, note why in the
WORK.md itself).

**Load-bearing** — `yes` if this session's decisions still constrain current
architecture/behavior, even if old. `no` once it's fully superseded or irrelevant to
anything still standing.

**Touches** — rough file paths or feature areas, used by `/recap` to decide whether
an old-but-load-bearing entry is relevant to what you're doing right now.

**Continues** — if this session picks up a multi-day work item, point at the earlier
date so recap follows the thread instead of treating same-topic sessions as unrelated.
