// Make a page look the same on every load, so before/after screenshots only differ for real changes.

// Third-party hosts that add noise (analytics, chat, embeds, login) or need the live site. Requests are aborted.
const DEFAULT_BLOCK = [
  'google-analytics.com', 'googletagmanager.com', 'clarity.ms', 'snapengage.com',
  'accounts.rhino3d.com', 'www.rhino3d.com', 'docs.mcneel.com', 'discourse.mcneel.com',
  'vimeo.com', 'vimeocdn.com', 'youtube.com', 'youtube-nocookie.com', 'ytimg.com',
  'cdn.skypack.dev', // three.js for the 3dm viewer: WebGL output depends on timing
  'bilibili.com', 'naver.net', 'cse.google.com', 'googlesyndication.com', 'doubleclick.net',
];

// Page time, in fake-clock milliseconds, that scripts get to run (after load and after scrolling).
// Less than the 3 s carousel/slideshow interval, so auto-slides stay on the first slide.
const SCRIPT_TIME = 1000;

function hostBlocked(url, hosts) {
  let h;
  try { h = new URL(url).hostname; } catch { return false; }
  return hosts.some((b) => h === b || h.endsWith(`.${b}`));
}

// A fresh browser context with the settings every test uses.
async function newContext(browser, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block' });
  context.setDefaultTimeout(5000); // clicks and waits in the probes must not hang
  context.setDefaultNavigationTimeout(60000);
  return context;
}

// Call before page.goto. The page clock starts at clockTime and stays stopped; settle() moves it.
async function prepare(page, { blockHosts = [], clockTime = Date.UTC(2026, 0, 1) } = {}) {
  const hosts = [...DEFAULT_BLOCK, ...blockHosts];
  await page.route((url) => hostBlocked(url.href, hosts), (route) => route.abort());
  // Seeded Math.random, so "random" rows and shuffles pick the same items each time.
  await page.addInitScript(() => {
    let s = 0x2f6e2b1;
    Math.random = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  // Fake clock (Date, timers, requestAnimationFrame): JS animations and auto-slides cannot run on their own.
  await page.clock.install({ time: clockTime });
  await page.clock.pauseAt(clockTime + 1);
}

async function until(page, fn, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await page.evaluate(fn).catch(() => false)) return;
    await page.waitForTimeout(100);
  }
}

// Wait until the page is quiet: scripts ran, lazy content loaded, fonts and images ready, back at the top.
// Uses only Node-side waits, because the page's own timers are stopped.
async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.clock.runFor(SCRIPT_TIME);
  await page.evaluate(() => { if (window.jQuery) window.jQuery.fx.off = true; });

  // Scroll through the page so lazy images load and scroll-reveal effects (IntersectionObserver) fire.
  // Small steps with a real-time pause each: the observer reports on the next rendered frame.
  const step = Math.round(page.viewportSize().height * 0.75);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0, n = 0; y < height && n < 200; y += step, n++) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(60);
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  await until(page, () => [...document.images].every((i) => i.complete), 10000);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  // Layout scripts that measure images on load (e.g. the before/after slider) measure again on resize.
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await page.clock.runFor(SCRIPT_TIME);

  // Mask all videos and canvases (Playwright uses their size at screenshot time), and only the iframes the
  // user can see: hidden iframes (e.g. hover tooltips) would mask the text around them.
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('iframe, video, canvas')) {
      const r = el.getBoundingClientRect();
      const visibleIframe = r.width > 0 && r.height > 0
        && (!el.checkVisibility || el.checkVisibility({ visibilityProperty: true }));
      if (el.tagName !== 'IFRAME' || visibleIframe) el.setAttribute('data-site-tests-mask', '');
    }
  });
  await page.mouse.move(0, 0);
}

module.exports = { newContext, prepare, settle, DEFAULT_BLOCK };
