import { withMoreApis } from './more-apis.mjs';

export function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|li|tr|h[1-6]|pre|blockquote|section|article)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function personRef(identity) {
  const person = identity?.person || identity;
  return { '@id': person.id };
}

export function personNode(identity) {
  const person = identity?.person || identity;
  return {
    '@type': 'Person',
    '@id': person.id,
    name: person.name,
    url: person.url,
    ...(Array.isArray(person.sameAs) && person.sameAs.length ? { sameAs: person.sameAs } : {}),
  };
}

export function jsonLdScript(obj) {
  return `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
}

export function buildWebApiGraph({ identity, manifest }) {
  const portal = (identity?.project?.portal || manifest?.deploy?.portal_url || '').replace(/\/+$/, '');
  const webApi = {
    '@type': 'WebAPI',
    name: identity?.project?.name || manifest?.name,
    description: manifest?.one_liner,
    url: portal,
    documentation: `${portal}/docs`,
    provider: personRef(identity),
    isRelatedTo: { '@type': 'WebPage', '@id': `${portal}/about` },
  };
  if (identity?.project?.repo) {
    webApi.termsOfService = `${identity.project.repo}/blob/main/LICENSE`;
  }
  return {
    '@context': 'https://schema.org',
    '@graph': [personNode(identity), webApi],
  };
}

export function buildAboutPageGraph({ identity, about }) {
  const portal = (identity?.project?.portal || '').replace(/\/+$/, '');
  const person = personNode(identity);
  const page = {
    '@type': 'AboutPage',
    '@id': `${portal}/about`,
    url: `${portal}/about`,
    name: `About — ${identity?.project?.name || ''}`,
    description: about?.summary || '',
    author: personRef(identity),
    mainEntity: personRef(identity),
    inLanguage: 'en-IN',
    ...(about?.updated ? { dateModified: about.updated } : {}),
  };
  if (identity?.project?.repo) {
    page.codeRepository = identity.project.repo;
  }
  return {
    '@context': 'https://schema.org',
    '@graph': [person, page],
  };
}

export function buildLlmsTxt(...args) {
  return withMoreApis(baseLlmsTxt(...args));
}

function baseLlmsTxt({ manifest, posts = [], portalUrl, identity }) {
  const portal = (portalUrl || manifest?.deploy?.portal_url || '').replace(/\/+$/, '');
  const apiBase = (manifest?.deploy?.api_base_url || portal).replace(/\/+$/, '');
  const apiRoutes = (manifest?.routes || []).filter((r) => r.kind === 'api');

  const lines = [
    `# ${manifest.name}`,
    '',
    `> ${manifest.one_liner}`,
    '',
    '## Docs',
    '',
    `- [API Documentation](${portal}/docs): Endpoints, query parameters, response schemas, and examples`,
    `- [About & Contact](${portal}/about): Why this API exists, data sources, creator, and contact details`,
    ...posts.map((p) => `- [${p.title}](${portal}${p.path}): ${p.description}`),
    `- [OpenAPI 3.1 Specification](${portal}/openapi.json): Machine-readable API specification`,
    '',
    '## Endpoints',
    '',
    ...apiRoutes.map((r) => `- \`GET ${apiBase}${r.path}\``),
    '',
    '## Data',
    '',
    `- Source: ${manifest.source?.name || ''} (${manifest.source?.url || ''})`,
    `- Licence: ${manifest.source?.license || 'CC BY-NC-SA 4.0 (code); GODL (data)'}`,
  ];

  if (Array.isArray(manifest.not_provided) && manifest.not_provided.length > 0) {
    lines.push('- Not provided:');
    for (const item of manifest.not_provided) {
      lines.push(`  - ${item}`);
    }
  }

  if (identity?.person && identity?.contact) {
    lines.push(
      '',
      '## Creator & Contact',
      '',
      `- Built by: ${identity.person.name} (${identity.person.url})`,
      ...(identity.project?.repo ? [`- Source code: ${identity.project.repo}`] : []),
      `- Contact: ${identity.contact.primaryEmail} (${portal}/about#contact)`,
    );
  }

  return `${lines.join('\n')}\n`;
}

export function buildLlmsFullTxt({ manifest, posts = [], portalUrl, docsBody = '', postBodies = [], identity }) {
  const header = buildLlmsTxt({ manifest, posts, portalUrl, identity }).trimEnd();
  const sections = [header, '', '---', '', '## Documentation Page (/docs)', '', docsBody.trim()];
  for (const p of postBodies) {
    sections.push('', '---', '', `## Guide: ${p.title} (${p.path})`, '', p.text.trim());
  }
  return `${sections.join('\n')}\n`;
}

export function buildOpenApiSpec({ manifest, identity }) {
  const apiBase = (manifest?.deploy?.api_base_url || manifest?.deploy?.portal_url || '').replace(/\/+$/, '');
  const apiRoutes = (manifest?.routes || []).filter((r) => r.kind === 'api');

  const queryParamsByPath = new Map();
  for (const r of apiRoutes) {
    const [cleanPath, queryStr = ''] = r.path.split('?');
    if (!queryParamsByPath.has(cleanPath)) queryParamsByPath.set(cleanPath, new Set());
    if (queryStr) {
      for (const pair of queryStr.split('&')) {
        const key = pair.split('=')[0];
        if (key) queryParamsByPath.get(cleanPath).add(key);
      }
    }
  }

  const paths = {};
  for (const [cleanPath, paramSet] of queryParamsByPath.entries()) {
    const parameters = [...paramSet].map((name) => ({
      name,
      in: 'query',
      required: false,
      schema: { type: 'string' },
    }));
    paths[cleanPath] = {
      get: {
        summary: `GET ${cleanPath}`,
        ...(parameters.length ? { parameters } : {}),
        responses: {
          '200': {
            description: 'Successful JSON response',
            content: {
              'application/json': {
                schema: { type: 'object' },
              },
            },
          },
          '400': {
            description: 'Invalid request parameter',
            content: {
              'application/json': {
                schema: { type: 'object' },
              },
            },
          },
          '404': {
            description: 'Resource not found',
            content: {
              'application/json': {
                schema: { type: 'object' },
              },
            },
          },
        },
      },
    };
  }

  const info = {
    title: manifest.name,
    version: '1.0.0',
    description: manifest.one_liner,
    license: { name: manifest.source?.license || 'CC BY-NC-SA 4.0' },
  };
  if (identity?.person && identity?.contact) {
    const portal = (identity.project?.portal || manifest?.deploy?.portal_url || '').replace(/\/+$/, '');
    info.contact = {
      name: identity.person.name,
      url: portal ? `${portal}/about#contact` : identity.person.url,
      email: identity.contact.primaryEmail,
    };
  }

  return {
    openapi: '3.1.0',
    info,
    servers: [{ url: apiBase }],
    paths,
  };
}
