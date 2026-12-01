import { esc, morph, $ } from "./util.js";
import { card, cardBack, porthole, lifeRing, commIcon, icon, helm, buoy, token, stopwatch, cardName, miniCard, COLOR_WORD } from "./art.js";
import { COMM } from "./data.js";
import { app, send, me, isHost, nameOf, youOr, confirmDialog, rerender } from "./shell.js";
import { play } from "./sound.js";
import * as st from "./stages.js";

const ORDER = { p: 0, b: 1, g: 2, y: 3, s: 4 };
const sortHand = (h) => [...h].sort((a, b) => ORDER[a[0]] - ORDER[b[0]] || a[1] - b[1]);

export function renderTable() {
  const S = app.S, g = S.game;
  if (!g) { morph($("#table"), `<p class="waiting">Surfacing...</p>`); return; }
  const dealt = g.stage !== "briefing";
  morph($("#table"), `
    ${hud(S, g)}
    <div class="tgrid stage-${g.stage} ${app.ui.trayOpen ? "tray-open" : ""}" data-key="tgrid">
      <section class="floor" aria-label="Dive table" data-key="floor">
        <div class="seats" data-key="seats">${others(S, g)}</div>
        <div class="center" data-key="center">${center(S, g)}</div>
      </section>
      ${dealt && g.stage !== "assign" && g.stage !== "result" ? tray(S, g) : ""}
    </div>
    ${dealt ? dock(S, g) : ""}`);
  updateTimer();
}

function hud(S, g) {
  const m = g.mission, P = S.progress, dealt = g.stage !== "briefing";
  const mode = dealt ? g.commMode : m.comm;
  const chip = (body, cls = "", title = "") => `<span class="hchip ${cls}" ${title ? `title="${esc(title)}"` : ""}>${body}</span>`;
  const T = g.T, trick = Math.min(g.trickNo + 1, T);
  return `<header class="hud" data-key="hud">
    <div class="hud-mission">${porthole(g.n, "hud-ph")}<div><p class="eyebrow">Mission ${g.n}${g.rt ? ` · ${stopwatch("tiny")} real time` : ""}</p><h1 class="hud-title">${esc(m.title)}</h1></div></div>
    <div class="hud-chips">
      ${chip(`${lifeRing(m.diff, "chip-ring")}<span><small>difficulty</small>${m.diff ?? "-"}</span>`, "", "Mission difficulty")}
      ${chip(`${commIcon(mode, "chip-ic")}<span><small>sonar</small>${COMM[mode].label}${g.unfamiliar ? ` ${miniCard(g.unfamiliar, "inline")}` : ""}</span>`, `comm-${mode}`, COMM[mode].desc)}
      ${dealt && g.commMode === "rapture" ? chip(`${token("green", "chip-tok")}<span><small>pool</small>× ${g.tokens}</span>`, "", "Shared sonar tokens left") : ""}
      ${dealt ? chip(`<span><small>attempt</small>#${g.attempt}</span>`, "", "This attempt") : ""}
      ${chip(`<span><small>mission tries</small>${g.record.attempts}</span>`, "", "Finished attempts on this mission")}
      ${chip(`<span><small>total attempts</small>${P.totalAttempts}</span>`, "total", "Total attempts across the logbook")}
      ${dealt && ["play", "result"].includes(g.stage) ? chip(`<span><small>trick</small>${g.stage === "result" ? g.trickNo : trick} / ${T}</span>`, "", "Trick number") : ""}
      ${dealt && g.distress.active ? chip(`${buoy("chip-ic")}<span><small>distress</small>+1</span>`, "distress", "The distress signal was used on this mission: +1 logged attempt") : ""}
    </div>
    ${g.rt ? `<div class="timer" id="timer" role="timer" aria-label="Time left"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" class="t-track"/><circle cx="22" cy="22" r="19" class="t-fill" id="timerFill" pathLength="100"/></svg><b id="timerText">${st.fmt(m.rt.secs)}</b></div>` : ""}
  </header>`;
}

function others(S, g) {
  const n = S.players.length, you = me();
  const order = Array.from({ length: n - 1 }, (_, k) => (you + 1 + k) % n);
  return order.map((i) => seat(S, g, i)).join("");
}

function seat(S, g, i, self = false) {
  const p = S.players[i], dealt = g.stage !== "briefing";
  const acting = st.actors(S, g).includes(i);
  const ownTasks = dealt ? g.tasks.filter((t) => t.owner === i) : [];
  const status = seatStatus(g, i);
  return `<div class="seat ${acting ? "acting" : ""} ${p.online ? "" : "away"} ${self ? "self" : ""} ${dealt && g.captain === i ? "captain" : ""}" data-seat="${i}" data-key="seat-${i}">
    <div class="seat-head"><span class="dot ${p.online ? "on" : ""}" title="${p.online ? "online" : "away"}"></span>
      <b class="seat-name">${self ? "You" : esc(p.name)}</b>${dealt && g.captain === i ? helm("seat-helm") : ""}${S.host === i ? '<span class="tag host">host</span>' : ""}</div>
    ${dealt ? `<div class="seat-meta">
      <span title="Cards in hand" class="hand-count">${cardBack("micro")}<b>${g.counts[i]}</b></span>
      <span title="Tricks won" class="won">${icon("trophy", "tiny")}<b>${g.wins[i]}</b></span>
      ${ownTasks.length ? `<span title="Tasks" class="tcount">${ownTasks.map((t) => `<i class="tdot ${t.status}"></i>`).join("")}</span>` : ""}
    </div>
    <div class="comm-slot" data-key="comm-${i}">${st.commChips(g, i) || `<span class="comm-empty" title="No sonar yet">sonar</span>`}</div>` : ""}
    ${status ? `<span class="seat-status">${status}</span>` : ""}
  </div>`;
}

function seatStatus(g, i) {
  const A = g.assign;
  if (g.stage === "assign" && A) {
    if (A.mode === "volunteer" && A.asked.includes(i)) return A.yes.includes(i) ? "volunteered" : "declined";
    if ((A.mode === "free" || A.mode === "split") && A.ready[i]) return "ready";
    if (st.CLOCKWISE.has(A.mode) && A.chooser === i) return "choosing";
  }
  if (g.stage === "pass") return g.distress.picked[i] ? "card chosen" : "choosing card";
  if (g.stage === "play" && g.turn === i) return "to play";
  return "";
}

function center(S, g) {
  switch (g.stage) {
    case "briefing": return st.briefing(S, g);
    case "result": return st.resultCard(S, g);
    case "assign": return st.assignBoard(S, g);
    case "predict": return st.predictBoard(S, g) + st.trickArea(S, g);
    case "prep": return st.prepBoard(S, g);
    case "pass": return st.passBoard(S, g);
    default: return st.trickArea(S, g) + lastTrick(S, g);
  }
}

function lastTrick(S, g) {
  const lt = g.lastTrick;
  if (!lt) return "";
  return `<div class="last-trick" data-key="last"><span class="lt-label">${icon("eye", "tiny")} Last trick, won by <b>${youOr(lt.winner)}</b></span>
    <span class="lt-cards">${lt.plays.map((x) => `<span class="${x.p === lt.winner ? "win" : ""}" title="${esc(nameOf(x.p))}">${miniCard(x.card)}</span>`).join("")}</span></div>`;
}

function tray(S, g) {
  const tasks = g.tasks;
  const done = tasks.filter((t) => t.status === "done").length;
  return `<aside class="tray ${app.ui.trayOpen ? "open" : ""}" aria-labelledby="trayTitle" data-key="tray">
    <button class="tray-head" data-act="tray" aria-expanded="${app.ui.trayOpen}" aria-controls="trayList">
      <h2 class="section-title" id="trayTitle">Tasks <small>${tasks.length ? `${done}/${tasks.length} done` : "none"}</small></h2>${icon("chev", "tray-chev")}</button>
    <div class="tray-body" id="trayList">
      ${tasks.length ? `<ul class="task-list">${tasks.map((t) => st.taskTile(t, S, g)).join("")}</ul>` : `<p class="muted">No task cards. ${g.mission.rule ? "The special rule is the challenge." : ""}</p>`}
      ${g.mission.rule ? `<p class="rule-note">${icon("flag", "tiny")} ${esc(ruleShort(g))}</p>` : ""}
    </div>
  </aside>`;
}
const ruleShort = (g) => ({ nineBalance: "Nobody may win two more 9s than another diver.", oneBalance: "Nobody may win two more 1s than another diver.", noOpenPinkSub: "Never open a trick with pink or a submarine.", leader: "The trick-1 winner must always lead in tricks.", yellow5Last: "The yellow 5 belongs in the final trick." })[g.mission.rule];

function dock(S, g) {
  const you = me(), ui = app.ui, hand = sortHand(g.hand);
  const myTurn = g.stage === "play" && g.turn === you;
  const pickComm = ui.commPick && g.stage === "play";
  const choices = new Set(st.commable(g));
  const legal = new Set(g.legal);
  if (ui.sel && !g.hand.includes(ui.sel)) ui.sel = null;
  const cls = (c) => {
    const k = [];
    if (pickComm) k.push(choices.has(c) ? "commable" : "dim");
    else if (myTurn) k.push(legal.has(c) ? "legal" : "dim");
    else if (g.stage === "pass") k.push(c[0] === "s" ? "dim" : "passable");
    if (ui.sel === c) k.push("sel");
    if (g.distress.mine === c && g.stage === "pass") k.push("sel");
    if (g.comm[you]?.some((x) => x.card === c)) k.push("shown");
    return k.join(" ");
  };
  return `<section class="dock" aria-label="Your station" data-key="dock">
    <div class="dock-top">
      ${seat(S, g, you, true)}
      <div class="actions" data-key="actions">${actionBar(S, g)}<p class="alert" role="alert">${esc(app.error)}</p></div>
    </div>
    <div class="hand ${myTurn ? "my-turn" : ""} ${pickComm ? "picking" : ""}" role="group" aria-label="Your hand, ${hand.length} cards" data-key="hand">
      ${hand.map((c) => card(c, { tag: "button", cls: cls(c), attrs: `data-act="card" data-key="h-${c}" type="button"` })).join("") || '<p class="muted">Your hand is empty.</p>'}
    </div>
  </section>`;
}

function actionBar(S, g) {
  const you = me(), ui = app.ui;
  if (g.stage === "play") {
    const sel = ui.sel, legal = sel && g.legal.includes(sel);
    const commOk = st.canComm(g), note = st.commNote(S, g);
    return `<p class="prompt">${ui.commPick ? `<b>Communicate:</b> pick a glowing card (highest, lowest or only of its colour).` : st.playPrompt(S, g)}</p>
      <div class="btn-row">
        ${g.turn === you && !ui.commPick ? `<button class="btn primary" data-act="play-sel" ${legal ? "" : "disabled"}>${sel ? `Play ${cardName(sel)}` : "Select a card"}</button>` : ""}
        ${g.commMode !== "none" ? `<button class="btn ${ui.commPick ? "primary" : "sonar"}" data-act="comm-toggle" ${commOk || ui.commPick ? "" : "disabled"} aria-pressed="${!!ui.commPick}">${token("green", "btn-tok")} ${ui.commPick ? "Cancel" : "Communicate"}</button>` : ""}
        <button class="btn ghost sm" data-act="giveup" title="Call off this attempt (it counts)">Abort attempt</button>
      </div>
      ${note ? `<p class="hint">${note}</p>` : ""}`;
  }
  if (g.stage === "pass") {
    const sel = ui.sel && ui.sel[0] !== "s" ? ui.sel : null;
    return `<p class="prompt">Choose a colour card to pass to <b>${esc(nameOf(st.neighbour(you, g.distress.dir)))}</b>.</p>
      <div class="btn-row"><button class="btn primary" data-act="pass-card" ${sel ? "" : "disabled"}>${sel ? `Pass ${cardName(sel)}` : "Select a card"}</button></div>`;
  }
  if (g.stage === "assign") return `<p class="prompt">Study your hand while the crew assigns tasks.</p>`;
  if (g.stage === "predict") return `<p class="prompt">Predictions before the dive.</p>`;
  if (g.stage === "prep") return `<p class="prompt">${isHost() ? "Send a distress signal or begin the dive." : "Waiting for the host to begin."}</p>`;
  if (g.stage === "result") return `<p class="prompt">${g.result.outcome === "success" ? "Mission complete." : "Mission failed."}</p>`;
  return "";
}

// ---------- timer
let timerLoop = null, lastSec = null, ticked = false;
export function updateTimer() {
  const g = app.S?.game;
  if (!g?.rt || !$("#timer")) { clearInterval(timerLoop); timerLoop = null; return; }
  if (!timerLoop) timerLoop = setInterval(updateTimer, 250);
  const t = g.timer, total = g.mission.rt.secs;
  const left = t ? (t.running ? Math.max(0, (t.deadline - (Date.now() + app.skew)) / 1000) : Math.max(0, (t.deadline - app.S.serverNow) / 1000)) : total;
  const shown = g.stage === "result" ? Math.min(left, total) : left;
  $("#timerText").textContent = st.fmt(Math.ceil(shown));
  $("#timerFill").style.strokeDashoffset = String(100 - (shown / total) * 100);
  const el = $("#timer");
  el.classList.toggle("urgent", !!t?.running && left <= 10);
  el.classList.toggle("idle", !t?.running);
  const sec = Math.ceil(left);
  if (t?.running && g.stage === "play") {
    if (sec !== lastSec && sec <= 10 && sec > 0) play("tick");
    if (left <= 0 && !ticked) { ticked = true; send({ type: "tick" }); }
    if (left > 0) ticked = false;
  }
  lastSec = sec;
}

// ---------- actions
const handRect = (c) => { const el = document.querySelector(`.hand [data-card="${c}"]`); if (el) app.ui.handRects[c] = el.getBoundingClientRect(); };

async function playCard(c) {
  const g = app.S.game;
  if (!g.legal.includes(c)) return;
  const leading = !g.cur.plays.length;
  if (leading && g.mission.rule === "noOpenPinkSub" && (c[0] === "p" || c[0] === "s")) {
    if (!(await confirmDialog({ title: "This will fail the mission", body: `Mission 12 forbids opening a trick with pink or a submarine. Leading the ${cardName(c)} fails the mission at once.`, ok: "Play it anyway", danger: true }))) return;
  }
  const own = g.tasks.find((t) => t.owner === me() && t.status === "pending" && /^Don't open a trick with/.test(t.text) && t.text.includes(COLOR_WORD[c[0]]));
  if (leading && own && !(await confirmDialog({ title: "This breaks your task", body: `Your task says "${esc(own.text)}". Leading the ${cardName(c)} fails the mission.`, ok: "Play it anyway", danger: true }))) return;
  handRect(c);
  app.ui.sel = null;
  send({ type: "play", card: c });
}

async function communicate(c) {
  const g = app.S.game, hand = g.hand.filter((x) => x[0] === c[0]).map((x) => +x[1]);
  const pos = hand.length === 1 ? "only card" : +c[1] === Math.max(...hand) ? "highest" : "lowest";
  const where = g.commMode === "currents" ? "The token lies red side up, so its position stays hidden." : `The sonar token says it is your ${pos} ${COLOR_WORD[c[0]]}.`;
  if (!(await confirmDialog({ title: "Send sonar?", body: `Show the ${cardName(c)} to the crew. ${where}`, ok: "Communicate" }))) return;
  app.ui.commPick = false;
  send({ type: "comm", card: c });
}

export const tableActions = {
  card: (el, e) => {
    const c = el.dataset.card, g = app.S.game, ui = app.ui;
    if (ui.commPick) { if (st.commable(g).includes(c)) communicate(c); return; }
    if (g.stage === "pass") { if (c[0] !== "s") { ui.sel = c; send({ type: "passCard", card: c }); } return; }
    if (g.stage === "play" && g.turn === me()) {
      if (ui.sel === c || e.detail >= 2) return playCard(c);
      ui.sel = c; play("click"); rerender();
      return;
    }
    ui.sel = ui.sel === c ? null : c; rerender();
  },
  "play-sel": () => app.ui.sel && playCard(app.ui.sel),
  "pass-card": () => app.ui.sel && send({ type: "passCard", card: app.ui.sel }),
  "comm-toggle": () => { app.ui.commPick = !app.ui.commPick; app.ui.sel = null; rerender(); },
  giveup: async () => { if (await confirmDialog({ title: "Abort this attempt?", body: "The attempt counts as failed and is added to the logbook.", ok: "Abort attempt", danger: true })) send({ type: "giveup" }); },
  tray: () => { app.ui.trayOpen = !app.ui.trayOpen; rerender(); },
  rt: (el) => { app.ui.realtime = el.dataset.on === "1"; rerender(); },
  begin: () => send({ type: "begin", realtime: app.ui.realtime ?? app.S.opts.realtime !== false }),
  jump: () => { const v = app.ui.jump; if (v) { app.ui.jump = ""; send({ type: "jump", mission: v === "random" ? "random" : Number(v) }); } },
  "jump-random": () => send({ type: "jump", mission: "random" }),
  pick: (el) => send({ type: "pick", task: Number(el.dataset.task) }),
  "pass-task": () => send({ type: "pass" }),
  claim: (el) => send({ type: "claim", task: Number(el.dataset.task), to: Number(el.dataset.to) }),
  unclaim: (el) => send({ type: "unclaim", task: Number(el.dataset.task) }),
  ready: () => send({ type: "ready" }),
  "assign-all": (el) => send({ type: "assignAll", to: Number(el.dataset.to) }),
  volunteer: (el) => send({ type: "volunteer", yes: el.dataset.yes === "1" }),
  replace: async (el) => {
    const t = app.S.game.tasks[Number(el.dataset.task)];
    if (await confirmDialog({ title: "Replace this task?", body: `Use this only when the dealt hands make "${esc(t.text)}" impossible, for example a diver holds every card the task needs. It is swapped for another task of the same difficulty.`, ok: "Replace task" })) send({ type: "replaceTask", task: t.i });
  },
  predict: (el) => send({ type: "predict", task: Number(el.dataset.task), x: Number(el.dataset.x) }),
  distress: async (el) => {
    const dir = el.dataset.dir;
    if (await confirmDialog({ title: "Send the distress signal?", body: `Every diver passes one colour card ${dir === "next" ? "to the diver on their left" : "to the diver on their right"}. If you clear this mission, it logs one extra attempt.`, ok: "Send signal" })) send({ type: "distress", dir });
  },
  go: () => send({ type: "go" }),
  retry: (el) => send({ type: "retry", newTasks: el.dataset.new === "1" }),
  next: () => send({ type: "next" }),
  skip: async () => { if (await confirmDialog({ title: "Skip this mission?", body: "It is marked done and logs 10 attempts in the logbook.", ok: "Skip mission", danger: true })) send({ type: "skip" }); },
  "to-lobby": () => send({ type: "toLobby" }),
  "toggle-history": () => { app.ui.showHistory = !app.ui.showHistory; },
};

export function bindTable() {
  $("#table").addEventListener("change", (e) => {
    if (e.target.dataset.act === "jump-sel") { app.ui.jump = e.target.value; rerender(); }
  });
}
