'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const BACKEND_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(BACKEND_DIR, '..');
const INDEX_PATH = path.join(BACKEND_DIR, 'src', 'index.js');
const INGEST_PATH = path.join(BACKEND_DIR, 'scripts', 'ingest.js');
const DB_PATH = path.join(BACKEND_DIR, 'src', 'db.js');

function ilikeToRegex(pattern) {
  const escaped = String(pattern)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/%/g, '.*')
    .replace(/_/g, '.');
  return new RegExp(`^${escaped}$`, 'i');
}

function conflictKey(row) {
  return [
    row.state || '',
    row.market || '',
    row.commodity || '',
    row.variety || '',
    row.arrival_date || '',
  ].join('|');
}

/**
 * In-memory boundary fake for @supabase/supabase-js simulating PostgREST's
 * 1,000-row default cap when .range() is omitted, filtering, ordering, and error injection.
 */
function createFakeSupabase(initialRows = [], options = {}) {
  const store = initialRows.map((r) => ({ ...r }));
  const postgrestLimit = options.postgrestLimit ?? 1000;
  const calls = {
    selects: [],
    upserts: [],
    ranges: [],
  };

  function makeQuery(table) {
    const state = {
      table,
      op: 'select',
      columns: '*',
      filters: [],
      orderBys: [],
      limitCount: null,
      rangeBounds: null,
      upsertRows: null,
      upsertOpts: null,
    };

    const builder = {
      select(columns = '*') {
        state.op = 'select';
        state.columns = columns;
        return builder;
      },
      upsert(rows, upsertOpts = {}) {
        state.op = 'upsert';
        state.upsertRows = Array.isArray(rows) ? rows : [rows];
        state.upsertOpts = upsertOpts;
        return builder;
      },
      eq(col, val) {
        state.filters.push((row) => row[col] === val);
        return builder;
      },
      ilike(col, pattern) {
        const re = ilikeToRegex(pattern);
        state.filters.push((row) => row[col] != null && re.test(String(row[col])));
        return builder;
      },
      gte(col, val) {
        state.filters.push((row) => row[col] != null && String(row[col]) >= String(val));
        return builder;
      },
      lte(col, val) {
        state.filters.push((row) => row[col] != null && String(row[col]) <= String(val));
        return builder;
      },
      order(col, { ascending = true } = {}) {
        state.orderBys.push({ col, ascending });
        return builder;
      },
      limit(n) {
        state.limitCount = n;
        return builder;
      },
      range(from, to) {
        state.rangeBounds = { from, to };
        return builder;
      },
      async execute() {
        if (state.table !== 'mandi_prices') {
          return { data: null, error: { code: 'PGRST205', message: `Could not find the table ${state.table}` } };
        }

        if (state.op === 'upsert') {
          calls.upserts.push({ count: state.upsertRows.length, opts: state.upsertOpts });
          const injectedErr = typeof options.onUpsert === 'function'
            ? options.onUpsert(state.upsertRows, state)
            : options.upsertError;
          if (injectedErr) {
            return { data: null, error: injectedErr };
          }
          const byKey = new Map(store.map((r, idx) => [conflictKey(r), idx]));
          for (const row of state.upsertRows) {
            const copy = { ...row };
            const k = conflictKey(copy);
            if (byKey.has(k)) {
              if (!state.upsertOpts?.ignoreDuplicates) {
                store[byKey.get(k)] = { ...store[byKey.get(k)], ...copy };
              }
            } else {
              byKey.set(k, store.length);
              store.push(copy);
            }
          }
          return { data: state.upsertRows, error: null };
        }

        calls.selects.push({
          columns: state.columns,
          orderBys: [...state.orderBys],
          range: state.rangeBounds,
          limit: state.limitCount,
        });
        if (state.rangeBounds) {
          calls.ranges.push(state.rangeBounds);
        }

        const selectErr = typeof options.onSelect === 'function'
          ? options.onSelect(state)
          : options.selectError;
        if (selectErr) {
          return { data: null, error: selectErr };
        }

        let rows = store.filter((r) => state.filters.every((fn) => fn(r)));

        if (state.orderBys.length > 0) {
          rows = [...rows].sort((a, b) => {
            for (const { col, ascending } of state.orderBys) {
              const av = a[col] ?? '';
              const bv = b[col] ?? '';
              if (av < bv) return ascending ? -1 : 1;
              if (av > bv) return ascending ? 1 : -1;
            }
            return 0;
          });
        }

        if (state.rangeBounds) {
          const { from, to } = state.rangeBounds;
          const cappedTo = Math.min(to, from + postgrestLimit - 1);
          rows = rows.slice(from, cappedTo + 1);
        } else {
          const cap = state.limitCount != null ? Math.min(state.limitCount, postgrestLimit) : postgrestLimit;
          rows = rows.slice(0, cap);
        }

        return { data: rows.map((r) => ({ ...r })), error: null };
      },
      then(resolve, reject) {
        return builder.execute().then(resolve, reject);
      },
    };

    return builder;
  }

  return {
    store,
    calls,
    from(table) {
      return makeQuery(table);
    },
  };
}

/**
 * Safely verifies backend/src/index.js exports createApp without auto-binding a port on require().
 */
function loadCreateApp() {
  const probeScript = [
    "const m = require('./src/index.js');",
    "if (typeof m.createApp !== 'function') { console.error('MISSING_CREATE_APP'); process.exit(2); }",
    "setTimeout(() => { console.error('AUTO_LISTEN_HUNG'); process.exit(3); }, 400).unref();",
  ].join(' ');

  const probe = spawnSync(process.execPath, ['-e', probeScript], {
    cwd: BACKEND_DIR,
    env: { ...process.env, PORT: '0' },
    encoding: 'utf8',
    timeout: 5000,
    windowsHide: true,
  });

  if (probe.status !== 0) {
    const detail = (probe.stderr || probe.stdout || '').trim() || `exit ${probe.status}`;
    throw new Error(`backend/src/index.js must export createApp({ supabaseClient }) without auto-listening on require(): ${detail}`);
  }

  const mod = require(INDEX_PATH);
  if (typeof mod.createApp !== 'function') {
    throw new Error('backend/src/index.js did not export createApp function');
  }
  return mod.createApp;
}

/**
 * Starts the Express app on an ephemeral port using the supplied fake Supabase client.
 */
async function withServer(fakeSupabase, fn) {
  const createApp = loadCreateApp();
  const app = createApp({ supabaseClient: fakeSupabase });
  const server = await new Promise((resolve, reject) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    srv.on('error', reject);
  });

  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    return await fn({ baseUrl, app, server });
  } finally {
    await new Promise((resolve) => server.close(() => resolve()));
  }
}

/**
 * Executes backend/scripts/ingest.js in an isolated child process with boundary fakes
 * for globalThis.fetch and backend/src/db.js supabase.
 */
function runIngestBoundary(scenario = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mandi-ingest-'));
  const scenarioPath = path.join(tmpDir, 'scenario.json');
  const resultPath = path.join(tmpDir, 'result.json');
  const preloadPath = path.join(tmpDir, 'preload.cjs');

  fs.writeFileSync(scenarioPath, JSON.stringify({
    pagesByState: scenario.pagesByState || {},
    failStates: scenario.failStates || [],
    httpStatusByState: scenario.httpStatusByState || {},
    timeoutStates: scenario.timeoutStates || [],
    upsertError: scenario.upsertError || null,
    failOnUpsertCall: scenario.failOnUpsertCall || null,
    initialRows: scenario.initialRows || [],
    fastTimers: scenario.fastTimers !== false,
  }));

  const preloadCode = `'use strict';
const fs = require('fs');
const scenario = JSON.parse(fs.readFileSync(${JSON.stringify(scenarioPath)}, 'utf8'));
const resultPath = ${JSON.stringify(resultPath)};
const dbPath = require.resolve(${JSON.stringify(DB_PATH)});

if (scenario.fastTimers) {
  const realSetTimeout = global.setTimeout;
  global.setTimeout = function patchedSetTimeout(fn, delay, ...args) {
    const ms = typeof delay === 'number' && delay >= 1000 ? 10 : delay;
    return realSetTimeout.call(this, fn, ms, ...args);
  };
}

function conflictKey(row) {
  return [
    row.state || '',
    row.market || '',
    row.commodity || '',
    row.variety || '',
    row.arrival_date || '',
  ].join('|');
}

const store = (scenario.initialRows || []).map((r) => ({ ...r }));
const upserts = [];
const fetchCalls = [];
const seenSignals = [];
let upsertCallNum = 0;

const fakeSupabase = {
  from(table) {
    return {
      async upsert(rows, opts = {}) {
        upsertCallNum += 1;
        const list = Array.isArray(rows) ? rows : [rows];
        upserts.push({ table, count: list.length, rows: list, opts });
        if (scenario.failOnUpsertCall && upsertCallNum === scenario.failOnUpsertCall) {
          return { data: null, error: scenario.upsertError || { code: 'XX000', message: 'partial batch upsert failure' } };
        }
        if (!scenario.failOnUpsertCall && scenario.upsertError) {
          return { data: null, error: scenario.upsertError };
        }
        const byKey = new Map(store.map((r, idx) => [conflictKey(r), idx]));
        for (const r of list) {
          const copy = { ...r };
          const k = conflictKey(copy);
          if (byKey.has(k)) {
            if (!opts.ignoreDuplicates) store[byKey.get(k)] = { ...store[byKey.get(k)], ...copy };
          } else {
            byKey.set(k, store.length);
            store.push(copy);
          }
        }
        return { data: list, error: null };
      },
      select() {
        const filters = [];
        let max = Infinity;
        const q = {
          eq(col, val) { filters.push((r) => r[col] === val); return q; },
          gte(col, val) { filters.push((r) => r[col] != null && String(r[col]) >= String(val)); return q; },
          limit(n) { max = n; return q; },
          then(resolve, reject) {
            const data = store.filter((r) => filters.every((f) => f(r))).slice(0, max);
            return Promise.resolve({ data, error: null }).then(resolve, reject);
          },
        };
        return q;
      },
    };
  },
};

require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: { supabase: fakeSupabase },
};

globalThis.fetch = async (url, options = {}) => {
  const parsed = new URL(String(url));
  const state = parsed.searchParams.get('filters[state.keyword]') || parsed.searchParams.get('state') || '';
  const offset = Number(parsed.searchParams.get('offset') || '0');
  const limit = Number(parsed.searchParams.get('limit') || '100');
  const signal = options ? options.signal : undefined;
  let signalIndex = -1;
  if (signal) {
    signalIndex = seenSignals.indexOf(signal);
    if (signalIndex === -1) {
      seenSignals.push(signal);
      signalIndex = seenSignals.length - 1;
    }
  }
  const headers = options && options.headers ? { ...options.headers } : {};

  fetchCalls.push({
    url: parsed.toString(),
    pathname: parsed.pathname,
    hasQueryApiKey: parsed.searchParams.has('api-key'),
    headers,
    state,
    offset,
    limit,
    signalId: signalIndex,
    hasSignal: Boolean(signal),
    isAbortSignal: typeof AbortSignal !== 'undefined' && signal instanceof AbortSignal,
  });

  if ((scenario.timeoutStates || []).includes(state)) {
    const err = new Error('fetch failed (' + parsed.toString() + ')');
    err.cause = { code: 'UND_ERR_CONNECT_TIMEOUT', message: 'Connect Timeout Error' };
    throw err;
  }

  if ((scenario.failStates || []).includes(state)) {
    const status = (scenario.httpStatusByState || {})[state] || 503;
    return {
      ok: false,
      status,
      statusText: 'Service Unavailable',
      async json() { return {}; },
    };
  }

  const allRecords = (scenario.pagesByState || {})[state];
  if (allRecords === null) {
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      async json() { return { total: 0 }; },
    };
  }
  const list = Array.isArray(allRecords) ? allRecords : [];
  const slice = list.slice(offset, offset + limit);
  return {
    ok: true,
    status: 200,
    statusText: 'OK',
    async json() {
      return {
        total: list.length,
        records: slice,
      };
    },
  };
};

process.on('exit', () => {
  fs.writeFileSync(resultPath, JSON.stringify({ fetchCalls, upserts, storeRows: store, distinctSignals: seenSignals.length }));
});
`;

  fs.writeFileSync(preloadPath, preloadCode);

  try {
    const env = { ...process.env };
    if (scenario.omitApiKey) {
      delete env.DATA_GOV_API_KEY;
    } else {
      env.DATA_GOV_API_KEY = scenario.apiKey || env.DATA_GOV_API_KEY || 'test-api-key';
    }
    if (scenario.relayUrl) {
      env.DATA_GOV_RELAY_URL = scenario.relayUrl;
    } else {
      delete env.DATA_GOV_RELAY_URL;
    }
    if (scenario.relaySecret) {
      env.INGEST_RELAY_SECRET = scenario.relaySecret;
    } else {
      delete env.INGEST_RELAY_SECRET;
    }
    env.SUPABASE_URL = 'https://example.supabase.co';
    env.SUPABASE_SERVICE_KEY = 'test-service-key';

    const proc = spawnSync(
      process.execPath,
      ['--require', preloadPath, INGEST_PATH],
      {
        cwd: scenario.cwd || tmpDir,
        env,
        encoding: 'utf8',
        timeout: scenario.timeoutMs || 15000,
        windowsHide: true,
      }
    );

    const parsed = fs.existsSync(resultPath)
      ? JSON.parse(fs.readFileSync(resultPath, 'utf8'))
      : { fetchCalls: [], upserts: [], storeRows: [] };

    return {
      exitCode: proc.status,
      stdout: proc.stdout || '',
      stderr: proc.stderr || '',
      ...parsed,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

module.exports = {
  BACKEND_DIR,
  REPO_ROOT,
  INDEX_PATH,
  INGEST_PATH,
  createFakeSupabase,
  loadCreateApp,
  withServer,
  runIngestBoundary,
};
