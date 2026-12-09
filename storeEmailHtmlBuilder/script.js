/*
 * Store Email HTML Builder
 *
 * Every email uses ONE structure, modeled on the Order Confirmation email:
 * green header (logo, optional eyebrow, headline, subhead), cream card
 * (title, opening, boxes, sections, details, items, totals), green footer.
 *
 * Templates below only supply WORDING (the editable fields) and pick which
 * building blocks to use. Do not add styling inside a template; change the
 * building blocks instead so every email stays the same.
 *
 * Email-client notes:
 * - Tables and inline styles only, so Gmail, Outlook and Apple Mail match.
 * - Outlook for Windows ignores max-width, so the 600px column is wrapped in
 *   an Outlook-only fixed-width table.
 * - Spacing uses table-cell padding; the font is set on every text element.
 * - <<<TOKENS>>> are filled in by the CMS and are never HTML-escaped.
 *
 * Field formatting (shown to staff on the page):
 *   **bold**, lines starting with "- " become bullets, [text](https://url)
 *   makes a link, and email addresses / https:// links are linked
 *   automatically. A blank line starts a new paragraph. Empty fields are
 *   left out of the email.
 *
 * Import: pasted HTML made by this builder reopens in the form (see
 * builderDataComment). Any other HTML opens in the visual editor further down.
 */

const BRAND = {
  logoUrl: "https://www.bookstore.colostate.edu/SiteImages/109-SchoolImages/109-EmailImages/109-Bookstore-WhHoPNGTran200x60@2x.png",
  green: "#1e4d2b",
  darkGreen: "#163c21",
  gold: "#c8c372",
  cream: "#fcfbf7",
  page: "#e6ebe6",
  ink: "#1d2722",
  text: "#2f3a34",
  muted: "#5a655f",
  label: "#617068",
  line: "#d9dfd7",
  discount: "#b14f07"
};

const FONT = "font-family:Arial, Helvetica, sans-serif;";

// Footer mailing address and phone numbers, shared by every email.
const FOOTER_ADDRESS = "CSU Bookstore<br>8035 Campus Delivery<br>Fort Collins, CO 80523<br>Store: (970) 491-0546 &bull; Course Materials Information: (970) 491-5461";

// Box colors. Every box in every email uses one of these.
const TONES = {
  info: { accent: BRAND.green, background: "#f1f5f1", border: "#d9dfd7", title: BRAND.darkGreen, width: 4 },
  note: { accent: BRAND.gold, background: "#faf7e8", border: "#e4ddb1", title: BRAND.darkGreen, width: 6 },
  alert: { accent: "#d9782d", background: "#fff4e8", border: "#efc6a1", title: "#8c4b14", width: 6 }
};

/* ---------- Text helpers ---------- */

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// Escape typed text but keep CMS tokens such as <<<ORDERNUM>>> intact.
// While reading an imported email (see recoverFromHtml), field values are
// stand-in markers that must reach the HTML unchanged.
const SENTINEL_RE = /^\uE100\d+\uE101$/;
const isSentinel = (value) => typeof value === "string" && SENTINEL_RE.test(value);

function safeText(value = "") {
  if (isSentinel(value)) return value;
  return escapeHtml(value).replace(/&lt;&lt;&lt;([A-Za-z0-9_-]+)&gt;&gt;&gt;/g, "<<<$1>>>");
}

function link(href, text) {
  return `<a href="${href}" style="color:${BRAND.green}; text-decoration:underline;">${text}</a>`;
}

// One line of field text: escape, then links and **bold**.
function inline(value) {
  if (isSentinel(value)) return value;
  const saved = [];
  const keep = (html) => `\u0000${saved.push(html) - 1}\u0000`;
  let out = safeText(value);
  out = out.replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, (m, text, href) => keep(link(href, text)));
  out = out.replace(/https?:\/\/[^\s<\u0000]*[^\s<\u0000.,;:!?)]/g, (url) => keep(link(url, url)));
  out = out.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, (email) => keep(link(`mailto:${email}`, email)));
  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  return out.replace(/\u0000(\d+)\u0000/g, (m, i) => saved[Number(i)]);
}

// Multi-line field text: paragraphs (blank line) and "- " bullet lists.
function rich(value = "", size = 16, color = BRAND.text) {
  if (isSentinel(value)) return value;
  const lineHeight = Math.round(size * 1.5);
  const textStyle = `${FONT} font-size:${size}px; line-height:${lineHeight}px; color:${color};`;
  const groups = [];
  String(value).replace(/\r/g, "").split("\n").forEach((raw) => {
    const line = raw.trim();
    const last = groups[groups.length - 1];
    if (!line) { groups.push({ type: "break" }); return; }
    const isBullet = /^- /.test(line);
    const type = isBullet ? "list" : "para";
    const text = isBullet ? line.slice(2) : line;
    if (last && last.type === type) last.lines.push(text);
    else groups.push({ type, lines: [text] });
  });
  const blocks = groups.filter((g) => g.type !== "break");
  return blocks.map((g, index) => {
    const bottom = index === blocks.length - 1 ? 0 : 12;
    if (g.type === "list") {
      const items = g.lines.map((l, i) => `<li style="margin:0 0 ${i === g.lines.length - 1 ? 0 : 8}px 0; ${textStyle}">${inline(l)}</li>`).join("");
      return `<ul style="margin:0 0 ${bottom}px 0; padding:0 0 0 22px;">${items}</ul>`;
    }
    return `<p style="margin:0 0 ${bottom}px 0; ${textStyle}">${g.lines.map(inline).join("<br>")}</p>`;
  }).join("\n");
}

function has(value) {
  return String(value || "").trim().length > 0;
}

/* ---------- Building blocks (the only place email styling lives) ---------- */

// One full-width row of the card, with top spacing.
function block(inner, paddingTop = 24) {
  return `
              <tr>
                <td style="padding:${paddingTop}px 0 0 0;">
${inner}
                </td>
              </tr>`;
}

function divider() {
  return `
              <tr>
                <td style="padding:22px 0 0 0;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                    <tr><td height="1" style="height:1px; font-size:1px; line-height:1px; background-color:${BRAND.line};" bgcolor="${BRAND.line}">&nbsp;</td></tr>
                  </table>
                </td>
              </tr>`;
}

function spacedTable(inner, paddingTop) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr><td style="padding:${paddingTop}px 0 0 0;">${inner}</td></tr></table>`;
}

function sectionTitle(text) {
  return `<h3 style="margin:0; ${FONT} font-size:20px; line-height:26px; color:${BRAND.darkGreen}; font-weight:bold; mso-line-height-rule:exactly;">${inline(text)}</h3>`;
}

function smallLabel(text, color = BRAND.label) {
  return `<p style="margin:0 0 6px 0; ${FONT} font-size:12px; line-height:18px; letter-spacing:.6px; text-transform:uppercase; color:${color}; font-weight:bold;">${inline(text)}</p>`;
}

function valueText(html, size = 17, bold = false) {
  return `<p style="margin:0; ${FONT} font-size:${size}px; line-height:${Math.round(size * 1.47)}px; color:${BRAND.ink};${bold ? " font-weight:bold;" : ""}">${html}</p>`;
}

// Card title and opening message.
function intro(form) {
  const parts = [];
  if (has(form.title)) {
    parts.push(`<h2 style="margin:0; ${FONT} font-size:28px; line-height:34px; color:${BRAND.darkGreen}; font-weight:bold; mso-line-height-rule:exactly;">${inline(form.title)}</h2>`);
  }
  if (has(form.intro)) parts.push(parts.length ? spacedTable(rich(form.intro), 14) : rich(form.intro));
  return parts.length ? block(parts.join("\n"), 0) : "";
}

// Optional divider, optional heading, then content.
function section(title, contentHtml, { rule = true, paddingTop = 24 } = {}) {
  if (!has(title) && !has(contentHtml)) return "";
  const heading = has(title) ? sectionTitle(title) : "";
  const body = heading && has(contentHtml) ? spacedTable(contentHtml, 12) : contentHtml;
  return `${rule ? divider() : ""}${block(`${heading}${body}`, rule ? 24 : paddingTop)}`;
}

// A section whose text comes from a field; left out when the field is empty.
function textSection(title, text, options) {
  return has(text) ? section(title, rich(text), options) : "";
}

// A colored box with a left accent bar, optional bold title, and body.
function callout(tone, { title = "", body = "", html = "" } = {}, paddingTop = 18) {
  if (!has(title) && !has(body) && !has(html)) return "";
  const t = TONES[tone];
  const titleHtml = has(title)
    ? `<p style="margin:0 0 ${has(body) || has(html) ? 6 : 0}px 0; ${FONT} font-size:16px; line-height:24px; font-weight:bold; color:${t.title};">${inline(title)}</p>`
    : "";
  return block(`
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${t.background}" style="border-collapse:collapse; background-color:${t.background};">
                    <tr>
                      <td style="padding:16px 18px; background-color:${t.background}; border:1px solid ${t.border}; border-left:${t.width}px solid ${t.accent};">
                        ${titleHtml}${html}${has(body) ? rich(body, has(title) ? 14 : 16, has(title) ? BRAND.muted : BRAND.text) : ""}
                      </td>
                    </tr>
                  </table>`, paddingTop);
}

// Gold box that highlights one CMS value, like a tracking number or eBook code.
function valueBox(label, token, note) {
  return callout("note", {
    html: `${smallLabel(label, "#6b6738")}${valueText(token, 22, true)}${has(note) ? spacedTable(rich(note, 14, BRAND.muted), 8) : ""}`
  });
}

// One row of two label/value groups, preceded by a divider. Stacks on phones.
// Each side is a list of [label, valueHtml] pairs.
function detailRow(left, right, { rule = true } = {}) {
  const cell = (pairs, side) => {
    const padding = side === "left" ? "0 12px 0 0" : "0 0 0 12px";
    const inner = pairs.map(([label, html], i) => (i ? spacedTable(smallLabel(label) + html, 16) : smallLabel(label) + html)).join("");
    return `<td class="stack" width="50%" valign="top" style="width:50%; padding:${padding};">${inner}</td>`;
  };
  return `${rule ? divider() : ""}${block(`
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                    <tr>
                      ${cell(left, "left")}
                      ${cell(right, "right")}
                    </tr>
                  </table>`, rule ? 22 : 28)}`;
}

// Value plus a small note under it (e.g. requested pickup date).
function valueWithNote(token, note) {
  return `${valueText(token)}${has(note) ? spacedTable(`<p style="margin:0; ${FONT} font-size:12px; line-height:18px; color:${BRAND.muted};">${inline(note)}</p>`, 6) : ""}`;
}

// A list of items from the CMS, with optional notes and a right-aligned total.
function itemGroup(title, itemsToken, { total = "", noteBefore = "", noteAfter = "" } = {}) {
  const parts = [];
  if (has(noteBefore)) parts.push(rich(noteBefore, 14, BRAND.muted));
  parts.push(parts.length ? spacedTable(valueText(itemsToken, 15), 10) : valueText(itemsToken, 15));
  if (has(noteAfter)) parts.push(spacedTable(rich(noteAfter, 14, BRAND.muted), 10));
  if (has(total)) parts.push(spacedTable(`<p style="margin:0; ${FONT} font-size:14px; line-height:21px; color:${BRAND.muted}; font-weight:bold; text-align:right;">${inline(total)}</p>`, 10));
  return section(title, parts.join(""));
}

// rows: [label, token, highlight?]; highlight shows the value in discount orange.
function totals(rows, finalLabel, finalToken) {
  const lineRows = rows.map(([label, token, highlight]) => `
                      <tr>
                        <td style="padding:6px 10px 6px 0; ${FONT} font-size:16px; line-height:24px; color:${BRAND.text}; font-weight:bold;">${inline(label)}</td>
                        <td align="right" style="padding:6px 0; ${FONT} font-size:16px; line-height:24px; color:${highlight ? BRAND.discount : BRAND.ink}; text-align:right;">${token}</td>
                      </tr>`).join("");
  return section("Order Total", `
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${lineRows}
                      <tr>
                        <td style="padding:12px 10px 0 0; ${FONT} font-size:24px; line-height:30px; color:${BRAND.darkGreen}; font-weight:bold;">${inline(finalLabel)}</td>
                        <td align="right" style="padding:12px 0 0 0; ${FONT} font-size:24px; line-height:30px; color:${BRAND.darkGreen}; font-weight:bold; text-align:right;">${finalToken}</td>
                      </tr>
                    </table>`);
}

// Small-print footnotes in a box under the totals.
function footnotes(tone, text) {
  return has(text) ? callout(tone, { html: rich(text, 12, BRAND.muted) }, 20) : "";
}

// Optional closing/delay alert from the toggle at the bottom of the form.
function alertCallout(form) {
  if (!form.includeAlert) return "";
  const start = prettyDateTime(form.alertStart);
  const end = prettyDateTime(form.alertEnd);
  const timing = start || end
    ? spacedTable(`<p style="margin:0; ${FONT} font-size:13px; line-height:20px; color:#8c4b14;"><strong>Timing:</strong> ${escapeHtml(start || "Now")}${end ? ` through ${escapeHtml(end)}` : ""}</p>`, 8)
    : "";
  return callout("alert", {
    title: form.alertHeadline.trim() || "Closing / Delay Alert",
    html: rich(form.alertMessage, 15) + timing
  });
}

function prettyDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit"
  }).format(date);
}

/* ---------- The one shared layout ---------- */

function emailShell(template, form, bodyRows, dataComment = "") {
  const preheader = has(form.preheader)
    ? `<div style="display:none; font-size:1px; line-height:1px; max-height:0; max-width:0; opacity:0; overflow:hidden; mso-hide:all;">${safeText(form.preheader.trim())}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>`
    : "";
  const footerLine = (text, size, lineHeight) => has(text)
    ? `<p style="margin:0 0 16px 0; ${FONT} font-size:${size}px; line-height:${lineHeight}px; color:#f2f6f3;">${inline(text.trim())}</p>`
    : "";
  const eyebrow = has(form.eyebrow)
    ? `<p style="margin:0 0 10px 0; ${FONT} font-size:12px; line-height:18px; letter-spacing:1px; text-transform:uppercase; color:${BRAND.gold}; font-weight:bold;">${inline(form.eyebrow)}</p>`
    : "";
  const subhead = has(form.subhead)
    ? `<p style="margin:10px 0 0 0; ${FONT} font-size:15px; line-height:22px; color:#dce7dc;">${inline(form.subhead)}</p>`
    : "";
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="x-ua-compatible" content="ie=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${safeText(template.title)}</title>
  ${dataComment}
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
  <![endif]-->
  <style>
    body, table, td, p, a, li { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
    table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }
    img { -ms-interpolation-mode:bicubic; }
    @media only screen and (max-width:620px) {
      .email-pad { padding-left:22px !important; padding-right:22px !important; }
      .stack { display:block !important; width:100% !important; padding:0 0 16px 0 !important; }
    }
  </style>
</head>
<body style="margin:0; padding:0; width:100%; background-color:${BRAND.page};">
  ${preheader}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.page}" style="width:100%; border-collapse:collapse; background-color:${BRAND.page};">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:600px; border-collapse:collapse;">
          <tr>
            <td class="email-pad" bgcolor="${BRAND.green}" style="padding:32px; background-color:${BRAND.green};">
              <img src="${BRAND.logoUrl}" alt="CSU Bookstore" width="200" style="display:block; width:200px; max-width:100%; height:auto; border:0; outline:none; text-decoration:none; ${FONT} font-size:20px; font-weight:bold; color:#ffffff;">
              ${spacedTable(`${eyebrow}
                  <h1 style="margin:0; ${FONT} font-size:30px; line-height:36px; color:#ffffff; font-weight:bold; mso-line-height-rule:exactly;">${inline(form.heroHeadline)}</h1>
                  ${subhead}`, 18)}
            </td>
          </tr>
          <tr>
            <td class="email-pad" bgcolor="${BRAND.cream}" style="padding:32px; background-color:${BRAND.cream}; border-left:1px solid ${BRAND.line}; border-right:1px solid ${BRAND.line};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${bodyRows.join("")}
              </table>
            </td>
          </tr>
          <tr>
            <td class="email-pad" bgcolor="${BRAND.green}" style="padding:24px; background-color:${BRAND.green};">
              ${footerLine(form.footerThanks, 13, 20)}
              ${footerLine(form.footerNotice, 11, 17)}
              <p style="margin:0; ${FONT} font-size:13px; line-height:20px; color:#f2f6f3;">${FOOTER_ADDRESS}</p>
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/* ---------- Shared wording ---------- */

const THANKS_SHOPPING = "Thank you for shopping at the CSU Bookstore. The CSU Bookstore is owned and operated by Colorado State University and returns all revenues to CSU for student programs and services.";
const THANKS_SHOPPING_EXCLAIM = "Thank you for shopping at the CSU Bookstore! The CSU Bookstore is owned and operated by Colorado State University and returns all revenues to CSU for student programs and services.";
const THANKS_CHOOSING = "Thank you for choosing the CSU Bookstore. The CSU Bookstore is owned and operated by Colorado State University, and returns all revenues to the University to fund student programs and services.";
const NOTICE_RECEIVED = "You are receiving this email because you made a purchase from the CSU Bookstore. This transactional email confirms the CSU Bookstore received your order.";
const CANCEL_LINK = "[bookstore.colostate.edu/cancel](https://www.bookstore.colostate.edu/cancel)";
const RETURNS_LINK = "[bookstore.colostate.edu/returns-exchanges](https://www.bookstore.colostate.edu/returns-exchanges)";

// Field helper: key, label, default value, textarea rows (1 = single line).
function f(key, label, value = "", rows, extra = {}) {
  const autoRows = value.length > 220 ? 6 : value.length > 90 ? 3 : 1;
  return { key, label, value, rows: rows || autoRows, ...extra };
}

/* ---------- Rental term details ----------
 * Rental emails repeat the semester and dates in several places. Staff set
 * them once in these fields; the wording uses the placeholders below.
 *   {semester}      Summer 2026
 *   {dueDate}       Friday, August 7, 2026
 *   {dueDateShort}  August 7, 2026
 *   {lateFeeDate}   August 12, 2026
 *   {lateFee}       $25
 *   {chargeDate}    August 14, 2026
 */
function rentalTermFields() {
  return [
    f("semester", "Semester", "Summer 2026", 1, { heading: "Rental term (change these each term)", half: true }),
    f("lateFee", "Late fee amount", "$25", 1, { half: true }),
    f("dueDate", "Due date", "2026-08-07", 1, { type: "date", third: true }),
    f("lateFeeDate", "Late fee after", "2026-08-12", 1, { type: "date", third: true }),
    f("chargeDate", "Charged to student account after", "2026-08-14", 1, { type: "date", third: true, note: "Use {semester}, {dueDate}, {dueDateShort}, {lateFeeDate}, {lateFee} and {chargeDate} in the wording below. They fill in from these fields." })
  ];
}

function formatTermDate(value, withWeekday) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!match) return "[date]";
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Intl.DateTimeFormat("en-US", { ...(withWeekday ? { weekday: "long" } : {}), month: "long", day: "numeric", year: "numeric" }).format(date);
}

// Replace {placeholders} in every text field with the rental term values.
function applyRentalTerm(form) {
  const values = {
    semester: form.semester.trim() || "[semester]",
    dueDate: formatTermDate(form.dueDate, true),
    dueDateShort: formatTermDate(form.dueDate, false),
    lateFeeDate: formatTermDate(form.lateFeeDate, false),
    lateFee: form.lateFee.trim() || "[late fee]",
    chargeDate: formatTermDate(form.chargeDate, false)
  };
  Object.keys(form).forEach((key) => {
    if (typeof form[key] === "string") {
      form[key] = form[key].replace(/\{(semester|dueDate|dueDateShort|lateFeeDate|lateFee|chargeDate)\}/g, (m, name) => values[name]);
    }
  });
  return form;
}

// Header, title and opening fields every email has.
function topFields({ preheader = "", eyebrow = "", heroHeadline = "", subhead = "", title = "", intro = "" }) {
  return [
    f("preheader", "Inbox preview text (hidden in the email)", preheader, 2),
    f("eyebrow", "Header: small gold label (optional)", eyebrow, 1),
    f("heroHeadline", "Header: headline", heroHeadline, 1),
    f("subhead", "Header: line under the headline (optional)", subhead, 1),
    f("title", "Card: title (optional)", title, 1),
    f("intro", "Card: opening message", intro)
  ];
}

function footerFields(thanks, notice = "") {
  return [
    f("footerThanks", "Footer: thank-you message", thanks, 3),
    f("footerNotice", "Footer: why you received this email (optional)", notice, 3)
  ];
}

const ORDER_DETAILS_HEADING = "Order #<<<ORDERNUM>>> Details";

/* ---------- Templates: wording and which blocks to use ---------- */

const EMAIL_TEMPLATES = [
  {
    id: "order-confirmation",
    name: "Order Confirmation",
    title: "CSU Bookstore Order Confirmation",
    fields: [
      ...topFields({
        preheader: "We received your CSU Bookstore order #<<<ORDERNUM>>>. We’ll begin processing it soon and send another update before it ships or is ready for pickup.",
        heroHeadline: "Order <<<ORDERNUM>>> Received",
        subhead: "Thank you for your order from the CSU Bookstore.",
        title: "Thank you for your order.",
        intro: "We received your order and will begin processing it soon."
      }),
      f("pickupNote", "Green box: in-store pickup note", "**If you selected in-store pickup, please wait for a pickup notification before coming to the bookstore.**", 2),
      f("processing", "Section: “How long will my order take?”", "- Orders received **before 2:00 p.m. Mountain Time** are processed the same business day and are typically available for pickup by **3:00 p.m.**\n- Orders received **after 2:00 p.m. Mountain Time** are processed the next business day and are typically available for pickup by **3:00 p.m.**\n- Orders received **after 2:00 p.m. on Fridays** are processed the next business day, typically Monday.", 6),
      f("pickupDateNote", "Requested Pickup Date: small print", "When applicable. Pickup orders are completed by or before 3:00 p.m. on the requested date and may be ready sooner.", 2),
      f("footnotes", "Small print under the totals", "* Your final total may change after processing due to course material availability, shipping adjustments, or applicable sales tax. Your final total will appear on the receipt included with your shipment and/or your pickup or shipping confirmation email.\n\n** Sales tax is calculated when your order is processed. The CSU Bookstore collects applicable sales tax on in-store pickup orders and on orders shipped to destinations where sales tax is required by law.\n\n**Purchasing tax exempt?** Please send a copy of your tax exemption certificate to BookstoreOrders@colostate.edu.", 8),
      f("help", "Section: “Need help?”", `Have questions about your order? Email BookstoreOrders@colostate.edu or call 970-491-0904 between 8 a.m. and 4 p.m. Mountain Time.\n\nNeed to cancel your order? Use the cancellation form at ${CANCEL_LINK}.`, 4),
      ...footerFields(THANKS_SHOPPING, "You are receiving this email because you made a purchase from the CSU Bookstore. This transactional email confirms that the CSU Bookstore received your order.")
    ],
    body: (form) => [
      intro(form),
      callout("info", { body: form.pickupNote }),
      alertCallout(form),
      textSection("How long will my order take?", form.processing, { rule: false, paddingTop: 28 }),
      detailRow([["Payment Method", valueText("<<<PAYMETHOD>>>")]], [["Fulfillment Method", valueText("<<<SHIPMETHOD>>>")]], { rule: false }),
      detailRow([["Shipping Address", valueText("<<<SHIPADDRESS>>>")]], [["Billing Address", valueText("<<<BILLADDRESS>>>")]]),
      detailRow([["Requested Pickup Date", valueWithNote("<<<PICKUPDATE>>>", form.pickupDateNote)]], [["Promo Code", valueText("<<<PROMOCODE>>>")], ["Order Notes", valueText("<<<CUSTORDNOTES>>>", 16)]]),
      itemGroup("Course Materials Ordered", "<<<CRSBK-NOUPDATE>>><<<CRSBK-NOINSTR>>><<<CSBKLNITEM>>>", { total: "Total Course Materials Ordered*: <<<DOLLARBOOKS>>>" }),
      itemGroup("Merchandise or Supplies Ordered", "<<<MERLNITEM>>>", { total: "Total Merchandise or Supplies Ordered*: <<<DOLLARMER>>>" }),
      itemGroup("General Books Ordered", "<<<TRADELNITEM>>>", { total: "Total General Books Ordered*: <<<DOLLARTRADE>>>" }),
      totals([
        ["Order Discounts Applied", "<<<ORDERDISCOUNT>>>"],
        ["Item Discounts Applied", "<<<ITEMDISCOUNT>>>"],
        ["Shipping Charges", "<<<SHIPCHARGE>>>"],
        ["Shipping Discounts Applied", "<<<SHIPDISCOUNT>>>", true],
        ["Subtotal", "<<<SUBTOTAL>>>"],
        ["Tax**", "<<<TAX>>>"]
      ], "Total", "<<<GRANDTOTAL>>>"),
      footnotes("note", form.footnotes),
      textSection("Need help?", form.help)
    ]
  },
  {
    id: "pending-status",
    name: "Pending Status (Additional Information Needed)",
    title: "Pending Status Email",
    fields: [
      ...topFields({
        heroHeadline: "Order <<<ORDERNUM>>> Requires Additional Information",
        intro: "Hello <<<CUSTOMERNAME>>>,\n\nThank you for your recent order from the CSU Bookstore. **We need additional information from you** to complete and process your order.\n\nYour order is currently in **Pending** status and will remain pending until the requested information below is received. Please complete the steps within **72 hours** to avoid cancellation.\n\nOnce the requested information has been provided and reviewed, you will receive an order confirmation email when your order moves out of Pending status."
      }),
      f("importantTitle", "Orange box: title", "IMPORTANT", 1),
      f("important", "Orange box: message", "**There is no problem with your credit card. You do not need to change your payment method or cancel your order.**\n\n**FOR YOUR SAFETY, DO NOT SEND CREDIT CARD INFORMATION OVER EMAIL.**", 4),
      f("nextSteps", "Section: “Next Steps”", "- Reply to this email with updated or confirmed billing address information (the address your bank has on file). Residence hall addresses are typically not valid billing addresses.\n- **Attention Students:** Your residence hall address is not your permanent billing address. Please provide the permanent billing address associated with your bank.\n- **International / non-U.S. cards:** Some international credit or debit cards do not support Address Verification (AVS) and may require manual review. If your card was issued outside the United States, please reply to this email so we can review your order.\n- **Do NOT send credit card information over email. Credit card information sent over email is not secure.**\n- Your order will move out of Pending status once the information is approved and you receive a confirmation email from the CSU Bookstore.\n\n**Unresolved Pending orders may be cancelled 72 hours after initial notification.**", 10),
      f("why", "Section: “Why Orders May Be Placed in Pending Status”", "Orders may be placed in **Pending** status for several common reasons, including:\n- The billing address entered at checkout did not match the address on file with your credit or debit card's issuing bank.\n- If you moved recently, your bank may still have a former address on file.\n- Address numbers or ZIP codes may contain a transposed digit.\n- Some banks—particularly outside the United States—do not use Address Verification (AVS) or ZIP code verification systems.\n\nThe following message from our credit card processor explains why your order was placed in Pending status: **<<<AVSRESPONSE>>>**\n\nFor reference, the billing address you provided at checkout was:\n<<<BILLADDRESS>>>", 10),
      f("pickupDateNote", "Requested Pick Up Date: small print", "Orders in pending status may require an additional day from the requested pickup date.", 2),
      ...footerFields("The CSU Bookstore is owned and operated by Colorado State University, and returns all revenues to the University to fund student programs and services.")
    ],
    body: (form) => [
      intro(form),
      callout("alert", { title: form.importantTitle, html: rich(form.important, 15) }),
      alertCallout(form),
      textSection("Next Steps", form.nextSteps),
      textSection("Why Orders May Be Placed in Pending Status", form.why),
      section(ORDER_DETAILS_HEADING, ""),
      detailRow([["Billing Address", valueText("<<<BILLADDRESS>>>")]], [["Shipping Address", valueText("<<<SHIPADDRESS>>>")]], { rule: false }),
      detailRow([["Payment Method", valueText("<<<PAYMETHOD>>>")]], [["Fulfillment Method", valueText("<<<SHIPMETHOD>>>")]]),
      detailRow([["Requested Pick Up Date (If Applicable)", valueWithNote("<<<PICKUPDATE>>>", form.pickupDateNote)]], [["Promo Code (If Applicable)", valueText("<<<PROMOCODE>>>")], ["Customer Order Notes (If Provided)", valueText("<<<CUSTORDNOTES>>>", 16)]]),
      itemGroup("Course Materials Ordered", "<<<CRSBK-NOUPDATE>>><<<CRSBK-NOINSTR>>><<<CSBKLNITEM>>>", { total: "Total Course Materials Ordered: <<<DOLLARBOOKS>>>" }),
      itemGroup("Merchandise or Supplies Ordered", "<<<MERLNITEM>>>", { total: "Total Merchandise or Supplies Ordered: <<<DOLLARMER>>>" }),
      itemGroup("General Books Ordered", "<<<TRADELNITEM>>>", { total: "Total General Books Ordered: <<<DOLLARTRADE>>>" })
    ]
  },
  {
    id: "item-on-backorder",
    name: "Item on Backorder (Special Order)",
    title: "Item on Backorder",
    fields: [
      ...topFields({
        preheader: "CSU Bookstore order #<<<ORDERNUM>>> has backordered item(s). This email explains how we are taking care of your order.",
        heroHeadline: "We created a special order for your CSU Bookstore order.",
        intro: "Thank you for placing an order with the CSU Bookstore.\nWe are currently out of stock of the item(s) listed below from Order <<<ORDERNUM>>>. To ensure you still receive it, we have placed a **special order** on your behalf and will fulfill it once new stock becomes available."
      }),
      f("notCharged", "Text under the backordered items", "You have not been charged for the item(s) listed above.", 1),
      f("nextSteps", "Section: “What Happens Next?”", "- **Please do not place another order** for the item(s). When stock arrives, you will receive the item(s), and we will charge it to your **<<<PAYMETHOD>>>**.\n- We are receiving more stock to fulfill your order. The Special Order we submitted reserves the item(s) for you.\n- You will receive an email when the item(s) are ready to pick up. If we ship your order, you will get an email before it ships.\n\nMost special orders are fulfilled within 5-7 business days, and many arrive much sooner. Fulfillment times may vary in some cases due to factors beyond our control.", 8),
      f("cancelTitle", "Green box: title", "If you Wish to Cancel Your Order", 1),
      f("cancel", "Green box: message", `If you wish to cancel all or part of this order, please complete our cancellation form at ${CANCEL_LINK}`, 3),
      ...footerFields(THANKS_SHOPPING_EXCLAIM, NOTICE_RECEIVED)
    ],
    body: (form) => [
      intro(form),
      callout("info", { html: valueText("<<<NOTPACKED>>>", 16) }),
      has(form.notCharged) ? block(rich(form.notCharged), 18) : "",
      alertCallout(form),
      textSection("What Happens Next?", form.nextSteps),
      callout("info", { title: form.cancelTitle, body: form.cancel }),
      section(ORDER_DETAILS_HEADING, ""),
      itemGroup("Course Materials Ordered", "<<<CRSBK-NOUPDATE>>><<<CRSBK-NOINSTR>>><<<CSBKLNITEM>>>", { total: "Total Course Materials Ordered: <<<DOLLARBOOKS>>>" }),
      itemGroup("Merchandise or Supplies Ordered", "<<<MERLNITEM>>>", { total: "Total Merchandise or Supplies Ordered: <<<DOLLARMER>>>" }),
      itemGroup("General Books Ordered", "<<<TRADELNITEM>>>", { total: "Total General Books Ordered: <<<DOLLARTRADE>>>" })
    ]
  },
  {
    id: "order-processed",
    name: "Order Processed (Almost Ready)",
    title: "CSU Bookstore Shipping Confirmation",
    fields: [
      ...topFields({
        preheader: "Your order is almost ready. We completed processing CSU Bookstore order <<<ORDERNUM>>> and it will be fulfilled via <<<SHIPMETHOD>>>.",
        eyebrow: "CSU Bookstore",
        heroHeadline: "Your Order Is Almost Ready",
        subhead: "We’ve completed processing your order, and the next fulfillment step is underway.",
        title: "CSU Bookstore Order #<<<ORDERNUM>>> Has Been Processed",
        intro: "We have completed processing CSU Bookstore order #<<<ORDERNUM>>>. Your order will be fulfilled via **<<<SHIPMETHOD>>>**. If your order ships via Standard, Expedited, or International shipping methods, you will receive another email with tracking information.\n\n- **Decals and Gift Cards Shipping:** If you selected our \"Decals and Gift Cards\" shipping option, this is the final email you will receive regarding your order. These shipments are mailed via USPS First-Class Mail and do not include tracking information. Please allow up to 14 business days for delivery.\n- **Custom Yard Signs/Banners/Ornaments, Lands' End, and Other Drop Ship Items:** If your order includes a drop shipped item such as a yard sign, Lands' End apparel item, custom furniture, or custom item, we have submitted your order to the vendor for processing. We will provide you with tracking information as we receive it."
      }),
      f("satisfactionTitle", "Green box: title", "Your satisfaction is our priority.", 1),
      f("satisfaction", "Green box: message", "Your order was double-checked for accuracy and packed carefully to avoid damage to your merchandise or course materials. If your shipment arrives and we did not meet your expectations, please email BookstoreOrders@colostate.edu or call 970-491-0904 for assistance.", 4),
      f("returnsTitle", "Gold box: title", "Returns and Exchanges", 1),
      f("returns", "Gold box: message", `If you need to return or exchange any items on your order, please visit ${RETURNS_LINK}. Please note that shipping charges are non-refundable.`, 3),
      f("notPackedNote", "Items Not Packed: note above the list", "Any items listed below were not packed with this order. They may be on back order or may have been removed from your order. Please email BookstoreOrders@colostate.edu for assistance.", 3),
      f("footnotes", "Small print under the totals", "* Sales tax in some jurisdictions may change over time, so the tax amount assessed may differ from your original order depending on when the order is processed.", 3),
      ...footerFields(THANKS_SHOPPING, "You are receiving this email because you made a purchase from the CSU Bookstore. This transactional email alerts you that the order you placed has been processed for fulfillment.")
    ],
    body: (form) => [
      intro(form),
      alertCallout(form),
      callout("info", { title: form.satisfactionTitle, body: form.satisfaction }, 24),
      callout("note", { title: form.returnsTitle, body: form.returns }),
      detailRow([["Billing Address", valueText("<<<BILLADDRESS>>>")]], [["Shipping Address", valueText("<<<SHIPADDRESS>>>")]]),
      detailRow([["Payment Method", valueText("<<<PAYMETHOD>>>")]], [["Shipment Method", valueText("<<<SHIPMETHOD>>>")]]),
      itemGroup("Course Materials Packed", "<<<CSBKLNITEM>>><<<CRSBK-NOINSTR>>><<<CRSBK-NOUPDATE>>>"),
      itemGroup("Merchandise or Supplies Packed", "<<<MERLNITEM>>>"),
      itemGroup("General Books Packed", "<<<TRADELNITEM>>>"),
      itemGroup("Items Not Packed", "<<<NOTPACKED>>>", { noteBefore: form.notPackedNote }),
      totals([
        ["Discounts Applied to Order", "<<<ITEMDISCOUNT>>>", true],
        ["Handling Charges", "<<<HANDLECHARGE>>>"],
        ["Shipping Charges", "<<<SHIPCHARGE>>>"],
        ["Shipping Discounts", "<<<SHIPDISCOUNT>>>", true],
        ["Subtotal", "<<<SUBTOTAL>>>"],
        ["Tax", "<<<TAX>>>"]
      ], "Grand Total", "<<<GRANDTOTAL>>>"),
      footnotes("alert", form.footnotes)
    ]
  },
  {
    id: "shipping-confirmation",
    name: "Shipping Confirmation (with Tracking)",
    title: "CSU Bookstore Shipping Confirmation",
    fields: [
      ...topFields({
        preheader: "CSU Bookstore order <<<ORDERNUM>>> has shipped. Your package went out via <<<SHIPMETHOD>>> with tracking number <<<TRACKNUM>>>.",
        eyebrow: "CSU Bookstore",
        heroHeadline: "Order <<<ORDERNUM>>> Has Shipped",
        subhead: "Your order is on the way.",
        title: "Your shipment is on its way.",
        intro: "Thank you for shopping at the CSU Bookstore. We shipped your order via <<<SHIPMETHOD>>>."
      }),
      f("trackingNote", "Tracking box: note", "If the tracking page is not yet updated, please allow time for the shipment to scan into their system.", 2),
      f("satisfactionTitle", "Green box: title", "Your satisfaction is our priority.", 1),
      f("satisfaction", "Green box: message", "Your order was double-checked for accuracy and packed carefully to help prevent damage to your merchandise or course materials.\n\nIf your shipment arrives and we did not meet your expectations, please email BookstoreOrders@colostate.edu or call 970-491-0904 for assistance.", 4),
      f("returnsTitle", "Orange box: title", "Returns and Exchanges", 1),
      f("returns", "Orange box: message", `If you need to return or exchange any items on your order, please visit ${RETURNS_LINK}. Please note that shipping charges are non-refundable.`, 3),
      f("notPackedNote", "Items Not Packed: note under the list", "The item or items listed above were not packed in this portion of your order. The reason is provided. You will receive another email when your backordered items are ready to ship. **Your <<<PAYMETHOD>>> was not charged for items that were not packed.**", 4),
      f("footnotes", "Small print under the totals", "* Your final total may have changed after processing due to adjustments in course material availability, such as new or used condition changes, or sales tax.", 3),
      f("help", "Section: “Need help?”", "Have questions about your order? Email BookstoreOrders@colostate.edu or call 970-491-0904 between 8 a.m. and 4 p.m. Mountain Time for assistance.", 3),
      ...footerFields(THANKS_SHOPPING, "You are receiving this email because you made a purchase from the CSU Bookstore. This transactional email provides tracking information for your order.")
    ],
    body: (form) => [
      intro(form),
      valueBox("Tracking Number", "<<<TRACKNUM>>>", form.trackingNote),
      alertCallout(form),
      callout("info", { title: form.satisfactionTitle, body: form.satisfaction }),
      callout("alert", { title: form.returnsTitle, body: form.returns }),
      detailRow([["Payment Method", valueText("<<<PAYMETHOD>>>")]], [["Shipping Method", valueText("<<<SHIPMETHOD>>>")]]),
      detailRow([["Shipping Address", valueText("<<<SHIPADDRESS>>>")]], [["Billing Address", valueText("<<<BILLADDRESS>>>")]]),
      detailRow([["Date Shipped", valueText("<<<DATEPACKSHIP>>>")]], [["Promo Code", valueText("<<<PROMOCODE>>>")], ["Order Notes", valueText("<<<CUSTORDNOTES>>>", 16)]]),
      itemGroup("Course Materials Shipped", "<<<CRSBK-NOUPDATE>>><<<CRSBK-NOINSTR>>><<<CSBKLNITEM>>>", { total: "Total Course Materials Charged to <<<PAYMETHOD>>>: <<<DOLLARBOOKS>>>" }),
      itemGroup("Merchandise or Supplies Shipped", "<<<MERLNITEM>>>", { total: "Total Merchandise or Supplies Charged to <<<PAYMETHOD>>>: <<<DOLLARMER>>>" }),
      itemGroup("General Books Shipped", "<<<TRADELNITEM>>>", { total: "Total General Books Charged to <<<PAYMETHOD>>>: <<<DOLLARTRADE>>>" }),
      itemGroup("Items Not Packed", "<<<NOTPACKED>>>", { noteAfter: form.notPackedNote }),
      totals([
        ["Shipping Charges", "<<<SHIPCHARGE>>>"],
        ["Shipping Discounts", "<<<SHIPDISCOUNT>>>", true],
        ["Item Discounts Applied", "<<<ITEMDISCOUNT>>>"],
        ["Order Discounts Applied", "<<<ORDERDISCOUNT>>>", true],
        ["Subtotal", "<<<SUBTOTAL>>>"],
        ["Tax", "<<<TAX>>>"]
      ], "Grand Total", "<<<GRANDTOTAL>>>"),
      footnotes("alert", form.footnotes),
      textSection("Need help?", form.help)
    ]
  },
  {
    id: "ready-for-pickup",
    name: "Order Ready for Pickup",
    title: "CSU Bookstore Order Ready for Pickup",
    fields: [
      ...topFields({
        preheader: "CSU Bookstore Order <<<ORDERNUM>>> is Ready to Pick Up! Open this email to get more details about your order and how to pick it up at the CSU Bookstore.",
        heroHeadline: "Order <<<ORDERNUM>>> is Ready to Pick Up!",
        intro: "Thank you for shopping at the CSU Bookstore. Your order is now ready to pick up at the CSU Bookstore. Please bring this email (on your phone or printed) and a photo ID when picking up your order."
      }),
      f("whereWhen", "Section: “Where and When Can I Pick Up My Order?”", "You can pick up your order from the **Order Pickup Counter**, located on the lower level of the CSU Bookstore.\n\nPick-up hours are **Monday – Friday** from **8 am to 5 pm**. If you need to pick up your order outside of these hours, please email BookstoreOrders@colostate.edu to make alternate arrangements.", 5),
      f("gameDayTitle", "Green box: title", "Want to Pick Up before the CSU Football Game?", 1),
      f("gameDay", "Green box: message", "Please email BookstoreOrders@colostate.edu for instructions on picking up your order on Game Day.", 2),
      f("deadline", "Gold box: pickup deadline", "**Please pick up your order within 21 days. Orders not picked up within 21 days will be refunded and restocked.**", 2),
      f("someoneElseTitle", "Gold box: title", "Can Someone Else Pick Up My Order?", 1),
      f("someoneElse", "Gold box: message", "Yes! Send an email to BookstoreOrders@colostate.edu with the name of the person picking up your order so we can make a note on our end. Please share your order number and pick up details they will need to pick up your order.", 4),
      f("help", "Help and cancellation (no heading)", `Have questions about your order? Email BookstoreOrders@colostate.edu or call 970-491-0904 between 8 a.m. and 4 p.m. Mountain Time for assistance.\n\nChanged your mind and need to cancel your order? Use our cancellation form at ${CANCEL_LINK}`, 4),
      f("notPackedNote", "Items Not Packed: note under the list", "The item(s) listed above were not packed in this portion of your order. The reason it was not packed is provided. You will receive another email when your backordered items are ready to pick up. **Your <<<PAYMETHOD>>> was not charged for the items we did not pack.**", 4),
      f("footnotes", "Small print under the totals", "* Your final total may have changed after processing due to adjustments in course material availability (new/used) or sales tax.", 3),
      ...footerFields(THANKS_SHOPPING_EXCLAIM, "You are receiving this email because you made a purchase from the CSU Bookstore. This transactional email confirms your order is ready to pick up.")
    ],
    body: (form) => [
      intro(form),
      alertCallout(form),
      textSection("Where and When Can I Pick Up My Order?", form.whereWhen),
      callout("info", { title: form.gameDayTitle, body: form.gameDay }),
      callout("note", { body: form.deadline }),
      callout("note", { title: form.someoneElseTitle, body: form.someoneElse }),
      textSection("", form.help),
      section("Order #<<<ORDERNUM>>> Pick Up Summary", ""),
      detailRow([["Payment Method", valueText("<<<PAYMETHOD>>>")]], [["Fulfillment Method", valueText("<<<SHIPMETHOD>>>")]], { rule: false }),
      detailRow([["Shipping Address", valueText("Pick Up at the CSU Bookstore")]], [["Billing Address", valueText("<<<BILLADDRESS>>>")]]),
      detailRow([["Date Order Packed", valueText("<<<DATEPACKSHIP>>>")]], [["Promo Code (If Applicable)", valueText("<<<PROMOCODE>>>")], ["Order Notes (If Applicable)", valueText("<<<CUSTORDNOTES>>>", 16)]]),
      itemGroup("Course Materials Packed", "<<<CRSBK-NOUPDATE>>><<<CRSBK-NOINSTR>>><<<CSBKLNITEM>>>", { total: "Total Course Materials Charged to <<<PAYMETHOD>>>: <<<DOLLARBOOKS>>>" }),
      itemGroup("Merchandise or Supplies Packed", "<<<MERLNITEM>>>", { total: "Total Merchandise or Supplies Charged to <<<PAYMETHOD>>>*: <<<DOLLARMER>>>" }),
      itemGroup("General Books Packed", "<<<TRADELNITEM>>>", { total: "Total General Books Charged to <<<PAYMETHOD>>>*: <<<DOLLARTRADE>>>" }),
      itemGroup("Items Not Packed", "<<<NOTPACKED>>>", { noteAfter: form.notPackedNote }),
      totals([
        ["Item Discounts Applied", "<<<ITEMDISCOUNT>>>"],
        ["Order Discounts Applied", "<<<ORDERDISCOUNT>>>"],
        ["Subtotal", "<<<SUBTOTAL>>>"],
        ["Tax", "<<<TAX>>>"]
      ], "Total charged to <<<PAYMETHOD>>>", "<<<GRANDTOTAL>>>"),
      footnotes("note", form.footnotes)
    ]
  },
  {
    id: "ebook-activation",
    name: "eBook Activation",
    title: "eBook Activation Email",
    fields: [
      ...topFields({
        preheader: "Your eBook access code for CSU Bookstore Order #<<<ORDERNUM>>> is inside this email. Keep this message for your records.",
        heroHeadline: "eBook Activation Instructions for Order <<<ORDERNUM>>>",
        title: "Your eBook Is Ready!",
        intro: "Hello <<<CUSTOMERNAME>>>,\n\nYour eBook purchase from the CSU Bookstore is ready. If you ordered multiple eBooks, you will receive an email for each eBook you purchased.\n\n**Please keep this email for your records. You may need it to access your eBook again in the future.**"
      }),
      f("codeNote", "Access code box: note", "Use the code above to access your eBook at [bookshelf.vitalsource.com](https://bookshelf.vitalsource.com). You can only redeem this code once.", 2),
      f("redeem", "Section: “How to Redeem Your eBook”", "- Go to VitalSource Bookshelf: [bookshelf.vitalsource.com](https://bookshelf.vitalsource.com/)\n- Sign in or create an account with your **CSU email address**\n- Select **Tools → Redeem Code**\n- Enter your access code\n- Your eBook will appear in your library\n\nNeed more help? View detailed redemption instructions at [VitalSource Support](https://storesupport.vitalsource.com/hc/en-us/articles/32269498278551-How-To-Redeem-A-VitalSource-Access-Code-purchased-at-a-Bookstore-Point-of-Sale-POS).", 8),
      f("refund", "Section: “eBook Refund Information”", `eBooks purchased from the CSU Bookstore may be eligible for refund within 14 days of purchase if all of the following conditions are met:\n- The request is made within 14 days of the **purchase** date\n- No more than 20% of the eTextbook has been viewed or printed\n- Any included access codes for online resources have not been used\n\nRefund requests should be submitted through the **CSU Bookstore Order Cancellation Form** at ${CANCEL_LINK} or by sending your request to BookstoreOrders@colostate.edu.`, 8),
      f("help", "Section: “Need Help Accessing Your eBook?”", `For assistance redeeming or accessing your eBook, visit VitalSource Support: [support.vitalsource.com](https://support.vitalsource.com/hc/en-us)\n\nFor eBook help, please use our eBook Support Form: https://col.st/ydp83.\n\nChanged your mind and need to cancel your order? Use our cancellation form at ${CANCEL_LINK}`, 6),
      ...footerFields(THANKS_SHOPPING_EXCLAIM, "You are receiving this email because you purchased an eBook from the CSU Bookstore website. This transactional email provides the customer information about the eBook purchase and activation instructions.")
    ],
    body: (form) => [
      intro(form),
      valueBox("Your eBook Access Information", "<<<EBOOKINFO>>>", form.codeNote),
      alertCallout(form),
      textSection("How to Redeem Your eBook", form.redeem),
      textSection("eBook Refund Information", form.refund),
      textSection("Need Help Accessing Your eBook?", form.help)
    ]
  },
  {
    id: "refund-confirmation",
    name: "Refund Confirmation",
    title: "Refund Confirmation",
    fields: [
      ...topFields({
        heroHeadline: "CSU Bookstore Refund Confirmation",
        intro: "Hello <<<CUSTOMERNAME>>>,\n\nWe processed a refund for the items listed below from CSU Bookstore **Order Number <<<ORDERNUM>>>** on **<<<REFUNDDATE>>>** to your **<<<PAYMETHOD>>>** in the amount of **<<<REFUNDAMT>>>**."
      }),
      f("refundNote", "Refunded Items: note under the list", "If you do not see any items listed above, we may have refunded shipping or handling fees.", 2),
      f("help", "Closing message (no heading)", "Please allow 24-72 hours for the refund to appear on your credit/debit card account. Please allow more time for refunds to appear on your CSU Student Account. If you have any questions about this refund, please email BookstoreOrders@colostate.edu or call 970-491-0904.", 4),
      ...footerFields(THANKS_CHOOSING)
    ],
    body: (form) => [
      intro(form),
      alertCallout(form),
      itemGroup("Refunded Items:", "<<<REFUNDITEMS>>>", { noteAfter: form.refundNote }),
      textSection("", form.help)
    ]
  },
  {
    id: "order-cancelled",
    name: "Order Cancelled",
    title: "Order Cancellation Email",
    fields: [
      ...topFields({
        heroHeadline: "CSU Bookstore Order #<<<ORDERNUM>>> Cancellation Confirmation",
        intro: "Hello <<<CUSTOMERNAME>>>,\n\nWe are writing to let you know that CSU Bookstore **Order Number <<<ORDERNUM>>>** has been cancelled.\n\nBecause we charge your payment method when we ship or prepare your order for pickup, your <<<PAYMETHOD>>> has not been charged."
      }),
      f("help", "Closing message (no heading)", "If you have any questions about this cancellation, please email BookstoreOrders@colostate.edu or call 970-491-0904.", 2),
      ...footerFields(THANKS_CHOOSING)
    ],
    body: (form) => [
      intro(form),
      alertCallout(form),
      itemGroup("Cancelled Course Material Items:", "<<<CSBKLNITEM>>><<<CRSBK-NOINSTR>>><<<CRSBK-NOUPDATE>>><<<CRSBK-NOCOURSE>>>"),
      itemGroup("Cancelled Merchandise or Supplies Items:", "<<<MERLNITEM>>>"),
      itemGroup("Cancelled General Book Items:", "<<<TRADELNITEM>>>"),
      textSection("", form.help)
    ]
  },
  {
    id: "rental-reminder",
    name: "Rental Reminder (Before Due Date)",
    title: "Rental Reminder",
    rentalTerm: true,
    fields: [
      ...rentalTermFields(),
      ...topFields({
        heroHeadline: "REMINDER: Return Your Rental Books before {dueDateShort}",
        subhead: "Thank you for renting course materials from the CSU Bookstore!",
        intro: "Dear <<<CUSTOMERFNAME>>> <<<CUSTOMERLNAME>>> (Student ID #<<<STUNUM>>>),\n\nThank you for renting course materials from the CSU Bookstore. According to our records, you rented the following book(s) for the **{semester}** semester"
      }),
      f("details", "Section: “Important Details About Your Rented Course Materials”", "- **REMEMBER THAT IT IS YOUR RESPONSIBILITY TO RETURN YOUR RENTED COURSE MATERIALS BEFORE {dueDate}**: Do not forget to return your rental books by the due date to avoid late fees, or replacement fees as described in your rental agreement.\n- **KEEP YOUR RENTED COURSE MATERIALS AWAY FROM LIQUIDS**: Use caution when studying around beverages. We are unable to accept returns on rental books damaged by liquids. We will refund rental pricing and charge the purchase price of the book in this situation.\n- **YES! YOU CAN WRITE/HIGHLIGHT IN YOUR RENTAL BOOK**: You can write notes in the margin and highlight passages in your rental book.", 8),
      f("howToReturn", "Section: “How to RETURN Your Rented Books”", "Rental books for {semester} are due back at the CSU Bookstore on or before {dueDate}. Rental books not returned before {lateFeeDate} will be assessed a {lateFee} late fee; books not returned before {chargeDate} will be charged to your student account after this date.\n\n**Please return your rental book before {dueDate} by:**\n- Returning your rental in person at the CSU Bookstore. You can ask any CSU Bookstore employee for assistance locating the rental return location.\n- **Ship your rental return at your expense to:**", 8),
      f("shipAddress", "Gold box: rental return shipping address", "CSU Bookstore\nATTN: RENTAL RETURNS\n8035 Campus Delivery\nFort Collins, CO 80523\n\n**MAKE SURE YOU INCLUDE YOUR STUDENT ID NUMBER ON THE OUTSIDE OF THE PACKAGE.**", 6),
      f("purchase", "After the address box", "- **IF YOU WISH TO PURCHASE YOUR RENTAL BOOK**: Reply to this email with your name and student ID number. We will charge your student account the difference between the rental price and the purchase price.", 3),
      ...footerFields(THANKS_SHOPPING_EXCLAIM, "You are receiving this email because you rented course materials from the CSU Bookstore in our store or through our website.")
    ],
    body: (form) => [
      intro(form),
      callout("info", { html: valueText("<<<RENTALNOTICEBOOKS>>><<<RENTALNOTICE-NOFEES>>>", 15) }),
      alertCallout(form),
      textSection("Important Details About Your Rented Course Materials", form.details),
      textSection("How to RETURN Your Rented Books", form.howToReturn),
      callout("note", { body: form.shipAddress }),
      has(form.purchase) ? block(rich(form.purchase), 18) : ""
    ]
  },
  {
    id: "rental-past-due",
    name: "Rental Past Due",
    title: "Rental Past Due",
    rentalTerm: true,
    fields: [
      ...rentalTermFields(),
      ...topFields({
        heroHeadline: "Your Rental Books are Past Due!",
        intro: "Dear <<<CUSTOMERFNAME>>> <<<CUSTOMERLNAME>>> (Student ID #<<<STUNUM>>>),\n\nThank you for renting course materials from the CSU Bookstore. According to our records, you rented the following book(s) for the **{semester}** semester. Our records show these books have not been returned and are now past due."
      }),
      f("howToReturn", "Section: “How to RETURN Your Rented Books”", "Rental books for {semester} were due back at the CSU Bookstore on or before {dueDate}. Rental books not returned before {lateFeeDate} will be assessed a {lateFee} late fee; books not returned before {chargeDate} will be charged to your student account after this date.\n\n**Please return your rental book by:**\n- **Returning your rental in person at the CSU Bookstore**: Please come to the Course Materials Information Desk located in the lower level of the CSU Bookstore for help returning your course materials.\n- **Ship your rental return at your expense to:**", 8),
      f("shipAddress", "Gold box: rental return shipping address", "CSU Bookstore\nATTN: RENTAL RETURNS\n8035 Campus Delivery\nFort Collins, CO 80523\n\n**MAKE SURE YOU INCLUDE YOUR STUDENT ID NUMBER ON THE OUTSIDE OF THE PACKAGE.**", 6),
      f("purchase", "After the address box", "- **IF YOU WISH TO PURCHASE YOUR RENTAL BOOK**: Reply to this email with your name and student ID number. We will charge your student account the difference between the rental price and the purchase price.", 3),
      f("details", "Section: “Important Details About Your Rented Course Materials”", "- **KEEP YOUR RENTED COURSE MATERIALS AWAY FROM LIQUIDS**: Use caution when studying around beverages. We are unable to accept returns on rental books damaged by liquids. We will refund rental pricing and charge the purchase price of the book in this situation.\n- **YES! YOU CAN WRITE/HIGHLIGHT IN YOUR RENTAL BOOK**: You can write notes in the margin and highlight passages in your rental book.", 6),
      ...footerFields(THANKS_SHOPPING_EXCLAIM, "You are receiving this email because you rented course materials from the CSU Bookstore in our store or through our website.")
    ],
    body: (form) => [
      intro(form),
      callout("info", { html: valueText("<<<RENTALNOTICEBOOKS>>><<<RENTALNOTICE-NOFEES>>>", 15) }),
      alertCallout(form),
      textSection("How to RETURN Your Rented Books", form.howToReturn),
      callout("note", { body: form.shipAddress }),
      has(form.purchase) ? block(rich(form.purchase), 18) : "",
      textSection("Important Details About Your Rented Course Materials", form.details)
    ]
  }
];

// Default closing/delay alert wording (from the Order Confirmation email).
const DEFAULT_ALERT = {
  headline: "Processing Delay Notice",
  message: "CSU Bookstore order fulfillment is closed due to the holiday weekend. Orders received after 2 pm on Friday, September 4 will be processed when we return on Tuesday, September 8."
};

/* ---------- Page wiring ---------- */

const elements = {
  form: document.getElementById("emailForm"),
  templateType: document.getElementById("templateType"),
  templateFields: document.getElementById("templateFields"),
  includeAlert: document.getElementById("includeAlert"),
  alertFields: document.getElementById("alertFields"),
  alertHeadline: document.getElementById("alertHeadline"),
  alertMessage: document.getElementById("alertMessage"),
  alertStart: document.getElementById("alertStart"),
  alertEnd: document.getElementById("alertEnd"),
  resetButton: document.getElementById("resetButton"),
  copyButton: document.getElementById("copyButton"),
  downloadButton: document.getElementById("downloadButton"),
  selectHtmlButton: document.getElementById("selectHtmlButton"),
  formStatus: document.getElementById("formStatus"),
  templateBadge: document.getElementById("templateBadge"),
  emailPreview: document.getElementById("emailPreview"),
  htmlOutput: document.getElementById("htmlOutput"),
  previewEyebrow: document.getElementById("previewEyebrow"),
  previewHeading: document.getElementById("previewHeading"),
  outputEyebrow: document.getElementById("outputEyebrow"),
  htmlOutputHeading: document.getElementById("htmlOutputHeading"),
  importDetails: document.getElementById("importDetails"),
  importInput: document.getElementById("importInput"),
  importButton: document.getElementById("importButton"),
  importFile: document.getElementById("importFile"),
  importStatus: document.getElementById("importStatus"),
  editCard: document.getElementById("editCard"),
  editSource: document.getElementById("editSource"),
  editStatus: document.getElementById("editStatus"),
  backToBuilderButton: document.getElementById("backToBuilderButton"),
  revertButton: document.getElementById("revertButton"),
  insertToken: document.getElementById("insertToken"),
  checkList: document.getElementById("checkList")
};

// "builder" = the template form; "edit" = the visual editor for imported HTML.
let mode = "builder";

function currentTemplate() {
  return EMAIL_TEMPLATES.find((template) => template.id === elements.templateType.value) || EMAIL_TEMPLATES[0];
}

function readAlert() {
  return {
    includeAlert: elements.includeAlert.checked,
    alertHeadline: elements.alertHeadline.value,
    alertMessage: elements.alertMessage.value,
    alertStart: elements.alertStart.value,
    alertEnd: elements.alertEnd.value
  };
}

// Field values exactly as typed (before {placeholders} are filled in).
function readFields(template) {
  const values = {};
  template.fields.forEach((field) => {
    const input = document.getElementById(`field-${field.key}`);
    values[field.key] = input ? input.value : field.value;
  });
  return values;
}

function buildEmailHtml() {
  const template = currentTemplate();
  const fields = readFields(template);
  const alert = readAlert();
  const form = { ...alert, ...fields };
  if (template.rentalTerm) applyRentalTerm(form);
  return emailShell(template, form, template.body(form).filter(Boolean), builderDataComment(template, fields, alert));
}

/*
 * A hidden comment in the <head> of every generated email holds the form
 * values, so importing the HTML later reopens it in the form. It is plain
 * ASCII and never contains "<", ">" or "--", so the CMS will not fill in
 * <<<CODES>>> inside it and it cannot end the comment early.
 */
const DATA_COMMENT_PREFIX = "store-email-builder-data:";
const DATA_COMMENT_RE = /<!--\s*store-email-builder-data:([\s\S]*?)-->\s*/;

function builderDataComment(template, fields, alert) {
  const json = JSON.stringify({ v: 1, template: template.id, fields, alert })
    .replace(/[<>&\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)
    .replace(/--/g, "-\\u002d");
  return `<!-- ${DATA_COMMENT_PREFIX}${json} -->`;
}

function renderTemplateFields(template) {
  elements.templateFields.replaceChildren(...template.fields.map((field) => {
    const wrap = document.createElement("div");
    wrap.className = field.half ? "col-md-6" : field.third ? "col-md-4" : "col-12";
    const label = document.createElement("label");
    label.className = "form-label";
    label.htmlFor = `field-${field.key}`;
    label.textContent = field.label;
    const input = document.createElement(field.rows > 1 ? "textarea" : "input");
    input.className = "form-control";
    input.id = `field-${field.key}`;
    if (field.rows > 1) input.rows = field.rows;
    else input.type = field.type || "text";
    input.value = field.value;
    wrap.append(label, input);
    const nodes = [];
    if (field.heading) {
      const heading = document.createElement("p");
      heading.className = "col-12 fw-bold mb-0";
      heading.textContent = field.heading;
      nodes.push(heading);
    }
    nodes.push(wrap);
    if (field.note) {
      const note = document.createElement("p");
      note.className = "col-12 form-text mt-1";
      note.textContent = field.note;
      nodes.push(note);
    }
    return nodes;
  }).flat());
}

function populateTemplateSelect() {
  elements.templateType.replaceChildren(...EMAIL_TEMPLATES.map((template) => {
    const option = document.createElement("option");
    option.value = template.id;
    option.textContent = template.name;
    return option;
  }));
}

function loadTemplateDefaults() {
  setMode("builder");
  renderTemplateFields(currentTemplate());
  elements.alertHeadline.value = DEFAULT_ALERT.headline;
  elements.alertMessage.value = DEFAULT_ALERT.message;
  elements.alertStart.value = "";
  elements.alertEnd.value = "";
  elements.includeAlert.checked = false;
  elements.alertFields.classList.add("d-none");
  updateOutput();
}

function updateOutput() {
  if (mode !== "builder") return;
  const html = buildEmailHtml();
  elements.htmlOutput.value = html;
  // Preview only: show CMS codes as readable text. The copied HTML is unchanged.
  elements.emailPreview.srcdoc = html.replace(/<<<([A-Za-z0-9_-]+)>>>/g,
    '<span style="background:#fff3bf; color:#6b5300; font-family:monospace; font-size:12px;">&lt;&lt;&lt;$1&gt;&gt;&gt;</span>');
  elements.templateBadge.textContent = currentTemplate().name;
}

async function copyHtml() {
  if (mode === "edit") syncEditorOutput();
  else updateOutput();
  try {
    await navigator.clipboard.writeText(elements.htmlOutput.value);
    showStatus("Generated HTML copied to clipboard.");
  } catch (error) {
    elements.htmlOutput.focus();
    elements.htmlOutput.select();
    showStatus("Copy is blocked by the browser. The HTML has been selected so you can copy it manually.");
  }
}

function downloadHtml() {
  if (mode === "edit") syncEditorOutput();
  else updateOutput();
  const blob = new Blob([elements.htmlOutput.value], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = mode === "edit" ? editor.downloadName : `${currentTemplate().id}.html`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  showStatus("HTML file downloaded.");
}

// Shows a message in the visible panel (or the given one) for a few seconds.
function showStatus(message, { target, error = false, duration = 3500 } = {}) {
  const el = target || (mode === "edit" ? elements.editStatus : elements.formStatus);
  el.textContent = message;
  el.classList.toggle("is-error", error);
  window.clearTimeout(el.statusTimer);
  if (duration) el.statusTimer = window.setTimeout(() => { el.textContent = ""; }, duration);
}

/* ---------- Import ---------- */

function importHtml(rawHtml, sourceName = "") {
  const html = String(rawHtml || "").trim();
  const target = elements.importStatus;
  if (!html) {
    showStatus("Paste the email HTML first, or choose an .html file.", { target, error: true });
    return;
  }

  // Made with this builder: reopen it in the form.
  const match = DATA_COMMENT_RE.exec(html);
  let data = null;
  if (match) {
    try { data = JSON.parse(match[1].trim()); } catch (error) { data = null; }
  }
  const restored = (data && restoreBuilderData(data)) || restoreRecovered(html);
  if (restored) {
    showStatus(restored, { target, duration: 12000 });
    return;
  }

  if (!/<\/?(html|body|table|td|p|div|span|a|h[1-6])\b/i.test(html)) {
    showStatus("That does not look like email HTML. Copy the full HTML source from the CMS and try again.", { target, error: true });
    return;
  }
  startEditing(html, sourceName);
  showStatus(`Opened ${sourceName ? `“${sourceName}”` : "the pasted email"} in the visual editor. Click any text in the preview to change it.`, { target, duration: 8000 });
}

// Returns a status message, or "" when the saved data could not be used.
function restoreBuilderData(data, note = "") {
  const template = EMAIL_TEMPLATES.find((t) => t.id === data.template);
  if (!template || !data.fields) return "";

  elements.templateType.value = template.id;
  loadTemplateDefaults();
  let missing = 0;
  template.fields.forEach((field) => {
    const input = document.getElementById(`field-${field.key}`);
    if (typeof data.fields[field.key] === "string") input.value = data.fields[field.key];
    else missing += 1;
  });
  const alert = data.alert || {};
  if (typeof alert.alertHeadline === "string") elements.alertHeadline.value = alert.alertHeadline;
  if (typeof alert.alertMessage === "string") elements.alertMessage.value = alert.alertMessage;
  elements.alertStart.value = alert.alertStart || "";
  elements.alertEnd.value = alert.alertEnd || "";
  elements.includeAlert.checked = Boolean(alert.includeAlert);
  elements.alertFields.classList.toggle("d-none", !elements.includeAlert.checked);
  updateOutput();
  elements.form.scrollIntoView({ behavior: "smooth", block: "start" });
  if (note) return note.replace("{name}", template.name);
  return `Reopened your ${template.name} email in the form with its saved wording.${missing ? ` ${missing} newer field${missing === 1 ? "" : "s"} use the default wording; check ${missing === 1 ? "it" : "them"} before copying.` : ""}`;
}

/* ---------- Reading the wording back out of builder HTML ----------
 * Emails made with the builder before it saved its data comment are read
 * back by building each template with a stand-in marker in every field.
 * The HTML between the markers is fixed for that template, so finding those
 * fixed pieces in the pasted email leaves exactly each field's HTML, which
 * is turned back into field text (**bold**, "- " bullets, [links](...)).
 * Empty fields drop whole blocks, so a few patterns of empty fields are
 * tried. The result is checked by rebuilding the email and comparing.
 */

// Whitespace between tags and runs of spaces are ignored when comparing.
function normalizeHtml(html) {
  // Codes look like tags to these patterns, so they are set aside first.
  return String(html).replace(DATA_COMMENT_RE, "").replace(TOKEN_RE, "\uE102$1\uE103")
    .replace(/\s+/g, " ").replace(/>\s+</g, "><").replace(/\s+>/g, ">").trim()
    .replace(/\uE102([A-Za-z0-9_-]+)\uE103/g, "<<<$1>>>");
}

function buildWithValues(template, values) {
  const form = { includeAlert: false, alertHeadline: "", alertMessage: "", alertStart: "", alertEnd: "", ...values };
  if (template.rentalTerm) applyRentalTerm(form);
  return emailShell(template, form, template.body(form).filter(Boolean));
}

// filled: keys that hold text. Returns { captured } on a full match, or
// { reached } with how far into the email the match got.
function matchTemplate(template, target, filled, includeAlert) {
  const keys = [...filled, ...(includeAlert ? ["alertHeadline", "alertMessage"] : [])];
  const values = {};
  template.fields.forEach((field) => { values[field.key] = field.type === "date" ? field.value : ""; });
  keys.forEach((key, i) => { values[key] = `\uE100${i}\uE101`; });
  values.includeAlert = includeAlert;
  // Spacing around a field depends on its content, so it is matched loosely.
  const pattern = normalizeHtml(buildWithValues(template, values)).replace(/\s*(\uE100\d+\uE101)\s*/g, "$1");

  const parts = pattern.split(/\uE100(\d+)\uE101/);
  if (!target.startsWith(parts[0])) {
    let same = 0;
    while (same < parts[0].length && target[same] === parts[0][same]) same += 1;
    return { reached: same };
  }
  let pos = parts[0].length;
  const captured = {};
  for (let i = 1; i < parts.length; i += 2) {
    const key = keys[Number(parts[i])];
    const literal = parts[i + 1];
    const end = literal ? target.indexOf(literal, pos) : target.length;
    if (end < 0) return { reached: pos };
    const html = target.slice(pos, end).trim();
    // Field text never holds layout, so a match that skipped over a block is wrong.
    if (/<(table|tr|td|h[1-3])\b/i.test(html.replace(TOKEN_RE, ""))) return { reached: pos };
    if (key in captured && captured[key] !== html) return { reached: pos };
    captured[key] = html;
    pos = end + literal.length;
  }
  if (pos !== target.length) return { reached: pos };
  return { captured };
}

// Which fields are filled in is not known, so start from the template's
// defaults and keep switching the one field (or the alert) that lets the
// match get furthest into the email.
function searchTemplate(template, target) {
  const keys = template.fields.filter((f) => f.type !== "date" && !["semester", "lateFee"].includes(f.key)).map((f) => f.key);
  let filled = new Set(keys.filter((key) => has(template.fields.find((f) => f.key === key).value)));
  let includeAlert = false;
  let best = matchTemplate(template, target, [...filled], includeAlert);
  const bodyStart = target.indexOf("<body");
  const options = [...keys, "alert"];
  const attempt = (switches) => {
    const tryFilled = new Set(filled);
    let tryAlert = includeAlert;
    switches.forEach((key) => {
      if (key === "alert") tryAlert = !tryAlert;
      else if (tryFilled.has(key)) tryFilled.delete(key);
      else tryFilled.add(key);
    });
    const result = matchTemplate(template, target, keys.filter((k) => tryFilled.has(k)), tryAlert);
    return { score: result.captured ? Infinity : result.reached, result, filled: tryFilled, includeAlert: tryAlert };
  };
  for (let step = 0; step < 12 && !best.captured; step += 1) {
    let next = null;
    const consider = (candidate) => { if (!next || candidate.score > next.score) next = candidate; };
    options.forEach((key) => consider(attempt([key])));
    // Two changes can be needed together (a box removed and another added
    // in the same spot). Only worth trying once the email's body matches.
    if (next.score <= best.reached && best.reached > bodyStart) {
      options.forEach((a, i) => options.slice(i + 1).forEach((b) => consider(attempt([a, b]))));
    }
    if (next.score <= best.reached) break;
    ({ filled, includeAlert } = next);
    best = next.result;
  }
  return best.captured ? { captured: best.captured, includeAlert } : null;
}

// Field HTML (from rich() or inline()) back to the text typed in the form.
function htmlToFieldText(html) {
  const doc = new DOMParser().parseFromString(`<body>${html.replace(TOKEN_RE, (m, n) => MARK_OPEN + n + MARK_CLOSE)}</body>`, "text/html");
  const inlineText = (node) => Array.from(node.childNodes).map((child) => {
    if (child.nodeType === Node.TEXT_NODE) return child.data;
    if (child.nodeType !== Node.ELEMENT_NODE) return "";
    const tag = child.tagName;
    const inner = inlineText(child);
    if (tag === "BR") return "\n";
    if (tag === "STRONG" || tag === "B") return `**${inner}**`;
    if (tag === "A") {
      const href = child.getAttribute("href") || "";
      if (href === inner || href === `mailto:${inner}`) return inner;
      return `[${inner}](${href})`;
    }
    return inner;
  }).join("");
  const blocks = Array.from(doc.body.childNodes).filter((n) => n.nodeType === Node.ELEMENT_NODE || n.data.trim());
  const isRich = blocks.length && blocks.every((n) => n.tagName === "P" || n.tagName === "UL");
  const text = isRich
    ? blocks.map((n, i) => {
      const text = n.tagName === "UL" ? Array.from(n.children).map((li) => `- ${inlineText(li)}`).join("\n") : inlineText(n);
      // A list right after a paragraph usually has no blank line before it.
      return (i === 0 ? "" : n.tagName === "UL" && blocks[i - 1].tagName === "P" ? "\n" : "\n\n") + text;
    }).join("")
    : inlineText(doc.body);
  return text.trim().replace(MARK_RE, "<<<$1>>>").replace(/\u00a0/g, " ");
}

// Rental emails: put {semester}, {dueDate}... back and fill the term fields.
function recoverRentalTerm(template, fields) {
  const names = ["semester", "dueDate", "dueDateShort", "lateFeeDate", "lateFee", "chargeDate"];
  const found = {};
  template.fields.forEach((field) => {
    if (!/\{(semester|dueDate|dueDateShort|lateFeeDate|lateFee|chargeDate)\}/.test(field.value) || typeof fields[field.key] !== "string") return;
    const order = [];
    const source = field.value.split(/\{(semester|dueDate|dueDateShort|lateFeeDate|lateFee|chargeDate)\}/).map((part, i) => {
      if (i % 2) { order.push(part); return "(.+?)"; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("");
    const m = new RegExp(`^${source}$`, "s").exec(fields[field.key]);
    if (m) order.forEach((name, i) => { if (!found[name]) found[name] = m[i + 1]; });
  });
  if (!found.semester && !found.dueDate && !found.dueDateShort) return;
  const toIso = (text) => {
    const date = new Date(String(text).replace(/^[A-Za-z]+,\s*/, ""));
    if (Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  };
  if (found.semester) fields.semester = found.semester;
  if (found.lateFee) fields.lateFee = found.lateFee;
  const due = toIso(found.dueDate || found.dueDateShort);
  if (due) fields.dueDate = due;
  if (found.lateFeeDate && toIso(found.lateFeeDate)) fields.lateFeeDate = toIso(found.lateFeeDate);
  if (found.chargeDate && toIso(found.chargeDate)) fields.chargeDate = toIso(found.chargeDate);
  // Longest first, so "Friday, August 7, 2026" is replaced before "August 7, 2026".
  const replacements = names.filter((n) => found[n]).map((n) => [found[n], `{${n}}`]).sort((a, b) => b[0].length - a[0].length);
  template.fields.forEach((field) => {
    if (field.type === "date" || ["semester", "lateFee"].includes(field.key) || typeof fields[field.key] !== "string") return;
    replacements.forEach(([value, placeholder]) => { fields[field.key] = fields[field.key].split(value).join(placeholder); });
  });
}

function recoverFromHtml(html) {
  const target = normalizeHtml(html.replace(ESCAPED_TOKEN_RE, "<<<$1>>>"));
  const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? titleMatch[1].trim() : "";
  const candidates = EMAIL_TEMPLATES.filter((t) => !title || safeText(t.title) === title);

  for (const template of candidates) {
    {
      {
        const result = searchTemplate(template, target);
        if (!result) continue;
        const { includeAlert } = result;
        const fields = {};
        template.fields.forEach((field) => { fields[field.key] = field.type === "date" || ["semester", "lateFee"].includes(field.key) ? field.value : ""; });
        Object.entries(result.captured).forEach(([key, fieldHtml]) => { fields[key] = htmlToFieldText(fieldHtml); });
        if (template.rentalTerm) recoverRentalTerm(template, fields);
        const alert = {
          includeAlert,
          alertHeadline: includeAlert ? fields.alertHeadline : DEFAULT_ALERT.headline,
          alertMessage: includeAlert ? fields.alertMessage : DEFAULT_ALERT.message,
          alertStart: "",
          alertEnd: ""
        };
        delete fields.alertHeadline;
        delete fields.alertMessage;
        const exact = normalizeHtml(buildWithValues(template, { ...alert, ...fields })) === target;
        return { data: { template: template.id, fields, alert }, exact };
      }
    }
  }
  return null;
}

function restoreRecovered(html) {
  const recovered = recoverFromHtml(html);
  if (!recovered) return "";
  return restoreBuilderData(recovered.data, recovered.exact
    ? "Reopened your {name} email in the form with its current wording. Edit the fields, then copy the new HTML."
    : "Reopened your {name} email in the form. A few details may not have come through exactly, so compare the preview with the CMS before copying.");
}

/* ---------- Visual editor for imported HTML ----------
 * The imported email is shown in the preview with its body editable. CMS
 * codes are swapped for markers before the browser reads the HTML (the
 * browser would otherwise read <<<ORDERNUM>>> as a tag) and shown as
 * yellow chips that cannot be typed into. Copy/Download turn everything
 * back into plain HTML with the codes restored.
 */

const TOKEN_RE = /<<<([A-Za-z0-9_-]+)>>>/g;
const ESCAPED_TOKEN_RE = /&lt;&lt;&lt;([A-Za-z0-9_-]+)&gt;&gt;&gt;/g;
const MARK_OPEN = "\uE000";
const MARK_CLOSE = "\uE001";
const MARK_RE = /\uE000([A-Za-z0-9_-]+)\uE001/g;
const EDITOR_STYLE_ID = "seb-editor-style";
// After these tags the browser moves stray text out of the table, so a code
// there (often one the CMS replaces with whole table rows) is kept as a comment.
const TABLE_CONTEXT = new Set(["table", "tbody", "thead", "tfoot", "tr", "/tr", "/td", "/th", "/tbody", "/thead", "/tfoot", "/caption", "/colgroup"]);

const editor = {
  original: "",
  isFragment: false,
  downloadName: "edited-email.html",
  literals: [],
  syncTimer: 0,
  sourceTimer: 0,
  notes: []
};

function setMode(next) {
  mode = next;
  const editing = mode === "edit";
  elements.form.classList.toggle("d-none", editing);
  elements.editCard.classList.toggle("d-none", !editing);
  elements.previewEyebrow.textContent = editing ? "Visual editor" : "Live preview";
  elements.previewHeading.textContent = editing ? "Click any text to edit it" : "Generated email";
  elements.outputEyebrow.textContent = editing ? "Copy/paste output (you can edit this too)" : "Copy/paste output";
  elements.htmlOutputHeading.textContent = editing ? "Edited HTML" : "Generated HTML";
  if (!editing) {
    elements.emailPreview.onload = null;
    window.clearTimeout(editor.syncTimer);
    window.clearTimeout(editor.sourceTimer);
  }
}

function startEditing(html, sourceName) {
  editor.original = html;
  editor.isFragment = !/<html[\s>]/i.test(html);
  editor.downloadName = sourceName ? sourceName.replace(/(\.html?)?$/i, "-edited.html") : "edited-email.html";
  setMode("edit");
  elements.editSource.textContent = sourceName ? `Imported: ${sourceName}` : "Imported email";
  elements.templateBadge.textContent = "Imported HTML";
  elements.htmlOutput.value = cleanHtml(html);
  loadEditor(html);
  elements.editCard.scrollIntoView({ behavior: "smooth", block: "start" });
}

/*
 * Codes the CMS would not fill in, such as <<ORDERNUM>>> or <<<ORDER NUM>>>.
 * When the name is a known code it is corrected; otherwise it is kept exactly
 * as typed (the browser would otherwise read it as a tag) and flagged.
 */
const NEAR_MISS_RE = /<{2,}\s*[A-Za-z][A-Za-z0-9_ -]*\s*>+|<+\s*[A-Za-z][A-Za-z0-9_ -]*\s*>{2,}/g;
const LITERAL_RE = /\uE002(\d+)\uE003/g;

function repairBrokenCodes(html) {
  const fixed = [];
  const kept = [];
  const out = html.replace(NEAR_MISS_RE, (m) => {
    if (/^<<<[A-Za-z0-9_-]+>>>$/.test(m)) return m;
    const name = m.replace(/[<>\s]/g, "").toUpperCase();
    if (KNOWN_TOKENS.has(name)) {
      fixed.push([m, name]);
      return `<<<${name}>>>`;
    }
    kept.push(m);
    return `\uE002${editor.literals.push(m) - 1}\uE003`;
  });
  return { html: out, fixed, kept };
}

function protectTokens(html) {
  let tableCodes = 0;
  let lastTag = "";
  const scan = /<!--[\s\S]*?-->|<<<([A-Za-z0-9_-]+)>>>|<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g;
  const out = html.replace(scan, (m, token, slash, tag) => {
    if (token) {
      if (TABLE_CONTEXT.has(lastTag)) {
        tableCodes += 1;
        return `<!--seb-token:${token}-->`;
      }
      return m;
    }
    if (tag) lastTag = `${slash}${tag.toLowerCase()}`;
    return m;
  });
  // Every other code (text, attributes, comments, <title>) becomes a marker.
  return { html: out.replace(TOKEN_RE, (m, name) => MARK_OPEN + name + MARK_CLOSE), tableCodes };
}

function tokenChip(doc, name) {
  const chip = doc.createElement("span");
  chip.className = "seb-token";
  chip.dataset.cmsToken = name;
  chip.contentEditable = "false";
  chip.textContent = `<<<${name}>>>`;
  return chip;
}

function wrapTokens(doc) {
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (/[\uE000\uE002]/.test(node.data) && !node.parentElement.closest("style, script, title")) nodes.push(node);
  }
  nodes.forEach((node) => {
    const fragment = doc.createDocumentFragment();
    node.data.split(/(\uE000[A-Za-z0-9_-]+\uE001|\uE002\d+\uE003)/).forEach((part) => {
      const token = /^\uE000([A-Za-z0-9_-]+)\uE001$/.exec(part);
      const literal = /^\uE002(\d+)\uE003$/.exec(part);
      if (token) fragment.append(tokenChip(doc, token[1]));
      else if (literal) {
        const chip = doc.createElement("span");
        chip.className = "seb-token seb-broken";
        chip.dataset.literal = literal[1];
        chip.contentEditable = "false";
        chip.textContent = editor.literals[Number(literal[1])];
        fragment.append(chip);
      } else if (part) fragment.append(doc.createTextNode(part));
    });
    node.replaceWith(fragment);
  });
}

function serializeDocument(doc) {
  return Array.from(doc.childNodes).map((node) => {
    if (node.nodeType === Node.DOCUMENT_TYPE_NODE) {
      return `<!DOCTYPE ${node.name}${node.publicId ? ` PUBLIC "${node.publicId}"` : ""}${node.systemId ? ` "${node.systemId}"` : ""}>`;
    }
    if (node.nodeType === Node.COMMENT_NODE) return `<!--${node.data}-->`;
    return node.outerHTML || "";
  }).join("\n");
}

const EDITOR_CSS = `
  body[contenteditable] { outline: none; caret-color: #c2410c; }
  body[contenteditable] :is(p, h1, h2, h3, h4, h5, h6, li, a, td:not(:has(table, p, div, ul, ol, h1, h2, h3, h4))):hover {
    outline: 1px dashed rgba(194, 65, 12, .55); outline-offset: 2px; cursor: text;
  }
  .seb-token { background: #fff3bf !important; color: #6b5300 !important; font-family: monospace !important;
    font-size: 12px !important; font-weight: normal !important; border-radius: 3px; padding: 0 2px; cursor: default; }
  .seb-broken { background: #fde2e1 !important; color: #b42318 !important; }
`;

function loadEditor(rawHtml, { keepScroll = false } = {}) {
  const fixedEscapes = (rawHtml.match(ESCAPED_TOKEN_RE) || []).length;
  editor.literals = [];
  const repaired = repairBrokenCodes(rawHtml.replace(ESCAPED_TOKEN_RE, "<<<$1>>>"));
  const { html: safe, tableCodes } = protectTokens(repaired.html);
  editor.notes = [];
  repaired.fixed.forEach(([typo, name]) => editor.notes.push(["info", `Fixed a mistyped code: <code>${escapeHtml(typo)}</code> is now <code>&lt;&lt;&lt;${name}&gt;&gt;&gt;</code>.`]));
  repaired.kept.forEach((code) => editor.notes.push(["warn", `<code>${escapeHtml(code)}</code> looks like a mistyped CMS code (shown in red), so the CMS will not fill it in. Codes need exactly three <code>&lt;</code>, three <code>&gt;</code> and no spaces; fix it in the HTML box.`]));
  if (fixedEscapes) editor.notes.push(["info", `${fixedEscapes} code${fixedEscapes === 1 ? " was" : "s were"} saved as escaped text (<code>&amp;lt;&amp;lt;&amp;lt;</code>), which the CMS would print instead of filling in. The output fixes ${fixedEscapes === 1 ? "it" : "them"}.`]);
  if (tableCodes) editor.notes.push(["info", `${tableCodes} code${tableCodes === 1 ? " sits" : "s sit"} between table rows (usually item lists the CMS fills in). ${tableCodes === 1 ? "It is" : "They are"} kept exactly where ${tableCodes === 1 ? "it is" : "they are"} but not shown in the preview.`]);

  const doc = new DOMParser().parseFromString(safe, "text/html");
  wrapTokens(doc);
  const style = doc.createElement("style");
  style.id = EDITOR_STYLE_ID;
  style.textContent = EDITOR_CSS;
  doc.head.append(style);
  doc.body.setAttribute("contenteditable", "true");

  const frame = elements.emailPreview;
  const scrollY = keepScroll && frame.contentWindow ? frame.contentWindow.scrollY : 0;
  frame.onload = () => {
    const frameDoc = frame.contentDocument;
    if (!frameDoc || mode !== "edit") return;
    frameDoc.execCommand("styleWithCSS", false, false);
    frameDoc.addEventListener("input", scheduleEditorSync);
    frameDoc.addEventListener("paste", (event) => {
      const text = event.clipboardData && event.clipboardData.getData("text/plain");
      if (text == null) return;
      event.preventDefault();
      frameDoc.execCommand("insertText", false, text);
    });
    if (scrollY) frame.contentWindow.scrollTo(0, scrollY);
    populateTokenSelect();
    renderChecks();
  };
  frame.srcdoc = serializeDocument(doc);
}

// The editor's current content as clean, email-ready HTML.
function exportEditor() {
  const frameDoc = elements.emailPreview.contentDocument;
  if (!frameDoc || !frameDoc.body) return elements.htmlOutput.value;
  const doc = frameDoc.cloneNode(true);
  const style = doc.getElementById(EDITOR_STYLE_ID);
  if (style) style.remove();
  doc.body.removeAttribute("contenteditable");
  doc.querySelectorAll("[data-cms-token]").forEach((chip) => {
    chip.replaceWith(doc.createTextNode(MARK_OPEN + chip.dataset.cmsToken + MARK_CLOSE));
  });
  doc.querySelectorAll("[data-literal]").forEach((chip) => {
    chip.replaceWith(doc.createTextNode(`\uE002${chip.dataset.literal}\uE003`));
  });
  return cleanHtml(editor.isFragment ? doc.body.innerHTML : serializeDocument(doc));
}

function cleanHtml(html) {
  return html
    .replace(MARK_RE, "<<<$1>>>")
    .replace(LITERAL_RE, (m, i) => editor.literals[Number(i)] ?? "")
    .replace(/<!--seb-token:([A-Za-z0-9_-]+)-->/g, "<<<$1>>>")
    .replace(ESCAPED_TOKEN_RE, "<<<$1>>>")
    // Saved builder data would no longer match hand-edited HTML.
    .replace(DATA_COMMENT_RE, "")
    // Special characters as entities, so the CMS cannot garble them.
    .replace(/[^\x00-\x7f]/gu, (c) => (c === "\u00a0" ? "&nbsp;" : `&#${c.codePointAt(0)};`));
}

function scheduleEditorSync() {
  window.clearTimeout(editor.syncTimer);
  editor.syncTimer = window.setTimeout(syncEditorOutput, 250);
}

function syncEditorOutput() {
  window.clearTimeout(editor.syncTimer);
  if (mode !== "edit") return;
  elements.htmlOutput.value = exportEditor();
  renderChecks();
}

// Typing in the HTML box reloads the preview after a short pause.
function onSourceEdited() {
  if (mode !== "edit") return;
  window.clearTimeout(editor.sourceTimer);
  editor.sourceTimer = window.setTimeout(() => loadEditor(elements.htmlOutput.value, { keepScroll: true }), 700);
}

function renderChecks() {
  const html = elements.htmlOutput.value;
  const frameDoc = elements.emailPreview.contentDocument;
  const items = [...editor.notes];

  const counts = {};
  for (const m of html.matchAll(TOKEN_RE)) counts[m[1]] = (counts[m[1]] || 0) + 1;
  const names = Object.keys(counts).sort();
  items.push(names.length
    ? ["ok", `${names.length} CMS code${names.length === 1 ? "" : "s"}: ${names.map((n) => `<code>${n}</code>${counts[n] > 1 ? ` ×${counts[n]}` : ""}`).join(", ")}`]
    : ["info", "No CMS codes found."]);
  const originalNames = new Set([...cleanHtml(editor.original).matchAll(TOKEN_RE)].map((m) => m[1]));
  const removed = [...originalNames].filter((n) => !counts[n]);
  if (removed.length) items.push(["warn", `Removed since import: ${removed.map((n) => `<code>${n}</code>`).join(", ")}`]);

  if (frameDoc && frameDoc.body) {
    frameDoc.querySelectorAll("a").forEach((a) => {
      const href = (a.getAttribute("href") || "").trim();
      const label = escapeHtml((a.textContent || "").trim().slice(0, 60) || "(no text)");
      if (!href || href === "#" || /^javascript:/i.test(href)) items.push(["warn", `Link “${label}” does not go anywhere.`]);
      else if (/^http:\/\//i.test(href)) items.push(["warn", `Link “${label}” uses http://. Use https:// if the site supports it.`]);
    });
    frameDoc.querySelectorAll("img").forEach((img) => {
      const src = escapeHtml((img.getAttribute("src") || "").split("/").pop().slice(0, 60));
      if (!img.hasAttribute("alt")) items.push(["warn", `Image <code>${src}</code> has no alt text.`]);
      if (/^http:\/\//i.test(img.getAttribute("src") || "")) items.push(["warn", `Image <code>${src}</code> uses http://, which some email clients block.`]);
    });
  }

  const kb = new Blob([html]).size / 1024;
  items.push(kb > 90
    ? ["warn", `HTML is ${kb.toFixed(0)} KB. Gmail cuts off emails over about 102 KB, and item lists add more.`]
    : ["ok", `HTML size: ${kb.toFixed(1)} KB.`]);
  items.push(cleanHtml(editor.original) === html ? ["info", "No changes yet."] : ["ok", "Edited since import. Copy or download the HTML when you are done."]);

  const icons = { ok: "fa-circle-check", warn: "fa-triangle-exclamation", info: "fa-circle-info" };
  elements.checkList.innerHTML = items.map(([kind, text]) => `<li><i class="fa-solid ${icons[kind]}" aria-hidden="true"></i><span>${text}</span></li>`).join("");
}

/* ---------- Editor toolbar ---------- */

// Every <<<CODE>>> used by the templates, plus any in the imported email.
const KNOWN_TOKENS = (() => {
  const names = new Set();
  EMAIL_TEMPLATES.forEach((template) => {
    const form = { includeAlert: false, alertHeadline: "", alertMessage: "", alertStart: "", alertEnd: "" };
    template.fields.forEach((field) => { form[field.key] = field.value; });
    if (template.rentalTerm) applyRentalTerm(form);
    const text = template.body(form).join("") + Object.values(form).join(" ");
    for (const m of text.matchAll(TOKEN_RE)) names.add(m[1]);
  });
  return names;
})();

function populateTokenSelect() {
  const names = new Set(KNOWN_TOKENS);
  for (const m of elements.htmlOutput.value.matchAll(TOKEN_RE)) names.add(m[1]);
  const first = new Option("Insert CMS code…", "");
  elements.insertToken.replaceChildren(first, ...[...names].sort().map((n) => new Option(`<<<${n}>>>`, n)));
}

// The editor document with the cursor inside its body, or null.
function editorSelection() {
  const frameDoc = elements.emailPreview.contentDocument;
  const selection = frameDoc && frameDoc.getSelection();
  if (!selection || !selection.rangeCount || !frameDoc.body.contains(selection.anchorNode)) return null;
  return { doc: frameDoc, selection };
}

function runEditorCommand(command) {
  const frame = elements.emailPreview;
  const frameDoc = frame.contentDocument;
  if (!frameDoc || mode !== "edit") return;
  frame.contentWindow.focus();

  if (command === "undo" || command === "redo") {
    frameDoc.execCommand(command);
    scheduleEditorSync();
    return;
  }
  const current = editorSelection();
  if (!current) {
    showStatus("Click in the email preview first, then use the toolbar.", { error: true });
    return;
  }
  const { selection } = current;
  const anchorNode = selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentElement;
  const existingLink = anchorNode && anchorNode.closest("a");

  if (command === "link") {
    const href = window.prompt("Link address (https://… or mailto:…). Leave empty to remove the link.", existingLink ? existingLink.getAttribute("href") : "https://");
    if (href === null) return;
    const url = href.trim();
    if (!url || url === "https://") {
      if (existingLink) existingLink.replaceWith(...existingLink.childNodes);
    } else if (existingLink) {
      existingLink.setAttribute("href", url);
    } else if (selection.isCollapsed) {
      showStatus("Select the words to link first.", { error: true });
      return;
    } else {
      frameDoc.execCommand("createLink", false, "seb-new-link");
      frameDoc.querySelectorAll('a[href="seb-new-link"]').forEach((a) => {
        a.setAttribute("href", url);
        if (!a.getAttribute("style")) a.setAttribute("style", `color:${BRAND.green}; text-decoration:underline;`);
      });
    }
  } else if (command === "unlink") {
    if (existingLink && selection.isCollapsed) existingLink.replaceWith(...existingLink.childNodes);
    else frameDoc.execCommand("unlink");
  } else {
    frameDoc.execCommand(command);
  }
  scheduleEditorSync();
}

function insertTokenAtCursor() {
  const name = elements.insertToken.value;
  elements.insertToken.value = "";
  if (!name) return;
  const current = editorSelection();
  if (!current) {
    showStatus("Click in the email preview where the code should go, then pick it again.", { error: true });
    return;
  }
  elements.emailPreview.contentWindow.focus();
  current.doc.execCommand("insertHTML", false, tokenChip(current.doc, name).outerHTML);
  scheduleEditorSync();
}

function revertEdits() {
  if (elements.htmlOutput.value !== cleanHtml(editor.original) && !window.confirm("Undo every change since you imported this email?")) return;
  elements.htmlOutput.value = cleanHtml(editor.original);
  loadEditor(editor.original);
  showStatus("Back to the email as imported.");
}

function leaveEditor() {
  if (elements.htmlOutput.value !== cleanHtml(editor.original) && !window.confirm("Leave the visual editor? Copy or download your edited HTML first if you need it.")) return;
  loadTemplateDefaults();
}

function bindEvents() {
  elements.templateType.addEventListener("change", loadTemplateDefaults);
  elements.includeAlert.addEventListener("change", () => {
    elements.alertFields.classList.toggle("d-none", !elements.includeAlert.checked);
    updateOutput();
  });
  elements.resetButton.addEventListener("click", loadTemplateDefaults);
  document.querySelectorAll('[data-action="copy"]').forEach((button) => button.addEventListener("click", copyHtml));
  document.querySelectorAll('[data-action="download"]').forEach((button) => button.addEventListener("click", downloadHtml));
  elements.importButton.addEventListener("click", () => importHtml(elements.importInput.value));
  elements.importFile.addEventListener("change", async () => {
    const file = elements.importFile.files[0];
    if (!file) return;
    const text = await file.text();
    elements.importInput.value = text;
    elements.importFile.value = "";
    importHtml(text, file.name);
  });
  elements.backToBuilderButton.addEventListener("click", leaveEditor);
  elements.revertButton.addEventListener("click", revertEdits);
  elements.insertToken.addEventListener("change", insertTokenAtCursor);
  elements.htmlOutput.addEventListener("input", onSourceEdited);
  document.querySelectorAll("[data-command]").forEach((button) => {
    // Keep the cursor in the email while clicking toolbar buttons.
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => runEditorCommand(button.dataset.command));
  });
  elements.selectHtmlButton.addEventListener("click", () => {
    elements.htmlOutput.focus();
    elements.htmlOutput.select();
  });
  elements.form.addEventListener("input", updateOutput);
  elements.form.addEventListener("change", updateOutput);
  elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    updateOutput();
  });
}

populateTemplateSelect();
bindEvents();
loadTemplateDefaults();
