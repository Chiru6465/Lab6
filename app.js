
'use strict';

/* ============================================================
   DOM REFERENCES
   ============================================================ */
const locationSelect = document.getElementById('location-select');
const geoBtn         = document.getElementById('geo-btn');
const searchBtn      = document.getElementById('search-btn');
const errorMsg       = document.getElementById('error-msg');
const errorText      = document.getElementById('error-text');
const loadingEl      = document.getElementById('loading');
const dashboard      = document.getElementById('dashboard');
const locationName   = document.getElementById('location-name');

/* Current coordinates (populated by select or geolocation) */
let currentLat = null;
let currentLng = null;
let currentLocationLabel = '';

/* ============================================================
   EVENT LISTENERS
   ============================================================ */

/* Selecting from dropdown pre-loads coordinates */
locationSelect.addEventListener('change', () => {
  const val = locationSelect.value;
  if (!val) {
    currentLat = null;
    currentLng = null;
    currentLocationLabel = '';
    return;
  }
  const [lat, lng] = val.split(',').map(Number);
  currentLat = lat;
  currentLng = lng;
  // Label = the text of the selected option
  currentLocationLabel = locationSelect.options[locationSelect.selectedIndex].text;
  hideError();
});

/* Geolocation button */
geoBtn.addEventListener('click', () => {
  if (!navigator.geolocation) {
    showError('Geolocation is not supported by your browser.');
    return;
  }

  geoBtn.disabled = true;
  geoBtn.querySelector('span:last-child').textContent = 'Locating…';
  hideError();

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      currentLat = pos.coords.latitude;
      currentLng = pos.coords.longitude;
      currentLocationLabel = `${currentLat.toFixed(4)}°, ${currentLng.toFixed(4)}°`;
      // Clear the select so it doesn't conflict
      locationSelect.value = '';

      geoBtn.disabled = false;
      geoBtn.querySelector('span:last-child').textContent = 'Detect Location';
      hideError();
    },
    (err) => {
      geoBtn.disabled = false;
      geoBtn.querySelector('span:last-child').textContent = 'Detect Location';
      switch (err.code) {
        case err.PERMISSION_DENIED:
          showError('Location access denied. Please allow location in your browser settings.');
          break;
        case err.POSITION_UNAVAILABLE:
          showError('Location information is unavailable.');
          break;
        case err.TIMEOUT:
          showError('Location request timed out. Please try again.');
          break;
        default:
          showError('An unknown error occurred while retrieving your location.');
      }
    },
    { timeout: 10000 }
  );
});

/* Search button */
searchBtn.addEventListener('click', handleSearch);

/* ============================================================
   SEARCH HANDLER
   ============================================================ */
async function handleSearch() {
  hideError();

  if (currentLat === null || currentLng === null) {
    showError('Please select a location from the list or use "Detect Location" first.');
    return;
  }

  hideError(); // double-clear before async work begins
  showLoading(true);

  try {
    const today    = getDateString(0);
    const tomorrow = getDateString(1);

    const [todayData, tomorrowData] = await Promise.all([
      fetchSolarData(currentLat, currentLng, today),
      fetchSolarData(currentLat, currentLng, tomorrow)
    ]);

    populateDashboard(todayData, tomorrowData, today, tomorrow);
  } catch (err) {
    showError(err.message || 'Failed to retrieve solar data. Please try again.');
  } finally {
    showLoading(false);
  }
}

/* ============================================================
   API CALL
   ============================================================ */
async function fetchSolarData(lat, lng, date) {
  const url = `https://api.sunrisesunset.io/json?lat=${lat}&lng=${lng}&date=${date}`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Network error: ${response.status} ${response.statusText}`);
  }

  const json = await response.json();

  if (json.status !== 'OK') {
    throw new Error(`API error: ${json.status || 'Unknown error'}. Please check your request and try again.`);
  }

  return json.results;
}

/* ============================================================
   POPULATE DASHBOARD
   ============================================================ */
function populateDashboard(today, tomorrow, todayDate, tomorrowDate) {
  // Always hide any error on successful data load
  hideError();

  // Update location label
  locationName.textContent = currentLocationLabel;

  // Today
  setText('today-date',       formatDisplayDate(todayDate));
  setVal('today-sunrise',     today.sunrise);
  setVal('today-sunset',      today.sunset);
  setVal('today-dawn',        today.dawn);
  setVal('today-dusk',        today.dusk);
  setVal('today-solar-noon',  today.solar_noon);
  setVal('today-day-length',  today.day_length);
  setVal('today-timezone',    today.timezone);

  // Tomorrow
  setText('tomorrow-date',    formatDisplayDate(tomorrowDate));
  setVal('tmrw-sunrise',      tomorrow.sunrise);
  setVal('tmrw-sunset',       tomorrow.sunset);
  setVal('tmrw-dawn',         tomorrow.dawn);
  setVal('tmrw-dusk',         tomorrow.dusk);
  setVal('tmrw-solar-noon',   tomorrow.solar_noon);
  setVal('tmrw-day-length',   tomorrow.day_length);
  setVal('tmrw-timezone',     tomorrow.timezone);

  // Animate cards back in
  animateCards();
}

/* Set a value field with the "populated" highlight class */
function setVal(id, value) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = value || '—';
  if (value) {
    el.classList.add('populated');
  } else {
    el.classList.remove('populated');
  }
}

/* Set a non-value text element */
function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value || '—';
}

/* ============================================================
   UTILITIES
   ============================================================ */

/** Returns a YYYY-MM-DD date string offset by `days` from today */
function getDateString(days = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm   = String(d.getMonth() + 1).padStart(2, '0');
  const dd   = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Formats YYYY-MM-DD → "Wednesday, April 23, 2025" */
function formatDisplayDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

/* ============================================================
   UI STATE HELPERS
   ============================================================ */

function showError(msg) {
  errorText.textContent = msg;
  errorMsg.hidden = false;
}

function hideError() {
  errorMsg.hidden = true;
}

function showLoading(visible) {
  if (visible) hideError(); // always clear error when a new request starts
  loadingEl.hidden = !visible;
  searchBtn.disabled = visible;
  geoBtn.disabled = visible;
}

function animateCards() {
  const cards = document.querySelectorAll('.day-card');
  cards.forEach((card, i) => {
    card.style.opacity = '0';
    card.style.transform = 'translateY(16px)';
    requestAnimationFrame(() => {
      setTimeout(() => {
        card.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
        card.style.opacity = '1';
        card.style.transform = 'translateY(0)';
      }, i * 120);
    });
  });
}