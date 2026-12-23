import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");
const APP_JS = fs.readFileSync(path.join(ROOT, "public", "admin", "app.js"), "utf8");
const INDEX_HTML = fs.readFileSync(path.join(ROOT, "public", "admin", "index.html"), "utf8");

function extractFunction(src, name) {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Could not find function ${name} in public/admin/app.js`);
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

test("Mark Done visibility allows only brandon-owned or pending_review non-done items", () => {
  const ctx = {};
  vm.runInNewContext(
    `${extractFunction(APP_JS, "canMarkWorkItemDone")}\nthis.canMarkWorkItemDone = canMarkWorkItemDone;`,
    ctx
  );
  const { canMarkWorkItemDone } = ctx;

  assert.equal(canMarkWorkItemDone({ owner: "brandon", status: "todo" }), true);
  assert.equal(canMarkWorkItemDone({ owner: "brandon", status: "blocked" }), true);
  assert.equal(canMarkWorkItemDone({ owner: "studio_ai", status: "pending_review" }), true);
  assert.equal(canMarkWorkItemDone({ owner: "studio_ai", status: "todo" }), false);
  assert.equal(canMarkWorkItemDone({ owner: "studio_ai", status: "in_progress" }), false);
  assert.equal(canMarkWorkItemDone({ owner: "external", status: "blocked" }), false);
  assert.equal(canMarkWorkItemDone({ owner: "brandon", status: "done" }), false);
});

test("Agent-owned items display pipeline stage text instead of Mark Done", () => {
  const ctx = {};
  vm.runInNewContext(
    `${extractFunction(APP_JS, "formatWorkItemStageText")}\nthis.formatWorkItemStageText = formatWorkItemStageText;`,
    ctx
  );
  const { formatWorkItemStageText } = ctx;

  assert.equal(
    formatWorkItemStageText({
      pipeline_stages: ["copywriter", "build-engineer"],
      current_stage_index: 1,
      status: "in_progress",
    }),
    "Stage 2/2: build-engineer"
  );
  assert.equal(
    formatWorkItemStageText({
      pipeline_stages: ["copywriter", "build-engineer"],
      current_stage_index: 0,
      status: "todo",
    }),
    "Stage 1/2: copywriter"
  );
  assert.equal(
    formatWorkItemStageText({
      specialist: "release-manager",
      status: "todo",
    }),
    "Stage: release-manager (todo)"
  );
});

test("Work done evidence requires at least 12 non-whitespace characters", () => {
  const constMatch = APP_JS.match(/const WORK_DONE_EVIDENCE_MIN_LEN\s*=\s*\d+;/);
  assert.ok(constMatch, "WORK_DONE_EVIDENCE_MIN_LEN not found in public/admin/app.js");
  const ctx = {};
  vm.runInNewContext(
    `${constMatch[0]}\n${extractFunction(APP_JS, "isWorkDoneEvidenceValid")}\nthis.isWorkDoneEvidenceValid = isWorkDoneEvidenceValid;`,
    ctx
  );
  const { isWorkDoneEvidenceValid } = ctx;

  assert.equal(isWorkDoneEvidenceValid(""), false);
  assert.equal(isWorkDoneEvidenceValid("            "), false);
  assert.equal(isWorkDoneEvidenceValid("12345678901"), false);
  assert.equal(isWorkDoneEvidenceValid("  12345678901  "), false);
  assert.equal(isWorkDoneEvidenceValid("QA build v39"), true);
  assert.equal(isWorkDoneEvidenceValid("commit abc1234 verified"), true);
});

test("Mark Done evidence modal wiring, label, payload.evidence, and app.js ?v= bump are present", () => {
  assert.ok(INDEX_HTML.includes('id="work-done-modal"'), "work-done-modal missing from index.html");
  assert.ok(
    /<script src="\/admin\/app\.js\?v=(3[1-9]|[4-9]\d+)"><\/script>/.test(INDEX_HTML),
    "app.js ?v= query parameter must be bumped past v=30 in index.html"
  );
  assert.ok(APP_JS.includes("What proves this is done?"), "Evidence label missing from app.js");
  assert.ok(APP_JS.includes("openWorkDoneModal("), "openWorkDoneModal missing from app.js");
  assert.ok(
    /payload:\s*\{\s*item_id:\s*wid,\s*status:\s*"done",\s*evidence\s*\}/.test(APP_JS),
    "update_work_item must send payload.evidence with status"
  );
});
