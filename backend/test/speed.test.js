'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/index');
const { fetchAllRows } = require('../src/db');
const { createFakeSupabase } = require('./helpers');

const rows = (n) => Array.from({ length: n }, (_, i) => ({
  id: i + 1, state: 'Maharashtra', district: 'Pune', market: `M${i % 7}`, commodity: 'Onion', arrival_date: '2026-01-01',
}));

test('pages after the first are read in parallel and stay in order', async () => {
  let running = 0;
  let most = 0;
  const all = rows(4500);
  const build = () => ({
    order() { return this; },
    async range(from, to) {
      running += 1;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 5));
      running -= 1;
      return { data: all.slice(from, to + 1), error: null };
    },
  });
  const out = await fetchAllRows(build);
  assert.deepEqual(out.data.map((r) => r.id), all.map((r) => r.id));
  assert.ok(most > 1, `only ${most} request at a time`);
});

test('the same list asked twice reads the database once', async () => {
  const fake = createFakeSupabase(rows(20));
  const server = createApp({ supabaseClient: fake }).listen(0);
  const url = `http://127.0.0.1:${server.address().port}/v1/markets?state=Maharashtra`;
  const first = await (await fetch(url)).json();
  const reads = fake.calls.ranges.length;
  const res = await fetch(url);
  const second = await res.json();
  server.close();
  assert.deepEqual(second.data, first.data);
  assert.equal(fake.calls.ranges.length, reads);
  assert.match(res.headers.get('cache-control'), /max-age=/);
});
