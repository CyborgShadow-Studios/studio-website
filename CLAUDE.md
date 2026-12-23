# cyborgshadow.com

Static site, no build step, GitHub Pages behind Cloudflare. `README.md` covers releasing and video embeds. The `/admin` page is a Cloudflare Worker whose code is in a private repo.

- **A merge to `main` is live to the public.** Merge only with the owner's yes, and show them changed art and copy first.
- **The repo is public:** nothing private, no unreleased game content, no saves, and no video files (YouTube, click to play).
- **Visitor copy:** follow the studio's private style guide.
- No trackers, fonts self-hosted, and nothing loads from a third party until a visitor clicks.
- Bump `?v=` in every page when a stylesheet or script changes.
- App stores link to `privacy.html` and `terms.html`: don't move them.
- `engine.js` is a copy from `CyborgShadow/shidoku`: change it there first.
- **Never add an `admin/` folder here.** Branch names, commit messages, and PR text are public too.
- Preview: `python -m http.server`, then http://localhost:8000. Preview muted, and without taking over the screen.
- Spend nothing without the owner's yes.
