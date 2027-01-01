'use strict';

// Dit bestand regelt de onderdelen die op meerdere pagina's terugkomen.
// De scrollanimaties staan in home.js en het formulier staat in reservation.js.

// 1. De achtergrond van de menubalk tijdens het scrollen

function startHeader() {
  const header = document.querySelector('.header');
  if (!header) {
    return;
  }

  function werkHeaderBij() {
    // window.scrollY = hoeveel pixels de pagina naar beneden is gescrold
    if (window.scrollY > 40) {
      header.classList.add('header--gescrold');
    } else {
      header.classList.remove('header--gescrold');
    }
  }

  window.addEventListener('scroll', werkHeaderBij, { passive: true });
  werkHeaderBij();
}

// 2. Het mobiele menu
// De CSS leest aria-expanded om het menu te tonen of te verbergen.

function startMenu() {
  const knop = document.querySelector('.nav__knop');
  const knopTekst = document.querySelector('.nav__knop-tekst');
  const lijst = document.querySelector('.nav__lijst');
  const paginaInhoud = document.querySelector('main');
  const paginaVoet = document.querySelector('footer');
  if (!knop || !lijst) {
    return;
  }

  // Vanaf 960px is er geen mobiel menu meer
  const breedScherm = window.matchMedia('(min-width: 60em)');

  function menuIsOpen() {
    return knop.getAttribute('aria-expanded') === 'true';
  }

  function openMenu() {
    knop.setAttribute('aria-expanded', 'true');
    knopTekst.textContent = 'Sluit';
    document.body.classList.add('menu-open');
    // inert: de rest van de pagina is even niet te bedienen,
    // zodat je met de Tab-toets in het menu blijft
    paginaInhoud.inert = true;
    paginaVoet.inert = true;
    lijst.querySelector('a').focus(); // zet de focus op de eerste link
  }

  function sluitMenu() {
    knop.setAttribute('aria-expanded', 'false');
    knopTekst.textContent = 'Menu';
    document.body.classList.remove('menu-open');
    paginaInhoud.inert = false;
    paginaVoet.inert = false;
  }

  knop.addEventListener('click', function () {
    if (menuIsOpen()) {
      sluitMenu();
    } else {
      openMenu();
    }
  });

  // Klik je op een link in het menu? Dan gaat het menu dicht.
  lijst.querySelectorAll('a').forEach(function (link) {
    link.addEventListener('click', sluitMenu);
  });

  // De Escape-toets sluit het menu en zet de focus terug op de knop
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && menuIsOpen()) {
      sluitMenu();
      knop.focus();
    }
  });

  // Wordt het scherm breder (bijvoorbeeld een tablet die je draait)? Dan gaat het menu dicht.
  breedScherm.addEventListener('change', function () {
    if (breedScherm.matches) {
      sluitMenu();
    }
  });
}

// 3. Openingstijden op tijden.html
// reservation-rules.js bevat de openingstijden en de extra sluitingsdagen.
const regels = window.SeefiRules;
const dagnamen = [
  'zondag',
  'maandag',
  'dinsdag',
  'woensdag',
  'donderdag',
  'vrijdag',
  'zaterdag'
];

function berekenWeerOpen(vandaag) {
  // Sla gesloten dagen over tot we de eerste open dag vinden.
  let datum = regels.add(vandaag, 1);
  while (
    regels.CLOSED_DATES.includes(datum) ||
    !regels.isOpenDay(regels.parse(datum).getUTCDay())
  ) {
    datum = regels.add(datum, 1);
  }
  return datum;
}

function openingstekst(nu, weekdag, isNuOpen) {
  const begintijd = regels.time(regels.FIRST);
  const eindtijd = regels.time(regels.CLOSE);

  if (regels.CLOSED_DATES.includes(nu.date)) {
    const heropening = berekenWeerOpen(nu.date);
    const dag = regels.dayLabel(heropening, { weekday: 'long', day: 'numeric', month: 'long' });
    return 'Tijdelijk gesloten · ' + dag + ' weer open vanaf ' + begintijd;
  }

  if (isNuOpen) {
    return 'Nu open · tot ' + eindtijd;
  }

  if (regels.isOpenDay(weekdag) && nu.minute < regels.FIRST) {
    return 'Nu gesloten · vandaag open vanaf ' + begintijd;
  }

  // Na zaterdag (6) beginnen we met zondag (0) dankzij de restdeling door 7.
  for (let dagenVerder = 1; dagenVerder <= 7; dagenVerder++) {
    const volgendeDag = (weekdag + dagenVerder) % 7;
    if (regels.isOpenDay(volgendeDag)) {
      const wanneer = dagenVerder === 1 ? 'morgen' : dagnamen[volgendeDag];
      return 'Nu gesloten · ' + wanneer + ' weer open vanaf ' + begintijd;
    }
  }
}

function startOpenStatus() {
  const statussen = document.querySelectorAll('.status[data-status]');
  if (statussen.length === 0) {
    return;
  }

  function werkStatusBij() {
    const nu = regels.now();
    const weekdag = regels.parse(nu.date).getUTCDay();
    const openDag = regels.dateStatus(nu.date, nu, regels.CLOSED_DATES) === 'open';
    const isNuOpen = openDag && nu.minute >= regels.FIRST && nu.minute < regels.CLOSE;
    const tekst = openingstekst(nu, weekdag, isNuOpen);

    for (const status of statussen) {
      status.querySelector('.status__tekst').textContent = tekst;
      status.classList.toggle('status--open', isNuOpen);
      status.classList.toggle('status--dicht', !isNuOpen);
    }

    // Markeer de rij van vandaag in de tabel.
    for (const rij of document.querySelectorAll('.tijden__tabel tr')) {
      rij.classList.toggle('is-vandaag', Number(rij.dataset.dag) === weekdag);
    }
  }

  werkStatusBij();
  setInterval(werkStatusBij, 60 * 1000);
}

// 4. Jaartal in de voettekst en tijdelijke mededelingen

function startJaartal() {
  const jaar = regels.now().date.slice(0, 4);
  for (const plek of document.querySelectorAll('[data-jaar]')) {
    plek.textContent = jaar;
  }
}

function startPromotie() {
  const vandaag = regels.now().date;
  for (const element of document.querySelectorAll('[data-promo-end]')) {
    // De actie blijft ook op de einddatum zichtbaar.
    element.hidden = vandaag > element.dataset.promoEnd;
  }
}

// 5. Geef een klik of reservering binnen deze pagina door, zonder persoonsgegevens.

function meetConversie(actie) {
  const toegestaan = [
    'reservation_click',
    'phone_click',
    'menu_click',
    'directions_click',
    'reservation_request_prepared',
    'reservation_confirmed'
  ];
  if (!toegestaan.includes(actie)) {
    return;
  }
  const pagina = location.pathname.split('/').pop() || 'index.html';
  const event = { event: 'seefi_' + actie, page: pagina };
  window.dispatchEvent(new CustomEvent('seefi:conversion', { detail: event }));
}

function startConversie() {
  document.addEventListener('click', function (event) {
    const link = event.target.closest('[data-conversion]');
    if (link) {
      meetConversie(link.dataset.conversion);
    }
  });
}

// De HTML is ingelezen. Start nu de onderdelen van de pagina.
startHeader();
startMenu();
startOpenStatus();
startJaartal();
startPromotie();
startConversie();
