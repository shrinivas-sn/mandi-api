import identity from '../content/identity.json';
import about from '../content/about.json';

const portal = (identity.project?.portal || '').replace(/\/+$/, '');

export function getPersonRef() {
  return { '@id': identity.person.id };
}

export function getPersonNode() {
  return {
    '@type': 'Person',
    '@id': identity.person.id,
    name: identity.person.name,
    url: identity.person.url,
    ...(Array.isArray(identity.person.sameAs) && identity.person.sameAs.length
      ? { sameAs: identity.person.sameAs }
      : {}),
  };
}

export function getWebApiNode(description) {
  const node = {
    '@type': 'WebAPI',
    name: identity.project.name,
    description,
    url: portal,
    documentation: `${portal}/docs`,
    provider: getPersonRef(),
    isRelatedTo: { '@type': 'WebPage', '@id': `${portal}/about` },
  };
  if (identity.project?.repo) {
    node.termsOfService = `${identity.project.repo}/blob/main/LICENSE`;
  }
  return node;
}

export function getAboutPageGraph() {
  const page = {
    '@type': 'AboutPage',
    '@id': `${portal}/about`,
    url: `${portal}/about`,
    name: `About — ${identity.project.name}`,
    description: about.summary,
    author: getPersonRef(),
    mainEntity: getPersonRef(),
    inLanguage: 'en-IN',
    ...(about.updated ? { dateModified: about.updated } : {}),
  };
  if (identity.project?.repo) {
    page.codeRepository = identity.project.repo;
  }
  return {
    '@context': 'https://schema.org',
    '@graph': [getPersonNode(), page],
  };
}
