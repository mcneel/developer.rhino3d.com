// Build one site tree the way deploy.sh does (production, NAPA), into a folder outside the repo.
const fs = require('fs');
const path = require('path');
const { run } = require('./util');

// Language codes from the [languages.xx] tables in config/_default/config.toml.
function siteLanguages(srcRoot) {
  const toml = fs.readFileSync(path.join(srcRoot, 'config', '_default', 'config.toml'), 'utf8');
  return [...toml.matchAll(/^\s*\[languages\.([a-z]{2}(?:-[a-z]+)?)\]\s*$/gm)].map((m) => m[1]);
}

function normalizeMessage(line, srcRoot) {
  return line
    .split(srcRoot).join('<site>')
    .split(srcRoot.replace(/\\/g, '/')).join('<site>')
    .replace(/127\.0\.0\.1:\d+/g, '127.0.0.1')
    .trim();
}

async function build({ srcRoot, outDir, resourceDir, port, languages, hugoBin, metrics, logFile }) {
  const all = siteLanguages(srcRoot);
  const keep = new Set(['en', ...languages]);
  const disabled = all.filter((l) => !keep.has(l));
  const env = { MCNEEL_REGION: 'NAPA', HUGO_RESOURCEDIR: resourceDir };
  // Hugo reads config overrides from HUGO_* variables; a space-separated list sets an array.
  if (disabled.length) env.HUGO_DISABLELANGUAGES = disabled.join(' ');
  const args = [
    '-e', 'production',
    '--baseURL', `http://127.0.0.1:${port}/`,
    '-d', outDir,
    '--cleanDestinationDir',
    '--logLevel', 'warn',
  ];
  if (metrics) args.push('--templateMetrics', '--templateMetricsHints');

  fs.rmSync(outDir, { recursive: true, force: true });
  const r = await run(hugoBin, args, { cwd: srcRoot, env });
  fs.writeFileSync(logFile, `> ${hugoBin} ${args.join(' ')}\n${JSON.stringify(env)}\n\n${r.output}`);

  const lines = r.output.split(/\r?\n/);
  const messages = lines
    .filter((l) => /^(WARN|ERROR|Error:)/.test(l))
    .map((l) => normalizeMessage(l, srcRoot));
  const total = r.output.match(/Total in (\d+) ms/);
  const pagesRow = r.output.match(/^\s*Pages\s*((?:\|\s*\d+\s*)+)/m); // one column per language
  return {
    ok: r.code === 0,
    code: r.code,
    ms: r.ms,
    hugoMs: total ? Number(total[1]) : null,
    pages: pagesRow ? pagesRow[1].split("|").filter((s) => s.trim()).reduce((n, s) => n + Number(s), 0) : null,
    messages: [...new Set(messages)],
    metrics: metrics ? extractMetrics(r.output) : null,
    disabledLanguages: disabled,
    builtLanguages: all.filter((l) => keep.has(l)),
  };
}

// Top 15 rows of Hugo's --templateMetrics table (sorted by cumulative time by Hugo).
function extractMetrics(output) {
  const i = output.indexOf('cumulative');
  if (i < 0) return null;
  return output.slice(i).split(/\r?\n/).slice(0, 17).join('\n');
}

module.exports = { build, siteLanguages };
