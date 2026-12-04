/**
 * Bookstore - Pickup Counter (v1)
 * Lives in its own Google Sheet ("Pickup Counter") on the shared supplies account.
 *
 * ORDER OF OPERATIONS (details in README.md):
 *   1. Change PIN below to the team PIN (digits only). Do this in the Apps Script editor ONLY.
 *      The copy of this file on GitHub must keep 'CHANGE-ME', because the repo is public.
 *   2. Run setup()                -> builds the Log, Daily Totals, Weekly Totals, Busiest Hours,
 *                                    Other Notes and About tabs
 *   3. Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone)
 *   4. Paste the /exec URL into pickupCounter/config.js. The PIN never goes in any page.
 *
 * HOW IT WORKS
 *   - Every tap on the counter page adds one row to Log (a "x2" tap is one row with qty 2).
 *   - The counter page saves taps on the device first and sends them in small batches, so a slow
 *     connection never slows anyone down. Each tap has an id, so a retry can't double count.
 *   - "Undo last entry" deletes that one row.
 *   - Paper tally sheets (print.html) are typed in later on enter.html. Those rows keep the date
 *     and hour written on the sheet and say "paper" in the device column.
 *   - Totals tabs are formulas over Log. Weeks start on Monday.
 *   - Counts only. No names, order numbers or customer details are stored. The optional
 *     note on "Other" is short free text; the page asks staff not to put names in it.
 */

// ---- EDIT THIS (in the Apps Script editor, never in the GitHub copy) --------
const PIN = 'CHANGE-ME';
// -----------------------------------------------------------------------------

const TZ = 'America/Denver';
const MAX_QTY = 50;             // one entry can't be more than this
const MAX_OPS = 200;            // per request
const MAX_NOTE = 80;            // characters kept from an "Other" note
const BAD_PIN_LIMIT = 15;       // wrong PINs allowed per 10 minutes before everything locks briefly
const PAPER_DAYS = 14;          // a paper tally sheet can be entered up to this many days later
const HEADER = ['timestamp', 'date', 'week_of', 'hour', 'item', 'qty', 'key', 'entry_id', 'device', 'note'];
const COL_ID = 8;               // entry_id column (1-based)

// Keep in sync with pickupCounter/config.js. The key is what the pages send; the label is what the sheet shows.
const ITEMS = {
  insite:    'Pickup · Insite order',
  special:   'Pickup · Special order',
  dept:      'Pickup · Department order',
  preorder:  'Pickup · Preorder',
  question:  'Question',
  ramtech:   'RamTech',
  returns:   'Return / exchange',
  not_ready: 'Not ready / not found',
  other:     'Other'
};
const NOTE_KEYS = { other: true };   // only these keys keep a note

/* ============================ ONE-TIME SETUP ============================== */

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName('Log')) {
    throw new Error('Setup has already been run (a Log tab exists). Delete it first if you really want to start over.');
  }
  ss.setSpreadsheetTimeZone(TZ);
  const starter = ss.getSheets()[0];

  const log = ss.insertSheet('Log');
  log.getRange(1, 1, 1, HEADER.length).setValues([HEADER]).setFontWeight('bold');
  log.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
  log.getRange('B:C').setNumberFormat('@');   // dates as yyyy-mm-dd text so they group and sort cleanly
  log.getRange('J:J').setNumberFormat('@');
  log.setFrozenRows(1);
  log.setColumnWidths(1, HEADER.length, 130);
  log.setColumnWidth(5, 220);
  log.setColumnWidth(10, 300);

  const daily = ss.insertSheet('Daily Totals');
  daily.getRange('A1').setFormula(
    '=IFERROR(QUERY(Log!A:J, "select B, sum(F) where B is not null group by B pivot E order by B desc label B \'Date\'", 1), "No entries yet")');
  daily.setFrozenRows(1); daily.setFrozenColumns(1);

  const weekly = ss.insertSheet('Weekly Totals');
  weekly.getRange('A1').setFormula(
    '=IFERROR(QUERY(Log!A:J, "select C, sum(F) where C is not null group by C pivot E order by C desc label C \'Week of (Mon)\'", 1), "No entries yet")');
  weekly.setFrozenRows(1); weekly.setFrozenColumns(1);

  const hours = ss.insertSheet('Busiest Hours');
  hours.getRange('A1').setFormula(
    '=IFERROR(QUERY(Log!A:J, "select D, sum(F) where D is not null group by D pivot E order by D label D \'Hour (0-23)\'", 1), "No entries yet")');
  hours.getRange('A1').setNote('All time, by the hour of the day the tap was made. 13 = 1:00-1:59 pm.');
  hours.setFrozenRows(1); hours.setFrozenColumns(1);

  const notes = ss.insertSheet('Other Notes');
  notes.getRange('A1').setFormula(
    '=IFERROR(QUERY(Log!A:J, "select A, F, J where J <> \'\' order by A desc label A \'When\', F \'Qty\', J \'Note\'", 1), "No notes yet")');
  notes.getRange('A:A').setNumberFormat('yyyy-mm-dd h:mm am/pm');
  notes.setColumnWidth(1, 170); notes.setColumnWidth(3, 400);
  notes.setFrozenRows(1);

  const about = ss.insertSheet('About');
  about.getRange(1, 1, 9, 1).setValues([
    ['Bookstore - Pickup Counter'],
    ['Owner: the shared supplies Google account. Backup editors should be added under Share.'],
    ['Log tab: one row per tap from the counter page. qty is how many that tap counted. Do not sort, insert or type in it.'],
    ['Daily Totals and Weekly Totals: formulas over Log, newest first. Weeks start Monday. Do not type in them.'],
    ['Busiest Hours: all-time totals by hour of the day. Use it for staffing the counter.'],
    ['Other Notes: the optional notes typed after an "Other" tap, newest first. Read them to spot a button worth adding.'],
    ['To total anything else: File > Download > Microsoft Excel, or make a pivot table from Log on a new tab.'],
    ['Counts only. No names, order numbers or customer details belong here. Times are Mountain Time (' + TZ + ').'],
    ['Setup steps and troubleshooting: see pickupCounter/README.md in the toolkit repo.']
  ]);
  about.getRange('A1').setFontWeight('bold').setFontSize(14);
  about.setColumnWidth(1, 900);

  if (starter.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(starter);
  ss.setActiveSheet(daily);
  ss.toast('Setup complete.', 'Pickup Counter', 8);
}

/* ============================ WEB ENDPOINT ================================ */

function doGet() {
  return json_({ ok: true, message: 'Pickup Counter endpoint is running' });
}

/**
 * POST bodies (sent as text/plain JSON), all need { pin }:
 *   { action: 'check' }                                          is the PIN right?
 *   { action: 'log', device, source?, ops: [ {op:'add', id, key, qty, at, note?} | {op:'undo', id} ] }
 *     source: 'paper' marks entries typed in from a paper sheet (older times allowed, see PAPER_DAYS)
 *   { action: 'summary', date: 'yyyy-mm-dd' }                    totals for that day and its week
 */
function doPost(e) {
  try {
    if (PIN === 'CHANGE-ME') return json_({ ok: false, error: 'server not configured' });
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    const pinCheck = checkPin_(body.pin);
    if (pinCheck) return json_({ ok: false, error: pinCheck });

    if (body.action === 'check')   return json_({ ok: true });
    if (body.action === 'summary') return json_(summary_(body.date));
    if (body.action === 'log') {
      const lock = LockService.getScriptLock();
      lock.waitLock(15000);
      try { return json_(log_(body)); } finally { lock.releaseLock(); }
    }
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function checkPin_(pin) {
  const cache = CacheService.getScriptCache();
  const bad = Number(cache.get('badPins') || 0);
  if (bad >= BAD_PIN_LIMIT) return 'locked';
  if (String(pin || '') === PIN) return null;
  cache.put('badPins', String(bad + 1), 600);
  return 'bad pin';
}

/** Short, single-line note that can't be read as a formula. */
function cleanNote_(s) {
  let t = String(s || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE);
  if (/^[=+\-@]/.test(t)) t = "'" + t;
  return t;
}

function log_(body) {
  const ops = Array.isArray(body.ops) ? body.ops.slice(0, MAX_OPS) : [];
  const paper = body.source === 'paper';
  const device = ((paper ? 'paper-' : '') + String(body.device || '')).slice(0, 20);
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Log');

  // Recent ids, so a resent batch doesn't double count.
  const last = sh.getLastRow();
  const look = Math.min(1500, Math.max(0, last - 1));
  const recentIds = look ? sh.getRange(last - look + 1, COL_ID, look, 1).getValues().map(r => String(r[0])) : [];
  const seen = {};
  recentIds.forEach(id => { seen[id] = true; });

  const rows = [];
  const undos = [];
  const rejected = [];
  const now = new Date();
  ops.forEach(o => {
    const id = String(o.id || '').slice(0, 40);
    if (!id) return;
    if (o.op === 'undo') {
      const pendingIdx = rows.findIndex(r => r[COL_ID - 1] === id);   // added and undone in the same batch
      if (pendingIdx >= 0) rows.splice(pendingIdx, 1); else undos.push(id);
      return;
    }
    if (o.op !== 'add' || seen[id]) return;
    const key = String(o.key);
    const label = ITEMS[key];
    const qty = Math.floor(Number(o.qty));
    if (!label || !(qty >= 1 && qty <= MAX_QTY)) { rejected.push(id); return; }
    let at = new Date(o.at);
    if (paper) {
      // A paper sheet must keep the time written on it: reject it rather than move it to today.
      if (isNaN(at.getTime()) || at - now > 5 * 6e4 || now - at > PAPER_DAYS * 864e5) { rejected.push(id); return; }
      if (at > now) at = now;
    } else if (isNaN(at.getTime()) || at > now || now - at > 2 * 864e5) {
      at = now;   // trust the device's tap time unless it is in the future or more than 2 days old
    }
    const note = NOTE_KEYS[key] ? cleanNote_(o.note) : '';
    rows.push([at, ymd_(at), ymd_(mondayOf_(at)), Number(Utilities.formatDate(at, TZ, 'H')), label, qty, key, id, device, note]);
    seen[id] = true;
  });

  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEADER.length).setValues(rows);

  let undone = 0;
  if (undos.length) {
    const end = sh.getLastRow();
    const n = Math.min(3000, Math.max(0, end - 1));
    if (n) {
      const ids = sh.getRange(end - n + 1, COL_ID, n, 1).getValues();
      const want = {};
      undos.forEach(id => { want[id] = true; });
      for (let i = ids.length - 1; i >= 0; i--) {          // bottom up so row numbers stay valid
        if (want[String(ids[i][0])]) { sh.deleteRow(end - n + 1 + i); undone++; }
      }
    }
  }
  return { ok: true, added: rows.length, undone: undone, rejected: rejected };
}

function summary_(dateStr) {
  const today = ymd_(new Date());
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? String(dateStr) : today;
  const p = day.split('-').map(Number);
  const monday = ymd_(mondayOf_(new Date(Date.UTC(p[0], p[1] - 1, p[2], 18))));   // 18:00 UTC = midday Mountain

  const out = { ok: true, date: day, today: today, weekOf: monday, day: {}, week: {}, byDay: {}, byHour: {},
                byDayHour: {}, notes: [], updatedAt: new Date().toISOString() };
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Log');
  const last = sh.getLastRow();

  // Log is in time order, so read backward in blocks until we pass the start of the week.
  const BLOCK = 2000;
  let end = last;
  while (end >= 2) {
    const start = Math.max(2, end - BLOCK + 1);
    const vals = sh.getRange(start, 1, end - start + 1, HEADER.length).getValues();
    let passed = false;
    for (let i = vals.length - 1; i >= 0; i--) {
      const d = String(vals[i][1]);
      if (d < monday) {
        // keep scanning this block: late batches can be out of order. Paper rows are added long
        // after their date, so they don't mean we've reached the start of the week.
        if (String(vals[i][8]).indexOf('paper') !== 0) passed = true;
        continue;
      }
      if (d > day) continue;
      const key = String(vals[i][6]);
      const qty = Number(vals[i][5]) || 0;
      const ts = vals[i][0];
      let h = vals[i][3];
      if (h === '' && ts instanceof Date) h = Number(Utilities.formatDate(ts, TZ, 'H'));
      out.week[key] = (out.week[key] || 0) + qty;
      out.byDay[d] = out.byDay[d] || {};
      out.byDay[d][key] = (out.byDay[d][key] || 0) + qty;
      if (h !== '') {
        out.byDayHour[d] = out.byDayHour[d] || {};
        out.byDayHour[d][h] = (out.byDayHour[d][h] || 0) + qty;
      }
      if (d === day) {
        out.day[key] = (out.day[key] || 0) + qty;
        if (h !== '') out.byHour[h] = (out.byHour[h] || 0) + qty;
        const note = String(vals[i][9] || '');
        if (note) out.notes.push({ at: ts instanceof Date ? ts.toISOString() : '', qty: qty, note: note.replace(/^'/, '') });
      }
    }
    if (passed) break;
    end = start - 1;
  }
  out.notes.sort((a, b) => (a.at < b.at ? 1 : -1));        // newest first
  return out;
}

/* ============================ HELPERS ===================================== */

function ymd_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }

/** Monday (Mountain Time) of the week containing d, as a Date at local noon. */
function mondayOf_(d) {
  const s = ymd_(d).split('-').map(Number);
  const local = new Date(Date.UTC(s[0], s[1] - 1, s[2], 12));
  const dow = (local.getUTCDay() + 6) % 7;                 // Monday = 0
  local.setUTCDate(local.getUTCDate() - dow);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 18)); // noon MT
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
