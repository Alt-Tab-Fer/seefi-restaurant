/* ============================================================
   SEEFI RESTAURANT – main.js

   Dit bestand maakt de pagina interactief. Elk onderdeel is een
   eigen functie. Helemaal onderaan worden ze één voor één gestart.

     1. startHeader      header krijgt een achtergrond als je scrolt
     2. startMenu        mobiel menu openen en sluiten
     3. startOpenStatus  "nu open" of "nu gesloten", in Nederlandse tijd
     4. startFotos       plaatshouders tonen voor foto's die nog ontbreken
     5. startGalerij     een foto groot bekijken
     6. reserveren gebeurt in reservation.js
     7. startAnimaties   blokken rustig laten verschijnen bij het scrollen
     8. startJaartal     het jaartal in de footer

   Het script wordt geladen met "defer" (zie de <head> van index.html).
   Daardoor is alle HTML al ingelezen als deze code start.
   ============================================================ */


/* ------------------------------------------------------------
   GEGEVENS VAN HET RESTAURANT
   Veranderen de openingstijden? Pas ze dan hier aan,
   en ook in de teksten van index.html.
   ------------------------------------------------------------ */
const RESTAURANT = {
  email: 'seefi_restaurant@hotmail.nl',
  // Dagen dat we open zijn. JavaScript telt de dagen zo:
  // 0 = zondag, 1 = maandag, 2 = dinsdag, 3 = woensdag, 4 = donderdag, 5 = vrijdag, 6 = zaterdag
  openDagen: [3, 4, 5, 6, 0],
  // Tijden in minuten na middernacht. 17 * 60 = 1020 minuten = 17:00 uur
  openVanaf: 17 * 60,
  openTot: 22 * 60,
  // Tijdelijke sluiting: wordt berekend uit CLOSED_DATES in js/reservation-rules.js.
  // Pas sluitingsdagen dus alleen daar aan.
  weerOpenOp: ''
};

// Is vandaag een extra sluitingsdag? Geeft dan de eerste dag terug dat we weer open zijn, anders ''.
function berekenWeerOpen(vandaag) {
  const R = window.SeefiRules;
  if (!R || !R.CLOSED_DATES.includes(vandaag)) return '';
  let datum = vandaag;
  for (let i = 0; i < 400; i++) {
    datum = R.add(datum, 1);
    const weekdag = R.parse(datum).getUTCDay();
    if (!R.CLOSED_DATES.includes(datum) && isOpenDag(weekdag)) return datum;
  }
  return '';
}

const DAGNAMEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const MAANDNAMEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

// Heeft de bezoeker in de instellingen gekozen voor "minder beweging"? (true of false)
const minderBeweging = window.matchMedia('(prefers-reduced-motion: reduce)').matches;


/* ------------------------------------------------------------
   HULPFUNCTIES
   Kleine functies die we op meerdere plekken gebruiken.
   ------------------------------------------------------------ */

// Maakt van een getal altijd twee cijfers: 7 wordt "07"
function tweeCijfers(getal) {
  return String(getal).padStart(2, '0');
}

// Maakt van een aantal minuten een tijd: 1020 wordt "17:00"
function alsTijd(minuten) {
  return tweeCijfers(Math.floor(minuten / 60)) + ':' + tweeCijfers(minuten % 60);
}

// Is het restaurant open op deze dag van de week? Geeft true of false terug.
function isOpenDag(weekdag) {
  return RESTAURANT.openDagen.includes(weekdag);
}

// Geeft de datum en tijd zoals die NU in Nederland is,
// ook als de bezoeker in een andere tijdzone zit.
function nederlandseTijd() {
  const opmaak = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Amsterdam',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23' // uren van 0 tot en met 23
  });

  // formatToParts geeft een lijst met losse stukjes,
  // bijvoorbeeld { type: 'hour', value: '18' }. Die zetten we in een object.
  const stukjes = {};
  opmaak.formatToParts(new Date()).forEach(function (stukje) {
    stukjes[stukje.type] = Number(stukje.value);
  });

  // getDay() geeft de dag van de week: 0 = zondag, 1 = maandag, enzovoort
  const weekdag = new Date(stukjes.year, stukjes.month - 1, stukjes.day).getDay();

  return {
    jaar: stukjes.year,
    maand: stukjes.month,
    dag: stukjes.day,
    weekdag: weekdag,
    minuten: stukjes.hour * 60 + stukjes.minute
  };
}

// Opent het e-mailprogramma van de bezoeker met het klaargezette bericht
function openEmail(mailLink) {
  window.location.href = mailLink;
}


/* ------------------------------------------------------------
   1. HEADER
   Zodra je een stukje naar beneden scrolt, krijgt de header een
   donkere achtergrond (de class "header--gescrold" in style.css).
   ------------------------------------------------------------ */
function startHeader() {
  const header = document.querySelector('.header');
  if (!header) return; // geen header gevonden? Dan stoppen we hier.

  function werkHeaderBij() {
    // window.scrollY = hoeveel pixels de pagina naar beneden is gescrold
    if (window.scrollY > 40) {
      header.classList.add('header--gescrold');
    } else {
      header.classList.remove('header--gescrold');
    }
  }

  // passive: true vertelt de browser dat we het scrollen niet tegenhouden (dat is sneller)
  window.addEventListener('scroll', werkHeaderBij, { passive: true });
  werkHeaderBij(); // één keer direct, voor als de pagina halverwege opent
}


/* ------------------------------------------------------------
   2. MOBIEL MENU
   De knop zet aria-expanded op "true" (open) of "false" (dicht).
   style.css kijkt naar dat attribuut om het menu te tonen.
   ------------------------------------------------------------ */
function startMenu() {
  const knop = document.querySelector('.nav__knop');
  const knopTekst = document.querySelector('.nav__knop-tekst');
  const lijst = document.querySelector('.nav__lijst');
  const paginaInhoud = document.querySelector('main');
  const paginaVoet = document.querySelector('footer');
  if (!knop || !lijst) return;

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


/* ------------------------------------------------------------
   3. NU OPEN OF GESLOTEN
   Rekent met de Nederlandse tijd en zet de tekst op elke plek
   met data-status in de HTML. Markeert ook vandaag in de tabel.
   ------------------------------------------------------------ */
function startOpenStatus() {
  const statussen = document.querySelectorAll('[data-status]');
  if (statussen.length === 0) return;

  function werkStatusBij() {
    const nu = nederlandseTijd();
    const vandaag = nu.jaar + '-' + tweeCijfers(nu.maand) + '-' + tweeCijfers(nu.dag);
    RESTAURANT.weerOpenOp = berekenWeerOpen(vandaag);
    const tijdelijkDicht = RESTAURANT.weerOpenOp !== '';
    const vandaagOpen = isOpenDag(nu.weekdag);
    let isNuOpen = false;
    let tekst = '';

    if (tijdelijkDicht) {
      const [jaar, maand, dag] = RESTAURANT.weerOpenOp.split('-').map(Number);
      const weekdag = new Date(jaar, maand - 1, dag).getDay();
      tekst = 'Tijdelijk gesloten · ' + DAGNAMEN[weekdag] + ' ' + dag + ' ' + MAANDNAMEN[maand - 1] + ' weer open vanaf ' + alsTijd(RESTAURANT.openVanaf);
    } else if (vandaagOpen && nu.minuten >= RESTAURANT.openVanaf && nu.minuten < RESTAURANT.openTot) {
      // Vandaag een open dag, en het is tussen 17:00 en 22:00
      isNuOpen = true;
      tekst = 'Nu open · tot ' + alsTijd(RESTAURANT.openTot);
    } else if (vandaagOpen && nu.minuten < RESTAURANT.openVanaf) {
      // Vandaag een open dag, maar het is nog geen 17:00
      tekst = 'Nu gesloten · vandaag open vanaf ' + alsTijd(RESTAURANT.openVanaf);
    } else {
      // Gesloten: zoek de eerstvolgende dag dat we open zijn
      for (let dagenVerder = 1; dagenVerder <= 7; dagenVerder++) {
        const weekdag = (nu.weekdag + dagenVerder) % 7; // % 7 zorgt dat na zaterdag (6) weer zondag (0) komt
        if (isOpenDag(weekdag)) {
          const wanneer = dagenVerder === 1 ? 'morgen' : DAGNAMEN[weekdag];
          tekst = 'Nu gesloten · ' + wanneer + ' weer open vanaf ' + alsTijd(RESTAURANT.openVanaf);
          break; // gevonden, dus stoppen met zoeken
        }
      }
    }

    statussen.forEach(function (status) {
      status.querySelector('.status__tekst').textContent = tekst;
      status.classList.toggle('status--open', isNuOpen);
      status.classList.toggle('status--dicht', !isNuOpen);
    });

    // Markeer vandaag in de tabel met openingstijden
    document.querySelectorAll('.tijden__tabel tr').forEach(function (rij) {
      rij.classList.toggle('is-vandaag', Number(rij.dataset.dag) === nu.weekdag);
    });
  }

  werkStatusBij();
  setInterval(werkStatusBij, 60 * 1000); // elke minuut opnieuw controleren
}


/* ------------------------------------------------------------
   4. FOTO-PLAATSHOUDERS
   Kan een foto niet geladen worden (omdat hij nog niet in de map
   fotos/ staat), dan krijgt de omlijsting de class "foto--leeg".
   Dan wordt de plaatshouder met uitleg zichtbaar.
   ------------------------------------------------------------ */
function startFotos() {
  document.querySelectorAll('.foto img').forEach(function (foto) {
    const omlijsting = foto.closest('.foto');

    function fotoOntbreekt() {
      omlijsting.classList.add('foto--leeg');
    }

    function fotoGeladen() {
      omlijsting.classList.remove('foto--leeg');
    }

    foto.addEventListener('error', fotoOntbreekt);
    foto.addEventListener('load', fotoGeladen);

    // Was het laden al mislukt voordat dit script startte?
    if (foto.complete && foto.naturalWidth === 0) {
      fotoOntbreekt();
    }
  });
}


/* ------------------------------------------------------------
   5. GALERIJ: FOTO GROOT BEKIJKEN
   Een klik op een foto opent het <dialog>-venster.
   Daarin kun je met knoppen, pijltjestoetsen of vegen naar de
   vorige of volgende foto. Escape sluit het venster.
   ------------------------------------------------------------ */
function startGalerij() {
  const knoppen = document.querySelectorAll('.galerij__knop');
  const venster = document.querySelector('.lightbox');
  if (knoppen.length === 0 || !venster) return;

  const fotoVak = venster.querySelector('.lightbox__foto');
  const onderschrift = venster.querySelector('.lightbox__tekst');
  const teller = venster.querySelector('.lightbox__teller');
  let huidigeFoto = 0;      // welke foto nu open is (de eerste is 0)
  let geopendVanaf = null;  // de knop waarmee het venster werd geopend
  let veegStartX = null;    // waar een veegbeweging begon

  function toonFoto(nummer) {
    // Na de laatste foto weer naar de eerste, en andersom
    const aantal = knoppen.length;
    huidigeFoto = (nummer + aantal) % aantal;

    const knop = knoppen[huidigeFoto];
    const kleineFoto = knop.querySelector('img');
    const ontbreekt = knop.querySelector('.foto').classList.contains('foto--leeg');
    const ditNummer = huidigeFoto; // onthouden welke foto we nu openen

    // Laat de plaatshouder groot zien (een kopie ervan), voor als er nog geen echte foto is
    function toonPlaatshouder() {
      fotoVak.innerHTML = '';
      fotoVak.appendChild(knop.querySelector('.foto__plek').cloneNode(true));
    }

    if (ontbreekt) {
      toonPlaatshouder();
    } else {
      fotoVak.innerHTML = ''; // eerst het vak leegmaken
      const groteFoto = document.createElement('img');
      groteFoto.alt = kleineFoto.alt;
      // Lukt het laden niet? Dan alsnog de plaatshouder, tenzij je al naar een andere foto bent gegaan
      groteFoto.addEventListener('error', function () {
        if (huidigeFoto === ditNummer) {
          toonPlaatshouder();
        }
      });
      groteFoto.src = kleineFoto.currentSrc || kleineFoto.src;
      fotoVak.appendChild(groteFoto);
    }

    onderschrift.textContent = kleineFoto.alt;
    teller.textContent = 'Foto ' + (huidigeFoto + 1) + ' van ' + aantal;
  }

  // Elke foto in de galerij krijgt een klik-functie
  knoppen.forEach(function (knop, nummer) {
    knop.addEventListener('click', function () {
      geopendVanaf = knop;
      toonFoto(nummer);
      document.body.classList.add('lightbox-open');
      venster.showModal(); // showModal: de pagina erachter is even niet te bedienen
    });
  });

  venster.querySelector('.lightbox__vorige').addEventListener('click', function () {
    toonFoto(huidigeFoto - 1);
  });

  venster.querySelector('.lightbox__volgende').addEventListener('click', function () {
    toonFoto(huidigeFoto + 1);
  });

  venster.querySelector('.lightbox__sluit').addEventListener('click', function () {
    venster.close();
  });

  // Pijltjestoetsen links en rechts
  venster.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowLeft') {
      toonFoto(huidigeFoto - 1);
    }
    if (event.key === 'ArrowRight') {
      toonFoto(huidigeFoto + 1);
    }
  });

  // Klik je naast de foto (op de donkere achtergrond)? Dan gaat het venster dicht.
  venster.addEventListener('click', function (event) {
    if (event.target === venster || event.target === fotoVak) {
      venster.close();
    }
  });

  // Vegen op een telefoon: onthoud waar je vinger begon, en kijk waar hij eindigt
  venster.addEventListener('touchstart', function (event) {
    veegStartX = event.touches[0].clientX;
  }, { passive: true });

  venster.addEventListener('touchend', function (event) {
    if (veegStartX === null) return;
    const verschil = event.changedTouches[0].clientX - veegStartX;
    if (Math.abs(verschil) > 50) { // pas vanaf 50 pixels telt het als vegen
      toonFoto(verschil > 0 ? huidigeFoto - 1 : huidigeFoto + 1);
    }
    veegStartX = null;
  });

  // Na het sluiten (ook met Escape): pagina weer scrollbaar en focus terug op de foto
  venster.addEventListener('close', function () {
    document.body.classList.remove('lightbox-open');
    if (geopendVanaf) {
      geopendVanaf.focus();
    }
  });
}


/* ------------------------------------------------------------
   7. RUSTIGE ANIMATIES BIJ HET SCROLLEN
   Blokken met de class "verschijn" die nog onder het scherm staan,
   krijgen eerst de class "wacht" (onzichtbaar, zie style.css).
   Een IntersectionObserver ("kijker") let op wanneer zo'n blok in
   beeld komt en haalt "wacht" dan weg, zodat het zacht verschijnt.
   Wie "minder beweging" heeft ingesteld, ziet alles meteen.
   ------------------------------------------------------------ */
function startAnimaties() {
  if (minderBeweging || !('IntersectionObserver' in window)) return;

  const kijker = new IntersectionObserver(function (blokken) {
    blokken.forEach(function (blok) {
      if (blok.isIntersecting) {
        blok.target.classList.remove('wacht');
        kijker.unobserve(blok.target); // klaar met dit blok, niet meer op letten
      }
    });
  }, { rootMargin: '0px 0px -8% 0px' }); // pas als het blok een klein stukje in beeld is

  document.querySelectorAll('.verschijn').forEach(function (blok) {
    // Alleen blokken die nog onder het scherm staan verstoppen we eerst.
    // Wat al in beeld is, blijft gewoon zichtbaar.
    if (blok.getBoundingClientRect().top > window.innerHeight) {
      blok.classList.add('wacht');
      kijker.observe(blok);
    }
  });
}


/* ------------------------------------------------------------
   8. JAARTAL IN DE FOOTER
   ------------------------------------------------------------ */
function startJaartal() {
  document.querySelectorAll('[data-jaar]').forEach(function (plek) {
    plek.textContent = nederlandseTijd().jaar;
  });
}


/* ------------------------------------------------------------
   ALLES STARTEN
   Hier worden alle onderdelen hierboven één voor één aangezet.
   Wil je iets tijdelijk uitzetten? Zet er dan // voor.
   ------------------------------------------------------------ */
startHeader();
startMenu();
startOpenStatus();
startFotos();
startGalerij();
startJaartal();
startPromotie();
startActieAgenda();
startConversie();

/* ============================================================
   9. TIJDELIJKE BUFFETPRIJS
   De aangekondigde prijs blijft zichtbaar tot en met de einddatum.
   Daarna alleen de reguliere prijs. Rekent met Nederlandse tijd.
   ============================================================ */
function startPromotie() {
  const nu = nederlandseTijd();
  const vandaag = nu.jaar + '-' + tweeCijfers(nu.maand) + '-' + tweeCijfers(nu.dag);
  document.querySelectorAll('[data-promo-end]').forEach(function (element) {
    element.hidden = vandaag > element.dataset.promoEnd;
  });
}

/* ============================================================
   ACTIE-AGENDA op de welkomstpagina
   Telt af naar de start en zet voorbije avonden uit.
   ============================================================ */
function startActieAgenda() {
  const teller = document.querySelector('[data-actie-teller]');
  if (!teller) return;
  const nu = nederlandseTijd();
  const vandaag = nu.jaar + '-' + tweeCijfers(nu.maand) + '-' + tweeCijfers(nu.dag);
  const avonden = Array.from(document.querySelectorAll('.agenda a[data-datum]'));
  const over = avonden.filter(function (avond) {
    const datum = avond.dataset.datum;
    // Vandaag telt mee zolang de laatste aankomsttijd (20:00) niet voorbij is
    const kanNog = datum > vandaag || (datum === vandaag && nu.minuten < 20 * 60);
    if (!kanNog) {
      avond.removeAttribute('href');
      avond.setAttribute('aria-label', 'Voorbij');
      avond.parentElement.classList.add('agenda__dag--voorbij');
    }
    return kanNog;
  });
  const dagenTotStart = Math.round((Date.parse(avonden[0].dataset.datum) - Date.parse(vandaag)) / 86400000);
  if (dagenTotStart > 1) teller.textContent = 'Nog ' + dagenTotStart + ' dagen';
  else if (dagenTotStart === 1) teller.textContent = 'Morgen begint het';
  else if (over.length > 1) teller.textContent = 'Nog ' + over.length + ' avonden';
  else if (over.length === 1) teller.textContent = 'Laatste avond';
  else teller.textContent = 'Actie afgelopen';
}

/* ============================================================
   10. CONVERSIE-HOOKS (geen tracker, geen cookies, geen verzending)
   Gegevens blijven in deze pagina: alleen het type actie en de pagina.
   Een aanvraag die klaarstaat is nog geen bevestigde reservering.
   ============================================================ */
function meetConversie(actie) {
  const toegestaan = ['reservation_click', 'phone_click', 'menu_click', 'directions_click', 'reservation_request_prepared', 'reservation_confirmed'];
  if (!toegestaan.includes(actie)) return;
  const pagina = location.pathname.split('/').pop() || 'index.html';
  const event = { event: 'seefi_' + actie, page: pagina };
  window.dispatchEvent(new CustomEvent('seefi:conversion', { detail: event }));
}
function startConversie() {
  document.addEventListener('click', function (event) {
    const link = event.target.closest('[data-conversion]');
    if (link) meetConversie(link.dataset.conversion);
  });
}
