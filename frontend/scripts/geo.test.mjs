import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLOG_POSTS } from '../src/blogRoutes.js';
import {
  buildAboutPageGraph,
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildOpenApiSpec,
  buildWebApiGraph,
  personNode,
  personRef,
  stripHtml,
} from './geo.mjs';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(projectDir, '..', 'api.json'), 'utf8'));
const identity = JSON.parse(fs.readFileSync(path.join(projectDir, 'src', 'content', 'identity.json'), 'utf8'));
const about = JSON.parse(fs.readFileSync(path.join(projectDir, 'src', 'content', 'about.json'), 'utf8'));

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

test('identity helpers expose Person, WebAPI provider, AboutPage, contact, and /about llms entry', () => {
  const person = personNode(identity);
  assert.equal(person['@type'], 'Person');
  assert.equal(person['@id'], identity.person.id);
  assert.equal(personRef(identity)['@id'], identity.person.id);

  const webApiGraph = buildWebApiGraph({ identity, manifest });
  const webApi = webApiGraph['@graph'].find((n) => n['@type'] === 'WebAPI');
  assert.equal(webApi.provider['@id'], identity.person.id);

  const aboutGraph = buildAboutPageGraph({ identity, about });
  assert.ok(aboutGraph['@graph'].some((n) => n['@type'] === 'AboutPage'));

  const spec = buildOpenApiSpec({ manifest, identity });
  assert.equal(spec.info.contact.email, identity.contact.primaryEmail);

  const txt = buildLlmsTxt({ manifest, posts: BLOG_POSTS, portalUrl: manifest.deploy.portal_url, identity });
  assert.ok(txt.includes('/about'));
  assert.ok(txt.includes(identity.person.url));
});
