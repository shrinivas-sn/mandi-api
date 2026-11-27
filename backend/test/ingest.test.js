'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SUPPORTED_STATES } = require('../scripts/states.config');
const {
  createFakeSupabase,
  withServer,
  runIngestBoundary,
} = require('./helpers');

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

test('J1-1: ingests paginated 5-state records, trims whitespace, converts dates, and deduplicates', () => {
  const pagesByState = buildAllStatesPayload(1);
  // Maharashtra has 102 records across 2 pages plus trailing-space duplicates that must collapse to one row
  pagesByState.Maharashtra = [
    ...Array.from({ length: 101 }, (_, i) => makeRecord('Maharashtra', i + 1)),
    makeRecord('Maharashtra', 200, {
      state: ' Maharashtra ',
      district: ' Nagpur ',
      market: ' Nagpur APMC  ',
      commodity: ' Onion ',
      variety: ' Red ',
      grade: ' FAQ ',
      arrival_date: '27/11/2026',
    }),
    makeRecord('Maharashtra', 201, {
      state: 'Maharashtra',
      district: 'Nagpur',
      market: 'Nagpur APMC',
      commodity: 'Onion',
      variety: 'Red',
      grade: 'FAQ',
      arrival_date: '27/11/2026',
      modal_price: '1400',
    }),
  ];

  const res = runIngestBoundary({ pagesByState });
  assert.equal(res.exitCode, 0, `expected exit 0, got ${res.exitCode}\n${res.stderr}`);

  const mhFetchOffsets = res.fetchCalls
    .filter((c) => c.state === 'Maharashtra')
    .map((c) => c.offset);
  assert.deepEqual(mhFetchOffsets, [0, 100]);

  const nagpurRows = res.storeRows.filter(
    (r) => r.state.trim() === 'Maharashtra' && r.market.trim() === 'Nagpur APMC' && r.commodity.trim() === 'Onion'
  );
  assert.equal(nagpurRows.length, 1, 'whitespace variant must deduplicate into one stored row');
  assert.equal(nagpurRows[0].market, 'Nagpur APMC');
  assert.equal(nagpurRows[0].commodity, 'Onion');
  assert.equal(nagpurRows[0].district, 'Nagpur');
  assert.equal(nagpurRows[0].variety, 'Red');
  assert.equal(nagpurRows[0].grade, 'FAQ');
  assert.equal(nagpurRows[0].arrival_date, '2026-11-27');

  for (const state of SUPPORTED_STATES) {
    assert.ok(res.storeRows.some((r) => r.state === state), `missing saved rows for ${state}`);
  }
});

test('J1-F1: data.gov.in timeout/error attaches AbortSignal, logs root cause, and exits 1', () => {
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
  assert.match(res.stderr, /UND_ERR_CONNECT_TIMEOUT|Maharashtra/i);
});

test('J1-F2: rejects malformed non-DD/MM/YYYY dates and exits 1 on zero saved records', () => {
  const pagesByState = buildAllStatesPayload(1);
  pagesByState.Maharashtra = [
    makeRecord('Maharashtra', 1, { arrival_date: 'not-a-date' }),
    makeRecord('Maharashtra', 2, { arrival_date: '31/02/2026' }),
    makeRecord('Maharashtra', 3, { arrival_date: '2026-99-99' }),
  ];

  const res = runIngestBoundary({ pagesByState });
  assert.equal(res.exitCode, 1, 'zero-saved state must fail ingestion with exit 1');
  const mhRows = res.storeRows.filter((r) => r.state === 'Maharashtra');
  assert.equal(mhRows.length, 0, 'invalid arrival_date strings must never be upserted');
});

test('J1-F3: logs actionable Supabase PGRST205 missing-table error and exits 1', () => {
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
