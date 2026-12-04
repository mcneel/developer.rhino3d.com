// Self-hosted video players (partials/s3-video.html): draws each player's
// caption cues in its own .rma-caption overlay, and on /video
// (data-video-id-from-query) plays the video named by ?video_id=.
(function () {
  var BASE = "https://www.rhino3d.com/static-media/video/";

  function useQueryId(player, video) {
    var id = new URLSearchParams(window.location.search).get("video_id");
    if (!id) return;
    video.poster = BASE + id + "/" + id + ".jpg";
    video.querySelector("source").src = BASE + id + "/" + id + "-1080p.mp4";
    // The page names an English track; the requested video's captions are
    // taken in the page's language instead.
    var track = video.querySelector("track");
    if (track) track.src = BASE + id + "/" + player.getAttribute("data-texttrack-lang") + ".vtt";
    video.load();
  }

  // Also binds tracks added later (video-showcase.js adds one when it switches
  // to a video with captions).
  function showCaptions(player, video) {
    var caption = player.querySelector(".rma-caption");
    if (!caption) return;
    if (video.textTracks[0]) bindTrack(video.textTracks[0], caption);
    video.textTracks.addEventListener("addtrack", function (e) {
      bindTrack(e.track, caption);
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

  document.querySelectorAll(".video-player").forEach(function (player) {
    var video = player.querySelector("video");
    if (!video) return;
    if (player.hasAttribute("data-video-id-from-query")) useQueryId(player, video);
    showCaptions(player, video);
  });
})();
