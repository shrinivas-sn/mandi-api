import { preview } from 'vite';
import puppeteer from 'puppeteer';
import chromium from '@sparticuz/chromium';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { ROUTES } from '../src/routes.js';
import { BLOG_INDEX_ROUTE, BLOG_POSTS } from '../src/blogRoutes.js';
import { SITE_URL } from '../src/config.js';
import { buildLlmsFullTxt, buildLlmsTxt, buildOpenApiSpec, stripHtml } from './geo.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = join(__dirname, '..', 'dist');
const manifest = JSON.parse(readFileSync(join(__dirname, '..', '..', 'api.json'), 'utf8'));
const identity = JSON.parse(readFileSync(join(__dirname, '..', 'src', 'content', 'identity.json'), 'utf8'));

// Combined so the sitemap and prerender loop cover the app's 4 static routes
// plus the blog index + every post, without either list needing to know
// about the other.
const ALL_ROUTES = [...ROUTES, BLOG_INDEX_ROUTE, ...BLOG_POSTS];

// Google indexes the phone version of a page; Puppeteer defaults to 800x600.
const VIEWPORT = { width: 390, height: 844 };

// No route matches this path, so App's catch-all route renders NotFoundPage.
const NOT_FOUND_PROBE = '/__not-found__';

function writeSitemap() {
  const urls = ALL_ROUTES.map(({ path, date, updated, changefreq, priority }) => [
    '  <url>',
    `    <loc>${SITE_URL}${path}</loc>`,
    (updated || date) && `    <lastmod>${updated || date}</lastmod>`,
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
    '  </url>'
  ].filter(Boolean).join('\n')).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  writeFileSync(join(distDir, 'sitemap.xml'), xml);
  console.log('Generated sitemap.xml from route manifest');
}

function writeRobotsTxt() {
  const txt = `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;
  writeFileSync(join(distDir, 'robots.txt'), txt);
  console.log('Generated robots.txt');
}

function readRenderedMainText(relFile, fallback) {
  const full = join(distDir, relFile);
  if (!existsSync(full)) return fallback;
  const html = readFileSync(full, 'utf8');
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) || html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) || html.match(/<div id="root">([\s\S]*?)<\/div>/i);
  const text = stripHtml(mainMatch ? mainMatch[1] : '');
  return text || fallback;
}

function writeGeoFiles() {
  const docsBody = readRenderedMainText('docs/index.html', 'Mandi Price API Documentation (/docs)');
  const postBodies = BLOG_POSTS.map((p) => ({
    path: p.path,
    title: p.title,
    text: readRenderedMainText(`${p.path.slice(1)}/index.html`, p.description),
  }));

  writeFileSync(
    join(distDir, 'llms.txt'),
    buildLlmsTxt({ manifest, posts: BLOG_POSTS, portalUrl: SITE_URL, identity })
  );
  writeFileSync(
    join(distDir, 'llms-full.txt'),
    buildLlmsFullTxt({ manifest, posts: BLOG_POSTS, portalUrl: SITE_URL, docsBody, postBodies, identity })
  );
  writeFileSync(
    join(distDir, 'openapi.json'),
    `${JSON.stringify(buildOpenApiSpec({ manifest, identity }), null, 2)}\n`
  );
  console.log('Generated llms.txt, llms-full.txt, and openapi.json');
}

async function prerenderRoute(browser, base, route, outFile) {
  const page = await browser.newPage();
  try {
    await page.setViewport(VIEWPORT);
    // The backend can take 30-40s to wake from a cold start (see the
    // "waking up" copy in PlaygroundPage.jsx/HomePage.jsx), so this needs
    // real headroom beyond that, not just Puppeteer's 30s default.
    await page.goto(`${base}${route.slice(1)}`, { waitUntil: 'networkidle0', timeout: 60000 });
    // networkidle0 already means data fetches settled; this only waits out
    // any still-visible loading spinner rather than a blind fixed delay.
    await page.waitForFunction(() => !document.querySelector('.spin'), { timeout: 10000 }).catch(() => {});

    // Ensure react-helmet-async commits route-specific metadata to <head>
    if (route !== NOT_FOUND_PROBE) {
      const expectedUrl = `${SITE_URL}${route === '/' ? '/' : route}`;
      await page.waitForFunction(
        (url) => {
          const canonical = document.querySelector('link[rel="canonical"]');
          return canonical && canonical.getAttribute('href') === url;
        },
        { timeout: 5000 },
        expectedUrl
      ).catch(() => {});
    }

    const html = await page.content();
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, html);

    console.log(`Prerendered ${route} -> ${outFile}`);
  } finally {
    await page.close();
  }
}

async function main() {
  // preview() sits inside the try: a port clash on 4173 must not skip the
  // sitemap and robots.txt writes below, which need no browser.
  let server = null;
  try {
    server = await preview({ preview: { port: 4173, strictPort: true } });
    const base = server.resolvedUrls.local[0];

    // Vercel's build container is a stripped-down environment missing the
    // shared libraries (libnspr4.so etc.) puppeteer's bundled Chrome needs
    // to launch. @sparticuz/chromium ships a Chrome build made for exactly
    // this kind of environment; local dev keeps using puppeteer's own
    // Chrome, which already works fine there.
    const browser = await puppeteer.launch(
      process.env.VERCEL
        ? {
            args: chromium.args,
            executablePath: await chromium.executablePath(),
            headless: chromium.headless
          }
        : { headless: true }
    );

    try {
      // Sequential on purpose: running these concurrently in one Chromium
      // instance was observed to occasionally race react-helmet-async's
      // title/meta commit under CPU contention, capturing a stale <title>
      // for whichever route lost the race. Correctness over the modest
      // build-time saving here.
      //
      // Each route is independent, so one failing (e.g. backend cold-start
      // timeout) shouldn't take the rest of the build down with it — the
      // route just keeps vite build's plain SPA shell instead of a
      // prerendered snapshot, and the build still succeeds.
      // A failed route gets no file, and verify-seo then fails the build
      // naming it. The 404 page goes last so no route loads it.
      const nonHomeRoutes = ALL_ROUTES.filter((r) => r.path !== '/');
      const homeRoute = ALL_ROUTES.find((r) => r.path === '/');
      const targets = [
        ...nonHomeRoutes.map((r) => [r.path, join(distDir, r.path.slice(1), 'index.html')]),
        [homeRoute.path, join(distDir, 'index.html')],
        [NOT_FOUND_PROBE, join(distDir, '404.html')]
      ];
      for (const [route, outFile] of targets) {
        try {
          await prerenderRoute(browser, base, route, outFile);
        } catch (err) {
          console.warn(`Retrying prerender for ${route} after failure:`, err.message);
          try {
            await new Promise((r) => setTimeout(r, 1000));
            await prerenderRoute(browser, base, route, outFile);
          } catch (retryErr) {
            console.error(`Failed to prerender ${route}:`, retryErr.message);
          }
        }
      }
    } finally {
      await browser.close();
    }
  } catch (err) {
    // Prerendering is a progressive enhancement for SEO, not a requirement
    // for the app to work — vite build's plain SPA output (already written
    // to dist/) still serves and functions correctly on its own. If Chrome
    // can't even launch (e.g. an environment we haven't accounted for),
    // don't fail the whole deploy over it.
    console.error('Prerendering failed, shipping plain SPA build instead:', err.message);
  } finally {
    if (server) await new Promise((resolve) => server.httpServer.close(resolve));
  }

  // Independent of whether prerendering succeeded — these are pure
  // file writes from the route manifest, not the browser.
  writeSitemap();
  writeRobotsTxt();
  writeGeoFiles();
}

main().catch((err) => {
  // Should be unreachable (main() no longer lets prerender/browser errors
  // escape), but if something outside that still throws, don't block the
  // deploy over an SEO enhancement.
  console.error('Prerender script failed unexpectedly, shipping plain SPA build instead:', err);
});
