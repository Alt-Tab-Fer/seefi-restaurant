'use strict';
/* Controleert de statische website vóór publicatie. Geen npm-pakketten nodig.
   Draai met: npm test  (of: node tests/site.js) */
const fs = require('node:fs');
const path = require('node:path');
const bookingRules = require('../js/reservation-rules');

const root = path.join(__dirname, '..');
const pages = fs.readdirSync(root).filter((filename) => filename.endsWith('.html'));

function read(filename) {
  return fs.readFileSync(path.join(root, filename), 'utf8');
}

const problems = [];

function check(ok, message) {
  if (!ok) {
    problems.push(message);
  }
}

// Welke mappen publiceert GitHub Pages? (zie .github/workflows/pages.yml)
const workflow = read('.github/workflows/pages.yml');
const published = new Set(['robots.txt', 'sitemap.xml', ...pages]);
for (const directory of ['css', 'js', 'fotos', 'fonts']) {
  check(workflow.includes(directory), `workflow publiceert map ${directory}/ niet`);
  for (const filename of fs.readdirSync(path.join(root, directory))) {
    published.add(directory + '/' + filename);
  }
}
check(
  !/cp -r[^\n]*\b(server|tests|nog-doen)\b/.test(workflow),
  'workflow publiceert interne mappen'
);

for (const page of pages) {
  const html = read(page);

  // 1. Alle interne links, scripts, stylesheets en foto's bestaan in de publicatie
  for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|tel:|data:|#)/.test(url)) {
      continue;
    }
    const file = url.split(/[?#]/)[0];
    check(
      published.has(file),
      `${page}: link naar "${url}" bestaat niet (of wordt niet gepubliceerd)`
    );
  }

  // 2. Paginatitel, omschrijving en alternatieve teksten bij afbeeldingen
  check((html.match(/<h1[\s>]/g) || []).length === 1, `${page}: moet precies één <h1> hebben`);
  check(/<title>[^<]{10,70}<\/title>/.test(html), `${page}: titel ontbreekt of is te lang`);
  check(
    /<meta\s+name="description"\s+content="[^"]{50,170}"\s*>/.test(html),
    `${page}: meta description ontbreekt of heeft een vreemde lengte`
  );
  check(html.includes('<html lang="nl">'), `${page}: lang="nl" ontbreekt`);
  for (const [, alt] of html.matchAll(/<img\b[^>]*?alt="([^"]*)"/g)) {
    check(alt.trim().length > 5, `${page}: foto zonder goede alt-tekst`);
  }
  check(
    (html.match(/<img\b/g) || []).length === (html.match(/<img\b[^>]*alt="/g) || []).length,
    `${page}: <img> zonder alt`
  );

  // 3. Privacy en wettelijke gegevens
  check(!/fonts\.(googleapis|gstatic)\.com/.test(html), `${page}: laadt nog Google Fonts`);
  check(html.includes('KvK 67338348'), `${page}: KvK-nummer ontbreekt in de footer`);
  check(html.includes('btw NL856938300B01'), `${page}: btw-nummer ontbreekt in de footer`);
  check(html.includes('href="privacy.html"'), `${page}: link naar privacyverklaring ontbreekt`);

  // 4. Scripts in de goede volgorde
  const rules = html.indexOf('src="js/reservation-rules.js"');
  const main = html.indexOf('src="js/main.js"');
  if (main > -1) {
    check(
      rules > -1 && rules < main,
      `${page}: reservation-rules.js moet vóór main.js geladen worden`
    );
  }
}

// 5. Ook in submappen horen opmaak en gedrag in losse bestanden.
const htmlFiles = fs.globSync('**/*.{html,htm}', {
  cwd: root,
  exclude: ['**/node_modules/**']
});

for (const page of htmlFiles) {
  const html = read(page).replace(/<!--[\s\S]*?-->/g, '');
  check(
    !/<style\b/i.test(html),
    page + ' bevat een style-blok. Zet de opmaak in een CSS-bestand.'
  );
  check(
    !/<[^>]*\sstyle\s*=/i.test(html),
    page + ' bevat een style-attribuut. Gebruik een class.'
  );
  check(
    !/<[^>]*\son[a-z]+\s*=/i.test(html),
    page + ' bevat een gebeurtenis zoals onclick. Gebruik addEventListener.'
  );
  check(
    !/\s(?:href|src|action|formaction)\s*=\s*["']?\s*javascript:/i.test(html),
    page + ' bevat JavaScript in een link.'
  );

  // JSON-LD bevat gegevens voor zoekmachines. Alle andere scripts laden een bestand via src.
  const scripts = html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi);
  for (const [, attributes, content] of scripts) {
    const isData = /\stype\s*=\s*["']application\/ld\+json["']/i.test(attributes);
    const hasSource = /\ssrc\s*=\s*["'][^\s"']+["']/i.test(attributes);

    if (isData) {
      check(!hasSource, page + ' moet de JSON-LD direct in de HTML bevatten.');
      try {
        JSON.parse(content);
      } catch {
        problems.push(page + ' bevat ongeldige JSON-LD.');
      }
    } else {
      check(
        hasSource && content.trim() === '',
        page + ' bevat JavaScript in de HTML. Gebruik een los .js-bestand.'
      );
    }
  }
}

// 6. 404 niet in Google, de rest wel in de sitemap
check(read('404.html').includes('content="noindex'), '404.html moet noindex hebben');
const sitemap = read('sitemap.xml');
for (const page of pages.filter((p) => p !== '404.html')) {
  const location =
    page === 'index.html'
      ? 'https://seefirestaurant.nl/<'
      : `https://seefirestaurant.nl/${page}<`;
  check(sitemap.includes(location), `sitemap.xml mist ${page}`);
}

// 7. Sluitingsdagen op één plek, en standaard zonder server (GitHub Pages)
check(
  bookingRules.CLOSED_DATES.every((d) => bookingRules.parse(d)),
  'CLOSED_DATES bevat een ongeldige datum'
);
check(
  !('closedDates' in JSON.parse(read('server/config.json'))),
  'server/config.json heeft een eigen closedDates-lijst; gebruik CLOSED_DATES in js/reservation-rules.js'
);
check(
  bookingRules.LIVE_SERVER === false || fs.existsSync(path.join(root, 'server/start.js')),
  'LIVE_SERVER staat aan zonder server'
);
for (const filename of ['js/main.js', 'js/reservation.js']) {
  check(
    !/weerOpenOp:\s*'\d/.test(read(filename)),
    `${filename}: heeft nog een vaste heropeningsdatum`
  );
}

if (problems.length) {
  console.error('FOUT:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log(
  'PASS: losse CSS en JavaScript en geldige JSON-LD in ' + htmlFiles.length + ' HTML-bestanden.'
);
console.log(
  `PASS: ${pages.length} pagina's – links, foto's, alt-teksten, titels, privacy/KvK/btw, sitemap, 404, sluitingsdagen.`
);
