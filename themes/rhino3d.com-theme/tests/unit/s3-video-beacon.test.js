// node --test themes/rhino3d.com-theme/tests/unit  (no dependencies)
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");

const SRC = path.join(__dirname, "../../assets/script/s3-video.js");

function load() {
  delete require.cache[require.resolve(SRC)];
  return require(SRC);
}

const b = load();

test("progressBucket: 5% steps, clamped, safe on bad input", () => {
  assert.strictEqual(b.progressBucket(0, 100), 0);
  assert.strictEqual(b.progressBucket(4.9, 100), 0);
  assert.strictEqual(b.progressBucket(5, 100), 5);
  assert.strictEqual(b.progressBucket(99.9, 100), 95);
  assert.strictEqual(b.progressBucket(100, 100), 100);
  assert.strictEqual(b.progressBucket(500, 100), 100);
  assert.strictEqual(b.progressBucket(10, NaN), 0);
  assert.strictEqual(b.progressBucket(10, Infinity), 0);
  assert.strictEqual(b.progressBucket(-1, 100), 0);
});

test("positionPct rounds to a tenth and clamps", () => {
  assert.strictEqual(b.positionPct(33.333, 100), 33.3);
  assert.strictEqual(b.positionPct(200, 100), 100);
  assert.strictEqual(b.positionPct(1, 0), 0);
});

test("helpers: device, referrer, lang, ids, captions, opt-out, endpoint", () => {
  assert.strictEqual(b.deviceClass(false, 1080), "desktop");
  assert.strictEqual(b.deviceClass(true, 390), "mobile");
  assert.strictEqual(b.deviceClass(true, 820), "tablet");
  assert.strictEqual(b.referrerHost(""), "(direct)");
  assert.strictEqual(b.referrerHost("https://www.google.com/search?q=rhino"), "www.google.com");
  assert.strictEqual(b.referrerHost("not a url"), "(direct)");
  assert.strictEqual(b.normLang("jp"), "ja");
  assert.strictEqual(b.normLang("kr"), "ko");
  assert.strictEqual(b.normLang("zh-TW"), "zh");
  assert.strictEqual(b.normLang("cn"), "cn");
  assert.strictEqual(b.normLang(undefined), "");
  assert.strictEqual(b.videoIdFromSrc("https://www.rhino3d.com/static-media/video/12345/12345-1080p.mp4"), "12345");
  assert.strictEqual(b.videoIdFromSrc("https://example.com/x.mp4"), "");
  assert.strictEqual(b.captionLangFromSrc("https://www.rhino3d.com/static-media/video/1/ja.vtt"), "ja");
  assert.strictEqual(b.captionLangFromSrc("https://www.rhino3d.com/static-media/video/1/chapters-ja.vtt"), "");
  assert.strictEqual(b.captionLangFromSrc("https://x/y/tw.vtt?v=2"), "tw");
  assert.strictEqual(b.optedOut({ doNotTrack: "1" }, {}), true);
  assert.strictEqual(b.optedOut({ globalPrivacyControl: true }, {}), true);
  assert.strictEqual(b.optedOut({ doNotTrack: "0" }, {}), false);
  assert.strictEqual(b.optedOut({}, { doNotTrack: "1" }), true);
  assert.strictEqual(b.endpointFor("www.rhino3d.com"), "/e/ve");
  assert.strictEqual(b.endpointFor("developer.rhino3d.com"), "https://www.rhino3d.com/e/ve");
  assert.strictEqual(b.endpointFor("localhost"), "");
  assert.strictEqual(b.endpointFor("staging.rhino3d.com"), "");
  assert.strictEqual(b.endpointFor("rhino3d.com"), "");
  assert.strictEqual(b.endpointFor("www.rhino3d.com", "/new-source/x/"), "");
  assert.strictEqual(b.endpointFor("www.rhino3d.com", "/jp/features/"), "/e/ve");
  assert.strictEqual(b.endpointFor("evilrhino3d.com"), "");
});

function tracker(loop) {
  const events = [];
  return { events, t: b.createTracker(loop, (e, p) => events.push([e, p])) };
}
const names = (ev) => ev.map((e) => e[0]);

test("play once per session; resume after pause does not repeat it", () => {
  const { events, t } = tracker(false);
  t.impression();
  t.impression();
  t.playing(0, "en");
  t.pause(10, false, false);
  t.playing(10, "en");
  assert.deepStrictEqual(names(events), ["impression", "play", "pause"]);
});

test("progress: once per 5% bucket while playing continuously", () => {
  const { events, t } = tracker(false);
  t.playing(0, "off");
  for (let s = 0; s <= 12; s += 0.25) t.time(s, 100, false, false);
  assert.deepStrictEqual(events.filter((e) => e[0] === "progress").map((e) => e[1]), [5, 10]);
  // rewinding and replaying the same part adds nothing
  t.jumped();
  for (let s = 0; s <= 12; s += 0.25) t.time(s, 100, false, false);
  assert.strictEqual(events.filter((e) => e[0] === "progress").length, 2);
});

test("progress: a seek does not credit the skipped part", () => {
  const { events, t } = tracker(false);
  t.playing(0, "off");
  t.time(1, 100, false, false);
  t.jumped();
  t.time(80, 100, false, false); // first timeupdate after the jump
  t.time(80.25, 100, false, false);
  t.time(81, 100, false, false);
  assert.deepStrictEqual(events.filter((e) => e[0] === "progress").map((e) => e[1]), []);
  t.time(83, 100, false, false);
  t.time(85.5, 100, false, false); // 80% itself was skipped to, not watched; 85% was reached by playing
  assert.deepStrictEqual(events.filter((e) => e[0] === "progress").map((e) => e[1]), [85]);
});

test("progress: seeking, paused and a jump over the gap send nothing", () => {
  const { events, t } = tracker(false);
  t.playing(0, "off");
  t.time(1, 100, false, false);
  t.time(30, 100, true, false);
  t.time(31, 100, false, true);
  t.time(60, 100, false, false); // gap above the threshold
  assert.strictEqual(events.filter((e) => e[0] === "progress").length, 0);
});

test("progress: a fast timeupdate crossing two buckets sends both", () => {
  const { events, t } = tracker(false);
  t.playing(0, "off");
  t.time(4, 100, false, false);
  t.time(6, 100, false, false);
  t.time(6.5, 100, false, false);
  t.time(9, 100, false, false);
  t.time(10.2, 100, false, false);
  assert.deepStrictEqual(events.filter((e) => e[0] === "progress").map((e) => e[1]), [5, 10]);
});

test("ended fills the last bucket when playback reached the end, once", () => {
  const { events, t } = tracker(false);
  t.playing(0, "off");
  t.time(97, 100, false, false);
  t.time(99.5, 100, false, false);
  t.ended(100);
  t.ended(100);
  const prog = events.filter((e) => e[0] === "progress").map((e) => e[1]);
  assert.deepStrictEqual(prog, [100]);
  assert.strictEqual(names(events).filter((n) => n === "ended").length, 1);
});

test("ended after a seek to the end does not credit progress", () => {
  const { events, t } = tracker(false);
  t.playing(0, "off");
  t.time(1, 100, false, false);
  t.jumped();
  t.ended(100);
  assert.strictEqual(events.filter((e) => e[0] === "progress").length, 0);
  assert.strictEqual(names(events).filter((n) => n === "ended").length, 1);
});

test("pause is ignored at the end and while seeking; seek and caption need a play", () => {
  const { events, t } = tracker(false);
  t.seek(5);
  t.caption("ja", 5);
  assert.deepStrictEqual(events, []);
  t.playing(0, "en");
  t.pause(100, true, false);
  t.pause(50, false, true);
  t.seek(50);
  t.caption("en", 50); // unchanged
  t.caption("ja", 50);
  t.caption("ja", 50);
  t.error(50);
  assert.deepStrictEqual(names(events), ["play", "seek", "caption_change", "error"]);
});

test("loop clips send impression and one loop_view only", () => {
  const { events, t } = tracker(true);
  t.impression();
  t.playing(0, "off");
  for (let x = 0; x <= 8; x += 0.25) t.time(x, 10, false, false, true);
  t.pause(2, false, false);
  t.seek(3);
  t.ended(10);
  t.caption("ja", 1);
  assert.deepStrictEqual(names(events), ["impression", "loop_view"]);
  assert.strictEqual(events[1][1], 30); // sent at 3 s of 10
});

test("loop_view: needs LOOP_VIEW_S (or one loop) of visible, continuous playing", () => {
  const step = (t, from, to, d, visible, paused = false) => {
    for (let x = from; x <= to + 1e-9; x += 0.25) t.time(x, d, false, paused, visible);
  };
  let { events, t } = tracker(true);
  step(t, 0, 9, 10, false);               // hidden the whole time
  step(t, 0, 2.5, 10, false, true);       // visible but paused
  assert.deepStrictEqual(names(events), []);

  ({ events, t } = tracker(true));
  step(t, 0, 1.5, 10, true);              // 1.5 s visible
  step(t, 1.75, 5, 10, false);            // scrolled away
  step(t, 5.25, 6.25, 10, true);          // 1.25 s more: 2.75 s in all
  assert.deepStrictEqual(names(events), []);
  step(t, 6.5, 6.75, 10, true);
  assert.deepStrictEqual(names(events), ["loop_view"]);

  ({ events, t } = tracker(true));        // a 2 s clip counts after one loop
  step(t, 0, 1.75, 2, true);
  assert.deepStrictEqual(names(events), []);
  t.time(0.1, 2, false, false, true);     // wrapped: 0.25 + 0.1 more
  assert.deepStrictEqual(names(events), ["loop_view"]);

  ({ events, t } = tracker(true));        // a jump is not watching
  t.time(0, 10, false, false, true);
  t.time(5, 10, false, false, true);
  assert.deepStrictEqual(names(events), []);
});

test("caps: per type and per session", () => {
  const { events, t } = tracker(false);
  t.playing(0, "off");
  for (let i = 0; i < 50; i++) t.pause(1, false, false);
  assert.strictEqual(events.filter((e) => e[0] === "pause").length, 20);
  const small = tracker(false);
  small.t.playing(0, "off");
  for (let i = 0; i < 400; i++) small.t.error(1);
  assert.ok(small.events.length <= b.SESSION_MAX);
  const big = tracker(false);
  big.t.playing(0, "off");
  for (let s = 0; s < 200; s += 0.5) big.t.time(s, 200, false, false); // 40 progress events
  assert.ok(big.events.length <= b.SESSION_MAX);
});

test("sink batches, flushes at the threshold and on demand, never throws", () => {
  const sent = [];
  let timers = [];
  const sink = b.createSink("/u", (url, body) => sent.push([url, JSON.parse(body)]),
    (f) => { timers.push(f); return timers.length; }, () => {});
  for (let i = 0; i < 9; i++) sink.add({ n: i });
  assert.strictEqual(sent.length, 0);
  assert.strictEqual(timers.length, 1);
  sink.add({ n: 9 });
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0][1].events.length, 10);
  assert.strictEqual(sent[0][1].v, 1);
  sink.add({ n: 10 });
  sink.flush();
  assert.strictEqual(sent.length, 2);
  const bad = b.createSink("/u", () => { throw new Error("boom"); }, () => 1, () => {});
  bad.add({ n: 1 });
  assert.doesNotThrow(() => bad.flush());
});

// ---- DOM glue with fakes ----------------------------------------------------
function fakeEnv({ loop = false, dnt = false, host = "www.rhino3d.com", path = "/jp/some/page/", src, trackSrc } = {}) {
  const posts = [];
  class FakeEl extends EventTarget {}
  const video = new FakeEl();
  const source = { src: src || "https://www.rhino3d.com/static-media/video/777/777-1080p.mp4" };
  const trackEl = { src: trackSrc || "https://www.rhino3d.com/static-media/video/777/ja.vtt", readyState: 2 };
  const textTrack = Object.assign(new EventTarget(), { mode: "hidden", language: "jp" });
  const textTracks = Object.assign(new EventTarget(), { 0: textTrack, length: 1 });
  Object.assign(video, {
    loop, currentTime: 0, duration: 100, paused: true, seeking: false, ended: false,
    currentSrc: source.src, src: "", textTracks,
    querySelector: (q) => (q === "source" ? source : null),
    querySelectorAll: (q) => (q === "track" ? [trackEl] : []),
  });
  const doc = Object.assign(new EventTarget(), {
    querySelectorAll: () => [], referrer: "https://www.google.com/", visibilityState: "visible",
    documentElement: { lang: "jp" },
  });
  let ioCb = null;
  global.window = Object.assign(new EventTarget(), {
    location: { hostname: host, pathname: path, search: "?secret=1" },
    screen: { width: 1920, height: 1080 }, innerWidth: 1200, JSON,
    matchMedia: () => ({ matches: false }),
    setTimeout, clearTimeout,
    crypto: require("node:crypto").webcrypto,
    IntersectionObserver: class { constructor(cb) { ioCb = cb; } observe() {} },
  });
  global.document = doc;
  global.IntersectionObserver = global.window.IntersectionObserver;
  Object.defineProperty(global, "navigator", {
    configurable: true,
    value: { doNotTrack: dnt ? "1" : null, sendBeacon: (url, body) => { posts.push([url, JSON.parse(body)]); return true; } },
  });
  return { video, trackEl, posts, textTrack, textTracks, source, show: (ratio) => ioCb && ioCb([{ isIntersecting: ratio > 0, intersectionRatio: ratio }]) };
}
const fire = (el, name, props = {}) => { Object.assign(el, props); el.dispatchEvent(new Event(name)); };
const flatten = (posts) => posts.flatMap((p) => p[1].events);

test("glue: a full viewing session, flushed on pagehide", () => {
  const mod = load();
  const env = fakeEnv();
  mod.attachBeacon(env.video);
  env.show(0.2);
  env.show(0.6);
  fire(env.video, "playing", { paused: false });
  for (let t = 0; t <= 12; t += 0.25) fire(env.video, "timeupdate", { currentTime: t });
  fire(env.video, "pause", { paused: true });
  global.window.dispatchEvent(new Event("pagehide"));
  assert.strictEqual(env.posts.length, 1);
  assert.strictEqual(env.posts[0][0], "/e/ve");
  const ev = flatten(env.posts);
  assert.deepStrictEqual(ev.map((e) => e.event), ["impression", "play", "progress", "progress", "pause"]);
  const first = ev[0];
  assert.deepStrictEqual(Object.keys(first).sort(),
    ["caption_lang", "device", "event", "page", "position_pct", "referrer_host", "session", "site_lang", "video_id"]);
  assert.strictEqual(first.video_id, "777");
  assert.strictEqual(first.page, "/jp/some/page/"); // no query string
  assert.strictEqual(first.referrer_host, "www.google.com");
  assert.strictEqual(first.site_lang, "ja");
  assert.strictEqual(first.caption_lang, "ja");
  assert.strictEqual(first.device, "desktop");
  assert.match(first.session, /^[0-9a-f]{16}$/);
  assert.strictEqual(new Set(ev.map((e) => e.session)).size, 1);
});

test("glue: switching the source starts a new session for the new video", () => {
  const mod = load();
  const env = fakeEnv();
  mod.attachBeacon(env.video);
  env.show(1);
  fire(env.video, "playing");
  env.source.src = "https://www.rhino3d.com/static-media/video/888/888-1080p.mp4";
  fire(env.video, "loadstart");
  fire(env.video, "playing");
  global.window.dispatchEvent(new Event("pagehide"));
  const ev = flatten(env.posts);
  assert.deepStrictEqual(ev.map((e) => [e.video_id, e.event]),
    [["777", "impression"], ["777", "play"], ["888", "impression"], ["888", "play"]]);
  assert.notStrictEqual(ev[0].session, ev[2].session);
});

test("glue: loop clip, caption toggle, track errors, and opt-outs", () => {
  const mod = load();
  const env = fakeEnv({ loop: true });
  mod.attachBeacon(env.video);
  env.show(1);
  fire(env.video, "playing", { paused: false });
  fire(env.video, "playing");
  for (let t = 0; t <= 4; t += 0.25) fire(env.video, "timeupdate", { currentTime: t });
  global.window.dispatchEvent(new Event("pagehide"));
  assert.deepStrictEqual(flatten(env.posts).map((e) => e.event), ["impression", "loop_view"]);

  const e2 = fakeEnv();
  load().attachBeacon(e2.video);
  e2.show(1);
  fire(e2.video, "playing");
  e2.textTrack.mode = "disabled";
  e2.textTracks.dispatchEvent(new Event("change"));
  const trackErr = new Event("error");
  Object.defineProperty(trackErr, "target", { value: { tagName: "TRACK" } });
  e2.video.dispatchEvent(trackErr);
  global.window.dispatchEvent(new Event("pagehide"));
  const ev = flatten(e2.posts);
  assert.deepStrictEqual(ev.map((e) => e.event), ["impression", "play", "caption_change"]);
  assert.strictEqual(ev[2].caption_lang, "off");

  for (const opts of [{ dnt: true }, { host: "localhost" }, { path: "/new-source/page/" }, { host: "evil.example.com" }]) {
    const e3 = fakeEnv(opts);
    load().attachBeacon(e3.video);
    e3.show(1);
    fire(e3.video, "playing");
    global.window.dispatchEvent(new Event("pagehide"));
    assert.strictEqual(e3.posts.length, 0);
  }
});

test("glue: video elements with no S3 id send nothing and never throw", () => {
  const env = fakeEnv({ src: "https://player.example.com/x.mp4" });
  load().attachBeacon(env.video);
  assert.doesNotThrow(() => { env.show(1); fire(env.video, "playing"); });
  global.window.dispatchEvent(new Event("pagehide"));
  assert.strictEqual(env.posts.length, 0);
});

test("glue: a caption track that failed or never loaded is reported as off", () => {
  for (const rs of [3, 0]) {
    const env = fakeEnv();
    env.trackEl.readyState = rs;
    load().attachBeacon(env.video);
    env.show(1);
    global.window.dispatchEvent(new Event("pagehide"));
    assert.strictEqual(flatten(env.posts)[0].caption_lang, "off", "readyState " + rs);
  }
  const env = fakeEnv();
  env.trackEl.readyState = 1; // still loading: counts
  load().attachBeacon(env.video);
  env.show(1);
  global.window.dispatchEvent(new Event("pagehide"));
  assert.strictEqual(flatten(env.posts)[0].caption_lang, "ja");
});

test("glue: a loop clip counts only while visible and shown (image accordion)", () => {
  const mod = load();
  const env = fakeEnv({ loop: true });
  let active = false;
  const ctl = mod.attachBeacon(env.video, { shown: () => active });
  const play = (from, to) => { for (let t = from; t <= to; t += 0.25) fire(env.video, "timeupdate", { currentTime: t }); };
  fire(env.video, "playing", { paused: false }); // autoplays hidden, off screen
  play(0, 4);
  env.show(1);                                    // on screen, but another item is showing
  ctl.check();
  play(4.25, 9);
  global.window.dispatchEvent(new Event("pagehide"));
  assert.strictEqual(flatten(env.posts).length, 0);
  active = true;                                  // its item is picked
  ctl.check();
  ctl.check();
  play(9.25, 13);
  global.window.dispatchEvent(new Event("pagehide"));
  assert.deepStrictEqual(flatten(env.posts).map((e) => e.event), ["impression", "loop_view"]);

  const e2 = fakeEnv({ loop: true });             // no shown option: scrolling alone decides
  load().attachBeacon(e2.video);
  fire(e2.video, "playing", { paused: false });
  e2.show(0.6);
  for (let t = 0; t <= 4; t += 0.25) fire(e2.video, "timeupdate", { currentTime: t });
  global.window.dispatchEvent(new Event("pagehide"));
  assert.deepStrictEqual(flatten(e2.posts).map((e) => e.event), ["impression", "loop_view"]);
});

test("glue: rhinoVideoBeacon is exposed and returns null when not sending", () => {
  fakeEnv();
  load();
  assert.strictEqual(typeof global.window.rhinoVideoBeacon, "function");
  const env = fakeEnv({ host: "localhost" });
  load();
  assert.strictEqual(global.window.rhinoVideoBeacon(env.video), null);
});
