import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { getAllowedGithubIds, makeSession, resetDataCache } from "../src/index.js";

const env = {
  ORIGIN: "https://cyborgshadow.com", ALLOWED_GITHUB_ID: "4975019", GITHUB_CLIENT_ID: "cid",
  GITHUB_CLIENT_SECRET: "csecret", SESSION_SECRET: "s".repeat(40), DATA_REPO: "CyborgShadow-Studios/studio-portal-data", DATA_TOKEN: "tok",
  ASSETS: { fetch: async (req) => new Response("asset:" + new URL(req.url).pathname, { headers: { "Content-Type": "text/html" } }) },
};
const req = (path, cookie) => new Request("https://cyborgshadow.com" + path, { headers: cookie ? { Cookie: cookie } : {} });
let ghUserId = 4975019;
let ghUserLogin = "x";
globalThis.fetch = async (url, init) => {
  url = String(url);
  if (url === "https://github.com/login/oauth/access_token") { const b = JSON.parse(init.body); return Response.json(b.code === "good" ? { access_token: "t" } : { error: "bad" }); }
  if (url === "https://api.github.com/user") return Response.json({ id: ghUserId, login: ghUserLogin });
  if (url.endsWith("/contents/state.json")) return new Response(JSON.stringify({ agents: [{ id: "a" }], events: [] }));
  if (url.endsWith("/contents/projects")) return Response.json([{ type: "file", name: "shidoku.json" }]);
  if (url.endsWith("/contents/projects/shidoku.json")) return new Response(JSON.stringify({ project: "shidoku", agents: [{ id: "b" }] }));
  throw new Error("unexpected fetch " + url);
};
const setCookies = (r) => r.headers.getSetCookie();

test("anonymous gets the sign-in page, not the brain", async () => {
  for (const p of ["/admin", "/admin/", "/admin/index.html", "/admin/brain.js", "/admin/img/pilot.jpg", "/admin/thumbs/g1_story_intro1.jpg"]) {
    const r = await worker.fetch(req(p), env);
    assert.equal(r.status, 401, p);
    assert.match(await r.text(), /Sign in with GitHub/);
  }
  const api = await worker.fetch(req("/admin/api/state"), env);
  assert.equal(api.status, 401);
  const dirApi = await worker.fetch(req("/admin/api/director"), env);
  assert.equal(dirApi.status, 401);
  const fbApi = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target_type: "asset", target_id: "x", status: "approved" }),
  }), env);
  assert.equal(fbApi.status, 401);
});

test("non-admin paths on the route 404", async () => {
  assert.equal((await worker.fetch(req("/administrator"), env)).status, 404);
});

test("login redirects to GitHub with state cookie", async () => {
  const r = await worker.fetch(req("/admin/login"), env);
  assert.equal(r.status, 302);
  const loc = new URL(r.headers.get("Location"));
  assert.equal(loc.host, "github.com");
  assert.equal(loc.searchParams.get("redirect_uri"), "https://cyborgshadow.com/admin/callback");
  assert.match(setCookies(r)[0], /^cs_admin_oauth=.+HttpOnly; Secure; SameSite=Lax/);
});

async function login(code = "good", targetEnv = env) {
  const r = await worker.fetch(req("/admin/login"), targetEnv);
  const state = new URL(r.headers.get("Location")).searchParams.get("state");
  return worker.fetch(req(`/admin/callback?code=${code}&state=${state}`, `cs_admin_oauth=${state}`), targetEnv);
}

test("login explains a missing client secret", async () => {
  const r = await worker.fetch(req("/admin/login"), { ...env, GITHUB_CLIENT_SECRET: undefined });
  assert.equal(r.status, 401);
  assert.match(await r.text(), /GITHUB_CLIENT_SECRET is missing/);
});

test("callback shows GitHub's error code", async () => {
  const r = await login("bad");
  assert.match(await r.text(), /\(bad\)/);
});

test("callback rejects a mismatched state", async () => {
  const r = await worker.fetch(req("/admin/callback?code=good&state=abc", "cs_admin_oauth=xyz"), env);
  assert.equal(r.status, 401);
  assert.equal(setCookies(r).some((c) => c.startsWith("cs_admin=")), false);
});

test("callback rejects other GitHub users", async () => {
  ghUserId = 1;
  const r = await login();
  ghUserId = 4975019;
  assert.equal(r.status, 403);
  assert.equal(setCookies(r).some((c) => c.startsWith("cs_admin=")), false);
});

test("the allowed user gets a session and can load the brain and data", async () => {
  const r = await login();
  assert.equal(r.status, 302);
  const sess = setCookies(r).find((c) => c.startsWith("cs_admin=")).split(";")[0];
  const page = await worker.fetch(req("/admin/", sess), env);
  assert.equal(page.status, 200);
  assert.equal(await page.text(), "asset:/admin/");
  const csp = page.headers.get("Content-Security-Policy");
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /manifest-src 'self'/);
  assert.match(csp, /worker-src 'self'/);
  const api = await worker.fetch(req("/admin/api/state", sess), env);
  const j = await api.json();
  assert.equal(j.base.agents[0].id, "a");
  assert.equal(j.projects[0].project, "shidoku");
});

test("without SESSION_SECRET the key is derived from the client secret", async () => {
  const e = { ...env, SESSION_SECRET: undefined };
  const c = await makeSession(e, 4975019);
  assert.equal((await worker.fetch(req("/admin/", "cs_admin=" + c), e)).status, 200);
  assert.equal((await worker.fetch(req("/admin/", "cs_admin=" + c), { ...e, GITHUB_CLIENT_SECRET: "rotated" })).status, 401);
  assert.equal((await worker.fetch(req("/admin/", "cs_admin=" + c), { ...e, GITHUB_CLIENT_SECRET: undefined })).status, 401);
});

test("forged, expired or wrong-user sessions are refused", async () => {
  const good = await makeSession(env, 4975019);
  const [body] = good.split(".");
  const tampered = Buffer.from(JSON.stringify({ uid: 4975019, exp: Date.now() + 1e9 })).toString("base64url");
  for (const c of [`${tampered}.${good.split(".")[1]}`, await makeSession(env, 4975019, Date.now() - 8 * 864e5), await makeSession(env, 123), `${body}.`]) {
    assert.equal((await worker.fetch(req("/admin/", "cs_admin=" + c), env)).status, 401);
  }
  assert.equal((await worker.fetch(req("/admin/", "cs_admin=" + good), { ...env, SESSION_SECRET: "other".repeat(8) })).status, 401);
});

test("/admin/api/director falls back gracefully when director.json is missing", async () => {
  resetDataCache();
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/contents/director.json")) return new Response("Not Found", { status: 404 });
    return prevFetch(url, init);
  };
  try {
    const c = await makeSession(env, 4975019);
    const res = await worker.fetch(req("/admin/api/director", "cs_admin=" + c), env);
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.directorSynced, false);
    assert.equal(j.director, null);
    assert.equal(j.base.agents[0].id, "a");
    assert.equal(j.projects[0].project, "shidoku");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("/admin/api/director returns director.json alongside state.json and projects", async () => {
  resetDataCache();
  const prevFetch = globalThis.fetch;
  const mockDirector = {
    schema_version: 1,
    generated_at: "2026-12-15T21:30:00Z",
    overview: { games: [{ id: "tc-2d", title: "Tobin's Cave" }], milestones: [], roadmap_future: [] },
    canon: {
      objects_canon: { objects: [], characters: [], counts: {} },
      canon_pipeline: { summary: { total: 19 }, characters: [{ id: "tobin", target_height: "4'4\" / 1.32 m (Dwarf)" }] },
      narrative: { story_sections: [], bible_sections: [], locked_never_say_words: [], locked_marketing_visuals: [] },
    },
    checklists: { summary: { total: 126, unreviewed: 126, valid: 0, needs_edit: 0, rejected: 0 }, categories: ["Steam Checks (ST)"], items: [{ id: "ST-03" }] },
    kanban: [{ id: "kb-101", title: "Valve review", column: "Needs Brandon Review" }],
    socials: { queue: [{ id: "day-02", day: 2, title: "Lights off" }], posting_log: [] },
    analytics: { platforms: { Steam: { status: "LIVE", views: 15 } }, posts: [], kpis: { total_views: 15 } },
    engagement: { comments: [{ id: "c1", platform: "X / Twitter", author: "@Hollowed_Den_", replied: false }] },
    marketing: { checklist: [], patreon_drafts: [], guardrails: {} },
  };
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/contents/director.json")) {
      return new Response(JSON.stringify(mockDirector), { status: 200 });
    }
    return prevFetch(url, init);
  };
  try {
    const c = await makeSession(env, 4975019);
    const res = await worker.fetch(req("/admin/api/director", "cs_admin=" + c), env);
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.directorSynced, true);
    assert.equal(j.director.schema_version, 1);
    assert.equal(j.director.overview.games[0].id, "tc-2d");
    assert.equal(j.director.canon.canon_pipeline.summary.total, 19);
    assert.equal(j.director.canon.canon_pipeline.characters[0].id, "tobin");
    assert.equal(j.director.checklists.summary.total, 126);
    assert.equal(j.director.checklists.items[0].id, "ST-03");
    assert.equal(j.director.kanban[0].id, "kb-101");
    assert.equal(j.director.socials.queue[0].day, 2);
    assert.equal(j.director.analytics.platforms.Steam.views, 15);
    assert.equal(j.base.agents[0].id, "a");
    assert.equal(j.projects[0].project, "shidoku");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("POST /admin/api/feedback appends to feedback_inbox.json on GitHub when token has write scope", async () => {
  const prevFetch = globalThis.fetch;
  let putBody = null;
  const existingInbox = [{ id: "fb-old", target_type: "asset", target_id: "asset:old.png", status: "approved", note: "", timestamp: "2026-12-16T00:00:00Z", author: "Brandon (Mobile)" }];
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/contents/feedback_inbox.json")) {
      if (!init?.method || init.method === "GET") {
        return Response.json({
          sha: "sha123",
          content: Buffer.from(JSON.stringify(existingInbox), "utf8").toString("base64"),
        });
      }
      if (init.method === "PUT") {
        putBody = JSON.parse(init.body);
        return Response.json({ content: { name: "feedback_inbox.json" } }, { status: 200 });
      }
    }
    return prevFetch(url, init);
  };
  try {
    const c = await makeSession(env, 4975019);
    const res = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/feedback", {
      method: "POST",
      headers: { Cookie: "cs_admin=" + c, "Content-Type": "application/json" },
      body: JSON.stringify({
        target_type: "asset",
        target_id: "asset:Games/Tobins-Cave-2D/Assets/CaveMiner/Resources/Art/story_intro1.png",
        status: "locked_canon",
        note: "Tobin carbide lamp looks great!",
      }),
    }), env);
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.equal(j.synced, "github");
    assert.equal(j.entry.author, "Brandon (Mobile)");
    assert.equal(j.entry.status, "locked_canon");
    assert.equal(putBody.sha, "sha123");
    const saved = JSON.parse(Buffer.from(putBody.content, "base64").toString("utf8"));
    assert.equal(saved.length, 2);
    assert.equal(saved[1].note, "Tobin carbide lamp looks great!");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("POST /admin/api/feedback falls back to local_queue when DATA_TOKEN lacks write scope", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith("/contents/feedback_inbox.json")) {
      if (!init?.method || init.method === "GET") {
        return new Response("Not Found", { status: 404 });
      }
      if (init.method === "PUT") {
        return new Response("Resource not accessible by personal access token", { status: 403 });
      }
    }
    return prevFetch(url, init);
  };
  try {
    const c = await makeSession(env, 4975019);
    const res = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/feedback", {
      method: "POST",
      headers: { Cookie: "cs_admin=" + c, "Content-Type": "application/json" },
      body: JSON.stringify({
        target_type: "devblog",
        target_id: "blog-2026-12-16-01",
        status: "needs_edit",
        note: "Tighten the opening paragraph.",
      }),
    }), env);
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.equal(j.synced, "local_queue");
    assert.match(j.hint, /Contents: Read & Write/);
    assert.equal(j.entry.author, "Brandon (Mobile)");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("POST /admin/api/feedback validates required fields", async () => {
  const c = await makeSession(env, 4975019);
  const res = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/feedback", {
    method: "POST",
    headers: { Cookie: "cs_admin=" + c, "Content-Type": "application/json" },
    body: JSON.stringify({ target_type: "asset" }),
  }), env);
  assert.equal(res.status, 400);
  const j = await res.json();
  assert.equal(j.ok, false);
});

test("getAllowedGithubIds parses comma-separated numeric ids and fails closed", () => {
  assert.deepEqual([...getAllowedGithubIds({ ALLOWED_GITHUB_IDS: " 4975019 , 6351217, , abc, 12x " })], ["4975019", "6351217"]);
  assert.deepEqual([...getAllowedGithubIds({ ALLOWED_GITHUB_ID: "4975019" })], ["4975019"]);
  assert.deepEqual([...getAllowedGithubIds({ ALLOWED_GITHUB_IDS: "6351217", ALLOWED_GITHUB_ID: "4975019" })], ["6351217"]);
  assert.equal(getAllowedGithubIds({ ALLOWED_GITHUB_IDS: " , nope " }).size, 0);
  assert.equal(getAllowedGithubIds({}).size, 0);
});

test("ALLOWED_GITHUB_IDS allows multiple developers, attributes actions to their login, and revokes on removal", async () => {
  const multiEnv = { ...env, ALLOWED_GITHUB_ID: undefined, ALLOWED_GITHUB_IDS: "4975019, 6351217" };
  const prevFetch = globalThis.fetch;
  let lastCommandRecord = null;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("/contents/commands/")) {
      if (!init?.method || init.method === "GET") return new Response("Not Found", { status: 404 });
      if (init.method === "PUT") {
        const body = JSON.parse(init.body);
        const line = Buffer.from(body.content, "base64").toString("utf8").trim().split("\n").pop();
        lastCommandRecord = JSON.parse(line);
        return Response.json({ content: { name: "2026-12.jsonl" } }, { status: 201 });
      }
    }
    if (u.endsWith("/contents/feedback_inbox.json")) {
      if (!init?.method || init.method === "GET") return new Response("Not Found", { status: 404 });
      if (init.method === "PUT") return Response.json({ content: { name: "feedback_inbox.json" } }, { status: 201 });
    }
    return prevFetch(url, init);
  };
  try {
    // Second developer (@Balakay) signs in
    ghUserId = 6351217;
    ghUserLogin = "Balakay";
    const r = await login("good", multiEnv);
    assert.equal(r.status, 302);
    const blakeCookie = setCookies(r).find((c) => c.startsWith("cs_admin=")).split(";")[0];

    const cmdRes = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/commands", {
      method: "POST",
      headers: { Cookie: blakeCookie, "Content-Type": "application/json", Origin: "https://cyborgshadow.com" },
      body: JSON.stringify({ command_id: "cmd-blake-1", type: "COMMENT", target_id: "t1", payload: { note: "hi" } }),
    }), multiEnv);
    assert.equal(cmdRes.status, 200);
    assert.equal(lastCommandRecord.actor, "balakay");

    const fbRes = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/feedback", {
      method: "POST",
      headers: { Cookie: blakeCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ target_type: "asset", target_id: "a1", status: "comment", note: "looks good" }),
    }), multiEnv);
    assert.equal(fbRes.status, 200);
    assert.equal((await fbRes.json()).entry.author, "Balakay (Mobile)");

    // Removing Blake immediately invalidates his existing signed session
    const revokedEnv = { ...env, ALLOWED_GITHUB_ID: undefined, ALLOWED_GITHUB_IDS: "4975019" };
    assert.equal((await worker.fetch(req("/admin/", blakeCookie), revokedEnv)).status, 401);

    // Primary director (CyborgShadow) still gets "brandon" / "Brandon (Mobile)"
    ghUserId = 4975019;
    ghUserLogin = "CyborgShadow";
    const br = await login("good", multiEnv);
    const brandonCookie = setCookies(br).find((c) => c.startsWith("cs_admin=")).split(";")[0];
    await worker.fetch(new Request("https://cyborgshadow.com/admin/api/commands", {
      method: "POST",
      headers: { Cookie: brandonCookie, "Content-Type": "application/json", Origin: "https://cyborgshadow.com" },
      body: JSON.stringify({ command_id: "cmd-brandon-1", type: "COMMENT", target_id: "t1", payload: { note: "hi" } }),
    }), multiEnv);
    assert.equal(lastCommandRecord.actor, "brandon");

    // Unlisted user is still rejected
    ghUserId = 9999999;
    ghUserLogin = "stranger";
    assert.equal((await login("good", multiEnv)).status, 403);
  } finally {
    ghUserId = 4975019;
    ghUserLogin = "x";
    globalThis.fetch = prevFetch;
  }
});
