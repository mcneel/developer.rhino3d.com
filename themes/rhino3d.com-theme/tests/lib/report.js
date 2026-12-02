// Write the findings to the console, summary.md and summary.html.
const fs = require('fs');
const path = require('path');
const { color } = require('./util');

const LABEL = { error: 'ERROR', diff: 'REVIEW', info: 'info' };
const ORDER = { error: 0, diff: 1, info: 2 };

function sorted(findings) {
  return [...findings].sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}

function printConsole(findings, header) {
  console.log(color.bold(`\n================ ${header} ================`));
  for (const f of sorted(findings)) {
    const tag = f.level === 'error' ? color.red(LABEL.error) : f.level === 'diff' ? color.yellow(LABEL.diff) : color.dim(LABEL.info);
    console.log(`${tag} [${f.area}] ${f.title}`);
    const shown = f.level === 'info' ? f.details : f.details.slice(0, 10);
    for (const d of shown) console.log(color.dim(`    ${String(d).split('\n').join('\n    ')}`));
    if (shown.length < f.details.length) console.log(color.dim(`    … see summary.md for the full list`));
  }
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function write(dir, findings, meta) {
  const md = [`# Site test: ${meta.site}`, '', ...meta.lines.map((l) => `- ${l}`), ''];
  for (const f of sorted(findings)) {
    md.push(`## ${LABEL[f.level]} [${f.area}] ${f.title}`, '');
    if (f.pre) md.push('```', ...f.details, '```', '');
    else md.push(...f.details.map((d) => `- ${d}`), '');
  }
  fs.writeFileSync(path.join(dir, 'summary.md'), md.join('\n'));

  const visual = fs.existsSync(path.join(dir, 'visual', 'index.html'));
  const html = `<!doctype html><meta charset="utf-8"><title>Site test: ${esc(meta.site)}</title>
<style>
body{font:14px/1.45 -apple-system,Segoe UI,sans-serif;max-width:1100px;margin:2em auto;padding:0 1em;color:#222}
h2{font-size:15px;margin:1.4em 0 .3em}.error{color:#b00020}.diff{color:#9a6700}.info{color:#666}
ul{margin:.2em 0}li,pre{font:12px/1.5 ui-monospace,Menlo,Consolas,monospace}pre{background:#f5f5f5;padding:.6em;overflow:auto}
.btn{display:inline-block;background:#0a66c2;color:#fff;padding:.5em 1em;border-radius:4px;text-decoration:none}
</style>
<h1>Site test: ${esc(meta.site)}</h1>
<ul>${meta.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
${visual ? '<p><a class="btn" href="visual/index.html">Open the visual report (before / after / difference)</a></p>' : ''}
${sorted(findings).map((f) => `<h2 class="${f.level}">${LABEL[f.level]} [${esc(f.area)}] ${esc(f.title)}</h2>
${f.pre ? `<pre>${esc(f.details.join('\n'))}</pre>` : `<ul>${f.details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>`}`).join('\n')}
`;
  fs.writeFileSync(path.join(dir, 'summary.html'), html);
}

module.exports = { printConsole, write };
