import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLOG_POSTS } from '../src/blogRoutes.js';
import { buildLlmsFullTxt, buildLlmsTxt, buildOpenApiSpec, stripHtml } from './geo.mjs';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(projectDir, '..', 'api.json'), 'utf8'));

test('buildLlmsTxt includes title, blog posts, openapi link, and every api route', () => {
  const txt = buildLlmsTxt({ manifest, posts: BLOG_POSTS, portalUrl: manifest.deploy.portal_url });
  assert.ok(txt.startsWith(`# ${manifest.name}\n`));
  assert.ok(txt.includes(`${manifest.deploy.portal_url}/openapi.json`));
  for (const r of manifest.routes.filter((x) => x.kind === 'api')) {
    assert.ok(txt.includes(r.path), `missing route ${r.path}`);
  }
  for (const p of BLOG_POSTS) {
    assert.ok(txt.includes(p.path), `missing post ${p.path}`);
  }
});

test('buildLlmsFullTxt includes stripped docs and blog post sections', () => {
  const txt = buildLlmsFullTxt({
    manifest,
    posts: BLOG_POSTS,
    portalUrl: manifest.deploy.portal_url,
    docsBody: stripHtml('<h1>API Documentation</h1><p>Mandi wholesale prices</p>'),
    postBodies: BLOG_POSTS.map((p) => ({ path: p.path, title: p.title, text: p.description })),
  });
  assert.ok(txt.includes('## Documentation Page (/docs)'));
  assert.ok(txt.includes('Mandi wholesale prices'));
});

test('buildOpenApiSpec emits OpenAPI 3.1.0 JSON covering every base route path', () => {
  const spec = buildOpenApiSpec({ manifest });
  assert.equal(spec.openapi, '3.1.0');
  assert.equal(spec.servers[0].url, manifest.deploy.api_base_url);
  for (const r of manifest.routes.filter((x) => x.kind === 'api')) {
    const clean = r.path.split('?')[0];
    assert.ok(spec.paths[clean], `missing OpenAPI path ${clean}`);
  }
});
