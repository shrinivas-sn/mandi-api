const { supabase, fetchAllRows } = require('../db');
const { sendSuccess, sendError, normalizeState, SUPPORTED_STATES } = require('../validators');

/**
 * GET /v1/commodities
 * Query params: state (optional), market (optional)
 */
async function getCommodities(req, res, dbClient = supabase) {
  try {
    const { state, market } = req.query;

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

    const trimmedMarket = market && market.trim() ? market.trim() : null;

    const { data, error } = await fetchAllRows(() => {
      let query = dbClient.from('mandi_prices').select('commodity');
      if (matchedState) query = query.eq('state', matchedState);
      if (trimmedMarket) query = query.ilike('market', `%${trimmedMarket}%`);
      return query;
    });

    if (error) {
      console.error('Database query error in /v1/commodities:', error);
      return sendError(res, 'DB_ERROR', 'Failed to fetch commodities from database.', 500);
    }

    const uniqueCommodities = Array.from(
      new Set((data || []).map((item) => (item.commodity || '').trim()).filter(Boolean))
    ).sort();

    return sendSuccess(res, uniqueCommodities, {
      state: matchedState || 'ALL',
      market: market || 'ALL',
    });
  } catch (err) {
    console.error('Unhandled error in /v1/commodities:', err);
    return sendError(res, 'SERVER_ERROR', 'An unexpected error occurred.', 500);
  }
}

module.exports = { getCommodities };
