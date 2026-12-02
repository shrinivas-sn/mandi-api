import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
const identity = JSON.parse(
  fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'content', 'identity.json'), 'utf8'),
);

test('dist embeds generated identity Person, AboutPage, sitemap /about, llms /about, and openapi contact', () => {
  const aboutHtml = fs.readFileSync(path.join(distDir, 'about', 'index.html'), 'utf8');
  assert.ok(aboutHtml.includes('"AboutPage"'));
  assert.ok(aboutHtml.includes(identity.person.id));
  assert.match(aboutHtml, /<h1\b[^>]*>[\s\S]+?<\/h1>/);

  const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
  const ldScripts = [...indexHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1]));
  const webApiNode = ldScripts
    .flatMap((doc) => (Array.isArray(doc['@graph']) ? doc['@graph'] : [doc]))
    .find((node) => node['@type'] === 'WebAPI');
  assert.ok(webApiNode, 'missing WebAPI node in dist/index.html');
  assert.equal(webApiNode.provider?.['@id'], identity.person.id);
  assert.notEqual(webApiNode.provider?.['@type'], 'Organization');

  const sitemap = fs.readFileSync(path.join(distDir, 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('/about'));

  const llms = fs.readFileSync(path.join(distDir, 'llms.txt'), 'utf8');
  assert.ok(llms.includes('/about'));

  const spec = JSON.parse(fs.readFileSync(path.join(distDir, 'openapi.json'), 'utf8'));
  assert.equal(spec.info.contact.email, identity.contact.primaryEmail);
});
