'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SUPPORTED_STATES } = require('../scripts/states.config');
const { createFakeSupabase, withServer } = require('./helpers');

function makeManyRows(count, state = 'Maharashtra') {
  const commodities = [
    'Apple', 'Bajra', 'Banana', 'Brinjal', 'Cabbage', 'Carrot', 'Cauliflower',
    'Chilli', 'Coconut', 'Coriander', 'Cotton', 'Garlic', 'Ginger', 'Grapes',
    'Groundnut', 'Guava', 'Jowar', 'Lemon', 'Maize', 'Mango', 'Mustard',
    'Okra', 'Onion', 'Orange', 'Paddy', 'Papaya', 'Peas', 'Potato',
    'Pomegranate', 'Soyabean', 'Spinach', 'Sugarcane', 'Tomato', 'Wheat', 'Zucchini',
  ];
  const rows = [];
  for (let i = 0; i < count; i++) {
    const day = String((i % 28) + 1).padStart(2, '0');
    const month = String((Math.floor(i / 28) % 12) + 1).padStart(2, '0');
    rows.push({
      state,
      district: `District-${String((i % 40) + 1).padStart(2, '0')}`,
      market: `Market-${String(i + 1).padStart(4, '0')}`,
      commodity: commodities[i % commodities.length],
      variety: 'Local',
      grade: 'FAQ',
      arrival_date: `2026-${month}-${day}`,
      min_price: 1000 + (i % 100),
      max_price: 1500 + (i % 100),
      modal_price: 1250 + (i % 100),
      fetched_at: '2026-11-27T15:00:00.000Z',
    });
  }
  return rows;
}

test('J2-1: returns all states, full commodities beyond 1,000 rows, full sorted markets, trimmed historical rows, deterministic order(id), and bounded 50k cap', async () => {
  const rows = makeManyRows(1250, 'Maharashtra');
  // Put 'Zucchini' only past row 1,050 so unpaginated 1,000-row cap drops it
  for (let i = 0; i < 1050; i++) {
    if (rows[i].commodity === 'Zucchini') rows[i].commodity = 'Onion';
    rows[i].id = i + 1;
  }
  for (let i = 1050; i < rows.length; i++) {
    rows[i].id = i + 1;
  }
  // Historical trailing-space rows that should deduplicate cleanly on read
  rows.push(
    {
      ...rows[0],
      id: 9001,
      commodity: 'Onion  ',
      market: 'Market-0001 ',
      district: 'District-01 ',
    },
    {
      ...rows[0],
      id: 9002,
      commodity: ' Zucchini ',
      market: 'Market-0001  ',
      district: 'District-01',
    }
  );
  const fakeDb = createFakeSupabase(rows);

  await withServer(fakeDb, async ({ baseUrl }) => {
    const statesRes = await fetch(`${baseUrl}/v1/states`);
    assert.equal(statesRes.status, 200);
    const statesBody = await statesRes.json();
    assert.equal(statesBody.success, true);
    assert.deepEqual(statesBody.data, SUPPORTED_STATES);

    const commRes = await fetch(`${baseUrl}/v1/commodities?state=maharashtra`);
    assert.equal(commRes.status, 200);
    const commBody = await commRes.json();
    assert.equal(commBody.success, true);
    assert.ok(commBody.data.includes('Zucchini'), 'commodities past row 1,000 must not be truncated');
    assert.equal(commBody.data.filter((c) => c.trim() === 'Onion').length, 1, 'trailing spaces in DB must deduplicate on read');
    assert.equal(commBody.data.filter((c) => c.trim() === 'Zucchini').length, 1);
    assert.equal(commBody.meta.state, 'Maharashtra');

    const mktRes = await fetch(`${baseUrl}/v1/markets?state=Maharashtra`);
    assert.equal(mktRes.status, 200);
    const mktBody = await mktRes.json();
    assert.equal(mktBody.success, true);
    assert.equal(mktBody.data.length, 1250, 'markets past row 1,000 must not be truncated or duplicated by trailing spaces');
    assert.equal(mktBody.data[0].market, 'Market-0001');
    assert.equal(mktBody.data[1249].market, 'Market-1250');

    const rangedSelects = fakeDb.calls.selects.filter((s) => s.range != null);
    assert.ok(rangedSelects.length >= 4, 'expected paginated range selects');
    assert.ok(
      rangedSelects.every((s) => s.orderBys.some((o) => o.col === 'id')),
      'every paginated .range() query must include .order("id") tiebreaker'
    );
  });

  // Verify pagination stops cleanly at 50,000 rows (50 pages) instead of looping unboundedly
  const hugeRows = makeManyRows(50500, 'Punjab').map((r, idx) => ({
    ...r,
    id: idx + 1,
    market: `BulkMarket-${String(idx + 1).padStart(5, '0')}`,
  }));
  const hugeDb = createFakeSupabase(hugeRows);
  await withServer(hugeDb, async ({ baseUrl }) => {
    const res = await fetch(`${baseUrl}/v1/markets?state=Punjab`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.length, 50000);
    assert.equal(hugeDb.calls.ranges.length, 50);
  });
});

test('J2-F1: logs raw DB error internally and returns sanitized HTTP 500 JSON error on /v1/commodities and /v1/markets', async () => {
  const fakeDb = createFakeSupabase([], {
    selectError: { message: 'connection refused', code: 'ECONNREFUSED' },
  });

  await withServer(fakeDb, async ({ baseUrl }) => {
    const commRes = await fetch(`${baseUrl}/v1/commodities?state=Maharashtra`);
    assert.equal(commRes.status, 500);
    const commBody = await commRes.json();
    assert.equal(commBody.success, false);
    assert.equal(commBody.error?.code, 'DB_ERROR');
    assert.equal(/connection refused|ECONNREFUSED/i.test(JSON.stringify(commBody)), false);

    const mktRes = await fetch(`${baseUrl}/v1/markets?state=Maharashtra`);
    assert.equal(mktRes.status, 500);
    const mktBody = await mktRes.json();
    assert.equal(mktBody.success, false);
    assert.equal(mktBody.error?.code, 'DB_ERROR');
    assert.equal(/connection refused|ECONNREFUSED/i.test(JSON.stringify(mktBody)), false);
  });
});

test('J2-F2: validates missing or unknown state on /v1/commodities and /v1/markets', async () => {
  const fakeDb = createFakeSupabase([]);

  await withServer(fakeDb, async ({ baseUrl }) => {
    const missingRes = await fetch(`${baseUrl}/v1/markets`);
    assert.equal(missingRes.status, 400);
    const missingBody = await missingRes.json();
    assert.equal(missingBody.success, false);
    assert.equal(missingBody.error.code, 'MISSING_PARAM');

    const badState = encodeURIComponent("'; DROP TABLE mandi_prices;--");
    for (const url of [`${baseUrl}/v1/commodities?state=${badState}`, `${baseUrl}/v1/markets?state=${badState}`]) {
      const res = await fetch(url);
      assert.equal(res.status, 404);
      const body = await res.json();
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'INVALID_STATE');
    }
  });
});

test('J3-1: /v1/prices caps at 200 latest rows and /v1/prices/history aggregates beyond 1,000 rows', async () => {
  const priceRows = makeManyRows(250, 'Maharashtra');
  // Create 1,250 history rows across 125 distinct dates (10 markets per day) for Onion
  const historyRows = [];
  const start = new Date('2026-01-01T00:00:00Z');
  for (let d = 0; d < 125; d++) {
    const dt = new Date(start.getTime() + d * 86400000).toISOString().slice(0, 10);
    for (let m = 1; m <= 10; m++) {
      historyRows.push({
        state: 'Punjab',
        district: `Dist-${m}`,
        market: `Mandi-${String(m).padStart(2, '0')}`,
        commodity: 'Onion',
        variety: 'Local',
        grade: 'FAQ',
        arrival_date: dt,
        min_price: 1000,
        max_price: 2000,
        modal_price: 1500,
        fetched_at: '2026-11-27T15:00:00.000Z',
      });
    }
  }
  const fakeDb = createFakeSupabase([...priceRows, ...historyRows]);

  await withServer(fakeDb, async ({ baseUrl }) => {
    const pricesRes = await fetch(`${baseUrl}/v1/prices?state=Maharashtra`);
    assert.equal(pricesRes.status, 200);
    const pricesBody = await pricesRes.json();
    assert.equal(pricesBody.success, true);
    assert.equal(pricesBody.data.length, 200);
    assert.equal(pricesBody.meta.latest_fetched_at, '2026-11-27T15:00:00.000Z');

    const histRes = await fetch(`${baseUrl}/v1/prices/history?state=Punjab&commodity=Onion`);
    assert.equal(histRes.status, 200);
    const histBody = await histRes.json();
    assert.equal(histBody.success, true);
    assert.equal(histBody.meta.mode, 'STATE_AVERAGE');
    assert.equal(histBody.data.length, 125, 'history series exceeding 1,000 rows must not truncate early/late dates');
    assert.equal(histBody.data[124].data_points, 10);

    const mktHistRes = await fetch(`${baseUrl}/v1/prices/history?state=Punjab&commodity=Onion&market=Mandi-01`);
    assert.equal(mktHistRes.status, 200);
    const mktHistBody = await mktHistRes.json();
    assert.equal(mktHistBody.meta.mode, 'MARKET_SPECIFIC');
    assert.equal(mktHistBody.data.length, 125);

    const rangedSelects = fakeDb.calls.selects.filter((s) => s.range != null);
    assert.ok(rangedSelects.length >= 2);
    assert.ok(
      rangedSelects.every((s) => s.orderBys.some((o) => o.col === 'id')),
      'every paginated /v1/prices/history .range() query must include .order("id") tiebreaker'
    );
  });
});

test('J3-F1: returns sanitized HTTP 500 JSON error on Supabase error for /v1/prices and /v1/prices/history', async () => {
  const fakeDb = createFakeSupabase([], {
    selectError: { message: 'database timeout', code: '57014' },
  });

  await withServer(fakeDb, async ({ baseUrl }) => {
    const pRes = await fetch(`${baseUrl}/v1/prices?state=Maharashtra`);
    assert.equal(pRes.status, 500);
    const pBody = await pRes.json();
    assert.equal(pBody.success, false);
    assert.equal(pBody.error?.code, 'DB_ERROR');
    assert.equal(/database timeout|57014/i.test(JSON.stringify(pBody)), false);

    const hRes = await fetch(`${baseUrl}/v1/prices/history?state=Maharashtra&commodity=Onion`);
    assert.equal(hRes.status, 500);
    const hBody = await hRes.json();
    assert.equal(hBody.success, false);
    assert.equal(hBody.error?.code, 'DB_ERROR');
    assert.equal(/database timeout|57014/i.test(JSON.stringify(hBody)), false);
  });
});

test('J3-F2: validates missing params, invalid YYYY-MM-DD dates, and unknown state on price endpoints', async () => {
  const fakeDb = createFakeSupabase([]);

  await withServer(fakeDb, async ({ baseUrl }) => {
    const pMissing = await fetch(`${baseUrl}/v1/prices`);
    assert.equal(pMissing.status, 400);
    assert.equal((await pMissing.json()).error.code, 'MISSING_PARAM');

    const pBadDate = await fetch(`${baseUrl}/v1/prices?state=Maharashtra&date=2026-02-30`);
    assert.equal(pBadDate.status, 400);
    assert.equal((await pBadDate.json()).error.code, 'INVALID_DATE');

    const hMissing = await fetch(`${baseUrl}/v1/prices/history?state=Maharashtra`);
    assert.equal(hMissing.status, 400);
    assert.equal((await hMissing.json()).error.code, 'MISSING_PARAM');

    const hBadFrom = await fetch(`${baseUrl}/v1/prices/history?state=Maharashtra&commodity=Onion&from=bad`);
    assert.equal(hBadFrom.status, 400);
    assert.equal((await hBadFrom.json()).error.code, 'INVALID_DATE');

    const hBadTo = await fetch(`${baseUrl}/v1/prices/history?state=Maharashtra&commodity=Onion&to=2026-13-01`);
    assert.equal(hBadTo.status, 400);
    assert.equal((await hBadTo.json()).error.code, 'INVALID_DATE');

    const hUnknownState = await fetch(`${baseUrl}/v1/prices/history?state=Narnia&commodity=Onion`);
    assert.equal(hUnknownState.status, 404);
    assert.equal((await hUnknownState.json()).error.code, 'INVALID_STATE');
  });
});

test('http-api/contract: all documented endpoints and trust proxy setting match standardized envelopes and routes', async () => {
  const fakeDb = createFakeSupabase(makeManyRows(3, 'Maharashtra'));

  await withServer(fakeDb, async ({ baseUrl, app }) => {
    assert.equal(app.get('trust proxy'), 1, 'trust proxy must be set for express-rate-limit v7 behind Render');

    const root = await fetch(`${baseUrl}/v1`, {
      headers: { 'X-Forwarded-For': '203.0.113.10' },
    });
    assert.equal(root.status, 200);
    const rootBody = await root.json();
    assert.equal(rootBody.success, true);
    assert.ok(rootBody.endpoints.states);
    assert.ok(rootBody.endpoints.commodities);
    assert.ok(rootBody.endpoints.markets);
    assert.ok(rootBody.endpoints.prices);
    assert.ok(rootBody.endpoints.history);

    for (const pathUrl of [
      '/v1/states',
      '/v1/commodities?state=Maharashtra',
      '/v1/markets?state=Maharashtra',
      '/v1/prices?state=Maharashtra',
      '/v1/prices/history?state=Maharashtra&commodity=Apple',
    ]) {
      const res = await fetch(`${baseUrl}${pathUrl}`);
      assert.equal(res.status, 200, `${pathUrl} should return 200`);
      const body = await res.json();
      assert.equal(body.success, true);
      assert.ok(Array.isArray(body.data));
      assert.equal(typeof body.meta.count, 'number');
    }

    const notFound = await fetch(`${baseUrl}/v1/unknown-route`);
    assert.equal(notFound.status, 404);
    const nfBody = await notFound.json();
    assert.equal(nfBody.success, false);
    assert.equal(nfBody.error.code, 'ENDPOINT_NOT_FOUND');
  });
});

test('http-api/input-validation: bad requests return client errors and perform zero writes', async () => {
  const fakeDb = createFakeSupabase([]);

  await withServer(fakeDb, async ({ baseUrl }) => {
    const responses = await Promise.all([
      fetch(`${baseUrl}/v1/markets`),
      fetch(`${baseUrl}/v1/prices?state=Maharashtra&date=2026-99-99`),
      fetch(`${baseUrl}/v1/prices/history?state=Unknown&commodity=Onion`),
      fetch(`${baseUrl}/v1/does-not-exist`, { method: 'POST', body: '{}' }),
    ]);

    for (const res of responses) {
      assert.ok(res.status >= 400 && res.status < 500, `expected 4xx, got ${res.status}`);
      const body = await res.json();
      assert.equal(body.success, false);
      assert.ok(body.error?.code);
    }
    assert.equal(fakeDb.calls.upserts.length, 0);
  });
});

test('http-api/repeat-safe: repeated queries return identical payloads with zero DB writes', async () => {
  const fakeDb = createFakeSupabase(makeManyRows(5, 'Karnataka'));

  await withServer(fakeDb, async ({ baseUrl }) => {
    const first = await (await fetch(`${baseUrl}/v1/prices?state=Karnataka`)).json();
    const second = await (await fetch(`${baseUrl}/v1/prices?state=Karnataka`)).json();
    assert.deepEqual(first, second);
    assert.equal(fakeDb.calls.upserts.length, 0);
  });
});

test('http-api/health: responds within 1,000 ms with status ok JSON', async () => {
  const fakeDb = createFakeSupabase([]);

  await withServer(fakeDb, async ({ baseUrl }) => {
    const start = Date.now();
    const res = await fetch(`${baseUrl}/health`);
    const elapsedMs = Date.now() - start;
    assert.equal(res.status, 200);
    assert.ok(elapsedMs < 1000, `health took ${elapsedMs}ms`);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.version, 'v1');
    assert.ok(!Number.isNaN(Date.parse(body.timestamp)));
  });
});
