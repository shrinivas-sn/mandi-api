require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const PAGE_SIZE = 1000;
const MAX_PAGINATION_ROWS = 50000;

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.warn('⚠️ WARNING: SUPABASE_URL or SUPABASE_SERVICE_KEY missing in environment variables.');
}

const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'placeholder_key'
);

/**
 * Paginates PostgREST/Supabase reads past the 1,000-row server cap using
 * deterministic `.order('id')` tiebreakers and an explicit row ceiling.
 */
async function fetchAllRows(buildQuery, { maxRows = MAX_PAGINATION_ROWS, pageSize = PAGE_SIZE } = {}) {
  const rows = [];
  let offset = 0;

  while (rows.length < maxRows) {
    const remaining = maxRows - rows.length;
    const step = Math.min(pageSize, remaining);
    const { data, error } = await buildQuery()
      .order('id', { ascending: true })
      .range(offset, offset + step - 1);

    if (error) {
      return { data: null, error, truncated: false };
    }

    const chunk = Array.isArray(data) ? data : [];
    rows.push(...chunk);

    if (chunk.length < step) {
      return { data: rows, error: null, truncated: false };
    }
    offset += chunk.length;
  }

  return { data: rows.slice(0, maxRows), error: null, truncated: true };
}

module.exports = {
  supabase,
  fetchAllRows,
  PAGE_SIZE,
  MAX_PAGINATION_ROWS,
};
