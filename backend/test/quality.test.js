'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  BACKEND_DIR,
  REPO_ROOT,
  INGEST_PATH,
  createFakeSupabase,
  withServer,
  runIngestBoundary,
} = require('./helpers');

test('base/skeleton: README start path loads app without auto-binding and serves /health + /v1/prices', async () => {
  const fakeDb = createFakeSupabase([
    {
      state: 'Maharashtra',
      district: 'Nagpur',
      market: 'Nagpur APMC',
      commodity: 'Onion',
      variety: 'Local',
      grade: 'FAQ',
      arrival_date: '2026-11-27',
      min_price: 1200,
      max_price: 1800,
      modal_price: 1500,
      fetched_at: '2026-11-27T15:00:00.000Z',
    },
  ]);

  await withServer(fakeDb, async ({ baseUrl }) => {
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);

    const states = await (await fetch(`${baseUrl}/v1/states`)).json();
    assert.equal(states.success, true);
    assert.equal(states.data.length, 5);

    const prices = await (await fetch(`${baseUrl}/v1/prices?state=Maharashtra&commodity=Onion`)).json();
    assert.equal(prices.success, true);
    assert.equal(prices.data.length, 1);
    assert.equal(prices.data[0].market, 'Nagpur APMC');
  });
});

test('base/secrets: tracked files contain no hardcoded keys/tokens and secrets come from process.env', () => {
  const trackedProc = spawnSync('git', ['ls-files'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(trackedProc.status, 0, trackedProc.stderr);
  const tracked = trackedProc.stdout.split(/\r?\n/).filter(Boolean);

  assert.equal(
    tracked.some((f) => /(^|\/)\.env$/.test(f)),
    false,
    '.env must never be tracked by git'
  );

  const secretPatterns = [
    /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/,
    /579b464db66ec23bdd000001[a-f0-9]{16,}/i,
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /ghp_[A-Za-z0-9]{20,}/,
  ];

  for (const rel of tracked) {
    const full = path.join(REPO_ROOT, ...rel.split('/'));
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    if (/\.(png|jpg|jpeg|ico|woff2?)$/i.test(rel)) continue;
    const text = fs.readFileSync(full, 'utf8');
    for (const re of secretPatterns) {
      assert.equal(re.test(text), false, `secret-like literal matched in tracked file ${rel}`);
    }
    if (rel.startsWith('frontend/')) {
      assert.equal(/DATA_GOV_API_KEY|SUPABASE_SERVICE_KEY/.test(text), false, `server secret referenced in ${rel}`);
    }
  }

  const dbSrc = fs.readFileSync(path.join(BACKEND_DIR, 'src', 'db.js'), 'utf8');
  assert.match(dbSrc, /process\.env\.SUPABASE_URL/);
  assert.match(dbSrc, /process\.env\.SUPABASE_SERVICE_KEY/);

  const ingestSrc = fs.readFileSync(INGEST_PATH, 'utf8');
  assert.match(ingestSrc, /process\.env\.DATA_GOV_API_KEY/);
});

test('base/dependencies: backend production dependencies have no unrecorded high or critical vulnerabilities', () => {
  const proc = spawnSync('npm', ['audit', '--omit=dev', '--json'], {
    cwd: BACKEND_DIR,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    timeout: 20000,
    windowsHide: true,
  });

  const report = JSON.parse(proc.stdout || '{}');
  const vulns = report.metadata?.vulnerabilities || {};
  const high = vulns.high || 0;
  const critical = vulns.critical || 0;
  assert.equal(
    high + critical,
    0,
    `backend production dependencies have ${high} high and ${critical} critical vulnerabilities`
  );
});

test('base/errors-visible: ingestion and HTTP API surface errors visibly instead of silent 200 []', async () => {
  const ingestFail = runIngestBoundary({
    timeoutStates: ['Maharashtra'],
  });
  assert.equal(ingestFail.exitCode, 1);
  assert.match(ingestFail.stderr, /Ingestion failed|UND_ERR_CONNECT_TIMEOUT/i);

  const fakeDb = createFakeSupabase([], {
    selectError: { message: 'db down', code: 'ECONNREFUSED' },
  });
  await withServer(fakeDb, async ({ baseUrl }) => {
    for (const route of ['/v1/commodities?state=Maharashtra', '/v1/markets?state=Maharashtra', '/v1/prices?state=Maharashtra']) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 500, `${route} must return 500 on DB failure`);
      const body = await res.json();
      assert.equal(body.success, false);
      assert.ok(body.error?.message);
    }
  });
});

test('base/config-checked: ingestion stops immediately naming DATA_GOV_API_KEY or INGEST_RELAY_SECRET when missing', () => {
  const emptyCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'mandi-empty-cfg-'));
  try {
    const env = { ...process.env };
    delete env.DATA_GOV_API_KEY;
    delete env.DATA_GOV_RELAY_URL;
    delete env.INGEST_RELAY_SECRET;
    const proc = spawnSync(process.execPath, [INGEST_PATH], {
      cwd: emptyCwd,
      env,
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
    });
    assert.notEqual(proc.status, 0);
    assert.match(`${proc.stdout}\n${proc.stderr}`, /DATA_GOV_API_KEY/);

    const relayProc = spawnSync(process.execPath, [INGEST_PATH], {
      cwd: emptyCwd,
      env: {
        ...process.env,
        DATA_GOV_API_KEY: 'test-key',
        DATA_GOV_RELAY_URL: 'https://mandi-api.vercel.app/api/data-gov',
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_SERVICE_KEY: 'test-service-key',
      },
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
    });
    assert.notEqual(relayProc.status, 0);
    assert.match(`${relayProc.stdout}\n${relayProc.stderr}`, /INGEST_RELAY_SECRET/);
  } finally {
    fs.rmSync(emptyCwd, { recursive: true, force: true });
  }
});

test('base/data-restore: schema.sql defines uniqueness and restored records serve identically', async () => {
  const schema = fs.readFileSync(path.join(BACKEND_DIR, 'schema.sql'), 'utf8');
  assert.match(schema, /CREATE TABLE IF NOT EXISTS mandi_prices/i);
  assert.match(schema, /UNIQUE\s*\(\s*state,\s*market,\s*commodity,\s*variety,\s*arrival_date\s*\)/i);

  const restored = runIngestBoundary({
    pagesByState: {
      Maharashtra: [{
        state: 'Maharashtra',
        district: 'Pune',
        market: 'Pune APMC',
        commodity: 'Tomato',
        variety: 'Hybrid',
        grade: 'FAQ',
        arrival_date: '27/11/2026',
        min_price: '900',
        max_price: '1400',
        modal_price: '1200',
      }],
      'Uttar Pradesh': [{ state: 'Uttar Pradesh', district: 'Agra', market: 'Agra', commodity: 'Potato', arrival_date: '27/11/2026', modal_price: '800' }],
      Punjab: [{ state: 'Punjab', district: 'Ludhiana', market: 'Ludhiana', commodity: 'Wheat', arrival_date: '27/11/2026', modal_price: '2100' }],
      'Madhya Pradesh': [{ state: 'Madhya Pradesh', district: 'Indore', market: 'Indore', commodity: 'Soyabean', arrival_date: '27/11/2026', modal_price: '4200' }],
      Karnataka: [{ state: 'Karnataka', district: 'Bengaluru', market: 'Binny Mill', commodity: 'Onion', arrival_date: '27/11/2026', modal_price: '1600' }],
    },
  });
  assert.equal(restored.exitCode, 0);

  const fakeDb = createFakeSupabase(restored.storeRows);
  await withServer(fakeDb, async ({ baseUrl }) => {
    const res = await fetch(`${baseUrl}/v1/prices?state=Maharashtra&commodity=Tomato`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.length, 1);
    assert.equal(body.data[0].modal_price, 1200);
  });
});

test('base/rollback: API reads existing mandi_prices schema rows cleanly including nullable columns', async () => {
  const existingSchemaRows = [
    {
      id: 1,
      state: 'Punjab',
      district: 'Amritsar',
      market: 'Amritsar',
      commodity: 'Wheat',
      variety: null,
      grade: null,
      arrival_date: '2026-11-20',
      min_price: null,
      max_price: null,
      modal_price: 2275,
      fetched_at: null,
    },
  ];
  const fakeDb = createFakeSupabase(existingSchemaRows);

  await withServer(fakeDb, async ({ baseUrl }) => {
    const pRes = await fetch(`${baseUrl}/v1/prices?state=Punjab`);
    assert.equal(pRes.status, 200);
    const pBody = await pRes.json();
    assert.equal(pBody.success, true);
    assert.equal(pBody.data[0].commodity, 'Wheat');

    const hRes = await fetch(`${baseUrl}/v1/prices/history?state=Punjab&commodity=Wheat`);
    assert.equal(hRes.status, 200);
    const hBody = await hRes.json();
    assert.equal(hBody.success, true);
    assert.equal(hBody.data[0].avg_modal_price, 2275);
  });
});
