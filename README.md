# Mandi Price API (v1 / MVP)

[![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC_BY--NC--SA_4.0-lightgrey.svg)](https://creativecommons.org/licenses/by-nc-sa/4.0/)

Originally created by shrinivas-sn — first released July 2026. Open for community use and contribution under the license below.

Free, open, keyless REST API serving daily agricultural mandi (wholesale market) prices across 5 major Indian states, sourced from the Government of India's open data portal (`data.gov.in`).

---

## 🌟 Key Features

- **Open & Keyless:** No developer registration or API key required.
- **5 Supported Indian States:** Maharashtra, Uttar Pradesh, Punjab, Madhya Pradesh, Karnataka.
- **Real Per-Page Routes:** `react-router-dom` gives `/`, `/playground`, `/docs`, and `/status` their own crawlable URLs, plus a `404` fallback — no longer a single-page tab switcher.
- **SEO Foundation:** Per-page metadata (title/description/canonical/OG/Twitter) via `react-helmet-async`, JSON-LD structured data, and a build-time static-prerender step (Puppeteer) so crawlers get real HTML per route, not an empty shell. `robots.txt` and `sitemap.xml` are generated from the same route manifest at build time.
- **Mobile-Responsive:** Collapsing hamburger nav, fluid type, and single-column layouts below 768px.
- **Earthy/Harvest Design System:** A mandi rate-board–inspired visual identity (slate-green base, turmeric-gold/rust accents) instead of a generic dark-glass SaaS look — see `frontend/src/index.css`.
- **Live Rate Board:** The homepage hero fetches and renders real current prices instead of marketing copy.
- **Searchable Custom Dropdowns:** Custom dropdowns with built-in real-time search bars (`CustomSelect.jsx`); `RegionSelector.jsx` is a thin state-list wrapper around it.
- **Cascading Filter Logic:** Step 1 State ➔ Step 2 Market ➔ Step 3 Crop (guarantees 100% valid non-zero results).
- **Build With AI Prompt Spec:** One-click copy/downloadable Markdown API spec optimized for LLMs (*ChatGPT, Claude, Gemini, Antigravity*).
- **Dynamic Ingestion Timestamp Badge:** Live IST timestamp badge tracking exact Supabase ingestion time (`latest_fetched_at`).
- **Docs Page ScrollSpy:** `IntersectionObserver` tracking active sections automatically as developers scroll.
- **Daily Automated Ingestion:** Scheduled daily pull at 15:00 UTC (8:30 PM IST) via GitHub Actions running on Node.js 22.x.
- **Rate Limited:** Protected by `express-rate-limit` (100 requests per 15 minutes per IP).
- **Developer Portal & Interactive Playground:** React portal with live request testing, code generators, JSON output viewer, and trend visualizer graphs.

---

## 📁 Repository Architecture

```
mandi-api/
├── LICENSE                      # CC BY-NC-SA 4.0 International License
├── README.md                    # Repository documentation & quick start guide
├── DOCS/                        # Technical Architecture & Developer Guides
│   ├── MANDI-API-BUILD-SPEC.md   # Initial build specification blueprint
│   ├── FRONTEND.md               # Frontend architecture, components & ScrollSpy specs
│   ├── BACKEND.md                # Backend REST API, schema & Node 22.x ingestion pipeline
│   ├── FULL-API-APP.md           # End-to-end full-stack system architecture blueprint
│   └── FUTURE-PLAN.md            # 1-year rolling retention policy & roadmap
├── backend/                      # Node 22.x + Express 4.x REST API & Ingestion Pipeline
│   ├── src/
│   │   ├── index.js             # Express app, rate limiter, CORS, routes
│   │   ├── db.js                # Supabase client singleton setup
│   │   ├── validators.js        # Input validation & error envelope helpers
│   │   └── controllers/
│   │       ├── states.js        # GET /v1/states
│   │       ├── commodities.js   # GET /v1/commodities (supports state & market filtering)
│   │       ├── markets.js       # GET /v1/markets
│   │       └── prices.js        # GET /v1/prices & GET /v1/prices/history
│   ├── scripts/
│   │   ├── states.config.js    # State names & government spellings config
│   │   └── ingest.js           # Daily pull, pacing, deduplication & upsert script
│   ├── schema.sql               # Supabase database table & index creation SQL
│   ├── .env                     # Local environment configuration
│   └── package.json
├── frontend/                     # React 18 + Vite 6 Developer Portal
│   ├── public/
│   │   ├── favicon.png          # App icon & tab favicon
│   │   └── logo.png             # Brand logo emblem
│   ├── scripts/
│   │   └── prerender.js        # Postbuild static-prerender + sitemap.xml/robots.txt generator
│   ├── src/
│   │   ├── components/         # Navbar, StatusBadge, CustomSelect, RegionSelector, AiSpecButton, CodeSnippet, JsonViewer, PriceChart, Seo
│   │   ├── pages/              # HomePage, PlaygroundPage, DocsPage, StatusPage, NotFoundPage
│   │   ├── data/
│   │   │   └── aiSpec.js       # Static LLM prompt spec module
│   │   ├── routes.js           # Single route manifest (paths, nav labels, SEO titles/descriptions)
│   │   ├── utils.js            # Shared formatters (e.g. formatIngestionTime)
│   │   ├── config.js           # Base URL + SITE_URL resolution (Vite and plain-Node safe)
│   │   ├── App.jsx             # react-router routes shell
│   │   └── index.css            # Earthy/harvest mandi rate-board design system
│   ├── vite.config.js
│   ├── api/
│   │   └── data-gov.js         # Authenticated Mumbai (bom1) GET relay for data.gov.in
│   ├── vercel.json              # Pins Serverless Function region to Mumbai (bom1) with no URL rewrites
│   └── package.json
└── .github/
    └── workflows/
        └── daily-ingest.yml     # Daily GitHub Actions ingestion workflow (Node 22.x)
```

---

## 🚀 Quick Start Guide

### 1. Database Setup (Supabase)

Copy and execute [`backend/schema.sql`](backend/schema.sql) in your [Supabase SQL Editor](https://supabase.com/dashboard):

```sql
CREATE TABLE IF NOT EXISTS mandi_prices (
  id BIGSERIAL PRIMARY KEY,
  state TEXT NOT NULL,
  district TEXT NOT NULL,
  market TEXT NOT NULL,
  commodity TEXT NOT NULL,
  variety TEXT,
  grade TEXT,
  arrival_date DATE NOT NULL,
  min_price NUMERIC,
  max_price NUMERIC,
  modal_price NUMERIC,
  fetched_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (state, market, commodity, variety, arrival_date)
);

CREATE INDEX IF NOT EXISTS idx_state_commodity_date ON mandi_prices (state, commodity, arrival_date);
CREATE INDEX IF NOT EXISTS idx_market ON mandi_prices (market);
```

### 2. Backend Setup

```bash
cd backend
npm install
npm run dev
npm test
```

### 3. Run Ingestion Script Manually

```bash
cd backend
npm run ingest
```

If running daily ingestion from outside India (such as GitHub Actions US runners), configure the Vercel `bom1` (Mumbai) relay secret (`INGEST_RELAY_SECRET`) on both Vercel and GitHub Actions; `backend/scripts/ingest.js` automatically uses `DATA_GOV_RELAY_URL` when set and fetches `api.data.gov.in` directly when unset.

### 4. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

For a production build (`npm run build`), set `VITE_SITE_URL` to the real deployed frontend domain (e.g. `https://mandi-api.vercel.app`) — it's used for canonical/OG tags, `sitemap.xml`, and `robots.txt`, all generated at build time by `scripts/prerender.js`. Without it, these fall back to a placeholder domain.

---

## 📖 API Endpoints Reference

All endpoints are prefixed with `/v1`:

| Endpoint | Method | Required Params | Optional Params | Purpose |
|---|---|---|---|---|
| `/v1/states` | `GET` | — | — | List supported 5 Indian states |
| `/v1/commodities` | `GET` | — | `state`, `market` | List distinct commodities (supports market filter) |
| `/v1/markets` | `GET` | `state` | — | List active mandis in a state |
| `/v1/prices` | `GET` | `state` OR `commodity` | `market`, `variety`, `date` | Latest crop prices matching filters |
| `/v1/prices/history` | `GET` | `state`, `commodity` | `market`, `from`, `to` | Trend data over date ranges |

### Standard Response Envelope

```json
{
  "success": true,
  "data": [
    {
      "state": "Maharashtra",
      "district": "Nagpur",
      "market": "Nagpur APMC",
      "commodity": "Onion",
      "variety": "Local",
      "arrival_date": "2026-07-28",
      "min_price": 1200,
      "max_price": 1800,
      "modal_price": 1500,
      "fetched_at": "2026-07-28T20:31:05.000Z"
    }
  ],
  "meta": {
    "count": 1,
    "state": "Maharashtra",
    "commodity": "Onion",
    "latest_fetched_at": "2026-07-28T20:31:05.000Z"
  }
}
```

---

## 🔒 GitHub Actions Secrets Configuration

In your GitHub repository under **Settings → Secrets and variables → Actions**, add:

- `SUPABASE_URL`: Your Supabase Project URL (`https://xxxx.supabase.co`)
- `SUPABASE_SERVICE_KEY`: Your Supabase Service Role API Key
- `DATA_GOV_API_KEY`: `<YOUR_DATA_GOV_API_KEY>`
- `INGEST_RELAY_SECRET`: Shared bearer secret matching the Vercel `INGEST_RELAY_SECRET` environment variable (so GitHub Actions reaches `data.gov.in` via the Mumbai `bom1` relay `/api/data-gov`)

---

## 🤝 Contributing

Community contributions (new states, bug fixes, docs) are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for setup, coding conventions, and the PR process.

---

## 📄 License

This project is licensed under CC BY-NC-SA 4.0 — you're free to use, modify, and learn from this code for personal and non-commercial projects, with attribution. Commercial use or launching a competing paid service using this code is not permitted without permission. See [LICENSE](LICENSE) for details.

<!-- identity:start -->
## Built by

Built and maintained by [Shrinivas Nemagoudar](https://www.shrinivasn.com/) ([GitHub](https://github.com/shrinivas-sn)). Why this API exists, and how to report a bug, a data error or a feature request: [About page](https://mandi-api.vercel.app/about).
More free India data APIs by Shrinivas Nemagoudar: [23 more on the About page](https://mandi-api.vercel.app/about#more-apis).
<!-- identity:end -->
