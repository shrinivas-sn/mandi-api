// Runs after the build: credit request in llms.txt, image creator data on About, image in the sitemap.
// Canonical copy: api-projects/pipeline/identity/credit/ in the OSC workspace.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { person, project } = JSON.parse(readFileSync(new URL('../src/content/identity.json', import.meta.url), 'utf8'));
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const image = `${project.portal}/api-card.png`;
const edit = (file, change) => writeFileSync(dist + file, change(readFileSync(dist + file, 'utf8')));

const about = ['about/index.html', 'about.html'].find((f) => existsSync(dist + f));
if (!about) throw new Error('[credit] no About page in dist');

edit('llms.txt', (text) =>
  `${text.trimEnd()}\n\n## Credit\n\nThe API is free. If you use it, please credit it with this line:\n\nData from ${project.name} (${project.portal}) by ${person.name}.\n`);

// What Google Images reads to name the creator.
const ld = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'ImageObject',
  contentUrl: image,
  name: project.name,
  creator: { '@type': 'Person', name: person.name, url: person.url },
  creditText: `${person.name} (${new URL(person.url).hostname.replace(/^www\./, '')})`,
  copyrightNotice: `© ${person.name}`,
}).replace(/</g, '\\u003c');
edit(about, (html) => html.replace('</head>', () => `  <script type="application/ld+json">${ld}</script>\n  </head>`));

if (existsSync(dist + 'sitemap.xml')) {
  edit('sitemap.xml', (xml) =>
    xml
      .replace('<urlset ', '<urlset xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" ')
      .replace(/<loc>[^<]*\/about\/?<\/loc>/, (loc) => `${loc}<image:image><image:loc>${image}</image:loc></image:image>`));
}
console.log('[credit] added to llms.txt, About and sitemap');
