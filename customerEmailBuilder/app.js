(() => {
  'use strict';

  const config = window.CUSTOMER_EMAIL_BUILDER_CONFIG;
  if (!config) throw new Error('Customer Email Builder template configuration is missing.');

  const $ = id => document.getElementById(id);
  const form = $('builderForm');
  const templateSelect = $('templateType');

  // Build the selector from templates.js so labels and ordering stay editable there.
  Object.entries(config.templates).forEach(([value, template]) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = template.label;
    templateSelect.appendChild(option);
  });

  Object.entries(config.signatures).forEach(([value, signature]) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = signature.label;
    $('signatureOption').appendChild(option);
  });

  // Build three substitution rows. Each is a different item (name typed in)
  // or the same item in a different size (uses the unavailable item's name).
  for (let i = 1; i <= 3; i++) {
    $('substitutionRows').insertAdjacentHTML('beforeend', `
      <div class="border rounded-3 p-3 bg-white">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
          <div class="fw-semibold small">Substitution ${i}</div>
          <label class="visually-hidden" for="subType${i}">Substitution ${i} type</label>
          <select class="form-select form-select-sm w-auto" id="subType${i}">
            <option value="item">Different item</option>
            <option value="size">Same item, different size</option>
          </select>
        </div>
        <div class="row g-2">
          <div class="col-12" id="subNameWrap${i}"><label class="visually-hidden" for="subName${i}">Substitution ${i} name</label><input class="form-control" id="subName${i}" type="text" placeholder="Product name"></div>
          <div class="col-12 d-none" id="subSizeWrap${i}"><label class="visually-hidden" for="subSize${i}">Substitution ${i} size</label><input class="form-control" id="subSize${i}" type="text" placeholder="Size, e.g. XL"></div>
          <div class="col-sm-5"><label class="visually-hidden" for="subPrice${i}">Substitution ${i} price</label><input class="form-control" id="subPrice${i}" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0.00"></div>
          <div class="col-sm-7"><label class="visually-hidden" for="subUrl${i}">Substitution ${i} URL</label><input class="form-control" id="subUrl${i}" type="url" placeholder="https://..." aria-describedby="subUrlWarning${i}"></div>
          <div class="col-12"><div class="alert alert-warning border-warning fw-semibold py-2 mb-0 d-none" id="subUrlWarning${i}" role="alert">${config.productUrlValidation.warning}</div></div>
        </div>
      </div>`);
  }

  const copyTemplate = template => ({
    subject: template.subject,
    body: template.body,
    note: template.note
  });
  const defaultTemplates = Object.fromEntries(
    Object.entries(config.templates).map(([key, template]) => [key, copyTemplate(template)])
  );
  const templates = Object.fromEntries(
    Object.entries(defaultTemplates).map(([key, template]) => [key, copyTemplate(template)])
  );

  let savedTemplates = {};
  try {
    savedTemplates = JSON.parse(localStorage.getItem(config.storageKey) || '{}');
    Object.entries(savedTemplates).forEach(([key, value]) => {
      const valid = templates[key] && ['subject', 'body', 'note'].every(field => typeof value[field] === 'string');
      if (valid) templates[key] = copyTemplate(value);
    });
  } catch {
    savedTemplates = {};
  }

  /* ---------- Formatted text boxes (bold, italics, bullets) ----------
   * "Hours during break" and the custom note are small editors. Their content
   * is reduced to a safe set of tags: <strong>, <em>, <ul>/<li>, and line breaks
   * written as "\n". The email is built as text with a marker where each box
   * goes; the marker becomes formatted HTML for the preview and the Copy
   * button, and plain text (bullets as "•") everywhere else.
   */
  const RICH_IDS = ['breakHours', 'customNote'];
  const richMarker = id => `\uE000${id}\uE000`;

  function escapeHtml(value) {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function richToHtml(root) {
    let out = '';
    const endLine = () => { if (out && !out.endsWith('\n')) out += '\n'; };
    const walk = node => {
      node.childNodes.forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) {
          out += escapeHtml(child.data.replace(/\u00a0/g, ' '));
          return;
        }
        if (child.nodeType !== Node.ELEMENT_NODE) return;
        const tag = child.tagName;
        const weight = child.style && child.style.fontWeight;
        if (tag === 'BR') { out += '\n'; return; }
        if (tag === 'B' || tag === 'STRONG' || weight === 'bold' || Number(weight) >= 600) {
          out += '<strong>'; walk(child); out += '</strong>'; return;
        }
        if (tag === 'I' || tag === 'EM' || (child.style && child.style.fontStyle === 'italic')) {
          out += '<em>'; walk(child); out += '</em>'; return;
        }
        if (tag === 'UL' || tag === 'OL') {
          endLine();
          out += '<ul>';
          child.childNodes.forEach(li => {
            if (li.nodeType !== Node.ELEMENT_NODE) return;
            const start = out.length;
            out += '<li>';
            walk(li);
            out = out.slice(0, start) + out.slice(start).replace(/\n+$/, '') + '</li>';
          });
          out += '</ul>\n';
          return;
        }
        if (tag === 'DIV' || tag === 'P' || tag === 'LI') {
          endLine();
          const start = out.length;
          walk(child);
          // A line holding only a line break is an empty line, not two.
          out = out.slice(0, start) + out.slice(start).replace(/\n$/, '');
          out += '\n';
          return;
        }
        walk(child);
      });
    };
    walk(root);
    return out
      .replace(/<(strong|em)><\/\1>/g, '')
      .replace(/\n<ul>/g, '<ul>')
      .replace(/<\/ul>\n/g, '</ul>')
      .replace(/^\n+|\n+$/g, '');
  }

  function richHtmlToText(html) {
    return html
      .replace(/<ul>/g, '\n').replace(/<\/ul>/g, '\n')
      .replace(/<li>/g, '• ').replace(/<\/li>/g, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\n+|\n+$/g, '');
  }

  function richContent(id) {
    const html = richToHtml($(id));
    const text = richHtmlToText(html);
    return text.trim() ? { html, text } : { html: '', text: '' };
  }

  function updateRichState(editor) {
    editor.classList.toggle('is-empty', !editor.textContent.trim() && !editor.querySelector('li'));
  }

  function updateToolbarState() {
    document.querySelectorAll('.rich-toolbar').forEach(toolbar => {
      const editor = $(toolbar.dataset.target);
      const selection = window.getSelection();
      const inside = selection.rangeCount && editor.contains(selection.anchorNode);
      toolbar.querySelectorAll('[data-format]').forEach(button => {
        let on = false;
        if (inside) { try { on = document.queryCommandState(button.dataset.format); } catch {} }
        button.classList.toggle('active', Boolean(on));
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  }

  function setupRichEditors() {
    try { document.execCommand('styleWithCSS', false, false); } catch {}
    RICH_IDS.forEach(id => {
      const editor = $(id);
      updateRichState(editor);
      editor.addEventListener('input', () => updateRichState(editor));
      // Pasted text comes in plain, so outside formatting doesn't sneak in.
      editor.addEventListener('paste', event => {
        const text = event.clipboardData && event.clipboardData.getData('text/plain');
        if (text == null) return;
        event.preventDefault();
        document.execCommand('insertText', false, text);
      });
      $(`${id}Label`).addEventListener('click', () => editor.focus());
    });
    document.querySelectorAll('.rich-toolbar [data-format]').forEach(button => {
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => {
        const editor = $(button.closest('.rich-toolbar').dataset.target);
        const selection = window.getSelection();
        if (!selection.rangeCount || !editor.contains(selection.anchorNode)) editor.focus();
        document.execCommand(button.dataset.format);
        updateRichState(editor);
        updateToolbarState();
        generate();
      });
    });
    document.addEventListener('selectionchange', updateToolbarState);
  }

  function clearRichEditors() {
    RICH_IDS.forEach(id => { $(id).innerHTML = ''; updateRichState($(id)); });
  }

  // Email text with box markers -> the HTML shown in the preview and copied.
  function emailHtml(body, rich) {
    let html = escapeHtml(body);
    Object.entries(rich).forEach(([id, content]) => { html = html.split(richMarker(id)).join(content.html); });
    return html.split(/\n{2,}/).map(chunk => `<div>${chunk.replace(/\n/g, '<br>')}</div>`).join('');
  }

  function emailText(body, rich) {
    return Object.entries(rich).reduce((text, [id, content]) => text.split(richMarker(id)).join(content.text), body);
  }

  // Inline styles so the formatting survives pasting into Outlook or Gmail.
  // Each paragraph and list stands on its own (a list can't sit inside a
  // paragraph), and the last piece of each block gets the gap below it.
  function emailClipboardHtml(html) {
    const blocks = html.match(/<div>[\s\S]*?<\/div>/g) || [];
    return blocks.map(block => {
      const pieces = block.slice(5, -6).split(/(<ul>[\s\S]*?<\/ul>)/)
        .map(piece => piece.replace(/^(<br>)+|(<br>)+$/g, ''))
        .filter(Boolean);
      return pieces.map((piece, i) => {
        const margin = i === pieces.length - 1 ? '0 0 1em 0' : '0';
        if (piece.startsWith('<ul>')) {
          return piece.replace('<ul>', `<ul style="margin:${margin}; padding-left:24px;">`).replace(/<li>/g, '<li style="margin:0;">');
        }
        return `<p style="margin:${margin};">${piece}</p>`;
      }).join('');
    }).join('');
  }

  let lastEmail = { html: '', text: '' };

  function clean(value, fallback) {
    return value.trim() || fallback;
  }

  function formatCurrency(value, fallback = '') {
    const raw = String(value).trim();
    if (!raw) return fallback;
    const amount = Number(raw);
    return Number.isFinite(amount) ? `$${amount.toFixed(2)}` : fallback;
  }

  function formatDate(value) {
    if (!value) return '[date]';
    const [year, month, day] = value.split('-');
    return `${month}/${day}/${year}`;
  }

  function formatShortDate(value, fallback = '[game date]') {
    if (!value) return fallback;
    const [, month, day] = value.split('-');
    if (!month || !day) return fallback;
    return `${Number(month)}/${Number(day)}`;
  }

  function offsetDateInputValue(value, days) {
    if (!value) return '';
    const [year, month, day] = value.split('-').map(Number);
    if ([year, month, day].some(Number.isNaN)) return '';
    const date = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (Number.isNaN(date.getTime())) return '';
    date.setDate(date.getDate() + days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function todayInputValue() {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function today() {
    const date = new Date();
    return `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}/${date.getFullYear()}`;
  }

  function formatTime(value) {
    if (!value) return '[time]';
    let [hour, minute] = value.split(':').map(Number);
    const period = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12 || 12;
    return `${hour}:${String(minute).padStart(2, '0')} ${period}`;
  }

  function replaceTokens(text, values) {
    return Object.entries(values).reduce(
      (result, [key, value]) => result.replaceAll(`{${key}}`, value),
      text
    );
  }

  // The unavailable item, with its size when one is entered.
  function itemText(forNote = false) {
    const name = $('originalItem').value.trim();
    const size = $('originalSize').value.trim();
    if (!name) return '';
    if (!size) return name;
    return forNote ? `${name}, size ${size}` : `${name} (Size: ${size})`;
  }

  function otherSizesOffered(fields) {
    return Boolean(fields.otherSizes && $('otherSizesAvailable').checked);
  }

  function renderTemplate(text, values, note = false) {
    const item = values.item ? (note ? ` (${values.item})` : `, ${values.item},`) : '';
    return replaceTokens(text, { ...values, item });
  }

  function getDeadlineText() {
    const deadlineDate = formatDate($('deadlineDate').value);
    const deadlineTime = formatTime($('deadlineTime').value);
    const action = config.deadlineText.actions[$('noResponseAction').value];
    return {
      email: `${replaceTokens(config.deadlineText.requestEmail, { deadlineDate, deadlineTime })} ${action.email}`,
      note: `${replaceTokens(config.deadlineText.requestNote, { deadlineDate, deadlineTime })} ${action.note}`
    };
  }

  function getSubstitutionChoices() {
    const choices = [];
    for (let i = 1; i <= 3; i++) {
      const sameItem = $(`subType${i}`).value === 'size';
      const name = $(`subName${i}`).value.trim();
      const size = $(`subSize${i}`).value.trim();
      const price = formatCurrency($(`subPrice${i}`).value);
      const url = $(`subUrl${i}`).value.trim();
      if (!(sameItem ? size : name) && !price && !url) continue;
      const label = sameItem
        ? `${$('originalItem').value.trim() || '[item name]'} in Size ${size || '[size]'}`
        : name || config.sharedText.missingProductName;
      choices.push({ label, line: `• ${label}${price ? ` — ${price}` : ''}${url ? `\n  ${url}` : ''}` });
    }
    return choices;
  }

  function getSubstitutionList() {
    const choices = getSubstitutionChoices();
    return choices.length ? choices.map(choice => choice.line).join('\n\n') : config.emptySubstitutions.join('\n\n');
  }

  function isInternalCatalogUrl(url) {
    return /merchdetail\?|merchid=|categoryname=|catid=|type=/i.test(url);
  }

  function validateProductUrls(enabled) {
    let valid = true;
    for (let i = 1; i <= 3; i++) {
      const input = $(`subUrl${i}`);
      const invalid = enabled && isInternalCatalogUrl(input.value.trim());
      input.classList.toggle('is-invalid', invalid);
      $(`subUrlWarning${i}`).classList.toggle('d-none', !invalid);
      if (invalid) valid = false;
    }
    return valid;
  }

  function selectedFields() {
    return config.templates[templateSelect.value].fields || {};
  }

  function updateVisibility() {
    const fields = selectedFields();
    $('itemFields').classList.toggle('d-none', !fields.item);
    $('originalPriceField').classList.toggle('d-none', !fields.substitutions);
    $('restockOptionFields').classList.toggle('d-none', !fields.restockExpected);
    $('restockDetails').classList.toggle('d-none', !fields.restockExpected || !$('moreInventoryExpected').checked);
    $('stockOrderContentsFields').classList.toggle('d-none', !fields.stockOrderContents);
    $('otherSizesFields').classList.toggle('d-none', !fields.otherSizes);
    $('otherSizesDetails').classList.toggle('d-none', !otherSizesOffered(fields));
    for (let i = 1; i <= 3; i++) {
      const sameItem = $(`subType${i}`).value === 'size';
      $(`subNameWrap${i}`).classList.toggle('d-none', sameItem);
      $(`subSizeWrap${i}`).classList.toggle('d-none', !sameItem);
    }
    $('substitutionFields').classList.toggle('d-none', !fields.substitutions);
    $('pickupFields').classList.toggle('d-none', !fields.pickup);
    $('firstReminderField').classList.toggle('d-none', !fields.finalPickup);
    $('dayOneFields').classList.toggle('d-none', !fields.dayOne);
    $('authorizedPickupFields').classList.toggle('d-none', !fields.authorizedPickup);
    $('gameDayPickupFields').classList.toggle('d-none', !fields.gameDayPickup);
    $('breakFields').classList.toggle('d-none', !fields.breakInfo);
    $('couponFields').classList.toggle('d-none', !fields.couponRedeemed && !fields.couponDeadline);
    $('couponRedeemedField').classList.toggle('d-none', !fields.couponRedeemed);
    $('couponDeadlineField').classList.toggle('d-none', !fields.couponDeadline);
    if (fields.couponDeadline && !$('couponDeadline').value) {
      $('couponDeadline').value = offsetDateInputValue(todayInputValue(), 2);
    }
    $('deadlineFields').classList.toggle('d-none', !$('addDeadline').checked);
    $('restockDate').readOnly = Boolean(fields.pickup);
    if (fields.pickup) {
      $('restockDate').value = offsetDateInputValue($('datePacked').value, 21);
    }
  }

  function loadTemplateEditor() {
    const template = templates[templateSelect.value];
    $('editorSubject').value = template.subject;
    $('editorBody').value = template.body;
    $('editorNote').value = template.note;
    $('templateSaveStatus').textContent = savedTemplates[templateSelect.value] ? 'Using saved edits.' : '';
  }

  function saveTemplateEdit() {
    const type = templateSelect.value;
    templates[type] = {
      subject: $('editorSubject').value,
      body: $('editorBody').value,
      note: $('editorNote').value
    };
    savedTemplates[type] = copyTemplate(templates[type]);
    try {
      localStorage.setItem(config.storageKey, JSON.stringify(savedTemplates));
    } catch {
      // Live preview still works when browser storage is unavailable.
    }
    $('templateSaveStatus').textContent = 'Saved.';
  }

  function generate() {
    updateVisibility();

    const type = templateSelect.value;
    const fields = selectedFields();
    const template = templates[type];
    const employee = clean($('employeeName').value, '[student employee name]');
    const customer = clean($('customerName').value, '[customer full name]');
    const order = clean($('orderNumber').value, '[order number]');
    const validOrder = /^\d{6}$/.test($('orderNumber').value.trim());
    const authorizedPersonValue = $('authorizedPerson').value.trim();
    const validAuthorizedPerson = !fields.authorizedPickup || authorizedPersonValue.length > 0;
    const originalPrice = formatCurrency($('originalPrice').value, '[original item price]');
    const customNote = richContent('customNote');
    const breakHours = richContent('breakHours');
    const rich = { customNote, breakHours };
    const custom = customNote.text;
    const hasDeadline = $('addDeadline').checked;
    const deadline = getDeadlineText();
    const signature = config.signatures[$('signatureOption').value];
    const signatureName = signature.name || employee;
    const values = {
      employee,
      signatureName,
      customer,
      orderNumber: order,
      item: itemText(),
      itemName: itemText() || '[item name]',
      otherSizes: clean($('otherSizesList').value, '[sizes]'),
      originalPrice,
      packedDate: formatDate($('datePacked').value),
      firstReminderDate: formatDate($('firstReminderDate').value),
      restockDate: formatDate(fields.pickup ? offsetDateInputValue($('datePacked').value, 21) : $('restockDate').value),
      expectedRestockDate: formatDate($('expectedRestockDate').value),
      restockResponseDeadline: formatDate($('restockResponseDeadline').value),
      dayOneTitle: clean($('dayOneTitle').value, '[Day One Access title]'),
      courseName: clean($('courseName').value, '[class/course]'),
      authorizedPerson: clean(authorizedPersonValue, '[authorized pickup person]'),
      gameDate: formatShortDate($('gameDate').value),
      break: clean($('breakName').value, '[break name]'),
      breakHours: breakHours.text ? richMarker('breakHours') : '[hours during break]',
      couponRedeemedDate: formatShortDate($('couponRedeemedDate').value, '[redeemed date]'),
      couponDeadline: formatDate($('couponDeadline').value),
      generatedDate: today()
    };

    $('authorizedPerson').classList.toggle('is-invalid', fields.authorizedPickup && !validAuthorizedPerson);
    $('authorizedPersonRequirement').classList.toggle('text-danger', fields.authorizedPickup && !validAuthorizedPerson);

    const validProductUrls = validateProductUrls(fields.substitutions);
    if (!validProductUrls) {
      $('subjectOutput').textContent = config.productUrlValidation.blockedOutput;
      $('emailOutput').textContent = config.productUrlValidation.blockedOutput;
      lastEmail = { html: '', text: '' };
      $('insiteOutput').textContent = config.productUrlValidation.blockedOutput;
      document.querySelectorAll('[data-copy]').forEach(button => button.disabled = true);
      $('orderNumber').classList.toggle('is-invalid', $('orderNumber').value.length > 0 && !validOrder);
      $('orderRequirement').classList.toggle('text-danger', !validOrder);
      return;
    }

    const renderedBody = renderTemplate(template.body, values);
    let body = fields.skipGreeting
      ? renderedBody
      : `${replaceTokens(config.sharedText.greeting, values)}\n\n${renderedBody}`;

    if (fields.substitutions) {
      body += `\n\n${getSubstitutionList()}`;
      if ($('honorOriginalPrice').checked) {
        body += `\n\n${replaceTokens(config.sharedText.honorOriginalPrice, values)}`;
      }
      body += `\n\n${config.sharedText.substitutionPrompt}`;
    }

    if (fields.restockExpected && $('moreInventoryExpected').checked) {
      body += `\n\n${replaceTokens(config.sharedText.restockExpectedEmail, values)}`;
      const questions = config.sharedText.restockQuestions.split('\n\n');
      if (otherSizesOffered(fields)) questions.splice(1, 0, replaceTokens(config.sharedText.otherSizesQuestion, values));
      body += `\n\n${questions.join('\n\n')}`;
      body += `\n\n${replaceTokens(config.sharedText.restockDeadlineEmail, values)}`;
    }

    if (otherSizesOffered(fields) && !(fields.restockExpected && $('moreInventoryExpected').checked)) {
      body += `\n\n${replaceTokens(config.sharedText.otherSizesEmail, values)}`;
    }

    if (fields.stockOrderContents && !(fields.restockExpected && $('moreInventoryExpected').checked)) {
      body += `\n\n${$('onlyStockItem').checked ? config.sharedText.stockOnlyEmail : config.sharedText.stockMoreEmail}`;
    }

    if (fields.dayOne) {
      const includesRequiredDetails = [values.dayOneTitle, values.courseName, values.orderNumber]
        .every(value => renderedBody.includes(value));
      if (!includesRequiredDetails) {
        body += `\n\n${replaceTokens(config.sharedText.dayOneDetailsFallback, values)}`;
      }
      body += `\n\n${$('onlyTitle').checked ? config.sharedText.dayOneOnlyEmail : config.sharedText.dayOneMoreEmail}`;
    }

    if (custom) body += `\n\n${richMarker('customNote')}`;
    if (hasDeadline) body += `\n\n${deadline.email}`;
    if (!fields.skipReplyHelp) body += `\n\n${config.sharedText.replyHelp}`;
    body += `\n\n${replaceTokens(signature.email, values)}`;
    body += `\n\n${config.sharedText.footer}`;

    // The subject and Insite note are plain text.
    const plainValues = { ...values, item: itemText(true), itemName: itemText(true) || values.itemName, breakHours: breakHours.text || values.breakHours };
    let action = renderTemplate(template.note, plainValues, true).replace(/\.*$/, '');
    if (fields.substitutions) {
      const offered = getSubstitutionChoices().map(choice => choice.label);
      if (offered.length) action += `: ${offered.join('; ')}`;
    }
    if (otherSizesOffered(fields)) {
      action += `. ${replaceTokens(config.sharedText.otherSizesNote, plainValues)}`;
    }
    if (fields.dayOne) {
      const includesRequiredDetails = [values.dayOneTitle, values.courseName].every(value => action.includes(value));
      if (!includesRequiredDetails) action = replaceTokens(config.sharedText.dayOneNoteLead, values);
      action += `. ${$('onlyTitle').checked ? config.sharedText.dayOneOnlyNote : config.sharedText.dayOneMoreNote}`;
    }
    if (fields.restockExpected && $('moreInventoryExpected').checked) {
      action += `. ${replaceTokens(config.sharedText.restockNote, values)}`;
    }
    if (fields.stockOrderContents && !(fields.restockExpected && $('moreInventoryExpected').checked)) {
      action += `. ${$('onlyStockItem').checked ? config.sharedText.stockOnlyNote : config.sharedText.stockMoreNote}`;
    }
    if (hasDeadline) {
      const noteDeadline = fields.substitutions
        ? deadline.note
        : `${deadline.note.charAt(0).toUpperCase()}${deadline.note.slice(1)}`;
      action += `${fields.substitutions ? ' and ' : '. '}${noteDeadline}`;
    }
    if (!/[.!?]$/.test(action)) action += '.';
    if (custom) action += ` ${replaceTokens(config.sharedText.additionalNote, { customNote: custom })}`;

    const subject = template.subject.includes('{orderNumber}')
      ? replaceTokens(template.subject, plainValues)
      : `${template.subject} #${order}`;
    $('subjectOutput').textContent = subject;
    lastEmail = { html: emailHtml(body, rich), text: emailText(body, rich) };
    $('emailOutput').innerHTML = lastEmail.html;
    const notePrefix = fields.noteIncludesGeneratedDate ? '' : `${today()} - `;
    const noteSigner = fields.signatureInNote ? signatureName : employee;
    $('insiteOutput').textContent = `${notePrefix}${action} - ${noteSigner}`;

    document.querySelectorAll('[data-copy]').forEach(button => button.disabled = !validOrder || !validAuthorizedPerson);
    $('orderNumber').classList.toggle('is-invalid', $('orderNumber').value.length > 0 && !validOrder);
    $('orderRequirement').classList.toggle('text-danger', !validOrder);
  }

  ['editorSubject', 'editorBody', 'editorNote'].forEach(id => $(id).addEventListener('input', saveTemplateEdit));
  templateSelect.addEventListener('change', loadTemplateEditor);

  $('resetTemplate').addEventListener('click', () => {
    const type = templateSelect.value;
    templates[type] = copyTemplate(defaultTemplates[type]);
    delete savedTemplates[type];
    try { localStorage.setItem(config.storageKey, JSON.stringify(savedTemplates)); } catch {}
    loadTemplateEditor();
    $('templateSaveStatus').textContent = 'Selected template reset.';
    generate();
  });

  $('clearTemplateEdits').addEventListener('click', () => {
    savedTemplates = {};
    Object.keys(defaultTemplates).forEach(key => templates[key] = copyTemplate(defaultTemplates[key]));
    try { localStorage.removeItem(config.storageKey); } catch {}
    loadTemplateEditor();
    $('templateSaveStatus').textContent = 'All saved template edits cleared.';
    generate();
  });

  $('resetFields').addEventListener('click', () => {
    form.reset();
    clearRichEditors();
    loadTemplateEditor();
    $('templateSaveStatus').textContent = savedTemplates[templateSelect.value] ? 'Using saved edits.' : '';
    generate();
  });

  form.addEventListener('input', generate);
  form.addEventListener('change', generate);

  document.querySelectorAll('[data-copy]').forEach(button => {
    button.addEventListener('click', async () => {
      const fields = selectedFields();
      if (!/^\d{6}$/.test($('orderNumber').value.trim()) ||
          (fields.authorizedPickup && !$('authorizedPerson').value.trim()) ||
          !validateProductUrls(fields.substitutions)) return;
      const isEmail = button.dataset.copy === 'emailOutput';
      const text = isEmail ? lastEmail.text : $(button.dataset.copy).textContent;
      try {
        if (isEmail && window.ClipboardItem && navigator.clipboard.write) {
          await navigator.clipboard.write([new ClipboardItem({
            'text/html': new Blob([emailClipboardHtml(lastEmail.html)], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' })
          })]);
        } else {
          await navigator.clipboard.writeText(text);
        }
        const original = button.textContent;
        button.textContent = 'Copied!';
        $('copyStatus').textContent = `${button.closest('section').querySelector('h3').textContent} copied.`;
        setTimeout(() => button.textContent = original, 1400);
      } catch {
        const range = document.createRange();
        range.selectNodeContents($(button.dataset.copy));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        $('copyStatus').textContent = 'Text selected. Press Control or Command+C to copy.';
      }
    });
  });

  // Prefill from the link, e.g. from Pickup Reminders:
  // index.html?template=pickupReminder&name=Maria%20Brask&order=211984&packed=2026-10-12
  // Only fills fields that are in the link; a plain visit to the page is unchanged.
  (function prefillFromLink() {
    const params = new URLSearchParams(location.search);
    const template = params.get('template');
    if (template && config.templates[template]) templateSelect.value = template;
    const name = params.get('name');
    if (name) $('customerName').value = name.slice(0, 80);
    const order = params.get('order');
    if (order && /^\d{6}$/.test(order)) $('orderNumber').value = order;
    const packed = params.get('packed');
    if (packed && /^\d{4}-\d{2}-\d{2}$/.test(packed)) $('datePacked').value = packed;
  })();

  setupRichEditors();
  loadTemplateEditor();
  generate();
})();
