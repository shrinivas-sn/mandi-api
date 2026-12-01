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

export function buildLlmsTxt({ manifest, posts = [], portalUrl }) {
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

  return `${lines.join('\n')}\n`;
}

export function buildLlmsFullTxt({ manifest, posts = [], portalUrl, docsBody = '', postBodies = [] }) {
  const header = buildLlmsTxt({ manifest, posts, portalUrl }).trimEnd();
  const sections = [header, '', '---', '', '## Documentation Page (/docs)', '', docsBody.trim()];
  for (const p of postBodies) {
    sections.push('', '---', '', `## Guide: ${p.title} (${p.path})`, '', p.text.trim());
  }
  return `${sections.join('\n')}\n`;
}

export function buildOpenApiSpec({ manifest }) {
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

  return {
    openapi: '3.1.0',
    info: {
      title: manifest.name,
      version: '1.0.0',
      description: manifest.one_liner,
      license: { name: manifest.source?.license || 'CC BY-NC-SA 4.0' },
    },
    servers: [{ url: apiBase }],
    paths,
  };
}
