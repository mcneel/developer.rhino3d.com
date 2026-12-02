// Turn two builds (before/after) into a list of findings.
// Levels: "error" = something broke, "diff" = a change to review, "info" = for reference.
const fs = require('fs');
const path = require('path');
const { fmtMs, walk } = require('./util');

const MIN_TEXT = 200; // pages with less visible text than this count as empty
const SLOW_WARN = 3;
const SLOW_FAIL = 10;
const LIST_MAX = 40;

function cap(list) {
  return list.length > LIST_MAX ? [...list.slice(0, LIST_MAX), `… and ${list.length - LIST_MAX} more`] : list;
}

function compareBuilds(base, cur) {
  const out = [];
  if (!cur.ok) out.push({ level: 'error', area: 'build', title: `The "after" build failed (exit code ${cur.code})`, details: cap(cur.messages) });
  if (!base.ok) out.push({ level: 'diff', area: 'build', title: `The "before" build failed (exit code ${base.code})`, details: cap(base.messages) });

  const baseMsgs = new Set(base.messages);
  const added = cur.messages.filter((m) => !baseMsgs.has(m));
  const gone = base.messages.filter((m) => !cur.messages.includes(m));
  if (added.some((m) => !m.startsWith('WARN'))) out.push({ level: 'error', area: 'build', title: 'New Hugo errors', details: cap(added.filter((m) => !m.startsWith('WARN'))) });
  if (added.some((m) => m.startsWith('WARN'))) out.push({ level: 'diff', area: 'build', title: 'New Hugo warnings', details: cap(added.filter((m) => m.startsWith('WARN'))) });
  if (gone.length) out.push({ level: 'info', area: 'build', title: 'Hugo messages that went away', details: cap(gone) });

  const ratio = cur.ms / Math.max(1, base.ms);
  const timing = `before ${fmtMs(base.ms)}, after ${fmtMs(cur.ms)} (×${ratio.toFixed(1)})`;
  if (cur.ok && base.ok && cur.ms > 3000 && ratio >= SLOW_FAIL) out.push({ level: 'error', area: 'build', title: `Build is ${ratio.toFixed(0)}× slower`, details: [timing] });
  else if (cur.ok && base.ok && cur.ms > 3000 && ratio >= SLOW_WARN) out.push({ level: 'diff', area: 'build', title: `Build is ${ratio.toFixed(1)}× slower`, details: [timing] });
  out.push({ level: 'info', area: 'build', title: 'Build time', details: [timing, `pages: before ${base.pages ?? '?'}, after ${cur.pages ?? '?'}`] });
  if (cur.metrics) out.push({ level: 'info', area: 'build', title: 'Slowest templates (after)', details: [cur.metrics], pre: true });
  return out;
}

function compareOutputs(a, b) {
  const out = [];
  const real = (pages) => Object.keys(pages).filter((u) => !pages[u].alias);

  const removed = real(a.pages).filter((u) => !b.pages[u] || b.pages[u].alias);
  const added = real(b.pages).filter((u) => !a.pages[u] || a.pages[u].alias);
  if (removed.length) out.push({ level: 'diff', area: 'pages', title: `${removed.length} page(s) removed`, details: cap(removed), links: true });
  if (added.length) out.push({ level: 'info', area: 'pages', title: `${added.length} page(s) added`, details: cap(added), links: true });

  const emptied = real(b.pages).filter((u) => a.pages[u] && !a.pages[u].alias
    && a.pages[u].text >= MIN_TEXT && b.pages[u].text < Math.max(MIN_TEXT, a.pages[u].text * 0.5));
  if (emptied.length) {
    out.push({
      level: 'error', area: 'pages', title: `${emptied.length} page(s) lost more than half of their text (blank page?)`,
      details: cap(emptied.map((u) => `${u}  (${a.pages[u].text} → ${b.pages[u].text} characters)`)), links: true,
    });
  }

  // Pages whose internal links point somewhere else (e.g. a theme change rewrote a link).
  const relinked = [];
  for (const u of real(b.pages)) {
    const x = a.pages[u];
    if (!x || x.alias) continue;
    const y = b.pages[u];
    const gone = [...x.links].filter((l) => !y.links.has(l));
    const added = [...y.links].filter((l) => !x.links.has(l));
    if (!gone.length && !added.length) continue;
    const show = (list, sign) => list.slice(0, 3).map((l) => `${sign}${l}`).join(' ') + (list.length > 3 ? ` (${list.length - 3} more)` : '');
    relinked.push(`${u}  ${[show(gone, '−'), show(added, '+')].filter(Boolean).join('  ')}`);
  }
  if (relinked.length) out.push({ level: 'diff', area: 'links', title: `${relinked.length} page(s) link to different pages`, details: cap(relinked), links: true });

  const redirects = [];
  for (const u of new Set([...Object.keys(a.pages), ...Object.keys(b.pages)])) {
    const x = a.pages[u] && a.pages[u].alias;
    const y = b.pages[u] && b.pages[u].alias;
    if ((x || y) && x !== y) {
      redirects.push(`${u}  ${x || '(none)'} → ${y || '(none)'}`);
    }
  }
  if (redirects.length) out.push({ level: 'diff', area: 'redirects', title: `${redirects.length} redirect(s) changed`, details: cap(redirects) });

  const key = (l) => `${l.from} -> ${l.to}`;
  const before = new Set(a.broken.map(key));
  const newBroken = b.broken.filter((l) => !before.has(key(l)));
  if (newBroken.length) {
    const byTarget = {};
    for (const l of newBroken) (byTarget[l.to] = byTarget[l.to] || []).push(l.from);
    const rows = Object.entries(byTarget).sort((x, y) => y[1].length - x[1].length)
      .map(([to, from]) => `${to}  ← ${from.length} page(s), e.g. ${from.slice(0, 3).join(', ')}`);
    out.push({ level: 'diff', area: 'links', title: `${newBroken.length} new broken internal link(s) to ${rows.length} target(s)`, details: cap(rows) });
  }
  const fixed = a.broken.length - (b.broken.length - newBroken.length);
  out.push({ level: 'info', area: 'links', title: 'Broken internal links', details: [`before ${a.broken.length}, after ${b.broken.length} (${fixed} fixed, ${newBroken.length} new)`] });

  const ha = JSON.stringify(Object.keys(a.sitemapHosts).sort());
  const hb = JSON.stringify(Object.keys(b.sitemapHosts).sort());
  if (ha !== hb) out.push({ level: 'diff', area: 'sitemap', title: 'Sitemap hosts changed', details: [`before ${ha}`, `after ${hb}`] });
  return out;
}

// Findings from Playwright's JSON report of the "after" run.
function visualFindings(report) {
  const failed = [];
  const flaky = [];
  const smokeFailed = [];
  let same = 0;
  const walkSuite = (s) => {
    for (const spec of s.specs || []) {
      for (const t of spec.tests) {
        const res = t.results[t.results.length - 1] || {};
        const msg = ((res.error && res.error.message) || '').replace(/\x1b\[[0-9;]*m/g, '').split('\n')[0];
        const row = `[${t.projectName}] ${spec.title}  ${msg}`.trim();
        if (spec.title.startsWith('smoke ')) {
          if (t.status === 'unexpected') smokeFailed.push(row);
        } else if (t.status === 'unexpected') failed.push(row);
        else if (t.status === 'expected') {
          const notes = [...(t.annotations || []), ...(res.annotations || [])];
          if (notes.some((a) => a.type === 'unstable')) flaky.push(`[${t.projectName}] ${spec.title}`);
          else same++;
        }
      }
    }
    (s.suites || []).forEach(walkSuite);
  };
  (report.suites || []).forEach(walkSuite);
  const out = [];
  if (failed.length) out.push({ level: 'diff', area: 'visual', title: `${failed.length} screenshot(s) differ — open the visual report`, details: cap(failed) });
  if (flaky.length) out.push({ level: 'info', area: 'visual', title: `${flaky.length} screenshot(s) differed at first, then matched on a new load (unstable page)`, details: cap(flaky) });
  if (smokeFailed.length) out.push({ level: 'diff', area: 'behaviour', title: `${smokeFailed.length} page(s) could not be checked`, details: cap(smokeFailed) });
  out.push({ level: 'info', area: 'visual', title: 'Screenshots', details: [`${same + failed.length + flaky.length} compared: ${same} same, ${failed.length} different, ${flaky.length} unstable`] });
  return out;
}

function readFacts(dir) {
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const rel of walk(dir).filter((f) => f.endsWith('.json'))) out[rel] = JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8'));
  return out;
}

// Findings from the behaviour checks (specs/smoke.spec.js): only what changed from before to after.
function smokeFindings(dirA, dirB) {
  const A = readFacts(dirA);
  const B = readFacts(dirB);
  const where = (f) => `${f.page} @${f.width} [${f.browser}]`;
  const groups = {}; // title -> { level, rows }
  const add = (level, title, row) => {
    (groups[title] = groups[title] || { level, rows: [] }).rows.push(row);
  };
  const newItems = (a, b) => b.filter((x) => !a.includes(x));
  let changed = 0;

  for (const [rel, b] of Object.entries(B)) {
    const a = A[rel];
    if (!a) continue;
    const before = JSON.stringify(groups);
    for (const e of newItems(a.errors, b.errors)) add(e.startsWith('uncaught') ? 'error' : 'diff', `New JavaScript error: ${e}`, where(b));
    for (const f of newItems(a.failed, b.failed)) add('diff', `New missing local file: ${f}`, where(b));
    for (const i of newItems(a.layout.brokenImages, b.layout.brokenImages)) add('diff', `New broken image: ${i}`, where(b));
    if (!a.layout.tooWide && b.layout.tooWide) add('diff', 'Page is now wider than the window (horizontal scroll)', `${where(b)}: ${b.layout.tooWide}`);
    if (a.layout.viewportMeta && !b.layout.viewportMeta) add('error', 'Viewport meta tag removed', where(b));
    if (a.layout.h1 !== b.layout.h1) add('diff', 'Number of <h1> headings changed', `${where(b)}: ${a.layout.h1} → ${b.layout.h1}`);
    for (const k of new Set([...Object.keys(a.widgets), ...Object.keys(b.widgets)])) {
      if (a.widgets[k] !== b.widgets[k]) add('diff', `Widget "${k}" behaves differently`, `${where(b)}: ${a.widgets[k] ?? '(none)'} → ${b.widgets[k] ?? '(none)'}`);
    }
    if (JSON.stringify(groups) !== before) changed++;
  }

  const out = Object.entries(groups).map(([title, g]) => ({ level: g.level, area: 'behaviour', title: `${title} (${g.rows.length})`, details: cap(g.rows) }));
  out.push({ level: 'info', area: 'behaviour', title: 'Behaviour checks', details: [`${Object.keys(B).length} page loads, ${changed} with changes`] });
  return out;
}

module.exports = { compareBuilds, compareOutputs, visualFindings, smokeFindings };
