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
 * After a full first page the rest are asked for several at a time: one after
 * another, a large state took over ten seconds.
 */
async function fetchAllRows(buildQuery, { maxRows = MAX_PAGINATION_ROWS, pageSize = PAGE_SIZE, parallel = 8 } = {}) {
  const page = async (offset) => {
    const step = Math.min(pageSize, maxRows - offset);
    const { data, error } = await buildQuery()
      .order('id', { ascending: true })
      .range(offset, offset + step - 1);
    return { step, error, chunk: Array.isArray(data) ? data : [] };
  };

  const rows = [];
  let offset = 0;
  while (offset < maxRows) {
    const offsets = [];
    for (let i = 0; i < (offset === 0 ? 1 : parallel) && offset + i * pageSize < maxRows; i += 1) {
      offsets.push(offset + i * pageSize);
    }
    for (const { step, error, chunk } of await Promise.all(offsets.map(page))) {
      if (error) return { data: null, error, truncated: false };
      rows.push(...chunk);
      if (chunk.length < step) return { data: rows, error: null, truncated: false };
    }
    offset += offsets.length * pageSize;
  }

  return { data: rows.slice(0, maxRows), error: null, truncated: true };
}

module.exports = {
  supabase,
  fetchAllRows,
  PAGE_SIZE,
  MAX_PAGINATION_ROWS,
};
