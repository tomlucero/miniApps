/*
 * Rich text for the Customer Email Builder and the Email Template Editor.
 *
 * Formatted text is stored as text with a few safe tags:
 *   <strong>  <em>  <u>  <ul><li>  <ol><li>  <a href="https://...">
 * Line breaks are written as "\n", so a template without formatting is just
 * plain text. Anything else (styles, fonts, scripts, other tags) is dropped.
 * Links must start with https://, http:// or mailto:.
 */
(() => {
  'use strict';

  // Text inside stored templates only needs &, < and > escaped, which keeps
  // quotes and apostrophes readable in templates.js.
  function escapeText(value) {
    return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function safeHref(value) {
    const url = String(value || '').trim();
    return /^(https?:\/\/|mailto:)/i.test(url) ? url.replace(/"/g, '%22').replace(/</g, '%3C').replace(/>/g, '%3E') : '';
  }

  // Tags removed together with everything inside them.
  const DROP = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'HEAD', 'TITLE', 'META', 'LINK']);

  // Turn an edited box (or parsed HTML) into the safe stored format.
  function fromNode(root) {
    let out = '';
    const endLine = () => { if (out && !out.endsWith('\n')) out += '\n'; };
    const wrap = (tag, child, attrs = '') => { out += `<${tag}${attrs}>`; walk(child); out += `</${tag}>`; };
    const walk = node => {
      node.childNodes.forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) {
          out += escapeText(child.data.replace(/\u00a0/g, ' '));
          return;
        }
        if (child.nodeType !== Node.ELEMENT_NODE) return;
        const tag = child.tagName;
        if (DROP.has(tag)) return;
        const style = child.style || {};
        const weight = style.fontWeight;
        if (tag === 'BR') { out += '\n'; return; }
        if (tag === 'A') {
          const href = safeHref(child.getAttribute('href'));
          if (href) wrap('a', child, ` href="${href}"`); else walk(child);
          return;
        }
        if (tag === 'B' || tag === 'STRONG' || weight === 'bold' || Number(weight) >= 600) { wrap('strong', child); return; }
        if (tag === 'I' || tag === 'EM' || style.fontStyle === 'italic') { wrap('em', child); return; }
        if (tag === 'U' || /underline/.test(style.textDecoration || style.textDecorationLine || '')) { wrap('u', child); return; }
        if (tag === 'UL' || tag === 'OL') {
          const list = tag.toLowerCase();
          endLine();
          out += `<${list}>`;
          child.childNodes.forEach(li => {
            if (li.nodeType !== Node.ELEMENT_NODE) return;
            const start = out.length;
            out += '<li>';
            walk(li);
            out = out.slice(0, start) + out.slice(start).replace(/\n+$/, '').replace(/\n/g, ' ') + '</li>';
          });
          out += `</${list}>\n`;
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
      .replace(/<(strong|em|u)><\/\1>/g, '')
      .replace(/<(ul|ol)><\/\1>\n?/g, '')
      .replace(/\n<(ul|ol)>/g, '<$1>')
      .replace(/<\/(ul|ol)>\n/g, '</$1>')
      .replace(/^\n+|\n+$/g, '');
  }

  // Clean any stored string (old plain-text templates included).
  function sanitize(html) {
    const holder = document.createElement('template');
    holder.innerHTML = String(html || '');
    return fromNode(holder.content);
  }

  function decode(text) {
    return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&');
  }

  // Plain-text version: bullets as "•", numbered lists numbered, links as "text (address)".
  function toText(html) {
    return decode(String(html || '')
      .replace(/<ol>([\s\S]*?)<\/ol>/g, (m, items) => {
        let n = 0;
        return `\n${items.replace(/<li>/g, () => `${++n}. `).replace(/<\/li>/g, '\n')}\n`;
      })
      .replace(/<ul>/g, '\n').replace(/<\/ul>/g, '\n')
      .replace(/<li>/g, '• ').replace(/<\/li>/g, '\n')
      .replace(/<a href="([^"]*)">([\s\S]*?)<\/a>/g, (m, href, label) => {
        const text = label.replace(/<[^>]+>/g, '');
        const address = href.replace(/^mailto:/i, '');
        const bare = s => s.replace(/^https?:\/\//i, '').replace(/\/$/, '').toLowerCase();
        return bare(decode(text)) === bare(decode(address)) ? text : `${text} (${address})`;
      })
      .replace(/<[^>]+>/g, ''))
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\n+|\n+$/g, '');
  }

  // Stored format -> what goes inside an editable box: one <div> per line,
  // the shape the browser's list buttons work with. fromNode() reverses it.
  function toEditable(html) {
    return sanitize(html).split(/(<[uo]l>[\s\S]*?<\/[uo]l>)/).map(part => {
      if (/^<[uo]l>/.test(part)) return part;
      if (!part) return '';
      return part.split('\n').map(line => `<div>${line || '<br>'}</div>`).join('');
    }).join('');
  }

  // Fill {placeholders} in stored HTML, escaping the values.
  function fill(html, values) {
    return String(html).replace(/\{(\w+)\}/g, (match, key) =>
      Object.prototype.hasOwnProperty.call(values, key) ? escapeText(values[key]) : match);
  }

  // Normalize a typed link address: add https:// when it is left off.
  function normalizeLink(value) {
    const url = String(value || '').trim();
    if (!url) return '';
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url)) return `mailto:${url}`;
    return safeHref(/^(https?:\/\/|mailto:)/i.test(url) ? url : `https://${url}`);
  }

  window.RichText = { escapeText, fromNode, sanitize, toText, toEditable, fill, normalizeLink };
})();
