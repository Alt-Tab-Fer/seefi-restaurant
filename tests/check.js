'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const rules = require('../js/reservation-rules');
const { createBooking } = require('../server/booking');

// 1. Gebruik een vaste datum om alle grensgevallen te kunnen herhalen.
const currentTime = { date: '2026-12-29', minute: 16 * 60 };
const today = () => currentTime;

assert.equal(rules.isOpenDay(1), false);
assert.equal(rules.isOpenDay(2), false);
assert.equal(rules.isOpenDay(3), true);
assert.equal(rules.time(rules.FIRST), '17:00');
assert.equal(rules.time(rules.CLOSE), '22:00');
assert.equal(rules.slots.at(-1), '20:00');
assert.equal(rules.dateStatus('2027-01-03', currentTime, ['2027-01-03']), 'closed');
assert.equal(rules.now(new Date('2027-01-01T23:30:00Z')).date, '2027-01-02');
assert.equal(rules.dateStatus('20207-01-02', currentTime), 'far');
assert.equal(rules.dateStatus('2027-02-29', currentTime), 'far');
assert.equal(rules.dateStatus('2026-12-28', currentTime), 'past');
assert.equal(rules.dateStatus('2026-12-29', currentTime), 'closed');
assert.equal(rules.dateStatus('2027-01-29', currentTime), 'far');
assert.equal(rules.dateStatus('2027-01-28', currentTime), 'open');
assert.equal(rules.slotStatus('2027-01-02', '20:30', currentTime), 'invalid');
assert.equal(
  rules.slotStatus('2027-01-02', '17:00', { date: '2027-01-02', minute: 1020 }),
  'past'
);

// 2. Test met drie tafels in een tijdelijke database.
const config = {
  fourPersonTables: 1,
  sixPersonTables: 1,
  eightPersonTables: 1,
  closedDates: ['2027-01-03']
};
const bookingSystem = createBooking(':memory:', config, today);
const makeRequest = (people, time = '17:00', date = '2026-12-30') => ({
  requestId: randomUUID(),
  people,
  time,
  date,
  name: 'Testgast',
  phone: '0612345678',
  note: ''
});

function status(people, time, date = '2026-12-30') {
  const week = bookingSystem.availability(date, people);
  const day = week.days[0];
  const arrival = day.slots.find((slot) => slot.time === time);
  return arrival.status;
}

assert.equal(status(8, '17:00'), 'available');

// 3. Dezelfde aanvraag mag maar één tafel bezetten.
const request = makeRequest(8);
const first = bookingSystem.reserve(request);
assert.equal(bookingSystem.reserve(request).reference, first.reference);
assert.throws(() => bookingSystem.reserve({ ...request, name: 'Andere naam' }), /verwerkt/);

// 4. Controleer het tijdsverschil van twee uur en de grootte van de tafels.
assert.equal(status(8, '18:30'), 'full');
assert.equal(status(8, '19:00'), 'available');
assert.equal(status(6, '18:30'), 'available');
assert.throws(() => bookingSystem.reserve(makeRequest(8, '18:00')), /volgeboekt/);
const secondBooking = bookingSystem.reserve(makeRequest(6));
bookingSystem.reserve(makeRequest(4));
assert.equal(status(1, '17:30'), 'full');
assert.equal(status(1, '19:00'), 'available');
bookingSystem.cancel(secondBooking.reference);
assert.equal(status(6, '18:30'), 'available');
assert.equal(bookingSystem.list(currentTime.date).length, 3);
assert.equal(
  bookingSystem
    .list(currentTime.date)
    .find((booking) => booking.reference === secondBooking.reference).status,
  'cancelled'
);
assert.throws(() => bookingSystem.reserve(makeRequest(4, '17:00', '2027-01-03')), /niet meer/);
assert.throws(() => bookingSystem.reserve(makeRequest(9)), /Controleer/);
bookingSystem.close();

// 5. Zonder ingestelde capaciteit kan een gast alleen een aanvraag doen.
const unconfigured = createBooking(':memory:', { ...config, fourPersonTables: null }, today);
assert.equal(unconfigured.availability('2026-12-30', 2).configured, false);
assert.equal(unconfigured.availability('2026-12-30', 2).days[0].slots[0].status, 'request');
assert.throws(() => unconfigured.reserve(makeRequest(2)), /niet geactiveerd/);
unconfigured.close();

const main = fs.readFileSync(path.join(__dirname, '../js/main.js'), 'utf8');
assert.ok(main.includes("'reservation_confirmed'"));
console.log(
  'PASS: datumgrenzen, NL-tijd, sluitingsdagen, 2 uur overlap, tafelgroottes, dubbelboeken, herhaalde aanvraag, annulering, onbekende capaciteit.'
);
