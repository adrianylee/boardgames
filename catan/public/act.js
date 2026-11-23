// What you can do on the board and in dialogs: marker modes from game.legal, every prompt, card plays, and the steal fan.
import { T, $, esc, ic, mi, cap, title, RES, COMM, isComm, items, COL, TCOL, P, color, cnt, bagSize, toast, showHint, flyChip, centerOf, targetFor, CARD_TEXT, cardName, TRACK_NAMES } from "./common.js";
import { showMarkers, clearMarkers, markerMode, wpos, vpos, hexPos, TOP, geo, hudScale, reduced } from "./scene.js";
import { Pips } from "./dice.js";
import { canAct, waitingMe, BUILD, buildOk, canPlayCard } from "./hud.js";

const ui = () => T.ui;
export const mode = () => autoSpec() ?? (ui().mode ? specFor(ui().mode) : null);

/* ---------- marker specs: what glows on the board, and what a click sends ---------- */
const edgeItem = (id, type) => { const e = geo.edges[id]; return { id, pos: type === "ship" ? wpos(e.x, e.y, 0.1) : wpos(e.x, e.y, TOP), angle: e.angle, type }; };
// A marker on a settlement or city floats above its roof, where the player can see it.
const ROOF = { settlement: 0.52, city: 0.95 };
const vertItem = (id, lift = 0, type) => { const p = vpos(id), b = T.G?.board.buildings[id]; p.y += Math.max(lift, b ? (b.metropolis ? 1.15 : ROOF[b.type]) : 0); return { id, pos: p, type }; };
const hexItem = (id, type = "hex") => ({ id, pos: hexPos(id, type === "pirate" ? 0.02 : TOP), type });

/** Board picks the server is waiting for (setup, robber, knights, pillage). */
function autoSpec() {
  const G = T.G; if (!G || !canAct()) return null;
  const L = G.legal;
  if (G.phase === "setup") {
    if (G.setup.step === "settlement") return { key: "setup-v", forced: true, kind: "v", items: (L.settlement || []).map((v) => vertItem(v)), title: "Place a settlement", label: "Choose a glowing corner", pick: (at) => T.send({ type: "build", kind: "settlement", at }) };
    const its = [...(L.road || []).map((e) => edgeItem(e, "road")), ...(L.ship || []).map((e) => edgeItem(e, "ship"))];
    return { key: "setup-e", forced: true, kind: "e", items: its, title: "Place a road", label: G.opts.seafarers ? "Yellow for a road, blue for a ship" : "Choose a glowing edge", pick: (at, type) => T.send({ type: "build", kind: type, at }) };
  }
  if (G.phase === "robber") {
    const R = L.robber || {}, its = [...(R.robber || []).map((x) => hexItem(x.hex, "robber")), ...(R.pirate || []).map((x) => hexItem(x.hex, "pirate"))];
    return { key: "robber", forced: true, kind: "hex", items: its, title: "Move the robber", label: R.pirate && R.robber ? "Orange for the robber on land, blue for the pirate at sea" : R.pirate ? "Choose a sea hex for the pirate" : "Choose a land hex for the robber", pick: (hex, type) => robberPick(type, hex) };
  }
  if (G.phase === "displaced" || G.phase === "deserterPlace") return { key: G.phase, forced: true, kind: "v", items: (L.placeKnight || []).map((v) => vertItem(v, 0, "k")), tint: "k", label: "Choose where the knight goes", pick: (to) => T.send({ type: "placeKnight", to }) };
  if (G.phase === "deserterRemove") return { key: "deserterRemove", forced: true, kind: "v", items: (L.removeKnight || []).map((v) => vertItem(v, 0.5, "bad")), label: "Choose the knight that deserts", pick: (at) => T.send({ type: "removeKnight", at }) };
  if (G.phase === "pillage") return { key: "pillage", forced: true, kind: "v", items: (L.pillage || []).map((v) => vertItem(v, 0, "bad")), label: "Choose the city the barbarians pillage", pick: (at) => T.send({ type: "pillage", at }) };
  return null;
}
function robberPick(piece, hex) {
  const entry = (T.G.legal.robber?.[piece] || []).find((x) => x.hex === hex), victims = entry?.victims || [];
  // The steal fan engine aims on its own (game.steal / a stealAim prompt); the older engine wants the victim with the move.
  if ("steal" in T.G || victims.length < 2 || T.G.prompt?.bishop) return T.send({ type: "moveRobber", piece, hex, ...(victims.length === 1 && !("steal" in T.G) ? { victim: victims[0] } : {}) });
  ui().local = { kind: "victim", piece, hex, victims };
  T.render();
}

const myVerts = (type) => Object.entries(T.G.board.buildings).filter(([, b]) => b.owner === T.me && (!type || b.type === type)).map(([v]) => +v);
function openRoad(e) {
  const r = T.G.board.roads[e]; if (!r) return false;
  const ed = geo.edges[e];
  return [ed.a, ed.b].some((vx) => T.G.board.buildings[vx]?.owner !== r.owner && geo.vertices[vx].edges.every((x) => x === e || T.G.board.roads[x]?.owner !== r.owner));
}
/** A mode the player started: a build, a move, an improvement city pick, or a card's board target. */
function specFor(m) {
  const G = T.G, L = G.legal;
  const done = () => { ui().mode = null; };
  switch (m.type) {
    case "road": case "ship": if (!buildOk(m.type)) return null;
      return { key: m.type, kind: "e", type: m.type, items: L[m.type].map((e) => edgeItem(e, m.type)), title: `Place your ${m.type}`, label: "Click a glowing spot on the board", pick: (at) => { done(); T.send({ type: "build", kind: m.type, at }); } };
    case "settlement": case "city": case "wall": case "knight": if (!buildOk(m.type)) return null;
      return { key: m.type, kind: "v", type: m.type, items: L[m.type].map((v) => vertItem(v)), title: `Place your ${BUILD[m.type].label.toLowerCase()}`, label: "Click a glowing spot on the board", pick: (at) => { done(); T.send({ type: "build", kind: m.type, at }); } };
    case "activate": case "promote": if (!buildOk(m.type)) return null;
      return { key: m.type, kind: "v", type: m.type, tint: "k", items: L[m.type].map((v) => vertItem(v, 0.5)), title: `${BUILD[m.type].label} a knight`, label: m.type === "activate" ? "Choose a knight to feed grain" : "Choose a knight to promote", pick: (at) => { done(); T.send({ type: m.type, at }); } };
    case "moveShip": if (!buildOk("moveShip")) return null;
      if (m.from == null) return { key: "moveShip", kind: "e", type: "moveShip", items: Object.keys(L.moveShip).map((e) => edgeItem(+e, "ship")), title: "Move a ship", label: "Choose an open-ended ship", pick: (from) => { m.from = from; T.render(); } };
      return { key: "moveShip-" + m.from, kind: "e", type: "moveShip", items: (L.moveShip[m.from] || []).map((e) => edgeItem(e, "ship")), title: "Move a ship", label: "Choose where it sails", pick: (to) => { done(); T.send({ type: "moveShip", from: m.from, to }); } };
    case "moveKnight": if (!buildOk("moveKnight")) return null;
      if (m.from == null) return { key: "moveKnight", kind: "v", type: "moveKnight", tint: "k", items: Object.entries(L.moveKnight).filter(([, x]) => x.move.length + x.displace.length).map(([v]) => vertItem(+v, 0.5)), title: "Move a knight", label: "Choose an active knight", pick: (from) => { m.from = from; T.render(); } };
      { const r = L.moveKnight[m.from] || { move: [], displace: [] };
        return { key: "moveKnight-" + m.from, kind: "v", type: "moveKnight", items: [...r.move.map((v) => vertItem(v)), ...r.displace.map((v) => vertItem(v, 0.5, "bad"))], title: "Move a knight", label: "Yellow to move, red to displace a weaker knight", pick: (to) => { done(); T.send({ type: "moveKnight", from: m.from, to }); } }; }
    case "chase": if (!buildOk("chase")) return null;
      return { key: "chase", kind: "v", type: "chase", tint: "k", items: L.chase.map((v) => vertItem(v, 0.5)), title: "Chase the robber", label: "Choose the knight next to the robber or pirate", pick: (at) => { done(); T.send({ type: "chase", at }); } };
    case "improveCity":
      return { key: "improveCity", kind: "v", items: m.cities.map((v) => vertItem(v)), title: "Choose your metropolis", label: "Choose the city that becomes a metropolis", pick: (city) => { done(); T.send(m.crane ? { type: "playProgress", card: "crane", track: m.track, city } : { type: "improve", track: m.track, city }); } };
    case "card": return cardSpec(m);
  }
  return null;
}
function cardSpec(m) {
  const G = T.G, b = G.board, send = (extra) => { ui().mode = null; T.send({ type: "playProgress", card: m.card, ...extra }); };
  const hexes = (f) => geo.hexes.filter(f).map((h) => hexItem(h.id));
  const t = { title: title(m.card) };
  switch (m.card) {
    case "engineer": return { ...t, key: "c-engineer", kind: "v", items: myVerts("city").filter((v) => !b.buildings[v].wall).map((v) => vertItem(v)), label: "Choose a city for the free wall", pick: (at) => send({ at }) };
    case "medicine": return { ...t, key: "c-medicine", kind: "v", items: myVerts("settlement").map((v) => vertItem(v)), label: "Choose a settlement to upgrade", pick: (at) => send({ at }) };
    case "intrigue": return { ...t, key: "c-intrigue", kind: "v", items: Object.entries(b.knights).filter(([v, k]) => k.owner !== T.me && geo.vertices[v].edges.some((e) => b.roads[e]?.owner === T.me)).map(([v]) => vertItem(+v, 0.5, "bad")), label: "Choose an opponent's knight on your road", pick: (at) => send({ at }) };
    case "merchant": return { ...t, key: "c-merchant", kind: "hex", items: hexes((h) => h.land && !["desert", "gold"].includes(h.terrain) && h.corners.some((v) => b.buildings[v]?.owner === T.me)), label: "Choose a hex next to your building", pick: (hex) => send({ hex }) };
    case "diplomat": return { ...t, key: "c-diplomat", kind: "e", items: Object.keys(b.roads).map(Number).filter(openRoad).map((e) => edgeItem(e, b.roads[e].kind === "ship" ? "ship" : "road")), label: "Choose an open road or ship to remove", pick: (edge) => send({ edge }) };
    case "inventor": {
      const ok = (h) => b.numbers[h.id] && ![2, 6, 8, 12].includes(b.numbers[h.id]) && h.id !== m.first;
      return { ...t, key: "c-inventor-" + (m.first ?? ""), kind: "hex", items: hexes(ok), label: m.first == null ? "Choose the first number token" : "Choose the token to swap it with", pick: (hex) => { if (m.first == null) { m.first = hex; T.render(); } else send({ hexes: [m.first, hex] }); } };
    }
  }
  return null;
}
/** The free cities to choose from when the next level of `track` wins a metropolis (engine's improve), else null. */
function metroPick(track) {
  const G = T.G, next = P(T.me).improvements[track] + 1, holder = G.metropolis?.[track], cities = G.legal.metropolisCities || [];
  const takes = (next === 4 && holder == null) || (next === 5 && holder !== T.me && (holder == null || P(holder).improvements[track] < 5));
  return takes && cities.length > 1 ? cities : null;
}
/** Starts (or toggles off) a player mode. `k` is a build key, "improve:<track>", or null to cancel. */
export function startMode(k) {
  const cur = ui().mode;
  if (!k || (cur && cur.type === k)) { ui().mode = null; T.render(); return; }
  if (k.startsWith("improve:")) {
    const track = k.slice(8), cities = metroPick(track);
    if (cities) { ui().mode = { type: "improveCity", track, cities }; T.render(); return; }
    T.send({ type: "improve", track });
    return;
  }
  const m = { type: k };
  if (!specFor(m)) { toast(`Nothing to ${BUILD[k]?.label.toLowerCase() || k} right now.`, BUILD[k]?.icon || "x"); return; }
  ui().mode = m; ui().local = null; T.render();
}
/** Keeps the 3D markers in line with the current spec; called on every render. */
export function syncMarkers() {
  if (ui().mode && !specFor(ui().mode)) ui().mode = null;
  const spec = mode(), shown = markerMode();
  if (!spec || !spec.items?.length || T.rolling || T.syncHold || T.ui.attacking) { if (shown) clearMarkers(); if (!spec?.items?.length) showHint(null); return; }
  const key = spec.key + ":" + spec.items.map((i) => i.id + (i.type || "")).join(",");
  if (ui().pending === key) return;
  if (!shown || shown.key !== key) {
    showMarkers(spec.kind, spec.items, (id, type) => { ui().pending = key; showHint(null); spec.pick(id, type); T.render(); }, { key, forced: !!spec.forced, tint: spec.tint });
  }
  showHint(spec.label, !spec.forced);
}
addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (ui().local) { ui().local = null; T.render(); return; }
  if (ui().mode) { ui().mode = null; T.render(); }
});
$("#turn").addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  if (b.dataset.act === "cancel") { ui().mode = null; ui().local = null; T.render(); }
  if (b.dataset.act === "skip") T.send({ type: "skip" });
});

/* ---------- card plays ---------- */
const DIALOG_CARDS = { alchemist: "dice", crane: "track", deserter: "target", spy: "target", masterMerchant: "target", merchantFleet: "item", resourceMonopoly: "resource", tradeMonopoly: "commodity", monopoly: "resource", yearOfPlenty: "bag2" };
const BOARD_CARDS = ["engineer", "medicine", "intrigue", "merchant", "diplomat", "inventor"];
export function playCard(card, dev) {
  if (!canPlayCard(card)) return;
  ui().mode = null;
  if (BOARD_CARDS.includes(card) && !dev) { const m = { type: "card", card }; if (!cardSpec(m)?.items.length) { toast(`${title(card)} has no target on the board right now.`, "x"); return; } ui().mode = m; T.render(); return; }
  if (DIALOG_CARDS[card]) { ui().local = { kind: "card", card, dev, dice: [1, 1] }; ui().pick = null; T.render(); return; }
  T.send(dev ? { type: "playDev", card } : { type: "playProgress", card });
}

/* ---------- dialogs ---------- */
// One open dialog at a time: the server's prompt for you first, then a local choice you started.
function picker(list, max, need, note = "") {
  const pk = ui().pick, total = bagSize(pk.bag);
  return `<div class="pickgrid">${list.map((it) => { const n = pk.bag[it] || 0, m = max(it);
    return `<div class="pk"><button class="chip ${isComm(it) ? "comm" : ""} ${n ? "on" : ""}" style="--c:${COL[it]}" data-pk="${it}" ${m > n && total < need ? "" : "disabled"} title="${cap(it)}">${ic(it)}${n ? `<span class="ct">${n}</span>` : ""}</button>
      <div class="ctl"><button data-pkdec="${it}" ${n ? "" : "disabled"}>−</button><b>${n}</b><button data-pk="${it}" ${m > n && total < need ? "" : "disabled"}>+</button></div><small>${Number.isFinite(m) ? `of ${m}` : cap(it)}</small></div>`; }).join("")}</div>
    <div class="sub">${total} of ${need} chosen${note}</div>`;
}
const pickReady = (need) => bagSize(ui().pick.bag) === need;
const seatBtn = (s, attr, sub = "") => `<button class="btn seatbtn" style="--pc:${color(s)}" ${attr}="${s}">${esc(P(s).name)}${sub ? `<small>${sub}</small>` : ""}</button>`;
const opponents = () => T.G.players.filter((p) => p.seat !== T.me);
const handList = (bag) => items().filter((it) => (bag?.[it] || 0) > 0);

/** The dialog for the current moment: { key, html, act(name, value) } or null. */
function dialogSpec() {
  const G = T.G, me = T.me, pr = G.prompt, mine = pr && waitingMe() && !T.rolling;
  if (mine) {
    const need = pr.need?.[me];
    switch (pr.type) {
      case "discard": return { key: "discard" + G.seq, pick: true, html: () => `<h2>Discard ${need} cards</h2><div class="sub">You hold more than ${P(me).handLimit} cards on a 7. Choose the ones to give back.</div>${picker(handList(P(me).hand), (it) => P(me).hand[it], need)}<div class="acts"><button class="btn primary" data-dlg="go" ${pickReady(need) ? "" : "disabled"}>Discard</button></div>`, act: (a) => a === "go" && T.send({ type: "discard", cards: ui().pick.bag }) };
      case "pick": { const why = pr.why?.[me] === "aqueduct" ? "Aqueduct" : "Gold field";
        return { key: "pick" + G.seq, pick: true, html: () => `<h2>${why}: take ${need} resource${need > 1 ? "s" : ""}</h2><div class="sub">${why === "Aqueduct" ? "Nothing came your way this roll, so your aqueduct pays out." : "Your buildings by the gold field choose what they find."}</div>${picker(RES, (it) => G.bank?.[it] ?? 19, need)}<div class="acts"><button class="btn primary" data-dlg="go" ${pickReady(need) ? "" : "disabled"}>Take them</button></div>`, act: (a) => a === "go" && T.send({ type: "pick", cards: ui().pick.bag }) }; }
      case "defender": return { key: "defender" + G.seq, html: () => `<h2>Tied defenders</h2><div class="sub">You helped hold off the barbarians. Draw a progress card from any deck.</div><div class="choice">${["science", "trade", "politics"].map((t) => `<button class="btn" data-dlg="t:${t}" style="color:${TCOL[t]}">${ic(t)}${cap(t)}<small>${G.progressDecks?.[t] ?? "?"} left</small></button>`).join("")}</div>`, act: (a) => T.send({ type: "drawProgress", track: a.slice(2) }) };
      case "progressDiscard": return { key: "pdisc" + G.seq, html: () => `<h2>Discard a progress card</h2><div class="sub">You may keep four. Choose one to put back under its deck.</div><div class="choice">${P(me).progress.map((c) => `<button class="btn" data-dlg="c:${c}">${title(c)}<small>${CARD_TEXT[c] || ""}</small></button>`).join("")}</div>`, act: (a) => T.send({ type: "discardProgress", card: a.slice(2) }) };
      case "spy": return { key: "spy" + G.seq, html: () => `<h2>Spy on ${esc(P(pr.target).name)}</h2><div class="sub">Take one of their progress cards.</div><div class="choice">${(pr.cards || []).map((c) => `<button class="btn" data-dlg="c:${c}">${title(c)}<small>${CARD_TEXT[c] || ""}</small></button>`).join("") || "<div class='sub'>They have none.</div>"}</div>`, act: (a) => T.send({ type: "take", card: a.slice(2) }) };
      case "masterMerchant": { const n = Math.min(2, bagSize(pr.hand));
        return { key: "mm" + G.seq, pick: true, html: () => `<h2>Master Merchant</h2><div class="sub">${esc(P(pr.target).name)}'s hand. Take ${n} card${n === 1 ? "" : "s"}.</div>${picker(handList(pr.hand), (it) => pr.hand[it], n)}<div class="acts"><button class="btn primary" data-dlg="go" ${pickReady(n) ? "" : "disabled"}>Take them</button></div>`, act: (a) => a === "go" && T.send({ type: "take", cards: ui().pick.bag }) }; }
      case "give": return { key: "give" + G.seq, pick: true, html: () => `<h2>Wedding gift for ${esc(P(pr.to).name)}</h2><div class="sub">Give ${need} card${need > 1 ? "s" : ""} of your choice.</div>${picker(handList(P(me).hand), (it) => P(me).hand[it], need)}<div class="acts"><button class="btn primary" data-dlg="go" ${pickReady(need) ? "" : "disabled"}>Give</button></div>`, act: (a) => a === "go" && T.send({ type: "give", cards: ui().pick.bag }) };
      case "harbor": { const left = opponents().filter((p) => !(pr.done || []).includes(p.seat) && p.cards > 0), sel = ui().harbor ?? {};
        return { key: "harbor" + G.seq, html: () => `<h2>Commercial Harbor</h2><div class="sub">Offer each opponent one resource. They must hand back a commodity if they have one.</div>
          <div class="tlabel" style="margin-top:12px">To</div><div class="choice" style="margin-top:4px">${left.map((p) => seatBtn(p.seat, "data-dlg-seat", `${p.cards} cards`).replace('class="btn', `class="btn ${sel.target === p.seat ? "primary" : ""}`)).join("") || "<div class='sub'>Everyone has had an offer.</div>"}</div>
          <div class="tlabel">Resource</div><div class="pickgrid" style="margin-top:4px">${RES.map((r) => `<button class="chip ${sel.resource === r ? "on" : ""}" style="--c:${COL[r]}" data-dlg="r:${r}" ${cnt(r) ? "" : "disabled"}>${ic(r)}</button>`).join("")}</div>
          <div class="acts"><button class="btn" data-dlg="done">Done</button><button class="btn primary" data-dlg="go" ${sel.target != null && sel.resource ? "" : "disabled"}>Offer</button></div>`,
          act: (a, el) => { if (a === "seat") sel.target = +el.dataset.dlgSeat; else if (a.startsWith("r:")) sel.resource = a.slice(2); else if (a === "done") T.send({ type: "harborDone" }); else if (a === "go") { T.send({ type: "harborGive", target: sel.target, resource: sel.resource }); ui().harbor = {}; return; } ui().harbor = sel; refreshDialog(); } }; }
      case "harborReply": return { key: "hr" + G.seq, html: () => `<h2>${esc(P(pr.from).name)} sends you ${pr.resource}</h2><div class="sub">Hand back one commodity.</div><div class="choice">${COMM.map((c) => `<button class="btn" data-dlg="c:${c}" ${cnt(c) ? "" : "disabled"}>${mi(c)} ${cap(c)}<small>you have ${cnt(c)}</small></button>`).join("")}</div>`, act: (a) => T.send({ type: "harborReply", commodity: a.slice(2) }) };
      case "stealAim": { const vs = pr.victims || pr.options || opponents().filter((p) => p.cards > 0).map((p) => p.seat);
        return { key: "aim" + G.seq, html: () => `<h2>Steal from whom?</h2><div class="sub">Each of them borders the ${pr.cause === "pirate" ? "pirate" : "robber"}.</div><div class="choice">${vs.map((s) => seatBtn(s, "data-dlg-seat", `${P(s).cards} cards`)).join("")}</div>`, act: (a, el) => T.send({ type: "stealAim", victim: +el.dataset.dlgSeat }) }; }
    }
    return null;
  }
  const L = ui().local;
  if (!L) return null;
  if (L.kind === "victim") return { key: "victim" + L.hex, html: () => `<h2>Steal from whom?</h2><div class="sub">More than one player has a building on that hex.</div><div class="choice">${L.victims.map((s) => seatBtn(s, "data-dlg-seat", `${P(s).cards} cards`)).join("")}</div><div class="acts"><button class="btn" data-dlg="cancel">Back</button></div>`,
    act: (a, el) => { ui().local = null; if (a === "seat") T.send({ type: "moveRobber", piece: L.piece, hex: L.hex, victim: +el.dataset.dlgSeat }); else T.render(); } };
  if (L.kind === "card") return cardDialog(L);
  return null;
}
function cardDialog(L) {
  const G = T.G, c = L.card, kind = DIALOG_CARDS[c], send = (extra) => { ui().local = null; T.send(L.dev ? { type: "playDev", card: c, ...extra } : { type: "playProgress", card: c, ...extra }); };
  const head = `<h2>${cardName(c)}</h2><div class="sub">${CARD_TEXT[c] || ""}</div>`, back = '<button class="btn" data-dlg="cancel">Not now</button>';
  const cancel = (a) => { if (a === "cancel") { ui().local = null; T.render(); return true; } };
  const pickOne = (list, render) => ({ key: "card-" + c, html: () => `${head}<div class="choice">${list.map(render).join("")}</div><div class="acts">${back}</div>`, act: (a, el) => cancel(a) || send(JSON.parse(el.dataset.v)) });
  const v = (o) => `data-dlg="v" data-v='${JSON.stringify(o)}'`;
  switch (kind) {
    case "dice": return { key: "card-alchemist", html: () => `${head}${["Green die", "Pink die (the red die for city gates)"].map((lbl, d) => `<div class="tlabel" style="margin-top:12px">${lbl}</div><div class="dieRow">${[1, 2, 3, 4, 5, 6].map((f) => `<span class="mini-die ${L.dice[d] === f ? "on" : ""}" data-dlg="d:${d}:${f}"><span class="die-flat" data-die-color="${d ? "pink" : "green"}">${Pips(f)}</span></span>`).join("")}</div>`).join("")}<div class="acts">${back}<button class="btn primary" data-dlg="go">Play, then roll</button></div>`,
      act: (a) => { if (cancel(a)) return; if (a.startsWith("d:")) { const [, d, f] = a.split(":").map(Number); L.dice[d] = f; refreshDialog(); return; } send({ dice: [...L.dice] }); } };
    case "track": return { ...pickOne(["science", "trade", "politics"].filter((t) => P(T.me).improvements[t] < 5), (t) => `<button class="btn" ${v({ track: t })} style="color:${TCOL[t]}">${ic(t)}${cap(t)}<small>next: ${TRACK_NAMES[t][P(T.me).improvements[t]]}</small></button>`),
      act: (a, el) => {
        if (cancel(a)) return;
        const { track } = JSON.parse(el.dataset.v), cities = metroPick(track);
        if (!cities) return send({ track });
        ui().local = null; ui().mode = { type: "improveCity", track, cities, crane: true }; T.render();
      } };
    case "target": {
      const me = P(T.me), list = opponents().filter((p) => c === "spy" ? p.progressCount > 0 : c === "masterMerchant" ? p.vp > me.vp && p.cards > 0 : c === "deserter" ? Object.values(G.board.knights).some((k) => k.owner === p.seat) : true);
      if (!list.length) return { key: "card-none-" + c, html: () => `${head}<div class="sub" style="margin-top:12px">Nobody can be targeted right now.</div><div class="acts">${back}</div>`, act: (a) => cancel(a) };
      return pickOne(list.map((p) => p.seat), (s) => `<button class="btn seatbtn" style="--pc:${color(s)}" ${v({ target: s })}>${esc(P(s).name)}<small>${c === "spy" ? P(s).progressCount + " progress cards" : P(s).cards + " cards · " + P(s).vp + " VP"}</small></button>`);
    }
    case "item": return pickOne(items(), (it) => `<button class="btn" ${v({ item: it })}>${mi(it)} ${cap(it)}</button>`);
    case "resource": return pickOne(RES, (r) => `<button class="btn" ${v({ resource: r })}>${mi(r)} ${cap(r)}</button>`);
    case "commodity": return pickOne(COMM, (r) => `<button class="btn" ${v({ commodity: r })}>${mi(r)} ${cap(r)}</button>`);
    case "bag2": return { key: "card-yop", pick: true, html: () => `${head}${picker(RES, (it) => G.bank?.[it] ?? 19, 2)}<div class="acts">${back}<button class="btn primary" data-dlg="go" ${pickReady(2) ? "" : "disabled"}>Take them</button></div>`,
      act: (a) => { if (cancel(a)) return; const bag = ui().pick.bag; send({ resources: Object.entries(bag).flatMap(([k, n]) => Array(n).fill(k)) }); } };
  }
  return null;
}
let dlgSpec = null;
function refreshDialog() { const el = $("#dlg"); if (dlgSpec) { el.innerHTML = dlgSpec.html(); } }
export function renderDialog() {
  // Prompts wait while the barbarian landing plays, so the attack result is not hidden behind them.
  const spec = T.G && T.G.winner == null && !T.G.steal && !T.ui.attacking ? dialogSpec() : null, el = $("#dlg");
  if (!spec) { if (dlgSpec) { el.classList.remove("show"); el.innerHTML = ""; } dlgSpec = null; return; }
  const fresh = !dlgSpec || dlgSpec.key !== spec.key;
  if (fresh && spec.pick) ui().pick = { bag: {} };
  dlgSpec = spec;
  el.innerHTML = spec.html();
  if (fresh) { el.classList.remove("show"); void el.offsetWidth; el.classList.add("show"); }
}
$("#dlg").addEventListener("click", (e) => {
  if (!dlgSpec) return;
  const inc = e.target.closest("[data-pk]"), dec = e.target.closest("[data-pkdec]");
  if (inc && !inc.disabled) { const b = ui().pick.bag; b[inc.dataset.pk] = (b[inc.dataset.pk] || 0) + 1; refreshDialog(); return; }
  if (dec && !dec.disabled) { const b = ui().pick.bag, k = dec.dataset.pkdec; if (--b[k] <= 0) delete b[k]; refreshDialog(); return; }
  const seat = e.target.closest("[data-dlg-seat]");
  if (seat) { dlgSpec.act("seat", seat); return; }
  const b = e.target.closest("[data-dlg]"); if (!b || b.disabled) return;
  dlgSpec.act(b.dataset.dlg, b);
});

/* ---------- steal fan (catan-steal-contract.md; from sea-salt-and-paper/public/app.js stealPickHTML) ---------- */
const CAUSE = { robber: ["Robber", "sword"], pirate: ["Pirate", "ship"], bishop: ["Bishop", "politics"], knight: ["Knight", "knight"] };
let fanKey = null, fanShuffles = 0;
/** The fan stays up after the steal lands until stealResolve has flown the card out of it. */
export const holdFan = () => { if (fanKey) ui().stealHold = true; };
export function renderSteal() {
  const st = T.G?.steal, el = $("#steal");
  if (ui().stealHold) return;
  if (!st) { if (fanKey) { el.classList.remove("show"); el.innerHTML = ""; fanKey = null; } return; }
  const me = T.me, thief = me === st.thief, victim = me === st.victim, n = st.slots, mid = (n - 1) / 2;
  const key = `${st.thief}|${st.victim}|${n}|${st.cause}`;
  if (key !== fanKey) {
    const fan = Array.from({ length: n }, (_, k) => {
      const rot = (k - mid) * Math.min(9, 60 / Math.max(1, n)), lift = Math.abs(k - mid) * Math.abs(k - mid) * 1.6;
      return `<button class="fancard" style="--r:${rot}deg;--y:${lift}px;--k:${k};--mid:${mid}" ${thief ? `data-slot="${k}"` : "disabled"} aria-label="Card ${k + 1} of ${n}"><span class="cback"></span></button>`;
    }).join("");
    const tn = esc(P(st.thief).name), vn = esc(P(st.victim).name), [cl, cicon] = CAUSE[st.cause] || CAUSE.robber;
    const head = thief ? `Pick a card from ${vn}'s hand` : victim ? `${tn} is stealing a card from you` : `${tn} is stealing from ${vn}`;
    const sub = thief ? `The cards are face down. ${vn} can shuffle them while you choose.` : victim ? "Shuffle your hand as often as you like until they pick." : `${vn} holds ${n} card${n === 1 ? "" : "s"} and may shuffle them while ${tn} chooses.`;
    el.innerHTML = `<span class="cause">${ic(cicon)}${cl}</span><h2>${head}</h2><div class="sub">${sub}</div><div class="fan ${thief ? "" : "small"}">${fan}</div>
      <div class="shufct" id="shufct"></div>${victim ? `<div class="acts"><button class="btn primary" data-act="shuffleHand">${ic("swap")}Shuffle my hand<small>scramble the order</small></button></div>` : ""}`;
    el.classList.remove("hide"); el.classList.add("show");
    fanKey = key; fanShuffles = st.shuffles;
    if (victim) sfx("bell");
  }
  $("#shufct").textContent = st.shuffles ? `Shuffled ×${st.shuffles}` : "";
  if (st.shuffles > fanShuffles) { fanShuffles = st.shuffles; shuffleFan(); }
}
function shuffleFan() {
  const fan = $("#steal .fan"); if (!fan) return;
  sfx("shuffle");
  fan.classList.remove("shuffling"); void fan.offsetWidth; fan.classList.add("shuffling");
}
$("#steal").addEventListener("click", (e) => {
  const s = e.target.closest("[data-slot]");
  if (s && !s.disabled) { $("#steal").querySelectorAll("[data-slot]").forEach((b) => (b.disabled = true)); T.send({ type: "stealPick", slot: +s.dataset.slot }); return; }
  if (e.target.closest('[data-act="shuffleHand"]')) T.send({ type: "shuffleHand" });
});
/**
 * The steal landed. With the fan open, the chosen card lifts out, turns face up for the two players involved, and flies
 * to the thief; everyone else sees a face-down card. Without a fan (older engine) a card flies from victim to thief.
 */
export async function stealResolve(e, card) {
  const thief = e.by ?? e.player, victim = e.from ?? e.victim, el = $("#steal");
  const slot = fanKey ? el.querySelector(`.fancard[style*="--k:${e.slot ?? 0};"]`) ?? el.querySelector(".fancard") : null;
  sfx("steal");
  if (!slot) { await flyChip(centerOf(targetFor(victim)), targetFor(thief, card), card || null, { onArrive: () => releaseHold(thief, card) }); return; }
  ui().stealHold = true;
  const r = slot.getBoundingClientRect(), s = hudScale;
  const fly = document.createElement("div");
  fly.className = "stealcard";
  fly.innerHTML = `<div class="flip"><span class="cback"></span>${card ? `<div class="face ${isComm(card) ? "comm" : ""}" style="--c:${COL[card]}"><div class="tp">${ic(card)}</div><b>${card}</b></div>` : ""}</div>`;
  document.body.append(fly);
  slot.style.visibility = "hidden";
  const x0 =r.left + r.width / 2 - 48, y0 = r.top + r.height / 2 - 71;
  const lift = fly.animate([{ transform: `translate(${x0}px,${y0}px) scale(${r.width / 96})` }, { transform: `translate(${x0}px,${y0 - 70 * s}px) scale(${1.25 * s})` }], { duration: reduced ? 1 : 420, easing: "cubic-bezier(.3,.7,.3,1)", fill: "forwards" });
  await lift.finished;
  if (card) { fly.classList.add("open"); await new Promise((res) => setTimeout(res, reduced ? 0 : 620)); }
  const to = centerOf(targetFor(thief, card));
  await fly.animate([{ transform: `translate(${x0}px,${y0 - 70 * s}px) scale(${1.25 * s})`, opacity: 1 }, { transform: `translate(${to.x - 48}px,${to.y - 71}px) scale(${0.35 * s})`, opacity: 0.6 }], { duration: reduced ? 1 : 760, easing: "cubic-bezier(.45,.05,.35,1)", fill: "forwards" }).finished;
  fly.remove();
  releaseHold(thief, card);
  el.classList.add("hide");
  await new Promise((res) => setTimeout(res, 340));
  el.classList.remove("show", "hide"); el.innerHTML = ""; fanKey = null; ui().stealHold = false;
  T.render();
}
function releaseHold(seat, card) { const k = seat === T.me ? card || "?" : "?"; const hd = T.hold[seat]; if (hd?.[k]) hd[k]--; T.render(); }
