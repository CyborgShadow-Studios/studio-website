// Click-to-play YouTube embeds, shared by every page.
// Markup: <button class="yt" type="button" data-yt="VIDEO_ID" data-title="..." aria-label="Play ... (loads from YouTube)"><img src="poster.jpg" alt=""><span class="yt-play" aria-hidden="true"></span></button>
// Nothing loads from YouTube until the visitor clicks. The page's CSP needs frame-src https://www.youtube-nocookie.com.
(function () {
  "use strict";
  document.querySelectorAll("button.yt[data-yt]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var f = document.createElement("iframe");
      f.className = "yt-frame";
      f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(btn.getAttribute("data-yt")) + "?autoplay=1&rel=0&playsinline=1";
      f.title = btn.getAttribute("data-title") || "Video";
      f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      f.allowFullscreen = true;
      f.referrerPolicy = "strict-origin-when-cross-origin";
      btn.replaceWith(f);
      f.focus();
    }, { once: true });
  });
})();
