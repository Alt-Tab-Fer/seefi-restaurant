# Nog te doen – Seefi Restaurant website

Deze map komt NIET op de live site (zie .github/workflows/pages.yml).
Vink af met [x] als iets klaar is.

## Eerst doen (vanaf 31-12-2026, het liefst vóór de opening op 6 januari)

### 1. Moet eerst
- [ ] **Eigen foto van de gevel** (met de pauw) maken. Die op de site lijkt met AI gemaakt.
- [ ] **Eigen foto van een gedekte tafel met eten** maken (onderaan de homepage).
- [ ] **Testaanvraag reserveren** op een echte iPhone én Android. Komt de mail binnen op seefi_restaurant@hotmail.nl? Werkt Safari goed?
- [ ] **Domein seefirestaurant.nl omzetten** (stappen hieronder bij Open punten). Eerst opzoeken: bij welk bedrijf is het geregistreerd?
- [ ] **Daarna:** site aanmelden bij Google Search Console en de sitemap insturen. Deelplaatje in WhatsApp controleren.

### 2. Daarna verbeteren
- [ ] Per gerecht aangeven wat halal en vegetarisch is, plus allergenen (alleen wat echt klopt).
- [ ] Foto van een dessert (er staat nu een foto zonder dessert).
- [ ] Foto van naanbrood.
- [ ] Eigen verhaal schrijven: wie, wanneer en waarom Seefi begon.
- [ ] Privacyverklaring nalezen.
- [ ] Laadsnelheid testen op een traag netwerk.

### 3. Later: catering (map seefi-catering)
- [ ] Bevestigen: gelden telefoon, e-mail, adres, KvK en btw ook voor de catering?
- [ ] Echte menu's, gerechten, dieetopties, prijzen, drank, uurtarief, werkgebied, verhaal en reviews.
- [ ] Vastleggen in Git, hosting (bijv. Vercel) en e-mail koppelen (Resend).
- [ ] Daarna de verwijzing naar catering op de restaurantsite.

## Open punten

- [x] **Btw-nummer toegevoegd** (NL856938300B01): in de footer van alle pagina's en in privacy.html.
- [ ] **Foto's omzetten naar WebP** (afgesproken: ná de livegang-opdracht).
      Verwachte winst: 1,2 MB → ca. 530 KB bij max. 1200 px breed.
      Daarna `<img>`-tags, og:image en de Google-gegevens (JSON-LD) aanpassen.
- [ ] **Domein seefirestaurant.nl naar deze site laten wijzen** zodra de oude site weg mag.
      1. In GitHub: Settings → Pages → Custom domain: `seefirestaurant.nl` → Save
         (GitHub maakt dan een bestand CNAME; de publicatie neemt dat vanzelf mee).
      2. Bij de domeinbeheerder de DNS aanpassen volgens de uitleg van GitHub Pages.
      3. "Enforce HTTPS" aanzetten zodra GitHub dat toestaat.
      4. Controleren: WhatsApp-voorbeeld, Google Search Console, sitemap insturen.
      Tot dan verwijzen canonical/og/sitemap al naar seefirestaurant.nl (bewust zo gelaten).
- [ ] **Privacyverklaring nalezen** (privacy.html is een concept). Klopt de werkwijze?
      Wil je een vaste bewaartermijn noemen (bijv. "uiterlijk een maand na je bezoek")?
- [ ] **Lokale map bijwerken.** De verbeteringen van 29-12-2026 staan op GitHub.
      Haal ze binnen vóór je lokaal verder werkt, anders overschrijf je ze bij een nieuwe upload.
- [ ] **Handmatige tests vóór de echte lancering** (zie testlijst hieronder).

## Onthouden bij wijzigingen

- Sluitingsdagen: alleen aanpassen in `CLOSED_DATES` in `js/reservation-rules.js`.
  Let op: de vaste teksten "gesloten t/m 5 januari" in de HTML en de
  specialOpeningHoursSpecification in index.html moeten nog met de hand mee.
- Eigen reserveringsserver in gebruik genomen? Zet `LIVE_SERVER` op `true`
  in `js/reservation-rules.js` (zie RESERVEREN.md).
- Nieuwe pagina of map die online moet? Toevoegen aan de lijst in
  `.github/workflows/pages.yml` én aan `sitemap.xml`.
- Na elke wijziging: `npm test` (Node 24+).

## Testlijst vóór lancering

- [ ] Echte telefoon (iPhone én Android): menu, belknop, "Reserveer een tafel" onderin, liggend scherm
- [ ] Echte testaanvraag versturen en controleren of hij binnenkomt op seefi_restaurant@hotmail.nl
- [ ] Lege naam / geen telefoonnummer / 9+ personen / doorklikken vanuit de actie-agenda
- [ ] Telefoon zonder mailapp: werkt "Kopieer bericht"?
- [ ] Trage verbinding (DevTools → Network → Slow 4G): kalender verschijnt direct
- [ ] Na 6 januari: melding "Tijdelijk gesloten" weg? Na 17 januari: actieprijzen weg?
- [ ] Links: Google Maps, Instagram, TikTok, drankenkaart, privacy, niet-bestaande pagina (404)
- [ ] Link delen via WhatsApp (pas zinvol na het koppelen van het domein)
- [ ] Desktop: Chrome, Safari, Firefox, en zoom 200%
