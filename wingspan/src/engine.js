// Featherfield: authoritative rules engine. Pure functions over plain JSON.
// Turn flow is a queue (s.q) of steps. Automatic steps resolve at once; prompt steps wait for
// the named player's answer. The room calls act() for every message and then sends view().
import { BIRD, BIRDS, HAB, HABS, EGG_COST, CUBES, BONUS, GOALS, GOAL_BY, GOAL_PTS, BASE_FOODS, HAB_SHORT,
  matOf, inDeck, covers, playCost, rankPoints, tally } from "../public/rules.js";
import { fail, shuffle, ev, nm, fname, allBirds, span, room, eggTotal, foodTotal, gainFood, draw, drawTo, refillFeeder, feederSame, refillTray, resetTray, takeDie } from "./table.js";
import { pink, runPower, answerPower } from "./powers.js";
export { shuffle };

const SEATS = ["#c0884a", "#3f7fb5", "#b8564a", "#5f8f5a", "#8a5aa8"];
const emptyFood = () => ({ w: 0, s: 0, f: 0, b: 0, m: 0, n: 0 });
const newPlayer = (id, name, n) => ({ id, name, color: SEATS[n], hand: [], bonus: [], food: emptyFood(), board: { forest: [], grassland: [], wetland: [] },
  cubes: { forest: 0, grassland: 0, wetland: 0, play: 0 }, used: 0, goalPts: [], spent: { forest: 0, grassland: 0, wetland: 0 }, nectarPts: 0, setup: null, turnFood: [], endDiscard: 0 });
const idxOf = (s, id) => s.players.findIndex((p) => p.id === id);

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", opts: { europe: true, oceania: true, promos: true, goals: "compete" }, players: [newPlayer(id, name, 0)],
    deck: [], discard: [], tray: [], bonusDeck: [], feeder: [], dice: "base", goals: [], goalCounts: [], round: 0, first: 0, turn: 0, q: [], after: [], seq: 0, events: [], final: null, winners: null };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= 5) fail("This table is full (5 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push(newPlayer(id, name, s.players.length));
}

/* ---------------- lobby & setup ---------------- */
function begin(s, rng) {
  const sets = ["b", ...(s.opts.europe ? ["e"] : []), ...(s.opts.oceania ? ["o"] : []), ...(s.opts.promos ? ["p"] : [])];
  s.deck = shuffle(BIRDS.filter((b) => inDeck(b, s.opts)).map((b) => b.id), rng); s.discard = [];
  s.bonusDeck = shuffle(BONUS.filter((b) => sets.includes(b.set)).map((b) => b.id), rng);
  s.goals = shuffle(GOALS.filter((g) => sets.includes(g.set)).map((g) => g.id), rng).slice(0, 4);
  s.goalCounts = []; s.after = [];
  s.dice = s.opts.oceania ? "oceania" : "base";
  refillFeeder(s, rng); s.tray = []; refillTray(s, rng);
  s.first = Math.floor(rng() * s.players.length);
  s.players = s.players.map((p, i) => ({ ...newPlayer(p.id, p.name, i), setup: { birds: [draw(s, rng), draw(s, rng), draw(s, rng), draw(s, rng), draw(s, rng)], bonus: [s.bonusDeck.pop(), s.bonusDeck.pop()], done: false } }));
  s.phase = "setup"; s.round = 0; s.q = []; s.final = null; s.winners = null;
  ev(s, null, "Each player keeps some birds and food (5 in all) and one bonus card.");
}
function finishSetup(s, p, a) {
  const keep = [...new Set(a.birds ?? [])], food = [...new Set(a.food ?? [])];
  if (!keep.every((id) => p.setup.birds.includes(id))) fail("Keep only birds you were dealt.");
  if (!food.every((f) => BASE_FOODS.includes(f))) fail("Unknown food.");
  if (keep.length + food.length !== 5) fail("Keep 5 in total: each bird you keep costs one of your food.");
  if (!p.setup.bonus.includes(a.bonus)) fail("Pick one of your two bonus cards.");
  p.hand = keep; for (const f of food) p.food[f] = 1;
  p.bonus = [a.bonus];
}
function startPlay(s) {
  for (const p of s.players) {
    s.discard.push(...p.setup.birds.filter((id) => !p.hand.includes(id)));
    s.bonusDeck.unshift(...p.setup.bonus.filter((b) => !p.bonus.includes(b)));
    if (s.opts.oceania) p.food.n = 1;
    p.setup = null;
  }
  s.phase = "play"; s.round = 1; s.turn = s.first;
  ev(s, null, `Round 1. ${CUBES[0]} actions each.`, { round: 1 });
}

/* ---------------- turn flow ---------------- */
function startTurn(s) { const p = s.players[s.turn]; for (const { x } of allBirds(p)) x.pk = false; p.turnFood = []; p.endDiscard = 0; }
function endTurn(s, rng) {
  for (const { p: qi, id, foods } of s.after.splice(0)) { const f = takeDie(s, s.players[qi], foods, rng); if (f) ev(s, qi, `${nm(id)}: took 1 ${fname(f)} from the feeder.`); }
  refillTray(s, rng);
  const cubes = CUBES[s.round - 1], n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (s.turn + k) % n;
    if (s.players[i].used < cubes) { s.turn = i; startTurn(s); return; }
  }
  // Round over: round-end powers (which may ask questions), then scoring.
  s.players.forEach((p, pi) => { for (const { x, h, i } of allBirds(p)) if (BIRD[x.id].color === "teal") s.q.push({ p: pi, k: "power", hab: h, i }); });
  s.q.push({ p: s.turn, k: "roundScore" });
}
function roundScore(s, rng) {
  if (s.opts.oceania) for (const p of s.players) if (p.food.n) { ev(s, idxOf(s, p.id), `lost ${p.food.n} unspent nectar.`); p.food.n = 0; }
  const goal = GOAL_BY[s.goals[s.round - 1]], counts = s.players.map((p) => goal.f(p));
  const pts = s.opts.goals === "friendly" ? counts.map((c) => Math.min(c, 5)) : rankPoints(counts, GOAL_PTS[s.round - 1]);
  s.players.forEach((p, i) => p.goalPts.push(pts[i]));
  s.goalCounts.push({ counts, pts });
  ev(s, null, `Round ${s.round} goal (${goal.text}) scored.`, { goal: s.round });
  for (const p of s.players) { p.used = 0; p.cubes = { forest: 0, grassland: 0, wetland: 0, play: p.cubes.play }; }
  resetTray(s, rng);
  if (s.round >= 4) {
    // Game-end powers may ask questions, so they queue before final scoring.
    s.players.forEach((p, pi) => { for (const { x, h, i } of allBirds(p)) if (BIRD[x.id].color === "yellow") s.q.push({ p: pi, k: "power", hab: h, i }); });
    s.q.push({ p: s.turn, k: "gameEnd" });
    return;
  }
  for (const p of s.players) p.cubes.play = 0;
  s.round++; s.first = (s.first + 1) % s.players.length; s.turn = s.first; startTurn(s);
  ev(s, null, `Round ${s.round}. ${CUBES[s.round - 1]} actions each.`, { round: s.round });
}
function gameEnd(s) {
  if (s.opts.oceania) for (const h of HABS) { const pts = rankPoints(s.players.map((p) => p.spent[h]), [5, 2]); s.players.forEach((p, i) => (p.nectarPts += pts[i])); }
  s.final = s.players.map((p) => tally(p, s));
  const best = Math.max(...s.final.map((t) => t.total));
  const top = s.players.map((p, i) => i).filter((i) => s.final[i].total === best);
  const food = Math.max(...top.map((i) => foodTotal(s.players[i])));
  s.winners = top.filter((i) => foodTotal(s.players[i]) === food);
  s.phase = "over"; s.q = [];
  ev(s, null, `Game over. ${s.winners.map((i) => s.players[i].name).join(" and ")} win${s.winners.length > 1 ? "" : "s"} with ${best} points.`);
}

/* ---------------- actions ---------------- */
const GAIN = { forest: "food", grassland: "eggs", wetland: "cards" };
// Can p pay for one more upgrade in this row? Upgrades cost a card, a food, an egg or a nectar (see MATS).
const canTrade = (s, p, hab) => matOf(s.opts)[hab].pay.some((k) => ({ card: p.hand.length, food: foodTotal(p), egg: eggTotal(p), nectar: p.food.n })[k] > 0);
function takeAction(s, pi, hab) {
  const p = s.players[pi], row = matOf(s.opts)[hab], space = row.spaces[Math.min(span(p.board[hab]), 5)];
  p.used++; p.cubes[hab]++;
  const steps = [];
  if (space.reset) steps.push({ p: pi, k: "reset", hab });
  for (let t = 0; t < space.trades; t++) steps.push({ p: pi, k: "trade", hab });
  steps.push({ p: pi, k: GAIN[hab], n: space.n, gain: true });
  steps.push({ p: pi, k: "pinkFire", kind: GAIN[hab] });
  for (let i = p.board[hab].length - 1; i >= 0; i--) if (BIRD[p.board[hab][i].id].color === "brown") steps.push({ p: pi, k: "power", hab, i });
  steps.push({ p: pi, k: "endTurn" });
  s.q.push(...steps);
  ev(s, pi, `went to the ${HAB[hab].name} to ${HAB[hab].action.toLowerCase()}.`);
}
// Play a bird. `extra` names the habitat a power allows (or true for any habitat): no action cube, no turn end.
function playBird(s, pi, a, extra, rng) {
  const p = s.players[pi], b = BIRD[a.bird];
  if (!b || !p.hand.includes(a.bird)) fail("That bird is not in your hand.");
  const hab = a.hab; if (!HABS.includes(hab) || !b.hab.includes(hab)) fail(`${b.name} cannot live in that habitat.`);
  if (typeof extra === "string" && hab !== extra) fail(`This bird must go in your ${HAB[extra].name}.`);
  const row = p.board[hab], [code, ...args] = (b.power ?? "").split(":"), wild = s.opts.oceania;
  const placed = { id: a.bird, eggs: 0, cache: 0, tuck: 0, pk: false };
  let at = row.length, white = true;
  if (a.onTop != null) {
    // Red Kite, Common Buzzard: free, on top of a bird, which becomes a tucked card.
    if (code !== "wOnTop") fail(`${b.name} cannot be played on top of another bird.`);
    const under = row[a.onTop]; if (!under) fail("Pick one of your birds in that habitat.");
    Object.assign(placed, { tuck: under.tuck + 1, wide: under.wide }); row[a.onTop] = placed; at = a.onTop; white = false;
    pinkTuck(s, pi, rng);
  } else {
    const replace = a.replace != null;
    if (replace && (code !== "wReplace" || hab !== HAB_SHORT[args[0]])) fail(`${b.name} cannot replace that bird.`);
    if (replace && !row[a.replace]) fail("Pick a bird to replace.");
    const width = code === "wSideways" ? 2 : 1, col = span(row);
    if (!replace && col + width > 5) fail(width > 1 ? `${b.name} needs two free spaces.` : "That habitat is full.");
    const eggCost = replace ? 0 : EGG_COST[col];
    if (eggTotal(p) < eggCost) fail(`That space costs ${eggCost} egg${eggCost > 1 ? "s" : ""}.`);
    const cost = a.pay ? { pay: a.pay, cards: 0 } : playCost(b, p.food, p.hand.length - 1, wild);
    if (!cost) fail(`Not enough food for ${b.name}.`);
    const have = { ...p.food }; for (const f of cost.pay) { if (!(have[f] > 0)) fail("You do not have that food."); have[f]--; }
    if (!cost.cards && !covers(b, cost.pay, wild)) fail("That food does not pay for this bird.");
    const take = [], from = a.eggsFrom ?? [];
    if (from.length && from.length !== eggCost) fail(`Choose ${eggCost} egg${eggCost > 1 ? "s" : ""} to pay.`);
    if (from.length) { const left = new Map(); for (const [h, i] of from) { const x = p.board[h]?.[i]; if (!x) fail("No bird there."); left.set(x, (left.get(x) ?? x.eggs) - 1); if (left.get(x) < 0) fail("Not enough eggs on that bird."); take.push(x); } }
    else { const pool = allBirds(p).map((o) => o.x); for (let k = 0; k < eggCost; k++) { const x = pool.filter((o) => o.eggs - take.filter((t) => t === o).length > 0).sort((u, v) => (v.eggs - take.filter((t) => t === v).length) - (u.eggs - take.filter((t) => t === u).length))[0]; take.push(x); } }
    for (const x of take) x.eggs--;
    p.food = have; p.spent[hab] += cost.pay.filter((f) => f === "n").length;
    if (cost.cards) { const paid = p.hand.filter((id) => id !== a.bird).slice(0, cost.cards); p.hand = p.hand.filter((id) => !paid.includes(id)); placed.tuck += paid.length; pinkTuck(s, pi, rng); }
    if (width > 1) placed.wide = true;
    if (replace) {
      s.discard.push(row[a.replace].id); row[a.replace] = placed; at = a.replace; white = false;
      const [, eggs, n, f] = args; placed.eggs = Math.min(+eggs, b.eggs); gainFood(p, f, +n);
    } else row.push(placed);
  }
  p.hand.splice(p.hand.indexOf(a.bird), 1);
  if (!extra) { p.used++; p.cubes.play++; }
  ev(s, pi, `played ${b.name} in the ${HAB[hab].name}${a.onTop != null ? " on top of another bird" : a.replace != null ? ", replacing a bird" : ""}.`, { bird: a.bird });
  const steps = [];
  if (white && b.color === "white") steps.push({ p: pi, k: "power", hab, i: at });
  steps.push({ p: pi, k: "pinkFire", kind: "play", hab, bird: a.bird });
  if (!extra) steps.push({ p: pi, k: "endTurn" });
  s.q.unshift(...steps);
}
const pinkTuck = (s, pi, rng) => pink(s, pi, "tuck", {}, rng);

// Drop prompts that can no longer be answered; resolve automatic steps.
function run(s, rng) {
  for (let guard = 0; guard < 500 && s.phase === "play"; guard++) {
    const it = s.q[0]; if (!it) return;
    const p = s.players[it.p];
    if (it.k === "power") { s.q.shift(); runPower(s, it.p, it.hab, it.i, rng); continue; }
    if (it.k === "pinkFire") { s.q.shift(); pink(s, it.p, it.kind, { ...it, gained: p.turnFood }, rng); continue; }
    if (it.k === "roundScore") { s.q.shift(); roundScore(s, rng); continue; }
    if (it.k === "gameEnd") { s.q.shift(); gameEnd(s); continue; }
    if (it.k === "endTurn") {
      if (p.endDiscard > 0 && p.hand.length) { s.q.unshift({ p: it.p, k: "card", n: Math.min(p.endDiscard, p.hand.length) }); p.endDiscard = 0; continue; }
      s.q.shift(); endTurn(s, rng); continue;
    }
    if (it.k === "food") {
      if (it.n <= 0) { s.q.shift(); continue; }
      if (!s.feeder.length) { refillFeeder(s, rng); ev(s, it.p, "rolled a fresh birdfeeder."); }
      if (it.only && !s.feeder.some((f) => f.split("/").some((k) => it.only.includes(k)))) { s.q.shift(); ev(s, it.p, `found no ${[...it.only].map(fname).join(" or ")} in the feeder.`); continue; }
      return;
    }
    if (it.k === "eggs" || it.k === "layOn") { if (it.n === 0 || !allBirds(p).some((o) => room(o.x) && (!it.only || it.only.some(([h, i]) => p.board[h][i] === o.x)))) { s.q.shift(); continue; } return; }
    if (it.k === "cards") { if (it.n <= 0 || (!s.tray.length && !s.deck.length && !s.discard.length)) { s.q.shift(); continue; } return; }
    if ((it.k === "tuck" || it.k === "card" || it.k === "playExtra") && !p.hand.length) { s.q.shift(); continue; }
    if (it.k === "trade" && !canTrade(s, p, it.hab)) { s.q.shift(); continue; }
    if (it.k === "reset" && !foodTotal(p)) { s.q.shift(); continue; }
    if (it.k === "foods" && !(it.only ? p.food[it.only] : foodTotal(p))) { s.q.shift(); continue; }
    if (it.k === "trayPick" && !s.tray.some((t) => !it.only || it.only.includes(t))) { s.q.shift(); continue; }
    if (it.k === "chooseFood" && it.n <= 0) { s.q.shift(); continue; }
    return;
  }
}

export function act(s, id, a, rng = Math.random) {
  const pi = idxOf(s, id); if (pi < 0) fail("You are not seated here.");
  const p = s.players[pi];
  switch (a?.type) {
    case "opts": {
      if (s.phase !== "lobby") fail("Options are locked once the game starts.");
      if (id !== s.host) fail("Only the host can change options.");
      for (const k of ["europe", "oceania", "promos"]) if (k in a) s.opts[k] = !!a[k];
      if (a.goals === "compete" || a.goals === "friendly") s.opts.goals = a.goals;
      return;
    }
    case "start": {
      if (id !== s.host) fail("Only the host can start.");
      if (s.phase !== "lobby") fail("The game has already started.");
      return begin(s, rng);
    }
    case "setup": {
      if (s.phase !== "setup" || !p.setup) fail("Setup is over.");
      if (p.setup.done) fail("You have already chosen.");
      finishSetup(s, p, a); p.setup.done = true;
      ev(s, pi, "is ready.");
      if (s.players.every((q) => q.setup.done)) { startPlay(s); startTurn(s); }
      return;
    }
    case "rematch": {
      if (s.phase !== "over") fail("The game is still going.");
      if (id !== s.host) fail("Only the host can start a rematch.");
      s.phase = "lobby"; s.players = s.players.map((q, i) => newPlayer(q.id, q.name, i)); s.q = []; s.after = []; s.final = null; s.winners = null; s.round = 0;
      ev(s, null, "Back to the lobby for a rematch."); return;
    }
  }
  if (s.phase !== "play") fail("The game is not in play.");
  const it = s.q[0];
  if (!it) {
    if (s.turn !== pi) fail("It is not your turn.");
    if (a.type === "play") playBird(s, pi, a, null, rng);
    else if (a.type === "action" && HABS.includes(a.hab)) takeAction(s, pi, a.hab);
    else fail("Choose an action.");
    return run(s, rng);
  }
  if (it.p !== pi) fail(`Waiting for ${s.players[it.p].name}.`);
  if (!answerPower(s, pi, p, it, a, rng)) answer(s, pi, p, it, a, rng);
  run(s, rng);
}

function answer(s, pi, p, it, a, rng) {
  const skip = a.type === "skip";
  switch (it.k) {
    case "trade": {
      if (skip) { s.q.shift(); return; }
      const pay = matOf(s.opts)[it.hab].pay;
      if (a.card != null && pay.includes("card")) { const i = p.hand.indexOf(a.card); if (i < 0) fail("Pick a card from your hand."); s.discard.push(p.hand.splice(i, 1)[0]); }
      else if (a.food != null && (pay.includes("food") || (pay.includes("nectar") && a.food === "n"))) { if (!(p.food[a.food] > 0)) fail("Pick a food you have."); p.food[a.food]--; if (a.food === "n") p.spent[it.hab]++; }
      else if (a.hab != null && pay.includes("egg")) { const x = p.board[a.hab]?.[a.i]; if (!x?.eggs) fail("Pick a bird with an egg."); x.eggs--; }
      else fail(`Pay with ${pay.join(" or ")}.`);
      s.q.shift();
      const gain = s.q.find((q) => q.p === pi && q.k === GAIN[it.hab] && q.gain); if (gain) gain.n++;
      ev(s, pi, `traded for 1 more ${{ forest: "food", grassland: "egg", wetland: "card" }[it.hab]}.`); return;
    }
    case "reset": {
      s.q.shift(); if (skip) return;
      if (!(p.food[a.f] > 0)) fail("Pick a food you have."); p.food[a.f]--; if (a.f === "n") p.spent[it.hab]++;
      if (it.hab === "forest") { refillFeeder(s, rng); ev(s, pi, "reset the birdfeeder."); } else { resetTray(s, rng); ev(s, pi, "reset the bird tray."); }
      return;
    }
    case "food": {
      if (a.type === "reroll") { if (!feederSame(s)) fail("You can reroll only when every die shows the same food."); refillFeeder(s, rng); ev(s, pi, "rerolled the birdfeeder."); return; }
      const face = s.feeder[a.i]; if (!face) fail("Pick a die in the feeder.");
      const opts = face.split("/").filter((k) => !it.only || it.only.includes(k)); if (!opts.length) fail(`Pick a die showing ${[...it.only].map(fname).join(" or ")}.`);
      const f = opts.includes(a.f) ? a.f : opts[0];
      s.feeder.splice(a.i, 1); it.n--;
      const x = it.cache && p.board[it.hab]?.[it.i];
      if (x) { x.cache++; ev(s, pi, `${nm(x.id)}: cached 1 ${fname(f)}.`); } else { gainFood(p, f); ev(s, pi, `took 1 ${fname(f)}.`); }
      return;
    }
    case "eggs": case "layOn": {
      if (skip) { s.q.shift(); return; }
      const x = p.board[a.hab]?.[a.i]; if (!x) fail("Pick one of your birds."); if (!room(x)) fail(`${nm(x.id)} has no room.`);
      if (it.only && !it.only.some(([h, i]) => h === a.hab && i === a.i)) fail("Pick a bird next to this one.");
      x.eggs++; if (it.k === "layOn") { s.q.shift(); ev(s, pi, `laid 1 egg on ${nm(x.id)}.`); return; }
      if (--it.n <= 0) { s.q.shift(); ev(s, pi, "finished laying eggs."); }
      return;
    }
    case "cards": {
      let c;
      if (a.from === "deck") { c = draw(s, rng); if (!c) fail("The deck is empty."); }
      else { c = s.tray[a.from]; if (!c) fail("Pick a card in the tray."); s.tray.splice(a.from, 1); }
      p.hand.push(c); it.n--; ev(s, pi, a.from === "deck" ? "drew from the deck." : `took ${nm(c)} from the tray.`);
      if (it.n <= 0) s.q.shift(); return;
    }
    case "chooseFood": {
      const ok = it.only ? [...it.only] : [...BASE_FOODS, ...(s.opts.oceania ? ["n"] : [])];
      if (!ok.includes(a.f) || a.f === it.not) fail("Pick one of the foods shown.");
      if (it.all) { for (const q of s.players) gainFood(q, a.f); ev(s, pi, `named ${fname(a.f)}: every player gained 1.`); }
      else { gainFood(p, a.f); ev(s, pi, `gained 1 ${fname(a.f)}.`); }
      it.n--; return;
    }
    case "playExtra": {
      s.q.shift(); if (skip) return;
      playBird(s, pi, { ...a, hab: it.target ?? a.hab }, it.target ?? true, rng); return;
    }
    case "bonusPick": {
      if (!it.opts.includes(a.id)) fail("Pick one of the bonus cards shown.");
      p.bonus.push(a.id); it.opts = it.opts.filter((o) => o !== a.id); it.keep = (it.keep ?? 1) - 1;
      if (it.keep <= 0 || !it.opts.length) { s.q.shift(); s.bonusDeck.unshift(...it.opts); }
      ev(s, pi, "kept a new bonus card."); return;
    }
    default: fail("Nothing to answer.");
  }
}

/* ---------------- view ---------------- */
export function waitingOn(s) {
  if (s.phase === "setup") return s.players.find((p) => !p.setup?.done)?.id ?? null;
  if (s.phase !== "play") return null;
  const it = s.q[0]; return s.players[it ? it.p : s.turn]?.id ?? null;
}
export function view(s, id, online = []) {
  const me = idxOf(s, id);
  const it = s.q[0];
  const prompt = s.phase === "play" ? (it ? (it.p === me ? it : { k: "wait", p: it.p }) : s.turn === me ? { k: "act" } : { k: "wait", p: s.turn }) : null;
  return {
    code: s.code, phase: s.phase, opts: s.opts, me, isHost: s.host === id, host: idxOf(s, s.host),
    round: s.round, first: s.first, turn: s.turn, cubes: CUBES[s.round - 1] ?? 0,
    tray: s.tray, feeder: s.feeder, deck: s.deck.length, goals: s.goals, goalCounts: s.goalCounts, prompt,
    canReroll: feederSame(s) || !s.feeder.length,
    players: s.players.map((p, i) => ({
      name: p.name, color: p.color, online: online.includes(p.id), food: p.food, board: p.board, cubes: p.cubes, used: p.used,
      goalPts: p.goalPts, spent: p.spent, handCount: p.hand.length, bonusCount: p.bonus.length,
      hand: i === me ? p.hand : null, bonus: i === me || s.phase === "over" ? p.bonus : null,
      setup: i === me && p.setup ? p.setup : p.setup ? { done: p.setup.done } : null,
      score: tally(p, s).total - (s.phase === "over" ? 0 : tally(p, s).bonus),
    })),
    final: s.final, winners: s.winners, events: s.events.slice(-60), seq: s.seq,
  };
}

// Settle the queue after a power runs outside a turn (tests drive powers directly).
export { run as settle };
