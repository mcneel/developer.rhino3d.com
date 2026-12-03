// Records "facts" about each page (errors, failed files, layout, widgets that respond to clicks).
// cli.js compares the facts of "before" and "after"; any change is reported. These tests never fail on a fact.
const fs = require('fs');
const path = require('path');
const { test } = require('@playwright/test');
const { newContext, prepare, settle } = require('../lib/stabilize');

const plan = JSON.parse(fs.readFileSync(process.env.SITE_TESTS_PLAN, 'utf8'));
const MOBILE_MAX = 848; // $global-mobile-maxwidth in the theme

// Same text on both sides: no origin/port, no fingerprint hashes.
function norm(s, origin) {
  return String(s).split(origin).join('').replace(/\.[0-9a-f]{32,64}\./g, '.<hash>.').slice(0, 300);
}

async function firstVisible(page, selector) {
  for (const loc of await page.locator(selector).all()) {
    if (await loc.isVisible().catch(() => false)) return loc;
  }
  return null;
}

// Each probe returns a small value, or undefined when the page does not have that widget.
const probes = {
  async mobileMenu(page, width) {
    if (width > MOBILE_MAX) return undefined;
    const btn = await firstVisible(page, '#theoverlayMenuIcon span');
    if (!btn) return 'no menu button';
    await btn.click();
    await page.waitForTimeout(600);
    const h = await page.evaluate(() => document.getElementById('theMenuItems')?.getBoundingClientRect().height || 0);
    await btn.click(); // close it again, so it does not cover the page for the next probes
    await page.waitForTimeout(600);
    return h > 100 ? 'opens' : `does not open (height ${Math.round(h)})`;
  },
  async navDropdown(page, width) {
    if (width <= MOBILE_MAX) return undefined;
    const group = await firstVisible(page, '.menu-item-group');
    if (!group) return undefined;
    await group.hover();
    await page.waitForTimeout(400);
    const open = await group.locator('.menu-submenu').isVisible().catch(() => false);
    await page.mouse.move(0, 0);
    return open ? 'opens on hover' : 'does not open on hover';
  },
  async modernTocOnMobile(page, width) {
    if (width > MOBILE_MAX || !(await page.locator('.modern-toc').count())) return undefined;
    return (await firstVisible(page, '.modern-toc a')) ? 'TOC links visible' : 'TOC links hidden';
  },
  async tocLink(page, width) {
    if (width <= MOBILE_MAX) return undefined;
    const link = await firstVisible(page, '.modern-toc a[href^="#"], #TableOfContents a[href^="#"]');
    if (!link) return undefined;
    await page.evaluate(() => window.scrollTo(0, 0));
    const id = decodeURIComponent((await link.getAttribute('href')).slice(1));
    await link.click();
    await page.waitForTimeout(1000);
    return page.evaluate((target) => {
      const el = document.getElementById(target);
      if (!el) return 'target missing';
      const top = el.getBoundingClientRect().top;
      return top > -5 && top < window.innerHeight ? 'scrolls to heading' : `heading not in view (top ${Math.round(top)})`;
    }, id);
  },
  async tabs(page) {
    const tabs = page.locator('.modern-tabs__tab');
    if ((await tabs.count()) < 2) return undefined;
    const second = tabs.nth(1);
    if (!(await second.isVisible().catch(() => false))) return undefined;
    await second.click();
    await page.waitForTimeout(300);
    const selected = await second.getAttribute('aria-selected');
    const panelId = await second.getAttribute('aria-controls');
    const panelShown = panelId ? await page.locator(`[id="${panelId}"]`).isVisible().catch(() => false) : null;
    return `selected=${selected} panelShown=${panelShown}`;
  },
  async callout(page) {
    const summary = await firstVisible(page, '.details .details-summary');
    if (!summary) return undefined;
    const box = summary.locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " details ")][1]');
    const before = await box.evaluate((el) => el.classList.contains('open'));
    await summary.click();
    await page.waitForTimeout(300);
    const after = await box.evaluate((el) => el.classList.contains('open'));
    return before !== after ? 'toggles' : 'does not toggle';
  },
  async codeBlockExpand(page) {
    // Code blocks taller than 550px scroll, and the expand button shows them in full (WWW-2803).
    const tallest = await page.evaluate(() => {
      const pres = [...document.querySelectorAll('pre')].filter((p) => p.offsetParent);
      if (!pres.length) return undefined;
      return Math.max(...pres.map((p) => (p.closest('.code-block-panel') || p).getBoundingClientRect().height));
    });
    if (tallest === undefined) return undefined;
    const size = tallest > 551 ? 'tallest block over 550px' : 'tallest block within 550px';
    const btn = await firstVisible(page, '.code-block .expand-code-button:not([hidden])');
    if (!btn) return `${size}, no expand button`;
    await btn.hover();
    await btn.click();
    await page.waitForTimeout(300);
    const opened = await page.locator('.code-expand-overlay:not([hidden])').count();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const closed = !(await page.locator('.code-expand-overlay:not([hidden])').count());
    return `${size}, expand opens=${!!opened} closesOnEscape=${closed}`;
  },
  async lightbox(page) {
    if (!(await page.locator('.modern-lightbox').count())) return undefined;
    const img = await firstVisible(page, '.modern-guide figure img, .modern-guide .box img');
    if (!img) return undefined;
    await img.click();
    await page.waitForTimeout(400);
    const opened = await page.locator('.modern-lightbox.is-open').count();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const closed = !(await page.locator('.modern-lightbox.is-open').count());
    return `opens=${!!opened} closesOnEscape=${closed}`;
  },
};

// Load one version of the page in a fresh context and record its facts.
async function collect(browser, baseURL, vp, p) {
  const origin = new URL(baseURL).origin;
  const n = (s) => norm(s, origin);
  const facts = { errors: [], failed: [], layout: {}, widgets: {} };
  const context = await newContext(browser, vp);
  const page = await context.newPage();
  try {
    page.on('pageerror', (e) => facts.errors.push(n(`uncaught: ${String(e.message).split('\n')[0]}`)));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const t = m.text();
      if (/Failed to load resource|net::ERR_|blocked by CORS/.test(t)) return; // covered by "failed" or blocked on purpose
      facts.errors.push(n(`console: ${t.split('\n')[0]}`));
    });
    page.on('response', (r) => {
      if (r.url().startsWith(origin) && r.status() >= 400) facts.failed.push(n(`${r.status()} ${r.url()}`));
    });
    page.on('requestfailed', (r) => {
      if (r.url().startsWith(origin)) facts.failed.push(n(`failed ${r.url()}`));
    });

    await prepare(page, { blockHosts: plan.blockHosts, clockTime: plan.clockTime });
    await page.goto(baseURL + p.path, { waitUntil: 'load' });
    await settle(page);
    await page.clock.resume(); // the widget probes need real timers

    facts.layout = await page.evaluate((o) => {
      const doc = document.documentElement;
      const broken = [...document.images]
        .filter((i) => i.currentSrc.startsWith(o) && i.complete && i.naturalWidth === 0)
        .map((i) => i.currentSrc.slice(o.length));
      return {
        tooWide: doc.scrollWidth > window.innerWidth + 1 ? `page is ${doc.scrollWidth}px wide in a ${window.innerWidth}px window` : false,
        viewportMeta: !!document.querySelector('meta[name="viewport"]'),
        h1: document.querySelectorAll('h1').length,
        brokenImages: [...new Set(broken)].sort(),
      };
    }, origin);
    facts.layout.brokenImages = facts.layout.brokenImages.map(n);

    for (const [name, probe] of Object.entries(probes)) {
      try {
        const v = await probe(page, vp.width);
        if (v !== undefined) facts.widgets[name] = v;
      } catch (e) {
        facts.widgets[name] = `error: ${n(String(e.message).split('\n')[0])}`;
      }
    }
  } finally {
    await context.close();
  }
  facts.errors = [...new Set(facts.errors)].sort();
  facts.failed = [...new Set(facts.failed)].sort();
  return facts;
}

for (const p of plan.pages) {
  for (const vp of plan.smokeViewports) {
    test(`smoke ${p.path} @${vp.width}`, async ({ browser }, info) => {
      for (const [side, url] of [['base', plan.baseURLs.before], ['current', plan.baseURLs.after]]) {
        const facts = await collect(browser, url, vp, p);
        const file = path.join(plan.factsDir, side, info.project.name, `${p.name}-${vp.width}.json`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify({ page: p.path, width: vp.width, browser: info.project.name, ...facts }, null, 2));
      }
    });
  }
}
