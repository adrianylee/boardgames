// @ts-check
import { post, connect, SnapBuffer } from "./net.js";
import { play, unlock, isMuted, setMuted } from "./sound.js";
import { sizeCanvas, fit, toWorld, enterWorld, drawSurround } from "./shared/view2d.js";

const ROOM_CAPACITY = 5;
const DEFAULT_WORLD = { w: 1600, h: 900 };
const SEAT_COLORS = ["#ffd23f", "#7ee081", "#b388ff", "#ff8a3d", "#5ad1e6"];
const CARD_ACCENTS = ["#b388ff", "#7ee081", "#ffd23f"];
const LIVE = ["countdown", "playing", "roundEnd"];
const GAME_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyW", "KeyA", "KeyS", "KeyD"]);
const PING_KEYS = new Set(["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"]);
const KEY = { name: "party-plaza-name", last: "party-plaza-last", seat: (/** @type {string} */ c) => `party-plaza-seat-${c}` };
const END_REASON = {
  complete: () => "Final score",
  specialLeft: (/** @type {any} */ e) => `The ${e.roles.special.label.toLowerCase()} left the match.`,
  crewEmpty: (/** @type {any} */ e) => `Every ${e.roles.crew.label.toLowerCase()} left the match.`,
  interrupted: () => "The match was interrupted.",
  hostEnded: () => "The host ended the match.",
};
const ICONS = {
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="M9.3 9.2a2.8 2.8 0 1 1 3.8 2.6c-.8.3-1.1.9-1.1 1.7v.4"/><circle cx="12" cy="17.3" r=".6" fill="currentColor"/></svg>',
  exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4M6 12h10"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
};

const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
const esc = (/** @type {unknown} */ t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);
const store = {
  get: (/** @type {string} */ k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (/** @type {string} */ k, /** @type {string} */ v) => { try { localStorage.setItem(k, v); } catch {} },
  del: (/** @type {string} */ k) => { try { localStorage.removeItem(k); } catch {} },
};
const normCode = (/** @type {string | null} */ v) => (v || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const inviteUrl = (/** @type {string} */ code) => new URL("/?room=" + code, location.origin).href;

/** Reads a room code from a typed code or a pasted invite link. */
function codeFrom(/** @type {string} */ raw) {
  const v = raw.trim();
  try { const u = new URL(v); return normCode(u.searchParams.get("room")); } catch {}
  return /^[a-z]{4}$/i.test(v) ? v.toUpperCase() : "";
}

const S = {
  code: "", token: "",
  /** @type {ReturnType<typeof connect> | null} */ net: null,
  you: "", /** @type {string | null} */ role: null,
  /** @type {any} */ room: null,
  screen: "boot",
  /** @type {any} */ client: null, clientSlug: "",
  /** @type {Map<string, Promise<any>>} */ clients: new Map(),
  buffer: new SnapBuffer(),
  /** @type {any} */ lastView: null,
  keys: new Set(), downSinceSample: new Set(), releaseAfterSample: new Set(),
  /** @type {{x: number, y: number, down: boolean} | null} */ pointer: null,
  pointerUpPending: false, pointerDownSinceSample: false,
  /** @type {import("./shared/view2d.js").Viewport | null} */ vp: null,
  controlsOpen: false, controlsPinned: null,
  phaseKey: "", countShown: -1, endPicker: false,
  hudCache: /** @type {Record<string, string>} */ ({}), hudAt: 0, drawFailed: false,
};

/* ---------- screens ---------- */

function show(/** @type {"home" | "lobby" | "table"} */ id) {
  for (const k of ["home", "lobby", "table"]) $("#" + k).hidden = k !== id;
  S.screen = id;
  document.body.dataset.screen = id;
  if (id === "table" && document.activeElement instanceof HTMLElement) document.activeElement.blur();
  if (id !== "table") clearKeys();
  syncBanner();
}

let toastTimer = 0;
function toast(/** @type {string} */ text) {
  const t = $("#toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.hidden = true; }, 2600);
}

function syncBanner() {
  const seated = !!S.room, live = seated && LIVE.includes(S.room.phase.kind);
  $("#roomPill").hidden = !seated;
  $("#roomCode").textContent = S.room?.code || "";
  $("#copyBtn").hidden = !seated;
  $("#leaveBtn").hidden = !seated;
  $("#endMatchBtn").hidden = !(live && S.room.hostSeat === S.you);
  const muted = isMuted();
  const sb = $("#soundBtn");
  sb.innerHTML = `<span class="ico">${muted ? ICONS.soundOff : ICONS.soundOn}</span>`;
  sb.setAttribute("aria-pressed", String(!muted));
  sb.setAttribute("aria-label", muted ? "Turn sounds on" : "Mute sounds");
  sb.title = muted ? "Turn sounds on" : "Mute sounds";
}

for (const el of document.querySelectorAll("[data-icon]")) el.innerHTML = ICONS[/** @type {keyof ICONS} */ (/** @type {HTMLElement} */ (el).dataset.icon)] || "";

/* ---------- landing ---------- */

let entryMode = "create";
function chooseMode(/** @type {"create" | "join"} */ mode) {
  entryMode = mode;
  for (const m of ["create", "join"]) {
    const b = $("#" + m + "Tab");
    b.setAttribute("aria-selected", String(m === mode));
    b.tabIndex = m === mode ? 0 : -1;
  }
  $("#entryForm").setAttribute("aria-labelledby", mode + "Tab");
  $("#codeField").hidden = mode !== "join";
  $("#entrySubmit").textContent = mode === "join" ? "Join room" : "Create room";
  $("#entryError").textContent = "";
}

function showLanding(/** @type {string} */ invite, /** @type {string} */ error = "") {
  S.room = null;
  show("home");
  const name = /** @type {HTMLInputElement} */ ($("#nameInput"));
  name.value = store.get(KEY.name) || "";
  $("#freshEntry").hidden = !!invite;
  $("#inviteHead").hidden = !invite;
  $("#freshLink").hidden = !invite;
  $("#inviteCode").textContent = invite;
  if (invite) {
    entryMode = "join";
    $("#codeField").hidden = true;
    /** @type {HTMLInputElement} */ ($("#codeInput")).value = invite;
    $("#entrySubmit").textContent = "Join room";
    $("#resumeLink").hidden = true;
  } else {
    chooseMode("create");
    const last = store.get(KEY.last);
    const resume = $("#resumeLink");
    resume.hidden = !(last && store.get(KEY.seat(last)));
    resume.textContent = `Return to room ${last}`;
    resume.setAttribute("href", "/?room=" + last);
  }
  $("#entryError").textContent = error;
  if (invite && name.value) $("#entrySubmit").focus(); else name.focus();
}

$("#createTab").addEventListener("click", () => chooseMode("create"));
$("#joinTab").addEventListener("click", () => chooseMode("join"));
$(".entry-tabs").addEventListener("keydown", (e) => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  chooseMode(e.key === "Home" ? "create" : e.key === "End" ? "join" : entryMode === "create" ? "join" : "create");
  $("#" + entryMode + "Tab").focus();
});
$("#codeInput").addEventListener("input", (e) => {
  const el = /** @type {HTMLInputElement} */ (e.target);
  if (!/^https?:/i.test(el.value)) el.value = el.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
});
$("#entryForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  unlock();
  const btn = /** @type {HTMLButtonElement} */ ($("#entrySubmit")), err = $("#entryError");
  const name = /** @type {HTMLInputElement} */ ($("#nameInput")).value.trim();
  const joining = entryMode === "join";
  const code = joining ? codeFrom(/** @type {HTMLInputElement} */ ($("#codeInput")).value) : "";
  err.textContent = "";
  if (!name) { err.textContent = "Enter your name."; return; }
  if (joining && !code) { err.textContent = "Room codes are 4 letters."; return; }
  store.set(KEY.name, name);
  btn.disabled = true;
  btn.textContent = joining ? "Joining…" : "Creating…";
  try {
    const res = await post(joining ? `/api/${code}/join` : "/api/create", { name });
    enter(res.code || code, res.token);
  } catch (error) {
    err.textContent = /** @type {Error} */ (error).message;
  } finally {
    btn.disabled = false;
    btn.textContent = joining ? "Join room" : "Create room";
  }
});

/* ---------- connection ---------- */

function enter(/** @type {string} */ code, /** @type {string} */ token) {
  S.code = code; S.token = token;
  store.set(KEY.seat(code), token);
  store.set(KEY.last, code);
  history.replaceState(null, "", "/?room=" + code);
  S.net?.close();
  S.net = connect({
    code, token,
    onRoom,
    onSnap,
    onErr: (m) => toast(m),
    onStatus: (state, text) => {
      $("#connDot").dataset.state = state;
      $("#roomPill").title = text;
      const line = $("#statusLine");
      line.hidden = state === "online";
      line.textContent = text;
    },
    onLost: (why) => {
      if (why === "expired") {
        store.del(KEY.seat(code));
        S.net = null;
        showLanding(code, "Your seat expired. Join the room again.");
        return;
      }
      const line = $("#statusLine");
      line.hidden = false;
      line.innerHTML = `This seat is open in another tab. <button class="btn small" id="reclaim" type="button">Use this tab</button>`;
      $("#reclaim").addEventListener("click", () => enter(code, token));
      if (S.screen !== "table") toast("This seat is open in another tab.");
    },
  });
}

function onRoom(/** @type {any} */ frame) {
  const before = S.room;
  S.buffer.observe(frame.serverMs, Date.now());
  S.you = frame.you;
  S.role = frame.role;
  S.room = frame.room;
  if (before && frame.room.seats.length > before.seats.length) play("join");
  preloadClient(frame.room.phase.match?.game || frame.room.game);
  const key = phaseKey(frame.room.phase);
  if (key !== S.phaseKey) onPhase(before?.phase, frame.room.phase, key);
  render();
}

function onSnap(/** @type {any} */ frame) {
  const prev = S.buffer.latest?.game;
  S.buffer.push(frame, Date.now());
  S.lastView = frame.game;
  if (S.client?.cues && prev && S.role) {
    try { for (const name of S.client.cues(prev, frame.game, S.role) || []) play(name); } catch {}
  }
}

const phaseKey = (/** @type {any} */ p) => `${p.kind}:${p.match?.round ?? ""}:${p.match?.game ?? ""}`;
const isActor = () => S.role === "special" || S.role === "crew";
const entryFor = (/** @type {string} */ slug) => S.room?.catalog.find((/** @type {any} */ g) => g.slug === slug);

function onPhase(/** @type {any} */ _old, /** @type {any} */ phase, /** @type {string} */ key) {
  S.phaseKey = key;
  S.endPicker = false;
  if (phase.kind === "countdown") {
    S.buffer.clear();
    S.lastView = null;
    S.countShown = -1;
    S.controlsOpen = true;
    S.controlsPinned = null;
    ensureClient(phase.match.game).then(() => { startInput(); if (S.room?.phase.kind !== "lobby") renderTable(); });
  } else if (phase.kind === "playing") {
    play("go");
    S.controlsOpen = false;
    ensureClient(phase.match.game).then(() => { startInput(); if (S.room?.phase.kind !== "lobby") renderTable(); });
  } else if (phase.kind === "roundEnd") {
    S.net?.stopInput();
    if (isActor()) play(phase.outcome?.winner === S.role ? "win" : "lose");
  } else {
    S.net?.stopInput();
    if (phase.kind === "lobby") { S.buffer.clear(); S.lastView = null; }
  }
}

/* ---------- game clients ---------- */

function preloadClient(/** @type {string} */ slug) {
  if (!slug || S.clients.has(slug)) return;
  S.clients.set(slug, import(`./games/${slug}/client.js`).then((m) => m.default || m.client).catch((err) => {
    S.clients.delete(slug);
    toast(`Could not load this game's client: ${err.message}`);
    return null;
  }));
}

async function ensureClient(/** @type {string} */ slug) {
  preloadClient(slug);
  const client = await S.clients.get(slug);
  if (client && S.clientSlug !== slug) { S.client = client; S.clientSlug = slug; S.drawFailed = false; }
  return client;
}

function startInput() {
  if (!S.net || !isActor() || !S.client) return;
  const entry = entryFor(S.room.phase.match?.game);
  const buttons = Math.max(1, entry?.roles?.[/** @type {string} */ (S.role)]?.buttons?.length || 1);
  S.net.startInput(sampleInput, buttons);
}

/** Keys and clicks that started and ended between two samples are held for exactly one sample, so taps land. */
function sampleInput() {
  if (!S.client || !isActor() || S.room?.phase.kind !== "playing" && S.room?.phase.kind !== "countdown") return null;
  let out = null;
  try { out = S.client.sample(S.role, S.keys, S.pointer, S.lastView); } catch { out = null; }
  for (const code of S.releaseAfterSample) S.keys.delete(code);
  S.releaseAfterSample.clear();
  S.downSinceSample.clear();
  if (S.pointerUpPending && S.pointer) S.pointer.down = false;
  S.pointerUpPending = false;
  S.pointerDownSinceSample = false;
  return out;
}

/* ---------- lobby ---------- */

function render() {
  syncBanner();
  const phase = S.room.phase;
  if (phase.kind === "lobby") { show("lobby"); renderLobby(); }
  else { if (S.screen !== "table") show("table"); renderTable(); }
}

function countLine(/** @type {any} */ e) {
  const { special, crew } = e.roles;
  const crewName = crew.plural || `${crew.label}s`;
  const crewRange = crew.min === crew.max ? `${crew.min}` : `${crew.min} to ${crew.max}`;
  return `${1 + crew.min} to ${1 + crew.max} players: 1 ${special.label} and ${crewRange} ${crewName}`;
}

function gameCard(/** @type {any} */ e, /** @type {number} */ i, /** @type {boolean} */ host, /** @type {string} */ selected) {
  const { special, crew } = e.roles, on = e.slug === selected;
  const crewName = crew.plural || `${crew.label}s`;
  const avatars = special.avatars > 1 ? `, drives ${special.avatars} avatars` : "";
  return `<button type="button" class="game-card" role="radio" aria-checked="${on}" data-game="${esc(e.slug)}" style="--accent:${CARD_ACCENTS[i % CARD_ACCENTS.length]}" ${host ? "" : "disabled"}>
    ${on ? '<span class="picked">Picked</span>' : ""}
    <h3>${esc(e.title)}</h3>
    ${e.inspiredBy ? `<p class="inspired">${esc(e.inspiredBy)}</p>` : ""}
    <p class="blurb">${esc(e.blurb || "")}</p>
    <p class="role-line"><span class="marker special" aria-hidden="true"></span>Special: 1 ${esc(special.label)}${esc(avatars)}</p>
    <p class="role-line"><span class="marker crew" aria-hidden="true"></span>Crew: ${crew.min} to ${crew.max} ${esc(crewName)}</p>
    <p class="count">${esc(countLine(e))}</p>
  </button>`;
}

function seatRow(/** @type {any} */ s, /** @type {number} */ i, /** @type {any} */ r) {
  const me = s.id === S.you, isHost = s.id === r.hostSeat;
  const tags = [];
  if (isHost) tags.push('<span class="tag host">Host</span>');
  if (!s.online) tags.push('<span class="tag away">Offline</span>');
  if (!isHost && typeof s.ready === "boolean") {
    tags.push(me
      ? `<label class="ready-toggle"><input type="checkbox" data-act="ready" ${s.ready ? "checked" : ""}><span class="switch" aria-hidden="true"></span>Ready</label>`
      : `<span class="tag ${s.ready ? "ready" : ""}">${s.ready ? "Ready" : "Not ready"}</span>`);
  }
  if (r.hostSeat === S.you && !me) tags.push(`<button type="button" class="tag remove" data-act="kick" data-seat="${esc(s.id)}" aria-label="Remove ${esc(s.name)}">Remove</button>`);
  return `<li class="${s.online ? "" : "off"}"><span class="seat-dot" style="background:${SEAT_COLORS[i % SEAT_COLORS.length]}"></span>
    <span class="seat-name" title="${esc(s.name)}">${esc(s.name)}${me ? " (you)" : ""}</span><span class="seat-tags">${tags.join("")}</span></li>`;
}

function settingRow(/** @type {any} */ def, /** @type {string} */ value, /** @type {boolean} */ host) {
  const buttons = def.options.map((/** @type {string} */ o) => `<button type="button" data-act="setting" data-key="${esc(def.key)}" data-value="${esc(o)}" aria-pressed="${o === value}" ${host ? "" : "disabled"}>${esc(o)}</button>`).join("");
  return `<div class="rule-row"><span><b>${esc(def.label)}</b><small>${def.blurb ? esc(def.blurb) : `Default: ${esc(def.default)}`}</small></span>
    <div class="segmented" role="group" aria-label="${esc(def.label)}">${buttons}</div></div>`;
}

function specialRow(/** @type {any} */ r, /** @type {any} */ e, /** @type {boolean} */ host) {
  const label = e.roles.special.label;
  const pick = r.specialPick || "random";
  const pickName = pick === "random" ? "Random" : r.seats.find((/** @type {any} */ s) => s.id === pick)?.name || "Random";
  const control = host
    ? `<select data-act="special" aria-label="Who plays the ${esc(label)}"><option value="random">Random</option>${r.seats.map((/** @type {any} */ s) => `<option value="${esc(s.id)}" ${s.id === pick ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select>`
    : `<span class="locked-value">${esc(pickName)}</span>`;
  return `<div class="rule-row"><span><b><span class="marker special" aria-hidden="true"></span> ${esc(label)}</b><small>Who takes the special role. Everyone else is crew.</small></span>${control}</div>`;
}

function renderLobby() {
  const r = S.room, host = r.hostSeat === S.you, e = entryFor(r.game);
  $("#lobbyCode").textContent = r.code;
  /** @type {HTMLInputElement} */ ($("#shareLink")).value = inviteUrl(r.code);
  const open = Math.max(0, ROOM_CAPACITY - r.seats.length);
  $("#seatList").innerHTML = r.seats.map((/** @type {any} */ s, /** @type {number} */ i) => seatRow(s, i, r)).join("")
    + Array.from({ length: open }, () => '<li class="open">Open seat</li>').join("");
  $("#gameCards").innerHTML = r.catalog.map((/** @type {any} */ g, /** @type {number} */ i) => gameCard(g, i, host, r.game)).join("");
  $("#ruleRows").innerHTML = e
    ? e.settings.slice(0, 2).map((/** @type {any} */ d) => settingRow(d, r.settings?.[d.key] ?? d.default, host)).join("") + specialRow(r, e, host)
    : "";
  const check = r.check || { ok: true };
  const start = /** @type {HTMLButtonElement} */ ($("#startBtn"));
  start.hidden = !host;
  start.disabled = !check.ok;
  start.textContent = e ? `Start ${e.title}` : "Start game";
  $("#lobbyNote").textContent = host
    ? (check.ok ? "Everyone is set. Start when you are ready." : check.reason)
    : (check.ok ? "Waiting for the host to start." : `${check.reason} Waiting for the host to start.`);
}

$("#seatList").addEventListener("click", (ev) => {
  const b = /** @type {HTMLElement} */ (ev.target).closest("[data-act='kick']");
  if (!(b instanceof HTMLElement) || !b.dataset.seat) return;
  const name = b.closest("li")?.querySelector(".seat-name")?.textContent || "this player";
  if (confirm(`Remove ${name} from the room?`)) S.net?.cmd("kick", { seat: b.dataset.seat });
});

$("#lobby").addEventListener("click", (ev) => {
  const t = /** @type {HTMLElement} */ (ev.target).closest("[data-game], [data-act='setting']");
  if (!t || /** @type {HTMLButtonElement} */ (t).disabled) return;
  unlock(); play("click");
  const el = /** @type {HTMLElement} */ (t);
  if (el.dataset.game) { if (el.dataset.game !== S.room.game) S.net?.cmd("pickGame", { game: el.dataset.game }); }
  else S.net?.cmd("setSetting", { key: el.dataset.key, value: el.dataset.value });
});
$("#lobby").addEventListener("change", (ev) => {
  const el = /** @type {HTMLInputElement} */ (ev.target);
  if (el.dataset.act === "special") S.net?.cmd("pickSpecial", { seat: el.value });
  if (el.dataset.act === "ready") S.net?.cmd("ready", { value: el.checked });
});
$("#startBtn").addEventListener("click", () => { unlock(); S.net?.cmd("start"); });
$("#shareCopy").addEventListener("click", (e) => copyInvite(/** @type {HTMLButtonElement} */ (e.currentTarget)));
$("#copyBtn").addEventListener("click", (e) => copyInvite(/** @type {HTMLButtonElement} */ (e.currentTarget)));

async function copyInvite(/** @type {HTMLButtonElement} */ btn) {
  if (!S.room) return;
  const label = btn.querySelector(".lbl") || btn, before = label.textContent;
  try {
    await navigator.clipboard.writeText(inviteUrl(S.room.code));
    label.textContent = "Copied!";
    setTimeout(() => { label.textContent = before; }, 1500);
  } catch {
    if (S.screen === "lobby") /** @type {HTMLInputElement} */ ($("#shareLink")).select();
    else toast("Copy the invite link from your address bar.");
  }
}

/* ---------- table ---------- */

function markerHtml(/** @type {string | null} */ role) {
  return `<span class="marker ${role === "special" || role === "crew" ? role : "bench"}" aria-hidden="true"></span>`;
}

function roleBanner() {
  const e = entryFor(S.room.phase.match?.game);
  if (!e) return "";
  if (!isActor()) return `${markerHtml(null)}<span><b>Watching</b><small>You join at the next match</small></span>`;
  const def = e.roles[/** @type {string} */ (S.role)];
  const extra = S.role === "special" && def.avatars > 1 ? ` · ${def.avatars} avatars` : "";
  return `${markerHtml(S.role)}<span><b>${esc(def.label)}</b><small>${S.role === "special" ? "Special team, diamond" : "Crew team, circle"}${esc(extra)}</small></span>`;
}

/** Everyone who played this match (names frozen at start), then anyone seated since, as bench. */
function standings(/** @type {any} */ match) {
  const roster = match?.roster || { special: null, crew: [] }, points = match?.points || {};
  const names = { ...Object.fromEntries(S.room.seats.map((/** @type {any} */ s) => [s.id, s.name])), ...(match?.names || {}) };
  return Object.entries(names)
    .map(([id, name]) => ({ s: { id, name }, p: points[id] || 0, role: id === roster.special ? "special" : roster.crew?.includes(id) ? "crew" : null }))
    .sort((a, b) => b.p - a.p);
}

function renderTable() {
  const r = S.room, phase = r.phase, e = entryFor(phase.match?.game);
  const rb = $("#roleBanner");
  rb.className = `role-banner ${isActor() ? S.role : "bench"}`;
  rb.innerHTML = roleBanner();
  renderControls(e);
  const rounds = phase.match?.rounds;
  $("#scoreBox").innerHTML = `<div class="score-row">Round ${phase.match?.round ?? 1}${rounds ? ` of ${rounds}` : ""}</div>`
    + standings(phase.match).map(({ s, p, role }) => `<div class="score-row">${markerHtml(role)}${esc(s.name)}${s.id === S.you ? " (you)" : ""}<b>${p}</b></div>`).join("");
  renderOverlay(phase, e);
}

function renderControls(/** @type {any} */ e) {
  const panel = $("#controlsPanel");
  const rows = S.client && S.clientSlug === S.room.phase.match?.game ? S.client.controls(S.role || "bench") : [];
  $("#controlsTitle").textContent = e ? `${e.title} controls` : "Controls";
  $("#controlsRows").innerHTML = rows.map((/** @type {any} */ row) => `<dt>${row.keys.split(/,\s*/).map((/** @type {string} */ k) => `<kbd>${esc(k)}</kbd>`).join(" ")}</dt><dd>${esc(row.action)}</dd>`).join("");
  panel.hidden = !(S.controlsPinned ?? S.controlsOpen) || !rows.length;
}

function renderOverlay(/** @type {any} */ phase, /** @type {any} */ e) {
  const ov = $("#overlay"), card = $("#overlayCard");
  if (phase.kind === "roundEnd") {
    const o = phase.outcome || {}, win = o.winner;
    ov.hidden = false; ov.className = "overlay soft";
    card.innerHTML = `<p class="eyebrow">Round ${phase.match.round} over</p><h2>${esc(o.headline || "Round over")}</h2>
      ${win && e ? `<span class="winner-badge ${win}">${markerHtml(win)}${esc(e.roles[win].label)} team wins</span>` : ""}`;
    return;
  }
  if (phase.kind !== "matchEnd") { ov.hidden = true; return; }
  const host = S.room.hostSeat === S.you, me = S.room.seats.find((/** @type {any} */ s) => s.id === S.you);
  ov.hidden = false; ov.className = "overlay";
  const reason = e ? (END_REASON[/** @type {keyof END_REASON} */ (phase.reason)] || END_REASON.complete)(e) : "";
  const list = standings(phase.match).map(({ s, p, role }) => `<li>${markerHtml(role)}${esc(s.name)}${s.id === S.you ? " (you)" : ""}<b>${p}</b></li>`).join("");
  const check = S.room.check || { ok: true };
  const actions = host
    ? `<div class="end-actions">
        <button class="btn primary big" type="button" data-end="rematch" ${check.ok ? "" : "disabled"}>Rematch</button>
        ${check.ok ? "" : `<p class="muted">${esc(check.reason)}</p>`}
        <div class="row"><button class="btn" type="button" data-end="pick" aria-expanded="${S.endPicker}">Choose another game</button><button class="btn" type="button" data-end="lobby">Back to lobby</button></div>
        ${S.endPicker ? `<div class="mini-games">${S.room.catalog.map((/** @type {any} */ g) => `<button class="btn" type="button" data-end-game="${esc(g.slug)}">${esc(g.title)}<small>${esc(countLine(g).split(":")[0])}</small></button>`).join("")}</div>` : ""}
      </div>`
    : `<p class="note">Waiting for host</p>${me && typeof me.ready === "boolean"
        ? `<label class="ready-toggle" style="justify-content:center"><input type="checkbox" data-act="ready" ${me.ready ? "checked" : ""}><span class="switch" aria-hidden="true"></span>Ready for the next one</label>` : ""}`;
  card.innerHTML = `<p class="eyebrow">${esc(e?.title || "")} · match over</p><h2>${esc(reason)}</h2><ol class="standings">${list}</ol>${actions}`;
}

$("#overlay").addEventListener("click", (ev) => {
  const t = /** @type {HTMLElement} */ (ev.target).closest("[data-end], [data-end-game]");
  if (!t) return;
  unlock(); play("click");
  const el = /** @type {HTMLElement} */ (t);
  if (el.dataset.endGame) S.net?.cmd("pickGame", { game: el.dataset.endGame });
  else if (el.dataset.end === "rematch") S.net?.cmd("rematch");
  else if (el.dataset.end === "lobby") S.net?.cmd("toLobby");
  else { S.endPicker = !S.endPicker; renderOverlay(S.room.phase, entryFor(S.room.phase.match?.game)); }
});
$("#overlay").addEventListener("change", (ev) => {
  const el = /** @type {HTMLInputElement} */ (ev.target);
  if (el.dataset.act === "ready") S.net?.cmd("ready", { value: el.checked });
});

/** Writes a DOM property only when its text changed, so 60 fps HUD updates cost nothing when idle. */
function setHtml(/** @type {string} */ sel, /** @type {string} */ html) {
  if (S.hudCache[sel] === html) return;
  S.hudCache[sel] = html;
  $(sel).innerHTML = html;
}

const clock = (/** @type {number} */ ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

function updateHud(/** @type {number} */ now) {
  const phase = S.room?.phase;
  if (!phase) return;
  const serverNow = S.buffer.serverNow();
  const cd = $("#countdown");
  if (phase.kind === "countdown") {
    const n = Math.max(1, Math.ceil((phase.endsAt - serverNow) / 1000));
    if (n !== S.countShown) { S.countShown = n; play("tick"); }
    setHtml("#countdown", `<span>${n}</span>`);
    cd.hidden = false;
  } else if (phase.kind === "playing" && serverNow - phase.startedAt < 700) {
    setHtml("#countdown", "<span>GO!</span>");
    cd.hidden = false;
  } else cd.hidden = true;

  if (now - S.hudAt < 100) return;
  S.hudAt = now;
  const view = S.lastView;
  let hud = { objective: "", chips: [] };
  if (S.client && view) { try { hud = S.client.hud(view, S.role || "bench") || hud; } catch {} }
  const left = phase.kind === "playing" && typeof phase.endsAt === "number" ? phase.endsAt - serverNow : Infinity;
  setHtml("#timer", left === Infinity ? "" : clock(left));
  $("#timer").classList.toggle("low", left < 10000);
  setHtml("#objective", esc(hud.objective || ""));
  setHtml("#alertLine", esc(hud.alert || ""));
  setHtml("#chips", (hud.chips || []).map((c) => `<span class="chip ${c.tone || ""}">${esc(c.label)} <b>${esc(c.value)}</b></span>`).join(""));
  $("#vignette").style.opacity = String(Math.max(0, Math.min(1, hud.vignette || 0)));
}

const canvas = /** @type {HTMLCanvasElement} */ ($("#canvas"));
const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));

function frameLoop(/** @type {number} */ now) {
  requestAnimationFrame(frameLoop);
  if (S.screen !== "table" || !S.room) return;
  const { w, h, dpr } = sizeCanvas(canvas);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const f = S.buffer.frame();
  const client = S.clientSlug === S.room.phase.match?.game ? S.client : null;
  const cam = client?.camera && f ? client.camera(f.latest, S.role || "bench", S.you) : null;
  S.vp = fit(cam || { x: 0, y: 0, ...(client?.world || DEFAULT_WORLD) }, w, h, 6);
  drawSurround(g, S.vp, w, h, now);
  if (client && f) {
    enterWorld(g, S.vp, dpr);
    try {
      client.draw(g, { prev: f.prev, next: f.next, alpha: f.alpha, latest: f.latest, you: S.you, role: S.role || "bench", width: w, height: h, now, viewport: S.vp });
    } catch (err) {
      if (!S.drawFailed) { S.drawFailed = true; console.error(err); }
    }
    g.restore();
  }
  updateHud(now);
}
requestAnimationFrame(frameLoop);

/* ---------- input ---------- */

const inField = (/** @type {EventTarget | null} */ t) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

function clearKeys() {
  S.keys.clear(); S.downSinceSample.clear(); S.releaseAfterSample.clear();
  if (S.pointer) S.pointer.down = false;
}

function sendPing(/** @type {string} */ key) {
  if (!S.client?.pingFor || S.room?.phase.kind !== "playing" || !isActor()) return;
  let payload = null;
  try { payload = S.client.pingFor(key, S.lastView, S.role, S.pointer); } catch {}
  if (payload) { S.net?.cmd("ping", payload); play("ping"); }
}

addEventListener("keydown", (e) => {
  unlock();
  if (S.screen !== "table" || inField(e.target)) return;
  if (e.key === "?") {
    S.controlsPinned = !(S.controlsPinned ?? S.controlsOpen);
    renderControls(entryFor(S.room?.phase.match?.game));
    e.preventDefault();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (GAME_KEYS.has(e.code) || e.code.startsWith("Digit")) e.preventDefault();
  if (!S.keys.has(e.code)) S.downSinceSample.add(e.code);
  S.keys.add(e.code);
  if (PING_KEYS.has(e.code) && !e.repeat) sendPing(e.code);
});
addEventListener("keyup", (e) => {
  if (S.downSinceSample.has(e.code)) S.releaseAfterSample.add(e.code);
  else S.keys.delete(e.code);
});
addEventListener("blur", clearKeys);
document.addEventListener("visibilitychange", () => { if (document.hidden) clearKeys(); });

function pointerAt(/** @type {PointerEvent} */ e) {
  if (!S.vp) return;
  const rect = canvas.getBoundingClientRect();
  const p = toWorld(S.vp, e.clientX - rect.left, e.clientY - rect.top);
  S.pointer = { x: p.x, y: p.y, down: S.pointer?.down || false };
}
canvas.addEventListener("pointermove", pointerAt);
canvas.addEventListener("pointerdown", (e) => {
  unlock();
  pointerAt(e);
  if (e.button === 2) { sendPing("RightClick"); return; }
  if (e.button !== 0 || !S.pointer) return;
  S.pointer.down = true;
  S.pointerDownSinceSample = true;
  canvas.setPointerCapture(e.pointerId);
});
addEventListener("pointerup", (e) => {
  if (e.button !== 0 || !S.pointer) return;
  if (S.pointerDownSinceSample) S.pointerUpPending = true;
  else S.pointer.down = false;
});
canvas.addEventListener("pointerleave", () => { if (S.pointer && !S.pointer.down) S.pointer = null; });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

/* ---------- banner tools ---------- */

$("#soundBtn").addEventListener("click", () => { setMuted(!isMuted()); unlock(); play("click"); syncBanner(); });
$("#helpBtn").addEventListener("click", () => {
  if (S.screen === "table") { S.controlsPinned = !(S.controlsPinned ?? S.controlsOpen); renderControls(entryFor(S.room?.phase.match?.game)); }
  else /** @type {HTMLDialogElement} */ ($("#helpDialog")).showModal();
});
$("#endMatchBtn").addEventListener("click", () => { if (confirm("End this match for everyone?")) S.net?.cmd("endMatch"); });
$("#leaveBtn").addEventListener("click", () => {
  if (S.room && LIVE.includes(S.room.phase.kind) && !confirm("Leave the match? Your team plays on without you.")) return;
  S.net?.cmd("leave");
  const code = S.code;
  setTimeout(() => {
    S.net?.close(); S.net = null;
    store.del(KEY.seat(code));
    if (store.get(KEY.last) === code) store.del(KEY.last);
    location.href = "/";
  }, 120);
});

/* ---------- boot ---------- */

async function boot() {
  syncBanner();
  const invite = normCode(new URLSearchParams(location.search).get("room"));
  const token = invite && store.get(KEY.seat(invite));
  if (token) {
    try { await post(`/api/${invite}/resume`, { token }); enter(invite, token); return; }
    catch { store.del(KEY.seat(invite)); }
  }
  showLanding(invite);
}
boot();
