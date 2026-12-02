// The in-game HUD of catan/prototypes/c.html, rendered from the server's game view.
import { T, $, esc, ic, mi, cap, inkOn, RES, COMM, isComm, items, COL, TCOL, P, color, nm, cnt, handDisp, bagIcons, bagSize, toast, TRACK_NAMES, CARD_TEXT, cardName, title } from "./common.js";
import { Pips, EVENT_FACE } from "./dice.js";
import { startMode, playCard, mode as uiMode } from "./act.js";

const ui = () => T.ui;
export const waitingMe = () => !!T.G && T.G.waiting.includes(T.me);
export const canAct = () => waitingMe() && !T.rolling && T.G.winner == null;
export const canMain = () => canAct() && T.G.phase === "main" && T.G.current === T.me;
export const mySpecial = () => canAct() && T.G.phase === "special" && T.G.special?.player === T.me;
export const canBuildNow = () => canMain() || (mySpecial() && !!ui().spBuild);
const opts = () => T.G.opts;
const rules = () => T.B?.rules ?? { cost: {} };

/* ---------- build bar ---------- */
export const BUILD = {
  road: { icon: "road", label: "Road", cost: "road" }, ship: { icon: "ship", label: "Ship", cost: "ship" },
  settlement: { icon: "settlement", label: "Settlement", cost: "settlement" }, city: { icon: "city", label: "City", cost: "city" },
  wall: { icon: "wall", label: "Wall", cost: "wall" }, knight: { icon: "knight", label: "Knight", cost: "knight" },
  activate: { icon: "activate", label: "Activate", cost: "activate" }, promote: { icon: "promote", label: "Promote", cost: "promote" },
  moveShip: { icon: "sail", label: "Sail", note: "a ship" }, moveKnight: { icon: "march", label: "March", note: "a knight" },
  chase: { icon: "chase", label: "Chase", note: "robber" },
};
const freeFor = (k) => { const f = T.G.turn?.free ?? {}; return k === "road" || k === "ship" ? (f[k] || 0) + (f.any || 0) : k === "promote" && T.G.phase === "main" ? T.G.turn?.freePromote || 0 : 0; };
export function buildOk(k) {
  const G = T.G, L = G.legal;
  if (k === "moveShip") return canMain() && Object.keys(L.moveShip || {}).length > 0;
  if (k === "moveKnight") return canMain() && Object.values(L.moveKnight || {}).some((m) => m.move.length + m.displace.length);
  if (k === "chase") return canMain() && (L.chase || []).length > 0;
  return canBuildNow() && (L[k] || []).length > 0 && (G.afford[k] || freeFor(k) > 0);
}
const costHtml = (bag) => Object.entries(bag || {}).flatMap(([r, n]) => Array(n).fill(mi(r))).join("");
function renderBuild() {
  const o = opts(), mt = canBuildNow();
  const keys = ["road", ...(o.seafarers ? ["ship"] : []), "settlement", "city", ...(o.ck ? ["wall", "knight", "activate", "promote"] : [])];
  const moves = [...(o.seafarers ? ["moveShip"] : []), ...(o.ck ? ["moveKnight", "chase"] : [])];
  const cur = uiMode();
  const btn = (k) => {
    const m = BUILD[k], free = freeFor(k);
    const sub = m.note ? `<em>${m.note}</em>` : free ? `<span class="free">${free} free</span>` : costHtml(rules().cost[m.cost]);
    return `<button class="bb ${m.note ? "mv" : ""} ${cur && cur.type === k ? "on" : ""}" data-build="${k}" ${buildOk(k) ? "" : "disabled"} title="${m.label}"><span class="l">${ic(m.icon)}${m.label}</span><span class="cost">${sub}</span></button>`;
  };
  let html = keys.map(btn).join("");
  if (moves.length) html += `<span class="sep"></span>` + moves.map(btn).join("");
  if (o.ck) html += `<span class="sep"></span><button class="bb" data-build="improve" ${mt ? "" : "disabled"} title="City improvement"><span class="l">${ic("improve")}Improve</span><span class="cost">${mi("paper")}${mi("cloth")}${mi("coin")}<em>1–5</em></span></button>`;
  else html += `<span class="sep"></span><button class="bb" data-build="dev" ${mt && T.G.afford.dev && T.G.devDeck > 0 ? "" : "disabled"} title="Development card"><span class="l">${ic("dev")}Dev card</span><span class="cost">${costHtml(rules().cost.dev)}</span></button>`;
  setHTML($("#build"), html);
  $("#build").classList.toggle("crowd", keys.length + moves.length > 9);
  $("#build").classList.toggle("sp-ready", mySpecial() && !!ui().spBuild);
}
$("#build").addEventListener("click", (e) => {
  const b = e.target.closest("[data-build]"); if (!b || b.disabled) return; const k = b.dataset.build;
  if (k === "improve") { const el = $("#impr"); el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse"); toast("Pick a track under City improvements. Each level costs its number in commodities.", "improve"); return; }
  if (k === "dev") { T.send({ type: "buyDev" }); return; }
  startMode(k);
});

/** Replaces innerHTML only when it changed, so running CSS animations are not restarted. */
export function setHTML(el, html) { if (el._html !== html) { el._html = html; el.innerHTML = html; } }

/* ---------- turn line ---------- */
function phaseText() {
  const G = T.G, cur = G.current, p = P(cur), pr = G.prompt, me = T.me;
  const names = (seats) => seats.map((s) => (s === me ? "you" : esc(P(s).name))).join(", ");
  if (G.winner != null) return ["Game over", `${nm(G.winner)} reached ${G.target} victory points`];
  if (T.rolling) return [`${cur === me ? "You throw" : esc(p.name) + " throws"} the dice`, "Watch them skip across the sea"];
  const others = G.waiting.filter((s) => s !== me);
  if (G.steal) return G.steal.thief === me ? ["Steal a card", `Pick one of ${esc(P(G.steal.victim).name)}'s face-down cards`] : G.steal.victim === me ? [`${esc(P(G.steal.thief).name)} is stealing from you`, "Shuffle your hand while they choose"] : [`${esc(P(G.steal.thief).name)} is stealing`, `${esc(P(G.steal.victim).name)} may shuffle their hand`];
  if (pr) {
    const mine = waitingMe(), PROMPT = {
      discard: ["Discard half your hand", "Over the hand limit on a 7"], robber: [pr.bishop ? "Bishop: move the robber" : pr.pieces?.includes("pirate") && pr.pieces.length > 1 ? "Move the robber or the pirate" : pr.pieces?.[0] === "pirate" ? "Move the pirate" : "Move the robber", "Click a glowing hex on the board"],
      pick: ["Choose your resources", pr.why?.[me] === "aqueduct" ? "The aqueduct pays when you produce nothing" : "Gold field: any resource you like"],
      pillage: ["The barbarians pillage", "Choose the city you lose"], defender: ["Tied defenders", "Choose a progress deck to draw from"],
      progressDiscard: ["Too many progress cards", "Discard down to four"], displaced: ["Your knight was displaced", "Choose where it retreats"],
      deserterRemove: ["Deserter", "Choose one of your knights to remove"], deserterPlace: ["Deserter", "Place the deserting knight, or skip"],
      spy: ["Spy", "Take one of their progress cards"], masterMerchant: ["Master Merchant", "Take two of their cards"], give: ["Wedding", "Give two cards as a gift"],
      harbor: ["Commercial Harbor", "Offer each opponent a resource"], harborReply: ["Commercial Harbor", "Give a commodity back"], stealAim: ["Choose a victim", "Pick whose hand to steal from"],
    }[pr.type] || [title(pr.type), "Answer the prompt"];
    if (mine) return PROMPT;
    return [`Waiting for ${names(G.waiting)}`, PROMPT[0]];
  }
  if (G.turnPhase === "setup") {
    const sp = G.setup, what = sp.step === "settlement" ? (opts().ck && sp.round === 2 ? "city" : "settlement") : opts().seafarers ? "road or ship" : "road";
    return cur === me ? [`Place your ${sp.round === 2 ? "second" : "first"} ${what}`, "Click a glowing spot on the board"] : [`${esc(p.name)} is placing a ${what}`, `Setup round ${sp.round}`];
  }
  if (G.turnPhase === "special") return ["Special building phase", G.special?.player === me ? "Build or pass. No trading, no cards." : `${esc(P(G.special.player).name)} may build before the next roll`];
  if (cur !== me) return [`${esc(p.name)} is taking a turn`, G.phase === "roll" ? "About to roll" : others.length ? "Building and trading" : "Rolls, production and builds play out"];
  const m = uiMode();
  if (m && m.label) return [m.title || "Choose a spot", m.label];
  if (G.phase === "roll") return ["Your turn", opts().ck ? "Roll the dice (or play an Alchemist first)" : "Roll the dice to collect resources"];
  return ["Your turn", "Build, trade, play a card, or end your turn"];
}
function renderTurn() {
  const [a, b] = phaseText(), G = T.G, m = uiMode();
  const seat = G.turnPhase === "special" ? G.special?.player ?? G.current : G.current;
  $("#turn").style.setProperty("--pc", color(seat));
  const skip = G.phase === "deserterPlace" && waitingMe() ? '<button class="btn esc" data-act="skip">Skip</button>' : "";
  const cancel = m && !m.forced ? '<button class="btn esc" data-act="cancel">Cancel</button>' : "";
  setHTML($("#turn"), `<span class="dot"></span><div style="min-width:0"><div class="t1">${a}</div><div class="t2">${b}</div></div>${skip || cancel}`);
}

/* ---------- players ---------- */
function renderPlayers() {
  const G = T.G, ck = opts().ck, me = T.me, n = ui().nudgeShow;
  setHTML($("#players"), G.players.map((p) => {
    const i = p.seat, active = (G.turnPhase === "special" ? G.special?.player : G.current) === i && G.winner == null, hs = handDisp(i), lim = p.handLimit, mine = i === me;
    const online = T.S.online.includes(i);
    const acting = G.waiting.includes(i) && !active;
    const status = G.winner === i ? "Winner" : G.winner != null ? (mine ? "You" : "Game over") : !online ? "Offline" : active ? (G.turnPhase === "special" ? "Special build" : T.rolling || G.phase === "roll" ? "Rolling…" : G.prompt && G.waiting.includes(i) ? "Deciding…" : mine ? "Your turn" : "Building…") : acting ? "Deciding…" : mine ? "You" : "Waiting";
    const stats = [
      `<span class="st ${hs > lim ? "warn" : ""}" title="Cards in hand / hand limit">${ic("cards")}<b class="handct num" id="hc-${i}">${hs}</b><span class="lim">/${lim}</span></span>`,
      ck ? `<span class="st pcount" title="Progress cards">${ic("science")}${p.progressCount}</span>` : `<span class="st pcount" title="Development cards">${ic("dev")}${p.devCount}</span>`,
      ck ? `<span class="st" title="Active knight strength">${ic("knight")}${p.knightStrength}</span>` : `<span class="st" title="Knights played">${ic("army")}${p.army}</span>`,
      G.longestRoad?.owner === i ? `<span class="st badge" title="${opts().seafarers ? "Longest trade route" : "Longest road"} (+2 VP), length ${G.longestRoad.length}">${ic("road")}${G.longestRoad.length}</span>` : "",
      ck ? `<span class="st ${p.defender ? "badge" : ""}" title="Defender of Catan points">${ic("shield")}${p.defender}</span>` : G.largestArmy?.owner === i ? `<span class="st badge" title="Largest army (+2 VP)">${ic("army")}2</span>` : "",
      p.islandBonus ? `<span class="st isl" title="Island bonus chips (+2 VP each)">${ic("island")}${p.islandBonus}</span>` : "",
      p.vpCards?.length ? `<span class="st badge" title="${p.vpCards.map(title).join(", ")}">${ic("politics")}${p.vpCards.length}</span>` : "",
    ].join("");
    const nx = n && n.to === i && Date.now() - n.at < 1500 ? `<span class="x">×${n.count}</span>` : '<span class="lb">Nudge</span>';
    const nb = mine || !online ? "" : `<button class="nudge" data-nudge="${i}" title="Nudge ${esc(p.name)}">${ic("bell")}${nx}</button>`;
    return `<div class="panel pl ${active ? "active" : ""} ${mine ? "me" : ""} ${online ? "" : "off"}" id="p-${i}" style="--pc:${p.color};--avi:${inkOn(p.color)}">
      <div class="top"><span class="av">${ic("settlement")}</span><div class="nm">${esc(p.name)}<small class="${active ? "status" : ""}">${status}</small></div>${nb}<div class="vp"><b class="num">${p.vp}</b><small>/ ${G.target} VP</small></div></div>
      <div class="stats">${stats}</div></div>`;
  }).join(""));
}
$("#players").addEventListener("click", (e) => { const b = e.target.closest("[data-nudge]"); if (!b) return; T.send({ type: "nudge", to: +b.dataset.nudge }); });

/* ---------- dice panel ---------- */
const DIE_COLORS = () => (opts().ck ? ["green", "pink"] : ["pink", "green"]);
function miniDice(values, event, cls) {
  const cols = DIE_COLORS(), list = [[values[0], cols[0]], [values[1], cols[1]], ...(opts().ck ? [[EVENT_FACE[event || "ship"], "event"]] : [])];
  setHTML($("#diceFaces"), list.map(([face, c]) => `<span class="mini-die"><span class="die-flat" data-die-color="${c}">${Pips(face)}</span></span>`).join(""));
  $("#diceFaces").className = cls;
}
function renderDice() {
  const G = T.G, d = T.S.dice, me = T.me;
  if (T.rolling && d) {
    $("#diceWho").textContent = (d.player === me ? "You" : P(d.player).name) + " rolling…";
    $("#diceResult").innerHTML = "The dice are in the air";
    miniDice(d.values, d.event, "rolling");
  } else if (G.dice) {
    const r = G.dice;
    $("#diceWho").textContent = (r.player === me ? "You" : P(r.player).name) + " rolled";
    miniDice([r.a, r.b], r.event, "");
    const evc = r.event ? (r.event === "ship" ? "#2b2b33" : TCOL[r.event]) : null;
    $("#diceResult").innerHTML = `${r.a} + ${r.b} = <b>${r.total}</b>${r.event ? `<span class="ev" style="background:${evc}">${r.event === "ship" ? "Barbarian ship" : cap(r.event) + " gate"}</span>` : ""}`;
  } else {
    $("#diceWho").textContent = "";
    miniDice([3, 5], "ship", "idle");
    $("#diceResult").innerHTML = G.turnPhase === "setup" ? "Setup: no dice yet" : "Roll to start the turn";
  }
  const rb = $("#rollBtn"), canRoll = canAct() && G.phase === "roll" && G.current === me, sp = mySpecial();
  rb.innerHTML = `${ic("dice")}${G.winner != null ? "Game over" : canRoll ? "Roll dice" : T.rolling ? "Rolling…" : G.current === me && G.phase === "main" ? "Rolled" : "Waiting"}`;
  rb.disabled = !canRoll;
  const end = $("#endBtn");
  end.textContent = sp ? (ui().spBuild ? "Done building" : "Pass") : "End turn";
  end.disabled = sp ? false : !(canMain());
}
$("#rollBtn").addEventListener("click", () => T.send({ type: "roll" }));
$("#endBtn").addEventListener("click", () => {
  startMode(null);
  if (mySpecial()) { ui().spBuild = false; T.send({ type: "pass" }); } else T.send({ type: "endTurn" });
});

/* ---------- special building phase ---------- */
function renderSpecial() {
  const G = T.G, sp = G.turnPhase === "special" && G.winner == null ? G.special : null, el = $("#special");
  $("#game").classList.toggle("sp-on", !!sp); el.classList.toggle("show", !!sp);
  if (!sp) return;
  const mine = mySpecial(), now = sp.player, st = ui().spStatus || {};
  const sub = mine ? (ui().spBuild ? "Use the build bar. No trading, no cards." : "Build before the next roll, or pass.") : now != null ? `${now === T.me ? "You have" : esc(P(now).name) + " has"} the go` : "Everyone has had a go";
  const idx = sp.order.indexOf(now);
  const chips = sp.order.map((s, k) => {
    const state = s === now ? "now" : k < idx ? st[s] || "pass" : "wait", p = P(s);
    return `<span class="sp-p ${state}" style="--pc:${p.color};--avi:${inkOn(p.color)}" title="${esc(p.name)}: ${state === "built" ? "built" : state === "pass" ? "passed" : state === "now" ? "deciding" : "waiting"}">${state === "pass" ? ic("x") : esc(p.name[0])}</span>`;
  }).join("");
  setHTML(el, `<span class="sp-ico">${ic("improve")}</span><div class="sp-t"><b>Special building phase</b><small>After ${G.current === T.me ? "your" : esc(P(G.current).name) + "’s"} turn · ${sub}</small></div><div class="sp-order">${chips}</div>`
    + (mine ? `<div class="sp-act">${ui().spBuild ? '<button class="btn primary" id="spDone">Done building</button>' : '<button class="btn primary" id="spBuild">Build now</button><button class="btn" id="spPass">Pass</button>'}</div>` : ""));
}
$("#special").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b || !mySpecial()) return;
  if (b.id === "spBuild") { ui().spBuild = true; T.render(); }
  else { startMode(null); ui().spBuild = false; T.send({ type: "pass" }); }
});

/* ---------- barbarians and improvements ---------- */
function renderBarb() {
  const el = $("#barb"), G = T.G; el.classList.toggle("off", !opts().ck); if (!opts().ck) return;
  const pos = ui().barbShown ?? G.barbarian.pos, bs = G.barbarian.strength, ks = G.barbarian.defense, tot = Math.max(1, bs + ks);
  const cells = Array.from({ length: 8 }, (_, i) => `<div class="s ${i < pos ? "past" : ""} ${i === 7 ? "end" : ""}">${i === 7 ? ic("shield") : i || ""}</div>`).join("");
  setHTML(el, `<div class="hdr"><span class="eyebrow">Barbarian ship${G.barbarian.attacks ? ` · ${G.barbarian.attacks} attack${G.barbarian.attacks > 1 ? "s" : ""}` : ""}</span><span class="eyebrow" style="color:var(--ink)">${pos} / 7</span></div>
    <div class="track">${cells}<div class="ship" style="left:calc(${pos} * ((100% - 21px)/8 + 3px))">${ic("longship")}</div></div>
    <div class="vs"><span class="lbl" style="color:#c2493b" title="Barbarian strength: cities on the board">${ic("city")} ${bs}</span><div class="bar"><i class="b" style="width:${(bs / tot) * 100}%"></i><i class="k" style="width:${Math.max(0, (ks / tot) * 100 - 1)}%"></i></div><span class="lbl" style="color:#2f6fd6" title="Active knights on the board">${ks} ${ic("knight")}</span></div>`);
}
function renderImpr() {
  const el = $("#impr"), G = T.G; el.classList.toggle("off", !opts().ck); if (!opts().ck) return;
  const me = P(T.me), hasCity = Object.values(G.board.buildings).some((b) => b.owner === T.me && b.type === "city");
  setHTML(el, `<div class="hdr" style="margin-bottom:4px"><span class="eyebrow">City improvements</span><span class="eyebrow">Metropolis at 4</span></div>` + ["science", "trade", "politics"].map((tr) => {
    const lvl = me?.improvements[tr] ?? 0, comm = rules().tracks?.[tr] ?? { science: "paper", trade: "cloth", politics: "coin" }[tr], tc = TCOL[tr], owner = G.metropolis?.[tr];
    const cells = Array.from({ length: 5 }, (_, i) => {
      const riv = G.players.filter((p) => p.seat !== T.me && p.improvements[tr] === i + 1).map((p) => `<i style="--rc:${p.color}"></i>`).join("");
      return `<div class="cell ${i < lvl ? "on" : ""} ${i >= 3 ? "metro" : ""}" title="${TRACK_NAMES[tr][i]}">${i >= 3 ? ic("tower", "i mt") : ""}${riv ? `<span class="riv">${riv}</span>` : ""}${i === 3 && owner != null ? `<span class="metroOwn" style="--mc:${color(owner)}" title="Metropolis: ${esc(P(owner).name)}"></span>` : ""}</div>`;
    }).join("");
    const can = canBuildNow() && lvl < 5 && hasCity && cnt(comm) >= lvl + 1;
    return `<div class="tr" id="tr-${tr}" style="--tc:${tc}"><div class="nm" style="color:${tc}">${cap(tr)}<small>${lvl ? TRACK_NAMES[tr][lvl - 1] : "Not built"}</small></div><div class="cells">${cells}</div>
      <button class="btn" data-improve="${tr}" ${can ? "" : "disabled"} title="${lvl < 5 ? "Build " + TRACK_NAMES[tr][lvl] : "Complete"}">${lvl < 5 ? `${ic("promote")}${lvl + 1}${mi(comm)}` : "Max"}</button></div>`;
  }).join(""));
}
$("#impr").addEventListener("click", (e) => { const b = e.target.closest("[data-improve]"); if (!b || b.disabled) return; startMode("improve:" + b.dataset.improve); });
function renderAwards() {
  const el = $("#awards"), G = T.G; el.classList.toggle("off", opts().ck); if (opts().ck) return;
  const who = (o) => o == null ? '<span class="who" style="color:var(--faint)">Nobody yet</span>' : `<span class="who" style="--pc:${color(o)}"><i></i>${o === T.me ? "You" : esc(P(o).name)}</span>`;
  const sf = opts().seafarers;
  setHTML(el, `<div class="hdr" style="margin-bottom:4px"><span class="eyebrow">Special cards</span><span class="eyebrow">+2 VP each</span></div>
    <div class="aw"><span class="ico">${ic("road")}</span><div><b>${sf ? "Longest trade route" : "Longest road"}</b><small>${sf ? "5+ roads and ships" : "5+ connected roads"}</small></div>${who(G.longestRoad?.owner)}</div>
    <div class="aw"><span class="ico">${ic("army")}</span><div><b>Largest army</b><small>3+ knights played</small></div>${who(G.largestArmy?.owner)}</div>`);
}

/* ---------- trade ---------- */
const chip = (it, on, attr, extra = "", dis = false) => `<button class="chip ${isComm(it) ? "comm" : ""} ${on ? "on" : ""} ${attr === "data-bg" ? "rated" : ""}" style="--c:${COL[it]}" ${attr}="${it}" title="${cap(it)}" ${dis ? "disabled" : ""}>${ic(it)}${extra}</button>`;
const has = (bag) => Object.entries(bag || {}).every(([k, n]) => cnt(k) >= n);
function editor(label1, label2, can) {
  const t = ui().trade, og = t.oGive, ot = t.oGet, its = items();
  return `<div class="tlabel">${label1}</div><div class="chips">${its.map((it) => chip(it, og[it], "data-og", og[it] ? `<span class="ct">${og[it]}</span>` : "", !cnt(it))).join("")}</div>
    <div class="tlabel">${label2}</div><div class="chips">${its.map((it) => chip(it, ot[it], "data-ot", ot[it] ? `<span class="ct">${ot[it]}</span>` : "")).join("")}</div>`;
}
function renderTrade() {
  const el = $("#trade"), G = T.G, me = T.me, t = ui().trade, its = items(), rates = P(me)?.rates || {};
  const can = canMain(), offer = G.offer, others = G.players.filter((p) => p.seat !== me);
  let body;
  if (t.tab === "bank") {
    const give = t.give, get = t.get, rate = give ? rates[give] : null;
    body = `<div class="tlabel">You give · your rates</div><div class="chips">${its.map((it) => chip(it, give === it, "data-bg", `<span class="rt">${rates[it] ?? 4}:1</span>`)).join("")}</div>
      <div class="tlabel">You get</div><div class="chips">${its.map((it) => chip(it, get === it, "data-bt", "", !G.bank?.[it])).join("")}</div>
      <div class="tgo"><span id="bankIcon" class="st" style="height:32px">${ic("bank")}</span><button class="btn primary" id="bankGo" ${can && give && get && give !== get && cnt(give) >= rate && G.bank?.[get] ? "" : "disabled"}>${give && get ? `Trade ${rate} ${give} → 1 ${get}` : "Pick what to give and get"}</button></div>`;
  } else if (offer && offer.from !== me) {
    const mine = offer.responses?.[me], p = P(offer.from), tight = others.length > 3;
    const resp = mine === "accept" ? "You accepted" : mine === "decline" ? "You declined" : mine ? "You sent a counter-offer" : "";
    body = `<div class="offer" style="--pc:${p.color}"><div class="who"><i></i>${esc(p.name)} offers</div>
        <div class="bagline"><em>you get</em>${bagIcons(offer.give)}</div><div class="bagline"><em>you give</em>${bagIcons(offer.want)}</div>
        ${resp ? `<div class="counterbar">${resp}</div>` : ""}
        ${t.counter ? "" : `<div class="tgo"><button class="btn primary" data-act="accept" ${has(offer.want) && mine !== "accept" ? "" : "disabled"}>${ic("check")}Accept</button><button class="btn" data-act="decline" ${mine === "decline" ? "disabled" : ""}>${ic("x")}Decline</button><button class="btn" data-act="counter">${ic("swap")}Counter</button></div>`}</div>
      ${t.counter ? editor("You give", "You want", true) + `<div class="tgo"><button class="btn" data-act="counterCancel">Cancel</button><button class="btn primary" data-act="counterGo" ${bagSize(t.oGive) && bagSize(t.oGet) ? "" : "disabled"}>Send counter</button></div>` : ""}
      ${tight ? "" : ""}`;
  } else {
    const pills = (offer && offer.from === me ? others : []).map((p, k) => {
      const r = offer.responses?.[p.seat], tight = others.length > 3;
      const cls = r === "accept" ? "yes pick" : r === "decline" ? "no" : r ? "ctr pick" : "wait";
      const word = esc(p.name) + (r === "accept" ? " accepts" : r === "decline" ? " declines" : r ? " counters" : "");
      const glyph = r === "accept" ? ic("check") : r === "decline" ? ic("x") : r ? ic("swap") : esc(p.name[0]);
      return `<span class="rp ${cls}" style="--pc:${p.color};animation-delay:${k * 0.12}s" ${r && r !== "decline" ? `data-confirm="${p.seat}"` : ""} title="${esc(p.name)}${r === "accept" ? " accepts: click to trade" : r === "decline" ? " declines" : r ? " counters: click to take it" : " is thinking"}"><i></i>${tight ? glyph : word}</span>`;
    }).join("");
    const counters = offer && offer.from === me ? others.filter((p) => typeof offer.responses?.[p.seat] === "object") : [];
    body = editor("You offer", "You want", can) + `<div class="tgo"><button class="btn" id="offClear">${offer && offer.from === me ? "Withdraw" : "Clear"}</button><button class="btn primary" id="offGo" ${can && bagSize(t.oGive) && bagSize(t.oGet) && has(t.oGive) ? "" : "disabled"}>${offer && offer.from === me ? "Offer again" : "Offer to all"}</button></div>`
      + (pills ? `<div class="resp">${pills}</div>` : "")
      + counters.map((p) => { const c = offer.responses[p.seat]; return `<div class="offer" style="--pc:${p.color}"><div class="who"><i></i>${esc(p.name)} counters</div><div class="bagline"><em>you get</em>${bagIcons(c.give)}</div><div class="bagline"><em>you give</em>${bagIcons(c.want)}</div><div class="tgo"><button class="btn primary" data-confirm="${p.seat}" ${has(c.want) ? "" : "disabled"}>Take it</button></div></div>`; }).join("");
  }
  const badge = offer && offer.from !== me && t.tab !== "players" ? ' <b style="color:var(--bad)">•</b>' : "";
  setHTML(el, `<div class="hdr" style="margin-bottom:8px"><span class="eyebrow">Trade</span><div class="seg" style="width:150px"><button data-tab="bank" class="${t.tab === "bank" ? "on" : ""}">Bank</button><button data-tab="players" class="${t.tab === "players" ? "on" : ""}">Players${badge}</button></div></div>${body}`);
}
const bump = (bag, it, d, max) => { const n = Math.max(0, Math.min(max, (bag[it] || 0) + d)); if (n) bag[it] = n; else delete bag[it]; };
$("#trade").addEventListener("click", (e) => {
  const b = e.target.closest("button,[data-confirm]"); if (!b || b.disabled) return; const t = ui().trade, G = T.G;
  if (b.dataset.tab) { t.tab = b.dataset.tab; T.render(); return; }
  if (b.dataset.bg) { t.give = t.give === b.dataset.bg ? null : b.dataset.bg; T.render(); return; }
  if (b.dataset.bt) { t.get = t.get === b.dataset.bt ? null : b.dataset.bt; T.render(); return; }
  if (b.dataset.og) { const it = b.dataset.og; if ((t.oGive[it] || 0) >= cnt(it)) delete t.oGive[it]; else bump(t.oGive, it, 1, cnt(it)); T.render(); return; }
  if (b.dataset.ot) { const it = b.dataset.ot; if ((t.oGet[it] || 0) >= 9) delete t.oGet[it]; else bump(t.oGet, it, 1, 9); T.render(); return; }
  if (b.dataset.confirm) { T.send({ type: "confirm", with: +b.dataset.confirm }); return; }
  if (b.id === "bankGo") { T.send({ type: "bankTrade", give: t.give, want: t.get, n: 1 }); return; }
  if (b.id === "offGo") { T.send({ type: "offer", give: { ...t.oGive }, want: { ...t.oGet } }); return; }
  if (b.id === "offClear") { if (G.offer?.from === T.me) T.send({ type: "cancelOffer" }); t.oGive = {}; t.oGet = {}; T.render(); return; }
  const act = b.dataset.act;
  if (act === "accept") T.send({ type: "respond", accept: true });
  if (act === "decline") T.send({ type: "respond", accept: false });
  if (act === "counter") { t.counter = true; t.oGive = { ...G.offer.want }; t.oGet = { ...G.offer.give }; for (const k of Object.keys(t.oGive)) if (t.oGive[k] > cnt(k)) t.oGive[k] = cnt(k) || undefined; T.render(); }
  if (act === "counterCancel") { t.counter = false; t.oGive = {}; t.oGet = {}; T.render(); }
  if (act === "counterGo") { T.send({ type: "counter", give: { ...t.oGive }, want: { ...t.oGet } }); t.counter = false; t.oGive = {}; t.oGet = {}; T.render(); }
});
$("#trade").addEventListener("contextmenu", (e) => {
  const b = e.target.closest("[data-og],[data-ot]"); if (!b) return; e.preventDefault(); const t = ui().trade;
  if (b.dataset.og) bump(t.oGive, b.dataset.og, -1, 99); else bump(t.oGet, b.dataset.ot, -1, 99); T.render();
});

/* ---------- log ---------- */
function renderLog() {
  const rows = (ui().log || []).slice(T.G.players.length > 4 ? -6 : -7);
  setHTML($("#logList"), rows.map((l) => `<div class="le ${l.seat == null ? "sys" : ""}" title="${l.text.replace(/<[^>]+>/g, "").replace(/"/g, "&quot;")}"><i style="${l.seat != null ? `--pc:${color(l.seat)}` : ""}"></i><span>${l.text}</span></div>`).join(""));
}

/* ---------- hand ---------- */
export const canPlayCard = (card) => {
  const G = T.G;
  if (!canAct() || G.current !== T.me || G.prompt) return false;
  if (opts().ck) return card === "alchemist" ? G.phase === "roll" : G.phase === "main";
  return (G.phase === "main" || G.phase === "roll") && !G.turn?.devPlayed;
};
function renderHand() {
  const me = P(T.me), ck = opts().ck, hs = handDisp(T.me), lim = me.handLimit;
  const card = (it) => { const n = cnt(it); return `<div class="card ${isComm(it) ? "comm" : ""} ${n ? "" : "zero"}" id="h-${it}" style="--c:${COL[it]}"><div class="tp">${ic(it)}</div><b>${n}</b><span>${it}</span></div>`; };
  let cards;
  if (ck) {
    const prog = me.progress || [];
    cards = prog.map((c) => { const tr = rules().progress?.[c]?.track || "science"; return `<button class="pc" style="--tc:${TCOL[tr]}" data-prog="${c}" title="${title(c)}: ${CARD_TEXT[c] || ""}" ${canPlayCard(c) ? "" : "disabled"}>${ic(tr)}<small>${tr}</small><b>${title(c)}</b></button>`; }).join("");
    for (let i = prog.length; i < 4; i++) cards += `<div class="pc empty">${i === prog.length ? "max 4" : ""}</div>`;
  } else {
    const groups = {};
    for (const d of me.dev || []) { const g = (groups[d.type] ??= { n: 0, ready: 0 }); g.n++; if (d.playable) g.ready++; }
    cards = Object.entries(groups).map(([type, g]) => `<button class="pc dev ${g.ready ? "" : "locked"}" data-dev="${type}" title="${cardName(type)}: ${CARD_TEXT[type] || ""}${!g.ready && type !== "vp" ? " (bought this turn)" : ""}" ${type !== "vp" && g.ready && canPlayCard(type) ? "" : "disabled"}>${g.n > 1 ? `<span class="n">${g.n}</span>` : ""}${ic(type === "vp" ? "politics" : "dev")}<small>${type === "vp" ? "Victory" : "Dev card"}</small><b>${cardName(type)}</b></button>`).join("") || `<div class="pc empty">none</div>`;
  }
  setHTML($("#hand"), `<div class="hcol"><div class="hdr"><span class="eyebrow">Your hand</span><span class="limit ${hs > lim ? "over" : ""}">${hs} card${hs === 1 ? "" : "s"} · limit ${lim}</span></div><div class="cards">${RES.map(card).join("")}${ck ? '<span class="sep" style="height:70px;align-self:center;margin:0 2px"></span>' + COMM.map(card).join("") : ""}</div></div>
    <div class="hcol" style="margin-left:auto"><div class="hdr"><span class="eyebrow">${ck ? "Progress cards" : "Development cards"}</span><span class="eyebrow" style="color:var(--faint)">${ck ? "Click to play" : T.G.turn?.devPlayed && T.G.current === T.me ? "One per turn" : "Click to play"}</span></div><div class="cards" id="pcards">${cards}</div></div>`);
}
$("#hand").addEventListener("click", (e) => {
  const b = e.target.closest("[data-prog],[data-dev]"); if (!b || b.disabled) return;
  playCard(b.dataset.prog || b.dataset.dev, !!b.dataset.dev);
});

/* ---------- table tools, chat ---------- */
function renderTools() {
  const others = T.G.waiting.filter((s) => s !== T.me && T.S.online.includes(s));
  setHTML($("#tools"), `<span class="eyebrow">Room</span><span class="code">${esc(T.S.code)}</span>
    <button class="btn" data-tool="copy" title="Copy the invite link">${ic("copy")}Invite</button>
    ${others.length && T.G.winner == null ? `<button class="btn" data-tool="nudge" title="Nudge ${others.map((s) => esc(P(s).name)).join(", ")}">${ic("bell")}Nudge</button>` : ""}
    <button class="btn" data-tool="sound" data-party-setting="Sound" aria-pressed="${!!window.soundOn?.()}" title="Sound on or off">${ic(window.soundOn?.() ? "sound" : "mute")}</button>`);
}
$("#tools").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tool]"); if (!b) return;
  if (b.dataset.tool === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${T.S.code}`).then(() => toast("Invite link copied.", "copy"), () => toast(`Room code ${T.S.code}`, "copy")); }
  if (b.dataset.tool === "nudge") T.send({ type: "nudge" });
  if (b.dataset.tool === "sound") { window.toggleSound?.(); $("#tools")._html = null; T.render(); }
});
export function renderChat() {
  const list = $("#chatList"), chat = T.S?.chat || [];
  const html = chat.length ? chat.slice(-60).map((m) => `<div class="cm" style="--pc:${color(m.p)}"><b>${esc(m.name)}</b> ${esc(m.text)}</div>`).join("") : '<div class="empty">Say hello to the table.</div>';
  if (list._html !== html) { const atEnd = list.scrollTop + list.clientHeight >= list.scrollHeight - 30; list._html = html; list.innerHTML = html; if (atEnd || !list._seen) list.scrollTop = list.scrollHeight; list._seen = true; }
}
$("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const i = $("#chatInput"), text = i.value.trim(); if (!text) return; T.send({ type: "chat", text }); i.value = ""; });

export function renderHud() {
  const G = T.G;
  $("#game").classList.toggle("six", G.players.length > 4);
  $("#round").textContent = G.turnPhase === "setup" ? "Setup" : G.winner != null ? "Final" : "Turn " + G.turnNo;
  renderTurn(); renderPlayers(); renderDice(); renderBarb(); renderImpr(); renderAwards(); renderTrade(); renderLog(); renderBuild(); renderHand(); renderSpecial(); renderTools(); renderChat();
}
