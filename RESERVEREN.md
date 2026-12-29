# Seefi Restaurant – reserveringen in Visual Studio Code

Het complete websitepakket is gebaseerd op het laatst teruggevonden bestand
`seefi-restaurant-compleet.zip`. De andere pagina's, foto's, navigatie, huisstijl en SEO
zijn behouden. De oorspronkelijke lokale Windows-map is niet gewijzigd.

## 1. Eerst bekijken zonder installatie

1. Pak de zip uit in een nieuwe map en open de map `seefi-restaurant` in VS Code.
2. Open `reserveren.html` met Live Server, zoals je gewend bent.
3. Je ziet een kalender met de komende 30 dagen, vaste aankomsttijden en het
   aantal personen. Maandag/dinsdag, het verleden en datums na de periode
   zijn geblokkeerd.
4. Zonder actieve backend staat er duidelijk dat de tijden aanvraagtijden zijn,
   geen bevestigde beschikbaarheid. De knop maakt een e-mail klaar; een echte
   bevestiging gebeurt dan door het restaurant.

**Heb je de foto's of andere pagina's lokaal intussen aangepast?** Houd die
lokale bestanden aan. Maak eerst een backup. Kopieer dan alleen deze wijzigingen
naar de hoofdmap van jouw project, waarbij je de mappenstructuur behoudt:

- `reserveren.html`
- `css/style.css` (als je lokaal nieuwe opmaak hebt: voeg alleen het blok
  “Reserveringskalender” onderaan toe)
- `js/main.js` (oude formulierfunctie en aanroep zijn verwijderd; conversie-event
  reservation_confirmed is toegevoegd. Als je hierin lokaal wijzigingen hebt,
  vergelijk de bestanden in VS Code en behoud die wijzigingen.)
- `js/reservation-rules.js`, `js/reservation.js`
- `server/`, `tests/`, `package.json`, `.gitignore`, `RESERVEREN.md`

## 2. Live systeem lokaal draaien

De backend gebruikt **Node.js 24 of hoger** met ingebouwde SQLite. Geen
externe npm-pakketten nodig. Controleer in de PowerShell-terminal van VS Code:

```powershell
node --version
```

Installeer Node.js 24+ als dit ontbreekt of te oud is. Stop de bestaande
Live Server (de Node-server gebruikt standaard dezelfde poort 5501).

Open `server/config.json`. Hier staat de bekende tafelindeling:

```json
{
  "fourPersonTables": null,
  "sixPersonTables": 1,
  "eightPersonTables": 1,
  "closedDates": ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05"]
}
```

`null` betekent: aantal gewone tafels nog onbekend. Laat dit zo totdat het aantal
is besproken. Vul daarna het **werkelijke** aantal in als geheel getal.
`closedDates` is een lijst van extra sluitingsdagen in YYYY-MM-DD-formaat.
Ingesteld: gesloten van 29 december 2026 t/m 5 januari 2027. Houd deze lijst gelijk
aan `CLOSED_DATES` in `js/reservation-rules.js`. Herstart de server na een wijziging.

Kies je eigen sterke beheerwachtwoord (minimaal 12 tekens). Start in de
projectmap met PowerShell:

```powershell
$env:SEEFI_ADMIN_PASSWORD = "VUL_HIER_JE_EIGEN_STERKE_WACHTWOORD_IN"
npm start
```

- Gastpagina: http://127.0.0.1:5501/reserveren.html
- Afgeschermd beheer: http://127.0.0.1:5501/beheer
- Gebruikersnaam beheer: `seefi`; wachtwoord: de waarde die je zelf hebt gezet.

Zolang `fourPersonTables` onbekend is of geen beheerwachtwoord is ingesteld,
staat live boeken uit. Er wordt dus geen fictieve capaciteit gebruikt.
Voor een lokale test met verzonnen tafels gebruik je `npm test`: die draait
in een afzonderlijke tijdelijke database.

De standaard SQLite-database staat buiten de websitebestanden, in
`%USERPROFILE%\.seefi-restaurant\reservations.sqlite` op Windows. Je kunt de
locatie wijzigen met de omgevingsvariabele `SEEFI_DB_PATH`. Verwijder deze
database niet tijdens gebruik. Maak backups inclusief SQLite WAL-consistentie.
Het ZIP-bestand bevat geen echte boekingen of wachtwoorden.

## 3. Werking

- Open woensdag tot en met zondag, 17:00–22:00.
- Vandaag tot en met 30 dagen vooruit, in Europe/Amsterdam.
- Aankomst om de 30 minuten van 17:00 tot en met 20:00.
- Voorlopig wordt een tafel voor 120 minuten bezet gehouden.
  Dit is een voorstel, nog geen bevestigde restaurantregel.
- Online groepen 1–8. Een groep 5–6 vereist minimaal de 6-persoonstafel;
  7–8 vereist de 8-persoonstafel. Een kleinere groep krijgt de kleinste vrije
  passende tafel. Tafels worden niet automatisch gecombineerd. Groepen 9+
  gaan telefonisch.
- Als een tafel van 17:00 tot 19:00 bezet is, is hij ook niet beschikbaar
  voor 17:30, 18:00 of 18:30. Vanaf 19:00 kan hij weer vrij zijn.
- De server controleert vlak voor opslaan opnieuw, binnen één SQLite-transactie.
  Alleen na succesvolle opslag wordt de reservering bevestigd.
- Het eigen beheer toont de reserveringen, accepteert telefonische boekingen en
  kan een boeking annuleren. Een geannuleerde boeking telt niet meer mee.
- Er worden nog geen automatische bevestigingsmails of sms'jes verstuurd;
  de gast krijgt op de site een reserveringsnummer. Voor wijzigingen: bellen.
- Live beschikbaarheid update bij week- of groepswissel en bij een boeking.
  Een gelijktijdige boeking kan een getoond tijdstip alsnog bezetten;
  de server blokkeert die dubbele boeking.
- Een groepswijziging kan de beschikbare tafels veranderen. Dit is een
  conservatieve tafeltoewijzing: bestaande reserveringen worden niet automatisch
  naar andere tafels verplaatst om ruimte te creëren.
- Stem alle telefonische afspraken af met het beheer vóór livegang.

## 4. Publicatie (later)

Je hosting is nog onbekend. Voor het live systeem kies je Node.js 24+ hosting
met **persistente privéopslag** (niet een statische websitehost). Dit pakket
is een lokaal werkend uitgangspunt, niet live gepubliceerd.

Vóór productie: configureer echte capaciteit, plan de juiste buffetduur,
neem bestaande reserveringen over, gebruik HTTPS, zet het sterke beheerwachtwoord
als hosting-secret, stel backups en bewaartermijnen in, beperk beheer tot
bevoegde medewerkers, voeg passende privacy-informatie toe en regel
monitoring/spambeperking. Laat een reverse proxy de originele Host doorgeven
zodat herkomstvalidatie blijft werken. Kies één gedeelde SQLite-database op
een enkel serverproces/host; bij meerdere serverhosts is een gedeelde
transactionele database nodig. Verander bestaande tafel-ID's of verminder de
capaciteit niet zonder eerst toekomstige boekingen te controleren.

De website vraagt naam en telefoon voor een live reservering. Die informatie is
alleen in het afgeschermde beheer zichtbaar, niet in de beschikbaarheids-API.
De statische e-mailfallback maakt de aanvraag niet automatisch definitief.

## 5. Controleren

```powershell
npm test
```

De tests draaien zonder echte boekingen. Ze controleren datumvalidatie,
Nederlandse tijd, sluitingsdagen, overlappende tijdsloten, tafelmaten,
gelijktijdige boekingen, annuleringen en afgeschermde beheer-/configuratiebestanden.
De visuele browsercontrole kon niet worden uitgevoerd in de bouwomgeving;
bekijk de pagina op mobiel en desktop met Live Server voordat je publiceert.
