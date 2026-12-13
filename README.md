# cyborgshadow.com

Brandon's (CyborgShadow's) little home on the web: the games, a live mini Shidoku puzzle, an about section, and the privacy policy and terms the app stores link to.

Plain static files, no build step, no trackers, fonts self-hosted (SIL OFL, see `fonts/`). Hosted on GitHub Pages with the custom domain in `CNAME`.

- `engine.js` is a verbatim copy of the puzzle engine from [CyborgShadow/shidoku](https://github.com/CyborgShadow/shidoku) (`/*ENGINE*/` to `/*END*/`), and `shibas.js` copies its shiba artwork.
- Preview locally: `python3 -m http.server` and open http://localhost:8000.
- `admin/` is the private **Agent brain** at `/admin`: a Cloudflare Worker that only lets CyborgShadow's GitHub account in. Setup and details in [`admin/README.md`](admin/README.md).

## Releasing changes
CSS and JS links carry a `?v=` version. Bump it in every page whenever you change
style.css, legal.css or a script, so browsers and Cloudflare fetch the new file
instead of a cached one.

## YouTube videos
Videos are hosted on YouTube (channel CyborgShadow Studios), never in this repo:
Cloudflare's terms don't allow serving video files through its free CDN.
Embeds are click-to-play, so nothing loads from YouTube until a visitor presses play:

```html
<link rel="stylesheet" href="/yt.css?v=20261213a">
<button class="yt" type="button" data-yt="VIDEO_ID" data-title="Game trailer" aria-label="Play the trailer (loads from YouTube)">
  <img src="poster.jpg" alt="" width="1920" height="1080"><span class="yt-play" aria-hidden="true"></span>
</button>
<script src="/yt.js?v=20261213a"></script>
```

The page's `<meta>` CSP needs `frame-src https://www.youtube-nocookie.com`. The Cloudflare
"Security headers" rule already allows it site-wide.
