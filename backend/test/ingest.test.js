'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const test = require('node:test');
const assert = require('node:assert/strict');
const { SUPPORTED_STATES } = require('../scripts/states.config');
const {
  REPO_ROOT,
  createFakeSupabase,
  withServer,
  runIngestBoundary,
} = require('./helpers');

function makeMockRes() {
  const out = { statusCode: 200, headers: {}, body: null };
  return {
    out,
    setHeader(k, v) { out.headers[k.toLowerCase()] = v; },
    status(code) {
      out.statusCode = code;
      return this;
    },
    json(payload) {
      out.body = payload;
      return this;
    },
  };
}

function makeRecord(state, idx, overrides = {}) {
  return {
    state,
    district: `District-${idx}`,
    market: `Market-${idx}`,
    commodity: `Commodity-${idx}`,
    variety: 'Local',
    grade: 'FAQ',
    arrival_date: '27/11/2026',
    min_price: '1000',
    max_price: '1500',
    modal_price: '1250',
    ...overrides,
  };
}

function buildAllStatesPayload(perStateCount = 1) {
  const pagesByState = {};
  for (const state of SUPPORTED_STATES) {
    pagesByState[state] = Array.from({ length: perStateCount }, (_, i) => makeRecord(state, i + 1));
  }
  return pagesByState;
}

test('J1-1: ingests paginated 5-state records, trims whitespace before defaults, works via Mumbai relay & workflow, and deduplicates', async () => {
  const pagesByState = buildAllStatesPayload(1);
  // Maharashtra has 103 records in one request, with trailing-space duplicates that must collapse to one row
  pagesByState.Maharashtra = [
    ...Array.from({ length: 101 }, (_, i) => makeRecord('Maharashtra', i + 1)),
    makeRecord('Maharashtra', 200, {
      state: ' Maharashtra ',
      district: ' Nagpur ',
      market: ' Nagpur APMC  ',
      commodity: ' Onion ',
      variety: '   ',
      grade: '  ',
      arrival_date: '27/11/2026',
    }),
    makeRecord('Maharashtra', 201, {
      state: 'Maharashtra',
      district: 'Nagpur',
      market: 'Nagpur APMC',
      commodity: 'Onion',
      variety: 'FAQ',
      grade: 'FAQ',
      arrival_date: '27/11/2026',
      modal_price: '1400',
    }),
  ];

  const res = runIngestBoundary({
    pagesByState,
    relayUrl: 'https://mandi-api.vercel.app/api/data-gov',
    relaySecret: 'test-relay-secret',
  });
  assert.equal(res.exitCode, 0, `expected exit 0, got ${res.exitCode}\n${res.stderr}`);

  const mhFetchOffsets = res.fetchCalls
    .filter((c) => c.state === 'Maharashtra')
    .map((c) => c.offset);
  assert.deepEqual(mhFetchOffsets, [0]);
  assert.ok(
    res.fetchCalls.every(
      (c) => c.pathname === '/api/data-gov'
        && !c.hasQueryApiKey
        && c.headers.Authorization === 'Bearer test-relay-secret'
        && c.headers['x-data-gov-api-key'] === 'test-api-key'
    ),
    'relay mode must send Bearer secret + x-data-gov-api-key headers without api-key in query'
  );

  const nagpurRows = res.storeRows.filter(
    (r) => r.state.trim() === 'Maharashtra' && r.market.trim() === 'Nagpur APMC' && r.commodity.trim() === 'Onion'
  );
  assert.equal(nagpurRows.length, 1, 'whitespace variant must deduplicate into one stored row');
  assert.equal(nagpurRows[0].market, 'Nagpur APMC');
  assert.equal(nagpurRows[0].commodity, 'Onion');
  assert.equal(nagpurRows[0].district, 'Nagpur');
  assert.equal(nagpurRows[0].variety, 'FAQ');
  assert.equal(nagpurRows[0].grade, 'FAQ');
  assert.equal(nagpurRows[0].arrival_date, '2026-11-27');

  for (const state of SUPPORTED_STATES) {
    assert.ok(res.storeRows.some((r) => r.state === state), `missing saved rows for ${state}`);
  }

  // Verify Mumbai bom1 Vercel config, daily-ingest.yml wiring, and relay handler
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'frontend', 'vercel.json'), 'utf8'));
  assert.deepEqual(vercelCfg.regions, ['bom1']);
  assert.equal(vercelCfg.rewrites, undefined);

  const workflowYml = fs.readFileSync(path.join(REPO_ROOT, '.github', 'workflows', 'daily-ingest.yml'), 'utf8');
  assert.match(workflowYml, /DATA_GOV_RELAY_URL/);
  assert.match(workflowYml, /INGEST_RELAY_SECRET/);

  const relayMod = await import(pathToFileURL(path.join(REPO_ROOT, 'frontend', 'api', 'data-gov.js')).href);
  const origFetch = globalThis.fetch;
  const origSecret = process.env.INGEST_RELAY_SECRET;
  process.env.INGEST_RELAY_SECRET = 'test-relay-secret';
  const upstreamCalls = [];
  globalThis.fetch = async (url, opts) => {
    upstreamCalls.push({ url: String(url), signal: opts?.signal });
    return {
      ok: true,
      status: 200,
      async json() { return { total: 1, records: [makeRecord('Maharashtra', 1)] }; },
    };
  };
  try {
    const mock = makeMockRes();
    await relayMod.default({
      method: 'GET',
      query: { state: 'Maharashtra', offset: '0', limit: '100' },
      headers: {
        authorization: 'Bearer test-relay-secret',
        'x-data-gov-api-key': 'test-api-key',
      },
    }, mock);
    assert.equal(mock.out.statusCode, 200);
    assert.equal(mock.out.body.records.length, 1);
    assert.equal(upstreamCalls.length, 1);
    assert.match(upstreamCalls[0].url, /^https:\/\/api\.data\.gov\.in\/resource\/9ef84268-d588-465a-a308-a864a43d0070/);
    assert.ok(upstreamCalls[0].signal instanceof AbortSignal);
  } finally {
    globalThis.fetch = origFetch;
    if (origSecret === undefined) delete process.env.INGEST_RELAY_SECRET;
    else process.env.INGEST_RELAY_SECRET = origSecret;
  }
});

test('J1-F1: data.gov.in timeout/error attaches fresh AbortSignal per retry, redacts keys/secrets, enforces relay auth/validation, and exits 1', async () => {
  const res = runIngestBoundary({
    pagesByState: buildAllStatesPayload(1),
    timeoutStates: ['Maharashtra'],
  });

  assert.equal(res.exitCode, 1, 'ingestion must exit 1 when upstream times out');
  assert.ok(res.fetchCalls.length > 0, 'expected upstream fetch attempts');
  assert.ok(
    res.fetchCalls.every((c) => c.hasSignal && c.isAbortSignal),
    'every upstream fetch call must pass an AbortSignal timeout so requests cannot hang forever'
  );
  assert.equal(res.distinctSignals, res.fetchCalls.length, 'each retry attempt must receive a fresh AbortSignal');
  assert.match(res.stderr, /UND_ERR_CONNECT_TIMEOUT|Maharashtra/i);
  assert.equal(/test-api-key|test-relay-secret/.test(`${res.stdout}\n${res.stderr}`), false, 'keys must be redacted in logs');

  const relayMod = await import(pathToFileURL(path.join(REPO_ROOT, 'frontend', 'api', 'data-gov.js')).href);
  const origSecret = process.env.INGEST_RELAY_SECRET;
  try {
    delete process.env.INGEST_RELAY_SECRET;
    const noCfg = makeMockRes();
    await relayMod.default({ method: 'GET', query: { state: 'Maharashtra' }, headers: {} }, noCfg);
    assert.equal(noCfg.out.statusCode, 503);

    process.env.INGEST_RELAY_SECRET = 'test-relay-secret';
    const badAuth = makeMockRes();
    await relayMod.default({ method: 'GET', query: { state: 'Maharashtra' }, headers: { authorization: 'Bearer wrong' } }, badAuth);
    assert.equal(badAuth.out.statusCode, 401);

    const badMethod = makeMockRes();
    await relayMod.default({ method: 'POST', query: {}, headers: { authorization: 'Bearer test-relay-secret' } }, badMethod);
    assert.equal(badMethod.out.statusCode, 405);

    const badState = makeMockRes();
    await relayMod.default({
      method: 'GET',
      query: { state: 'Narnia' },
      headers: { authorization: 'Bearer test-relay-secret', 'x-data-gov-api-key': 'test-api-key' },
    }, badState);
    assert.equal(badState.out.statusCode, 400);

    const noKey = makeMockRes();
    await relayMod.default({
      method: 'GET',
      query: { state: 'Maharashtra' },
      headers: { authorization: 'Bearer test-relay-secret' },
    }, noKey);
    assert.equal(noKey.out.statusCode, 400);
  } finally {
    if (origSecret === undefined) delete process.env.INGEST_RELAY_SECRET;
    else process.env.INGEST_RELAY_SECRET = origSecret;
  }
});

test('J1-F2: rejects malformed non-DD/MM/YYYY dates, turns non-numeric prices into null, and exits 1 on zero saved records', () => {
  const pagesByState = buildAllStatesPayload(1);
  pagesByState.Punjab = [
    makeRecord('Punjab', 1, {
      min_price: 'NA',
      max_price: '1200abc',
      modal_price: '',
    }),
  ];
  pagesByState.Maharashtra = [
    makeRecord('Maharashtra', 1, { arrival_date: 'not-a-date' }),
    makeRecord('Maharashtra', 2, { arrival_date: '31/02/2026' }),
    makeRecord('Maharashtra', 3, { arrival_date: '2026-99-99' }),
  ];

  const res = runIngestBoundary({ pagesByState });
  assert.equal(res.exitCode, 1, 'zero-saved state must fail ingestion with exit 1');
  const mhRows = res.storeRows.filter((r) => r.state === 'Maharashtra');
  assert.equal(mhRows.length, 0, 'invalid arrival_date strings must never be upserted');

  const pbRow = res.storeRows.find((r) => r.state === 'Punjab');
  assert.ok(pbRow);
  assert.equal(pbRow.min_price, null);
  assert.equal(pbRow.max_price, null);
  assert.equal(pbRow.modal_price, null);
});

test('J1-F3: logs actionable Supabase PGRST205 error, fails partial-batch upsert errors, and exits 1', () => {
  const res = runIngestBoundary({
    pagesByState: buildAllStatesPayload(1),
    upsertError: {
      code: 'PGRST205',
      message: "Could not find the table 'public.mandi_prices' in the schema cache",
    },
  });

  assert.equal(res.exitCode, 1);
  assert.match(res.stderr, /mandi_prices|PGRST205|schema\.sql/i);
  assert.equal(res.storeRows.length, 0);

  // Batch 1 succeeds (500 rows), batch 2 fails -> must fail state and exit 1
  const partialPages = buildAllStatesPayload(1);
  partialPages.Maharashtra = Array.from({ length: 550 }, (_, i) => makeRecord('Maharashtra', i + 1));
  const partialRes = runIngestBoundary({
    pagesByState: partialPages,
    failOnUpsertCall: 2,
    upsertError: { code: '23505', message: 'unexpected batch error' },
  });
  assert.equal(partialRes.exitCode, 1, 'partial batch upsert failure must never exit 0');
});

test('data-pipeline/rerun-safe: executing ingestion twice on identical input yields zero duplicates', () => {
  const pagesByState = buildAllStatesPayload(2);
  const first = runIngestBoundary({ pagesByState });
  assert.equal(first.exitCode, 0);

  const second = runIngestBoundary({
    pagesByState,
    initialRows: first.storeRows,
  });
  assert.equal(second.exitCode, 0);
  assert.equal(second.storeRows.length, first.storeRows.length);
  assert.equal(second.storeRows.length, SUPPORTED_STATES.length * 2);
});

test('data-pipeline/crash-resume: rerun after partial failure completes all 5 states without duplicates', () => {
  const pagesByState = buildAllStatesPayload(2);
  const crashed = runIngestBoundary({
    pagesByState,
    failStates: ['Uttar Pradesh'],
  });
  assert.equal(crashed.exitCode, 1);
  assert.ok(crashed.storeRows.some((r) => r.state === 'Maharashtra'));
  assert.equal(crashed.storeRows.some((r) => r.state === 'Uttar Pradesh'), false);

  const resumed = runIngestBoundary({
    pagesByState,
    initialRows: crashed.storeRows,
  });
  assert.equal(resumed.exitCode, 0);
  assert.equal(resumed.storeRows.length, SUPPORTED_STATES.length * 2);
});

test('data-pipeline/upstream-change: unexpected upstream date format or missing records array writes no bad rows and exits 1', () => {
  const pagesByState = buildAllStatesPayload(1);
  pagesByState.Punjab = null; // missing records field
  pagesByState.Karnataka = [
    makeRecord('Karnataka', 1, { arrival_date: '2026/11/27' }),
  ];

  const res = runIngestBoundary({ pagesByState });
  assert.equal(res.exitCode, 1);
  assert.equal(res.storeRows.filter((r) => r.state === 'Punjab').length, 0);
  assert.equal(res.storeRows.filter((r) => r.state === 'Karnataka').length, 0);
});

test('data-pipeline/backfill: stores historical DD/MM/YYYY dates accurately for history series', () => {
  const pagesByState = buildAllStatesPayload(1);
  pagesByState.Maharashtra = [
    makeRecord('Maharashtra', 1, { commodity: 'Onion', arrival_date: '15/01/2025', modal_price: '1100' }),
    makeRecord('Maharashtra', 2, { commodity: 'Onion', arrival_date: '16/01/2025', modal_price: '1200' }),
  ];

  const res = runIngestBoundary({ pagesByState });
  assert.equal(res.exitCode, 0);
  const dates = res.storeRows
    .filter((r) => r.state === 'Maharashtra')
    .map((r) => r.arrival_date)
    .sort();
  assert.deepEqual(dates, ['2025-01-15', '2025-01-16']);
});

test('data-pipeline/freshness-alert: zero-record run exits 1 for CI alerting and successful rows carry fetched_at', () => {
  const failing = runIngestBoundary({
    pagesByState: { ...buildAllStatesPayload(1), 'Madhya Pradesh': [] },
  });
  assert.equal(failing.exitCode, 1);
  assert.match(failing.stderr, /saved no records|Madhya Pradesh/i);

  const healthy = runIngestBoundary({ pagesByState: buildAllStatesPayload(1) });
  assert.equal(healthy.exitCode, 0);
  assert.ok(healthy.storeRows.every((r) => typeof r.fetched_at === 'string' && !Number.isNaN(Date.parse(r.fetched_at))));
});

test('data-pipeline/freshness-alert: late duplicate run with 0 records exits 0 when every state returned 0 and saved rows in the last 30 hours, and 1 when a state did not or only some states were empty', () => {
  const empty = Object.fromEntries(SUPPORTED_STATES.map((s) => [s, []]));
  const recent = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
  const old = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  const rowFor = (state, fetchedAt) => ({ state, market: 'M', commodity: 'C', variety: 'V', arrival_date: '2026-12-04', fetched_at: fetchedAt });

  const late = runIngestBoundary({ pagesByState: empty, initialRows: SUPPORTED_STATES.map((s) => rowFor(s, recent)) });
  assert.equal(late.exitCode, 0, late.stderr);

  const stale = runIngestBoundary({
    pagesByState: empty,
    initialRows: SUPPORTED_STATES.map((s, i) => rowFor(s, i === 0 ? old : recent)),
  });
  assert.equal(stale.exitCode, 1);
  assert.match(stale.stderr, new RegExp(SUPPORTED_STATES[0]));

  const outage = runIngestBoundary({ pagesByState: empty });
  assert.equal(outage.exitCode, 1);

  const oneEmpty = runIngestBoundary({
    pagesByState: { ...buildAllStatesPayload(1), [SUPPORTED_STATES[0]]: [] },
    initialRows: SUPPORTED_STATES.map((s) => rowFor(s, recent)),
  });
  assert.equal(oneEmpty.exitCode, 1);
});

test('data-pipeline/copy-run: full multi-state run completes on real-shaped copy and passes API queries', async () => {
  const pagesByState = buildAllStatesPayload(3);
  const ingested = runIngestBoundary({ pagesByState });
  assert.equal(ingested.exitCode, 0);
  assert.equal(ingested.storeRows.length, SUPPORTED_STATES.length * 3);

  const fakeDb = createFakeSupabase(ingested.storeRows);
  await withServer(fakeDb, async ({ baseUrl }) => {
    const res = await fetch(`${baseUrl}/v1/prices?state=Maharashtra`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.length, 3);
    assert.ok(body.meta.latest_fetched_at);
  });
});

const rowsFor = (state, count) => Array.from({ length: count }, (_, i) => ({
  state,
  district: 'District',
  market: `Market-${i}`,
  commodity: 'Onion',
  variety: 'Local',
  grade: 'FAQ',
  arrival_date: '07/12/2026',
  min_price: '1000',
  max_price: '1500',
  modal_price: '1250',
}));

const states = (overrides) => ({
  ...Object.fromEntries(SUPPORTED_STATES.map((s) => [s, rowsFor(s, 1)])),
  ...overrides,
});

test('each state comes in one request, because data.gov.in reorders rows between requests', () => {
  const res = runIngestBoundary({ pagesByState: states({ Maharashtra: rowsFor('Maharashtra', 1217) }) });
  assert.equal(res.exitCode, 0, res.stderr);
  assert.equal(res.fetchCalls.length, SUPPORTED_STATES.length);
  assert.equal(res.storeRows.filter((r) => r.state === 'Maharashtra').length, 1217);
  assert.ok(res.upserts.every((u) => u.count <= 500), 'database batches stay at 500 rows or fewer');
});

test('a state with fewer rows than data.gov.in reports keeps what came and fails the run', () => {
  const res = runIngestBoundary({ pagesByState: states({ Punjab: rowsFor('Punjab', 10001) }) });
  assert.equal(res.exitCode, 1);
  assert.match(`${res.stdout}\n${res.stderr}`, /incomplete.*10000 of 10001/i);
  assert.equal(res.storeRows.filter((r) => r.state === 'Punjab').length, 10000);
  assert.ok(res.storeRows.some((r) => r.state === 'Karnataka'), 'later states still run');
});

test('the relay passes on a limit of 10000 and refuses more', async () => {
  const relay = await import(pathToFileURL(path.join(REPO_ROOT, 'frontend', 'api', 'data-gov.js')).href);
  const realFetch = globalThis.fetch;
  const realSecret = process.env.INGEST_RELAY_SECRET;
  process.env.INGEST_RELAY_SECRET = 's';
  const upstream = [];
  globalThis.fetch = async (url) => {
    upstream.push(new URL(url).searchParams.get('limit'));
    return { ok: true, status: 200, json: async () => ({ total: 0, records: [] }) };
  };
  const call = async (limit) => {
    let code;
    const res = { setHeader() {}, status(c) { code = c; return this; }, json() { return this; } };
    await relay.default({
      method: 'GET',
      query: { state: 'Punjab', offset: '0', limit },
      headers: { authorization: 'Bearer s', 'x-data-gov-api-key': 'k' },
    }, res);
    return code;
  };
  try {
    assert.equal(await call('10000'), 200);
    assert.equal(await call('10001'), 400);
    assert.deepEqual(upstream, ['10000']);
  } finally {
    globalThis.fetch = realFetch;
    if (realSecret === undefined) delete process.env.INGEST_RELAY_SECRET;
    else process.env.INGEST_RELAY_SECRET = realSecret;
  }
});

test('ingest uses INGEST_DATE when set', () => {
  const prev = process.env.INGEST_DATE;
  process.env.INGEST_DATE = '2026-12-11';
  try {
    const probe = spawnSync(
      process.execPath,
      ['-e', "const { resolveIngestDate } = require('./scripts/ingest'); console.log(resolveIngestDate());"],
      { cwd: path.join(REPO_ROOT, 'backend'), encoding: 'utf8', env: { ...process.env } }
    );
    assert.equal(probe.status, 0, probe.stderr);
    assert.equal(probe.stdout.trim(), '2026-12-11');

    const res = runIngestBoundary({ pagesByState: buildAllStatesPayload(1) });
    assert.equal(res.exitCode, 0, res.stderr);
    assert.match(res.stdout, /Target ingest date \(IST\): 2026-12-11/);
  } finally {
    if (prev === undefined) delete process.env.INGEST_DATE;
    else process.env.INGEST_DATE = prev;
  }
});

test('ingest defaults to today in IST', () => {
  const env = { ...process.env };
  delete env.INGEST_DATE;
  const probe = spawnSync(
    process.execPath,
    [
      '-e',
      "const { resolveIngestDate } = require('./scripts/ingest'); console.log(resolveIngestDate({}, new Date('2026-12-15T18:35:00Z')), resolveIngestDate({}, new Date('2026-12-15T18:25:00Z')));",
    ],
    { cwd: path.join(REPO_ROOT, 'backend'), encoding: 'utf8', env }
  );
  assert.equal(probe.status, 0, probe.stderr);
  assert.equal(probe.stdout.trim(), '2026-12-16 2026-12-15');
});
