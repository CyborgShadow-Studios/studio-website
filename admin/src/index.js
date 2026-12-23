// cyborgshadow.com/admin: Cloudflare Worker powering the Director Portal Control Plane.
//
// Architecture (D1 + Queues + R2, with transparent GitHub fallback when D1 is unbound):
//   - Auth: GitHub OAuth allowlisted by numeric user ID (ALLOWED_GITHUB_IDS) + signed HttpOnly cookie.
//   - Database (env.DB / Cloudflare D1): ACID tables for commands, dispatch_jobs, work_items,
//     portal_views, portal_kv, and media_objects. Portal CTAs mutate D1 in <30 ms.
//   - Queue (env.JOBS_QUEUE / Cloudflare Queues): Real-time async job & command delivery with retries/DLQ,
//     paired with leased D1 job consumption (/admin/api/daemon/* authenticated via Bearer DAEMON_TOKEN).
//   - Object Storage (env.MEDIA_BUCKET / Cloudflare R2): Private OAuth-gated WebP & MP4 review media
//     under /admin/thumbs/* with HTTP Range (206 Partial Content) video scrubbing support.

const SESSION_COOKIE = "cs_admin";
const STATE_COOKIE = "cs_admin_oauth";
const SESSION_DAYS = 7;
const DATA_CACHE_MS = 20_000;
const VIEW_CACHE_SECONDS = 60;
const THUMBS_CACHE_CONTROL = "private, max-age=604800, immutable";
const VIEW_NAMES = ["pulse", "pulse_studio", "registry", "review", "world", "canon", "socials", "qa", "entity_index"];
const VIEW_ALLOWLIST = new Set(VIEW_NAMES);
const DEVLOG_SLUG_RE = /^[a-z0-9_-]+$/;
const PRD_SLUG_RE = /^[a-z0-9_-]+$/;
const GAME_SLUG_RE = /^[a-z0-9_-]+$/;
const GAME_TOKEN_RE = /^(t\d{1,2}|tc-[a-z0-9-]+)$/;
const R2_MEDIA_KEY_RE = /^thumbs\/[a-zA-Z0-9._/-]+$/;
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
  "DEFER",
  "ANSWER_CANON",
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
  return secure(new Response(html, { status, headers }), { html: true });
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

// Per-isolate short cache for legacy /admin/api/state and /admin/api/director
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

async function sha256Hex(text) {
  const bytes = typeof text === "string" ? enc.encode(text) : new Uint8Array(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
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

/* ---- Cloudflare D1 + Queues + R2 Helpers ---- */

async function d1LoadView(env, viewKey) {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare("SELECT body_json, etag FROM portal_views WHERE view_key = ?1")
      .bind(viewKey)
      .first();
    if (!row || typeof row.body_json !== "string") return null;
    const etag = toWeakEtag(row.etag) || toWeakEtag((await sha256Hex(row.body_json)).slice(0, 16));
    return { text: row.body_json, etag };
  } catch {
    return null;
  }
}

async function d1SaveViewDoc(db, viewKey, docObj, nowIso) {
  const text = JSON.stringify(docObj);
  const etag = toWeakEtag((await sha256Hex(text)).slice(0, 16));
  await db
    .prepare(
      `INSERT INTO portal_views (view_key, body_json, etag, updated_at)
       VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(view_key) DO UPDATE SET
         body_json = excluded.body_json,
         etag = excluded.etag,
         updated_at = excluded.updated_at`
    )
    .bind(viewKey, text, etag, nowIso)
    .run();
}

async function enqueueQueueMessage(env, msgPayload) {
  if (env.JOBS_QUEUE && typeof env.JOBS_QUEUE.send === "function") {
    try {
      await env.JOBS_QUEUE.send(msgPayload);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function applyCommandToD1Views(db, record) {
  if (!db) return;
  const nowIso = record.created_at || new Date().toISOString();
  const type = String(record.type || "");
  const tid = String(record.target_id || "").trim();
  const payload = record.payload && typeof record.payload === "object" ? record.payload : {};
  const note = typeof payload.note === "string" ? payload.note.trim() : "";

  const loadParsed = async (vk) => {
    const row = await db.prepare("SELECT body_json FROM portal_views WHERE view_key = ?1").bind(vk).first();
    return row?.body_json ? parseJsonSafe(row.body_json) : null;
  };

  try {
    if (type === "APPROVE" || type === "APPROVE_GATE" || type === "REQUEST_CHANGES" || type === "COMMENT") {
      const isComment = type === "COMMENT";
      const isApprove = type === "APPROVE" || type === "APPROVE_GATE";
      const reviewDoc = await loadParsed("review");
      let pendingDelta = 0;
      if (reviewDoc && Array.isArray(reviewDoc.items)) {
        let changed = false;
        for (const it of reviewDoc.items) {
          if (!it || typeof it !== "object") continue;
          const match =
            it.id === tid ||
            it.target_id === tid ||
            it.asset_id === tid ||
            it.slug === tid;
          if (!match) continue;
          if (!isComment) {
            const wasPending = it.status === "needs_review";
            it.status = isApprove ? "approved" : "needs_changes";
            if (wasPending) pendingDelta -= 1;
          }
          if (note) it.note = note;
          changed = true;
        }
        if (changed) {
          if (!isComment && reviewDoc.summary && typeof reviewDoc.summary === "object") {
            reviewDoc.summary.needs_review = reviewDoc.items.filter((x) => x && x.status === "needs_review").length;
            reviewDoc.summary.approved = reviewDoc.items.filter((x) => x && x.status === "approved").length;
            reviewDoc.summary.needs_changes = reviewDoc.items.filter(
              (x) => x && (x.status === "needs_changes" || x.status === "in_rework")
            ).length;
          }
          reviewDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, "review", reviewDoc, nowIso);
        }
      }

      if (!isComment) {
        const socialsDoc = await loadParsed("socials");
        if (socialsDoc) {
          let sChanged = false;
          if (Array.isArray(socialsDoc.calendar)) {
            for (const p of socialsDoc.calendar) {
              if (p && String(p.id || "").toLowerCase() === tid.toLowerCase()) {
                if (!String(p.status || "").toLowerCase().includes("live")) {
                  p.status = isApprove ? "Approved · Scheduled" : "Changes Requested";
                  sChanged = true;
                }
              }
            }
          }
          if (Array.isArray(socialsDoc.devblogs)) {
            for (const d of socialsDoc.devblogs) {
              if (d && (d.review_id === tid || d.id === tid || d.slug === tid)) {
                d.status = isApprove ? "approved" : "needs_edit";
                sChanged = true;
              }
            }
          }
          if (sChanged) {
            socialsDoc.generated_at = nowIso;
            await d1SaveViewDoc(db, "socials", socialsDoc, nowIso);
          }
        }
      }

      if (pendingDelta !== 0) {
        for (const pKey of ["pulse", "pulse_studio"]) {
          const pDoc = await loadParsed(pKey);
          if (pDoc && pDoc.counts && typeof pDoc.counts === "object") {
            pDoc.counts.review_pending = Math.max(0, Number(pDoc.counts.review_pending || 0) + pendingDelta);
            pDoc.generated_at = nowIso;
            await d1SaveViewDoc(db, pKey, pDoc, nowIso);
          }
        }
      }
    } else if (type === "pin_comment") {
      const reviewDoc = await loadParsed("review");
      if (reviewDoc && Array.isArray(reviewDoc.items)) {
        let changed = false;
        for (const it of reviewDoc.items) {
          if (!it || typeof it !== "object") continue;
          if (it.id === tid || it.target_id === tid || it.asset_id === tid) {
            it.pins = Array.isArray(it.pins) ? it.pins : [];
            it.pins.push({
              pin_id: record.command_id,
              x: payload.x,
              y: payload.y,
              ...(payload.t_sec !== undefined ? { t_sec: payload.t_sec } : {}),
              ...(payload.attachment_hash ? { attachment_hash: payload.attachment_hash } : {}),
              note,
              actor: record.actor || "brandon",
              created_at: nowIso,
            });
            changed = true;
          }
        }
        if (changed) {
          reviewDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, "review", reviewDoc, nowIso);
        }
      }
    } else if (type === "set_active_focus" || type === "SET_ACTIVE_FOCUS") {
      const rawGame = String(payload.game || tid).toLowerCase();
      const mapKeyToId = { t1: "tc-2d", t2: "tc-3d", t3: "tc-sc", t4: "tc-g4", t5: "tc-g5", t6: "tc-g6" };
      const gid = mapKeyToId[rawGame] || rawGame;
      for (const pKey of ["pulse", "pulse_studio", "registry"]) {
        const pDoc = await loadParsed(pKey);
        if (pDoc && typeof pDoc === "object") {
          pDoc.active_focus = gid;
          pDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, pKey, pDoc, nowIso);
        }
      }
    } else if (type === "set_marketing_stage" || type === "SET_MARKETING_STAGE") {
      const rawGame = String(payload.game || tid).toLowerCase();
      const stage = String(payload.stage || "").toLowerCase();
      const mapKeyToId = { t1: "tc-2d", t2: "tc-3d", t3: "tc-sc", t4: "tc-g4", t5: "tc-g5", t6: "tc-g6" };
      const gid = mapKeyToId[rawGame] || rawGame;
      const regDoc = await loadParsed("registry");
      if (regDoc && Array.isArray(regDoc.games) && stage) {
        let changed = false;
        for (const g of regDoc.games) {
          if (g && (g.id === gid || g.key === rawGame)) {
            g.marketing_stage = stage;
            changed = true;
          }
        }
        if (changed) {
          regDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, "registry", regDoc, nowIso);
        }
      }
    } else if (type === "MARK_REPLIED") {
      const socialsDoc = await loadParsed("socials");
      if (socialsDoc && Array.isArray(socialsDoc.unreplied_first)) {
        let changed = false;
        for (const c of socialsDoc.unreplied_first) {
          if (c && String(c.id || "") === tid) {
            c.replied = true;
            c.reply_status = "replied";
            changed = true;
          }
        }
        if (changed) {
          const left = socialsDoc.unreplied_first.filter((c) => c && !c.replied).length;
          socialsDoc.unreplied_count = left;
          socialsDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, "socials", socialsDoc, nowIso);
          for (const pKey of ["pulse", "pulse_studio"]) {
            const pDoc = await loadParsed(pKey);
            if (!pDoc) continue;
            if (pDoc.counts) pDoc.counts.unreplied_comments = left;
            if (left === 0 && pDoc.studio && Array.isArray(pDoc.studio.needs_you)) {
              pDoc.studio.needs_you = pDoc.studio.needs_you.filter((r) => r && r.id !== "T1-SOC-UNREPLIED");
            }
            if (left === 0 && pDoc.games?.t1 && Array.isArray(pDoc.games.t1.needs_you)) {
              pDoc.games.t1.needs_you = pDoc.games.t1.needs_you.filter((r) => r && r.id !== "T1-SOC-UNREPLIED");
            }
            pDoc.generated_at = nowIso;
            await d1SaveViewDoc(db, pKey, pDoc, nowIso);
          }
        }
      }
    } else if (type === "PIN_PRIORITY") {
      const pinObj = {
        title: String(payload.title || ""),
        game: String(payload.game || "Studio-Wide"),
        character_id: String(payload.character_id || ""),
        note,
        pinned_at: nowIso,
        command_id: record.command_id,
      };
      for (const pKey of ["pulse", "pulse_studio"]) {
        const pDoc = await loadParsed(pKey);
        if (pDoc) {
          pDoc.pinned_priority = pinObj;
          pDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, pKey, pDoc, nowIso);
        }
      }
    } else if (type === "QA_VOTE") {
      const vote = String(payload.vote || "valid").toLowerCase();
      const qaDoc = await loadParsed("qa");
      if (qaDoc && Array.isArray(qaDoc.groups)) {
        let totFlagged = 0;
        let totValid = 0;
        let totUnrev = 0;
        let changed = false;
        for (const g of qaDoc.groups) {
          for (const it of g.items || []) {
            if (it && String(it.id) === tid) {
              it.status = vote;
              if (note) it.note = note;
              it.updated_at = nowIso;
              changed = true;
            }
            if (it?.status === "needs_edit" || it?.status === "rejected") totFlagged += 1;
            else if (it?.status === "valid") totValid += 1;
            else totUnrev += 1;
          }
        }
        if (changed) {
          if (qaDoc.summary) {
            qaDoc.summary.open_flagged = totFlagged;
            qaDoc.summary.valid = totValid;
            qaDoc.summary.unreviewed = totUnrev;
          }
          qaDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, "qa", qaDoc, nowIso);
        }
      }
    } else if (type === "resolve_prd_decision") {
      const chosen = String(payload.chosen || payload.choice || payload.option_id || "");
      const reviewDoc = await loadParsed("review");
      if (reviewDoc && Array.isArray(reviewDoc.prd_decisions) && chosen) {
        let changed = false;
        for (const d of reviewDoc.prd_decisions) {
          if (d && String(d.id) === tid) {
            d.status = "resolved";
            d.chosen = chosen;
            d.resolved_at = nowIso;
            changed = true;
          }
        }
        if (changed) {
          if (reviewDoc.summary) {
            reviewDoc.summary.open_decisions = reviewDoc.prd_decisions.filter((d) => d && d.status === "open").length;
          }
          reviewDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, "review", reviewDoc, nowIso);
        }
      }
    } else if (type === "toggle_asset_use") {
      const slot = String(payload.slot || "");
      const worldDoc = await loadParsed("world");
      if (worldDoc && Array.isArray(worldDoc.asset_usage_items) && slot) {
        let changed = false;
        for (const a of worldDoc.asset_usage_items) {
          if (a && String(a.id) === tid) {
            a.uses = a.uses && typeof a.uses === "object" ? a.uses : {};
            const nextVal = typeof payload.value === "boolean" ? payload.value : !a.uses[slot];
            if (nextVal) a.uses[slot] = true;
            else delete a.uses[slot];
            changed = true;
          }
        }
        if (changed) {
          worldDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, "world", worldDoc, nowIso);
        }
      }
    } else if (type === "update_work_item") {
      const nextSt = String(payload.status || "").trim().toLowerCase();
      if (nextSt) {
        await db
          .prepare("UPDATE work_items SET status = ?1, updated_at = ?2 WHERE id = ?3")
          .bind(nextSt, nowIso, tid)
          .run();
      }
      const qaDoc = await loadParsed("qa");
      if (qaDoc?.prd_work_items && Array.isArray(qaDoc.prd_work_items.items)) {
        let changed = false;
        for (const w of qaDoc.prd_work_items.items) {
          if (w && String(w.id) === tid) {
            if (nextSt) w.status = nextSt;
            if (payload.owner) w.owner = String(payload.owner);
            if (payload.note !== undefined) w.note = String(payload.note);
            changed = true;
          }
        }
        if (changed) {
          qaDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, "qa", qaDoc, nowIso);
        }
      }
    } else if (type === "set_game_paused") {
      const paused = Boolean(payload.paused);
      const rawGame = String(payload.game || tid).toLowerCase();
      const mapKeyToId = { t1: "tc-2d", t2: "tc-3d", t3: "tc-sc", t4: "tc-g4", t5: "tc-g5", t6: "tc-g6" };
      const gid = mapKeyToId[rawGame] || rawGame;
      for (const pKey of ["pulse", "pulse_studio", "registry"]) {
        const pDoc = await loadParsed(pKey);
        if (pDoc && Array.isArray(pDoc.paused_games)) {
          const set = new Set(pDoc.paused_games);
          if (paused) set.add(gid);
          else set.delete(gid);
          pDoc.paused_games = [...set].sort();
          pDoc.generated_at = nowIso;
          await d1SaveViewDoc(db, pKey, pDoc, nowIso);
        }
      }
    }
  } catch {
    // Non-fatal view projection update; daemon sync reconciles full DAG projections
  }
}

async function d1InsertCommandAndJob(env, record) {
  const nowIso = record.created_at || new Date().toISOString();
  const jobId = `cmd-${record.command_id}`;
  const jobPayload = JSON.stringify(record);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT OR IGNORE INTO commands
         (command_id, type, target_id, target_version, payload_json, actor, created_at, status)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'queued')`
    ).bind(
      record.command_id,
      record.type,
      record.target_id,
      record.target_version || "v1",
      JSON.stringify(record.payload ?? {}),
      record.actor || "brandon",
      nowIso
    ),
    env.DB.prepare(
      `INSERT OR IGNORE INTO dispatch_jobs
         (job_id, kind, dedupe_key, game, specialist, priority, payload_json, status, created_at, updated_at)
       VALUES (?1, 'ingest_command', ?2, '', 'producer', 'P0', ?3, 'queued', ?4, ?4)`
    ).bind(jobId, `cmd:${record.command_id}`, jobPayload, nowIso),
    env.DB.prepare(
      `INSERT INTO portal_kv (k, v_json, updated_at)
       VALUES ('last_command_at', ?1, ?2)
       ON CONFLICT(k) DO UPDATE SET v_json = excluded.v_json, updated_at = excluded.updated_at`
    ).bind(JSON.stringify({ command_id: record.command_id, type: record.type, at: nowIso }), nowIso),
  ]);
  await enqueueQueueMessage(env, {
    kind: "ingest_command",
    job_id: jobId,
    command_id: record.command_id,
    type: record.type,
    target_id: record.target_id,
    created_at: nowIso,
  });
  await applyCommandToD1Views(env.DB, record);
}

/* ---- Feedback & Command Endpoints ---- */

async function submitFeedback(env, request, url, session) {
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

  if (env.DB) {
    const mappedType = ["needs_edit", "flag_violation", "rejected"].includes(status.toLowerCase())
      ? "REQUEST_CHANGES"
      : ["approved", "locked_canon"].includes(status.toLowerCase())
        ? "APPROVE"
        : "COMMENT";
    await d1InsertCommandAndJob(env, {
      command_id: entry.id,
      type: mappedType,
      target_id: targetId,
      target_version: "v1",
      payload: { note, target_type: targetType, ...(body.game ? { game: String(body.game).trim() } : {}) },
      created_at: entry.timestamp,
      actor: sessionActor(session),
    });
    await bustEdgeCaches(url.origin);
    return secure(Response.json({ ok: true, synced: "d1", entry }));
  }

  if (!env.DATA_REPO || !env.DATA_TOKEN) {
    return secure(Response.json({ ok: true, synced: "local_queue", entry, hint: LOCAL_QUEUE_HINT }));
  }

  const contentsUrl = `https://api.github.com/repos/${env.DATA_REPO}/contents/feedback_inbox.json`;
  const headers = ghHeaders(env);

  try {
    const getRes = await fetch(contentsUrl, { headers });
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
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `feedback: ${targetType} ${targetId} (${status})`,
        content: encodedContent,
        ...(sha ? { sha } : {}),
      }),
    });

    if (!putRes.ok) {
      return secure(Response.json({ ok: true, synced: "local_queue", entry, hint: LOCAL_QUEUE_HINT }));
    }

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

async function bustEdgeCaches(origin, extraPaths = []) {
  const edgeCache = globalThis.caches?.default;
  if (!edgeCache || typeof edgeCache.delete !== "function") return;
  const paths = [
    "/admin/api/commands",
    ...VIEW_NAMES.map((name) => `/admin/api/views/${name}`),
    ...["t1", "t2", "t3", "t4", "t5", "t6"].map((g) => `/admin/api/games/${g}`),
    ...extraPaths,
  ];
  await Promise.all(paths.map((p) => edgeCache.delete(edgeCacheKey(origin, p)).catch(() => false)));
}

async function serveEdgeCachedJson(request, url, cachePath, loader, { skipEdgeCache = false } = {}) {
  const edgeCache = skipEdgeCache ? null : globalThis.caches?.default || null;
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

async function loadViewFromD1OrGithub(env, d1Key, ghPath) {
  if (env.DB) {
    const d1Hit = await d1LoadView(env, d1Key);
    if (d1Hit) return d1Hit;
  }
  if (env.DATA_REPO && env.DATA_TOKEN) {
    return ghWithEtag(env, ghPath);
  }
  return null;
}

async function handleGetView(env, request, url, name) {
  if (!VIEW_ALLOWLIST.has(name)) {
    return secure(Response.json({ error: "Not found" }, { status: 404 }));
  }
  if (!env.DB && (!env.DATA_REPO || !env.DATA_TOKEN)) {
    return secure(Response.json({ error: "DB or DATA_REPO/DATA_TOKEN is not set" }, { status: 503 }));
  }
  return serveEdgeCachedJson(
    request,
    url,
    `/admin/api/views/${name}`,
    () => loadViewFromD1OrGithub(env, name, `views/${name}.json`),
    { skipEdgeCache: Boolean(env.DB) }
  );
}

async function handleGetDevlog(env, request, url, slug) {
  if (!DEVLOG_SLUG_RE.test(slug)) {
    return secure(Response.json({ error: "Not found" }, { status: 404 }));
  }
  if (!env.DB && (!env.DATA_REPO || !env.DATA_TOKEN)) {
    return secure(Response.json({ error: "DB or DATA_REPO/DATA_TOKEN is not set" }, { status: 503 }));
  }
  return serveEdgeCachedJson(
    request,
    url,
    `/admin/api/devlogs/${slug}`,
    () => loadViewFromD1OrGithub(env, `devlogs/${slug}`, `views/devlogs/${slug}.json`),
    { skipEdgeCache: Boolean(env.DB) }
  );
}

async function handleGetPrd(env, request, url, slug) {
  if (!PRD_SLUG_RE.test(slug)) {
    return secure(Response.json({ error: "Not found" }, { status: 404 }));
  }
  if (!env.DB && (!env.DATA_REPO || !env.DATA_TOKEN)) {
    return secure(Response.json({ error: "DB or DATA_REPO/DATA_TOKEN is not set" }, { status: 503 }));
  }
  return serveEdgeCachedJson(
    request,
    url,
    `/admin/api/prds/${slug}`,
    () => loadViewFromD1OrGithub(env, `prds/${slug}`, `views/prds/${slug}.json`),
    { skipEdgeCache: Boolean(env.DB) }
  );
}

async function handleGetGameView(env, request, url, slug) {
  if (!GAME_SLUG_RE.test(slug)) {
    return secure(Response.json({ error: "Not found" }, { status: 404 }));
  }
  if (!env.DB && (!env.DATA_REPO || !env.DATA_TOKEN)) {
    return secure(Response.json({ error: "DB or DATA_REPO/DATA_TOKEN is not set" }, { status: 503 }));
  }
  return serveEdgeCachedJson(
    request,
    url,
    `/admin/api/games/${slug}`,
    () => loadViewFromD1OrGithub(env, `games/${slug}`, `views/games/${slug}.json`),
    { skipEdgeCache: Boolean(env.DB) }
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
  if (env.DB) {
    try {
      const res = await env.DB.prepare(
        `SELECT seq, command_id, type, target_id, target_version, payload_json, actor, created_at, status
         FROM commands
         ORDER BY seq ASC`
      ).all();
      const rows = Array.isArray(res?.results) ? res.results : [];
      if (rows.length > 0 || !env.DATA_REPO || !env.DATA_TOKEN) {
        const commands = rows.map((r) => ({
          command_id: r.command_id,
          type: r.type,
          target_id: r.target_id,
          target_version: r.target_version || "v1",
          payload: parseJsonSafe(r.payload_json) || {},
          actor: r.actor || "brandon",
          created_at: r.created_at,
          queue_status: r.status,
        }));
        const maxSeq = rows.length ? rows[rows.length - 1].seq : 0;
        const text = JSON.stringify({ commands, source: "d1", cursor_seq: maxSeq });
        const etag = toWeakEtag(`d1-cmds-${rows.length}-${maxSeq}`);
        if (etagMatches(request.headers.get("If-None-Match"), etag)) {
          return secure(new Response(null, { status: 304, headers: { ETag: etag } }), {
            cacheControl: "private, no-cache",
          });
        }
        return secure(
          new Response(text, { status: 200, headers: { "Content-Type": "application/json", ETag: etag } }),
          { cacheControl: "private, no-cache" }
        );
      }
    } catch {
      // Fall through to GitHub if D1 migration hasn't run yet
    }
  }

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
  if (type === "ANSWER_CANON") {
    // Canon changes only on Brandon's word, so the second account that can open the portal can read these but not answer them.
    if (String(session?.uid) !== PRIMARY_DIRECTOR_ID) {
      return secure(Response.json({ ok: false, error: "Only Brandon can answer canon questions" }, { status: 403 }));
    }
    const p = body.payload;
    if (!p || typeof p !== "object" || Array.isArray(p) || !["yes", "no"].includes(p.choice) || (p.note !== undefined && (typeof p.note !== "string" || p.note.length > 4000))) {
      return secure(Response.json({ ok: false, error: "ANSWER_CANON requires payload { choice: yes|no, optional note }" }, { status: 400 }));
    }
  }
  if (type === "DEFER") {
    const p = body.payload;
    const rawUntil = p && typeof p === "object" && !Array.isArray(p) && typeof p.until === "string" ? p.until : "";
    let validUntil = /^\d{4}-\d{2}-\d{2}$/.test(rawUntil);
    if (validUntil) {
      const [y, m, d] = rawUntil.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      validUntil = dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
    }
    if (!validUntil) {
      return secure(
        Response.json(
          { ok: false, error: "DEFER requires payload { until: YYYY-MM-DD }" },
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

  // Primary ACID path: Cloudflare D1 + Cloudflare Queues (<30 ms)
  if (env.DB) {
    await d1InsertCommandAndJob(env, record);
    await bustEdgeCaches(url.origin);
    return secure(
      Response.json({
        ok: true,
        synced: "d1",
        mode: env.JOBS_QUEUE ? "d1_queue" : "d1",
        command_id: commandId,
      })
    );
  }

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

/* ---- R2 Authenticated Media Streaming (/admin/thumbs/*) ---- */

function guessMediaContentType(r2Key) {
  const low = r2Key.toLowerCase();
  if (low.endsWith(".webp")) return "image/webp";
  if (low.endsWith(".mp4")) return "video/mp4";
  if (low.endsWith(".png")) return "image/png";
  if (low.endsWith(".jpg") || low.endsWith(".jpeg")) return "image/jpeg";
  if (low.endsWith(".webm")) return "video/webm";
  return "application/octet-stream";
}

function parseByteRangeHeader(rangeHeader, totalSize) {
  if (!rangeHeader || !rangeHeader.startsWith("bytes=") || totalSize <= 0) return null;
  const spec = rangeHeader.slice("bytes=".length).split(",")[0].trim();
  const [startStr, endStr] = spec.split("-");
  let start;
  let end;
  if (startStr === "") {
    const suffixLen = Number(endStr);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) return null;
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = Number(startStr);
    end = endStr === "" ? totalSize - 1 : Number(endStr);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
    return { unsatisfiable: true };
  }
  end = Math.min(totalSize - 1, end);
  return { offset: start, length: end - start + 1, end };
}

async function handleGetR2Media(env, request, path) {
  const r2Key = path.slice("/admin/".length);
  if (!env.MEDIA_BUCKET || !R2_MEDIA_KEY_RE.test(r2Key) || r2Key.includes("..")) {
    return null;
  }
  const rangeHeader = request.headers.get("Range");
  if (!rangeHeader && request.method === "HEAD") {
    const headObj = typeof env.MEDIA_BUCKET.head === "function" ? await env.MEDIA_BUCKET.head(r2Key) : null;
    if (!headObj) return null;
    return secure(
      new Response(null, {
        status: 200,
        headers: {
          "Content-Type": headObj.httpMetadata?.contentType || guessMediaContentType(r2Key),
          "Content-Length": String(headObj.size),
          "Accept-Ranges": "bytes",
          ...(headObj.httpEtag ? { ETag: headObj.httpEtag } : {}),
        },
      }),
      { cacheControl: THUMBS_CACHE_CONTROL }
    );
  }

  if (rangeHeader) {
    const headObj = typeof env.MEDIA_BUCKET.head === "function" ? await env.MEDIA_BUCKET.head(r2Key) : null;
    if (!headObj) return null;
    const parsed = parseByteRangeHeader(rangeHeader, headObj.size);
    if (parsed?.unsatisfiable) {
      return secure(
        new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${headObj.size}` },
        })
      );
    }
    if (parsed) {
      const obj = await env.MEDIA_BUCKET.get(r2Key, { range: { offset: parsed.offset, length: parsed.length } });
      if (!obj) return null;
      return secure(
        new Response(obj.body, {
          status: 206,
          headers: {
            "Content-Type": obj.httpMetadata?.contentType || guessMediaContentType(r2Key),
            "Content-Length": String(parsed.length),
            "Content-Range": `bytes ${parsed.offset}-${parsed.end}/${headObj.size}`,
            "Accept-Ranges": "bytes",
            ...(obj.httpEtag ? { ETag: obj.httpEtag } : {}),
          },
        }),
        { cacheControl: THUMBS_CACHE_CONTROL }
      );
    }
  }

  const obj = await env.MEDIA_BUCKET.get(r2Key);
  if (!obj) return null;
  const ifNoneMatch = request.headers.get("If-None-Match");
  if (obj.httpEtag && etagMatches(ifNoneMatch, obj.httpEtag)) {
    return secure(new Response(null, { status: 304, headers: { ETag: obj.httpEtag } }), {
      cacheControl: THUMBS_CACHE_CONTROL,
    });
  }
  return secure(
    new Response(obj.body, {
      status: 200,
      headers: {
        "Content-Type": obj.httpMetadata?.contentType || guessMediaContentType(r2Key),
        "Content-Length": String(obj.size),
        "Accept-Ranges": "bytes",
        ...(obj.httpEtag ? { ETag: obj.httpEtag } : {}),
      },
    }),
    { cacheControl: THUMBS_CACHE_CONTROL }
  );
}

/* ---- Daemon Control Plane API (/admin/api/daemon/*, Bearer DAEMON_TOKEN) ---- */

function isDaemonAuthorized(env, request) {
  const expected = typeof env.DAEMON_TOKEN === "string" ? env.DAEMON_TOKEN.trim() : "";
  if (!expected || expected.length < 16) return false;
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const provided = auth.slice("Bearer ".length).trim();
  return safeEqual(provided, expected);
}

async function handleDaemonApi(env, request, url) {
  if (!isDaemonAuthorized(env, request)) {
    return secure(Response.json({ ok: false, error: "Unauthorized daemon token" }, { status: 401 }));
  }
  if (!env.DB) {
    return secure(Response.json({ ok: false, error: "Cloudflare D1 binding (DB) is not configured" }, { status: 503 }));
  }

  const subpath = url.pathname.slice("/admin/api/daemon".length);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (subpath === "/health" && request.method === "GET") {
    const [cmdCounts, jobCounts, viewCnt, wiCnt, mediaCnt, hbRow] = await Promise.all([
      env.DB.prepare("SELECT status, COUNT(*) AS cnt FROM commands GROUP BY status").all(),
      env.DB.prepare("SELECT status, COUNT(*) AS cnt FROM dispatch_jobs GROUP BY status").all(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM portal_views").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM work_items").first(),
      env.DB.prepare("SELECT COUNT(*) AS cnt FROM media_objects").first(),
      env.DB.prepare("SELECT v_json, updated_at FROM portal_kv WHERE k = 'daemon_heartbeat'").first(),
    ]);
    const foldCounts = (rows) => {
      const out = { queued: 0, leased: 0, acked: 0, dead_letter: 0 };
      for (const r of rows?.results || []) {
        out[r.status] = Number(r.cnt || 0);
      }
      return out;
    };
    return secure(
      Response.json({
        ok: true,
        d1: true,
        queue: Boolean(env.JOBS_QUEUE),
        r2: Boolean(env.MEDIA_BUCKET),
        commands: foldCounts(cmdCounts),
        jobs: foldCounts(jobCounts),
        views_count: Number(viewCnt?.cnt || 0),
        work_items_count: Number(wiCnt?.cnt || 0),
        media_count: Number(mediaCnt?.cnt || 0),
        heartbeat: hbRow?.v_json ? parseJsonSafe(hbRow.v_json) : null,
        server_time: nowIso,
      })
    );
  }

  if (subpath === "/lease" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) || {};
    const workerId = String(body.worker_id || "studio-pc").slice(0, 64);
    const limit = Math.max(1, Math.min(100, Number(body.limit || 25)));
    const ttlMs = Math.max(15_000, Math.min(3_600_000, Number(body.lease_ttl_ms || 120_000)));
    const includeJobs = body.include_jobs !== false;
    const leaseExpires = nowMs + ttlMs;

    // Retire expired leases that exhausted max_attempts into dead_letter
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE commands
         SET status = 'dead_letter', last_error = COALESCE(last_error, 'Lease expired after max_attempts')
         WHERE status = 'leased' AND lease_expires_at <= ?1 AND attempts >= max_attempts`
      ).bind(nowMs),
      env.DB.prepare(
        `UPDATE dispatch_jobs
         SET status = 'dead_letter', updated_at = ?2, last_error = COALESCE(last_error, 'Lease expired after max_attempts')
         WHERE status = 'leased' AND lease_expires_at <= ?1 AND attempts >= max_attempts`
      ).bind(nowMs, nowIso),
    ]);

    const candCmds = await env.DB.prepare(
      `SELECT seq, command_id, type, target_id, target_version, payload_json, actor, created_at, attempts, max_attempts
       FROM commands
       WHERE status = 'queued' OR (status = 'leased' AND lease_expires_at <= ?1)
       ORDER BY seq ASC
       LIMIT ?2`
    )
      .bind(nowMs, limit)
      .all();
    const cmdRows = candCmds?.results || [];
    if (cmdRows.length > 0) {
      await env.DB.batch(
        cmdRows.map((r) =>
          env.DB.prepare(
            `UPDATE commands
             SET status = 'leased', lease_owner = ?1, lease_expires_at = ?2, attempts = attempts + 1
             WHERE command_id = ?3`
          ).bind(workerId, leaseExpires, r.command_id)
        )
      );
    }

    let jobRows = [];
    if (includeJobs) {
      const candJobs = await env.DB.prepare(
        `SELECT seq, job_id, kind, dedupe_key, game, specialist, priority, payload_json, attempts, max_attempts, created_at
         FROM dispatch_jobs
         WHERE (status = 'queued' OR (status = 'leased' AND lease_expires_at <= ?1))
           AND kind != 'ingest_command'
         ORDER BY seq ASC
         LIMIT ?2`
      )
        .bind(nowMs, limit)
        .all();
      jobRows = candJobs?.results || [];
      if (jobRows.length > 0) {
        await env.DB.batch(
          jobRows.map((j) =>
            env.DB.prepare(
              `UPDATE dispatch_jobs
               SET status = 'leased', lease_owner = ?1, lease_expires_at = ?2, heartbeat_at = ?3, updated_at = ?3, attempts = attempts + 1
               WHERE job_id = ?4`
            ).bind(workerId, leaseExpires, nowIso, j.job_id)
          )
        );
      }
    }

    return secure(
      Response.json({
        ok: true,
        lease_owner: workerId,
        lease_expires_at: leaseExpires,
        commands: cmdRows.map((r) => ({
          seq: r.seq,
          command_id: r.command_id,
          type: r.type,
          target_id: r.target_id,
          target_version: r.target_version || "v1",
          payload: parseJsonSafe(r.payload_json) || {},
          actor: r.actor || "brandon",
          created_at: r.created_at,
          attempts: Number(r.attempts || 0) + 1,
        })),
        jobs: jobRows.map((j) => ({
          seq: j.seq,
          job_id: j.job_id,
          kind: j.kind,
          dedupe_key: j.dedupe_key || "",
          game: j.game || "",
          specialist: j.specialist || "",
          priority: j.priority || "P1",
          payload: parseJsonSafe(j.payload_json) || {},
          attempts: Number(j.attempts || 0) + 1,
          created_at: j.created_at,
        })),
      })
    );
  }

  if (subpath === "/heartbeat" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) || {};
    const workerId = String(body.worker_id || "studio-pc").slice(0, 64);
    const ttlMs = Math.max(15_000, Math.min(3_600_000, Number(body.lease_ttl_ms || 180_000)));
    const leaseExpires = nowMs + ttlMs;
    const stmts = [
      env.DB.prepare(
        `INSERT INTO portal_kv (k, v_json, updated_at)
         VALUES ('daemon_heartbeat', ?1, ?2)
         ON CONFLICT(k) DO UPDATE SET v_json = excluded.v_json, updated_at = excluded.updated_at`
      ).bind(JSON.stringify({ worker_id: workerId, at: nowIso, ...(body.daemon_status || {}) }), nowIso),
    ];
    for (const cid of Array.isArray(body.command_ids) ? body.command_ids : []) {
      stmts.push(
        env.DB.prepare(
          "UPDATE commands SET lease_expires_at = ?1 WHERE command_id = ?2 AND status = 'leased'"
        ).bind(leaseExpires, String(cid))
      );
    }
    for (const jid of Array.isArray(body.job_ids) ? body.job_ids : []) {
      stmts.push(
        env.DB.prepare(
          "UPDATE dispatch_jobs SET lease_expires_at = ?1, heartbeat_at = ?2, updated_at = ?2 WHERE job_id = ?3 AND status = 'leased'"
        ).bind(leaseExpires, nowIso, String(jid))
      );
    }
    await env.DB.batch(stmts);
    return secure(Response.json({ ok: true, lease_expires_at: leaseExpires }));
  }

  if (subpath === "/ack" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) || {};
    const stmts = [];
    for (const cid of Array.isArray(body.ack_commands) ? body.ack_commands : []) {
      const cleanId = String(cid);
      stmts.push(
        env.DB.prepare(
          "UPDATE commands SET status = 'acked', acked_at = ?1, lease_expires_at = 0 WHERE command_id = ?2"
        ).bind(nowIso, cleanId),
        env.DB.prepare(
          "UPDATE dispatch_jobs SET status = 'acked', acked_at = ?1, updated_at = ?1, lease_expires_at = 0 WHERE job_id = ?2"
        ).bind(nowIso, `cmd-${cleanId}`)
      );
    }
    for (const f of Array.isArray(body.fail_commands) ? body.fail_commands : []) {
      if (!f || !f.id) continue;
      const errTxt = String(f.error || "failed").slice(0, 500);
      if (f.dead_letter) {
        stmts.push(
          env.DB.prepare(
            "UPDATE commands SET status = 'dead_letter', last_error = ?1, lease_expires_at = 0 WHERE command_id = ?2"
          ).bind(errTxt, String(f.id))
        );
      } else {
        stmts.push(
          env.DB.prepare(
            `UPDATE commands
             SET status = CASE WHEN attempts >= max_attempts THEN 'dead_letter' ELSE 'queued' END,
                 last_error = ?1,
                 lease_expires_at = 0
             WHERE command_id = ?2`
          ).bind(errTxt, String(f.id))
        );
      }
    }
    for (const jid of Array.isArray(body.ack_jobs) ? body.ack_jobs : []) {
      stmts.push(
        env.DB.prepare(
          "UPDATE dispatch_jobs SET status = 'acked', acked_at = ?1, updated_at = ?1, lease_expires_at = 0 WHERE job_id = ?2"
        ).bind(nowIso, String(jid))
      );
    }
    for (const f of Array.isArray(body.fail_jobs) ? body.fail_jobs : []) {
      if (!f || !f.id) continue;
      const errTxt = String(f.error || "failed").slice(0, 500);
      if (f.dead_letter) {
        stmts.push(
          env.DB.prepare(
            "UPDATE dispatch_jobs SET status = 'dead_letter', last_error = ?1, updated_at = ?2, lease_expires_at = 0 WHERE job_id = ?3"
          ).bind(errTxt, nowIso, String(f.id))
        );
      } else {
        stmts.push(
          env.DB.prepare(
            `UPDATE dispatch_jobs
             SET status = CASE WHEN attempts >= max_attempts THEN 'dead_letter' ELSE 'queued' END,
                 last_error = ?1,
                 updated_at = ?2,
                 lease_expires_at = 0
             WHERE job_id = ?3`
          ).bind(errTxt, nowIso, String(f.id))
        );
      }
    }
    if (stmts.length > 0) {
      await env.DB.batch(stmts);
    }
    await bustEdgeCaches(url.origin);
    return secure(Response.json({ ok: true, updated: stmts.length }));
  }

  if (subpath === "/enqueue" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) || {};
    const jobs = Array.isArray(body.jobs) ? body.jobs : [];
    let enqueued = 0;
    for (const j of jobs) {
      if (!j || !j.kind) continue;
      const jobId = String(j.job_id || `job-${nowMs}-${Math.random().toString(36).slice(2, 8)}`);
      const dedupe = j.dedupe_key ? String(j.dedupe_key) : null;
      if (dedupe) {
        const active = await env.DB.prepare(
          "SELECT job_id FROM dispatch_jobs WHERE dedupe_key = ?1 AND status IN ('queued', 'leased') LIMIT 1"
        )
          .bind(dedupe)
          .first();
        if (active) continue;
      }
      await env.DB.prepare(
        `INSERT OR IGNORE INTO dispatch_jobs
           (job_id, kind, dedupe_key, game, specialist, priority, payload_json, status, max_attempts, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'queued', ?8, ?9, ?9)`
      )
        .bind(
          jobId,
          String(j.kind),
          dedupe,
          String(j.game || ""),
          String(j.specialist || ""),
          String(j.priority || "P1"),
          JSON.stringify(j.payload ?? {}),
          Number(j.max_attempts || 3),
          nowIso
        )
        .run();
      await enqueueQueueMessage(env, { kind: String(j.kind), job_id: jobId, dedupe_key: dedupe, created_at: nowIso });
      enqueued += 1;
    }
    return secure(Response.json({ ok: true, enqueued }));
  }

  if (subpath === "/seed-commands" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) || {};
    const list = Array.isArray(body.commands) ? body.commands : [];
    const chunkSize = 40;
    let inserted = 0;
    for (let i = 0; i < list.length; i += chunkSize) {
      const slice = list.slice(i, i + chunkSize).filter((c) => c && c.command_id && c.type && c.target_id);
      if (!slice.length) continue;
      await env.DB.batch(
        slice.map((c) => {
          const st = c.status === "queued" ? "queued" : "acked";
          return env.DB.prepare(
            `INSERT OR IGNORE INTO commands
               (command_id, type, target_id, target_version, payload_json, actor, created_at, status, acked_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
          ).bind(
            String(c.command_id),
            String(c.type),
            String(c.target_id),
            String(c.target_version || "v1"),
            JSON.stringify(c.payload ?? {}),
            String(c.actor || "brandon"),
            String(c.created_at || nowIso),
            st,
            st === "acked" ? String(c.acked_at || c.created_at || nowIso) : null
          );
        })
      );
      inserted += slice.length;
    }
    await bustEdgeCaches(url.origin);
    return secure(Response.json({ ok: true, seeded: inserted }));
  }

  if (subpath === "/views" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) || {};
    const views = body.views && typeof body.views === "object" ? body.views : {};
    const workItems = Array.isArray(body.work_items) ? body.work_items : [];
    const stmts = [];
    const extraCachePaths = [];

    for (const [vKey, vVal] of Object.entries(views)) {
      const text = typeof vVal === "string" ? vVal : JSON.stringify(vVal);
      const etag = toWeakEtag((await sha256Hex(text)).slice(0, 16));
      stmts.push(
        env.DB.prepare(
          `INSERT INTO portal_views (view_key, body_json, etag, updated_at)
           VALUES (?1, ?2, ?3, ?4)
           ON CONFLICT(view_key) DO UPDATE SET
             body_json = excluded.body_json,
             etag = excluded.etag,
             updated_at = excluded.updated_at`
        ).bind(vKey, text, etag, nowIso)
      );
      if (vKey.startsWith("devlogs/") || vKey.startsWith("prds/") || vKey.startsWith("games/")) {
        extraCachePaths.push(`/admin/api/${vKey}`);
      }
    }

    for (const w of workItems) {
      if (!w || !w.id) continue;
      stmts.push(
        env.DB.prepare(
          `INSERT INTO work_items
             (id, game, wbs, wave, pillar, priority, horizon, owner, specialist, status, title, review_round, current_stage_index, blocked_by_json, item_json, updated_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
           ON CONFLICT(id) DO UPDATE SET
             game = excluded.game,
             wbs = excluded.wbs,
             wave = excluded.wave,
             pillar = excluded.pillar,
             priority = excluded.priority,
             horizon = excluded.horizon,
             owner = excluded.owner,
             specialist = excluded.specialist,
             status = excluded.status,
             title = excluded.title,
             review_round = excluded.review_round,
             current_stage_index = excluded.current_stage_index,
             blocked_by_json = excluded.blocked_by_json,
             item_json = excluded.item_json,
             updated_at = excluded.updated_at`
        ).bind(
          String(w.id),
          String(w.game || "tc-2d"),
          String(w.wbs || ""),
          Number(w.wave || 1),
          String(w.pillar || ""),
          String(w.priority || "P1"),
          String(w.horizon || "next"),
          String(w.owner || "studio_ai"),
          String(w.specialist || "producer"),
          String(w.status || "todo"),
          String(w.title || w.id),
          Number(w.review_round || 0),
          Number(w.current_stage_index || 0),
          JSON.stringify(w.blocked_by || []),
          JSON.stringify(w),
          String(w.updated_at || nowIso)
        )
      );
    }

    const chunkSize = 40;
    for (let i = 0; i < stmts.length; i += chunkSize) {
      await env.DB.batch(stmts.slice(i, i + chunkSize));
    }
    await bustEdgeCaches(url.origin, extraCachePaths);
    return secure(
      Response.json({
        ok: true,
        views_upserted: Object.keys(views).length,
        work_items_upserted: workItems.length,
      })
    );
  }

  if (subpath === "/media-manifest" && request.method === "POST") {
    const res = await env.DB.prepare("SELECT r2_key, sha256, size_bytes FROM media_objects").all();
    const objects = {};
    for (const r of res?.results || []) {
      objects[r.r2_key] = { sha256: r.sha256 || "", size_bytes: Number(r.size_bytes || 0) };
    }
    return secure(Response.json({ ok: true, objects }));
  }

  if (subpath.startsWith("/media/") && request.method === "PUT") {
    if (!env.MEDIA_BUCKET) {
      return secure(Response.json({ ok: false, error: "R2 binding (MEDIA_BUCKET) is not configured" }, { status: 503 }));
    }
    const r2Key = subpath.slice("/media/".length);
    if (!R2_MEDIA_KEY_RE.test(r2Key) || r2Key.includes("..")) {
      return secure(Response.json({ ok: false, error: "Invalid R2 media key" }, { status: 400 }));
    }
    const contentType = request.headers.get("Content-Type") || guessMediaContentType(r2Key);
    const bytes = new Uint8Array(await request.arrayBuffer());
    const sha = request.headers.get("X-Content-Sha256") || (await sha256Hex(bytes));
    await env.MEDIA_BUCKET.put(r2Key, bytes, {
      httpMetadata: {
        contentType,
        cacheControl: THUMBS_CACHE_CONTROL,
      },
      customMetadata: { sha256: sha },
    });
    await env.DB.prepare(
      `INSERT INTO media_objects (r2_key, content_type, size_bytes, sha256, cache_control, uploaded_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(r2_key) DO UPDATE SET
         content_type = excluded.content_type,
         size_bytes = excluded.size_bytes,
         sha256 = excluded.sha256,
         uploaded_at = excluded.uploaded_at`
    )
      .bind(r2Key, contentType, bytes.byteLength, sha, THUMBS_CACHE_CONTROL, nowIso)
      .run();
    return secure(Response.json({ ok: true, r2_key: r2Key, size_bytes: bytes.byteLength, sha256: sha }));
  }

  if (subpath === "/media-prune" && request.method === "POST") {
    const body = (await request.json().catch(() => null)) || {};
    const keys = (Array.isArray(body.keys) ? body.keys : []).filter(
      (k) => typeof k === "string" && R2_MEDIA_KEY_RE.test(k) && !k.includes("..")
    );
    for (const k of keys) {
      if (env.MEDIA_BUCKET && typeof env.MEDIA_BUCKET.delete === "function") {
        await env.MEDIA_BUCKET.delete(k);
      }
      await env.DB.prepare("DELETE FROM media_objects WHERE r2_key = ?1").bind(k).run();
    }
    return secure(Response.json({ ok: true, pruned: keys.length }));
  }

  return secure(Response.json({ ok: false, error: "Not found" }, { status: 404 }));
}

/* ---- Legacy State / Director Loaders ---- */

export async function loadBrain(env, now = Date.now()) {
  if (env.DB) {
    const hit = await d1LoadView(env, "state");
    if (hit) return hit.text;
  }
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
  if (env.DB) {
    const hit = await d1LoadView(env, "director");
    if (hit) return hit.text;
  }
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

    // Daemon Bearer API (/admin/api/daemon/*)
    if (path.startsWith("/admin/api/daemon/")) {
      try {
        return await handleDaemonApi(env, request, url);
      } catch (e) {
        return secure(Response.json({ ok: false, error: String(e.message || e) }, { status: 500 }));
      }
    }

    const isFeedbackPost = path === "/admin/api/feedback" && request.method === "POST";
    const isCommandPost = path === "/admin/api/commands" && request.method === "POST";
    if (request.method !== "GET" && request.method !== "HEAD" && !isFeedbackPost && !isCommandPost) {
      return secure(new Response("Method not allowed", { status: 405 }));
    }

    if (path === "/admin/login") return startLogin(env);
    if (path === "/admin/callback") return finishLogin(env, request, url);
    if (path === "/admin/logout") return redirect("/admin/", [cookie(SESSION_COOKIE, "", 0)]);
    if (path === "/admin/img/stars.jpg" || path === "/admin/img/banner.jpg") return secure(await env.ASSETS.fetch(request));

    const session = await readSession(env, request);
    if (!session) {
      if (path.startsWith("/admin/api/")) return secure(Response.json({ error: "sign in" }, { status: 401 }));
      return loginPage();
    }

    if (isFeedbackPost) return submitFeedback(env, request, url, session);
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

    // Serve private review thumbnails & videos from Cloudflare R2 first, falling back to static ASSETS
    if (path.startsWith("/admin/thumbs/")) {
      const r2Res = await handleGetR2Media(env, request, path);
      if (r2Res) return r2Res;
    }

    const assetRes = await env.ASSETS.fetch(request);
    if (path.startsWith("/admin/thumbs/") && assetRes.ok) {
      return secure(assetRes, { cacheControl: THUMBS_CACHE_CONTROL });
    }
    return secure(assetRes);
  },

  async queue(batch, env) {
    if (!env.DB || !batch || !Array.isArray(batch.messages)) return;
    const nowIso = new Date().toISOString();
    for (const msg of batch.messages) {
      try {
        const payload = msg.body && typeof msg.body === "object" ? msg.body : {};
        await env.DB.prepare(
          `INSERT INTO portal_kv (k, v_json, updated_at)
           VALUES ('queue_last_delivery', ?1, ?2)
           ON CONFLICT(k) DO UPDATE SET v_json = excluded.v_json, updated_at = excluded.updated_at`
        )
          .bind(
            JSON.stringify({
              queue: batch.queue || "cyborgshadow-portal-jobs",
              job_id: payload.job_id || "",
              command_id: payload.command_id || "",
              kind: payload.kind || "",
              delivered_at: nowIso,
            }),
            nowIso
          )
          .run();
        msg.ack();
      } catch {
        if (typeof msg.retry === "function") msg.retry();
      }
    }
  },
};
