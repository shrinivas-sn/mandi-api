import crypto from 'node:crypto';

const RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const UPSTREAM_BASE = `https://api.data.gov.in/resource/${RESOURCE_ID}`;
const SUPPORTED_STATES = new Set([
  'Maharashtra',
  'Uttar Pradesh',
  'Punjab',
  'Madhya Pradesh',
  'Karnataka',
]);

function constantTimeBearerMatch(authHeader, expectedSecret) {
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const provided = authHeader.slice('Bearer '.length).trim();
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expectedSecret, 'utf8');
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Authenticated Mumbai (bom1) GET relay for api.data.gov.in resource 9ef84268.
 * Avoids TCP timeouts seen from US GitHub-hosted runners while keeping secrets off query strings.
 */
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    return res.status(405).json({
      success: false,
      error: { code: 'METHOD_NOT_ALLOWED', message: 'Only GET requests are allowed.' },
    });
  }

  const relaySecret = (process.env.INGEST_RELAY_SECRET || '').trim();
  if (!relaySecret) {
    return res.status(503).json({
      success: false,
      error: { code: 'RELAY_NOT_CONFIGURED', message: 'Relay authentication is not configured.' },
    });
  }

  if (!constantTimeBearerMatch(req.headers?.authorization, relaySecret)) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Missing or invalid relay authorization.' },
    });
  }

  const rawKey = req.headers?.['x-data-gov-api-key'];
  const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!apiKey) {
    return res.status(400).json({
      success: false,
      error: { code: 'MISSING_API_KEY', message: 'Header "x-data-gov-api-key" is required.' },
    });
  }

  const state = typeof req.query?.state === 'string' ? req.query.state.trim() : '';
  if (!SUPPORTED_STATES.has(state)) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_STATE', message: 'Unsupported or missing state parameter.' },
    });
  }

  const offsetRaw = req.query?.offset === undefined ? '0' : String(req.query.offset).trim();
  const limitRaw = req.query?.limit === undefined ? '100' : String(req.query.limit).trim();
  if (!/^\d+$/.test(offsetRaw) || !/^\d+$/.test(limitRaw)) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_PAGINATION', message: 'Query parameters "offset" and "limit" must be non-negative integers.' },
    });
  }

  const offset = Number(offsetRaw);
  const limit = Number(limitRaw);
  if (limit < 1 || limit > 10000) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_PAGINATION', message: 'Query parameter "limit" must be between 1 and 10000.' },
    });
  }

  const upstreamUrl = new URL(UPSTREAM_BASE);
  upstreamUrl.searchParams.set('api-key', apiKey);
  upstreamUrl.searchParams.set('format', 'json');
  upstreamUrl.searchParams.set('limit', String(limit));
  upstreamUrl.searchParams.set('offset', String(offset));
  upstreamUrl.searchParams.set('filters[state.keyword]', state);

  try {
    const upstreamRes = await fetch(upstreamUrl.toString(), {
      signal: AbortSignal.timeout(8000),
    });

    if (!upstreamRes.ok) {
      return res.status(502).json({
        success: false,
        error: {
          code: 'UPSTREAM_ERROR',
          message: `Upstream data.gov.in responded with HTTP ${upstreamRes.status}.`,
        },
      });
    }

    const payload = await upstreamRes.json();
    return res.status(200).json(payload);
  } catch (err) {
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    console.error(`Relay upstream failure for state="${state}":`, err?.code || err?.name || 'FETCH_ERROR');
    return res.status(isTimeout ? 504 : 502).json({
      success: false,
      error: {
        code: isTimeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_FETCH_FAILED',
        message: isTimeout ? 'Upstream request timed out.' : 'Failed to reach upstream dataset.',
      },
    });
  }
}
