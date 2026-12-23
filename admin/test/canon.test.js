import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { makeSession } from "../src/index.js";

const saved = [];
const env = {
  ORIGIN: "https://cyborgshadow.com", ALLOWED_GITHUB_IDS: "4975019,6351217", GITHUB_CLIENT_ID: "cid", GITHUB_CLIENT_SECRET: "csecret", SESSION_SECRET: "s".repeat(40),
  DATA_REPO: "CyborgShadow-Studios/studio-portal-data", DATA_TOKEN: "tok",
  ASSETS: { fetch: async () => new Response("asset") },
};
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (init.method === "PUT") { saved.push(url); return Response.json({}, { status: 201 }); }
  if (url.endsWith("/contents/views/canon.json")) return new Response(JSON.stringify({ graph: { schema_version: 1 }, requests: [] }), { headers: { ETag: '"1"' } });
  throw new Error("unexpected fetch " + url);
};
const cookie = async (uid) => { const c = await makeSession(env, uid); return c.startsWith("cs_admin=") ? c.split(";")[0] : `cs_admin=${c}`; };
const answer = async (uid, payload) => worker.fetch(new Request("https://cyborgshadow.com/admin/api/commands", {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: "https://cyborgshadow.com", ...(uid ? { Cookie: await cookie(uid) } : {}) },
  body: JSON.stringify({ command_id: "c-" + Math.random(), type: "ANSWER_CANON", target_id: "cr-1", prefer_inbox: true, payload }),
}), env);

test("the world graph is never served without signing in", async () => {
  const r = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/canon"), env);
  assert.equal(r.status, 401);
  assert.doesNotMatch(await r.text(), /graph/);
  assert.equal((await worker.fetch(new Request("https://cyborgshadow.com/admin/canon.js"), env)).status, 401);
});

test("both people who can sign in can read it", async () => {
  for (const uid of [4975019, 6351217]) {
    const r = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/canon", { headers: { Cookie: await cookie(uid) } }), env);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).graph.schema_version, 1);
  }
});

test("only Brandon can answer, and only yes or no", async () => {
  assert.equal((await answer(null, { choice: "yes" })).status, 401);
  assert.equal((await answer(6351217, { choice: "yes" })).status, 403);
  for (const bad of [undefined, {}, { choice: "maybe" }, { choice: "yes", note: 5 }]) assert.equal((await answer(4975019, bad)).status, 400);
  assert.equal(saved.length, 0);
  assert.equal((await answer(4975019, { choice: "no", note: "keep it" })).status, 200);
  assert.equal(saved.length, 1);
});
