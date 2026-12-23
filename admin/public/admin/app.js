(() => {
  "use strict";

  const TABS = ["pulse", "review", "world", "canon", "socials", "qa"];
  const TAB_META = {
    pulse: {
      title: "Pulse",
      subtitle: "Launch North Star, Storefronts & Studio Health",
    },
    review: {
      title: "Review",
      subtitle: "Visual Art, Ores, Video/Audio & Devblog Approvals",
    },
    world: {
      title: "World",
      subtitle: "Story Sequence, Cast & Creatures & 7-Bucket Bible",
    },
    canon: {
      title: "Lore & Canon",
      subtitle: "Timelines, Lookup, Your Questions & What Changed",
    },
    socials: {
      title: "Socials",
      subtitle: "Unreplied Comments, Pulse Metrics & Devblog Reader",
    },
    qa: {
      title: "QA & Playtest",
      subtitle: "Playtest & Beta Hub, PRD Work Tracker & Automated Suites",
    },
  };

  let PULSE_SUBTABS = [
    { id: "studio", label: "Studio" },
    { id: "t1", label: "T1" },
    { id: "t2", label: "T2" },
    { id: "t3", label: "T3" },
    { id: "t4", label: "T4" },
    { id: "t5", label: "T5" },
    { id: "t6", label: "T6" },
  ];

  const GAME_KEY_TO_ID = {
    t1: "tc-2d",
    t2: "tc-3d",
    t3: "tc-sc",
    t4: "tc-g4",
    t5: "tc-g5",
    t6: "tc-g6",
  };
  const GAME_ID_TO_KEY = {
    "tc-2d": "t1",
    "tc-3d": "t2",
    "tc-sc": "t3",
    "tc-g4": "t4",
    "tc-g5": "t5",
    "tc-g6": "t6",
    t1: "t1",
    t2: "t2",
    t3: "t3",
    t4: "t4",
    t5: "t5",
    t6: "t6",
  };

  const CACHE_PREFIX = "cs_dir_view_v1_";
  const OUTBOX_KEY = "cs_dir_outbox_v1";
  const DRAFTS_KEY = "cs_dir_drafts_v1";
  const DEVLOG_CACHE_KEY = "cs_dir_devlogs_v1";
  const READER_SCROLL_KEY = "cs_dir_reader_scroll_v1";
  const READER_PINS_KEY = "cs_dir_reader_pins_v1";
  const PRD_CACHE_KEY = "cs_dir_prds_v1";
  const LAST_VISIT_KEY = "cs_dir_last_visit_v1";

  const LAUNCH_TARGET_UTC = "2027-01-07T18:00:00Z";
  const COMING_SOON_UTC = "2026-12-24T18:00:00Z";

  const STORY_BUCKET_ORDER = [
    "overall",
    "game1",
    "game2",
    "game3",
    "game4",
    "game5",
    "game6",
  ];
  const STORY_BUCKET_LABELS = {
    overall: "Overall",
    game1: "Game 1",
    game2: "Game 2",
    game3: "Game 3",
    game4: "Game 4",
    game5: "Game 5",
    game6: "Game 6",
  };

  const REVIEW_FILTERS = [
    { id: "needs_review", label: "Needs Review" },
  ];

  const ASSET_REUSE_FILTERS = [
    { id: "all", label: "All" },
    { id: "needs_card", label: "Needs Steam Card" },
    { id: "used_cards", label: "Used in Cards" },
    { id: "spoiler_locked", label: "Spoiler-Locked" },
  ];

  const ASSET_KIND_FILTERS = [
    { id: "all", label: "All Kinds" },
    { id: "character", label: "Cast" },
    { id: "ore", label: "Ores" },
    { id: "artifact", label: "Artifacts" },
    { id: "story_art", label: "Story Art" },
    { id: "building", label: "Buildings" },
  ];

  const ASSET_USAGE_PILLS = [
    { slot: "steam_trading_card", label: "Card", publicOnly: true },
    { slot: "steam_badge", label: "Badge", publicOnly: true },
    { slot: "steam_emoticon", label: "Emote", publicOnly: true },
    { slot: "steam_achievement_icon", label: "Ach", publicOnly: false },
    { slot: "store_capsule", label: "Capsule", publicOnly: true },
    { slot: "in_game_icon", label: "UI", publicOnly: false },
    { slot: "devlog_social", label: "Social", publicOnly: true },
  ];

    ASSET_USAGE_PILLS.push(
      { slot: "steam_profile_background", label: "BG", publicOnly: true },
      { slot: "steam_library_hero", label: "Hero", publicOnly: true },
      { slot: "trailer_shot", label: "Trailer", publicOnly: true },
      { slot: "itch_banner", label: "itch", publicOnly: true },
      { slot: "gamejolt_header", label: "GJ", publicOnly: true }
    );
  const PUBLIC_ASSET_SLOTS = new Set(
    ASSET_USAGE_PILLS.filter((p) => p.publicOnly).map((p) => p.slot)
  );

  const MARKETING_STAGES_UI = [
    { id: "unannounced", label: "Unannounced", pillClass: "pill-muted" },
    { id: "teaser", label: "Teaser", pillClass: "pill-violet" },
    { id: "coming_soon", label: "Coming Soon", pillClass: "pill-blue" },
    { id: "launch", label: "Launch", pillClass: "pill-green" },
    { id: "post_launch", label: "Post-Launch", pillClass: "pill-amber" },
  ];
  const MARKETING_STAGE_BY_ID = Object.fromEntries(MARKETING_STAGES_UI.map((s) => [s.id, s]));

  const state = {
    tab: "pulse",
    registry: null,
    showScopeComposer: false,
    openMarketingSpoilerGames: new Set(),
    views: { pulse: null, review: null, world: null, socials: null, qa: null },
    viewMeta: {
      pulse: { etag: null, fetchedAt: 0 },
      review: { etag: null, fetchedAt: 0 },
      world: { etag: null, fetchedAt: 0 },
      socials: { etag: null, fetchedAt: 0 },
      qa: { etag: null, fetchedAt: 0 },
    },
    directorFallback: null,
    serverCommands: [],
    outbox: [],
    drafts: {},
    devlogCache: {},
    prdCache: {},
    reviewFilter: "needs_review",
    reviewGameFilter: "all",
    reviewSort: "deadline",
    hidePausedReviews: true,
    openFeedbackIds: new Set(),
    openDeferIds: new Set(),
    deferSelectedDays: new Map(),
    pulseSubTab: "studio",
    gamePulseView: "overview",
    wbsCriticalOnly: false,
    wbsHideDone: true,
    selectedWbsNode: null,
    openWbsWaves: new Set([1, 2, 3]),
    expandedHorizons: new Set(),
    expandedPipelineTrays: new Set(),
    expandedDominoIds: new Set(),
    expandedPillars: new Set(),
    showAllAiStudio: false,
    storyBucket: "overall",
    worldGameFilter: "all",
    assetReuseFilter: "all",
    assetKindFilter: "all",
    showEarlierPosts: false,
    openSocialPosts: null,
    socialAsk: null,
    showRepliedComments: false,
    qaWorkGame: "all",
    qaWorkPriority: "all",
    qaWorkOwner: "all",
    qaWorkStatus: "open",
    openQaAreas: new Set(),
    qaInitialized: false,
    openQaNotes: new Set(),
    pendingScrollSelector: null,
    pendingNavigationAction: null,
    pendingPillarTarget: null,
    modal: null,
    dirtyTabs: new Set(),
    isRefreshing: false,
    isSyncingOutbox: false,
    lastVisitMs: 0,
  };

  const $ = (sel, root = document) => root.querySelector(sel);

  function safeJsonParse(raw, fallback) {
    if (!raw || typeof raw !== "string") return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function storageGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? safeJsonParse(raw, fallback) : fallback;
    } catch {
      return fallback;
    }
  }

  function storageSet(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function uuid() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return "cmd-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function toMs(val) {
    if (!val) return 0;
    if (typeof val === "number") return Number.isFinite(val) ? val : 0;
    const ms = Date.parse(String(val));
    return Number.isFinite(ms) ? ms : 0;
  }

  function formatRelativeAge(tsMs) {
    if (!tsMs) return "unknown";
    const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
    if (diffSec < 60) return "just now";
    const min = Math.floor(diffSec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 48) return `${hr}h ago`;
    const days = Math.floor(hr / 24);
    return `${days}d ago`;
  }

  function formatElapsed(isoOrMs) {
    const ms = toMs(isoOrMs);
    if (!ms) return "live";
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return `${diffSec}s`;
    const min = Math.floor(diffSec / 60);
    if (min < 60) return `${min}m`;
    const hr = Math.floor(min / 60);
    const remMin = min % 60;
    if (hr < 24) return remMin ? `${hr}h ${remMin}m` : `${hr}h`;
    const days = Math.floor(hr / 24);
    return `${days}d ${hr % 24}h`;
  }

  function formatCountdown(targetUtc) {
    const targetMs = toMs(targetUtc);
    if (!targetMs) return "TBD";
    const diff = targetMs - Date.now();
    if (diff <= 0) return "LIVE NOW";
    const totalHours = Math.floor(diff / 3_600_000);
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    if (days > 0) return `${days}d ${hours}h`;
    const mins = Math.floor((diff % 3_600_000) / 60_000);
    return `${hours}h ${mins}m`;
  }

  function sanitizeSlug(raw) {
    return String(raw || "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^[-_]+|[-_]+$/g, "");
  }

  function showToast(msg) {
    const container = $("#toast-container");
    if (!container) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2800);
  }

  function copyText(text, successMsg = "Copied!") {
    const str = String(text || "");
    if (!str) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(str)
        .then(() => showToast(successMsg))
        .catch(() => fallbackCopy(str, successMsg));
    } else {
      fallbackCopy(str, successMsg);
    }
  }

  function fallbackCopy(str, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = str;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(successMsg);
    } catch {
      showToast("Copy failed on this device");
    }
    ta.remove();
  }

  function hasActiveModalOrFocusedInput() {
    if (state.modal) return true;
    const ae = document.activeElement;
    if (!ae) return false;
    const tag = (ae.tagName || "").toUpperCase();
    if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") {
      return Boolean(ae.closest(".main-area, .fs-modal"));
    }
    return false;
  }

  /* ---- Optimistic Outbox & Command Overlay ---- */

  function loadPersistedLocalState() {
    const outbox = storageGet(OUTBOX_KEY, []);
    state.outbox = Array.isArray(outbox) ? outbox : [];
    const drafts = storageGet(DRAFTS_KEY, {});
    state.drafts = drafts && typeof drafts === "object" && !Array.isArray(drafts) ? drafts : {};
    const devlogs = storageGet(DEVLOG_CACHE_KEY, {});
    state.devlogCache = devlogs && typeof devlogs === "object" && !Array.isArray(devlogs) ? devlogs : {};
    const prds = storageGet(PRD_CACHE_KEY, {});
    state.prdCache = prds && typeof prds === "object" && !Array.isArray(prds) ? prds : {};
    state.lastVisitMs = Number(storageGet(LAST_VISIT_KEY, 0)) || 0;
    storageSet(LAST_VISIT_KEY, Date.now());

    for (const t of TABS) {
      const cached = storageGet(CACHE_PREFIX + t, null);
      if (cached && cached.data) {
        state.views[t] = cached.data;
        state.viewMeta[t] = {
          etag: cached.etag || null,
          fetchedAt: Number(cached.fetchedAt) || 0,
        };
      }
    }
  }

  function saveOutbox() {
    storageSet(OUTBOX_KEY, state.outbox.slice(-200));
  }

  function setDraft(targetId, text) {
    if (!targetId) return;
    if (!text) {
      delete state.drafts[targetId];
    } else {
      state.drafts[targetId] = text;
    }
    storageSet(DRAFTS_KEY, state.drafts);
  }

  function getDraft(targetId) {
    return (targetId && state.drafts[targetId]) || "";
  }

  function getAllCommandsChronological() {
    const byId = new Map();
    for (const cmd of state.serverCommands) {
      if (cmd && cmd.command_id) {
        byId.set(cmd.command_id, { ...cmd, sync_state: "synced" });
      }
    }
    for (const cmd of state.outbox) {
      if (cmd && cmd.command_id) {
        const existing = byId.get(cmd.command_id);
        if (existing && cmd.sync_state !== "synced") {
          byId.set(cmd.command_id, { ...cmd, sync_state: "synced" });
        } else {
          byId.set(cmd.command_id, cmd);
        }
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => toMs(a.created_at) - toMs(b.created_at)
    );
  }

  function getLatestCommandFor(targetIdOrIds, allowedTypes = null) {
    const targets = Array.isArray(targetIdOrIds)
      ? new Set(targetIdOrIds.map((x) => String(x || "").trim()).filter(Boolean))
      : targetIdOrIds instanceof Set
      ? targetIdOrIds
      : new Set([String(targetIdOrIds || "").trim()].filter(Boolean));
    if (targets.size === 0) return null;
    const all = getAllCommandsChronological();
    let match = null;
    for (const cmd of all) {
      if (!targets.has(cmd.target_id)) continue;
      if (allowedTypes && !allowedTypes.has(cmd.type)) continue;
      match = cmd;
    }
    return match;
  }

  function getEasternTodayDateStr(nowMs = Date.now()) {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date(nowMs));
      const y = parts.find((p) => p.type === "year")?.value;
      const m = parts.find((p) => p.type === "month")?.value;
      const d = parts.find((p) => p.type === "day")?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
      // Fallback to local calendar date
    }
    const dt = new Date(nowMs);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function computeDeferUntilDate(days, nowMs = Date.now()) {
    const offsetDays = Math.max(1, Number(days) || 3);
    return getEasternTodayDateStr(nowMs + offsetDays * 86400000);
  }

  function deriveReviewItemKind(item) {
    if (!item || typeof item !== "object") return "review";
    const rg = item.review_gate && typeof item.review_gate === "object"
      ? `${item.review_gate.kind || ""} ${item.review_gate.tier || ""} ${item.review_gate.decision || ""}`
      : String(item.review_gate || "");
    const rawKind = String(item.kind || "").toLowerCase();
    const id = String(item.work_item_id || item.item_id || item.target_id || item.id || "").toLowerCase();
    const assetId = String(item.asset_id || "").toLowerCase();
    const cat = String(item.category || "").toLowerCase();
    const targetType = String(item.target_type || "").toLowerCase();
    const title = String(item.title || "").toLowerCase();
    const gateLow = rg.toLowerCase();
    const gateAndId = `${id} ${gateLow} ${rawKind}`;

    if (
      /(?:^|[^a-z0-9])loc(?:$|[^a-z0-9])|localiz|10lang|l10n|i18n/.test(gateAndId) ||
      cat.includes("localiz")
    ) {
      return "localization";
    }
    if (
      targetType === "decision" ||
      /^dec[-_]|-dec-|decision/.test(gateAndId) ||
      cat.includes("decision")
    ) {
      return "decision";
    }
    if (
      Boolean(item.video_url) ||
      cat === "video_audio" ||
      /^(video|audio)[_-]|-(film|vid|video|audio|trailer|reel)(?:$|[^a-z0-9])|lipsync|showcase/.test(gateAndId) ||
      /\b(film|video|trailer|reel)\b/.test(gateLow)
    ) {
      return "film";
    }
    if (
      cat === "story_art" ||
      cat === "character" ||
      cat === "ore_shader" ||
      /^(story|char|ore|art)[_-]|-(art|char|model|mesh|vfx|prop|shader)(?:$|[^a-z0-9])/.test(gateAndId) ||
      /\b(art|model|mesh|shader|vfx|illustration|character)\b/.test(gateLow)
    ) {
      return "art";
    }
    if (
      rawKind === "build" ||
      rawKind === "tooling" ||
      /-(build|rc|demo|steam|pkg)(?:$|[^a-z0-9])|^web-|^portal-/.test(gateAndId) ||
      /\b(build|release|package|steam)\b/.test(gateLow)
    ) {
      return "build";
    }
    if (
      targetType === "devblog" ||
      cat === "devblog" ||
      cat.includes("copy") ||
      assetId.startsWith("copy:") ||
      assetId.startsWith("blog-") ||
      /^(copy|devblog)[_-]|-(copy|arc|devblog|blog|diaries?|dialogue)(?:$|[^a-z0-9])/.test(gateAndId) ||
      /\b(copy|devblog|dialogue|narrative|canon_lock|copywriter)\b/.test(gateLow) ||
      title.startsWith("copy proposal") ||
      title.startsWith("devblog")
    ) {
      return "copy";
    }
    if (item.thumb_url) return "art";
    return "review";
  }

  function reviewKindPillClass(kind) {
    if (kind === "art") return "pill-amber";
    if (kind === "localization") return "pill-violet";
    if (kind === "build") return "pill-green";
    if (kind === "decision") return "pill-amber";
    if (kind === "copy" || kind === "film") return "pill-blue";
    return "pill-muted";
  }

  function isCommandSupersededByItem(cmd, item) {
    if (!cmd || !item || cmd.sync_state === "saving") return false;
    const cmdType = String(cmd.type || "");
    if (
      cmdType !== "APPROVE" &&
      cmdType !== "APPROVE_GATE" &&
      cmdType !== "REQUEST_CHANGES" &&
      cmdType !== "COMMENT" &&
      cmdType !== "DEFER"
    ) {
      return false;
    }
    const cmdVhash = String(cmd.payload?.version_hash || cmd.target_version || "").trim();
    const curVhash = String(item.version_hash || item.versionHash || "").trim();
    const knownHashes = new Set(
      [
        curVhash,
        ...(Array.isArray(item.attachments) ? item.attachments.map((a) => String((a && a.version_hash) || "").trim()) : []),
      ].filter(Boolean)
    );
    const hashAdvanced = Boolean(knownHashes.size && cmdVhash && cmdVhash !== "v1" && !knownHashes.has(cmdVhash));
    const resubTs = String(item.resubmitted_at || item.resubmittedAt || "").trim();
    const cmdTs = String(cmd.created_at || "").trim();
    const resubMs = resubTs ? toMs(resubTs) : 0;
    const cmdMs = cmdTs ? toMs(cmdTs) : 0;
    const timeAdvanced = Boolean(resubMs > 0 && (!cmdMs || resubMs > cmdMs));
    return hashAdvanced || timeAdvanced;
  }

  function getLatestCommandByType(type) {
    const all = getAllCommandsChronological();
    let match = null;
    for (const cmd of all) {
      if (cmd.type === type) match = cmd;
    }
    return match;
  }

  function renderSyncStatusBadge(syncState) {
    if (!syncState) return "";
    if (syncState === "saving") return `<span class="badge badge-blue">Saving…</span>`;
    if (syncState === "synced") return `<span class="badge badge-green">Synced</span>`;
    if (syncState === "device") return `<span class="badge badge-amber">Saved on Device</span>`;
    if (syncState === "failed") return `<span class="badge badge-red">Sync Failed</span>`;
    return "";
  }

  function updateOutboxBanner() {
    const banner = $("#outbox-banner");
    const countBadge = $("#outbox-count-badge");
    const textEl = $("#outbox-banner-text");
    const railSummary = $("#rail-outbox-summary");
    const retryBtn = $("#retry-sync-btn");

    const pending = state.outbox.filter((c) => c.sync_state !== "synced");
    const savingCount = pending.filter((c) => c.sync_state === "saving").length;

    if (railSummary) {
      if (state.backendError) {
        railSummary.textContent = "Backend sync error";
      } else if (state.commandsSyncFailed) {
        railSummary.textContent = "Command log unreachable";
      } else {
        railSummary.textContent = pending.length
          ? `${pending.length} pending on device`
          : "All actions synced";
      }
    }

    if (!banner) return;
    if (state.backendError && pending.length === 0) {
      banner.classList.remove("hidden");
      if (countBadge) countBadge.textContent = "!";
      if (textEl) textEl.textContent = state.backendError;
      if (retryBtn) {
        retryBtn.disabled = false;
        retryBtn.textContent = "Retry Sync";
      }
      return;
    }
    if (pending.length === 0) {
      banner.classList.add("hidden");
      return;
    }

    banner.classList.remove("hidden");
    if (countBadge) countBadge.textContent = String(pending.length);
    if (textEl) {
      textEl.textContent = savingCount
        ? `Saving ${savingCount} action${savingCount === 1 ? "" : "s"}…`
        : `${pending.length} action${pending.length === 1 ? "" : "s"} Saved on Device`;
    }
    if (retryBtn) {
      retryBtn.disabled = state.isSyncingOutbox;
      retryBtn.textContent = state.isSyncingOutbox ? "Syncing…" : "Retry Sync";
    }
  }

  async function postSingleCommand(cmd) {
    if (navigator.onLine === false) {
      cmd.sync_state = "device";
      saveOutbox();
      return false;
    }
    try {
      const res = await fetch("/admin/api/commands", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          command_id: cmd.command_id,
          type: cmd.type,
          target_id: cmd.target_id,
          prefer_inbox: true,
          ...(cmd.target_version !== undefined
            ? { target_version: cmd.target_version }
            : {}),
          payload: cmd.payload || {},
        }),
      });
      if (!res.ok) {
        cmd.sync_state = res.status >= 500 ? "device" : "failed";
        saveOutbox();
        return false;
      }
      const data = await res.json().catch(() => ({}));
      if (data.synced === "d1" || data.synced === "github") {
        cmd.sync_state = "synced";
        saveOutbox();
        return true;
      }
      cmd.sync_state = "device";
      cmd.sync_note = data.message || "Saved on Device";
      saveOutbox();
      return false;
    } catch {
      cmd.sync_state = "device";
      saveOutbox();
      return false;
    }
  }

  async function submitCommand({ type, target_id, target_version, payload, clearDraftId }) {
    const cmd = {
      command_id: uuid(),
      type,
      target_id: String(target_id || ""),
      target_version: target_version ?? "v1",
      payload: payload || {},
      created_at: new Date().toISOString(),
      sync_state: "saving",
    };

    state.outbox.push(cmd);
    saveOutbox();
    if (clearDraftId) setDraft(clearDraftId, "");

    // 0 ms optimistic UI update
    updateOutboxBanner();
    updateNavBadges();
    renderTabIfSafe(state.tab, { force: true });
    if (state.modal) refreshModalFooterSyncState();

    await postSingleCommand(cmd);

    updateOutboxBanner();
    updateNavBadges();
    renderTabIfSafe(state.tab);
    if (state.modal) refreshModalFooterSyncState();

    if (cmd.sync_state === "synced") {
      showToast("Synced to studio");
      setTimeout(() => {
        void fetchView(state.tab, { forceNetwork: true });
      }, 350);
      setTimeout(() => {
        void fetchView(state.tab, { forceNetwork: true });
      }, 6500);
    } else if (cmd.sync_state === "device") {
      showToast("Saved on Device (tap Retry Sync when ready)");
    } else {
      showToast("Could not sync command — kept on device");
    }
  }

  async function retryOutboxSync() {
    const pending = state.outbox.filter((c) => c.sync_state !== "synced");
    if (!pending.length || state.isSyncingOutbox) return;
    state.isSyncingOutbox = true;
    updateOutboxBanner();

    let syncedCount = 0;
    for (const cmd of pending) {
      cmd.sync_state = "saving";
      updateOutboxBanner();
      const ok = await postSingleCommand(cmd);
      if (ok) syncedCount++;
    }

    state.isSyncingOutbox = false;
    updateOutboxBanner();
    renderTabIfSafe(state.tab);
    showToast(
      syncedCount > 0
        ? `Synced ${syncedCount} queued action${syncedCount === 1 ? "" : "s"}`
        : "Still saved on device — server read-only or offline"
    );
  }

  /* ---- API Fetching + SWR + ETag + Fallback ---- */

  function adaptDirectorToView(dirPayload, viewName) {
    const dir = (dirPayload && dirPayload.director) || {};
    const generatedAt = dir.generated_at || new Date().toISOString();
    const overview = dir.overview || {};
    const canon = dir.canon || {};
    const socials = dir.socials || {};
    const analytics = dir.analytics || {};
    const engagement = dir.engagement || {};
    const marketing = dir.marketing || {};
    const checklists = dir.checklists || {};

    if (viewName === "pulse") {
      const fGame = (state.registry && state.registry.active_focus_game) || {};
      const fPrice = (fGame.pricing && fGame.pricing.display_price) || "";
      const fSf = fGame.storefronts || {};
      const fMs = fGame.milestones || {};
      return {
        generated_at: generatedAt,
        heartbeat: { last_sync_at: generatedAt },
        milestones: overview.milestones || [],
        whats_left: overview.whats_left || [],
        storefront_channels: [
          {
            id: "steam-full",
            name: fSf.steam_app_id ? `Steam Full (App ${fSf.steam_app_id})` : "Steam Full",
            status: "In Review",
            tone: "amber",
            detail: `${fPrice}${fMs.launch_display ? " · " + fMs.launch_display : ""}`.trim() || "Configured in games_registry.json",
          },
          {
            id: "steam-demo",
            name: fSf.steam_demo_app_id ? `Steam Demo (${fSf.steam_demo_app_id})` : "Steam Demo",
            status: "In Review",
            tone: "amber",
            detail: (fGame.demo_rule && fGame.demo_rule.summary) || "Demo + save carryover",
          },
          {
            id: "itch",
            name: "itch.io",
            status: "LIVE",
            tone: "green",
            detail: "Demo & Devlogs live",
          },
          {
            id: "gamejolt",
            name: "Game Jolt",
            status: "LIVE",
            tone: "green",
            detail: "Demo & Devlogs live",
          },
        ],
        localization_track: {
          label: "Not Started — Post-Core Polish",
          tone: "muted",
        },
        games: overview.games || [],
        since_last_visit: overview.recent_commits || [],
      };
    }

    if (viewName === "review") {
      const deck = (overview.visual_review_deck || []).map((item) => ({
        ...item,
        spoiler_class: item.is_spoiler ? "Internal" : "Window A",
        provenance: item.game || item.category || "Studio",
      }));
      return {
        generated_at: generatedAt,
        items: deck,
      };
    }

    if (viewName === "world") {
      const sceneGames = (canon.scene_art && canon.scene_art.games) || [];
      const g1Group =
        sceneGames.find((g) => String(g.game_id || g.id || "").includes("2d")) ||
        sceneGames[0] ||
        { items: [] };
      const g1Scenes = (g1Group.items || []).filter((it) =>
        String(it.filename || it.repo_path || "").includes("story_")
      );

      const pipelineChars = (canon.canon_pipeline && canon.canon_pipeline.characters) || [];
      return {
        generated_at: generatedAt,
        story_sequence: g1Scenes,
        cast: pipelineChars,
        story_bible_7buckets: canon.story_bible_7buckets || null,
        diary_continuity: { closed: 17, total: 17, status: "17/17 Closed" },
      };
    }

    if (viewName === "socials") {
      return {
        generated_at: generatedAt,
        comments: engagement.comments || [],
        analytics,
        queue: socials.queue || [],
        devblog_backlog: marketing.devblog_backlog || { articles: [] },
      };
    }

    if (viewName === "qa") {
      return {
        generated_at: generatedAt,
        suites: [
          { id: "g1", label: "Game 1 (2D)", value: "111/111", tone: "green", sub: "All passing" },
          { id: "g2", label: "Game 2 (3D)", value: "33/33", tone: "green", sub: "All passing" },
          { id: "g3", label: "Game 3 (SC)", value: "109/109", tone: "green", sub: "EditMode clean" },
          { id: "builds", label: "Builds & Demo", value: "4/4", tone: "green", sub: "0 Demo spoilers" },
        ],
        steam_requirements: [
          "App 5863210 + Demo 5872470 Valve review check",
          "QA isolation: DISABLESTEAMWORKS + omitted steam_appid.txt",
          "Demo -> Full save carryover verified",
        ],
        items: checklists.items || [],
      };
    }

    return {};
  }

  async function fetchDirectorFallback(viewName) {
    if (!state.directorFallback) {
      const res = await fetch("/admin/api/director", { credentials: "same-origin" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.directorFallback = await res.json();
    }
    return adaptDirectorToView(state.directorFallback, viewName);
  }

  function applyRegistryPayload(reg) {
    if (!reg || typeof reg !== "object") return;
    state.registry = reg;
    if (Array.isArray(reg.games)) {
      for (const g of reg.games) {
        if (g && g.key && g.id) {
          GAME_KEY_TO_ID[g.key] = g.id;
          GAME_ID_TO_KEY[g.id] = g.key;
          GAME_ID_TO_KEY[g.key] = g.key;
        }
      }
    }
    if (Array.isArray(reg.pulse_subtabs) && reg.pulse_subtabs.length > 0) {
      const tabs = reg.pulse_subtabs.map((t) => ({
        id: String(t.id),
        label: String(t.label || t.id.toUpperCase()),
      }));
      const seen = new Set(tabs.map((t) => t.id));
      for (const extraId of ["t5", "t6"]) {
        if (!seen.has(extraId)) {
          const regGame = Array.isArray(reg.games)
            ? reg.games.find((g) => g && g.key === extraId)
            : null;
          tabs.push({
            id: extraId,
            label: String((regGame && regGame.label) || extraId.toUpperCase()),
          });
        }
      }
      PULSE_SUBTABS = tabs;
    }
  }

  async function fetchRegistry() {
    const cached = storageGet(CACHE_PREFIX + "registry", null);
    if (cached && cached.data) applyRegistryPayload(cached.data);
    if (navigator.onLine === false) return;
    try {
      const res = await fetch("/admin/api/views/registry", { credentials: "same-origin" });
      if (!res.ok) return;
      const reg = await res.json();
      applyRegistryPayload(reg);
      storageSet(CACHE_PREFIX + "registry", { fetchedAt: Date.now(), data: reg });
      if (state.tab === "pulse") renderTabIfSafe("pulse");
    } catch {
      // Optional registry enhancement
    }
  }

  async function fetchGameShardIfNeeded(gameKey, { force = false } = {}) {
    if (!gameKey || gameKey === "studio" || navigator.onLine === false) return;
    if (!force && state.views.pulse?.games?.[gameKey]?.wbs) return;
    try {
      const res = await fetch(`/admin/api/games/${encodeURIComponent(gameKey)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) return;
      const gDoc = await res.json();
      if (!state.views.pulse) state.views.pulse = { games: {} };
      if (!state.views.pulse.games) state.views.pulse.games = {};
      state.views.pulse.games[gameKey] = gDoc;
      if (state.tab === "pulse" && state.pulseSubTab === gameKey) {
        renderTabIfSafe("pulse");
      }
    } catch {
      // Fallback to pulse.json games map
    }
  }

  const viewAbortControllers = {};

  async function fetchView(tabName, { forceNetwork = false } = {}) {
    if (!TABS.includes(tabName)) return;
    if (viewAbortControllers[tabName]) {
      try { viewAbortControllers[tabName].abort(); } catch {}
    }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    if (ctrl) viewAbortControllers[tabName] = ctrl;
    const signal = ctrl ? ctrl.signal : undefined;
    const meta = state.viewMeta[tabName] || { etag: null, fetchedAt: 0 };
    const headers = {};
    if (!forceNetwork && meta.etag) {
      headers["If-None-Match"] = meta.etag;
    }

    try {
      let apiView = tabName === "pulse" ? "pulse_studio" : tabName;
      let res = await fetch(`/admin/api/views/${apiView}`, {
        credentials: "same-origin",
        cache: "no-store",
        headers,
        signal,
      });
      if (tabName === "pulse" && res.status === 404) {
        apiView = "pulse";
        res = await fetch("/admin/api/views/pulse", { credentials: "same-origin", cache: "no-store", headers, signal });
      }

      if (res.status === 401) {
        window.location.href = "/admin/login";
        return;
      }

      if (res.status === 304) {
        state.viewMeta[tabName].fetchedAt = Date.now();
        if (state.views[tabName]) {
          storageSet(CACHE_PREFIX + tabName, {
            etag: meta.etag,
            fetchedAt: state.viewMeta[tabName].fetchedAt,
            data: state.views[tabName],
          });
        }
        updateFreshnessPill();
        return;
      }

      let data = null;
      let etag = res.headers.get("ETag") || null;

      if (res.status === 404) {
        state.backendError = `Backend Sync Error (HTTP 404 on /views/${tabName}) — check DATA_REPO & DATA_TOKEN in Cloudflare`;
        data = await fetchDirectorFallback(tabName);
        if (data && typeof data === "object") data._fallback = true;
      } else if (res.ok) {
        state.backendError = null;
        data = await res.json();
      } else {
        state.backendError = `Backend Sync Error (HTTP ${res.status} on /views/${tabName})`;
        throw new Error(`HTTP ${res.status}`);
      }

      if (tabName === "pulse" && data && !data.games) {
        data.games = (state.views.pulse && state.views.pulse.games) || {};
        if (state.pulseSubTab && state.pulseSubTab !== "studio") {
          void fetchGameShardIfNeeded(state.pulseSubTab, { force: true });
        }
      }
      const prevJson = state.views[tabName] ? JSON.stringify(state.views[tabName]) : "";
      const nextJson = JSON.stringify(data);
      const changed = prevJson !== nextJson;

      state.views[tabName] = data;
      state.viewMeta[tabName] = { etag, fetchedAt: Date.now() };
      if (!data || !data._fallback) {
        storageSet(CACHE_PREFIX + tabName, {
          etag,
          fetchedAt: state.viewMeta[tabName].fetchedAt,
          data,
        });
      }

      updateFreshnessPill();
      updateOutboxBanner();
      updateNavBadges();

      if (tabName === state.tab && changed) {
        renderTabIfSafe(tabName);
      } else if (tabName === "review" && state.tab === "pulse" && changed) {
        renderTabIfSafe("pulse");
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
      if (!state.backendError) {
        state.backendError = `Backend Sync Error (${err && err.message ? err.message : "network failure"})`;
      }
      updateFreshnessPill();
      updateOutboxBanner();
    }
  }

  async function fetchServerCommands() {
    if (navigator.onLine === false) return;
    try {
      const res = await fetch("/admin/api/commands", { credentials: "same-origin" });
      if (!res.ok) {
        state.commandsSyncFailed = true;
        updateOutboxBanner();
        return;
      }
      state.commandsSyncFailed = false;
      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.commands)) {
        state.serverCommands = data.commands;
        const serverIds = new Set(data.commands.map((c) => c.command_id));
        let mutated = false;
        for (const item of state.outbox) {
          if (serverIds.has(item.command_id) && item.sync_state !== "synced") {
            item.sync_state = "synced";
            mutated = true;
          }
        }
        if (mutated) saveOutbox();
        updateOutboxBanner();
        updateNavBadges();
        renderTabIfSafe(state.tab);
        if (state.modal && state.modal.kind === "lightbox") {
          renderLightboxPins();
          renderLightboxFooter();
        }
      }
    } catch {
      // Offline or unreachable
    }
  }

  function updateFreshnessPill() {
    const pill = $("#freshness-pill");
    const textEl = $("#freshness-text");
    if (!pill || !textEl) return;

    const view = state.views[state.tab] || state.views.pulse;
    const generatedAt =
      (view && (view.generated_at || view.synced_at || view.heartbeat?.last_sync_at)) || null;
    const syncMs = toMs(generatedAt) || state.viewMeta[state.tab]?.fetchedAt || 0;
    const ageMin = syncMs ? Math.floor((Date.now() - syncMs) / 60_000) : null;

    pill.classList.remove("is-online", "is-delayed", "is-offline");

    if (navigator.onLine === false) {
      pill.classList.add("is-offline");
      textEl.textContent = syncMs ? `Offline · ${formatRelativeAge(syncMs)}` : "Offline · cached";
      return;
    }

    if (state.backendError || (view && view._fallback)) {
      pill.classList.add("is-offline");
      textEl.textContent = "Backend Sync Error";
      return;
    }

    if (ageMin === null) {
      pill.classList.add("is-delayed");
      textEl.textContent = "Connecting…";
      return;
    }

    if (ageMin > 180) {
      pill.classList.add("is-delayed");
      textEl.textContent = `Delayed >3h · ${formatRelativeAge(syncMs)}`;
    } else {
      pill.classList.add("is-online");
      textEl.textContent = `Studio Online · ${formatRelativeAge(syncMs)}`;
    }
  }

  /* ---- View Normalizers ---- */

  function resolveReviewItemCommandState(it) {
    const targetId = String((it && (it.target_id || it.id)) || "");
    const candidateTargets = [
      targetId,
      String((it && it.id) || ""),
      ...(String((it && it.target_type) || "").toLowerCase() === "devblog" ||
      String((it && it.category) || "").toLowerCase().includes("devblog")
        ? [String((it && it.asset_id) || ""), String((it && it.slug) || "")]
        : []),
    ].filter(Boolean);
    const latestCmd = getLatestCommandFor(
      candidateTargets,
      new Set(["APPROVE", "APPROVE_GATE", "REQUEST_CHANGES", "COMMENT", "DEFER"])
    );
    let status = String((it && it.status) || "unreviewed").toLowerCase();
    let note = String((it && it.note) || "");
    let syncState = null;
    let deferredUntil = "";
    const todayEt = getEasternTodayDateStr();

    if (it && it.deferred_until && /^\d{4}-\d{2}-\d{2}$/.test(String(it.deferred_until).trim())) {
      const rawUntil = String(it.deferred_until).trim();
      if (rawUntil > todayEt) {
        status = "deferred";
        deferredUntil = rawUntil;
      }
    }

    if (latestCmd && !isCommandSupersededByItem(latestCmd, it)) {
      syncState = latestCmd.sync_state;
      if (latestCmd.type === "APPROVE" || latestCmd.type === "APPROVE_GATE") {
        status = "approved";
        deferredUntil = "";
        if (latestCmd.payload && latestCmd.payload.note) {
          note = String(latestCmd.payload.note);
        }
      } else if (latestCmd.type === "REQUEST_CHANGES" || latestCmd.type === "COMMENT") {
        status = "needs_edit";
        deferredUntil = "";
        if (latestCmd.payload && latestCmd.payload.note) {
          note = String(latestCmd.payload.note);
        }
      } else if (latestCmd.type === "DEFER") {
        const untilStr = String((latestCmd.payload && latestCmd.payload.until) || "").trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(untilStr) && untilStr > todayEt) {
          status = "deferred";
          deferredUntil = untilStr;
        }
      }
    }

    const isDeferred = status === "deferred" && Boolean(deferredUntil);
    return { targetId, status, note, syncState, deferredUntil, isDeferred };
  }

  function extractReviewTargetIdFromAction(actionTarget) {
    const raw = String(actionTarget || "").trim();
    const m = raw.match(/^#review\?(?:.*&)?item=([^&#]+)/i);
    if (!m) return "";
    try {
      return decodeURIComponent(m[1]).trim();
    } catch {
      return m[1].trim();
    }
  }

  function filterDeferredNeedsYou(items) {
    const list = Array.isArray(items) ? items : [];
    if (!list.length) return list;
    const reviewById = new Map();
    if (state.views.review) {
      for (const ri of normalizeReviewItems(state.views.review)) {
        for (const key of [ri.id, ri.target_id, ri.work_item_id]) {
          const k = String(key || "").trim();
          if (k && !reviewById.has(k)) reviewById.set(k, ri);
        }
      }
    }
    return list.filter((it) => {
      if (!it) return false;
      const linkedReviewId = extractReviewTargetIdFromAction(it.action_target);
      const candidateKeys = [
        String(it.target_id || "").trim(),
        String(it.id || "").trim(),
        linkedReviewId,
      ].filter(Boolean);
      for (const k of candidateKeys) {
        const matched = reviewById.get(k);
        if (matched) return !matched.isDeferred;
      }
      const fallbackTarget = it.target_id || it.id || linkedReviewId;
      return !resolveReviewItemCommandState({
        ...it,
        target_id: fallbackTarget,
      }).isDeferred;
    });
  }

  function getReviewCardOptions(item) {
    if (!item || typeof item !== "object") return [];
    const rawList = Array.isArray(item.options)
      ? item.options
      : Array.isArray(item.context_options)
      ? item.context_options
      : item.context && typeof item.context === "object" && Array.isArray(item.context.options)
      ? item.context.options
      : item.generation_context && typeof item.generation_context === "object" && Array.isArray(item.generation_context.options)
      ? item.generation_context.options
      : null;
    if (!Array.isArray(rawList) || rawList.length === 0) return [];
    const out = [];
    for (const opt of rawList) {
      if (typeof opt === "string") {
        const label = opt.trim();
        if (label) out.push({ id: label, label, summary: "" });
      } else if (opt && typeof opt === "object") {
        const label = String(opt.label || opt.title || opt.text || opt.name || opt.value || opt.id || "").trim();
        if (!label) continue;
        const id = String(opt.id || opt.value || opt.key || label).trim() || label;
        const summary = String(opt.summary || opt.description || "").trim();
        out.push({ id, label, summary });
      }
    }
    return out;
  }

  function getReviewItemTimestampMs(item) {
    if (!item || typeof item !== "object") return 0;
    const raw = item.resubmitted_at || item.submitted_at || item.created_at || item.updated_at || "";
    return raw ? toMs(raw) : 0;
  }

  function sortReviewItems(items, sortMode = "deadline") {
    const list = Array.isArray(items) ? items : [];
    const indexed = list.map((item, idx) => ({ item, idx }));
    const mode = sortMode === "unblocks" || sortMode === "newest" ? sortMode : "deadline";
    const deadlineVal = (it) => {
      const raw = String(it?.deadline || "").trim();
      if (!raw) return Number.POSITIVE_INFINITY;
      const ms = toMs(raw);
      return ms > 0 ? ms : Number.POSITIVE_INFINITY;
    };
    const compareDeadlines = (aItem, bItem) => {
      const da = deadlineVal(aItem);
      const db = deadlineVal(bItem);
      if (da === db) return 0;
      return da - db;
    };
    const unblocksVal = (it) => Math.max(0, Number(it?.unblocks ?? it?.unblocks_count ?? 0) || 0);
    const tsVal = (it) => getReviewItemTimestampMs(it);

    indexed.sort((a, b) => {
      if (mode === "unblocks") {
        const uDiff = unblocksVal(b.item) - unblocksVal(a.item);
        if (uDiff !== 0) return uDiff;
        const dDiff = compareDeadlines(a.item, b.item);
        if (dDiff !== 0) return dDiff;
        const tDiff = tsVal(b.item) - tsVal(a.item);
        if (tDiff !== 0) return tDiff;
        return a.idx - b.idx;
      }
      if (mode === "newest") {
        const tDiff = tsVal(b.item) - tsVal(a.item);
        if (tDiff !== 0) return tDiff;
        const dDiff = compareDeadlines(a.item, b.item);
        if (dDiff !== 0) return dDiff;
        const uDiff = unblocksVal(b.item) - unblocksVal(a.item);
        if (uDiff !== 0) return uDiff;
        return a.idx - b.idx;
      }
      const dDiff = compareDeadlines(a.item, b.item);
      if (dDiff !== 0) return dDiff;
      const uDiff = unblocksVal(b.item) - unblocksVal(a.item);
      if (uDiff !== 0) return uDiff;
      const tDiff = tsVal(b.item) - tsVal(a.item);
      if (tDiff !== 0) return tDiff;
      return a.idx - b.idx;
    });
    return indexed.map((entry) => entry.item);
  }

  function formatHeavyApprovePrompt(wordCount) {
    const wc = Math.max(0, Number(wordCount || 0) || 0);
    return `This is long (${wc} words). Read it first?`;
  }

  function buildReviewApproveNote(optionLabel, feedbackNote) {
    const opt = String(optionLabel || "").trim();
    const extra = String(feedbackNote || "").trim();
    if (opt && extra) return `Chosen option: ${opt}\n${extra}`;
    if (opt) return `Chosen option: ${opt}`;
    return extra;
  }

  function normalizeReviewItems(view) {
    const raw = (view && (view.items || view.deck || view.cards)) || [];
    return raw.map((it) => {
      const { targetId, status, note, syncState, deferredUntil, isDeferred } = resolveReviewItemCommandState(it);

      const catLow = String(it.category || it.type || "").toLowerCase();
      const targetLow = String(it.target_type || "").toLowerCase();
      let bucket = "story_art";
      if (targetLow === "devblog" || catLow.includes("devblog") || catLow.includes("blog")) {
        bucket = "devblogs";
      } else if (catLow.includes("ore") || catLow.includes("shader")) {
        bucket = "ores";
      } else if (catLow.includes("video") || catLow.includes("audio") || catLow.includes("sfx")) {
        bucket = "video_audio";
      } else if (catLow.includes("creature")) {
        bucket = "story_art";
      }

      const isPending =
        status === "unreviewed" ||
        status === "pending_review" ||
        status === "backlog_approved_topics_pending" ||
        status === "needs_review";
      const kind = deriveReviewItemKind(it);
      const unblocksCount = Math.max(0, Number(it.unblocks ?? it.unblocks_count ?? 0) || 0);
      const unblocksTitles = Array.isArray(it.unblocks_titles)
        ? it.unblocks_titles.map((t) => String(t || "").trim()).filter(Boolean)
        : [];
      const deadlineStr = String(it.deadline || "").trim();
      const wordCount = Math.max(0, Number(it.word_count || 0) || 0);
      const isHeavy = Boolean(it.heavy);
      const options = getReviewCardOptions(it);
      const itemId = String(it.item_id || it.work_item_id || "").trim();

      return {
        ...it,
        id: String(it.id || targetId),
        target_id: targetId,
        target_type: it.target_type || "asset",
        title: String(it.title || targetId),
        subtitle: String(it.subtitle || it.summary || ""),
        category: String(it.category || "Review"),
        kind,
        provenance:
          it.provenance && typeof it.provenance === "object"
            ? String(it.game || it.provenance.source || "Studio")
            : String(it.provenance || it.game || it.source || "Studio"),
        spoiler_class: String(
          it.spoiler_class || (it.is_spoiler ? "Internal" : "Window A")
        ),
        asset_id: String(it.asset_id || ""),
        thumb_url: String(it.thumb_url || it.thumb || ""),
        full_url: String(it.full_url || it.thumb_url || it.thumb || ""),
        pins: Array.isArray(it.pins) ? it.pins : [],
        slug: sanitizeSlug(it.slug || it.devblog_slug || it.draft_api_slug || (targetLow === "devblog" ? targetId : "")),
        status,
        deferred_until: deferredUntil,
        isDeferred,
        note,
        sync_state: syncState,
        bucket,
        isPending,
        unblocks: unblocksCount,
        unblocks_titles: unblocksTitles,
        deadline: deadlineStr,
        word_count: wordCount,
        heavy: isHeavy,
        options,
        item_id: itemId,
      };
    });
  }

  function normalizeComments(view) {
    const raw =
      (view &&
        (view.unreplied_first ||
          view.comments ||
          view.unreplied_comments ||
          view.engagement?.comments)) ||
      [];
    return raw.map((c) => {
      const cid = String(c.id || c.comment_id || "");
      const latest = getLatestCommandFor(cid, new Set(["MARK_REPLIED"]));
      const replied = latest ? true : Boolean(c.replied);
      return {
        ...c,
        id: cid,
        replied,
        sync_state: latest ? latest.sync_state : null,
        suggested_reply: String(c.suggested_reply || ""),
        thread_url: String(c.thread_url || c.url || ""),
      };
    });
  }

  function normalizeSocialCalendar(view) {
    const raw = (view && (view.queue || view.calendar)) || [];
    return raw.map((post) => {
      const pid = String(post.id || "");
      const baseSt = String(post.status || "Scheduled");
      const baseLow = baseSt.toLowerCase();
      const isLive = baseLow.includes("published") || baseLow.includes("live");
      const latest = pid
        ? getLatestCommandFor(pid, new Set(["APPROVE", "APPROVE_GATE", "REQUEST_CHANGES", "COMMENT"]))
        : null;
      let statusLabel = baseSt;
      let syncState = null;
      if (!isLive && latest) {
        syncState = latest.sync_state;
        if (latest.type === "APPROVE" || latest.type === "APPROVE_GATE") {
          statusLabel = "Approved · Scheduled";
        } else if (latest.type === "REQUEST_CHANGES" || latest.type === "COMMENT") {
          statusLabel = "Changes Requested";
        }
      } else if (!isLive) {
        if (baseLow === "approved" || baseLow.includes("approved")) {
          statusLabel = "Approved · Scheduled";
        } else if (baseLow === "needs_edit" || baseLow === "needs_changes" || baseLow.includes("changes requested")) {
          statusLabel = "Changes Requested";
        } else if (baseLow === "pending_review" || baseLow === "awaiting_review" || baseLow === "needs review") {
          statusLabel = "Needs Review";
        }
      } else if (baseLow === "partial_published") {
        const pubs = Array.isArray(post.published_platforms) && post.published_platforms.length ? post.published_platforms.join(", ") : "API platforms";
        statusLabel = `Live (${pubs}) · Browser pending`;
      } else {
        statusLabel = "Published (LIVE)";
      }
      const stLow = statusLabel.toLowerCase();
      return {
        ...post,
        id: pid,
        status: statusLabel,
        isLive,
        isApproved: stLow.includes("approved"),
        isNeedsChanges: stLow.includes("changes requested") || stLow.includes("needs_edit"),
        isNeedsReview: stLow === "needs review" || baseLow === "pending_review" || baseLow === "awaiting_review",
        sync_state: syncState,
      };
    });
  }

  function normalizePrdDecisions(view) {
    const raw = (view && view.prd_decisions) || [];
    return raw.map((d) => {
      const did = String(d.id || "");
      const latest = getLatestCommandFor(did, new Set(["resolve_prd_decision"]));
      let status = String(d.status || "open").toLowerCase();
      let chosen = d.chosen || null;
      let note = String(d.note || "");
      let syncState = null;
      if (latest) {
        syncState = latest.sync_state;
        const choice = latest.payload?.chosen || latest.payload?.choice || latest.payload?.option_id;
        if (choice) {
          chosen = String(choice);
          status = "resolved";
        }
        if (latest.payload?.note) note = String(latest.payload.note);
      }
      return {
        ...d,
        id: did,
        status,
        chosen,
        note,
        sync_state: syncState,
        isOpen: status === "open",
      };
    });
  }

  const WORK_DONE_EVIDENCE_MIN_LEN = 12;

  function canMarkWorkItemDone(item) {
    if (!item) return false;
    const status = String(item.status || "").trim().toLowerCase();
    if (status === "done") return false;
    const owner = String(item.owner || "").trim().toLowerCase();
    return owner === "brandon" || status === "pending_review";
  }

  function formatWorkItemStageText(item) {
    const stages = Array.isArray(item?.pipeline_stages)
      ? item.pipeline_stages.map((s) => String(s || "").trim()).filter(Boolean)
      : [];
    if (stages.length > 0) {
      const rawIdx = Number(item.current_stage_index || 0);
      const idx = Number.isFinite(rawIdx) ? Math.max(0, Math.min(rawIdx, stages.length - 1)) : 0;
      return `Stage ${idx + 1}/${stages.length}: ${stages[idx]}`;
    }
    const spec = String(item?.specialist || "").trim();
    const st = String(item?.status || "todo").trim();
    return spec ? `Stage: ${spec} (${st})` : `Stage: ${st}`;
  }

  function isWorkDoneEvidenceValid(raw) {
    return String(raw || "").trim().length >= WORK_DONE_EVIDENCE_MIN_LEN;
  }

  function getEffectiveWorkItem(item) {
    const id = String(item.id || "");
    const latest = getLatestCommandFor(id, new Set(["update_work_item"]));
    if (!latest) return { ...item, sync_state: null };
    const p = latest.payload || {};
    return {
      ...item,
      status: p.status ? String(p.status) : item.status,
      owner: p.owner ? String(p.owner) : item.owner,
      note: p.note !== undefined ? String(p.note) : item.note,
      evidence: p.evidence !== undefined ? String(p.evidence) : item.evidence,
      sync_state: latest.sync_state,
    };
  }

  function getEffectivePlaytest(gameIdOrKey, basePlaytest) {
    const gid = GAME_KEY_TO_ID[gameIdOrKey] || gameIdOrKey;
    const gkey = GAME_ID_TO_KEY[gid] || gameIdOrKey;
    const pt = basePlaytest
      ? {
          latest_build: { ...(basePlaytest.latest_build || {}) },
          director_playtest: { ...(basePlaytest.director_playtest || {}) },
          beta_testers: { ...(basePlaytest.beta_testers || {}) },
          cleared_for_playtest: Boolean(basePlaytest.cleared_for_playtest),
        }
      : {
          latest_build: {},
          director_playtest: { status: "blocked_by_p0", build_tested: "", date: "", notes: "" },
          beta_testers: { status: "not_open", count: 0, build: "", open_blockers: 0, notes: "" },
          cleared_for_playtest: false,
        };

    let syncState = null;
    for (const cmd of getAllCommandsChronological()) {
      if (cmd.type !== "log_playtest") continue;
      const targetRaw = String(cmd.payload?.game || cmd.target_id || "").toLowerCase();
      const targetGid = GAME_KEY_TO_ID[targetRaw] || targetRaw;
      if (targetGid !== gid && targetRaw !== gkey) continue;
      syncState = cmd.sync_state;
      const p = cmd.payload || {};
      const track = String(p.track || "director").toLowerCase();
      if (track === "beta") {
        if (p.status) pt.beta_testers.status = String(p.status);
        if (p.count !== undefined) pt.beta_testers.count = Number(p.count);
        if (p.build !== undefined) pt.beta_testers.build = String(p.build);
        if (p.open_blockers !== undefined) pt.beta_testers.open_blockers = Number(p.open_blockers);
        if (p.notes !== undefined) pt.beta_testers.notes = String(p.notes);
      } else {
        if (p.status) pt.director_playtest.status = String(p.status);
        if (p.build_tested !== undefined) pt.director_playtest.build_tested = String(p.build_tested);
        if (p.date !== undefined) pt.director_playtest.date = String(p.date);
        else if (cmd.created_at) pt.director_playtest.date = String(cmd.created_at).slice(0, 10);
        if (p.notes !== undefined) pt.director_playtest.notes = String(p.notes);
      }
    }
    pt.sync_state = syncState;
    return pt;
  }

  function updateNavBadges() {
    const reviewView = state.views.review;
    const reviewItems = reviewView ? normalizeReviewItems(reviewView) : [];
    const decisions = reviewView ? normalizePrdDecisions(reviewView) : [];
    const pendingReviewCount =
      reviewItems.filter((i) => i.isPending).length +
      decisions.filter((d) => d.isOpen).length;

    for (const id of ["#nav-review-badge", "#rail-review-badge"]) {
      const el = $(id);
      if (!el) continue;
      if (pendingReviewCount > 0) {
        el.textContent = String(pendingReviewCount);
        el.classList.remove("hidden");
      } else {
        el.classList.add("hidden");
      }
    }

    const canonCount = window.CanonPage && state.views.canon ? window.CanonPage.waitingCount(state.views.canon, canonApi) : 0;
    for (const id of ["#nav-canon-badge", "#rail-canon-badge"]) {
      const el = $(id);
      if (!el) continue;
      el.textContent = String(canonCount);
      el.classList.toggle("hidden", !canonCount);
    }

    const socialsView = state.views.socials;
    const comments = socialsView ? normalizeComments(socialsView) : [];
    const unrepliedCount = comments.filter((c) => !c.replied).length;

    for (const id of ["#nav-socials-badge", "#rail-socials-badge"]) {
      const el = $(id);
      if (!el) continue;
      if (unrepliedCount > 0) {
        el.textContent = String(unrepliedCount);
        el.classList.remove("hidden");
      } else {
        el.classList.add("hidden");
      }
    }
  }

  /* ---- Deep-Link Router & Tab Switching ---- */

  function headingSlug(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");
  }

  function scrollToReaderAnchor(anchor) {
    if (!anchor) return;
    const body = $("#reader-body");
    const scroller = $("#reader-scroll");
    if (!body || !scroller) return;
    const rawAnchor = String(anchor || "").trim();
    const needle = headingSlug(rawAnchor);
    if (!needle) return;

    const headings = Array.from(body.querySelectorAll("h1, h2, h3, h4"));
    const secMatch = rawAnchor.match(/^(\d+(?:\.\d+)*)/);
    const secNum = secMatch ? secMatch[1] : "";
    const secSlug = secNum ? headingSlug(secNum) : "";
    const allTokens = needle.split("-").filter((t) => t.length >= 2);
    const wordTokens = allTokens.filter((t) => !/^\d+$/.test(t));

    let target = null;

    // 1. Exact heading id or strict prefix match (prevents #5 from matching #15 / #25)
    if (headings.length) {
      target =
        headings.find((h) => h.id === needle) ||
        headings.find((h) => h.id && h.id.startsWith(`${needle}-`));
    }

    // 2. If anchor has descriptive keywords, try matching a specific heading OR exact content block first
    if (!target && wordTokens.length) {
      let bestH = null;
      let bestHScore = 0;
      for (const h of headings) {
        const hay = (h.id || headingSlug(h.textContent)).toLowerCase();
        const hitCount = wordTokens.filter((tok) => hay.includes(tok)).length;
        if (hitCount === wordTokens.length) {
          const score = wordTokens.reduce((s, tok) => s + tok.length, 0);
          if (score > bestHScore) {
            bestHScore = score;
            bestH = h;
          }
        }
      }
      if (bestH) {
        target = bestH;
      } else {
        const blocks = Array.from(body.querySelectorAll("li, p, tr"));
        let bestBlock = null;
        let bestBlockScore = 0;
        for (const el of blocks) {
          const txt = String(el.textContent || "").toLowerCase();
          if (!wordTokens.every((t) => txt.includes(t))) continue;
          const strongTxt = Array.from(el.querySelectorAll("strong, b"))
            .map((s) => String(s.textContent || "").toLowerCase())
            .join(" ");
          const strongHits = wordTokens.filter((t) => strongTxt.includes(t)).length;
          const score = strongHits * 10 + wordTokens.length;
          if (score > bestBlockScore) {
            bestBlockScore = score;
            bestBlock = el;
          }
        }
        if (bestBlock) target = bestBlock;
      }
    }

    // 3. Leading dotted section number match (e.g. "2.1-2.2" -> "2.1", "4.1-4.2" -> "4.1", "5" -> "5.")
    if (!target && secNum && headings.length) {
      const secRe = new RegExp(`^${secNum.replace(/\./g, "\\.")}(?:\\.|\\s|:|$)`);
      target =
        headings.find((h) => secRe.test(String(h.textContent || "").trim())) ||
        headings.find((h) => h.id === secSlug || (h.id && h.id.startsWith(`${secSlug}-`)));
    }

    // 4. Broad heading token fallback
    if (!target && allTokens.length && headings.length) {
      let best = null;
      let bestScore = 0;
      for (const h of headings) {
        const hay = (h.id || headingSlug(h.textContent)).toLowerCase();
        let score = 0;
        for (const tok of allTokens) {
          if (hay.includes(tok)) score += tok.length;
        }
        if (score > bestScore) {
          bestScore = score;
          best = h;
        }
      }
      if (bestScore >= 2) target = best;
    }

    if (target) {
      requestAnimationFrame(() => {
        const bodyRect = scroller.getBoundingClientRect();
        const tgtRect = target.getBoundingClientRect();
        const relTop = tgtRect.top - bodyRect.top + scroller.scrollTop;
        const top = Math.max(0, relTop - Math.max(24, scroller.clientHeight * 0.22));
        scroller.scrollTo({ top, behavior: "smooth" });
        target.classList.remove("reader-anchor-hit", "deep-link-hit");
        void target.offsetWidth;
        target.classList.add("reader-anchor-hit", "deep-link-hit");
        setTimeout(() => target.classList.remove("reader-anchor-hit", "deep-link-hit"), 2800);
      });
    }
  }

  function openPrdBySlug(slugWithAnchor, explicitAnchor) {
    const raw = String(slugWithAnchor || "");
    const hashIdx = raw.indexOf("#");
    const slugPart = hashIdx >= 0 ? raw.slice(0, hashIdx) : raw;
    const anchor = explicitAnchor || (hashIdx >= 0 ? raw.slice(hashIdx + 1) : "");
    const clean = sanitizeSlug(slugPart);
    if (!clean) return;
    const prds = (state.views.pulse && state.views.pulse.prds) || [];
    const prd = prds.find((p) => sanitizeSlug(p.slug) === clean);
    openReaderModal({
      targetId: prd ? prd.id : clean,
      targetType: "prd",
      slug: clean,
      anchor,
      apiBase: "/admin/api/prds",
      cacheKey: "prds",
      title: prd ? prd.title : clean,
      metaBadgesHtml: prd
        ? `<span class="pill pill-amber">${esc(prd.game || "Game PRD")}</span><span class="pill pill-muted mono">${esc(prd.size_kb != null ? `${prd.size_kb} KB` : "")}</span>${anchor ? `<span class="pill pill-blue">#${esc(anchor)}</span>` : ""}`
        : anchor
        ? `<span class="pill pill-blue">#${esc(anchor)}</span>`
        : "",
      fallbackBrief: (prd && prd.summary) || "",
    });
  }

  function openDevlogBySlug(rawSlug, explicitId = "") {
    const clean = sanitizeSlug(rawSlug);
    if (!clean) return;
    const articles =
      (state.views.socials &&
        ((state.views.socials.devblog_backlog && state.views.socials.devblog_backlog.articles) ||
          state.views.socials.devblogs)) ||
      [];
    const art = articles.find(
      (a) =>
        (explicitId && (String(a.review_id || "") === String(explicitId) || String(a.id || "") === String(explicitId))) ||
        sanitizeSlug(a.slug || a.id) === clean
    );
    openReaderModal({
      targetId: (art && (art.review_id || art.id)) || explicitId || clean,
      targetType: "devblog",
      slug: clean,
      apiBase: "/admin/api/devlogs",
      cacheKey: "devlogs",
      title: art ? art.title : clean,
      metaBadgesHtml: art
        ? `<span class="pill pill-blue">${esc(art.window_group || art.release_window || "Devblog")}</span><span class="pill pill-muted">${esc(art.game_scope || "")}</span>`
        : `<span class="pill pill-blue">Devblog</span>`,
      markdown: (art && art.draft_markdown) || "",
      fallbackBrief: (art && art.brief_markdown) || "",
    });
  }

  function getReaderScrollMap() {
    const m = storageGet(READER_SCROLL_KEY, {});
    return m && typeof m === "object" && !Array.isArray(m) ? m : {};
  }

  function saveReaderScrollPos(key, top) {
    if (!key) return;
    const m = getReaderScrollMap();
    m[String(key)] = Math.max(0, Math.round(Number(top) || 0));
    storageSet(READER_SCROLL_KEY, m);
  }

  function getReaderInlinePins(targetId) {
    if (!targetId) return [];
    const all = storageGet(READER_PINS_KEY, {});
    const arr = all && typeof all === "object" ? all[String(targetId)] : null;
    return Array.isArray(arr) ? arr : [];
  }

  function setReaderInlinePins(targetId, pins) {
    if (!targetId) return;
    const all = storageGet(READER_PINS_KEY, {});
    const next = all && typeof all === "object" && !Array.isArray(all) ? { ...all } : {};
    if (pins && pins.length) next[String(targetId)] = pins;
    else delete next[String(targetId)];
    storageSet(READER_PINS_KEY, next);
  }

  function formatReaderCombinedNote(summaryNote, inlinePins) {
    const parts = [];
    const cleanSummary = String(summaryNote || "").trim();
    if (cleanSummary) parts.push(cleanSummary);
    const validPins = (inlinePins || []).filter((p) => String(p.note || "").trim() || String(p.quote || "").trim());
    if (validPins.length) {
      const pinLines = validPins.map((p, idx) => {
        const loc = p.heading ? `[${p.heading}] ` : "";
        const q = p.quote ? `"${String(p.quote).slice(0, 120)}" -> ` : "";
        const n = String(p.note || "").trim() || "Needs edit";
        return `${idx + 1}. ${loc}${q}${n}`;
      });
      parts.push(`Inline copy notes:\n${pinLines.join("\n")}`);
    }
    return parts.join("\n\n").trim();
  }

  function renderLineDiffHtml(prevMd, curMd) {
    const a = String(prevMd || "").replace(/\r\n/g, "\n").split("\n");
    const b = String(curMd || "").replace(/\r\n/g, "\n").split("\n");
    const prevSet = new Set(a);
    const curSet = new Set(b);
    const out = [];
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        out.push(`<div class="reader-diff-line reader-diff-ctx">  ${esc(b[j])}</div>`);
        i++;
        j++;
      } else if (i < a.length && !curSet.has(a[i])) {
        out.push(`<div class="reader-diff-line reader-diff-del">- ${esc(a[i])}</div>`);
        i++;
      } else if (j < b.length && !prevSet.has(b[j])) {
        out.push(`<div class="reader-diff-line reader-diff-add">+ ${esc(b[j])}</div>`);
        j++;
      } else {
        if (i < a.length) {
          out.push(`<div class="reader-diff-line reader-diff-del">- ${esc(a[i])}</div>`);
          i++;
        }
        if (j < b.length) {
          out.push(`<div class="reader-diff-line reader-diff-add">+ ${esc(b[j])}</div>`);
          j++;
        }
      }
    }
    return `<div class="reader-diff-wrap">${out.join("")}</div>`;
  }

  function getReviewQueueOrder() {
    if (!state.views.review) return [];
    const norm = normalizeReviewItems(state.views.review);
    const pending = norm.filter((i) => i.isPending);
    return (pending.length ? pending : norm).map((i) => i.id);
  }

  function updateQueueNavButtons(prevSel, nextSel, reviewItemId) {
    const prevBtn = $(prevSel);
    const nextBtn = $(nextSel);
    if (!prevBtn || !nextBtn) return;
    const order = reviewItemId ? getReviewQueueOrder() : [];
    const idx = reviewItemId ? order.indexOf(reviewItemId) : -1;
    const show = idx >= 0 && order.length > 1;
    prevBtn.classList.toggle("hidden", !show);
    nextBtn.classList.toggle("hidden", !show);
    if (show) {
      prevBtn.disabled = idx <= 0;
      nextBtn.disabled = idx >= order.length - 1;
    }
  }

  function navigateReviewQueue(delta) {
    if (!state.modal || !state.modal.reviewItemId) return false;
    const order = getReviewQueueOrder();
    const idx = order.indexOf(state.modal.reviewItemId);
    if (idx < 0) return false;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= order.length) return false;
    return inspectReviewItemById(order[nextIdx]);
  }

  function inspectReviewItemById(rawId) {
    if (!rawId || !state.views.review) return false;
    const norm = normalizeReviewItems(state.views.review);
    const item =
      norm.find((i) => i.id === rawId) ||
      norm.find((i) => i.target_id === rawId || i.asset_id === rawId);
    if (!item) return false;
    if (item.target_type === "devblog" || item.bucket === "devblogs") {
      openReaderModal({
        targetId: item.target_id,
        reviewItemId: item.id,
        slug: item.slug || item.target_id,
        title: item.title,
        metaBadgesHtml: `<span class="pill pill-blue">${esc(item.category)}</span><span>${esc(item.provenance)}</span>`,
        markdown: item.draft_markdown || "",
        fallbackBrief: item.subtitle || item.note || "",
        priorFeedback: Array.isArray(item.prior_feedback) ? item.prior_feedback : [],
      });
    } else {
      openLightboxModal({
        targetId: item.target_id,
        reviewItemId: item.id,
        pinTargetId: item.asset_id || item.target_id,
        altTargetIds: [item.target_id, item.id, item.asset_id].filter(Boolean),
        targetType: item.target_type || "asset",
        title: item.title,
        subtitle: `${item.provenance}${item.subtitle ? ` · ${item.subtitle}` : ""}`,
        generationContext: String(item.generation_context || ""),
        resubmittedAt: String(item.resubmitted_at || ""),
        versionHash: String(item.version_hash || ""),
        cardVersionHash: String(item.version_hash || ""),
        fullUrl: item.full_url || item.thumb_url || "",
        thumbUrl: item.thumb_url || "",
        videoUrl: item.video_url || "",
        spoilerClass: item.spoiler_class,
        basePins: item.pins,
        attachments: Array.isArray(item.attachments) ? item.attachments : [],
        priorFeedback: Array.isArray(item.prior_feedback) ? item.prior_feedback : [],
      });
    }
    return true;
  }

  function normalizeGameCodeKey(raw, fallback = "") {
    const val = String(raw || "").trim().toLowerCase();
    if (!val) return fallback;
    if (GAME_KEY_TO_ID[val]) return val;
    if (GAME_ID_TO_KEY[val]) return GAME_ID_TO_KEY[val];
    return fallback;
  }

  function normalizeGameId(raw, fallback = "") {
    const val = String(raw || "").trim().toLowerCase();
    if (!val) return fallback;
    if (val === "all") return "all";
    if (GAME_KEY_TO_ID[val]) return GAME_KEY_TO_ID[val];
    if (GAME_ID_TO_KEY[val]) return val;
    return String(raw || "").trim() || fallback;
  }

  function scrollAndHighlight(selector) {
    if (!selector) return false;
    const findEl = () => {
      try {
        return document.querySelector(selector);
      } catch {
        return null;
      }
    };
    const pulseEl = (el) => {
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.remove("deep-link-hit", "is-highlighted");
      void el.offsetWidth;
      el.classList.add("deep-link-hit", "is-highlighted");
      setTimeout(() => el.classList.remove("deep-link-hit", "is-highlighted"), 2600);
    };
    const immediate = findEl();
    if (immediate) {
      requestAnimationFrame(() => pulseEl(immediate));
      return true;
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const delayed = findEl();
        if (delayed) pulseEl(delayed);
      });
    });
    return false;
  }

  function applyPendingScrollHighlight() {
    if (!state.views[state.tab]) return;

    if (state.pendingPillarTarget && state.tab === "pulse") {
      const { gameKey, pillarQuery } = state.pendingPillarTarget;
      const g = state.views.pulse.games && state.views.pulse.games[gameKey];
      if (g && Array.isArray(g.pillars)) {
        const q = pillarQuery.toLowerCase();
        const match =
          g.pillars.find((p) => p.name.toLowerCase() === q) ||
          g.pillars.find((p) => p.name.toLowerCase().includes(q));
        if (match) {
          const pKey = `${g.key}:${match.name}`;
          state.expandedPillars.add(pKey);
          state.pendingScrollSelector = `[data-pillar-card="${CSS.escape(pKey)}"]`;
          state.pendingPillarTarget = null;
          renderPulse();
        }
      }
    }

    if (state.pendingNavigationAction && (!state.pendingNavigationAction.tab || state.pendingNavigationAction.tab === state.tab)) {
      const act = state.pendingNavigationAction;
      state.pendingNavigationAction = null;
      if (act.type === "review_item") {
        const items = normalizeReviewItems(state.views.review);
        const found = items.find((i) => i.target_id === act.id || i.id === act.id || i.asset_id === act.id || i.work_item_id === act.id);
        if (found && (found.isPending || found.isDeferred)) {
          state.pendingScrollSelector = `[data-review-card="${CSS.escape(found.target_id)}"]`;
          if (act.inspect) inspectReviewItemById(found.id);
        } else if (found && !found.isPending) {
          showToast(found.status === "approved" ? "Already approved & promoted to canon" : "Item is currently in AI Studio rework queue");
        }
      } else if (act.type === "social_comment") {
        const comments = normalizeComments(state.views.socials);
        const found = comments.find((c) => String(c.id) === String(act.id));
        if (found && found.replied && !state.showRepliedComments) {
          state.showRepliedComments = true;
          renderSocials();
        }
      } else if (act.type === "social_post") {
        state.openSocialPosts = (state.openSocialPosts || new Set()).add(String(act.id));
        state.showEarlierPosts = true;
        renderSocials();
      } else if (act.type === "cast_stage") {
        openCastModal(act.charId, act.stage || "s1");
      } else if (act.type === "playtest") {
        openPlaytestModal(act.gameId);
      }
    }

    if (!state.pendingScrollSelector) return;
    const sel = state.pendingScrollSelector;
    state.pendingScrollSelector = null;
    scrollAndHighlight(sel);
  }

  function navigateToTarget(rawTarget) {
    const target = String(rawTarget || "").trim();
    if (!target) return;
    if (/^https?:\/\//i.test(target)) {
      window.open(target, "_blank", "noopener,noreferrer");
      return;
    }
    if (!target.startsWith("#")) return;

    const afterHash = target.slice(1);
    const subHashIdx = afterHash.indexOf("#");
    const routePart = subHashIdx >= 0 ? afterHash.slice(0, subHashIdx) : afterHash;
    const subAnchor = subHashIdx >= 0 ? afterHash.slice(subHashIdx + 1) : "";
    const [baseRaw, queryRaw] = routePart.split("?");
    const base = String(baseRaw || "pulse").toLowerCase();
    const params = new URLSearchParams(queryRaw || "");

    state.pendingScrollSelector = null;
    state.pendingNavigationAction = null;
    state.pendingPillarTarget = null;

    if (base === "prd") {
      const slug = params.get("slug") || "";
      const section = params.get("section") || params.get("anchor") || subAnchor || "";
      if (slug) openPrdBySlug(slug, section);
      return;
    }

    if (base === "devlog") {
      const slug = params.get("slug") || params.get("id") || subAnchor || "";
      if (slug) openDevlogBySlug(slug);
      return;
    }

    if (base === "pulse") {
      const gKey = normalizeGameCodeKey(params.get("game"), "");
      if (gKey && PULSE_SUBTABS.some((s) => s.id === gKey)) {
        state.pulseSubTab = gKey;
      }
      const viewMode = String(params.get("view") || "").toLowerCase();
      if (viewMode === "wbs") {
        state.gamePulseView = "wbs";
      } else if (viewMode === "overview") {
        state.gamePulseView = "overview";
      }
      const wbsNodeId = params.get("node");
      if (wbsNodeId) {
        state.gamePulseView = "wbs";
        state.selectedWbsNode = wbsNodeId;
        state.pendingScrollSelector = `[data-wbs-node="${CSS.escape(wbsNodeId)}"]`;
      }
      const pillar = params.get("pillar");
      if (pillar) {
        const targetGameKey = state.pulseSubTab === "studio" ? "t1" : state.pulseSubTab;
        if (state.pulseSubTab === "studio") state.pulseSubTab = targetGameKey;
        const pKey = `${targetGameKey}:${pillar}`;
        state.expandedPillars.add(pKey);
        state.pendingPillarTarget = { gameKey: targetGameKey, pillarQuery: pillar };
        state.pendingScrollSelector = `[data-pillar-card="${CSS.escape(pKey)}"]`;
      }
      if (params.get("action") === "playtest") {
        const gid = GAME_KEY_TO_ID[state.pulseSubTab] || "tc-2d";
        if (state.views.pulse) {
          setActiveTab("pulse");
          openPlaytestModal(gid);
        } else {
          state.pendingNavigationAction = { tab: "pulse", type: "playtest", gameId: gid };
          setActiveTab("pulse");
        }
        return;
      }
      setActiveTab("pulse");
      return;
    }

    if (base === "review") {
      const decId = params.get("decision");
      const inspectId = params.get("inspect");
      const itemId = params.get("item") || params.get("id") || inspectId;
      const g = params.get("game");
      state.reviewFilter = "needs_review";
      if (g) state.reviewGameFilter = normalizeGameId(g, "all");
      else if (decId || itemId) state.reviewGameFilter = "all";
      if (decId) {
        state.pendingScrollSelector = `[data-decision-card="${CSS.escape(decId)}"]`;
      } else if (itemId) {
        const items = state.views.review ? normalizeReviewItems(state.views.review) : [];
        const found = items.find((i) => i.target_id === itemId || i.id === itemId || i.asset_id === itemId || i.work_item_id === itemId);
        state.pendingScrollSelector = `[data-review-card="${CSS.escape(found ? found.target_id : itemId)}"]`;
        state.pendingNavigationAction = {
          tab: "review",
          type: "review_item",
          id: found ? found.target_id : itemId,
          inspect: Boolean(inspectId),
        };
      }
      setActiveTab("review");
      return;
    }

    if (base === "world") {
      const g = params.get("game");
      if (g) state.worldGameFilter = normalizeGameId(g, "all");
      const charId = params.get("char");
      const stage = params.get("stage");
      const assetId = params.get("asset");
      const sceneId = params.get("scene");
      const bucketRaw = params.get("bucket");

      if (charId) {
        state.pendingScrollSelector = `[data-cast-card="${CSS.escape(charId)}"]`;
        if (stage) {
          state.pendingNavigationAction = {
            tab: "world",
            type: "cast_stage",
            charId,
            stage: stage.toLowerCase(),
          };
        }
      } else if (assetId) {
        if (!params.get("reuse")) state.assetReuseFilter = "all";
        if (!params.get("kind")) state.assetKindFilter = "all";
        state.pendingScrollSelector = `[data-asset-row="${CSS.escape(assetId)}"]`;
      } else if (sceneId) {
        state.pendingScrollSelector = `[data-scene-card="${CSS.escape(sceneId)}"]`;
      } else if (bucketRaw) {
        const bNorm = bucketRaw.toLowerCase().replace(/^g([1-6])$/, "game$1");
        if (STORY_BUCKET_ORDER.includes(bNorm)) state.storyBucket = bNorm;
        state.pendingScrollSelector = "#story-bible-card";
      } else if (g) {
        state.pendingScrollSelector = "#asset-usage-tracker";
      }
      setActiveTab("world");
      return;
    }

    if (base === "canon") {
      if (window.CanonPage) window.CanonPage.go({ part: params.get("part"), entry: params.get("entry") });
      setActiveTab("canon");
      return;
    }

    if (base === "socials") {
      const devlogSlug = params.get("devlog");
      if (devlogSlug) {
        openDevlogBySlug(devlogSlug);
        return;
      }
      const commentId = params.get("comment");
      const postId = params.get("post");
      if (commentId) {
        state.pendingScrollSelector = `[data-comment-id="${CSS.escape(commentId)}"]`;
        state.pendingNavigationAction = { tab: "socials", type: "social_comment", id: commentId };
      } else if (postId) {
        state.pendingScrollSelector = `[data-social-post="${CSS.escape(postId)}"]`;
        state.pendingNavigationAction = { tab: "socials", type: "social_post", id: postId };
      }
      setActiveTab("socials");
      return;
    }

    if (base === "qa") {
      const g = params.get("game");
      const item = params.get("item");
      const playtest = params.get("playtest");
      if (g) state.qaWorkGame = normalizeGameId(g, "all");
      if (playtest) {
        const ptGameId = normalizeGameId(playtest, "tc-2d");
        if (!g) state.qaWorkGame = ptGameId;
        state.pendingScrollSelector = `[data-playtest-card="${CSS.escape(ptGameId)}"]`;
      } else if (item) {
        state.qaWorkStatus = "all";
        state.qaWorkPriority = "all";
        state.qaWorkOwner = "all";
        state.pendingScrollSelector = `[data-work-item="${CSS.escape(item)}"]`;
      } else {
        state.pendingScrollSelector = "#qa-work-tracker";
      }
      setActiveTab("qa");
    }
  }
  const navigateActionTarget = navigateToTarget;

  /* The Lore & Canon page lives in canon.js. */
  const canonApi = {
    esc,
    submitCommand,
    getDraft,
    setDraft,
    latestCommand: getLatestCommandFor,
  };

  function renderCanon() {
    const panel = $("#tab-canon");
    if (panel && window.CanonPage) window.CanonPage.render(panel, state.views.canon, canonApi);
  }

  function setActiveTab(tabName) {
    if (!TABS.includes(tabName)) tabName = "pulse";
    state.tab = tabName;
    if (window.location.hash !== `#${tabName}`) {
      try {
        history.replaceState(null, "", `#${tabName}`);
      } catch {
        window.location.hash = `#${tabName}`;
      }
    }

    for (const btn of document.querySelectorAll(".bnav-btn, .rail-btn")) {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    }
    for (const panel of document.querySelectorAll(".tab-panel")) {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    }

    const meta = TAB_META[tabName];
    const titleEl = $("#page-title");
    const subEl = $("#page-subtitle");
    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.subtitle;

    renderTabIfSafe(tabName, { force: true });
    updateFreshnessPill();
    fetchView(tabName);
  }

  function renderTabIfSafe(tabName, { force = false } = {}) {
    if (!force && hasActiveModalOrFocusedInput()) {
      state.dirtyTabs.add(tabName);
      return;
    }
    const scrollY = window.scrollY;
    state.dirtyTabs.delete(tabName);

    try {
      if (tabName === "pulse") renderPulse();
      else if (tabName === "review") renderReview();
      else if (tabName === "world") renderWorld();
      else if (tabName === "canon") renderCanon();
      else if (tabName === "socials") renderSocials();
      else if (tabName === "qa") renderQa();
    } catch (err) {
      console.error(`[Director] Failed to render tab "${tabName}":`, err);
      const panel = $(`#tab-${tabName}`);
      if (panel) {
        const msg = err && err.message ? err.message : String(err);
        panel.innerHTML = `
          <div class="card" role="alert" style="border-color: var(--red, #e05252);">
            <h3 style="margin:0 0 6px;">Something went wrong loading ${esc(tabName)}</h3>
            <p class="small muted mono" style="margin:0 0 12px;word-break:break-word;">${esc(msg)}</p>
            <button type="button" class="btn btn-sm" id="tab-err-reload">Reload portal</button>
          </div>
        `;
        panel.querySelector("#tab-err-reload")?.addEventListener("click", () => location.reload());
      }
    }

    applyPendingScrollHighlight();

    if (!force && scrollY > 0) {
      window.scrollTo(0, scrollY);
    }
  }

  /* ---- Tab 1: Pulse ---- */

  function inferOwnerTag(item) {
    const raw = String(item.owner || item.tag || item.actor || "").toLowerCase();
    if (raw === "you" || raw === "brandon" || raw === "director") return { label: "You", tone: "pill-amber" };
    if (raw === "external" || raw === "valve") return { label: "External", tone: "pill-violet" };
    if (raw === "studio" || raw === "agents") return { label: "Studio", tone: "pill-blue" };

    const text = `${item.title || ""} ${item.status || ""} ${item.detail || ""}`.toLowerCase();
    if (text.includes("valve")) return { label: "External", tone: "pill-violet" };
    if (
      text.includes("brandon") ||
      text.includes("review") ||
      text.includes("sign-off") ||
      text.includes("lock") ||
      text.includes("flip") ||
      text.includes("publish patreon")
    ) {
      return { label: "You", tone: "pill-amber" };
    }
    return { label: "Studio", tone: "pill-blue" };
  }

  function computeFourGameBars(game) {
    if (Array.isArray(game.health_bars) && game.health_bars.length) {
      return game.health_bars;
    }
    if (Array.isArray(game.bars) && game.bars.length) {
      return game.bars;
    }
    if (game.bars && typeof game.bars === "object" && !Array.isArray(game.bars)) {
      const labelMap = {
        story: "Story",
        art_canon: "Art/Canon",
        gameplay_balance: "Balance",
        qa_ship: "QA/Ship",
      };
      return Object.entries(game.bars).map(([k, v]) => ({
        label: labelMap[k] || k,
        pct: Number((v && v.pct) || 0),
        tone: (v && v.status) || "green",
      }));
    }
    const pillars = game.pillars || {};
    const statusToPct = (s) => {
      const low = String(s || "").toLowerCase();
      if (low === "green") return { pct: 100, tone: "green" };
      if (low === "amber" || low === "yellow") return { pct: 68, tone: "amber" };
      if (low === "red") return { pct: 32, tone: "red" };
      return { pct: 75, tone: "blue" };
    };
    const pick = (...names) => {
      for (const n of names) {
        for (const [k, v] of Object.entries(pillars)) {
          if (k.toLowerCase().includes(n)) return statusToPct(v && v.status);
        }
      }
      return statusToPct(game.readiness_light || "green");
    };
    return [
      { label: "Story", ...pick("story", "universe", "canon") },
      { label: "Art/Canon", ...pick("canon", "visual", "art") },
      { label: "Balance", ...pick("balance", "playtest", "traction") },
      { label: "QA/Ship", ...pick("qa", "launch", "build") },
    ];
  }

  function getPausedGameSet(viewOverride) {
    const pv = viewOverride || state.views.pulse || {};
    const out = new Set();
    for (const raw of pv.paused_games || []) {
      const k = String(raw || "").trim().toLowerCase();
      if (k) out.add(GAME_KEY_TO_ID[k] || k);
    }
    const allIds = ["tc-2d", "tc-3d", "tc-sc", "tc-g4"];
    for (const gid of allIds) {
      const latest = getLatestCommandFor(gid, new Set(["set_game_paused"]));
      if (latest && latest.payload && typeof latest.payload.paused === "boolean") {
        if (latest.payload.paused) out.add(gid);
        else out.delete(gid);
      }
    }
    return out;
  }

  function isGamePaused(gameIdOrKey, viewOverride) {
    const k = String(gameIdOrKey || "").trim().toLowerCase();
    const gid = GAME_KEY_TO_ID[k] || k;
    return getPausedGameSet(viewOverride).has(gid);
  }

  function getEffectiveMarketingLifecycles() {
    const socList = (state.views.socials && Array.isArray(state.views.socials.marketing_lifecycles))
      ? state.views.socials.marketing_lifecycles
      : [];
    const regGames = (state.registry && Array.isArray(state.registry.games)) ? state.registry.games : [];
    const byKey = new Map();
    const seedRow = (key, raw) => {
      const k = String(key || "").trim().toLowerCase();
      if (!k) return;
      const mkt = (raw && raw.marketing && typeof raw.marketing === "object") ? raw.marketing : raw || {};
      byKey.set(k, {
        key: k,
        id: String(raw.id || GAME_KEY_TO_ID[k] || k),
        label: String(raw.label || k.toUpperCase()),
        title: String(raw.title || raw.display_title || k.toUpperCase()),
        stage: String(mkt.stage || raw.stage || (k === "t1" ? "coming_soon" : "unannounced")).toLowerCase(),
        teaser_terms: Array.isArray(mkt.teaser_terms) ? [...mkt.teaser_terms] : [],
        core_terms: Array.isArray(mkt.core_terms) ? [...mkt.core_terms] : [],
        endgame_blackout_terms: Array.isArray(mkt.endgame_blackout_terms) ? [...mkt.endgame_blackout_terms] : [],
        unlocked_spoilers: Array.isArray(mkt.unlocked_spoilers) ? mkt.unlocked_spoilers.map((x) => String(x).toLowerCase()) : [],
        sync_state: null,
      });
    };
    for (const rg of regGames) seedRow(rg.key, rg);
    for (const sg of socList) seedRow(sg.key, sg);
    for (const defKey of ["t1", "t2", "t3", "t4", "t5", "t6"]) {
      if (!byKey.has(defKey)) seedRow(defKey, { key: defKey, label: defKey.toUpperCase(), title: defKey.toUpperCase() });
    }

    for (const cmd of getAllCommandsChronological()) {
      if (cmd.type !== "SET_MARKETING_STAGE" && cmd.type !== "set_marketing_stage") continue;
      const p = cmd.payload || {};
      const rawGame = String(p.game || cmd.target_id || "").trim().toLowerCase();
      const k = GAME_ID_TO_KEY[rawGame] || rawGame;
      const entry = byKey.get(k);
      if (!entry) continue;
      const nextStage = String(p.stage || "").trim().toLowerCase();
      if (MARKETING_STAGE_BY_ID[nextStage]) {
        entry.stage = nextStage;
      }
      if (Array.isArray(p.unlock_spoilers)) {
        for (const u of p.unlock_spoilers) {
          const us = String(u || "").trim().toLowerCase();
          if (us && !entry.unlocked_spoilers.includes(us)) entry.unlocked_spoilers.push(us);
        }
      }
      if (Array.isArray(p.lock_spoilers)) {
        const lockSet = new Set(p.lock_spoilers.map((x) => String(x || "").trim().toLowerCase()));
        entry.unlocked_spoilers = entry.unlocked_spoilers.filter((x) => !lockSet.has(x));
      }
      entry.sync_state = cmd.sync_state || "synced";
    }
    return Array.from(byKey.values());
  }

  function getEffectiveGameMarketing(gameKeyOrId) {
    const raw = String(gameKeyOrId || "").trim().toLowerCase();
    const k = GAME_ID_TO_KEY[raw] || raw;
    return getEffectiveMarketingLifecycles().find((m) => m.key === k) || {
      key: k || "t1",
      stage: k === "t1" ? "coming_soon" : "unannounced",
      teaser_terms: [],
      core_terms: [],
      endgame_blackout_terms: [],
      unlocked_spoilers: [],
      sync_state: null,
    };
  }

  function isEffectiveAssetSpoilerSafe(asset) {
    if (!asset) return false;
    const home = String(asset.home_game || (Array.isArray(asset.games) && asset.games[0]) || "").trim().toLowerCase();
    const tier = String(asset.spoiler_tier || "").trim().toLowerCase();
    if (!home || !tier) return Boolean(asset.spoiler_safe);
    const mkt = getEffectiveGameMarketing(home);
    const aid = String(asset.id || "").trim().toLowerCase();
    if (aid && mkt.unlocked_spoilers.includes(aid)) return true;
    if (tier === "endgame") return false;
    if (tier === "teaser") return mkt.stage !== "unannounced";
    return mkt.stage === "coming_soon" || mkt.stage === "launch" || mkt.stage === "post_launch";
  }

  function renderMarketingLifecyclesCardHtml() {
    const rows = getEffectiveMarketingLifecycles();
    return `
      <div class="section-head">
        <h2>Marketing Lifecycles &amp; Spoiler Gates</h2>
        <span class="pill pill-blue">Live Toggle</span>
      </div>
      <div class="card" style="margin-bottom:12px;">
        <div class="small muted" style="margin-bottom:10px;">
          Tap any game's stage to unlock its public marketing &amp; asset tiers automatically (<strong>Unannounced</strong> → <strong>Teaser</strong> → <strong>Coming Soon</strong> → <strong>Launch</strong> → <strong>Post-Launch</strong>). Endgame bosses &amp; twists stay locked unless you explicitly tap a chip below to release one.
        </div>
        <div class="list-stack">
          ${rows.map((row) => {
            const stMeta = MARKETING_STAGE_BY_ID[row.stage] || MARKETING_STAGES_UI[0];
            const isOpen = state.openMarketingSpoilerGames.has(row.key);
            const unlSet = new Set(row.unlocked_spoilers || []);
            const controllableTerms = [
              ...(row.core_terms || []).map((t) => ({ term: t, tier: "core" })),
              ...(row.endgame_blackout_terms || []).map((t) => ({ term: t, tier: "endgame" })),
            ];
            return `
              <div class="list-item" data-mkt-game-card="${esc(row.key)}">
                <div class="list-item-row" style="flex-wrap:wrap;gap:6px;">
                  <div class="pill-row">
                    <span class="pill pill-amber mono">${esc(row.label)}</span>
                    <strong style="font-size:14px;">${esc(row.title)}</strong>
                  </div>
                  <div class="pill-row">
                    <span class="pill ${stMeta.pillClass}">${esc(stMeta.label)}</span>
                    ${unlSet.size ? `<span class="pill pill-violet">🔓 ${unlSet.size} Released</span>` : ""}
                    ${row.sync_state ? renderSyncStatusBadge(row.sync_state) : ""}
                  </div>
                </div>
                <div class="filter-strip" role="group" aria-label="${esc(row.label)} Marketing Stage" style="margin-top:8px;">
                  ${MARKETING_STAGES_UI.map((st) => `
                    <button
                      type="button"
                      class="filter-pill ${row.stage === st.id ? "active" : ""}"
                      data-set-mkt-game="${esc(row.key)}"
                      data-set-mkt-stage="${esc(st.id)}"
                    >
                      <span>${esc(st.label)}</span>
                    </button>
                  `).join("")}
                </div>
                ${(controllableTerms.length || unlSet.size) ? `
                  <div style="margin-top:8px;">
                    <button type="button" class="btn btn-sm btn-ghost" data-toggle-mkt-drawer="${esc(row.key)}">
                      ${isOpen ? "Hide" : "Controlled Spoilers &amp; Terms"} (${controllableTerms.length}${unlSet.size ? ` · ${unlSet.size} unlocked` : ""})
                    </button>
                    ${isOpen ? `
                      <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);">
                        <div class="small muted" style="margin-bottom:6px;">Tap any gated term to intentionally release (🔓) or re-lock (🔒) it for ${esc(row.label)} marketing:</div>
                        <div class="pill-row" style="flex-wrap:wrap;gap:6px;">
                          ${controllableTerms.map(({ term, tier }) => {
                            const low = String(term).toLowerCase();
                            const isUnl = unlSet.has(low);
                            const autoOpen = tier === "core" && (row.stage === "coming_soon" || row.stage === "launch" || row.stage === "post_launch");
                            const labelPrefix = isUnl ? "🔓" : autoOpen ? "✓" : "🔒";
                            const pillCls = isUnl ? "pill-green" : autoOpen ? "pill-blue" : tier === "endgame" ? "pill-red" : "pill-muted";
                            return `
                              <button
                                type="button"
                                class="pill ${pillCls}"
                                style="cursor:pointer;border:1px solid rgba(255,255,255,0.16);"
                                data-toggle-mkt-spoiler="${esc(low)}"
                                data-mkt-game="${esc(row.key)}"
                                data-mkt-stage="${esc(row.stage)}"
                                data-mkt-unlocked="${isUnl ? "1" : "0"}"
                                title="${tier === "endgame" ? "Endgame blackout term (tap to override/lock)" : "Core term (auto-opens at Coming Soon, or tap to release early in Teaser)"}"
                              >
                                ${labelPrefix} ${esc(term)}
                              </button>
                            `;
                          }).join("")}
                        </div>
                      </div>
                    ` : ""}
                  </div>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  function inferReviewGameIds(rawGame, rawId) {
    const s = `${String(rawGame || "")} ${String(rawId || "")}`.toLowerCase();
    const matched = new Set();
    if (/(?:^|[^a-z0-9])(tc-2d|t1)(?:$|[^a-z0-9])|game\s*1\b|games\s*1\b/.test(s)) matched.add("tc-2d");
    if (/(?:^|[^a-z0-9])(tc-3d|t2)(?:$|[^a-z0-9])|game\s*2\b|games\s*2\b|&\s*2\b|3-?deeper/.test(s)) matched.add("tc-3d");
    if (/(?:^|[^a-z0-9])(tc-sc|t3)(?:$|[^a-z0-9])|game\s*3\b|games\s*3\b|&\s*3\b|supply\s*camp/.test(s)) matched.add("tc-sc");
    if (/(?:^|[^a-z0-9])(tc-g4|t4)(?:$|[^a-z0-9])|game\s*4\b|games\s*4\b|&\s*4\b|all\s*grown\s*up/.test(s)) matched.add("tc-g4");
    return matched;
  }

  function matchesReviewGameFilter(rawGame, rawId, gameFilter) {
    if (!gameFilter || gameFilter === "all") return true;
    return inferReviewGameIds(rawGame, rawId).has(gameFilter);
  }

  function isOnlyPausedGames(rawGame, rawId, pausedSet) {
    if (!pausedSet || pausedSet.size === 0) return false;
    const ids = inferReviewGameIds(rawGame, rawId);
    if (ids.size === 0) return false;
    for (const id of ids) {
      if (!pausedSet.has(id)) return false;
    }
    return true;
  }

  function readinessPillClass(light) {
    if (light === "green") return "pill-green";
    if (light === "red") return "pill-red";
    if (light === "muted") return "pill-muted";
    return "pill-amber";
  }

  function priorityPillClass(priority) {
    const p = String(priority || "").trim().toUpperCase();
    if (p === "P0" || p === "CRITICAL" || p === "BLOCKER") return "pill-red";
    if (p === "P1" || p === "HIGH") return "pill-amber";
    if (p === "P2" || p === "MEDIUM") return "pill-blue";
    return "pill-muted";
  }

  function playtestLabel(status) {
    const map = {
      blocked_by_p0: { label: "Blocked by P0", tone: "pill-red" },
      ready: { label: "Ready for Playtest", tone: "pill-amber" },
      in_progress: { label: "Playtest Active", tone: "pill-blue" },
      changes_requested: { label: "Changes Requested", tone: "pill-red" },
      signed_off: { label: "Signed Off", tone: "pill-green" },
      pre_prod: { label: "Pre-Prod", tone: "pill-muted" },
    };
    return map[String(status || "").toLowerCase()] || { label: String(status || "Pending"), tone: "pill-muted" };
  }

  function freshnessPillClass(status) {
    if (status === "green") return "pill-green";
    if (status === "red") return "pill-red";
    if (status === "muted") return "pill-muted";
    return "pill-amber";
  }

  const SPECIALIST_META = {
    "art-lead-animator": { icon: "🎨", cls: "pill-violet" },
    "modeler": { icon: "🧱", cls: "pill-amber" },
    "audio-director": { icon: "🎵", cls: "pill-blue" },
    "copywriter": { icon: "✍️", cls: "pill-amber" },
    "narrative-designer": { icon: "📖", cls: "pill-violet" },
    "ux-designer": { icon: "🧭", cls: "pill-blue" },
    "economist": { icon: "⚖️", cls: "pill-green" },
    "game-qa": { icon: "🧪", cls: "pill-green" },
    "build-engineer": { icon: "⚙️", cls: "pill-muted" },
    "vfx-lighting": { icon: "✨", cls: "pill-amber" },
    "release-manager": { icon: "🚀", cls: "pill-blue" },
    "producer": { icon: "🎬", cls: "pill-violet" },
  };

  function renderSpecialistBadgeHtml(specialist) {
    const key = String(specialist || "").trim();
    if (!key) return "";
    const meta = SPECIALIST_META[key] || { icon: "👤", cls: "pill-muted" };
    return `<span class="pill ${meta.cls} mono specialist-badge" title="Specialist: ${esc(key)}">${meta.icon} ${esc(key)}</span>`;
  }

  function renderStageBreadcrumbsHtml(item, forceAllDone = false) {
    const stages = Array.isArray(item?.pipeline_stages) ? item.pipeline_stages : [];
    if (stages.length < 2) return "";
    const isDone = forceAllDone || item.status === "done";
    const idx = Number(item.current_stage_index || 0);
    const parts = stages.map((st, i) => {
      let glyph = "○";
      let cls = "is-pending";
      if (isDone || i < idx) {
        glyph = "✓";
        cls = "is-done";
      } else if (i === idx) {
        glyph = "●";
        cls = "is-current";
      }
      return `<span class="stage-crumb ${cls} mono">${glyph} ${esc(st)}</span>`;
    });
    return `<div class="stage-breadcrumbs" aria-label="Pipeline stages">${parts.join(`<span class="stage-sep" aria-hidden="true">→</span>`)}</div>`;
  }

  function findWbsNodeInPulse(gameKey, nodeId) {
    const g = state.views.pulse?.games?.[gameKey];
    if (!g || !g.wbs || !Array.isArray(g.wbs.waves)) return null;
    for (const w of g.wbs.waves) {
      const found = (w.nodes || []).find((n) => n.id === nodeId);
      if (found) return found;
    }
    return null;
  }

  function renderActionRowHtml(item, opts = {}) {
    const isNeedsYou = Boolean(opts && typeof opts === "object" && opts.isNeedsYou);
    const target = String(item.action_target || "");
    const isExt = /^https?:\/\//i.test(target);
    const prio = item.priority ? `<span class="pill ${item.priority === "P0" ? "pill-red" : item.priority === "P1" ? "pill-amber" : "pill-muted"} mono">${esc(item.priority)}</span>` : "";
    const gameCode = item.game_code ? `<span class="pill pill-blue mono">${esc(item.game_code)}</span>` : "";
    const wbsPill = item.wbs ? `<span class="pill pill-muted mono">${esc(item.wbs)}</span>` : "";
    const daysBadge = item.days_waiting != null ? `<span class="pill pill-violet">${esc(item.days_waiting)}d waiting</span>` : "";
    const stLower = String(item.status || "").toLowerCase();
    const isRowBlocked = Boolean(item.is_blocked);
    const isBrandonOrReview =
      String(item.owner || "").toLowerCase() === "brandon" ||
      Boolean(item.awaiting_review) ||
      stLower === "pending_review";
    const ownerOrSpecialistBadge =
      isNeedsYou && isBrandonOrReview
        ? `<span class="pill pill-amber">You</span>`
        : renderSpecialistBadgeHtml(item.specialist);
    const liveStatusPill =
      stLower === "in_progress"
        ? `<span class="pill pill-green mono">🟢 Running</span>`
        : stLower === "todo" && !isRowBlocked && item.owner !== "brandon" && item.owner !== "external"
        ? `<span class="pill pill-blue mono">⏭️ Queued Next</span>`
        : "";
    const ctaText = `${esc(item.action_label || "Open")} ${isExt ? "↗" : "›"}`;
    const inner = `
      <div class="action-row-main">
        <div class="pill-row">
          ${liveStatusPill}
          ${gameCode}
          ${wbsPill}
          ${prio}
          ${ownerOrSpecialistBadge}
          ${daysBadge}
          <span class="small muted">${esc(item.pillar || item.detail || "")}</span>
        </div>
        <strong style="font-size:14px;">${esc(item.title)}</strong>
      </div>
      <span class="action-row-cta">${ctaText}</span>
    `;
    const primaryBtn = isExt
      ? `<a class="action-row-btn" href="${esc(target)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
      : `<button type="button" class="action-row-btn" data-action-target="${esc(target)}">${inner}</button>`;

    const unblocksCount = Number(item.unblocks_count || 0);
    const isBlocked = Boolean(item.is_blocked);
    const openBlockers = Array.isArray(item.open_blockers) ? item.open_blockers : [];
    const gKey = item.game_key || GAME_ID_TO_KEY[item.game] || "";
    const itemId = String(item.id || "");
    const isDominoOpen = Boolean(itemId && state.expandedDominoIds.has(itemId));

    const dominoChips = [];
    if (unblocksCount > 0) {
      dominoChips.push(
        `<button type="button" class="domino-chip domino-unblocks ${isDominoOpen ? "is-open" : ""}" data-toggle-domino="${esc(itemId)}">🔥 Unblocks ${esc(unblocksCount)}${item.leverage_score ? ` · L${esc(item.leverage_score)}` : ""} ${isDominoOpen ? "▾" : "▸"}</button>`
      );
    } else if (!isBlocked) {
      dominoChips.push(`<span class="domino-chip domino-standalone">⚡ Standalone</span>`);
    }
    if (isBlocked && openBlockers.length) {
      const reviewBlocker = openBlockers.find((b) => String(b.status || "").toLowerCase() === "pending_review");
      const firstBlocker = reviewBlocker || openBlockers[0];
      const blockerWbs = openBlockers.map((b) => b.wbs || b.id).join(", ");
      if (reviewBlocker) {
        dominoChips.push(
          `<button type="button" class="domino-chip domino-blocked" data-action-target="#review?item=${esc(reviewBlocker.id)}" title="Awaiting your review on ${esc(reviewBlocker.title || reviewBlocker.id)}">👀 Awaiting Review: ${esc(blockerWbs)} ›</button>`
        );
      } else {
        dominoChips.push(
          `<button type="button" class="domino-chip domino-blocked" data-jump-wbs="${esc(gKey)}" data-wbs-node-id="${esc(firstBlocker.id)}" title="Jump to upstream blocker ${esc(firstBlocker.title || firstBlocker.id)}">⏳ Blocked by ${esc(blockerWbs)} ↗</button>`
        );
      }
    }
    if (item.on_critical_path) {
      dominoChips.push(`<span class="domino-chip domino-critical">Critical Path</span>`);
    }

    let dominoDrawerHtml = "";
    if (isDominoOpen) {
      const upIds = Array.isArray(item.blocked_by) ? item.blocked_by : [];
      const downIds = Array.isArray(item.transitive_unblocks) && item.transitive_unblocks.length
        ? item.transitive_unblocks
        : Array.isArray(item.blocks)
        ? item.blocks
        : [];
      const upNodes = upIds.map((id) => findWbsNodeInPulse(gKey, id) || { id, wbs: id, title: id, status: "done" });
      const downNodes = downIds.map((id) => findWbsNodeInPulse(gKey, id) || { id, wbs: id, title: id, status: "todo" });

      const renderNodeJump = (n) => `
        <button type="button" class="domino-node-chip ${n.status === "done" ? "is-done" : ""}" data-jump-wbs="${esc(gKey)}" data-wbs-node-id="${esc(n.id)}">
          <span class="mono">${esc(n.wbs || n.id)}</span>
          <span>${esc(n.title)}</span>
        </button>
      `;

      dominoDrawerHtml = `
        <div class="domino-chain-drawer">
          <div class="domino-chain-col">
            <div class="small muted">Upstream (${upNodes.length})</div>
            <div class="domino-chain-nodes">
              ${upNodes.length ? upNodes.map(renderNodeJump).join("") : `<span class="small muted">Root · Ready now</span>`}
            </div>
          </div>
          <div class="domino-chain-arrow" aria-hidden="true">→</div>
          <div class="domino-chain-col is-self">
            <div class="small" style="color:var(--amber-bright);font-weight:700;">This Item</div>
            <div class="domino-node-chip is-self"><span class="mono">${esc(item.wbs || item.id)}</span><span>${esc(item.title)}</span></div>
          </div>
          <div class="domino-chain-arrow" aria-hidden="true">→</div>
          <div class="domino-chain-col">
            <div class="small muted">Downstream Unblocked (${downNodes.length})</div>
            <div class="domino-chain-nodes">
              ${downNodes.length ? downNodes.map(renderNodeJump).join("") : `<span class="small muted">End of chain</span>`}
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="action-row-card ${isBlocked ? "is-blocked" : ""}">
        ${primaryBtn}
        ${dominoChips.length ? `<div class="action-row-domino-bar">${dominoChips.join("")}</div>` : ""}
        ${dominoDrawerHtml}
      </div>
    `;
  }

  function renderStorefrontPeerChartHtml(channels) {
    const active = (channels || []).filter((ch) => !ch.spoiler_locked);
    if (!active.length) return "";
    const maxViews = Math.max(1, ...active.map((c) => Number(c.views || 0)));
    const maxDl = Math.max(1, ...active.map((c) => Number(c.downloads || 0)));
    const demoCh = active.find((c) => String(c.channel_id || "").startsWith("steam_demo_") || /steam demo/i.test(String(c.name || "")));

    const rowsHtml = active.map((ch) => {
      const vw = Number(ch.views || 0);
      const dl = ch.downloads != null ? Number(ch.downloads) : null;
      const vwPct = vw > 0 ? Math.max(3, Math.round((vw / maxViews) * 100)) : 0;
      const dlPct = dl != null && dl > 0 ? Math.max(3, Math.round((dl / maxDl) * 100)) : 0;
      const extras = [];
      if (ch.wishlists != null && Number(ch.wishlists) > 0) extras.push(`WL: ${ch.wishlists}`);
      if (ch.followers != null && Number(ch.followers) > 0) extras.push(`Fol: ${ch.followers}`);
      if (ch.free_licenses != null && Number(ch.free_licenses) > 0) extras.push(`Free Lic: ${ch.free_licenses} (incl. bots)`);
      if (ch.median_playtime) extras.push(`Median: ${ch.median_playtime}`);
      const vwLbl = ch.views_label || "Views";
      const dlLbl = ch.downloads_label || "Downloads";
      return `
        <div class="peer-chart-row">
          <div class="peer-chart-row-head">
            <strong>${esc(ch.name)}</strong>
            <span class="small muted mono">${esc(extras.join(" · ") || ch.review_queue || "")}</span>
          </div>
          <div class="peer-bars">
            <div class="peer-bar-line">
              <span class="muted">${esc(vwLbl)}</span>
              <div class="peer-bar-track"><div class="peer-bar-fill tone-blue" style="width:${vwPct}%;"></div></div>
              <span class="mono" style="text-align:right;">${esc(vw)}</span>
            </div>
            ${dl != null ? `
              <div class="peer-bar-line">
                <span class="muted">${esc(dlLbl)}</span>
                <div class="peer-bar-track"><div class="peer-bar-fill tone-green" style="width:${dlPct}%;"></div></div>
                <span class="mono" style="text-align:right;">${esc(dl)}</span>
              </div>
            ` : ""}
          </div>
        </div>
      `;
    }).join("");

    let funnelHtml = "";
    if (demoCh && demoCh.free_licenses != null) {
      const imp = Number(demoCh.views || 0);
      const lic = Number(demoCh.free_licenses || 0);
      const ply = Number(demoCh.downloads || 0);
      const playRate = imp > 0 ? `${((ply / imp) * 100).toFixed(1)}% of impressions` : "—";
      funnelHtml = `
        <div class="peer-funnel-strip">
          <div class="stat-mini">
            <div class="small muted">Demo Impressions</div>
            <div class="stat-mini-val mono">${esc(imp)}</div>
            <div class="small muted">Steam store visibility</div>
          </div>
          <div class="stat-mini">
            <div class="small muted">Free Licenses (incl. bots)</div>
            <div class="stat-mini-val mono" style="color:var(--amber);">${esc(lic)}</div>
            <div class="small muted">Includes addlicense bots</div>
          </div>
          <div class="stat-mini">
            <div class="small muted">Unique Players (Real)</div>
            <div class="stat-mini-val mono" style="color:var(--green);">${esc(ply)}</div>
            <div class="small muted">${esc(playRate)}${demoCh.median_playtime ? ` · ${esc(demoCh.median_playtime)} med` : ""}</div>
          </div>
        </div>
      `;
    }

    return `
      <div class="peer-chart">
        <div class="peer-chart-head">
          <div>
            <strong style="font-size:13px;">Storefront Relative Peer Comparison</strong>
            <div class="small muted">Normalized to highest peer per metric · Steam Demo tracks real Unique Players separately from bot-inflated Free Licenses</div>
          </div>
          <div class="peer-chart-legend">
            <span class="peer-legend-item"><span class="peer-legend-dot" style="background:var(--blue, #58a6ff);"></span>Views / Impressions</span>
            <span class="peer-legend-item"><span class="peer-legend-dot" style="background:var(--green, #38c976);"></span>Real Players / Downloads</span>
          </div>
        </div>
        <div class="peer-chart-rows">${rowsHtml}</div>
        ${funnelHtml}
      </div>
    `;
  }

  function renderSocialsPeerChartHtml(rawPlatforms) {
    if (!Array.isArray(rawPlatforms) || !rawPlatforms.length) return "";
    const rows = rawPlatforms.map((m) => {
      const views = Number(m.views || 0);
      const eng = Number(m.likes || 0) + Number(m.reposts || 0) + Number(m.replies || 0);
      const fol = Number(m.followers || 0);
      return { name: m.name || "Platform", views, eng, fol, downloads: m.downloads, free_licenses: m.free_licenses };
    }).sort((a, b) => (b.views - a.views) || (b.eng - a.eng) || (b.fol - a.fol));

    const maxViews = Math.max(1, ...rows.map((r) => r.views));
    const maxEng = Math.max(1, ...rows.map((r) => r.eng));
    const rowsHtml = rows.map((r) => {
      const vwPct = r.views > 0 ? Math.max(3, Math.round((r.views / maxViews) * 100)) : 0;
      const engPct = r.eng > 0 ? Math.max(3, Math.round((r.eng / maxEng) * 100)) : 0;
      const meta = [];
      if (r.fol > 0) meta.push(`Fol: ${r.fol}`);
      if (r.downloads != null && Number(r.downloads) > 0) meta.push(`Players/DL: ${r.downloads}`);
      if (r.free_licenses != null && Number(r.free_licenses) > 0) meta.push(`Free Lic: ${r.free_licenses}`);
      return `
        <div class="peer-chart-row">
          <div class="peer-chart-row-head">
            <strong>${esc(r.name)}</strong>
            <span class="small muted mono">${esc(meta.join(" · ") || "—")}</span>
          </div>
          <div class="peer-bars">
            <div class="peer-bar-line">
              <span class="muted">Reach/Views</span>
              <div class="peer-bar-track"><div class="peer-bar-fill tone-blue" style="width:${vwPct}%;"></div></div>
              <span class="mono" style="text-align:right;">${esc(r.views)}</span>
            </div>
            <div class="peer-bar-line">
              <span class="muted">Engagement</span>
              <div class="peer-bar-track"><div class="peer-bar-fill tone-amber" style="width:${engPct}%;"></div></div>
              <span class="mono" style="text-align:right;">${esc(r.eng)}</span>
            </div>
          </div>
        </div>
      `;
    }).join("");

    return `
      <div class="peer-chart">
        <div class="peer-chart-head">
          <div>
            <strong style="font-size:13px;">Cross-Platform Relative Peer Comparison</strong>
            <div class="small muted">Side-by-side reach &amp; engagement across all ${rows.length} channels</div>
          </div>
          <div class="peer-chart-legend">
            <span class="peer-legend-item"><span class="peer-legend-dot" style="background:var(--blue, #58a6ff);"></span>Reach / Views</span>
            <span class="peer-legend-item"><span class="peer-legend-dot" style="background:var(--amber, #f0b429);"></span>Engagement</span>
          </div>
        </div>
        <div class="peer-chart-rows">${rowsHtml}</div>
      </div>
    `;
  }

  function renderStorefrontCardHtml(ch) {
    const dl = ch.downloads != null ? ch.downloads : "—";
    const wl = ch.wishlists != null ? ch.wishlists : "—";
    const vw = ch.views != null ? ch.views : "—";
    const dlLbl = ch.downloads_label || "Downloads";
    const vwLbl = ch.views_label || "Views";
    const fCls = freshnessPillClass(ch.freshness_status);
    const isLiveQueue = String(ch.review_queue || "").toUpperCase().startsWith("LIVE");
    return `
      <article class="storefront-card">
        <div class="list-item-row">
          <div class="pill-row">
            <strong style="font-size:14px;">${esc(ch.name)}</strong>
            ${ch.game ? `<span class="pill pill-muted mono">${esc(ch.game)}</span>` : ""}
          </div>
          <span class="pill ${fCls}">${esc(ch.freshness_label || "Sync")}</span>
        </div>
        <div class="pill-row">
          <span class="pill pill-blue">${esc(ch.live_build || "TBD")}</span>
          <span class="pill ${ch.spoiler_locked ? "pill-muted" : isLiveQueue ? "pill-green" : "pill-amber"}">${esc(ch.review_queue || "")}</span>
          ${ch.free_licenses != null ? `<span class="pill pill-amber mono">${esc(ch.free_licenses)} Free Lic (incl. bots)</span>` : ""}
          ${ch.median_playtime ? `<span class="pill pill-muted mono">${esc(ch.median_playtime)} median</span>` : ""}
        </div>
        <div class="storefront-stats-row">
          <div class="stat-mini"><div class="small muted">${esc(dlLbl)}</div><div class="stat-mini-val mono">${esc(dl)}</div></div>
          <div class="stat-mini"><div class="small muted">Wishlists</div><div class="stat-mini-val mono">${esc(wl)}</div></div>
          <div class="stat-mini"><div class="small muted">${esc(vwLbl)}</div><div class="stat-mini-val mono">${esc(vw)}</div></div>
        </div>
        ${ch.notes ? `<div class="small muted">${esc(ch.notes)}</div>` : ""}
        <div class="btn-row">
          ${ch.admin_url ? `<a class="btn btn-sm btn-amber" style="flex:1;" href="${esc(ch.admin_url)}" target="_blank" rel="noopener noreferrer">Open Admin ↗</a>` : ""}
          ${ch.public_url ? `<a class="btn btn-sm" style="flex:1;" href="${esc(ch.public_url)}" target="_blank" rel="noopener noreferrer">Store Page ↗</a>` : ""}
        </div>
      </article>
    `;
  }

  function renderLivePipelineCardHtml(pipeline, scopeKey) {
    if (!pipeline || typeof pipeline !== "object") return "";
    const running = Array.isArray(pipeline.running_now) ? pipeline.running_now : [];
    const queued = Array.isArray(pipeline.auto_queued_next) ? pipeline.auto_queued_next : [];
    const shipped = Array.isArray(pipeline.recently_shipped) ? pipeline.recently_shipped : [];
    const directorBlocked = Number(pipeline.blocked_on_director_count || 0);
    const isStudio = scopeKey === "studio";

    const queuedKey = `${scopeKey}:queued`;
    const shippedKey = `${scopeKey}:shipped`;
    const showQueued = state.expandedPipelineTrays.has(queuedKey);
    const showShipped = state.expandedPipelineTrays.has(shippedKey);

    const runningHtml = running.length
      ? running.map((item) => {
          const elapsed = formatElapsed(item.started_at || item.heartbeat_at);
          const tag = item.action_target ? "button" : "div";
          const targetAttr = item.action_target ? ` type="button" data-action-target="${esc(item.action_target)}"` : "";
          return `
            <${tag} class="pipeline-run-row${item.action_target ? " is-clickable" : ""}"${targetAttr}>
              <div class="pipeline-run-top">
                <span class="pipeline-pulse-dot" aria-hidden="true"></span>
                <span class="pill pill-green mono">${esc(item.wbs || item.id)}</span>
                ${isStudio && item.game_code ? `<span class="pill pill-amber mono">${esc(item.game_code)}</span>` : ""}
                <strong class="pipeline-run-title">${esc(item.title)}</strong>
                <span class="pill pill-muted mono pipeline-elapsed">⏱ ${esc(elapsed)}</span>
              </div>
              <div class="pipeline-run-meta">
                ${renderSpecialistBadgeHtml(item.specialist || item.agent || "studio_ai")}
                ${item.branch ? `<code class="pipeline-branch mono">${esc(item.branch)}</code>` : ""}
                ${item.step ? `<span class="small muted pipeline-step">${esc(item.step)}</span>` : ""}
              </div>
              ${renderStageBreadcrumbsHtml(item)}
            </${tag}>
          `;
        }).join("")
      : `<div class="small muted">No active studio AI agents running in this scope right now.</div>`;

    const queuedHtml = queued.length
      ? queued.map((item) => `
          <button type="button" class="pipeline-tray-row" data-action-target="${esc(item.action_target || "")}">
            <div class="pipeline-tray-main">
              <div class="pipeline-tray-left">
                <span class="pill pill-blue mono">${esc(item.wbs || item.id)}</span>
                ${isStudio && item.game_code ? `<span class="pill pill-amber mono">${esc(item.game_code)}</span>` : ""}
                <span class="pill ${priorityPillClass(item.priority)} mono">${esc(item.priority)}</span>
                ${renderSpecialistBadgeHtml(item.specialist)}
                <span class="pipeline-tray-title">${esc(item.title)}</span>
              </div>
              ${renderStageBreadcrumbsHtml(item)}
            </div>
            <div class="pill-row">
              <span class="pill pill-amber mono">🔥 ${esc(item.leverage_score)}</span>
              ${item.unblocks_count > 0 ? `<span class="pill pill-muted mono">+${esc(item.unblocks_count)}</span>` : ""}
            </div>
          </button>
        `).join("")
      : `<div class="small muted">No unblocked studio AI items queued.</div>`;

    const shippedHtml = shipped.length
      ? shipped.map((item) => {
          const when = item.finished_at ? formatRelativeAge(toMs(item.finished_at)) : "";
          return `
            <button type="button" class="pipeline-tray-row" data-action-target="${esc(item.action_target || "")}">
              <div class="pipeline-tray-main">
                <div class="pipeline-tray-left">
                  <span class="pill pill-green mono">${esc(item.wbs || item.id)}</span>
                  ${isStudio && item.game_code ? `<span class="pill pill-amber mono">${esc(item.game_code)}</span>` : ""}
                  ${renderSpecialistBadgeHtml(item.specialist)}
                  <span class="pipeline-tray-title">${esc(item.title)}</span>
                </div>
                ${renderStageBreadcrumbsHtml(item, true)}
              </div>
              <div class="pill-row">
                ${item.commit ? `<code class="pipeline-branch mono">${esc(item.commit)}</code>` : ""}
                ${item.tests ? `<span class="pill pill-green mono">${esc(item.tests)}</span>` : ""}
                ${when ? `<span class="small muted mono">${esc(when)}</span>` : ""}
              </div>
            </button>
          `;
        }).join("")
      : `<div class="small muted">No recently shipped items logged yet.</div>`;

    return `
      <section class="card pipeline-card" aria-label="Live Studio Pipeline">
        <div class="card-header">
          <div>
            <h2 class="card-title">Live Studio Pipeline</h2>
            <div class="small muted">Autonomous execution queue · ${esc(directorBlocked)} unblocked Now item${directorBlocked === 1 ? "" : "s"} awaiting Brandon</div>
          </div>
          <div class="pill-row">
            <span class="pill ${running.length ? "pill-green" : "pill-muted"} mono">${running.length} Running</span>
            <span class="pill pill-blue mono">${queued.length} Queued</span>
          </div>
        </div>

        <div class="pipeline-section">
          <div class="pipeline-section-head">
            <span class="small" style="font-weight:700;color:#6be29b;">🟢 Running Now (${running.length})</span>
          </div>
          <div class="pipeline-run-list">${runningHtml}</div>
        </div>

        <div class="pipeline-trays-bar">
          <button type="button" class="pipeline-tray-btn ${showQueued ? "is-active" : ""}" data-toggle-pipeline-tray="${esc(queuedKey)}" aria-expanded="${showQueued}">
            <span>⏭️ Auto-Queued Next (${queued.length})</span>
            <span>${showQueued ? "▾" : "▸"}</span>
          </button>
          <button type="button" class="pipeline-tray-btn ${showShipped ? "is-active" : ""}" data-toggle-pipeline-tray="${esc(shippedKey)}" aria-expanded="${showShipped}">
            <span>✅ Recently Shipped (${shipped.length})</span>
            <span>${showShipped ? "▾" : "▸"}</span>
          </button>
        </div>

        ${showQueued ? `
          <div class="pipeline-tray-panel">
            <div class="small" style="color:#8ec5ff;font-weight:700;">Next Unblocked Studio AI Work (Leverage Order)</div>
            <div class="pipeline-tray-list">${queuedHtml}</div>
          </div>
        ` : ""}

        ${showShipped ? `
          <div class="pipeline-tray-panel">
            <div class="small" style="color:#6be29b;font-weight:700;">Latest Completed Work &amp; Verified Milestones</div>
            <div class="pipeline-tray-list">${shippedHtml}</div>
          </div>
        ` : ""}
      </section>
    `;
  }

  function renderSdlcGuardrailsCardHtml(sdlc) {
    if (!sdlc || typeof sdlc !== "object") return "";
    const staleRuns = Array.isArray(sdlc.stale_runs) ? sdlc.stale_runs : [];
    const breakers = Array.isArray(sdlc.circuit_breakers) ? sdlc.circuit_breakers : [];
    const constraints = sdlc.constraints || {};
    const daily = constraints.daily_agent_runs || { used_today: 0, cap: 25, status: "ok" };
    const meshy = constraints.meshy_credits || { balance: 0, min_reserve: 300, status: "ok" };
    const gitRepos = constraints.git_repos || { warn_gib: 3.0, hard_gib: 4.5, status: "ok", repos: {} };
    const repoEntries = Object.values(gitRepos.repos || {});
    const maxRepoGib = repoEntries.length ? Math.max(...repoEntries.map((r) => Number(r.git_gib || 0))) : 0;

    const retro = sdlc.retro_summary || {};
    const vel = retro.velocity || {};
    const rw = retro.rework || {};
    const topPillars = Array.isArray(retro.top_defect_pillars) ? retro.top_defect_pillars : [];

    const triage = sdlc.triage_summary || {};
    const bySource = triage.by_source || {};
    const channelLabels = [
      ["email", "Email"],
      ["steam_forum", "Steam Forums"],
      ["social", "Socials"],
      ["itch_gj", "itch / GJ"],
      ["playtest", "Playtest"],
    ];
    const releases = Array.isArray(sdlc.releases) ? sdlc.releases : [];
    const laneShort = {
      "Dev/main": "Dev",
      "QA Isolated": "QA",
      "Director RC": "RC",
      "Steam Beta": "Beta",
      "Live": "Live",
    };

    const healthBadgeCls = staleRuns.length || breakers.length || constraints.status === "fail"
      ? "pill-red"
      : constraints.status === "warn"
      ? "pill-amber"
      : "pill-green";

    return `
      <section class="card sdlc-guardrails-card" aria-label="SDLC Guardrails, Releases and Bug Triage">
        <div class="card-header">
          <div>
            <h2 class="card-title">SDLC Guardrails, Releases &amp; Bug Triage</h2>
            <div class="small muted">Promotion lanes, multi-channel player bugs, quota/repo limits &amp; retro metrics</div>
          </div>
          <div class="pill-row">
            <span class="pill ${staleRuns.length ? "pill-red" : "pill-green"} mono">${staleRuns.length} Stale</span>
            <span class="pill ${breakers.length ? "pill-red" : "pill-green"} mono">${breakers.length} Breakers</span>
            <span class="pill ${healthBadgeCls} mono">${esc(String(constraints.status || "ok").toUpperCase())}</span>
          </div>
        </div>

        <div class="sdlc-sub-block">
          <div class="small" style="font-weight:700;">Release Promotion Lanes (Dev → QA → RC → Beta → Live)</div>
          <div class="sdlc-lanes-list">
            ${releases.map((rel) => {
              const lanes = Array.isArray(rel.lanes) ? rel.lanes : [];
              return `
                <div class="sdlc-release-row">
                  <div class="sdlc-release-head">
                    <span class="pill pill-amber mono">${esc(String(rel.game_key || "").toUpperCase())}</span>
                    <strong style="font-size:12.5px;">${esc(rel.current_lane || "")}</strong>
                    ${rel.symbol_archive ? `<code class="small muted mono sdlc-sym-path" title="${esc(rel.symbol_archive)}">${esc(rel.symbol_archive)}</code>` : ""}
                  </div>
                  <div class="sdlc-lane-pills">
                    ${lanes.map((ln) => {
                      const st = ln.status || "pending";
                      const cls = st === "live" || st === "pass" || st === "ready"
                        ? "pill-green"
                        : st === "in_review" || st === "in_progress"
                        ? "pill-amber"
                        : "pill-muted";
                      const shortName = laneShort[ln.lane] || ln.lane;
                      return `<span class="pill ${cls} mono sdlc-lane-chip" title="${esc(ln.lane)}: ${esc(ln.version || st)}">${esc(shortName)}${ln.version && ln.version !== "locked" && ln.version !== "pending" ? ` · ${esc(ln.version.split(" ")[0])}` : ""}</span>`;
                    }).join(`<span class="stage-sep" aria-hidden="true">→</span>`)}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>

        <div class="sdlc-sub-block">
          <div class="list-item-row">
            <span class="small" style="font-weight:700;">Bug Triage Channels</span>
            <span class="pill ${Number(triage.sev1_open || 0) > 0 ? "pill-red" : "pill-muted"} mono">${esc(triage.open || 0)} open · ${esc(triage.sev1_open || 0)} Sev1 · ${esc(triage.resolved || 0)} resolved</span>
          </div>
          <div class="sdlc-triage-channels">
            ${channelLabels.map(([key, label]) => {
              const counts = bySource[key] || { open: 0, resolved: 0 };
              const cls = counts.open > 0 ? "pill-amber" : "pill-muted";
              return `<span class="pill ${cls} mono">${esc(label)}: ${esc(counts.open)}/${esc(counts.open + counts.resolved)}</span>`;
            }).join("")}
          </div>
        </div>

        <div class="sdlc-metrics-grid">
          <div class="metric-card">
            <div class="small muted">Meshy Credits</div>
            <div class="metric-num mono">${esc(meshy.balance ?? "—")}</div>
            <div class="small muted">Min reserve ${esc(meshy.min_reserve ?? 300)}</div>
          </div>
          <div class="metric-card">
            <div class="small muted">Max Git Repo</div>
            <div class="metric-num mono">${esc(maxRepoGib.toFixed(2))} GiB</div>
            <div class="small muted">Warn ${esc(gitRepos.warn_gib)} / Hard ${esc(gitRepos.hard_gib)}</div>
          </div>
          <div class="metric-card">
            <div class="small muted">Retro Velocity</div>
            <div class="metric-num mono">${esc(vel.done || 0)}/${esc(vel.total_items || 0)}</div>
            <div class="small muted">${esc(vel.completion_pct ?? 0)}% pts · ${Number(daily.cap || 0) > 0 ? `${esc(daily.used_today || 0)}/${esc(daily.cap)} today` : `${esc(daily.used_today || 0)} runs today`}</div>
          </div>
          <div class="metric-card">
            <div class="small muted">Rework &amp; Pillars</div>
            <div class="metric-num mono">${esc(rw.rework_rate_pct ?? 0)}%</div>
            <div class="small muted">${topPillars.slice(0, 2).map((p) => `${p.pillar} (${p.count})`).join(" · ") || "Clean"}</div>
          </div>
        </div>
      </section>
    `;
  }

  function renderPulse() {
    const panel = $("#tab-pulse");
    if (!panel) return;
    const view = state.views.pulse;
    if (!view) {
      panel.innerHTML = `<div class="card"><div class="muted">Loading Studio Pulse…</div></div>`;
      return;
    }

    const studio = view.studio || {};
    const gamesMap = view.games && !Array.isArray(view.games) ? view.games : {};
    const needsYouCount = filterDeferredNeedsYou(studio.needs_you || []).length;

    const subnavHtml = `
      <div class="pulse-subnav" role="tablist" aria-label="Pulse Views">
        ${PULSE_SUBTABS.map((st) => {
          const isActive = state.pulseSubTab === st.id;
          let badge = "";
          if (st.id === "studio") {
            badge = needsYouCount ? `<span class="pill pill-amber mono">${needsYouCount}</span>` : "";
          } else if (st.id === "t5" || st.id === "t6") {
            badge = `<span class="pill pill-muted">Pre</span>`;
          } else {
            const g = gamesMap[st.id];
            if (g) {
              const paused = isGamePaused(g.id || st.id, view);
              badge = paused
                ? `<span class="pill pill-muted" title="Paused">⏸</span>`
                : `<span class="pill ${readinessPillClass(g.readiness_light)} mono">${esc(g.pct)}%</span>`;
            }
          }
          return `
            <button type="button" class="pulse-sub-pill ${isActive ? "active" : ""}" data-pulse-subtab="${esc(st.id)}" role="tab" aria-selected="${isActive}">
              <span>${esc(st.label)}</span>
              ${badge}
            </button>
          `;
        }).join("")}
      </div>
    `;

    const isGameWbs = state.pulseSubTab !== "studio" && state.gamePulseView === "wbs" && gamesMap[state.pulseSubTab]?.wbs;
    const bodyHtml =
      state.pulseSubTab === "studio" || !gamesMap[state.pulseSubTab]
        ? renderPulseStudioHtml(view)
        : renderPulseGameHtml(view, gamesMap[state.pulseSubTab]);

    panel.innerHTML = subnavHtml + bodyHtml;
    if (isGameWbs) {
      const g = gamesMap[state.pulseSubTab];
      requestAnimationFrame(() => {
        drawWbsConnectors(g);
        applyWbsChainHighlight(g, state.selectedWbsNode || null);
      });
    }
  }

  function roadAgeText(iso) {
    const t = Date.parse(iso || "");
    if (!t) return "never read";
    const h = Math.max(0, (Date.now() - t) / 3600000);
    if (h < 1) return `${Math.max(1, Math.round(h * 60))}m ago`;
    if (h < 48) return `${Math.round(h)}h ago`;
    return `${Math.round(h / 24)}d ago`;
  }

  /* Dated reminders. Days are counted here from today's date, so they stay right between refreshes. */
  function renderDatesHtml(road) {
    const rows = (road && road.dates) || [];
    if (!rows.length) return "";
    const today = Date.parse(`${new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })}T00:00:00Z`);
    const short = (iso) => new Date(`${iso}T17:00:00Z`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" });
    const row = (d) => {
      const days = Math.round((Date.parse(`${d.date}T00:00:00Z`) - today) / 86400000);
      const over = Math.round((Date.parse(`${d.end || d.date}T00:00:00Z`) - today) / 86400000) < 0;
      const mine = d.who === "you";
      const left = over ? "Past its day" : days < 0 ? "Now" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`;
      const cls = mine && (over || days <= 1) ? "pill-red" : mine && days <= 7 ? "pill-amber" : over ? "pill-muted" : "pill-blue";
      const near = mine && (over || days <= 7);
      return `<div class="list-item date-row${near ? " date-near" : ""}">
        <div class="pill-row"><span class="pill ${cls}">${left}</span><span class="pill ${mine ? "pill-amber" : "pill-muted"}">${mine ? "You" : "Studio"}</span></div>
        <div><strong>${esc(short(d.date))}${d.end && d.end !== d.date ? ` to ${esc(short(d.end))}` : ""}${d.time ? ` · ${esc(d.time)}` : ""}</strong> · ${esc(d.title)}</div>
        ${mine && d.you_do ? `<div class="date-do">${esc(d.you_do)}</div>` : ""}
        ${d.note ? `<div class="small muted" style="overflow-wrap:anywhere;">${esc(d.note)}</div>` : ""}
        ${(Array.isArray(d.links) ? d.links : []).map((g) => `<div class="small" style="margin-top:6px;">${esc(g.title)}</div><div class="pill-row">${(g.items || []).filter((x) => /^https:\/\//.test(x.url || "")).map((x) => `<a class="btn btn-sm btn-ghost" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)}</a>`).join("")}</div>`).join("")}
        ${/^https:\/\//.test(d.link || "") ? `<a class="btn btn-sm btn-ghost" href="${esc(d.link)}" target="_blank" rel="noopener">Open</a>` : /^#[a-z]+$/.test(d.link || "") ? `<button type="button" class="btn btn-sm btn-ghost" data-tab="${esc(d.link.slice(1))}">See it on ${esc(d.link[1].toUpperCase() + d.link.slice(2))}</button>` : ""}
      </div>`;
    };
    const mine = rows.filter((d) => d.who === "you");
    return `<section class="card card-lantern dates-card" aria-label="Dates to remember">
      <h2 class="card-title">Dates to remember</h2>
      <div class="small muted" style="margin-bottom:6px;">${mine.length ? `${mine.length} of ${rows.length} need you. Next: ${esc(short(mine[0].date))}, ${esc(String(mine[0].you_do || mine[0].title))}` : "None of these need you."}</div>
      <div class="list-stack">${rows.map(row).join("")}</div>
    </section>`;
  }

  function renderRoadToLaunchHtml(road) {
    if (!road || !Array.isArray(road.steps)) return "";
    const sum = road.summary || { you: 0, ai: 0, external: 0 };
    const steps = road.steps;
    const stale = (road.sources || []).filter((x) => x.stale);
    const headline = sum.you
      ? `${sum.you} ${sum.you === 1 ? "thing needs" : "things need"} you. The studio has the other ${sum.ai + sum.external}.`
      : `Nothing needs you right now. The studio has all ${sum.ai + sum.external} steps.`;
    const ownerChip = (o) =>
      o === "you" ? '<span class="pill pill-amber">You</span>'
      : o === "external" ? '<span class="pill pill-muted">Outside</span>'
      : '<span class="pill pill-blue">Studio</span>';
    const stateChip = (st) => {
      const map = { running: ["Running", "pill-green"], ready: ["Ready", "pill-muted"], waiting: ["Waiting", "pill-muted"], blocked: ["Blocked", "pill-red"], hold: ["On hold", "pill-muted"] };
      const m = map[st];
      return m ? `<span class="pill ${m[1]}">${m[0]}</span>` : "";
    };
    const rows = steps.map((s) => {
      const act = s.owner === "you" && s.action && s.action.target
        ? `<button type="button" class="btn btn-sm btn-primary" data-action-target="${esc(s.action.target)}">${esc(s.action.label || "Open")}</button>`
        : "";
      const waits = (s.waits_on || []).length ? `<span class="pill pill-muted">Waits on ${s.waits_on.join(", ")}</span>` : "";
      return `
        <div class="list-item road-step${s.owner === "you" ? " road-you" : ""}">
          <div class="road-num">${s.n}</div>
          <div class="road-body">
            <div class="list-item-row"><strong>${esc(s.title)}</strong></div>
            <div class="pill-row" style="margin:4px 0;">${ownerChip(s.owner)}${stateChip(s.state)}${waits}<span class="pill pill-muted mono">${esc(s.id)}</span></div>
            <div class="small muted">${esc(s.reason || "")}</div>
            ${act ? `<div style="margin-top:6px;">${act}</div>` : ""}
          </div>
        </div>`;
    }).join("");
    const ms = (road.milestones || []).map((m) => {
      const d = Date.parse(String(m.date || "").length === 10 ? `${m.date}T17:00:00Z` : (m.date || ""));
      const when = d ? new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "America/New_York" }) : "";
      return `<div class="small"><span class="pill ${m.state === "met" ? "pill-green" : "pill-muted"}">${m.state === "met" ? "Met" : "Open"}</span> ${esc(when)} · ${esc(m.label)}</div>`;
    }).join("");
    const later = (road.future_decisions || []).map((f) => `<div class="small" style="margin-top:4px;"><strong>${esc(f.title)}</strong>${f.note ? `<div class="muted">${esc(f.note)}</div>` : ""}</div>`).join("");
    const after = (road.post_launch || []).map((f) => `<div class="small" style="margin-top:4px;"><strong>${esc(f.title)}</strong>${f.note ? `<div class="muted">${esc(f.note)}</div>` : ""}</div>`).join("");
    const truth = (road.truth || []).map((t) => `
      <div class="list-item-row"><span class="muted small">${esc(t.label)}</span><strong>${esc(t.value)}</strong></div>
      <div class="small muted" style="margin:-2px 0 6px;">${esc(t.source)} · ${esc(roadAgeText(t.as_of))}</div>`).join("");
    const src = (road.sources || []).map((x) => `<span class="pill ${x.stale ? "pill-red" : "pill-muted"}">${esc(x.name)} · ${esc(roadAgeText(x.as_of))}${x.stale ? " · stale" : ""}</span>`).join(" ");
    const days = road.days_remaining != null ? `${road.days_remaining} days${road.business_days_remaining != null ? ` · ${road.business_days_remaining} business days` : ""}` : "";
    return `
      <section class="card card-lantern road-card" aria-label="Road to launch">
        <div class="list-item-row">
          <div>
            <h2 class="card-title">Road to launch</h2>
            <div class="small muted">${esc(days)}${road.hidden_lower_priority ? ` · ${road.hidden_lower_priority} lower-priority items not shown` : ""}</div>
          </div>
        </div>
        <div style="margin:8px 0;"><strong>${esc(headline)}</strong></div>
        ${stale.length ? `<div class="small" style="color:#ff9c9c;margin-bottom:6px;">Stale: ${esc(stale.map((x) => x.name).join(", "))}. These steps may be out of date.</div>` : ""}
        <div class="road-grid">
          <div>${rows || '<div class="small muted">No open steps.</div>'}</div>
          <div>
            <div class="list-item"><strong class="small">What is true today</strong>${truth || '<div class="small muted">No build data.</div>'}</div>
            <div class="list-item"><strong class="small">Dates</strong>${ms}</div>
            ${later ? `<div class="list-item"><strong class="small">Later decisions</strong><div class="small muted">Nothing needed from you now.</div>${later}</div>` : ""}
            ${after ? `<details class="list-item"><summary class="small"><strong>After 1.0 (${(road.post_launch || []).length})</strong></summary>${after}</details>` : ""}
            <div class="list-item"><strong class="small">Read from</strong><div class="pill-row" style="margin-top:4px;">${src}</div></div>
          </div>
        </div>
      </section>`;
  }

  function renderPulseStudioHtml(view) {
    const northStar = view.launch_north_star || {};
    const studio = view.studio || {};
    const needsYou = filterDeferredNeedsYou(studio.needs_you || []);
    const aiStudio = studio.ai_studio || [];
    const waitingExt = studio.waiting_external || [];
    const gamesSummary = studio.games_summary || [];
    const rollup = studio.storefronts_rollup || {};
    const totals = rollup.totals || { downloads: 0, wishlists: 0, views: 0, followers_patrons: 0 };
    const rollupFresh = rollup.freshness || { status: "amber", label: "Manual Sweep" };
    const channels = rollup.channels || [];
    const prds = view.prds || [];
    const commits = view.since_last_visit || [];
    const aiActiveReady = aiStudio.filter((x) => !x.is_blocked);
    const aiWaitingUpstream = aiStudio.filter((x) => Boolean(x.is_blocked));
    const aiRunningCount = aiActiveReady.filter((x) => String(x.status || "").toLowerCase() === "in_progress").length;
    const pausedAiCount = Number(studio.paused_ai_studio_count || 0);
    const showAiBlocked = state.expandedHorizons.has("ai_blocked");
    const visibleAi = state.showAllAiStudio ? aiActiveReady : aiActiveReady.slice(0, 10);

    const latestPin = getLatestCommandByType("PIN_PRIORITY");
    const serverPin = view.pinned_priority || null;
    const activePin = latestPin
      ? {
          title: latestPin.payload?.title || "",
          game: latestPin.payload?.game || "Studio-Wide",
          note: latestPin.payload?.note || "",
          sync_state: latestPin.sync_state,
        }
      : serverPin;
    const pinDraft = getDraft("director-priority-title");

    const nowReady = needsYou.filter((x) => !x.is_blocked && (x.horizon || "now") === "now");
    const nextReady = needsYou.filter((x) => !x.is_blocked && x.horizon === "next");
    const laterReady = needsYou.filter((x) => !x.is_blocked && x.horizon === "later");
    const waitingUpstream = needsYou.filter((x) => Boolean(x.is_blocked));
    const showNext = state.expandedHorizons.has("next");
    const showLater = state.expandedHorizons.has("later");
    const showBlocked = state.expandedHorizons.has("blocked");

    const focusGame = (state.registry && state.registry.active_focus_game) || {};
    const focusPrice = (focusGame.pricing && focusGame.pricing.display_price) || "";
    const focusTitle = northStar.game || focusGame.display_title || "Active Launch Focus";
    const focusBadge = view.active_ship_focus_label || (focusGame.milestones && focusGame.milestones.focus_badge) || String(view.active_ship_focus || "T1").toUpperCase();
    const appIdStr = northStar.steam_app_id
      ? ` · App ${northStar.steam_app_id}${northStar.steam_demo_app_id ? ` + Demo ${northStar.steam_demo_app_id}` : ""}`
      : "";
    const regGames = (state.registry && Array.isArray(state.registry.games) && state.registry.games.length)
      ? state.registry.games
      : PULSE_SUBTABS.filter((s) => s.id !== "studio").map((s) => ({ key: s.id, id: GAME_KEY_TO_ID[s.id] || s.id, display_title: s.label }));

    return `
      <div class="card card-lantern">
        <div class="north-star-top">
          <div>
            <div class="pill-row">
              <span class="pill pill-green">🎯 Active Focus: ${esc(focusBadge)}</span>
              <span class="pill pill-amber">${esc(focusTitle)} North Star</span>
              <span class="pill pill-amber">${esc(northStar.verdict || "Computed Health")}</span>
              <button type="button" class="pill pill-blue horizon-pill-btn" id="toggle-scope-composer-btn">＋ Drop Scope Doc</button>
            </div>
            <h2 class="card-title" style="margin-top:8px;">${esc(focusTitle)} Launch${focusPrice ? ` (${esc(focusPrice)})` : ""}</h2>
            <div class="small muted">${esc(northStar.display_date || "Milestone Target")}${esc(appIdStr)}</div>
          </div>
          <div class="countdown-box">
            <div class="small muted">Launch Countdown</div>
            <div class="countdown-value">${esc(formatCountdown(northStar.target_utc || LAUNCH_TARGET_UTC))}</div>
            <div class="small muted">Lock: ${esc(formatCountdown(northStar.coming_soon_lock_utc || COMING_SOON_UTC))}</div>
          </div>
        </div>
        ${state.showScopeComposer ? `
          <form id="scope-composer-form" style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.12);display:grid;gap:8px;">
            <div class="small muted">Drop a game or feature scope doc — the studio compiler automatically builds the multi-wave WBS DAG, stage chains, RC Build, and Storefront Pack.</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <select id="scope-composer-game" class="input" style="max-width:220px;">
                ${regGames.map((g) => `<option value="${esc(g.key)}" ${g.key === (view.active_ship_focus || "t1") ? "selected" : ""}>${esc((g.key || "").toUpperCase())} · ${esc(g.display_title || g.title || g.key)}</option>`).join("")}
              </select>
              <input id="scope-composer-title" class="input" type="text" placeholder="Scope title (e.g. T5 Act 1 Vertical Slice)" style="flex:1;min-width:200px;" value="${esc(getDraft("scope-composer-title"))}" data-draft-id="scope-composer-title" />
            </div>
            <textarea id="scope-composer-markdown" class="input" rows="6" placeholder="Paste scope markdown or bulleted workstreams here..." data-draft-id="scope-composer-md">${esc(getDraft("scope-composer-md"))}</textarea>
            <div style="display:flex;gap:8px;justify-content:flex-end;">
              <button type="button" class="btn btn-ghost" id="cancel-scope-composer-btn">Cancel</button>
              <button type="submit" class="btn btn-primary">Compile &amp; Queue Scope</button>
            </div>
          </form>
        ` : ""}
      </div>

      ${renderDatesHtml((view.road_to_launch || {})[view.active_ship_focus || "t1"])}
      ${renderRoadToLaunchHtml((view.road_to_launch || {})[view.active_ship_focus || "t1"])}

      ${renderLivePipelineCardHtml(view.live_pipeline, "studio")}

      ${renderSdlcGuardrailsCardHtml(view.sdlc_health)}

      <div class="swimlane swimlane-you">
        <div class="list-item-row">
          <div>
            <h2 class="card-title" style="color:var(--amber-bright);">Needs You · Now (${nowReady.length})</h2>
            <div class="small muted">Unblocked Now items sorted by highest Leverage first · Tap 🔥 badge for Domino chain</div>
          </div>
          <div class="pill-row">
            <span class="pill pill-amber mono">Now ${nowReady.length}</span>
            ${waitingUpstream.length ? `<button type="button" class="pill pill-muted horizon-pill-btn ${showBlocked ? "is-active" : ""}" data-toggle-horizon="blocked">⏳ Waiting on Upstream (${waitingUpstream.length})</button>` : ""}
          </div>
        </div>
        <div class="list-stack">
          ${nowReady.length ? nowReady.map((x) => renderActionRowHtml(x, { isNeedsYou: true })).join("") : `<div class="small muted">No unblocked Now items waiting on Brandon right now.</div>`}
        </div>
        <div class="horizon-trays-bar">
          <button type="button" class="horizon-tray-btn ${showNext ? "is-active" : ""}" data-toggle-horizon="next">
            <span>Next (${nextReady.length})</span>
            <span>${showNext ? "▾" : "▸"}</span>
          </button>
          <button type="button" class="horizon-tray-btn ${showLater ? "is-active" : ""}" data-toggle-horizon="later">
            <span>Later (${laterReady.length})</span>
            <span>${showLater ? "▾" : "▸"}</span>
          </button>
          <button type="button" class="horizon-tray-btn ${showBlocked ? "is-active" : ""}" data-toggle-horizon="blocked">
            <span>⏳ Waiting on Upstream (${waitingUpstream.length})</span>
            <span>${showBlocked ? "▾" : "▸"}</span>
          </button>
        </div>
        ${showNext ? `
          <div class="horizon-tray-panel">
            <div class="small" style="color:#8ec5ff;font-weight:700;">Next Wave Ready (${nextReady.length})</div>
            <div class="list-stack">${nextReady.length ? nextReady.map((x) => renderActionRowHtml(x, { isNeedsYou: true })).join("") : `<div class="small muted">No unblocked Next items.</div>`}</div>
          </div>
        ` : ""}
        ${showLater ? `
          <div class="horizon-tray-panel">
            <div class="small muted" style="font-weight:700;">Later / 2028 Horizon (${laterReady.length})</div>
            <div class="list-stack">${laterReady.length ? laterReady.map((x) => renderActionRowHtml(x, { isNeedsYou: true })).join("") : `<div class="small muted">No unblocked Later items.</div>`}</div>
          </div>
        ` : ""}
        ${showBlocked ? `
          <div class="horizon-tray-panel">
            <div class="small" style="color:#ff9c9c;font-weight:700;">Waiting on Upstream Blockers (${waitingUpstream.length})</div>
            <div class="list-stack">${waitingUpstream.length ? waitingUpstream.map((x) => renderActionRowHtml(x, { isNeedsYou: true })).join("") : `<div class="small muted">Nothing waiting on upstream.</div>`}</div>
          </div>
        ` : ""}
      </div>

      <div class="swimlane swimlane-ai">
        <div class="list-item-row">
          <div>
            <h2 class="card-title" style="color:#8ec5ff;">AI Studio Active &amp; Queued (${aiActiveReady.length})</h2>
            <div class="small muted">Active focus games · ${aiRunningCount} running now · ${Math.max(0, aiActiveReady.length - aiRunningCount)} unblocked ready${pausedAiCount ? ` · (${pausedAiCount} hidden in paused games)` : ""}</div>
          </div>
          <div class="pill-row">
            <span class="pill pill-green mono">🟢 ${aiRunningCount} Running</span>
            <span class="pill pill-blue mono">⏭️ ${Math.max(0, aiActiveReady.length - aiRunningCount)} Ready</span>
            ${aiWaitingUpstream.length ? `<button type="button" class="pill pill-muted horizon-pill-btn ${showAiBlocked ? "is-active" : ""}" data-toggle-horizon="ai_blocked">⏳ Downstream (${aiWaitingUpstream.length})</button>` : ""}
          </div>
        </div>
        <div class="list-stack">
          ${visibleAi.length ? visibleAi.map(renderActionRowHtml).join("") : `<div class="small muted">No unblocked AI Studio items right now.</div>`}
        </div>
        ${aiActiveReady.length > 10 ? `<button type="button" class="btn btn-sm btn-ghost" id="toggle-ai-studio-btn">${state.showAllAiStudio ? "Show Top 10" : `Show All ${aiActiveReady.length} Ready AI Tasks`}</button>` : ""}
        ${aiWaitingUpstream.length ? `
          <div class="horizon-trays-bar" style="margin-top:8px;">
            <button type="button" class="horizon-tray-btn ${showAiBlocked ? "is-active" : ""}" data-toggle-horizon="ai_blocked">
              <span>⏳ Downstream Waiting on Active Upstream (${aiWaitingUpstream.length})</span>
              <span>${showAiBlocked ? "▾" : "▸"}</span>
            </button>
          </div>
          ${showAiBlocked ? `
            <div class="horizon-tray-panel">
              <div class="small" style="color:#ff9c9c;font-weight:700;">Downstream Items Auto-Unblocking Next (${aiWaitingUpstream.length})</div>
              <div class="list-stack">${aiWaitingUpstream.map(renderActionRowHtml).join("")}</div>
            </div>
          ` : ""}
        ` : ""}
      </div>

      <div class="swimlane swimlane-ext">
        <div class="list-item-row">
          <div>
            <h2 class="card-title" style="color:#cfb8ff;">Waiting External (Valve / Platform)</h2>
            <div class="small muted">External review queues outside studio control</div>
          </div>
          <span class="pill pill-violet mono">${waitingExt.length}</span>
        </div>
        <div class="list-stack">
          ${waitingExt.length ? waitingExt.map(renderActionRowHtml).join("") : `<div class="small muted">No external blockers.</div>`}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">6-Game Portfolio Health Matrix (T1–T6)</h2>
            <div class="small muted">Computed from prd_work_items.json · Tap any row for Pillar &amp; Playtest drill-down</div>
          </div>
          <span class="pill pill-blue">6 Titles</span>
        </div>
        <div class="matrix-list">
          ${gamesSummary.map((g) => {
            const pt = getEffectivePlaytest(g.id, { director_playtest: { status: g.playtest_status }, beta_testers: { status: g.beta_status, count: g.beta_count } });
            const ptMeta = playtestLabel(pt.director_playtest?.status || g.playtest_status);
            const rTone = readinessPillClass(g.readiness_light);
            const gPaused = g.key !== "t5" && g.key !== "t6" && isGamePaused(g.id || g.key, view);
            const fillTone = gPaused ? "blue" : g.readiness_light === "green" ? "green" : g.readiness_light === "red" ? "red" : g.readiness_light === "muted" ? "blue" : "amber";
            return `
              <button type="button" class="matrix-row-btn" data-pulse-subtab="${esc(g.key)}" ${gPaused ? 'style="opacity:0.72;"' : ""}>
                <div class="matrix-top">
                  <div class="pill-row">
                    <span class="pill pill-amber mono">${esc(g.short_code)}</span>
                    <strong style="font-size:15px;">${esc(g.title)}</strong>
                    ${gPaused ? `<span class="pill pill-muted">⏸ Paused</span>` : ""}
                  </div>
                  <span class="pill ${rTone}">${esc(g.readiness_label)}</span>
                </div>
                <div class="bar-track"><div class="bar-fill tone-${esc(fillTone)}" style="width:${Number(g.pct || 0)}%"></div></div>
                <div class="matrix-meta-grid">
                  <div class="small muted">Computed: <strong class="mono" style="color:var(--text);">${esc(g.pct)}%</strong> (${esc(g.done)}/${esc(g.total)})</div>
                  <div class="small muted">Remaining: <strong class="mono" style="color:var(--text);">${esc(g.p0_open)} P0 · ${esc(g.p1_open)} P1</strong></div>
                  <div class="small muted">Director PT: <span class="pill ${ptMeta.tone}">${esc(ptMeta.label)}</span></div>
                  <div class="small muted">Beta: <strong style="color:var(--text);">${esc(pt.beta_testers?.count || 0)}</strong> (${esc(pt.beta_testers?.status || "not_open")})</div>
                </div>
              </button>
            `;
          }).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Commercial Storefronts &amp; Telemetry</h2>
            <div class="small muted">Downloads, wishlists, views, review queues &amp; 1-tap partner dashboards</div>
          </div>
          <span class="pill ${freshnessPillClass(rollupFresh.status)}">${esc(rollupFresh.label)}</span>
        </div>
        <div class="metrics-grid-2">
          <div class="metric-card">
            <div class="small muted">Real Players / DL</div>
            <div class="metric-num mono">${esc(totals.downloads)}</div>
            ${totals.free_licenses ? `<div class="small muted">+ ${esc(totals.free_licenses)} Steam free licenses (incl. bots)</div>` : ""}
          </div>
          <div class="metric-card"><div class="small muted">Wishlists</div><div class="metric-num mono">${esc(totals.wishlists)}</div></div>
          <div class="metric-card"><div class="small muted">Store Views / Imp</div><div class="metric-num mono">${esc(totals.views)}</div></div>
          <div class="metric-card"><div class="small muted">Followers / Patrons</div><div class="metric-num mono">${esc(totals.followers_patrons)}</div></div>
        </div>
        ${renderStorefrontPeerChartHtml(channels)}
        <div class="storefront-grid">
          ${channels.map(renderStorefrontCardHtml).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Living PRDs (Portal &amp; T1–T4)</h2>
            <div class="small muted">Tap any PRD to read full requirements &amp; benchmark gaps</div>
          </div>
          <span class="pill pill-blue">${prds.length} PRDs</span>
        </div>
        <div class="prd-list">
          ${prds.map((prd) => `
            <button type="button" class="prd-card" data-open-prd="${esc(prd.slug)}">
              <div class="list-item-row">
                <span class="pill pill-amber">${esc(prd.game || "PRD")}</span>
                <span class="small muted mono">${esc(prd.size_kb != null ? `${prd.size_kb} KB` : "")}</span>
              </div>
              <strong style="font-size:14px;">${esc(prd.title || prd.slug)}</strong>
              ${prd.summary ? `<div class="small muted">${esc(prd.summary)}</div>` : ""}
            </button>
          `).join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Pin Director Priority</h2>
            <div class="small muted">Sets the top studio directive across agents</div>
          </div>
          ${activePin && activePin.sync_state ? renderSyncStatusBadge(activePin.sync_state) : ""}
        </div>
        ${activePin && activePin.title ? `
          <div class="suggested-reply-box">
            <div class="pill-row"><span class="pill pill-amber">Pinned · ${esc(activePin.game || "Studio-Wide")}</span></div>
            <div style="font-weight:700;">${esc(activePin.title)}</div>
            ${activePin.note ? `<div class="small muted">${esc(activePin.note)}</div>` : ""}
          </div>
        ` : ""}
        <form id="pin-priority-form" class="list-stack">
          <input type="text" id="pin-priority-input" placeholder="Pin next priority for the studio…" value="${esc(pinDraft)}" data-draft-id="director-priority-title" />
          <div class="btn-row">
            <select id="pin-priority-game" style="flex:1;min-width:140px;">
              <option value="Studio-Wide">Studio-Wide</option>
              <option value="Game 1 (2D)">Game 1 (2D)</option>
              <option value="Game 2 (3D)">Game 2 (3D)</option>
              <option value="Game 3 (Supply Camp)">Game 3 (Supply Camp)</option>
              <option value="Game 4 (All Grown Up)">Game 4 (All Grown Up)</option>
            </select>
            <button type="submit" class="btn btn-amber" style="flex:1;min-width:140px;">Pin Priority</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Since Your Last Visit</h2>
          <span class="small muted">${commits.length} recent commits</span>
        </div>
        <div class="list-stack">
          ${commits.slice(0, 6).map((c) => `
            <div class="list-item">
              <div class="list-item-row">
                <span class="pill pill-muted">${esc(c.game || "Studio")}</span>
                <span class="small muted">${esc(c.when || "")}</span>
              </div>
              <div style="font-size:14px;font-weight:600;">${esc(c.human_summary || c.subject || "")}</div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function getWbsNodeStatusClass(n) {
    if (n.status === "done") return "is-done";
    if (n.is_blocked) return "is-blocked";
    if (n.owner === "brandon") return "is-needs-you";
    if (n.horizon === "later") return "is-later";
    return "is-ai-active";
  }

  function getWbsNodeStatusLabel(n) {
    if (n.status === "done") return "Done";
    if (n.is_blocked) return "Blocked";
    if (n.owner === "brandon") return "Needs You";
    if (n.owner === "external") return "External";
    if (n.horizon === "later") return "Later";
    return "AI Active";
  }

  function getWbsChainSets(g, focusId) {
    const nodesSet = new Set();
    const edgesSet = new Set();
    if (!g || !g.wbs || !focusId) return { nodesSet, edgesSet };
    const edges = g.wbs.edges || [];
    const parentsMap = new Map();
    const childrenMap = new Map();
    for (const e of edges) {
      if (!parentsMap.has(e.to)) parentsMap.set(e.to, []);
      parentsMap.get(e.to).push(e.from);
      if (!childrenMap.has(e.from)) childrenMap.set(e.from, []);
      childrenMap.get(e.from).push(e.to);
    }
    nodesSet.add(focusId);
    const upQueue = [focusId];
    while (upQueue.length) {
      const curr = upQueue.shift();
      for (const p of parentsMap.get(curr) || []) {
        edgesSet.add(`${p}->${curr}`);
        if (!nodesSet.has(p)) {
          nodesSet.add(p);
          upQueue.push(p);
        }
      }
    }
    const downQueue = [focusId];
    while (downQueue.length) {
      const curr = downQueue.shift();
      for (const c of childrenMap.get(curr) || []) {
        edgesSet.add(`${curr}->${c}`);
        if (!nodesSet.has(c)) {
          nodesSet.add(c);
          downQueue.push(c);
        }
      }
    }
    return { nodesSet, edgesSet };
  }

  function applyWbsChainHighlight(g, focusId) {
    const board = $("#wbs-board-wrap");
    if (!board) return;
    const nodeEls = board.querySelectorAll("[data-wbs-node]");
    const edgeEls = board.querySelectorAll("[data-edge-key]");
    if (!focusId) {
      for (const el of nodeEls) el.classList.remove("is-chain-active", "is-chain-dimmed", "is-selected");
      for (const el of edgeEls) el.classList.remove("is-chain-active", "is-chain-dimmed");
      return;
    }
    const { nodesSet, edgesSet } = getWbsChainSets(g, focusId);
    for (const el of nodeEls) {
      const nid = el.dataset.wbsNode;
      const inChain = nodesSet.has(nid);
      el.classList.toggle("is-chain-active", inChain);
      el.classList.toggle("is-chain-dimmed", !inChain);
      el.classList.toggle("is-selected", nid === state.selectedWbsNode);
    }
    for (const el of edgeEls) {
      const ekey = el.dataset.edgeKey;
      const inChain = edgesSet.has(ekey);
      el.classList.toggle("is-chain-active", inChain);
      el.classList.toggle("is-chain-dimmed", !inChain);
    }
  }

  function drawWbsConnectors(g) {
    const wrap = $("#wbs-board-wrap");
    const svg = $("#wbs-svg-layer");
    if (!wrap || !svg || !g || !g.wbs) return;
    const wrapRect = wrap.getBoundingClientRect();
    const w = Math.max(1, Math.round(wrapRect.width));
    const h = Math.max(1, Math.round(wrapRect.height));
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));

    const defs = `
      <defs>
        <marker id="wbs-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor"></path>
        </marker>
      </defs>
    `;

    const paths = [];
    for (const edge of g.wbs.edges || []) {
      const fromEl = wrap.querySelector(`[data-wbs-node="${CSS.escape(edge.from)}"]`);
      const toEl = wrap.querySelector(`[data-wbs-node="${CSS.escape(edge.to)}"]`);
      if (!fromEl || !toEl) continue;
      const r1 = fromEl.getBoundingClientRect();
      const r2 = toEl.getBoundingClientRect();
      if (r1.width === 0 || r2.width === 0) continue;

      let x1 = r1.right - wrapRect.left;
      let y1 = r1.top + r1.height / 2 - wrapRect.top;
      let x2 = r2.left - wrapRect.left;
      let y2 = r2.top + r2.height / 2 - wrapRect.top;
      let d;
      if (x2 >= x1 + 8) {
        const dx = Math.max(24, (x2 - x1) * 0.48);
        d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      } else {
        // Intra-column or short-hop curve along the right gutter of the card
        x1 = r1.right - wrapRect.left;
        x2 = r2.right - wrapRect.left;
        const ctrlX = Math.max(x1, x2) + 22;
        d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${ctrlX.toFixed(1)} ${y1.toFixed(1)}, ${ctrlX.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      }
      paths.push(
        `<path class="wbs-edge ${edge.critical ? "is-critical" : ""}" data-edge-key="${esc(edge.from)}->${esc(edge.to)}" d="${d}" fill="none" marker-end="url(#wbs-arrow)" />`
      );
    }
    svg.innerHTML = defs + paths.join("");
  }

  function renderWbsFlowHtml(g) {
    const wbs = g.wbs || { waves: [], edges: [] };
    const waves = wbs.waves || [];
    const critOnly = Boolean(state.wbsCriticalOnly);
    const hideDone = Boolean(state.wbsHideDone);
    const nodeById = new Map();
    let totalDoneCount = 0;
    for (const w of waves) {
      for (const n of w.nodes || []) {
        nodeById.set(n.id, n);
        if (n.status === "done") totalDoneCount += 1;
      }
    }

    const urgencyRank = (n) => {
      if (n.status === "in_progress") return 0;
      if (n.status === "pending_review") return 1;
      if (n.status !== "done" && !n.is_blocked) return 2;
      if (n.status !== "done") return 3;
      return 4;
    };
    const sortAndFilterNodes = (nodes) =>
      (nodes || [])
        .filter((n) => (!critOnly || n.on_critical_path) && (!hideDone || n.status !== "done"))
        .slice()
        .sort((a, b) => {
          const ra = urgencyRank(a);
          const rb = urgencyRank(b);
          if (ra !== rb) return ra - rb;
          return (Number(b.leverage_score) || 0) - (Number(a.leverage_score) || 0);
        });

    return `
      <div class="card wbs-flow-card">
        <div class="wbs-toolbar">
          <div class="pill-row">
            <button type="button" class="btn btn-sm ${hideDone ? "btn-amber" : ""}" id="toggle-wbs-done" aria-pressed="${hideDone ? "true" : "false"}">
              ${hideDone ? `✓ Hiding Done (${totalDoneCount})` : `Show All (Hide ${totalDoneCount} Done)`}
            </button>
            <button type="button" class="btn btn-sm ${critOnly ? "btn-amber" : ""}" id="toggle-wbs-critical" aria-pressed="${critOnly ? "true" : "false"}">
              🔥 Critical Path Only
            </button>
            ${state.selectedWbsNode ? `<button type="button" class="btn btn-sm btn-ghost" id="clear-wbs-selection">Clear Focus</button>` : ""}
          </div>
          <div class="wbs-legend">
            <span class="wbs-leg-item"><span class="wbs-dot is-done"></span>Done</span>
            <span class="wbs-leg-item"><span class="wbs-dot is-ai-active"></span>AI Active</span>
            <span class="wbs-leg-item"><span class="wbs-dot is-needs-you"></span>Needs You</span>
            <span class="wbs-leg-item"><span class="wbs-dot is-blocked"></span>Blocked</span>
            <span class="wbs-leg-item"><span class="wbs-dot is-later"></span>Later</span>
          </div>
        </div>

        <div class="wbs-desktop-board">
          <div class="wbs-board-wrap" id="wbs-board-wrap">
            <svg class="wbs-svg-layer" id="wbs-svg-layer" aria-hidden="true"></svg>
            <div class="wbs-columns">
              ${waves.map((w) => {
                const visibleNodes = sortAndFilterNodes(w.nodes);
                const waveAllDone = w.total > 0 && w.done >= w.total;
                return `
                  <div class="wbs-wave-col">
                    <div class="wbs-wave-head">
                      <strong style="font-size:13px;">Wave ${esc(w.label)}</strong>
                      <span class="pill pill-muted mono">${esc(w.done)}/${esc(w.total)}</span>
                    </div>
                    <div class="wbs-wave-nodes">
                      ${visibleNodes.length ? visibleNodes.map((n) => {
                        const stCls = getWbsNodeStatusClass(n);
                        const stLbl = getWbsNodeStatusLabel(n);
                        const isSel = state.selectedWbsNode === n.id;
                        const isDone = n.status === "done";
                        const openBlockerCount = (n.blocked_by || []).filter((bid) => {
                          const u = nodeById.get(bid);
                          return u && u.status !== "done";
                        }).length;
                        return `
                          <div class="wbs-node-card ${stCls} ${n.on_critical_path ? "is-critical" : ""} ${isSel ? "is-selected" : ""}" data-wbs-node="${esc(n.id)}" tabindex="0">
                            <div class="wbs-node-top">
                              <span class="pill pill-muted mono">${esc(n.wbs)}</span>
                              <div class="pill-row">
                                <span class="pill ${n.priority === "P0" ? "pill-red" : n.priority === "P1" ? "pill-amber" : "pill-muted"} mono">${esc(n.priority)}</span>
                                <span class="wbs-status-tag">${esc(stLbl)}</span>
                              </div>
                            </div>
                            <div class="wbs-node-title">${esc(n.title)}</div>
                            ${renderStageBreadcrumbsHtml(n)}
                            <div class="wbs-node-foot">
                              <div class="pill-row">
                                <span class="small mono muted">${isDone ? "✓ Done" : n.unblocks_count > 0 ? `🔥 ${n.unblocks_count}` : n.is_blocked ? `⏳ ${openBlockerCount || n.blocked_by.length}` : "⚡"}</span>
                                ${renderSpecialistBadgeHtml(n.specialist)}
                              </div>
                              ${n.action_target ? `<button type="button" class="wbs-open-btn" data-action-target="${esc(n.action_target)}">Open ›</button>` : ""}
                            </div>
                          </div>
                        `;
                      }).join("") : `<div class="small muted" style="padding:8px;">${hideDone && waveAllDone ? `All ${esc(w.total)} items done ✓` : `No matching nodes in Wave ${esc(w.wave_num)}.`}</div>`}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        </div>

        <div class="wbs-mobile-accordion">
          ${waves.map((w) => {
            const visibleNodes = sortAndFilterNodes(w.nodes);
            const waveAllDone = w.total > 0 && w.done >= w.total;
            const isOpen = state.openWbsWaves.has(w.wave_num);
            return `
              <div class="wbs-acc-wave">
                <button type="button" class="wbs-acc-toggle" data-toggle-wbs-wave="${esc(w.wave_num)}" aria-expanded="${isOpen ? "true" : "false"}">
                  <span>Wave ${esc(w.label)}</span>
                  <span class="pill-row">
                    <span class="pill pill-muted mono">${esc(w.done)}/${esc(w.total)}</span>
                    <span class="small muted">${isOpen ? "▾" : "▸"}</span>
                  </span>
                </button>
                ${isOpen ? `
                  <div class="wbs-acc-body">
                    ${visibleNodes.length ? visibleNodes.map((n) => {
                      const stCls = getWbsNodeStatusClass(n);
                      const stLbl = getWbsNodeStatusLabel(n);
                      const isSel = state.selectedWbsNode === n.id;
                      const isDone = n.status === "done";
                      const upChips = isDone ? [] : (n.blocked_by || []).map((bid) => nodeById.get(bid)).filter((u) => u && u.status !== "done");
                      const downChips = isDone ? [] : (n.blocks || []).map((cid) => nodeById.get(cid)).filter((d) => d && d.status !== "done");
                      return `
                        <div class="wbs-acc-node ${stCls} ${n.on_critical_path ? "is-critical" : ""} ${isSel ? "is-selected" : ""}" data-wbs-node="${esc(n.id)}">
                          <div class="list-item-row">
                            <div class="pill-row">
                              <span class="pill pill-muted mono">${esc(n.wbs)}</span>
                              <span class="pill ${n.priority === "P0" ? "pill-red" : n.priority === "P1" ? "pill-amber" : "pill-muted"} mono">${esc(n.priority)}</span>
                              ${renderSpecialistBadgeHtml(n.specialist)}
                              <span class="wbs-status-tag">${esc(stLbl)}</span>
                            </div>
                            <span class="small muted">${esc(n.owner)}</span>
                          </div>
                          <div style="font-size:14px;font-weight:650;">${esc(n.title)}</div>
                          ${renderStageBreadcrumbsHtml(n)}
                          ${(upChips.length || downChips.length) ? `
                            <div class="wbs-chip-row">
                              ${upChips.map((u) => `<button type="button" class="wbs-rel-chip is-up" data-jump-wbs="${esc(g.key)}" data-wbs-node-id="${esc(u.id)}">← Waits on ${esc(u.wbs)}</button>`).join("")}
                              ${downChips.map((d) => `<button type="button" class="wbs-rel-chip is-down" data-jump-wbs="${esc(g.key)}" data-wbs-node-id="${esc(d.id)}">Unblocks ${esc(d.wbs)} →</button>`).join("")}
                            </div>
                          ` : ""}
                          <div class="list-item-row">
                            <span class="small muted">${isDone ? "✓ Done" : n.on_critical_path ? "🔥 Critical Path" : `Leverage ${n.leverage_score}`}</span>
                            ${n.action_target ? `<button type="button" class="btn btn-sm" data-action-target="${esc(n.action_target)}">Open ›</button>` : ""}
                          </div>
                        </div>
                      `;
                    }).join("") : `<div class="small muted">${hideDone && waveAllDone ? `All ${esc(w.total)} items done ✓` : "No matching items in this wave."}</div>`}
                  </div>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  function renderPulseGameHtml(view, g) {
    if (g.canon_brief) {
      const cb = g.canon_brief;
      return `
        <div class="card card-lantern">
          <div class="health-hero">
            <div>
              <div class="pill-row">
                <span class="pill pill-amber mono">${esc(g.short_code)}</span>
                <span class="pill pill-muted">${esc(g.readiness_label || "Pre-Production")}</span>
                <span class="pill pill-red">🔒 Spoiler-Locked Canon</span>
              </div>
              <h2 class="card-title" style="margin-top:8px;">${esc(g.title)}</h2>
              <div class="small muted">${esc(g.subtitle || "")} · Target: ${esc(g.target_date || "TBD")}</div>
            </div>
          </div>
          <div class="suggested-reply-box">
            <strong class="small" style="color:var(--amber-bright);">Genre &amp; Visual Style</strong>
            <div class="small">${esc(cb.genre)} · ${esc(cb.visual_ui_style)}</div>
            <div class="small muted">${esc(cb.visual_ui_notes || "")}</div>
          </div>
          <div class="list-item">
            <strong class="small">Opening Hook &amp; Emotional Core</strong>
            <div class="small muted">${esc(cb.opening_hook || "")}</div>
            <div class="small" style="color:var(--amber-bright);">${esc(cb.emotional_core || "")}</div>
          </div>
          <div class="list-item">
            <strong class="small">Upstream Dependencies</strong>
            ${(cb.upstream_dependencies || []).map((d) => `<div class="small muted">• ${esc(d)}</div>`).join("")}
          </div>
          <div class="list-item">
            <strong class="small">Pre-Production Milestones</strong>
            ${(cb.milestones || []).map((m) => `<div class="small muted">• ${esc(m)}</div>`).join("")}
          </div>
          ${!(g.counts && g.counts.total > 0) ? `
            <div class="list-item">
              <strong class="small">Work Items</strong>
              <div class="small muted">No work items yet.</div>
            </div>
          ` : ""}
          <div class="small" style="color:#ff9c9c;">${esc(cb.spoiler_guardrail || "")}</div>
        </div>
      `;
    }

    const pt = getEffectivePlaytest(g.id, g.playtest);
    const dp = pt.director_playtest || {};
    const bt = pt.beta_testers || {};
    const lb = pt.latest_build || {};
    const dpMeta = playtestLabel(dp.status);
    const counts = g.counts || { p0_open: 0, p1_open: 0, p2_open: 0, done: 0, total: 0 };
    const pillars = g.pillars || [];
    const needsYou = filterDeferredNeedsYou(g.needs_you || []);
    const aiStudio = g.ai_studio || [];
    const waitingExt = g.waiting_external || [];
    const storefronts = g.storefronts || [];
    const hasWbs = Boolean(g.wbs && Array.isArray(g.wbs.waves));
    const activeView = hasWbs && state.gamePulseView === "wbs" ? "wbs" : "overview";

    const gPaused = isGamePaused(g.id || g.key, view);
    const gMkt = getEffectiveGameMarketing(g.key || g.id);
    const gMktMeta = MARKETING_STAGE_BY_ID[gMkt.stage] || MARKETING_STAGES_UI[0];
    const heroCardHtml = `
      <div class="card card-lantern">
        <div class="health-hero">
          <div style="flex:1;min-width:210px;">
            <div class="pill-row">
              <span class="pill pill-amber mono">${esc(g.short_code)}</span>
              <span class="pill ${readinessPillClass(g.readiness_light)}">${esc(g.readiness_label)}</span>
              <span class="pill ${gMktMeta.pillClass}" title="Marketing Lifecycle Stage">📣 ${esc(gMktMeta.label)}</span>
              ${gPaused ? `<span class="pill pill-muted">⏸ Paused · Dispatch held</span>` : ""}
              ${g.test_pass_count ? `<span class="pill pill-blue mono">${esc(g.test_pass_count)}</span>` : ""}
              <button type="button" class="btn btn-ghost btn-sm" data-toggle-game-pause="${esc(g.id)}" data-paused="${gPaused ? "1" : "0"}" style="margin-left:auto;">${gPaused ? "▶ Resume game" : "⏸ Pause game"}</button>
            </div>
            <h2 class="card-title" style="margin-top:8px;">${esc(g.title)}</h2>
            <div class="small muted">${esc(g.subtitle || "")}</div>
            <div class="small muted" style="margin-top:4px;">Branch <code class="mono">${esc(g.branch || "main")}</code> · Commit <code class="mono">${esc(g.commit || "")}</code> · Target ${esc(g.target_date || "TBD")}</div>
          </div>
          <div class="health-pct-box">
            <div class="small muted">Computed</div>
            <div class="health-pct-num mono">${esc(g.pct)}%</div>
            <div class="small muted">${esc(counts.done)}/${esc(counts.total)} done</div>
          </div>
        </div>
        <div class="pill-row">
          <span class="pill ${counts.p0_open > 0 ? "pill-red" : "pill-green"} mono">${esc(counts.p0_open)} P0 Open</span>
          <span class="pill pill-amber mono">${esc(counts.p1_open)} P1 Open</span>
          <span class="pill pill-muted mono">${esc(counts.p2_open)} P2 Open</span>
          <span class="small muted">${esc(g.formula_note || "")}</span>
        </div>
        <div class="filter-strip" role="group" aria-label="${esc(g.short_code)} Marketing Lifecycle" style="margin-top:10px;">
          <span class="small muted" style="align-self:center;margin-right:4px;">Marketing:</span>
          ${MARKETING_STAGES_UI.map((st) => `
            <button
              type="button"
              class="filter-pill ${gMkt.stage === st.id ? "active" : ""}"
              data-set-mkt-game="${esc(gMkt.key)}"
              data-set-mkt-stage="${esc(st.id)}"
            >
              <span>${esc(st.label)}</span>
            </button>
          `).join("")}
        </div>
      </div>
      ${hasWbs ? `
        <div class="wbs-view-switcher" role="tablist" aria-label="Game Pulse View">
          <button type="button" class="wbs-view-btn ${activeView === "overview" ? "active" : ""}" data-game-pulse-view="overview" role="tab" aria-selected="${activeView === "overview"}">Overview</button>
          <button type="button" class="wbs-view-btn ${activeView === "wbs" ? "active" : ""}" data-game-pulse-view="wbs" role="tab" aria-selected="${activeView === "wbs"}">WBS Flow</button>
        </div>
      ` : ""}
    `;

    if (activeView === "wbs") {
      return heroCardHtml + renderWbsFlowHtml(g);
    }

    return heroCardHtml + `
      ${renderRoadToLaunchHtml((view.road_to_launch || {})[g.key])}
      ${renderLivePipelineCardHtml(g.live_pipeline, g.key)}

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Why Is ${esc(g.short_code)} at ${esc(g.pct)}%? (Pillar Breakdown)</h2>
            <div class="small muted">Tap any pillar to inspect remaining PRD gaps</div>
          </div>
        </div>
        <div class="list-stack">
          ${pillars.map((p) => {
            const pKey = `${g.key}:${p.name}`;
            const isOpen = state.expandedPillars.has(pKey);
            const rem = p.remaining || [];
            return `
              <div class="pillar-card" data-pillar-card="${esc(pKey)}">
                <button type="button" class="pillar-toggle" data-toggle-pillar="${esc(pKey)}">
                  <div class="list-item-row" style="width:100%;">
                    <strong style="font-size:14px;">${esc(p.name)}</strong>
                    <div class="pill-row">
                      <span class="small mono muted">${esc(p.done)}/${esc(p.total)}</span>
                      <span class="pill ${readinessPillClass(p.status)} mono">${esc(p.pct)}%</span>
                      <span class="small muted">${isOpen ? "▾" : "▸"}</span>
                    </div>
                  </div>
                  <div class="bar-track" style="width:100%;"><div class="bar-fill tone-${esc(p.status || "amber")}" style="width:${Number(p.pct || 0)}%"></div></div>
                </button>
                ${isOpen ? `
                  <div class="pillar-remaining">
                    ${rem.length ? rem.map((r) => renderActionRowHtml({ ...r, game_code: g.short_code })).join("") : `<div class="small" style="color:var(--green);">All items in ${esc(p.name)} complete!</div>`}
                  </div>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <div class="swimlane swimlane-you">
        <div class="list-item-row">
          <h2 class="card-title" style="color:var(--amber-bright);">${esc(g.short_code)} · Needs You (${needsYou.length})</h2>
        </div>
        <div class="list-stack">
          ${needsYou.length ? needsYou.map((x) => renderActionRowHtml(x, { isNeedsYou: true })).join("") : `<div class="small muted">No items waiting on Brandon for ${esc(g.short_code)}.</div>`}
        </div>
      </div>

      ${aiStudio.length || waitingExt.length ? `
        <div class="swimlane swimlane-ai">
          <div class="list-item-row">
            <h2 class="card-title" style="color:#8ec5ff;">${esc(g.short_code)} · AI Studio (${aiStudio.length}) &amp; External (${waitingExt.length})</h2>
          </div>
          <div class="list-stack">
            ${waitingExt.map(renderActionRowHtml).join("")}
            ${aiStudio.map(renderActionRowHtml).join("")}
          </div>
        </div>
      ` : ""}

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Playtest &amp; Beta Gate</h2>
            <div class="small muted">Latest Build: ${esc(lb.version || "TBD")} (${esc(lb.commit || "—")}) · ${lb.qa_isolated ? "QA Isolated" : "Unverified"}</div>
          </div>
          <div class="pill-row">
            <span class="pill ${pt.cleared_for_playtest ? "pill-green" : "pill-red"}">${pt.cleared_for_playtest ? "Cleared for Playtest" : `Blocked (${counts.p0_open} P0 Open)`}</span>
            ${pt.sync_state ? renderSyncStatusBadge(pt.sync_state) : ""}
          </div>
        </div>
        <div class="matrix-meta-grid">
          <div class="list-item">
            <div class="small muted">Director Playtest</div>
            <div class="pill-row"><span class="pill ${dpMeta.tone}">${esc(dpMeta.label)}</span></div>
            <div class="small muted">${esc(dp.build_tested || "Not tested yet")} ${dp.date ? `· ${esc(dp.date)}` : ""}</div>
            ${dp.notes ? `<div class="small muted">${esc(dp.notes)}</div>` : ""}
          </div>
          <div class="list-item">
            <div class="small muted">Beta Testers</div>
            <div class="pill-row">
              <span class="pill pill-blue">${esc(bt.status || "not_open")}</span>
              <span class="pill pill-muted mono">${esc(bt.count || 0)} testers</span>
            </div>
            <div class="small muted">Open blockers: ${esc(bt.open_blockers || 0)} ${bt.build ? `· ${esc(bt.build)}` : ""}</div>
            ${bt.notes ? `<div class="small muted">${esc(bt.notes)}</div>` : ""}
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-amber" style="flex:1;" data-open-playtest="${esc(g.id)}">Log Playtest / Sign Off Build</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${esc(g.short_code)} · Storefronts &amp; Living PRD</h2>
          ${g.prd_slug ? `<button type="button" class="btn btn-sm btn-amber" data-open-prd="${esc(g.prd_slug)}">Open Living PRD</button>` : ""}
        </div>
        ${renderStorefrontPeerChartHtml(storefronts)}
        <div class="storefront-grid">
          ${storefronts.map(renderStorefrontCardHtml).join("")}
        </div>
      </div>
    `;
  }

  /* ---- Tab 2: Review ---- */

  function renderDecisionCardHtml(dec) {
    const isResolved = !dec.isOpen;
    const options = dec.options || [];
    return `
      <article class="decision-card ${isResolved ? "is-resolved" : ""}" data-decision-card="${esc(dec.id)}">
        <div class="list-item-row">
          <div class="pill-row">
            <span class="pill pill-amber">${esc(dec.game_label || dec.game || "PRD Fork")}</span>
            <span class="pill ${isResolved ? "pill-green" : "pill-red"}">${isResolved ? "Resolved" : "Open Decision"}</span>
            ${dec.sync_state ? renderSyncStatusBadge(dec.sync_state) : ""}
          </div>
          ${dec.prd_ref ? `<button type="button" class="btn btn-sm" data-open-prd="${esc(dec.prd_ref)}">Read Section →</button>` : ""}
        </div>
        <h3 class="card-title">${esc(dec.title)}</h3>
        <div style="font-size:14px;">${esc(dec.question)}</div>
        ${dec.context ? `<div class="small muted">${esc(dec.context)}</div>` : ""}
        <div class="decision-options">
          ${options.map((opt) => {
            const isChosen = dec.chosen === opt.id;
            return `
              <button type="button" class="decision-option-btn ${isChosen ? "is-chosen" : ""}" data-resolve-decision="${esc(dec.id)}" data-option="${esc(opt.id)}">
                <div class="list-item-row" style="width:100%;">
                  <strong style="font-size:14px;">${isChosen ? "✓ " : ""}${esc(opt.label)}</strong>
                  <span class="pill ${isChosen ? "pill-green" : "pill-amber"}">${isChosen ? "Selected" : "Choose"}</span>
                </div>
                ${opt.summary ? `<div class="small muted">${esc(opt.summary)}</div>` : ""}
              </button>
            `;
          }).join("")}
        </div>
      </article>
    `;
  }

  const REVIEW_GAME_FILTERS = [
    { id: "all", label: "All" },
    { id: "tc-2d", label: "T1" },
    { id: "tc-3d", label: "T2" },
    { id: "tc-sc", label: "T3" },
    { id: "tc-g4", label: "T4" },
  ];

  const REVIEW_SORT_OPTIONS = [
    { id: "deadline", label: "Deadline" },
    { id: "unblocks", label: "Unblocks most" },
    { id: "newest", label: "Newest" },
  ];

  function renderReview() {
    const panel = $("#tab-review");
    if (!panel) return;
    const view = state.views.review;
    if (!view) {
      panel.innerHTML = `<div class="card"><div class="muted">Loading Review Queue…</div></div>`;
      return;
    }

    state.reviewFilter = "needs_review";
    const pausedSet = getPausedGameSet();
    const allItems = normalizeReviewItems(view);
    const allDecisions = normalizePrdDecisions(view);
    const pausedPendingCount =
      allItems.filter((i) => i.isPending && isOnlyPausedGames(i.game, i.id, pausedSet)).length +
      allDecisions.filter((d) => d.isOpen && isOnlyPausedGames(d.game, d.id, pausedSet)).length;
    const hidePaused = pausedSet.size > 0 && state.hidePausedReviews;
    const activeItems = hidePaused ? allItems.filter((i) => !isOnlyPausedGames(i.game, i.id, pausedSet)) : allItems;
    const activeDecisions = hidePaused ? allDecisions.filter((d) => !isOnlyPausedGames(d.game, d.id, pausedSet)) : allDecisions;
    const gameFilter = state.reviewGameFilter || "all";
    const sortMode = state.reviewSort || "deadline";
    const items = activeItems.filter((i) => matchesReviewGameFilter(i.game, i.id, gameFilter));
    const decisions = activeDecisions.filter((d) => matchesReviewGameFilter(d.game, d.id, gameFilter));
    const openDecs = decisions.filter((d) => d.isOpen);
    const visibleItems = sortReviewItems(
      items.filter((i) => i.isPending || i.isDeferred),
      sortMode
    );
    const pendingCount = items.filter((i) => i.isPending).length + openDecs.length;
    const totalPendingAcrossGames =
      activeItems.filter((i) => i.isPending || i.isDeferred).length +
      activeDecisions.filter((d) => d.isOpen).length;
    const reworkQueue = Array.isArray(view.rework_queue) ? view.rework_queue : [];
    const activeGameLabel = (REVIEW_GAME_FILTERS.find((gf) => gf.id === gameFilter) || {}).label || gameFilter;

    panel.innerHTML = `
      <div class="section-head" style="margin-bottom:10px;">
        <div class="pill-row" style="align-items:center;">
          <h2 style="margin:0;">Needs Review (${pendingCount})</h2>
          <span class="small muted">Approved items promote to Canon · Returned items move to AI Studio</span>
        </div>
        ${pausedSet.size > 0 && pausedPendingCount > 0 ? `
          <button type="button" class="filter-pill ${hidePaused ? "active" : ""}" data-toggle-hide-paused="1" title="Toggle items belonging solely to paused games">
            <span>${hidePaused ? `⏸ Hiding paused (${pausedPendingCount})` : `Show active only (${pausedPendingCount} paused)`}</span>
          </button>
        ` : ""}
      </div>

      <div class="review-toolbar">
        <div class="filter-strip" role="tablist" aria-label="Review Game Filters">
          ${REVIEW_GAME_FILTERS.map((gf) => `
            <button type="button" class="filter-pill ${gameFilter === gf.id ? "active" : ""}" data-review-game-filter="${esc(gf.id)}">
              <span>${esc(gf.label)}</span>
            </button>
          `).join("")}
        </div>
        <div class="filter-strip review-sort-strip" role="group" aria-label="Sort review cards">
          <span class="small muted" style="white-space:nowrap;padding-right:2px;">Sort:</span>
          ${REVIEW_SORT_OPTIONS.map((so) => `
            <button type="button" class="filter-pill ${sortMode === so.id ? "active" : ""}" data-review-sort="${esc(so.id)}" aria-pressed="${sortMode === so.id ? "true" : "false"}">
              <span>${esc(so.label)}</span>
            </button>
          `).join("")}
        </div>
      </div>

      ${
        reworkQueue.length
          ? `
          <div class="card" style="padding:10px 14px;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-color:rgba(245,158,11,0.35);">
            <div class="small">
              <strong style="color:var(--amber-bright);">🔄 ${reworkQueue.length} returned item${reworkQueue.length === 1 ? "" : "s"} rebuilding in AI Studio</strong>
              <span class="muted"> — ${esc(reworkQueue.slice(0, 4).map((r) => r.id).join(", "))}${reworkQueue.length > 4 ? "…" : ""} (will re-enter here once a new round is ready)</span>
            </div>
            <button type="button" class="btn btn-sm btn-ghost" data-action-target="#pulse">View on Pulse ›</button>
          </div>
        `
          : ""
      }

      ${
        openDecs.length
          ? `
          <div class="section-head">
            <h2>PRD Executive Decisions (${openDecs.length})</h2>
            <span class="small muted">1-tap choice syncs to brain-data &amp; publish_portal</span>
          </div>
          <div class="review-grid">
            ${openDecs.map(renderDecisionCardHtml).join("")}
          </div>
        `
          : ""
      }

      ${
        visibleItems.length
          ? `
          ${openDecs.length ? `<div class="section-head"><h2>Visual, Video &amp; Copy Review (${visibleItems.length})</h2></div>` : ""}
          <div class="review-grid">
            ${visibleItems.map((item) => renderReviewCardHtml(item)).join("")}
          </div>
        `
          : openDecs.length
          ? ""
          : gameFilter !== "all" && totalPendingAcrossGames > 0
          ? `<div class="card"><div style="font-weight:700;">No ${esc(activeGameLabel)} Reviews Waiting</div><div class="small muted">Nothing is waiting for ${esc(activeGameLabel)} right now. <button type="button" class="btn btn-sm btn-ghost" data-review-game-filter="all" style="margin-left:6px;">Show All</button></div></div>`
          : `<div class="card"><div style="font-weight:700;">Inbox Zero</div><div class="small muted">Nothing is waiting on your review right now.${
              reworkQueue.length ? ` ${reworkQueue.length} returned item${reworkQueue.length === 1 ? " is" : "s are"} actively rebuilding in AI Studio.` : ""
            }</div></div>`
      }
    `;
  }

  function getPinsForAsset({
    targetId,
    pinTargetId = "",
    altTargetIds = [],
    basePins = [],
    resubmittedAt = "",
    versionHash = "",
  } = {}) {
    const keys = new Set(
      [targetId, pinTargetId, ...(Array.isArray(altTargetIds) ? altTargetIds : [])]
        .map((k) => String(k || "").trim())
        .filter(Boolean)
    );
    const resubTs = String(resubmittedAt || "").trim();
    const curVhash = String(versionHash || "").trim();
    const isStalePin = (ts, pvh, syncState) => {
      if (syncState === "pending") return false;
      if (resubTs && ts && ts <= resubTs) return true;
      if (curVhash && pvh && pvh !== curVhash) return true;
      return false;
    };
    const parseTSec = (raw) => {
      if (raw === undefined || raw === null || typeof raw === "boolean") return undefined;
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(3)) : undefined;
    };
    const byId = new Map();
    for (const p of Array.isArray(basePins) ? basePins : []) {
      if (!p || typeof p.x !== "number" || typeof p.y !== "number") continue;
      const pts = String(p.ts || "");
      const pvh = String(p.version_hash || "");
      if (isStalePin(pts, pvh, null)) continue;
      const pid = String(p.id || `${p.x}:${p.y}:${pts}`);
      const tSec = parseTSec(p.t_sec);
      byId.set(pid, {
        id: pid,
        x: Math.max(0, Math.min(1, Number(p.x))),
        y: Math.max(0, Math.min(1, Number(p.y))),
        ...(tSec !== undefined ? { t_sec: tSec } : {}),
        note: String(p.note || "").trim(),
        ts: pts,
        actor: String(p.actor || "brandon"),
        sync_state: null,
      });
    }
    for (const cmd of getAllCommandsChronological()) {
      if (cmd.type !== "pin_comment") continue;
      if (!keys.has(String(cmd.target_id || "").trim())) continue;
      const p = cmd.payload || {};
      const cts = String(cmd.created_at || "");
      const cvh = String(p.version_hash || cmd.target_version || "");
      if (isStalePin(cts, cvh === "v1" ? "" : cvh, cmd.sync_state || null)) continue;
      const nx = Number(p.x);
      const ny = Number(p.y);
      const note = String(p.note || "").trim();
      if (!Number.isFinite(nx) || !Number.isFinite(ny) || !note) continue;
      const pid = String(cmd.command_id || "");
      const existing = byId.get(pid);
      const tSec = parseTSec(p.t_sec) ?? existing?.t_sec;
      byId.set(pid, {
        id: pid,
        x: Math.max(0, Math.min(1, nx)),
        y: Math.max(0, Math.min(1, ny)),
        ...(tSec !== undefined ? { t_sec: tSec } : {}),
        note,
        ts: String(cts || existing?.ts || ""),
        actor: String(cmd.actor || existing?.actor || "brandon"),
        sync_state: cmd.sync_state || existing?.sync_state || null,
      });
    }
    return Array.from(byId.values()).sort((a, b) => toMs(a.ts) - toMs(b.ts));
  }

  function renderReviewInlineMarkdown(raw) {
    let s = String(raw ?? "");
    const closeTrailing = (text, openToken, closeToken) => {
      const idx = text.lastIndexOf(openToken);
      if (idx < 0) return text;
      const before = text.slice(0, idx);
      const after = text.slice(idx + openToken.length);
      if (!after.trim()) return before;
      if (after.endsWith("…")) return `${before}${openToken}${after.slice(0, -1)}${closeToken}…`;
      if (after.endsWith("...")) return `${before}${openToken}${after.slice(0, -3)}${closeToken}...`;
      return `${before}${after}`;
    };
    const tickCount = (s.match(/`/g) || []).length;
    if (tickCount % 2 === 1) s = closeTrailing(s, "`", "`");
    const boldMatches = s.match(/\*\*/g) || [];
    if (boldMatches.length % 2 === 1) s = closeTrailing(s, "**", "**");
    const singleStarText = s.replace(/\*\*/g, "__");
    const starCount = (singleStarText.match(/\*/g) || []).length;
    if (starCount % 2 === 1) {
      const idx = singleStarText.lastIndexOf("*");
      if (idx >= 0) {
        const before = s.slice(0, idx);
        const after = s.slice(idx + 1);
        if (!after.trim()) s = before;
        else if (after.endsWith("…")) s = `${before}*${after.slice(0, -1)}*…`;
        else if (after.endsWith("...")) s = `${before}*${after.slice(0, -3)}*...`;
        else s = `${before}${after}`;
      }
    }
    return renderInlineMarkdown(s);
  }

  function renderReviewCardHtml(item) {
    const isApproved = item.status === "approved" || item.status === "locked_canon";
    const isNeedsEdit = item.status === "needs_edit" || item.status === "flag_violation";
    const isDeferred = item.status === "deferred" && Boolean(item.deferred_until);
    const cardCls = isApproved
      ? "is-approved"
      : isNeedsEdit
      ? "is-needs-edit"
      : isDeferred
      ? "is-deferred"
      : "";
    const statusPill = isApproved
      ? `<span class="pill pill-green">Approved</span>`
      : isNeedsEdit
      ? `<span class="pill pill-red">Changes Requested</span>`
      : isDeferred
      ? `<span class="pill pill-blue">Deferred until ${esc(item.deferred_until)}</span>`
      : `<span class="pill pill-amber">Needs Review</span>`;
    const itemKind = item.kind || deriveReviewItemKind(item);
    const kindPill = `<span class="pill ${reviewKindPillClass(itemKind)}">${esc(itemKind)}</span>`;
    const itemPins = getPinsForAsset({
      targetId: item.target_id,
      pinTargetId: item.asset_id,
      altTargetIds: [item.id, item.asset_id],
      basePins: item.pins,
      resubmittedAt: item.resubmitted_at,
      versionHash: item.version_hash,
    });

    const isFeedbackOpen = state.openFeedbackIds.has(item.target_id);
    const isDeferOpen = state.openDeferIds.has(item.target_id);
    const deferDays = state.deferSelectedDays.get(item.target_id) || 3;
    const deferUntilPreview = computeDeferUntilDate(deferDays);
    const draftText = getDraft(item.target_id);

    const mediaHtml = item.video_url
      ? `<video controls playsinline preload="metadata" ${
          item.thumb_url ? `poster="${esc(item.thumb_url)}"` : ""
        } style="width:100%;border-radius:10px;background:#000;max-height:360px;"><source src="${esc(item.video_url)}" type="video/mp4"></video>`
      : item.thumb_url
      ? `<div class="review-thumb-wrap">
           <img class="review-thumb" src="${esc(item.thumb_url)}" alt="${esc(item.title)}" loading="lazy" data-inspect-review="${esc(item.id)}" />
         </div>`
      : "";

    const attachments = Array.isArray(item.attachments) ? item.attachments : [];
    const attachmentsHtml =
      attachments.length > 1
        ? `
          <div style="display:flex;gap:8px;overflow-x:auto;padding:8px 12px 0;">
            ${attachments
              .map(
                (att, idx) => `
                <button type="button" class="btn btn-sm btn-ghost" data-inspect-attachment="${esc(item.id)}" data-att-idx="${idx}" style="display:flex;align-items:center;gap:6px;padding:4px 8px;flex:0 0 auto;border:1px solid rgba(255,255,255,0.12);" title="Inspect ${esc(att.label || `Sheet ${idx + 1}`)}">
                  ${
                    att.thumb_url
                      ? `<img src="${esc(att.thumb_url)}" alt="" style="width:36px;height:24px;object-fit:cover;border-radius:4px;" loading="lazy" />`
                      : `<span>${att.kind === "video" ? "🎬" : "🖼️"}</span>`
                  }
                  <span class="small mono">${esc((att.label || `Sheet ${idx + 1}`).slice(0, 26))}</span>
                </button>
              `
              )
              .join("")}
          </div>
        `
        : "";

    const rawCtx = item.generation_context;
    const ctxText =
      rawCtx && typeof rawCtx === "object"
        ? String(rawCtx.summary || rawCtx.text || rawCtx.description || "")
        : String(rawCtx || "");
    const contextSnippet = String(ctxText || item.copy_preview || "").trim();
    const hasProposalDoc = Boolean(item.draft_api_slug && item.target_type !== "devblog");
    const options = Array.isArray(item.options) ? item.options : getReviewCardOptions(item);
    const unblocksCount = Math.max(0, Number(item.unblocks ?? item.unblocks_count ?? 0) || 0);
    const unblocksTitles = Array.isArray(item.unblocks_titles) ? item.unblocks_titles.filter(Boolean) : [];
    const unblocksPulseId = String(item.item_id || item.work_item_id || item.id || item.target_id || "").trim();
    const unblocksPulseHref = `#pulse?item=${encodeURIComponent(unblocksPulseId)}`;
    const unblocksHtml =
      unblocksCount > 0
        ? `<div class="review-unblocks-line small"><a class="review-unblocks-link" href="${esc(unblocksPulseHref)}" data-action-target="${esc(unblocksPulseHref)}">Unblocks ${esc(unblocksCount)}${unblocksTitles.length ? `: ${esc(unblocksTitles.join(", "))}` : ""}</a></div>`
        : "";
    const deadlineStr = String(item.deadline || "").trim();
    const showLongPill = Boolean(item.word_count_warning || (item.heavy && item.word_count > 0));
    const inspectLabel = item.video_url ? "📌 Inspect" : item.target_type === "devblog" ? "📖 Read" : "Inspect";

    return `
      <article class="review-card ${cardCls}" data-review-card="${esc(item.target_id)}">
        ${mediaHtml}
        ${attachmentsHtml}
        <div class="review-body">
          <div class="pill-row">
            ${kindPill}
            <span class="pill pill-muted">${esc(item.provenance)}</span>
            ${statusPill}
            ${item.review_round > 1 ? `<span class="pill pill-blue mono">Round ${esc(item.review_round)}</span>` : ""}
            ${deadlineStr ? `<span class="pill pill-muted mono" data-review-deadline="${esc(deadlineStr)}">Due ${esc(deadlineStr)}</span>` : ""}
            ${showLongPill ? `<span class="pill pill-amber mono">${esc(item.word_count)}w (long)</span>` : ""}
            ${itemPins.length ? `<span class="pill pill-amber">📌 ${itemPins.length}</span>` : ""}
            ${renderSyncStatusBadge(item.sync_state)}
          </div>
          <div>
            <h3 class="card-title">${renderReviewInlineMarkdown(item.title)}</h3>
            ${item.subtitle ? `<div class="small muted">${renderReviewInlineMarkdown(item.subtitle)}</div>` : ""}
            ${unblocksHtml}
            ${
              contextSnippet
                ? `<div class="small" style="margin-top:6px;padding:6px 8px;border-radius:6px;background:rgba(255,255,255,0.04);border-left:2px solid var(--amber);color:var(--text-muted);"><strong>Scene / Copy Context:</strong> ${renderReviewInlineMarkdown(contextSnippet)}</div>`
                : ""
            }
            ${item.note ? `<div class="small" style="color:var(--amber-bright);margin-top:4px;">Note: ${esc(item.note)}</div>` : ""}
          </div>
          ${
            hasProposalDoc
              ? `<div class="btn-row" style="margin-bottom:4px;"><button type="button" class="btn btn-sm btn-ghost" style="width:100%;" data-read-review-proposal="${esc(item.id)}">📄 Read Full Copy / Proposal</button></div>`
              : ""
          }
          ${
            options.length > 0
              ? `
              <div class="review-options-list" role="group" aria-label="Approval options">
                ${options
                  .map(
                    (opt) => `<button type="button" class="btn btn-sm btn-green review-option-btn" data-approve-option="${esc(item.target_id)}" data-option-id="${esc(opt.id)}" data-option-label="${esc(opt.label)}" data-version-hash="${esc(item.version_hash || "v1")}" ${opt.summary ? `title="${esc(opt.summary)}"` : ""}><span>${esc(opt.label)}</span></button>`
                  )
                  .join("")}
              </div>
              <div class="btn-row-3">
                <button type="button" class="btn btn-sm" data-inspect-review="${esc(item.id)}">${inspectLabel}</button>
                <button type="button" class="btn btn-sm ${isFeedbackOpen ? "btn-amber" : ""}" data-toggle-feedback="${esc(item.target_id)}">Feedback</button>
                <button type="button" class="btn btn-sm ${isDeferOpen ? "btn-amber" : ""}" data-toggle-defer="${esc(item.target_id)}">Defer</button>
              </div>
            `
              : `
              <div class="btn-row-4">
                <button type="button" class="btn btn-sm" data-inspect-review="${esc(item.id)}">${inspectLabel}</button>
                <button type="button" class="btn btn-sm btn-green" data-approve-review="${esc(item.target_id)}" data-version-hash="${esc(item.version_hash || "v1")}">Approve</button>
                <button type="button" class="btn btn-sm ${isFeedbackOpen ? "btn-amber" : ""}" data-toggle-feedback="${esc(item.target_id)}">Feedback</button>
                <button type="button" class="btn btn-sm ${isDeferOpen ? "btn-amber" : ""}" data-toggle-defer="${esc(item.target_id)}">Defer</button>
              </div>
            `
          }
          ${
            isDeferOpen
              ? `
              <div class="feedback-drawer defer-drawer" data-defer-drawer="${esc(item.target_id)}">
                <div class="small muted">Defer until when?</div>
                <div class="btn-row-3">
                  <button type="button" class="btn btn-sm ${deferDays === 1 ? "btn-amber" : ""}" data-defer-choice="${esc(item.target_id)}" data-defer-days="1">Tomorrow</button>
                  <button type="button" class="btn btn-sm ${deferDays === 3 ? "btn-amber" : ""}" data-defer-choice="${esc(item.target_id)}" data-defer-days="3">3 days</button>
                  <button type="button" class="btn btn-sm ${deferDays === 7 ? "btn-amber" : ""}" data-defer-choice="${esc(item.target_id)}" data-defer-days="7">1 week</button>
                </div>
                <button type="button" class="btn btn-sm btn-amber" data-confirm-defer="${esc(item.target_id)}" data-version-hash="${esc(item.version_hash || "v1")}" data-defer-until="${esc(deferUntilPreview)}">Defer until ${esc(deferUntilPreview)}</button>
              </div>
            `
              : ""
          }
          ${
            isFeedbackOpen
              ? `
              <div class="feedback-drawer">
                <textarea placeholder="${
                  itemPins.length
                    ? `Optional note — your ${itemPins.length} pin${itemPins.length === 1 ? "" : "s"} will be sent automatically (auto-saved)…`
                    : "Write direction / approval notes or revision feedback (auto-saved)…"
                }" data-draft-id="${esc(item.target_id)}">${esc(draftText)}</textarea>
                <div class="btn-row">
                  <button type="button" class="btn btn-sm btn-green" style="flex:1;" data-approve-with-note="${esc(item.target_id)}" data-version-hash="${esc(item.version_hash || "v1")}">Approve w/ Note</button>
                  <button type="button" class="btn btn-sm btn-red" style="flex:1;" data-send-back="${esc(item.target_id)}" data-version-hash="${esc(item.version_hash || "v1")}" data-pin-count="${itemPins.length}">${itemPins.length ? `Send Back (📌 ${itemPins.length})` : "Send Back"}</button>
                </div>
              </div>
            `
              : ""
          }
        </div>
      </article>
    `;
  }

  /* ---- Tab 3: World ---- */

  function renderWorld() {
    const panel = $("#tab-world");
    if (!panel) return;
    const view = state.views.world;
    if (!view) {
      panel.innerHTML = `<div class="card"><div class="muted">Loading World &amp; Canon…</div></div>`;
      return;
    }

    const scenes = view.story_sequence_game1 || view.story_sequence || view.scene_art || [];
    const cast = view.cast || view.characters || [];
    const bible = view.story_bible_7buckets || view.story_bible || null;
    const continuity = view.diary_continuity || view.continuity || { closed: 17, total: 17, status: "17/17 Closed" };

    panel.innerHTML = `
      <div class="section-head">
        <h2>Game 1 Story Art Sequence (${scenes.length})</h2>
        <span class="small muted">Swipe &amp; tap to inspect</span>
      </div>
      <div class="scene-strip">
        ${scenes
          .map((sc, idx) => {
            const tid = String(sc.target_id || sc.id || `asset:${sc.repo_path || sc.filename || idx}`);
            const rawLatest = getLatestCommandFor(tid, new Set(["APPROVE", "REQUEST_CHANGES", "COMMENT"]));
            const latest = rawLatest && !isCommandSupersededByItem(rawLatest, sc) ? rawLatest : null;
            const st = latest
              ? latest.type === "APPROVE"
                ? "locked_canon"
                : "flag_violation"
              : String(sc.status || "unreviewed").toLowerCase();
            const badge =
              st === "locked_canon" || st === "approved"
                ? `<span class="pill pill-green">Canon OK</span>`
                : st === "flag_violation" || st === "needs_edit"
                ? `<span class="pill pill-red">Flagged</span>`
                : `<span class="pill pill-muted">Scene ${idx + 1}</span>`;
            const scAssetId = sc.asset_id || (sc.id ? `asset:Studio/canon/story_art/game1/${sc.id}.png` : "");
            const scPins = getPinsForAsset({
              targetId: tid,
              pinTargetId: scAssetId,
              altTargetIds: [sc.id, scAssetId],
              basePins: sc.pins,
            });
            return `
              <button type="button" class="scene-card" data-inspect-world-scene="${esc(tid)}" data-scene-card="${esc(sc.id || tid)}">
                <div class="scene-card-img-wrap">
                  ${sc.thumb_url ? `<img src="${esc(sc.thumb_url)}" alt="${esc(sc.title || sc.filename)}" loading="lazy" />` : ""}
                  <span class="scene-order-num">#${idx + 1}</span>
                </div>
                <div class="scene-card-meta">
                  <div class="pill-row">
                    ${badge}
                    ${scPins.length ? `<span class="pill pill-amber">📌 ${scPins.length}</span>` : ""}
                    ${latest ? renderSyncStatusBadge(latest.sync_state) : ""}
                  </div>
                  <strong style="font-size:13px;">${esc(sc.title || sc.filename || `Scene ${idx + 1}`)}</strong>
                </div>
              </button>
            `;
          })
          .join("")}
      </div>

      <div class="section-head">
        <h2>Cast &amp; Creatures (${cast.length})</h2>
        <span class="small muted">Tap S1 · S2 · S3 to inspect</span>
      </div>
      <div class="cast-grid">
        ${cast
          .map((ch) => {
            const stages = getCastStages(ch);
            const s1State = resolveStageState(ch.id, "s1", stages.s1.status);
            const s2State = resolveStageState(ch.id, "s2", stages.s2.status);
            const s3State = resolveStageState(ch.id, "s3", stages.s3.status);
            const animCount = (stages.s3.animations || []).length;
            const defaultStage = animCount > 0 ? "s3" : stages.s2.image_url ? "s2" : "s1";
            const anySync = s1State.cmd || s2State.cmd || s3State.cmd;
            return `
              <article class="cast-card" data-cast-card="${esc(ch.id)}">
                <button type="button" class="cast-card-head" data-inspect-world-cast="${esc(ch.id)}" data-stage="${esc(defaultStage)}">
                  <div class="cast-img-wrap">
                    ${
                      ch.thumb_url
                        ? `<img src="${esc(ch.thumb_url)}" alt="${esc(ch.name)}" loading="lazy" />`
                        : `<div class="review-thumb-fallback"><span class="small muted">${esc(ch.name)}</span></div>`
                    }
                  </div>
                </button>
                <div class="cast-meta">
                  <button type="button" class="cast-card-head" data-inspect-world-cast="${esc(ch.id)}" data-stage="${esc(defaultStage)}">
                    <div style="font-weight:750;font-size:14px;">${esc(ch.name)}</div>
                    <div class="small muted">${esc(ch.height || ch.target_height || ch.role || "")}</div>
                  </button>
                  ${anySync ? `<div class="pill-row">${renderSyncStatusBadge(anySync.sync_state)}</div>` : ""}
                  <div class="cast-stage-cta-row">
                    <button type="button" class="stage-cta stage-cta-${esc(s1State.tone)}" data-inspect-world-cast="${esc(ch.id)}" data-stage="s1" aria-label="${esc(ch.name)} Stage 1 Concept">
                      <span>S1</span><span class="stage-chev" aria-hidden="true">›</span>
                    </button>
                    <button type="button" class="stage-cta stage-cta-${esc(s2State.tone)}" data-inspect-world-cast="${esc(ch.id)}" data-stage="s2" aria-label="${esc(ch.name)} Stage 2 3D Model">
                      <span>S2</span><span class="stage-chev" aria-hidden="true">›</span>
                    </button>
                    <button type="button" class="stage-cta stage-cta-${esc(s3State.tone)}" data-inspect-world-cast="${esc(ch.id)}" data-stage="s3" aria-label="${esc(ch.name)} Stage 3 Motion">
                      <span>S3${animCount ? ` (${animCount})` : ""}</span><span class="stage-chev" aria-hidden="true">›</span>
                    </button>
                  </div>
                </div>
              </article>
            `;
          })
          .join("")}
      </div>

      <div class="card" id="diary-continuity">
        <div class="card-header">
          <div>
            <h2 class="card-title">Character Diary Continuity Health</h2>
            <div class="small muted">Cross-game journal &amp; lore loop closure</div>
          </div>
          <span class="pill pill-green">${esc(continuity.status || `${continuity.closed}/${continuity.total} Closed`)}</span>
        </div>
      </div>

      ${renderAssetUsageSectionHtml(view)}

      <div class="card" id="story-bible-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">7-Bucket Story Bible</h2>
            <div class="small muted">Canonical 6-game arc &amp; guardrails</div>
          </div>
        </div>
        <div class="filter-strip" role="tablist" aria-label="Story Bible Buckets">
          ${STORY_BUCKET_ORDER.map((k) => {
            const label = STORY_BUCKET_LABELS[k] || k;
            return `<button type="button" class="filter-pill ${state.storyBucket === k ? "active" : ""}" data-story-bucket="${esc(k)}">${esc(label)}</button>`;
          }).join("")}
        </div>
        ${renderStoryBucketHtml(bible, state.storyBucket)}
      </div>
    `;
  }

  function getEffectiveAssetUses(asset) {
    const uses = { ...(asset.uses || {}) };
    let latestSync = null;
    const allCmds = getAllCommandsChronological();
    for (const cmd of allCmds) {
      if (cmd.type !== "toggle_asset_use") continue;
      const aid = String(cmd.payload?.asset_id || cmd.target_id || "").replace(/^asset_use:/, "");
      if (aid !== asset.id) continue;
      const slot = String(cmd.payload?.slot || "");
      if (!slot) continue;
      const nextVal =
        typeof cmd.payload?.value === "boolean" ? cmd.payload.value : !Boolean(uses[slot]);
      if (nextVal && !isEffectiveAssetSpoilerSafe(asset) && PUBLIC_ASSET_SLOTS.has(slot)) {
        continue;
      }
      uses[slot] = nextVal;
      latestSync = cmd.sync_state;
    }
    return { uses, syncState: latestSync };
  }

  function renderAssetUsageSectionHtml(view) {
    const rawItems = view.asset_usage_items || [];
    const enriched = rawItems.map((it) => {
      const effSafe = isEffectiveAssetSpoilerSafe(it);
      const { uses, syncState } = getEffectiveAssetUses({ ...it, spoiler_safe: effSafe });
      return { ...it, spoiler_safe: effSafe, effectiveUses: uses, syncState };
    });

    const totalCount = enriched.length;
    const safeCount = enriched.filter((a) => a.spoiler_safe).length;
    const lockedCount = totalCount - safeCount;
    const usedCardsCount = enriched.filter((a) => Boolean(a.effectiveUses.steam_trading_card)).length;
    const needsCardCount = enriched.filter(
      (a) => a.spoiler_safe && !a.effectiveUses.steam_trading_card
    ).length;

    const gameFilters = [
      { id: "all", label: "All Games" },
      { id: "tc-2d", label: "T1" },
      { id: "tc-3d", label: "T2" },
      { id: "tc-sc", label: "T3" },
      { id: "tc-g4", label: "T4" },
    ];

    const worldGameKey = (GAME_ID_TO_KEY[state.worldGameFilter] || state.worldGameFilter || "").toUpperCase();
    const filtered = enriched.filter((a) => {
      if (state.worldGameFilter !== "all") {
        const gList = Array.isArray(a.games) ? a.games.map((x) => String(x).toUpperCase()) : [];
        if (!gList.includes(worldGameKey) && !gList.includes(String(state.worldGameFilter).toUpperCase())) return false;
      }
      if (state.assetReuseFilter === "needs_card") {
        if (!a.spoiler_safe || a.effectiveUses.steam_trading_card) return false;
      } else if (state.assetReuseFilter === "used_cards") {
        if (!a.effectiveUses.steam_trading_card) return false;
      } else if (state.assetReuseFilter === "spoiler_locked") {
        if (a.spoiler_safe) return false;
      }
      if (state.assetKindFilter !== "all") {
        if (state.assetKindFilter === "character") {
          if (a.kind !== "character" && a.kind !== "creature") return false;
        } else if (a.kind !== state.assetKindFilter) {
          return false;
        }
      }
      return true;
    });

    const castCount = (view.cast || []).length;
    const bldgCount = enriched.filter((a) => a.kind === "building").length;

    return `
      <div class="card" id="asset-usage-tracker">
        <div class="card-header">
          <div>
            <h2 class="card-title">Store Cards &amp; Asset Reuse</h2>
            <div class="small muted">Cross-game T1–T4 inventory · ${usedCardsCount}/${safeCount} Steam Cards assigned</div>
          </div>
          <div class="pill-row">
            <span class="pill pill-green mono">${castCount} Cast</span>
            <span class="pill pill-blue mono">${bldgCount} Buildings</span>
            <span class="pill pill-amber mono">${totalCount} Assets</span>
          </div>
        </div>

        <div class="filter-strip" role="tablist" aria-label="Asset Game Filters">
          ${gameFilters.map((gf) => `
            <button type="button" class="filter-pill ${state.worldGameFilter === gf.id ? "active" : ""}" data-world-game-filter="${esc(gf.id)}">
              <span>${esc(gf.label)}</span>
            </button>
          `).join("")}
        </div>

        <div class="filter-strip" role="tablist" aria-label="Asset Reuse Filters">
          ${ASSET_REUSE_FILTERS.map((f) => {
            const cnt =
              f.id === "all"
                ? totalCount
                : f.id === "needs_card"
                ? needsCardCount
                : f.id === "used_cards"
                ? usedCardsCount
                : lockedCount;
            return `
              <button type="button" class="filter-pill ${state.assetReuseFilter === f.id ? "active" : ""}" data-asset-filter="${esc(f.id)}">
                <span>${esc(f.label)}</span>
                <span class="mono small">(${cnt})</span>
              </button>
            `;
          }).join("")}
        </div>

        <div class="filter-strip" role="tablist" aria-label="Asset Kind Filters">
          ${ASSET_KIND_FILTERS.map((k) => {
            return `
              <button type="button" class="filter-pill ${state.assetKindFilter === k.id ? "active" : ""}" data-asset-kind="${esc(k.id)}">
                <span>${esc(k.label)}</span>
              </button>
            `;
          }).join("")}
        </div>

        ${
          filtered.length
            ? `<div class="asset-reuse-grid">
                ${filtered
                  .map((asset) => {
                    const gamesHtml = (asset.games || [])
                      .map((g) => `<span class="pill pill-muted mono">${esc(g)}</span>`)
                      .join("");
                    const spoilerBadge = asset.spoiler_safe
                      ? `<span class="pill pill-green">Safe</span>`
                      : `<span class="pill pill-red">🔒 Spoiler-Locked</span>`;
                    const pillsHtml = ASSET_USAGE_PILLS.map((p) => {
                      const isUsed = Boolean(asset.effectiveUses[p.slot]);
                      const isLocked = !asset.spoiler_safe && p.publicOnly;
                      const cls = isLocked ? "is-locked" : isUsed ? "is-used" : "";
                      const prefix = isLocked ? "🔒" : isUsed ? "✓" : "+";
                      return `
                        <button
                          type="button"
                          class="usage-pill ${cls}"
                          data-toggle-asset-use="${esc(asset.id)}"
                          data-slot="${esc(p.slot)}"
                          data-locked="${isLocked ? "1" : "0"}"
                          ${isLocked ? "disabled title=\"Spoiler-locked for public store/card/social use\"" : ""}
                        >
                          <span>${prefix}</span>
                          <span>${esc(p.label)}</span>
                        </button>
                      `;
                    }).join("");

                    return `
                      <article class="asset-reuse-card ${asset.spoiler_safe ? "" : "is-spoiler-locked"}" data-asset-card="${esc(asset.id)}" data-asset-row="${esc(asset.id)}">
                        <div class="list-item-row">
                          <strong style="font-size:14px;">${esc(asset.name)}</strong>
                          <div class="pill-row">
                            ${spoilerBadge}
                            ${asset.syncState ? renderSyncStatusBadge(asset.syncState) : ""}
                          </div>
                        </div>
                        <div class="pill-row">
                          <span class="pill pill-blue">${esc(asset.kind)}</span>
                          ${gamesHtml}
                        </div>
                        <div class="usage-pill-row">
                          ${pillsHtml}
                        </div>
                      </article>
                    `;
                  })
                  .join("")}
              </div>`
            : `<div class="small muted">No assets match the current filter.</div>`
        }
      </div>
    `;
  }

  function renderStoryBucketHtml(bible, bucketKey) {
    if (!bible || !bible.buckets) {
      return `<div class="small muted">Story bible buckets not synced yet.</div>`;
    }
    const b = bible.buckets[bucketKey] || bible.buckets.overall;
    if (!b) return `<div class="small muted">Bucket data unavailable.</div>`;

    if (bucketKey === "overall" || b.id === "overall") {
      const pillars = b.story_pillars || [];
      const progression = b.six_game_progression || [];
      const guardrails = b.never_say_and_spoiler_guardrails || {};
      return `
        <div class="list-stack">
          <div class="suggested-reply-box">
            <strong style="color:var(--amber-bright);">Series Logline</strong>
            <div class="small">${esc(b.series_logline || "")}</div>
          </div>
          ${pillars.length ? `<div class="list-item"><strong class="small">Story Pillars</strong>${pillars.map((p) => `<div class="small muted">• ${esc(p)}</div>`).join("")}</div>` : ""}
          ${progression.length ? `
            <div class="list-item">
              <strong class="small">6-Game Progression</strong>
              ${progression.map((g, i) => `<div class="small muted"><strong>G${i + 1} ${esc(g.title)}:</strong> ${esc(g.story_job || "")}</div>`).join("")}
            </div>
          ` : ""}
          ${
            (guardrails.never_say_until_game5 || []).length
              ? `<div class="list-item"><strong class="small" style="color:#ff9c9c;">Locked Kinship Words</strong><div class="pill-row">${guardrails.never_say_until_game5.map((w) => `<span class="pill pill-red">${esc(w)}</span>`).join("")}</div></div>`
              : ""
          }
        </div>
      `;
    }

    const summary = b.summary || b.premise || b.logline || "";
    const acts = b.acts || b.story_beats || b.key_beats || [];
    const continuityNotes = b.continuity_hooks || b.continuity || [];
    return `
      <div class="list-stack">
        <div class="list-item">
          <div class="pill-row">
            <span class="pill pill-amber">${esc(b.label || STORY_BUCKET_LABELS[bucketKey] || bucketKey)}</span>
            ${b.visual_style ? `<span class="pill pill-blue">${esc(b.visual_style)}</span>` : ""}
          </div>
          <strong style="font-size:15px;">${esc(b.title || "")}</strong>
          ${summary ? `<div class="small muted">${esc(summary)}</div>` : ""}
        </div>
        ${acts.length ? `<div class="list-item"><strong class="small">Key Beats</strong>${acts.map((a) => `<div class="small muted">• ${esc(typeof a === "string" ? a : a.summary || a.title || JSON.stringify(a))}</div>`).join("")}</div>` : ""}
        ${continuityNotes.length ? `<div class="list-item"><strong class="small">Continuity Hooks</strong>${continuityNotes.map((n) => `<div class="small muted">• ${esc(typeof n === "string" ? n : JSON.stringify(n))}</div>`).join("")}</div>` : ""}
      </div>
    `;
  }

  /* ---- Tab 4: Socials ---- */

  /* Every coming post, word for word, so Brandon can read them ahead of time. Nothing here needs a press to go out. */
  function socialPressAfter(post) {
    const latest = getLatestCommandFor(post.id, new Set(["REQUEST_CHANGES", "COMMENT", "APPROVE", "APPROVE_GATE"]));
    if (!latest) return null;
    const changedAt = [post.updated_at, post.approved_at].filter(Boolean).sort().pop() || "";
    return !changedAt || toMs(latest.created_at) > toMs(changedAt) ? latest : null;
  }

  function renderUpcomingPostHtml(r, post, today, isOpen) {
    const press = socialPressAfter(post);
    const decision = press && press.payload ? String(press.payload.decision || "") : "";
    let st = ((r.platforms || [])[0] || {}).state || "held";
    let onHold = !!r.on_hold;
    let waits = r.waits_for || [];
    if (decision === "hold") { st = "held"; onHold = true; waits = ["You put this on hold."]; }
    else if (decision === "release") { onHold = false; waits = ["Coming off hold. This updates in a minute or two."]; }
    else if (press && press.type === "REQUEST_CHANGES") { st = "changes"; waits = [`You asked: ${press.payload && press.payload.note ? press.payload.note : "for a change"}`]; }
    const label = { live: "Live", scheduled: "Goes out by itself", held: onHold ? "On hold" : "Waiting", changes: "Being changed", needs_approval: "Waiting", no_record: "No record", skipped: "Skipped" }[st] || st;
    const cls = { live: "pill-green", scheduled: "pill-green", held: onHold ? "pill-red" : "pill-amber", changes: "pill-amber" }[st] || "pill-muted";
    const when = new Date(`${r.date}T17:00:00Z`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" });
    const [h, m] = String(r.time || "11:00").split(":").map(Number);
    const time = `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"} ET`;
    const text = post.body && post.title && !post.body.includes(post.title) ? `${post.title}\n\n${post.body}` : post.body || post.title || "";
    const noon = (r.platforms || []).filter((p) => p.poster === "noon task").map((p) => p.platform);
    const own = (r.platforms || []).filter((p) => p.poster !== "noon task").map((p) => p.platform);
    const names = (list) => (list.length < 3 ? list.join(" and ") : `${list.slice(0, -1).join(", ")}, and ${list[list.length - 1]}`);
    const asking = state.socialAsk === post.id;
    return `<details class="list-item upcoming-post" data-social-post="${esc(post.id)}" ${isOpen ? "open" : ""}>
      <summary><span class="upcoming-when"><strong>${esc(when)}</strong>${r.date === today ? " · today" : ""} · ${esc(time)}</span>
        <span class="pill ${cls}">${esc(label)}</span>
        <span class="upcoming-first small muted">${esc(String(text).split("\n")[0])}</span></summary>
      ${post.thumb_url ? `<img class="upcoming-pic" src="${esc(post.thumb_url)}" alt="Picture for ${esc(when)}" loading="lazy" />` : `<div class="upcoming-nopic small">No picture yet${post.picture_needed ? `: ${esc(post.picture_needed)}` : ""}</div>`}
      <div class="upcoming-text">${esc(text)}</div>
      <div class="small">${own.length ? `<strong>${esc(names(own))}</strong> at ${esc(time)}` : ""}${noon.length ? `<br><strong>${esc(names(noon))}</strong> around noon ET, with the same words and picture. On X, the demo links go in the first reply.` : ""}</div>
      ${waits.length ? `<div class="small upcoming-waits">${waits.map(esc).join("<br>")}</div>` : ""}
      ${press ? renderSyncStatusBadge(press.sync_state) : ""}
      ${st === "live" ? "" : `<div class="btn-row">
        <button type="button" class="btn btn-sm" data-social-decision="${onHold ? "release" : "hold"}" data-pid="${esc(post.id)}">${onHold ? "Take off hold" : "Hold this post"}</button>
        <button type="button" class="btn btn-sm btn-ghost" data-social-ask="${esc(post.id)}">${asking ? "Cancel" : "Ask for a change"}</button></div>`}
      ${asking ? `<div class="upcoming-ask"><textarea rows="3" placeholder="What should change? It won't go out until it's fixed." data-draft-id="social:${esc(post.id)}">${esc(getDraft(`social:${post.id}`))}</textarea>
        <button type="button" class="btn btn-sm btn-green" data-social-send="${esc(post.id)}">Send</button></div>` : ""}
    </details>`;
  }

  function renderUpcomingDevblogsHtml(articles, today) {
    const rows = (articles || []).filter((a) => a.publish_on && a.publish_on >= today && String(a.status || "").toLowerCase() === "approved")
      .sort((a, b) => (a.publish_on < b.publish_on ? -1 : 1));
    if (!rows.length) return "";
    return `<h3 class="card-title" style="margin-top:12px;">Upcoming devblogs</h3><div class="list-stack">${rows.map((a) => {
      const slug = sanitizeSlug(a.slug || a.id);
      const day = new Date(`${a.publish_on}T17:00:00Z`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" });
      const at = String(a.scheduled_for || "").match(/ (\d{1,2}):(\d{2}) ET$/);
      const time = at ? ` · ${Number(at[1]) % 12 || 12}:${at[2]} ${Number(at[1]) > 11 ? "PM" : "AM"} ET` : "";
      return `<div class="list-item"><div><strong>${esc(day)}${esc(time)}</strong> · ${esc(a.title)}</div>
        <div class="small muted">${esc((a.platforms || []).join(", "))}${a.notes ? ` · ${esc(a.notes)}` : ""}</div>
        <button type="button" class="btn btn-sm btn-ghost" data-open-devblog="${esc(slug)}" data-devblog-id="${esc(String(a.review_id || a.id || slug))}">Read it</button></div>`;
    }).join("")}</div>`;
  }

  function renderJourneyHtml(j, queue, articles) {
    if (!j || j.error) return j && j.error ? `<div class="card"><div class="small muted">${esc(j.error)}</div></div>` : "";
    const chipClass = { live: "pill-green", scheduled: "pill-blue" };
    const chipText = { live: "Live", scheduled: "Scheduled", held: "Held", needs_approval: "Waiting", changes: "Being changed", no_record: "No record", skipped: "Skipped" };
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    const byId = new Map((queue || []).map((p) => [String(p.id), p]));
    const pastRow = (r) => {
      const d = new Date(`${r.date}T17:00:00Z`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" });
      const chips = (r.platforms || []).map((p) => `<span class="pill ${chipClass[p.state] || "pill-muted"}">${esc(p.platform)} · ${esc(chipText[p.state] || p.state)}</span>`).join("");
      return `<div class="list-item" data-social-post="${esc(r.id)}"><div class="small"><strong>${esc(d)}</strong> · ${esc(r.title || "")}</div>
        <div class="pill-row" style="margin-top:4px;">${chips}</div>
        <button type="button" class="btn btn-sm btn-ghost" data-read-social-day="${esc(r.id)}">Read post</button></div>`;
    };
    const dropped = (r) => (r.platforms || []).length > 0 && r.platforms.every((p) => p.state === "skipped");
    const isAhead = (r) => r.date >= today && !dropped(r);
    const upcoming = (j.plan || []).filter(isAhead);
    const earlier = (j.plan || []).filter((r) => !isAhead(r));
    if (!state.openSocialPosts) state.openSocialPosts = new Set(upcoming.slice(0, 3).map((r) => String(r.id)));
    const rw = j.runway || {};
    const rwClass = rw.state === "ok" ? "pill-green" : rw.state === "low" ? "pill-amber" : "pill-red";
    const ready = upcoming.filter((r) => (r.platforms || []).some((p) => p.state === "scheduled")).length;
    const games = (j.eligible_games || []).map((g) => `${esc(g.title)} (${esc(String(g.stage).replace(/_/g, " "))})`).join(", ") || "none yet";
    return `<section class="card card-lantern journey-card" aria-label="Upcoming posts">
      <h2 class="card-title">Upcoming posts</h2>
      <div class="pill-row"><span class="pill ${rwClass}" style="white-space:normal;">${ready} of ${upcoming.length} ready · next gap in ${esc(rw.days || 0)} day${rw.days === 1 ? "" : "s"}</span>
        <span class="pill pill-muted">${esc(j.ideas_in_inbox || 0)} ideas waiting</span></div>
      <div class="small muted" style="margin:6px 0;">Posts go out by themselves once their checks pass: demo link, wording rules, picture, and facts. Hold one or ask for a change any time before it posts, and it stays off every account. Games posting now: ${games}. ${esc(j.missed_days_note || "")}</div>
      <div class="list-stack">${upcoming.map((r) => renderUpcomingPostHtml(r, byId.get(String(r.id)) || { id: r.id, title: r.title }, today, state.openSocialPosts.has(String(r.id)))).join("") || '<div class="small muted">Nothing scheduled.</div>'}</div>
      ${renderUpcomingDevblogsHtml(articles, today)}
      ${earlier.length ? `<details style="margin-top:8px;" ${state.showEarlierPosts ? "open" : ""}><summary class="small">Earlier days (${earlier.length})</summary><div class="list-stack">${earlier.slice().reverse().map(pastRow).join("")}</div></details>` : ""}
      <div class="small muted" style="margin-top:6px;">Read from ${esc((j.sources || []).join(" and "))} · ${esc(roadAgeText(j.generated_at))}.</div>
    </section>`;
  }

  document.addEventListener("toggle", (ev) => {
    const card = ev.target;
    if (!card || !card.matches || !card.matches("details.upcoming-post") || !state.openSocialPosts) return;
    if (card.open) state.openSocialPosts.add(card.dataset.socialPost);
    else state.openSocialPosts.delete(card.dataset.socialPost);
  }, true);

  function renderSocials() {
    const panel = $("#tab-socials");
    if (!panel) return;
    const view = state.views.socials;
    if (!view) {
      panel.innerHTML = `<div class="card"><div class="muted">Loading Socials &amp; Devblogs…</div></div>`;
      return;
    }

    const comments = normalizeComments(view);
    const unreplied = comments.filter((c) => !c.replied);
    const replied = comments.filter((c) => c.replied);

    const analytics = view.analytics || {};
    const rawPlatforms = Array.isArray(view.platforms)
      ? view.platforms
      : Object.entries(analytics.platforms || {}).map(([name, m]) => ({ name, ...(m || {}) }));
    const sources = analytics.sources || {};
    const lastRefreshedMs = toMs(analytics.last_refreshed || view.generated_at);
    const manualAge = lastRefreshedMs ? formatRelativeAge(lastRefreshedMs) : "recent";

    const totals = rawPlatforms.reduce(
      (acc, p) => {
        if (typeof p.views === "number") acc.views += p.views;
        if (typeof p.downloads === "number") acc.downloads += p.downloads;
        if (typeof p.free_licenses === "number") acc.free_licenses += p.free_licenses;
        if (typeof p.wishlists === "number") acc.wishlists += p.wishlists;
        if (typeof p.followers === "number") acc.followers += p.followers;
        if (typeof p.likes === "number") acc.likes += p.likes;
        if (typeof p.reposts === "number") acc.reposts += p.reposts;
        if (typeof p.replies === "number") acc.replies += p.replies;
        return acc;
      },
      { views: 0, downloads: 0, free_licenses: 0, wishlists: 0, followers: 0, likes: 0, reposts: 0, replies: 0 }
    );

    const queue = normalizeSocialCalendar(view);

    const articles =
      (view.devblog_backlog && view.devblog_backlog.articles) ||
      view.devblogs ||
      [];

    panel.innerHTML = `
      ${renderJourneyHtml(view.journey, queue, articles)}
      <div class="section-head">
        <h2>Unreplied Comments (${unreplied.length})</h2>
        <span class="pill ${unreplied.length ? "pill-amber" : "pill-green"}">${unreplied.length ? "Action Needed" : "All Caught Up"}</span>
      </div>
      <div class="list-stack">
        ${
          unreplied.length
            ? unreplied.map((c) => renderCommentCardHtml(c)).join("")
            : `<div class="card"><div class="small muted">No unreplied comments right now.</div></div>`
        }
      </div>

      ${
        replied.length
          ? `
          <div class="btn-row">
            <button type="button" class="btn btn-sm btn-ghost" id="toggle-replied-btn">
              ${state.showRepliedComments ? "Hide" : "Show"} Replied Comments (${replied.length})
            </button>
          </div>
          ${state.showRepliedComments ? `<div class="list-stack">${replied.map((c) => renderCommentCardHtml(c)).join("")}</div>` : ""}
        `
          : ""
      }

      <div class="section-head">
        <h2>Audience &amp; Reach Pulse</h2>
        <span class="pill pill-muted">${rawPlatforms.length} Platforms</span>
      </div>
      <div class="metrics-grid-2" style="margin-bottom:10px;">
        <div class="metric-card">
          <strong class="small muted">Total Reach / Views</strong>
          <div class="metric-num">${totals.views}</div>
          <div class="small muted">Across Steam, itch, X, GJ, Threads, Patreon</div>
        </div>
        <div class="metric-card">
          <strong class="small muted">Demo Players / DL</strong>
          <div class="metric-num">${totals.downloads}</div>
          <div class="small muted">Steam WL: ${totals.wishlists}${totals.wishlists > 0 ? " · Coming Soon + Demo Live" : ""}${totals.free_licenses ? ` · ${totals.free_licenses} Steam free lic` : ""}</div>
        </div>
        <div class="metric-card">
          <strong class="small muted">Audience / Followers</strong>
          <div class="metric-num">${totals.followers}</div>
          <div class="small muted">Bluesky + Game Jolt + socials</div>
        </div>
        <div class="metric-card">
          <strong class="small muted">Engagement</strong>
          <div class="metric-num">${totals.likes + totals.reposts + totals.replies}</div>
          <div class="small muted">${totals.likes} likes · ${totals.reposts} reposts · ${totals.replies} replies</div>
        </div>
      </div>
      ${renderSocialsPeerChartHtml(rawPlatforms)}
      <div class="metrics-grid-2">
        ${rawPlatforms
          .map((m) => {
            const name = m.name || "Platform";
            const provMode = String((m.provenance && m.provenance.mode) || "").toLowerCase();
            const provAge = toMs(m.provenance && m.provenance.verified_at)
              ? formatRelativeAge(toMs(m.provenance.verified_at))
              : manualAge;
            const srcRaw = String(m.source || sources[name] || m.status || "").toUpperCase();
            let provPill = `<span class="pill pill-muted">Manual · ${esc(provAge)}</span>`;
            if (provMode === "live_api" || srcRaw.includes("LIVE_API") || srcRaw.includes("LIVE API")) {
              provPill = `<span class="pill pill-green">Live API · ${esc(provAge)}</span>`;
            } else if (provMode === "manual_sweep" || srcRaw.includes("SWEEP") || srcRaw.includes("MANUAL")) {
              provPill = `<span class="pill pill-amber">Sweep · ${esc(provAge)}</span>`;
            }
            const mainVal =
              m.views != null
                ? `${m.views} views`
                : m.likes != null && m.likes > 0
                ? `${m.likes} likes`
                : m.followers != null
                ? `${m.followers} followers`
                : m.downloads != null
                ? `${m.downloads} players`
                : "0";
            const bits = [];
            if (m.downloads != null) bits.push(m.unique_players != null ? `Players: ${m.downloads}` : `DL: ${m.downloads}`);
            if (m.free_licenses != null) bits.push(`Free Lic: ${m.free_licenses} (incl. bots)`);
            if (m.median_playtime) bits.push(`Med: ${m.median_playtime}`);
            if (m.wishlists != null) bits.push(`WL: ${m.wishlists}`);
            if (m.followers != null) bits.push(`Fol: ${m.followers}`);
            if (m.likes != null) bits.push(`Likes: ${m.likes}`);
            if (m.reposts != null) bits.push(`Reposts: ${m.reposts}`);
            if (m.replies != null) bits.push(`Replies: ${m.replies}`);
            return `
              <div class="metric-card">
                <div class="list-item-row">
                  <strong class="small">${esc(name)}</strong>
                </div>
                ${provPill}
                <div class="metric-num">${esc(mainVal)}</div>
                <div class="small muted">${esc(bits.join(" · ") || "No metrics yet")}</div>
                ${m.notes ? `<div class="small muted" style="margin-top:4px;opacity:.85;">${esc(m.notes)}</div>` : ""}
              </div>
            `;
          })
          .join("")}
      </div>

      ${renderMarketingLifecyclesCardHtml()}

      <div class="section-head">
        <h2>Devblog Library (${articles.length})</h2>
      </div>
      <div class="list-stack">
        ${articles
          .map((art) => {
            const slug = sanitizeSlug(art.slug || art.id);
            const canonicalDevblogId = String(art.review_id || art.id || slug);
            const rawLatest = getLatestCommandFor(
              [art.review_id, art.id, slug].filter(Boolean),
              new Set(["APPROVE", "APPROVE_GATE", "REQUEST_CHANGES", "COMMENT"])
            );
            const latest = rawLatest && !isCommandSupersededByItem(rawLatest, art) ? rawLatest : null;
            const effSt = latest
              ? latest.type === "APPROVE" || latest.type === "APPROVE_GATE"
                ? "approved"
                : "needs_edit"
              : String(art.status || "").toLowerCase();
            const isWinA = String(art.window_group || art.release_window || "").toLowerCase().includes("window a");
            const hasDraft = Boolean(art.has_draft || art.draft_api_slug);
            return `
              <div class="devblog-card">
                <div class="pill-row">
                  <span class="pill ${isWinA ? "pill-blue" : "pill-violet"}">${esc(art.window_group || art.release_window || "Devblog")}</span>
                  <span class="pill ${effSt === "approved" ? "pill-green" : effSt === "needs_edit" || effSt === "needs_changes" ? "pill-red" : hasDraft ? "pill-amber" : "pill-muted"}">${effSt === "approved" ? "Approved" : effSt === "needs_edit" || effSt === "needs_changes" ? "Changes Requested" : hasDraft ? "Draft Ready" : "Brief Only"}</span>
                  ${latest ? renderSyncStatusBadge(latest.sync_state) : ""}
                </div>
                <h3 class="card-title">#${esc(art.order || "")} ${esc(art.title)}</h3>
                <div class="small muted">${esc(art.game_scope || "Studio")} · ${esc((art.platforms || art.targets || []).join(", "))}</div>
                <div class="btn-row">
                  <button type="button" class="btn btn-amber" data-open-devblog="${esc(slug)}" data-devblog-id="${esc(canonicalDevblogId)}">
                    Read Full Article
                  </button>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function renderCommentCardHtml(c) {
    return `
      <article class="comment-card ${c.replied ? "" : "is-unreplied"}" data-comment-id="${esc(c.id)}">
        <div class="list-item-row">
          <div class="pill-row">
            <span class="pill pill-blue">${esc(c.platform || "Social")}</span>
            <strong>${esc(c.author || "Player")}</strong>
          </div>
          <div class="pill-row">
            ${c.replied ? `<span class="pill pill-green">Replied</span>` : `<span class="pill pill-amber">Unreplied</span>`}
            ${c.sync_state ? renderSyncStatusBadge(c.sync_state) : ""}
          </div>
        </div>
        ${c.post_title ? `<div class="small muted">On: ${esc(c.post_title)} · ${esc(c.timestamp || "")}</div>` : ""}
        <div style="font-size:15px;">${esc(c.text || "")}</div>
        ${
          c.suggested_reply
            ? `
            <div class="suggested-reply-box">
              <div class="small" style="font-weight:750;color:var(--amber-bright);">Tobin's Suggested Reply</div>
              <div class="small" id="reply-text-${esc(c.id)}">${esc(c.suggested_reply)}</div>
            </div>
          `
            : ""
        }
        <div class="btn-row-3">
          <button type="button" class="btn btn-sm" data-copy-reply="${esc(c.id)}" ${c.suggested_reply ? "" : "disabled"}>Copy Reply</button>
          ${
            c.thread_url
              ? `<a class="btn btn-sm" href="${esc(c.thread_url)}" target="_blank" rel="noopener noreferrer">Open Thread</a>`
              : `<button type="button" class="btn btn-sm" disabled>Open Thread</button>`
          }
          ${
            c.replied
              ? `<button type="button" class="btn btn-sm btn-green" disabled>Replied</button>`
              : `<button type="button" class="btn btn-sm btn-amber" data-mark-replied="${esc(c.id)}">Mark Replied</button>`
          }
        </div>
      </article>
    `;
  }

  /* ---- Tab 5: QA ---- */

  function groupQaItems(rawItems) {
    const areaDefs = [
      { id: "core", title: "1. Core QA Pass & Build Gates", match: (c) => c.includes("13-step") || c.includes("build gate") },
      { id: "steam", title: "2. Steam, Demo & Storefront", match: (c) => c.includes("steam") || c.includes("demo") },
      { id: "economy", title: "3. Economy, Upgrades & Saves", match: (c) => c.includes("upgrade") || c.includes("artifact") || c.includes("save") || c.includes("golden") },
      { id: "mechanics", title: "4. Camp, Mechanics, Input & Audio/Res", match: (c) => c.includes("camp") || c.includes("mechanic") || c.includes("input") || c.includes("resolution") },
      { id: "charters", title: "5. Exploratory Charters (2D / 3D / SC)", match: (c) => c.includes("charter") },
    ];

    const groups = areaDefs.map((d) => ({ ...d, items: [] }));

    for (const item of rawItems) {
      const cat = String(item.category || "").toLowerCase();
      const targetGroup = groups.find((g) => g.match(cat)) || groups[3];
      targetGroup.items.push(item);
    }

    const voteRank = (st) => (st === "needs_edit" || st === "rejected" ? 0 : st === "unreviewed" ? 1 : 2);

    for (const g of groups) {
      g.items = g.items
        .map((it) => {
          const latest = getLatestCommandFor(String(it.id), new Set(["QA_VOTE"]));
          const status = latest ? String(latest.payload?.vote || "valid") : String(it.status || "unreviewed");
          const note = latest && latest.payload?.note ? String(latest.payload.note) : String(it.note || "");
          return {
            ...it,
            status,
            note,
            sync_state: latest ? latest.sync_state : null,
          };
        })
        .sort((a, b) => voteRank(a.status) - voteRank(b.status));
    }
    return groups.filter((g) => g.items.length > 0);
  }

  function renderQa() {
    const panel = $("#tab-qa");
    if (!panel) return;
    const view = state.views.qa;
    if (!view) {
      panel.innerHTML = `<div class="card"><div class="muted">Loading QA &amp; Playtest Hub…</div></div>`;
      return;
    }

    const bt = view.builds_and_tests || {};
    const suites = view.suites || [
      { id: "g1", label: "T1 · 2D", value: `${bt.game1_2d_tests?.passed ?? 139}/${bt.game1_2d_tests?.total ?? 139}`, tone: "green", sub: bt.game1_2d_tests?.label || "EditMode" },
      { id: "g2", label: "T2 · 3D", value: `${bt.game2_3d_tests?.passed ?? 41}/${bt.game2_3d_tests?.total ?? 41}`, tone: "green", sub: bt.game2_3d_tests?.label || "EditMode" },
      { id: "g3", label: "T3 · SC", value: `${bt.game3_sc_tests?.passed ?? 116}/${bt.game3_sc_tests?.total ?? 116}`, tone: "green", sub: bt.game3_sc_tests?.label || "EditMode" },
      { id: "g4", label: "T4 · G4", value: `${bt.game4_g4_tests?.passed ?? 72}/${bt.game4_g4_tests?.total ?? 72}`, tone: "green", sub: bt.game4_g4_tests?.label || "EditMode + .exe" },
    ];
    const steamReqs = view.storefront_requirements || [];

    const rawPlaytests = view.playtests || {};
    const playtestEntries = ["tc-2d", "tc-3d", "tc-sc", "tc-g4"]
      .filter((gid) => rawPlaytests[gid])
      .map((gid) => {
        const base = rawPlaytests[gid];
        const eff = getEffectivePlaytest(gid, base);
        return { ...base, ...eff, game: gid };
      });

    const rawWorkItems = (view.prd_work_items && view.prd_work_items.items) || [];
    const workItems = rawWorkItems.map(getEffectiveWorkItem);
    const filteredWork = workItems.filter((w) => {
      if (state.qaWorkGame !== "all" && w.game !== state.qaWorkGame) return false;
      if (state.qaWorkPriority !== "all" && w.priority !== state.qaWorkPriority) return false;
      if (state.qaWorkOwner !== "all" && w.owner !== state.qaWorkOwner) return false;
      if (state.qaWorkStatus === "open") {
        if (w.status === "done") return false;
      } else if (state.qaWorkStatus !== "all" && w.status !== state.qaWorkStatus) {
        return false;
      }
      return true;
    });

    const rawAreas =
      Array.isArray(view.areas) && view.areas.length
        ? view.areas
        : Array.isArray(view.groups) && view.groups.length
        ? view.groups
        : null;
    const qaVoteRank = (st) => (st === "needs_edit" || st === "rejected" ? 0 : st === "unreviewed" ? 1 : 2);
    const groups = rawAreas
      ? rawAreas.map((a, idx) => ({
          id: a.id || `area-${idx}`,
          title: a.title || a.name || `Area ${idx + 1}`,
          items: (a.items || [])
            .map((it) => {
              const latest = getLatestCommandFor(String(it.id), new Set(["QA_VOTE"]));
              return {
                ...it,
                status: latest ? String(latest.payload?.vote || "valid") : String(it.status || "unreviewed"),
                note: latest && latest.payload?.note ? String(latest.payload.note) : String(it.note || ""),
                sync_state: latest ? latest.sync_state : null,
              };
            })
            .sort((x, y) => qaVoteRank(x.status) - qaVoteRank(y.status)),
        }))
      : groupQaItems(view.items || []);

    if (!state.qaInitialized && groups.length) {
      state.qaInitialized = true;
      for (const g of groups) {
        if (g.items.some((i) => i.status === "needs_edit" || i.status === "rejected")) {
          state.openQaAreas.add(g.id);
        }
      }
      if (state.openQaAreas.size === 0) state.openQaAreas.add(groups[0].id);
    }

    panel.innerHTML = `
      <div class="qa-strip-grid">
        ${suites
          .map(
            (s) => `
            <div class="qa-stat-tile">
              <div class="small muted">${esc(s.label)}</div>
              <div style="font-size:20px;font-weight:800;color:var(--${esc(s.tone || "green")});">${esc(s.value)}</div>
              <div class="small muted">${esc(s.sub || "")}</div>
            </div>
          `
          )
          .join("")}
      </div>

      ${playtestEntries.length ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Director Playtest &amp; Beta Tester Hub</h2>
              <div class="small muted">Cleared-for-playtest gate requires 0 open P0 blockers</div>
            </div>
            <span class="pill pill-blue">${playtestEntries.length} Games</span>
          </div>
          <div class="playtest-grid">
            ${playtestEntries.map((pt) => {
              const lb = pt.latest_build || {};
              const dp = pt.director_playtest || {};
              const btInfo = pt.beta_testers || {};
              const dpMeta = playtestLabel(dp.status);
              return `
                <article class="list-item" data-playtest-card="${esc(pt.game)}">
                  <div class="list-item-row">
                    <strong style="font-size:14px;">${esc(pt.title || pt.game)}</strong>
                    <div class="pill-row">
                      <span class="pill ${pt.cleared_for_playtest ? "pill-green" : "pill-red"}">${pt.cleared_for_playtest ? "Cleared" : `${pt.p0_open} P0 Open`}</span>
                      ${pt.sync_state ? renderSyncStatusBadge(pt.sync_state) : ""}
                    </div>
                  </div>
                  <div class="small muted">Build: <code class="mono">${esc(lb.version || "TBD")}</code> (${esc(lb.commit || "—")}) · ${lb.qa_isolated ? "QA Isolated" : "Unverified"}</div>
                  <div class="pill-row">
                    <span class="pill ${dpMeta.tone}">Director: ${esc(dpMeta.label)}</span>
                    <span class="pill pill-blue">Beta: ${esc(btInfo.count || 0)} (${esc(btInfo.status || "not_open")})</span>
                  </div>
                  ${dp.notes ? `<div class="small muted">${esc(dp.notes)}</div>` : ""}
                  <div class="btn-row">
                    <button type="button" class="btn btn-sm btn-amber" style="flex:1;" data-open-playtest="${esc(pt.game)}">Log Playtest / Beta</button>
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        </div>
      ` : ""}

      <div class="card" id="qa-work-tracker">
        <div class="card-header">
          <div>
            <h2 class="card-title">PRD Work-Item Tracker (${filteredWork.length} of ${workItems.length})</h2>
            <div class="small muted">Live registry driving Pulse's computed health %</div>
          </div>
          <span class="pill pill-amber mono">${workItems.filter((w) => w.status === "done").length}/${workItems.length} Done</span>
        </div>
        <div class="work-tracker-filters">
          <select id="qa-filter-game" aria-label="Filter by game">
            <option value="all" ${state.qaWorkGame === "all" ? "selected" : ""}>All Games</option>
            <option value="tc-2d" ${state.qaWorkGame === "tc-2d" ? "selected" : ""}>T1 · 2D</option>
            <option value="tc-3d" ${state.qaWorkGame === "tc-3d" ? "selected" : ""}>T2 · 3D</option>
            <option value="tc-sc" ${state.qaWorkGame === "tc-sc" ? "selected" : ""}>T3 · Supply Camp</option>
            <option value="tc-g4" ${state.qaWorkGame === "tc-g4" ? "selected" : ""}>T4 · All Grown Up</option>
          </select>
          <select id="qa-filter-priority" aria-label="Filter by priority">
            <option value="all" ${state.qaWorkPriority === "all" ? "selected" : ""}>All Priorities</option>
            <option value="P0" ${state.qaWorkPriority === "P0" ? "selected" : ""}>P0 (×3)</option>
            <option value="P1" ${state.qaWorkPriority === "P1" ? "selected" : ""}>P1 (×2)</option>
            <option value="P2" ${state.qaWorkPriority === "P2" ? "selected" : ""}>P2 (×1)</option>
          </select>
          <select id="qa-filter-owner" aria-label="Filter by owner">
            <option value="all" ${state.qaWorkOwner === "all" ? "selected" : ""}>All Owners</option>
            <option value="brandon" ${state.qaWorkOwner === "brandon" ? "selected" : ""}>Brandon (You)</option>
            <option value="studio_ai" ${state.qaWorkOwner === "studio_ai" ? "selected" : ""}>AI Studio</option>
            <option value="external" ${state.qaWorkOwner === "external" ? "selected" : ""}>External / Valve</option>
          </select>
          <select id="qa-filter-status" aria-label="Filter by status">
            <option value="open" ${state.qaWorkStatus === "open" ? "selected" : ""}>Open Only</option>
            <option value="all" ${state.qaWorkStatus === "all" ? "selected" : ""}>All Statuses</option>
            <option value="todo" ${state.qaWorkStatus === "todo" ? "selected" : ""}>Todo</option>
            <option value="in_progress" ${state.qaWorkStatus === "in_progress" ? "selected" : ""}>In Progress</option>
            <option value="blocked" ${state.qaWorkStatus === "blocked" ? "selected" : ""}>Blocked</option>
            <option value="done" ${state.qaWorkStatus === "done" ? "selected" : ""}>Done</option>
          </select>
        </div>
        <div class="list-stack">
          ${filteredWork.length ? filteredWork.map((w) => {
            const isDone = w.status === "done";
            const gCode = (GAME_ID_TO_KEY[w.game] || w.game).toUpperCase();
            const stCls = isDone ? "pill-green" : w.status === "blocked" ? "pill-red" : w.status === "in_progress" ? "pill-blue" : "pill-amber";
            return `
              <div class="work-item-row ${isDone ? "is-done" : ""}" data-work-item="${esc(w.id)}">
                <div class="list-item-row">
                  <div class="pill-row">
                    <span class="pill pill-muted mono">${esc(w.id)}</span>
                    <span class="pill pill-blue mono">${esc(gCode)}</span>
                    <span class="pill ${w.priority === "P0" ? "pill-red" : w.priority === "P1" ? "pill-amber" : "pill-muted"} mono">${esc(w.priority)}</span>
                    ${renderSpecialistBadgeHtml(w.specialist)}
                    <span class="pill pill-muted">${esc(w.pillar)}</span>
                  </div>
                  <div class="pill-row">
                    <span class="pill ${stCls}">${esc(w.status)}</span>
                    ${w.sync_state ? renderSyncStatusBadge(w.sync_state) : ""}
                  </div>
                </div>
                <strong style="font-size:14px;">${esc(w.title)}</strong>
                ${renderStageBreadcrumbsHtml(w)}
                <div class="list-item-row">
                  <span class="small muted">Owner: ${esc(w.owner)} · ${esc(w.prd_ref || "")}</span>
                  <div class="pill-row">
                    ${
                      isDone
                        ? `<button type="button" class="btn btn-sm" data-work-status-btn="${esc(w.id)}" data-next-status="todo">Reopen</button>`
                        : canMarkWorkItemDone(w)
                        ? `<button type="button" class="btn btn-sm btn-green" data-work-status-btn="${esc(w.id)}" data-next-status="done">Mark Done</button>`
                        : `<span class="small muted">${esc(formatWorkItemStageText(w))}</span>`
                    }
                    ${w.action_target ? ( /^https?:\/\//i.test(w.action_target) ? `<a class="btn btn-sm" href="${esc(w.action_target)}" target="_blank" rel="noopener noreferrer">${esc(w.action_label || "Open")} ↗</a>` : `<button type="button" class="btn btn-sm" data-action-target="${esc(w.action_target)}">${esc(w.action_label || "Open")}</button>` ) : ""}
                  </div>
                </div>
              </div>
            `;
          }).join("") : `<div class="small muted">No PRD work items match the current filters.</div>`}
        </div>
      </div>

      ${
        steamReqs.length
          ? `
          <div class="card">
            <h2 class="card-title">Steam &amp; Storefront Requirements</h2>
            <div class="list-stack">
              ${steamReqs.map((r) => `<div class="small muted">• ${esc(typeof r === "string" ? r : `${r.channel}: ${r.requirement} (${r.status})`)}</div>`).join("")}
            </div>
          </div>
        `
          : ""
      }

      <div class="section-head">
        <h2>QA Checklists (${groups.length} Areas)</h2>
        <span class="small muted">Flagged &amp; unreviewed first</span>
      </div>

      <div class="list-stack">
        ${groups
          .map((g) => {
            const isOpen = state.openQaAreas.has(g.id);
            const flaggedCnt = g.items.filter((i) => i.status === "needs_edit" || i.status === "rejected").length;
            const unrevCnt = g.items.filter((i) => i.status === "unreviewed").length;
            return `
              <div class="qa-group">
                <button type="button" class="qa-group-toggle" data-toggle-qa-area="${esc(g.id)}">
                  <span>${esc(g.title)}</span>
                  <span class="pill-row">
                    ${flaggedCnt ? `<span class="pill pill-red">${flaggedCnt} Flagged</span>` : ""}
                    ${unrevCnt ? `<span class="pill pill-amber">${unrevCnt} Open</span>` : `<span class="pill pill-green">Done</span>`}
                  </span>
                </button>
                ${
                  isOpen
                    ? `<div class="qa-group-body">
                        ${g.items
                          .map((it) => {
                            const isFlagged = it.status === "needs_edit" || it.status === "rejected";
                            const isValid = it.status === "valid";
                            const noteOpen = state.openQaNotes.has(it.id) || Boolean(getDraft("qa:" + it.id));
                            return `
                              <div class="qa-item ${isFlagged ? "is-flagged" : isValid ? "is-valid" : ""}">
                                <div class="list-item-row">
                                  <span class="pill pill-muted mono">${esc(it.id)}</span>
                                  <div class="pill-row">
                                    ${
                                      isValid
                                        ? `<span class="pill pill-green">Valid</span>`
                                        : isFlagged
                                        ? `<span class="pill pill-red">Needs Edit</span>`
                                        : `<span class="pill pill-amber">Unreviewed</span>`
                                    }
                                    ${renderSyncStatusBadge(it.sync_state)}
                                  </div>
                                </div>
                                <strong style="font-size:14px;">${esc(it.title)}</strong>
                                <div class="small muted">${esc(it.description || it.summary || "")}</div>
                                ${it.note ? `<div class="small" style="color:var(--amber-bright);">Note: ${esc(it.note)}</div>` : ""}
                                <div class="btn-row-3">
                                  <button type="button" class="btn btn-sm btn-green" data-qa-vote="${esc(it.id)}" data-vote="valid">Valid</button>
                                  <button type="button" class="btn btn-sm btn-red" data-qa-vote="${esc(it.id)}" data-vote="needs_edit">Needs Edit</button>
                                  <button type="button" class="btn btn-sm" data-toggle-qa-note="${esc(it.id)}">Note</button>
                                </div>
                                ${
                                  noteOpen
                                    ? `<textarea placeholder="QA vote note (auto-saved)…" data-draft-id="qa:${esc(it.id)}">${esc(getDraft("qa:" + it.id))}</textarea>`
                                    : ""
                                }
                              </div>
                            `;
                          })
                          .join("")}
                      </div>`
                    : ""
                }
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  /* ---- Full-Screen Pinch/Zoom Spatial Asset Inspector, Reader & Character Stage Inspector ---- */

  const lbTransform = {
    scale: 1,
    tx: 0,
    ty: 0,
    naturalW: 0,
    naturalH: 0,
    fitScale: 1,
    mode: "fit",
    pointers: new Map(),
    startDist: 0,
    startScale: 1,
    pinchImgPt: { x: 0, y: 0 },
    maxMove: 0,
    hadMultiTouch: false,
    lastTap: 0,
  };
  const castTransform = {
    scale: 1,
    tx: 0,
    ty: 0,
    pointers: new Map(),
    startDist: 0,
    startScale: 1,
    maxMove: 0,
    hadMultiTouch: false,
    lastTap: 0,
    onTap: null,
  };

  function applyZoomTransform(tr, imgEl, resetBtnEl) {
    if (imgEl) {
      imgEl.style.transform = `translate3d(${tr.tx}px, ${tr.ty}px, 0) scale(${tr.scale})`;
    }
    if (resetBtnEl) {
      resetBtnEl.textContent = `${tr.scale.toFixed(1).replace(/\.0$/, "")}x`;
    }
  }

  function resetZoomTransform(tr, imgEl, resetBtnEl) {
    tr.scale = 1;
    tr.tx = 0;
    tr.ty = 0;
    tr.pointers.clear();
    applyZoomTransform(tr, imgEl, resetBtnEl);
  }

  function clampLightboxScale(s) {
    const minS = Math.min(0.15, (lbTransform.fitScale || 0.25) * 0.5);
    return Math.min(5, Math.max(minS, s));
  }

  function updateLightboxToolbarUi() {
    const isVideo = state.modal?.kind === "lightbox" && state.modal.mediaType === "video";
    const zoomGrp = $("#lb-zoom-group");
    const stepGrp = $("#lb-zoom-step-group");
    const vidGrp = $("#lb-video-tools");
    const timeline = $("#lb-video-timeline");
    if (zoomGrp) zoomGrp.classList.toggle("hidden", isVideo);
    if (stepGrp) stepGrp.classList.toggle("hidden", isVideo);
    if (vidGrp) vidGrp.classList.toggle("hidden", !isVideo);
    if (timeline) timeline.classList.toggle("hidden", !isVideo);

    const pctEl = $("#lb-zoom-pct");
    if (pctEl) pctEl.textContent = `${Math.round(lbTransform.scale * 100)}%`;

    const isFit = lbTransform.mode === "fit";
    const fitBtn = $("#lb-zoom-fit");
    const b1x = $("#lb-zoom-1x");
    const b2x = $("#lb-zoom-2x");
    const b3x = $("#lb-zoom-3x");
    if (fitBtn) fitBtn.classList.toggle("is-active", isFit);
    if (b1x) b1x.classList.toggle("is-active", !isFit && Math.abs(lbTransform.scale - 1) < 0.02);
    if (b2x) b2x.classList.toggle("is-active", !isFit && Math.abs(lbTransform.scale - 2) < 0.02);
    if (b3x) b3x.classList.toggle("is-active", !isFit && Math.abs(lbTransform.scale - 3) < 0.02);

    const pinBtn = $("#lb-pin-mode-btn");
    const pinMode = Boolean(state.modal?.kind === "lightbox" && state.modal.pinMode);
    if (pinBtn) {
      pinBtn.classList.toggle("is-active", pinMode);
      pinBtn.setAttribute("aria-pressed", pinMode ? "true" : "false");
    }
    const canvas = $("#lightbox-canvas");
    if (canvas) canvas.classList.toggle("is-pin-mode", pinMode);
  }

  function formatTimecode(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "00:00.0";
    const mins = Math.floor(sec / 60);
    const rem = sec - mins * 60;
    const whole = Math.floor(rem);
    const tenths = Math.floor((rem - whole) * 10 + 1e-6);
    return `${String(mins).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${tenths}`;
  }

  function syncVideoLightboxUi() {
    if (!state.modal || state.modal.kind !== "lightbox" || state.modal.mediaType !== "video") return;
    const vid = $("#lightbox-video");
    if (!vid) return;
    const cur = Number.isFinite(vid.currentTime) ? vid.currentTime : 0;
    const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;

    const tcEl = $("#lb-vid-timecode");
    if (tcEl) tcEl.textContent = `${formatTimecode(cur)} / ${formatTimecode(dur)}`;

    const playBtn = $("#lb-vid-play");
    if (playBtn) {
      playBtn.textContent = vid.paused ? "▶ Play" : "❚❚ Pause";
      playBtn.classList.toggle("is-active", !vid.paused);
    }

    const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
    const fillEl = $("#lb-timeline-fill");
    const headEl = $("#lb-timeline-playhead");
    if (fillEl) fillEl.style.width = `${pct.toFixed(3)}%`;
    if (headEl) headEl.style.left = `${pct.toFixed(3)}%`;

    const layer = $("#lightbox-pins-layer");
    if (layer) {
      for (const pinEl of layer.querySelectorAll(".spatial-pin[data-pin-tsec]")) {
        const pt = Number(pinEl.dataset.pinTsec);
        const inWindow = !Number.isFinite(pt) || Math.abs(cur - pt) <= 1.2;
        pinEl.classList.toggle("is-time-hidden", !inWindow);
      }
    }
  }

  function renderVideoTimelineTicks() {
    const ticksEl = $("#lb-timeline-ticks");
    const vid = $("#lightbox-video");
    if (!ticksEl || !state.modal || state.modal.kind !== "lightbox" || state.modal.mediaType !== "video") return;
    const dur = vid && Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 0;
    const pins = getActiveLightboxPins();
    const selId = state.modal.selectedPinId;
    if (!dur) {
      ticksEl.innerHTML = "";
      return;
    }
    ticksEl.innerHTML = pins
      .map((pin, idx) => {
        if (pin.t_sec === undefined || pin.t_sec === null) return "";
        const pct = Math.max(0, Math.min(100, (Number(pin.t_sec) / dur) * 100));
        return `<button type="button" class="lb-timeline-tick ${selId === pin.id ? "is-selected" : ""}" data-seek-pin="${esc(pin.id)}" style="left:${pct.toFixed(3)}%;" title="Pin #${idx + 1} @ ${formatTimecode(pin.t_sec)}: ${esc(pin.note)}" aria-label="Seek to Pin ${idx + 1}"></button>`;
      })
      .join("");
  }

  function seekLightboxVideoAndPulsePin(pin) {
    if (!pin || state.modal?.kind !== "lightbox" || state.modal.mediaType !== "video") return;
    const vid = $("#lightbox-video");
    if (vid && pin.t_sec !== undefined && pin.t_sec !== null && Number.isFinite(Number(pin.t_sec))) {
      try {
        vid.pause();
        vid.currentTime = Math.max(0, Math.min(vid.duration || Infinity, Number(pin.t_sec)));
      } catch {
        // ignore seek before metadata
      }
    }
    state.modal.selectedPinId = pin.id;
    state.modal.pulsingPinId = pin.id;
    renderLightboxPins();
    renderVideoTimelineTicks();
    syncVideoLightboxUi();
    setTimeout(() => {
      if (state.modal?.kind === "lightbox" && state.modal.pulsingPinId === pin.id) {
        state.modal.pulsingPinId = null;
        const el = document.querySelector(`#lightbox-pins-layer [data-select-pin="${CSS.escape(pin.id)}"]`);
        if (el) el.classList.remove("is-pulsing");
      }
    }, 1400);
  }

  function applyLightboxTransform() {
    const canvas = $("#lightbox-canvas");
    if (canvas) {
      canvas.style.transform = `translate3d(${lbTransform.tx}px, ${lbTransform.ty}px, 0) scale(${lbTransform.scale})`;
      canvas.style.setProperty("--lb-inv-scale", String(1 / (lbTransform.scale || 1)));
    }
    updateLightboxToolbarUi();
  }

  function centerLightboxAtScale(nextScale, mode = "custom") {
    const stage = $("#lightbox-stage");
    const fullW = stage?.clientWidth || window.innerWidth;
    const sw = state.modal?.compareOpen ? fullW * 0.5 : fullW;
    const sh = stage?.clientHeight || Math.max(240, window.innerHeight - 200);
    const nw = lbTransform.naturalW || sw;
    const nh = lbTransform.naturalH || sh;
    lbTransform.scale = clampLightboxScale(nextScale);
    lbTransform.mode = mode;
    lbTransform.tx = (sw - nw * lbTransform.scale) / 2;
    lbTransform.ty = (sh - nh * lbTransform.scale) / 2;
    applyLightboxTransform();
  }

  function fitLightboxToStage() {
    const stage = $("#lightbox-stage");
    const fullW = stage?.clientWidth || window.innerWidth;
    const sw = state.modal?.compareOpen ? fullW * 0.5 : fullW;
    const sh = stage?.clientHeight || Math.max(240, window.innerHeight - 200);
    const nw = lbTransform.naturalW || sw;
    const nh = lbTransform.naturalH || sh;
    const pad = 16;
    const fit = Math.min(Math.max(64, sw - pad) / nw, Math.max(64, sh - pad) / nh);
    lbTransform.fitScale = Math.max(0.1, Math.min(2, fit));
    centerLightboxAtScale(lbTransform.fitScale, "fit");
  }

  function zoomLightboxAtPoint(nextScale, cx, cy) {
    const clamped = clampLightboxScale(nextScale);
    const oldScale = lbTransform.scale || 1;
    const ix = (cx - lbTransform.tx) / oldScale;
    const iy = (cy - lbTransform.ty) / oldScale;
    lbTransform.scale = clamped;
    lbTransform.mode = "custom";
    lbTransform.tx = cx - ix * clamped;
    lbTransform.ty = cy - iy * clamped;
    applyLightboxTransform();
  }

  function zoomLightboxByFactor(factor) {
    const stage = $("#lightbox-stage");
    const sw = stage?.clientWidth || window.innerWidth;
    const sh = stage?.clientHeight || 400;
    zoomLightboxAtPoint(lbTransform.scale * factor, sw / 2, sh / 2);
  }

  function focusLightboxOnPin(pin) {
    if (!pin || !lbTransform.naturalW || !lbTransform.naturalH) return;
    const stage = $("#lightbox-stage");
    const sw = stage?.clientWidth || window.innerWidth;
    const sh = stage?.clientHeight || 400;
    const targetScale = lbTransform.scale < 1 ? 1 : lbTransform.scale;
    lbTransform.scale = clampLightboxScale(targetScale);
    lbTransform.mode = Math.abs(lbTransform.scale - 1) < 0.02 ? "1x" : "custom";
    lbTransform.tx = sw / 2 - pin.x * lbTransform.naturalW * lbTransform.scale;
    lbTransform.ty = sh / 2 - pin.y * lbTransform.naturalH * lbTransform.scale;
    applyLightboxTransform();
  }

  function resetLightboxTransform() {
    lbTransform.pointers.clear();
    fitLightboxToStage();
  }

  function resetCastZoomTransform() {
    resetZoomTransform(castTransform, $("#cast-zoom-img"), $("#cast-zoom-reset"));
  }

  function bindPinchZoomGestures(stageEl, getImgEl, getResetBtnEl, tr) {
    if (!stageEl || stageEl.dataset.zoomBound === "1") return;
    stageEl.dataset.zoomBound = "1";
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    stageEl.addEventListener("pointerdown", (e) => {
      try { stageEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      tr.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
      if (tr.pointers.size === 1) {
        tr.maxMove = 0;
        tr.hadMultiTouch = false;
      } else if (tr.pointers.size === 2) {
        tr.hadMultiTouch = true;
        const pts = Array.from(tr.pointers.values());
        tr.startDist = dist(pts[0], pts[1]) || 1;
        tr.startScale = tr.scale;
      }
    });

    stageEl.addEventListener("pointermove", (e) => {
      if (!tr.pointers.has(e.pointerId)) return;
      const prev = tr.pointers.get(e.pointerId);
      const next = { x: e.clientX, y: e.clientY, startX: prev.startX, startY: prev.startY };
      tr.pointers.set(e.pointerId, next);
      tr.maxMove = Math.max(tr.maxMove || 0, Math.hypot(next.x - prev.startX, next.y - prev.startY));

      if (tr.pointers.size === 1 && tr.scale > 1) {
        tr.tx += next.x - prev.x;
        tr.ty += next.y - prev.y;
        applyZoomTransform(tr, getImgEl(), getResetBtnEl());
      } else if (tr.pointers.size === 2) {
        const pts = Array.from(tr.pointers.values());
        const d = dist(pts[0], pts[1]);
        const ratio = d / (tr.startDist || 1);
        tr.scale = Math.min(5, Math.max(1, tr.startScale * ratio));
        if (tr.scale === 1) {
          tr.tx = 0;
          tr.ty = 0;
        }
        applyZoomTransform(tr, getImgEl(), getResetBtnEl());
      }
    });

    const endPtr = (e) => {
      const wasSingle = tr.pointers.size === 1 && !tr.hadMultiTouch;
      tr.pointers.delete(e.pointerId);
      if (e.type === "pointerup" && wasSingle && (tr.maxMove || 0) < 6) {
        if (typeof tr.onTap === "function" && tr.scale <= 1.05 && e.target.closest("#cast-zoom-img")) {
          tr.onTap();
          return;
        }
        const now = Date.now();
        if (now - tr.lastTap < 280) {
          if (tr.scale > 1.2) resetZoomTransform(tr, getImgEl(), getResetBtnEl());
          else {
            tr.scale = 2.2;
            applyZoomTransform(tr, getImgEl(), getResetBtnEl());
          }
        }
        tr.lastTap = now;
      }
    };
    stageEl.addEventListener("pointerup", endPtr);
    stageEl.addEventListener("pointercancel", endPtr);

    stageEl.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 0.87;
        tr.scale = Math.min(5, Math.max(1, tr.scale * factor));
        if (tr.scale === 1) {
          tr.tx = 0;
          tr.ty = 0;
        }
        applyZoomTransform(tr, getImgEl(), getResetBtnEl());
      },
      { passive: false }
    );
  }

  function bindLightboxGestures(stageEl) {
    if (!stageEl || stageEl.dataset.lbBound === "1") return;
    stageEl.dataset.lbBound = "1";
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    stageEl.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".spatial-pin, .pin-popover")) return;
      try { stageEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      lbTransform.pointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
      });
      if (lbTransform.pointers.size === 1) {
        lbTransform.maxMove = 0;
        lbTransform.hadMultiTouch = false;
      } else if (lbTransform.pointers.size === 2) {
        lbTransform.hadMultiTouch = true;
        const pts = Array.from(lbTransform.pointers.values());
        lbTransform.startDist = dist(pts[0], pts[1]) || 1;
        lbTransform.startScale = lbTransform.scale || 1;
        const rect = stageEl.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
        lbTransform.pinchImgPt = {
          x: (midX - lbTransform.tx) / lbTransform.scale,
          y: (midY - lbTransform.ty) / lbTransform.scale,
        };
      }
    });

    stageEl.addEventListener("pointermove", (e) => {
      if (!lbTransform.pointers.has(e.pointerId)) return;
      const prev = lbTransform.pointers.get(e.pointerId);
      const next = { x: e.clientX, y: e.clientY, startX: prev.startX, startY: prev.startY };
      lbTransform.pointers.set(e.pointerId, next);
      const moveFromStart = Math.hypot(next.x - prev.startX, next.y - prev.startY);
      lbTransform.maxMove = Math.max(lbTransform.maxMove, moveFromStart);

      if (lbTransform.pointers.size === 1 && !lbTransform.hadMultiTouch) {
        if (lbTransform.maxMove >= 6) {
          const canvas = $("#lightbox-canvas");
          if (canvas) canvas.classList.add("is-panning");
          lbTransform.tx += next.x - prev.x;
          lbTransform.ty += next.y - prev.y;
          applyLightboxTransform();
        }
      } else if (lbTransform.pointers.size === 2) {
        const pts = Array.from(lbTransform.pointers.values());
        const d = dist(pts[0], pts[1]);
        const ratio = d / (lbTransform.startDist || 1);
        const newScale = clampLightboxScale(lbTransform.startScale * ratio);
        const rect = stageEl.getBoundingClientRect();
        const curMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const curMidY = (pts[0].y + pts[1].y) / 2 - rect.top;
        lbTransform.scale = newScale;
        lbTransform.mode = "custom";
        lbTransform.tx = curMidX - lbTransform.pinchImgPt.x * newScale;
        lbTransform.ty = curMidY - lbTransform.pinchImgPt.y * newScale;
        applyLightboxTransform();
      }
    });

    const endPtr = (e) => {
      const canvas = $("#lightbox-canvas");
      if (canvas) canvas.classList.remove("is-panning");
      const wasSingle = lbTransform.pointers.size === 1 && !lbTransform.hadMultiTouch;
      lbTransform.pointers.delete(e.pointerId);

      if (e.type !== "pointerup" || !wasSingle || lbTransform.maxMove >= 6) return;
      if (e.target.closest(".spatial-pin, .pin-popover")) return;
      if (!state.modal || state.modal.kind !== "lightbox") return;

      if (state.modal.pinMode) {
        const cRect = canvas ? canvas.getBoundingClientRect() : null;
        if (!cRect || cRect.width <= 0 || cRect.height <= 0) return;
        if (
          e.clientX < cRect.left ||
          e.clientX > cRect.right ||
          e.clientY < cRect.top ||
          e.clientY > cRect.bottom
        ) {
          return;
        }
        const x = Number(Math.min(1, Math.max(0, (e.clientX - cRect.left) / cRect.width)).toFixed(4));
        const y = Number(Math.min(1, Math.max(0, (e.clientY - cRect.top) / cRect.height)).toFixed(4));
        let tSec;
        if (state.modal.mediaType === "video") {
          const vid = $("#lightbox-video");
          if (vid) {
            try { vid.pause(); } catch { /* ignore */ }
            tSec = Number((vid.currentTime || 0).toFixed(2));
            syncVideoLightboxUi();
          }
        }
        state.modal.draftPin = {
          x,
          y,
          ...(tSec !== undefined ? { t_sec: tSec } : {}),
          note: state.modal.draftPin?.note || "",
        };
        state.modal.selectedPinId = null;
        renderLightboxPins();
        renderPinPopover();
        const noteInput = $("#lb-pin-note-input");
        if (noteInput) noteInput.focus();
      } else {
        const now = Date.now();
        if (now - lbTransform.lastTap < 280) {
          if (lbTransform.mode === "fit") {
            const rect = stageEl.getBoundingClientRect();
            zoomLightboxAtPoint(Math.max(1, lbTransform.fitScale * 2), e.clientX - rect.left, e.clientY - rect.top);
          } else {
            fitLightboxToStage();
          }
        }
        lbTransform.lastTap = now;
      }
    };
    stageEl.addEventListener("pointerup", endPtr);
    stageEl.addEventListener("pointercancel", endPtr);

    stageEl.addEventListener(
      "wheel",
      (e) => {
        if (e.target.closest(".pin-popover")) return;
        e.preventDefault();
        const rect = stageEl.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        zoomLightboxAtPoint(lbTransform.scale * factor, e.clientX - rect.left, e.clientY - rect.top);
      },
      { passive: false }
    );
  }

  function stageStatusTone(status, fallbackTone = "muted") {
    const st = String(status || "").toLowerCase();
    if (st === "locked" || st === "approved" || st === "locked_canon") return "green";
    if (st === "review" || st === "in_progress" || st === "needs_review" || st === "provisional_approved" || st === "needs_changes" || st === "needs_edit" || st === "amber") return "amber";
    if (st === "queued" || st === "muted") return "muted";
    return fallbackTone;
  }

  function stageStatusLabel(status) {
    const st = String(status || "").toLowerCase();
    if (st === "locked" || st === "approved" || st === "locked_canon") return "Locked";
    if (st === "needs_changes" || st === "needs_edit") return "Changes Requested";
    if (st === "review" || st === "in_progress" || st === "needs_review" || st === "provisional_approved") return "Review / In Progress";
    return "Queued";
  }

  function getCastStages(ch) {
    if (ch && ch.stages && ch.stages.s1 && ch.stages.s2 && ch.stages.s3) {
      return ch.stages;
    }
    const s1Status = ch?.stage1_tone === "green" ? "locked" : ch?.stage1_tone === "amber" ? "review" : "queued";
    const s2Status = ch?.stage2_tone === "green" ? "locked" : ch?.stage2_tone === "amber" ? "review" : "queued";
    const s3Status = ch?.stage3_tone === "green" ? "locked" : ch?.stage3_tone === "amber" ? "review" : "queued";
    return {
      s1: {
        status: s1Status,
        title: "Stage 1 · A-Pose Concept",
        image_url: ch?.thumb_url || "",
        thumb_url: ch?.thumb_url || "",
        note: ch?.pipeline_note || ch?.stage1_status || ch?.stage1 || "",
      },
      s2: {
        status: s2Status,
        title: "Stage 2 · 3D Model Base",
        image_url: ch?.thumb_url || "",
        thumb_url: ch?.thumb_url || "",
        glb_name: "",
        tris: null,
        height_m: null,
        audit: ch?.stage2_status || ch?.stage2 || "Pending",
      },
      s3: {
        status: s3Status,
        title: "Stage 3 · Rig & Locomotion",
        rig_bones: null,
        note: ch?.stage3_status || ch?.stage3 || "Stage 3 rigging & locomotion clips queued after lineup lock",
        animations: [],
      },
    };
  }

  function resolveStageState(charId, stageKey, rawStatus) {
    const targetId = `cast:${charId}:${stageKey}`;
    const cmd = getLatestCommandFor(targetId, new Set(["APPROVE", "REQUEST_CHANGES", "COMMENT"]));
    let status = String(rawStatus || "queued").toLowerCase();
    let note = "";
    if (cmd) {
      if (cmd.type === "APPROVE") status = "locked";
      else if (cmd.type === "REQUEST_CHANGES" || cmd.type === "COMMENT") {
        status = "needs_changes";
        note = String(cmd.payload?.note || "");
      }
    }
    return {
      targetId,
      status,
      tone: stageStatusTone(status),
      label: stageStatusLabel(status),
      cmd,
      note,
    };
  }

  function findWorldCast(charId) {
    const cast = (state.views.world && (state.views.world.cast || state.views.world.characters)) || [];
    return cast.find((c) => String(c.id) === String(charId) || String(c.target_id) === String(charId)) || null;
  }

  function pauseCastVideos() {
    const modal = $("#cast-modal");
    if (!modal) return;
    for (const v of modal.querySelectorAll("video")) {
      try {
        v.pause();
      } catch {
        // Ignore pause errors
      }
    }
  }

  function openCastModal(charId, stageKey = "s1") {
    const ch = findWorldCast(charId);
    if (!ch) return;
    const validStage = ["s1", "s2", "s3"].includes(stageKey) ? stageKey : "s1";
    pauseCastVideos();
    state.modal = {
      kind: "cast",
      charId: ch.id,
      stage: validStage,
      feedbackOpen: false,
      openAnimFeedbackId: null,
    };
    renderCastModal();
    $("#cast-modal").classList.remove("hidden");
  }

  function renderCastModal() {
    if (!state.modal || state.modal.kind !== "cast") return;
    const ch = findWorldCast(state.modal.charId);
    if (!ch) {
      closeModal();
      return;
    }

    const stages = getCastStages(ch);
    const stageKey = state.modal.stage;
    const s1State = resolveStageState(ch.id, "s1", stages.s1.status);
    const s2State = resolveStageState(ch.id, "s2", stages.s2.status);
    const s3State = resolveStageState(ch.id, "s3", stages.s3.status);
    const anims = Array.isArray(stages.s3.animations) ? stages.s3.animations : [];

    $("#cast-modal-title").textContent = ch.name || ch.id;
    $("#cast-modal-meta").innerHTML = `
      ${ch.height || ch.target_height ? `<span class="pill pill-muted">${esc(ch.height || ch.target_height)}</span>` : ""}
      ${ch.role ? `<span>${esc(ch.role)}</span>` : ""}
      ${Array.isArray(ch.games) && ch.games.length ? `<span>· ${esc(ch.games.join(", "))}</span>` : ""}
    `;

    const zoomResetBtn = $("#cast-zoom-reset");
    if (zoomResetBtn) {
      const hasZoomImage =
        (stageKey === "s1" && Boolean(stages.s1.image_url || stages.s1.thumb_url)) ||
        (stageKey === "s2" && Boolean(stages.s2.image_url || stages.s2.thumb_url));
      zoomResetBtn.classList.toggle("hidden", !hasZoomImage);
    }

    $("#cast-stage-switcher").innerHTML = `
      <button type="button" class="stage-seg-btn ${stageKey === "s1" ? "active" : ""}" data-cast-stage="s1" role="tab" aria-selected="${stageKey === "s1"}">
        <span class="stage-dot stage-dot-${esc(s1State.tone)}"></span>
        <span>S1 Concept</span>
      </button>
      <button type="button" class="stage-seg-btn ${stageKey === "s2" ? "active" : ""}" data-cast-stage="s2" role="tab" aria-selected="${stageKey === "s2"}">
        <span class="stage-dot stage-dot-${esc(s2State.tone)}"></span>
        <span>S2 3D Model</span>
      </button>
      <button type="button" class="stage-seg-btn ${stageKey === "s3" ? "active" : ""}" data-cast-stage="s3" role="tab" aria-selected="${stageKey === "s3"}">
        <span class="stage-dot stage-dot-${esc(s3State.tone)}"></span>
        <span>S3 Motion (${anims.length})</span>
      </button>
    `;

    const bodyEl = $("#cast-modal-body");
    if (stageKey === "s1" || stageKey === "s2") {
      const stageData = stages[stageKey];
      const stState = stageKey === "s1" ? s1State : s2State;
      const imgUrl = stageData.image_url || stageData.thumb_url || "";
      const pillTone = stState.tone === "green" ? "pill-green" : stState.tone === "amber" ? "pill-amber" : "pill-muted";

      const stagePins = getPinsForAsset({
        targetId: stState.targetId,
        pinTargetId: stageData.asset_id || stState.targetId,
        altTargetIds: [stageData.asset_id],
        basePins: stageData.pins,
      });

      const infoContent =
        stageKey === "s1"
          ? `
            <div class="list-item-row">
              <div class="pill-row">
                <span class="pill ${pillTone}">${esc(stState.label)}</span>
                <span class="small muted">${esc(stageData.title || "Stage 1 · A-Pose Concept")}</span>
                ${stagePins.length ? `<span class="pill pill-amber">📌 ${stagePins.length}</span>` : ""}
                ${stState.cmd ? renderSyncStatusBadge(stState.cmd.sync_state) : ""}
              </div>
              ${imgUrl ? `<button type="button" class="btn btn-sm btn-amber" data-inspect-cast-stage="${esc(stageKey)}">Inspect &amp; Pin</button>` : ""}
            </div>
            ${stageData.note ? `<div class="small muted">${esc(stageData.note)}</div>` : ""}
            ${stState.note ? `<div class="small" style="color:var(--amber-bright);">Your Note: ${esc(stState.note)}</div>` : ""}
          `
          : `
            <div class="list-item-row">
              <div class="pill-row">
                <span class="pill ${pillTone}">${esc(stState.label)}</span>
                <span class="small muted">${esc(stageData.title || "Stage 2 · 3D Model Base")}</span>
                ${stagePins.length ? `<span class="pill pill-amber">📌 ${stagePins.length}</span>` : ""}
                ${stState.cmd ? renderSyncStatusBadge(stState.cmd.sync_state) : ""}
              </div>
              ${imgUrl ? `<button type="button" class="btn btn-sm btn-amber" data-inspect-cast-stage="${esc(stageKey)}">Inspect &amp; Pin</button>` : ""}
            </div>
            <div class="spec-strip">
              <div class="spec-cell">
                <span class="spec-label">Model</span>
                <span class="spec-val mono">${esc(stageData.glb_name || "Pending")}</span>
              </div>
              <div class="spec-cell">
                <span class="spec-label">Tris</span>
                <span class="spec-val mono">${stageData.tris != null ? esc(Number(stageData.tris).toLocaleString()) : "—"}</span>
              </div>
              <div class="spec-cell">
                <span class="spec-label">Height</span>
                <span class="spec-val mono">${stageData.height_m != null ? esc(`${stageData.height_m} m`) : esc(ch.height || ch.target_height || "—")}</span>
              </div>
              <div class="spec-cell">
                <span class="spec-label">Mesh Audit</span>
                <span class="spec-val">${esc(stageData.audit || "Pending")}</span>
              </div>
            </div>
            ${stState.note ? `<div class="small" style="color:var(--amber-bright);">Your Note: ${esc(stState.note)}</div>` : ""}
          `;

      bodyEl.innerHTML = `
        <div class="lightbox-stage" id="cast-zoom-stage">
          ${
            imgUrl
              ? `<img id="cast-zoom-img" class="lightbox-img" src="${esc(imgUrl)}" alt="${esc(ch.name)} ${esc(stageKey.toUpperCase())}" draggable="false" style="cursor:zoom-in;" />`
              : `<div class="review-thumb-fallback">
                   <span class="pill pill-amber">${esc(stageKey.toUpperCase())}</span>
                   <strong>No turnaround image emitted yet</strong>
                   <span class="small muted">${esc(stageData.audit || stageData.note || "Asset inspection pending")}</span>
                 </div>`
          }
        </div>
        <div class="cast-stage-info-bar">${infoContent}</div>
      `;

      resetCastZoomTransform();
      if (imgUrl) {
        castTransform.onTap = () => openCastStageInLightbox(ch, stageKey);
        bindPinchZoomGestures(
          $("#cast-zoom-stage"),
          () => $("#cast-zoom-img"),
          () => $("#cast-zoom-reset"),
          castTransform
        );
      } else {
        castTransform.onTap = null;
      }
    } else {
      const rigBonesLabel = stages.s3.rig_bones != null ? `${stages.s3.rig_bones} bones` : "Rig pending";
      const pillTone = s3State.tone === "green" ? "pill-green" : s3State.tone === "amber" ? "pill-amber" : "pill-muted";
      const priorityTargetTitle = `Prioritize Stage 3 Rigging: ${ch.name}`;
      const latestPin = getLatestCommandByType("PIN_PRIORITY");
      const isPinnedForChar = latestPin && String(latestPin.payload?.title || "") === priorityTargetTitle;

      bodyEl.innerHTML = `
        <div class="cast-s3-scroll">
          <div class="list-item">
            <div class="list-item-row">
              <div class="pill-row">
                <span class="pill ${pillTone}">${esc(s3State.label)}</span>
                <span class="pill pill-blue mono">${esc(rigBonesLabel)}</span>
              </div>
              <span class="small muted">${anims.length} clip${anims.length === 1 ? "" : "s"}</span>
            </div>
            <div class="small muted">${esc(stages.s3.note || "Stage 3 Motion Mini-Gallery")}</div>
          </div>
          ${
            anims.length
              ? anims
                  .map((anim) => {
                    const clipTargetId = `cast:${ch.id}:s3:${anim.id}`;
                    const clipCmd = getLatestCommandFor(clipTargetId, new Set(["APPROVE", "REQUEST_CHANGES", "COMMENT"]));
                    const clipStatus = clipCmd
                      ? clipCmd.type === "APPROVE"
                        ? "locked"
                        : "needs_changes"
                      : String(anim.status || "review").toLowerCase();
                    const clipTone = stageStatusTone(clipStatus);
                    const clipBadgeCls = clipTone === "green" ? "pill-green" : clipTone === "amber" ? "pill-amber" : "pill-muted";
                    const clipNote = clipCmd && clipCmd.payload?.note ? String(clipCmd.payload.note) : "";
                    const fbOpen = state.modal.openAnimFeedbackId === anim.id;
                    const draftVal = getDraft(clipTargetId);
                    const durText = anim.duration_s != null ? `${anim.duration_s}s` : "Unity FBX Clip";
                    const clipPins = getPinsForAsset({
                      targetId: clipTargetId,
                      pinTargetId: clipTargetId,
                      altTargetIds: [clipTargetId, anim.id],
                      basePins: anim.pins || [],
                    });
                    return `
                      <article class="anim-card">
                        ${
                          anim.video_url
                            ? `<video class="anim-video" controls playsinline loop preload="metadata" ${
                                anim.poster_url ? `poster="${esc(anim.poster_url)}"` : ""
                              } src="${esc(anim.video_url)}"></video>`
                            : `<div class="review-thumb-fallback" style="min-height:110px;">
                                 <span class="pill pill-blue">Plumbed FBX Clip</span>
                                 <strong style="color:var(--text);font-size:14px;">${esc(anim.name)}</strong>
                               </div>`
                        }
                        <div class="anim-card-body">
                          <div class="list-item-row">
                            <strong style="font-size:15px;">${esc(anim.name)}</strong>
                            <div class="pill-row">
                              <span class="pill ${clipBadgeCls}">${esc(stageStatusLabel(clipStatus))}</span>
                              ${clipPins.length ? `<span class="pill pill-amber">📌 ${clipPins.length}</span>` : ""}
                              ${clipCmd ? renderSyncStatusBadge(clipCmd.sync_state) : ""}
                            </div>
                          </div>
                          <div class="pill-row">
                            <span class="pill pill-muted mono">${esc(durText)}</span>
                            <span class="pill pill-muted mono">${esc(rigBonesLabel)}</span>
                          </div>
                          ${anim.notes ? `<div class="small muted">${esc(anim.notes)}</div>` : ""}
                          ${clipNote ? `<div class="small" style="color:var(--amber-bright);">Your Note: ${esc(clipNote)}</div>` : ""}
                          <div class="btn-row">
                            ${anim.video_url ? `<button type="button" class="btn btn-sm btn-amber" data-inspect-cast-anim="${esc(anim.id)}">📌 Inspect &amp; Pin</button>` : ""}
                            <button type="button" class="btn btn-sm btn-green" style="flex:1;" data-cast-anim-approve="${esc(anim.id)}">Approve</button>
                            <button type="button" class="btn btn-sm ${fbOpen ? "btn-amber" : "btn-red"}" style="flex:1;" data-cast-anim-flag="${esc(anim.id)}">Request Changes</button>
                          </div>
                          ${
                            fbOpen
                              ? `<div class="feedback-drawer">
                                   <textarea placeholder="Describe motion/audio adjustment (auto-saved)…" data-draft-id="${esc(clipTargetId)}">${esc(draftVal)}</textarea>
                                   <button type="button" class="btn btn-sm btn-red" data-cast-anim-send="${esc(anim.id)}">Send Back Changes</button>
                                 </div>`
                              : ""
                          }
                        </div>
                      </article>
                    `;
                  })
                  .join("")
              : `
                <div class="cast-s3-empty">
                  <span class="pill pill-muted">Stage 3 Queued</span>
                  <strong style="font-size:16px;">No Stage 3 animations plumbed yet</strong>
                  <div class="small muted">${esc(stages.s3.note || "Stage 3 rigging & locomotion clips queued after lineup lock")}</div>
                  ${
                    isPinnedForChar
                      ? `<div class="pill-row">${renderSyncStatusBadge(latestPin.sync_state)}<span class="pill pill-amber">Prioritized on Studio Pulse</span></div>`
                      : ""
                  }
                  <button type="button" class="btn btn-amber" id="cast-prioritize-s3-btn">Prioritize Stage 3 Rigging</button>
                </div>
              `
          }
        </div>
      `;
    }

    renderCastModalFooter();
  }

  function renderCastModalFooter() {
    if (!state.modal || state.modal.kind !== "cast") return;
    const footer = $("#cast-modal-footer");
    if (!footer) return;
    const ch = findWorldCast(state.modal.charId);
    if (!ch) return;
    const stageKey = state.modal.stage;

    if (stageKey === "s3") {
      footer.innerHTML = `
        <div class="btn-row">
          <button type="button" class="btn" style="flex:1;" id="cast-modal-footer-close">Close</button>
        </div>
      `;
      return;
    }

    const targetId = `cast:${ch.id}:${stageKey}`;
    const rawLatest = getLatestCommandFor(targetId, new Set(["APPROVE", "REQUEST_CHANGES", "COMMENT"]));
    const latest = rawLatest && !isCommandSupersededByItem(rawLatest, state.modal) ? rawLatest : null;
    const draft = getDraft(targetId);
    const fbOpen = state.modal.feedbackOpen;
    const stagePins = getPinsForAsset({
      targetId,
      pinTargetId: targetId,
      altTargetIds: [targetId],
      basePins: [],
    });

    footer.innerHTML = `
      ${
        fbOpen
          ? `<div class="feedback-drawer">
               <textarea id="cast-feedback-input" placeholder="${
                 stagePins.length
                   ? `Optional note — your ${stagePins.length} pin${stagePins.length === 1 ? "" : "s"} will be sent automatically…`
                   : `Describe ${esc(stageKey.toUpperCase())} adjustment (auto-saved)…`
               }" data-draft-id="${esc(targetId)}">${esc(draft)}</textarea>
               <button type="button" class="btn btn-red" id="cast-send-back-btn">${stagePins.length ? `Send Back (📌 ${stagePins.length})` : "Send Back Changes"}</button>
             </div>`
          : ""
      }
      <div class="btn-row-3">
        <button type="button" class="btn" id="cast-modal-footer-close">Close</button>
        <button type="button" class="btn btn-green" id="cast-approve-btn">Approve</button>
        <button type="button" class="btn ${fbOpen ? "btn-amber" : "btn-red"}" id="cast-flag-btn">
          ${latest ? "Update Note" : "Request Changes"}
        </button>
      </div>
      ${latest ? `<div class="pill-row" style="justify-content:center;">${renderSyncStatusBadge(latest.sync_state)}</div>` : ""}
    `;
  }

  function openCastStageInLightbox(ch, stageKey) {
    if (!ch) return;
    const stages = getCastStages(ch);
    const stageData = stages[stageKey];
    if (!stageData) return;
    const imgUrl = stageData.image_url || stageData.thumb_url || "";
    if (!imgUrl) return;
    const targetId = `cast:${ch.id}:${stageKey}`;
    const altIds = [stageData.asset_id, targetId];
    if (stageKey === "s1") {
      altIds.push(`asset:Studio/canon/folks/${ch.id}/${ch.id}_apose_concept.png`);
    }
    openLightboxModal({
      targetId,
      pinTargetId: stageData.asset_id || targetId,
      altTargetIds: altIds.filter(Boolean),
      targetType: "character_stage",
      title: `${ch.name || ch.id} · ${stageKey.toUpperCase()}`,
      subtitle: `${stageData.title || stageKey.toUpperCase()}${ch.role ? ` · ${ch.role}` : ""}`,
      fullUrl: imgUrl,
      thumbUrl: stageData.thumb_url || imgUrl,
      spoilerClass: ch.spoiler_safe === false ? "Internal" : "Window A",
      basePins: Array.isArray(stageData.pins) ? stageData.pins : [],
      returnToCast: { charId: ch.id, stage: stageKey },
    });
  }

  function resolveSendBackNote(rawNote, pinCountOrPins) {
    const trimmed = String(rawNote || "").trim();
    if (trimmed) return trimmed;
    const count = Array.isArray(pinCountOrPins)
      ? pinCountOrPins.length
      : Math.max(0, Number(pinCountOrPins) || 0);
    if (count > 0) {
      return `See ${count} pinned feedback item${count === 1 ? "" : "s"}`;
    }
    return "";
  }

  function getActiveLightboxPins() {
    if (!state.modal || state.modal.kind !== "lightbox") return [];
    return getPinsForAsset({
      targetId: state.modal.targetId,
      pinTargetId: state.modal.pinTargetId,
      altTargetIds: state.modal.altTargetIds,
      basePins: state.modal.basePins,
      resubmittedAt: state.modal.resubmittedAt,
      versionHash: state.modal.versionHash,
    });
  }

  function renderLightboxPins() {
    const layer = $("#lightbox-pins-layer");
    if (!layer || !state.modal || state.modal.kind !== "lightbox") return;
    const pins = getActiveLightboxPins();
    const selId = state.modal.selectedPinId;
    const pulseId = state.modal.pulsingPinId;
    const draft = state.modal.draftPin;
    const isVideo = state.modal.mediaType === "video";
    const vid = isVideo ? $("#lightbox-video") : null;
    const curTime = vid && Number.isFinite(vid.currentTime) ? vid.currentTime : 0;

    const markersHtml = pins
      .map((pin, idx) => {
        const isSelected = selId === pin.id;
        const isPulsing = pulseId === pin.id;
        const hasT = isVideo && pin.t_sec !== undefined && pin.t_sec !== null;
        const isTimeHidden = hasT && Math.abs(curTime - Number(pin.t_sec)) > 1.2;
        const tcHint = hasT ? ` @ ${formatTimecode(pin.t_sec)}` : "";
        return `
          <button
            type="button"
            class="spatial-pin ${isSelected ? "is-selected" : ""} ${isPulsing ? "is-pulsing" : ""} ${isTimeHidden ? "is-time-hidden" : ""}"
            data-select-pin="${esc(pin.id)}"
            ${hasT ? `data-pin-tsec="${esc(pin.t_sec)}"` : ""}
            style="left:${(pin.x * 100).toFixed(4)}%;top:${(pin.y * 100).toFixed(4)}%;"
            title="Pin #${idx + 1}${tcHint}: ${esc(pin.note)}"
            aria-label="Pin ${idx + 1}${tcHint}: ${esc(pin.note)}"
          >${idx + 1}</button>
        `;
      })
      .join("");

    const draftHtml = draft
      ? `<span
           class="spatial-pin is-draft"
           style="left:${(draft.x * 100).toFixed(4)}%;top:${(draft.y * 100).toFixed(4)}%;"
           aria-hidden="true"
         >${pins.length + 1}</span>`
      : "";

    layer.innerHTML = markersHtml + draftHtml;
  }

  function renderPinPopover() {
    const pop = $("#lb-pin-popover");
    if (!pop) return;
    if (!state.modal || state.modal.kind !== "lightbox" || !state.modal.draftPin) {
      pop.classList.add("hidden");
      pop.innerHTML = "";
      return;
    }
    const pins = getActiveLightboxPins();
    const draft = state.modal.draftPin;
    const nextNum = pins.length + 1;
    const pctX = Math.round(draft.x * 100);
    const pctY = Math.round(draft.y * 100);
    const tcStr = draft.t_sec !== undefined && draft.t_sec !== null ? ` · @ ${formatTimecode(draft.t_sec)}` : "";

    pop.innerHTML = `
      <form id="lb-pin-form" class="pin-popover-form">
        <div class="pin-popover-head">
          <strong>Pin #${nextNum} at (${pctX}%, ${pctY}%)${esc(tcStr)}</strong>
          <button type="button" class="btn btn-ghost btn-sm" id="lb-pin-cancel-btn">Cancel</button>
        </div>
        <input
          type="text"
          id="lb-pin-note-input"
          placeholder="What should we change right here?"
          value="${esc(draft.note || "")}"
          autocomplete="off"
        />
        <div class="btn-row">
          <button type="submit" class="btn btn-sm btn-amber" id="lb-pin-save-btn" style="flex:1;">Save Pin</button>
        </div>
      </form>
    `;
    pop.classList.remove("hidden");
  }

  function openLightboxModal({
    targetId,
    reviewItemId = "",
    pinTargetId = "",
    altTargetIds = [],
    targetType = "asset",
    title,
    subtitle,
    generationContext = "",
    resubmittedAt = "",
    versionHash = "",
    cardVersionHash = "",
    fullUrl = "",
    thumbUrl = "",
    videoUrl = "",
    spoilerClass,
    basePins = [],
    attachments = [],
    priorFeedback = [],
    returnToCast = null,
  }) {
    const isVideo = Boolean(videoUrl);
    const resolvedUrl = fullUrl || thumbUrl || "";
    const existingPins = getPinsForAsset({
      targetId,
      pinTargetId: pinTargetId || targetId,
      altTargetIds,
      basePins,
      resubmittedAt,
      versionHash,
    });
    const imgAtts = (Array.isArray(attachments) ? attachments : []).filter((a) => a && a.kind !== "video" && (a.full_url || a.thumb_url));
    const compareRef =
      imgAtts.find((a) => /stage0|3d_render|before|ref/i.test(`${a.label || ""} ${a.source || ""}`)) ||
      imgAtts.find((a) => (a.full_url || a.thumb_url) !== resolvedUrl) ||
      null;
    state.modal = {
      kind: "lightbox",
      mediaType: isVideo ? "video" : "image",
      targetId,
      reviewItemId,
      pinTargetId: pinTargetId || targetId,
      altTargetIds: Array.isArray(altTargetIds) ? altTargetIds : [],
      targetType,
      title,
      subtitle,
      generationContext,
      resubmittedAt,
      versionHash,
      cardVersionHash: cardVersionHash || versionHash,
      videoUrl,
      spoilerClass,
      basePins: Array.isArray(basePins) ? basePins : [],
      attachments: Array.isArray(attachments) ? attachments : [],
      attachmentDecisions: {},
      compareRef,
      compareOpen: false,
      priorFeedback: Array.isArray(priorFeedback) ? priorFeedback : [],
      feedbackOpen: false,
      briefOpen: false,
      pinMode: true,
      draftPin: null,
      selectedPinId: existingPins.length ? existingPins[existingPins.length - 1].id : null,
      pulsingPinId: null,
      pinsTrayOpen: existingPins.length > 0 && window.innerWidth > 768,
      returnToCast,
    };

    const hasPrior = state.modal.priorFeedback.length > 0;
    const hasBrief = Boolean(subtitle || generationContext || hasPrior);
    $("#lightbox-title").textContent = title || (isVideo ? "Inspect Video" : "Inspect Asset");
    $("#lightbox-meta").innerHTML = `
      ${spoilerClass ? `<span class="pill ${spoilerClass === "Internal" ? "pill-red" : "pill-blue"}">${esc(spoilerClass)}</span>` : ""}
      <span class="pill pill-muted mono" id="lightbox-dims">Loading…</span>
      ${hasPrior ? `<span class="pill pill-amber">Prior Notes (${state.modal.priorFeedback.length})</span>` : ""}
      ${hasBrief ? `<button type="button" class="pill lb-brief-toggle" id="lb-brief-toggle" aria-expanded="false">📄 Brief ▸</button>` : ""}
    `;
    const briefDrawer = $("#lightbox-brief-drawer");
    if (briefDrawer) {
      if (hasBrief) {
        const priorHtml = hasPrior
          ? `<div style="margin-top:6px;"><strong>Prior Round Notes:</strong><ul style="margin:4px 0 0;padding-left:16px;">${state.modal.priorFeedback
              .map((f) => `<li><span class="mono">${esc(f.type)}</span>: ${esc(f.note)}</li>`)
              .join("")}</ul></div>`
          : "";
        briefDrawer.innerHTML = `
          ${subtitle ? `<div>${esc(subtitle)}</div>` : ""}
          ${generationContext ? `<div><strong>Brief / Copy:</strong> ${esc(generationContext)}</div>` : ""}
          ${priorHtml}
        `;
      } else {
        briefDrawer.innerHTML = "";
      }
      briefDrawer.classList.add("hidden");
    }

    const compareBtn = $("#lb-compare-btn");
    const comparePane = $("#lb-compare-pane");
    const stageEl = $("#lightbox-stage");
    if (stageEl) stageEl.classList.remove("is-comparing");
    if (comparePane) comparePane.classList.add("hidden");
    if (compareBtn) {
      compareBtn.classList.toggle("hidden", isVideo || !compareRef);
      compareBtn.classList.remove("is-active");
      compareBtn.setAttribute("aria-pressed", "false");
    }
    updateQueueNavButtons("#lb-queue-prev", "#lb-queue-next", reviewItemId);

    lbTransform.naturalW = 0;
    lbTransform.naturalH = 0;
    lbTransform.fitScale = 1;
    lbTransform.scale = 1;
    lbTransform.tx = 0;
    lbTransform.ty = 0;
    lbTransform.mode = "fit";
    lbTransform.pointers.clear();

    const canvas = $("#lightbox-canvas");
    if (canvas) {
      canvas.style.opacity = "0";
      canvas.style.width = "";
      canvas.style.height = "";
    }

    const img = $("#lightbox-img");
    const vid = $("#lightbox-video");

    if (isVideo && vid) {
      img.classList.add("hidden");
      img.removeAttribute("src");
      vid.classList.remove("hidden");
      if (thumbUrl) vid.poster = thumbUrl;
      else vid.removeAttribute("poster");

      if (vid.dataset.vidBound !== "1") {
        vid.dataset.vidBound = "1";
        vid.addEventListener("loadedmetadata", () => {
          if (!state.modal || state.modal.kind !== "lightbox" || state.modal.mediaType !== "video") return;
          const vw = vid.videoWidth || 1280;
          const vh = vid.videoHeight || 720;
          lbTransform.naturalW = vw;
          lbTransform.naturalH = vh;
          const dimsEl = $("#lightbox-dims");
          const durStr = Number.isFinite(vid.duration) ? ` · ${formatTimecode(vid.duration)}` : "";
          if (dimsEl) dimsEl.textContent = `${vw} × ${vh}${durStr}`;
          if (canvas) {
            canvas.style.width = `${vw}px`;
            canvas.style.height = `${vh}px`;
            canvas.style.opacity = "1";
          }
          fitLightboxToStage();
          renderVideoTimelineTicks();
          syncVideoLightboxUi();
        });
        vid.addEventListener("timeupdate", syncVideoLightboxUi);
        vid.addEventListener("seeked", syncVideoLightboxUi);
        vid.addEventListener("play", syncVideoLightboxUi);
        vid.addEventListener("pause", syncVideoLightboxUi);
        vid.addEventListener("ended", syncVideoLightboxUi);
      }
      vid.src = videoUrl;
      try { vid.load(); } catch { /* ignore */ }
    } else {
      if (vid) {
        try { vid.pause(); } catch { /* ignore */ }
        vid.classList.add("hidden");
        vid.removeAttribute("src");
      }
      img.classList.remove("hidden");
      const handleImgLoaded = () => {
        if (!state.modal || state.modal.kind !== "lightbox") return;
        const nw = img.naturalWidth || 0;
        const nh = img.naturalHeight || 0;
        if (!nw || !nh) return;
        lbTransform.naturalW = nw;
        lbTransform.naturalH = nh;
        const dimsEl = $("#lightbox-dims");
        if (dimsEl) dimsEl.textContent = `${nw} × ${nh}`;
        if (canvas) {
          canvas.style.width = `${nw}px`;
          canvas.style.height = `${nh}px`;
          canvas.style.opacity = "1";
        }
        fitLightboxToStage();
      };

      img.onload = handleImgLoaded;
      img.onerror = () => {
        if (thumbUrl && img.src !== thumbUrl && !img.dataset.fallbackTried) {
          img.dataset.fallbackTried = "1";
          img.src = thumbUrl;
          return;
        }
        const dimsEl = $("#lightbox-dims");
        if (dimsEl) dimsEl.textContent = "Image unavailable";
      };
      delete img.dataset.fallbackTried;
      img.style.display = "";
      img.src = resolvedUrl;
      img.alt = title || "";

      if (img.complete && img.naturalWidth > 0) {
        requestAnimationFrame(handleImgLoaded);
      } else {
        requestAnimationFrame(() => fitLightboxToStage());
      }
    }

    renderLightboxPins();
    renderPinPopover();
    renderLightboxFooter();
    updateLightboxToolbarUi();
    if (isVideo) {
      renderVideoTimelineTicks();
      syncVideoLightboxUi();
    }
    $("#lightbox-modal").classList.remove("hidden");
  }

  function renderLightboxFooter() {
    if (!state.modal || state.modal.kind !== "lightbox") return;
    const footer = $("#lightbox-footer");
    const { targetId, feedbackOpen, pinsTrayOpen, selectedPinId, mediaType } = state.modal;
    const rawLatest = getLatestCommandFor(targetId, new Set(["APPROVE", "REQUEST_CHANGES", "COMMENT"]));
    const latest = rawLatest && !isCommandSupersededByItem(rawLatest, state.modal) ? rawLatest : null;
    const draft = getDraft(targetId);
    const pins = getActiveLightboxPins();
    const isVideo = mediaType === "video";

    const pinsRowsHtml = pins.length
      ? pins
          .map((pin, idx) => {
            const pctX = Math.round(pin.x * 100);
            const pctY = Math.round(pin.y * 100);
            const ageStr = pin.ts ? formatRelativeAge(toMs(pin.ts)) : "";
            const isSel = selectedPinId === pin.id;
            const hasT = pin.t_sec !== undefined && pin.t_sec !== null;
            return `
              <button type="button" class="pin-row ${isSel ? "is-selected" : ""}" data-select-pin="${esc(pin.id)}">
                <span class="pin-badge-num">${idx + 1}</span>
                <span class="pin-row-body">
                  <span class="small" style="font-weight:650;">${esc(pin.note)}</span>
                  <span class="pin-row-meta">
                    ${hasT ? `<span class="pill pill-amber mono" style="padding:1px 6px;min-height:auto;font-size:11px;">@ ${esc(formatTimecode(pin.t_sec))}</span>` : ""}
                    <span class="mono">(${pctX}%, ${pctY}%)</span>
                    <span>· ${esc(pin.actor || "brandon")}</span>
                    ${ageStr ? `<span>· ${esc(ageStr)}</span>` : ""}
                    ${pin.sync_state ? renderSyncStatusBadge(pin.sync_state) : ""}
                  </span>
                </span>
              </button>
            `;
          })
          .join("")
      : `<div class="small muted" style="padding:4px 2px;">No pins yet — tap anywhere on the ${isVideo ? "video frame" : "image"} to drop Pin #1.</div>`;

    const hasPins = pins.length > 0;
    const atts = Array.isArray(state.modal.attachments) ? state.modal.attachments : [];
    const decs = state.modal.attachmentDecisions || {};
    const attBarHtml =
      atts.length > 1
        ? `<div class="lb-att-bar" aria-label="Per-attachment partial approval">${atts
            .map((a, i) => {
              const key = String(a.label || a.source || `att-${i}`);
              const d = decs[key] || "";
              return `<span class="lb-att-chip ${d === "approve" ? "is-approved" : d === "reject" ? "is-rejected" : ""}">
                <span class="lb-att-label" title="${esc(String(a.label || `Item ${i + 1}`))}">${esc(String(a.label || `Item ${i + 1}`))}</span>
                <button type="button" class="${d === "approve" ? "is-active-ok" : ""}" data-lb-att-decision="approve" data-lb-att-key="${esc(key)}" title="Approve this item">✓</button>
                <button type="button" class="${d === "reject" ? "is-active-no" : ""}" data-lb-att-decision="reject" data-lb-att-key="${esc(key)}" title="Reject this item">✕</button>
              </span>`;
            })
            .join("")}</div>`
        : "";
    footer.innerHTML = `
      ${attBarHtml}
      <div class="pins-tray">
        <div class="pins-tray-bar">
          <button type="button" class="pins-tray-toggle" id="lb-pins-tray-toggle" aria-expanded="${pinsTrayOpen ? "true" : "false"}">
            <span>📌 Pins (${pins.length})</span>
            <span class="small muted">${pinsTrayOpen ? "Hide ▾" : "Show ▸"}</span>
          </button>
          ${
            hasPins
              ? `<button type="button" class="pins-note-toggle ${feedbackOpen ? "is-active" : ""}" id="lightbox-note-toggle-btn" title="Add an optional summary note">✏️ Note</button>`
              : ""
          }
        </div>
        ${pinsTrayOpen ? `<div class="pins-tray-list" id="lb-pins-tray-list">${pinsRowsHtml}</div>` : ""}
      </div>
      ${
        feedbackOpen
          ? `<div class="feedback-drawer">
               <textarea id="lightbox-feedback-input" placeholder="${
                 hasPins
                   ? `Optional summary note — your ${pins.length} pin${pins.length === 1 ? "" : "s"} will be sent automatically (auto-saved)…`
                   : "Write rollout direction for approval or describe what needs adjustment (auto-saved)…"
               }" data-draft-id="${esc(targetId)}">${esc(draft)}</textarea>
               <div class="btn-row">
                 <button type="button" class="btn btn-green" style="flex:1;" id="lightbox-approve-note-btn">Approve w/ Note</button>
                 <button type="button" class="btn btn-red" style="flex:1;" id="lightbox-send-back-btn">${hasPins ? `Send Back (📌 ${pins.length})` : "Send Back"}</button>
               </div>
             </div>`
          : ""
      }
      <div class="btn-row-3">
        <button type="button" class="btn" id="lightbox-footer-close">Close</button>
        <button type="button" class="btn btn-green" id="lightbox-approve-btn">Approve</button>
        <button type="button" class="btn ${feedbackOpen ? "btn-amber" : "btn-red"}" id="lightbox-flag-btn">
          ${hasPins && !feedbackOpen ? `Send Back (📌 ${pins.length})` : latest ? "Update Note" : "Request Changes"}
        </button>
      </div>
      ${latest ? `<div class="pill-row" style="justify-content:center;">${renderSyncStatusBadge(latest.sync_state)}</div>` : ""}
    `;
  }

  function renderInlineMarkdown(s) {
    let safe = esc(s);
    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    safe = safe.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
    safe = safe.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return safe;
  }

  function renderMarkdownSafe(md) {
    const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let inList = false;
    let tableRows = [];

    const inlineFormat = renderInlineMarkdown;

    const closeList = () => {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
    };

    const closeTable = () => {
      if (!tableRows.length) return;
      const parseCells = (row) =>
        row
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const header = parseCells(tableRows[0]);
      const isSep = tableRows.length > 1 && /^[\s|:-]+$/.test(tableRows[1]);
      const bodyStart = isSep ? 2 : 1;
      const thead = `<thead><tr>${header.map((c) => `<th>${inlineFormat(c)}</th>`).join("")}</tr></thead>`;
      const tbody = tableRows
        .slice(bodyStart)
        .map((r) => `<tr>${parseCells(r).map((c) => `<td>${inlineFormat(c)}</td>`).join("")}</tr>`)
        .join("");
      out.push(`<div class="reader-table-wrap"><table class="reader-table">${thead}<tbody>${tbody}</tbody></table></div>`);
      tableRows = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeList();
        closeTable();
        continue;
      }
      if (line.startsWith("|") && line.endsWith("|")) {
        closeList();
        tableRows.push(line);
        continue;
      }
      closeTable();
      if (line === "---" || line === "***") {
        closeList();
        out.push("<hr />");
      } else if (line.startsWith("#### ")) {
        closeList();
        const txt = line.slice(5);
        out.push(`<h4 id="${esc(headingSlug(txt))}">${inlineFormat(txt)}</h4>`);
      } else if (line.startsWith("### ")) {
        closeList();
        const txt = line.slice(4);
        out.push(`<h3 id="${esc(headingSlug(txt))}">${inlineFormat(txt)}</h3>`);
      } else if (line.startsWith("## ")) {
        closeList();
        const txt = line.slice(3);
        out.push(`<h2 id="${esc(headingSlug(txt))}">${inlineFormat(txt)}</h2>`);
      } else if (line.startsWith("# ")) {
        closeList();
        const txt = line.slice(2);
        out.push(`<h1 id="${esc(headingSlug(txt))}">${inlineFormat(txt)}</h1>`);
      } else if (line.startsWith("> ")) {
        closeList();
        out.push(`<blockquote>${inlineFormat(line.slice(2))}</blockquote>`);
      } else if (line.startsWith("- ") || line.startsWith("* ")) {
        if (!inList) {
          out.push("<ul>");
          inList = true;
        }
        out.push(`<li>${inlineFormat(line.slice(2))}</li>`);
      } else {
        closeList();
        out.push(`<p>${inlineFormat(line)}</p>`);
      }
    }
    closeList();
    closeTable();
    return out.join("\n");
  }

  function formatAttachmentDecisionsNote(decisions) {
    const entries = Object.entries(decisions || {}).filter(([, v]) => v === "approve" || v === "reject");
    if (!entries.length) return "";
    const ok = entries.filter(([, v]) => v === "approve").map(([k]) => k);
    const no = entries.filter(([, v]) => v === "reject").map(([k]) => k);
    const bits = [];
    if (ok.length) bits.push(`Partial Approve: ${ok.join(", ")}`);
    if (no.length) bits.push(`Partial Reject: ${no.join(", ")}`);
    return bits.join(" | ");
  }

  function enhanceReaderBody() {
    const bodyEl = $("#reader-body");
    const tocEl = $("#reader-toc");
    const tocBtn = $("#reader-toc-btn");
    if (!bodyEl || !state.modal || state.modal.kind !== "reader") return;
    const inlinePins = getReaderInlinePins(state.modal.targetId);
    const pinnedIdxSet = new Set(inlinePins.map((p) => Number(p.blockIdx)));

    if (!state.modal.diffMode) {
      const blocks = Array.from(bodyEl.querySelectorAll("p, li, blockquote, h2, h3"));
      blocks.forEach((el, idx) => {
        if (el.querySelector(".reader-block-pin-btn")) return;
        el.classList.add("reader-pinnable");
        el.dataset.blockIdx = String(idx);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `reader-block-pin-btn${pinnedIdxSet.has(idx) ? " has-pin" : ""}`;
        btn.dataset.pinBlock = String(idx);
        btn.title = "Pin a note to this paragraph";
        btn.textContent = "💬";
        el.appendChild(btn);
      });
    }

    const headings = Array.from(bodyEl.querySelectorAll("h1, h2, h3"));
    if (tocEl && tocBtn) {
      if (headings.length >= 2 && !state.modal.diffMode) {
        tocBtn.classList.remove("hidden");
        tocEl.innerHTML = headings
          .map((h, i) => {
            h.dataset.tocIdx = String(i);
            const label = String(h.textContent || "").replace(/💬/g, "").trim().slice(0, 42);
            return `<button type="button" class="reader-toc-chip" data-toc-jump="${i}">${esc(label)}</button>`;
          })
          .join("");
      } else {
        tocBtn.classList.add("hidden");
        tocEl.classList.add("hidden");
        tocEl.innerHTML = "";
      }
    }
  }

  function renderReaderBodyContent() {
    const bodyEl = $("#reader-body");
    if (!bodyEl || !state.modal || state.modal.kind !== "reader") return;
    if (state.modal.diffMode && state.modal.prevMarkdown) {
      bodyEl.innerHTML = renderLineDiffHtml(state.modal.prevMarkdown, state.modal.markdown || "");
    } else {
      bodyEl.innerHTML = renderMarkdownSafe(state.modal.markdown || state.modal.fallbackBrief || "No draft text yet.");
    }
    enhanceReaderBody();
  }

  async function openReaderModal({
    targetId,
    reviewItemId = "",
    targetType = "devblog",
    slug,
    anchor = "",
    apiBase = "/admin/api/devlogs",
    cacheKey = "devlogs",
    title,
    metaBadgesHtml,
    markdown,
    fallbackBrief,
    priorFeedback = [],
  }) {
    const cleanSlug = sanitizeSlug(slug);
    const bucket = cacheKey === "prds" ? state.prdCache : state.devlogCache;
    const storageKey = cacheKey === "prds" ? PRD_CACHE_KEY : DEVLOG_CACHE_KEY;
    const cached = cleanSlug ? bucket[cleanSlug] : null;
    const initialMd = markdown || (cached && (cached.markdown || cached.draft_markdown || cached.body)) || "";
    const initialPrevMd = (cached && cached.prev_markdown) || "";

    state.modal = {
      kind: "reader",
      targetId: String(targetId || cleanSlug),
      reviewItemId,
      targetType,
      slug: cleanSlug,
      anchor: anchor || "",
      title,
      markdown: initialMd || "",
      prevMarkdown: initialPrevMd,
      fallbackBrief: fallbackBrief || "",
      priorFeedback: Array.isArray(priorFeedback) ? priorFeedback : [],
      diffMode: false,
      tocOpen: false,
      feedbackOpen: false,
    };

    $("#reader-title").textContent = title || "Article Reader";
    $("#reader-meta").innerHTML = metaBadgesHtml || "";
    const scrollEl = $("#reader-scroll");
    const savedScroll = !anchor ? (getReaderScrollMap()[cleanSlug || state.modal.targetId] || 0) : 0;
    if (scrollEl) scrollEl.scrollTop = 0;

    const diffBtn = $("#reader-diff-btn");
    if (diffBtn) {
      diffBtn.classList.toggle("hidden", !initialPrevMd);
      diffBtn.classList.remove("btn-amber");
    }
    const tocEl = $("#reader-toc");
    if (tocEl) tocEl.classList.add("hidden");
    updateQueueNavButtons("#reader-queue-prev", "#reader-queue-next", reviewItemId);

    if (initialMd) {
      renderReaderBodyContent();
      if (anchor) scrollToReaderAnchor(anchor);
      else if (scrollEl && savedScroll > 0) requestAnimationFrame(() => { scrollEl.scrollTop = savedScroll; });
    } else if (cleanSlug) {
      $("#reader-body").innerHTML = `<p class="muted">Loading full document…</p>`;
    } else {
      renderReaderBodyContent();
    }

    renderReaderFooter();
    $("#reader-modal").classList.remove("hidden");

    if (!initialMd && cleanSlug) {
      try {
        const res = await fetch(`${apiBase}/${cleanSlug}`, {
          credentials: "same-origin",
        });
        if (res.ok) {
          const doc = await res.json();
          const fetchedMd = doc.markdown || doc.draft_markdown || doc.body || "";
          if (fetchedMd) {
            bucket[cleanSlug] = doc;
            storageSet(storageKey, bucket);
            if (state.modal && state.modal.kind === "reader" && state.modal.slug === cleanSlug) {
              state.modal.markdown = fetchedMd;
              state.modal.prevMarkdown = doc.prev_markdown || "";
              if (diffBtn) diffBtn.classList.toggle("hidden", !state.modal.prevMarkdown);
              if (doc.title && (!title || title === cleanSlug)) {
                state.modal.title = doc.title;
                $("#reader-title").textContent = doc.title;
              }
              renderReaderBodyContent();
              if (anchor) scrollToReaderAnchor(anchor);
              else if (scrollEl && savedScroll > 0) requestAnimationFrame(() => { scrollEl.scrollTop = savedScroll; });
            }
          } else if (state.modal && state.modal.kind === "reader" && state.modal.slug === cleanSlug) {
            $("#reader-body").innerHTML = renderMarkdownSafe(
              `> **Warning:** Document \`${cleanSlug}\` loaded with empty markdown body.\n\n${fallbackBrief || ""}`.trim()
            );
          }
        } else if (state.modal && state.modal.kind === "reader" && state.modal.slug === cleanSlug) {
          $("#reader-body").innerHTML = renderMarkdownSafe(
            `> **Could not load full document** (\`HTTP ${res.status}\` from \`${apiBase}/${cleanSlug}\`).\n\n${fallbackBrief || "Document not synced yet."}`
          );
        }
      } catch {
        if (state.modal && state.modal.kind === "reader" && state.modal.slug === cleanSlug) {
          $("#reader-body").innerHTML = renderMarkdownSafe(
            `> **Offline or network error** loading \`${apiBase}/${cleanSlug}\`.\n\n${fallbackBrief || "Offline and document not cached on device yet."}`
          );
        }
      }
    }
  }

  function renderReaderInlinePinsList() {
    const listEl = $("#reader-inline-pins");
    if (!listEl || !state.modal || state.modal.kind !== "reader") return;
    const pins = getReaderInlinePins(state.modal.targetId);
    if (!pins.length) {
      listEl.innerHTML = "";
      return;
    }
    listEl.innerHTML = pins
      .map(
        (p, idx) => `<div class="reader-inline-pin-card" data-inline-pin-id="${esc(p.id)}">
          <div class="reader-inline-pin-top">
            <button type="button" class="reader-inline-pin-jump" data-jump-inline-pin="${esc(p.id)}" title="Jump to paragraph">💬 #${idx + 1}: ${esc((p.heading ? `[${p.heading}] ` : "") + (p.quote || "Pinned block"))}</button>
            <button type="button" class="btn btn-ghost btn-sm" style="padding:1px 6px;min-height:auto;" data-del-inline-pin="${esc(p.id)}" title="Remove pin">×</button>
          </div>
          <textarea class="reader-inline-pin-note" data-inline-pin-note="${esc(p.id)}" placeholder="Note for this line…">${esc(p.note || "")}</textarea>
        </div>`
      )
      .join("");
  }

  function renderReaderFooter() {
    if (!state.modal || state.modal.kind !== "reader") return;
    const { targetId, feedbackOpen } = state.modal;
    const rawLatest = getLatestCommandFor(targetId, new Set(["APPROVE", "REQUEST_CHANGES", "COMMENT"]));
    const latest = rawLatest && !isCommandSupersededByItem(rawLatest, state.modal) ? rawLatest : null;
    const draft = getDraft(targetId);
    const inlinePins = getReaderInlinePins(targetId);
    const priorFb = Array.isArray(state.modal.priorFeedback) ? state.modal.priorFeedback : [];

    const fbWrap = $("#reader-feedback-wrap");
    if (fbWrap) {
      if (feedbackOpen) {
        fbWrap.classList.remove("hidden");
        const existingTa = $("#reader-feedback-input");
        const alreadyMounted = existingTa && existingTa.dataset.draftId === String(targetId);
        if (!alreadyMounted) {
          const priorHtml = priorFb.length
            ? `<details class="reader-prior-notes" open><summary>Prior Round Notes (${priorFb.length})</summary><ul>${priorFb
                .map((f) => `<li><span class="mono">${esc(f.type)}</span>: ${esc(f.note)}</li>`)
                .join("")}</ul></details>`
            : "";
          fbWrap.innerHTML = `<div class="feedback-drawer">
            ${priorHtml}
            <div class="reader-feedback-header">
              <strong class="small">Edit Notes (auto-saved)</strong>
              <button type="button" class="btn btn-sm btn-ghost" id="reader-quote-btn" title="Pin selected text or current section (Q)">＋ Pin Quote</button>
            </div>
            <div class="reader-inline-pins" id="reader-inline-pins"></div>
            <textarea id="reader-feedback-input" placeholder="Leave overall notes as you read — or click 💬 on any paragraph to pin it…" data-draft-id="${esc(targetId)}">${esc(draft)}</textarea>
            <div class="btn-row">
              <button type="button" class="btn btn-green" style="flex:1;" id="reader-approve-note-btn">Approve w/ Note</button>
              <button type="button" class="btn btn-red" style="flex:1;" id="reader-send-edit-btn">Send Edit${inlinePins.length ? ` (${inlinePins.length})` : ""}</button>
            </div>
          </div>`;
        }
        renderReaderInlinePinsList();
      } else {
        fbWrap.classList.add("hidden");
        fbWrap.innerHTML = "";
      }
    }

    const hasDraft = Boolean((draft && draft.trim()) || inlinePins.length);
    $("#reader-footer").innerHTML = `
      <div class="btn-row" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;">
        <button type="button" class="btn btn-sm" id="reader-footer-close">Close</button>
        <button type="button" class="btn btn-sm" id="reader-copy-btn">Copy</button>
        <button type="button" class="btn btn-sm btn-green" id="reader-approve-btn">Approve</button>
        <button type="button" class="btn btn-sm ${feedbackOpen ? "btn-amber" : "btn-red"}" id="reader-edit-btn">${feedbackOpen ? "Hide Notes" : hasDraft ? `Edit${inlinePins.length ? ` (${inlinePins.length})` : " ●"}` : "Edit"}</button>
      </div>
      ${latest ? `<div class="pill-row" style="justify-content:center;">${renderSyncStatusBadge(latest.sync_state)}</div>` : ""}
    `;
  }

  function openPlaytestModal(gameIdOrKey) {
    const gid = GAME_KEY_TO_ID[gameIdOrKey] || gameIdOrKey;
    const gkey = GAME_ID_TO_KEY[gid] || "t1";
    const pulseGame = (state.views.pulse && state.views.pulse.games && state.views.pulse.games[gkey]) || null;
    const qaPt = (state.views.qa && state.views.qa.playtests && state.views.qa.playtests[gid]) || null;
    const basePt = (pulseGame && pulseGame.playtest) || qaPt || {};
    const eff = getEffectivePlaytest(gid, basePt);
    const lb = eff.latest_build || {};
    const dp = eff.director_playtest || {};
    const bt = eff.beta_testers || {};

    state.modal = {
      kind: "playtest",
      game: gid,
      gameKey: gkey,
      title: (pulseGame && pulseGame.title) || (qaPt && qaPt.title) || gid,
      track: "director",
      buildDefault: dp.build_tested || lb.version || "",
      directorStatus: dp.status || "in_progress",
      directorNotes: dp.notes || "",
      betaStatus: bt.status || "not_open",
      betaCount: Number(bt.count || 0),
      betaBlockers: Number(bt.open_blockers || 0),
      betaNotes: bt.notes || "",
      cleared: Boolean(eff.cleared_for_playtest),
    };

    renderPlaytestModal();
    $("#playtest-modal").classList.remove("hidden");
  }

  function renderPlaytestModal() {
    if (!state.modal || state.modal.kind !== "playtest") return;
    const m = state.modal;
    $("#playtest-modal-title").textContent = `Log Playtest · ${m.title}`;
    $("#playtest-modal-meta").innerHTML = `
      <span class="pill pill-amber mono">${esc(m.gameKey.toUpperCase())}</span>
      <span class="pill ${m.cleared ? "pill-green" : "pill-red"}">${m.cleared ? "Cleared for Final Playtest" : "P0 Blockers Open"}</span>
    `;

    const isBeta = m.track === "beta";
    $("#playtest-modal-body").innerHTML = `
      <div class="reader-body" style="display:flex;flex-direction:column;gap:12px;">
        <div class="list-item">
          <label class="small muted" for="playtest-track-select">Playtest Track</label>
          <select id="playtest-track-select">
            <option value="director" ${!isBeta ? "selected" : ""}>Director Playtest (Brandon)</option>
            <option value="beta" ${isBeta ? "selected" : ""}>External Beta Testers Cohort</option>
          </select>
        </div>

        ${!isBeta ? `
          <div class="list-item">
            <label class="small muted" for="playtest-status-select">Director Playtest Status</label>
            <select id="playtest-status-select">
              <option value="in_progress" ${m.directorStatus === "in_progress" ? "selected" : ""}>In Progress</option>
              <option value="changes_requested" ${m.directorStatus === "changes_requested" ? "selected" : ""}>Changes Requested</option>
              <option value="signed_off" ${m.directorStatus === "signed_off" ? "selected" : ""}>Signed Off</option>
              <option value="ready" ${m.directorStatus === "ready" ? "selected" : ""}>Ready for Playtest</option>
              <option value="blocked_by_p0" ${m.directorStatus === "blocked_by_p0" ? "selected" : ""}>Blocked by P0</option>
            </select>
          </div>
          <div class="list-item">
            <label class="small muted" for="playtest-build-input">Build / Commit Tested</label>
            <input type="text" id="playtest-build-input" value="${esc(m.buildDefault)}" placeholder="e.g. v38 (92881fd)" />
          </div>
          <div class="list-item">
            <label class="small muted" for="playtest-notes-input">Playtest Feedback &amp; Notes</label>
            <textarea id="playtest-notes-input" placeholder="Log pacing, controls, bugs, or sign-off notes…">${esc(m.directorNotes)}</textarea>
          </div>
        ` : `
          <div class="list-item">
            <label class="small muted" for="playtest-beta-status">Beta Cohort Status</label>
            <select id="playtest-beta-status">
              <option value="not_open" ${m.betaStatus === "not_open" ? "selected" : ""}>Not Open</option>
              <option value="recruiting" ${m.betaStatus === "recruiting" ? "selected" : ""}>Recruiting</option>
              <option value="active" ${m.betaStatus === "active" ? "selected" : ""}>Active</option>
              <option value="complete" ${m.betaStatus === "complete" ? "selected" : ""}>Complete</option>
            </select>
          </div>
          <div class="btn-row-2">
            <div class="list-item">
              <label class="small muted" for="playtest-beta-count">Tester Count</label>
              <input type="number" min="0" id="playtest-beta-count" value="${esc(m.betaCount)}" />
            </div>
            <div class="list-item">
              <label class="small muted" for="playtest-beta-blockers">Open Blockers</label>
              <input type="number" min="0" id="playtest-beta-blockers" value="${esc(m.betaBlockers)}" />
            </div>
          </div>
          <div class="list-item">
            <label class="small muted" for="playtest-notes-input">Beta Feedback Summary</label>
            <textarea id="playtest-notes-input" placeholder="Summary of tester findings…">${esc(m.betaNotes)}</textarea>
          </div>
        `}
      </div>
    `;

    $("#playtest-modal-footer").innerHTML = `
      <div class="btn-row-3">
        <button type="button" class="btn btn-sm" id="playtest-footer-close">Cancel</button>
        <button type="button" class="btn btn-sm btn-amber" id="playtest-submit-btn">Save Log</button>
        ${!isBeta ? `<button type="button" class="btn btn-sm btn-green" id="playtest-signoff-btn">Sign Off</button>` : `<span></span>`}
      </div>
    `;
  }

  function openWorkDoneModal(workId) {
    const rawItems = (state.views.qa && state.views.qa.prd_work_items && state.views.qa.prd_work_items.items) || [];
    const item = rawItems.map(getEffectiveWorkItem).find((w) => String(w.id) === String(workId));
    const wid = String(workId || "");
    state.modal = {
      kind: "work_done",
      workId: wid,
      title: String(item?.title || wid),
      game: String(item?.game || ""),
      priority: String(item?.priority || ""),
      evidence: getDraft("work-done:" + wid) || "",
    };
    renderWorkDoneModal();
    $("#work-done-modal").classList.remove("hidden");
    setTimeout(() => $("#work-done-evidence-input")?.focus({ preventScroll: true }), 20);
  }

  function renderWorkDoneModal() {
    if (!state.modal || state.modal.kind !== "work_done") return;
    const m = state.modal;
    const gCode = (GAME_ID_TO_KEY[m.game] || m.game || "").toUpperCase();
    $("#work-done-modal-title").textContent = `Mark Done · ${m.workId}`;
    $("#work-done-modal-meta").innerHTML = `
      ${gCode ? `<span class="pill pill-blue mono">${esc(gCode)}</span>` : ""}
      ${m.priority ? `<span class="pill ${m.priority === "P0" ? "pill-red" : m.priority === "P1" ? "pill-amber" : "pill-muted"} mono">${esc(m.priority)}</span>` : ""}
      <span class="small muted">${esc(m.title)}</span>
    `;
    const evVal = String(m.evidence || "");
    const trimmedLen = evVal.trim().length;
    const valid = isWorkDoneEvidenceValid(evVal);
    $("#work-done-modal-body").innerHTML = `
      <div class="reader-body" style="display:flex;flex-direction:column;gap:12px;">
        <div class="list-item">
          <label class="small muted" for="work-done-evidence-input">What proves this is done?</label>
          <textarea id="work-done-evidence-input" data-draft-id="work-done:${esc(m.workId)}" placeholder="Build, commit, or film name (at least 12 characters)…">${esc(evVal)}</textarea>
          <div class="small muted" id="work-done-evidence-hint">${trimmedLen}/${WORK_DONE_EVIDENCE_MIN_LEN} characters minimum</div>
        </div>
      </div>
    `;
    $("#work-done-modal-footer").innerHTML = `
      <div class="btn-row-2">
        <button type="button" class="btn btn-sm" id="work-done-footer-close">Cancel</button>
        <button type="button" class="btn btn-sm btn-green" id="work-done-confirm-btn" ${valid ? "" : "disabled"}>Confirm</button>
      </div>
    `;
  }

  function findReviewItemByTargetOrId(tidOrId) {
    if (!state.views.review || !tidOrId) return null;
    const norm = normalizeReviewItems(state.views.review);
    return (
      norm.find((i) => i.target_id === tidOrId) ||
      norm.find((i) => i.id === tidOrId) ||
      norm.find((i) => i.asset_id === tidOrId) ||
      null
    );
  }

  function openHeavyApproveModal({
    item,
    targetId,
    versionHash = "v1",
    optionId = "",
    optionLabel = "",
    note = "",
    clearDraftId = "",
  }) {
    state.modal = {
      kind: "heavy_approve",
      item,
      itemId: String(item?.id || targetId || ""),
      targetId: String(targetId || item?.target_id || ""),
      versionHash: String(versionHash || item?.version_hash || "v1"),
      title: String(item?.title || targetId || "Review Item"),
      wordCount: Math.max(0, Number(item?.word_count || 0) || 0),
      optionId: String(optionId || ""),
      optionLabel: String(optionLabel || ""),
      note: String(note || ""),
      clearDraftId: String(clearDraftId || ""),
    };
    renderHeavyApproveModal();
    $("#heavy-approve-modal").classList.remove("hidden");
    setTimeout(() => $("#heavy-approve-read-btn")?.focus({ preventScroll: true }), 20);
  }

  function renderHeavyApproveModal() {
    if (!state.modal || state.modal.kind !== "heavy_approve") return;
    const m = state.modal;
    $("#heavy-approve-modal-title").textContent = "Confirm Long Review";
    $("#heavy-approve-modal-meta").innerHTML = `
      <span class="pill pill-amber mono">${esc(m.wordCount)} words</span>
      <span class="small muted">${esc(m.title)}</span>
    `;
    $("#heavy-approve-modal-body").innerHTML = `
      <div class="reader-body" style="display:flex;flex-direction:column;gap:12px;">
        <div class="list-item">
          <div style="font-size:16px;font-weight:700;">${esc(formatHeavyApprovePrompt(m.wordCount))}</div>
          <div class="small muted">${esc(m.title)}</div>
          ${m.optionLabel ? `<div class="small" style="color:var(--green);">Choice: <strong>${esc(m.optionLabel)}</strong></div>` : ""}
        </div>
      </div>
    `;
    $("#heavy-approve-modal-footer").innerHTML = `
      <div class="btn-row-3">
        <button type="button" class="btn btn-sm" id="heavy-approve-footer-close">Cancel</button>
        <button type="button" class="btn btn-sm btn-amber" id="heavy-approve-read-btn">Read</button>
        <button type="button" class="btn btn-sm btn-green" id="heavy-approve-anyway-btn">Approve anyway</button>
      </div>
    `;
  }

  function submitReviewApproveCommand({
    targetId,
    versionHash = "v1",
    optionId = "",
    optionLabel = "",
    note = "",
    clearDraftId = "",
  }) {
    const finalNote = buildReviewApproveNote(optionLabel, note);
    submitCommand({
      type: "APPROVE",
      target_id: targetId,
      target_version: versionHash || "v1",
      payload: {
        decision: "approved",
        version_hash: versionHash || "v1",
        ...(finalNote ? { note: finalNote } : {}),
        ...(optionId ? { option_id: optionId } : {}),
      },
      ...(clearDraftId ? { clearDraftId } : {}),
    });
  }

  function refreshModalFooterSyncState() {
    if (!state.modal) return;
    if (state.modal.kind === "lightbox") {
      renderLightboxPins();
      renderPinPopover();
      renderLightboxFooter();
      if (state.modal.mediaType === "video") {
        renderVideoTimelineTicks();
        syncVideoLightboxUi();
      }
    } else if (state.modal.kind === "reader") renderReaderFooter();
    else if (state.modal.kind === "cast") renderCastModal();
    else if (state.modal.kind === "playtest") renderPlaytestModal();
    else if (state.modal.kind === "work_done") {
      const confirmBtn = $("#work-done-confirm-btn");
      if (confirmBtn) confirmBtn.disabled = !isWorkDoneEvidenceValid(state.modal.evidence);
    }
  }

  function pauseLightboxVideo() {
    const vid = $("#lightbox-video");
    if (vid) {
      try {
        vid.pause();
        vid.removeAttribute("src");
        vid.load();
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  function closeModal() {
    if (state.modal && state.modal.kind === "lightbox" && state.modal.returnToCast) {
      const ret = state.modal.returnToCast;
      pauseLightboxVideo();
      $("#lightbox-modal").classList.add("hidden");
      openCastModal(ret.charId, ret.stage);
      return;
    }
    pauseLightboxVideo();
    pauseCastVideos();
    state.modal = null;
    $("#lightbox-modal").classList.add("hidden");
    $("#reader-modal").classList.add("hidden");
    const castModal = $("#cast-modal");
    if (castModal) castModal.classList.add("hidden");
    const ptModal = $("#playtest-modal");
    if (ptModal) ptModal.classList.add("hidden");
    const wdModal = $("#work-done-modal");
    if (wdModal) wdModal.classList.add("hidden");
    const haModal = $("#heavy-approve-modal");
    if (haModal) haModal.classList.add("hidden");
    if (state.dirtyTabs.has(state.tab)) {
      renderTabIfSafe(state.tab);
    }
  }

  /* ---- Event Wiring ---- */

  function bindEvents() {
    // Tab navigation
    document.addEventListener("click", (ev) => {
      const tabBtn = ev.target.closest("[data-tab]");
      if (tabBtn) {
        setActiveTab(tabBtn.dataset.tab);
        return;
      }

      // Pulse sub-tabs & deep-link actions
      if (ev.target.closest("#toggle-scope-composer-btn")) {
        state.showScopeComposer = !state.showScopeComposer;
        renderPulse();
        return;
      }
      if (ev.target.closest("#cancel-scope-composer-btn")) {
        state.showScopeComposer = false;
        renderPulse();
        return;
      }
      const pulseSubBtn = ev.target.closest("[data-pulse-subtab]");
      if (pulseSubBtn) {
        const sub = pulseSubBtn.dataset.pulseSubtab;
        if (PULSE_SUBTABS.some((s) => s.id === sub)) {
          state.pulseSubTab = sub;
          if (sub !== "studio") void fetchGameShardIfNeeded(sub);
          renderPulse();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return;
      }

      const togglePillarBtn = ev.target.closest("[data-toggle-pillar]");
      if (togglePillarBtn) {
        const pk = togglePillarBtn.dataset.togglePillar;
        if (state.expandedPillars.has(pk)) state.expandedPillars.delete(pk);
        else state.expandedPillars.add(pk);
        renderPulse();
        return;
      }

      if (ev.target.closest("#toggle-ai-studio-btn")) {
        state.showAllAiStudio = !state.showAllAiStudio;
        renderPulse();
        return;
      }

      const toggleHorizonBtn = ev.target.closest("[data-toggle-horizon]");
      if (toggleHorizonBtn) {
        const hk = toggleHorizonBtn.dataset.toggleHorizon;
        if (state.expandedHorizons.has(hk)) state.expandedHorizons.delete(hk);
        else state.expandedHorizons.add(hk);
        renderPulse();
        return;
      }

      const togglePipeBtn = ev.target.closest("[data-toggle-pipeline-tray]");
      if (togglePipeBtn) {
        const pk = togglePipeBtn.dataset.togglePipelineTray;
        if (state.expandedPipelineTrays.has(pk)) state.expandedPipelineTrays.delete(pk);
        else state.expandedPipelineTrays.add(pk);
        renderPulse();
        return;
      }

      const toggleDominoBtn = ev.target.closest("[data-toggle-domino]");
      if (toggleDominoBtn) {
        const dk = toggleDominoBtn.dataset.toggleDomino;
        if (state.expandedDominoIds.has(dk)) state.expandedDominoIds.delete(dk);
        else state.expandedDominoIds.add(dk);
        renderPulse();
        return;
      }

      const jumpWbsBtn = ev.target.closest("[data-jump-wbs]");
      if (jumpWbsBtn) {
        const gKey = jumpWbsBtn.dataset.jumpWbs || state.pulseSubTab;
        const nodeId = jumpWbsBtn.dataset.wbsNodeId;
        if (gKey && PULSE_SUBTABS.some((s) => s.id === gKey)) {
          state.pulseSubTab = gKey;
        }
        state.gamePulseView = "wbs";
        if (nodeId) {
          state.selectedWbsNode = nodeId;
          const nodeObj = findWbsNodeInPulse(state.pulseSubTab, nodeId);
          if (nodeObj && nodeObj.wbs) {
            const wNum = Number(String(nodeObj.wbs).split(".")[0]);
            if (Number.isFinite(wNum)) state.openWbsWaves.add(wNum);
          }
          state.pendingScrollSelector = `[data-wbs-node="${CSS.escape(nodeId)}"]`;
        }
        renderPulse();
        applyPendingScrollHighlight();
        return;
      }

      const gameViewBtn = ev.target.closest("[data-game-pulse-view]");
      if (gameViewBtn) {
        state.gamePulseView = gameViewBtn.dataset.gamePulseView === "wbs" ? "wbs" : "overview";
        renderPulse();
        return;
      }

      if (ev.target.closest("#toggle-wbs-done")) {
        state.wbsHideDone = !state.wbsHideDone;
        renderPulse();
        return;
      }

      if (ev.target.closest("#toggle-wbs-critical")) {
        state.wbsCriticalOnly = !state.wbsCriticalOnly;
        renderPulse();
        return;
      }

      if (ev.target.closest("#clear-wbs-selection")) {
        state.selectedWbsNode = null;
        renderPulse();
        return;
      }

      const wbsWaveBtn = ev.target.closest("[data-toggle-wbs-wave]");
      if (wbsWaveBtn) {
        const wNum = Number(wbsWaveBtn.dataset.toggleWbsWave);
        if (state.openWbsWaves.has(wNum)) state.openWbsWaves.delete(wNum);
        else state.openWbsWaves.add(wNum);
        renderPulse();
        return;
      }

      const actionBtn = ev.target.closest("[data-action-target]");
      if (actionBtn) {
        if (actionBtn.tagName === "A") ev.preventDefault();
        navigateToTarget(actionBtn.dataset.actionTarget);
        return;
      }

      const wbsNodeEl = ev.target.closest("[data-wbs-node]");
      if (wbsNodeEl && !ev.target.closest("[data-action-target], [data-jump-wbs]")) {
        const nid = wbsNodeEl.dataset.wbsNode;
        state.selectedWbsNode = state.selectedWbsNode === nid ? null : nid;
        const g = state.views.pulse?.games?.[state.pulseSubTab];
        if (g) applyWbsChainHighlight(g, state.selectedWbsNode);
        if (wbsNodeEl.closest(".wbs-mobile-accordion")) renderPulse();
        return;
      }

      const playtestBtn = ev.target.closest("[data-open-playtest]");
      if (playtestBtn) {
        openPlaytestModal(playtestBtn.dataset.openPlaytest);
        return;
      }

      // Playtest modal controls
      if (ev.target.closest("#playtest-modal-close") || ev.target.closest("#playtest-footer-close")) {
        closeModal();
        return;
      }
      if (ev.target.closest("#playtest-submit-btn") && state.modal?.kind === "playtest") {
        const m = state.modal;
        const notes = ($("#playtest-notes-input")?.value || "").trim();
        if (m.track === "beta") {
          submitCommand({
            type: "log_playtest",
            target_id: m.game,
            target_version: "v1",
            payload: {
              game: m.game,
              track: "beta",
              status: $("#playtest-beta-status")?.value || "active",
              count: Number($("#playtest-beta-count")?.value || 0),
              open_blockers: Number($("#playtest-beta-blockers")?.value || 0),
              notes,
            },
          });
        } else {
          submitCommand({
            type: "log_playtest",
            target_id: m.game,
            target_version: "v1",
            payload: {
              game: m.game,
              track: "director",
              status: $("#playtest-status-select")?.value || "in_progress",
              build_tested: ($("#playtest-build-input")?.value || "").trim(),
              notes,
            },
          });
        }
        closeModal();
        return;
      }
      if (ev.target.closest("#playtest-signoff-btn") && state.modal?.kind === "playtest") {
        const m = state.modal;
        const notes = ($("#playtest-notes-input")?.value || "").trim() || "Director playtest signed off from mobile.";
        submitCommand({
          type: "log_playtest",
          target_id: m.game,
          target_version: "v1",
          payload: {
            game: m.game,
            track: "director",
            status: "signed_off",
            build_tested: ($("#playtest-build-input")?.value || m.buildDefault || "").trim(),
            notes,
          },
        });
        closeModal();
        return;
      }

      // PRD Decision 1-tap resolution
      const decBtn = ev.target.closest("[data-resolve-decision]");
      if (decBtn) {
        const did = decBtn.dataset.resolveDecision;
        const optId = decBtn.dataset.option;
        submitCommand({
          type: "resolve_prd_decision",
          target_id: did,
          target_version: "v1",
          payload: { decision_id: did, chosen: optId },
        });
        return;
      }

      // Pause / Resume game dispatch
      const pauseBtn = ev.target.closest("[data-toggle-game-pause]");
      if (pauseBtn) {
        const gid = pauseBtn.dataset.toggleGamePause;
        const nextPaused = pauseBtn.dataset.paused !== "1";
        submitCommand({
          type: "set_game_paused",
          target_id: gid,
          target_version: "v1",
          payload: { game: gid, paused: nextPaused },
        });
        renderPulse();
        renderReview();
        return;
      }

      // Marketing Lifecycle Stage & Controlled Spoiler Toggles
      const mktStageBtn = ev.target.closest("[data-set-mkt-game]");
      if (mktStageBtn) {
        const gkey = String(mktStageBtn.dataset.setMktGame || "").trim().toLowerCase();
        const nextStage = String(mktStageBtn.dataset.setMktStage || "").trim().toLowerCase();
        if (gkey && MARKETING_STAGE_BY_ID[nextStage]) {
          submitCommand({
            type: "SET_MARKETING_STAGE",
            target_id: gkey,
            target_version: "v1",
            payload: { game: gkey, stage: nextStage },
          });
          showToast(`${gkey.toUpperCase()} marketing → ${MARKETING_STAGE_BY_ID[nextStage].label}`);
          renderPulse();
          renderWorld();
          renderSocials();
        }
        return;
      }

      const mktDrawerBtn = ev.target.closest("[data-toggle-mkt-drawer]");
      if (mktDrawerBtn) {
        const gkey = String(mktDrawerBtn.dataset.toggleMktDrawer || "").trim().toLowerCase();
        if (state.openMarketingSpoilerGames.has(gkey)) state.openMarketingSpoilerGames.delete(gkey);
        else state.openMarketingSpoilerGames.add(gkey);
        renderSocials();
        return;
      }

      const mktSpoilerBtn = ev.target.closest("[data-toggle-mkt-spoiler]");
      if (mktSpoilerBtn) {
        const term = String(mktSpoilerBtn.dataset.toggleMktSpoiler || "").trim().toLowerCase();
        const gkey = String(mktSpoilerBtn.dataset.mktGame || "").trim().toLowerCase();
        const curStage = String(mktSpoilerBtn.dataset.mktStage || "unannounced").trim().toLowerCase();
        const wasUnlocked = mktSpoilerBtn.dataset.mktUnlocked === "1";
        if (term && gkey) {
          submitCommand({
            type: "SET_MARKETING_STAGE",
            target_id: gkey,
            target_version: "v1",
            payload: wasUnlocked
              ? { game: gkey, stage: curStage, lock_spoilers: [term] }
              : { game: gkey, stage: curStage, unlock_spoilers: [term] },
          });
          showToast(`${wasUnlocked ? "Locked" : "Released"} "${term}" for ${gkey.toUpperCase()}`);
          renderWorld();
          renderSocials();
        }
        return;
      }

      // Review hide-paused toggle
      const hidePausedBtn = ev.target.closest("[data-toggle-hide-paused]");
      if (hidePausedBtn) {
        state.hidePausedReviews = !state.hidePausedReviews;
        renderReview();
        return;
      }

      // Review filters
      const filterBtn = ev.target.closest("[data-review-filter]");
      if (filterBtn) {
        state.reviewFilter = filterBtn.dataset.reviewFilter;
        renderReview();
        return;
      }

      const revGameBtn = ev.target.closest("[data-review-game-filter]");
      if (revGameBtn) {
        state.reviewGameFilter = revGameBtn.dataset.reviewGameFilter || "all";
        renderReview();
        return;
      }

      const revSortBtn = ev.target.closest("[data-review-sort]");
      if (revSortBtn) {
        const nextSort = revSortBtn.dataset.reviewSort;
        if (nextSort === "deadline" || nextSort === "unblocks" || nextSort === "newest") {
          state.reviewSort = nextSort;
          renderReview();
        }
        return;
      }

      // Review card actions
      const inspectAtt = ev.target.closest("[data-inspect-attachment]");
      if (inspectAtt && state.views.review) {
        const itemId = inspectAtt.dataset.inspectAttachment;
        const attIdx = Number(inspectAtt.dataset.attIdx || 0);
        const norm = normalizeReviewItems(state.views.review);
        const item = norm.find((i) => i.id === itemId || i.target_id === itemId);
        const att = item && Array.isArray(item.attachments) ? item.attachments[attIdx] : null;
        if (item && att) {
          openLightboxModal({
            targetId: item.target_id,
            pinTargetId: att.asset_id || item.asset_id || item.target_id,
            altTargetIds: [item.target_id, item.id, att.asset_id, item.asset_id].filter(Boolean),
            targetType: item.target_type || "asset",
            title: `${item.title} — ${att.label || `Sheet ${attIdx + 1}`}`,
            subtitle: item.subtitle || item.provenance || "",
            generationContext: String(item.generation_context || ""),
            resubmittedAt: String(item.resubmitted_at || ""),
            versionHash: String(att.version_hash || item.version_hash || ""),
            cardVersionHash: String(item.version_hash || att.version_hash || ""),
            fullUrl: att.full_url || att.thumb_url || "",
            thumbUrl: att.thumb_url || "",
            videoUrl: att.video_url || "",
            spoilerClass: item.spoiler_class,
            basePins: item.pins,
          });
        }
        return;
      }

      const readProposalBtn = ev.target.closest("[data-read-review-proposal]");
      if (readProposalBtn && state.views.review) {
        const itemId = readProposalBtn.dataset.readReviewProposal;
        const norm = normalizeReviewItems(state.views.review);
        const item = norm.find((i) => i.id === itemId || i.target_id === itemId);
        if (item && item.draft_api_slug) {
          openReaderModal({
            targetId: item.target_id,
            targetType: "proposal",
            slug: item.draft_api_slug,
            title: item.title,
            metaBadgesHtml: `<span class="pill pill-blue">${esc(item.category)}</span><span>${esc(item.provenance)}</span>`,
            markdown: item.draft_markdown || "",
            fallbackBrief: item.subtitle || item.copy_preview || "",
          });
        }
        return;
      }

      const inspectRev = ev.target.closest("[data-inspect-review]");
      if (inspectRev) {
        inspectReviewItemById(inspectRev.dataset.inspectReview);
        return;
      }

      // A card with options is only approved by picking one of them.
      const plainApproveBtn = ev.target.closest(
        "[data-approve-with-note], #lightbox-approve-btn, #lightbox-approve-note-btn, #reader-approve-btn, #reader-approve-note-btn"
      );
      if (plainApproveBtn) {
        const choiceItem = findReviewItemByTargetOrId(plainApproveBtn.dataset.approveWithNote || state.modal?.targetId);
        if (choiceItem && choiceItem.options.length > 0) {
          showToast("Pick one of the options on the card to approve it.");
          return;
        }
      }

      const approveWithNoteBtn = ev.target.closest("[data-approve-with-note]");
      if (approveWithNoteBtn) {
        const tid = approveWithNoteBtn.dataset.approveWithNote;
        const vHash = approveWithNoteBtn.dataset.versionHash || "v1";
        const card = approveWithNoteBtn.closest(".review-card");
        const ta = card ? card.querySelector("textarea") : null;
        const note = (ta ? ta.value : getDraft(tid)).trim();
        const item = findReviewItemByTargetOrId(tid);
        if (item && item.heavy) {
          openHeavyApproveModal({ item, targetId: tid, versionHash: vHash, note, clearDraftId: tid });
          return;
        }
        state.openFeedbackIds.delete(tid);
        submitReviewApproveCommand({ targetId: tid, versionHash: vHash, note, clearDraftId: tid });
        return;
      }

      const approveOptBtn = ev.target.closest("[data-approve-option]");
      if (approveOptBtn) {
        const tid = approveOptBtn.dataset.approveOption;
        const vHash = approveOptBtn.dataset.versionHash || "v1";
        const optId = approveOptBtn.dataset.optionId || "";
        const optLabel = approveOptBtn.dataset.optionLabel || approveOptBtn.textContent.trim();
        const item = findReviewItemByTargetOrId(tid);
        const ta = state.openFeedbackIds.has(tid) ? approveOptBtn.closest(".review-card")?.querySelector("textarea") : null;
        const note = ta ? ta.value.trim() : "";
        const choice = { targetId: tid, versionHash: vHash, optionId: optId, optionLabel: optLabel, note, clearDraftId: note ? tid : "" };
        if (item && item.heavy) {
          openHeavyApproveModal({ item, ...choice });
          return;
        }
        state.openFeedbackIds.delete(tid);
        submitReviewApproveCommand(choice);
        return;
      }

      const approveRev = ev.target.closest("[data-approve-review]");
      if (approveRev) {
        const tid = approveRev.dataset.approveReview;
        const vHash = approveRev.dataset.versionHash || "v1";
        const item = findReviewItemByTargetOrId(tid);
        if (item && item.heavy) {
          openHeavyApproveModal({ item, targetId: tid, versionHash: vHash });
          return;
        }
        submitReviewApproveCommand({ targetId: tid, versionHash: vHash });
        return;
      }

      if (ev.target.closest("#heavy-approve-modal-close") || ev.target.closest("#heavy-approve-footer-close")) {
        closeModal();
        return;
      }
      if (ev.target.closest("#heavy-approve-read-btn") && state.modal?.kind === "heavy_approve") {
        const m = state.modal;
        closeModal();
        if (m.item && m.item.draft_api_slug && m.item.target_type !== "devblog") {
          openReaderModal({
            targetId: m.item.target_id,
            targetType: "proposal",
            slug: m.item.draft_api_slug,
            title: m.item.title,
            metaBadgesHtml: `<span class="pill pill-blue">${esc(m.item.category)}</span><span>${esc(m.item.provenance)}</span>`,
            markdown: m.item.draft_markdown || "",
            fallbackBrief: m.item.subtitle || m.item.copy_preview || "",
          });
        } else {
          inspectReviewItemById(m.itemId || m.targetId);
        }
        return;
      }
      if (ev.target.closest("#heavy-approve-anyway-btn") && state.modal?.kind === "heavy_approve") {
        const m = state.modal;
        state.openFeedbackIds.delete(m.targetId);
        closeModal();
        submitReviewApproveCommand({
          targetId: m.targetId,
          versionHash: m.versionHash,
          optionId: m.optionId,
          optionLabel: m.optionLabel,
          note: m.note,
          clearDraftId: m.clearDraftId,
        });
        return;
      }

      const toggleFb = ev.target.closest("[data-toggle-feedback]");
      if (toggleFb) {
        const tid = toggleFb.dataset.toggleFeedback;
        if (state.openFeedbackIds.has(tid)) state.openFeedbackIds.delete(tid);
        else {
          state.openFeedbackIds.add(tid);
          state.openDeferIds.delete(tid);
        }
        renderReview();
        return;
      }

      const toggleDefer = ev.target.closest("[data-toggle-defer]");
      if (toggleDefer) {
        const tid = toggleDefer.dataset.toggleDefer;
        if (state.openDeferIds.has(tid)) state.openDeferIds.delete(tid);
        else {
          state.openDeferIds.add(tid);
          state.openFeedbackIds.delete(tid);
          if (!state.deferSelectedDays.has(tid)) state.deferSelectedDays.set(tid, 3);
        }
        renderReview();
        return;
      }

      const deferChoiceBtn = ev.target.closest("[data-defer-choice]");
      if (deferChoiceBtn) {
        const tid = deferChoiceBtn.dataset.deferChoice;
        const days = Number(deferChoiceBtn.dataset.deferDays || 3);
        state.deferSelectedDays.set(tid, [1, 3, 7].includes(days) ? days : 3);
        renderReview();
        return;
      }

      const confirmDeferBtn = ev.target.closest("[data-confirm-defer]");
      if (confirmDeferBtn) {
        const tid = confirmDeferBtn.dataset.confirmDefer;
        const vHash = confirmDeferBtn.dataset.versionHash || "v1";
        const days = state.deferSelectedDays.get(tid) || 3;
        const until = confirmDeferBtn.dataset.deferUntil || computeDeferUntilDate(days);
        state.openDeferIds.delete(tid);
        state.deferSelectedDays.delete(tid);
        submitCommand({
          type: "DEFER",
          target_id: tid,
          target_version: vHash,
          payload: { until },
        });
        return;
      }

      const sendBackBtn = ev.target.closest("[data-send-back]");
      if (sendBackBtn) {
        const tid = sendBackBtn.dataset.sendBack;
        const vHash = sendBackBtn.dataset.versionHash || "v1";
        const pinCount = Math.max(0, Number(sendBackBtn.dataset.pinCount || 0));
        const card = sendBackBtn.closest(".review-card");
        const ta = card ? card.querySelector("textarea") : null;
        const note = resolveSendBackNote(ta ? ta.value : getDraft(tid), pinCount);
        if (!note) {
          showToast("Add a quick note or drop a pin before sending back");
          if (ta) ta.focus();
          return;
        }
        state.openFeedbackIds.delete(tid);
        submitCommand({
          type: "REQUEST_CHANGES",
          target_id: tid,
          target_version: vHash,
          payload: { note, version_hash: vHash, ...(pinCount > 0 ? { pin_count: pinCount } : {}) },
          clearDraftId: tid,
        });
        return;
      }

      // World: Scene & Cast inspection
      const worldScene = ev.target.closest("[data-inspect-world-scene]");
      if (worldScene) {
        const tid = worldScene.dataset.inspectWorldScene;
        const scenes = (state.views.world && (state.views.world.story_sequence_game1 || state.views.world.story_sequence || state.views.world.scene_art)) || [];
        const sc = scenes.find((s, i) => String(s.target_id || s.id || `asset:${s.repo_path || s.filename || i}`) === tid);
        if (sc) {
          const scAssetId = sc.asset_id || (sc.id ? `asset:Studio/canon/story_art/game1/${sc.id}.png` : tid);
          openLightboxModal({
            targetId: tid,
            pinTargetId: scAssetId || tid,
            altTargetIds: [tid, sc.id, scAssetId].filter(Boolean),
            targetType: "asset",
            title: sc.beat_label || sc.title || sc.filename || "Story Scene",
            subtitle: sc.subtitle || sc.repo_path || "",
            fullUrl: sc.full_url || sc.thumb_url || "",
            thumbUrl: sc.thumb_url || "",
            spoilerClass: sc.is_spoiler || String(sc.spoiler_class || "").includes("internal") ? "Internal" : "Window A",
            basePins: Array.isArray(sc.pins) ? sc.pins : [],
          });
        }
        return;
      }

      const inspectCastStageBtn = ev.target.closest("[data-inspect-cast-stage]");
      if (inspectCastStageBtn && state.modal?.kind === "cast") {
        const stg = inspectCastStageBtn.dataset.inspectCastStage;
        const ch = findWorldCast(state.modal.charId);
        if (ch && stg) openCastStageInLightbox(ch, stg);
        return;
      }

      const worldCast = ev.target.closest("[data-inspect-world-cast]");
      if (worldCast) {
        const cid = worldCast.dataset.inspectWorldCast;
        const stg = worldCast.dataset.stage || "s1";
        openCastModal(cid, stg);
        return;
      }

      // Character Stage Inspector Modal controls
      const castStageBtn = ev.target.closest("[data-cast-stage]");
      if (castStageBtn && state.modal?.kind === "cast") {
        const nextStage = castStageBtn.dataset.castStage;
        if (nextStage && nextStage !== state.modal.stage) {
          pauseCastVideos();
          state.modal.stage = nextStage;
          state.modal.feedbackOpen = false;
          state.modal.openAnimFeedbackId = null;
          renderCastModal();
        }
        return;
      }

      if (ev.target.closest("#cast-modal-close") || ev.target.closest("#cast-modal-footer-close")) {
        closeModal();
        return;
      }
      if (ev.target.closest("#cast-zoom-reset")) {
        resetCastZoomTransform();
        return;
      }
      if (ev.target.closest("#cast-approve-btn") && state.modal?.kind === "cast") {
        const targetId = `cast:${state.modal.charId}:${state.modal.stage}`;
        submitCommand({
          type: "APPROVE",
          target_id: targetId,
          target_version: "v1",
          payload: { decision: "approved", target_type: "character_stage", character_id: state.modal.charId, stage: state.modal.stage },
        });
        return;
      }
      if (ev.target.closest("#cast-flag-btn") && state.modal?.kind === "cast") {
        state.modal.feedbackOpen = !state.modal.feedbackOpen;
        renderCastModalFooter();
        return;
      }
      if (ev.target.closest("#cast-send-back-btn") && state.modal?.kind === "cast") {
        const targetId = `cast:${state.modal.charId}:${state.modal.stage}`;
        const ta = $("#cast-feedback-input");
        const stagePins = getPinsForAsset({
          targetId,
          pinTargetId: targetId,
          altTargetIds: [targetId],
          basePins: [],
        });
        const note = resolveSendBackNote(ta ? ta.value : getDraft(targetId), stagePins);
        if (!note) {
          showToast("Write a brief note or drop a pin before sending back");
          if (ta) ta.focus();
          return;
        }
        state.modal.feedbackOpen = false;
        submitCommand({
          type: "REQUEST_CHANGES",
          target_id: targetId,
          target_version: "v1",
          payload: {
            note,
            target_type: "character_stage",
            character_id: state.modal.charId,
            stage: state.modal.stage,
            ...(stagePins.length > 0 ? { pin_count: stagePins.length } : {}),
          },
          clearDraftId: targetId,
        });
        return;
      }

      const animApproveBtn = ev.target.closest("[data-cast-anim-approve]");
      if (animApproveBtn && state.modal?.kind === "cast") {
        const animId = animApproveBtn.dataset.castAnimApprove;
        submitCommand({
          type: "APPROVE",
          target_id: `cast:${state.modal.charId}:s3:${animId}`,
          target_version: "v1",
          payload: { decision: "approved", target_type: "animation_clip", character_id: state.modal.charId, clip_id: animId },
        });
        return;
      }

      const inspectAnimBtn = ev.target.closest("[data-inspect-cast-anim]");
      if (inspectAnimBtn && state.modal?.kind === "cast") {
        const animId = inspectAnimBtn.dataset.inspectCastAnim;
        const ch = findWorldCast(state.modal.charId);
        const stages = ch ? getCastStages(ch) : null;
        const anim = stages && Array.isArray(stages.s3?.animations) ? stages.s3.animations.find((a) => String(a.id) === String(animId)) : null;
        if (ch && anim && anim.video_url) {
          pauseCastVideos();
          const clipTargetId = `cast:${ch.id}:s3:${anim.id}`;
          openLightboxModal({
            targetId: clipTargetId,
            pinTargetId: clipTargetId,
            altTargetIds: [clipTargetId, anim.id],
            targetType: "animation_clip",
            title: `${ch.name || ch.id} · ${anim.name}`,
            subtitle: anim.notes || "Stage 3 Motion Clip",
            videoUrl: anim.video_url,
            thumbUrl: anim.poster_url || "",
            spoilerClass: ch.spoiler_safe === false ? "Internal" : "Window A",
            basePins: Array.isArray(anim.pins) ? anim.pins : [],
            returnToCast: { charId: ch.id, stage: "s3" },
          });
        }
        return;
      }

      const animFlagBtn = ev.target.closest("[data-cast-anim-flag]");
      if (animFlagBtn && state.modal?.kind === "cast") {
        const animId = animFlagBtn.dataset.castAnimFlag;
        state.modal.openAnimFeedbackId = state.modal.openAnimFeedbackId === animId ? null : animId;
        renderCastModal();
        return;
      }

      const animSendBtn = ev.target.closest("[data-cast-anim-send]");
      if (animSendBtn && state.modal?.kind === "cast") {
        const animId = animSendBtn.dataset.castAnimSend;
        const clipTargetId = `cast:${state.modal.charId}:s3:${animId}`;
        const card = animSendBtn.closest(".anim-card");
        const ta = card ? card.querySelector("textarea") : null;
        const clipPins = getPinsForAsset({
          targetId: clipTargetId,
          pinTargetId: clipTargetId,
          altTargetIds: [clipTargetId, animId],
          basePins: [],
        });
        const note = resolveSendBackNote(ta ? ta.value : getDraft(clipTargetId), clipPins);
        if (!note) {
          showToast("Add a quick note or drop a pin before sending back");
          if (ta) ta.focus();
          return;
        }
        state.modal.openAnimFeedbackId = null;
        submitCommand({
          type: "REQUEST_CHANGES",
          target_id: clipTargetId,
          target_version: "v1",
          payload: {
            note,
            target_type: "animation_clip",
            character_id: state.modal.charId,
            clip_id: animId,
            ...(clipPins.length > 0 ? { pin_count: clipPins.length } : {}),
          },
          clearDraftId: clipTargetId,
        });
        return;
      }

      if (ev.target.closest("#cast-prioritize-s3-btn") && state.modal?.kind === "cast") {
        const ch = findWorldCast(state.modal.charId);
        const cname = ch ? ch.name : state.modal.charId;
        const gameLbl = (ch && Array.isArray(ch.games) && ch.games[0]) || "Studio-Wide";
        submitCommand({
          type: "PIN_PRIORITY",
          target_id: "director-priority",
          target_version: "v1",
          payload: {
            title: `Prioritize Stage 3 Rigging: ${cname}`,
            game: gameLbl,
            character_id: state.modal.charId,
          },
        });
        return;
      }

      const bucketBtn = ev.target.closest("[data-story-bucket]");
      if (bucketBtn) {
        state.storyBucket = bucketBtn.dataset.storyBucket;
        renderWorld();
        return;
      }

      const openPrdBtn = ev.target.closest("[data-open-prd]");
      if (openPrdBtn) {
        openPrdBySlug(openPrdBtn.dataset.openPrd);
        return;
      }

      const worldGameBtn = ev.target.closest("[data-world-game-filter]");
      if (worldGameBtn) {
        state.worldGameFilter = worldGameBtn.dataset.worldGameFilter;
        renderWorld();
        return;
      }

      const assetFilterBtn = ev.target.closest("[data-asset-filter]");
      if (assetFilterBtn) {
        state.assetReuseFilter = assetFilterBtn.dataset.assetFilter;
        renderWorld();
        return;
      }

      const assetKindBtn = ev.target.closest("[data-asset-kind]");
      if (assetKindBtn) {
        state.assetKindFilter = assetKindBtn.dataset.assetKind;
        renderWorld();
        return;
      }

      const toggleAssetBtn = ev.target.closest("[data-toggle-asset-use]");
      if (toggleAssetBtn) {
        const assetId = toggleAssetBtn.dataset.toggleAssetUse;
        const slot = toggleAssetBtn.dataset.slot;
        const isLocked = toggleAssetBtn.dataset.locked === "1";
        if (isLocked) {
          showToast("Spoiler-locked: cannot mark for public store/card/social use");
          return;
        }
        const items = (state.views.world && state.views.world.asset_usage_items) || [];
        const asset = items.find((a) => String(a.id) === String(assetId));
        if (!asset || !slot) return;
        const { uses } = getEffectiveAssetUses(asset);
        const currentVal = Boolean(uses[slot]);
        if (!currentVal && !isEffectiveAssetSpoilerSafe(asset) && PUBLIC_ASSET_SLOTS.has(slot)) {
          showToast("Spoiler-locked: advance game marketing stage or unlock asset first");
          return;
        }
        submitCommand({
          type: "toggle_asset_use",
          target_id: asset.id,
          target_version: "v1",
          payload: {
            asset_id: asset.id,
            slot,
            value: !currentVal,
          },
        });
        return;
      }

      // Socials actions
      const copyBtn = ev.target.closest("[data-copy-reply]");
      if (copyBtn) {
        const cid = copyBtn.dataset.copyReply;
        const comment = normalizeComments(state.views.socials).find((c) => c.id === cid);
        if (comment && comment.suggested_reply) {
          copyText(comment.suggested_reply, "Copied!");
        }
        return;
      }

      const markBtn = ev.target.closest("[data-mark-replied]");
      if (markBtn) {
        const cid = markBtn.dataset.markReplied;
        submitCommand({
          type: "MARK_REPLIED",
          target_id: cid,
          target_version: "v1",
          payload: { replied: true },
        });
        return;
      }

      if (ev.target.closest("#toggle-replied-btn")) {
        state.showRepliedComments = !state.showRepliedComments;
        renderSocials();
        return;
      }

      const socialDecision = ev.target.closest("[data-social-decision]");
      if (socialDecision) {
        const hold = socialDecision.dataset.socialDecision === "hold";
        submitCommand({
          type: "COMMENT",
          target_id: socialDecision.dataset.pid,
          target_version: "v1",
          payload: { decision: hold ? "hold" : "release", target_type: "social_post", note: hold ? "Brandon put this on hold." : "" },
        });
        return;
      }

      const socialAsk = ev.target.closest("[data-social-ask]");
      if (socialAsk) {
        const pid = socialAsk.dataset.socialAsk;
        state.socialAsk = state.socialAsk === pid ? null : pid;
        renderSocials();
        const box = state.socialAsk && $(`[data-draft-id="social:${CSS.escape(pid)}"]`);
        if (box) box.focus();
        return;
      }

      const socialSend = ev.target.closest("[data-social-send]");
      if (socialSend) {
        const pid = socialSend.dataset.socialSend;
        const box = $(`[data-draft-id="social:${CSS.escape(pid)}"]`);
        const note = String(box ? box.value : getDraft(`social:${pid}`)).trim();
        if (!note) {
          showToast("Say what should change first");
          if (box) box.focus();
          return;
        }
        state.socialAsk = null;
        submitCommand({
          type: "REQUEST_CHANGES",
          target_id: pid,
          target_version: "v1",
          payload: { note, target_type: "social_post" },
          clearDraftId: `social:${pid}`,
        });
        return;
      }

      const readSocialDay = ev.target.closest("[data-read-social-day]");
      if (readSocialDay) {
        const pid = readSocialDay.dataset.readSocialDay;
        const queue = normalizeSocialCalendar(state.views.socials);
        const post = queue.find((p) => String(p.id) === pid);
        if (post) {
          openReaderModal({
            targetId: String(post.id),
            targetType: "social_post",
            slug: "",
            title: `Day ${post.day || post.n || ""}: ${post.title}`,
            metaBadgesHtml: `<span class="pill pill-blue">${esc(post.scheduled_for || "")}</span><span class="pill ${post.isLive || post.isApproved ? "pill-green" : "pill-amber"}">${esc(post.status)}</span>`,
            markdown: post.devlog_body || post.body || "",
            fallbackBrief: post.body || "",
          });
        }
        return;
      }

      const openDevblog = ev.target.closest("[data-open-devblog]");
      if (openDevblog) {
        openDevlogBySlug(openDevblog.dataset.openDevblog, openDevblog.dataset.devblogId || "");
        return;
      }

      // QA actions
      const qaAreaBtn = ev.target.closest("[data-toggle-qa-area]");
      if (qaAreaBtn) {
        const gid = qaAreaBtn.dataset.toggleQaArea;
        if (state.openQaAreas.has(gid)) state.openQaAreas.delete(gid);
        else state.openQaAreas.add(gid);
        renderQa();
        return;
      }

      const qaNoteBtn = ev.target.closest("[data-toggle-qa-note]");
      if (qaNoteBtn) {
        const qid = qaNoteBtn.dataset.toggleQaNote;
        if (state.openQaNotes.has(qid)) state.openQaNotes.delete(qid);
        else state.openQaNotes.add(qid);
        renderQa();
        return;
      }

      const qaVoteBtn = ev.target.closest("[data-qa-vote]");
      if (qaVoteBtn) {
        const qid = qaVoteBtn.dataset.qaVote;
        const vote = qaVoteBtn.dataset.vote;
        const itemEl = qaVoteBtn.closest(".qa-item");
        const ta = itemEl ? itemEl.querySelector("textarea") : null;
        const note = (ta ? ta.value : getDraft("qa:" + qid)).trim();
        submitCommand({
          type: "QA_VOTE",
          target_id: qid,
          target_version: "v1",
          payload: { vote, ...(note ? { note } : {}) },
          clearDraftId: "qa:" + qid,
        });
        return;
      }

      const workStatusBtn = ev.target.closest("[data-work-status-btn]");
      if (workStatusBtn) {
        const wid = workStatusBtn.dataset.workStatusBtn;
        const nextSt = workStatusBtn.dataset.nextStatus;
        if (nextSt === "done") {
          openWorkDoneModal(wid);
          return;
        }
        submitCommand({
          type: "update_work_item",
          target_id: wid,
          target_version: "v1",
          payload: { item_id: wid, status: nextSt },
        });
        return;
      }

      if (ev.target.closest("#work-done-modal-close") || ev.target.closest("#work-done-footer-close")) {
        closeModal();
        return;
      }
      if (ev.target.closest("#work-done-confirm-btn") && state.modal?.kind === "work_done") {
        const m = state.modal;
        const inputEl = $("#work-done-evidence-input");
        const evidence = String(inputEl ? inputEl.value : m.evidence || "").trim();
        if (!isWorkDoneEvidenceValid(evidence)) return;
        const wid = m.workId;
        closeModal();
        submitCommand({
          type: "update_work_item",
          target_id: wid,
          target_version: "v1",
          payload: { item_id: wid, status: "done", evidence },
          clearDraftId: "work-done:" + wid,
        });
        return;
      }

      // Lightbox controls
      if (ev.target.closest("#lightbox-close-btn") || ev.target.closest("#lightbox-footer-close")) {
        closeModal();
        return;
      }
      if (ev.target.closest("#lb-zoom-fit") && state.modal?.kind === "lightbox") {
        fitLightboxToStage();
        return;
      }
      if (ev.target.closest("#lb-zoom-1x") && state.modal?.kind === "lightbox") {
        centerLightboxAtScale(1, "1x");
        return;
      }
      if (ev.target.closest("#lb-zoom-2x") && state.modal?.kind === "lightbox") {
        centerLightboxAtScale(2, "2x");
        return;
      }
      if (ev.target.closest("#lb-zoom-3x") && state.modal?.kind === "lightbox") {
        centerLightboxAtScale(3, "3x");
        return;
      }
      if (ev.target.closest("#lb-zoom-out") && state.modal?.kind === "lightbox") {
        zoomLightboxByFactor(1 / 1.25);
        return;
      }
      if (ev.target.closest("#lb-zoom-in") && state.modal?.kind === "lightbox") {
        zoomLightboxByFactor(1.25);
        return;
      }
      if (ev.target.closest("#lb-vid-play") && state.modal?.kind === "lightbox" && state.modal.mediaType === "video") {
        const vid = $("#lightbox-video");
        if (vid) {
          if (vid.paused) vid.play().catch(() => {});
          else vid.pause();
        }
        return;
      }
      if (ev.target.closest("#lb-vid-step-back") && state.modal?.kind === "lightbox" && state.modal.mediaType === "video") {
        const vid = $("#lightbox-video");
        if (vid) {
          vid.pause();
          vid.currentTime = Math.max(0, (vid.currentTime || 0) - 1 / 30);
          syncVideoLightboxUi();
        }
        return;
      }
      if (ev.target.closest("#lb-vid-step-fwd") && state.modal?.kind === "lightbox" && state.modal.mediaType === "video") {
        const vid = $("#lightbox-video");
        if (vid) {
          vid.pause();
          const dur = Number.isFinite(vid.duration) ? vid.duration : Infinity;
          vid.currentTime = Math.min(dur, (vid.currentTime || 0) + 1 / 30);
          syncVideoLightboxUi();
        }
        return;
      }
      const seekPinBtn = ev.target.closest("[data-seek-pin]");
      if (seekPinBtn && state.modal?.kind === "lightbox" && state.modal.mediaType === "video") {
        const pid = seekPinBtn.dataset.seekPin;
        const pinObj = getActiveLightboxPins().find((p) => p.id === pid);
        if (pinObj) {
          state.modal.pinsTrayOpen = true;
          seekLightboxVideoAndPulsePin(pinObj);
          renderLightboxFooter();
        }
        return;
      }
      const timelineTrack = ev.target.closest("#lb-timeline-track");
      if (timelineTrack && !ev.target.closest("[data-seek-pin]") && state.modal?.kind === "lightbox" && state.modal.mediaType === "video") {
        const vid = $("#lightbox-video");
        if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
          const rect = timelineTrack.getBoundingClientRect();
          if (rect.width > 0) {
            const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
            vid.pause();
            vid.currentTime = ratio * vid.duration;
            syncVideoLightboxUi();
          }
        }
        return;
      }
      if (ev.target.closest("#lb-pin-mode-btn") && state.modal?.kind === "lightbox") {
        state.modal.pinMode = !state.modal.pinMode;
        if (!state.modal.pinMode && state.modal.draftPin) {
          state.modal.draftPin = null;
          renderLightboxPins();
          renderPinPopover();
        }
        updateLightboxToolbarUi();
        return;
      }
      if (ev.target.closest("#lb-pin-cancel-btn") && state.modal?.kind === "lightbox") {
        state.modal.draftPin = null;
        renderLightboxPins();
        renderPinPopover();
        return;
      }
      if (ev.target.closest("#lb-brief-toggle") && state.modal?.kind === "lightbox") {
        state.modal.briefOpen = !state.modal.briefOpen;
        const drawer = $("#lightbox-brief-drawer");
        const toggle = $("#lb-brief-toggle");
        if (drawer) drawer.classList.toggle("hidden", !state.modal.briefOpen);
        if (toggle) {
          toggle.setAttribute("aria-expanded", state.modal.briefOpen ? "true" : "false");
          toggle.textContent = state.modal.briefOpen ? "📄 Brief ▾" : "📄 Brief ▸";
        }
        requestAnimationFrame(() => fitLightboxToStage());
        return;
      }
      if (ev.target.closest("#lb-pins-tray-toggle") && state.modal?.kind === "lightbox") {
        state.modal.pinsTrayOpen = !state.modal.pinsTrayOpen;
        renderLightboxFooter();
        requestAnimationFrame(() => fitLightboxToStage());
        return;
      }
      if (ev.target.closest("#lightbox-note-toggle-btn") && state.modal?.kind === "lightbox") {
        state.modal.feedbackOpen = !state.modal.feedbackOpen;
        renderLightboxFooter();
        requestAnimationFrame(() => fitLightboxToStage());
        return;
      }
      const selectPinBtn = ev.target.closest("[data-select-pin]");
      if (selectPinBtn && state.modal?.kind === "lightbox") {
        const pid = selectPinBtn.dataset.selectPin;
        const pins = getActiveLightboxPins();
        const pinObj = pins.find((p) => p.id === pid);
        state.modal.selectedPinId = pid;
        state.modal.pinsTrayOpen = true;
        if (pinObj && state.modal.mediaType === "video") {
          seekLightboxVideoAndPulsePin(pinObj);
          renderLightboxFooter();
        } else {
          renderLightboxPins();
          renderLightboxFooter();
          if (pinObj && selectPinBtn.closest("#lb-pins-tray-list")) {
            focusLightboxOnPin(pinObj);
          }
        }
        const escPid = typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(pid) : pid.replace(/"/g, '\\"');
        const trayRow = document.querySelector(`#lb-pins-tray-list [data-select-pin="${escPid}"]`);
        if (trayRow) trayRow.scrollIntoView({ block: "nearest", behavior: "smooth" });
        return;
      }
      if (ev.target.closest("#lightbox-approve-btn") && state.modal?.kind === "lightbox") {
        const tid = state.modal.targetId;
        const vHash = state.modal.cardVersionHash || state.modal.versionHash || "v1";
        const tType = state.modal.targetType;
        if (!state.modal.returnToCast) closeModal();
        submitCommand({
          type: "APPROVE",
          target_id: tid,
          target_version: vHash,
          payload: { decision: "approved", target_type: tType, version_hash: vHash },
        });
        return;
      }
      if (ev.target.closest("#lightbox-flag-btn") && state.modal?.kind === "lightbox") {
        const pins = getActiveLightboxPins();
        if (pins.length > 0 && !state.modal.feedbackOpen) {
          const tid = state.modal.targetId;
          const vHash = state.modal.cardVersionHash || state.modal.versionHash || "v1";
          const tType = state.modal.targetType;
          const note = resolveSendBackNote(getDraft(tid), pins);
          if (!state.modal.returnToCast) closeModal();
          submitCommand({
            type: "REQUEST_CHANGES",
            target_id: tid,
            target_version: vHash,
            payload: { note, target_type: tType, version_hash: vHash, pin_count: pins.length },
            clearDraftId: tid,
          });
          return;
        }
        state.modal.feedbackOpen = !state.modal.feedbackOpen;
        renderLightboxFooter();
        requestAnimationFrame(() => fitLightboxToStage());
        return;
      }
      if (ev.target.closest("#lb-queue-prev") && state.modal?.kind === "lightbox") {
        navigateReviewQueue(-1);
        return;
      }
      if (ev.target.closest("#lb-queue-next") && state.modal?.kind === "lightbox") {
        navigateReviewQueue(1);
        return;
      }
      if (ev.target.closest("#lb-compare-btn") && state.modal?.kind === "lightbox" && state.modal.compareRef) {
        state.modal.compareOpen = !state.modal.compareOpen;
        const stageEl = $("#lightbox-stage");
        const pane = $("#lb-compare-pane");
        const btn = $("#lb-compare-btn");
        if (state.modal.compareOpen) {
          const ref = state.modal.compareRef;
          const img = $("#lb-compare-img");
          const lbl = $("#lb-compare-label");
          if (img) img.src = ref.full_url || ref.thumb_url || "";
          if (lbl) lbl.textContent = ref.label || "Reference";
        }
        if (stageEl) stageEl.classList.toggle("is-comparing", state.modal.compareOpen);
        if (pane) pane.classList.toggle("hidden", !state.modal.compareOpen);
        if (btn) {
          btn.classList.toggle("is-active", state.modal.compareOpen);
          btn.setAttribute("aria-pressed", state.modal.compareOpen ? "true" : "false");
        }
        requestAnimationFrame(() => fitLightboxToStage());
        return;
      }
      const attDecBtn = ev.target.closest("[data-lb-att-decision]");
      if (attDecBtn && state.modal?.kind === "lightbox") {
        const key = attDecBtn.dataset.lbAttKey;
        const val = attDecBtn.dataset.lbAttDecision;
        if (key && val) {
          state.modal.attachmentDecisions = state.modal.attachmentDecisions || {};
          if (state.modal.attachmentDecisions[key] === val) delete state.modal.attachmentDecisions[key];
          else state.modal.attachmentDecisions[key] = val;
          renderLightboxFooter();
        }
        return;
      }
      if (ev.target.closest("#lightbox-approve-note-btn") && state.modal?.kind === "lightbox") {
        const ta = $("#lightbox-feedback-input");
        const tid = state.modal.targetId;
        const vHash = state.modal.cardVersionHash || state.modal.versionHash || "v1";
        const tType = state.modal.targetType;
        const attDecs = state.modal.attachmentDecisions || {};
        const attNote = formatAttachmentDecisionsNote(attDecs);
        const note = [ta ? ta.value.trim() : getDraft(tid).trim(), attNote].filter(Boolean).join("\n");
        state.modal.feedbackOpen = false;
        if (!state.modal.returnToCast) closeModal();
        submitCommand({
          type: "APPROVE",
          target_id: tid,
          target_version: vHash,
          payload: {
            decision: "approved",
            target_type: tType,
            version_hash: vHash,
            ...(note ? { note } : {}),
            ...(Object.keys(attDecs).length ? { attachment_decisions: attDecs } : {}),
          },
          clearDraftId: tid,
        });
        return;
      }
      if (ev.target.closest("#lightbox-send-back-btn") && state.modal?.kind === "lightbox") {
        const ta = $("#lightbox-feedback-input");
        const tid = state.modal.targetId;
        const vHash = state.modal.cardVersionHash || state.modal.versionHash || "v1";
        const tType = state.modal.targetType;
        const pins = getActiveLightboxPins();
        const attDecs = state.modal.attachmentDecisions || {};
        const attNote = formatAttachmentDecisionsNote(attDecs);
        const baseNote = resolveSendBackNote(ta ? ta.value : getDraft(tid), pins);
        const note = [baseNote, attNote].filter(Boolean).join("\n");
        if (!note) {
          showToast("Write a brief note, mark an attachment, or drop a pin before sending back");
          if (ta) ta.focus();
          return;
        }
        state.modal.feedbackOpen = false;
        if (!state.modal.returnToCast) closeModal();
        submitCommand({
          type: "REQUEST_CHANGES",
          target_id: tid,
          target_version: vHash,
          payload: {
            note,
            target_type: tType,
            version_hash: vHash,
            ...(pins.length > 0 ? { pin_count: pins.length } : {}),
            ...(Object.keys(attDecs).length ? { attachment_decisions: attDecs } : {}),
          },
          clearDraftId: tid,
        });
        return;
      }

      // Reader controls
      if (ev.target.closest("#reader-queue-prev") && state.modal?.kind === "reader") {
        navigateReviewQueue(-1);
        return;
      }
      if (ev.target.closest("#reader-queue-next") && state.modal?.kind === "reader") {
        navigateReviewQueue(1);
        return;
      }
      if (ev.target.closest("#reader-toc-btn") && state.modal?.kind === "reader") {
        state.modal.tocOpen = !state.modal.tocOpen;
        const tocEl = $("#reader-toc");
        if (tocEl) tocEl.classList.toggle("hidden", !state.modal.tocOpen);
        return;
      }
      if (ev.target.closest("#reader-diff-btn") && state.modal?.kind === "reader" && state.modal.prevMarkdown) {
        const scrollEl = $("#reader-scroll");
        const prevTop = scrollEl ? scrollEl.scrollTop : 0;
        state.modal.diffMode = !state.modal.diffMode;
        const btn = $("#reader-diff-btn");
        if (btn) btn.classList.toggle("btn-amber", state.modal.diffMode);
        renderReaderBodyContent();
        if (scrollEl) scrollEl.scrollTop = prevTop;
        return;
      }
      const tocJump = ev.target.closest("[data-toc-jump]");
      if (tocJump && state.modal?.kind === "reader") {
        const idx = tocJump.dataset.tocJump;
        const targetH = $(`#reader-body [data-toc-idx="${idx}"]`);
        const scrollEl = $("#reader-scroll");
        if (targetH && scrollEl) {
          const sr = scrollEl.getBoundingClientRect();
          const hr = targetH.getBoundingClientRect();
          scrollEl.scrollTo({ top: Math.max(0, scrollEl.scrollTop + (hr.top - sr.top) - 16), behavior: "smooth" });
        }
        return;
      }
      const pinBlockBtn = ev.target.closest("[data-pin-block]");
      if (pinBlockBtn && state.modal?.kind === "reader") {
        const scrollEl = $("#reader-scroll");
        const prevTop = scrollEl ? scrollEl.scrollTop : 0;
        const bIdx = Number(pinBlockBtn.dataset.pinBlock);
        const blockEl = pinBlockBtn.closest("[data-block-idx]");
        const rawTxt = blockEl ? String(blockEl.textContent || "").replace(/💬/g, "").trim() : "";
        let heading = "";
        const bodyEl = $("#reader-body");
        if (bodyEl && blockEl) {
          const allH = Array.from(bodyEl.querySelectorAll("h1, h2, h3"));
          for (const h of allH) {
            if (h.compareDocumentPosition(blockEl) & Node.DOCUMENT_POSITION_FOLLOWING) {
              heading = String(h.textContent || "").replace(/💬/g, "").trim();
            }
          }
        }
        const pins = getReaderInlinePins(state.modal.targetId);
        const newPin = {
          id: `cpin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          blockIdx: bIdx,
          heading: heading.slice(0, 60),
          quote: rawTxt.replace(/\s+/g, " ").slice(0, 140),
          note: "",
        };
        pins.push(newPin);
        setReaderInlinePins(state.modal.targetId, pins);
        pinBlockBtn.classList.add("has-pin");
        state.modal.feedbackOpen = true;
        renderReaderFooter();
        if (scrollEl) scrollEl.scrollTop = prevTop;
        const noteInp = $(`[data-inline-pin-note="${newPin.id}"]`);
        if (noteInp) {
          try { noteInp.focus({ preventScroll: true }); } catch { noteInp.focus(); }
        }
        if (scrollEl) scrollEl.scrollTop = prevTop;
        return;
      }
      const jumpPinBtn = ev.target.closest("[data-jump-inline-pin]");
      if (jumpPinBtn && state.modal?.kind === "reader") {
        const pid = jumpPinBtn.dataset.jumpInlinePin;
        const pin = getReaderInlinePins(state.modal.targetId).find((p) => p.id === pid);
        const scrollEl = $("#reader-scroll");
        const blockEl = pin ? $(`#reader-body [data-block-idx="${pin.blockIdx}"]`) : null;
        if (blockEl && scrollEl) {
          const sr = scrollEl.getBoundingClientRect();
          const br = blockEl.getBoundingClientRect();
          scrollEl.scrollTo({ top: Math.max(0, scrollEl.scrollTop + (br.top - sr.top) - 48), behavior: "smooth" });
          blockEl.classList.remove("reader-anchor-hit");
          void blockEl.offsetWidth;
          blockEl.classList.add("reader-anchor-hit");
          setTimeout(() => blockEl.classList.remove("reader-anchor-hit"), 2200);
        }
        return;
      }
      const delPinBtn = ev.target.closest("[data-del-inline-pin]");
      if (delPinBtn && state.modal?.kind === "reader") {
        const pid = delPinBtn.dataset.delInlinePin;
        const nextPins = getReaderInlinePins(state.modal.targetId).filter((p) => p.id !== pid);
        setReaderInlinePins(state.modal.targetId, nextPins);
        renderReaderFooter();
        return;
      }
      if (ev.target.closest("#reader-close-btn") || ev.target.closest("#reader-footer-close")) {
        closeModal();
        return;
      }
      if (ev.target.closest("#reader-copy-btn") && state.modal?.kind === "reader") {
        copyText(state.modal.markdown || $("#reader-body")?.textContent || "", "Copied article!");
        return;
      }
      if (ev.target.closest("#reader-approve-btn") && state.modal?.kind === "reader") {
        const tid = state.modal.targetId;
        const tType = state.modal.targetType || "devblog";
        closeModal();
        submitCommand({
          type: "APPROVE",
          target_id: tid,
          target_version: "v1",
          payload: { decision: "approved", target_type: tType },
        });
        return;
      }
      if (ev.target.closest("#reader-edit-btn") && state.modal?.kind === "reader") {
        const scrollEl = $("#reader-scroll");
        const prevScrollTop = scrollEl ? scrollEl.scrollTop : 0;
        state.modal.feedbackOpen = !state.modal.feedbackOpen;
        renderReaderFooter();
        if (scrollEl) scrollEl.scrollTop = prevScrollTop;
        if (state.modal.feedbackOpen) {
          const ta = $("#reader-feedback-input");
          if (ta) {
            try {
              ta.focus({ preventScroll: true });
            } catch {
              ta.focus();
            }
          }
          if (scrollEl) scrollEl.scrollTop = prevScrollTop;
        }
        return;
      }
      if (ev.target.closest("#reader-quote-btn") && state.modal?.kind === "reader") {
        const ta = $("#reader-feedback-input");
        const scrollEl = $("#reader-scroll");
        const bodyEl = $("#reader-body");
        if (!ta) return;
        const prevScrollTop = scrollEl ? scrollEl.scrollTop : 0;
        let snippet = "";
        const sel = window.getSelection ? String(window.getSelection().toString() || "").trim() : "";
        if (sel) {
          snippet = `> "${sel.replace(/\s+/g, " ").slice(0, 280)}"\n- `;
        } else if (scrollEl && bodyEl) {
          const headings = Array.from(bodyEl.querySelectorAll("h1, h2, h3"));
          const scrollRect = scrollEl.getBoundingClientRect();
          let currentHeading = "";
          for (const h of headings) {
            if (h.getBoundingClientRect().top <= scrollRect.top + 80) {
              currentHeading = h.textContent.trim();
            } else {
              break;
            }
          }
          snippet = currentHeading ? `[${currentHeading}]\n- ` : "- ";
        }
        const prefix = ta.value && !ta.value.endsWith("\n") ? "\n\n" : ta.value ? "\n" : "";
        ta.value = `${ta.value}${prefix}${snippet}`;
        setDraft(state.modal.targetId, ta.value);
        try {
          ta.focus({ preventScroll: true });
        } catch {
          ta.focus();
        }
        ta.selectionStart = ta.selectionEnd = ta.value.length;
        if (scrollEl) scrollEl.scrollTop = prevScrollTop;
        return;
      }
      if (ev.target.closest("#reader-approve-note-btn") && state.modal?.kind === "reader") {
        const ta = $("#reader-feedback-input");
        const tid = state.modal.targetId;
        const tType = state.modal.targetType || "devblog";
        const inlinePins = getReaderInlinePins(tid);
        const note = formatReaderCombinedNote(ta ? ta.value : getDraft(tid), inlinePins);
        setReaderInlinePins(tid, []);
        state.modal.feedbackOpen = false;
        closeModal();
        submitCommand({
          type: "APPROVE",
          target_id: tid,
          target_version: "v1",
          payload: {
            decision: "approved",
            target_type: tType,
            ...(note ? { note } : {}),
            ...(inlinePins.length ? { inline_pins: inlinePins } : {}),
          },
          clearDraftId: tid,
        });
        return;
      }
      if (ev.target.closest("#reader-send-edit-btn") && state.modal?.kind === "reader") {
        const ta = $("#reader-feedback-input");
        const tid = state.modal.targetId;
        const tType = state.modal.targetType || "devblog";
        const inlinePins = getReaderInlinePins(tid);
        const note = formatReaderCombinedNote(ta ? ta.value : getDraft(tid), inlinePins);
        if (!note) {
          showToast("Add an edit note or pin a paragraph before sending");
          if (ta) ta.focus();
          return;
        }
        setReaderInlinePins(tid, []);
        state.modal.feedbackOpen = false;
        closeModal();
        submitCommand({
          type: "REQUEST_CHANGES",
          target_id: tid,
          target_version: "v1",
          payload: {
            note,
            target_type: tType,
            ...(inlinePins.length ? { inline_pins: inlinePins } : {}),
          },
          clearDraftId: tid,
        });
      }
    });

    // Pin Priority & Spatial Pin Comment submit
    document.addEventListener("submit", (ev) => {
      if (ev.target && ev.target.id === "lb-pin-form" && state.modal?.kind === "lightbox") {
        ev.preventDefault();
        const input = $("#lb-pin-note-input");
        const note = (input ? input.value : state.modal.draftPin?.note || "").trim();
        if (!note) {
          showToast("Enter a comment for this pin");
          if (input) input.focus();
          return;
        }
        const draft = state.modal.draftPin;
        if (!draft) return;
        const x = Number(draft.x.toFixed(4));
        const y = Number(draft.y.toFixed(4));
        const tSec = draft.t_sec !== undefined && draft.t_sec !== null && Number.isFinite(Number(draft.t_sec))
          ? Number(Number(draft.t_sec).toFixed(2))
          : undefined;
        const pinTargetId = state.modal.pinTargetId || state.modal.targetId;
        state.modal.draftPin = null;
        state.modal.pinsTrayOpen = true;
        const submitPromise = submitCommand({
          type: "pin_comment",
          target_id: pinTargetId,
          target_version: state.modal.versionHash || "v1",
          payload: {
            x,
            y,
            ...(tSec !== undefined ? { t_sec: tSec } : {}),
            ...(state.modal.versionHash ? { version_hash: state.modal.versionHash } : {}),
            note,
          },
        });
        const pinsNow = getActiveLightboxPins();
        if (pinsNow.length) {
          state.modal.selectedPinId = pinsNow[pinsNow.length - 1].id;
        }
        renderLightboxPins();
        renderPinPopover();
        renderLightboxFooter();
        if (state.modal.mediaType === "video") {
          renderVideoTimelineTicks();
          syncVideoLightboxUi();
        }
        void submitPromise;
        return;
      }
      if (ev.target && ev.target.id === "scope-composer-form") {
        ev.preventDefault();
        const gSel = $("#scope-composer-game");
        const tInp = $("#scope-composer-title");
        const mdInp = $("#scope-composer-markdown");
        const game = gSel ? gSel.value : "t1";
        const title = (tInp ? tInp.value : "").trim() || `${game.toUpperCase()} Scope Specification`;
        const markdown = (mdInp ? mdInp.value : "").trim();
        if (!markdown) {
          showToast("Paste scope markdown first");
          if (mdInp) mdInp.focus();
          return;
        }
        state.showScopeComposer = false;
        setDraft("scope-composer-title", "");
        submitCommand({
          type: "SUBMIT_SPEC",
          target_id: game,
          target_version: "v1",
          payload: { game, title, markdown, compile_game: true },
          clearDraftId: "scope-composer-md",
        });
        return;
      }
      if (ev.target && ev.target.id === "pin-priority-form") {
        ev.preventDefault();
        const input = $("#pin-priority-input");
        const gameSel = $("#pin-priority-game");
        const title = (input ? input.value : "").trim();
        if (!title) {
          showToast("Enter a priority first");
          if (input) input.focus();
          return;
        }
        submitCommand({
          type: "PIN_PRIORITY",
          target_id: "director-priority",
          target_version: "v1",
          payload: {
            title,
            game: gameSel ? gameSel.value : "Studio-Wide",
          },
          clearDraftId: "director-priority-title",
        });
      }
    });

    // Auto-save drafts on every input event
    document.addEventListener("input", (ev) => {
      const el = ev.target;
      if (el && el.id === "lb-pin-note-input" && state.modal?.kind === "lightbox" && state.modal.draftPin) {
        state.modal.draftPin.note = el.value;
      }
      if (el && el.id === "work-done-evidence-input" && state.modal?.kind === "work_done") {
        state.modal.evidence = el.value;
        const valid = isWorkDoneEvidenceValid(el.value);
        const confirmBtn = $("#work-done-confirm-btn");
        if (confirmBtn) confirmBtn.disabled = !valid;
        const hintEl = $("#work-done-evidence-hint");
        if (hintEl) hintEl.textContent = `${el.value.trim().length}/${WORK_DONE_EVIDENCE_MIN_LEN} characters minimum`;
      }
      if (el && el.dataset && el.dataset.draftId) {
        setDraft(el.dataset.draftId, el.value);
      }
    });

    // Filter & modal select changes
    document.addEventListener("change", (ev) => {
      const el = ev.target;
      if (!el || !el.id) return;
      if (el.id === "qa-filter-game") { state.qaWorkGame = el.value; renderQa(); }
      else if (el.id === "qa-filter-priority") { state.qaWorkPriority = el.value; renderQa(); }
      else if (el.id === "qa-filter-owner") { state.qaWorkOwner = el.value; renderQa(); }
      else if (el.id === "qa-filter-status") { state.qaWorkStatus = el.value; renderQa(); }
      else if (el.id === "playtest-track-select" && state.modal?.kind === "playtest") {
        state.modal.track = el.value;
        renderPlaytestModal();
      }
    });

    // Safe queued re-render once user finishes typing in an input/textarea
    document.addEventListener("focusout", () => {
      setTimeout(() => {
        if (!hasActiveModalOrFocusedInput() && state.dirtyTabs.has(state.tab)) {
          renderTabIfSafe(state.tab);
        }
      }, 60);
    });

    // Hide broken images cleanly without inline onerror (CSP compliant)
    document.addEventListener(
      "error",
      (ev) => {
        const t = ev.target;
        if (t && t.tagName === "IMG") {
          t.style.display = "none";
        }
      },
      true
    );

    // Topbar refresh & Retry Sync
    const refreshBtn = $("#refresh-btn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", async () => {
        if (state.isRefreshing) return;
        state.isRefreshing = true;
        refreshBtn.classList.add("is-spinning");
        await Promise.all([
          fetchView(state.tab, { forceNetwork: true }),
          fetchServerCommands(),
        ]);
        state.isRefreshing = false;
        refreshBtn.classList.remove("is-spinning");
        showToast("View refreshed");
      });
    }

    const retryBtn = $("#retry-sync-btn");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => retryOutboxSync());
    }

    // WBS hover chain highlight (desktop)
    const pulsePanel = $("#tab-pulse");
    if (pulsePanel) {
      pulsePanel.addEventListener("mouseover", (ev) => {
        if (state.gamePulseView !== "wbs") return;
        const nodeEl = ev.target.closest(".wbs-desktop-board [data-wbs-node]");
        if (!nodeEl) return;
        const g = state.views.pulse?.games?.[state.pulseSubTab];
        if (g) applyWbsChainHighlight(g, nodeEl.dataset.wbsNode);
      });
      pulsePanel.addEventListener("mouseout", (ev) => {
        if (state.gamePulseView !== "wbs") return;
        const nodeEl = ev.target.closest(".wbs-desktop-board [data-wbs-node]");
        if (!nodeEl) return;
        if (ev.relatedTarget && nodeEl.contains(ev.relatedTarget)) return;
        const g = state.views.pulse?.games?.[state.pulseSubTab];
        if (g) applyWbsChainHighlight(g, state.selectedWbsNode || null);
      });
    }

    // Pinch-to-zoom, pan & spatial click-to-pin gestures for Lightbox
    bindLightboxGestures($("#lightbox-stage"));

    // Online / offline & Escape key
    window.addEventListener("online", () => {
      updateFreshnessPill();
      retryOutboxSync();
      fetchView(state.tab);
    });
    window.addEventListener("offline", () => updateFreshnessPill());
    // Persist Reader inline pin notes on input & save Reader scroll position
    document.addEventListener("input", (ev) => {
      const pinTa = ev.target.closest && ev.target.closest("[data-inline-pin-note]");
      if (pinTa && state.modal?.kind === "reader") {
        const pid = pinTa.dataset.inlinePinNote;
        const pins = getReaderInlinePins(state.modal.targetId);
        const found = pins.find((p) => p.id === pid);
        if (found) {
          found.note = pinTa.value;
          setReaderInlinePins(state.modal.targetId, pins);
        }
      }
    });
    let readerScrollSaveTimer = null;
    const readerScrollEl = $("#reader-scroll");
    if (readerScrollEl) {
      readerScrollEl.addEventListener(
        "scroll",
        () => {
          if (!state.modal || state.modal.kind !== "reader") return;
          const key = state.modal.slug || state.modal.targetId;
          clearTimeout(readerScrollSaveTimer);
          readerScrollSaveTimer = setTimeout(() => saveReaderScrollPos(key, readerScrollEl.scrollTop), 180);
        },
        { passive: true }
      );
    }

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.modal) {
        closeModal();
        return;
      }
      if (!state.modal || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const k = e.key.toLowerCase();
      if (state.modal.kind === "reader") {
        if (k === "e") { e.preventDefault(); $("#reader-edit-btn")?.click(); }
        else if (k === "q") { e.preventDefault(); $("#reader-quote-btn")?.click(); }
        else if (k === "d" && state.modal.prevMarkdown) { e.preventDefault(); $("#reader-diff-btn")?.click(); }
        else if (e.key === "ArrowLeft") { navigateReviewQueue(-1); }
        else if (e.key === "ArrowRight") { navigateReviewQueue(1); }
      } else if (state.modal.kind === "lightbox") {
        if (k === "e") { e.preventDefault(); $("#lightbox-flag-btn")?.click(); }
        else if (k === "c" && state.modal.compareRef) { e.preventDefault(); $("#lb-compare-btn")?.click(); }
        else if (e.key === "ArrowLeft") { navigateReviewQueue(-1); }
        else if (e.key === "ArrowRight") { navigateReviewQueue(1); }
      }
    });
    window.addEventListener("resize", () => {
      if (state.modal?.kind === "lightbox" && lbTransform.mode === "fit" && !state.modal.draftPin && lbTransform.naturalW > 0) {
        fitLightboxToStage();
      }
      if (state.tab === "pulse" && state.gamePulseView === "wbs") {
        const g = state.views.pulse?.games?.[state.pulseSubTab];
        if (g && g.wbs) drawWbsConnectors(g);
      }
    });
  }

  /* ---- Boot (<50 ms Instant Paint from Local Cache) ---- */

  function registerServiceWorker() {
    try {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin/" }).catch(() => {});
      }
    } catch {
      // Ignore SW registration failures
    }
  }

  function boot() {
    loadPersistedLocalState();
    bindEvents();

    const rawHash = String(window.location.hash || "").replace(/^#/, "");
    const hashTab = rawHash.split("?")[0];
    const initialTab = TABS.includes(hashTab) ? hashTab : "pulse";

    if (rawHash.includes("?")) {
      navigateToTarget("#" + rawHash);
    } else {
      setActiveTab(initialTab);
    }
    updateOutboxBanner();
    updateNavBadges();
    registerServiceWorker();

    // Background SWR hydration for registry, remaining tabs & commands
    fetchRegistry();
    fetchServerCommands();
    for (const t of TABS) {
      if (t !== initialTab) fetchView(t);
    }

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && navigator.onLine !== false) {
        void fetchView(state.tab);
        void fetchServerCommands();
        if (state.tab === "pulse" && state.pulseSubTab && state.pulseSubTab !== "studio") {
          void fetchGameShardIfNeeded(state.pulseSubTab, { force: true });
        }
      }
    });

    setInterval(() => {
      updateFreshnessPill();
      if (document.visibilityState === "visible" && navigator.onLine !== false) {
        void fetchView(state.tab);
        if (state.tab === "pulse" && state.pulseSubTab && state.pulseSubTab !== "studio") {
          void fetchGameShardIfNeeded(state.pulseSubTab, { force: true });
        }
      }
    }, 15_000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
