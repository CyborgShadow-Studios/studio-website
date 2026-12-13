// Tobin's Cave page: play gameplay clips only while they are on screen, load the trailer on click, and open screenshots in a viewer.
(function () {
  "use strict";
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var clips = document.querySelectorAll("video[data-clip]");
  if (!still && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting) {
          if (v.preload === "none") { v.preload = "auto"; }
          var p = v.play();
          if (p && p.catch) { p.catch(function () {}); }
        } else {
          v.pause();
        }
      });
    }, { threshold: 0.35 });
    clips.forEach(function (v) { io.observe(v); });
  } else {
    clips.forEach(function (v) { v.controls = true; });
  }

  // Trailer: show a local poster, and only load YouTube (privacy-enhanced mode) after a click.
  var yt = document.querySelector("button.yt[data-yt]");
  if (yt) {
    yt.addEventListener("click", function () {
      var f = document.createElement("iframe");
      f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(yt.getAttribute("data-yt")) + "?autoplay=1&rel=0&playsinline=1";
      f.title = "Tobin's Cave trailer";
      f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      f.allowFullscreen = true;
      f.referrerPolicy = "strict-origin-when-cross-origin";
      yt.replaceWith(f);
      f.focus();
    }, { once: true });
  }

  var lb = document.getElementById("lb");
  if (!lb || typeof lb.showModal !== "function") { return; }
  var img = document.getElementById("lbImg");
  var cap = document.getElementById("lbCap");
  document.querySelectorAll("a[data-lb]").forEach(function (a) {
    a.addEventListener("click", function (ev) {
      ev.preventDefault();
      var thumb = a.querySelector("img");
      var fig = a.closest("figure");
      var fc = fig ? fig.querySelector("figcaption") : null;
      img.src = a.getAttribute("href");
      img.alt = thumb ? thumb.alt : "";
      cap.textContent = fc ? fc.textContent : "";
      lb.showModal();
    });
  });
  document.getElementById("lbClose").addEventListener("click", function () { lb.close(); });
  lb.addEventListener("click", function (ev) { if (ev.target === lb) { lb.close(); } });
})();
