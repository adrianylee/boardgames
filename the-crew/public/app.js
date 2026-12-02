import { $, store, inviteUrl, roomFrom, esc } from "./util.js";
import { api, connect } from "./net.js";
import { icon, titleMark, helm } from "./art.js";
import { RULES_SUMMARY } from "./data.js";
import { initSound, effectsVolume, ambienceVolume, setEffectsVolume, setAmbienceVolume, play } from "./sound.js";
import { app, setHooks, toast, openDialog, confirmDialog, send, isHost } from "./shell.js";
import { initLanding, renderLanding, landingActions, bindLanding } from "./landing.js";
import { renderLobby, lobbyActions, bindLobby } from "./lobby.js";
import { renderTable, tableActions, bindTable } from "./table.js";
import { startSea, beforeRender, afterRender } from "./fx.js";

let lastLog = -1, screen = null;

function show(id) {
  if (screen === id) return;
  screen = id;
  for (const s of ["landing", "lobby", "table"]) $("#" + s).hidden = s !== id;
  $("#legal").hidden = id === "table";
  document.body.dataset.screen = id;
  scrollTo(0, 0);
}

function render() {
  const S = app.S;
  banner();
  if (!app.seat || !S) { show("landing"); return renderLanding(); }
  if (S.phase === "lobby") { show("lobby"); renderLobby(); } else { show("table"); renderTable(); }
  document.title = `${S.waitingOn && S.phase === "game" ? "● Your move · " : ""}The Crew · ${S.code}`;
}

function banner() {
  const seated = !!(app.seat && app.S);
  $("#roomPill").hidden = !seated;
  $("#copyInvite").hidden = !seated;
  $("#leaveBtn").hidden = !app.seat;
  if (seated) {
    $("#roomCode").textContent = app.S.code;
    const dot = $("#connDot");
    dot.className = "dot " + app.status;
    dot.title = { online: "Connected", reconnecting: "Reconnecting...", connecting: "Connecting...", offline: "Offline" }[app.status];
  }
  const gear = seated && isHost() && app.S.phase === "game";
  $("#gearWrap").hidden = !gear;
  if (gear) $("#gearMenu").innerHTML = gearItems();
  const light = document.documentElement.dataset.theme === "light";
  $("#themeBtn").innerHTML = icon(light ? "moon" : "sun");
  $("#themeBtn").setAttribute("aria-pressed", String(light));
}

function gearItems() {
  const g = app.S.game, early = g && ["assign", "predict", "prep", "pass"].includes(g.stage) || (g?.stage === "play" && !g.trickNo && !g.cur.plays.length);
  return `
    <button role="menuitem" data-act="to-lobby">${icon("exit", "tiny")} Back to lobby</button>
    ${early ? `<button role="menuitem" data-act="reshuffle" data-new="0">${icon("redo", "tiny")} Redeal cards, same tasks</button>
      ${g.tasks.length ? `<button role="menuitem" data-act="reshuffle" data-new="1">${icon("redo", "tiny")} Redeal with new tasks</button>` : ""}` : ""}
    <p class="menu-label">Hand host to</p>
    ${app.S.players.map((p, i) => (i === app.S.you ? "" : `<button role="menuitem" data-act="make-host" data-seat="${i}">${helm("tiny")} ${esc(p.name)}</button>`)).join("")}`;
}

// ---------- session
function enter(seat) {
  app.conn?.close();
  app.seat = { code: seat.code, id: seat.id, token: seat.token };
  store.set("crew-seat-" + seat.code, app.seat);
  history.replaceState(null, "", "/?room=" + seat.code);
  app.S = null; lastLog = -1; app.error = "";
  app.conn = connect(app.seat, {
    onState,
    onError: (msg) => { app.error = msg; play("thump"); render(); },
    onStatus: (s) => { app.status = s; banner(); },
    onEnd: (why) => exitTable(app.leaving ? "You left the crew." : why, true),
  });
  show("lobby");
  $("#lobby").innerHTML = `<p class="waiting center-pad">Descending to table ${seat.code}...</p>`;
}

function onState(S) {
  const prev = app.S;
  app.skew = S.serverNow - Date.now();
  const maxId = S.log.reduce((m, e) => Math.max(m, e.id), 0);
  const events = lastLog < 0 ? [] : S.log.filter((e) => e.id > lastLog);
  lastLog = maxId;
  if (prev && (prev.phase !== S.phase || prev.game?.stage !== S.game?.stage)) { app.ui.sel = null; app.ui.commPick = false; }
  if (!S.game || S.game.stage !== "result") app.ui.showHistory = false;
  app.S = S;
  if (app.leaving) return exitTable("You left the crew.", true);
  beforeRender(events, S);
  render();
  afterRender(events, S, prev);
}

function exitTable(message = "", forget = false) {
  const code = app.seat?.code;
  app.conn?.close(); app.conn = null;
  if (forget && code) store.del("crew-seat-" + code);
  app.seat = null; app.S = null; app.leaving = false; app.status = "offline";
  history.replaceState(null, "", "/");
  initLanding({ error: message });
  render();
}

// ---------- actions
const bannerActions = {
  home: async (el, e) => {
    e.preventDefault();
    if (!app.seat) return;
    if (await confirmDialog({ title: "Leave the table?", body: "Your seat stays saved on this device. Use \"Return to table\" on the landing page to come back.", ok: "Leave" })) exitTable();
  },
  leave: (el, e) => bannerActions.home(el, e),
  theme: () => {
    const light = document.documentElement.dataset.theme !== "light";
    document.documentElement.dataset.theme = light ? "light" : "dark";
    store.set("crew-theme", light ? "light" : "dark");
    banner();
  },
  rules: () => openDialog({ title: "How to dive", body: `<div class="rules">${RULES_SUMMARY}</div>`, cls: "wide", actions: [{ id: "ok", label: "Got it", cls: "primary", submit: true }] }),
  "copy-invite": async (el) => {
    const url = inviteUrl(app.S.code);
    try { await navigator.clipboard.writeText(url); toast("Invite link copied."); }
    catch { const input = $("#shareInput"); if (input) { input.select(); toast("Press Ctrl+C to copy the link."); } else toast("Copy the invite link from your address bar."); }
  },
  gear: () => {
    const m = $("#gearMenu"), open = m.hidden;
    m.hidden = !open;
    $("#gearBtn").setAttribute("aria-expanded", String(open));
    if (open) m.querySelector("button")?.focus();
  },
  reshuffle: async (el) => {
    const fresh = el.dataset.new === "1";
    if (await confirmDialog({ title: fresh ? "Redeal with new tasks?" : "Redeal the cards?", body: "Before the first trick this is free: the attempt does not count.", ok: "Redeal" })) send({ type: "reshuffle", newTasks: fresh });
  },
};
const ACTIONS = { ...bannerActions, ...landingActions, ...lobbyActions, ...tableActions };

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  const menu = $("#gearMenu");
  if (!menu.hidden && !e.target.closest(".gear-wrap")) { menu.hidden = true; $("#gearBtn").setAttribute("aria-expanded", "false"); }
  if (!el || el.disabled || el.closest("dialog")) return;
  const fn = ACTIONS[el.dataset.act];
  if (!fn || el.tagName === "SELECT") return;
  if (el.closest("#gearMenu")) { menu.hidden = true; $("#gearBtn").setAttribute("aria-expanded", "false"); }
  if (el.dataset.act !== "card" && el.dataset.act !== "l-save") play("click");
  fn(el, e);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#gearMenu").hidden) { $("#gearMenu").hidden = true; $("#gearBtn").focus(); }
});

// ---------- boot
async function boot() {
  const theme = store.get("crew-theme", null) ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  document.documentElement.dataset.theme = theme;
  $("#brandMark").innerHTML = titleMark("brand-mark");
  $("#copyIcon").innerHTML = icon("link");
  $("#gearBtn").innerHTML = icon("gear");
  $("#rulesBtn").innerHTML = icon("help");
  $("#leaveBtn").innerHTML = icon("exit");
  initSound();
  for (const [id, read, set] of [["soundVolume", effectsVolume, setEffectsVolume], ["ambienceVolume", ambienceVolume, setAmbienceVolume]]) {
    const slider = $("#" + id);
    slider.value = String(read());
    slider.setAttribute("aria-valuetext", slider.value + "%");
    slider.addEventListener("input", () => {
      set(slider.valueAsNumber);
      slider.setAttribute("aria-valuetext", slider.value + "%");
    });
  }
  startSea();
  bindLanding(); bindLobby(); bindTable();
  setHooks({ render, send: (m) => app.conn?.send(m) ?? false });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && app.S) app.conn?.send({ type: "sync" }); });

  const room = roomFrom(new URLSearchParams(location.search).get("room"));
  if (room) {
    const seat = store.get("crew-seat-" + room);
    if (seat?.token) {
      const r = await api(`/api/${room}/resume`, { token: seat.token });
      if (r.ok) return enter(r.data);
      store.del("crew-seat-" + room);
    }
    initLanding({ invite: room, onSeat: enter });
  } else initLanding({ onSeat: enter });
  render();
  setTimeout(() => document.getElementById("f-name")?.focus(), 50);
}
boot();
