'use strict';

// De homepage volgt de scrollpositie via GSAP en ScrollTrigger.
// De functies hieronder volgen dezelfde volgorde als de onderdelen in css/home.css.
function startHomepage() {
  const html = document.documentElement;

  // Bij minder beweging blijft de pagina stil. Zie beweeg.js.
  if (!html.classList.contains('beweeg')) {
    return;
  }
  if (!window.gsap || !window.ScrollTrigger) {
    // GSAP niet geladen? Dan tonen we de gewone, stilstaande pagina.
    html.classList.remove('beweeg');
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  // Voorkom verspringen als de adresbalk op een telefoon verdwijnt.
  ScrollTrigger.config({ ignoreMobileResize: true });
  gsap.defaults({ ease: 'none' });

  // De animatie volgt het scrollen met een halve seconde vertraging.
  const VERTRAGING = 0.5;
  const scherm = gsap.matchMedia();
  const GROOT = '(min-width: 60em)';
  const KLEIN = '(max-width: 59.99em)';

  // Bij gebruik van de Tab-toets moet de gekozen link in beeld komen.
  function toonBijFocus(element, waarheen) {
    element.addEventListener('focusin', function (event) {
      // Alleen bij bediening met het toetsenbord.
      if (!event.target.matches(':focus-visible')) {
        return;
      }
      const doel = waarheen(event.target);
      if (doel !== null && Math.abs(doel - window.scrollY) > 40) {
        window.scrollTo(0, doel);
      }
    });
  }

  // 1. Van buiten naar binnen
  function sceneEntree() {
    const scene = document.querySelector('.entree');
    const gevel = document.querySelector('.entree__gevel');
    const toneel = document.querySelector('.entree__toneel');
    const welkom = document.querySelector('.entree__welkom');

    // De deuropening in de gevelfoto, als deel van de fotobreedte en -hoogte
    const OPENING = { x: 0.4311, y: 0.5803, breed: 0.6267, hoog: 0.4194 };
    const naarMidden = {
      x: function () {
        return toneel.offsetWidth / 2 - (gevel.offsetLeft + gevel.offsetWidth * OPENING.x);
      },
      y: function () {
        return toneel.offsetHeight / 2 - (gevel.offsetTop + gevel.offsetHeight * OPENING.y);
      },
      // Zo groot dat de opening het hele scherm vult
      schaal: function () {
        return (
          Math.max(
            toneel.offsetWidth / (gevel.offsetWidth * OPENING.breed),
            toneel.offsetHeight / (gevel.offsetHeight * OPENING.hoog)
          ) * 1.06
        );
      }
    };

    const tijdlijn = gsap.timeline({
      scrollTrigger: {
        trigger: scene,
        start: 'top top',
        end: 'bottom bottom',
        scrub: VERTRAGING,
        invalidateOnRefresh: true,
        onUpdate: function (scroll) {
          welkom.classList.toggle('niet-klikbaar', scroll.progress > 0.14);
        }
      }
    });

    tijdlijn
      // De tekst gaat vooruit: elke regel in een ander tempo
      .to('.entree__wenk', { opacity: 0, duration: 0.6 }, 0)
      .to(
        '.entree__titel .regel:first-child',
        { yPercent: -130, opacity: 0, duration: 1.9, ease: 'power1.in' },
        0.1
      )
      .to(
        '.entree__titel .regel:last-child',
        { yPercent: -80, opacity: 0, duration: 2, ease: 'power1.in' },
        0.25
      )
      .to('.entree__info', { y: -40, opacity: 0, duration: 1.4 }, 0.1)
      .to('.entree__schemer', { opacity: 0, duration: 2.2 }, 0.6)
      // Je loopt naar de deuren
      .to(gevel, { x: naarMidden.x, y: naarMidden.y, duration: 4.6, ease: 'sine.inOut' }, 0.2)
      .to(gevel, { scale: naarMidden.schaal, duration: 6.2, ease: 'power2.in' }, 0.4)
      // De deuren gaan open en achter het glas wordt de zaal zichtbaar
      .to('.deur__glas', { opacity: 0, duration: 1.7, ease: 'sine.inOut' }, 3.9)
      .to('.deur--links', { rotationY: 84, duration: 3.2, ease: 'power1.inOut' }, 2.9)
      .to('.deur--rechts', { rotationY: -84, duration: 3.2, ease: 'power1.inOut' }, 3.1)
      .to('.deur', { opacity: 0, duration: 0.5 }, 6.1)
      .set(gevel, { autoAlpha: 0 }, 6.7)
      // Binnen loop je nog een klein stukje door
      .fromTo(
        '.entree__binnen picture',
        { scale: 1 },
        { scale: 1.12, duration: 7, transformOrigin: '46% 60%' },
        3
      )
      .to('.entree__regel', { opacity: 1, duration: 0.1 }, 6.6)
      .fromTo(
        '.entree__regel span',
        { yPercent: 30, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 1.3, stagger: 0.7, ease: 'power2.out' },
        6.6
      )
      .to({}, { duration: 0.6 }, 9.4);

    toonBijFocus(welkom, function () {
      return 0;
    });
  }

  // 2. Twee uur onbeperkt
  function sceneBuffet() {
    const scene = document.querySelector('.buffet');
    const beeld = document.querySelector('.buffet__beeld');
    const inhoud = document.querySelector('.buffet__inhoud');

    function bouwTijdlijn(kader, eersteRichting, tweedeRichting) {
      const scrollInstellingen = {
        trigger: scene,
        start: 'top top',
        end: 'bottom bottom',
        scrub: VERTRAGING
      };
      scrollInstellingen.onUpdate = function (zelf) {
        inhoud.classList.toggle('niet-klikbaar', zelf.progress < 0.6);
      };
      inhoud.classList.add('niet-klikbaar');
      gsap
        .timeline({ scrollTrigger: scrollInstellingen })
        .fromTo(
          beeld,
          { clipPath: kader },
          { clipPath: 'inset(0% 0% 0% 0%)', duration: 5, ease: 'power2.inOut' },
          0.4
        )
        .fromTo(
          beeld.querySelector('img'),
          { scale: 1.28 },
          { scale: 1, duration: 6.5, ease: 'sine.out' },
          0
        )
        // De twee woorden gaan opzij om het beeld door te laten
        .to(
          '.buffet__titel span:first-child',
          Object.assign({ duration: 4, ease: 'power1.in' }, eersteRichting),
          0.4
        )
        .to(
          '.buffet__titel span:last-child',
          Object.assign({ duration: 4, ease: 'power1.in' }, tweedeRichting),
          0.4
        )
        .fromTo(beeld, { '--donker': 0 }, { '--donker': 1, duration: 2 }, 4.6)
        .fromTo(
          '.buffet__zin',
          { y: 90, opacity: 0 },
          { y: 0, opacity: 1, duration: 1.6, ease: 'power2.out' },
          5
        )
        .fromTo(
          '.buffet__prijzen > div',
          { y: 45, opacity: 0 },
          { y: 0, opacity: 1, duration: 1.2, stagger: 0.35, ease: 'power2.out' },
          5.8
        )
        .fromTo('.buffet__noot', { opacity: 0 }, { opacity: 1, duration: 0.9 }, 6.8)
        .to({}, { duration: 1.6 });
    }
    // Op een breed scherm schuiven de woorden opzij. Op de telefoon bewegen ze omhoog en omlaag.
    scherm.add(GROOT, function () {
      bouwTijdlijn('inset(17% 37.5% 17% 37.5%)', { xPercent: -70 }, { xPercent: 70 });
    });
    scherm.add(KLEIN, function () {
      bouwTijdlijn('inset(29% 24% 27% 24%)', { yPercent: -90 }, { yPercent: 90 });
    });

    toonBijFocus(inhoud, function () {
      return (
        scene.getBoundingClientRect().top +
        window.scrollY +
        (scene.offsetHeight - window.innerHeight) * 0.9
      );
    });
  }

  // 3. Schuif aan
  function sceneAanschuif() {
    const scene = document.querySelector('.aanschuif');
    gsap.fromTo(
      document.querySelector('.aanschuif__beeld picture'),
      { scale: 2.1 },
      {
        scale: 1,
        ease: 'sine.out',
        scrollTrigger: {
          trigger: scene,
          start: 'top bottom',
          end: 'top+=60% top',
          scrub: VERTRAGING
        }
      }
    );
    gsap.fromTo(
      document.querySelector('.aanschuif__beeld'),
      { '--donker': 0.12 },
      {
        '--donker': 1,
        scrollTrigger: {
          trigger: '.aanschuif__uitnodiging',
          start: 'top bottom',
          end: 'top 45%',
          scrub: VERTRAGING
        }
      }
    );
  }

  // 4. Reserveerbalk op de telefoon
  function startReserveerbalk() {
    const balk = document.querySelector('.mobiel-actie');
    if (!balk) {
      return;
    }
    let voorbijVoordeur = false;
    let bijHetSlot = false;
    const werkBij = function () {
      balk.classList.toggle('is-zichtbaar', voorbijVoordeur && !bijHetSlot);
    };
    ScrollTrigger.create({
      start: function () {
        return window.innerHeight * 0.4;
      },
      end: 'max',
      onToggle: function (scroll) {
        voorbijVoordeur = scroll.isActive || scroll.progress === 1;
        werkBij();
      }
    });
    // In de laatste scène staat de grote knop zelf in beeld
    new IntersectionObserver(function (delen) {
      bijHetSlot = delen[0].isIntersecting;
      werkBij();
    }).observe(document.querySelector('.aanschuif__uitnodiging .knoppen'));
  }

  sceneEntree();
  sceneBuffet();
  sceneAanschuif();
  startReserveerbalk();

  // Lettertypes veranderen de hoogte van tekst: daarna alles één keer opnieuw opmeten
  if (document.fonts) {
    document.fonts.ready.then(function () {
      ScrollTrigger.refresh();
    });
  }
}

startHomepage();
