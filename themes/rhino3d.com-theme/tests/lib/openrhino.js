// Find "Open in Rhino" links (open-rhino shortcode) that point to a file the build does not have (WWW-3922).
const fs = require('fs');
const path = require('path');
const { walk } = require('./util');
const { resolveLink, exists, urlOf, stripNoise } = require('./analyze');

const ANCHOR = /<a\b[^>]*\bclass\s*=\s*"[^"]*\brhinoProtocol\b[^"]*"[^>]*>/gi;
const HREF = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

// Returns { links, missing: [{ from, to }] }. Links to other hosts are not checked.
function checkOpenRhino(outDir, port) {
  const origin = `http://127.0.0.1:${port}/`;
  const all = walk(outDir);
  const files = new Set(all);
  const missing = [];
  let links = 0;
  for (const rel of all) {
    if (!rel.endsWith('.html')) continue;
    const html = stripNoise(fs.readFileSync(path.join(outDir, rel), 'utf8'));
    const url = urlOf(rel);
    for (const a of html.match(ANCHOR) || []) {
      const m = a.match(HREF);
      const target = m && resolveLink(m[1] ?? m[2], url, origin);
      if (!target) continue;
      links++;
      // Paths without a language prefix get one from the production proxy (as in analyze.js).
      if (exists(files, target) || exists(files, `/en${target}`)) continue;
      missing.push({ from: url, to: target });
    }
  }
  return { links, missing };
}

module.exports = { checkOpenRhino };
