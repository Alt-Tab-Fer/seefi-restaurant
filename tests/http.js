'use strict';
/* End-to-end test: tijdelijke database en voorbeeldtafels, geen echte reserveringen. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const rules = require('../js/reservation-rules');

// 1. Gebruik een tijdelijke database en een eigen wachtwoord voor deze test.
const tempFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'seefi-test-'));
const config = path.join(tempFolder, 'config.json');
fs.writeFileSync(
  config,
  JSON.stringify({
    fourPersonTables: 1,
    sixPersonTables: 1,
    eightPersonTables: 1,
    closedDates: []
  })
);
const port = String(20000 + Math.floor(Math.random() * 20000));
const password = 'testing-only-' + randomUUID();

// 2. Start de server alleen op deze computer.
const server = spawn(process.execPath, [path.join(__dirname, '../server/start.js')], {
  env: {
    ...process.env,
    PORT: port,
    HOST: '127.0.0.1',
    SEEFI_CONFIG: config,
    SEEFI_DB_PATH: path.join(tempFolder, 'test.sqlite'),
    SEEFI_ADMIN_PASSWORD: password
  },
  stdio: ['ignore', 'pipe', 'inherit']
});
const base = 'http://127.0.0.1:' + port;
const authorization = 'Basic ' + Buffer.from('seefi:' + password).toString('base64');

function request(url, body, admin = false) {
  const options = { headers: {} };
  if (admin) {
    options.headers.Authorization = authorization;
  }
  if (body) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  return fetch(base + url, options);
}

async function testServer() {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Serverstart timeout')), 8000);
    server.once('exit', () => {
      clearTimeout(timeout);
      reject(new Error('Server gestopt'));
    });
    server.stdout.on('data', () => {
      clearTimeout(timeout);
      resolve();
    });
  });
  const now = rules.now();
  const date = Array.from({ length: 7 }, (_, index) => rules.add(now.date, index + 1)).find(
    (day) => rules.dateStatus(day, now) === 'open'
  );
  const availabilityUrl = '/api/availability?start=' + date + '&people=8';

  // 3. Controleer de openbare pagina en de afgeschermde beheerbestanden.
  const page = await request('/reserveren.html');
  assert.equal(page.status, 200);
  assert.ok((await page.text()).includes('js/reservation.js'));
  assert.equal((await request('/server/config.json')).status, 404);
  for (const file of ['/beheer', '/beheer.js', '/beheer.css']) {
    assert.equal((await request(file)).status, 401);
    assert.equal((await request(file, null, true)).status, 200);
  }

  assert.equal(
    (await (await request(availabilityUrl)).json()).days[0].slots[0].status,
    'available'
  );

  // 4. Twee gasten proberen tegelijk de laatste grote tafel te boeken.
  const payload = {
    date,
    time: '17:00',
    people: 8,
    name: 'Testgast',
    phone: '0612345678',
    note: '',
    requestId: randomUUID()
  };
  const [first, second] = await Promise.all([
    request('/api/reservations', payload),
    request('/api/reservations', { ...payload, requestId: randomUUID() })
  ]);
  assert.deepEqual([first.status, second.status].sort(), [201, 409]);
  const success = await (first.status === 201 ? first : second).json();
  const live = await (await request(availabilityUrl)).json();
  assert.equal(live.days[0].slots.find((slot) => slot.time === '18:30').status, 'full');
  assert.equal(live.days[0].slots.find((slot) => slot.time === '19:00').status, 'available');

  // 5. Na annuleren moet de tafel weer beschikbaar zijn.
  const list = await (
    await request('/api/admin/reservations?start=' + date, null, true)
  ).json();
  assert.equal(list.items.length, 1);
  assert.equal(
    (await request('/api/admin/cancel', { reference: success.reference }, true)).status,
    200
  );
  assert.equal(
    (await (await request(availabilityUrl)).json()).days[0].slots[0].status,
    'available'
  );
  console.log(
    'PASS: webserver, statische pagina, authenticatie, privébestanden, gelijktijdige boeking, overlap, annulering.'
  );
}

testServer()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    server.kill();
    server.once('exit', () => fs.rmSync(tempFolder, { recursive: true, force: true }));
  });
