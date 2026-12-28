// Builds public/api-card.png: the share image with a credit strip and creator data inside the file.
// Run after changing og-image.png. Canonical copy: api-projects/pipeline/identity/credit/.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { person, project } = JSON.parse(fs.readFileSync(path.join(dir, 'src/content/identity.json'), 'utf8'));
const out = path.join(dir, 'public/api-card.png');
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(fs.existsSync);
if (!chrome) throw new Error('No Chrome found');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const host = (u) => new URL(u).hostname.replace(/^www\./, '');
// The share image when the site has one, otherwise a plain title card.
const ogFile = path.join(dir, 'public/og-image.png');
const top = fs.existsSync(ogFile)
  ? `<img src="data:image/png;base64,${fs.readFileSync(ogFile).toString('base64')}">`
  : `<main><h1>${esc(project.name)}</h1><p>Free, keyless REST API for Indian public data</p></main>`;
const html = path.join(os.tmpdir(), `api-card-${process.pid}.html`);
fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>
body{margin:0;width:1200px;height:690px;overflow:hidden;font:22px "Segoe UI",system-ui,sans-serif}
img{display:block;width:1200px;height:630px}
main{box-sizing:border-box;height:630px;padding:0 90px;display:flex;flex-direction:column;justify-content:center;background:#fff;color:#18181b}h1{font-size:64px;line-height:1.15;margin:0 0 24px}p{font-size:28px;color:#52525b;margin:0}
div{height:60px;padding:0 54px;display:flex;align-items:center;justify-content:space-between;background:#18181b;color:#fff}
</style>${top}<div><b>${esc(person.name)} · ${esc(host(person.url))}</b><span>${esc(host(project.portal))}</span></div>`);
execFileSync(chrome, ['--headless', '--disable-gpu', '--hide-scrollbars', '--window-size=1200,690', `--screenshot=${out}`, `file:///${html.replace(/\\/g, '/')}`], { stdio: 'pipe' });
fs.rmSync(html);

// XMP inside a PNG iTXt chunk: creator, credit line, copyright.
const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/">
<dc:creator><rdf:Seq><rdf:li>${esc(person.name)}</rdf:li></rdf:Seq></dc:creator>
<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">© ${esc(person.name)}</rdf:li></rdf:Alt></dc:rights>
<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${esc(project.name)} - ${esc(project.portal)}</rdf:li></rdf:Alt></dc:description>
<photoshop:Credit>${esc(person.name)} (${host(person.url)})</photoshop:Credit>
</rdf:Description></rdf:RDF></x:xmpmeta>`;
const data = Buffer.concat([Buffer.from('iTXt'), Buffer.from('XML:com.adobe.xmp\0\0\0\0\0'), Buffer.from(xmp)]);
const chunk = Buffer.alloc(data.length + 8);
chunk.writeUInt32BE(data.length - 4, 0);
data.copy(chunk, 4);
chunk.writeUInt32BE(zlib.crc32(data), data.length + 4);
const png = fs.readFileSync(out);
const end = png.length - 12; // the IEND chunk stays last
fs.writeFileSync(out, Buffer.concat([png.subarray(0, end), chunk, png.subarray(end)]));
console.log(`[api-card] ${out} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
