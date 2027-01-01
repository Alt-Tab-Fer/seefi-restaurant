'use strict';

// Het formulier in reserveren.html werkt met een e-mailaanvraag of een directe boeking.
// Onderaan dit bestand staat welke functie bij elke klik hoort.
function startReservationForm() {
  const form = document.getElementById('reserveer-formulier');
  if (!form) {
    return;
  }

  const rules = window.SeefiRules;
  const apiBase = new URL('api/', location.href);

  // 1. Onderdelen van het formulier
  const peopleSelect = document.getElementById('personen');
  const largeGroupHelp = document.getElementById('groep-hulp');
  const bookingOptions = document.getElementById('reserveer-keuze');
  const previousWeek = document.getElementById('vorige-week');
  const nextWeek = document.getElementById('volgende-week');
  const dateBox = document.getElementById('datum-keuze');
  const timeBox = document.getElementById('tijd-keuze');
  const message = document.getElementById('beschikbaarheid');
  const retryButton = document.getElementById('herlaad-beschikbaarheid');
  const contactFields = document.getElementById('reserveer-gegevens');
  const submitButton = document.getElementById('reserveer-verstuur');
  const errorBox = document.getElementById('reserveer-fout');
  const confirmation = document.getElementById('formulier-klaar');
  const contactInputs = [
    document.getElementById('naam'),
    document.getElementById('telefoon'),
    document.getElementById('opmerking')
  ];

  // Wat heeft de bezoeker gekozen?
  let today = rules.now().date;
  let week = 0;
  let selectedDate = '';
  let selectedTime = '';
  let days = [];
  let mode = 'loading';
  let serverHasResponded = false;
  let loadId = 0;
  let isSubmitting = false;
  let requestId = null;
  let waitingForConfirmation = false;

  function numberOfPeople() {
    return Number(peopleSelect.value);
  }

  function startOfWeek() {
    return rules.add(today, week * 7);
  }

  // Kies bij een langere sluiting meteen een week met een open dag.
  function firstWeek() {
    const currentTime = rules.now();
    for (let offset = 0; offset <= rules.DAYS; offset++) {
      const date = rules.add(today, offset);
      if (rules.dateStatus(date, currentTime, rules.CLOSED_DATES) === 'open') {
        return Math.floor(offset / 7);
      }
    }
    return 0;
  }

  function createElement(tag, text, className) {
    const element = document.createElement(tag);
    if (text) {
      element.textContent = text;
    }
    if (className) {
      element.className = className;
    }
    return element;
  }

  function phoneLink() {
    const link = createElement('a', 'Bel ons op +31 6 24 87 28 56');
    link.href = 'tel:+31624872856';
    return link;
  }

  function canSelect(status) {
    return status === 'available' || status === 'request';
  }

  // 2. Aantal personen
  // Maak voor elke optie in de keuzelijst een knop. De lijst bewaart de keuze.
  const groupButtons = createElement('div', null, 'personen-knoppen');
  groupButtons.setAttribute('role', 'group');
  groupButtons.setAttribute('aria-label', 'Aantal personen');
  for (const option of peopleSelect.options) {
    const button = createElement('button', option.value === 'large' ? '9+' : option.value);
    button.type = 'button';
    button.dataset.value = option.value;
    button.setAttribute('aria-label', option.textContent);
    button.addEventListener('click', function () {
      if (peopleSelect.value === option.value) {
        return;
      }
      peopleSelect.value = option.value;
      peopleSelect.dispatchEvent(new Event('change'));
    });
    groupButtons.append(button);
  }
  peopleSelect.hidden = true;
  peopleSelect.after(groupButtons);

  function updateGroupButtons() {
    for (const button of groupButtons.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.value === peopleSelect.value));
      button.disabled = isSubmitting || waitingForConfirmation;
    }
  }

  // 3. Meldingen en kalender
  function setMessage(value, isError = false) {
    message.textContent = value;
    message.dataset.error = String(isError);
  }

  function setError(value) {
    errorBox.textContent = value;
    errorBox.hidden = !value;
  }

  function focusDetails() {
    document.getElementById('naam').focus({ preventScroll: true });
    contactFields.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // Zonder server kan de gast alleen een aanvraag doen. Een open tijd is dan geen toezegging.
  function getRequestDays() {
    const currentTime = rules.now();
    const start = startOfWeek();
    const weekDays = [];

    for (let offset = 0; offset < 7; offset++) {
      const date = rules.add(start, offset);
      let status = rules.dateStatus(date, currentTime, rules.CLOSED_DATES);
      const slots = [];

      for (const time of rules.slots) {
        const slotStatus = rules.slotStatus(date, time, currentTime, rules.CLOSED_DATES);
        slots.push({ time, status: slotStatus === 'open' ? 'request' : slotStatus });
      }

      if (status === 'open') {
        const hasTime = slots.some((slot) => slot.status === 'request');
        status = hasTime ? 'request' : 'past';
      }
      weekDays.push({ date, status, slots });
    }
    return weekDays;
  }

  async function fetchJson(url, options = {}) {
    const response = await fetch(url, {
      cache: 'no-store',
      ...options,
      headers: { Accept: 'application/json', ...options.headers }
    });

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Geen reserverings-API');
    }

    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.message || 'Er is iets misgegaan.');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function chooseDate(date) {
    selectedDate = date;
    selectedTime = '';
    requestId = null;
    waitingForConfirmation = false;
    setError('');
    render();
    dateBox.querySelector('[data-date="' + date + '"]')?.focus();
  }

  function chooseTime(time) {
    selectedTime = time;
    requestId = null;
    waitingForConfirmation = false;
    setError('');
    render();
    focusDetails();
  }

  function renderWeek() {
    const labels = {
      open: 'Laden',
      available: 'Vrij',
      request: 'Open',
      full: 'Vol',
      closed: 'Dicht',
      past: 'Voorbij',
      far: 'Buiten periode',
      unknown: 'Onbekend'
    };

    const start = startOfWeek();
    const end = rules.add(start, 6);
    const startLabel = rules.dayLabel(start, { day: 'numeric', month: 'short' });
    const endLabel = rules.dayLabel(end, { day: 'numeric', month: 'short', year: 'numeric' });
    document.getElementById('week-label').textContent = startLabel + ' – ' + endLabel;

    previousWeek.disabled = week === 0 || isSubmitting || waitingForConfirmation;
    nextWeek.disabled =
      week === Math.floor(rules.DAYS / 7) || isSubmitting || waitingForConfirmation;
    dateBox.replaceChildren();
    for (let i = 0; i < 7; i++) {
      const date = rules.add(start, i);
      const day = days.find((item) => item.date === date);
      const status = day?.status || rules.dateStatus(date, rules.now(), rules.CLOSED_DATES);

      const button = createElement('button', null, 'reserveer-dag');
      button.type = 'button';
      button.append(
        createElement('span', rules.dayLabel(date, { weekday: 'short' }).replace('.', '')),
        createElement('strong', String(rules.parse(date).getUTCDate()))
      );
      // Vermeld bij een gesloten of volle dag waarom de knop uit staat.
      if (!['available', 'request', 'open'].includes(status)) {
        const statusText = createElement('span', labels[status] || '—');
        statusText.dataset.status = status;
        button.append(statusText);
      }
      button.setAttribute(
        'aria-label',
        rules.dayLabel(date) + ', ' + (labels[status] || 'Niet beschikbaar')
      );
      button.setAttribute('aria-pressed', String(selectedDate === date));
      button.disabled = isSubmitting || waitingForConfirmation || !canSelect(status);
      button.dataset.date = date;
      button.addEventListener('click', function () {
        chooseDate(date);
      });
      dateBox.append(button);
    }
  }

  function renderTimes() {
    const labels = {
      available: 'Beschikbaar',
      request: 'Aan te vragen',
      full: 'Volgeboekt',
      past: 'Verstreken',
      closed: 'Gesloten',
      far: 'Niet mogelijk',
      invalid: 'Niet mogelijk',
      unknown: 'Onbekend'
    };

    timeBox.replaceChildren();
    document.getElementById('gekozen-datum').textContent = selectedDate
      ? rules.dayLabel(selectedDate)
      : 'Selecteer eerst een open dag.';
    const day = days.find((item) => item.date === selectedDate);
    if (!day) {
      return;
    }
    for (const slot of day.slots) {
      const label = labels[slot.status] || 'Niet mogelijk';
      const button = createElement('button', null, 'reserveer-slot');
      button.type = 'button';
      button.append(createElement('strong', slot.time));
      if (!canSelect(slot.status)) {
        const statusText = createElement('span', label);
        statusText.dataset.status = slot.status;
        button.append(statusText);
      }
      button.setAttribute('aria-label', slot.time + ', ' + label);
      button.setAttribute('aria-pressed', String(slot.time === selectedTime));
      button.disabled = isSubmitting || waitingForConfirmation || !canSelect(slot.status);
      button.addEventListener('click', function () {
        chooseTime(slot.time);
      });
      timeBox.append(button);
    }
  }

  function submitLabel() {
    if (isSubmitting) {
      return 'Even geduld…';
    }
    if (waitingForConfirmation) {
      return 'Controleer mijn reservering';
    }
    if (mode === 'live') {
      return 'Bevestig reservering';
    }
    return 'Mail mijn aanvraag';
  }

  // 4. Werk het formulier bij als de gast een keuze maakt.
  function render() {
    updateGroupButtons();
    renderWeek();
    renderTimes();

    const hasSelection = selectedDate !== '' && selectedTime !== '';
    contactFields.hidden = !hasSelection;
    submitButton.disabled = !hasSelection || isSubmitting || !['live', 'static'].includes(mode);
    if (hasSelection) {
      document.getElementById('reserveer-overzicht').textContent =
        numberOfPeople() +
        (numberOfPeople() === 1 ? ' persoon' : ' personen') +
        ' · ' +
        rules.dayLabel(selectedDate, { day: 'numeric', month: 'long' }) +
        ' · ' +
        selectedTime +
        ' uur';
      submitButton.textContent = submitLabel();
      document.getElementById('reserveer-voorwaarden').textContent =
        mode === 'live'
          ? 'Je tafel wordt direct geboekt. Je krijgt hier een reserveringsnummer.'
          : 'Je mailprogramma opent met een kant-en-klaar bericht. ' +
            'Druk daar op verzenden. Je tafel staat vast zodra wij je aanvraag bevestigen.';
    }
    peopleSelect.disabled = isSubmitting || waitingForConfirmation;
    for (const input of contactInputs) {
      input.disabled = isSubmitting || waitingForConfirmation;
    }
    retryButton.hidden = mode !== 'error';
  }

  function selectAvailableDay() {
    const selected = days.find((day) => day.date === selectedDate);
    if (!selected || !canSelect(selected.status)) {
      const firstOption = days.find((day) => canSelect(day.status));
      selectedDate = firstOption?.date || '';
      selectedTime = '';
      return;
    }

    const chosenSlot = selected.slots.find((slot) => slot.time === selectedTime);
    if (!chosenSlot || !canSelect(chosenSlot.status)) {
      selectedTime = '';
    }
  }

  // 5. Laad steeds één week. Een ouder antwoord mag een nieuwere keuze niet overschrijven.
  async function loadWeek() {
    loadId++;
    const currentLoad = loadId;
    if (peopleSelect.value === 'large') {
      updateGroupButtons();
      largeGroupHelp.hidden = false;
      bookingOptions.hidden = true;
      return;
    }
    largeGroupHelp.hidden = true;
    bookingOptions.hidden = false;
    days = [];
    mode = 'loading';
    setError('');
    setMessage('Beschikbaarheid wordt gecontroleerd…');
    render();

    // Op GitHub Pages kan de gast meteen een e-mailaanvraag doen.
    if (!rules.LIVE_SERVER) {
      mode = 'static';
      days = getRequestDays();
      setMessage('Je hebt daarna twee uur de tijd om te eten.');
      selectAvailableDay();
      if (!selectedDate) {
        setMessage('Geen open dagen in deze week. Kies een andere week of bel ons.', true);
      }
      render();
      return;
    }

    try {
      const url = new URL('availability', apiBase);
      url.searchParams.set('start', startOfWeek());
      url.searchParams.set('people', numberOfPeople());
      const data = await fetchJson(url, { signal: AbortSignal.timeout(6000) });
      if (currentLoad !== loadId) {
        return;
      }
      serverHasResponded = true;
      if (data.today !== today) {
        today = data.today;
        week = firstWeek();
        selectedDate = '';
        selectedTime = '';
        return loadWeek();
      }
      if (!data.configured) {
        mode = 'static';
        days = data.days;
        setMessage(
          'Live beschikbaarheid is nog niet ingesteld. ' +
            'Je kunt een reserveringsaanvraag mailen; wij bevestigen of er plek is.'
        );
      } else {
        mode = 'live';
        days = data.days;
        setMessage(
          'Beschikbaarheid voor ' +
            numberOfPeople() +
            (numberOfPeople() === 1 ? ' persoon.' : ' personen.') +
            ' Je tafel wordt bij bevestiging opnieuw gecontroleerd.'
        );
      }
    } catch {
      if (currentLoad !== loadId) {
        return;
      }
      // Als de server nog nooit heeft geantwoord, kan de gast een aanvraag mailen.
      if (!serverHasResponded) {
        mode = 'static';
        days = getRequestDays();
        setMessage(
          'Live beschikbaarheid is niet gekoppeld. ' +
            'De getoonde tijden zijn alleen mogelijke aanvraagtijden; bel of mail voor bevestiging.'
        );
      } else {
        mode = 'error';
        days = [];
        setMessage(
          'Beschikbaarheid kan nu niet worden opgehaald. Probeer opnieuw of bel +31 6 24 87 28 56.',
          true
        );
      }
    }
    selectAvailableDay();
    if (!selectedDate && ['live', 'static'].includes(mode)) {
      setMessage('Geen passende momenten in deze week. Kies een andere week of bel ons.', true);
    }
    render();
  }

  function changeWeek(offset) {
    week += offset;
    selectedDate = '';
    selectedTime = '';
    requestId = null;
    waitingForConfirmation = false;
    loadWeek();
  }

  // 6. Aanvraag per e-mail of bevestiging op het scherm
  function showDone(title, body) {
    confirmation.replaceChildren(
      createElement('h3', title, 'formulier__klaar-titel'),
      createElement('p', body)
    );
    confirmation.hidden = false;
    confirmation.focus();
  }

  function emailRequest(payload) {
    const date = rules.dayLabel(payload.date);
    const subject =
      'Reserveringsaanvraag: ' +
      payload.people +
      ' personen op ' +
      date +
      ' om ' +
      payload.time;
    const body = [
      'Hallo Seefi Restaurant,',
      '',
      'Ik wil graag een tafel reserveren.',
      'Naam: ' + payload.name,
      'Datum: ' + date,
      'Tijd: ' + payload.time,
      'Aantal personen: ' + payload.people,
      'Telefoon: ' + (payload.phone || '-'),
      'Opmerking: ' + (payload.note || '-')
    ].join('\r\n');
    const href =
      'mailto:seefi_restaurant@hotmail.nl?subject=' +
      encodeURIComponent(subject) +
      '&body=' +
      encodeURIComponent(body);
    showDone(
      'Nog één stap: verzend de mail',
      'Je bericht staat klaar in je mailprogramma. ' +
        'Je tafel is nog niet gereserveerd: dat is hij zodra wij je aanvraag bevestigen. ' +
        'Opende er niets? Kopieer het bericht hieronder of bel ons.'
    );
    const messageField = createElement('textarea', null, 'formulier__kopie');
    messageField.readOnly = true;
    messageField.rows = 9;
    messageField.value =
      'Aan: seefi_restaurant@hotmail.nl\nOnderwerp: ' + subject + '\n\n' + body;
    messageField.setAttribute('aria-label', 'Je reserveringsaanvraag');
    const actions = createElement('div', null, 'knoppen');
    const copyButton = createElement('button', 'Kopieer bericht', 'knop knop--lijn');
    const mailLink = createElement('a', 'Open e-mail opnieuw', 'knop knop--lijn');
    copyButton.type = 'button';
    mailLink.href = href;
    copyButton.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(messageField.value);
        copyButton.textContent = 'Gekopieerd';
      } catch {
        messageField.select();
        copyButton.textContent = 'Tekst geselecteerd';
      }
    });
    actions.append(copyButton, mailLink);
    confirmation.append(messageField, actions);
    if (typeof meetConversie === 'function') {
      meetConversie('reservation_request_prepared');
    }
    location.href = href;
  }

  // 7. Controleer het formulier voordat de aanvraag de deur uitgaat.
  async function submitReservation(event) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    setError('');
    if (!form.reportValidity()) {
      return;
    }

    const status = rules.slotStatus(
      selectedDate,
      selectedTime,
      rules.now(),
      rules.CLOSED_DATES
    );
    const validChoice = rules.validGroup(numberOfPeople()) && status === 'open';
    if (!waitingForConfirmation && !validChoice) {
      setError('Dit moment is niet meer mogelijk. Kies een ander moment.');
      loadWeek();
      return;
    }

    const payload = {
      date: selectedDate,
      time: selectedTime,
      people: numberOfPeople(),
      name: document.getElementById('naam').value.trim(),
      phone: document.getElementById('telefoon').value.trim(),
      note: document.getElementById('opmerking').value.trim()
    };
    if (!payload.name) {
      setError('Vul je naam in.');
      document.getElementById('naam').focus();
      return;
    }
    if (
      !/^[+\d\s().-]{6,30}$/.test(payload.phone) ||
      payload.phone.replace(/\D/g, '').length < 6
    ) {
      setError('Vul een geldig telefoonnummer in, zodat we je kunnen bereiken.');
      document.getElementById('telefoon').focus();
      return;
    }
    if (mode === 'static') {
      emailRequest(payload);
      return;
    }
    if (mode !== 'live') {
      return;
    }
    // Na een verbindingsfout moet dezelfde aanvraag hetzelfde nummer houden.
    if (!requestId) {
      requestId = rules.createRequestId();
    }
    await bookTable(payload);
  }

  async function bookTable(payload) {
    payload.requestId = requestId;
    isSubmitting = true;
    render();
    try {
      const data = await fetchJson(new URL('reservations', apiBase), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000)
      });
      showDone(
        'Je tafel is gereserveerd!',
        payload.people +
          (payload.people === 1 ? ' persoon' : ' personen') +
          ' · ' +
          rules.dayLabel(payload.date) +
          ' om ' +
          payload.time +
          '. Je reserveringsnummer: ' +
          data.reference +
          '.'
      );
      confirmation.append(
        createElement('p', 'Bewaar dit nummer. Voor wijzigingen of annuleringen: '),
        phoneLink()
      );
      form.hidden = true;
      if (typeof meetConversie === 'function') {
        meetConversie('reservation_confirmed');
      }
    } catch (error) {
      if (error.status === 409) {
        requestId = null;
        waitingForConfirmation = false;
        selectedTime = '';
        await loadWeek();
        setMessage(error.message, true);
      } else if (error.status && error.status < 500) {
        setError(error.message);
        requestId = null;
        waitingForConfirmation = false;
      } else {
        waitingForConfirmation = true;
        setError(
          'We konden de bevestiging niet ophalen. ' +
            'Klik nogmaals met dezelfde gegevens om de bestaande aanvraag te controleren, of bel ons.'
        );
      }
    } finally {
      isSubmitting = false;
      render();
    }
  }

  // 8. Koppel de knoppen en start de kalender.
  previousWeek.addEventListener('click', () => changeWeek(-1));
  nextWeek.addEventListener('click', () => changeWeek(1));
  peopleSelect.addEventListener('change', function () {
    selectedTime = '';
    requestId = null;
    waitingForConfirmation = false;
    loadWeek();
  });
  retryButton.addEventListener('click', loadWeek);

  for (const input of contactInputs) {
    input.addEventListener('input', function () {
      if (!waitingForConfirmation) {
        requestId = null;
      }
    });
  }

  form.addEventListener('submit', submitReservation);
  form.hidden = false;
  week = firstWeek();

  // Een link met bijvoorbeeld ?datum=2027-01-10 kan alvast een dag kiezen.
  const requestedDate = new URLSearchParams(location.search).get('datum');
  if (
    requestedDate &&
    rules.dateStatus(requestedDate, rules.now(), rules.CLOSED_DATES) === 'open'
  ) {
    const millisecondsPerWeek = 7 * 24 * 60 * 60 * 1000;
    week = Math.floor((rules.parse(requestedDate) - rules.parse(today)) / millisecondsPerWeek);
    selectedDate = requestedDate;
  }
  loadWeek();
}

startReservationForm();
