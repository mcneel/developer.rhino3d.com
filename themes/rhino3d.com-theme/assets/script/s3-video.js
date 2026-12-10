// Self-hosted video players (partials/s3-video.html): draws each player's
// caption cues in its own .rma-caption overlay (page language, else English), on /video
// (data-video-id-from-query) plays the video named by the URL, and sends
// anonymous viewing events (impression, play, progress, ...) to
// /e/ve for the intranet's video analytics (WWW-3945). The beacon
// sets no cookies, sends nothing when Do Not Track or Global Privacy Control
// is on, and never throws or blocks playback. Looping clips send an impression
// and one loop_view once they have played visibly for a loop or LOOP_VIEW_S;
// the dashboard shows those as Loop views, apart from plays.
// Sends only from www.rhino3d.com and developer.rhino3d.com, never from /new-source/. Beacon code is below the player
// code; the pure parts are exported for `node --test` (tests/s3-video-beacon.test.js).
(function () {
  var BASE = "https://www.rhino3d.com/static-media/video/";

  // Video pages are /video/<id>/: the proxy serves the /video/ page there with
  // the video's own title and preview tags (WWW-3969). Old /video/?video_id=
  // links move to that form; locally, with no proxy, they play in place.
  function requestedId() {
    var m = window.location.pathname.match(/\/video\/([A-Za-z0-9_-]+)\/?$/);
    if (m) return m[1];
    var query = new URLSearchParams(window.location.search);
    var id = query.get("video_id");
    if (!id || window.location.hostname === "localhost") return id;
    query.delete("video_id");
    var rest = query.toString();
    window.location.replace(window.location.pathname + encodeURIComponent(id) + "/" +
      (rest ? "?" + rest : "") + window.location.hash);
    return null;
  }

  function useQueryId(player, video) {
    var id = requestedId();
    if (!id) return;
    video.poster = BASE + id + "/" + id + ".jpg";
    video.querySelector("source").src = BASE + id + "/" + id + "-1080p.mp4";
    // The page rendered a track for the page's language, then English; the
    // requested video's caption files are named by those languages.
    // Each is replaced by a fresh clone: the originals had no src, so they
    // already failed (readyState 3) and would never load the new file.
    video.querySelectorAll("track").forEach(function (track) {
      var fresh = track.cloneNode();
      fresh.src = BASE + id + "/" + track.srclang + ".vtt";
      track.replaceWith(fresh);
    });
    video.load();
  }

  // Captions come from the first <track> whose file loads: the page's language,
  // else English (the next <track>). A video with neither shows none. Also
  // binds tracks added later (video-showcase.js adds them when it switches to
  // another video).
  function showCaptions(player, video) {
    var caption = player.querySelector(".rma-caption");
    if (!caption) return;
    function bindFrom(i) {
      var el = video.querySelectorAll("track")[i];
      if (!el || !el.track) return;
      var next = function () {
        el.track.mode = "disabled";
        bindFrom(i + 1);
      };
      bindTrack(el.track, caption);
      // The file may have failed before this script ran (readyState 3).
      if (el.readyState === 3) next();
      else el.addEventListener("error", next, { once: true });
    }
    bindFrom(0);
    video.textTracks.addEventListener("addtrack", function (e) {
      var first = video.querySelector("track");
      if (first && first.track === e.track) bindFrom(0);
    });
  }

  function bindTrack(track, caption) {
    if (track._rmaBound) return;
    track._rmaBound = true;
    track.mode = "hidden"; // cues are drawn in the overlay, not by the browser
    track.addEventListener("cuechange", function () {
      var cues = track.activeCues;
      if (cues && cues.length > 0) {
        caption.style.display = "inline-block";
        caption.innerHTML = cues[0].text;
      } else {
        caption.style.display = "none";
        caption.innerHTML = "";
      }
    });
  }

  // ---- Viewing-event beacon (WWW-3945) ------------------------------------
  // One tracker per player per video (a new video id, as video-showcase.js
  // switches to, starts a new session). Events: impression (50% visible),
  // play (first play of the session), progress (once per 5% bucket reached by
  // playing, not by seeking), pause, seek, ended, caption_change, error. A
  // looping clip sends only impression and one loop_view, once it has played
  // while visible for one full loop or LOOP_VIEW_S seconds, whichever is shorter.
  var EVENTS_PATH = "/e/ve";
  var BUCKET = 5;           // percent of the video per progress event
  var LOOP_VIEW_S = 3;      // seconds a loop plays visibly before it is a loop view
  var FLUSH_MS = 5000;      // send queued events after this long...
  var FLUSH_AT = 10;        // ...or when this many are waiting
  var BATCH_MAX = 20;       // events per request
  var SESSION_MAX = 100;    // events per session, all types
  var TYPE_MAX = { pause: 20, seek: 20, caption_change: 10, error: 3 };
  var CONTINUOUS_S = 2.5;   // a timeupdate further than this from the last one is a jump

  function randomId() {
    var out = "";
    try {
      var a = new Uint8Array(8);
      window.crypto.getRandomValues(a);
      for (var i = 0; i < a.length; i++) out += ("0" + a[i].toString(16)).slice(-2);
      return out;
    } catch (e) {
      for (var j = 0; j < 16; j++) out += Math.floor(Math.random() * 16).toString(16);
      return out;
    }
  }

  // Where to post, or "" when events should not be sent from this host (local
  // development, previews, other sites) or from this page (/new-source/ is
  // an internal preview section).
  function endpointFor(hostname, pathname) {
    if (/^\/new-source\//.test(pathname || "")) return "";
    if (hostname === "www.rhino3d.com") return EVENTS_PATH;
    if (hostname === "developer.rhino3d.com") return "https://www.rhino3d.com" + EVENTS_PATH;
    return "";
  }

  function optedOut(nav, win) {
    return !!(nav && (nav.doNotTrack === "1" || nav.msDoNotTrack === "1" || nav.globalPrivacyControl === true)) ||
      !!(win && win.doNotTrack === "1");
  }

  function progressBucket(t, d) {
    if (!(d > 0) || !isFinite(d) || !(t >= 0)) return 0;
    return Math.min(100, Math.floor((t / d) * 100 / BUCKET) * BUCKET);
  }

  function positionPct(t, d) {
    if (!(d > 0) || !isFinite(d) || !(t >= 0)) return 0;
    return Math.min(100, Math.round((t / d) * 1000) / 10);
  }

  function deviceClass(coarse, shortSide) {
    if (!coarse) return "desktop";
    return shortSide >= 600 ? "tablet" : "mobile";
  }

  function referrerHost(referrer) {
    try {
      return referrer ? new URL(referrer).hostname || "(direct)" : "(direct)";
    } catch (e) {
      return "(direct)";
    }
  }

  // The site's own codes jp and kr are the caption codes ja and ko elsewhere.
  function normLang(lang) {
    var l = String(lang || "").toLowerCase().split(/[-_]/)[0];
    return { jp: "ja", kr: "ko" }[l] || l;
  }

  function videoIdFromSrc(src) {
    var m = /\/static-media\/video\/([A-Za-z0-9_-]+)\//.exec(src || "");
    return m ? m[1] : "";
  }

  // "…/ja.vtt" -> "ja"; "chapters-ja.vtt" and other names are not captions.
  function captionLangFromSrc(src) {
    var m = /\/([a-z]{2,3})\.vtt(?:[?#]|$)/.exec(src || "");
    return m ? m[1] : "";
  }

  // The state machine behind one player's events; no DOM. emit(event, positionPct)
  // is called for each event to send. `loop` clips send impression and loop_view only;
  // for them time() takes a fifth argument, whether the player is visible.
  function createTracker(loop, emit) {
    var count = 0;
    var per = {};
    var done = {};          // once-only events already sent
    var sent = {};          // progress buckets already sent
    var played = false;
    var lastT = -1;         // media time of the previous continuous timeupdate
    var loopSeen = 0;       // seconds a loop has played while visible
    var caption = "";

    function send(event, pos) {
      if (count >= SESSION_MAX) return;
      per[event] = (per[event] || 0) + 1;
      if (TYPE_MAX[event] && per[event] > TYPE_MAX[event]) return;
      count++;
      emit(event, pos);
    }
    function once(event, pos) {
      if (done[event]) return;
      done[event] = true;
      send(event, pos);
    }
    // Adds continuous visible playing time; a wrap to the start counts the
    // remainder of the loop plus the time since. Hidden time still moves lastT.
    function loopTime(t, d, seeking, paused, visible) {
      var prev = lastT;
      lastT = t;
      if (!visible || seeking || paused || prev < 0) return;
      var finite = d > 0 && isFinite(d);
      var dt = t - prev;
      if (dt < 0 && finite) dt += d;
      if (!(dt > 0) || dt > CONTINUOUS_S) return;
      loopSeen += dt;
      if (loopSeen >= (finite ? Math.min(LOOP_VIEW_S, d) : LOOP_VIEW_S)) once("loop_view", positionPct(t, d));
    }
    function fill(from, to) {
      for (var b = from + BUCKET; b <= to; b += BUCKET) {
        if (!sent[b]) { sent[b] = true; send("progress", b); }
      }
    }
    return {
      impression: function () { once("impression", 0); },
      playing: function (pos, captionLang) {
        if (loop) return;     // a loop counts by time watched, in time()
        if (!played) caption = captionLang || "";
        played = true;
        once("play", pos);
      },
      time: function (t, d, seeking, paused, visible) {
        if (loop) { loopTime(t, d, seeking, paused, visible); return; }
        if (!played || seeking || paused) return;
        var prev = lastT;
        lastT = t;
        if (prev < 0 || t <= prev || t - prev > CONTINUOUS_S) return;
        fill(progressBucket(prev, d), progressBucket(t, d));
      },
      jumped: function () { lastT = -1; },
      pause: function (pos, ended, seeking) {
        if (loop || !played || ended || seeking) return;
        send("pause", pos);
      },
      seek: function (pos) {
        if (loop || !played) return;
        send("seek", pos);
      },
      ended: function (d) {
        if (loop || !played) return;
        if (lastT >= 0 && d - lastT <= CONTINUOUS_S) fill(progressBucket(lastT, d), 100);
        lastT = -1;
        once("ended", 100);
      },
      caption: function (lang, pos) {
        if (loop || !played || lang === caption) return;
        caption = lang;
        send("caption_change", pos);
      },
      error: function (pos) { send("error", pos); },
    };
  }

  // Queues events and posts them as text/plain JSON (no CORS preflight).
  // transport(url, body) does the network part.
  function createSink(url, transport, setTimer, clearTimer) {
    var queue = [];
    var timer = null;
    function flush() {
      if (timer !== null) { clearTimer(timer); timer = null; }
      while (queue.length) {
        try { transport(url, JSON.stringify({ v: 1, events: queue.splice(0, BATCH_MAX) })); } catch (e) { /* drop */ }
      }
    }
    return {
      add: function (ev) {
        queue.push(ev);
        if (queue.length >= FLUSH_AT) flush();
        else if (timer === null) timer = setTimer(flush, FLUSH_MS);
      },
      flush: flush,
    };
  }

  function transport(url, body) {
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(url, body)) return;
    } catch (e) { /* fall through to fetch */ }
    try {
      fetch(url, {
        method: "POST", body: body, keepalive: true, mode: "cors", credentials: "omit",
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
      }).catch(function () {});
    } catch (e) { /* drop */ }
  }

  var sink = null;
  function getSink() {
    if (sink) return sink;
    var url = endpointFor(window.location.hostname, window.location.pathname);
    if (!url || optedOut(navigator, window) || !window.JSON) return null;
    sink = createSink(url, transport, function (f, ms) { return window.setTimeout(f, ms); },
      function (t) { window.clearTimeout(t); });
    var flush = function () { sink.flush(); };
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flush();
    });
    window.addEventListener("pagehide", flush);
    return sink;
  }

  // Sends one <video>'s viewing events. opts.shown, when given, says whether the
  // video is showing apart from scrolling (an image accordion stacks its items'
  // videos and fades all but one out); call the returned check() when that
  // changes. A looping clip's loop_view counts only time it plays while visible,
  // so a clip playing hidden behind another is not counted.
  function attachBeacon(video, opts) {
    var out = getSink();
    if (!out) return null;
    var shown = (opts && opts.shown) || function () { return true; };
    var mq = window.matchMedia ? window.matchMedia("(pointer: coarse)") : null;
    var device = deviceClass(!!(mq && mq.matches),
      Math.min(window.screen ? window.screen.width : 1024, window.screen ? window.screen.height : 1024) || window.innerWidth);
    var page = window.location.pathname.slice(0, 200);
    var ref = referrerHost(document.referrer);
    var siteLang = normLang(document.documentElement.lang);
    var id = "";
    var session = "";
    var tracker = null;
    var inView = false;
    var visible = false;
    var seekTimer = null;

    function pct() { return positionPct(video.currentTime, video.duration); }

    // The caption language in use: the first text track that isn't disabled.
    function captionNow() {
      var els = video.querySelectorAll("track");
      for (var i = 0; i < video.textTracks.length; i++) {
        var tt = video.textTracks[i];
        // A track whose file failed (readyState 3) or never loaded (0) shows
        // nothing, so it is not the caption language in use.
        var rs = els[i] && els[i].readyState;
        if (tt.mode !== "disabled" && rs !== 3 && rs !== 0) {
          return captionLangFromSrc(els[i] && els[i].src) || normLang(tt.language) || "off";
        }
      }
      return "off";
    }

    function refresh() {
      var el = video.querySelector("source");
      var vid = videoIdFromSrc((el && el.src) || video.currentSrc || video.src);
      if (vid === id && tracker) return;
      id = vid;
      session = randomId();
      tracker = id ? createTracker(!!video.loop, function (event, pos) {
        try {
          out.add({ video_id: id, event: event, session: session, position_pct: pos, page: page,
            referrer_host: ref, site_lang: siteLang, caption_lang: captionNow(), device: device });
        } catch (e) { /* drop */ }
      }) : null;
      if (tracker && visible) tracker.impression();
    }

    // Every handler is wrapped so a bug here can never reach playback.
    function on(target, name, fn, capture) {
      target.addEventListener(name, function (e) {
        try { if (tracker || name === "loadstart") fn(e); } catch (err) { /* ignore */ }
      }, !!capture);
    }

    refresh();
    on(video, "loadstart", refresh);
    on(video, "playing", function () { tracker.playing(pct(), captionNow()); });
    on(video, "timeupdate", function () { tracker.time(video.currentTime, video.duration, video.seeking, video.paused, visible); });
    on(video, "pause", function () { tracker.pause(pct(), video.ended, video.seeking); });
    on(video, "seeked", function () {
      tracker.jumped();
      window.clearTimeout(seekTimer); // one event for a burst of scrubbing
      seekTimer = window.setTimeout(function () { try { if (tracker) tracker.seek(pct()); } catch (e) {} }, 400);
    });
    on(video, "ended", function () { tracker.ended(video.duration); });
    on(video, "error", function (e) {
      // <source> errors don't bubble, so this listens in the capture phase;
      // <track> (caption file) errors are not video errors.
      var tag = e.target && e.target.tagName;
      if (tag === "VIDEO" || tag === "SOURCE") tracker.error(pct());
    }, true);
    on(video.textTracks, "change", function () { tracker.caption(captionNow(), pct()); });

    // Visible: at least half on screen and shown.
    function check() {
      try {
        visible = inView && !!shown();
        if (visible && tracker) tracker.impression();
      } catch (e) { /* ignore */ }
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        try {
          entries.forEach(function (en) { inView = en.isIntersecting && en.intersectionRatio >= 0.5; });
        } catch (e) { /* ignore */ }
        check();
      }, { threshold: [0, 0.5] }).observe(video);
    } else {
      inView = true;
      check();
    }
    return { check: check };
  }

  if (typeof document !== "undefined") {
    document.querySelectorAll(".video-player").forEach(function (player) {
      var video = player.querySelector("video");
      if (!video) return;
      if (player.hasAttribute("data-video-id-from-query")) useQueryId(player, video);
      showCaptions(player, video);
      try { attachBeacon(video); } catch (e) { /* analytics must never break the player */ }
    });
    // For players this file doesn't build, such as {{< image-accordion >}}'s
    // looping videos: rhinoVideoBeacon(video, { shown }) -> { check } or null.
    window.rhinoVideoBeacon = function (video, opts) {
      try { return attachBeacon(video, opts); } catch (e) { return null; }
    };
  }

  if (typeof module === "object" && module.exports) {
    module.exports = {
      endpointFor: endpointFor, optedOut: optedOut, progressBucket: progressBucket,
      positionPct: positionPct, deviceClass: deviceClass, referrerHost: referrerHost,
      normLang: normLang, videoIdFromSrc: videoIdFromSrc, captionLangFromSrc: captionLangFromSrc,
      createTracker: createTracker, createSink: createSink, SESSION_MAX: SESSION_MAX,
      attachBeacon: attachBeacon,
    };
  }
})();
