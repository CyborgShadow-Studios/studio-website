# cyborgshadow.com

Static site, no build step, GitHub Pages behind Cloudflare. `README.md` covers releasing and video embeds. The `/admin` page is a Cloudflare Worker whose code is in a private repo.

- **A merge to `main` is live to the public.** Merge only with Brandon's yes, and show him changed art and copy first.
- **The repo is public:** nothing private, no unreleased game content, no saves, and no video files (YouTube, click to play).
- **Visitor copy:** American spelling, Oxford comma, no AI tool named on game pages, "Artifacts" for the collectibles, and no hint of a game's endgame.
- No trackers, fonts self-hosted, and nothing loads from a third party until a visitor clicks.
- Bump `?v=` in every page when a stylesheet or script changes.
- App stores link to `privacy.html` and `terms.html`: don't move them.
- `engine.js` is a copy from `CyborgShadow/shidoku`: change it there first.
- **Never add an `admin/` folder here.** Branch names, commit messages, and PR text are public too.
- Preview: `python -m http.server`, then http://localhost:8000. On Brandon's PC, preview muted and without taking over his windows.
- Spend nothing without his yes.
