// {{< video-jump >}}: a click on a "Watch this part" link scrolls the target
// Vimeo player into view, seeks it to the link's time and plays it.
// Talks to the player through Vimeo's postMessage API, so no extra library is
// loaded. The target is the {{< vimeo >}} whose `name` matches the link's
// data-video-jump-video, or the first Vimeo player on the page.
(function () {
  var VIMEO_ORIGIN = "https://player.vimeo.com";

  // The player is Vimeo's iframe, or a <video> when the video was moved to S3.
  function findPlayer(name) {
    var embed = name
      ? '.vimeo-embed[data-video-name="' + name + '"] '
      : ".vimeo-embed ";
    return document.querySelector(embed + "iframe, " + embed + "video");
  }

  function send(iframe, method, value) {
    var message = { method: method };
    if (value !== undefined) message.value = value;
    iframe.contentWindow.postMessage(JSON.stringify(message), VIMEO_ORIGIN);
  }

  document.addEventListener("click", function (event) {
    var link = event.target.closest(".video-jump__link");
    if (!link) return;

    var iframe = findPlayer(link.getAttribute("data-video-jump-video"));
    var seconds = parseInt(link.getAttribute("data-video-jump-time"), 10) || 0;
    if (iframe && iframe.tagName === "VIDEO") {
      event.preventDefault();
      iframe.scrollIntoView({ behavior: "smooth", block: "center" });
      iframe.currentTime = seconds;
      iframe.muted = false;
      iframe.play().catch(function () {});
      return;
    }
    if (!iframe || !iframe.contentWindow) return; // fall back to the href

    event.preventDefault();

    iframe.scrollIntoView({ behavior: "smooth", block: "center" });
    send(iframe, "setCurrentTime", seconds);
    // The embed starts muted; the reader asked to watch, so give them sound.
    send(iframe, "setMuted", false);
    send(iframe, "setVolume", 1);
    send(iframe, "play");
  });
})();
