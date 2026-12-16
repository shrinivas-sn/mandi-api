require('dotenv').config();
const { supabase } = require('../src/db');
const { SUPPORTED_STATES } = require('./states.config');

const API_KEY = (process.env.DATA_GOV_API_KEY || '').trim();
const RELAY_URL = (process.env.DATA_GOV_RELAY_URL || '').trim();
const RELAY_SECRET = (process.env.INGEST_RELAY_SECRET || '').trim();

function validateEnv() {
  if (!API_KEY) {
    console.error('FATAL: DATA_GOV_API_KEY environment variable is missing.');
    process.exit(1);
  }
  if (RELAY_URL && !RELAY_SECRET) {
    console.error('FATAL: INGEST_RELAY_SECRET environment variable is required when DATA_GOV_RELAY_URL is set.');
    process.exit(1);
  }
  if (RELAY_SECRET && !RELAY_URL) {
    console.error('FATAL: DATA_GOV_RELAY_URL environment variable is required when INGEST_RELAY_SECRET is set.');
    process.exit(1);
  }
}

function resolveIngestDate(env = process.env, now = new Date()) {
  const explicit = typeof env.INGEST_DATE === 'string' ? env.INGEST_DATE.trim() : '';
  if (explicit) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(explicit)) {
      throw new Error(`Invalid INGEST_DATE "${explicit}"; expected YYYY-MM-DD`);
    }
    return explicit;
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

const RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const BASE_URL = `https://api.data.gov.in/resource/${RESOURCE_ID}`;
const FETCH_TIMEOUT_MS = 20000;
// More rows than any state has in a day, so each state comes in one request. data.gov.in does not keep
// one row order between requests: pages of 100 gave 1,156 of Maharashtra's 1,217 rows.
const STATE_LIMIT = 10000;
const UPSERT_BATCH = 500;

function redactSecrets(text) {
  let out = String(text ?? '').replace(/api-key=[^&\s)'"]+/gi, 'api-key=[REDACTED]');
  if (API_KEY) out = out.split(API_KEY).join('[REDACTED]');
  if (RELAY_SECRET) out = out.split(RELAY_SECRET).join('[REDACTED]');
  return out;
}

function convertDate(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateStr.trim());
  if (!match) return null;

  const dayNum = Number(match[1]);
  const monthNum = Number(match[2]);
  const yearNum = Number(match[3]);
  const utc = new Date(Date.UTC(yearNum, monthNum - 1, dayNum));

  if (
    utc.getUTCFullYear() !== yearNum
    || utc.getUTCMonth() !== monthNum - 1
    || utc.getUTCDate() !== dayNum
  ) {
    return null;
  }

  return `${match[3]}-${match[2]}-${match[1]}`;
}

function cleanText(val, fallback = null) {
  if (val === undefined || val === null) return fallback;
  const trimmed = String(val).trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function toFinitePrice(val) {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  if (!str) return null;
  const num = Number(str);
  return Number.isFinite(num) ? num : null;
}

// "fetch failed" hides the real network error (timeout, DNS, reset) in err.cause
function describeError(err) {
  const cause = err?.cause ? ` (cause: ${err.cause.code || err.cause.message || err.cause})` : '';
  return redactSecrets(`${err?.message || err}${cause}`);
}

function buildFetchRequest(state, offset, limit) {
  if (RELAY_URL) {
    const relayUrl = new URL(RELAY_URL);
    relayUrl.searchParams.set('state', state);
    relayUrl.searchParams.set('limit', String(limit));
    relayUrl.searchParams.set('offset', String(offset));
    return {
      url: relayUrl.toString(),
      options: {
        headers: {
          Authorization: `Bearer ${RELAY_SECRET}`,
          'x-data-gov-api-key': API_KEY,
        },
      },
    };
  }

  const directUrl = new URL(BASE_URL);
  directUrl.searchParams.set('api-key', API_KEY);
  directUrl.searchParams.set('format', 'json');
  directUrl.searchParams.set('limit', String(limit));
  directUrl.searchParams.set('offset', String(offset));
  directUrl.searchParams.set('filters[state.keyword]', state);

  return { url: directUrl.toString(), options: {} };
}

async function fetchWithRetry(url, fetchOptions = {}, maxRetries = 5) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        ...fetchOptions,
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      return await res.json();
    } catch (err) {
      if (attempt === maxRetries) throw err;
      const delay = Math.pow(2, attempt) * 1500;
      console.warn(`Attempt ${attempt} failed for state query: ${describeError(err)}. Retrying in ${delay}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

function deduplicateRecords(records) {
  const map = new Map();
  records.forEach((r) => {
    const key = `${r.state}|${r.market}|${r.commodity}|${r.variety}|${r.arrival_date}`.toLowerCase();
    map.set(key, r);
  });
  return Array.from(map.values());
}

async function ingestState(state) {
  console.log(`\n========================================`);
  console.log(`Fetching Mandi prices for state: "${state}"...`);
  console.log(`========================================`);

  let upsertedCount = 0;
  let tableMissingError = false;
  let upsertError = null;

  const { url, options } = buildFetchRequest(state, 0, STATE_LIMIT);
  const data = await fetchWithRetry(url, options);
  if (!data || !Array.isArray(data.records)) {
    throw new Error(`Invalid upstream payload for "${state}": missing records array`);
  }
  const fetchedCount = data.records.length;
  const totalRecords = Number(data.total) || 0;
  console.log(`Total reported records for ${state}: ${totalRecords}`);

  for (let i = 0; i < fetchedCount; i += UPSERT_BATCH) {
    const records = data.records.slice(i, i + UPSERT_BATCH);
    const transformed = records
      .map((r) => ({
        state: cleanText(r.state, state),
        district: cleanText(r.district, 'Unknown'),
        market: cleanText(r.market, 'Unknown'),
        commodity: cleanText(r.commodity, 'Unknown'),
        variety: cleanText(r.variety, 'FAQ'),
        grade: cleanText(r.grade, 'FAQ'),
        arrival_date: convertDate(r.arrival_date),
        min_price: toFinitePrice(r.min_price),
        max_price: toFinitePrice(r.max_price),
        modal_price: toFinitePrice(r.modal_price),
        fetched_at: new Date().toISOString(),
      }))
      .filter((r) => r.arrival_date);

    const uniqueBatch = deduplicateRecords(transformed);

    if (uniqueBatch.length > 0) {
      const { error } = await supabase
        .from('mandi_prices')
        .upsert(uniqueBatch, {
          onConflict: 'state,market,commodity,variety,arrival_date',
          ignoreDuplicates: false,
        });

      if (error) {
        if (error.message?.includes('Could not find the table') || error.code === 'PGRST205' || error.message?.includes('does not exist')) {
          tableMissingError = true;
          console.error(`\n❌ TABLE MISSING ERROR: The Supabase table "mandi_prices" does not exist in your database.`);
          console.error(`👉 ACTION REQUIRED: Run backend/schema.sql in your Supabase SQL Editor.`);
          break;
        }
        upsertError = describeError(error);
        console.error(`❌ Error upserting batch for ${state}:`, upsertError);
        break;
      } else {
        upsertedCount += uniqueBatch.length;
      }
    }
  }

  // data.gov.in serves only the current day, so keep the rows that came, but fail the run.
  if (!tableMissingError && !upsertError && fetchedCount < totalRecords) {
    upsertError = `Incomplete data.gov.in answer: ${fetchedCount} of ${totalRecords} rows`;
    console.error(`❌ ${state}: ${upsertError}`);
  }

  if (fetchedCount === 0) {
    console.warn(`\n⚠️ WARNING: State "${state}" returned 0 records on this ingestion run! Please check spelling on data.gov.in if this persists.\n`);
  } else if (!tableMissingError && !upsertError) {
    console.log(`✅ Processed state "${state}": ${fetchedCount} records fetched, ${upsertedCount} records upserted.`);
  }

  return { state, fetchedCount, upsertedCount, tableMissingError, error: upsertError };
}

const RECENT_SAVE_HOURS = 30;

async function savedRecently(state) {
  const cutoff = new Date(Date.now() - RECENT_SAVE_HOURS * 3600 * 1000).toISOString();
  try {
    const { data, error } = await supabase
      .from('mandi_prices')
      .select('state')
      .eq('state', state)
      .gte('fetched_at', cutoff)
      .limit(1);
    if (error) {
      console.error(`❌ Could not check recent rows for "${state}":`, describeError(error));
      return false;
    }
    return Array.isArray(data) && data.length > 0;
  } catch (err) {
    console.error(`❌ Could not check recent rows for "${state}":`, describeError(err));
    return false;
  }
}

async function runIngestion() {
  validateEnv();
  const ingestDate = resolveIngestDate();
  console.log(`Starting Daily Mandi Price Ingestion at ${new Date().toISOString()}...`);
  console.log(`Target ingest date (IST): ${ingestDate}`);
  const summary = [];

  for (const state of SUPPORTED_STATES) {
    try {
      const res = await ingestState(state);
      summary.push(res);
      if (res.tableMissingError) break;
    } catch (err) {
      const detail = describeError(err);
      console.error(`❌ Ingestion failed for state "${state}":`, detail);
      summary.push({ state, fetchedCount: 0, upsertedCount: 0, error: detail });
    }
  }

  console.log(`\n========================================`);
  console.log(`INGESTION COMPLETE SUMMARY:`);
  console.log(`========================================`);
  console.table(summary);

  // Fail the run (red in GitHub Actions, email sent) when any state saved nothing or hit an error.
  // Exception: GitHub can start a scheduled run hours late, after data.gov.in has rolled over to a
  // new, still-empty day. When every state returned 0 records with no error and each state already
  // saved rows within RECENT_SAVE_HOURS, the run is excused; a real outage (nothing saved that long)
  // or one empty state on an otherwise normal day stays red.
  let failedStates = summary.filter((s) => s.error || s.tableMissingError || !s.upsertedCount);
  const allEmpty = summary.length === SUPPORTED_STATES.length
    && summary.every((s) => !s.error && !s.tableMissingError && s.fetchedCount === 0);
  if (allEmpty) {
    const stillFailed = [];
    for (const s of failedStates) {
      if (!(await savedRecently(s.state))) stillFailed.push(s);
    }
    if (stillFailed.length === 0) {
      console.log(`ℹ️ Every state returned 0 records, but each saved rows in the last ${RECENT_SAVE_HOURS} h (late duplicate run after data.gov.in rolled over); not a failure.`);
    }
    failedStates = stillFailed;
  }
  if (failedStates.length > 0) {
    console.error(`\n❌ ${failedStates.length} of ${SUPPORTED_STATES.length} states saved no records: ${failedStates.map((s) => s.state).join(', ')}`);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  runIngestion();
}

module.exports = { resolveIngestDate };
