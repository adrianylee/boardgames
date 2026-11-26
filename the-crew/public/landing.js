import { esc, store, roomFrom, ago, morph, $ } from "./util.js";
import { api } from "./net.js";
import { card, porthole, icon, buoy } from "./art.js";
import { openDialog, closeDialog } from "./shell.js";
import { play } from "./sound.js";

// Landing form state. `full` holds the three lobbies returned by a 409 so the error can show them.
const L = { tab: "create", name: store.get("crew-name", ""), code: "", saveOn: false, lobbyName: "", pin: "", busy: false, error: "", lobbies: null, full: false, invite: null, savedHint: null, loadErr: "" };
let enterSeat = () => {};
export function initLanding({ invite, onSeat, error }) {
  if (onSeat) enterSeat = onSeat;
  L.invite = invite || null;
  L.code = invite || "";
  L.tab = invite ? "join" : "create";
  L.error = error || "";
  loadLobbies();
}

async function loadLobbies() {
  const r = await api("/api/lobbies");
  if (r.ok) { L.lobbies = r.data; L.loadErr = ""; } else L.loadErr = r.data.error || "Could not load saved lobbies.";
  renderLanding();
}

const savedSeats = () => store.keys("crew-seat-").map((k) => k.slice(10)).filter((c) => /^[A-Z]{4}$/.test(c));

export function renderLanding() {
  const root = $("#landing");
  if (root.hidden) return;
  morph(root, `
    <section class="landing-grid">
      <div class="hero">
        <p class="eyebrow">A private table for 3 to 5 divers</p>
        <h1 class="display title"><span class="t1">The Crew</span><span class="t2">Mission Deep Sea</span></h1>
        <p class="lede">Cooperative trick-taking far below the surface. Thirty-two logged missions, then the endless dark beyond Mu. Win the right tricks, share what you can by sonar, and dive again.</p>
        <div class="hero-cards" aria-hidden="true">${["p9", "b7", "s4", "g5", "y3"].map((c, i) => card(c, { cls: `h${i}` })).join("")}</div>
      </div>
      <div class="entry panel">${L.invite ? inviteCard() : entryCard()}</div>
    </section>
    ${L.invite ? "" : savedPanel()}
  `);
}

function entryCard() {
  const create = L.tab === "create";
  return `
    <div class="seg" role="tablist" aria-label="Create or join">
      <button role="tab" id="tab-create" aria-selected="${create}" aria-controls="pane" data-act="l-tab" data-tab="create" class="${create ? "on" : ""}">Create table</button>
      <button role="tab" id="tab-join" aria-selected="${!create}" aria-controls="pane" data-act="l-tab" data-tab="join" class="${create ? "" : "on"}">Join table</button>
    </div>
    <form id="pane" class="pane" role="tabpanel" aria-labelledby="tab-${L.tab}" data-form="${L.tab}" novalidate>
      ${nameField()}
      ${create ? saveSection() : codeField(false)}
      <button class="btn primary wide" type="submit" ${L.busy ? "disabled" : ""}>${L.busy ? (create ? "Creating..." : "Joining...") : create ? "Create table" : "Join table"}</button>
      ${errorLine()}
      ${L.full ? `<button type="button" class="btn ghost wide" data-act="l-unsaved">Create an unsaved table instead</button>` : ""}
      ${L.savedHint ? `<button type="button" class="btn ghost wide" data-act="l-claim" data-code="${L.savedHint}">${icon("lock")} Enter the PIN for ${L.savedHint}</button>` : ""}
    </form>
    ${returnLinks()}`;
}

function inviteCard() {
  return `
    <h2 class="card-title">Join the dive</h2>
    <form id="pane" class="pane" data-form="join" novalidate>
      ${codeField(true)}
      ${nameField()}
      <button class="btn primary wide" type="submit" ${L.busy ? "disabled" : ""}>${L.busy ? "Joining..." : "Join table"}</button>
      ${errorLine()}
      ${L.savedHint ? `<button type="button" class="btn ghost wide" data-act="l-claim" data-code="${L.savedHint}">${icon("lock")} Enter the lobby PIN</button>` : ""}
    </form>
    <a class="quiet-link" href="/" data-act="l-newroom">Start a new table instead</a>`;
}

const nameField = () => `
  <label class="field"><span>Your diver name</span>
    <input id="f-name" name="name" maxlength="20" autocomplete="nickname" value="${esc(L.name)}" required placeholder="e.g. Jacques"></label>`;

const codeField = (locked) => `
  <label class="field"><span>Table code</span>
    <input id="f-code" name="code" class="code-input" maxlength="60" autocomplete="off" autocapitalize="characters" spellcheck="false"
      value="${esc(L.code)}" ${locked ? 'readonly aria-readonly="true"' : ""} placeholder="ABCD" inputmode="text"></label>`;

function saveSection() {
  return `
    <fieldset class="save-box ${L.saveOn ? "on" : ""}">
      <label class="check"><input type="checkbox" id="f-save" data-act="l-save" ${L.saveOn ? "checked" : ""}>
        <span><b>Save as a persistent lobby</b><small>Keeps your crew, mission progress and attempt count forever. The site has only <b>3 saved lobbies</b> in total, shared by everyone. Unsaved tables close 30 minutes after the last diver leaves.</small></span></label>
      ${L.saveOn ? `
        <div class="row2">
          <label class="field"><span>Lobby name</span><input id="f-lname" name="lname" maxlength="28" value="${esc(L.lobbyName)}" placeholder="Thursday Crew"></label>
          <label class="field pin"><span>4-digit PIN</span><input id="f-pin" name="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" value="${esc(L.pin)}" placeholder="0000"></label>
        </div>
        <p class="hint">Divers return later by picking the lobby below and entering this PIN.</p>` : ""}
    </fieldset>`;
}

const errorLine = () => `<p class="alert" role="alert">${esc(L.error)}</p>`;

function returnLinks() {
  const seats = savedSeats();
  if (!seats.length) return "";
  return `<div class="returns">${seats.map((c) => `<button class="quiet-link" data-act="l-return" data-code="${c}">${icon("anchor")} Return to table ${c}</button>`).join("")}</div>`;
}

function savedPanel() {
  const d = L.lobbies, max = d?.max ?? 3, list = d?.lobbies ?? [];
  const slots = Array.from({ length: max }, (_, i) => list[i] ?? null);
  return `
    <section class="saved panel ${L.full ? "full-flash" : ""}" aria-labelledby="savedTitle">
      <header class="saved-head"><h2 id="savedTitle" class="section-title">Saved lobbies</h2>
        <p>${list.length >= max ? "All three slots are in use. A host can delete theirs from the lobby to free one." : `${max - list.length} of ${max} slots open.`} Pick your crew's lobby and enter its PIN to take your seat.</p></header>
      ${L.loadErr ? `<p class="alert" role="alert">${esc(L.loadErr)}</p>` : ""}
      <div class="slots">${d ? slots.map(slot).join("") : `<p class="muted">Sounding the depths...</p>`}</div>
    </section>`;
}

function slot(l, i) {
  if (!l) return `<div class="slot empty" data-key="slot-empty-${i}">${buoy("slot-buoy")}<b>Open slot</b><small>Create a table and tick "Save as a persistent lobby".</small></div>`;
  return `
    <button class="slot" data-key="slot-${l.code}" data-act="l-claim" data-code="${l.code}" aria-label="Open saved lobby ${esc(l.name)}">
      <span class="slot-top">${porthole(l.highest || "-", "slot-ph")}<span><b class="slot-name">${esc(l.name)}</b>
        <small>${l.inGame ? '<span class="tag live">Mid-dive</span>' : ""} ${l.code} · last played ${ago(l.lastPlayed)}</small></span></span>
      <span class="slot-divers">${l.players.length ? l.players.map((p) => `<span class="chip">${esc(p)}</span>`).join("") : '<span class="muted">No divers yet</span>'}</span>
      <span class="slot-stats">
        <span><b>${l.completed}</b><small>missions cleared</small></span>
        <span><b>${l.totalAttempts}</b><small>total attempts</small></span>
        <span><b>${l.highest || "-"}</b><small>highest mission</small></span>
        <span><b>${l.loggedTotal}</b><small>logbook</small></span>
      </span>
    </button>`;
}

// ---------- actions
function readForm() {
  const v = (id) => document.getElementById(id)?.value ?? null;
  if (v("f-name") != null) L.name = v("f-name");
  if (v("f-code") != null) L.code = roomFrom(v("f-code"));
  if (v("f-lname") != null) L.lobbyName = v("f-lname");
  if (v("f-pin") != null) L.pin = v("f-pin").replace(/\D/g, "").slice(0, 4);
}

async function submit(kind) {
  readForm();
  L.error = ""; L.full = false; L.savedHint = null;
  const name = L.name.replace(/\s+/g, " ").trim();
  if (!name) return fail("Enter a diver name.", "f-name");
  if (name.length > 20) return fail("Names are 1 to 20 characters.", "f-name");
  store.set("crew-name", name);
  let r;
  if (kind === "create") {
    const body = { name };
    if (L.saveOn) {
      const ln = L.lobbyName.trim();
      if (!ln) return fail("Give the saved lobby a name.", "f-lname");
      if (!/^\d{4}$/.test(L.pin)) return fail("The lobby PIN is exactly 4 digits.", "f-pin");
      body.save = { name: ln, pin: L.pin };
    }
    L.busy = true; renderLanding();
    r = await api("/api/create", body);
    L.busy = false;
    if (!r.ok) {
      if (r.status === 409 && r.data.lobbies) { L.full = true; L.lobbies = { max: 3, ...L.lobbies, lobbies: r.data.lobbies }; }
      return fail(r.data.error || "Could not create the table.");
    }
  } else {
    if (!/^[A-Z]{4}$/.test(L.code)) return fail("Table codes are 4 letters.", "f-code");
    L.busy = true; renderLanding();
    r = await api(`/api/${L.code}/join`, { name });
    L.busy = false;
    if (!r.ok) {
      if (r.status === 403) L.savedHint = L.code;
      return fail(r.status === 404 ? "No table with that code. Check the letters." : r.data.error || "Could not join.");
    }
  }
  play("bubble");
  enterSeat(r.data);
}

function fail(msg, focusId) {
  L.error = msg;
  renderLanding();
  if (focusId) document.getElementById(focusId)?.focus();
}

// Claiming a saved seat: PIN first, then the seat picker. The server checks the PIN only when
// the seat is claimed, so a wrong PIN sends the diver back to step one with the reason.
function claimDialog(code, step = "pin", pin = "", error = "") {
  const lobby = L.lobbies?.lobbies.find((l) => l.code === code);
  const title = lobby ? esc(lobby.name) : `Table ${code}`;
  if (step === "pin") {
    openDialog({
      title: `${icon("lock")} ${title}`,
      body: `<p>Enter the 4-digit PIN for this saved lobby.</p>
        <label class="field pin big"><span>PIN</span><input id="d-pin" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc(pin)}" aria-describedby="d-err"></label>
        <p class="alert" role="alert" id="d-err">${esc(error)}</p>`,
      actions: [{ id: "cancel", label: "Cancel", cls: "ghost" }, { id: "next", label: "Next", cls: "primary", submit: true }],
      onOpen: (d) => $("#d-pin", d).focus(),
      onAction: (id, form) => {
        if (id !== "next") return;
        const p = $("#d-pin", form).value.replace(/\D/g, "");
        if (!/^\d{4}$/.test(p)) { $("#d-err", form).textContent = "The PIN is exactly 4 digits."; return false; }
        setTimeout(() => claimDialog(code, "seat", p));
      },
    });
    return;
  }
  const players = lobby?.players ?? [];
  const canNew = players.length < 5;
  openDialog({
    title: `Take your seat`,
    body: `<p>Who are you in <b>${title}</b>?</p>
      <div class="seat-pick">${players.map((p, i) => `<button type="button" class="btn seat-btn" data-dlg="seat-${i}">${icon("user")} ${esc(p)}</button>`).join("") || '<p class="muted">No divers yet.</p>'}</div>
      ${canNew ? `<div class="new-diver"><label class="field"><span>New diver</span><input id="d-name" maxlength="20" value="${esc(L.name)}" placeholder="Your name"></label>
        <button type="button" class="btn ghost" data-dlg="new">Join as new diver</button></div>` : `<p class="muted">The crew is full (5 divers).</p>`}
      <p class="alert" role="alert" id="d-err">${esc(error)}</p>`,
    actions: [{ id: "back", label: "Back", cls: "ghost" }],
    onAction: async (id, form) => {
      if (id === "back") { setTimeout(() => claimDialog(code, "pin", pin)); return; }
      const body = { pin };
      if (id === "new") {
        const n = $("#d-name", form).value.replace(/\s+/g, " ").trim();
        if (!n) { $("#d-err", form).textContent = "Enter a name for the new diver."; return false; }
        body.name = n; store.set("crew-name", n);
      } else body.seat = Number(id.slice(5));
      $("#d-err", form).textContent = "Claiming...";
      const r = await api(`/api/${code}/claim`, body);
      if (r.ok) { closeDialog(); enterSeat(r.data); return; }
      if (r.status === 403) { setTimeout(() => claimDialog(code, "pin", "", r.data.error || "Wrong PIN.")); return; }
      if (r.status === 429) { setTimeout(() => claimDialog(code, "pin", "", r.data.error)); return; }
      $("#d-err", form).textContent = r.data.error || "Could not claim that seat.";
      return false;
    },
  });
}

export const landingActions = {
  "l-tab": (el) => { readForm(); L.tab = el.dataset.tab; L.error = ""; L.full = false; L.savedHint = null; renderLanding(); document.getElementById(`tab-${L.tab}`)?.focus(); },
  "l-save": (el) => { readForm(); L.saveOn = el.checked; renderLanding(); if (L.saveOn) document.getElementById("f-lname")?.focus(); },
  "l-unsaved": () => { L.saveOn = false; L.full = false; submit("create"); },
  "l-claim": (el) => { readForm(); claimDialog(el.dataset.code); },
  "l-return": async (el) => {
    const code = el.dataset.code, seat = store.get("crew-seat-" + code);
    const r = seat ? await api(`/api/${code}/resume`, { token: seat.token }) : { ok: false };
    if (r.ok) return enterSeat(r.data);
    store.del("crew-seat-" + code);
    L.error = `Table ${code} is no longer available.`;
    renderLanding();
  },
  "l-newroom": (el, e) => { e.preventDefault(); history.replaceState(null, "", "/"); L.invite = null; L.tab = "create"; L.code = ""; L.error = ""; L.savedHint = null; loadLobbies(); },
};

export function bindLanding() {
  const root = $("#landing");
  root.addEventListener("submit", (e) => {
    const f = e.target.closest("form[data-form]");
    if (!f) return;
    e.preventDefault();
    submit(f.dataset.form);
  });
  root.addEventListener("input", (e) => {
    if (e.target.id === "f-code") { const v = roomFrom(e.target.value); if (e.target.value !== v) e.target.value = v; }
    if (e.target.id === "f-pin") e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4);
    readForm();
  });
}
