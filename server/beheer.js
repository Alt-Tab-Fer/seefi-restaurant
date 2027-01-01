'use strict';

// Alleen voor het besloten overzicht op /beheer.
async function startAdminPage() {
  const rules = window.SeefiRules;

  function createElement(tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  let configured = false;
  let loadId = 0;
  let requestId = null;
  let submitting = false;

  // 1. Gegevens opvragen of doorgeven aan de server.
  async function requestJson(url, data) {
    const options = { cache: 'no-store' };
    if (data) {
      options.method = 'POST';
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(data);
    }
    const response = await fetch(url, options);
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.message || 'Onbekende fout');
    }
    return result;
  }

  // 2. Reserveringen tonen en annuleren.
  async function loadBookings() {
    document.getElementById('list-feedback').textContent = 'Bezig met laden…';
    try {
      const data = await requestJson(
        '/api/admin/reservations?start=' +
          encodeURIComponent(document.getElementById('view-date').value)
      );
      configured = data.configured;
      document.getElementById('admin-status').textContent = configured
        ? 'Online reserveren actief · ' + data.tables.length + ' tafels geconfigureerd'
        : 'Online reserveren staat uit. Vul de tafelcapaciteit en het beheerwachtwoord in.';
      const list = document.getElementById('bookings');
      list.replaceChildren();
      document.getElementById('list-feedback').textContent =
        data.items.length + ' reservering(en)';
      for (const booking of data.items) {
        list.append(createBookingCard(booking));
      }
    } catch (error) {
      document.getElementById('list-feedback').textContent = error.message;
    }
  }

  function createBookingCard(booking) {
    const source = booking.source === 'phone' ? 'Telefonisch' : 'Online';
    const status = booking.status === 'confirmed' ? 'Bevestigd' : 'Geannuleerd';
    const card = createElement('article', '', 'admin-booking');
    card.dataset.status = booking.status;
    card.append(
      createElement('h3', rules.dayLabel(booking.date) + ' · ' + booking.time),
      createElement(
        'p',
        booking.people + ' personen · Tafel ' + booking.table_id + ' · ' + booking.name
      ),
      createElement('p', booking.phone || 'Geen telefoonnummer', 'admin-caption'),
      createElement('p', booking.note || 'Geen opmerking', 'admin-caption'),
      createElement('p', booking.reference + ' · ' + source + ' · ' + status, 'admin-caption')
    );
    if (booking.status === 'confirmed') {
      const actions = createElement('div', '', 'admin-actions');
      const cancelButton = createElement('button', 'Annuleer reservering', 'knop knop--lijn');
      cancelButton.type = 'button';
      cancelButton.addEventListener('click', async () => {
        if (!confirm('Reservering ' + booking.reference + ' annuleren?')) {
          return;
        }
        cancelButton.disabled = true;
        try {
          await requestJson('/api/admin/cancel', { reference: booking.reference });
          await Promise.all([loadBookings(), loadTimes()]);
        } catch (error) {
          document.getElementById('list-feedback').textContent = error.message;
          cancelButton.disabled = false;
        }
      });
      actions.append(cancelButton);
      card.append(actions);
    }
    return card;
  }

  // 3. Beschikbare tijden voor een telefonische reservering.
  async function loadTimes() {
    loadId++;
    const id = loadId;
    const timeSelect = document.getElementById('time');
    const previousTime = timeSelect.value;
    timeSelect.replaceChildren(createElement('option', 'Kies een tijd'));
    timeSelect.firstChild.value = '';
    document.getElementById('add').disabled = true;
    const date = document.getElementById('date').value;
    const people = Number(document.getElementById('people').value);
    if (!rules.parse(date) || !rules.validGroup(people)) {
      return;
    }
    if (rules.dateStatus(date) !== 'open') {
      document.getElementById('manual-feedback').textContent =
        'Kies een open datum binnen 30 dagen.';
      return;
    }
    try {
      const data = await requestJson('/api/availability?start=' + date + '&people=' + people);
      if (id !== loadId) {
        return;
      }
      if (!configured || !data.configured) {
        document.getElementById('manual-feedback').textContent =
          'Tafelcapaciteit is nog niet ingesteld.';
        return;
      }
      const day = data.days[0];
      for (const slot of day.slots) {
        let label = slot.time;
        if (slot.status === 'full') {
          label += ' — volgeboekt';
        } else if (slot.status !== 'available') {
          label += ' — niet mogelijk';
        }
        const option = createElement('option', label);
        option.value = slot.time;
        option.disabled = slot.status !== 'available';
        timeSelect.append(option);
      }
      if (
        Array.from(timeSelect.options).some(
          (option) => option.value === previousTime && !option.disabled
        )
      ) {
        timeSelect.value = previousTime;
      }
      document.getElementById('manual-feedback').textContent =
        day.status === 'available' ? '' : 'Geen passende tafel op deze datum.';
      document.getElementById('add').disabled = day.status !== 'available' || submitting;
    } catch (error) {
      if (id === loadId) {
        document.getElementById('manual-feedback').textContent = error.message;
      }
    }
  }

  // 4. Telefonische reservering opslaan.
  async function addBooking(event) {
    event.preventDefault();
    if (!configured || submitting) {
      return;
    }
    if (!requestId) {
      requestId = rules.createRequestId();
    }
    const payload = {
      date: document.getElementById('date').value,
      people: Number(document.getElementById('people').value),
      time: document.getElementById('time').value,
      name: document.getElementById('name').value,
      phone: document.getElementById('phone').value,
      note: document.getElementById('note').value,
      requestId
    };
    submitting = true;
    document.getElementById('add').disabled = true;
    try {
      const booking = await requestJson('/api/admin/reservations', payload);
      requestId = null;
      document.getElementById('name').value = '';
      document.getElementById('phone').value = '';
      document.getElementById('note').value = '';
      await Promise.all([loadBookings(), loadTimes()]);
      document.getElementById('manual-feedback').textContent =
        'Toegevoegd: ' + booking.reference;
    } catch (error) {
      await loadTimes();
      document.getElementById('manual-feedback').textContent = error.message;
    } finally {
      submitting = false;
      document.getElementById('add').disabled =
        !configured ||
        !Array.from(document.getElementById('time').options).some(
          (option) => option.value && !option.disabled
        );
    }
  }

  // 5. Begin met de datum van vandaag.
  const today = rules.now().date;
  document.getElementById('view-date').value = today;
  document.getElementById('date').min = today;
  document.getElementById('date').max = rules.add(today, rules.DAYS);
  document.getElementById('date').value = today;
  document.getElementById('view-date').addEventListener('change', loadBookings);
  document
    .getElementById('refresh')
    .addEventListener('click', () => Promise.all([loadBookings(), loadTimes()]));

  for (const id of ['date', 'people', 'time', 'name', 'phone', 'note']) {
    document.getElementById(id).addEventListener('change', function () {
      requestId = null;
      if (id === 'date' || id === 'people') {
        loadTimes();
      }
    });
  }

  document.getElementById('manual').addEventListener('submit', addBooking);

  await loadBookings();
  await loadTimes();
}

startAdminPage();
