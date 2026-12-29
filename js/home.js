/* ============================================================
   SEEFI RESTAURANT – home.js

   De scrollbeleving van de homepage. Elke scène is een eigen functie:

     1. sceneEntree     naar de deuren lopen, deuren open, naar binnen
     2. sceneVerhaal    woorden kleuren in, foto's schuiven rustig mee
     3. sceneReis       verticaal scrollen beweegt de gerechten opzij
     4. sceneBuffet     klein kader groeit naar het hele scherm
     5. sceneSfeer      elk beeld beweegt in zijn eigen tempo
     6. sceneAanschuif  van de kaars terug naar de hele tafel
     7. startReserveerbalk  knop onderaan op de telefoon

   Alles hangt aan de scrollpositie ("scrub"), dus terugscrollen
   speelt de scène terug. Het scrollen zelf blijft van de browser:
   de scènes blijven staan met gewone CSS (position: sticky).

   Bij "minder beweging" ontbreekt de class "beweeg" op <html>
   en doet dit bestand niets: de pagina staat dan stil en is compleet.
   ============================================================ */
(function () {
  'use strict';

  const html = document.documentElement;
  const kies = function (selector, binnen) { return (binnen || document).querySelector(selector); };
  const alle = function (selector, binnen) { return Array.from((binnen || document).querySelectorAll(selector)); };

  if (!html.classList.contains('beweeg')) return;
  if (!window.gsap || !window.ScrollTrigger) {
    // GSAP niet geladen? Dan tonen we de gewone, stilstaande pagina.
    html.classList.remove('beweeg');
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  // Op telefoons verandert de hoogte als de adresbalk verdwijnt. Dat mag de scènes niet verspringen.
  ScrollTrigger.config({ ignoreMobileResize: true });
  gsap.defaults({ ease: 'none' });

  // Hoeveel seconden de beelden naijlen op je scroll. Klein, zodat het direct blijft voelen.
  const ZACHT = 0.5;
  const mm = gsap.matchMedia();
  const GROOT = '(min-width: 60em)';
  const KLEIN = '(max-width: 59.99em)';

  // Zet de focus (Tab-toets) op iets dat nog verborgen is? Scroll dan naar het moment waarop je het ziet.
  function toonBijFocus(element, waarheen) {
    element.addEventListener('focusin', function (event) {
      if (!event.target.matches(':focus-visible')) return; // alleen toetsenbord, niet bij een klik
      const doel = waarheen(event.target);
      if (doel !== null && Math.abs(doel - window.scrollY) > 40) window.scrollTo(0, doel);
    });
  }

  /* ---------- 1. Van buiten naar binnen ---------- */
  function sceneEntree() {
    const scene = kies('.entree');
    const gevel = kies('.entree__gevel');
    const toneel = kies('.entree__toneel');
    const welkom = kies('.entree__welkom');

    // De deuropening in de gevelfoto, als deel van de fotobreedte en -hoogte
    const OPENING = { x: 0.4311, y: 0.5803, breed: 0.6267, hoog: 0.4194 };
    const naarMidden = {
      x: function () { return toneel.offsetWidth / 2 - (gevel.offsetLeft + gevel.offsetWidth * OPENING.x); },
      y: function () { return toneel.offsetHeight / 2 - (gevel.offsetTop + gevel.offsetHeight * OPENING.y); },
      // Zo groot dat de opening het hele scherm vult
      schaal: function () {
        return Math.max(
          toneel.offsetWidth / (gevel.offsetWidth * OPENING.breed),
          toneel.offsetHeight / (gevel.offsetHeight * OPENING.hoog)
        ) * 1.06;
      }
    };

    const tijdlijn = gsap.timeline({
      scrollTrigger: {
        trigger: scene, start: 'top top', end: 'bottom bottom', scrub: ZACHT, invalidateOnRefresh: true,
        onUpdate: function (st) { welkom.style.pointerEvents = st.progress > 0.14 ? 'none' : ''; }
      }
    });

    tijdlijn
      // De tekst gaat vooruit: elke regel in een ander tempo
      .to('.entree__wenk', { opacity: 0, duration: 0.6 }, 0)
      .to('.entree__titel .regel:first-child', { yPercent: -130, opacity: 0, duration: 1.9, ease: 'power1.in' }, 0.1)
      .to('.entree__titel .regel:last-child', { yPercent: -80, opacity: 0, duration: 2, ease: 'power1.in' }, 0.25)
      .to('.entree__info', { y: -40, opacity: 0, duration: 1.4 }, 0.1)
      .to('.entree__schemer', { opacity: 0, duration: 2.2 }, 0.6)
      // Je loopt naar de deuren
      .to(gevel, { x: naarMidden.x, y: naarMidden.y, duration: 4.6, ease: 'sine.inOut' }, 0.2)
      .to(gevel, { scale: naarMidden.schaal, duration: 6.2, ease: 'power2.in' }, 0.4)
      // De deuren gaan open en achter het glas wordt het buffet zichtbaar
      .to('.deur__glas', { opacity: 0, duration: 1.7, ease: 'sine.inOut' }, 3.9)
      .to('.deur--links', { rotationY: 84, duration: 3.2, ease: 'power1.inOut' }, 2.9)
      .to('.deur--rechts', { rotationY: -84, duration: 3.2, ease: 'power1.inOut' }, 3.1)
      .to('.deur', { opacity: 0, duration: 0.5 }, 6.1)
      .set(gevel, { autoAlpha: 0 }, 6.7)
      // Binnen loop je nog een klein stukje door
      .fromTo('.entree__binnen picture', { scale: 1 }, { scale: 1.12, duration: 7, transformOrigin: '46% 60%' }, 3)
      .to('.entree__regel', { opacity: 1, duration: 0.1 }, 6.6)
      .fromTo('.entree__regel span', { yPercent: 30, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.3, stagger: 0.7, ease: 'power2.out' }, 6.6)
      .to({}, { duration: 0.6 }, 9.4);

    toonBijFocus(welkom, function () { return 0; });
  }

  /* ---------- 2. Het verhaal ---------- */
  function sceneVerhaal() {
    alle('[data-woorden]').forEach(function (tekst) {
      const woorden = tekst.textContent.trim().split(/\s+/);
      tekst.textContent = '';
      woorden.forEach(function (woord, nummer) {
        const span = document.createElement('span');
        span.textContent = woord;
        tekst.append(nummer ? ' ' : '', span);
      });
      gsap.fromTo(alle('span', tekst), { opacity: 0.16 }, {
        opacity: 1, stagger: 0.5, duration: 1,
        scrollTrigger: { trigger: tekst, start: 'top 82%', end: 'bottom 48%', scrub: ZACHT }
      });
    });

    // De foto staat stil in zijn kader terwijl het kader langskomt: dat geeft diepte
    alle('.vertel__foto').forEach(function (kader) {
      gsap.fromTo(kies('img', kader), { yPercent: -9, scale: 1.2 }, {
        yPercent: 9, scale: 1.2,
        scrollTrigger: { trigger: kader, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    });
    mm.add('(min-width: 48em)', function () {
      gsap.fromTo('.vertel__foto--kaars', { y: 110 }, {
        y: -110, scrollTrigger: { trigger: '.vertel__foto--kaars', start: 'top bottom', end: 'bottom top', scrub: ZACHT }
      });
    });
  }

  /* ---------- 3. Van schaal naar schaal ---------- */
  function sceneReis() {
    const scene = kies('.reis');
    const baan = kies('.reis__baan');

    mm.add(GROOT, function () {
      const afstand = function () { return baan.scrollWidth - html.clientWidth; };
      // Eén pixel naar beneden is één pixel opzij: dat voelt natuurlijk
      const zetHoogte = function () { scene.style.setProperty('--reis', (afstand() + window.innerHeight) + 'px'); };
      zetHoogte();
      ScrollTrigger.addEventListener('refreshInit', zetHoogte);

      const reis = gsap.to(baan, {
        x: function () { return -afstand(); },
        scrollTrigger: { trigger: scene, start: 'top top', end: 'bottom bottom', scrub: ZACHT, invalidateOnRefresh: true }
      });

      alle('.schaal').forEach(function (schaal) {
        const koppeling = { trigger: schaal, containerAnimation: reis, start: 'left right', end: 'right left', scrub: true };
        gsap.fromTo(kies('img', schaal), { xPercent: -5.5 }, { xPercent: 5.5, scrollTrigger: koppeling });
        // De naam ligt dichterbij dan de foto en beweegt dus iets sneller
        gsap.fromTo(kies('.schaal__naam', schaal), { x: 90 }, { x: -50, scrollTrigger: Object.assign({}, koppeling) });
      });

      const opFocus = function (event) {
        if (!event.target.matches(':focus-visible')) return;
        kies('.reis__toneel').scrollLeft = 0;
        const vak = event.target.closest('.schaal, .reis__einde');
        const links = vak.getBoundingClientRect().left - baan.getBoundingClientRect().left;
        const x = Math.max(0, Math.min(afstand(), links - (window.innerWidth - vak.offsetWidth) / 2));
        window.scrollTo(0, scene.getBoundingClientRect().top + window.scrollY + x);
      };
      baan.addEventListener('focusin', opFocus);

      return function () {
        ScrollTrigger.removeEventListener('refreshInit', zetHoogte);
        baan.removeEventListener('focusin', opFocus);
        scene.style.removeProperty('--reis');
      };
    });

    // Telefoon: het bord dat al ligt zakt weg in het donker zodra het volgende eroverheen schuift
    mm.add(KLEIN, function () {
      const schalen = alle('.schaal');
      schalen.forEach(function (schaal, nummer) {
        const beeld = kies('img', schaal);
        gsap.fromTo(beeld, { scale: 1.16 }, {
          scale: 1, scrollTrigger: { trigger: schaal, start: 'top bottom', end: 'top top', scrub: true }
        });
        const volgende = schalen[nummer + 1];
        if (!volgende) return;
        gsap.to(kies('a', schaal), {
          yPercent: -14, opacity: 0.25,
          scrollTrigger: { trigger: volgende, start: 'top bottom', end: 'top top', scrub: true }
        });
      });
    });
  }

  /* ---------- 4. Twee uur onbeperkt ---------- */
  function sceneBuffet() {
    const scene = kies('.buffet');
    const beeld = kies('.buffet__beeld');
    const inhoud = kies('.buffet__inhoud');

    function bouw(kader, richting) {
      const st = { trigger: scene, start: 'top top', end: 'bottom bottom', scrub: ZACHT };
      st.onUpdate = function (zelf) { inhoud.style.pointerEvents = zelf.progress < 0.6 ? 'none' : ''; };
      inhoud.style.pointerEvents = 'none';
      gsap.timeline({ scrollTrigger: st })
        .fromTo(beeld, { clipPath: kader }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 5, ease: 'power2.inOut' }, 0.4)
        .fromTo(kies('img', beeld), { scale: 1.28 }, { scale: 1, duration: 6.5, ease: 'sine.out' }, 0)
        // De twee woorden gaan opzij om het beeld door te laten
        .to('.buffet__titel span:first-child', Object.assign({ duration: 4, ease: 'power1.in' }, richting(-1)), 0.4)
        .to('.buffet__titel span:last-child', Object.assign({ duration: 4, ease: 'power1.in' }, richting(1)), 0.4)
        .fromTo(beeld, { '--donker': 0 }, { '--donker': 1, duration: 2 }, 4.6)
        .fromTo('.buffet__zin', { y: 90, opacity: 0 }, { y: 0, opacity: 1, duration: 1.6, ease: 'power2.out' }, 5)
        .fromTo('.buffet__prijzen > div', { y: 45, opacity: 0 }, { y: 0, opacity: 1, duration: 1.2, stagger: 0.35, ease: 'power2.out' }, 5.8)
        .fromTo('.buffet__noot', { opacity: 0 }, { opacity: 1, duration: 0.9 }, 6.8)
        .to({}, { duration: 1.6 });
    }
    mm.add(GROOT, function () { bouw('inset(17% 37.5% 17% 37.5%)', function (kant) { return { xPercent: kant * 70 }; }); });
    mm.add(KLEIN, function () { bouw('inset(29% 24% 27% 24%)', function (kant) { return { yPercent: kant * 90 }; }); });

    toonBijFocus(inhoud, function () {
      return scene.getBoundingClientRect().top + window.scrollY + (scene.offsetHeight - window.innerHeight) * 0.9;
    });
  }

  /* ---------- 5. De sfeer ---------- */
  function sceneSfeer() {
    // data-tempo is hoeveel procent van de schermhoogte een beeld extra beweegt
    alle('[data-tempo]').forEach(function (foto) {
      const extra = function () { return Number(foto.dataset.tempo) / 100 * window.innerHeight; };
      gsap.fromTo(foto, { y: function () { return -extra() * 0.6; } }, {
        y: extra,
        scrollTrigger: { trigger: '.sfeer', start: 'top bottom', end: 'bottom top', scrub: ZACHT, invalidateOnRefresh: true }
      });
    });
    gsap.to('.sfeer__titel', {
      opacity: 0, scrollTrigger: { trigger: '.sfeer', start: 'bottom 130%', end: 'bottom 100%', scrub: ZACHT }
    });
  }

  /* ---------- 6. Schuif aan ---------- */
  function sceneAanschuif() {
    const scene = kies('.aanschuif');
    gsap.fromTo(kies('.aanschuif__beeld picture'), { scale: 2.1 }, {
      scale: 1, ease: 'sine.out',
      scrollTrigger: { trigger: scene, start: 'top bottom', end: 'top+=60% top', scrub: ZACHT }
    });
    gsap.fromTo(kies('.aanschuif__beeld'), { '--donker': 0.12 }, {
      '--donker': 1,
      scrollTrigger: { trigger: '.aanschuif__uitnodiging', start: 'top bottom', end: 'top 45%', scrub: ZACHT }
    });
  }

  /* ---------- 7. Reserveerbalk op de telefoon ---------- */
  function startReserveerbalk() {
    const balk = kies('.mobiel-actie');
    if (!balk) return;
    let voorbijVoordeur = false;
    let bijHetSlot = false;
    const werkBij = function () { balk.classList.toggle('is-zichtbaar', voorbijVoordeur && !bijHetSlot); };
    ScrollTrigger.create({
      start: function () { return window.innerHeight * 0.4; }, end: 'max',
      onToggle: function (st) { voorbijVoordeur = st.isActive || st.progress === 1; werkBij(); }
    });
    // In de laatste scène staat de grote knop zelf in beeld
    new IntersectionObserver(function (delen) {
      bijHetSlot = delen[0].isIntersecting;
      werkBij();
    }).observe(kies('.aanschuif__uitnodiging .knoppen'));
  }

  sceneEntree();
  sceneVerhaal();
  sceneReis();
  sceneBuffet();
  sceneSfeer();
  sceneAanschuif();
  startReserveerbalk();

  // Lettertypes veranderen de hoogte van tekst: daarna alles één keer opnieuw opmeten
  if (document.fonts) document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
})();
