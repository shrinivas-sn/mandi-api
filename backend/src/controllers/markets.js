const { supabase, fetchAllRows } = require('../db');
const { cleanQueryString, hasArrayQuery, sendSuccess, sendError, normalizeState, SUPPORTED_STATES } = require('../validators');

/**
 * GET /v1/markets
 * Required query param: state
 */
async function getMarkets(req, res, dbClient = supabase) {
  try {
    if (hasArrayQuery(req.query, ['state'])) {
      return sendError(res, 'INVALID_PARAM', 'Query parameter "state" must be a single string.', 400);
    }
    const state = cleanQueryString(req.query.state);

    if (!state) {
      return sendError(
        res,
        'MISSING_PARAM',
        'Query parameter "state" is required.',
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

    const { data, error } = await fetchAllRows(() =>
      dbClient
        .from('mandi_prices')
        .select('market, district')
        .eq('state', matchedState)
    );

    if (error) {
      console.error('Database query error in /v1/markets:', error);
      return sendError(res, 'DB_ERROR', 'Failed to fetch markets from database.', 500);
    }

    // Deduplicate trimmed historical rows with district info
    const marketMap = new Map();
    (data || []).forEach((item) => {
      const cleanMarket = (item.market || '').trim();
      if (!cleanMarket || marketMap.has(cleanMarket)) return;
      const cleanDistrict = (item.district || '').trim();
      marketMap.set(cleanMarket, {
        market: cleanMarket,
        district: cleanDistrict || item.district || null,
      });
    });

    const markets = Array.from(marketMap.values()).sort((a, b) => a.market.localeCompare(b.market));

    return sendSuccess(res, markets, { state: matchedState });
  } catch (err) {
    console.error('Unhandled error in /v1/markets:', err);
    return sendError(res, 'SERVER_ERROR', 'An unexpected error occurred.', 500);
  }
}

module.exports = { getMarkets };
