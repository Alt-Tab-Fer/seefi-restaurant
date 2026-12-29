'use strict';
/* Controleert de statische website vóór publicatie. Geen npm-pakketten nodig.
   Draai met: npm test  (of: node tests/site.js) */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../js/reservation-rules');

const root = path.join(__dirname, '..');
const pages = fs.readdirSync(root).filter(f => f.endsWith('.html'));
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

// Welke mappen publiceert GitHub Pages? (zie .github/workflows/pages.yml)
const workflow = read('.github/workflows/pages.yml');
const published = new Set(['robots.txt', 'sitemap.xml', ...pages]);
for (const dir of ['css', 'js', 'fotos', 'fonts']) {
  check(workflow.includes(dir), `workflow publiceert map ${dir}/ niet`);
  for (const f of fs.readdirSync(path.join(root, dir))) published.add(dir + '/' + f);
}
check(!/cp -r[^\n]*\b(server|tests|nog-doen)\b/.test(workflow), 'workflow publiceert interne mappen');

for (const page of pages) {
  const html = read(page);
  // 1. Alle interne links, scripts, stylesheets en foto's bestaan in de publicatie
  for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|tel:|data:|#)/.test(url)) continue;
    const file = url.split(/[?#]/)[0];
    check(published.has(file), `${page}: link naar "${url}" bestaat niet (of wordt niet gepubliceerd)`);
  }
  // 2. Basis-SEO per pagina
  check((html.match(/<h1[\s>]/g) || []).length === 1, `${page}: moet precies één <h1> hebben`);
  check(/<title>[^<]{10,70}<\/title>/.test(html), `${page}: titel ontbreekt of is te lang`);
  check(/<meta name="description" content="[^"]{50,170}">/.test(html), `${page}: meta description ontbreekt of heeft een vreemde lengte`);
  check(html.includes('<html lang="nl">'), `${page}: lang="nl" ontbreekt`);
  for (const [, alt] of html.matchAll(/<img\b[^>]*?alt="([^"]*)"/g)) check(alt.trim().length > 5, `${page}: foto zonder goede alt-tekst`);
  check((html.match(/<img\b/g) || []).length === (html.match(/<img\b[^>]*alt="/g) || []).length, `${page}: <img> zonder alt`);
  // 3. Privacy en wettelijke gegevens
  check(!/fonts\.(googleapis|gstatic)\.com/.test(html), `${page}: laadt nog Google Fonts`);
  check(html.includes('KvK 67338348'), `${page}: KvK-nummer ontbreekt in de footer`);
  check(html.includes('btw NL856938300B01'), `${page}: btw-nummer ontbreekt in de footer`);
  check(html.includes('href="privacy.html"'), `${page}: link naar privacyverklaring ontbreekt`);
  // 4. Gestructureerde gegevens zijn geldige JSON
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(json); } catch { problems.push(`${page}: JSON-LD is geen geldige JSON`); }
  }
  // 5. Scripts in de goede volgorde: regels vóór main.js
  const rules = html.indexOf('src="js/reservation-rules.js"'), main = html.indexOf('src="js/main.js"');
  if (main > -1) check(rules > -1 && rules < main, `${page}: reservation-rules.js moet vóór main.js geladen worden`);
}

// 6. 404 niet in Google, de rest wel in de sitemap
check(read('404.html').includes('content="noindex'), '404.html moet noindex hebben');
const sitemap = read('sitemap.xml');
for (const page of pages.filter(p => p !== '404.html')) {
  const loc = page === 'index.html' ? 'https://seefirestaurant.nl/<' : `https://seefirestaurant.nl/${page}<`;
  check(sitemap.includes(loc), `sitemap.xml mist ${page}`);
}

// 7. Sluitingsdagen op één plek, en standaard zonder server (GitHub Pages)
check(R.CLOSED_DATES.every(d => R.parse(d)), 'CLOSED_DATES bevat een ongeldige datum');
check(!('closedDates' in JSON.parse(read('server/config.json'))), 'server/config.json heeft een eigen closedDates-lijst; gebruik CLOSED_DATES in js/reservation-rules.js');
check(R.LIVE_SERVER === false || fs.existsSync(path.join(root, 'server/start.js')), 'LIVE_SERVER staat aan zonder server');
for (const f of ['js/main.js', 'js/reservation.js']) check(!/weerOpenOp:\s*'\d/.test(read(f)), `${f}: heeft nog een vaste heropeningsdatum`);

if (problems.length) { console.error('FOUT:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log(`PASS: ${pages.length} pagina's – links, foto's, alt-teksten, titels, privacy/KvK/btw, JSON-LD, sitemap, 404, sluitingsdagen.`);
