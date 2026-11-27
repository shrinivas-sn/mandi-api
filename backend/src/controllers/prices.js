const { supabase, fetchAllRows } = require('../db');
const { cleanQueryString, hasArrayQuery, sendSuccess, sendError, normalizeState, isValidDateString, SUPPORTED_STATES } = require('../validators');

/**
 * Helper to extract max fetched_at timestamp from rows
 */
function getLatestFetchedAt(rows) {
  if (!rows || rows.length === 0) return null;
  let maxTime = 0;
  let maxIso = null;
  rows.forEach((r) => {
    if (r.fetched_at) {
      const t = new Date(r.fetched_at).getTime();
      if (t > maxTime) {
        maxTime = t;
        maxIso = r.fetched_at;
      }
    }
  });
  return maxIso;
}

/**
 * GET /v1/prices
 * Params:
 *  Required: state OR commodity
 *  Optional: market, commodity, variety, date
 */
async function getPrices(req, res, dbClient = supabase) {
  try {
    if (hasArrayQuery(req.query, ['state', 'commodity', 'market', 'variety', 'date'])) {
      return sendError(res, 'INVALID_PARAM', 'Query parameters must be single string values.', 400);
    }
    const state = cleanQueryString(req.query.state);
    const commodity = cleanQueryString(req.query.commodity);
    const market = cleanQueryString(req.query.market);
    const variety = cleanQueryString(req.query.variety);
    const date = cleanQueryString(req.query.date);

    if (!state && !commodity) {
      return sendError(
        res,
        'MISSING_PARAM',
        'At least one of query parameters "state" or "commodity" is required.',
        400
      );
    }

    let matchedState = null;
    if (state) {
      matchedState = normalizeState(state);
      if (!matchedState) {
        return sendError(
          res,
          'INVALID_STATE',
          `Unknown state "${state}". Supported states are: ${SUPPORTED_STATES.join(', ')}`,
          404
        );
      }
    }

    if (date && !isValidDateString(date)) {
      return sendError(
        res,
        'INVALID_DATE',
        'Parameter "date" must be a valid date in YYYY-MM-DD format.',
        400
      );
    }

    let query = dbClient.from('mandi_prices').select('*');

    if (matchedState) query = query.eq('state', matchedState);
    if (commodity) query = query.ilike('commodity', commodity);
    if (market) query = query.ilike('market', `%${market}%`);
    if (variety) query = query.ilike('variety', `%${variety}%`);
    if (date) query = query.eq('arrival_date', date);

    query = query.order('arrival_date', { ascending: false }).order('id', { ascending: true }).limit(200);

    const { data, error } = await query;

    if (error) {
      console.error('Database query error in /v1/prices:', error);
      return sendError(res, 'DB_ERROR', 'Failed to fetch prices from database.', 500);
    }

    const latestFetchedAt = getLatestFetchedAt(data);

    return sendSuccess(res, data || [], {
      state: matchedState || state || 'ALL',
      commodity: commodity || 'ALL',
      market: market || 'ALL',
      date: date || 'LATEST',
      latest_fetched_at: latestFetchedAt,
    });
  } catch (err) {
    console.error('Unhandled error in /v1/prices:', err);
    return sendError(res, 'SERVER_ERROR', 'An unexpected error occurred.', 500);
  }
}

/**
 * GET /v1/prices/history
 * Required params: state AND commodity
 * Optional params: market, from, to
 */
async function getPriceHistory(req, res, dbClient = supabase) {
  try {
    if (hasArrayQuery(req.query, ['state', 'commodity', 'market', 'from', 'to'])) {
      return sendError(res, 'INVALID_PARAM', 'Query parameters must be single string values.', 400);
    }
    const state = cleanQueryString(req.query.state);
    const commodity = cleanQueryString(req.query.commodity);
    const trimmedMarket = cleanQueryString(req.query.market);
    const from = cleanQueryString(req.query.from);
    const to = cleanQueryString(req.query.to);

    if (!state || !commodity) {
      return sendError(
        res,
        'MISSING_PARAM',
        'Both "state" and "commodity" query parameters are required for history trends.',
        400
      );
    }

    const matchedState = normalizeState(state);
    if (!matchedState) {
      return sendError(
        res,
        'INVALID_STATE',
        `Unknown state "${state}". Supported states are: ${SUPPORTED_STATES.join(', ')}`,
        404
      );
    }

    if (from && !isValidDateString(from)) {
      return sendError(
        res,
        'INVALID_DATE',
        'Parameter "from" must be a valid date in YYYY-MM-DD format.',
        400
      );
    }

    if (to && !isValidDateString(to)) {
      return sendError(
        res,
        'INVALID_DATE',
        'Parameter "to" must be a valid date in YYYY-MM-DD format.',
        400
      );
    }

    const { data, error } = await fetchAllRows(() => {
      let query = dbClient
        .from('mandi_prices')
        .select('*')
        .eq('state', matchedState)
        .ilike('commodity', commodity);

      if (trimmedMarket) query = query.ilike('market', `%${trimmedMarket}%`);
      if (from) query = query.gte('arrival_date', from);
      if (to) query = query.lte('arrival_date', to);

      return query.order('arrival_date', { ascending: true });
    });

    if (error) {
      console.error('Database query error in /v1/prices/history:', error);
      return sendError(res, 'DB_ERROR', 'Failed to fetch price history from database.', 500);
    }

    const rows = data || [];
    const latestFetchedAt = getLatestFetchedAt(rows);

    if (trimmedMarket) {
      return sendSuccess(res, rows, {
        state: matchedState,
        commodity,
        market: trimmedMarket,
        mode: 'MARKET_SPECIFIC',
        latest_fetched_at: latestFetchedAt,
      });
    }

    const dateMap = new Map();
    rows.forEach((row) => {
      const d = row.arrival_date;
      if (!dateMap.has(d)) {
        dateMap.set(d, {
          arrival_date: d,
          modal_prices: [],
          min_prices: [],
          max_prices: [],
        });
      }
      const entry = dateMap.get(d);
      if (row.modal_price != null && Number.isFinite(Number(row.modal_price))) entry.modal_prices.push(Number(row.modal_price));
      if (row.min_price != null && Number.isFinite(Number(row.min_price))) entry.min_prices.push(Number(row.min_price));
      if (row.max_price != null && Number.isFinite(Number(row.max_price))) entry.max_prices.push(Number(row.max_price));
    });

    const aggregatedHistory = Array.from(dateMap.values()).map((item) => {
      const avgModal = item.modal_prices.length > 0
        ? Math.round(item.modal_prices.reduce((a, b) => a + b, 0) / item.modal_prices.length)
        : null;
      const avgMin = item.min_prices.length > 0
        ? Math.round(item.min_prices.reduce((a, b) => a + b, 0) / item.min_prices.length)
        : null;
      const avgMax = item.max_prices.length > 0
        ? Math.round(item.max_prices.reduce((a, b) => a + b, 0) / item.max_prices.length)
        : null;

      return {
        arrival_date: item.arrival_date,
        avg_modal_price: avgModal,
        avg_min_price: avgMin,
        avg_max_price: avgMax,
        data_points: item.modal_prices.length,
      };
    });

    return sendSuccess(res, aggregatedHistory, {
      state: matchedState,
      commodity,
      mode: 'STATE_AVERAGE',
      latest_fetched_at: latestFetchedAt,
    });
  } catch (err) {
    console.error('Unhandled error in /v1/prices/history:', err);
    return sendError(res, 'SERVER_ERROR', 'An unexpected error occurred.', 500);
  }
}

module.exports = {
  getPrices,
  getPriceHistory,
};
