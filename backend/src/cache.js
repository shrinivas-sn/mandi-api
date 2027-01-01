'use strict';

// Prices change once a day, so the same question within a few minutes has the same answer.
function answerCache({ ttlMs = 15 * 60 * 1000, max = 500 } = {}) {
  const kept = new Map();
  return (req, res, next) => {
    if (req.method !== 'GET') return next();
    const hit = kept.get(req.originalUrl);
    if (hit && hit.until > Date.now()) {
      res.set('Cache-Control', 'public, max-age=300');
      return res.json(hit.body);
    }
    const send = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode === 200) {
        // The oldest goes first, so a caller trying endless queries cannot fill the memory.
        if (kept.size >= max) kept.delete(kept.keys().next().value);
        kept.set(req.originalUrl, { body, until: Date.now() + ttlMs });
        res.set('Cache-Control', 'public, max-age=300');
      }
      return send(body);
    };
    return next();
  };
}

module.exports = { answerCache };
