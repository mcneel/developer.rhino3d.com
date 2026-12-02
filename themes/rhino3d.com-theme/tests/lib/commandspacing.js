// Find rhino-command links that have a space before the punctuation that follows them (WWW-3941).
const fs = require('fs');
const path = require('path');
const { walk } = require('./util');
const { urlOf } = require('./analyze');

// The end of a rhino-command link, then white space, then punctuation.
const GAP = /command_icons\/([^"/]+)\.png"[^>]*>[^<]*<\/strong><\/span><\/a>(\s+)([.,;:!?)])/g;

// Returns { links, errors, warnings }, each a list of { page, command }.
// errors: a line break, which comes from the shortcode template.
// warnings: a space that the author typed. A space before : ; ! ? is correct in French, so it is ignored.
function checkCommandSpacing(outDir) {
  const errors = [];
  const warnings = [];
  let links = 0;
  for (const rel of walk(outDir)) {
    if (!rel.endsWith('.html')) continue;
    const html = fs.readFileSync(path.join(outDir, rel), 'utf8');
    links += (html.match(/command_icons\//g) || []).length;
    for (const [, command, space, mark] of html.matchAll(GAP)) {
      const hit = { page: urlOf(rel), command };
      if (/[\r\n]/.test(space)) errors.push(hit);
      else if (!':;!?'.includes(mark)) warnings.push(hit);
    }
  }
  return { links, errors, warnings };
}

module.exports = { checkCommandSpacing };
