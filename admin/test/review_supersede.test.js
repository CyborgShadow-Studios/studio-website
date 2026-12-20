import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const APP_JS_PATH = path.resolve(import.meta.dirname, "..", "public", "admin", "app.js");
const APP_SRC = fs.readFileSync(APP_JS_PATH, "utf8");

function extractFunction(src, name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Could not find function ${name} in app.js`);
  let depth = 0;
  let inBrace = false;
  for (let i = start; i < src.length; i += 1) {
    const ch = src[i];
    if (ch === "{") {
      depth += 1;
      inBrace = true;
    } else if (ch === "}") {
      depth -= 1;
      if (inBrace && depth === 0) {
        return src.slice(start, i + 1);
      }
    }
  }
  throw new Error(`Unterminated function ${name}`);
}

const helperCtx = {};
vm.runInNewContext(
  `${extractFunction(APP_SRC, "toMs")}\n${extractFunction(APP_SRC, "isCommandSupersededByItem")}\nthis.toMs = toMs;\nthis.isCommandSupersededByItem = isCommandSupersededByItem;`,
  helperCtx
);
const { isCommandSupersededByItem } = helperCtx;

test("multi-stage APPROVE is superseded when a later stage resubmits with newer resubmitted_at (changed hash)", () => {
  const cmd = {
    type: "APPROVE",
    created_at: "2026-12-19T16:37:51.877Z",
    sync_state: "synced",
    payload: { version_hash: "573b9be1" },
  };
  const item = {
    id: "T1-P1-03",
    status: "needs_review",
    version_hash: "6723fb87",
    resubmitted_at: "2026-12-19T17:36:11Z",
  };
  assert.equal(isCommandSupersededByItem(cmd, item), true);
});

test("multi-stage APPROVE is superseded when Stage 2 keeps the same primary image version_hash but has newer resubmitted_at", () => {
  const cmd = {
    type: "APPROVE",
    created_at: "2026-12-19T16:38:57.991Z",
    sync_state: "synced",
    payload: { version_hash: "3949691d" },
  };
  const item = {
    id: "T1-P2-02",
    status: "needs_review",
    version_hash: "3949691d",
    resubmitted_at: "2026-12-19T17:40:49Z",
  };
  assert.equal(isCommandSupersededByItem(cmd, item), true);
});

test("multi-stage APPROVE with target_version v1 is superseded when a later stage resubmits", () => {
  const cmd = {
    type: "APPROVE",
    created_at: "2026-12-20T05:19:40.465Z",
    sync_state: "synced",
    target_version: "v1",
  };
  const item = {
    id: "T1-P1-06",
    status: "needs_review",
    version_hash: "65cde86d",
    resubmitted_at: "2026-12-20T05:26:19Z",
  };
  assert.equal(isCommandSupersededByItem(cmd, item), true);
});

test("fresh APPROVE clicked AFTER resubmitted_at is NOT superseded (optimistic/durable overlay works)", () => {
  const cmd = {
    type: "APPROVE",
    created_at: "2026-12-20T06:30:00.123Z",
    sync_state: "synced",
    payload: { version_hash: "65cde86d" },
  };
  const item = {
    id: "T1-P1-06",
    status: "needs_review",
    version_hash: "65cde86d",
    resubmitted_at: "2026-12-20T05:26:19Z",
  };
  assert.equal(isCommandSupersededByItem(cmd, item), false);
});

test("in-flight saving command is NEVER superseded even while resubmitted_at exists", () => {
  const cmd = {
    type: "APPROVE",
    created_at: "2026-12-20T05:00:00.000Z",
    sync_state: "saving",
    payload: { version_hash: "oldhash" },
  };
  const item = {
    id: "T1-P1-06",
    status: "needs_review",
    version_hash: "newhash",
    resubmitted_at: "2026-12-20T05:26:19Z",
  };
  assert.equal(isCommandSupersededByItem(cmd, item), false);
});

test("same-second ISO timestamp comparison uses epoch ms so cmdTs with .991Z beats resubTs without ms", () => {
  const cmd = {
    type: "APPROVE",
    created_at: "2026-12-20T05:26:19.991Z",
    sync_state: "synced",
    payload: { version_hash: "65cde86d" },
  };
  const item = {
    id: "T1-P1-06",
    status: "needs_review",
    version_hash: "65cde86d",
    resubmitted_at: "2026-12-20T05:26:19Z",
  };
  assert.equal(isCommandSupersededByItem(cmd, item), false);
});
