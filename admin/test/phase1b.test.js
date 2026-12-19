import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { makeSession } from "../src/index.js";

const env = {
  ORIGIN: "https://cyborgshadow.com",
  ALLOWED_GITHUB_ID: "4975019",
  GITHUB_CLIENT_ID: "cid",
  GITHUB_CLIENT_SECRET: "csecret",
  SESSION_SECRET: "s".repeat(40),
  DATA_REPO: "CyborgShadow-Studios/studio-portal-data",
  DATA_TOKEN: "tok",
  ASSETS: {
    fetch: async (req) => {
      const p = new URL(req.url).pathname;
      if (p === "/admin/thumbs/missing.jpg") {
        return new Response("Not Found", { status: 404 });
      }
      return new Response("asset:" + p, { headers: { "Content-Type": "image/jpeg" } });
    },
  },
};

const currentMonthPath = () => `commands/${new Date().toISOString().slice(0, 7)}.jsonl`;

async function authedHeaders(extra = {}) {
  const sess = await makeSession(env, 4975019);
  return { Cookie: `cs_admin=${sess}`, ...extra };
}

test("GET /admin/api/views/pulse returns 200 + weak ETag and 304 on matching If-None-Match", async () => {
  const prevFetch = globalThis.fetch;
  const pulsePayload = { schema_version: 1, view: "pulse", kpis: { total_views: 42 } };
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/contents/views/pulse.json")) {
      return new Response(JSON.stringify(pulsePayload), {
        status: 200,
        headers: { ETag: '"blobsha999"' },
      });
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders();
    const res1 = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/pulse", { headers }), env);
    assert.equal(res1.status, 200);
    const etag = res1.headers.get("ETag");
    assert.equal(etag, 'W/"blobsha999"');
    const json1 = await res1.json();
    assert.equal(json1.kpis.total_views, 42);

    const res304 = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/views/pulse", {
        headers: { ...headers, "If-None-Match": etag },
      }),
      env
    );
    assert.equal(res304.status, 304);
    assert.equal(res304.headers.get("ETag"), etag);
    assert.equal(await res304.text(), "");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("GET /admin/api/views/:name returns 404 for unknown view names", async () => {
  const headers = await authedHeaders();
  for (const p of ["/admin/api/views/secrets", "/admin/api/views/", "/admin/api/views", "/admin/api/views/pulse/extra"]) {
    const res = await worker.fetch(new Request("https://cyborgshadow.com" + p, { headers }), env);
    assert.equal(res.status, 404, p);
  }
});

test("GET /admin/api/views/pulse uses caches.default when available and computes ETag fallback", async () => {
  const prevFetch = globalThis.fetch;
  const prevCaches = globalThis.caches;
  let ghCalls = 0;
  const store = new Map();
  globalThis.caches = {
    default: {
      match: async (req) => {
        const hit = store.get(req.url);
        return hit ? hit.clone() : undefined;
      },
      put: async (req, res) => {
        store.set(req.url, res.clone());
      },
      delete: async (req) => store.delete(req.url),
    },
  };
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/contents/views/review.json")) {
      ghCalls += 1;
      return new Response(JSON.stringify({ view: "review", items: [1, 2] }), { status: 200 });
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders();
    const r1 = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/review", { headers }), env);
    assert.equal(r1.status, 200);
    const etag = r1.headers.get("ETag");
    assert.match(etag, /^W\/"[0-9a-f]{64}"$/);
    assert.equal(ghCalls, 1);
    assert.equal(store.get("https://cyborgshadow.com/admin/api/views/review").headers.get("Cache-Control"), "public, max-age=60");

    // Second request should be served from caches.default without calling GitHub
    const r2 = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/review", { headers }), env);
    assert.equal(r2.status, 200);
    assert.equal(ghCalls, 1);
    assert.equal((await r2.json()).items.length, 2);

    // Conditional request served 304 directly from caches.default
    const r3 = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/views/review", { headers: { ...headers, "If-None-Match": etag } }),
      env
    );
    assert.equal(r3.status, 304);
    assert.equal(ghCalls, 1);
  } finally {
    globalThis.fetch = prevFetch;
    globalThis.caches = prevCaches;
  }
});

test("GET /admin/api/devlogs/01-making-game-ore-feel-real returns devlog JSON and rejects unsafe slugs", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/contents/views/devlogs/01-making-game-ore-feel-real.json")) {
      return new Response(JSON.stringify({ slug: "01-making-game-ore-feel-real", title: "Making Game Ore Feel Real" }), {
        status: 200,
        headers: { ETag: '"devlogsha1"' },
      });
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders();
    const res = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/devlogs/01-making-game-ore-feel-real", { headers }),
      env
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("ETag"), 'W/"devlogsha1"');
    const j = await res.json();
    assert.equal(j.slug, "01-making-game-ore-feel-real");

    for (const bad of ["../secrets", "%2e%2e%2fsecrets", "BadSlug", "foo/bar", ""]) {
      const badRes = await worker.fetch(
        new Request(`https://cyborgshadow.com/admin/api/devlogs/${bad}`, { headers }),
        env
      );
      assert.equal(badRes.status, 404, bad);
    }
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("GET /admin/api/commands parses JSONL and returns empty array when 404", async () => {
  const prevFetch = globalThis.fetch;
  const cmdPath = currentMonthPath();
  let mode = "missing";
  globalThis.fetch = async (url) => {
    if (String(url).endsWith(`/contents/${cmdPath}`)) {
      if (mode === "missing") return new Response("Not Found", { status: 404 });
      return new Response(
        [
          JSON.stringify({ command_id: "c1", type: "APPROVE", target_id: "a1" }),
          "",
          JSON.stringify({ command_id: "c2", type: "QA_VOTE", target_id: "qa-1" }),
        ].join("\n"),
        { status: 200, headers: { ETag: '"cmdsha1"' } }
      );
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders();
    const rMissing = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/commands", { headers }), env);
    assert.equal(rMissing.status, 200);
    assert.deepEqual(await rMissing.json(), { commands: [] });

    mode = "present";
    const rOk = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/commands", { headers }), env);
    assert.equal(rOk.status, 200);
    const j = await rOk.json();
    assert.equal(j.commands.length, 2);
    assert.equal(j.commands[1].command_id, "c2");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("POST /admin/api/commands enforces CSRF Origin and Sec-Fetch-Site", async () => {
  const headers = await authedHeaders({ "Content-Type": "application/json" });
  const body = JSON.stringify({
    command_id: "cmd-csrf",
    type: "APPROVE",
    target_id: "asset:1",
    target_version: 1,
    payload: {},
  });

  const badOrigin = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/commands", {
      method: "POST",
      headers: { ...headers, Origin: "https://evil.example" },
      body,
    }),
    env
  );
  assert.equal(badOrigin.status, 403);

  const crossSite = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/commands", {
      method: "POST",
      headers: { ...headers, Origin: "https://cyborgshadow.com", "Sec-Fetch-Site": "cross-site" },
      body,
    }),
    env
  );
  assert.equal(crossSite.status, 403);
});

test("POST /admin/api/commands validates command body and type allowlist", async () => {
  const headers = await authedHeaders({ "Content-Type": "application/json", Origin: "https://cyborgshadow.com" });
  for (const invalid of [
    {},
    { command_id: "c1", type: "DROP_TABLE", target_id: "x" },
    { command_id: "c1", type: "APPROVE", target_id: "" },
    { command_id: "", type: "APPROVE", target_id: "x" },
  ]) {
    const res = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify(invalid),
      }),
      env
    );
    assert.equal(res.status, 400);
  }
});

test("POST /admin/api/commands deduplicates command_id and busts caches", async () => {
  const prevFetch = globalThis.fetch;
  const prevCaches = globalThis.caches;
  const cmdPath = currentMonthPath();
  let putCalled = false;
  const existingLine = JSON.stringify({
    command_id: "cmd-dup-1",
    type: "APPROVE",
    target_id: "art-1",
    target_version: 2,
    payload: {},
  });
  const deletedUrls = [];
  globalThis.caches = {
    default: {
      match: async () => undefined,
      put: async () => {},
      delete: async (req) => {
        deletedUrls.push(req.url);
        return true;
      },
    },
  };
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith(`/contents/${cmdPath}`)) {
      if (!init?.method || init.method === "GET") {
        return Response.json({
          sha: "sha-existing",
          content: Buffer.from(`${existingLine}\n`, "utf8").toString("base64"),
        });
      }
      if (init.method === "PUT") {
        putCalled = true;
        return Response.json({ content: { name: cmdPath } });
      }
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders({ "Content-Type": "application/json", Origin: "https://cyborgshadow.com" });
    const res = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({
          command_id: "cmd-dup-1",
          type: "APPROVE",
          target_id: "art-1",
          target_version: 2,
          payload: {},
        }),
      }),
      env
    );
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.equal(j.synced, "github");
    assert.equal(j.command_id, "cmd-dup-1");
    assert.equal(putCalled, false);
    assert.ok(deletedUrls.includes("https://cyborgshadow.com/admin/api/commands"));
    assert.ok(deletedUrls.includes("https://cyborgshadow.com/admin/api/views/pulse"));
  } finally {
    globalThis.fetch = prevFetch;
    globalThis.caches = prevCaches;
  }
});

test("POST /admin/api/commands retries up to 2 times on 409 Conflict", async () => {
  const prevFetch = globalThis.fetch;
  const cmdPath = currentMonthPath();
  let getCount = 0;
  let putCount = 0;
  let lastPutBody = null;
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith(`/contents/${cmdPath}`)) {
      if (!init?.method || init.method === "GET") {
        getCount += 1;
        return Response.json({
          sha: `sha-${getCount}`,
          content: Buffer.from(`${JSON.stringify({ command_id: "c-old", type: "COMMENT", target_id: "t0" })}\n`, "utf8").toString("base64"),
        });
      }
      if (init.method === "PUT") {
        putCount += 1;
        lastPutBody = JSON.parse(init.body);
        if (putCount < 3) {
          return new Response("Conflict", { status: 409 });
        }
        return Response.json({ content: { name: cmdPath } }, { status: 200 });
      }
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders({
      "Content-Type": "application/json",
      Origin: "https://cyborgshadow.com",
      "Sec-Fetch-Site": "same-origin",
    });
    const res = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({
          command_id: "cmd-retry-win",
          type: "APPROVE_GATE",
          target_id: "gate-3",
          target_version: 1,
          payload: { note: "Ship it" },
        }),
      }),
      env
    );
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.equal(j.synced, "github");
    assert.equal(j.command_id, "cmd-retry-win");
    assert.equal(getCount, 3);
    assert.equal(putCount, 3);
    assert.equal(lastPutBody.sha, "sha-3");
    const savedLines = Buffer.from(lastPutBody.content, "base64").toString("utf8").trim().split("\n");
    assert.equal(savedLines.length, 2);
    assert.equal(JSON.parse(savedLines[1]).command_id, "cmd-retry-win");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("POST /admin/api/commands falls back to local_only when DATA_TOKEN is read-only (403/404 on PUT)", async () => {
  const prevFetch = globalThis.fetch;
  const cmdPath = currentMonthPath();
  for (const putStatus of [403, 404]) {
    globalThis.fetch = async (url, init) => {
      if (String(url).endsWith(`/contents/${cmdPath}`)) {
        if (!init?.method || init.method === "GET") {
          return new Response("Not Found", { status: 404 });
        }
        if (init.method === "PUT") {
          return new Response("Forbidden", { status: putStatus });
        }
      }
      throw new Error("unexpected fetch " + url);
    };
    try {
      const headers = await authedHeaders({ "Content-Type": "application/json", Origin: "https://cyborgshadow.com" });
      const res = await worker.fetch(
        new Request("https://cyborgshadow.com/admin/api/commands", {
          method: "POST",
          headers,
          body: JSON.stringify({
            command_id: `cmd-ro-${putStatus}`,
            type: "PIN_PRIORITY",
            target_id: "kb-101",
            target_version: 1,
            payload: { pinned: true },
          }),
        }),
        env
      );
      assert.equal(res.status, 200);
      const j = await res.json();
      assert.deepEqual(j, {
        ok: true,
        synced: "local_only",
        needs_write_scope: true,
        command_id: `cmd-ro-${putStatus}`,
        message: "Saved on device. Grant Contents: Read & Write on DATA_TOKEN to sync directly to GitHub.",
      });
    } finally {
      globalThis.fetch = prevFetch;
    }
  }
});

test("GET /admin/thumbs/* sets private immutable Cache-Control after auth and keeps 404 no-store", async () => {
  const headers = await authedHeaders();
  const okRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/thumbs/g1_story_intro1.jpg", { headers }),
    env
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get("Cache-Control"), "private, max-age=604800, immutable");
  assert.equal(okRes.headers.get("X-Robots-Tag"), "noindex, nofollow");

  const missingRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/thumbs/missing.jpg", { headers }),
    env
  );
  assert.equal(missingRes.status, 404);
  assert.equal(missingRes.headers.get("Cache-Control"), "private, no-store");
});

test("GET /admin/api/prds/prd-game1-tobins-cave-2d returns PRD JSON and rejects unsafe slugs", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/contents/views/prds/prd-game1-tobins-cave-2d.json")) {
      return new Response(
        JSON.stringify({ slug: "prd-game1-tobins-cave-2d", title: "Game 1: Tobin's Cave (2D)" }),
        { status: 200, headers: { ETag: '"prdsha1"' } }
      );
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders();
    const res = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/prds/prd-game1-tobins-cave-2d", { headers }),
      env
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("ETag"), 'W/"prdsha1"');
    const j = await res.json();
    assert.equal(j.slug, "prd-game1-tobins-cave-2d");

    for (const bad of ["../secrets", "BadSlug", "foo/bar", ""]) {
      const badRes = await worker.fetch(
        new Request(`https://cyborgshadow.com/admin/api/prds/${bad}`, { headers }),
        env
      );
      assert.equal(badRes.status, 404, bad);
    }
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("POST /admin/api/commands accepts toggle_asset_use", async () => {
  const prevFetch = globalThis.fetch;
  const cmdPath = currentMonthPath();
  let lastPutBody = null;
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith(`/contents/${cmdPath}`)) {
      if (!init?.method || init.method === "GET") {
        return new Response("Not Found", { status: 404 });
      }
      if (init.method === "PUT") {
        lastPutBody = JSON.parse(init.body);
        return Response.json({ content: { name: cmdPath } }, { status: 200 });
      }
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders({ "Content-Type": "application/json", Origin: "https://cyborgshadow.com" });
    const res = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({
          command_id: "cmd-asset-use-1",
          type: "toggle_asset_use",
          target_id: "tobin",
          target_version: "v1",
          payload: { asset_id: "tobin", slot: "steam_trading_card", value: true },
        }),
      }),
      env
    );
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.equal(j.synced, "github");
    const saved = JSON.parse(Buffer.from(lastPutBody.content, "base64").toString("utf8").trim());
    assert.equal(saved.type, "toggle_asset_use");
    assert.equal(saved.payload.slot, "steam_trading_card");
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("POST /admin/api/commands accepts log_playtest, resolve_prd_decision, and update_work_item and busts caches", async () => {
  const prevFetch = globalThis.fetch;
  const prevCaches = globalThis.caches;
  const cmdPath = currentMonthPath();
  const savedRecords = [];
  const deletedUrls = [];

  globalThis.caches = {
    default: {
      match: async () => undefined,
      put: async () => {},
      delete: async (req) => {
        deletedUrls.push(req.url);
        return true;
      },
    },
  };
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith(`/contents/${cmdPath}`)) {
      if (!init?.method || init.method === "GET") {
        return new Response("Not Found", { status: 404 });
      }
      if (init.method === "PUT") {
        const body = JSON.parse(init.body);
        const line = Buffer.from(body.content, "base64").toString("utf8").trim().split("\n").pop();
        savedRecords.push(JSON.parse(line));
        return Response.json({ content: { name: cmdPath } }, { status: 200 });
      }
    }
    throw new Error("unexpected fetch " + url);
  };

  try {
    const headers = await authedHeaders({ "Content-Type": "application/json", Origin: "https://cyborgshadow.com" });
    const cases = [
      {
        command_id: "cmd-pt-1",
        type: "log_playtest",
        target_id: "tc-2d",
        target_version: "v1",
        payload: { game: "tc-2d", track: "director", status: "in_progress", build_tested: "v38", notes: "Deck check" },
      },
      {
        command_id: "cmd-dec-1",
        type: "resolve_prd_decision",
        target_id: "dec-t1-inspectview",
        target_version: "v1",
        payload: { decision_id: "dec-t1-inspectview", chosen: "brand_6_curios" },
      },
      {
        command_id: "cmd-wi-1",
        type: "update_work_item",
        target_id: "T1-P0-01",
        target_version: "v1",
        payload: { item_id: "T1-P0-01", status: "done" },
      },
    ];

    for (const c of cases) {
      const res = await worker.fetch(
        new Request("https://cyborgshadow.com/admin/api/commands", {
          method: "POST",
          headers,
          body: JSON.stringify(c),
        }),
        env
      );
      assert.equal(res.status, 200, c.type);
      const j = await res.json();
      assert.equal(j.ok, true);
      assert.equal(j.synced, "github");
      assert.equal(j.command_id, c.command_id);
    }

    assert.equal(savedRecords.length, 3);
    assert.equal(savedRecords[0].type, "log_playtest");
    assert.equal(savedRecords[0].payload.status, "in_progress");
    assert.equal(savedRecords[1].type, "resolve_prd_decision");
    assert.equal(savedRecords[1].payload.chosen, "brand_6_curios");
    assert.equal(savedRecords[2].type, "update_work_item");
    assert.equal(savedRecords[2].payload.status, "done");
    assert.ok(deletedUrls.includes("https://cyborgshadow.com/admin/api/views/qa"));
    assert.ok(deletedUrls.includes("https://cyborgshadow.com/admin/api/views/review"));
    assert.ok(deletedUrls.includes("https://cyborgshadow.com/admin/api/views/pulse"));
  } finally {
    globalThis.fetch = prevFetch;
    globalThis.caches = prevCaches;
  }
});

test("POST /admin/api/commands accepts pin_comment with normalized { x, y, note } payload and validates bounds", async () => {
  const prevFetch = globalThis.fetch;
  const prevCaches = globalThis.caches;
  const cmdPath = currentMonthPath();
  let savedRecord = null;
  const deletedUrls = [];

  globalThis.caches = {
    default: {
      match: async () => undefined,
      put: async () => {},
      delete: async (req) => {
        deletedUrls.push(req.url);
        return true;
      },
    },
  };
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith(`/contents/${cmdPath}`)) {
      if (!init?.method || init.method === "GET") {
        return new Response("Not Found", { status: 404 });
      }
      if (init.method === "PUT") {
        const body = JSON.parse(init.body);
        const line = Buffer.from(body.content, "base64").toString("utf8").trim().split("\n").pop();
        savedRecord = JSON.parse(line);
        return Response.json({ content: { name: cmdPath } }, { status: 200 });
      }
    }
    throw new Error("unexpected fetch " + url);
  };

  try {
    const headers = await authedHeaders({ "Content-Type": "application/json", Origin: "https://cyborgshadow.com" });

    // Reject out-of-bounds or empty-note pin_comment payloads
    for (const badPayload of [
      { x: 1.5, y: 0.5, note: "bad x" },
      { x: 0.42, y: -0.1, note: "bad y" },
      { x: 0.42, y: 0.68, note: "   " },
    ]) {
      const badRes = await worker.fetch(
        new Request("https://cyborgshadow.com/admin/api/commands", {
          method: "POST",
          headers,
          body: JSON.stringify({
            command_id: "cmd-pin-bad",
            type: "pin_comment",
            target_id: "asset:Studio/canon/story_art/game1/story_intro1.png",
            target_version: "v1",
            payload: badPayload,
          }),
        }),
        env
      );
      assert.equal(badRes.status, 400);
    }

    const res = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({
          command_id: "cmd-pin-1",
          type: "pin_comment",
          target_id: "asset:Studio/canon/story_art/game1/story_intro1.png",
          target_version: "v1",
          payload: { x: 0.4215, y: 0.6803, note: "Brighten the carbide lamp rim light here" },
        }),
      }),
      env
    );
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.equal(j.synced, "github");
    assert.equal(j.command_id, "cmd-pin-1");
    assert.equal(savedRecord.type, "pin_comment");
    assert.equal(savedRecord.target_id, "asset:Studio/canon/story_art/game1/story_intro1.png");
    assert.deepEqual(savedRecord.payload, {
      x: 0.4215,
      y: 0.6803,
      note: "Brighten the carbide lamp rim light here",
    });
    assert.ok(deletedUrls.includes("https://cyborgshadow.com/admin/api/views/review"));
    assert.ok(deletedUrls.includes("https://cyborgshadow.com/admin/api/views/world"));
  } finally {
    globalThis.fetch = prevFetch;
    globalThis.caches = prevCaches;
  }
});

test("POST /admin/api/commands accepts pin_comment with optional finite t_sec >= 0 and rejects negative t_sec", async () => {
  const prevFetch = globalThis.fetch;
  const cmdPath = currentMonthPath();
  let savedRecord = null;

  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith(`/contents/${cmdPath}`)) {
      if (!init?.method || init.method === "GET") {
        return new Response("Not Found", { status: 404 });
      }
      if (init.method === "PUT") {
        const body = JSON.parse(init.body);
        const line = Buffer.from(body.content, "base64").toString("utf8").trim().split("\n").pop();
        savedRecord = JSON.parse(line);
        return Response.json({ content: { name: cmdPath } }, { status: 200 });
      }
    }
    throw new Error("unexpected fetch " + url);
  };

  try {
    const headers = await authedHeaders({ "Content-Type": "application/json", Origin: "https://cyborgshadow.com" });

    for (const badTSec of [-1, -0.01, "14.32", null === undefined ? NaN : "bad"]) {
      const badRes = await worker.fetch(
        new Request("https://cyborgshadow.com/admin/api/commands", {
          method: "POST",
          headers,
          body: JSON.stringify({
            command_id: "cmd-vpin-bad",
            type: "pin_comment",
            target_id: "video:t2_t3_gameplay_showcase",
            target_version: "v1",
            payload: { x: 0.5, y: 0.5, t_sec: badTSec, note: "bad t_sec" },
          }),
        }),
        env
      );
      assert.equal(badRes.status, 400);
    }

    const res = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({
          command_id: "cmd-vpin-1",
          type: "pin_comment",
          target_id: "video:t2_t3_gameplay_showcase",
          target_version: "v1",
          payload: { x: 0.6125, y: 0.441, t_sec: 14.32, note: "Tighten rock-hit camera shake here" },
        }),
      }),
      env
    );
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.equal(j.synced, "github");
    assert.equal(j.command_id, "cmd-vpin-1");
    assert.equal(savedRecord.type, "pin_comment");
    assert.deepEqual(savedRecord.payload, {
      x: 0.6125,
      y: 0.441,
      t_sec: 14.32,
      note: "Tighten rock-hit camera shake here",
    });
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("POST /admin/api/commands accepts set_game_paused and validates payload", async () => {
  const prevFetch = globalThis.fetch;
  const cmdPath = currentMonthPath();
  let savedRecord = null;
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith(`/contents/${cmdPath}`)) {
      if (!init?.method || init.method === "GET") {
        return new Response("Not Found", { status: 404 });
      }
      if (init.method === "PUT") {
        const putBody = JSON.parse(init.body);
        const decoded = Buffer.from(putBody.content, "base64").toString("utf8").trim().split("\n");
        savedRecord = JSON.parse(decoded[decoded.length - 1]);
        return Response.json({ content: { name: cmdPath } }, { status: 201 });
      }
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders({
      "Content-Type": "application/json",
      Origin: "https://cyborgshadow.com",
      "Sec-Fetch-Site": "same-origin",
    });
    for (const bad of [
      { game: "tc-3d", paused: "yes" },
      { game: "unknown-game", paused: true },
      {},
    ]) {
      const badRes = await worker.fetch(
        new Request("https://cyborgshadow.com/admin/api/commands", {
          method: "POST",
          headers,
          body: JSON.stringify({ command_id: "cmd-pause-bad", type: "set_game_paused", target_id: "tc-3d", payload: bad }),
        }),
        env
      );
      assert.equal(badRes.status, 400);
    }
    const okRes = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({ command_id: "cmd-pause-1", type: "set_game_paused", target_id: "tc-3d", payload: { game: "tc-3d", paused: true } }),
      }),
      env
    );
    assert.equal(okRes.status, 200);
    const j = await okRes.json();
    assert.equal(j.ok, true);
    assert.equal(savedRecord.type, "set_game_paused");
    assert.deepEqual(savedRecord.payload, { game: "tc-3d", paused: true });
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("GET /admin/api/views/pulse surfaces 404 when DATA_REPO lacks views/pulse.json and 503 when DATA_REPO unset", async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/contents/views/pulse.json")) {
      return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders();
    const r404 = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/pulse", { headers }), env);
    assert.equal(r404.status, 404);

    const brokenEnv = { ...env, DATA_REPO: "" };
    const bSess = await makeSession(brokenEnv, 4975019);
    const r503 = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/views/pulse", { headers: { Cookie: `cs_admin=${bSess}` } }),
      brokenEnv
    );
    assert.equal(r503.status, 503);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("Underscore slugs in devlogs/PRDs, sharded game views, registry view, t5/t6 pause, SUBMIT_SPEC, and inbox fast-path work", async () => {
  const prevFetch = globalThis.fetch;
  const inboxPuts = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.endsWith("/contents/views/devlogs/copy-draft-continuity_gaps_remaining_proposal.json")) {
      return new Response(JSON.stringify({ slug: "copy-draft-continuity_gaps_remaining_proposal", markdown: "# Draft" }), { status: 200 });
    }
    if (u.endsWith("/contents/views/games/t5.json")) {
      return new Response(JSON.stringify({ key: "t5", pct: 0, wbs: { nodes: [], edges: [] } }), { status: 200 });
    }
    if (u.endsWith("/contents/views/registry.json")) {
      return new Response(JSON.stringify({ schema_version: 1, active_ship_focus: "t1", games: [] }), { status: 200 });
    }
    if (u.includes("/contents/commands/inbox/") && init?.method === "PUT") {
      inboxPuts.push({ url: u, body: JSON.parse(init.body) });
      return Response.json({ content: { path: u } }, { status: 201 });
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders({
      "Content-Type": "application/json",
      Origin: "https://cyborgshadow.com",
    });

    const devRes = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/devlogs/copy-draft-continuity_gaps_remaining_proposal", { headers }),
      env
    );
    assert.equal(devRes.status, 200);
    assert.equal((await devRes.json()).slug, "copy-draft-continuity_gaps_remaining_proposal");

    const gameRes = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/games/t5", { headers }), env);
    assert.equal(gameRes.status, 200);
    assert.equal((await gameRes.json()).key, "t5");

    const regRes = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/registry", { headers }), env);
    assert.equal(regRes.status, 200);

    // t5/t6 game tokens + prefer_inbox single-PUT zero-conflict fast path
    const pauseT5 = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({
          command_id: "cmd-t5-pause",
          type: "set_game_paused",
          target_id: "t5",
          prefer_inbox: true,
          payload: { game: "t5", paused: true },
        }),
      }),
      env
    );
    assert.equal(pauseT5.status, 200);
    assert.equal((await pauseT5.json()).mode, "inbox");

    // SUBMIT_SPEC validation & inbox persistence
    const badSpec = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({
          command_id: "cmd-spec-empty",
          type: "SUBMIT_SPEC",
          target_id: "t5",
          prefer_inbox: true,
          payload: { game: "t5", markdown: "   " },
        }),
      }),
      env
    );
    assert.equal(badSpec.status, 400);

    const okSpec = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({
          command_id: "cmd-spec-t5",
          type: "SUBMIT_SPEC",
          target_id: "t5",
          prefer_inbox: true,
          payload: { game: "t5", title: "T5 Scope", markdown: "- Core loop\n- 10 languages", compile_game: true },
        }),
      }),
      env
    );
    assert.equal(okSpec.status, 200);
    assert.equal(inboxPuts.length, 2);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("GET /admin/api/commands?include_prev=1 merges previous month JSONL + commands/inbox/*.json with dedupe", async () => {
  const prevFetch = globalThis.fetch;
  const currPath = currentMonthPath();
  const d = new Date();
  const prevMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const prevPath = `commands/${prevMonth}.jsonl`;

  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith(`/contents/${prevPath}`)) {
      return new Response(JSON.stringify({ command_id: "dec-1", type: "APPROVE", target_id: "story_intro1" }) + "\n", { status: 200 });
    }
    if (u.endsWith(`/contents/${currPath}`)) {
      return new Response("Not Found", { status: 404 });
    }
    if (u.endsWith("/contents/commands/inbox")) {
      return Response.json([{ type: "file", name: "20270101_inbox1.json" }]);
    }
    if (u.endsWith("/contents/commands/inbox/20270101_inbox1.json")) {
      return new Response(JSON.stringify({ command_id: "jan-inbox-1", type: "pin_comment", target_id: "story_intro2" }), { status: 200 });
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const headers = await authedHeaders();
    const res = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands?include_prev=1", { headers }),
      env
    );
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.deepEqual(j.commands.map((c) => c.command_id), ["dec-1", "jan-inbox-1"]);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("POST /admin/api/commands validates and accepts SET_MARKETING_STAGE lifecycle toggles and controlled spoiler overrides", async () => {
  const prevFetch = globalThis.fetch;
  const inboxPuts = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("/contents/commands/inbox/") && init && init.method === "PUT") {
      inboxPuts.push(JSON.parse(init.body));
      return Response.json({ content: { sha: "oksha" } }, { status: 201 });
    }
    throw new Error("unexpected fetch " + u);
  };
  try {
    const headers = await authedHeaders({ "Content-Type": "application/json" });
    const badStage = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({
          command_id: "cmd-mkt-bad",
          type: "SET_MARKETING_STAGE",
          target_id: "t2",
          prefer_inbox: true,
          payload: { game: "t2", stage: "bogus_stage" },
        }),
      }),
      env
    );
    assert.equal(badStage.status, 400);

    const okStage = await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers,
        body: JSON.stringify({
          command_id: "cmd-mkt-t2-teaser",
          type: "SET_MARKETING_STAGE",
          target_id: "t2",
          prefer_inbox: true,
          payload: { game: "t2", stage: "teaser", unlock_spoilers: ["valley hoist"] },
        }),
      }),
      env
    );
    assert.equal(okStage.status, 200);
    assert.equal(inboxPuts.length, 1);
    const decoded = JSON.parse(Buffer.from(inboxPuts[0].content, "base64").toString("utf8"));
    assert.equal(decoded.type, "SET_MARKETING_STAGE");
    assert.equal(decoded.payload.stage, "teaser");
    assert.deepEqual(decoded.payload.unlock_spoilers, ["valley hoist"]);
  } finally {
    globalThis.fetch = prevFetch;
  }
});
