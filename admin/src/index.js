// cyborgshadow.com/admin: a Cloudflare Worker that only lets allowlisted GitHub accounts in.
//
// Every request under /admin goes through this Worker first (wrangler.toml sets
// run_worker_first), so the brain page, its art and its data are never served to
// anyone without a valid signed session. Sign-in is GitHub OAuth; after GitHub
// says who you are, the numeric user id must appear in ALLOWED_GITHUB_IDS
// (comma-separated numeric GitHub user ids; ALLOWED_GITHUB_ID is also accepted).
//
// Secrets (wrangler secret put / dashboard): GITHUB_CLIENT_SECRET, DATA_TOKEN, optional SESSION_SECRET
// (without SESSION_SECRET, sessions are signed with a key derived from GITHUB_CLIENT_SECRET,
// so regenerating the OAuth client secret signs everyone out)
// Vars (wrangler.toml): GITHUB_CLIENT_ID, ALLOWED_GITHUB_IDS, DATA_REPO, ORIGIN

const SESSION_COOKIE = "cs_admin";
const STATE_COOKIE = "cs_admin_oauth";
const SESSION_DAYS = 7;
const DATA_CACHE_MS = 20_000;
const VIEW_CACHE_SECONDS = 60;
const THUMBS_CACHE_CONTROL = "private, max-age=604800, immutable";
const VIEW_NAMES = ["pulse", "pulse_studio", "registry", "review", "world", "socials", "qa"];
const VIEW_ALLOWLIST = new Set(VIEW_NAMES);
const DEVLOG_SLUG_RE = /^[a-z0-9_-]+$/;
const PRD_SLUG_RE = /^[a-z0-9_-]+$/;
const GAME_SLUG_RE = /^[a-z0-9_-]+$/;
const GAME_TOKEN_RE = /^(t\d{1,2}|tc-[a-z0-9-]+)$/;
const MARKETING_STAGE_SET = new Set(["unannounced", "teaser", "coming_soon", "launch", "post_launch"]);
const COMMAND_TYPES = new Set([
  "APPROVE",
  "REQUEST_CHANGES",
  "COMMENT",
  "MARK_REPLIED",
  "PIN_PRIORITY",
  "APPROVE_GATE",
  "QA_VOTE",
  "toggle_asset_use",
  "log_playtest",
  "resolve_prd_decision",
  "update_work_item",
  "set_game_paused",
  "set_active_focus",
  "SET_ACTIVE_FOCUS",
  "set_marketing_stage",
  "SET_MARKETING_STAGE",
  "SUBMIT_SPEC",
  "CREATE_WORK_ITEM",
  "pin_comment",
]);
const COMMANDS_LOCAL_MESSAGE =
  "Saved on device. Grant Contents: Read & Write on DATA_TOKEN to sync directly to GitHub.";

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

// Session = base64url(JSON {uid, exp, login?}) + "." + HMAC. Rotating the signing key signs everyone out.
const PRIMARY_DIRECTOR_ID = "4975019";
const NUMERIC_ID_RE = /^\d+$/;

export function getAllowedGithubIds(env) {
  const raw = String(env?.ALLOWED_GITHUB_IDS || env?.ALLOWED_GITHUB_ID || "");
  const ids = new Set();
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (NUMERIC_ID_RE.test(id)) ids.add(id);
  }
  return ids;
}

function sessionActor(session) {
  if (String(session?.uid) === PRIMARY_DIRECTOR_ID) return "brandon";
  const login = typeof session?.login === "string" ? session.login.trim() : "";
  return login ? login.toLowerCase() : `github:${session?.uid ?? "unknown"}`;
}

function sessionAuthor(session) {
  if (String(session?.uid) === PRIMARY_DIRECTOR_ID) return "Brandon (Mobile)";
  const login = typeof session?.login === "string" ? session.login.trim() : "";
  return login ? `${login} (Mobile)` : `GitHub ${session?.uid ?? "unknown"} (Mobile)`;
}

const sessionKey = (env) =>
  env.SESSION_SECRET || (env.GITHUB_CLIENT_SECRET ? `session-key:v1:${env.GITHUB_CLIENT_SECRET}` : null);

export async function makeSession(env, uid, now = Date.now(), login = null) {
  const payload = { uid, exp: now + SESSION_DAYS * 864e5 };
  if (typeof login === "string" && login.trim()) payload.login = login.trim();
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${await hmac(sessionKey(env), body)}`;
}

export async function readSession(env, request, now = Date.now()) {
  const key = sessionKey(env);
  const allowed = getAllowedGithubIds(env);
  if (!key || allowed.size === 0) return null;
  const raw = readCookie(request, SESSION_COOKIE);
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig || !safeEqual(sig, await hmac(key, body))) return null;
  try {
    const s = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    if (typeof s.exp !== "number" || s.exp < now) return null;
    if (!allowed.has(String(s.uid))) return null;
    return s;
  } catch {
    return null;
  }
}

function secure(response, { html = false, cacheControl = "private, no-store" } = {}) {
  const nullBody = response.status === 204 || response.status === 304;
  const r = new Response(nullBody ? null : response.body, response);
  const h = r.headers;
  h.set("Cache-Control", cacheControl);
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
      "media-src 'self'",
      "connect-src 'self'",
      "manifest-src 'self'",
      "worker-src 'self'",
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
  const allowed = getAllowedGithubIds(env);
  if (!user || !allowed.has(String(user.id))) {
    const r = page("Not allowed", "<p>That GitHub account can't open this area.</p>", 403);
    r.headers.append("Set-Cookie", clearState);
    return r;
  }
  return redirect("/admin/", [
    clearState,
    cookie(SESSION_COOKIE, await makeSession(env, user.id, Date.now(), user.login), SESSION_DAYS * 86400),
  ]);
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

function bytesToBase64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const clean = String(b64 || "").replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

const LOCAL_QUEUE_HINT = "Grant Contents: Read & Write on DATA_TOKEN to sync mobile feedback automatically";

async function submitFeedback(env, request, session) {
  let body;
  try {
    body = await request.json();
  } catch {
    return secure(Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 }));
  }
  if (!body || typeof body !== "object") {
    return secure(Response.json({ ok: false, error: "JSON object required" }, { status: 400 }));
  }

  const targetType = String(body.target_type || "asset").trim();
  const targetId = String(body.target_id || "").trim();
  const status = String(body.status || "").trim();
  const note = String(body.note || "").trim();
  if (!targetId || !status) {
    return secure(Response.json({ ok: false, error: "target_id and status are required" }, { status: 400 }));
  }

  const entry = {
    id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    target_type: targetType,
    target_id: targetId,
    status,
    note,
    ...(body.label ? { label: String(body.label).trim() } : {}),
    ...(body.game ? { game: String(body.game).trim() } : {}),
    ...(body.path ? { path: String(body.path).trim() } : {}),
    timestamp: new Date().toISOString(),
    author: sessionAuthor(session),
  };

  if (!env.DATA_REPO || !env.DATA_TOKEN) {
    return secure(Response.json({ ok: true, synced: "local_queue", entry, hint: LOCAL_QUEUE_HINT }));
  }

  const contentsUrl = `https://api.github.com/repos/${env.DATA_REPO}/contents/feedback_inbox.json`;
  const ghHeaders = {
    Authorization: `Bearer ${env.DATA_TOKEN}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "cyborgshadow-admin",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  try {
    const getRes = await fetch(contentsUrl, { headers: ghHeaders });
    let existingList = [];
    let sha;
    if (getRes.status === 200) {
      const fileDoc = await getRes.json();
      sha = fileDoc?.sha;
      const decoded = fileDoc?.content ? base64ToUtf8(fileDoc.content) : "[]";
      const parsed = parseJsonSafe(decoded);
      if (Array.isArray(parsed)) existingList = parsed;
      else if (parsed && Array.isArray(parsed.entries)) existingList = parsed.entries;
    } else if (getRes.status !== 404) {
      return secure(Response.json({ ok: true, synced: "local_queue", entry, hint: LOCAL_QUEUE_HINT }));
    }

    const nextList = [...existingList, entry];
    const encodedContent = bytesToBase64(enc.encode(JSON.stringify(nextList, null, 2) + "\n"));
    const putRes = await fetch(contentsUrl, {
      method: "PUT",
      headers: { ...ghHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `feedback: ${targetType} ${targetId} (${status})`,
        content: encodedContent,
        ...(sha ? { sha } : {}),
      }),
    });

    if (!putRes.ok) {
      return secure(Response.json({ ok: true, synced: "local_queue", entry, hint: LOCAL_QUEUE_HINT }));
    }

    // Best-effort bridge into unified commands/inbox/ so /admin/api/feedback is never an unread black hole
    const mappedType = ["needs_edit", "flag_violation", "rejected"].includes(status.toLowerCase())
      ? "REQUEST_CHANGES"
      : status.toLowerCase() === "approved"
        ? "APPROVE"
        : "COMMENT";
    writeInboxCommand(env, {
      command_id: entry.id,
      type: mappedType,
      target_id: targetId,
      payload: { note, target_type: targetType, ...(body.game ? { game: String(body.game).trim() } : {}) },
      created_at: entry.timestamp,
      actor: sessionActor(session),
    }).catch(() => {});

    return secure(Response.json({ ok: true, synced: "github", entry }));
  } catch {
    return secure(Response.json({ ok: true, synced: "local_queue", entry, hint: LOCAL_QUEUE_HINT }));
  }
}

function ghHeaders(env, accept = "application/vnd.github+json") {
  return {
    Authorization: `Bearer ${env.DATA_TOKEN}`,
    Accept: accept,
    "User-Agent": "cyborgshadow-admin",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function toWeakEtag(rawTag) {
  const clean = String(rawTag || "")
    .trim()
    .replace(/^W\//i, "")
    .replace(/^"+|"+$/g, "");
  return clean ? `W/"${clean}"` : null;
}

function etagMatches(ifNoneMatch, etag) {
  if (!ifNoneMatch || !etag) return false;
  const trimmed = ifNoneMatch.trim();
  if (trimmed === "*") return true;
  const norm = (t) => t.trim().replace(/^W\//i, "");
  const target = norm(etag);
  return trimmed.split(",").some((part) => norm(part) === target);
}

async function ghWithEtag(env, path) {
  const res = await fetch(`https://api.github.com/repos/${env.DATA_REPO}/contents/${path}`, {
    headers: ghHeaders(env, "application/vnd.github.raw+json"),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`);

  const rawText = await res.text();
  const headerEtag = res.headers.get("ETag");
  const parsed = parseJsonSafe(rawText);
  if (
    parsed &&
    typeof parsed === "object" &&
    !Array.isArray(parsed) &&
    parsed.encoding === "base64" &&
    typeof parsed.content === "string" &&
    typeof parsed.sha === "string"
  ) {
    return {
      text: base64ToUtf8(parsed.content),
      etag: toWeakEtag(parsed.sha),
    };
  }
  const etag = toWeakEtag(headerEtag) || toWeakEtag(await sha256Hex(rawText));
  return { text: rawText, etag };
}

function edgeCacheKey(origin, path) {
  return new Request(`${origin}${path}`, { method: "GET" });
}

async function bustEdgeCaches(origin) {
  const edgeCache = globalThis.caches?.default;
  if (!edgeCache || typeof edgeCache.delete !== "function") return;
  const paths = ["/admin/api/commands", ...VIEW_NAMES.map((name) => `/admin/api/views/${name}`)];
  await Promise.all(paths.map((p) => edgeCache.delete(edgeCacheKey(origin, p)).catch(() => false)));
}

async function serveEdgeCachedJson(request, url, cachePath, loader) {
  const edgeCache = globalThis.caches?.default || null;
  const key = edgeCache ? edgeCacheKey(url.origin, cachePath) : null;
  const ifNoneMatch = request.headers.get("If-None-Match");

  if (edgeCache && key && typeof edgeCache.match === "function") {
    try {
      const cached = await edgeCache.match(key);
      if (cached) {
        const cachedEtag = cached.headers.get("ETag");
        if (etagMatches(ifNoneMatch, cachedEtag)) {
          return secure(new Response(null, { status: 304, headers: { ETag: cachedEtag } }), {
            cacheControl: "private, no-cache",
          });
        }
        const headers = { "Content-Type": "application/json" };
        if (cachedEtag) headers.ETag = cachedEtag;
        const cachedBody = typeof cached.clone === "function" ? cached.clone().body : cached.body;
        return secure(new Response(cachedBody, { status: 200, headers }), {
          cacheControl: "private, no-cache",
        });
      }
    } catch {
      // Bypass edge cache errors gracefully
    }
  }

  const loaded = await loader();
  if (!loaded) {
    return secure(Response.json({ error: "Not found" }, { status: 404 }));
  }

  const { text, etag } = loaded;
  if (edgeCache && key && typeof edgeCache.put === "function") {
    try {
      const cacheHeaders = {
        "Content-Type": "application/json",
        "Cache-Control": `public, max-age=${VIEW_CACHE_SECONDS}`,
      };
      if (etag) cacheHeaders.ETag = etag;
      await edgeCache.put(key, new Response(text, { status: 200, headers: cacheHeaders }));
    } catch {
      // Bypass edge cache errors gracefully
    }
  }

  if (etagMatches(ifNoneMatch, etag)) {
    return secure(new Response(null, { status: 304, headers: { ETag: etag } }), {
      cacheControl: "private, no-cache",
    });
  }

  const resHeaders = { "Content-Type": "application/json" };
  if (etag) resHeaders.ETag = etag;
  return secure(new Response(text, { status: 200, headers: resHeaders }), {
    cacheControl: "private, no-cache",
  });
}

async function handleGetView(env, request, url, name) {
  if (!VIEW_ALLOWLIST.has(name)) {
    return secure(Response.json({ error: "Not found" }, { status: 404 }));
  }
  if (!env.DATA_REPO || !env.DATA_TOKEN) {
    return secure(Response.json({ error: "DATA_REPO or DATA_TOKEN is not set" }, { status: 503 }));
  }
  return serveEdgeCachedJson(request, url, `/admin/api/views/${name}`, () =>
    ghWithEtag(env, `views/${name}.json`)
  );
}

async function handleGetDevlog(env, request, url, slug) {
  if (!DEVLOG_SLUG_RE.test(slug)) {
    return secure(Response.json({ error: "Not found" }, { status: 404 }));
  }
  if (!env.DATA_REPO || !env.DATA_TOKEN) {
    return secure(Response.json({ error: "DATA_REPO or DATA_TOKEN is not set" }, { status: 503 }));
  }
  return serveEdgeCachedJson(request, url, `/admin/api/devlogs/${slug}`, () =>
    ghWithEtag(env, `views/devlogs/${slug}.json`)
  );
}

async function handleGetPrd(env, request, url, slug) {
  if (!PRD_SLUG_RE.test(slug)) {
    return secure(Response.json({ error: "Not found" }, { status: 404 }));
  }
  if (!env.DATA_REPO || !env.DATA_TOKEN) {
    return secure(Response.json({ error: "DATA_REPO or DATA_TOKEN is not set" }, { status: 503 }));
  }
  return serveEdgeCachedJson(request, url, `/admin/api/prds/${slug}`, () =>
    ghWithEtag(env, `views/prds/${slug}.json`)
  );
}

async function handleGetGameView(env, request, url, slug) {
  if (!GAME_SLUG_RE.test(slug)) {
    return secure(Response.json({ error: "Not found" }, { status: 404 }));
  }
  if (!env.DATA_REPO || !env.DATA_TOKEN) {
    return secure(Response.json({ error: "DATA_REPO or DATA_TOKEN is not set" }, { status: 503 }));
  }
  return serveEdgeCachedJson(request, url, `/admin/api/games/${slug}`, () =>
    ghWithEtag(env, `views/games/${slug}.json`)
  );
}

function currentCommandsPath(now = Date.now()) {
  const month = new Date(now).toISOString().slice(0, 7);
  return `commands/${month}.jsonl`;
}

function previousCommandsPath(now = Date.now()) {
  const d = new Date(now);
  const prev = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
  return `commands/${prev.toISOString().slice(0, 7)}.jsonl`;
}

async function ghOptional(env, path) {
  try {
    return await ghWithEtag(env, path);
  } catch {
    return null;
  }
}

async function loadOptionalInboxCommands(env) {
  try {
    const listing = await gh(env, "commands/inbox", false);
    if (!Array.isArray(listing)) return [];
    const files = listing.filter((f) => f && f.type === "file" && String(f.name || "").endsWith(".json")).slice(-60);
    const loaded = await Promise.all(
      files.map((f) => gh(env, `commands/inbox/${encodeURIComponent(f.name)}`, true).catch(() => null))
    );
    return loaded.map(parseJsonSafe).filter((obj) => obj && typeof obj === "object" && !Array.isArray(obj));
  } catch {
    return [];
  }
}

async function writeInboxCommand(env, record) {
  const safeTs = String(record.created_at || new Date().toISOString()).replace(/[^0-9T]/g, "").slice(0, 15);
  const safeId = String(record.command_id || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  const inboxPath = `commands/inbox/${safeTs}_${safeId}.json`;
  const contentsUrl = `https://api.github.com/repos/${env.DATA_REPO}/contents/${inboxPath}`;
  const encodedContent = bytesToBase64(enc.encode(JSON.stringify(record) + "\n"));
  return fetch(contentsUrl, {
    method: "PUT",
    headers: { ...ghHeaders(env), "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `command(inbox): ${record.type} ${record.target_id} (${record.command_id})`,
      content: encodedContent,
    }),
  });
}

function parseJsonlLines(text) {
  if (!text) return [];
  return String(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(parseJsonSafe)
    .filter((obj) => obj && typeof obj === "object" && !Array.isArray(obj));
}

async function handleGetCommands(env, request, url, now = Date.now()) {
  if (!env.DATA_REPO || !env.DATA_TOKEN) {
    return secure(Response.json({ commands: [] }));
  }
  const cmdPath = currentCommandsPath(now);
  const prevPath = previousCommandsPath(now);
  const includePrev = new Date(now).getUTCDate() <= 7 || url.searchParams.get("include_prev") === "1";
  return serveEdgeCachedJson(request, url, "/admin/api/commands", async () => {
    const [prevFile, currFile, inboxCmds] = await Promise.all([
      includePrev ? ghOptional(env, prevPath) : Promise.resolve(null),
      ghWithEtag(env, cmdPath),
      loadOptionalInboxCommands(env),
    ]);
    const merged = [];
    const seen = new Set();
    const pushDedup = (list) => {
      for (const c of list) {
        const cid = c && typeof c.command_id === "string" ? c.command_id : "";
        if (cid && seen.has(cid)) continue;
        if (cid) seen.add(cid);
        merged.push(c);
      }
    };
    if (prevFile?.text) pushDedup(parseJsonlLines(prevFile.text));
    if (currFile?.text) pushDedup(parseJsonlLines(currFile.text));
    if (inboxCmds.length > 0) pushDedup(inboxCmds);

    const text = JSON.stringify({ commands: merged });
    const onlyCurr = !prevFile && inboxCmds.length === 0 && currFile?.etag;
    const etag = onlyCurr ? currFile.etag : toWeakEtag(await sha256Hex(text));
    return { text, etag };
  });
}

function isCsrfRejected(env, request) {
  const secFetchSite = request.headers.get("Sec-Fetch-Site");
  if (secFetchSite && secFetchSite.toLowerCase() === "cross-site") return true;
  const origin = request.headers.get("Origin");
  if (origin !== null) {
    const expectedOrigin = String(env.ORIGIN || "").replace(/\/+$/, "");
    if (!expectedOrigin || origin !== expectedOrigin) return true;
  }
  return false;
}

async function handlePostCommand(env, request, url, session) {
  if (isCsrfRejected(env, request)) {
    return secure(Response.json({ ok: false, error: "CSRF validation failed" }, { status: 403 }));
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return secure(Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 }));
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return secure(Response.json({ ok: false, error: "JSON object required" }, { status: 400 }));
  }

  const commandId = typeof body.command_id === "string" ? body.command_id.trim() : "";
  const type = typeof body.type === "string" ? body.type.trim() : "";
  const targetId = typeof body.target_id === "string" ? body.target_id.trim() : "";
  if (!commandId) {
    return secure(Response.json({ ok: false, error: "command_id is required" }, { status: 400 }));
  }
  if (!COMMAND_TYPES.has(type)) {
    return secure(Response.json({ ok: false, error: "Invalid command type" }, { status: 400 }));
  }
  if (!targetId) {
    return secure(Response.json({ ok: false, error: "target_id is required" }, { status: 400 }));
  }
  if (type === "set_game_paused") {
    const p = body.payload;
    const rawGame = p && typeof p === "object" && typeof p.game === "string" ? p.game.trim().toLowerCase() : targetId.toLowerCase();
    if (!p || typeof p !== "object" || Array.isArray(p) || typeof p.paused !== "boolean" || !GAME_TOKEN_RE.test(rawGame)) {
      return secure(
        Response.json(
          { ok: false, error: "set_game_paused requires payload { game: t1..tN|tc-*, paused: boolean }" },
          { status: 400 }
        )
      );
    }
  }
  if (type === "set_active_focus" || type === "SET_ACTIVE_FOCUS") {
    const p = body.payload;
    const rawGame = p && typeof p === "object" && typeof p.game === "string" ? p.game.trim().toLowerCase() : targetId.toLowerCase();
    if (!GAME_TOKEN_RE.test(rawGame)) {
      return secure(
        Response.json(
          { ok: false, error: "SET_ACTIVE_FOCUS requires valid game token (t1..tN or tc-*)" },
          { status: 400 }
        )
      );
    }
  }
  if (type === "set_marketing_stage" || type === "SET_MARKETING_STAGE") {
    const p = body.payload;
    const rawGame = p && typeof p === "object" && typeof p.game === "string" ? p.game.trim().toLowerCase() : targetId.toLowerCase();
    const rawStage = p && typeof p === "object" && typeof p.stage === "string" ? p.stage.trim().toLowerCase() : "";
    const badList = (arr) => arr !== undefined && (!Array.isArray(arr) || arr.some((x) => typeof x !== "string" || !x.trim() || x.length > 80));
    if (
      !p ||
      typeof p !== "object" ||
      Array.isArray(p) ||
      !GAME_TOKEN_RE.test(rawGame) ||
      !MARKETING_STAGE_SET.has(rawStage) ||
      badList(p.unlock_spoilers) ||
      badList(p.lock_spoilers)
    ) {
      return secure(
        Response.json(
          {
            ok: false,
            error: "SET_MARKETING_STAGE requires payload { game: t1..tN|tc-*, stage: unannounced|teaser|coming_soon|launch|post_launch, optional unlock_spoilers/lock_spoilers }",
          },
          { status: 400 }
        )
      );
    }
  }
  if (type === "SUBMIT_SPEC" || type === "CREATE_WORK_ITEM") {
    const p = body.payload;
    const md = p && typeof p === "object" ? String(p.markdown || p.note || "").trim() : "";
    if (!p || typeof p !== "object" || Array.isArray(p) || !md) {
      return secure(
        Response.json(
          { ok: false, error: "SUBMIT_SPEC requires payload { markdown, optional title, game, compile_game }" },
          { status: 400 }
        )
      );
    }
  }
  if (type === "pin_comment") {
    const p = body.payload;
    const hasTSec = p && typeof p === "object" && p.t_sec !== undefined && p.t_sec !== null;
    const validTSec = !hasTSec || (typeof p.t_sec === "number" && Number.isFinite(p.t_sec) && p.t_sec >= 0);
    if (
      !p ||
      typeof p !== "object" ||
      Array.isArray(p) ||
      typeof p.x !== "number" ||
      !Number.isFinite(p.x) ||
      p.x < 0 ||
      p.x > 1 ||
      typeof p.y !== "number" ||
      !Number.isFinite(p.y) ||
      p.y < 0 ||
      p.y > 1 ||
      !validTSec ||
      typeof p.note !== "string" ||
      !p.note.trim()
    ) {
      return secure(
        Response.json(
          { ok: false, error: "pin_comment requires payload { x: 0..1, y: 0..1, note, optional t_sec >= 0 }" },
          { status: 400 }
        )
      );
    }
  }

  const record = {
    command_id: commandId,
    type,
    target_id: targetId,
    ...(body.target_version !== undefined ? { target_version: body.target_version } : {}),
    payload: body.payload !== undefined ? body.payload : {},
    created_at: new Date().toISOString(),
    actor: sessionActor(session),
  };

  const localFallback = () =>
    secure(
      Response.json({
        ok: true,
        synced: "local_only",
        needs_write_scope: true,
        command_id: commandId,
        message: COMMANDS_LOCAL_MESSAGE,
      })
    );

  if (!env.DATA_REPO || !env.DATA_TOKEN) {
    return localFallback();
  }

  // Zero-conflict fast path: write immutable per-command inbox file (1 PUT, 0 blob-sha contention)
  if (body.prefer_inbox === true) {
    const inboxRes = await writeInboxCommand(env, record);
    if (inboxRes.ok || inboxRes.status === 422) {
      await bustEdgeCaches(url.origin);
      return secure(Response.json({ ok: true, synced: "github", mode: "inbox", command_id: commandId }));
    }
    if (inboxRes.status === 403 || inboxRes.status === 401 || inboxRes.status === 404) {
      return localFallback();
    }
  }

  const cmdPath = currentCommandsPath();
  const contentsUrl = `https://api.github.com/repos/${env.DATA_REPO}/contents/${cmdPath}`;
  const headers = ghHeaders(env);

  for (let attempt = 0; attempt < 3; attempt++) {
    const getRes = await fetch(contentsUrl, { headers });
    let existingText = "";
    let sha;

    if (getRes.status === 200) {
      const fileDoc = await getRes.json();
      sha = fileDoc?.sha;
      existingText = fileDoc?.content ? base64ToUtf8(fileDoc.content) : "";
      const existingCommands = parseJsonlLines(existingText);
      if (existingCommands.some((c) => c.command_id === commandId)) {
        await bustEdgeCaches(url.origin);
        return secure(Response.json({ ok: true, synced: "github", command_id: commandId, deduplicated: true }));
      }
    } else if (getRes.status === 403 || getRes.status === 401) {
      return localFallback();
    } else if (getRes.status !== 404) {
      return secure(Response.json({ ok: false, error: `GitHub ${getRes.status} reading commands` }, { status: 502 }));
    }

    const prefix = existingText && !existingText.endsWith("\n") ? `${existingText}\n` : existingText;
    const nextText = `${prefix}${JSON.stringify(record)}\n`;
    const encodedContent = bytesToBase64(enc.encode(nextText));

    const putRes = await fetch(contentsUrl, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `command: ${type} ${targetId} (${commandId})`,
        content: encodedContent,
        ...(sha ? { sha } : {}),
      }),
    });

    if (putRes.ok) {
      await bustEdgeCaches(url.origin);
      return secure(Response.json({ ok: true, synced: "github", command_id: commandId }));
    }
    if (putRes.status === 409) {
      continue;
    }
    if (putRes.status === 403 || putRes.status === 404) {
      return localFallback();
    }
    return secure(Response.json({ ok: false, error: `GitHub ${putRes.status} writing command` }, { status: 502 }));
  }

  return secure(Response.json({ ok: false, error: "Conflict writing command after retries" }, { status: 409 }));
}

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
    ...(director ? {} : { note: "director.json has not been synced to CyborgShadow-Studios/studio-portal-data yet" }),
  });
  directorCache = { at: now, body };
  return body;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path !== "/admin" && !path.startsWith("/admin/")) return secure(new Response("Not found", { status: 404 }));
    const isFeedbackPost = path === "/admin/api/feedback" && request.method === "POST";
    const isCommandPost = path === "/admin/api/commands" && request.method === "POST";
    if (request.method !== "GET" && request.method !== "HEAD" && !isFeedbackPost && !isCommandPost) {
      return secure(new Response("Method not allowed", { status: 405 }));
    }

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

    if (isFeedbackPost) return submitFeedback(env, request, session);
    if (isCommandPost) {
      try {
        return await handlePostCommand(env, request, url, session);
      } catch (e) {
        return secure(Response.json({ ok: false, error: String(e.message || e) }, { status: 502 }));
      }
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
    if (path === "/admin/api/views" || path.startsWith("/admin/api/views/")) {
      const name = path.startsWith("/admin/api/views/") ? path.slice("/admin/api/views/".length) : "";
      try {
        return await handleGetView(env, request, url, name);
      } catch (e) {
        return secure(Response.json({ error: String(e.message || e) }, { status: 502 }));
      }
    }
    if (path === "/admin/api/devlogs" || path.startsWith("/admin/api/devlogs/")) {
      const slug = path.startsWith("/admin/api/devlogs/") ? path.slice("/admin/api/devlogs/".length) : "";
      try {
        return await handleGetDevlog(env, request, url, slug);
      } catch (e) {
        return secure(Response.json({ error: String(e.message || e) }, { status: 502 }));
      }
    }
    if (path === "/admin/api/prds" || path.startsWith("/admin/api/prds/")) {
      const slug = path.startsWith("/admin/api/prds/") ? path.slice("/admin/api/prds/".length) : "";
      try {
        return await handleGetPrd(env, request, url, slug);
      } catch (e) {
        return secure(Response.json({ error: String(e.message || e) }, { status: 502 }));
      }
    }
    if (path === "/admin/api/games" || path.startsWith("/admin/api/games/")) {
      const slug = path.startsWith("/admin/api/games/") ? path.slice("/admin/api/games/".length) : "";
      try {
        return await handleGetGameView(env, request, url, slug);
      } catch (e) {
        return secure(Response.json({ error: String(e.message || e) }, { status: 502 }));
      }
    }
    if (path === "/admin/api/commands") {
      try {
        return await handleGetCommands(env, request, url);
      } catch (e) {
        return secure(Response.json({ error: String(e.message || e) }, { status: 502 }));
      }
    }
    if (path.startsWith("/admin/api/")) {
      return secure(Response.json({ error: "Not found" }, { status: 404 }));
    }

    const assetRes = await env.ASSETS.fetch(request);
    if (path.startsWith("/admin/thumbs/") && assetRes.ok) {
      return secure(assetRes, { cacheControl: THUMBS_CACHE_CONTROL });
    }
    return secure(assetRes);
  },
};
