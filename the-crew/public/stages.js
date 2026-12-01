import { esc } from "./util.js";
import { card, miniCard, porthole, lifeRing, commIcon, groupIcon, icon, stopwatch, octopus, handIcon, buoy, token, helm, cardName } from "./art.js";
import { COMM, ASSIGN, RULE, FALLBACK, TITLES, titleOf, REALTIME } from "./data.js";
import { app, me, isHost, nameOf, youOr } from "./shell.js";

const CLOCKWISE = new Set(["clockwise", "captainSkipped", "captainHardest"]);
const COLOR_RE = /\b(pink|blue|green|yellow) (\d)\b|\bthe (\d) submarine\b/g;
const LETTER = { pink: "p", blue: "b", green: "g", yellow: "y" };
export const richText = (text) => esc(text).replace(COLOR_RE, (m, col, v, sv) => (col ? `${m}${miniCard(LETTER[col] + v, "inline")}` : `${m}${miniCard("s" + sv, "inline")}`));

export const neighbour = (i, dir) => { const n = app.S.players.length; return (i + (dir === "next" ? 1 : n - 1)) % n; };

// Who the table is waiting on right now, per stage. Drives the seat glow and the prompts.
export function actors(S, g) {
  const A = g.assign;
  switch (g.stage) {
    case "briefing": case "prep": case "result": return [S.host];
    case "play": return [g.turn];
    case "pass": return g.distress.picked.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0);
    case "predict": return g.tasks.filter((t) => t.kind === "predict" && t.x == null).map((t) => t.owner);
    case "assign":
      if (CLOCKWISE.has(A.mode)) return [A.chooser];
      if (A.mode === "volunteer") return [A.asking];
      if (A.mode === "captainOrPass") return [g.captain];
      if (A.mode === "allToOne") return [S.host];
      return (A.allowed ?? S.players.map((_, i) => i)).filter((p) => !A.ready[p]);
  }
  return [];
}

// ---------- briefing
export function briefing(S, g) {
  const m = g.mission, host = isHost(), rtOn = app.ui.realtime ?? S.opts.realtime !== false;
  const commMode = m.comm;
  return `<article class="mission-card" aria-labelledby="mTitle">
    <div class="mc-top">${porthole(m.n, "mc-ph")}
      <div><p class="eyebrow">Mission ${m.n}${m.n > 32 ? " · endless" : ""}</p><h2 id="mTitle" class="display">${esc(m.title)}</h2></div>
      ${lifeRing(m.diff, "mc-ring")}</div>
    <p class="mc-blurb">${esc(m.blurb)}</p>
    <div class="mc-facts">
      <div class="fact">${m.assign === "free" ? octopus("fact-ic") : m.assign === "volunteer" ? handIcon("fact-ic") : groupIcon("cards", "fact-ic")}
        <div><b>Tasks</b><small>${m.assign === "none" ? ASSIGN.none : `${m.diff != null ? `Difficulty ${m.diff}. ` : ""}${ASSIGN[m.assign]}`}</small></div></div>
      <div class="fact">${commIcon(commMode, "fact-ic")}<div><b>${COMM[commMode].label}</b><small>${COMM[commMode].desc}</small></div></div>
      ${m.rule ? `<div class="fact rule">${icon("flag", "fact-ic")}<div><b>Special rule</b><small>${RULE[m.rule]}</small></div></div>` : ""}
      ${m.rt ? `<div class="fact rt">${stopwatch("fact-ic")}<div><b>Real time: ${fmt(m.rt.secs)}</b><small>The clock starts once the dive begins. Without it: ${m.rt.fallback ? FALLBACK[m.rt.fallback] : `difficulty ${m.rt.fallbackDiff} instead`}.</small></div></div>` : ""}
    </div>
    <p class="mc-record">${g.record.attempts ? `This mission has been attempted ${g.record.attempts} time${g.record.attempts > 1 ? "s" : ""}.` : "First dive on this mission."} ${g.record.done ? "Already cleared." : ""}</p>
    ${host ? `<div class="mc-host">
      ${m.rt ? `<div class="seg small rt-seg" role="group" aria-label="Clock">
        <button data-act="rt" data-on="1" aria-pressed="${rtOn}" class="${rtOn ? "on" : ""}">${stopwatch("tiny")} Real time</button>
        <button data-act="rt" data-on="0" aria-pressed="${!rtOn}" class="${rtOn ? "" : "on"}">Relaxed</button></div>
        <p class="hint">${rtOn ? `You have ${fmt(m.rt.secs)} for all tricks.` : `Relaxed: ${m.rt.fallback ? FALLBACK[m.rt.fallback] : `difficulty ${m.rt.fallbackDiff}`}.`}</p>` : ""}
      <button class="btn primary big" data-act="begin">${icon("anchor")} Begin attempt</button>
      <div class="jump"><label class="sr-only" for="jumpSel">Jump to mission</label>
        <select id="jumpSel" data-act="jump-sel"><option value="">Jump to another mission...</option><option value="random" ${app.ui.jump === "random" ? "selected" : ""}>Random uncleared</option>
          ${TITLES.map((t, i) => `<option value="${i + 1}" ${app.ui.jump === String(i + 1) ? "selected" : ""}>${i + 1}. ${esc(t)}</option>`).join("")}</select>
        <button class="btn ghost" data-act="jump" ${app.ui.jump ? "" : "disabled"}>Go</button></div>
    </div>` : `<p class="waiting">${esc(nameOf(S.host))} (host) will begin the attempt.</p>`}
  </article>`;
}
export const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, "0")}`;

// ---------- tasks
export function taskTile(t, S, g, controls = "") {
  const mine = t.owner === me() && t.owner != null;
  const x = t.kind !== "predict" ? "" : `<span class="xval">${t.x == null ? "X not set" : t.x === "?" ? `X ${icon("eye", "tiny")} secret` : `X = ${t.x}`}</span>`;
  const owner = t.owner == null ? `<span class="owner none">unassigned</span>` : `<span class="owner ${mine ? "you" : ""}">${t.owner === g.captain ? helm("tiny") : ""}${youOr(t.owner, true)}</span>`;
  return `<li class="task ${t.status} ${mine ? "mine" : ""}" data-key="t-${t.i}-${t.id}" data-task="${t.id}" aria-label="Task: ${esc(t.text)}. ${t.status}">
    <span class="task-ic g-${t.group}">${groupIcon(t.group)}</span>
    <span class="task-body"><span class="task-text">${richText(t.text)}</span>
      <span class="task-meta">${owner}${x}${t.captainBan ? `<span class="ban" title="The captain may not take this task">not captain</span>` : ""}</span>${controls}</span>
    <span class="task-d" title="Difficulty ${t.d}">${t.d}</span>
    ${t.status !== "pending" ? `<span class="stamp ${t.status}">${t.status === "done" ? "done" : "failed"}</span>` : ""}
  </li>`;
}

export function assignBoard(S, g) {
  const A = g.assign, you = me(), host = isHost(), n = S.players.length;
  const open = g.tasks.filter((t) => t.owner == null);
  const top = open.length ? Math.max(...open.map((t) => t.d)) : 0;
  let head = "", ctrls = () => "";
  const mode = A.mode;
  if (CLOCKWISE.has(mode)) {
    const mineTurn = A.chooser === you;
    head = `${mineTurn ? "<b>Your turn.</b> Take a task." : `<b>${esc(nameOf(A.chooser))}</b> is choosing a task.`}
      ${A.hardestFirst ? ` The captain must start with the hardest task (difficulty ${top}).` : ""}
      ${mode === "captainSkipped" ? ` The captain (${youOr(g.captain)}) takes no tasks.` : ""}
      ${A.canPass ? " Passing is allowed this round." : ""}`;
    ctrls = (t) => {
      if (!mineTurn || t.owner != null) return "";
      const ban = t.captainBan && you === g.captain, notTop = A.hardestFirst && t.d !== top;
      return `<span class="task-ctrls"><button class="btn sm primary" data-act="pick" data-task="${t.i}" ${ban || notTop ? "disabled" : ""}>${icon("check", "tiny")} Take</button></span>`;
    };
  } else if (mode === "free" || mode === "split") {
    const allowed = A.allowed ?? S.players.map((_, i) => i);
    const readyN = allowed.filter((p) => A.ready[p]).length;
    head = `${mode === "split" ? `Volunteers ${allowed.map((p) => `<b>${youOr(p)}</b>`).join(" and ")} split the tasks, at least one each.` : `${octopus("inline-ic")} Free choice. Talk it over (no card details), anyone assigns.`}
      Then every ${mode === "split" ? "volunteer" : "diver"} presses Ready (${readyN}/${allowed.length}).`;
    ctrls = (t) => `<span class="task-ctrls claim">${allowed.map((p) => {
      const on = t.owner === p, ban = t.captainBan && p === g.captain;
      return `<button class="chip-btn ${on ? "on" : ""}" data-act="${on ? "unclaim" : "claim"}" data-task="${t.i}" data-to="${p}" aria-pressed="${on}" ${ban ? "disabled title='Not the captain'" : ""}>${youOr(p, true)}</button>`;
    }).join("")}</span>`;
  } else if (mode === "allToOne") {
    head = `One diver carries <b>every</b> task. Decide together without revealing cards. ${host ? "Record the crew's choice:" : `${esc(nameOf(S.host))} (host) records the choice.`}`;
  } else if (mode === "captainOrPass") {
    head = you === g.captain ? "<b>You are the captain.</b> Keep every task, or hand them all to one diver. If you hand them on, all communication must happen before the first trick."
      : `The captain <b>${esc(nameOf(g.captain))}</b> keeps every task or hands them all to one diver.`;
  } else if (mode === "volunteer") {
    const need = g.mission.volunteers ?? 1;
    head = A.asking === you ? `<b>Will you volunteer?</b> ${need === 2 ? "Two volunteers will split the tasks." : "The volunteer takes every task."}`
      : `Asking clockwise for ${need === 2 ? "two volunteers" : "a volunteer"}. <b>${esc(nameOf(A.asking))}</b> is answering.`;
  }
  const footer = assignFooter(S, g, A, mode, you, host, n);
  return `<section class="board assign-board" aria-labelledby="assignHead">
    <header class="board-head"><h2 class="section-title" id="assignHead">${mode === "volunteer" ? handIcon("inline-ic") : groupIcon("cards", "inline-ic")} Assign tasks</h2>
      <p class="prompt">${head}</p></header>
    <ul class="task-list big">${g.tasks.map((t) => taskTile(t, S, g, ctrls(t) + replaceCtrl(t, g))).join("")}</ul>
    ${footer}
  </section>`;
}

const replaceCtrl = (t, g) => (t.owner == null && g.mission.assign !== "fixed"
  ? `<button class="link-btn" data-act="replace" data-task="${t.i}" title="Use when this task cannot be completed with the dealt hands">Impossible? replace</button>` : "");

function assignFooter(S, g, A, mode, you, host, n) {
  const diverBtns = (act, filter = () => true) => S.players.map((p, i) => filter(i)
    ? `<button class="btn ${i === you ? "primary" : ""}" data-act="${act}" data-to="${i}">${i === g.captain ? helm("tiny") : ""}${youOr(i, true)}</button>` : "").join("");
  if (CLOCKWISE.has(mode) && A.chooser === you && A.canPass) return `<div class="board-foot"><button class="btn ghost" data-act="pass-task">Pass this round</button></div>`;
  if (mode === "allToOne" && host) return `<div class="board-foot diver-row">${diverBtns("assign-all")}</div>`;
  if (mode === "captainOrPass" && you === g.captain) {
    const ban = g.tasks.some((t) => t.captainBan);
    return `<div class="board-foot diver-row">${ban ? "" : `<button class="btn primary" data-act="assign-all" data-to="${you}">${helm("tiny")} Keep every task</button>`}
      <span class="muted">Hand them to:</span>${diverBtns("assign-all", (i) => i !== you)}</div>`;
  }
  if (mode === "volunteer") {
    const rows = A.asked.map((p) => `<span class="chip ${A.yes.includes(p) ? "yes" : "no"}">${youOr(p, true)}: ${A.yes.includes(p) ? "yes" : "no"}</span>`).join("");
    return `<div class="board-foot">${rows ? `<div class="answers">${rows}</div>` : ""}
      ${A.asking === you ? `<div class="diver-row"><button class="btn primary" data-act="volunteer" data-yes="1">${handIcon("tiny")} Yes, I volunteer</button><button class="btn ghost" data-act="volunteer" data-yes="0">No</button></div>` : ""}</div>`;
  }
  if (mode === "free" || mode === "split") {
    const allowed = A.allowed ?? S.players.map((_, i) => i);
    const allSet = g.tasks.every((t) => t.owner != null);
    const chips = allowed.map((p) => `<span class="chip ${A.ready[p] ? "yes" : ""}">${A.ready[p] ? icon("check", "tiny") : ""}${youOr(p, true)}</span>`).join("");
    return `<div class="board-foot"><div class="answers">${chips}</div>
      ${allowed.includes(you) ? `<button class="btn ${A.ready[you] ? "ghost" : "primary"}" data-act="ready" ${allSet ? "" : "disabled"}>${A.ready[you] ? "Not ready" : "Ready"}</button>${allSet ? "" : '<span class="muted">Assign every task first.</span>'}` : ""}</div>`;
  }
  return "";
}

// ---------- predict
export function predictBoard(S, g) {
  const you = me();
  const mine = g.tasks.filter((t) => t.kind === "predict" && t.owner === you);
  const waiting = g.tasks.filter((t) => t.kind === "predict" && t.x == null && t.owner !== you);
  return `<section class="board">
    <header class="board-head"><h2 class="section-title">${groupIcon("predict", "inline-ic")} Predictions</h2>
      <p class="prompt">Before the dive, the task holder says how many tricks they will win.</p></header>
    ${mine.map((t) => `<div class="predict-row"><p>${richText(t.text)} ${t.hidden ? `<span class="tag">${icon("eye", "tiny")} secret, only you see X</span>` : '<span class="tag">open, everyone sees X</span>'}</p>
      <div class="xpick" role="group" aria-label="Choose X">${Array.from({ length: g.T + 1 }, (_, x) => `<button class="xbtn ${t.x === x ? "on" : ""}" data-act="predict" data-task="${t.i}" data-x="${x}" aria-pressed="${t.x === x}">${x}</button>`).join("")}</div></div>`).join("")}
    ${waiting.length ? `<p class="waiting">Waiting for ${waiting.map((t) => `<b>${esc(nameOf(t.owner))}</b>`).join(", ")} to predict.</p>` : ""}
  </section>`;
}

// ---------- prep and distress
export function prepBoard(S, g) {
  const host = isHost(), d = g.distress, you = me();
  const chain = (dir) => S.players.map((p, i) => `${esc(p.name)} → ${esc(nameOf(neighbour(i, dir)))}`).join(", ");
  return `<section class="board prep">
    <header class="board-head"><h2 class="section-title">${icon("anchor", "inline-ic")} Ready to dive</h2>
      <p class="prompt">${g.rt ? `${stopwatch("inline-ic")} The clock (${fmt(g.mission.rt.secs)}) starts when the host begins. ` : ""}${g.passedOn ? "Tasks were handed on: all communication must happen before the first trick. " : ""}Look over your hand and the tasks.</p></header>
    <div class="distress-box ${d.used ? "used" : ""}">${buoy("distress-ic")}
      <div><b>Distress signal</b><small>Optional, once per attempt. Every diver passes one colour card to the same neighbour. If the mission succeeds it adds <b>+1</b> to its logged attempts${d.active ? " (already counted for this mission)" : ""}.</small>
        ${d.used ? `<p class="tag live">Signal sent${d.dir ? `: cards went ${d.dir === "next" ? "clockwise" : "counter-clockwise"}` : ""}</p>` : host ? `<div class="diver-row">
          <button class="btn" data-act="distress" data-dir="next" title="${chain("next")}">${buoy("tiny")} Pass to the left: you → ${esc(nameOf(neighbour(you, "next")))}</button>
          <button class="btn" data-act="distress" data-dir="prev" title="${chain("prev")}">${buoy("tiny")} Pass to the right: you → ${esc(nameOf(neighbour(you, "prev")))}</button></div>
          <p class="hint">Left: ${chain("next")}.<br>Right: ${chain("prev")}.</p>` : `<p class="hint">The host decides whether to send it.</p>`}</div></div>
    <div class="board-foot">${host ? `<button class="btn primary big" data-act="go">${icon("anchor")} Begin the dive${g.rt ? " and start the clock" : ""}</button>` : `<p class="waiting">${esc(nameOf(S.host))} (host) starts the dive.</p>`}</div>
  </section>`;
}

export function passBoard(S, g) {
  const d = g.distress, you = me(), to = neighbour(you, d.dir);
  return `<section class="board pass">
    <header class="board-head"><h2 class="section-title">${buoy("inline-ic")} Distress signal</h2>
      <p class="prompt">${d.mine ? `You are passing ${miniCard(d.mine, "inline")} to <b>${esc(nameOf(to))}</b>. Pick another card to change it.` : `Pick a colour card from your hand to pass to <b>${esc(nameOf(to))}</b>. Submarines stay with you.`}</p></header>
    <div class="answers">${S.players.map((p, i) => `<span class="chip ${d.picked[i] ? "yes" : ""}">${d.picked[i] ? icon("check", "tiny") : ""}${youOr(i, true)}</span>`).join("")}</div>
  </section>`;
}

// ---------- play
export function trickArea(S, g) {
  const hold = app.ui.hold;
  const plays = g.cur.plays.length || !hold ? g.cur.plays : hold.plays;
  const winner = !g.cur.plays.length && hold ? hold.winner : null;
  const slots = Math.max(plays.length, 0);
  const lead = g.cur.plays.length ? null : g.turn;
  return `<div class="trick-area ${winner != null ? "held" : ""}" aria-label="Current trick" data-key="trick">
    ${slots ? plays.map((x, k) => `<div class="tslot ${k === 0 ? "lead" : ""} ${x.p === winner ? "win" : ""}" data-key="tp-${x.card}">
        ${card(x.card, { cls: "in-trick" })}<span class="tname">${youOr(x.p, true)}${k === 0 ? " · lead" : ""}</span></div>`).join("")
      : `<p class="trick-empty">${g.stage === "play" ? `${lead === me() ? "You lead" : `${esc(nameOf(lead))} leads`} trick ${Math.min(g.trickNo + 1, g.T)} of ${g.T}` : ""}</p>`}
  </div>`;
}

export function playPrompt(S, g) {
  const you = me(), myTurn = g.turn === you, lead = g.cur.plays[0]?.card;
  if (g.rt && !g.timer?.running) return "The clock is not running.";
  if (!myTurn) return `Waiting for <b>${esc(nameOf(g.turn))}</b>${lead ? "" : " to lead"}.`;
  if (!lead) return `<b>Your lead.</b> Pick any card.${g.mission.rule === "noOpenPinkSub" ? " Never open with pink or a submarine." : ""}`;
  const follow = g.legal.every((c) => c[0] === lead[0]);
  return `<b>Your turn.</b> ${follow ? `Follow ${lead[0] === "s" ? "submarines" : `${cardName(lead).split(" ")[0]}`}.` : "You cannot follow: play anything."}`;
}

export function commNote(S, g) {
  const you = me(), mode = g.commMode;
  if (mode === "none") return "Radio silence: no communication this attempt.";
  if (g.mission.rule === "leader" && g.trickNo < 1) return "No communication until just before trick 2.";
  if (g.passedOn && g.trickNo > 0) return "Tasks were handed on: communication closed after the first trick.";
  if (mode !== "rapture" && g.comm[you]?.length) return "You have used your sonar this attempt.";
  if (mode === "rapture" && !g.tokens) return "The shared token pool is empty.";
  if (!g.commOpen) return "Communicate before a trick, never during one.";
  return mode === "rapture" ? `${g.tokens} shared token${g.tokens === 1 ? "" : "s"} left.` : mode === "currents" ? "Strong currents: the token shows no position." : "";
}
export const canComm = (g) => {
  const you = me();
  if (!g.commOpen) return false;
  if (g.commMode === "rapture") return g.tokens > 0 && commable(g).length > 0;
  return !g.comm[you]?.length && commable(g).length > 0;
};
export const commable = (g) => g.commChoices.filter((c) => !g.comm[me()]?.some((x) => x.card === c));

export function commChips(g, i) {
  return (g.comm[i] ?? []).map((x) => {
    const pos = x.pos === "top" ? "top" : x.pos === "bottom" ? "bottom" : "mid";
    const say = x.pos == null ? "position hidden" : x.pos === "only" ? "only card of its colour" : x.pos === "top" ? "highest of its colour" : "lowest of its colour";
    return `<span class="comm ${x.spent ? "spent" : ""}" data-key="c-${x.card}" data-comm="${i}-${x.card}" title="${cardName(x.card)}: ${say}${x.spent ? " (played)" : ""}" aria-label="Sonar: ${cardName(x.card)}, ${say}${x.spent ? ", played" : ""}">
      ${miniCard(x.card)}<span class="tok ${pos}">${token(x.pos == null ? "red" : "green")}</span></span>`;
  }).join("");
}

// ---------- result
export function resultCard(S, g) {
  const host = isHost(), ok = g.result.outcome === "success", r = g.record, P = S.progress;
  const hasTasks = g.tasks.length > 0;
  const history = g.history ?? [];
  return `<article class="result-card ${ok ? "win" : "lose"}" aria-labelledby="resTitle">
    <div class="res-head">${ok ? icon("trophy", "res-ic") : icon("cross", "res-ic")}
      <div><p class="eyebrow">Mission ${g.n} · ${esc(titleOf(g.n))}</p><h2 id="resTitle" class="display">${ok ? "Mission complete" : "Mission failed"}</h2>
      <p class="reason">${esc(g.result.reason)}</p></div></div>
    <div class="res-stats">
      <span><b>${ok ? r.attempts : g.attempt}</b><small>${ok ? "attempts to clear" : "this attempt"}</small></span>
      ${ok ? `<span><b>${r.logged}</b><small>logged${r.distress ? ` (${r.attempts} + 1 distress)` : ""}</small></span>` : `<span><b>${r.attempts}</b><small>mission attempts</small></span>`}
      <span class="total"><b>${P.totalAttempts}</b><small>total attempts</small></span>
      <span><b>${P.completed}</b><small>missions cleared</small></span>
    </div>
    ${g.tasks.length ? `<ul class="task-list res-tasks">${g.tasks.map((t) => taskTile(t, S, g)).join("")}</ul>` : ""}
    <details class="history" ${app.ui.showHistory ? "open" : ""} data-key="history"><summary data-act="toggle-history">${icon("log", "tiny")} Trick history (${history.length} trick${history.length === 1 ? "" : "s"})</summary>
      <ol class="hist">${history.map((tr, k) => `<li><span class="hn">${k + 1}</span>${tr.plays.map((x) => `<span class="hp ${x.p === tr.winner ? "win" : ""}">${miniCard(x.card)}<small>${youOr(x.p, true)}</small></span>`).join("")}<span class="hw">won by ${youOr(tr.winner)}</span></li>`).join("") || "<li>No tricks were played.</li>"}</ol></details>
    ${host ? `<div class="res-actions">${ok
      ? `<button class="btn primary big" data-act="next">${icon("skip")} Next mission</button>
         <button class="btn" data-act="jump-random">${icon("dice")} Random mission</button>`
      : `<button class="btn primary big" data-act="retry" data-new="0">${icon("redo")} Retry${hasTasks ? " same tasks" : ""}</button>
         ${hasTasks ? `<button class="btn" data-act="retry" data-new="1">${icon("redo")} Retry with new tasks</button>` : ""}
         <button class="btn ghost" data-act="skip">${icon("skip")} Skip mission (logs 10)</button>`}
      <span class="jump"><label class="sr-only" for="resJump">Pick a mission</label><select id="resJump" data-act="jump-sel"><option value="">Pick a mission...</option>
        ${TITLES.map((t, i) => `<option value="${i + 1}" ${app.ui.jump === String(i + 1) ? "selected" : ""}>${i + 1}. ${esc(t)}</option>`).join("")}</select>
        <button class="btn ghost" data-act="jump" ${app.ui.jump && app.ui.jump !== "random" ? "" : "disabled"}>Go</button></span>
      <button class="btn ghost" data-act="to-lobby">Back to lobby</button></div>`
    : `<p class="waiting">${esc(nameOf(S.host))} (host) chooses what happens next.</p>`}
  </article>`;
}
export { CLOCKWISE, REALTIME };
