// Full-page screenshots of each listed page, "before" and "after", at each viewport width.
// Each test loads both versions and compares them. If they differ, it loads both again (up to ATTEMPTS times):
// text drawing sometimes differs by part of a pixel from one load to the next, but a real change differs every time.
const fs = require('fs');
const { test, expect } = require('@playwright/test');
const { newContext, prepare, settle } = require('../lib/stabilize');
const { compareImages } = require('../lib/imagediff');

const plan = JSON.parse(fs.readFileSync(process.env.SITE_TESTS_PLAN, 'utf8'));
const ATTEMPTS = 3;

async function screenshot(browser, url, vp, p) {
  const context = await newContext(browser, vp);
  const page = await context.newPage();
  try {
    await prepare(page, { blockHosts: plan.blockHosts, clockTime: plan.clockTime });
    const res = await page.goto(url, { waitUntil: 'load' });
    const status = res ? res.status() : 0;
    await settle(page);
    const mask = ['[data-site-tests-mask]', ...(p.mask || [])].map((s) => page.locator(s));
    const opts = { fullPage: true, mask, maskColor: '#c9c9c9', animations: 'disabled', caret: 'hide', scale: 'css' };
    // Take shots until two in a row are the same, so the page is not still changing.
    let prev = await page.screenshot(opts);
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(250);
      const next = await page.screenshot(opts);
      if (next.equals(prev)) return { png: next, status, stable: true };
      prev = next;
    }
    return { png: prev, status, stable: false };
  } finally {
    await context.close();
  }
}

for (const p of plan.pages) {
  for (const vp of plan.viewports) {
    test(`${p.path} @${vp.width}`, async ({ browser }, info) => {
      const name = `${p.name}-${vp.width}`;
      let a; let b; let r;
      for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        a = await screenshot(browser, plan.baseURLs.before + p.path, vp, p);
        b = await screenshot(browser, plan.baseURLs.after + p.path, vp, p);
        r = compareImages(a.png, b.png);
        if (r.changed <= plan.maxDiffPixels) {
          if (attempt > 1) info.annotations.push({ type: 'unstable', description: `matched on attempt ${attempt}` });
          return;
        }
      }
      // Attach as files, not in-memory bodies: bodies are embedded in the JSON report and can exceed Node's string limit.
      const attach = async (suffix, buf) => {
        const file = info.outputPath(`${name}-${suffix}.png`);
        fs.writeFileSync(file, buf);
        await info.attach(`${name}-${suffix}.png`, { path: file, contentType: 'image/png' });
      };
      await attach('expected', a.png);
      await attach('actual', b.png);
      if (r.diffPng) await attach('diff', r.diffPng);
      const size = r.sizeA === r.sizeB ? '' : `, size ${r.sizeA} → ${r.sizeB}`;
      const big = [...r.areas].sort((x, y) => y.n - x.n).slice(0, 3).sort((x, y) => x.y0 - y.y0);
      const where = ` in ${r.areas.length} area(s): ${big.map((x) => `y ${x.y0}–${x.y1}`).join(', ')}${r.areas.length > 3 ? ', …' : ''}`;
      const notes = [a.status >= 400 && `before HTTP ${a.status}`, b.status >= 400 && `after HTTP ${b.status}`,
        !a.stable && 'before page kept changing', !b.stable && 'after page kept changing'].filter(Boolean).join(', ');
      expect(r.changed, `${r.changed} changed pixels (limit ${plan.maxDiffPixels})${where}${size}${notes ? `; ${notes}` : ''}`)
        .toBeLessThanOrEqual(plan.maxDiffPixels);
    });
  }
}
