/* Gedeelde regels voor browser én server (Nederlandse lokale tijd). */
(function (root, factory) {
  const rules = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
  else root.SeefiRules = rules;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DAYS = 30, DURATION = 120, FIRST = 17 * 60, CLOSE = 22 * 60, STEP = 30, MAX_GROUP = 8;
  // Is er een eigen reserveringsserver (npm start, zie RESERVEREN.md)? Zet dan op true.
  // Op GitHub Pages bestaat die server niet: dan gaat een reservering als e-mailaanvraag.
  const LIVE_SERVER = false;
  // Extra sluitingsdagen (jaar-maand-dag). DIT IS DE ENIGE PLEK: de melding "tijdelijk gesloten",
  // de reserveringskalender en de server lezen allemaal deze lijst.
  const CLOSED_DATES = ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'];
  const iso = d => d.toISOString().slice(0, 10);
  const parse = s => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const d = new Date(s + 'T12:00:00Z');
    return Number.isFinite(d.getTime()) && iso(d) === s ? d : null;
  };
  const add = (s, n) => { const d = parse(s); if (!d) return null; d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const pad = n => String(n).padStart(2, '0');
  const time = n => pad(Math.floor(n / 60)) + ':' + pad(n % 60);
  const minutes = t => /^\d{2}:\d{2}$/.test(t || '') ? Number(t.slice(0,2))*60+Number(t.slice(3)) : NaN;
  const now = (instant = new Date()) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(instant).map(x=>[x.type,x.value]));
    return {date: p.year+'-'+p.month+'-'+p.day, minute: Number(p.hour)*60+Number(p.minute)};
  };
  const dayLabel = (s, opt = {weekday:'long', day:'numeric', month:'long', year:'numeric'}) =>
    new Intl.DateTimeFormat('nl-NL', {...opt,timeZone:'UTC'}).format(parse(s));
  const slots = Array.from({length: (CLOSE-DURATION-FIRST)/STEP+1}, (_,i)=>time(FIRST+i*STEP));
  function dateStatus(s, n=now(), closedDates=[]) {
    const d=parse(s);
    if (!d || s>add(n.date,DAYS)) return 'far';
    if (s<n.date) return 'past';
    if ([1,2].includes(d.getUTCDay()) || closedDates.includes(s)) return 'closed';
    return 'open';
  }
  function slotStatus(s,t,n=now(),closedDates=[]) {
    const status=dateStatus(s,n,closedDates);
    if (status!=='open') return status;
    if (!slots.includes(t)) return 'invalid';
    if (s===n.date && minutes(t)<=n.minute) return 'past';
    return 'open';
  }
  const validGroup = n => Number.isInteger(n) && n>=1 && n<=MAX_GROUP;
  const overlaps = (a,b) => minutes(a)<minutes(b)+DURATION && minutes(b)<minutes(a)+DURATION;
  return {LIVE_SERVER,CLOSED_DATES,DAYS,DURATION,FIRST,CLOSE,STEP,MAX_GROUP,parse,add,now,time,minutes,dayLabel,slots,dateStatus,slotStatus,validGroup,overlaps};
});
