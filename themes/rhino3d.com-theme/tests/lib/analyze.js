// Read a built site: pages, text size, redirects, internal links, sitemap hosts.
const fs = require('fs');
const path = require('path');
const { walk } = require('./util');

const SKIP_SCHEMES = /^(#|mailto:|tel:|javascript:|data:|blob:|about:|rhino:|\{\{)/i;

function stripNoise(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<template\b[\s\S]*?<\/template>/gi, '');
}

function visibleTextLength(cleanHtml) {
  const body = cleanHtml.match(/<body\b[\s\S]*<\/body>/i);
  return (body ? body[0] : cleanHtml).replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim().length;
}

// Page URL path for an output file: "en/kb/index.html" -> "/en/kb/".
function urlOf(rel) {
  return '/' + rel.replace(/(^|\/)index\.html$/, '$1');
}

function resolveLink(raw, pageUrl, origin) {
  let v = raw.trim().replace(/&amp;/g, '&');
  if (!v || SKIP_SCHEMES.test(v)) return null;
  if (v.startsWith(origin)) v = v.slice(origin.length - 1);
  else if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(v)) return null; // external
  let u;
  try { u = new URL(v, `http://x${pageUrl}`); } catch { return null; }
  let p;
  try { p = decodeURIComponent(u.pathname); } catch { p = u.pathname; }
  return p;
}

// True when the static server (and S3) would answer the path with a file.
function exists(files, p) {
  const rel = p.replace(/^\//, '');
  if (rel === '' || rel.endsWith('/')) return files.has(`${rel}index.html`);
  return files.has(rel) || files.has(`${rel}/index.html`);
}

function analyze(outDir, port, disabledLanguages) {
  const origin = `http://127.0.0.1:${port}/`;
  const all = walk(outDir);
  const files = new Set(all);
  const pages = {};
  const broken = [];
  const disabled = new Set(disabledLanguages);

  for (const rel of all) {
    if (!rel.endsWith('.html')) continue;
    const html = fs.readFileSync(path.join(outDir, rel), 'utf8');
    const url = urlOf(rel);
    const refresh = html.length < 2000 && html.match(/http-equiv="?refresh"?\s+content="0;\s*url=([^"]+)"/i);
    if (refresh) {
      pages[url] = { alias: refresh[1].replace(origin, '/') };
      continue;
    }
    const clean = stripNoise(html);
    const title = (clean.match(/<title>([^<]*)<\/title>/i) || [])[1] || '';
    const links = new Set(); // internal href targets, to see when a page links somewhere else
    pages[url] = { text: visibleTextLength(clean), title: title.trim(), links };

    const seen = new Set();
    for (const m of clean.matchAll(/\s(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const target = resolveLink(m[2] ?? m[3], url, origin);
      if (!target) continue;
      if (m[1].toLowerCase() === 'href') links.add(target.replace(/\.[0-9a-f]{32,64}\./g, '.<hash>.'));
      if (seen.has(target)) continue;
      seen.add(target);
      const lang = target.split('/')[1];
      if (disabled.has(lang)) continue; // language not built in this run
      // Paths without a language prefix get one from the production proxy.
      if (exists(files, target) || exists(files, `/en${target}`)) continue;
      broken.push({ from: url, to: target });
    }
  }

  const sitemapHosts = {};
  for (const rel of all.filter((f) => f.endsWith('sitemap.xml'))) {
    const xml = fs.readFileSync(path.join(outDir, rel), 'utf8');
    for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
      let host;
      try { host = new URL(m[1]).origin; } catch { host = '(invalid)'; }
      sitemapHosts[host] = (sitemapHosts[host] || 0) + 1;
    }
  }

  return { pages, broken, sitemapHosts, fileCount: all.length };
}

module.exports = { analyze, resolveLink, exists, urlOf, stripNoise };
