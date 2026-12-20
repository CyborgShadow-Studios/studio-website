import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");
const APP_JS = fs.readFileSync(path.join(ROOT, "public", "admin", "app.js"), "utf8");
const WORKER_JS = fs.readFileSync(path.join(ROOT, "src", "index.js"), "utf8");

function extractSanitizeSlug() {
  const m = APP_JS.match(/function sanitizeSlug\(raw\)\s*\{[\s\S]*?\n\s*\}/);
  assert.ok(m, "sanitizeSlug function not found in public/admin/app.js");
  const ctx = {};
  vm.runInNewContext(`${m[0]}; this.sanitizeSlug = sanitizeSlug;`, ctx);
  return ctx.sanitizeSlug;
}

test("app.js sanitizeSlug preserves underscores emitted by publish_portal.py and matches Worker DEVLOG_SLUG_RE", () => {
  const sanitizeSlug = extractSanitizeSlug();
  const reMatch = WORKER_JS.match(/const DEVLOG_SLUG_RE\s*=\s*(\/[^/]+\/);/);
  assert.ok(reMatch, "DEVLOG_SLUG_RE not found in src/index.js");
  const workerRe = vm.runInNewContext(reMatch[1]);

  const samples = [
    "copy-draft-t3_p0_01_mayor_and_depot_dialogue",
    "copy-draft-t3_p0_02_dialogue_batch1",
    "copy-draft-t4_p2_01_hollowpine_gazette",
    "01-making-game-ore-feel-real",
    "review-copy-t1-p1-03",
  ];
  for (const s of samples) {
    const clean = sanitizeSlug(s);
    assert.equal(clean, s, `sanitizeSlug must not mangle ${s}`);
    assert.ok(workerRe.test(clean), `Worker DEVLOG_SLUG_RE must accept ${clean}`);
  }
  assert.equal(sanitizeSlug("  Copy/Draft..Foo_Bar!  "), "copy-draft-foo_bar");
});

test("Reader edit notes live outside #reader-scroll and never jump scrollTop to bottom", () => {
  const html = fs.readFileSync(path.join(ROOT, "public", "admin", "index.html"), "utf8");
  const scrollBlock = html.match(/<div class="reader-scroll" id="reader-scroll">[\s\S]*?<\/div>/);
  assert.ok(scrollBlock, "#reader-scroll block not found in index.html");
  assert.ok(
    !scrollBlock[0].includes("reader-feedback-wrap"),
    "#reader-feedback-wrap must NOT be nested inside #reader-scroll"
  );
  assert.ok(
    html.includes('id="reader-workspace"') && html.includes('id="reader-feedback-wrap"'),
    "Reader workspace split-pane structure must be present"
  );
  assert.ok(
    !APP_JS.includes("scrollEl.scrollTop = scrollEl.scrollHeight"),
    "app.js must not jump #reader-scroll to bottom when toggling Edit"
  );
  assert.ok(
    APP_JS.includes("preventScroll: true") && APP_JS.includes("alreadyMounted"),
    "app.js must preserve scroll position and textarea focus across background refreshes"
  );
});
