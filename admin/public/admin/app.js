(() => {
  const DEFAULT_MILESTONES = [
    {
      id: "coming-soon-lock",
      label: "Steam Coming Soon Page Lock",
      target_utc: "2026-12-24T18:00:00Z",
      display_date: "Dec 24, 2026",
      detail: "Store capsules, tags, zero endgame spoilers verified",
    },
    {
      id: "steam-launch",
      label: "Tobin's Cave Steam Launch ($8.88)",
      target_utc: "2027-01-07T18:00:00Z",
      display_date: "Jan 7, 2027 · 1:00 PM ET",
      detail: "App 5863210 full release + Demo 5872470 save carryover",
    },
  ];

  const AGENT_STATES = {
    blocked: { label: "Needs you", color: "#ef5b5b", pill: "pill-red" },
    working: { label: "Working", color: "#58a6ff", pill: "pill-blue" },
    review: { label: "In review", color: "#b694ff", pill: "pill-violet" },
    failed: { label: "Failed", color: "#ef5b5b", pill: "pill-red" },
    idle: { label: "Idle", color: "#98a2b8", pill: "pill-muted" },
    done: { label: "Done", color: "#38c976", pill: "pill-green" },
  };
  const AGENT_ORDER = ["blocked", "working", "review", "failed", "idle", "done"];
  const AGENT_ALIAS = {
    review_ready: "review",
    stopped: "idle",
    active: "working",
    running: "working",
    completed: "done",
    complete: "done",
    error: "failed",
    waiting: "blocked",
  };

  const TAB_META = {
    overview: [
      "Overview & Launch Readiness",
      "Dec 24 & Jan 7 countdowns, per-game 6-pillar scorecards, and live state.json agent feed.",
    ],
    canon: [
      "Universe, Canon, & Assets",
      "Studio Canon standards, per-character asset inspector, Scene & Painted Art, canonical objects, and 6-game series arc.",
    ],
    checklists: [
      "QA & Studio Checklists",
      "Plain-English review of agent-created QA pass steps, build gates, test cases, and charters.",
    ],
    kanban: [
      "Kanban Board",
      "Cross-game tasks, Brandon review gates, QA passes, and release milestones.",
    ],
    socials: [
      "Socials Queue",
      "Read and preview all 30 days of devlogs & short social posts plus posting logs.",
    ],
    analytics: [
      "Analytics & Engagement Inbox",
      "Live 8-platform metrics, post performance, and unreplied community comments with direct thread links.",
    ],
    marketing: [
      "Marketing & Plans",
      "Launch checklist, studio guardrails, Patreon drafts, and 30-day devlog calendar.",
    ],
  };

  const state = {
    tab: "overview",
    directorSynced: false,
    directorNote: "",
    director: null,
    brain: { agents: [], events: [], generatedAt: Date.now() },
    lastFetchedAt: null,
    agentProjectFilter: "all",
    openAgents: new Set(),
    spoilerRevealed: false,
    canonSubtab: "pipeline",
    storyBucket: "overall",
    storyRawDocsOpen: false,
    pipelineFilter: "all",
    pipelineSearch: "",
    sceneGameFilter: "all",
    sceneCategoryFilter: "All",
    sceneSearch: "",
    scenePendingOnly: false,
    sceneShowSpoilers: true,
    showPendingPanel: false,
    canonSearch: "",
    canonStatusFilter: "ALL",
    checklistCategory: "All",
    checklistStatusFilter: "all",
    checklistSearch: "",
    kanbanGameFilter: "All",
    kanbanDiscFilter: "All",
    socialsFilter: "all",
    socialsSearch: "",
    expandAllDevlogs: false,
    engagementFilter: "unreplied",
    analyticsSort: { key: "engagement_score", dir: -1 },
    selectedPatreonIdx: 0,
    marketingPreviewId: null,
    devblogWindowFilter: "all",
    devblogPreviewId: null,
  };

  const $ = (sel) => document.querySelector(sel);

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toMs(val) {
    const n = typeof val === "number" ? val : Date.parse(val);
    return Number.isFinite(n) ? n : Date.now();
  }

  function ago(ms) {
    const s = Math.max(0, (Date.now() - ms) / 1000);
    if (s < 45) return "just now";
    const m = s / 60;
    if (m < 60) return `${Math.round(m)}m ago`;
    const h = m / 60;
    if (h < 24) return `${Math.round(h)}h ago`;
    return `${Math.round(h / 24)}d ago`;
  }

  function hhmm(ms) {
    return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  function fmtMetric(val, suffix = "") {
    if (val === null || val === undefined) return "—";
    return `${Number(val).toLocaleString()}${suffix}`;
  }

  function statusPillClass(status) {
    const s = String(status || "").toLowerCase();
    if (s === "green" || s === "same" || s === "approved" || s === "locked canon" || s === "locked_canon" || s === "valid" || s === "published" || s.startsWith("locked") || s.startsWith("cleaned") || s.startsWith("rigged") || s.includes("live") || s.includes("posted")) {
      return "pill-green";
    }
    if (s === "blue" || s === "approved_ready_to_post" || s === "queued" || s === "draft_ready" || s === "held_until_day_31" || s.includes("dry-run") || s.includes("browser") || s === "concept ready" || s.startsWith("ready for")) {
      return "pill-blue";
    }
    if (s === "amber" || s === "needs_edit" || s === "backlog_approved_topics_pending" || s.includes("progress") || s.includes("candidate") || s === "check" || s === "pending_review" || s === "scheduled" || s.includes("awaiting") || s.includes("partial") || s.includes("no studio") || s.includes("align")) {
      return "pill-amber";
    }
    if (s === "red" || s === "different" || s === "none" || s === "rejected" || s === "flag_violation" || s === "missing" || s.includes("needs")) {
      return "pill-red";
    }
    return "pill-muted";
  }

  function formatStatusLabel(status) {
    const s = String(status || "").trim().toLowerCase();
    if (s === "published") return "Published (LIVE)";
    if (s === "pending_review") return "Pending Review";
    if (s === "approved_ready_to_post") return "Approved — Queued";
    if (s === "backlog_approved_topics_pending") return "Topics Approved — Draft Pending";
    if (s === "held_until_day_31") return "Held Until Day 31+ (Window B)";
    if (s === "draft_ready") return "Draft Ready";
    return status || "Pending";
  }

  async function copyTextToClipboard(text) {
    const val = String(text ?? "");
    if (!val) return false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(val);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = val;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return Boolean(ok);
    } catch {
      return false;
    }
  }

  function charCountMeta(len) {
    if (len > 300) return { cls: "pill-red", label: `${len} chars (over 300)` };
    if (len > 280) return { cls: "pill-amber", label: `${len} / 300 chars` };
    return { cls: "pill-green", label: `${len} chars` };
  }

  function formatDevlogHtml(rawText) {
    const text = String(rawText || "").trim();
    if (!text) return `<p class="muted small" style="margin:0;">No full devlog body recorded.</p>`;
    const renderInline = (chunk) => {
      let safe = esc(chunk);
      safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      safe = safe.replace(/\*([^*]+)\*/g, "<em>$1</em>");
      safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
      safe = safe.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
      return safe.replace(/\n/g, "<br/>");
    };
    return text
      .split(/\n\s*\n/)
      .map((para) => {
        const p = para.trim();
        if (p.startsWith("### ")) return `<h5 style="margin:12px 0 4px;font-size:13px;color:var(--amber);">${renderInline(p.slice(4))}</h5>`;
        if (p.startsWith("## ")) return `<h4 style="margin:14px 0 6px;font-size:14px;color:var(--amber);">${renderInline(p.slice(3))}</h4>`;
        if (p.startsWith("# ")) return `<h3 style="margin:0 0 8px;font-size:16px;">${renderInline(p.slice(2))}</h3>`;
        return `<p class="devlog-para">${renderInline(p)}</p>`;
      })
      .join("");
  }

  function toast(msg) {
    const box = $("#toast-container");
    if (!box) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }

  function formatCountdown(targetIso) {
    const diff = new Date(targetIso).getTime() - Date.now();
    if (!Number.isFinite(diff)) return "--";
    if (diff <= 0) return "MILESTONE REACHED";
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    return `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  }

  function normalizeBrain(base, projects) {
    const baseObj = base && Array.isArray(base.agents) ? base : { generatedAt: Date.now(), agents: [], events: [] };
    const docs = Array.isArray(projects) ? projects.filter((d) => d && Array.isArray(d.agents)) : [];
    const key = (v) => String(v || "").trim().toLowerCase();
    const projectNames = new Set(docs.map((d) => key(d.project)));

    const keep = (baseObj.agents || []).filter((a) => !projectNames.has(key(a.project)));
    const keepIds = new Set(keep.map((a) => String(a.id)));
    const rawAgents = [...keep];
    const rawEvents = (baseObj.events || []).filter((e) => keepIds.has(String(e.agent)));
    let genAt = toMs(baseObj.generatedAt);

    for (const d of docs) {
      const pr = String(d.project || "Unnamed project");
      for (const a of d.agents) rawAgents.push({ ...a, project: a.project || pr });
      for (const e of d.events || []) rawEvents.push(e);
      genAt = Math.max(genAt, toMs(d.generatedAt));
    }

    const agents = rawAgents.map((a, idx) => {
      let s = String(a.state || "idle").toLowerCase();
      s = AGENT_ALIAS[s] || s;
      if (!AGENT_STATES[s]) s = "idle";
      const steps = Array.isArray(a.steps)
        ? a.steps.map((x) => (typeof x === "string" ? { t: x, done: false } : { t: String(x.t ?? x.text ?? ""), done: !!x.done }))
        : [];
      return {
        id: String(a.id ?? `a-${idx}`),
        title: String(a.title ?? "Untitled agent"),
        project: String(a.project ?? "Studio"),
        state: s,
        summary: String(a.summary ?? ""),
        steps,
        startedAt: toMs(a.startedAt ?? a.lastAt),
        lastAt: toMs(a.lastAt ?? a.startedAt),
      };
    });

    const ids = new Set(agents.map((a) => a.id));
    const events = rawEvents
      .map((e) => ({
        at: toMs(e.at),
        agent: String(e.agent ?? ""),
        kind: String(e.kind ?? "step"),
        text: String(e.text ?? ""),
      }))
      .filter((e) => ids.has(e.agent))
      .sort((a, b) => b.at - a.at);

    return { generatedAt: genAt, agents, events };
  }

  function renderSyncChrome() {
    const pill = $("#sync-status-pill");
    const statusText = $("#sync-status-text");
    const meta = $("#snapshot-meta");
    const banner = $("#sync-banner");
    const pollLabel = $("#last-poll-label");

    if (state.directorSynced) {
      pill.classList.remove("warn");
      statusText.textContent = "Live · brain-data synced";
      const gen = state.director?.generated_at ? new Date(state.director.generated_at).toLocaleString() : "synced";
      meta.textContent = `Snapshot: ${gen}`;
      banner.classList.add("hidden");
      banner.textContent = "";
    } else {
      pill.classList.add("warn");
      statusText.textContent = "Awaiting director.json";
      meta.textContent = "brain-data/director.json not synced yet";
      banner.classList.remove("hidden");
      banner.innerHTML = `<strong>Director snapshot not synced yet:</strong> <code>director.json</code> was not found in <code>CyborgShadow/brain-data</code>. Live <code>state.json</code> agent feeds still appear below. Run <code>Studio/director-portal/scripts/export_admin_snapshot.py</code> locally and push <code>director_snapshot.json</code> as <code>director.json</code> to <code>CyborgShadow/brain-data</code>.`;
    }

    if (state.lastFetchedAt) {
      pollLabel.textContent = `Polled ${hhmm(state.lastFetchedAt)}`;
    }
  }

  function renderAwaitingBox(sectionTitle) {
    return `
      <div class="card">
        <h3 style="margin:0 0 6px;font-size:16px;">${esc(sectionTitle)} — Awaiting Sync</h3>
        <p class="muted small" style="margin:0;">
          Once <code>director.json</code> is pushed to <code>CyborgShadow/brain-data</code>, this view populates automatically on the next 30-second refresh.
        </p>
      </div>
    `;
  }

  // ---------- TAB 1: OVERVIEW & LAUNCH READINESS ----------
  function renderOverview() {
    const container = $("#tab-overview");
    if (!container) return;

    const overview = state.director?.overview || {};
    const milestones = Array.isArray(overview.milestones) && overview.milestones.length > 0 ? overview.milestones : DEFAULT_MILESTONES;
    const games = Array.isArray(overview.games) ? overview.games : [];

    const milestonesHtml = milestones.map((m) => `
      <div class="countdown-card">
        <div>
          <span class="pill pill-amber">${esc(m.display_date)}</span>
          <h3 style="margin:8px 0 4px;font-size:17px;">${esc(m.label)}</h3>
          <div class="muted small">${esc(m.detail)}</div>
        </div>
        <div class="countdown-clock" data-countdown="${esc(m.target_utc)}">${formatCountdown(m.target_utc)}</div>
      </div>
    `).join("");

    const gamesHtml = games.length > 0
      ? `<div class="scorecard-grid">${games.map((g) => {
          const git = g.git || {};
          const pillarsHtml = Object.entries(g.pillars || {}).map(([name, info]) => `
            <div class="pillar-row">
              <div>
                <div style="font-weight:600;font-size:13px;">${esc(name)}</div>
                <div class="muted small">${esc(info.note)}</div>
              </div>
              <span class="pill ${statusPillClass(info.status)}">${esc(info.status)}</span>
            </div>
          `).join("");

          return `
            <div class="card card-hover">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:8px;">
                <div>
                  <h3 style="margin:0 0 3px;font-size:17px;">${esc(g.title)}</h3>
                  <div class="muted small">${esc(g.subtitle)}</div>
                </div>
                <span class="pill pill-blue">${esc(g.price)} · ${esc(g.target_date)}</span>
              </div>
              <div class="git-strip">
                <div>
                  <span class="muted">Branch:</span>
                  <span class="mono" style="color:var(--amber);font-weight:700;">${esc(git.branch || "unknown")}</span>
                  ${git.dirty_files > 0 ? `<span class="pill pill-amber" style="margin-left:6px;">${git.dirty_files} dirty</span>` : `<span class="pill pill-green" style="margin-left:6px;">clean</span>`}
                </div>
                <div class="git-subject muted mono small" style="margin-top:4px;" title="${esc(git.subject || "")}">
                  ${esc(git.commit || "")} · ${esc(git.subject || "No commit read")} (${esc(git.when || "-")})
                </div>
                ${git.daycycle_v2_tip ? `<div class="small muted mono" style="margin-top:3px;">daycycle-v2: ${esc(git.daycycle_v2_tip)}</div>` : ""}
              </div>
              <div style="margin-top:12px;">${pillarsHtml}</div>
            </div>
          `;
        }).join("")}</div>`
      : renderAwaitingBox("Per-Game 6-Pillar Scorecards");

    // Live state.json + projects/*.json Agent Feed
    const { agents, events } = state.brain;
    const countState = (s) => agents.filter((a) => a.state === s).length;
    const projects = [...new Set(agents.map((a) => a.project))];
    const filteredAgents = agents
      .filter((a) => state.agentProjectFilter === "all" || a.project === state.agentProjectFilter)
      .sort((a, b) => AGENT_ORDER.indexOf(a.state) - AGENT_ORDER.indexOf(b.state) || b.lastAt - a.lastAt);
    const byId = Object.fromEntries(agents.map((a) => [a.id, a]));
    const filteredEvents = events
      .filter((e) => state.agentProjectFilter === "all" || byId[e.agent]?.project === state.agentProjectFilter)
      .slice(0, 60);

    const agentSummaryHtml = [
      ["blocked", "Needs You"],
      ["working", "Working"],
      ["review", "In Review"],
      ["failed", "Failed"],
      ["done", "Done"],
      ["idle", "Idle"],
    ]
      .map(([k, lbl]) => `<span class="pill ${AGENT_STATES[k].pill}">${countState(k)} ${lbl}</span>`)
      .join(" ");

    const projectFilterHtml = ["all", ...projects]
      .map((p) => `<button type="button" class="btn btn-sm ${state.agentProjectFilter === p ? "btn-primary" : ""}" data-agent-proj="${esc(p)}">${p === "all" ? "All Projects" : esc(p)}</button>`)
      .join("");

    const agentCardsHtml = filteredAgents.length > 0
      ? filteredAgents.map((a) => {
          const st = AGENT_STATES[a.state];
          const doneSteps = a.steps.filter((x) => x.done).length;
          const totSteps = a.steps.length;
          const nextIdx = a.steps.findIndex((x) => !x.done);
          const isOpen = state.openAgents.has(a.id);
          return `
            <div class="agent-card ${a.state === "blocked" ? "hot" : ""}" style="--agent-accent:${st.color}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                <div>
                  <div style="font-weight:700;font-size:14px;">${esc(a.title)}</div>
                  <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:4px;">
                    <span class="pill ${st.pill}">${esc(st.label)}</span>
                    <span class="muted small">${esc(a.project)}</span>
                  </div>
                </div>
                <span class="muted mono small">${esc(ago(a.lastAt))}</span>
              </div>
              ${a.summary ? `<p class="muted small" style="margin:8px 0 6px;">${esc(a.summary)}</p>` : ""}
              ${totSteps > 0 ? `
                <div style="display:flex;align-items:center;gap:8px;margin-top:6px;">
                  <div class="progress-track"><div class="progress-fill" style="width:${Math.round((doneSteps / totSteps) * 100)}%"></div></div>
                  <span class="mono small muted">${doneSteps}/${totSteps}</span>
                  <button type="button" class="btn btn-sm btn-ghost toggle-agent-steps" data-agent-id="${esc(a.id)}">${isOpen ? "Hide" : "Steps"}</button>
                </div>
                ${isOpen ? `
                  <ul class="agent-steps">
                    ${a.steps.map((x, idx) => `<li class="${x.done ? "done" : idx === nextIdx && a.state !== "done" ? "next" : ""}">${x.done ? "✓" : idx === nextIdx && a.state !== "done" ? "▶" : "○"} ${esc(x.t)}</li>`).join("")}
                  </ul>
                ` : ""}
              ` : ""}
            </div>
          `;
        }).join("")
      : `<div class="muted small">No live agents reported in <code>state.json</code> or <code>projects/*.json</code> yet.</div>`;

    const eventsHtml = filteredEvents.length > 0
      ? `<ul class="event-log">${filteredEvents.map((e) => `
          <li>
            <span class="mono muted">${esc(hhmm(e.at))}</span>
            <div>
              <span style="color:var(--amber);font-weight:600;">${esc(byId[e.agent]?.title || e.agent)}</span>
              <span class="muted"> · ${esc(e.text)}</span>
            </div>
          </li>
        `).join("")}</ul>`
      : `<div class="muted small">No recent events logged.</div>`;

    container.innerHTML = `
      <div class="grid-2">${milestonesHtml}</div>

      <div class="section-header">
        <h2>Active Games — 6-Pillar Readiness Scorecards</h2>
      </div>
      ${gamesHtml}

      <div class="section-header">
        <h2>Live Agent Brain Feed (state.json &amp; projects/*.json)</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">${agentSummaryHtml}</div>
      </div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">${projectFilterHtml}</div>

      <div class="agent-feed-layout">
        <div class="card">
          <h3 style="margin:0 0 12px;font-size:15px;">Active &amp; Recent Threads (${filteredAgents.length})</h3>
          ${agentCardsHtml}
        </div>
        <div class="card">
          <h3 style="margin:0 0 12px;font-size:15px;">Activity Stream (${filteredEvents.length})</h3>
          ${eventsHtml}
        </div>
      </div>
    `;

    container.querySelectorAll("[data-agent-proj]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.agentProjectFilter = btn.getAttribute("data-agent-proj") || "all";
        renderOverview();
      });
    });

    container.querySelectorAll(".toggle-agent-steps").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-agent-id");
        if (state.openAgents.has(id)) state.openAgents.delete(id);
        else state.openAgents.add(id);
        renderOverview();
      });
    });
  }

  // ---------- TAB 2: UNIVERSE, CANON, & ASSETS ----------
  function formatCanonFeedbackLabel(status) {
    const s = String(status || "").toLowerCase();
    if (s === "locked_canon") return "Locked as Canon";
    if (s === "needs_edit") return "Edit Requested";
    if (s === "flag_violation") return "Canon Violation Flagged";
    return "Unreviewed";
  }

  function closeInspectorModal() {
    $("#inspector-modal")?.classList.add("hidden");
  }

  function openCloudCharacterInspector(charId) {
    const canon = state.director?.canon || {};
    const rows = canon.canon_pipeline?.characters || [];
    const ch = rows.find((r) => r.id === charId);
    const bundle = (canon.character_assets || {})[charId] || {};
    if (!ch) return;

    const locks = bundle.canon_locks || {};
    const violations = bundle.violations || ch.violations || [];
    const assets = bundle.assets || {};
    const devSamples = bundle.dev_samples || [];
    const techAssets = bundle.technical_assets || [];
    const counts = bundle.counts || ch.asset_counts || {};
    const charFb = bundle.feedback || ch.feedback;
    const canonVisualCount = counts.canon_visual ?? counts.total ?? 0;

    $("#inspector-title").textContent = `${ch.name || ch.id} — Character Asset & Canon Inspector`;
    $("#inspector-subtitle").textContent = `${ch.role || ""} · ${ch.category || ""} · Target Height: ${ch.target_height || "TBD"} · Canon Visuals: ${canonVisualCount}${counts.dev_samples ? ` · Dev Samples: ${counts.dev_samples}` : ""}${counts.technical ? ` · Engine Files: ${counts.technical}` : ""}`;

    const lockCards = ["stage1", "stage2", "stage3", "story_canon"].map((k) => {
      const lk = locks[k] || {};
      return `
        <div class="inspector-lock-card ${lk.locked ? "locked" : "unlocked"}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
            <strong style="font-size:12px;">${esc(lk.label || k)}</strong>
            <span class="pill ${lk.locked ? "pill-green" : "pill-amber"}">${esc(lk.locked ? "LOCKED" : (lk.status || "NOT LOCKED"))}</span>
          </div>
          <div class="muted small">${esc(lk.detail || "")}</div>
        </div>
      `;
    }).join("");

    const violationsHtml = violations.length > 0
      ? violations.map((v) => `
          <div class="violation-item ${v.severity === "warn" ? "warn" : ""}">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:3px;">
              <span class="pill ${v.severity === "error" ? "pill-red" : "pill-amber"}">${v.severity === "error" ? "VIOLATION" : "CHECK"}</span>
              <strong style="font-size:13px;">${esc(v.title)}</strong>
            </div>
            <div class="small muted">${esc(v.detail)}</div>
          </div>
        `).join("")
      : `<div class="pill pill-green">No automated canon violations detected</div>`;

    const groups = [
      ["base_canon", `Base Canon (Studio/canon/folks/${ch.id}/)${counts.turn_frames ? ` · +${counts.turn_frames} turntable frames` : ""}`],
      ["game1_2d", "Game 1: Tobin's Cave (2D)"],
      ["game2_3d", "Game 2: Tobin's Cave 2 (3D)"],
      ["game3_sc", "Game 3: Tobin's Cave: Supply Camp"],
    ];

    const groupsHtml = groups.map(([gKey, gTitle]) => {
      const items = assets[gKey] || [];
      return `
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <h3 style="margin:0;font-size:15px;">${esc(gTitle)}</h3>
            <span class="pill pill-muted">${items.length} visual${items.length === 1 ? "" : "s"}</span>
          </div>
          ${items.length > 0 ? `
            <div class="asset-group-grid">
              ${items.map((a) => {
                const st = a.feedback?.status || "unreviewed";
                const typeTag = a.kind === "model_preview" ? "3D PREVIEW" : (a.ext || a.kind || "").toUpperCase();
                return `
                  <div class="asset-item-card status-${esc(st)}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                      <strong style="font-size:13px;word-break:break-word;">${esc(a.name)}</strong>
                      <span class="pill pill-muted">${esc(typeTag)}</span>
                    </div>
                    ${a.audit_badge ? `<div><span class="asset-audit-badge">${esc(a.audit_badge)}</span></div>` : ""}
                    <div class="mono muted small" style="word-break:break-all;">${esc(a.repo_path)}</div>
                    <div class="muted small">${esc(a.dimensions ? `${a.dimensions} · ` : "")}${esc(a.size_kb)} KB${a.sub_category ? ` · ${esc(a.sub_category)}` : ""}${a.kind === "model_preview" && a.preview_name ? ` · Preview: ${esc(a.preview_name)}` : ""}</div>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;">
                      ${st !== "unreviewed" ? `<span class="pill ${statusPillClass(st)}">${esc(formatCanonFeedbackLabel(st))}</span>` : ""}
                      ${a.feedback?.note ? `<span class="small muted">${esc(a.feedback.note)}</span>` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          ` : `<div class="muted small">No visual canon ${esc(gTitle)} files found in snapshot.</div>`}
        </div>
      `;
    }).join("");

    const devSamplesHtml = `
      <div class="dev-samples-section">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <div>
            <h3 style="margin:0;font-size:15px;">Dev &amp; Art-Board Samples (Not In-Game Canon)</h3>
            <div class="muted small">Comparison, scale, lineup, and verification sheets for art boards and devlogs — never flagged as in-game canon assets.</div>
          </div>
          <span class="pill pill-muted">${devSamples.length} sample${devSamples.length === 1 ? "" : "s"}</span>
        </div>
        ${devSamples.length > 0 ? `
          <div class="asset-group-grid">
            ${devSamples.map((a) => `
              <div class="asset-item-card">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                  <strong style="font-size:13px;word-break:break-word;">${esc(a.name)}</strong>
                  <span class="pill pill-blue" style="flex-shrink:0;">Sample Only</span>
                </div>
                <div class="mono muted small" style="word-break:break-all;">${esc(a.repo_path)}</div>
                <div class="muted small">${esc(a.dimensions ? `${a.dimensions} · ` : "")}${esc(a.size_kb)} KB · ${esc(a.sub_category || "Dev Sample")}</div>
                ${a.feedback?.note ? `<div class="small muted"><strong>Note:</strong> ${esc(a.feedback.note)}</div>` : ""}
              </div>
            `).join("")}
          </div>
        ` : `<div class="muted small">No dev or art-board sample sheets in snapshot.</div>`}
      </div>
    `;

    const techDetailsHtml = `
      <details class="tech-assets-details">
        <summary>
          <span>Technical &amp; Engine Files (Meshes, UV Maps, Prefabs)</span>
          <span class="pill pill-muted">${techAssets.length} file${techAssets.length === 1 ? "" : "s"}</span>
        </summary>
        <div class="muted small" style="margin-bottom:10px;">
          Raw 3D meshes, UV texture atlases, animation FBXs, Unity prefabs, materials, and animator controllers for engineering reference.
        </div>
        ${techAssets.length > 0 ? `
          <div class="asset-group-grid">
            ${techAssets.map((a) => {
              const typeTag = a.is_uv_atlas ? "UV ATLAS" : (a.ext || a.kind || "").toUpperCase();
              return `
                <div class="asset-item-card">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                    <strong style="font-size:13px;word-break:break-word;">${esc(a.name)}</strong>
                    <span class="pill pill-muted">${esc(typeTag)}</span>
                  </div>
                  ${a.audit_badge ? `<div><span class="asset-audit-badge">${esc(a.audit_badge)}</span></div>` : ""}
                  <div class="mono muted small" style="word-break:break-all;">${esc(a.repo_path)}</div>
                  <div class="muted small">${esc(a.dimensions ? `${a.dimensions} · ` : "")}${esc(a.size_kb)} KB · ${esc(a.sub_category || a.game)}${a.preview_name ? ` · Preview: ${esc(a.preview_name)}` : ""}</div>
                </div>
              `;
            }).join("")}
          </div>
        ` : `<div class="muted small">No technical or engine files in snapshot.</div>`}
      </details>
    `;

    $("#inspector-body").innerHTML = `
      <div class="card" style="padding:10px 12px;border-color:rgba(88,166,255,0.35);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div>
            <strong>Cloud Snapshot View</strong>
            <span class="muted small"> · Interactive Lock / Request Edit / Flag Violation saves run on the local Director's Portal.</span>
          </div>
          ${charFb?.status ? `<span class="pill ${statusPillClass(charFb.status)}">${esc(formatCanonFeedbackLabel(charFb.status))}</span>` : `<span class="pill pill-muted">Unreviewed</span>`}
        </div>
        ${charFb?.note ? `<div class="small" style="margin-top:6px;"><strong>Director Note:</strong> ${esc(charFb.note)}</div>` : ""}
      </div>
      <div>
        <div class="muted small" style="margin-bottom:6px;text-transform:uppercase;letter-spacing:0.06em;">Canon Lock Status</div>
        <div class="inspector-lock-grid">${lockCards}</div>
      </div>
      <div>
        <div class="muted small" style="margin-bottom:6px;text-transform:uppercase;letter-spacing:0.06em;">Automated Canon Flags &amp; Potential Violations (${violations.length})</div>
        <div style="display:flex;flex-direction:column;gap:8px;">${violationsHtml}</div>
      </div>
      ${ch.pipeline_note ? `<div class="card" style="padding:10px 12px;"><strong>Pipeline Note:</strong> <span class="muted small">${esc(ch.pipeline_note)}</span></div>` : ""}
      <div>
        <div class="muted small" style="margin-bottom:8px;text-transform:uppercase;letter-spacing:0.06em;">In-Game &amp; Base Canon Assets (${canonVisualCount})</div>
        <div style="display:flex;flex-direction:column;gap:16px;">${groupsHtml}</div>
      </div>
      ${devSamplesHtml}
      ${techDetailsHtml}
    `;
    $("#inspector-modal")?.classList.remove("hidden");
  }

  function openCloudSceneInspector(item) {
    $("#inspector-title").textContent = `${item.name} — Scene & Painted Art Inspector`;
    $("#inspector-subtitle").textContent = `${item.game} · ${item.sub_category || "Painted Art"} · ${item.dimensions ? `${item.dimensions} · ` : ""}${item.size_kb} KB`;
    const st = item.feedback?.status || "unreviewed";
    $("#inspector-body").innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span class="pill pill-blue">${esc(item.game)}</span>
        <span class="pill pill-muted">${esc(item.sub_category || "Painted Art")}</span>
        ${item.is_spoiler ? `<span class="pill pill-red">Endgame Spoiler (Internal Only)</span>` : `<span class="pill pill-green">Safe Art</span>`}
        <span class="pill ${statusPillClass(st)}">${esc(formatCanonFeedbackLabel(st))}</span>
      </div>
      <div class="card" style="padding:12px;">
        <div class="small"><strong>Repo Path:</strong> <span class="mono muted">${esc(item.repo_path)}</span></div>
        <div class="small" style="margin-top:6px;"><strong>Dimensions &amp; Size:</strong> <span class="muted">${esc(item.dimensions || "Unknown")} · ${esc(item.size_kb)} KB</span></div>
        ${item.feedback?.note ? `<div class="small" style="margin-top:8px;"><strong>Director Note:</strong> ${esc(item.feedback.note)}</div>` : ""}
        <div class="muted small" style="margin-top:10px;">Cloud admin is read-only; open the local Director's Portal to preview full-resolution local files and submit new revision notes.</div>
      </div>
    `;
    $("#inspector-modal")?.classList.remove("hidden");
  }

  function renderCanonStandardBanner(pipeline) {
    const std = pipeline?.standards || {};
    const stages = std.base_canon_stages || [
      { stage: 1, name: "A-Pose Concept Drawing", artifact: "<id>_apose_concept.png", summary: "Locked front-facing A-pose character sheet before any 3D work." },
      { stage: 2, name: "Cleaned 3D Model Base", artifact: "<id>_npc.glb", summary: "Pruned <=15k tris, 0 tears, 0 back-face culling leaks, exact human vs. dwarf height." },
      { stage: 3, name: "Rigged & Animated Game-Ready Model", artifact: "<id>.fbx + Unity URP Prefab", summary: "Skeletonized, skinned, weight-painted, retargeted animations + Unity URP prefab." },
    ];
    const storyRule = std.story_canon_rule || "Every 2D still, dialogue portrait, cutscene, or marketing appearance is posed from the locked Base Canon 3D model first and painted over so characters never drift across Games 1–6.";
    return `
      <div class="canon-standard-banner">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
          <div>
            <span class="pill pill-amber">Studio Canon Standard</span>
            <h2 style="margin:6px 0 4px;font-size:17px;">Base Canon (3 Stages per Character) &amp; Story Canon</h2>
          </div>
          <span class="muted small">Applies to Tobin, Sprocket, and all 17 Supply Camp folks</span>
        </div>
        <div class="stage-grid-3">
          ${stages.map((st) => `
            <div class="stage-box">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                <strong style="font-size:13px;">Stage ${esc(st.stage)}: ${esc(st.name)}</strong>
                <code class="small" style="color:var(--amber);">${esc(st.artifact)}</code>
              </div>
              <div class="muted small">${esc(st.summary)}</div>
            </div>
          `).join("")}
        </div>
        <div class="story-canon-call">
          <strong style="color:var(--blue);">Story Canon:</strong>
          <span>${esc(storyRule)}</span>
        </div>
      </div>
    `;
  }

  const STORY_BUCKET_LABELS = {
    overall: "Overall Series",
    game1: "Game 1: Tobin's Cave",
    game2: "Game 2: 3-Deeper",
    game3: "Game 3: Supply Camp",
    game4: "Game 4: Automation",
    game5: "Game 5: Tycoon",
    game6: "Game 6: Finale",
  };

  const VISUAL_STYLE_PILLS = {
    game1: "2D Top-Down + 3D Underneath",
    game2: "Fully 3D",
    game3: "2.5D/3D",
    game4: "All 3D",
    game5: "All 2D Drawn",
    game6: "Mixed-Media Hybrid",
  };

  function getGameBucketMeta(gameKey, overview) {
    const games = overview?.games || [];
    const byId = {
      game1: games.find((g) => g.id === "tc-2d"),
      game2: games.find((g) => g.id === "tc-3d"),
      game3: games.find((g) => g.id === "tc-sc"),
    };
    const g = byId[gameKey];
    if (gameKey === "game1") {
      const sub = g?.subtitle || "";
      const label = sub.includes("Valve review") ? "In Valve Review · Jan 7" : "Ship Ready · Jan 7";
      return { statusLabel: label, pillClass: "pill-green" };
    }
    if (gameKey === "game2") {
      const br = g?.git?.branch ? ` · ${g.git.branch}` : "";
      return { statusLabel: `In Dev${br || " · Vertical Slice"}`, pillClass: "pill-amber" };
    }
    if (gameKey === "game3") {
      const br = g?.git?.branch ? ` · ${g.git.branch}` : " · daycycle-v2";
      return { statusLabel: `In Dev${br}`, pillClass: "pill-amber" };
    }
    if (gameKey === "game4") return { statusLabel: "Planned · Series Horizon", pillClass: "pill-muted" };
    if (gameKey === "game5") return { statusLabel: "Planned · Series Horizon", pillClass: "pill-muted" };
    return { statusLabel: "Planned · Series Finale", pillClass: "pill-blue" };
  }

  function formatColonPrefix(text) {
    const raw = String(text || "");
    const idx = raw.indexOf(":");
    if (idx > 0 && idx < 42) {
      return `<strong>${esc(raw.slice(0, idx + 1))}</strong> ${esc(raw.slice(idx + 1).trimStart())}`;
    }
    return esc(raw);
  }

  function renderStoryRawDocsToggle(narrative) {
    const storySections = narrative?.story_sections || [];
    const bibleSections = narrative?.bible_sections || [];
    if (!storySections.length && !bibleSections.length) return "";
    const renderSections = (sections) =>
      sections.map((s) => `
        <div class="card" style="margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <h4 style="margin:0;font-size:14px;">${esc(s.title)}</h4>
            ${s.has_spoilers ? `<span class="pill pill-red">Contains Spoilers</span>` : `<span class="pill pill-green">Safe Overview</span>`}
          </div>
          <pre class="small ${s.has_spoilers && !state.spoilerRevealed ? "spoiler-hidden" : ""}" style="white-space:pre-wrap;font-family:inherit;margin:0;color:var(--text-muted);">${esc(s.body)}</pre>
        </div>
      `).join("");

    return `
      <details id="story-raw-docs-details" class="story-raw-details" ${state.storyRawDocsOpen ? "open" : ""}>
        <summary>View Raw Source Docs (STORY.md / SERIES-bible.md)</summary>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <span class="muted small">Legacy raw markdown sections preserved for deep reference.</span>
          <button type="button" id="toggle-story-raw-spoilers" class="btn btn-sm ${state.spoilerRevealed ? "btn-danger" : "btn-primary"}">
            ${state.spoilerRevealed ? "Hide Story Spoilers" : "Reveal Story Spoilers"}
          </button>
        </div>
        <div class="grid-2">
          <div>
            <h4 style="margin:0 0 10px;">STORY.md</h4>
            ${renderSections(storySections)}
          </div>
          <div>
            <h4 style="margin:0 0 10px;">SERIES-bible.md</h4>
            ${renderSections(bibleSections)}
          </div>
        </div>
      </details>
    `;
  }

  function renderStoryBibleDashboardHtml(bible, narrative, overview) {
    const rawDocsHtml = renderStoryRawDocsToggle(narrative);
    if (!bible || !bible.buckets) {
      return `
        <div class="card">
          <div style="font-weight:700;margin-bottom:6px;">7-Bucket Story Bible Not Loaded</div>
          <div class="muted small">Expected <code>story_bible_7buckets</code> in synced snapshot. Run <code>scripts/export_admin_snapshot.py</code> and sync <code>director.json</code>.</div>
        </div>
        ${rawDocsHtml}
      `;
    }

    const order = Array.isArray(bible.bucket_order) && bible.bucket_order.length
      ? bible.bucket_order
      : ["overall", "game1", "game2", "game3", "game4", "game5", "game6"];
    const activeKey = bible.buckets[state.storyBucket] ? state.storyBucket : order[0];
    const b = bible.buckets[activeKey];

    const pillBarHtml = `
      <div class="story-bucket-bar" role="tablist" aria-label="7-Bucket Story Bible Navigation">
        ${order.map((key) => {
          const label = STORY_BUCKET_LABELS[key] || bible.buckets[key]?.label || bible.buckets[key]?.title || key;
          return `<button type="button" class="story-bucket-pill ${activeKey === key ? "active" : ""}" data-story-bucket="${esc(key)}">${esc(label)}</button>`;
        }).join("")}
      </div>
    `;

    let bucketBodyHtml = "";
    if (activeKey === "overall") {
      const pillars = b.story_pillars || [];
      const progression = b.six_game_progression || [];
      const portraitStd = b.universal_visual_and_portrait_standard || {};
      const guardrails = b.never_say_and_spoiler_guardrails || {};
      const cast = b.core_recurring_cast || [];
      const motifs = b.recurring_series_motifs || [];
      const arcs = b.character_arcs_across_series || {};
      const precedence = bible.canon_precedence || [];

      bucketBodyHtml = `
        <div class="story-hero-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
            <div>
              <span class="pill pill-amber">Bucket 0 · Overall Series Canon</span>
              <h2 style="margin:8px 0 4px;font-size:20px;">${esc(b.title || "Overall Series")}</h2>
            </div>
            ${precedence.length ? `
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <span class="muted small">Canon Precedence:</span>
                ${precedence.map((p) => `<span class="pill pill-muted">${esc(p)}</span>`).join("")}
              </div>
            ` : ""}
          </div>
          <div class="story-logline">
            <strong style="color:var(--amber);">Series Logline:</strong> ${esc(b.series_logline || "")}
          </div>
          <div class="grid-2">
            ${pillars.map((p) => `<div class="story-pillar-box">${esc(p)}</div>`).join("")}
          </div>
        </div>

        <div class="section-header" style="margin-top:8px;">
          <h2>6-Game Arc Progression</h2>
          <span class="muted small">Click any game card to jump directly into its story bucket</span>
        </div>
        <div class="story-arc-grid">
          ${progression.map((g, idx) => {
            const gameMeta = getGameBucketMeta(g.game, overview);
            const stylePill = VISUAL_STYLE_PILLS[g.game] || g.visual_style || "";
            return `
              <button type="button" class="story-arc-card" data-jump-bucket="${esc(g.game)}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;width:100%;">
                  <span class="pill pill-amber">Game ${idx + 1}</span>
                  <span class="pill ${gameMeta.pillClass}">${esc(gameMeta.statusLabel)}</span>
                </div>
                <div style="font-weight:700;font-size:15px;color:var(--text);">${esc(g.title)}</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                  <span class="pill pill-blue">${esc(stylePill)}</span>
                  <span class="muted small">${esc(g.genre)}</span>
                </div>
                <div class="small muted" style="line-height:1.5;">${esc(g.story_job)}</div>
                <div class="small" style="color:var(--amber);font-weight:600;margin-top:auto;">Open Game ${idx + 1} Bucket →</div>
              </button>
            `;
          }).join("")}
        </div>

        <div class="story-portrait-callout">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="pill pill-blue">${esc(portraitStd.rule_status || "LOCKED")} STANDARD</span>
              <h3 style="margin:0;font-size:16px;">Universal Off-Viewport Drawn Talking Portrait &amp; Lip-Sync Standard</h3>
            </div>
            <span class="muted small">Applies across all 6 games</span>
          </div>
          <div class="grid-2" style="margin-bottom:12px;">
            <div class="story-subbox">
              <div class="small" style="font-weight:700;color:var(--blue);margin-bottom:4px;">Drawn Over Base Canon 3D Model</div>
              <div class="small" style="color:var(--text);line-height:1.5;">${esc(portraitStd.drawn_portrait_rule || "")}</div>
            </div>
            <div class="story-subbox">
              <div class="small" style="font-weight:700;color:var(--amber);margin-bottom:4px;">Viseme Lip-Sync Architecture (Text Now · Voice Audio Later)</div>
              <div class="small" style="color:var(--text);line-height:1.5;">${esc(portraitStd.lip_sync_architecture || "")}</div>
            </div>
          </div>
          <div class="stage-grid-3">
            ${(portraitStd.base_canon_3_stages || []).map((st) => `
              <div class="stage-box small" style="color:var(--text-muted);">${formatColonPrefix(st)}</div>
            `).join("")}
          </div>
          ${(portraitStd.story_delivery_props || []).length ? `
            <div style="margin-top:12px;">
              <div class="small" style="font-weight:700;margin-bottom:6px;">Story Delivery &amp; Prop Rules</div>
              <ul class="story-list">
                ${portraitStd.story_delivery_props.map((item) => `<li>${esc(item)}</li>`).join("")}
              </ul>
            </div>
          ` : ""}
        </div>

        <div class="story-guardrails-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
            <h3 style="margin:0;font-size:16px;color:var(--red);">Never-Say &amp; Spoiler Guardrails</h3>
            <span class="pill pill-red">Enforced Until Game 5 Climax</span>
          </div>
          <div style="margin-bottom:12px;">
            <div class="small" style="font-weight:700;margin-bottom:6px;">Locked Kinship Words (Never Say Until Game 5)</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
              ${(guardrails.never_say_until_game5 || []).map((w) => `<span class="pill pill-red">${esc(w)}</span>`).join("")}
            </div>
            <div class="muted small">${esc(guardrails.never_say_scope_note || "")}</div>
          </div>
          <div style="margin-bottom:14px;">
            <div class="small" style="font-weight:700;margin-bottom:6px;">Marketing Spoiler Ban (Never Show in Storefronts, Trailers, or Devlogs)</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${(guardrails.marketing_spoiler_ban || []).map((item) => `<span class="pill pill-amber">${esc(item)}</span>`).join("")}
            </div>
          </div>
          <div class="grid-2">
            <div class="story-subbox">
              <div class="small" style="font-weight:700;color:var(--red);margin-bottom:6px;">World Secrets Never Stated Aloud</div>
              <ul class="story-list">
                ${(guardrails.world_secrets_never_stated_aloud || []).map((item) => `<li>${esc(item)}</li>`).join("")}
              </ul>
            </div>
            <div class="story-subbox">
              <div class="small" style="font-weight:700;color:var(--green);margin-bottom:6px;">Copy, Naming, &amp; Safety Rules (American English · Oxford Comma · Artifacts · Zero AI)</div>
              <ul class="story-list">
                ${(guardrails.player_facing_copy_and_safety_rules || []).map((item) => `<li>${esc(item)}</li>`).join("")}
              </ul>
            </div>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:16px;">
          <div class="card">
            <h3 style="margin:0 0 12px;font-size:16px;">Core Recurring Cast (${cast.length})</h3>
            <div style="display:flex;flex-direction:column;gap:10px;">
              ${cast.map((c) => `
                <div class="story-subbox">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                    <strong>${esc(c.name)}</strong>
                    <span class="pill pill-blue">${esc(c.role)}</span>
                  </div>
                  <div class="small" style="color:var(--amber);margin-bottom:4px;">${esc(c.canon_specs)}</div>
                  <div class="small muted">${esc(c.notes)}</div>
                </div>
              `).join("")}
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:16px;">
            <div class="card">
              <h3 style="margin:0 0 10px;font-size:16px;">Recurring Series Motifs (${motifs.length})</h3>
              <ul class="story-list">
                ${motifs.map((m) => `<li>${formatColonPrefix(m)}</li>`).join("")}
              </ul>
            </div>
            <div class="card">
              <h3 style="margin:0 0 10px;font-size:16px;">Character Arcs Across the Series</h3>
              <div class="story-subbox">
                <div class="small" style="font-weight:700;color:var(--amber);margin-bottom:6px;">Player ("The New Miner" / "Boss")</div>
                <ul class="story-list">
                  ${(arcs.player_arc || []).map((step) => `<li>${formatColonPrefix(step)}</li>`).join("")}
                </ul>
              </div>
              <div class="story-subbox">
                <div class="small" style="font-weight:700;color:var(--blue);margin-bottom:6px;">Tobin ("Old Tobin")</div>
                <ul class="story-list">
                  ${(arcs.tobin_arc || []).map((step) => `<li>${formatColonPrefix(step)}</li>`).join("")}
                </ul>
              </div>
            </div>
          </div>
        </div>
      `;
    } else {
      const gameMeta = getGameBucketMeta(activeKey, overview);
      const num = b.bucket_number || "";
      const stylePill = VISUAL_STYLE_PILLS[activeKey] || b.visual_ui_style || "";
      const beats = b.story_beats || {};
      const beatItems = [
        ["1", "Opening Hook", beats.opening_hook, false],
        ["2", "Middle Escalation", beats.middle_escalation, false],
        ["3", "Climax & Ending", beats.climax_and_ending, false],
        ["4", "Post-Game", beats.post_game, false],
        ["5", "Emotional Core", beats.emotional_core, true],
      ].filter(([, , val]) => Boolean(val));

      const charInfo = b.characters_and_portraits || {};
      let rosterHtml = "";
      if (Array.isArray(charInfo.appearing)) {
        rosterHtml = `
          <ul class="story-list">
            ${charInfo.appearing.map((ch) => `<li>${esc(ch)}</li>`).join("")}
          </ul>
        `;
      } else {
        const groups = [
          ["Core & Weekly Visitor", charInfo.core_and_visitor],
          ["Non-Romanceable Residents", charInfo.non_romanceable_residents],
          ["Romanceable Adult Residents", charInfo.romanceable_adult_residents],
          ["Extras & Animals", charInfo.extras_and_animals],
        ].filter(([, arr]) => Array.isArray(arr) && arr.length > 0);
        rosterHtml = `
          ${charInfo.total_roster_count ? `<div style="margin-bottom:10px;"><span class="pill pill-blue">Total Roster: ${esc(charInfo.total_roster_count)} Characters</span></div>` : ""}
          ${groups.map(([title, arr]) => `
            <div class="story-subbox">
              <div class="small" style="font-weight:700;color:var(--amber);margin-bottom:6px;">${esc(title)} (${arr.length})</div>
              <ul class="story-list">
                ${arr.map((item) => `<li>${esc(item)}</li>`).join("")}
              </ul>
            </div>
          `).join("")}
        `;
      }

      const reveals = b.reveals_and_foreshadowing || null;
      const payoffs = b.payoffs_and_finale_resolution || null;
      const nextBucketKey = num && Number(num) < 6 ? `game${Number(num) + 1}` : "";
      const embargoNote = Number(num) < 5
        ? "Pre-Game-5 Never-Say embargo ACTIVE (no kin/father/dad words linking player & Ezra)."
        : Number(num) === 5
          ? "Never-Say embargo LIFTS at Game 5 climax when Ezra's family record reveals the truth."
          : "Series Finale: Never-Say embargo lifted; all 5 games' threads converge.";

      bucketBodyHtml = `
        <div class="story-hero-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
            <div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
                <span class="pill pill-amber">Bucket ${esc(num)} of 6</span>
                <span class="pill ${gameMeta.pillClass}">${esc(gameMeta.statusLabel)}</span>
                <span class="pill pill-blue">Visual / UI: ${esc(stylePill)}</span>
                <span class="pill pill-muted">${esc(b.genre || "")}</span>
              </div>
              <h2 style="margin:0 0 6px;font-size:20px;">${esc(b.title || "")}</h2>
            </div>
            <button type="button" class="btn btn-sm" data-jump-bucket="overall">← Overall Series Standards</button>
          </div>
          <div class="small muted" style="line-height:1.55;margin-bottom:10px;">
            <strong style="color:var(--text);">Visual &amp; UI Direction (${esc(b.visual_ui_style || stylePill)}):</strong> ${esc(b.visual_ui_notes || "")}
          </div>
          <div class="story-canon-call">
            <strong style="color:var(--blue);">Overall Series Alignment:</strong>
            <span>Locked to the 3-stage Base Canon 3D pipeline &amp; Off-Viewport Drawn Portrait + Viseme Lip-Sync Standard. ${esc(embargoNote)}</span>
          </div>
        </div>

        <div class="grid-2" style="align-items:start;">
          <div style="display:flex;flex-direction:column;gap:16px;">
            <div class="card">
              <h3 style="margin:0 0 12px;font-size:16px;">Story Beats</h3>
              <div class="story-beats-timeline">
                ${beatItems.map(([n, label, text, isCore]) => `
                  <div class="story-beat-card ${isCore ? "is-core" : ""}">
                    <div class="story-beat-num">${esc(n)}</div>
                    <div>
                      <div class="small" style="font-weight:700;color:${isCore ? "var(--amber)" : "var(--text)"};margin-bottom:3px;">${esc(label)}</div>
                      <div class="small" style="color:var(--text-muted);line-height:1.55;">${esc(text)}</div>
                    </div>
                  </div>
                `).join("")}
              </div>
            </div>

            <div class="card">
              <h3 style="margin:0 0 10px;font-size:16px;">Characters &amp; Off-Viewport Lip-Sync Portrait Needs</h3>
              <div class="story-canon-call" style="margin-bottom:12px;">
                <strong style="color:var(--blue);">Off-Viewport Portrait &amp; Lip-Sync Rule:</strong>
                <span>${esc(charInfo.portrait_and_lipsync_needs || "")}</span>
              </div>
              ${rosterHtml}
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:16px;">
            <div class="card">
              <h3 style="margin:0 0 12px;font-size:16px;">${payoffs ? "Finale Payoffs &amp; Series Thread Resolution" : "Key Reveals, Foreshadowing, &amp; Handoff to Next Game"}</h3>
              ${reveals ? `
                <div class="story-subbox">
                  <div class="small" style="font-weight:700;color:var(--amber);margin-bottom:6px;">Key Reveals</div>
                  <ul class="story-list">
                    ${(reveals.key_reveals || []).map((item) => `<li>${esc(item)}</li>`).join("")}
                  </ul>
                </div>
                <div class="story-subbox">
                  <div class="small" style="font-weight:700;color:var(--blue);margin-bottom:6px;">Ezra Fragments &amp; Foreshadowing Planted</div>
                  <ul class="story-list">
                    ${(reveals.ezra_fragments_planted || []).map((item) => `<li>${esc(item)}</li>`).join("")}
                  </ul>
                </div>
              ` : ""}
              ${payoffs ? `
                <div class="story-subbox">
                  <div class="small" style="font-weight:700;color:var(--green);margin-bottom:6px;">Series Threads Resolved</div>
                  <ul class="story-list">
                    ${(payoffs.series_threads_resolved || []).map((item) => `<li>${esc(item)}</li>`).join("")}
                  </ul>
                </div>
              ` : ""}
              ${b.connection_to_next_game ? `
                <div class="story-handoff-box">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px;">
                    <strong class="small" style="color:var(--green);">Handoff to Game ${Number(num) + 1}</strong>
                    ${nextBucketKey ? `<button type="button" class="btn btn-sm" data-jump-bucket="${esc(nextBucketKey)}">Jump to Game ${Number(num) + 1} →</button>` : ""}
                  </div>
                  <div class="small" style="color:var(--text);line-height:1.5;">${esc(b.connection_to_next_game)}</div>
                </div>
              ` : ""}
            </div>

            <div class="card">
              <h3 style="margin:0 0 10px;font-size:16px;">Unique Asset / UI Differences vs. Overall Canon</h3>
              <ul class="story-list">
                ${(b.unique_differences_vs_overall || []).map((item) => `<li>${esc(item)}</li>`).join("")}
              </ul>
            </div>
          </div>
        </div>
      `;
    }

    return pillBarHtml + bucketBodyHtml + rawDocsHtml;
  }

  function bindStoryBibleDashboardEvents(container, rerender) {
    container.querySelectorAll("[data-story-bucket], [data-jump-bucket]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-story-bucket") || btn.getAttribute("data-jump-bucket");
        if (key) {
          state.storyBucket = key;
          rerender();
        }
      });
    });

    const detailsEl = container.querySelector("#story-raw-docs-details");
    detailsEl?.addEventListener("toggle", () => {
      state.storyRawDocsOpen = Boolean(detailsEl.open);
    });

    container.querySelector("#toggle-story-raw-spoilers")?.addEventListener("click", () => {
      state.spoilerRevealed = !state.spoilerRevealed;
      state.storyRawDocsOpen = true;
      rerender();
    });
  }

  function renderCanon() {
    const container = $("#tab-canon");
    if (!container) return;

    if (!state.director?.canon) {
      container.innerHTML = renderAwaitingBox("Universe, Canon, & Assets");
      return;
    }

    const canon = state.director.canon;
    const objCanon = canon.objects_canon || { objects: [], characters: [], counts: {} };
    const pipeline = canon.canon_pipeline || { summary: {}, characters: [] };
    const charCount = (pipeline.characters || []).length;
    const sceneArt = canon.scene_art || { summary: {}, games: [] };
    const sceneTotal = sceneArt.summary?.total ?? 0;
    const fbPayload = canon.canon_feedback || { summary: {}, pending_list: [], items: {} };
    const pendingList = fbPayload.pending_list || [];
    const pendingCount = fbPayload.summary?.pending_revisions ?? pendingList.length;
    const lockedCount = fbPayload.summary?.locked_canon ?? 0;
    const narrative = canon.narrative || {
      story_sections: [],
      bible_sections: [],
      locked_never_say_words: [],
      locked_marketing_visuals: [],
    };
    const activeGames = state.director.overview?.games || [];
    const futureGames = state.director.overview?.roadmap_future || [];
    const bannerHtml = renderCanonStandardBanner(pipeline);

    const pendingBannerHtml = `
      <div class="pending-rev-banner">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="pill ${pendingCount > 0 ? "pill-amber" : "pill-green"}">Pending Agent Revisions: ${pendingCount}</span>
            <span class="pill pill-green">Locked as Canon: ${lockedCount}</span>
            <span class="muted small">Synced from local Director's Portal review queue.</span>
          </div>
          <button type="button" id="toggle-pending-panel-btn" class="btn btn-sm ${state.showPendingPanel ? "btn-primary" : ""}">
            ${state.showPendingPanel ? "Hide Revision Queue" : `View Revision Queue (${pendingCount})`}
          </button>
        </div>
        ${state.showPendingPanel ? `
          <div style="margin-top:12px;display:flex;flex-direction:column;gap:8px;">
            ${pendingList.length > 0 ? pendingList.map((it) => `
              <div class="card pending-rev-row" style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;cursor:pointer;" data-rev-type="${esc(it.target_type)}" data-rev-char="${esc(it.character_id || "")}" data-rev-target="${esc(it.target_id)}">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span class="pill ${statusPillClass(it.status)}">${esc(formatCanonFeedbackLabel(it.status))}</span>
                    <strong>${esc(it.label)}</strong>
                    ${it.game ? `<span class="muted small">(${esc(it.game)})</span>` : ""}
                  </div>
                  ${it.note ? `<div class="small" style="margin-top:4px;">${esc(it.note)}</div>` : ""}
                  ${it.path ? `<div class="mono small muted" style="margin-top:2px;">${esc(it.path)}</div>` : ""}
                </div>
                <span class="btn btn-sm">Inspect →</span>
              </div>
            `).join("") : `<div class="muted small">No pending agent revisions in the synced snapshot.</div>`}
          </div>
        ` : ""}
      </div>
    `;

    const subtabs = `
      <div class="subtabs">
        <button type="button" class="subtab-btn ${state.canonSubtab === "pipeline" ? "active" : ""}" data-sub="pipeline">
          Character Canon Matrix (${charCount})
        </button>
        <button type="button" class="subtab-btn ${state.canonSubtab === "scenes" ? "active" : ""}" data-sub="scenes">
          Scene &amp; Painted Art (${sceneTotal})
        </button>
        <button type="button" class="subtab-btn ${state.canonSubtab === "objects" ? "active" : ""}" data-sub="objects">
          Canon Objects &amp; Characters (${objCanon.objects.length + objCanon.characters.length})
        </button>
        <button type="button" class="subtab-btn ${state.canonSubtab === "arc" ? "active" : ""}" data-sub="arc">
          6-Game Series Arc &amp; Spoiler Veil
        </button>
        <button type="button" class="subtab-btn ${state.canonSubtab === "bible" ? "active" : ""}" data-sub="bible">
          Story &amp; Series Bible + Never-Say List
        </button>
      </div>
    `;

    let bodyHtml = "";
    if (state.canonSubtab === "pipeline") {
      const sum = pipeline.summary || {};
      const filterPills = [
        ["all", `All Characters (${sum.total ?? charCount})`],
        ["core", "Core Cast (Tobin & Sprocket)"],
        ["pending_revisions", `Pending Agent Revisions (${(pipeline.characters || []).filter((c) => c.has_pending_revision).length})`],
        ["has_violations", `Has Canon Flags (${sum.with_violations ?? 0})`],
        ["stage2_ready", `Stage 2 Ready (${sum.stage2_cleaned ?? 0})`],
        ["awaiting_meshy6", `Awaiting Meshy-6 (${sum.awaiting_meshy6 ?? 0})`],
        ["needs_rig", "Needs Stage 3 Rig"],
      ];
      bodyHtml = charCount > 0 ? `
        <div class="grid-4" style="margin-bottom:14px;">
          <div class="card"><div class="muted small">Tracked Characters</div><div style="font-size:24px;font-weight:700;">${sum.total ?? charCount}</div></div>
          <div class="card"><div class="muted small">Stage 1: A-Pose Concept</div><div style="font-size:24px;font-weight:700;color:var(--green);">${sum.stage1_locked ?? 0} / ${sum.total ?? charCount}</div></div>
          <div class="card"><div class="muted small">Stage 2: Cleaned 3D Base</div><div style="font-size:24px;font-weight:700;color:var(--green);">${sum.stage2_cleaned ?? 0} <span class="small muted">(${sum.awaiting_meshy6 ?? 0} awaiting Meshy-6)</span></div></div>
          <div class="card"><div class="muted small">Stage 3: Rigged &amp; Prefabbed</div><div style="font-size:24px;font-weight:700;color:var(--amber);">${sum.stage3_rigged ?? 0} / ${sum.total ?? charCount}</div></div>
        </div>
        <div class="canon-filter-row" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
          <div class="pill-scroll-row" style="display:flex;gap:6px;flex-wrap:wrap;">
            ${filterPills.map(([k, lbl]) => `<button type="button" class="btn btn-sm ${state.pipelineFilter === k ? "btn-primary" : ""}" data-pipe-filter="${esc(k)}">${esc(lbl)}</button>`).join("")}
          </div>
          <input id="pipeline-search" class="search-input" type="search" placeholder="Search character name, id, or role…" value="${esc(state.pipelineSearch)}" />
        </div>
        <div id="pipeline-matrix-root"></div>
      ` : renderAwaitingBox("Character Canon Matrix");
    } else if (state.canonSubtab === "scenes") {
      const sSum = sceneArt.summary || {};
      const byGame = sSum.by_game || {};
      const gamePills = [
        ["all", `All Games (${sceneTotal})`],
        ["game1_2d", `Game 1: Tobin's Cave 2D (${byGame.game1_2d ?? 0})`],
        ["game2_3d", `Game 2: 3D (${byGame.game2_3d ?? 0})`],
        ["game3_sc", `Game 3: Supply Camp (${byGame.game3_sc ?? 0})`],
        ["studio_review", `Studio / Review Renders (${byGame.studio_review ?? 0})`],
      ];
      const subCats = ["All", "Story & Splash Art", "Backdrops & Environments", "Buildings & Props", "Papers & Narrative Props", "Painted Art & Renders"];
      bodyHtml = sceneTotal > 0 ? `
        <div class="grid-4" style="margin-bottom:14px;">
          <div class="card"><div class="muted small">Game 1: Tobin's Cave (2D)</div><div style="font-size:24px;font-weight:700;color:var(--amber);">${byGame.game1_2d ?? 0}</div></div>
          <div class="card"><div class="muted small">Game 2: 3-Deeper (3D)</div><div style="font-size:24px;font-weight:700;">${byGame.game2_3d ?? 0}</div></div>
          <div class="card"><div class="muted small">Game 3: Supply Camp</div><div style="font-size:24px;font-weight:700;">${byGame.game3_sc ?? 0}</div></div>
          <div class="card"><div class="muted small">Studio / Review Renders</div><div style="font-size:24px;font-weight:700;color:var(--blue);">${byGame.studio_review ?? 0}</div></div>
        </div>
        <div class="canon-filter-row" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div class="pill-scroll-row" style="display:flex;gap:6px;flex-wrap:wrap;">
            ${gamePills.map(([k, lbl]) => `<button type="button" class="btn btn-sm ${state.sceneGameFilter === k ? "btn-primary" : ""}" data-scene-game="${esc(k)}">${esc(lbl)}</button>`).join("")}
          </div>
          <div class="canon-filter-controls" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <select id="scene-cat-filter">
              ${subCats.map((c) => `<option value="${esc(c)}" ${state.sceneCategoryFilter === c ? "selected" : ""}>${esc(c === "All" ? "All Art Categories" : c)}</option>`).join("")}
            </select>
            <input id="scene-search" class="search-input" type="search" placeholder="Search filename or path…" value="${esc(state.sceneSearch)}" />
            <label class="small" style="display:flex;align-items:center;gap:5px;cursor:pointer;">
              <input type="checkbox" id="scene-pending-only" ${state.scenePendingOnly ? "checked" : ""} /> Pending only
            </label>
            <label class="small" style="display:flex;align-items:center;gap:5px;cursor:pointer;">
              <input type="checkbox" id="scene-show-spoilers" ${state.sceneShowSpoilers ? "checked" : ""} /> Show spoiler scenes
            </label>
          </div>
        </div>
        <div id="scene-art-root"></div>
      ` : renderAwaitingBox("Scene & Painted Art");
    } else if (state.canonSubtab === "objects") {
      const c = objCanon.counts || {};
      bodyHtml = `
        <div class="grid-4" style="margin-bottom:14px;">
          <div class="card"><div class="muted small">Canon Objects</div><div style="font-size:24px;font-weight:700;">${c.total_objects ?? objCanon.objects.length}</div></div>
          <div class="card"><div class="muted small">Characters &amp; Creatures</div><div style="font-size:24px;font-weight:700;">${c.total_characters ?? objCanon.characters.length}</div></div>
          <div class="card"><div class="muted small">Locked Canon / Approved</div><div style="font-size:24px;font-weight:700;color:var(--green);">${c.locked_canon ?? 0}</div></div>
          <div class="card"><div class="muted small">In Progress / Check</div><div style="font-size:24px;font-weight:700;color:var(--amber);">${(c.in_progress ?? 0) + (c.check ?? 0)}</div></div>
        </div>

        <div class="canon-filter-controls" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
          <input id="canon-search" class="search-input" type="search" placeholder="Search objects, characters, or notes…" value="${esc(state.canonSearch)}" />
          <select id="canon-status-filter">
            ${["ALL", "SAME", "IN PROGRESS", "CHECK", "LOCKED CANON", "APPROVED", "CANDIDATE", "CONCEPT READY", "NONE"]
              .map((opt) => `<option value="${esc(opt)}" ${state.canonStatusFilter === opt ? "selected" : ""}>${opt === "ALL" ? "All Statuses" : esc(opt)}</option>`)
              .join("")}
          </select>
        </div>
        <div id="canon-cards-root"></div>
      `;
    } else if (state.canonSubtab === "arc") {
      const activeArcHtml = activeGames.map((g, idx) => `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span class="pill pill-green">Game ${idx + 1} · Active</span>
            <span class="muted small">${esc(g.price)} · ${esc(g.target_date)}</span>
          </div>
          <h3 style="margin:0 0 6px;font-size:15px;">${esc(g.title)}</h3>
          <p class="muted small" style="margin:0;">${esc(g.subtitle)}</p>
        </div>
      `).join("");

      const futureArcHtml = futureGames.map((f) => `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span class="pill pill-muted">Game ${f.number}</span>
            <span class="muted small">${esc(f.genre)}</span>
          </div>
          <h3 style="margin:0 0 6px;font-size:15px;">${esc(f.title)}</h3>
          <p class="muted small" style="margin:0 0 10px;">${esc(f.public_summary)}</p>
          <div style="padding:10px;border-radius:8px;background:#12151d;border:1px solid var(--border);">
            <div class="small" style="color:var(--red);font-weight:700;margin-bottom:4px;">CANON SPOILER (INTERNAL)</div>
            <div class="small ${state.spoilerRevealed ? "" : "spoiler-hidden"}">${esc(f.spoiler_detail)}</div>
          </div>
        </div>
      `).join("");

      const neverSayPills = (narrative.locked_never_say_words || []).map((w) => `<span class="pill pill-red">${esc(w)}</span>`).join(" ");
      const lockedVis = (narrative.locked_marketing_visuals || []).map((v) => `<span class="pill pill-amber">${esc(v)}</span>`).join(" ");

      bodyHtml = `
        <div class="card" style="border-color:rgba(239,91,91,0.45);margin-bottom:16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
            <div>
              <h3 style="margin:0 0 6px;color:var(--red);">Locked Canon Never-Say List (Until Game 5)</h3>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">${neverSayPills}</div>
              <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                <span class="muted small" style="margin-right:4px;">Never show in marketing:</span>${lockedVis}
              </div>
            </div>
            <button type="button" id="toggle-canon-spoilers" class="btn ${state.spoilerRevealed ? "btn-danger" : "btn-primary"}">
              ${state.spoilerRevealed ? "Hide Canon Spoilers" : "Reveal Canon Spoilers"}
            </button>
          </div>
        </div>

        <h3 style="margin:0 0 10px;font-size:16px;">Games 1–3 (Active Trilogy)</h3>
        <div class="grid-3" style="margin-bottom:18px;">${activeArcHtml}</div>

        <h3 style="margin:0 0 10px;font-size:16px;">Games 4–6 (Series Horizon)</h3>
        <div class="grid-3">${futureArcHtml}</div>
      `;
    } else {
      bodyHtml = renderStoryBibleDashboardHtml(canon.story_bible_7buckets, narrative, state.director.overview);
    }

    container.innerHTML = bannerHtml + pendingBannerHtml + subtabs + bodyHtml;

    $("#toggle-pending-panel-btn")?.addEventListener("click", () => {
      state.showPendingPanel = !state.showPendingPanel;
      renderCanon();
    });

    container.querySelectorAll(".pending-rev-row").forEach((rowEl) => {
      rowEl.addEventListener("click", () => {
        const revChar = rowEl.getAttribute("data-rev-char");
        const revTarget = rowEl.getAttribute("data-rev-target");
        if (revChar) {
          openCloudCharacterInspector(revChar);
          return;
        }
        for (const g of sceneArt.games || []) {
          const match = (g.items || []).find((it) => it.target_id === revTarget);
          if (match) {
            openCloudSceneInspector(match);
            return;
          }
        }
      });
    });

    container.querySelectorAll(".subtab-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.canonSubtab = b.getAttribute("data-sub") || "pipeline";
        renderCanon();
      });
    });

    $("#toggle-canon-spoilers")?.addEventListener("click", () => {
      state.spoilerRevealed = !state.spoilerRevealed;
      renderCanon();
    });

    if (state.canonSubtab === "bible") {
      bindStoryBibleDashboardEvents(container, renderCanon);
    }

    if (state.canonSubtab === "pipeline" && charCount > 0) {
      const drawPipeline = () => {
        const q = (state.pipelineSearch || "").toLowerCase();
        const pf = state.pipelineFilter || "all";
        const rows = (pipeline.characters || []).filter((ch) => {
          if (pf === "core" && ch.category !== "Core Cast") return false;
          if (pf === "pending_revisions" && !ch.has_pending_revision) return false;
          if (pf === "has_violations" && !(ch.violations_count > 0)) return false;
          if (pf === "stage2_ready" && !ch.stage2_ready) return false;
          if (pf === "awaiting_meshy6" && !ch.awaiting_meshy6) return false;
          if (pf === "needs_rig" && ch.stage3_ready) return false;
          if (q && !`${ch.name} ${ch.id} ${ch.role} ${ch.category}`.toLowerCase().includes(q)) return false;
          return true;
        });
        const root = $("#pipeline-matrix-root");
        if (!root) return;
        root.innerHTML = `
          <div class="card">
            <div class="muted small" style="margin-bottom:8px;">Click any character row to open the <strong>Character Asset &amp; Canon Inspector</strong> (assets across Base Canon + Games 1, 2, &amp; 3 and automated canon checks).</div>
            <div class="table-wrap">
              <table class="pipeline-table">
                <thead>
                  <tr>
                    <th>Character</th>
                    <th>Height</th>
                    <th>Stage 1 · Concept</th>
                    <th>Stage 2 · 3D Base</th>
                    <th>Stage 3 · Rigged</th>
                    <th>3-Game Assets</th>
                    <th>Canon Flags &amp; Review</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${rows.map((ch) => {
                    const ac = ch.asset_counts || {};
                    const vCount = ch.violations_count || 0;
                    const errCount = ch.error_violations_count || 0;
                    const fbStatus = ch.feedback?.status;
                    return `
                      <tr class="pipeline-row-clickable" data-char-id="${esc(ch.id)}">
                        <td>
                          <div style="display:flex;align-items:center;gap:10px;">
                            <div class="char-thumb-placeholder mono">${esc(ch.id.slice(0, 3).toUpperCase())}</div>
                            <div>
                              <div style="font-weight:700;">${esc(ch.name)} <span class="mono muted small">(${esc(ch.id)})</span></div>
                              <div class="muted small">${esc(ch.role)} · ${esc(ch.category)}</div>
                            </div>
                          </div>
                        </td>
                        <td class="mono small">${esc(ch.target_height)}</td>
                        <td><span class="pill ${statusPillClass(ch.stage1_tone)}">${esc(ch.stage1_status)}</span></td>
                        <td><span class="pill ${statusPillClass(ch.stage2_tone)}">${esc(ch.stage2_status)}</span></td>
                        <td><span class="pill ${statusPillClass(ch.stage3_tone)}">${esc(ch.stage3_status)}</span></td>
                        <td class="mono small muted">Base ${ac.base_canon ?? 0} · 2D ${ac.game1_2d ?? 0} · 3D ${ac.game2_3d ?? 0} · SC ${ac.game3_sc ?? 0}</td>
                        <td>
                          <div style="display:flex;gap:5px;flex-wrap:wrap;">
                            ${vCount > 0 ? `<span class="pill ${errCount > 0 ? "pill-red" : "pill-amber"}">${vCount} flag${vCount === 1 ? "" : "s"}</span>` : `<span class="pill pill-green">0 flags</span>`}
                            ${fbStatus ? `<span class="pill ${statusPillClass(fbStatus)}">${esc(formatCanonFeedbackLabel(fbStatus))}</span>` : ""}
                            ${ch.pending_revisions_count > 0 ? `<span class="pill pill-amber">${ch.pending_revisions_count} queued</span>` : ""}
                          </div>
                        </td>
                        <td><button type="button" class="btn btn-sm">Inspect →</button></td>
                      </tr>
                    `;
                  }).join("")}
                </tbody>
              </table>
            </div>
          </div>
        `;
        root.querySelectorAll("[data-char-id]").forEach((tr) => {
          tr.addEventListener("click", () => {
            openCloudCharacterInspector(tr.getAttribute("data-char-id"));
          });
        });
      };
      drawPipeline();
      container.querySelectorAll("[data-pipe-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.pipelineFilter = btn.getAttribute("data-pipe-filter") || "all";
          renderCanon();
        });
      });
      $("#pipeline-search")?.addEventListener("input", (e) => {
        state.pipelineSearch = e.target.value;
        drawPipeline();
      });
    }

    if (state.canonSubtab === "scenes" && sceneTotal > 0) {
      const sceneLookup = new Map();
      const drawScenes = () => {
        const q = (state.sceneSearch || "").toLowerCase();
        const gf = state.sceneGameFilter || "all";
        const cf = state.sceneCategoryFilter || "All";
        const pendOnly = Boolean(state.scenePendingOnly);
        const showSpoilers = Boolean(state.sceneShowSpoilers);

        const root = $("#scene-art-root");
        if (!root) return;

        const visibleGroups = (sceneArt.games || []).filter((g) => gf === "all" || g.id === gf);
        root.innerHTML = visibleGroups.map((g) => {
          const items = (g.items || []).filter((it) => {
            if (cf !== "All" && it.sub_category !== cf) return false;
            if (!showSpoilers && it.is_spoiler) return false;
            if (pendOnly) {
              const st = it.feedback?.status;
              if (st !== "needs_edit" && st !== "flag_violation") return false;
            }
            if (q && !`${it.name} ${it.repo_path} ${it.sub_category}`.toLowerCase().includes(q)) return false;
            return true;
          });
          items.forEach((it) => sceneLookup.set(it.target_id, it));

          return `
            <div style="margin-bottom:22px;">
              <h3 style="margin:0 0 10px;font-size:16px;">${esc(g.label)} <span class="muted small">(${items.length} shown)</span></h3>
              ${items.length > 0 ? `
                <div class="asset-group-grid">
                  ${items.map((it) => {
                    const st = it.feedback?.status || "unreviewed";
                    return `
                      <div class="scene-card status-${esc(st)}" data-scene-target="${esc(it.target_id)}">
                        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                          <strong style="font-size:13px;word-break:break-word;">${esc(it.name)}</strong>
                          ${it.is_spoiler ? `<span class="pill pill-red">Spoiler</span>` : ""}
                        </div>
                        <div class="muted small">${esc(it.sub_category)} · ${esc(it.dimensions ? `${it.dimensions} · ` : "")}${esc(it.size_kb)} KB</div>
                        <div class="mono muted small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${esc(it.repo_path)}">${esc(it.repo_path)}</div>
                        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:2px;">
                          ${st !== "unreviewed" ? `<span class="pill ${statusPillClass(st)}">${esc(formatCanonFeedbackLabel(st))}</span>` : `<span class="pill pill-muted">Click to inspect</span>`}
                        </div>
                      </div>
                    `;
                  }).join("")}
                </div>
              ` : `<div class="card muted small">No scenes match the current filters in ${esc(g.label)}.</div>`}
            </div>
          `;
        }).join("");

        root.querySelectorAll("[data-scene-target]").forEach((card) => {
          card.addEventListener("click", () => {
            const item = sceneLookup.get(card.getAttribute("data-scene-target"));
            if (item) openCloudSceneInspector(item);
          });
        });
      };

      drawScenes();
      container.querySelectorAll("[data-scene-game]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.sceneGameFilter = btn.getAttribute("data-scene-game") || "all";
          renderCanon();
        });
      });
      $("#scene-cat-filter")?.addEventListener("change", (e) => {
        state.sceneCategoryFilter = e.target.value;
        drawScenes();
      });
      $("#scene-search")?.addEventListener("input", (e) => {
        state.sceneSearch = e.target.value;
        drawScenes();
      });
      $("#scene-pending-only")?.addEventListener("change", (e) => {
        state.scenePendingOnly = e.target.checked;
        drawScenes();
      });
      $("#scene-show-spoilers")?.addEventListener("change", (e) => {
        state.sceneShowSpoilers = e.target.checked;
        drawScenes();
      });
    }

    if (state.canonSubtab === "objects") {
      const drawObjects = () => {
        const q = state.canonSearch.toLowerCase();
        const st = state.canonStatusFilter;
        const objs = objCanon.objects.filter((o) => (st === "ALL" || o.status_tag === st) && JSON.stringify(o).toLowerCase().includes(q));
        const chars = objCanon.characters.filter((ch) => (st === "ALL" || ch.status_tag === st) && JSON.stringify(ch).toLowerCase().includes(q));

        const root = $("#canon-cards-root");
        if (!root) return;
        root.innerHTML = `
          <h3 style="margin:4px 0 10px;">Canon Objects (${objs.length})</h3>
          <div class="grid-2" style="margin-bottom:18px;">
            ${objs.map((o) => `
              <div class="card">
                <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:8px;">
                  <strong>${esc(o.name)}</strong>
                  <span class="pill ${statusPillClass(o.status_tag)}">${esc(o.status_tag)}</span>
                </div>
                <div class="small" style="margin-bottom:6px;"><strong>Canonical:</strong> <span class="muted">${esc(o.canonical)}</span></div>
                <div class="small muted"><strong>2D:</strong> ${esc(o.tc2d || "-")}</div>
                <div class="small muted"><strong>3D:</strong> ${esc(o.tc3d || "-")}</div>
                <div class="small muted"><strong>SC:</strong> ${esc(o.sc || "-")}</div>
              </div>
            `).join("")}
          </div>
          <h3 style="margin:4px 0 10px;">Characters &amp; Creatures (${chars.length})</h3>
          <div class="grid-3">
            ${chars.map((ch) => `
              <div class="card">
                <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:8px;">
                  <strong>${esc(ch.name)}</strong>
                  <span class="pill ${statusPillClass(ch.status_tag)}">${esc(ch.status_tag)}</span>
                </div>
                <div class="small"><strong>Model:</strong> <span class="muted">${esc(ch.canonical)}</span></div>
                <div class="small muted" style="margin-top:4px;"><strong>Used Today:</strong> ${esc(ch.used_today)}</div>
              </div>
            `).join("")}
          </div>
        `;
      };
      drawObjects();

      $("#canon-search")?.addEventListener("input", (e) => {
        state.canonSearch = e.target.value;
        drawObjects();
      });
      $("#canon-status-filter")?.addEventListener("change", (e) => {
        state.canonStatusFilter = e.target.value;
        drawObjects();
      });
    }
  }

  // ---------- TAB 2B: QA & STUDIO CHECKLISTS ----------
  function formatReviewLabel(status) {
    if (status === "valid") return "Valid";
    if (status === "needs_edit") return "Needs Edit";
    if (status === "rejected") return "Not Valid / Remove";
    return "Unreviewed";
  }

  function renderChecklists() {
    const container = $("#tab-checklists");
    if (!container) return;

    if (!state.director?.checklists) {
      container.innerHTML = renderAwaitingBox("QA & Studio Checklists");
      return;
    }

    const data = state.director.checklists;
    const sum = data.summary || { total: 0, unreviewed: 0, valid: 0, needs_edit: 0, rejected: 0 };
    const cats = ["All", ...(data.categories || [])];
    const catCounts = {};
    for (const it of data.items || []) {
      catCounts[it.category] = (catCounts[it.category] || 0) + 1;
    }

    const statCards = [
      ["all", "Total Items", sum.total, ""],
      ["unreviewed", "Unreviewed", sum.unreviewed, "color:var(--text-muted);"],
      ["valid", "Valid", sum.valid, "color:var(--green);"],
      ["needs_edit", "Needs Edit", sum.needs_edit, "color:var(--amber);"],
      ["rejected", "Not Valid / Remove", sum.rejected, "color:var(--red);"],
    ];

    container.innerHTML = `
      <div class="grid-5" style="margin-bottom:16px;">
        ${statCards.map(([k, lbl, val, style]) => `
          <div class="card summary-stat-card ${state.checklistStatusFilter === k ? "active" : ""}" data-chk-stat="${esc(k)}">
            <div class="muted small">${esc(lbl)}</div>
            <div style="font-size:24px;font-weight:700;${style}">${val}</div>
          </div>
        `).join("")}
      </div>

      <div class="card" style="margin-bottom:14px;">
        <div class="canon-filter-row" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div class="canon-filter-controls" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
            <input id="chk-search" class="search-input" type="search" placeholder="Search ID (ST-03, DM-10), title, or source file…" value="${esc(state.checklistSearch)}" />
            <select id="chk-status-filter">
              <option value="all" ${state.checklistStatusFilter === "all" ? "selected" : ""}>All Statuses</option>
              <option value="unreviewed" ${state.checklistStatusFilter === "unreviewed" ? "selected" : ""}>Unreviewed (${sum.unreviewed})</option>
              <option value="valid" ${state.checklistStatusFilter === "valid" ? "selected" : ""}>Valid (${sum.valid})</option>
              <option value="needs_edit" ${state.checklistStatusFilter === "needs_edit" ? "selected" : ""}>Needs Edit (${sum.needs_edit})</option>
              <option value="rejected" ${state.checklistStatusFilter === "rejected" ? "selected" : ""}>Not Valid / Remove (${sum.rejected})</option>
            </select>
          </div>
          <span class="muted small">Synced snapshot · Mark Valid / Needs Edit / Reject locally in Studio Director's Portal</span>
        </div>

        <div class="pill-scroll-row" style="display:flex;gap:6px;flex-wrap:wrap;">
          ${cats.map((c) => {
            const count = c === "All" ? (data.items || []).length : (catCounts[c] || 0);
            return `<button type="button" class="btn btn-sm ${state.checklistCategory === c ? "btn-primary" : ""}" data-chk-cat="${esc(c)}">${esc(c)} (${count})</button>`;
          }).join("")}
        </div>
      </div>

      <div id="checklist-items-root"></div>
    `;

    const drawItems = () => {
      const q = (state.checklistSearch || "").toLowerCase();
      const cat = state.checklistCategory || "All";
      const sf = state.checklistStatusFilter || "all";

      const filtered = (data.items || []).filter((it) => {
        if (cat !== "All" && it.category !== cat) return false;
        if (sf !== "all" && (it.review_status || "unreviewed") !== sf) return false;
        if (q) {
          const hay = `${it.id} ${it.category} ${it.group} ${it.title} ${it.description} ${it.source_file} ${it.review_note || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const root = $("#checklist-items-root");
      if (!root) return;
      if (filtered.length === 0) {
        root.innerHTML = `<div class="card"><div class="muted">No checklist items match your current filter.</div></div>`;
        return;
      }

      root.innerHTML = `
        <div class="muted small" style="margin-bottom:10px;">Showing ${filtered.length} of ${(data.items || []).length} checklist items</div>
        ${filtered.map((it) => {
          const st = it.review_status || "unreviewed";
          return `
            <div class="checklist-card status-${esc(st)}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span class="pill pill-blue mono">${esc(it.id)}</span>
                  <span class="pill pill-muted">${esc(it.category)}</span>
                  ${it.priority && it.priority !== "-" ? `<span class="pill pill-amber">${esc(it.priority)}</span>` : ""}
                  ${it.method && it.method !== "-" ? `<span class="muted small mono">${esc(it.method)}</span>` : ""}
                </div>
                <span class="pill ${statusPillClass(st)}">${esc(formatReviewLabel(st))}</span>
              </div>
              <div style="font-weight:700;font-size:15px;margin-bottom:4px;">${esc(it.title)}</div>
              <div class="small" style="color:var(--text-muted);margin-bottom:8px;line-height:1.55;">${esc(it.description)}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <span class="mono small muted">Source: ${esc(it.source_file)}</span>
                ${it.review_note ? `<span class="small" style="color:var(--amber);">Note: ${esc(it.review_note)}</span>` : ""}
              </div>
            </div>
          `;
        }).join("")}
      `;
    };

    drawItems();

    container.querySelectorAll("[data-chk-stat]").forEach((card) => {
      card.addEventListener("click", () => {
        state.checklistStatusFilter = card.getAttribute("data-chk-stat") || "all";
        renderChecklists();
      });
    });

    container.querySelectorAll("[data-chk-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.checklistCategory = btn.getAttribute("data-chk-cat") || "All";
        renderChecklists();
      });
    });

    $("#chk-status-filter")?.addEventListener("change", (e) => {
      state.checklistStatusFilter = e.target.value;
      drawItems();
    });

    $("#chk-search")?.addEventListener("input", (e) => {
      state.checklistSearch = e.target.value;
      drawItems();
    });
  }

  // ---------- TAB 3: KANBAN BOARD ----------
  function renderKanban() {
    const container = $("#tab-kanban");
    if (!container) return;

    if (!state.director?.kanban) {
      container.innerHTML = renderAwaitingBox("Kanban Board");
      return;
    }

    const cardsAll = state.director.kanban || [];
    const cols = ["Backlog", "In Progress", "Needs Brandon Review", "Done"];
    const games = ["All", ...new Set(cardsAll.map((c) => c.game).filter(Boolean))];
    const disciplines = ["All", ...new Set(cardsAll.map((c) => c.discipline).filter(Boolean))];

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div class="kanban-filters" style="display:flex;gap:8px;flex-wrap:wrap;">
            <select id="kb-filter-game">${games.map((g) => `<option ${state.kanbanGameFilter === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select>
            <select id="kb-filter-disc">${disciplines.map((d) => `<option ${state.kanbanDiscFilter === d ? "selected" : ""}>${esc(d)}</option>`).join("")}</select>
          </div>
          <span class="muted small">Synced snapshot (${cardsAll.length} cards) · Edit locally in Studio Director's Portal</span>
        </div>
      </div>
      <div class="kanban-board">
        ${cols.map((col) => {
          const cards = cardsAll.filter((c) => {
            if (c.column !== col) return false;
            if (state.kanbanGameFilter !== "All" && c.game !== state.kanbanGameFilter) return false;
            if (state.kanbanDiscFilter !== "All" && c.discipline !== state.kanbanDiscFilter) return false;
            return true;
          });
          return `
            <div class="kanban-col">
              <div class="kanban-col-head">
                <span>${esc(col)}</span>
                <span class="pill ${col === "Needs Brandon Review" ? "pill-amber" : "pill-muted"}">${cards.length}</span>
              </div>
              ${cards.length === 0 ? `<div class="muted small">No cards match filter.</div>` : cards.map((c) => `
                <div class="kanban-card">
                  <div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:6px;">
                    <span class="pill ${c.priority === "Critical" ? "pill-red" : c.priority === "High" ? "pill-amber" : "pill-blue"}">${esc(c.priority || "Medium")}</span>
                    <span class="muted small">${esc(c.discipline)}</span>
                  </div>
                  <div style="font-weight:600;margin-bottom:4px;">${esc(c.title)}</div>
                  <div class="small muted" style="margin-bottom:6px;">${esc(c.game)}</div>
                  ${c.notes ? `<div class="small muted" style="background:#12151d;border:1px solid var(--border);border-radius:6px;padding:7px 9px;">${esc(c.notes)}</div>` : ""}
                </div>
              `).join("")}
            </div>
          `;
        }).join("")}
      </div>
    `;

    $("#kb-filter-game")?.addEventListener("change", (e) => {
      state.kanbanGameFilter = e.target.value;
      renderKanban();
    });
    $("#kb-filter-disc")?.addEventListener("change", (e) => {
      state.kanbanDiscFilter = e.target.value;
      renderKanban();
    });
  }

  // ---------- TAB 4: SOCIALS QUEUE (ALL 30 DAYS) ----------
  function renderSocials() {
    const container = $("#tab-socials");
    if (!container) return;

    if (!state.director?.socials) {
      container.innerHTML = renderAwaitingBox("Socials Queue");
      return;
    }

    const socials = state.director.socials;
    const queue = socials.queue || [];
    const postingLog = socials.posting_log || [];

    const filtered = queue.filter((q) => {
      const st = String(q.status || "");
      if (state.socialsFilter === "pending" && st !== "pending_review") return false;
      if (state.socialsFilter === "queued" && !["Queued", "Approved", "approved_ready_to_post", "scheduled"].includes(st)) return false;
      if (state.socialsFilter === "published" && !st.toLowerCase().includes("live") && !st.toLowerCase().includes("published") && !st.toLowerCase().includes("dry-run")) return false;
      if (state.socialsSearch) {
        const hay = `${q.title} ${q.body} ${q.devlog_body} ${(q.platforms || []).join(" ")}`.toLowerCase();
        if (!hay.includes(state.socialsSearch.toLowerCase())) return false;
      }
      return true;
    });

    const cardsHtml = filtered.map((q) => {
      const cc = charCountMeta((q.body || "").length);
      const devlogBody = q.devlog_body || "";
      return `
        <div class="social-queue-card" id="social-card-${esc(q.id)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid var(--border);">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="pill pill-amber">Day #${esc(q.day || q.n)}</span>
              <strong style="font-size:15px;">${esc(q.title)}</strong>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              ${q.scheduled_for ? `<span class="mono small muted">${esc(q.scheduled_for)}</span>` : ""}
              <span class="pill ${statusPillClass(q.status)}">${esc(formatStatusLabel(q.status))}</span>
            </div>
          </div>

          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
            ${(q.platforms || []).map((p) => `<span class="pill pill-muted">${esc(p)}</span>`).join("")}
            ${q.image_repo_path ? `<span class="mono small muted" style="margin-left:auto;">Media: ${esc(q.image_repo_path)}</span>` : ""}
          </div>

          <div style="margin-bottom:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <span class="small muted" style="font-weight:600;">Short Social Post</span>
              <span class="pill ${cc.cls}">${q.body ? esc(cc.label) : "Devlog Only"}</span>
            </div>
            <div class="short-social-box">
              ${q.body ? esc(q.body) : `<span class="muted">Published directly as an itch.io &amp; Game Jolt devlog (no separate short social post).</span>`}
            </div>
          </div>

          <details class="devlog-details" ${state.expandAllDevlogs ? "open" : ""}>
            <summary>Full Devlog Body (${devlogBody.length.toLocaleString()} chars)</summary>
            <div class="devlog-prose">${formatDevlogHtml(devlogBody)}</div>
          </details>
        </div>
      `;
    }).join("");

    const logHtml = postingLog.map((entry) => `
      <div style="padding:10px 0;border-top:1px solid var(--border);">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <strong>${esc(entry.title)}</strong>
          <span class="mono small muted">${esc(entry.timestamp)}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
          ${(entry.results || []).map((r) => `
            <span class="pill ${r.mode === "LIVE" && r.ok ? "pill-green" : r.ok ? "pill-amber" : "pill-red"}" title="${esc(r.detail)}">
              ${esc(r.platform)}: ${esc(r.mode)}
            </span>
          `).join("")}
        </div>
        <div class="muted small" style="margin-top:4px;">${esc((entry.results || []).map((r) => `${r.platform}: ${r.detail}`).join(" | "))}</div>
      </div>
    `).join("");

    container.innerHTML = `
      <div class="section-header" style="margin-top:0;">
        <h2>30-Day Socials &amp; Devlog Queue (${filtered.length} / ${queue.length} Days)</h2>
        <div class="socials-filter-bar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <input id="socials-search" class="search-input" type="search" placeholder="Search days, titles, copy…" value="${esc(state.socialsSearch)}" />
          ${[
            ["all", `All (${queue.length})`],
            ["pending", "Pending Review"],
            ["queued", "Queued / Approved"],
            ["published", "Published / Dry-Run"],
          ].map(([k, lbl]) => `
            <button type="button" class="btn btn-sm soc-filter-btn ${state.socialsFilter === k ? "btn-primary" : ""}" data-filter="${k}">${lbl}</button>
          `).join("")}
          <button type="button" id="soc-toggle-devlogs" class="btn btn-sm btn-ghost">${state.expandAllDevlogs ? "Collapse All Devlogs" : "Expand All Devlogs"}</button>
        </div>
      </div>

      ${socials.schedule_note ? `<p class="muted small" style="margin:0 0 14px;">${esc(socials.schedule_note)}</p>` : ""}

      <div class="social-queue-list" style="margin-bottom:24px;">
        ${cardsHtml || `<div class="card muted small">No queued posts match this filter.</div>`}
      </div>

      <div class="card">
        <h3 style="margin:0 0 10px;font-size:16px;">Deterministic Posting Log (${postingLog.length})</h3>
        ${logHtml || `<div class="muted small">No posting runs recorded yet.</div>`}
      </div>
    `;

    container.querySelectorAll(".soc-filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.socialsFilter = btn.getAttribute("data-filter") || "all";
        renderSocials();
      });
    });

    $("#socials-search")?.addEventListener("input", (e) => {
      state.socialsSearch = e.target.value;
      renderSocials();
      const input = $("#socials-search");
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });

    $("#soc-toggle-devlogs")?.addEventListener("click", () => {
      state.expandAllDevlogs = !state.expandAllDevlogs;
      renderSocials();
    });
  }

  // ---------- TAB 5: ANALYTICS & ENGAGEMENT INBOX ----------
  function renderAnalytics() {
    const container = $("#tab-analytics");
    if (!container) return;

    if (!state.director?.analytics) {
      container.innerHTML = renderAwaitingBox("Analytics & Engagement Inbox");
      return;
    }

    const data = state.director.analytics;
    const engObj = state.director.engagement || { comments: [] };
    const allComments = Array.isArray(engObj) ? engObj : (engObj.comments || []);
    const k = data.kpis || {};
    const unrepliedCount = allComments.filter((c) => !c.replied).length;

    const sourcesHtml = Object.entries(data.sources || {}).map(([name, st]) => {
      const s = String(st || "AWAITING_SYNC");
      const cls = s.includes("LIVE") ? "pill-green" : s.includes("BROWSER") ? "pill-blue" : "pill-amber";
      return `<span class="pill ${cls}">${esc(name)}: ${esc(s)}</span>`;
    }).join(" ");

    const platformCardsHtml = Object.entries(data.platforms || {}).map(([pname, pinfo]) => {
      const pStatus = pinfo?.status || "AWAITING_SYNC";
      const pLabel = pinfo?.status_label || pStatus;
      const pillCls = pStatus.includes("LIVE") ? "pill-green" : pStatus.includes("BROWSER") ? "pill-blue" : "pill-amber";
      return `
        <div class="card" style="padding:13px 14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <strong style="font-size:13px;">${esc(pname)}</strong>
            <span class="pill ${pillCls}">${esc(pStatus)}</span>
          </div>
          <div class="muted small" style="font-size:11px;margin-bottom:8px;">${esc(pLabel)}</div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:11px;" class="mono">
            <span><span class="muted">Views:</span> ${fmtMetric(pinfo?.views)}</span>
            <span><span class="muted">Likes:</span> ${fmtMetric(pinfo?.likes)}</span>
            <span><span class="muted">Comments:</span> ${fmtMetric(pinfo?.comments ?? pinfo?.replies)}</span>
            ${pinfo?.reposts !== undefined ? `<span><span class="muted">Reposts:</span> ${fmtMetric(pinfo?.reposts)}</span>` : ""}
            ${pinfo?.downloads !== undefined && pinfo?.downloads !== null ? `<span><span class="muted">DL:</span> ${fmtMetric(pinfo?.downloads)}</span>` : ""}
            ${pname === "Steam" && pinfo?.wishlists !== undefined ? `<span><span class="muted">WL:</span> ${fmtMetric(pinfo?.wishlists)}</span>` : ""}
            ${pinfo?.followers !== undefined ? `<span><span class="muted">Followers:</span> ${fmtMetric(pinfo?.followers)}</span>` : ""}
          </div>
          ${pinfo?.notes ? `<div class="muted small" style="margin-top:8px;font-size:11px;">${esc(pinfo.notes)}</div>` : ""}
        </div>
      `;
    }).join("");

    const posts = [...(data.posts || [])].sort((a, b) => {
      const ka = a[state.analyticsSort.key] ?? -1;
      const kb = b[state.analyticsSort.key] ?? -1;
      return (ka > kb ? 1 : ka < kb ? -1 : 0) * state.analyticsSort.dir;
    });

    const scoredPosts = posts.filter((p) => p.engagement_score !== null && p.engagement_score !== undefined);
    const maxScore = Math.max(...scoredPosts.map((p) => p.engagement_score || 0), 1);
    const barSvg = scoredPosts.length > 0
      ? `<div class="chart-scroll-wrap"><svg viewBox="0 0 760 ${Math.max(scoredPosts.length * 36 + 20, 120)}" width="100%" style="display:block;">
          ${scoredPosts.map((p, idx) => {
            const y = idx * 36 + 14;
            const w = Math.max(8, Math.round(((p.engagement_score || 0) / maxScore) * 430));
            const fill = p.performance_badge === "TOP WINNER" ? "#38c976" : p.performance_badge === "LAGGARD" ? "#ef5b5b" : "#e5a93c";
            return `
              <text x="0" y="${y + 13}" fill="#98a2b8" font-size="11" font-family="sans-serif">${esc(p.platform)}: ${esc((p.title || "").slice(0, 32))}</text>
              <rect x="275" y="${y}" width="${w}" height="18" rx="4" fill="${fill}" opacity="0.88" />
              <text x="${282 + w}" y="${y + 13}" fill="#edf0f7" font-size="11" font-family="monospace">${p.engagement_score} pts</text>
            `;
          }).join("")}
        </svg></div>`
      : `<div class="muted small">No scored posts synced yet.</div>`;

    const engFiltered = allComments.filter((e) => {
      if (state.engagementFilter === "unreplied") return !e.replied;
      if (state.engagementFilter === "all") return true;
      return e.platform === state.engagementFilter;
    });

    const inboxHtml = engFiltered.length > 0
      ? engFiltered.map((e) => {
          const link = e.thread_url || e.url || "";
          const badgeCls = e.replied ? "pill-green" : e.reply_status === "queued_for_send" ? "pill-blue" : "pill-amber";
          const badgeLabel = e.reply_status === "sent_live" ? "Sent Live ✓" : e.reply_status === "queued_for_send" ? "Queued" : e.replied ? "Replied ✓" : "Unreplied";
          return `
            <div class="eng-comment-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <div>
                  <span class="pill pill-blue">${esc(e.platform)}</span>
                  <strong style="margin-left:6px;">${esc(e.author)}</strong>
                  <span class="pill ${badgeCls}" style="margin-left:6px;">${esc(badgeLabel)}</span>
                </div>
                <span class="muted small mono">${esc(e.timestamp || "")}</span>
              </div>
              ${e.post_title ? `<div class="muted small" style="margin-top:4px;font-size:11px;">On: ${esc(e.post_title)}</div>` : ""}
              <p class="small eng-comment-text" style="margin:6px 0 8px;">${esc(e.text)}</p>
              ${e.suggested_reply ? `
                <div class="suggested-reply-box">
                  <div class="suggested-reply-head">
                    <span class="suggested-reply-title">Tobin's Suggested Reply</span>
                    <div class="suggested-reply-actions">
                      <button type="button" class="btn btn-sm btn-ghost copy-suggested-reply-btn" data-copy-text="${esc(e.suggested_reply)}">Copy</button>
                    </div>
                  </div>
                  <div class="suggested-reply-body">${esc(e.suggested_reply)}</div>
                </div>
              ` : ""}
              ${e.reply_text ? `<div class="small muted" style="background:#12151d;border:1px solid var(--border);border-radius:6px;padding:7px 9px;margin-bottom:8px;"><strong>Reply:</strong> ${esc(e.reply_text)}</div>` : ""}
              ${link ? `<div class="eng-action-row"><a href="${esc(link)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-primary">Open Live Thread ↗</a></div>` : ""}
            </div>
          `;
        }).join("")
      : `<div class="muted small">${state.engagementFilter === "unreplied" ? "All synced comments are replied!" : "No comments match this filter."}</div>`;

    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:16px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">${sourcesHtml}</div>
        <span class="muted small mono">Updated: ${esc(data.last_refreshed || "Never synced")}</span>
      </div>

      <div class="grid-5" style="margin-bottom:18px;">
        <div class="card"><div class="muted small">Total Downloads</div><div style="font-size:26px;font-weight:700;">${fmtMetric(k.total_downloads)}</div></div>
        <div class="card"><div class="muted small">Steam Wishlists</div><div style="font-size:26px;font-weight:700;color:var(--amber);">${fmtMetric(k.total_wishlists)}</div></div>
        <div class="card"><div class="muted small">Total Views</div><div style="font-size:26px;font-weight:700;">${fmtMetric(k.total_views)}</div></div>
        <div class="card"><div class="muted small">Engagement Rate</div><div style="font-size:26px;font-weight:700;color:var(--green);">${fmtMetric(k.engagement_rate_pct, "%")}</div></div>
        <div class="card"><div class="muted small">Unreplied Comments</div><div style="font-size:26px;font-weight:700;color:${unrepliedCount > 0 ? "var(--red)" : "var(--green)"};">${unrepliedCount}</div></div>
      </div>

      <div class="section-header" style="margin-top:0;">
        <h2>All 8 Platforms — Live Metrics</h2>
      </div>
      <div class="grid-4" style="margin-bottom:18px;">${platformCardsHtml}</div>

      <div class="grid-2" style="margin-bottom:18px;">
        <div class="card">
          <h3 style="margin:0 0 10px;font-size:16px;">Post Engagement Score Comparison</h3>
          ${barSvg}
        </div>
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <h3 style="margin:0;font-size:16px;">Engagement Inbox (${allComments.length})</h3>
            <select id="eng-filter">
              <option value="unreplied" ${state.engagementFilter === "unreplied" ? "selected" : ""}>Unreplied Only (${unrepliedCount})</option>
              <option value="all" ${state.engagementFilter === "all" ? "selected" : ""}>All Comments (${allComments.length})</option>
              ${[...new Set(allComments.map((c) => c.platform).filter(Boolean))]
                .map((p) => `<option value="${esc(p)}" ${state.engagementFilter === p ? "selected" : ""}>${esc(p)}</option>`)
                .join("")}
            </select>
          </div>
          <div class="inbox-scroll-list">${inboxHtml}</div>
        </div>
      </div>

      <div class="card">
        <h3 style="margin:0 0 10px;font-size:16px;">Post Performance Comparison (Click Headers to Sort)</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th data-sort="title">Post</th>
                <th data-sort="platform">Platform</th>
                <th data-sort="views">Views</th>
                <th data-sort="likes">Likes</th>
                <th data-sort="comments">Comments</th>
                <th data-sort="clicks">Clicks</th>
                <th data-sort="ctr_pct">CTR %</th>
                <th data-sort="engagement_score">Score</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${posts.map((p) => `
                <tr>
                  <td>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${esc(p.title)}</a>` : esc(p.title)}</td>
                  <td>${esc(p.platform)}</td>
                  <td class="mono">${fmtMetric(p.views)}</td>
                  <td class="mono">${fmtMetric(p.likes)}</td>
                  <td class="mono">${fmtMetric(p.comments)}</td>
                  <td class="mono">${fmtMetric(p.clicks)}</td>
                  <td class="mono">${fmtMetric(p.ctr_pct, "%")}</td>
                  <td class="mono"><strong>${fmtMetric(p.engagement_score)}</strong></td>
                  <td><span class="pill ${p.performance_badge === "TOP WINNER" ? "pill-green" : p.performance_badge === "LAGGARD" ? "pill-red" : p.performance_badge === "AWAITING SYNC" ? "pill-amber" : "pill-muted"}">${esc(p.performance_badge)}</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $("#eng-filter")?.addEventListener("change", (e) => {
      state.engagementFilter = e.target.value;
      renderAnalytics();
    });

    container.querySelectorAll(".copy-suggested-reply-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const text = btn.getAttribute("data-copy-text") || "";
        const copied = await copyTextToClipboard(text);
        if (copied) {
          const prev = btn.textContent;
          btn.textContent = "Copied!";
          toast("Copied Tobin's suggested reply");
          setTimeout(() => { btn.textContent = prev; }, 1800);
        } else {
          toast("Copy failed — select and copy manually");
        }
      });
    });

    container.querySelectorAll("th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.getAttribute("data-sort");
        if (state.analyticsSort.key === key) state.analyticsSort.dir *= -1;
        else {
          state.analyticsSort.key = key;
          state.analyticsSort.dir = -1;
        }
        renderAnalytics();
      });
    });
  }

  // ---------- TAB 6: MARKETING & PLANS ----------
  function renderMarketing() {
    const container = $("#tab-marketing");
    if (!container) return;

    if (!state.director?.marketing) {
      container.innerHTML = renderAwaitingBox("Marketing & Plans");
      return;
    }

    const mkt = state.director.marketing;
    const checklist = mkt.checklist || [];
    const doneCount = checklist.filter((i) => i.done).length;
    const guardrails = mkt.guardrails || {};
    const drafts = mkt.patreon_drafts || [];
    const activeDraft = drafts[state.selectedPatreonIdx] || drafts[0];
    const calendar = state.director.socials?.queue || [];
    const backlog = mkt.devblog_backlog || {};
    const backlogArticles = backlog.articles || [];
    const backlogSum = backlog.summary || {};
    const unmatchedDrafts = backlog.unmatched_drafts || [];
    const filteredBacklog = backlogArticles.filter((a) => {
      if (state.devblogWindowFilter === "all") return true;
      return a.window_group === state.devblogWindowFilter;
    });

    container.innerHTML = `
      <div class="grid-2" style="margin-bottom:18px;">
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="margin:0;font-size:16px;">Steam Launch &amp; Marketing Checklist</h3>
            <span class="pill pill-amber">${doneCount}/${checklist.length} Done</span>
          </div>
          ${checklist.map((item) => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--border);">
              <span style="display:flex;align-items:center;gap:8px;">
                <span class="pill ${item.done ? "pill-green" : "pill-muted"}">${item.done ? "✓" : "○"}</span>
                <span style="${item.done ? "text-decoration:line-through;color:var(--text-muted);" : ""}">${esc(item.task)}</span>
              </span>
              <span class="pill pill-muted">${esc(item.due)}</span>
            </div>
          `).join("")}
        </div>

        <div class="card">
          <h3 style="margin:0 0 10px;font-size:16px;">Studio Marketing Guardrails</h3>
          <div class="small" style="margin-bottom:10px;">
            <strong style="color:var(--red);">Never Mention AI Tools:</strong>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;">
              ${(guardrails.zero_ai_mentions || []).map((w) => `<span class="pill pill-red">${esc(w)}</span>`).join("")}
            </div>
          </div>
          <div class="small" style="margin-bottom:10px;">
            <strong style="color:var(--amber);">Never Show Endgame Spoilers:</strong>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;">
              ${(guardrails.zero_endgame_spoilers || []).map((w) => `<span class="pill pill-amber">${esc(w)}</span>`).join("")}
            </div>
          </div>
          <ul class="small muted" style="padding-left:18px;margin:10px 0 0;">
            ${(guardrails.style_rules || []).map((r) => `<li style="margin-bottom:4px;">${esc(r)}</li>`).join("")}
          </ul>
        </div>
      </div>

      <div class="card" style="margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap;">
          <h3 style="margin:0;font-size:16px;">Patreon Copy Drafts (${drafts.length})</h3>
          <select id="patreon-select">
            ${drafts.map((d, idx) => `<option value="${idx}" ${idx === state.selectedPatreonIdx ? "selected" : ""}>${esc(d.filename)}</option>`).join("")}
          </select>
        </div>
        <pre class="small" style="white-space:pre-wrap;font-family:inherit;background:#12151d;padding:12px;border-radius:8px;border:1px solid var(--border);max-height:360px;overflow:auto;">${esc(activeDraft ? activeDraft.content : "No Patreon drafts synced.")}</pre>
      </div>

      <div class="card" style="margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <h3 style="margin:0;font-size:16px;">Studio Devblog Backlog (${backlogArticles.length} Articles — Window A &amp; Window B)</h3>
            <p class="muted small" style="margin:4px 0 0;">
              Source: <code>${esc(backlog.source_doc || "devlogs/dec16-studio-devblog-backlog.md")}</code> · Click any article to read its draft or craft brief.
            </p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span class="pill pill-green">${backlogSum.drafted || 0}/${backlogArticles.length} Drafted</span>
            <button type="button" class="btn btn-sm devblog-win-btn ${state.devblogWindowFilter === "all" ? "btn-primary" : ""}" data-win="all">All (${backlogArticles.length})</button>
            <button type="button" class="btn btn-sm devblog-win-btn ${state.devblogWindowFilter === "Window A" ? "btn-primary" : ""}" data-win="Window A">Window A (${backlogSum.window_a || 0})</button>
            <button type="button" class="btn btn-sm devblog-win-btn ${state.devblogWindowFilter === "Window B" ? "btn-primary" : ""}" data-win="Window B">Window B (${backlogSum.window_b || 0})</button>
          </div>
        </div>
        <div class="table-wrap mobile-card-table-wrap">
          <table class="devblog-backlog-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Article Title</th>
                <th>Window</th>
                <th>Game Scope</th>
                <th>Platforms</th>
                <th>Status</th>
                <th>Draft</th>
              </tr>
            </thead>
            <tbody>
              ${filteredBacklog.length === 0 ? `<tr><td colspan="7" class="muted small">No devblog backlog articles synced yet.</td></tr>` : filteredBacklog.map((art) => {
                const isOpen = state.devblogPreviewId === art.id;
                const winCls = art.window_group === "Window A" ? "pill-amber" : "pill-blue";
                return `
                  <tr class="devblog-backlog-row ${isOpen ? "is-expanded" : ""}" data-devblog-id="${esc(art.id)}" style="cursor:pointer;">
                    <td class="mono">#${esc(art.order)}</td>
                    <td><strong>${esc(art.title)}</strong></td>
                    <td><span class="pill ${winCls}">${esc(art.release_window)}</span></td>
                    <td class="small">${esc(art.game_scope)}</td>
                    <td><div style="display:flex;gap:4px;flex-wrap:wrap;">${(art.platforms || []).map((p) => `<span class="pill pill-muted">${esc(p)}</span>`).join("")}</div></td>
                    <td><span class="pill ${statusPillClass(art.status)}">${esc(formatStatusLabel(art.status))}</span></td>
                    <td><button type="button" class="btn btn-sm ${isOpen ? "btn-primary" : ""} devblog-preview-btn" data-devblog-id="${esc(art.id)}">${isOpen ? "Hide" : (art.has_draft ? "Read Draft" : "Read Brief")}</button></td>
                  </tr>
                  ${isOpen ? `
                    <tr class="calendar-preview-row">
                      <td colspan="7">
                        <div class="cal-preview-card">
                          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                            <div>
                              <h4 style="margin:0;font-size:15px;">#${esc(art.order)} · ${esc(art.title)}</h4>
                              <div class="muted small" style="margin-top:3px;">${esc(art.release_window)} · ${esc(art.game_scope)}</div>
                            </div>
                            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                              <span class="pill ${art.has_draft ? "pill-green" : "pill-amber"}">${art.has_draft ? `Draft: ${esc(art.draft_filename)}` : "Brief Only (No Draft in devlogs/drafts/ yet)"}</span>
                              <span class="pill ${statusPillClass(art.status)}">${esc(formatStatusLabel(art.status))}</span>
                              ${art.has_draft ? `<button type="button" class="btn btn-sm btn-primary copy-devblog-draft-btn" data-copy-text="${esc(art.draft_markdown)}">Copy Draft</button>` : ""}
                            </div>
                          </div>
                          ${art.notes ? `<div class="small" style="color:var(--amber);margin-bottom:10px;"><strong>Guardrail Note:</strong> ${esc(art.notes)}</div>` : ""}
                          ${art.has_draft ? `
                            <div style="margin-bottom:12px;">
                              <div class="small muted" style="font-weight:600;margin-bottom:5px;">Draft Article (${esc(art.draft_rel_path)})</div>
                              <div class="devlog-prose">${formatDevlogHtml(art.draft_markdown)}</div>
                            </div>
                          ` : `
                            <div class="muted small" style="padding:10px 12px;border:1px dashed var(--border);border-radius:8px;background:#12151d;margin-bottom:12px;">
                              Draft file not added to <code>devlogs/drafts/</code> yet. Showing the captured brief and asset checklist below.
                            </div>
                          `}
                          ${art.brief_markdown ? `
                            <div style="margin-bottom:12px;">
                              <div class="small muted" style="font-weight:600;margin-bottom:5px;">Captured Brief</div>
                              <div class="devlog-prose">${formatDevlogHtml(art.brief_markdown)}</div>
                            </div>
                          ` : ""}
                          <div class="grid-2">
                            <div>
                              <div class="small muted" style="font-weight:600;margin-bottom:4px;">Visual Assets Ready (${(art.visual_assets_ready || []).length})</div>
                              <ul class="small mono muted" style="padding-left:18px;margin:0;">
                                ${(art.visual_assets_ready || []).map((v) => `<li>${esc(v)}</li>`).join("") || "<li>None listed</li>"}
                              </ul>
                            </div>
                            <div>
                              <div class="small muted" style="font-weight:600;margin-bottom:4px;">Visual Assets Needed (${(art.visual_assets_needed || []).length})</div>
                              <ul class="small muted" style="padding-left:18px;margin:0;">
                                ${(art.visual_assets_needed || []).map((v) => `<li>${esc(v)}</li>`).join("") || "<li>None</li>"}
                              </ul>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ` : ""}
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
        ${unmatchedDrafts.length > 0 ? `
          <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);">
            <div class="small muted" style="font-weight:600;margin-bottom:6px;">Additional Drafts in devlogs/drafts/ (${unmatchedDrafts.length})</div>
            ${unmatchedDrafts.map((ud) => `
              <details class="devlog-details" style="margin-bottom:8px;">
                <summary>${esc(ud.filename)} (${(ud.chars || 0).toLocaleString()} chars)</summary>
                <div class="devlog-prose">${formatDevlogHtml(ud.markdown)}</div>
              </details>
            `).join("")}
          </div>
        ` : ""}
      </div>

      <div class="card">
        <div style="margin-bottom:10px;">
          <h3 style="margin:0;font-size:16px;">30-Day Devlog &amp; Social Calendar (${calendar.length} Days)</h3>
          <p class="muted small" style="margin:4px 0 0;">Click any row to read its short social post and full devlog.</p>
        </div>
        <div class="table-wrap mobile-card-table-wrap">
          <table class="calendar-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Date</th>
                <th>Title</th>
                <th>Platforms</th>
                <th>Status</th>
                <th>Preview</th>
              </tr>
            </thead>
            <tbody>
              ${calendar.map((row) => {
                const isOpen = state.marketingPreviewId === row.id;
                const cc = charCountMeta((row.body || "").length);
                return `
                  <tr class="calendar-row ${isOpen ? "is-expanded" : ""}" data-preview-id="${esc(row.id)}">
                    <td class="mono">#${esc(row.day || row.n)}</td>
                    <td class="mono small">${esc(row.scheduled_for || row.date || "")}</td>
                    <td><strong>${esc(row.title)}</strong></td>
                    <td><div style="display:flex;gap:4px;flex-wrap:wrap;">${(row.platforms || []).map((p) => `<span class="pill pill-muted">${esc(p)}</span>`).join("")}</div></td>
                    <td><span class="pill ${statusPillClass(row.status)}">${esc(formatStatusLabel(row.status))}</span></td>
                    <td><button type="button" class="btn btn-sm ${isOpen ? "btn-primary" : ""} cal-preview-btn" data-preview-id="${esc(row.id)}">${isOpen ? "Hide" : "Read"}</button></td>
                  </tr>
                  ${isOpen ? `
                    <tr class="calendar-preview-row">
                      <td colspan="6">
                        <div class="cal-preview-card">
                          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                            <h4 style="margin:0;font-size:15px;">Day #${esc(row.day || row.n)} · ${esc(row.title)}</h4>
                            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                              <span class="pill ${cc.cls}">${row.body ? esc(cc.label) : "Devlog Only"}</span>
                              ${row.devlog_body ? `<button type="button" class="btn btn-sm btn-primary copy-devblog-draft-btn" data-copy-text="${esc(row.devlog_body)}">Copy Draft</button>` : ""}
                            </div>
                          </div>
                          ${row.body ? `<div class="short-social-box" style="margin-bottom:10px;">${esc(row.body)}</div>` : ""}
                          <div class="devlog-prose">${formatDevlogHtml(row.devlog_body)}</div>
                        </div>
                      </td>
                    </tr>
                  ` : ""}
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $("#patreon-select")?.addEventListener("change", (e) => {
      state.selectedPatreonIdx = Number(e.target.value);
      renderMarketing();
    });

    const togglePreview = (pid) => {
      state.marketingPreviewId = state.marketingPreviewId === pid ? null : pid;
      renderMarketing();
    };

    container.querySelectorAll(".calendar-row").forEach((tr) => {
      tr.addEventListener("click", (e) => {
        if (e.target.closest("button, a")) return;
        togglePreview(tr.getAttribute("data-preview-id"));
      });
    });

    container.querySelectorAll(".cal-preview-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        togglePreview(btn.getAttribute("data-preview-id"));
      });
    });

    container.querySelectorAll(".devblog-win-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.devblogWindowFilter = btn.getAttribute("data-win") || "all";
        renderMarketing();
      });
    });

    const toggleDevblog = (did) => {
      state.devblogPreviewId = state.devblogPreviewId === did ? null : did;
      renderMarketing();
    };

    container.querySelectorAll(".devblog-backlog-row").forEach((tr) => {
      tr.addEventListener("click", (e) => {
        if (e.target.closest("button, a")) return;
        toggleDevblog(tr.getAttribute("data-devblog-id"));
      });
    });

    container.querySelectorAll(".devblog-preview-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleDevblog(btn.getAttribute("data-devblog-id"));
      });
    });

    container.querySelectorAll(".copy-devblog-draft-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const copied = await copyTextToClipboard(btn.getAttribute("data-copy-text") || "");
        if (copied) {
          const prev = btn.textContent;
          btn.textContent = "Copied!";
          toast("Copied devblog draft");
          setTimeout(() => { btn.textContent = prev; }, 1800);
        }
      });
    });
  }

  function renderActiveTab() {
    renderSyncChrome();
    if (state.tab === "overview") renderOverview();
    else if (state.tab === "canon") renderCanon();
    else if (state.tab === "checklists") renderChecklists();
    else if (state.tab === "kanban") renderKanban();
    else if (state.tab === "socials") renderSocials();
    else if (state.tab === "analytics") renderAnalytics();
    else if (state.tab === "marketing") renderMarketing();
  }

  async function fetchDirectorState(showToast = false) {
    try {
      const res = await fetch("api/director", { cache: "no-store", credentials: "same-origin" });
      if (res.status === 401) {
        location.href = "login";
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      state.directorSynced = Boolean(payload.directorSynced && payload.director);
      state.directorNote = payload.note || "";
      state.director = payload.director || null;
      state.brain = normalizeBrain(payload.base, payload.projects);
      state.lastFetchedAt = Date.now();
      renderActiveTab();
      if (showToast) toast("Refreshed from CyborgShadow/brain-data");
    } catch (err) {
      toast(`Sync error: ${err.message}`);
    }
  }

  function switchTab(tab) {
    if (!TAB_META[tab]) tab = "overview";
    state.tab = tab;
    document.querySelectorAll(".nav-link").forEach((a) => {
      const isActive = a.getAttribute("data-tab") === tab;
      a.classList.toggle("active", isActive);
      if (isActive && window.innerWidth <= 768) {
        a.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    });
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `tab-${tab}`);
    });
    $("#page-title").textContent = TAB_META[tab][0];
    $("#page-subtitle").textContent = TAB_META[tab][1];
    renderActiveTab();
  }

  window.addEventListener("hashchange", () => {
    switchTab((location.hash || "#overview").slice(1));
  });

  $("#refresh-btn")?.addEventListener("click", () => fetchDirectorState(true));
  $("#inspector-modal-close")?.addEventListener("click", closeInspectorModal);
  $("#inspector-modal-x")?.addEventListener("click", closeInspectorModal);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeInspectorModal();
  });

  setInterval(() => {
    document.querySelectorAll("[data-countdown]").forEach((el) => {
      el.textContent = formatCountdown(el.getAttribute("data-countdown"));
    });
  }, 1000);

  setInterval(() => fetchDirectorState(false), 30000);

  switchTab((location.hash || "#overview").slice(1));
  fetchDirectorState(false);
})();
