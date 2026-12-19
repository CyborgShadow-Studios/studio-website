import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { makeSession } from "../src/index.js";

function createMockD1() {
  let cmdSeq = 0;
  let jobSeq = 0;
  const commands = new Map();
  const dispatchJobs = new Map();
  const workItems = new Map();
  const portalViews = new Map();
  const portalKv = new Map();
  const mediaObjects = new Map();

  function normalizeSql(sql) {
    return String(sql || "").replace(/\s+/g, " ").trim();
  }

  function execStatement(rawSql, args) {
    const sql = normalizeSql(rawSql);

    if (sql.startsWith("SELECT body_json, etag FROM portal_views WHERE view_key =")) {
      const row = portalViews.get(String(args[0]));
      return { first: row ? { body_json: row.body_json, etag: row.etag } : null, results: row ? [row] : [] };
    }
    if (sql.startsWith("SELECT body_json FROM portal_views WHERE view_key =")) {
      const row = portalViews.get(String(args[0]));
      return { first: row ? { body_json: row.body_json } : null, results: row ? [row] : [] };
    }
    if (sql.startsWith("INSERT INTO portal_views")) {
      const [view_key, body_json, etag, updated_at] = args;
      portalViews.set(String(view_key), { view_key: String(view_key), body_json: String(body_json), etag: String(etag), updated_at: String(updated_at) });
      return { first: null, results: [] };
    }
    if (sql.startsWith("SELECT COUNT(*) AS cnt FROM portal_views")) {
      const row = { cnt: portalViews.size };
      return { first: row, results: [row] };
    }

    if (sql.startsWith("INSERT INTO work_items")) {
      const [
        id, game, wbs, wave, pillar, priority, horizon, owner,
        specialist, status, title, review_round, current_stage_index,
        blocked_by_json, item_json, updated_at,
      ] = args;
      workItems.set(String(id), {
        id: String(id), game, wbs, wave, pillar, priority, horizon, owner,
        specialist, status, title, review_round, current_stage_index,
        blocked_by_json, item_json, updated_at,
      });
      return { first: null, results: [] };
    }
    if (sql.startsWith("UPDATE work_items SET status =")) {
      const [status, updated_at, id] = args;
      const w = workItems.get(String(id));
      if (w) {
        w.status = status;
        w.updated_at = updated_at;
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("SELECT COUNT(*) AS cnt FROM work_items")) {
      const row = { cnt: workItems.size };
      return { first: row, results: [row] };
    }

    if (sql.startsWith("INSERT OR IGNORE INTO commands")) {
      const command_id = String(args[0]);
      if (!commands.has(command_id)) {
        cmdSeq += 1;
        if (args.length === 7) {
          const [, type, target_id, target_version, payload_json, actor, created_at] = args;
          commands.set(command_id, {
            seq: cmdSeq, command_id, type, target_id, target_version, payload_json, actor, created_at,
            status: "queued", lease_owner: null, lease_expires_at: 0, attempts: 0, max_attempts: 5, last_error: null, acked_at: null,
          });
        } else {
          const [, type, target_id, target_version, payload_json, actor, created_at, status, acked_at] = args;
          commands.set(command_id, {
            seq: cmdSeq, command_id, type, target_id, target_version, payload_json, actor, created_at,
            status, lease_owner: null, lease_expires_at: 0, attempts: 0, max_attempts: 5, last_error: null, acked_at,
          });
        }
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("SELECT seq, command_id, type, target_id, target_version, payload_json, actor, created_at, status FROM commands ORDER BY seq ASC")) {
      const rows = [...commands.values()].sort((a, b) => a.seq - b.seq);
      return { first: rows[0] || null, results: rows };
    }
    if (sql.startsWith("SELECT status, COUNT(*) AS cnt FROM commands GROUP BY status")) {
      const counts = new Map();
      for (const c of commands.values()) counts.set(c.status, (counts.get(c.status) || 0) + 1);
      const rows = [...counts.entries()].map(([status, cnt]) => ({ status, cnt }));
      return { first: rows[0] || null, results: rows };
    }
    if (sql.startsWith("UPDATE commands SET status = 'dead_letter'") && sql.includes("attempts >= max_attempts")) {
      const nowMs = Number(args[0]);
      for (const c of commands.values()) {
        if (c.status === "leased" && c.lease_expires_at <= nowMs && c.attempts >= c.max_attempts) {
          c.status = "dead_letter";
          c.last_error = c.last_error || "Lease expired after max_attempts";
        }
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("SELECT seq, command_id, type, target_id, target_version, payload_json, actor, created_at, attempts, max_attempts FROM commands WHERE status = 'queued'")) {
      const [nowMs, limit] = [Number(args[0]), Number(args[1])];
      const rows = [...commands.values()]
        .filter((c) => c.status === "queued" || (c.status === "leased" && c.lease_expires_at <= nowMs))
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit)
        .map((c) => ({ ...c }));
      return { first: rows[0] || null, results: rows };
    }
    if (sql.startsWith("UPDATE commands SET status = 'leased'")) {
      const [workerId, leaseExpires, commandId] = args;
      const c = commands.get(String(commandId));
      if (c) {
        c.status = "leased";
        c.lease_owner = String(workerId);
        c.lease_expires_at = Number(leaseExpires);
        c.attempts += 1;
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("UPDATE commands SET lease_expires_at =")) {
      const [leaseExpires, commandId] = args;
      const c = commands.get(String(commandId));
      if (c && c.status === "leased") c.lease_expires_at = Number(leaseExpires);
      return { first: null, results: [] };
    }
    if (sql.startsWith("UPDATE commands SET status = 'acked'")) {
      const [nowIso, commandId] = args;
      const c = commands.get(String(commandId));
      if (c) {
        c.status = "acked";
        c.acked_at = String(nowIso);
        c.lease_expires_at = 0;
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("UPDATE commands SET status = 'dead_letter', last_error =")) {
      const [errTxt, commandId] = args;
      const c = commands.get(String(commandId));
      if (c) {
        c.status = "dead_letter";
        c.last_error = String(errTxt);
        c.lease_expires_at = 0;
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("UPDATE commands SET status = CASE WHEN attempts >= max_attempts")) {
      const [errTxt, commandId] = args;
      const c = commands.get(String(commandId));
      if (c) {
        c.status = c.attempts >= c.max_attempts ? "dead_letter" : "queued";
        c.last_error = String(errTxt);
        c.lease_expires_at = 0;
      }
      return { first: null, results: [] };
    }

    if (sql.startsWith("INSERT OR IGNORE INTO dispatch_jobs")) {
      const job_id = String(args[0]);
      if (!dispatchJobs.has(job_id)) {
        jobSeq += 1;
        if (args.length === 4) {
          const [, dedupe_key, payload_json, nowIso] = args;
          dispatchJobs.set(job_id, {
            seq: jobSeq, job_id, kind: "ingest_command", dedupe_key, game: "", specialist: "producer",
            priority: "P0", payload_json, status: "queued", lease_owner: null, lease_expires_at: 0,
            heartbeat_at: null, attempts: 0, max_attempts: 3, last_error: null, created_at: nowIso, updated_at: nowIso, acked_at: null,
          });
        } else {
          const [, kind, dedupe_key, game, specialist, priority, payload_json, max_attempts, nowIso] = args;
          dispatchJobs.set(job_id, {
            seq: jobSeq, job_id, kind, dedupe_key, game, specialist,
            priority, payload_json, status: "queued", lease_owner: null, lease_expires_at: 0,
            heartbeat_at: null, attempts: 0, max_attempts: Number(max_attempts || 3), last_error: null, created_at: nowIso, updated_at: nowIso, acked_at: null,
          });
        }
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("SELECT job_id FROM dispatch_jobs WHERE dedupe_key =")) {
      const dk = String(args[0]);
      const hit = [...dispatchJobs.values()].find((j) => j.dedupe_key === dk && (j.status === "queued" || j.status === "leased"));
      return { first: hit ? { job_id: hit.job_id } : null, results: hit ? [{ job_id: hit.job_id }] : [] };
    }
    if (sql.startsWith("SELECT status, COUNT(*) AS cnt FROM dispatch_jobs GROUP BY status")) {
      const counts = new Map();
      for (const j of dispatchJobs.values()) counts.set(j.status, (counts.get(j.status) || 0) + 1);
      const rows = [...counts.entries()].map(([status, cnt]) => ({ status, cnt }));
      return { first: rows[0] || null, results: rows };
    }
    if (sql.startsWith("UPDATE dispatch_jobs SET status = 'dead_letter'") && sql.includes("attempts >= max_attempts")) {
      const [nowMs, nowIso] = [Number(args[0]), String(args[1])];
      for (const j of dispatchJobs.values()) {
        if (j.status === "leased" && j.lease_expires_at <= nowMs && j.attempts >= j.max_attempts) {
          j.status = "dead_letter";
          j.updated_at = nowIso;
          j.last_error = j.last_error || "Lease expired after max_attempts";
        }
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("SELECT seq, job_id, kind, dedupe_key, game, specialist, priority, payload_json, attempts, max_attempts, created_at FROM dispatch_jobs")) {
      const [nowMs, limit] = [Number(args[0]), Number(args[1])];
      const rows = [...dispatchJobs.values()]
        .filter((j) => j.kind !== "ingest_command" && (j.status === "queued" || (j.status === "leased" && j.lease_expires_at <= nowMs)))
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit)
        .map((j) => ({ ...j }));
      return { first: rows[0] || null, results: rows };
    }
    if (sql.startsWith("UPDATE dispatch_jobs SET status = 'leased'")) {
      const [workerId, leaseExpires, nowIso, jobId] = args;
      const j = dispatchJobs.get(String(jobId));
      if (j) {
        j.status = "leased";
        j.lease_owner = String(workerId);
        j.lease_expires_at = Number(leaseExpires);
        j.heartbeat_at = String(nowIso);
        j.updated_at = String(nowIso);
        j.attempts += 1;
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("UPDATE dispatch_jobs SET lease_expires_at =")) {
      const [leaseExpires, nowIso, jobId] = args;
      const j = dispatchJobs.get(String(jobId));
      if (j && j.status === "leased") {
        j.lease_expires_at = Number(leaseExpires);
        j.heartbeat_at = String(nowIso);
        j.updated_at = String(nowIso);
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("UPDATE dispatch_jobs SET status = 'acked'")) {
      const [nowIso, jobId] = args;
      const j = dispatchJobs.get(String(jobId));
      if (j) {
        j.status = "acked";
        j.acked_at = String(nowIso);
        j.updated_at = String(nowIso);
        j.lease_expires_at = 0;
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("UPDATE dispatch_jobs SET status = 'dead_letter', last_error =")) {
      const [errTxt, nowIso, jobId] = args;
      const j = dispatchJobs.get(String(jobId));
      if (j) {
        j.status = "dead_letter";
        j.last_error = String(errTxt);
        j.updated_at = String(nowIso);
        j.lease_expires_at = 0;
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("UPDATE dispatch_jobs SET status = CASE WHEN attempts >= max_attempts")) {
      const [errTxt, nowIso, jobId] = args;
      const j = dispatchJobs.get(String(jobId));
      if (j) {
        j.status = j.attempts >= j.max_attempts ? "dead_letter" : "queued";
        j.last_error = String(errTxt);
        j.updated_at = String(nowIso);
        j.lease_expires_at = 0;
      }
      return { first: null, results: [] };
    }

    if (sql.startsWith("INSERT INTO portal_kv")) {
      if (sql.includes("'last_command_at'")) {
        portalKv.set("last_command_at", { k: "last_command_at", v_json: String(args[0]), updated_at: String(args[1]) });
      } else if (sql.includes("'daemon_heartbeat'")) {
        portalKv.set("daemon_heartbeat", { k: "daemon_heartbeat", v_json: String(args[0]), updated_at: String(args[1]) });
      } else if (sql.includes("'queue_last_delivery'")) {
        portalKv.set("queue_last_delivery", { k: "queue_last_delivery", v_json: String(args[0]), updated_at: String(args[1]) });
      } else {
        portalKv.set(String(args[0]), { k: String(args[0]), v_json: String(args[1]), updated_at: String(args[2]) });
      }
      return { first: null, results: [] };
    }
    if (sql.startsWith("SELECT v_json, updated_at FROM portal_kv WHERE k = 'daemon_heartbeat'")) {
      const row = portalKv.get("daemon_heartbeat") || null;
      return { first: row, results: row ? [row] : [] };
    }

    if (sql.startsWith("INSERT INTO media_objects")) {
      const [r2_key, content_type, size_bytes, sha256, cache_control, uploaded_at] = args;
      mediaObjects.set(String(r2_key), {
        r2_key: String(r2_key), content_type: String(content_type),
        size_bytes: Number(size_bytes), sha256: String(sha256), cache_control: String(cache_control), uploaded_at: String(uploaded_at),
      });
      return { first: null, results: [] };
    }
    if (sql.startsWith("SELECT r2_key, sha256, size_bytes FROM media_objects")) {
      const rows = [...mediaObjects.values()];
      return { first: rows[0] || null, results: rows };
    }
    if (sql.startsWith("SELECT COUNT(*) AS cnt FROM media_objects")) {
      const row = { cnt: mediaObjects.size };
      return { first: row, results: [row] };
    }
    if (sql.startsWith("DELETE FROM media_objects WHERE r2_key =")) {
      mediaObjects.delete(String(args[0]));
      return { first: null, results: [] };
    }

    throw new Error("Unmocked SQL in test harness: " + sql);
  }

  function makePrepared(rawSql, boundArgs = []) {
    return {
      bind(...args) {
        return makePrepared(rawSql, args);
      },
      async first() {
        return execStatement(rawSql, boundArgs).first;
      },
      async all() {
        return { results: execStatement(rawSql, boundArgs).results };
      },
      async run() {
        execStatement(rawSql, boundArgs);
        return { success: true };
      },
      _execSync() {
        return execStatement(rawSql, boundArgs);
      },
    };
  }

  return {
    _state: { commands, dispatchJobs, workItems, portalViews, portalKv, mediaObjects },
    prepare(rawSql) {
      return makePrepared(rawSql);
    },
    async batch(stmts) {
      return stmts.map((s) => s._execSync());
    },
  };
}

function createMockR2() {
  const store = new Map();
  return {
    _store: store,
    async put(key, bytes, opts = {}) {
      const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      store.set(key, {
        bytes: buf,
        size: buf.byteLength,
        httpEtag: `W/"r2-${key}-${buf.byteLength}"`,
        httpMetadata: opts.httpMetadata || {},
        customMetadata: opts.customMetadata || {},
      });
    },
    async head(key) {
      const item = store.get(key);
      if (!item) return null;
      return {
        size: item.size,
        httpEtag: item.httpEtag,
        httpMetadata: item.httpMetadata,
        customMetadata: item.customMetadata,
      };
    },
    async get(key, opts = {}) {
      const item = store.get(key);
      if (!item) return null;
      let slice = item.bytes;
      if (opts.range && typeof opts.range.offset === "number") {
        slice = item.bytes.slice(opts.range.offset, opts.range.offset + opts.range.length);
      }
      return {
        body: slice,
        size: slice.byteLength,
        httpEtag: item.httpEtag,
        httpMetadata: item.httpMetadata,
        customMetadata: item.customMetadata,
      };
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

function createMockQueue() {
  const sent = [];
  return {
    sent,
    async send(msg) {
      sent.push(msg);
    },
  };
}

const DAEMON_TOKEN = "d".repeat(64);

function makeCfEnv() {
  return {
    ORIGIN: "https://cyborgshadow.com",
    ALLOWED_GITHUB_IDS: "4975019",
    GITHUB_CLIENT_ID: "cid",
    GITHUB_CLIENT_SECRET: "csecret",
    SESSION_SECRET: "s".repeat(40),
    DAEMON_TOKEN,
    DB: createMockD1(),
    MEDIA_BUCKET: createMockR2(),
    JOBS_QUEUE: createMockQueue(),
    ASSETS: {
      fetch: async (req) => new Response("asset:" + new URL(req.url).pathname, { status: 404 }),
    },
  };
}

const daemonHeaders = (extra = {}) => ({
  Authorization: `Bearer ${DAEMON_TOKEN}`,
  "Content-Type": "application/json",
  ...extra,
});

test("Daemon API enforces Bearer DAEMON_TOKEN and requires D1 binding", async () => {
  const env = makeCfEnv();
  const noAuth = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/daemon/health"), env);
  assert.equal(noAuth.status, 401);

  const badAuth = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/health", {
      headers: { Authorization: "Bearer wrong-token-value-123456" },
    }),
    env
  );
  assert.equal(badAuth.status, 401);

  const noDb = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/health", { headers: daemonHeaders() }),
    { ...env, DB: undefined }
  );
  assert.equal(noDb.status, 503);
});

test("D1 views, commands, Queue producer/consumer, and instant edge view projection work end-to-end without GitHub", async () => {
  const env = makeCfEnv();
  const sessionToken = await makeSession(env, 4975019);
  const cookie = `cs_admin=${sessionToken}`;

  // 1. Daemon pushes initial views + work items into D1
  const seedViewsRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/views", {
      method: "POST",
      headers: daemonHeaders(),
      body: JSON.stringify({
        views: {
          pulse: { counts: { review_pending: 2, unreplied_comments: 1 }, paused_games: [], studio: { needs_you: [{ id: "T1-SOC-UNREPLIED" }] } },
          pulse_studio: { counts: { review_pending: 2, unreplied_comments: 1 }, paused_games: [], studio: { needs_you: [{ id: "T1-SOC-UNREPLIED" }] } },
          registry: { active_focus: "tc-2d", paused_games: [], games: [{ id: "tc-2d", key: "t1", marketing_stage: "coming_soon" }] },
          review: {
            summary: { needs_review: 2, approved: 0, needs_changes: 0, open_decisions: 1 },
            items: [
              { id: "social_post_05", status: "needs_review", title: "Post 5" },
              { id: "art_tobin_01", status: "needs_review", title: "Tobin Portrait" },
            ],
            prd_decisions: [{ id: "dec-1", status: "open" }],
          },
          socials: {
            calendar: [{ id: "social_post_05", status: "Draft · Needs Review" }],
            devblogs: [{ review_id: "devblog_01", status: "pending_review" }],
            unreplied_count: 1,
            unreplied_first: [{ id: "ig-1", replied: false }],
          },
          qa: {
            summary: { open_flagged: 0, valid: 0, unreviewed: 1 },
            groups: [{ area: "Save", items: [{ id: "SV-01", status: "unreviewed" }] }],
            prd_work_items: { items: [{ id: "T1-P1-01", status: "todo" }] },
          },
          world: {
            asset_usage_items: [{ id: "capsule_main", uses: {} }],
          },
          "games/t1": { id: "tc-2d", completion_pct: 84 },
          "devlogs/01-ore": { slug: "01-ore", body_md: "# Ore" },
          "prds/prd_t1": { slug: "prd_t1", body_md: "# PRD" },
        },
        work_items: [{ id: "T1-P1-01", game: "tc-2d", title: "Save Envelope", status: "todo" }],
      }),
    }),
    env
  );
  assert.equal(seedViewsRes.status, 200);
  const seedViewsJson = await seedViewsRes.json();
  assert.equal(seedViewsJson.views_upserted, 10);
  assert.equal(seedViewsJson.work_items_upserted, 1);

  // 2. Portal reads view from D1 with ETag + 304 support
  const pulseRes1 = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/pulse", { headers: { Cookie: cookie } }), env);
  assert.equal(pulseRes1.status, 200);
  const pulseEtag = pulseRes1.headers.get("ETag");
  assert.ok(pulseEtag);
  const pulseRes304 = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/views/pulse", { headers: { Cookie: cookie, "If-None-Match": pulseEtag } }),
    env
  );
  assert.equal(pulseRes304.status, 304);

  // Sharded game, devlog, and PRD routes also serve directly from D1
  assert.equal((await worker.fetch(new Request("https://cyborgshadow.com/admin/api/games/t1", { headers: { Cookie: cookie } }), env)).status, 200);
  assert.equal((await worker.fetch(new Request("https://cyborgshadow.com/admin/api/devlogs/01-ore", { headers: { Cookie: cookie } }), env)).status, 200);
  assert.equal((await worker.fetch(new Request("https://cyborgshadow.com/admin/api/prds/prd_t1", { headers: { Cookie: cookie } }), env)).status, 200);

  // 3. Brandon approves social_post_05 -> mutates D1 commands + dispatch_jobs + JOBS_QUEUE + review/socials/pulse views immediately!
  const postCmd = (body) =>
    worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/commands", {
        method: "POST",
        headers: { Cookie: cookie, "Content-Type": "application/json", Origin: "https://cyborgshadow.com" },
        body: JSON.stringify(body),
      }),
      env
    );

  const approveRes = await postCmd({
    command_id: "cmd-approve-5",
    type: "APPROVE",
    target_id: "social_post_05",
    payload: { note: "Ship it" },
  });
  assert.equal(approveRes.status, 200);
  const approveJson = await approveRes.json();
  assert.equal(approveJson.synced, "d1");
  assert.equal(approveJson.mode, "d1_queue");
  assert.equal(env.JOBS_QUEUE.sent.length, 1);
  assert.equal(env.JOBS_QUEUE.sent[0].command_id, "cmd-approve-5");

  // COMMENT adds a note without flipping approved/needs_review into needs_changes
  await postCmd({
    command_id: "cmd-comment-1",
    type: "COMMENT",
    target_id: "art_tobin_01",
    payload: { note: "Check lantern glow" },
  });
  await postCmd({
    command_id: "cmd-pin-1",
    type: "pin_comment",
    target_id: "art_tobin_01",
    payload: { x: 0.25, y: 0.75, note: "Boot buckle" },
  });
  await postCmd({ command_id: "cmd-reply-1", type: "MARK_REPLIED", target_id: "ig-1", payload: {} });
  await postCmd({ command_id: "cmd-prio-1", type: "PIN_PRIORITY", target_id: "studio", payload: { title: "Demo Lock", game: "tc-2d" } });
  await postCmd({ command_id: "cmd-qa-1", type: "QA_VOTE", target_id: "SV-01", payload: { vote: "valid", note: "Verified" } });
  await postCmd({ command_id: "cmd-dec-1", type: "resolve_prd_decision", target_id: "dec-1", payload: { chosen: "opt_a" } });
  await postCmd({ command_id: "cmd-use-1", type: "toggle_asset_use", target_id: "capsule_main", payload: { slot: "store_capsule", value: true } });
  await postCmd({ command_id: "cmd-wi-1", type: "update_work_item", target_id: "T1-P1-01", payload: { status: "done" } });
  await postCmd({ command_id: "cmd-pause-1", type: "set_game_paused", target_id: "t1", payload: { game: "t1", paused: true } });
  await postCmd({ command_id: "cmd-focus-1", type: "SET_ACTIVE_FOCUS", target_id: "t2", payload: { game: "t2" } });
  await postCmd({ command_id: "cmd-mkt-1", type: "SET_MARKETING_STAGE", target_id: "t1", payload: { game: "t1", stage: "launch" } });

  // Verify instant D1 view projections
  const revAfter = await (await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/review", { headers: { Cookie: cookie } }), env)).json();
  assert.equal(revAfter.items.find((x) => x.id === "social_post_05").status, "approved");
  const artTobin = revAfter.items.find((x) => x.id === "art_tobin_01");
  assert.equal(artTobin.status, "needs_review");
  assert.equal(artTobin.note, "Check lantern glow");
  assert.equal(artTobin.pins.length, 1);
  assert.equal(revAfter.prd_decisions[0].status, "resolved");

  const socAfter = await (await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/socials", { headers: { Cookie: cookie } }), env)).json();
  assert.equal(socAfter.calendar[0].status, "Approved · Scheduled");
  assert.equal(socAfter.unreplied_count, 0);

  const pulseAfter = await (await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/pulse", { headers: { Cookie: cookie } }), env)).json();
  assert.equal(pulseAfter.counts.review_pending, 1);
  assert.equal(pulseAfter.counts.unreplied_comments, 0);
  assert.equal(pulseAfter.pinned_priority.title, "Demo Lock");
  assert.deepEqual(pulseAfter.paused_games, ["tc-2d"]);
  assert.equal(pulseAfter.active_focus, "tc-3d");

  const regAfter = await (await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/registry", { headers: { Cookie: cookie } }), env)).json();
  assert.equal(regAfter.games[0].marketing_stage, "launch");

  const qaAfter = await (await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/qa", { headers: { Cookie: cookie } }), env)).json();
  assert.equal(qaAfter.summary.valid, 1);
  assert.equal(qaAfter.prd_work_items.items[0].status, "done");

  const worldAfter = await (await worker.fetch(new Request("https://cyborgshadow.com/admin/api/views/world", { headers: { Cookie: cookie } }), env)).json();
  assert.equal(worldAfter.asset_usage_items[0].uses.store_capsule, true);

  // Verify GET /admin/api/commands returns D1 journal + ETag 304
  const cmdsRes = await worker.fetch(new Request("https://cyborgshadow.com/admin/api/commands", { headers: { Cookie: cookie } }), env);
  const cmdsJson = await cmdsRes.json();
  assert.equal(cmdsJson.source, "d1");
  assert.equal(cmdsJson.commands.length, 12);
  const cmds304 = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/commands", { headers: { Cookie: cookie, "If-None-Match": cmdsRes.headers.get("ETag") } }),
    env
  );
  assert.equal(cmds304.status, 304);

  // Verify Queue consumer records delivery and acks message
  let ackedCount = 0;
  await worker.queue(
    {
      queue: "cyborgshadow-portal-jobs",
      messages: [{ body: env.JOBS_QUEUE.sent[0], ack: () => { ackedCount += 1; }, retry: () => {} }],
    },
    env
  );
  assert.equal(ackedCount, 1);
  assert.ok(env.DB._state.portalKv.get("queue_last_delivery"));
});

test("Leased Queue lifecycle: enqueue dedupe, lease, heartbeat, retry, dead-letter, seed-commands, and health", async () => {
  const env = makeCfEnv();

  // Seed historical acked commands + 1 queued command
  const seedRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/seed-commands", {
      method: "POST",
      headers: daemonHeaders(),
      body: JSON.stringify({
        commands: [
          { command_id: "hist-1", type: "APPROVE", target_id: "old_1", status: "acked", created_at: "2026-12-01T00:00:00Z" },
          { command_id: "live-1", type: "APPROVE", target_id: "new_1", status: "queued", created_at: "2026-12-19T00:00:00Z" },
        ],
      }),
    }),
    env
  );
  assert.equal((await seedRes.json()).seeded, 2);

  // Enqueue background job with dedupe_key (second identical dedupe_key while queued is ignored)
  const enqRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/enqueue", {
      method: "POST",
      headers: daemonHeaders(),
      body: JSON.stringify({
        jobs: [
          { job_id: "job-sync-1", kind: "portal_sync", dedupe_key: "sync:portal", max_attempts: 2 },
          { job_id: "job-sync-2", kind: "portal_sync", dedupe_key: "sync:portal", max_attempts: 2 },
        ],
      }),
    }),
    env
  );
  assert.equal((await enqRes.json()).enqueued, 1);

  // First lease claims live-1 and job-sync-1
  const lease1 = await (
    await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/daemon/lease", {
        method: "POST",
        headers: daemonHeaders(),
        body: JSON.stringify({ worker_id: "home-pc", limit: 10, lease_ttl_ms: 60_000 }),
      }),
      env
    )
  ).json();
  assert.equal(lease1.commands.length, 1);
  assert.equal(lease1.commands[0].command_id, "live-1");
  assert.equal(lease1.jobs.length, 1);
  assert.equal(lease1.jobs[0].job_id, "job-sync-1");

  // Second immediate lease returns 0 because items are actively leased
  const lease2 = await (
    await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/daemon/lease", {
        method: "POST",
        headers: daemonHeaders(),
        body: JSON.stringify({ worker_id: "home-pc", limit: 10 }),
      }),
      env
    )
  ).json();
  assert.equal(lease2.commands.length, 0);
  assert.equal(lease2.jobs.length, 0);

  // Heartbeat extends lease and stores daemon_heartbeat
  const hbRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/heartbeat", {
      method: "POST",
      headers: daemonHeaders(),
      body: JSON.stringify({
        worker_id: "home-pc",
        command_ids: ["live-1"],
        job_ids: ["job-sync-1"],
        daemon_status: { pid: 1234, mode: "cloudflare_d1" },
      }),
    }),
    env
  );
  assert.equal(hbRes.status, 200);

  // Ack live-1 command, fail job-sync-1 once (requeues since attempts=1 < max_attempts=2)
  await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/ack", {
      method: "POST",
      headers: daemonHeaders(),
      body: JSON.stringify({
        ack_commands: ["live-1"],
        fail_jobs: [{ id: "job-sync-1", error: "transient timeout" }],
      }),
    }),
    env
  );

  // Lease again -> job-sync-1 comes back on attempt 2; fail it again -> transitions to dead_letter
  const lease3 = await (
    await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/daemon/lease", {
        method: "POST",
        headers: daemonHeaders(),
        body: JSON.stringify({ worker_id: "home-pc", limit: 10 }),
      }),
      env
    )
  ).json();
  assert.equal(lease3.commands.length, 0);
  assert.equal(lease3.jobs.length, 1);
  assert.equal(lease3.jobs[0].attempts, 2);

  await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/ack", {
      method: "POST",
      headers: daemonHeaders(),
      body: JSON.stringify({ fail_jobs: [{ id: "job-sync-1", error: "fatal failure" }] }),
    }),
    env
  );

  const health = await (
    await worker.fetch(new Request("https://cyborgshadow.com/admin/api/daemon/health", { headers: daemonHeaders() }), env)
  ).json();
  assert.equal(health.ok, true);
  assert.equal(health.commands.acked, 2);
  assert.equal(health.jobs.dead_letter, 1);
  assert.equal(health.heartbeat.mode, "cloudflare_d1");
});

test("R2 private media upload, manifest delta check, OAuth guard, ETag 304, HTTP 206 Range video scrubbing, and prune", async () => {
  const env = makeCfEnv();
  const sessionToken = await makeSession(env, 4975019);
  const cookie = `cs_admin=${sessionToken}`;

  const videoBytes = new Uint8Array(100);
  for (let i = 0; i < 100; i++) videoBytes[i] = i;

  // Upload MP4 via daemon API
  const putRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/media/thumbs/review_clip.mp4", {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${DAEMON_TOKEN}`,
        "Content-Type": "video/mp4",
        "X-Content-Sha256": "abc123sha",
      },
      body: videoBytes,
    }),
    env
  );
  assert.equal(putRes.status, 200);
  assert.equal((await putRes.json()).size_bytes, 100);

  // Path traversal rejected
  const badKeyRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/media/secret.txt", {
      method: "PUT",
      headers: { Authorization: `Bearer ${DAEMON_TOKEN}` },
      body: videoBytes,
    }),
    env
  );
  assert.equal(badKeyRes.status, 400);

  // Manifest lists uploaded object + sha256
  const manifest = await (
    await worker.fetch(
      new Request("https://cyborgshadow.com/admin/api/daemon/media-manifest", { method: "POST", headers: daemonHeaders() }),
      env
    )
  ).json();
  assert.equal(manifest.objects["thumbs/review_clip.mp4"].sha256, "abc123sha");

  // Anonymous request to /admin/thumbs/review_clip.mp4 is blocked with 401 login page
  const anonRes = await worker.fetch(new Request("https://cyborgshadow.com/admin/thumbs/review_clip.mp4"), env);
  assert.equal(anonRes.status, 401);

  // Authenticated full GET returns 200 + private immutable Cache-Control + Accept-Ranges
  const fullRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/thumbs/review_clip.mp4", { headers: { Cookie: cookie } }),
    env
  );
  assert.equal(fullRes.status, 200);
  assert.equal(fullRes.headers.get("Content-Type"), "video/mp4");
  assert.equal(fullRes.headers.get("Accept-Ranges"), "bytes");
  assert.equal(new Uint8Array(await fullRes.arrayBuffer()).byteLength, 100);

  // ETag If-None-Match returns 304
  const etag304 = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/thumbs/review_clip.mp4", {
      headers: { Cookie: cookie, "If-None-Match": fullRes.headers.get("ETag") },
    }),
    env
  );
  assert.equal(etag304.status, 304);

  // HTTP Range request returns 206 Partial Content with exact byte slice
  const rangeRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/thumbs/review_clip.mp4", {
      headers: { Cookie: cookie, Range: "bytes=10-29" },
    }),
    env
  );
  assert.equal(rangeRes.status, 206);
  assert.equal(rangeRes.headers.get("Content-Range"), "bytes 10-29/100");
  assert.equal(rangeRes.headers.get("Content-Length"), "20");
  const slice = new Uint8Array(await rangeRes.arrayBuffer());
  assert.equal(slice.byteLength, 20);
  assert.equal(slice[0], 10);
  assert.equal(slice[19], 29);

  // Out-of-bounds Range returns 416
  const badRange = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/thumbs/review_clip.mp4", {
      headers: { Cookie: cookie, Range: "bytes=500-600" },
    }),
    env
  );
  assert.equal(badRange.status, 416);

  // Prune deletes object from R2 + D1 catalog
  const pruneRes = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/api/daemon/media-prune", {
      method: "POST",
      headers: daemonHeaders(),
      body: JSON.stringify({ keys: ["thumbs/review_clip.mp4"] }),
    }),
    env
  );
  assert.equal((await pruneRes.json()).pruned, 1);
  const afterPrune = await worker.fetch(
    new Request("https://cyborgshadow.com/admin/thumbs/review_clip.mp4", { headers: { Cookie: cookie } }),
    env
  );
  assert.equal(afterPrune.status, 404);
});
