'use strict';

// De server bewaart reserveringen in een lokale SQLite-database.
const { DatabaseSync } = require('node:sqlite');
const { randomBytes } = require('node:crypto');
const rules = require('../js/reservation-rules.js');

class BookingError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function createBooking(dbPath, config, clock = rules.now) {
  // 1. Maak voor elke tafel een nummer. Begin met de kleinste tafels.
  function validTableCount(count) {
    return Number.isInteger(count) && count >= 0 && count <= 250;
  }

  const tableTypes = [
    { size: 4, count: config.fourPersonTables },
    { size: 6, count: config.sixPersonTables },
    { size: 8, count: config.eightPersonTables }
  ];
  const validCounts = tableTypes.every((type) => validTableCount(type.count));
  const configured = validCounts && tableTypes.some((type) => type.count > 0);
  if (
    !Array.isArray(config.closedDates) ||
    config.closedDates.some((date) => !rules.parse(date))
  ) {
    throw new Error('Controleer closedDates in server/config.json.');
  }

  const tables = [];
  if (configured) {
    for (const type of tableTypes) {
      for (let number = 1; number <= type.count; number++) {
        const id = type.size + '-' + number;
        tables.push({ id, size: type.size });
      }
    }
  }

  // 2. Open de database en maak de tabel aan bij de eerste start.
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS reservations (
      reference TEXT PRIMARY KEY,
      request_id TEXT UNIQUE NOT NULL,
      date TEXT NOT NULL,
      time TEXT NOT NULL,
      people INTEGER NOT NULL,
      table_id TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      note TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('confirmed', 'cancelled')),
      source TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS reservations_day ON reservations(date, status);
  `);

  const daily = db.prepare(`
    SELECT table_id, time FROM reservations
    WHERE date = ? AND status = 'confirmed'
  `);

  // 3. Zoek de eerste tafel die groot genoeg is en nog vrij is.
  function findTable(bookings, time, people) {
    for (const table of tables) {
      if (table.size < people) {
        continue;
      }

      const occupied = bookings.some(
        (booking) => booking.table_id === table.id && rules.overlaps(booking.time, time)
      );
      if (!occupied) {
        return table;
      }
    }
  }

  function arrivalStatus(date, time, current, bookings, people) {
    const status = rules.slotStatus(date, time, current, config.closedDates);
    if (status !== 'open') {
      return status;
    }
    if (!configured) {
      return 'request';
    }
    if (findTable(bookings, time, people)) {
      return 'available';
    }
    return 'full';
  }

  // Een dag is beschikbaar zodra één aankomsttijd beschikbaar is.
  function dayStatus(status, slots) {
    if (status !== 'open') {
      return status;
    }
    if (slots.some((slot) => slot.status === 'available')) {
      return 'available';
    }
    if (slots.some((slot) => slot.status === 'request')) {
      return 'request';
    }
    if (slots.some((slot) => slot.status === 'full')) {
      return 'full';
    }
    return 'past';
  }

  function availability(start, people) {
    if (!rules.validGroup(people)) {
      throw new BookingError(400, 'Kies 1 tot en met 8 personen.');
    }
    const current = clock();
    if (
      !rules.parse(start) ||
      start < current.date ||
      start > rules.add(current.date, rules.DAYS)
    ) {
      throw new BookingError(400, 'Kies een datum binnen de komende 30 dagen.');
    }

    const days = [];
    for (let offset = 0; offset < 7; offset++) {
      const date = rules.add(start, offset);
      const status = rules.dateStatus(date, current, config.closedDates);
      const bookings = status === 'open' && configured ? daily.all(date) : [];
      const slots = [];

      for (const time of rules.slots) {
        const slotStatus = arrivalStatus(date, time, current, bookings, people);
        slots.push({ time, status: slotStatus });
      }

      days.push({ date, status: dayStatus(status, slots), slots });
    }
    return { configured, today: current.date, days };
  }

  // 4. Controleer de invoer ook op de server.
  function normalise(data, source) {
    if (!data || typeof data !== 'object') {
      throw new BookingError(400, 'Ongeldige aanvraag.');
    }
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    const phone = typeof data.phone === 'string' ? data.phone.trim() : '';
    const note = typeof data.note === 'string' ? data.note.trim() : '';
    if (typeof data.requestId !== 'string' || !/^[a-f0-9-]{32,36}$/i.test(data.requestId)) {
      throw new BookingError(400, 'Ongeldige aanvraag. Vernieuw de pagina.');
    }
    const missingPhone = !phone && source === 'online';
    const invalidPhone =
      phone && (!/^[+\d\s().-]+$/.test(phone) || phone.replace(/\D/g, '').length < 6);
    const tooLong = name.length > 100 || phone.length > 30 || note.length > 400;

    if (!name || tooLong || missingPhone || invalidPhone) {
      throw new BookingError(400, 'Controleer je naam, telefoonnummer en opmerking.');
    }
    if (
      !rules.validGroup(data.people) ||
      !rules.parse(data.date) ||
      !rules.slots.includes(data.time)
    ) {
      throw new BookingError(400, 'Controleer het aantal personen, datum en tijd.');
    }
    return {
      requestId: data.requestId,
      name,
      phone,
      note,
      people: data.people,
      date: data.date,
      time: data.time
    };
  }

  // 5. Boek de tafel en geef de gast een reserveringsnummer.
  function reserve(raw, source = 'online') {
    if (!configured) {
      throw new BookingError(503, 'Online reserveren is nog niet geactiveerd. Bel ons.');
    }
    const reservation = normalise(raw, source);

    // Controleer en bewaar de boeking in één transactie. Zo krijgen twee
    // gelijktijdige aanvragen nooit dezelfde tafel voor hetzelfde tijdstip.
    db.exec('BEGIN IMMEDIATE');
    try {
      const existing = db
        .prepare('SELECT * FROM reservations WHERE request_id=?')
        .get(reservation.requestId);

      // Bij een herhaalde aanvraag hoort hetzelfde reserveringsnummer.
      if (existing) {
        if (
          existing.status !== 'confirmed' ||
          ['date', 'time', 'people', 'name', 'phone', 'note'].some(
            (field) => existing[field] !== reservation[field]
          )
        ) {
          throw new BookingError(
            409,
            'Deze aanvraag is al verwerkt of gewijzigd. Bel ons om dit te controleren.'
          );
        }
        db.exec('COMMIT');
        return { reference: existing.reference };
      }

      if (
        rules.slotStatus(reservation.date, reservation.time, clock(), config.closedDates) !==
        'open'
      ) {
        throw new BookingError(
          409,
          'Dit moment is niet meer te reserveren. Kies een andere datum of tijd.'
        );
      }
      const table = findTable(
        daily.all(reservation.date),
        reservation.time,
        reservation.people
      );
      if (!table) {
        throw new BookingError(
          409,
          'Dit tijdstip is net volgeboekt voor jouw groep. Kies een andere tijd.'
        );
      }

      const reference = 'SF-' + randomBytes(8).toString('hex').toUpperCase();
      const insert = db.prepare(`
        INSERT INTO reservations (
          reference, request_id, date, time, people, table_id, name, phone, note, status, source
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)
      `);
      insert.run(
        reference,
        reservation.requestId,
        reservation.date,
        reservation.time,
        reservation.people,
        table.id,
        reservation.name,
        reservation.phone,
        reservation.note,
        source
      );
      db.exec('COMMIT');
      return { reference };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  // 6. Reserveringen bekijken en annuleren in het beheer.
  function list(start) {
    if (!rules.parse(start)) {
      throw new BookingError(400, 'Ongeldige datum.');
    }
    const query = db.prepare(`
      SELECT reference, date, time, people, table_id, name, phone, note, status, source
      FROM reservations
      WHERE date >= ? AND date <= ?
      ORDER BY date, time, table_id
    `);
    return query.all(start, rules.add(start, 30));
  }

  function cancel(reference) {
    const changes = db
      .prepare(
        "UPDATE reservations SET status='cancelled' WHERE reference=? AND status='confirmed'"
      )
      .run(reference).changes;
    if (!changes) {
      throw new BookingError(404, 'Reservering niet gevonden of al geannuleerd.');
    }
  }

  return { configured, tables, availability, reserve, list, cancel, close: () => db.close() };
}
module.exports = { createBooking, BookingError };
