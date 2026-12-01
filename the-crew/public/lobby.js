import { esc, inviteUrl, morph, $ } from "./util.js";
import { porthole, icon, buoy, helm } from "./art.js";
import { TITLES, titleOf } from "./data.js";
import { app, send, isHost, confirmDialog, nameOf } from "./shell.js";

export function renderLobby() {
  const S = app.S, host = isHost(), n = S.players.length, ui = app.ui;
  const online = S.players.every((p) => p.online);
  const can = n >= S.limits.min && online;
  const resumeN = S.hasGame ? S.game?.n : null;
  const target = S.opts.start ?? (S.opts.mode === "random" ? null : S.nextMission);
  const note = n < S.limits.min ? `You need ${S.limits.min} to ${S.limits.max} divers. ${S.limits.min - n} more to go: share the invite.`
    : !online ? "Every diver must be online to dive." : host ? "The crew is ready." : "Waiting for the host to start the dive.";
  morph($("#lobby"), `
    <section class="lobby-card panel">
      <header class="lobby-head">
        <div>
          <p class="eyebrow">${S.lobby.persistent ? `${icon("lock")} Saved lobby` : "Unsaved table"}</p>
          <h1 class="display">${esc(S.lobby.name || "Dive team")}</h1>
        </div>
        <div class="code-box"><small>Table code</small><b class="code">${S.code}</b></div>
      </header>
      <div class="share">
        <input readonly value="${esc(inviteUrl(S.code))}" aria-label="Invite link" id="shareInput">
        <button class="btn" data-act="copy-invite">${icon("copy")} Copy invite</button>
      </div>
      <div class="lobby-grid">
        <section class="divers" aria-labelledby="diversTitle">
          <h2 class="section-title" id="diversTitle">At the table <small>${n}/${S.limits.max}</small></h2>
          <ul class="diver-list">
            ${S.players.map((p, i) => diverRow(p, i, host)).join("")}
            ${Array.from({ length: S.limits.max - n }, (_, i) => `<li class="diver open" data-key="open-${i}"><span class="dot"></span><span class="nm">Open seat</span></li>`).join("")}
          </ul>
        </section>
        <section class="settings" aria-labelledby="setTitle">
          <h2 class="section-title" id="setTitle">Dive plan ${host ? "" : '<small>Host sets these</small>'}</h2>
          <div class="rule-row">
            <div><b>Mission order</b><small>In order follows the logbook. Random picks any uncleared mission.</small></div>
            <div class="seg small" role="group" aria-label="Mission order">
              ${[["sequence", "In order"], ["random", "Random"]].map(([v, l]) => `<button aria-pressed="${S.opts.mode === v}" class="${S.opts.mode === v ? "on" : ""}" ${host ? `data-act="opt-mode" data-mode="${v}"` : "disabled"}>${l}</button>`).join("")}
            </div>
          </div>
          <div class="rule-row">
            <div><b>Start at</b><small>Begin the next dive at any mission.</small></div>
            <select data-act="opt-start" aria-label="Start at mission" ${host ? "" : "disabled"}>
              <option value="" ${S.opts.start == null ? "selected" : ""}>${S.opts.mode === "random" ? "Random uncleared" : `Next in order (${S.nextMission})`}</option>
              ${TITLES.map((t, i) => `<option value="${i + 1}" ${S.opts.start === i + 1 ? "selected" : ""}>${i + 1}. ${esc(t)}${S.progress.missions[i + 1]?.done ? " ✓" : ""}</option>`).join("")}
            </select>
          </div>
          <div class="rule-row">
            <div><b>Real-time clock</b><small>Missions with a clock run in real time. Off plays their relaxed version.</small></div>
            <div class="seg small" role="group" aria-label="Real-time clock">
              ${[[true, "On"], [false, "Off"]].map(([v, l]) => `<button aria-pressed="${(S.opts.realtime !== false) === v}" class="${(S.opts.realtime !== false) === v ? "on" : ""}" ${host ? `data-act="opt-rt" data-on="${v ? 1 : 0}"` : "disabled"}>${l}</button>`).join("")}
            </div>
          </div>
          ${savedControls(S, host, ui)}
        </section>
      </div>
      ${progressPanel(S)}
      <footer class="lobby-foot">
        <p class="note">${note}</p>
        <p class="alert" role="alert">${esc(app.error)}</p>
        ${host ? `<div class="start-row">
          ${resumeN ? `<button class="btn primary big" data-act="start" ${can ? "" : "disabled"}>${porthole(resumeN, "btn-ph")} Resume mission ${resumeN}</button>
            <button class="btn ghost" data-act="start-new" ${can ? "" : "disabled"}>Dive into ${target ? `mission ${target}` : "a random mission"} instead</button>`
          : `<button class="btn primary big" data-act="start-new" ${can ? "" : "disabled"}>${target ? porthole(target, "btn-ph") : icon("dice")} Start dive${target ? `: ${esc(titleOf(target))}` : ""}</button>`}
        </div>` : ""}
      </footer>
    </section>`);
}

function diverRow(p, i, host) {
  const meRow = i === app.S.you, isH = i === app.S.host, renaming = meRow && app.ui.rename != null;
  return `<li class="diver ${p.online ? "" : "away"}" data-key="d-${i}-${esc(p.name)}">
    <span class="dot ${p.online ? "on" : ""}" title="${p.online ? "Online" : "Away"}"></span>
    ${renaming
      ? `<form class="rename" data-form="rename"><input id="renameInput" maxlength="20" value="${esc(app.ui.rename)}" aria-label="New name"><button class="btn sm primary">Save</button><button type="button" class="btn sm ghost" data-act="rename-cancel">Cancel</button></form>`
      : `<span class="nm">${esc(p.name)}${meRow ? " <small>(you)</small>" : ""}</span>`}
    ${isH ? `<span class="tag host">${helm("tiny")} Host</span>` : ""}
    ${p.online ? "" : '<span class="tag">away</span>'}
    <span class="row-actions">
      ${meRow && !renaming ? `<button class="btn sm ghost" data-act="rename">Rename</button>` : ""}
      ${host && !meRow ? `<button class="btn sm ghost" data-act="make-host" data-seat="${i}">Make host</button><button class="btn sm danger-ghost" data-act="remove" data-seat="${i}">Remove</button>` : ""}
      ${meRow && !host ? `<button class="btn sm danger-ghost" data-act="lobby-leave">Leave</button>` : ""}
    </span>
  </li>`;
}

function savedControls(S, host, ui) {
  if (S.lobby.persistent) {
    return `<div class="saved-box">
      <div><b>${icon("lock")} Saved as "${esc(S.lobby.name)}"</b><small>Divers return from the landing page with the PIN. Progress and attempts are kept with no time limit.</small></div>
      ${host ? `<button class="btn sm danger-ghost" data-act="forget">${icon("trash")} Delete saved lobby</button>` : ""}
    </div>`;
  }
  if (!host) return `<div class="saved-box"><div><b>Unsaved table</b><small>Closes 30 minutes after everyone leaves. The host can save it as one of the 3 persistent lobbies.</small></div></div>`;
  return `<form class="saved-box save-form" data-form="save">
    <div><b>Save as a persistent lobby</b><small>Only 3 saved lobbies exist on this site. Saving keeps this crew, its progress and attempts, and lets divers reclaim seats with a PIN.</small></div>
    <div class="row2">
      <label class="field"><span>Lobby name</span><input id="saveName" maxlength="28" value="${esc(ui.saveName)}" placeholder="Thursday Crew"></label>
      <label class="field pin"><span>PIN</span><input id="savePin" inputmode="numeric" maxlength="4" value="${esc(ui.savePin)}" placeholder="0000"></label>
      <button class="btn sm">Save lobby</button>
    </div>
  </form>`;
}

export function progressPanel(S, compact = false) {
  const P = S.progress;
  const cells = Array.from({ length: 32 }, (_, k) => {
    const n = k + 1, r = P.missions[n];
    const st = r?.skipped ? "skipped" : r?.done ? "done" : r?.attempts ? "tried" : "";
    const label = `Mission ${n}, ${TITLES[k]}: ${r?.skipped ? "skipped, logged 10" : r?.done ? `cleared, logged ${r.logged}` : r?.attempts ? `${r.attempts} attempts so far` : "not attempted"}${r?.distress ? ", distress used" : ""}`;
    return `<li class="mcell ${st}" title="${esc(label)}" aria-label="${esc(label)}">
      ${porthole(n, "cell-ph")}
      <span class="mstat">${r?.done ? (r.skipped ? "skip" : `${icon("check", "tiny")}${r.logged}`) : r?.attempts ? `${r.attempts}×` : ""}</span>
      ${r?.distress ? buoy("cell-buoy") : ""}
    </li>`;
  }).join("");
  const extra = Object.keys(P.missions).map(Number).filter((n) => n > 32 && P.missions[n].done).length;
  return `<section class="progress ${compact ? "compact" : ""}" aria-labelledby="progTitle">
    <h2 class="section-title" id="progTitle">Logbook</h2>
    <div class="totals">
      <span><b>${P.completed}</b><small>missions cleared${extra ? ` (${extra} beyond Mu)` : ""}</small></span>
      <span><b>${P.totalAttempts}</b><small>total attempts</small></span>
      <span><b>${P.loggedTotal}</b><small>logbook total</small></span>
      <span><b>${P.highest || "-"}</b><small>highest mission</small></span>
    </div>
    <ol class="mgrid">${cells}</ol>
    <p class="legend"><span class="lg done"></span>cleared (logged attempts) <span class="lg tried"></span>attempted <span class="lg skipped"></span>skipped (logs 10) ${buoy("tiny")} distress used</p>
  </section>`;
}

export const lobbyActions = {
  "opt-mode": (el) => send({ type: "opts", mode: el.dataset.mode }),
  "opt-rt": (el) => send({ type: "opts", realtime: el.dataset.on === "1" }),
  "start": () => send({ type: "start" }),
  "start-new": () => {
    const S = app.S;
    if (S.opts.start) send({ type: "start", mission: S.opts.start });
    else if (!S.hasGame) send({ type: "start" });
    else send({ type: "start", mission: S.opts.mode === "random" ? pickRandom(S) : S.nextMission });
  },
  "make-host": (el) => send({ type: "makeHost", seat: Number(el.dataset.seat) }),
  "remove": async (el) => {
    const i = Number(el.dataset.seat);
    if (await confirmDialog({ title: "Remove diver?", body: `Remove ${esc(nameOf(i))} from the table? They can rejoin with the invite link${app.S.lobby.persistent ? " and the PIN" : ""}.`, ok: "Remove", danger: true })) send({ type: "remove", seat: i });
  },
  "lobby-leave": async () => {
    if (await confirmDialog({ title: "Leave the crew?", body: "You give up your seat at this table.", ok: "Leave", danger: true })) { send({ type: "leave" }); app.leaving = true; }
  },
  "forget": async () => {
    if (await confirmDialog({ title: "Delete saved lobby?", body: "This frees one of the 3 saved lobby slots. The table stays open for now as a normal table and closes 30 minutes after everyone leaves. Progress on it is lost once it closes.", ok: "Delete saved lobby", danger: true })) send({ type: "forget" });
  },
  "rename": () => { app.ui.rename = app.S.players[app.S.you].name; renderLobby(); $("#renameInput")?.focus(); },
  "rename-cancel": () => { app.ui.rename = null; renderLobby(); },
};

// The server's own random start only happens with opts.start empty and no saved game,
// so "dive into a random mission" while a game exists picks client-side among uncleared ones.
function pickRandom(S) {
  const open = Array.from({ length: 32 }, (_, i) => i + 1).filter((n) => !S.progress.missions[n]?.done);
  const pool = open.length ? open : Array.from({ length: 32 }, (_, i) => i + 1);
  return pool[Math.floor(Math.random() * pool.length)];
}

export function bindLobby() {
  const root = $("#lobby");
  root.addEventListener("change", (e) => {
    if (e.target.dataset.act === "opt-start") send({ type: "opts", start: e.target.value ? Number(e.target.value) : null });
  });
  root.addEventListener("input", (e) => {
    if (e.target.id === "saveName") app.ui.saveName = e.target.value;
    if (e.target.id === "savePin") app.ui.savePin = e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4);
    if (e.target.id === "renameInput") app.ui.rename = e.target.value;
  });
  root.addEventListener("submit", (e) => {
    const f = e.target.closest("form[data-form]");
    if (!f) return;
    e.preventDefault();
    if (f.dataset.form === "rename") { send({ type: "rename", name: app.ui.rename ?? "" }); app.ui.rename = null; return; }
    const name = app.ui.saveName.trim(), pin = app.ui.savePin;
    if (!name) { app.error = "Give the saved lobby a name."; return renderLobby(); }
    if (!/^\d{4}$/.test(pin)) { app.error = "The lobby PIN is exactly 4 digits."; return renderLobby(); }
    send({ type: "save", name, pin });
  });
}
