'use strict';

// De website en de server gebruiken dezelfde tijden en reserveringsregels.
function createReservationRules() {
  const DAYS = 30; // Hoeveel dagen vooruit mag je reserveren?
  const DURATION = 120; // Een tafel blijft twee uur bezet.
  const FIRST = 17 * 60; // 17.00 uur in minuten na middernacht
  const CLOSE = 22 * 60; // 22.00 uur
  const STEP = 30; // Elk halfuur kan er een groep aankomen.
  const MAX_GROUP = 8;

  // Zet dit alleen aan als de reserveringsserver draait. Zie RESERVEREN.md.
  const LIVE_SERVER = false;

  // Voeg hier extra sluitingsdagen toe in de volgorde jaar-maand-dag.
  const CLOSED_DATES = [
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
    '2027-01-04',
    '2027-01-05'
  ];

  // Datums

  function isoDate(date) {
    return date.toISOString().slice(0, 10);
  }

  function parse(dateText) {
    if (typeof dateText !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
      return null;
    }

    // JavaScript kan 31 februari automatisch opschuiven naar maart.
    // Controleer daarom of we precies dezelfde datum terugkrijgen.
    const date = new Date(dateText + 'T12:00:00Z');
    if (!Number.isFinite(date.getTime()) || isoDate(date) !== dateText) {
      return null;
    }

    return date;
  }

  function add(dateText, numberOfDays) {
    const date = parse(dateText);
    if (!date) {
      return null;
    }

    date.setUTCDate(date.getUTCDate() + numberOfDays);
    return isoDate(date);
  }

  function dayLabel(
    dateText,
    options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
  ) {
    const format = new Intl.DateTimeFormat('nl-NL', { ...options, timeZone: 'UTC' });
    return format.format(parse(dateText));
  }

  // Tijden

  function time(totalMinutes) {
    const hours = Math.floor(totalMinutes / 60);
    const remainingMinutes = totalMinutes % 60;
    return String(hours).padStart(2, '0') + ':' + String(remainingMinutes).padStart(2, '0');
  }

  function minutes(timeText) {
    if (!/^\d{2}:\d{2}$/.test(timeText)) {
      return NaN;
    }

    const hours = Number(timeText.slice(0, 2));
    const remainingMinutes = Number(timeText.slice(3));
    return hours * 60 + remainingMinutes;
  }

  // Gebruik de tijd in Nederland, ook als de bezoeker in het buitenland is.
  function now(instant = new Date()) {
    const format = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Amsterdam',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    });

    const parts = {};
    for (const part of format.formatToParts(instant)) {
      parts[part.type] = part.value;
    }

    return {
      date: parts.year + '-' + parts.month + '-' + parts.day,
      minute: Number(parts.hour) * 60 + Number(parts.minute)
    };
  }

  // Aankomsttijden lopen van 17.00 tot en met 20.00 uur.
  const slots = [];
  const lastArrival = CLOSE - DURATION;

  for (let start = FIRST; start <= lastArrival; start += STEP) {
    slots.push(time(start));
  }

  // Beschikbaarheid

  function isOpenDay(weekday) {
    // 0 is zondag, 1 is maandag en 2 is dinsdag.
    return weekday !== 1 && weekday !== 2;
  }

  function dateStatus(dateText, current = now(), closedDates = []) {
    const date = parse(dateText);

    if (!date || dateText > add(current.date, DAYS)) {
      return 'far';
    }
    if (dateText < current.date) {
      return 'past';
    }
    if (!isOpenDay(date.getUTCDay()) || closedDates.includes(dateText)) {
      return 'closed';
    }
    return 'open';
  }

  function slotStatus(dateText, arrival, current = now(), closedDates = []) {
    const status = dateStatus(dateText, current, closedDates);

    if (status !== 'open') {
      return status;
    }
    if (!slots.includes(arrival)) {
      return 'invalid';
    }
    if (dateText === current.date && minutes(arrival) <= current.minute) {
      return 'past';
    }
    return 'open';
  }

  function validGroup(people) {
    return Number.isInteger(people) && people >= 1 && people <= MAX_GROUP;
  }

  function overlaps(firstTime, secondTime) {
    const firstStart = minutes(firstTime);
    const secondStart = minutes(secondTime);
    return firstStart < secondStart + DURATION && secondStart < firstStart + DURATION;
  }

  // Het formulier en de beheerpagina geven elke aanvraag een eigen nummer.
  function createRequestId() {
    if (crypto.randomUUID) {
      return crypto.randomUUID();
    }

    // Ook beschikbaar als de browser randomUUID niet ondersteunt.
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    let id = '';
    for (const byte of bytes) {
      id += byte.toString(16).padStart(2, '0');
    }
    return id;
  }

  return {
    LIVE_SERVER,
    CLOSED_DATES,
    DAYS,
    DURATION,
    FIRST,
    CLOSE,
    STEP,
    MAX_GROUP,
    parse,
    add,
    now,
    time,
    minutes,
    dayLabel,
    slots,
    isOpenDay,
    dateStatus,
    slotStatus,
    validGroup,
    overlaps,
    createRequestId
  };
}

// Node.js leest de regels met require(). In de browser staan ze in window.SeefiRules.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = createReservationRules();
} else {
  window.SeefiRules = createReservationRules();
}
