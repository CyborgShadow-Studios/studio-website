// cyborgshadow.com/admin: a Cloudflare Worker that only lets one GitHub account in.
//
// Every request under /admin goes through this Worker first (wrangler.toml sets
// run_worker_first), so the brain page, its art and its data are never served to
// anyone without a valid signed session. Sign-in is GitHub OAuth; after GitHub
// says who you are, the numeric user id must equal ALLOWED_GITHUB_ID.
//
// Secrets (wrangler secret put / dashboard): GITHUB_CLIENT_SECRET, DATA_TOKEN, optional SESSION_SECRET
// (without SESSION_SECRET, sessions are signed with a key derived from GITHUB_CLIENT_SECRET,
// so regenerating the OAuth client secret signs everyone out)
// Vars (wrangler.toml): GITHUB_CLIENT_ID, ALLOWED_GITHUB_ID, DATA_REPO, ORIGIN

const SESSION_COOKIE = "cs_admin";
const STATE_COOKIE = "cs_admin_oauth";
const SESSION_DAYS = 7;
const DATA_CACHE_MS = 20_000;

const enc = new TextEncoder();
const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

const cookie = (name, value, maxAge) =>
  `${name}=${value}; Path=/admin; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

// Session = base64url(JSON {uid, exp}) + "." + HMAC. Rotating the signing key signs everyone out.
const sessionKey = (env) =>
  env.SESSION_SECRET || (env.GITHUB_CLIENT_SECRET ? `session-key:v1:${env.GITHUB_CLIENT_SECRET}` : null);

export async function makeSession(env, uid, now = Date.now()) {
  const body = b64url(enc.encode(JSON.stringify({ uid, exp: now + SESSION_DAYS * 864e5 })));
  return `${body}.${await hmac(sessionKey(env), body)}`;
}

export async function readSession(env, request, now = Date.now()) {
  const key = sessionKey(env);
  if (!key || !env.ALLOWED_GITHUB_ID) return null;
  const raw = readCookie(request, SESSION_COOKIE);
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig || !safeEqual(sig, await hmac(key, body))) return null;
  try {
    const s = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    if (typeof s.exp !== "number" || s.exp < now) return null;
    if (String(s.uid) !== String(env.ALLOWED_GITHUB_ID)) return null;
    return s;
  } catch {
    return null;
  }
}

function secure(response, { html = false } = {}) {
  const r = new Response(response.body, response);
  const h = r.headers;
  h.set("Cache-Control", "private, no-store");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Referrer-Policy", "no-referrer");
  h.set("X-Robots-Tag", "noindex, nofollow");
  h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  h.set(
    "Content-Security-Policy",
    [
      "default-src 'none'",
      "script-src 'self'",
      // the dashboard renders bar widths and state colours as style attributes
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src https://fonts.gstatic.com",
      "img-src 'self' data:",
      "connect-src 'self'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; ")
  );
  if (html) h.set("Content-Type", "text/html; charset=utf-8");
  return r;
}

function page(title, body, status = 200, headers = {}) {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${title}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Orbitron:wght@700;900&family=Yellowtail&family=VT323&display=swap">
<style>
html,body{margin:0;min-height:100vh}
body{display:grid;place-items:center;color:#eafefe;font:18px/1.5 VT323,monospace;background:#1a0f22 url(/admin/img/stars.jpg) center/cover}
.box{max-width:460px;margin:24px;padding:28px 30px;text-align:center;background:rgba(22,12,42,.9);border:2px solid #02b1f7;box-shadow:0 0 0 4px #191563,0 0 32px #f5188a66}
img{display:block;width:100%;aspect-ratio:3/1;object-fit:cover;margin:0 0 16px;border:1px solid #632c8a}
p{color:#a99cc4;margin:0 0 18px}
a.btn{display:inline-block;padding:10px 18px;font:700 14px Orbitron,sans-serif;letter-spacing:.08em;color:#eafefe;text-decoration:none;background:linear-gradient(#632c8a,#2e3192);border:2px solid #02b1f7}
a.btn:hover,a.btn:focus-visible{border-color:#f5188a;outline:none;box-shadow:0 0 14px #f5188a}
</style></head><body><div class="box"><img src="/admin/img/banner.jpg" alt="CYBORG Shadow">${body}</div></body></html>`;
  const res = secure(new Response(html, { status, headers }), { html: true });
  return res;
}

const loginPage = (note = "This area is just for CyborgShadow.") =>
  page("Admin sign-in", `<p>${note}</p><a class="btn" href="/admin/login">Sign in with GitHub</a>`, 401);

function redirect(location, cookies = []) {
  const headers = new Headers({ Location: location });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return secure(new Response(null, { status: 302, headers }));
}

async function startLogin(env) {
  const missing = ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"].filter((k) => !env[k] || String(env[k]).startsWith("REPLACE_"));
  if (missing.length) return loginPage(`Setup isn't finished: the Worker secret ${missing.join(" and ")} is missing in Cloudflare.`);
  const state = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  url.searchParams.set("redirect_uri", `${env.ORIGIN}/admin/callback`);
  url.searchParams.set("state", state);
  url.searchParams.set("allow_signup", "false");
  // no scope: we only need the public identity (numeric id) of whoever signs in
  return redirect(url.toString(), [cookie(STATE_COOKIE, state, 600)]);
}

async function finishLogin(env, request, url) {
  const clearState = cookie(STATE_COOKIE, "", 0);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || !safeEqual(state, readCookie(request, STATE_COOKIE) || "")) {
    return loginPage("That sign-in link expired. Try again.");
  }
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "cyborgshadow-admin" },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: `${env.ORIGIN}/admin/callback`,
    }),
  });
  const tokenJson = tokenRes.ok ? await tokenRes.json().catch(() => ({})) : {};
  const token = tokenJson.access_token;
  if (!token) {
    // GitHub's error codes (e.g. incorrect_client_credentials, bad_verification_code) carry no secrets
    const why = String(tokenJson.error || `HTTP ${tokenRes.status}`).replace(/[^a-z0-9_ ]/gi, "");
    return loginPage(`GitHub didn't confirm the sign-in (${why}). Try again.`);
  }

  const userRes = await fetch("https://api.github.com/user", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "cyborgshadow-admin" },
  });
  const user = userRes.ok ? await userRes.json() : null;
  if (!user || String(user.id) !== String(env.ALLOWED_GITHUB_ID)) {
    const r = page("Not allowed", "<p>That GitHub account can't open this area.</p>", 403);
    r.headers.append("Set-Cookie", clearState);
    return r;
  }
  return redirect("/admin/", [clearState, cookie(SESSION_COOKIE, await makeSession(env, user.id), SESSION_DAYS * 86400)]);
}

// ---- brain data: state.json, projects/*.json, and director.json from a private GitHub repo ----
let dataCache = { at: 0, body: null };
let directorCache = { at: 0, body: null };

export function resetDataCache() {
  dataCache = { at: 0, body: null };
  directorCache = { at: 0, body: null };
}

async function gh(env, path, raw) {
  const res = await fetch(`https://api.github.com/repos/${env.DATA_REPO}/contents/${path}`, {
    headers: {
      Authorization: `Bearer ${env.DATA_TOKEN}`,
      Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
      "User-Agent": "cyborgshadow-admin",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`);
  return raw ? res.text() : res.json();
}

const parseJsonSafe = (t) => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};

export async function loadBrain(env, now = Date.now()) {
  if (dataCache.body && now - dataCache.at < DATA_CACHE_MS) return dataCache.body;
  if (!env.DATA_REPO || !env.DATA_TOKEN) return JSON.stringify({ base: null, projects: [], note: "DATA_REPO or DATA_TOKEN is not set" });
  const [baseText, listing] = await Promise.all([gh(env, "state.json", true), gh(env, "projects", false)]);
  const files = Array.isArray(listing) ? listing.filter((f) => f.type === "file" && f.name.endsWith(".json")).slice(0, 50) : [];
  const projects = (await Promise.all(files.map((f) => gh(env, `projects/${encodeURIComponent(f.name)}`, true))))
    .map(parseJsonSafe)
    .filter((d) => d && Array.isArray(d.agents));
  const body = JSON.stringify({ base: baseText ? parseJsonSafe(baseText) : null, projects });
  dataCache = { at: now, body };
  return body;
}

export async function loadDirector(env, now = Date.now()) {
  if (directorCache.body && now - directorCache.at < DATA_CACHE_MS) return directorCache.body;
  if (!env.DATA_REPO || !env.DATA_TOKEN) {
    return JSON.stringify({
      director: null,
      directorSynced: false,
      base: null,
      projects: [],
      note: "DATA_REPO or DATA_TOKEN is not set",
    });
  }
  const [brainBody, directorText] = await Promise.all([loadBrain(env, now), gh(env, "director.json", true)]);
  const brain = parseJsonSafe(brainBody) || { base: null, projects: [] };
  const parsedDirector = directorText ? parseJsonSafe(directorText) : null;
  const director = parsedDirector && typeof parsedDirector === "object" && !Array.isArray(parsedDirector) ? parsedDirector : null;
  const body = JSON.stringify({
    director,
    directorSynced: Boolean(director),
    base: brain.base ?? null,
    projects: Array.isArray(brain.projects) ? brain.projects : [],
    ...(director ? {} : { note: "director.json has not been synced to CyborgShadow/brain-data yet" }),
  });
  directorCache = { at: now, body };
  return body;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path !== "/admin" && !path.startsWith("/admin/")) return secure(new Response("Not found", { status: 404 }));
    if (request.method !== "GET" && request.method !== "HEAD") return secure(new Response("Method not allowed", { status: 405 }));

    if (path === "/admin/login") return startLogin(env);
    if (path === "/admin/callback") return finishLogin(env, request, url);
    if (path === "/admin/logout") return redirect("/admin/", [cookie(SESSION_COOKIE, "", 0)]);
    // the sign-in page's two pictures are the only assets anyone can load
    if (path === "/admin/img/stars.jpg" || path === "/admin/img/banner.jpg") return secure(await env.ASSETS.fetch(request));

    const session = await readSession(env, request);
    if (!session) {
      if (path.startsWith("/admin/api/")) return secure(Response.json({ error: "sign in" }, { status: 401 }));
      return loginPage();
    }

    if (path === "/admin") return redirect("/admin/");
    if (path === "/admin/api/state") {
      try {
        return secure(new Response(await loadBrain(env), { headers: { "Content-Type": "application/json" } }));
      } catch (e) {
        return secure(Response.json({ error: String(e.message || e) }, { status: 502 }));
      }
    }
    if (path === "/admin/api/director") {
      try {
        return secure(new Response(await loadDirector(env), { headers: { "Content-Type": "application/json" } }));
      } catch (e) {
        return secure(Response.json({ error: String(e.message || e) }, { status: 502 }));
      }
    }
    return secure(await env.ASSETS.fetch(request));
  },
};
