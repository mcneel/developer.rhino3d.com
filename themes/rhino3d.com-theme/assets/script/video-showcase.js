// {{< video-showcase >}}: picking a card plays that video in the showcase's
// player and puts ?v=<video ID> in the address; opening the page with ?v=
// starts on that video. S3 videos reuse the shared s3-video player (its
// captions are drawn by s3-video.js); videos still on Vimeo get Vimeo's player.
(function () {
  function vimeoFrame(id, lang) {
    var f = document.createElement("iframe");
    f.title = "video";
    f.src = "https://player.vimeo.com/video/" + encodeURIComponent(id) +
      "?autoplay=1&texttrack=" + encodeURIComponent(lang) + "&title=0&byline=0&portrait=0";
    f.setAttribute("frameborder", "0");
    f.allow = "autoplay; fullscreen";
    f.allowFullscreen = true;
    return f;
  }

  document.querySelectorAll(".video-showcase").forEach(function (show) {
    var s3Box = show.querySelector(".video-showcase-s3");
    var vimeoBox = show.querySelector(".video-showcase-vimeo");
    var title = show.querySelector(".video-showcase-title");
    var stage = show.querySelector(".video-showcase-stage");
    var items = Array.prototype.slice.call(show.querySelectorAll(".video-showcase-item"));
    var lang = show.getAttribute("data-vimeo-texttrack") || "en";

    function playS3(item, start) {
      vimeoBox.hidden = true;
      vimeoBox.innerHTML = "";
      s3Box.hidden = false;
      var video = s3Box.querySelector("video");
      video.pause();
      video.poster = item.getAttribute("data-poster");
      video.querySelector("source").src = item.getAttribute("data-src");
      // Captions: the page language's file, then English (the second track;
      // s3-video.js moves on to it when the first file doesn't exist).
      video.querySelectorAll("track").forEach(function (t) { t.remove(); });
      ["data-track", "data-track-fallback"].forEach(function (attr, i) {
        var src = item.getAttribute(attr);
        if (!src) return;
        var track = document.createElement("track");
        track.kind = "metadata";
        track.srclang = /([a-z]+)\.vtt$/.exec(src)[1];
        track.default = i === 0;
        track.src = src;
        video.appendChild(track);
      });
      var caption = s3Box.querySelector(".rma-caption");
      if (caption) {
        caption.style.display = "none";
        caption.innerHTML = "";
      }
      video.load();
      if (start) video.play().catch(function () {});
    }

    function playVimeo(item) {
      if (s3Box) {
        s3Box.querySelector("video").pause();
        s3Box.hidden = true;
      }
      vimeoBox.innerHTML = "";
      vimeoBox.appendChild(vimeoFrame(item.getAttribute("data-vimeo"), lang));
      vimeoBox.hidden = false;
    }

    function play(item, start) {
      if (item.hasAttribute("data-src") && s3Box) playS3(item, start);
      else playVimeo(item);
      title.textContent = item.getAttribute("data-title");
      items.forEach(function (i) {
        i.classList.toggle("video-showcase-current", i === item);
      });
    }

    items.forEach(function (item) {
      item.addEventListener("click", function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // let new-tab clicks through
        e.preventDefault();
        play(item, true);
        var url = new URL(window.location.href);
        url.searchParams.set("v", item.getAttribute("data-id"));
        history.replaceState(null, "", url);
        stage.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    var wanted = new URLSearchParams(window.location.search).get("v");
    var start = items.filter(function (i) { return i.getAttribute("data-id") === wanted; })[0];
    if (start) play(start, false);
    else if (items[0]) items[0].classList.add("video-showcase-current");
  });
})();
