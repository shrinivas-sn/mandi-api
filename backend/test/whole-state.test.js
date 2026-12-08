'use strict';

const path = require('path');
const { pathToFileURL } = require('url');
const test = require('node:test');
const assert = require('node:assert/strict');
const { SUPPORTED_STATES } = require('../scripts/states.config');
const { REPO_ROOT, runIngestBoundary } = require('./helpers');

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
