# /admin: the CyborgShadow Brain, for CyborgShadow only

`cyborgshadow.com/admin` is a small Cloudflare Worker that sits in front of everything under `/admin`. GitHub Pages still serves the rest of the site.

- **Who gets in:** anyone can press "Sign in with GitHub", but the Worker only issues a session when GitHub reports a numeric user id listed in `ALLOWED_GITHUB_IDS` in `wrangler.toml` (comma-separated; `ALLOWED_GITHUB_ID` is also accepted). Numeric ids are checked instead of login names because logins can be renamed. Commands and feedback are attributed to the signed-in user.
- **Server-side:** `run_worker_first` means the page, its script, its art and its data all go through the session check. Without a valid session you only get the sign-in screen (and its two pictures). `/admin/api/state` answers 401.
- **Session:** an HMAC-signed cookie (`cs_admin`, HttpOnly, Secure, SameSite=Lax, path `/admin`) that lasts 7 days. Rotating `SESSION_SECRET` (or, if unset, the OAuth client secret) signs out every browser. The OAuth `state` is checked against a short-lived cookie, so sign-in links can't be forged. The GitHub token is used once to read who you are and is not stored.
- **Data:** the brain's live data does **not** live in this public repo. The Worker reads it from the private repo `CyborgShadow-Studios/studio-portal-data`: `state.json` plus one `projects/<project>.json` per project, cached for 20 seconds. The page polls every 30 seconds.

The page (`public/admin/`) is the retro brain dashboard: Switt's art from `twitch_brandon_final_Files` only. Because this repo is public, the page's code and art are readable on GitHub. Only the data is private.

## One-time setup

1. **Private data repo.** Create `CyborgShadow-Studios/studio-portal-data` (private). Add `projects/` with one JSON per project (format below). `state.json` at the root is optional.
2. **GitHub OAuth app.** https://github.com/settings/applications/new
   - Homepage URL: `https://cyborgshadow.com`
   - Authorization callback URL: `https://cyborgshadow.com/admin/callback`
   - Put the **Client ID** into `GITHUB_CLIENT_ID` in `wrangler.toml` (it's not secret). Generate a **client secret** for step 4.
3. **Read-only token for the data.** https://github.com/settings/personal-access-tokens/new: fine-grained, *Only select repositories* → `brain-data`, *Repository permissions* → **Contents: Read-only**. Nothing else.
4. **Cloudflare Worker.** Dashboard → Workers & Pages → Create → *Import a repository* → `CyborgShadow-Studios/studio-website`.
   - Root directory: `admin`; build command: empty; deploy command: `npx wrangler deploy`.
   - After the first deploy: Worker → Settings → Variables and Secrets, add these **Secrets**:
     - `GITHUB_CLIENT_SECRET`: from step 2
     - `SESSION_SECRET` (optional): any long random string. Without it, sessions are signed with a key derived from `GITHUB_CLIENT_SECRET`.
     - `DATA_TOKEN`: the token from step 3
   - The route `cyborgshadow.com/admin*` comes from `wrangler.toml`. The domain must stay proxied (orange cloud), which it already is.
   - The zone's "Security headers" response-header Transform Rule must skip `/admin` (its filter is `not starts_with(http.request.uri.path, "/admin")`). Otherwise it overwrites the Worker's CSP with the homepage's stricter one and the dashboard renders unstyled. The Worker sets its own security headers.
5. Open https://cyborgshadow.com/admin and sign in.

## Data format

Each `projects/<project>.json` (and `state.json`) is:

```json
{
  "project": "shidoku",
  "generatedAt": "2026-12-11T05:00:00Z",
  "agents": [{ "id": "thread id", "title": "...", "state": "working|blocked|review|done|idle|failed",
               "summary": "one line", "steps": [{ "t": "step", "done": true }],
               "startedAt": "ISO", "lastAt": "ISO" }],
  "events": [{ "at": "ISO", "agent": "thread id", "kind": "start|step|ask|done|error", "text": "short line" }]
}
```

A project file replaces any `state.json` rows for the same project name.

## Develop

```sh
cd admin
npm install
npm test                       # auth + data tests, GitHub mocked
printf 'SESSION_SECRET=dev-%s\nGITHUB_CLIENT_SECRET=x\nDATA_TOKEN=x\n' "$RANDOM$RANDOM" > .dev.vars
npx wrangler dev --var ORIGIN:http://localhost:8787
```
