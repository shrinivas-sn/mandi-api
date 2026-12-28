// The same "more APIs" list on every site. Data: identity.json, written by pipeline/identity/sync-identity.js.
import { readFileSync } from 'node:fs';

export function withMoreApis(text) {
  const { portfolio = [] } = JSON.parse(readFileSync(new URL('../src/content/identity.json', import.meta.url), 'utf8'));
  if (!portfolio.length) return text;
  const rows = portfolio.map((p) => `- [${p.name}](${p.portal}): ${p.oneLiner}${p.category ? ` (${p.category})` : ''}`);
  return `${text.trimEnd()}\n\n## More free India data APIs\n\n${rows.join('\n')}\n`;
}
