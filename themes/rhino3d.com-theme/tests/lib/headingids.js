// Check the IDs that render-heading.html gives to headings (WWW-3950).
const fs = require('fs');
const path = require('path');
const { walk } = require('./util');
const { urlOf } = require('./analyze');

// A heading from render-heading.html: it ends with an empty anchor link to itself.
const HEADING = /<h([1-6])\b([^>]*)>((?:(?!<\/?h[1-6]\b)[\s\S])*?)<a aria-label="[^"]*" href="#([^"]*)"><\/a>([\s\S]*?)<\/h\1>/g;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', reg: '®', trade: '™', copy: '©' };

function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

// The text a reader sees in a heading. Picture alt text counts, because Hugo's plain text includes it.
function visibleText(html) {
  const withAlt = html.replace(/<img\b[^>]*?\balt="([^"]*)"[^>]*>/gi, ' $1 ');
  return decode(withAlt.replace(/<[^>]*>/g, '')).trim();
}

// Hugo's anchorize ("github" style).
function anchorize(text) {
  let out = '';
  for (const ch of text.trim()) {
    if (ch === '-' || ch === ' ') out += '-';
    else if (ch === '_' || /[\p{L}\p{Nd}]/u.test(ch)) out += ch.toLowerCase();
  }
  return out;
}

function isSubsequence(part, whole) {
  let i = 0;
  for (const ch of whole) if (ch === part[i]) i++;
  return i === part.length;
}

// True if the ID has only text that the reader sees. Hugo's own small differences pass: hyphens, a "-1" for a
// repeated heading, words it leaves out (autolinks, line breaks) and an emoji written as &#NNNNN; in the source.
function fromText(id, text) {
  const squash = (s) => s.replace(/-/g, '');
  const got = squash(id.replace(/-\d+$/, ''));
  const forms = [text, text.replace(/\p{Extended_Pictographic}/gu, (ch) => String(ch.codePointAt(0)))];
  return forms.some((t) => {
    const want = squash(anchorize(t));
    return got === want || squash(id) === want || isSubsequence(got, want);
  });
}

// Custom IDs that authors set with {#id} in content/<lang>/.
function customIds(siteRoot) {
  const ids = new Set();
  const content = path.join(siteRoot, 'content');
  if (!fs.existsSync(content)) return ids;
  for (const rel of walk(content)) {
    if (!rel.endsWith('.md')) continue;
    for (const [, id] of fs.readFileSync(path.join(content, rel), 'utf8').matchAll(/\{[^}\n]*#([^\s}]+)[^}\n]*\}/g)) ids.add(id);
  }
  return ids;
}

function headingsOf(html) {
  const list = [];
  for (const [, , attrs, before, href, after] of html.matchAll(HEADING)) {
    const id = (attrs.match(/\bid="([^"]*)"/) || [, null])[1];
    let target = href;
    try { target = decodeURIComponent(href); } catch { /* keep it as it is */ }
    list.push({ id, href: target, text: visibleText(before + after) });
  }
  return list;
}

// Returns { headings, errors, warnings, translations }.
// errors: an empty ID, an ID that its own anchor link does not use, or (English) an ID that is not made from the visible text.
// warnings: a heading whose text Hugo did not know yet (a shortcode in the heading line), and duplicate IDs on one page.
// translations: { pages, headings, missing }, where missing are IDs on a translated page that the English page does not have.
function checkHeadingIds(outDir, siteRoot, defaultLang = 'en') {
  const custom = customIds(siteRoot);
  const pages = {};
  for (const rel of walk(outDir)) {
    if (!rel.endsWith('.html')) continue;
    const list = headingsOf(fs.readFileSync(path.join(outDir, rel), 'utf8'));
    if (list.length) pages[urlOf(rel)] = list;
  }
  const errors = [];
  const warnings = [];
  const translations = { pages: 0, headings: 0, missing: [] };
  for (const [page, list] of Object.entries(pages)) {
    const lang = page.split('/')[1];
    const seen = new Set();
    for (const h of list) {
      const hit = { page, id: h.id, text: h.text };
      if (h.id && h.id.startsWith('hahahugoshortcode')) {
        warnings.push({ ...hit, why: 'shortcode in the heading line' });
        continue;
      }
      if (!h.id) errors.push({ ...hit, why: 'empty ID' });
      else if (h.href !== h.id) errors.push({ ...hit, why: `anchor link goes to #${h.href}` });
      else if (lang === defaultLang && anchorize(h.text) && !custom.has(h.id) && !fromText(h.id, h.text)) {
        errors.push({ ...hit, why: `expected #${anchorize(h.text)}` });
      }
      if (h.id && seen.has(h.id)) warnings.push({ ...hit, why: 'duplicate ID on the page' });
      seen.add(h.id);
    }
    if (lang !== defaultLang) {
      const en = pages[page.replace(/^\/[^/]+\//, `/${defaultLang}/`)];
      if (!en) continue;
      const enIds = new Set(en.map((h) => h.id));
      translations.pages++;
      for (const h of list) {
        translations.headings++;
        if (h.id && !enIds.has(h.id)) translations.missing.push({ page, id: h.id, text: h.text });
      }
    }
  }
  return { headings: Object.values(pages).reduce((n, l) => n + l.length, 0), errors, warnings, translations };
}

module.exports = { checkHeadingIds, anchorize, visibleText };
