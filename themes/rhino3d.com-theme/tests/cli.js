#!/usr/bin/env node
// Before/after regression test for a site that uses rhino3d.com-theme. See README.md.
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { isWin, run, cacheRoot, freePort, mkdirp, color, step } = require('./lib/util');
const { pinnedVersion, ensureHugo } = require('./lib/hugo');
const { defaultBase, resolveRef, prepareWorktree, isSameAs } = require('./lib/worktree');
const { build, siteLanguages } = require('./lib/build');
const { analyze } = require('./lib/analyze');
const { checkOpenRhino } = require('./lib/openrhino');
const { checkCommandSpacing } = require('./lib/commandspacing');
const { checkHeadingIds } = require('./lib/headingids');
const { serve } = require('./lib/serve');
const { compareBuilds, compareOutputs, visualFindings, smokeFindings } = require('./lib/compare');
const report = require('./lib/report');

const HELP = `
Usage: run.sh compare [options]        (Windows: run.ps1 compare [options])
       run.sh open-rhino [--languages <list>]
       run.sh command-spacing [--languages <list>]
       run.sh heading-ids [--languages <list>]

Builds the site at a "before" commit and your working copy ("after"), then compares them.

Options:
  --base <ref>          Commit, branch or tag for "before". Default: where this branch left master/main.
  --browsers <list>     chromium,firefox,webkit. Default: chromium.
  --languages <list>    Also build and screenshot these languages, e.g. de,cs,jp. Default: English only.
  --only <text>         Only screenshot pages whose path contains <text>.
  --viewports <list>    Widths in pixels. Default: from tests/pages.yml, else 375,768,1280,1920.
  --threshold <pixels>  Changed pixels allowed before a screenshot counts as changed. Default: 300.
  --no-visual           Build checks only (no browsers).
  --metrics             Add Hugo's slowest-template table to the report.
  --workers <n>         Parallel browser pages. Default: Playwright's choice.
  --open                Open the report when done.

open-rhino builds your working copy and makes sure that each "Open in Rhino" link
(open-rhino shortcode) points to a file in the build. Default: all languages.

command-spacing builds your working copy and makes sure that no rhino-command link
has a space before the punctuation that follows it. Default: all languages.

heading-ids builds your working copy and makes sure that each heading ID is made
from the visible heading text, so that links to a section reach it. Default: all languages.
`;

const VIEWPORT_HEIGHT = { 375: 812, 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900, 1920: 1080 };

function parseArgs(argv) {
  const o = { cmd: argv[0], browsers: ['chromium'], languages: [], visual: true };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
      return argv[++i];
    };
    const list = () => val().split(',').map((s) => s.trim()).filter(Boolean);
    if (a === '--base') o.base = val();
    else if (a === '--browsers') o.browsers = list();
    else if (a === '--languages') o.languages = list();
    else if (a === '--only') o.only = val();
    else if (a === '--viewports') o.viewports = list().map(Number);
    else if (a === '--threshold') o.threshold = Number(val());
    else if (a === '--workers') o.workers = Number(val());
    else if (a === '--no-visual') o.visual = false;
    else if (a === '--metrics') o.metrics = true;
    else if (a === '--open') o.open = true;
    else throw new Error(`Unknown option: ${a}`);
  }
  for (const b of o.browsers) if (!['chromium', 'firefox', 'webkit'].includes(b)) throw new Error(`Unknown browser: ${b}`);
  return o;
}

function pageName(p) {
  return p.replace(/^\/+|\/+$/g, '').replace(/[^A-Za-z0-9]+/g, '-') || 'root';
}

// Page list from <site>/tests/pages.yml, plus the same pages in each extra language that exists in both builds.
function loadPages(siteRoot, opts, outA, outB) {
  const file = path.join(siteRoot, 'tests', 'pages.yml');
  if (!fs.existsSync(file)) throw new Error(`No page list: ${file}`);
  const doc = yaml.load(fs.readFileSync(file, 'utf8')) || {};
  let pages = (doc.pages || []).map((p) => (typeof p === 'string' ? { path: p } : p));
  const extra = [];
  for (const lang of opts.languages) {
    for (const p of pages) {
      if (!p.path.startsWith('/en/')) continue;
      const lp = `/${lang}/${p.path.slice(4)}`;
      const inBoth = [outA, outB].every((o) => o.pages[lp] && !o.pages[lp].alias);
      if (inBoth) extra.push({ ...p, path: lp });
    }
  }
  pages = [...pages, ...extra].map((p) => ({ ...p, name: p.name || pageName(p.path) }));
  if (opts.only) pages = pages.filter((p) => p.path.includes(opts.only));
  const widths = opts.viewports || doc.viewports || [375, 768, 1280, 1920];
  return {
    pages,
    viewports: widths.map((w) => ({ width: w, height: VIEWPORT_HEIGHT[w] || 900 })),
    blockHosts: doc.blockHosts || [],
  };
}

function playwrightCli() {
  return path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js');
}

async function runPlaywright(plan, planFile, extraArgs) {
  fs.writeFileSync(planFile, JSON.stringify(plan, null, 2));
  return run(process.execPath, [playwrightCli(), 'test', '--config', path.join(__dirname, 'playwright.config.js'), ...extraArgs], {
    cwd: __dirname,
    // Playwright forces color in its workers; with NO_COLOR also set, Node warns once per worker.
    env: { SITE_TESTS_PLAN: planFile, FORCE_COLOR: '1', NO_COLOR: undefined },
    echo: true,
  });
}

function openFile(f) {
  if (isWin) run('cmd', ['/c', 'start', '', f]);
  else run(process.platform === 'darwin' ? 'open' : 'xdg-open', [f]);
}

async function compare(opts) {
  const siteRoot = path.resolve(__dirname, '..', '..', '..');
  const site = path.basename(siteRoot);
  const cache = mkdirp(path.join(cacheRoot(), site));
  const workDir = mkdirp(path.join(siteRoot, '.site-tests'));
  fs.writeFileSync(path.join(workDir, '.gitignore'), '*\n');
  const reportDir = path.join(workDir, 'report');
  fs.rmSync(reportDir, { recursive: true, force: true });
  mkdirp(reportDir);

  step(`Site: ${site}`);
  const base = opts.base ? { ref: opts.base, sha: resolveRef(siteRoot, opts.base) } : defaultBase(siteRoot);
  const same = isSameAs(siteRoot, base.sha);
  console.log(`  before: ${base.ref} (${base.sha.slice(0, 10)})`);
  console.log(`  after:  working copy${same ? ' (no changes against before)' : ''}`);

  step('Preparing the "before" checkout');
  const baseSrc = path.join(cache, 'base-src');
  prepareWorktree(siteRoot, base.sha, baseSrc);

  step('Finding Hugo');
  const vA = pinnedVersion(baseSrc);
  const vB = pinnedVersion(siteRoot);
  const hugoA = await ensureHugo(vA, siteRoot);
  const hugoB = vA === vB ? hugoA : await ensureHugo(vB, siteRoot);
  console.log(`  before: Hugo ${vA}  after: Hugo ${vB}`);

  const [portA, portB] = [await freePort(), await freePort()];
  const outA = path.join(cache, 'base-public');
  const outB = path.join(cache, 'current-public');
  const common = { languages: opts.languages, metrics: opts.metrics };

  step('Building "before"');
  const bA = await build({ ...common, srcRoot: baseSrc, outDir: outA, resourceDir: path.join(cache, 'base-resources'), port: portA, hugoBin: hugoA, logFile: path.join(reportDir, 'hugo-before.log') });
  console.log(`  ${bA.ok ? color.green('ok') : color.red('FAILED')} in ${(bA.ms / 1000).toFixed(1)} s, ${bA.pages ?? '?'} pages, languages: ${bA.builtLanguages.join(' ')}`);
  step('Building "after"');
  const bB = await build({ ...common, srcRoot: siteRoot, outDir: outB, resourceDir: path.join(cache, 'current-resources'), port: portB, hugoBin: hugoB, logFile: path.join(reportDir, 'hugo-after.log') });
  console.log(`  ${bB.ok ? color.green('ok') : color.red('FAILED')} in ${(bB.ms / 1000).toFixed(1)} s, ${bB.pages ?? '?'} pages`);

  const findings = compareBuilds(bA, bB);
  let aA = null;
  let aB = null;
  if (bA.ok && bB.ok) {
    step('Checking pages, redirects and links');
    aA = analyze(outA, portA, bA.disabledLanguages);
    aB = analyze(outB, portB, bB.disabledLanguages);
    findings.push(...compareOutputs(aA, aB));
  }

  if (opts.visual && bA.ok && bB.ok) {
    const list = loadPages(siteRoot, opts, aA, aB);
    const widths = list.viewports.map((v) => v.width);
    const smokeWidths = [...new Set([Math.min(...widths), Math.max(...widths)])];
    const factsDir = path.join(cache, 'facts');
    fs.rmSync(factsDir, { recursive: true, force: true });
    const plan = {
      ...list,
      smokeViewports: list.viewports.filter((v) => smokeWidths.includes(v.width)),
      browsers: opts.browsers,
      maxDiffPixels: opts.threshold ?? 300,
      clockTime: Math.floor(Date.now() / 3600000) * 3600000,
      workers: opts.workers,
      workDir: cache,
      factsDir,
      baseURLs: { before: `http://127.0.0.1:${portA}`, after: `http://127.0.0.1:${portB}` },
      htmlReportDir: path.join(reportDir, 'visual'),
      jsonReport: path.join(cache, 'visual.json'),
    };
    fs.rmSync(plan.jsonReport, { force: true });
    const shots = list.pages.length * list.viewports.length * opts.browsers.length;
    const servers = [await serve(outA, portA), await serve(outB, portB)];
    try {
      step(`Comparing ${shots} screenshots (${list.pages.length} pages × ${list.viewports.length} widths × ${opts.browsers.length} browser(s)) and checking behaviour`);
      await runPlaywright(plan, path.join(cache, 'plan.json'), []);
    } finally {
      servers.forEach((s) => s.close());
    }
    if (fs.existsSync(plan.jsonReport)) findings.push(...visualFindings(JSON.parse(fs.readFileSync(plan.jsonReport, 'utf8'))));
    else findings.push({ level: 'error', area: 'visual', title: 'The screenshot run did not produce a report', details: ['See the output above.'] });
    findings.push(...smokeFindings(path.join(factsDir, 'base'), path.join(factsDir, 'current')));
  }

  const meta = {
    site,
    lines: [
      `before: ${base.ref} (${base.sha.slice(0, 10)}), Hugo ${vA}`,
      `after: working copy, Hugo ${vB}`,
      `languages: ${bB.builtLanguages.join(' ')}; browsers: ${opts.visual ? opts.browsers.join(' ') : '(none)'}`,
      `run: ${new Date().toISOString()} on ${process.platform}`,
    ],
  };
  report.write(reportDir, findings, meta);
  report.printConsole(findings, `${site}: before ${base.ref} vs working copy`);
  const summary = path.join(reportDir, 'summary.html');
  console.log(`\nReport: ${summary}`);
  if (opts.open) openFile(summary);
  return findings.some((f) => f.level !== 'info') ? 1 : 0;
}

// Builds the working copy in all languages (or opts.languages) for a single-build check. Returns { outDir, port }.
async function buildWorkingCopy(name, opts) {
  const siteRoot = path.resolve(__dirname, '..', '..', '..');
  const site = path.basename(siteRoot);
  const cache = mkdirp(path.join(cacheRoot(), site));
  const languages = opts.languages.length ? opts.languages : siteLanguages(siteRoot);

  step(`Site: ${site}`);
  const hugo = await ensureHugo(pinnedVersion(siteRoot), siteRoot);
  const port = await freePort();
  const outDir = path.join(cache, `${name}-public`);
  const logFile = path.join(cache, `hugo-${name}.log`);
  step(`Building the working copy (${['en', ...languages.filter((l) => l !== 'en')].join(' ')})`);
  const b = await build({ srcRoot: siteRoot, outDir, resourceDir: path.join(cache, 'current-resources'), port, languages, hugoBin: hugo, logFile });
  if (!b.ok) throw new Error(`The build failed. See ${logFile}`);
  return { outDir, port };
}

async function openRhino(opts) {
  const { outDir, port } = await buildWorkingCopy('open-rhino', opts);
  step('Checking "Open in Rhino" links');
  const { links, missing } = checkOpenRhino(outDir, port);
  if (!missing.length) {
    console.log(color.green(`  ok: all ${links} links point to a file`));
    return 0;
  }
  for (const m of missing) console.log(`  ${color.red('MISSING')} ${m.to}  (on ${m.from})`);
  console.log(color.red(`\n${missing.length} of ${links} links point to a file that is not in the build.`));
  return 1;
}

async function commandSpacing(opts) {
  const { outDir } = await buildWorkingCopy('command-spacing', opts);
  step('Checking the space after rhino-command links');
  const { links, errors, warnings } = checkCommandSpacing(outDir);
  const list = (hits, label) => {
    for (const h of hits.slice(0, 20)) console.log(`  ${label} after ${h.command}  (on ${h.page})`);
    if (hits.length > 20) console.log(`  ... and ${hits.length - 20} more`);
  };
  if (warnings.length) {
    list(warnings, color.yellow('TYPED SPACE'));
    console.log(color.yellow(`  ${warnings.length} spaces before punctuation are in the page text. Remove the space in the Markdown file.`));
  }
  if (!errors.length) {
    console.log(color.green(`  ok: the shortcode adds no space after ${links} command links`));
    return 0;
  }
  list(errors, color.red('LINE BREAK'));
  console.log(color.red(`\n${errors.length} command links have a line break before the punctuation. Make sure rhino-command.html has no white space after the link.`));
  return 1;
}

async function headingIds(opts) {
  const siteRoot = path.resolve(__dirname, '..', '..', '..');
  const { outDir } = await buildWorkingCopy('heading-ids', opts);
  step('Checking heading IDs');
  const { headings, errors, warnings, translations } = checkHeadingIds(outDir, siteRoot);
  const list = (hits, label) => {
    for (const h of hits.slice(0, 30)) console.log(`  ${label} #${h.id}  "${h.text}"  (on ${h.page}${h.why ? `: ${h.why}` : ''})`);
    if (hits.length > 30) console.log(`  ... and ${hits.length - 30} more`);
  };
  if (warnings.length) {
    list(warnings, color.yellow('WARNING'));
    console.log(color.yellow(`  ${warnings.length} warnings: duplicate IDs on one page, or a heading line with only a shortcode in it. Fix them in the Markdown file.`));
  }
  if (translations.pages) {
    console.log(`  info: ${translations.missing.length} of ${translations.headings} headings on ${translations.pages} translated pages have an ID that the English page does not have`);
  }
  if (!errors.length) {
    console.log(color.green(`  ok: all ${headings} heading IDs are correct`));
    return 0;
  }
  list(errors, color.red('BAD ID'));
  console.log(color.red(`\n${errors.length} of ${headings} headings have a bad ID. See layouts/_default/_markup/render-heading.html.`));
  return 1;
}

async function main() {
  const argv = process.argv.slice(2);
  if (!argv.length || ['-h', '--help', 'help'].includes(argv[0])) {
    console.log(HELP);
    return 0;
  }
  const opts = parseArgs(argv);
  if (opts.cmd === 'compare') return compare(opts);
  if (opts.cmd === 'open-rhino') return openRhino(opts);
  if (opts.cmd === 'command-spacing') return commandSpacing(opts);
  if (opts.cmd === 'heading-ids') return headingIds(opts);
  throw new Error(`Unknown command: ${opts.cmd}`);
}

main().then((code) => process.exit(code), (err) => {
  console.error(color.red(`\nERROR: ${err.message}`));
  process.exit(2);
});
