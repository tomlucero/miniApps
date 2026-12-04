# Pickup Counter (pickupCounter)

A one-tap tally for the pickup counter, built the same way as Team Tracking (`orderMetrics/`).

**What it does:** whoever is on the counter taps a big button each time someone is helped:
an **in-store pickup** (Insite order, Special order, Department order or Preorder) or **something else**
(Question, RamTech, Return / exchange, Not ready / not found, Other). Each tap becomes one row in a Google Sheet with the
date and time. The dashboard shows today, the week to date, an hour-by-hour chart and a day × hour
"when are we busy" map for planning counter coverage.

Counts and times only. No names, order numbers or customer details are stored.
"Other" asks for an optional few words (for example "lost & found"), so you can see what's behind it
and add a button if something keeps coming up.

**Where things live**
| Piece | Where |
|---|---|
| The data | Google Sheet **Pickup Counter** on `csubookstore.online.supplies@gmail.com` |
| Tally page `log.html` (counter), dashboard `index.html` (PC), paper sheet `print.html` and `enter.html` | `pickupCounter/` in this repo |
| Settings shared by both pages (endpoint URL, button list) | `pickupCounter/config.js` |
| The brains (saving taps, undo, totals, PIN check) | Apps Script, opened from the sheet: Extensions > Apps Script (`Code.gs` here is the copy) |

Sheet tabs: **Log** (one row per tap, don't edit), **Daily Totals**, **Weekly Totals**, **Busiest Hours**
(all-time totals by hour of day), **Other Notes**, **About**.

---

## Daily use

**Tally page** (`https://tomlucero.github.io/miniApps/pickupCounter/log.html`)
1. Enter the team PIN once. The device remembers it.
2. Tap the button for what just happened. One tap = 1. The small number on each button is this device's count today.
3. **Customer picking up more than one order?** Tap **2**, **3**, **5** or **#** first, then the order type.
   The number only applies to that one tap, then it goes back to 1.
4. **Other:** type a few words (or pick a recent one) and Save, or tap **Skip note**.
5. **Tapped the wrong thing?** **Undo last entry** at the bottom. Tap it again to undo the one before.

The badge at the top right says **✓ All saved** when the sheet has everything. Taps are kept on the
device first, so a dropped connection never loses one: it shows "Offline · 3 waiting" and sends them
when the connection comes back.

Tip: on the counter tablet or phone, open the tally page and use "Add to Home screen" so it opens like an app.

**Dashboard** (`https://tomlucero.github.io/miniApps/pickupCounter/index.html`)
- **Today** and **Week to date** tiles for pickups (each type and a total) and other counter visits.
- **By hour** for the day shown, and **When the counter is busy**: the week as day × hour, darker = busier.
- **"Other" notes** typed on the day shown.
- Refreshes itself every 2 minutes while it shows today. Pick a date to see that day and its week.

**Paper backup** (for someone who can't use the tally page: no device, no PIN, or it's down)
1. Print blank sheets from **Paper sheet** on the dashboard (`print.html`). Pick the first and last hour rows first; it prints landscape on one page.
2. At the counter: one tally mark per customer, in the row for the hour it happened. Other gets a few words in the notes column.
3. Later, on a computer: dashboard > **Enter paper sheet** (`enter.html`). Pick the date on the sheet, type the count from each box, and Save.
   Each count lands on that date and hour (the middle of the hour), so the dashboard and busy map stay right. In the Log the device column says `paper-…`.
4. Initial the top of the paper sheet so it isn't typed in twice. Typed one in wrong? **Remove** it under "Sheets entered on this computer" and enter it again.

Sheets up to 14 days old can be entered (`PAPER_DAYS` in `Code.gs`).

---

## One-time setup (about 15 minutes)

1. Sign in to Google as `csubookstore.online.supplies@gmail.com` and create a new Google Sheet named **Pickup Counter**.
2. Extensions > Apps Script. Delete what is there and paste in all of `Code.gs`.
3. **In the Apps Script editor only**, change `const PIN = 'CHANGE-ME';` to the team PIN (digits, 4 or more).
   It can be the same PIN as Team Tracking. Don't put the real PIN in the GitHub copy: the repo is public.
4. Pick `setup` in the function dropdown, click Run, and approve the permissions. The tabs appear.
5. Deploy > New deployment > type **Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and copy the URL ending in `/exec`.
6. In `pickupCounter/config.js`, paste that URL into `PC_ENDPOINT`. Optionally paste the sheet's address into
   `PC_SHEET_URL` to get an "Open sheet" button on the dashboard. Commit.
7. Test: open the tally page, enter the PIN, tap **Insite order** twice and **Undo** once.
   Check that one row is in **Log** and the dashboard shows 1 Insite order today.

**Changing the script later:** Deploy > Manage deployments > edit (pencil) > Version: New version > Deploy.
That keeps the same URL.

---

## Adding or renaming a button

Buttons are listed in two places that must match:
- `config.js`: `PC_GROUPS`. This controls what the pages show.
- `Code.gs`: `ITEMS`. This is what the sheet accepts and the column names it writes.

- **Renaming a label** is safe any time.
- **Never change a key** (the short id). The dashboard counts by key.
- **Adding a button:** add it to both files with a new key, then redeploy the script (new version).
- **Removing a button:** take it out of both files. Old rows stay in the Log.
