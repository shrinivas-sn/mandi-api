# SEO plan — Mandi Price API (mandi-api.vercel.app)

Evidence: Google autocomplete (`suggestqueries.google.com`, `hl=en`, `gl=in`), 05/10/2026.
"People also ask" not gathered: Google returns no results page to a plain fetch. No Search
Console or Bing CSV in `seo/data/` yet, so no row has a number.

| Page | Target search | Intent | Questions to answer | Evidence (source, date) | Status |
|---|---|---|---|---|---|
| `/` | mandi price api (variants: mandi prices api, mandi market price api, live mandi price api, mandi api key, crop price api india, agriculture market price api) | do | Is it free? Does it need an API key? Which states and crops? How often is it updated (daily, not live)? Where does the data come from? | autocomplete, 05/10/2026: "mandi price api", "live mandi price api", "mandi market price api", "mandi api key", "mandi prices api", "crop price api india", "agriculture market price api" | approved 05/10/2026 |
| `/playground` | mandi price chart | do | Can I see a price trend for one crop in one market? How far back does history go? | autocomplete, 05/10/2026: "mandi price chart" (under "mandi price data") | approved 05/10/2026 |
| `/docs` | none (branded, navigational) | find | Which endpoints exist? What parameters and errors? | — | approved 05/10/2026 |
| `/status` | none | find | Is the API up? What are the rate limits? | — | approved 05/10/2026 |
| `/blog` | none (hub that links the posts) | find | — | — | approved 05/10/2026 |
| `/blog/agmarknet-api-alternative` | agmarknet api (variants: agmarknet api key, is agmarknet api free, agmarknet data api, agmarknet gov in api, agmarknet portal api) | compare | Does Agmarknet have an API? Is it free? Does it need a key? What is the keyless alternative? | autocomplete, 05/10/2026: "agmarknet api", "agmarknet api key", "is agmarknet api free", "agmarknet data api", "agmarknet gov in api", "agmarknet portal api" | approved 05/10/2026 (retarget from "agmarknet api alternative", which autocomplete does not show) |
| `/blog/apmc-mandi-price-data-guide` | mandi price data (variants: mandi prices dataset, agmarknet mandi price data, what is mandi price) | learn | What is mandi price data? Where is the dataset? What fields does it have? | autocomplete, 05/10/2026: "mandi price data", "mandi prices dataset", "agmarknet mandi price data", "what is mandi price" | approved 05/10/2026 |
| `/blog/data-gov-in-vs-mandi-api` | data.gov.in api key (variants: data gov in agmarknet api, data gov api rate limit, data gov in api documentation) | do | How do I get a data.gov.in API key? What is its rate limit? Which dataset holds Agmarknet prices? | autocomplete, 05/10/2026: "data.gov.in api key", "data gov api key india", "data gov in agmarknet api", "data gov api rate limit", "data gov in api documentation" | approved 05/10/2026 |
| `/blog/mandi-prices-vs-msp-benchmarks` | msp vs mandi price (variants: minimum support price comparison api, mandi price benchmark, crop price parity api) | compare | What is the difference between mandi modal rates and statutory MSP? How to calculate price realization? | demand analysis & sister API integration, 17/10/2026 | approved 17/10/2026 |
| `/blog/commodity-price-volatility-tracker` | mandi price volatility (variants: onion price api, tomato mandi price tracker, apmc price surge detection) | do | How volatile are vegetable prices? How to measure day-over-day price velocity and supply shocks? | demand analysis & agri volatility tracking, 17/10/2026 | approved 17/10/2026 |

## Gaps (proposed pages, owner decisions below)

| Search | Evidence | Owner decision |
|---|---|---|
| agmarknet 2.0 api — a post on what the Agmarknet 2.0 portal changed for anyone pulling its data, and whether it has an API | autocomplete, 05/10/2026: "agmarknet 2.0 api", "agmarknet 2.0 portal", "agmarknet 2.0 go-live date" | Approved 05/10/2026 |
| mandi prices dataset — a download page for bulk CSV/JSON. Depends on the bulk export endpoint in `DOCS/CONTEXT/FUTURE-PLAN.md`, which is not built | autocomplete, 05/10/2026: "mandi prices dataset", "mandi price data" | Not approved: deferred until the bulk export endpoint is built |
| mandi price today `<state>` / apmc price list today karnataka — consumer pages with today's prices per covered state. Allowed only if each page shows its own state's live data; head terms with heavy competition, and the site has no custom domain | autocomplete, 05/10/2026: "mandi prices today", "mandi price karnataka", "apmc price list today karnataka", "mandi bhav today" | Approved 05/10/2026. Condition: each page shows its own state's live data |

Approved by: owner, 17/10/2026

## Proposed 12/12/2026 (not yet approved; rows above stay approved as they are)

Evidence: Search Console, 90 days to 10/12/2026 (`seo/data/google/2026-12-10/`): 402 clicks, 5,034 impressions in 90 days (best portal). Executed through `E:/OSC/DOCS/PLAN-api-seo.md`.

| Page — search | Intent | Evidence | What to change (spec) | Owner decision |
|---|---|---|---|---|
| `/blog/agmarknet-2-api (retitle)` — agmarknet 2.0 (variants: agmarknet 2.0 portal, agmarknet 2.0 api, agmark 2.0) | learn | GSC: "agmarknet 2.0" 257 impressions, 0 clicks, position 6.33; "agmark 2.0" 53 impressions, 0 clicks, position 6.4; page 22 clicks / 1,107 impressions (2.0%). AC: "agmarknet 2.0 portal", "agmarknet 2.0 login", "agmarknet 2.0 go-live date" | Searchers want the portal itself. Change the title from "Agmarknet 2.0 API: What Developers Can Use" to "Agmarknet 2.0: What Changed and How to Get Its Prices" and the description to open with what Agmarknet 2.0 is and where the official portal is. Add one short section near the top: "Where is the Agmarknet 2.0 portal?" with the official link, read live that day. Source: `frontend/src/blogRoutes.js` (search text `Agmarknet 2.0 API: What Developers Can Use`). | pending |
| `/blog/agmarknet-api-alternative (keep)` — agmarknet api key (already targeted) | compare | GSC: "agmarknet api key" 87 impressions, 6 clicks, position 6.01; "agmarknet api" 65 impressions, 9 clicks, position 8.05 | No change. Title already says "Agmarknet API Key". Re-check at the next review. | pending |

Data:
- `seo/data/google/2026-09-11/Pages.csv`
- `seo/data/google/2026-09-11/Queries.csv`
- `seo/data/google/2026-12-10/Pages.csv`
- `seo/data/google/2026-12-10/Queries.csv`
