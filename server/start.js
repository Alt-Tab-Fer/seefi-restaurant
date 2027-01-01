'use strict';

// Start de lokale reserveringsserver met npm start. Hiervoor is Node.js 24 of hoger nodig.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { createBooking, BookingError } = require('./booking');
const rules = require('../js/reservation-rules');

// 1. Instellingen en de database
const root = path.resolve(__dirname, '..');
const configPath = process.env.SEEFI_CONFIG || path.join(__dirname, 'config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

// Sluitingsdagen komen uit js/reservation-rules.js (één plek), tenzij config.json er zelf een lijst heeft.
if (!Array.isArray(config.closedDates)) {
  config.closedDates = rules.CLOSED_DATES;
}
const password = process.env.SEEFI_ADMIN_PASSWORD || '';
const adminEnabled = password.length >= 12;
const dbFile =
  process.env.SEEFI_DB_PATH ||
  path.join(os.homedir(), '.seefi-restaurant', 'reservations.sqlite');
fs.mkdirSync(path.dirname(dbFile), { recursive: true, mode: 0o700 });
const booking = createBooking(dbFile, config);
const live = booking.configured && adminEnabled;

// Alleen de volgende bestandstypen en openbare paden worden aangeboden.
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml'
};
const publicPages = new Set([
  '/index.html',
  '/reserveren.html',
  '/verhaal.html',
  '/gerechten.html',
  '/tijden.html',
  '/robots.txt',
  '/sitemap.xml'
]);
const allowedStatic = /^\/(css|js|fotos)\/[a-zA-Z0-9_.-]+$/;
const requestCounts = new Map();

// 2. Antwoorden versturen en de aanvraag controleren
function respond(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(data));
}

function checkAdmin(request, response) {
  if (!adminEnabled) {
    respond(response, 503, { message: 'Beheer is nog niet ingesteld.' });
    return false;
  }

  // Vergelijk de gegevens van de beheerder met het ingestelde wachtwoord.
  const expected = Buffer.from('Basic ' + Buffer.from('seefi:' + password).toString('base64'));
  const received = Buffer.from(request.headers.authorization || '');
  if (expected.length === received.length && crypto.timingSafeEqual(expected, received)) {
    return true;
  }
  response.writeHead(401, {
    'WWW-Authenticate': 'Basic realm="Seefi beheer", charset="UTF-8"',
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain; charset=utf-8'
  });
  response.end('Log in met gebruiker seefi en jouw beheerwachtwoord.');
  return false;
}

function sameOrigin(request) {
  if (request.headers['sec-fetch-site'] === 'cross-site') {
    return false;
  }
  if (!request.headers.origin) {
    return true;
  }
  try {
    return new URL(request.headers.origin).host === request.headers.host;
  } catch {
    return false;
  }
}

async function readBody(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) {
    throw new BookingError(415, 'JSON vereist.');
  }
  if (!sameOrigin(request)) {
    throw new BookingError(403, 'Ongeldige herkomst.');
  }
  if (Number(request.headers['content-length'] || 0) > 8192) {
    throw new BookingError(413, 'Aanvraag te groot.');
  }

  // Houd ook bij het inlezen de limiet van 8192 bytes aan.
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    total += chunk.length;
    if (total > 8192) {
      throw new BookingError(413, 'Aanvraag te groot.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new BookingError(400, 'Ongeldige aanvraag.');
  }
}

// 3. Statische bestanden versturen
function sendFile(response, file, method, privateFile = false) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    respond(response, 404, { message: 'Niet gevonden.' });
    return;
  }
  response.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    'Cache-Control': privateFile ? 'no-store' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY'
  });
  if (method === 'HEAD') {
    response.end();
    return;
  }
  fs.createReadStream(file).pipe(response);
}

function assertLive() {
  if (!live) {
    throw new BookingError(503, 'Online reserveren is nog niet geactiveerd. Bel ons.');
  }
}

// 4. Beheer is alleen toegankelijk na het inloggen.
async function handleAdmin(request, response, url) {
  const pathname = url.pathname;
  const method = request.method;
  if (!checkAdmin(request, response)) {
    return;
  }
  if (pathname === '/beheer' && method === 'GET') {
    return sendFile(response, path.join(__dirname, 'beheer.html'), method, true);
  }
  if (pathname === '/beheer.js' && method === 'GET') {
    return sendFile(response, path.join(__dirname, 'beheer.js'), method, true);
  }
  if (pathname === '/beheer.css' && method === 'GET') {
    return sendFile(response, path.join(__dirname, 'beheer.css'), method, true);
  }
  if (pathname === '/api/admin/reservations' && method === 'GET') {
    return respond(response, 200, {
      configured: live,
      tables: booking.tables,
      items: booking.list(url.searchParams.get('start') || rules.now().date)
    });
  }
  if (pathname === '/api/admin/reservations' && method === 'POST') {
    assertLive();
    return respond(response, 201, booking.reserve(await readBody(request), 'phone'));
  }
  if (pathname === '/api/admin/cancel' && method === 'POST') {
    const data = await readBody(request);
    booking.cancel(String(data.reference || ''));
    return respond(response, 200, { ok: true });
  }
  return respond(response, 404, { message: 'Niet gevonden.' });
}

// 5. Beschikbaarheid voor de kalender
function sendAvailability(response, url) {
  // Bij aanvragen per mail kan alleen het restaurant een vrije tafel bevestigen.
  const data = booking.availability(
    url.searchParams.get('start'),
    Number(url.searchParams.get('people'))
  );
  if (!live) {
    data.configured = false;
    for (const day of data.days) {
      if (['available', 'full'].includes(day.status)) {
        day.status = 'request';
      }
      for (const slot of day.slots) {
        if (['available', 'full'].includes(slot.status)) {
          slot.status = 'request';
        }
      }
    }
  }
  return respond(response, 200, data);
}

function checkRequestLimit(request) {
  // Per adres mogen er binnen een minuut maximaal 15 aanvragen binnenkomen.
  const ip = request.socket.remoteAddress;
  const now = Date.now();
  const counter = requestCounts.get(ip) || { count: 0, until: now + 60000 };
  if (counter.until < now) {
    counter.count = 0;
    counter.until = now + 60000;
  }
  if (++counter.count > 15) {
    throw new BookingError(429, 'Te veel aanvragen. Probeer over een minuut opnieuw.');
  }
  requestCounts.set(ip, counter);
  if (requestCounts.size > 1000) {
    for (const [address, record] of requestCounts) {
      if (record.until < now) {
        requestCounts.delete(address);
      }
    }
  }
}

// 6. Kies per webadres de juiste functie.
const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const pathname = url.pathname;
    const method = request.method;
    const adminFiles = ['/beheer', '/beheer.js', '/beheer.css'];

    if (pathname.startsWith('/api/admin/') || adminFiles.includes(pathname)) {
      await handleAdmin(request, response, url);
      return;
    }
    if (pathname === '/api/availability' && method === 'GET') {
      return sendAvailability(response, url);
    }
    if (pathname === '/api/reservations' && method === 'POST') {
      assertLive();
      checkRequestLimit(request);
      return respond(response, 201, booking.reserve(await readBody(request)));
    }

    const filePath = pathname === '/' ? '/index.html' : pathname;
    if (
      ['GET', 'HEAD'].includes(method) &&
      (publicPages.has(filePath) || allowedStatic.test(filePath)) &&
      !filePath.includes('..')
    ) {
      return sendFile(response, path.join(root, filePath), method);
    }
    respond(response, 404, { message: 'Niet gevonden.' });
  } catch (error) {
    if (!response.headersSent) {
      respond(response, error instanceof BookingError ? error.status : 500, {
        message:
          error instanceof BookingError
            ? error.message
            : 'Er ging iets mis. Probeer opnieuw of bel ons.'
      });
    }
    if (!(error instanceof BookingError)) {
      console.error('Serverfout:', error.code || error.name);
    }
  }
});

// 7. Starten op de opgegeven poort
const port = Number(process.env.PORT || 5501);
const host = process.env.HOST || '127.0.0.1';
server.listen(port, host, () =>
  console.log(
    'Seefi: http://' +
      host +
      ':' +
      port +
      ' | live boeken: ' +
      (live ? 'ACTIEF' : 'UIT (tafelcapaciteit en beheerwachtwoord instellen)')
  )
);
