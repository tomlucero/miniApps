/* Pickup Counter - shared settings for log.html (the counter tally page) and index.html (the dashboard). */

// ---- EDIT THESE TWO LINES --------------------------------------------------------
// The Apps Script web app URL (ends in /exec). The PIN does NOT go here: it lives only in the Apps Script.
const PC_ENDPOINT = 'https://script.google.com/macros/s/AKfycbxt6rKOfUk8dPwxS_dYe0OLlfUx4gbRXxoNJvx6hFRElMimSSjfVIIhbuJSdCWdOt_H/exec';
// Optional: the Google Sheet's address, so the dashboard shows an "Open sheet" button. Leave '' to hide it.
const PC_SHEET_URL = 'https://docs.google.com/spreadsheets/d/1dESHHk5WRWxa-Soj_mHXvUnAaJQeVRP6S1DarX9HLjo/edit';
// ---------------------------------------------------------------------------------

// What the buttons count. Keep the keys in sync with ITEMS in Code.gs.
// Changing a label is safe any time. Changing a key starts a new column in the sheet.
// total: true adds a "Total" tile for that group on the dashboard. note: a hint shown under the buttons.
// askNote: true asks for an optional short note after the tap (used by "Other").
const PC_GROUPS = [
  { title: 'In-store pickups', icon: 'fa-store', total: true,
    note: 'Customer picking up 2 orders? Tap 2 first, then the order type.', items: [
    { key: 'insite',  label: 'Insite order',     long: 'Pickup · Insite order',     icon: 'fa-globe' },
    { key: 'special', label: 'Special order',    long: 'Pickup · Special order',    icon: 'fa-star' },
    { key: 'dept',    label: 'Department order', long: 'Pickup · Department order', icon: 'fa-building-columns' },
    { key: 'preorder', label: 'Preorder',        long: 'Pickup · Preorder',         icon: 'fa-calendar-check' }
  ]},
  { title: 'Other at the counter', icon: 'fa-comments', total: true, items: [
    { key: 'question',  label: 'Question',              long: 'Question',              icon: 'fa-circle-question' },
    { key: 'ramtech',   label: 'RamTech',               long: 'RamTech',               icon: 'fa-laptop' },
    { key: 'returns',   label: 'Return / exchange',     long: 'Return / exchange',     icon: 'fa-arrow-right-arrow-left' },
    { key: 'not_ready', label: 'Not ready / not found', long: 'Not ready / not found', icon: 'fa-triangle-exclamation' },
    { key: 'other',     label: 'Other',                 long: 'Other',                 icon: 'fa-ellipsis', askNote: true }
  ]}
];

/* ---------- helpers shared by both pages ---------- */
const PC_PIN_KEY = 'pickupCounter.pin';

function pcItem(key) { for (const g of PC_GROUPS) for (const i of g.items) if (i.key === key) return i; return null; }
function pcLabel(key) { const i = pcItem(key); return i ? i.long : key; }
function pcConfigured() { return /^https:\/\/script\.google\.com\/.+\/exec$/.test(PC_ENDPOINT); }
function pcGetPin() { try { return localStorage.getItem(PC_PIN_KEY) || ''; } catch (e) { return ''; } }
function pcSetPin(p) { try { p ? localStorage.setItem(PC_PIN_KEY, p) : localStorage.removeItem(PC_PIN_KEY); } catch (e) {} }

/** POST to the Apps Script. Resolves to the JSON reply; rejects on network trouble. */
async function pcPost(body, opts) {
  const res = await fetch(PC_ENDPOINT, Object.assign({
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // text/plain avoids a CORS preflight
    body: JSON.stringify(Object.assign({ pin: pcGetPin() }, body))
  }, opts || {}));
  return res.json();
}

/**
 * Shows the PIN screen (an element with id="pinGate" containing #pinForm, #pinInput, #pinMsg)
 * until the server accepts a PIN, then calls onReady(). Remembers the PIN on this device.
 */
function pcPinGate(onReady) {
  const gate = document.getElementById('pinGate');
  const form = document.getElementById('pinForm');
  const input = document.getElementById('pinInput');
  const msg = document.getElementById('pinMsg');
  const show = (text) => { gate.hidden = false; msg.textContent = text || ''; setTimeout(() => input.focus(), 50); };
  const hide = () => { gate.hidden = true; onReady(); };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = input.value.trim();
    if (!pin) return;
    msg.textContent = 'Checking…';
    pcSetPin(pin);
    try {
      const d = await pcPost({ action: 'check' });
      if (d.ok) { input.value = ''; hide(); return; }
      pcSetPin('');
      msg.textContent = d.error === 'locked' ? 'Too many wrong tries. Wait 10 minutes and try again.'
                      : d.error === 'bad pin' ? 'That PIN is not right.'
                      : 'The server said: ' + d.error;
    } catch (err) {
      pcSetPin('');
      msg.textContent = 'Could not reach the server. Check the connection and try again.';
    }
  });

  if (!pcConfigured()) { show('This tool has not been set up yet (no endpoint in config.js).'); form.querySelector('button').disabled = true; return { show }; }
  if (pcGetPin()) hide(); else show();
  return { show: (t) => { pcSetPin(''); show(t); } };
}

/* ---------- paper tally sheet (print.html and enter.html) ---------- */
// Rows on the paper sheet: one per hour, from PC_PAPER_HOURS.first up to and including .last (24-hour clock).
// Either page can change them; the choice is remembered on that device.
const PC_PAPER_HOURS_DEFAULT = { first: 8, last: 17 };   // 8:00 am row through the 5:00 pm row
const PC_PAPER_KEY = 'pickupCounter.paperHours';
function pcPaperHours() {
  try {
    const v = JSON.parse(localStorage.getItem(PC_PAPER_KEY));
    if (v && v.first >= 0 && v.last <= 23 && v.first <= v.last) return v;
  } catch (e) {}
  return Object.assign({}, PC_PAPER_HOURS_DEFAULT);
}
function pcSetPaperHours(v) { try { localStorage.setItem(PC_PAPER_KEY, JSON.stringify(v)); } catch (e) {} }
/** 13 -> "1:00 pm" */
function pcHourLabel(h) { return (h % 12 || 12) + ':00 ' + (h < 12 ? 'am' : 'pm'); }
/** 13 -> "1–2 pm", 11 -> "11 am–12 pm" */
function pcHourRange(h) {
  const a = h % 12 || 12, b = (h + 1) % 12 || 12, pa = h < 12 ? 'am' : 'pm', pb = (h + 1) % 24 < 12 ? 'am' : 'pm';
  return pa === pb ? a + '–' + b + ' ' + pb : a + ' ' + pa + '–' + b + ' ' + pb;
}
