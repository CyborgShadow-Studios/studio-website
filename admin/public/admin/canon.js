/* Lore & Canon: the series' timelines, a lookup, the questions waiting for Brandon, and what changed.
 * app.js owns the tab and calls CanonPage.render(panel, view, api). The timelines come from canon-timelines.js.
 * Everything here is read from the live world graph, so the page never keeps story facts of its own. */
(() => {
  "use strict";

  const GAMES = ["t1", "t2", "t3", "t4", "t5", "t6"];
  const PARTS = [["timelines", "Timelines"], ["lookup", "Look up"], ["waiting", "Waiting for you"], ["changes", "What changed"]];
  const BASIS = {
    brandon: ["You said so", "green"],
    approved_story: ["In a story you approved", "green"],
    code_only: ["Only in the game's code, never approved", "amber"],
    not_checked: ["Nobody has checked this yet", "amber"],
  };
  const STATUS = { in_use: ["In use", "green"], settled: ["Settled", "green"], disputed: ["Disputed", "red"], rejected: ["Taken out", "red"] };
  const KIND = {
    change_canon: ["Change settled canon", "amber"],
    conflict: ["Two answers that don't match", "red"],
    no_approval: ["Never approved", "blue"],
    exception: ["A one-time exception", "violet"],
  };
  const SECTION = {
    existence: "When it exists", characters: "Character", objects: "Object", locations: "Place", relationships: "Relationship", facts: "Who knows what",
    knowledge_and_arcs: "Story arc", mechanics_and_economy: "Game rule", timelines: "Timeline", games: "Game",
    saves_and_achievements: "Saves", audio_and_localization: "Names and sound", harvested_game_catalog: "Read from the games",
  };

  let ui = { part: "timelines", entry: "", query: "", filter: "all", shown: 40 };
  let api = null;
  let view = null;
  let index = [];
  let byId = new Map();
  let indexed = null;
  let chart = null;
  let chartFor = null;

  const esc = (s) => api.esc(s);
  const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
  const plain = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s'\u0080-\uffff]+/g, " ").replace(/\s+/g, " ").trim();
  const words = (k) => String(k).replace(/^_+/, "").replace(/_/g, " ");
  const label = (k) => { const w = words(k); return w.charAt(0).toUpperCase() + w.slice(1); };
  const gameName = (g) => (/^t\d$/.test(g) ? `Game ${g.slice(1)}` : String(g));
  // Message ids are long and mean nothing to a reader, so only their last letters show, enough to tell two apart.
  const sourceText = (s) => esc(String(s ?? "").replace(/cmsg_\w+/g, (m) => `message …${m.slice(-4)}`));
  const pill = ([text, tone]) => `<span class="pill pill-${tone}">${esc(text)}</span>`;
  const basisPill = (b) => (b ? pill(BASIS[b] || [words(b), "muted"]) : "");
  const when = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? String(iso || "") : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  };
  const day = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "No date" : d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  };

  /* ---- Reading the graph ---- */

  function buildIndex(g) {
    byId = new Map();
    const get = (id) => {
      if (!byId.has(id)) byId.set(id, { id, name: "", aliases: [], kind: "", parts: {} });
      return byId.get(id);
    };
    const sections = {
      existence: (g.existence && g.existence.entries) || {}, characters: g.characters, locations: g.locations, objects: g.objects,
      facts: (g.facts && g.facts.entries) || {}, knowledge_and_arcs: g.knowledge_and_arcs, mechanics_and_economy: g.mechanics_and_economy,
    };
    for (const [section, body] of Object.entries(sections)) {
      if (!isObj(body)) continue;
      for (const [id, e] of Object.entries(body)) {
        if (!isObj(e)) continue;
        const it = get(id);
        it.parts[section] = e;
        it.name = it.name || String(e.name || e.title || e.fact || "");
        it.kind = it.kind || String(e.kind || (SECTION[section] || section));
        for (const a of [...(Array.isArray(e.aliases) ? e.aliases : []), ...(Array.isArray(e.game_aliases) ? e.game_aliases : [])]) {
          if (typeof a === "string" && a && !it.aliases.includes(a)) it.aliases.push(a);
        }
      }
    }
    for (const it of byId.values()) {
      it.name = it.name || label(it.id.replace(/^(obj_t\d_|obj_|bld_|loc_|art_|evt_|mech_|story_)/, ""));
      it.text = plain([it.name, it.id.replace(/_/g, " "), it.kind, ...it.aliases].join(" "));
    }
    index = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  const existence = (it) => it.parts.existence || null;

  /** What each game has: here, only talked about, not yet, or nobody wrote it down. */
  function gameStates(it) {
    const ex = existence(it);
    const any = Object.values(it.parts).find((p) => Array.isArray(p.games));
    return GAMES.map((g, i) => {
      if (ex) {
        if (ex.status === "rejected") return [g, "out", "Taken out"];
        if ((ex.games || []).includes(g)) return [g, "here", g === ex.first_game ? "First seen here" : "Here"];
        if (ex.mentioned_from && i >= GAMES.indexOf(ex.mentioned_from)) return [g, "said", "Only talked about"];
        if ((ex.games_not_recorded || []).includes(g)) return [g, "unknown", "Nobody wrote it down"];
        return [g, "no", ex.first_game && i < GAMES.indexOf(ex.first_game) ? "Not yet" : "Not here"];
      }
      if (any) return any.games.includes(g) ? [g, "here", "Here"] : [g, "unknown", "Nobody wrote it down"];
      return [g, "unknown", "Nobody wrote it down"];
    });
  }

  const gameDots = (it) => `<span class="cn-dots" aria-hidden="true">${gameStates(it).map(([g, st]) => `<i class="cn-dot cn-${st}">${g.slice(1)}</i>`).join("")}</span>`;

  /** Any value from the graph, as readable lines. Unknown fields still show, so nothing new stays hidden. */
  function valueHtml(v, depth = 0) {
    if (v === null || v === undefined || v === "") return `<span class="muted">none</span>`;
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (Array.isArray(v)) {
      if (!v.length) return `<span class="muted">none</span>`;
      if (v.every((x) => !isObj(x) && !Array.isArray(x))) return esc(v.map((x) => (/^t\d$/.test(x) ? gameName(x) : x)).join(", "));
      return `<ul class="cn-list">${v.map((x) => `<li>${valueHtml(x, depth + 1)}</li>`).join("")}</ul>`;
    }
    if (isObj(v)) return rowsHtml(v, [], depth + 1);
    if (typeof v === "string" && v.includes("cmsg_")) return sourceText(v);
    return linkify(/^t\d$/.test(v) ? gameName(v) : String(v));
  }

  function rowsHtml(o, skip = [], depth = 0) {
    const keys = Object.keys(o).filter((k) => !skip.includes(k) && k !== "id");
    return `<dl class="cn-rows${depth ? " cn-nested" : ""}">${keys.map((k) => {
      const v = k === "basis" || k.endsWith("_basis") ? basisPill(o[k]) || valueHtml(o[k], depth) : valueHtml(o[k], depth);
      return `<div><dt>${esc(/^t\d$/.test(k) ? gameName(k) : label(k))}</dt><dd>${v}</dd></div>`;
    }).join("")}</dl>`;
  }

  /** A value that is exactly another entry's id becomes a link to it. */
  function linkify(s) {
    const it = byId.get(s);
    return it ? entryLink(it.id, it.name) : esc(s);
  }

  const entryLink = (id, text) => (byId.has(id) ? `<button type="button" class="cn-link" data-canon-open="${esc(id)}">${esc(text || byId.get(id).name)}</button>` : esc(text || words(id)));
  const block = (title, html) => (html ? `<section class="cn-block"><h3>${esc(title)}</h3>${html}</section>` : "");

  /* ---- Look up ---- */

  function matches() {
    const q = plain(ui.query);
    const list = index.filter((it) => {
      const ex = existence(it);
      if (ui.filter === "unapproved" && !(ex && ["code_only", "not_checked"].includes(ex.basis))) return false;
      if (ui.filter === "disputed" && !(ex && ex.status === "disputed")) return false;
      if (/^t\d$/.test(ui.filter) && !gameStates(it).some(([g, st]) => g === ui.filter && (st === "here" || st === "said"))) return false;
      return !q || q.split(" ").every((w) => it.text.includes(w));
    });
    if (!q) return list;
    const rank = (it) => (plain(it.name) === q || it.aliases.some((a) => plain(a) === q) ? 0 : plain(it.name).startsWith(q) ? 1 : 2);
    return list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  }

  function resultsHtml() {
    const list = matches();
    if (!list.length) return `<div class="card muted">Nothing in the graph matches that. If it should exist, it needs an entry before it goes in a game.</div>`;
    return `<div class="small muted cn-count">${list.length} ${list.length === 1 ? "entry" : "entries"}</div>
      <div class="cn-results">${list.slice(0, ui.shown).map((it) => {
        const ex = existence(it);
        const flag = ex && (ex.status === "disputed" || ex.status === "rejected") ? pill(STATUS[ex.status]) : ex && ["code_only", "not_checked"].includes(ex.basis) ? `<span class="pill pill-amber">Not approved</span>` : "";
        return `<button type="button" class="cn-result" data-canon-open="${esc(it.id)}">
          <span class="cn-result-name">${esc(it.name)}</span><span class="small muted">${esc(words(it.kind))}</span>${flag}${gameDots(it)}</button>`;
      }).join("")}</div>
      ${list.length > ui.shown ? `<button type="button" class="btn btn-ghost" data-canon-more>Show ${Math.min(60, list.length - ui.shown)} more</button>` : ""}`;
  }

  function lookupHtml() {
    if (ui.entry && byId.has(ui.entry)) return entryHtml(byId.get(ui.entry));
    const filters = [["all", "Everything"], ["unapproved", "Not approved"], ["disputed", "Disputed"], ...GAMES.map((g) => [g, gameName(g)])];
    return `<label class="cn-search"><span class="small muted">A person, place, object, or event</span>
        <input type="search" id="canon-q" value="${esc(ui.query)}" placeholder="Try Tobin, smithy, or lantern" autocomplete="off" /></label>
      <div class="filter-strip" role="group" aria-label="Show">${filters.map(([id, text]) => `<button type="button" class="filter-pill ${ui.filter === id ? "active" : ""}" data-canon-filter="${id}">${esc(text)}</button>`).join("")}</div>
      <div id="canon-results">${resultsHtml()}</div>`;
  }

  function relationshipsHtml(id) {
    const rows = (view.graph.relationships || []).filter((r) => r.from === id || r.to === id);
    return rows.length ? `<ul class="cn-list">${rows.map((r) => {
      const other = r.from === id ? r.to : r.from;
      return `<li>${entryLink(other)}: ${esc(words(r.type))}${r.earliest_game ? ` <span class="muted">from ${esc(gameName(r.earliest_game).toLowerCase())}</span>` : ""} ${basisPill(r.basis)}${r.note ? `<div class="small muted">${esc(r.note)}</div>` : ""}</li>`;
    }).join("")}</ul>` : "";
  }

  function knowledgeHtml(it) {
    const names = [it.id, it.name, ...it.aliases].map(plain).filter((n) => n.length > 2);
    const facts = Object.entries((view.graph.facts && view.graph.facts.entries) || {}).filter(([fid, f]) =>
      fid !== it.id && ((f.knows_before || []).includes(it.id) || (f.topics || []).some((t) => names.includes(plain(t))) || names.some((n) => ` ${plain(f.fact)} `.includes(` ${n} `))));
    const arcs = Object.entries(view.graph.knowledge_and_arcs || {}).filter(([, a]) => Array.isArray(a.participants) && a.participants.includes(it.id));
    const factRow = ([fid, f]) => `<li>${entryLink(fid, f.fact)} ${basisPill(f.basis)}
      <div class="small muted">${(f.knows_before || []).length ? `Already know: ${f.knows_before.map((k) => esc(byId.has(k) ? byId.get(k).name : words(k))).join(", ")}. ` : ""}${f.player_learns ? `The player learns it in ${esc(gameName(f.player_learns).toLowerCase())}. ` : ""}${f.first_said ? `First said aloud in ${esc(gameName(f.first_said).toLowerCase())}.` : ""}</div></li>`;
    return (facts.length ? `<ul class="cn-list">${facts.map(factRow).join("")}</ul>` : "") +
      (arcs.length ? `<div class="small muted cn-gap">Story arcs</div><ul class="cn-list">${arcs.map(([aid, a]) => `<li>${entryLink(aid, a.title)} <span class="muted">${esc(gameName(a.game))}</span></li>`).join("")}</ul>` : "");
  }

  function eraHtml(era) {
    return isObj(era) ? `<div class="cn-eras">${GAMES.filter((g) => era[g] !== undefined).map((g) =>
      `<div class="cn-era"><strong>${gameName(g)}</strong>${isObj(era[g]) ? (era[g].present === false ? `<div class="muted">Not here</div>` : rowsHtml(era[g], ["present"], 1)) : `<div>${esc(era[g])}</div>`}</div>`).join("")}</div>` : "";
  }

  function stateHtml(states) {
    if (!isObj(states)) return "";
    return Object.entries(states).map(([g, s]) => {
      const changes = Array.isArray(s.changes) ? s.changes : [];
      return `<div class="cn-era"><strong>${esc(gameName(g))}</strong>
        ${isObj(s.look) ? rowsHtml(s.look, [], 1) : s.look ? `<div>${esc(s.look)}</div>` : ""}
        ${changes.length ? `<div class="small muted cn-gap">How it changes, in order</div><ol class="cn-steps">${changes.map((c) => `<li><div>${esc(c.change || "")} ${basisPill(c.basis)}</div>
          <div class="small muted">${[c.story_event && `When: ${c.story_event}`, c.trigger, c.on_new_claim && `New claim: ${c.on_new_claim}`].filter(Boolean).map(esc).join(". ")}</div></li>`).join("")}</ol>` : ""}
        ${rowsHtml(s, ["look", "changes"], 1)}</div>`;
    }).join("");
  }

  function namesHtml(it) {
    const gloss = (view.graph.audio_and_localization && view.graph.audio_and_localization.canonical_glossary_10lang) || {};
    const hit = Object.entries(gloss).find(([k]) => [it.name, ...it.aliases].some((n) => plain(n).replace(/^the /, "") === plain(k).replace(/^the /, "")));
    return hit && isObj(hit[1]) ? rowsHtml(hit[1]) : "";
  }

  function twinIds(it) {
    const stem = (s) => s.replace(/^(obj_t\d_oldtown_|obj_t\d_|obj_|bld_|g1_)/, "").replace(/_t\d$/, "");
    return index.filter((o) => o.id !== it.id && (stem(o.id) === stem(it.id) || plain(o.name) === plain(it.name)));
  }

  function entryHtml(it) {
    const ex = existence(it);
    const p = it.parts;
    const person = p.characters || {};
    const states = [...new Set(Object.values(p).map((x) => x.state_by_game).filter(isObj))];
    const eras = person.era_presence || (p.locations && p.locations.era_lineage);
    const used = ["name", "aliases", "game_aliases", "kind", "games", "status", "basis", "source", "note", "first_game", "arrives_with", "games_not_recorded", "mentioned_from", "mention_rule", "era_presence", "era_lineage", "state_by_game", "_last_change"];
    const rest = Object.entries(p).map(([section, body]) => {
      const left = Object.fromEntries(Object.entries(body).filter(([k]) => !used.includes(k) && k !== "id"));
      return Object.keys(left).length ? `<div class="small muted cn-gap">${esc(SECTION[section] || words(section))}</div>${rowsHtml(left)}` : "";
    }).join("");
    const notes = [...new Set(Object.values(p).flatMap((x) => [x.note, x.mention_rule]).filter(Boolean))];
    const sources = Object.entries(p).filter(([, x]) => x.source).map(([section, x]) => `<li>${sourceText(x.source)} <span class="muted">(${esc((SECTION[section] || words(section)).toLowerCase())})</span></li>`);
    const mine = (view.changes || []).filter((c) => c.entry === it.id);
    const asks = (view.requests || []).filter((q) => q.entry === it.id && q.status === "open");
    const twins = twinIds(it);
    return `<button type="button" class="btn btn-ghost btn-sm" data-canon-back>← All entries</button>
      <article class="card cn-entry">
        <h2>${esc(it.name)}</h2>
        <div class="pill-row">${pill([words(it.kind), "muted"])}${ex ? pill(STATUS[ex.status] || [words(ex.status), "muted"]) + basisPill(ex.basis || "not_checked") : pill(["No entry for when it exists", "amber"])}</div>
        ${it.aliases.filter((a) => a !== it.name).length ? `<div class="small muted cn-gap">Also called ${esc(it.aliases.filter((a) => a !== it.name).join(", "))}</div>` : ""}
        ${asks.length ? `<button type="button" class="cn-ask" data-canon-part="waiting">${asks.length === 1 ? "A question about this is waiting for you" : `${asks.length} questions about this are waiting for you`}</button>` : ""}
        <div class="cn-games">${gameStates(it).map(([g, st, text]) => `<div class="cn-game cn-${st}"><strong>${gameName(g)}</strong><span>${esc(text)}</span></div>`).join("")}</div>
        ${ex && ex.arrives_with ? `<p><strong>How it arrives:</strong> ${esc(ex.arrives_with)}</p>` : ""}
        ${notes.map((n) => `<p>${esc(n)}</p>`).join("")}
        ${block("Where it was approved", sources.length ? `<ul class="cn-list">${sources.join("")}</ul>` : `<p class="muted">No source on record.</p>`)}
        ${block("Who knows about it", knowledgeHtml(it))}
        ${block("Relationships", relationshipsHtml(it.id))}
        ${block("How it changes by game", eraHtml(eras) + states.map(stateHtml).join(""))}
        ${block("Names in other languages", namesHtml(it))}
        ${block("Same thing, other records", twins.length ? `<ul class="cn-list">${twins.map((o) => `<li>${entryLink(o.id)} <span class="muted">${esc(words(o.kind))}, ${esc(o.id)}</span></li>`).join("")}</ul>` : "")}
        ${block("What changed", mine.length ? mine.slice(0, 12).map(changeHtml).join("") : "")}
        ${rest ? `<details class="cn-more"><summary>Everything else on record</summary>${rest}</details>` : ""}
        <div class="small muted cn-gap mono">${esc(it.id)}</div>
      </article>`;
  }

  /* ---- Waiting for him ---- */

  function answerFor(q) {
    const cmd = api.latestCommand(q.id, new Set(["ANSWER_CANON"]));
    const saved = q.answer && q.answer.choice ? q.answer : null;
    if (cmd && cmd.payload && (!saved || String(cmd.created_at || "") > String(saved.at || ""))) return { ...cmd.payload, at: cmd.created_at, sync: cmd.sync_state };
    return saved;
  }

  function questionHtml(q) {
    const ans = answerFor(q);
    const done = q.status === "applied" || q.status === "withdrawn";
    const sources = Array.isArray(q.sources) ? q.sources : [];
    return `<article class="card cn-q" data-canon-question="${esc(q.id)}">
      <div class="pill-row">${pill(KIND[q.kind] || [words(q.kind), "muted"])}${(q.games || []).map((g) => pill([gameName(g), "muted"])).join("")}${q.spoiler ? pill([`Spoiler until ${gameName(q.spoiler).toLowerCase()}`, "violet"]) : ""}</div>
      <h3>${esc(q.question)}</h3>
      ${q.why ? `<p>${esc(q.why)}</p>` : ""}
      <dl class="cn-rows"><div><dt>Now</dt><dd>${esc(q.now)}</dd></div>${q.wanted ? `<div><dt>After a yes</dt><dd>${esc(q.wanted)}</dd></div>` : ""}</dl>
      ${sources.length ? `<div class="small muted cn-gap">${q.kind === "conflict" ? "Your answers, oldest first" : "What it's based on"}</div><ul class="cn-list">${sources.map((s) => `<li>${s.says ? `“${esc(s.says)}”` : esc(s.where || "")} <span class="muted">${esc([s.who, s.date].filter(Boolean).join(", "))}</span></li>`).join("")}</ul>` : ""}
      ${(q.affects || []).length ? `<div class="small cn-gap"><span class="muted">Also needs a recheck:</span> ${q.affects.map((id) => entryLink(id)).join(", ")}</div>` : ""}
      ${q.entry ? `<div class="small cn-gap">${entryLink(q.entry, "See everything about this")}</div>` : ""}
      ${done
        ? `<p class="cn-gap"><strong>${q.status === "withdrawn" ? "No longer needed." : `You said ${ans ? ans.choice : "nothing"}. The graph is updated.`}</strong>${ans && ans.note ? ` “${esc(ans.note)}”` : ""}</p>`
        : `<textarea data-canon-note="${esc(q.id)}" rows="2" aria-label="A note, if you want one" placeholder="A note, if you want one">${esc(api.getDraft(`canon:${q.id}`) || (ans && ans.note) || "")}</textarea>
          <div class="cn-answers">
            <button type="button" class="btn ${ans && ans.choice === "yes" ? "btn-green" : "btn-ghost"}" data-canon-answer="yes" aria-pressed="${Boolean(ans && ans.choice === "yes")}"><strong>Yes</strong><span class="small">${esc(q.if_yes)}</span></button>
            <button type="button" class="btn ${ans && ans.choice === "no" ? "btn-red" : "btn-ghost"}" data-canon-answer="no" aria-pressed="${Boolean(ans && ans.choice === "no")}"><strong>No</strong><span class="small">${esc(q.if_no)}</span></button>
          </div>
          ${ans ? `<div class="small muted">You said ${esc(ans.choice)}, ${esc(when(ans.at))}. You can change it until the graph is updated.${ans.sync && ans.sync !== "synced" ? " Not sent yet." : ""}</div>` : ""}`}
      <div class="small muted">Asked by ${esc(q.asked_by)}, ${esc(when(q.asked_at))}</div>
    </article>`;
  }

  const openQuestions = (v) => (v && Array.isArray(v.requests) ? v.requests.filter((q) => q.status === "open" && !answerFor(q)) : []);

  function waitingHtml() {
    const all = view.requests || [];
    const open = openQuestions(view);
    const said = all.filter((q) => !open.includes(q) && (q.status === "open" || q.status === "answered"));
    const past = all.filter((q) => q.status === "applied" || q.status === "withdrawn");
    const unapproved = index.filter((it) => { const ex = existence(it); return ex && ["code_only", "not_checked"].includes(ex.basis); });
    const broken = view.broken_requests || [];
    return `${open.length ? open.map(questionHtml).join("") : `<div class="card"><strong>Nothing is waiting for you.</strong><div class="muted">Questions about canon show up here when they need your yes or no.</div></div>`}
      ${said.length ? `<div class="section-head"><h2>Answered, going into the graph</h2></div>${said.map(questionHtml).join("")}` : ""}
      ${unapproved.length ? `<div class="card"><h3>${unapproved.length} entries have no approval on record</h3><p class="muted">Each one gets traced to its source first. Only what's left over becomes a question here.</p><button type="button" class="btn btn-ghost btn-sm" data-canon-show="unapproved">See the list</button></div>` : ""}
      ${broken.length ? `<div class="card"><h3>${broken.length} ${broken.length === 1 ? "question" : "questions"} can't be shown</h3><p class="muted">Whoever sent them has to fix the file.</p><ul class="cn-list">${broken.map((b) => `<li>${esc(b.file)}: ${esc((b.problems || []).join("; "))}</li>`).join("")}</ul></div>` : ""}
      ${past.length ? `<details class="card cn-more"><summary>Finished questions (${past.length})</summary>${past.map(questionHtml).join("")}</details>` : ""}`;
  }

  /* ---- What changed ---- */

  const CODES = { approved_story: "in an approved story", code_only: "only in the code", not_checked: "not checked", brandon: "you said so", in_use: "in use" };

  function shortValue(v) {
    if (v === null || v === undefined) return "nothing";
    return typeof v === "boolean" ? (v ? "yes" : "no") : /^t\d$/.test(v) ? gameName(v) : CODES[v] || String(v);
  }

  function changeHtml(c) {
    const verb = { added: ["Added", "green"], removed: ["Removed", "red"], changed: ["Changed", "blue"] }[c.action] || [words(c.action), "muted"];
    return `<div class="cn-change"><div>${pill(verb)} ${c.entry ? entryLink(c.entry, c.name) : esc(c.name)} <span class="small muted">${esc(SECTION[c.section] || words(c.section))}</span></div>
      ${(c.fields || []).length ? `<ul class="cn-list small">${c.fields.map((f) => `<li>${esc(f.path.split(".").map((k) => (/^t\d$/.test(k) ? gameName(k) : /^\d+$/.test(k) ? `number ${k}` : words(k))).join(", "))}: <span class="cn-was">${esc(shortValue(f.was))}</span> → <span>${esc(shortValue(f.now))}</span></li>`).join("")}${c.more_fields ? `<li class="muted">and ${c.more_fields} more</li>` : ""}</ul>` : ""}
      ${c.why ? `<div class="small">${esc(c.why)}</div>` : ""}
      <div class="small muted">${c.source ? `Source: ${sourceText(c.source)}` : "No source on record"}${c.by ? `. Changed by ${esc(c.by)}` : ""} ${c.action !== "removed" ? basisPill(c.basis) : ""}</div></div>`;
  }

  function changesHtml() {
    const rows = view.changes || [];
    if (!rows.length) return `<div class="card muted">No changes logged yet.</div>`;
    const groups = new Map();
    for (const r of rows) {
      const k = String(r.at || "");
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    let last = "";
    return [...groups].map(([at, list], i) => {
      const count = (a) => list.filter((r) => r.action === a).length;
      const sum = [["added", count("added")], ["changed", count("changed")], ["removed", count("removed")]].filter(([, n]) => n).map(([a, n]) => `${n} ${a}`).join(", ");
      const head = day(at) !== last ? `<div class="section-head"><h2>${esc((last = day(at)))}</h2></div>` : "";
      return `${head}<details class="card cn-more" ${i === 0 && list.length < 12 ? "open" : ""} data-canon-group="${esc(at)}"><summary><strong>${esc(when(at))}</strong> ${esc(sum)}${list[0].from_backup ? ` <span class="small muted">(from a saved copy, so it may have happened a bit earlier)</span>` : ""}</summary>
        <div data-canon-rows>${i === 0 && list.length < 12 ? list.map(changeHtml).join("") : ""}</div></details>`;
    }).join("");
  }

  /* ---- The page ---- */

  function drawTimelines(host) {
    if (!window.CanonTimelines || typeof window.CanonTimelines.mount !== "function") {
      host.innerHTML = `<div class="card muted">The timelines aren't ready yet. The lookup, questions, and changes work now.</div>`;
      return;
    }
    if (chart && chartFor === view.graph && chart.node) { host.replaceChildren(chart.node); return; }
    try { chart && chart.handle && chart.handle.destroy && chart.handle.destroy(); } catch { /* the old one is going away anyway */ }
    const node = document.createElement("div");
    host.replaceChildren(node);
    chart = null;
    try {
      const handle = window.CanonTimelines.mount(node, view.graph, { onOpen: (id) => { if (!byId.has(id)) return false; open(id); return true; } });
      chart = { node, handle };
      chartFor = view.graph;
    } catch (err) {
      console.error("[Lore & Canon] timelines failed:", err);
      host.innerHTML = `<div class="card" role="alert"><strong>The timelines couldn't be drawn.</strong><div class="small muted">${esc(err && err.message ? err.message : err)}</div></div>`;
    }
  }

  function open(id) {
    if (!byId.has(id)) return;
    ui.part = "lookup";
    ui.entry = id;
    draw();
    window.scrollTo(0, 0);
  }

  let panelEl = null;

  function draw() {
    const n = openQuestions(view).length;
    panelEl.innerHTML = `<div class="filter-strip cn-parts" role="tablist" aria-label="Lore and Canon">${PARTS.map(([id, text]) =>
      `<button type="button" role="tab" aria-selected="${ui.part === id}" class="filter-pill ${ui.part === id ? "active" : ""}" data-canon-part="${id}">${esc(text)}${id === "waiting" && n ? ` (${n})` : ""}</button>`).join("")}</div>
      <div class="small muted cn-asof">The world graph as of ${esc(when(view.graph_saved_at))}. Spoilers for all six games.</div>
      <div id="canon-body"></div>`;
    const body = panelEl.querySelector("#canon-body");
    if (ui.part === "timelines") drawTimelines(body);
    else body.innerHTML = ui.part === "lookup" ? lookupHtml() : ui.part === "waiting" ? waitingHtml() : changesHtml();
  }

  function onClick(e) {
    const t = e.target.closest("button");
    if (!t || !panelEl.contains(t)) return;
    const d = t.dataset;
    if (d.canonPart) { ui.part = d.canonPart; ui.entry = ""; draw(); }
    else if (d.canonOpen) open(d.canonOpen);
    else if (d.canonBack !== undefined) { ui.entry = ""; draw(); }
    else if (d.canonShow) { ui = { ...ui, part: "lookup", entry: "", query: "", filter: d.canonShow, shown: 40 }; draw(); window.scrollTo(0, 0); }
    else if (d.canonFilter) { ui.filter = d.canonFilter; ui.shown = 40; draw(); }
    else if (d.canonMore !== undefined) { ui.shown += 60; panelEl.querySelector("#canon-results").innerHTML = resultsHtml(); }
    else if (d.canonAnswer) {
      const id = t.closest("[data-canon-question]").dataset.canonQuestion;
      const note = panelEl.querySelector(`[data-canon-note="${CSS.escape(id)}"]`);
      void api.submitCommand({ type: "ANSWER_CANON", target_id: id, payload: { choice: d.canonAnswer, note: note ? note.value.trim() : "" }, clearDraftId: `canon:${id}` });
    }
  }

  function onInput(e) {
    if (e.target.id === "canon-q") {
      ui.query = e.target.value;
      ui.shown = 40;
      panelEl.querySelector("#canon-results").innerHTML = resultsHtml();
    } else if (e.target.dataset.canonNote) api.setDraft(`canon:${e.target.dataset.canonNote}`, e.target.value);
  }

  /** A long day of changes is only drawn once it's opened. */
  function onToggle(e) {
    const at = e.target.dataset && e.target.dataset.canonGroup;
    const rows = at !== undefined && e.target.open ? e.target.querySelector("[data-canon-rows]") : null;
    if (rows && !rows.childElementCount) rows.innerHTML = view.changes.filter((c) => String(c.at || "") === at).map(changeHtml).join("");
  }

  window.CanonPage = {
    render(panel, nextView, nextApi) {
      api = nextApi;
      if (!nextView || !nextView.graph) {
        panel.innerHTML = `<div class="card"><div class="muted">${nextView ? "The world graph hasn't been published yet." : "Loading Lore &amp; Canon…"}</div></div>`;
        return;
      }
      view = nextView;
      if (indexed !== view.graph) { buildIndex(view.graph); indexed = view.graph; }
      if (panelEl !== panel) {
        panelEl = panel;
        panel.addEventListener("click", onClick);
        panel.addEventListener("input", onInput);
        panel.addEventListener("toggle", onToggle, true);
      }
      draw();
    },
    /** #canon?entry=tobin, #canon?part=waiting */
    go({ part, entry } = {}) {
      if (part && PARTS.some(([id]) => id === part)) ui = { ...ui, part, entry: "" };
      if (entry) ui = { ...ui, part: "lookup", entry };
    },
    waitingCount(v, nextApi) {
      api = nextApi;
      return openQuestions(v).length;
    },
  };
})();
