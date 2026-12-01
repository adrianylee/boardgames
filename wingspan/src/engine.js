// Featherfield: authoritative rules engine. Pure functions over plain JSON.
// Turn flow is a queue (s.q) of steps. Automatic steps resolve at once; prompt steps wait for
// the named player's answer. The room calls act() for every message and then sends view().
import { BIRD, BIRDS, HAB, HABS, EGG_COST, CUBES, BONUS, GOALS, GOAL_BY, GOAL_PTS, BASE_FOODS, HAB_SHORT,
  matOf, inDeck, covers, playCost, cachedFood, rankPoints, tally } from "../public/rules.js";
import { fail, shuffle, ev, nm, fname, allBirds, span, room, eggTotal, foodTotal, gainFood, draw, drawTo, refillFeeder, feederSame, refillTray, resetTray,
  cacheTotal, hasFood, payFood, takeCached, turnsIn, dropBonus } from "./table.js";
import { pink, runPower, answerPower, later, doStep } from "./powers.js";
export { shuffle };
export { botMoves } from "./bot.js";

const SEATS = ["#c0884a", "#3f7fb5", "#b8564a", "#5f8f5a", "#8a5aa8"];
const emptyFood = () => ({ w: 0, s: 0, f: 0, b: 0, m: 0, n: 0 });
const newPlayer = (id, name, n) => ({ id, name, color: SEATS[n], hand: [], bonus: [], food: emptyFood(), board: { forest: [], grassland: [], wetland: [] },
  cubes: { forest: 0, grassland: 0, wetland: 0, play: 0 }, used: 0, goalPts: [], spent: { forest: 0, grassland: 0, wetland: 0 }, nectarPts: 0, setup: null, turnFood: [], endDiscard: 0, gains: [], cached: 0 });
const idxOf = (s, id) => s.players.findIndex((p) => p.id === id);

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", opts: { europe: true, oceania: true, promos: true, goals: "compete" }, players: [newPlayer(id, name, 0)],
    deck: [], discard: [], tray: [], bonusDeck: [], bonusDiscard: [], shared: [], goalGone: [], feeder: [], dice: "base", goals: [], goalCounts: [], round: 0, first: 0, turn: 0, q: [], after: [], seq: 0, events: [], final: null, winners: null };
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
  s.goalCounts = []; s.after = []; s.pend = []; s.bonusDiscard = []; s.shared = []; s.goalGone = []; s.hunts = 0; s.ending = false;
  s.dice = s.opts.oceania ? "oceania" : "base";
  refillFeeder(s, rng); s.tray = []; refillTray(s, rng);
  s.first = Math.floor(rng() * s.players.length);
  s.players = s.players.map((p, i) => ({ ...newPlayer(p.id, p.name, i), ...(p.bot ? { bot: p.bot } : {}), setup: { birds: [draw(s, rng), draw(s, rng), draw(s, rng), draw(s, rng), draw(s, rng)], bonus: [s.bonusDeck.pop(), s.bonusDeck.pop()], done: false } }));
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
    dropBonus(s, ...p.setup.bonus.filter((b) => !p.bonus.includes(b)));
    if (s.opts.oceania) p.food.n = 1;
    p.setup = null;
  }
  s.phase = "play"; s.round = 1; s.turn = s.first; s.didReset = false;
  ev(s, null, `Round 1. ${CUBES[0]} actions each.`, { round: 1 });
}

/* ---------------- turn flow ---------------- */
// s.inTurn is false between the last turn of a round and the first of the next (round-end and game-end powers).
function startTurn(s) { const p = s.players[s.turn]; for (const { x } of allBirds(p)) x.pk = false; p.turnFood = []; p.endDiscard = 0; s.inTurn = true; }
function endTurn(s, rng) {
  refillTray(s, rng);
  const cubes = turnsIn(s), n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (s.turn + k) % n;
    if (s.players[i].used < cubes) { s.turn = i; startTurn(s); return; }
  }
  // Round over: round-end powers (which may ask questions), then scoring.
  s.inTurn = false;
  s.players.forEach((p, pi) => { for (const { x, h, i } of allBirds(p)) if (BIRD[x.id].color === "teal") s.q.push({ p: pi, k: "power", hab: h, i }); });
  s.q.push({ p: s.turn, k: "roundScore" });
}
function roundScore(s, rng) {
  if (s.opts.oceania) for (const p of s.players) if (p.food.n) { ev(s, idxOf(s, p.id), `lost ${p.food.n} unspent nectar.`); p.food.n = 0; }
  // A goal tile cached on a bird (Daurian Jackdaw) is gone: nobody scores this round's goal.
  const goal = GOAL_BY[s.goals[s.round - 1]], gone = (s.goalGone ?? []).includes(s.round), counts = s.players.map((p) => (gone ? 0 : goal.f(p)));
  const pts = s.opts.goals === "friendly" ? counts.map((c) => Math.min(c, 5)) : rankPoints(counts, GOAL_PTS[s.round - 1]);
  s.players.forEach((p, i) => p.goalPts.push(pts[i]));
  s.goalCounts.push({ counts, pts, ...(gone ? { gone } : {}) });
  ev(s, null, gone ? `Round ${s.round} has no goal: its tile was cached on a bird.` : `Round ${s.round} goal (${goal.text}) scored.`, { goal: s.round });
  for (const p of s.players) { p.used = 0; p.cubes = { forest: 0, grassland: 0, wetland: 0, play: p.cubes.play }; }
  resetTray(s, rng);
  if (s.round >= 4) {
    // Game-end powers may ask questions, so they queue before final scoring.
    s.ending = true;
    s.players.forEach((p, pi) => { for (const { x, h, i } of allBirds(p)) if (BIRD[x.id].color === "yellow") s.q.push({ p: pi, k: "power", hab: h, i }); });
    s.q.push({ p: s.turn, k: "gameEnd" });
    return;
  }
  for (const p of s.players) p.cubes.play = 0;
  s.round++; s.first = (s.first + 1) % s.players.length; s.turn = s.first; startTurn(s);
  ev(s, null, `Round ${s.round}. ${turnsIn(s)} actions each.`, { round: s.round });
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
const canTrade = (s, p, hab) => matOf(s.opts)[hab].pay.some((k) => ({ card: p.hand.length, food: +hasFood(p, null, "mat"), egg: eggTotal(p), nectar: p.food.n })[k] > 0);
// The steps of a habitat's action: upgrades, the gain, the pink trigger, then brown powers from right to left.
function actionSteps(s, pi, hab) {
  const p = s.players[pi], row = matOf(s.opts)[hab], space = row.spaces[Math.min(span(p.board[hab]), 5)];
  const steps = [];
  if (space.reset) steps.push({ p: pi, k: "reset", hab });
  for (let t = 0; t < space.trades; t++) steps.push({ p: pi, k: "trade", hab });
  steps.push({ p: pi, k: GAIN[hab], n: space.n, gain: true });
  steps.push({ p: pi, k: "pinkFire", kind: GAIN[hab] });
  for (let i = p.board[hab].length - 1; i >= 0; i--) if (BIRD[p.board[hab][i].id].color === "brown") steps.push({ p: pi, k: "power", hab, i });
  return steps;
}
function takeAction(s, pi, hab) {
  const p = s.players[pi];
  p.used++; p.cubes[hab]++;
  s.q.push(...actionSteps(s, pi, hab), { p: pi, k: "endTurn" });
  ev(s, pi, `went to the ${HAB[hab].name} to ${HAB[hab].action.toLowerCase()}.`);
}
// Play a bird. `extra` is the playExtra prompt when a power allows the play: no action cube, no turn end. It may name
// a habitat (target), take the bird from the tray (from: "tray") or from set-aside cards (cards), lower the egg cost
// (eggOff, noEgg) or waive every cost (free), and name a group FX to run once the bird and its power are done (then).
function playBird(s, pi, a, extra, rng) {
  const p = s.players[pi], b = BIRD[a.bird];
  const pool = extra?.cards ?? (extra?.from === "tray" ? s.tray : p.hand);
  if (!b || !pool.includes(a.bird)) fail(extra?.cards ? "Pick one of the cards drawn." : extra?.from === "tray" ? "That bird is not in the tray." : "That bird is not in your hand.");
  const hab = a.hab; if (!HABS.includes(hab) || !b.hab.includes(hab)) fail(`${b.name} cannot live in that habitat.`);
  if (extra?.target && hab !== extra.target) fail(`This bird must go in your ${HAB[extra.target].name}.`);
  const others = p.hand.length - (pool === p.hand ? 1 : 0);
  let paid = [];
  const row = p.board[hab], [code, ...args] = (b.power ?? "").split(":"), wild = s.opts.oceania;
  const placed = { id: a.bird, eggs: 0, cache: 0, tuck: 0, pk: false };
  let at = row.length, white = true;
  if (a.onTop != null) {
    // Red Kite, Common Buzzard: free, on top of a bird, which becomes a tucked card.
    if (code !== "wOnTop") fail(`${b.name} cannot be played on top of another bird.`);
    const under = row[a.onTop]; if (!under) fail("Pick one of your birds in that habitat.");
    Object.assign(placed, { tuck: under.tuck + 1, wide: under.wide }); row[a.onTop] = placed; at = a.onTop; white = false;
    pinkTuck(s, pi, placed, rng);
  } else {
    const replace = a.replace != null;
    if (replace && (code !== "wReplace" || hab !== HAB_SHORT[args[0]])) fail(`${b.name} cannot replace that bird.`);
    if (replace && !row[a.replace]) fail("Pick a bird to replace.");
    const width = code === "wSideways" ? 2 : 1, col = span(row);
    if (!replace && col + width > 5) fail(width > 1 ? `${b.name} needs two free spaces.` : "That habitat is full.");
    const eggCost = replace || extra?.free || extra?.noEgg ? 0 : Math.max(0, EGG_COST[col] - (extra?.eggOff ?? 0));
    if (eggTotal(p) < eggCost) fail(`That space costs ${eggCost} egg${eggCost > 1 ? "s" : ""}.`);
    const cost = extra?.free ? { pay: [], cards: 0, cached: [] } : a.pay ? { pay: a.pay, cards: 0, cached: [] } : playCost(b, p.food, others, wild, cachedFood(p, "play"), !!a.cacheFirst);
    if (!cost) fail(`Not enough food for ${b.name}.`);
    const have = { ...p.food }; for (const f of cost.pay) { if (!(have[f] > 0)) fail("You do not have that food."); have[f]--; }
    paid = [...cost.pay, ...cost.cached.map((t) => t.f)];
    if (!extra?.free && !cost.cards && !covers(b, paid, wild)) fail("That food does not pay for this bird.");
    const take = [], from = a.eggsFrom ?? [];
    if (from.length && from.length !== eggCost) fail(`Choose ${eggCost} egg${eggCost > 1 ? "s" : ""} to pay.`);
    if (from.length) { const left = new Map(); for (const [h, i] of from) { const x = p.board[h]?.[i]; if (!x) fail("No bird there."); left.set(x, (left.get(x) ?? x.eggs) - 1); if (left.get(x) < 0) fail("Not enough eggs on that bird."); take.push(x); } }
    else { const pool = allBirds(p).map((o) => o.x); for (let k = 0; k < eggCost; k++) { const x = pool.filter((o) => o.eggs - take.filter((t) => t === o).length > 0).sort((u, v) => (v.eggs - take.filter((t) => t === v).length) - (u.eggs - take.filter((t) => t === u).length))[0]; take.push(x); } }
    for (const x of take) x.eggs--;
    p.food = have; p.spent[hab] += cost.pay.filter((f) => f === "n").length;
    for (const t of cost.cached) takeCached(p, t);
    if (cost.cached.length) ev(s, pi, `spent ${cost.cached.length} cached food.`);
    if (cost.cards) { const cards = p.hand.filter((id) => id !== a.bird).slice(0, cost.cards); p.hand = p.hand.filter((id) => !cards.includes(id)); placed.tuck += cards.length; pinkTuck(s, pi, placed, rng); }
    if (width > 1) placed.wide = true;
    if (replace) {
      s.discard.push(row[a.replace].id); row[a.replace] = placed; at = a.replace; white = false;
      const [, eggs, n, f] = args; placed.eggs = Math.min(+eggs, b.eggs); gainFood(p, f, +n);
    } else row.push(placed);
  }
  pool.splice(pool.indexOf(a.bird), 1);
  if (extra?.cards) s.discard.push(...extra.cards);
  if (!extra) { p.used++; p.cubes.play++; }
  ev(s, pi, `played ${b.name} in the ${HAB[hab].name}${a.onTop != null ? " on top of another bird" : a.replace != null ? ", replacing a bird" : ""}.`, { bird: a.bird });
  const steps = [];
  // A bird played by a game-end power (Gould's Finch, Grey-Headed Mannikin, Magpie-Lark) may use its
  // when-played or game-end power; the player chooses.
  if (s.ending && ((white && b.color === "white") || b.color === "yellow")) steps.push({ p: pi, k: "pick", fx: "usePower", hab, i: at, optional: true, opts: [{ v: "yes", label: `Use ${b.name}'s power` }] });
  else if (white && b.color === "white") steps.push({ p: pi, k: "power", hab, i: at, cube: !extra });
  steps.push({ p: pi, k: "pinkFire", kind: "play", hab, bird: a.bird });
  if (extra?.then) steps.push({ ...extra, k: "do", fx: extra.then, bird: a.bird, at: [hab, at], paid });
  if (!extra) steps.push({ p: pi, k: "endTurn" });
  s.q.unshift(...steps);
}
const pinkTuck = (s, pi, x, rng) => pink(s, pi, "tuck", { bird: x.id }, rng);

// Pink powers that watch what happens, not which action was taken: food gained, food cached, birdfeeder reset.
// `by` is the player acting when no turn is running. Returns true when anything fired or a pink prompt was queued.
function sweep(s, by, rng) {
  let any = false;
  for (let guard = 0; guard < 20; guard++) {
    let fired = false;
    s.players.forEach((p, pi) => {
      if (p.gains?.length) { const gained = p.gains; p.gains = []; pink(s, pi, "gain", { gained }, rng); fired = true; }
      const c = cacheTotal(p); if (c > (p.cached ?? 0)) { p.cached = c; pink(s, pi, "cache", {}, rng); fired = true; } else p.cached = c;
    });
    if (s.didReset) { s.didReset = false; pink(s, s.inTurn !== false ? s.turn : by, "reset", {}, rng); fired = true; }
    if (s.pend?.length) { s.q.unshift(...s.pend.splice(0)); fired = true; }
    if (!fired) break; any = true;
  }
  return any;
}

// Drop prompts that can no longer be answered; resolve automatic steps.
function run(s, rng, by) {
  for (let guard = 0; guard < 500 && s.phase === "play"; guard++) {
    sweep(s, by, rng);
    const it = s.q[0]; if (!it) return;
    by = it.p;
    if (step(s, it, rng)) continue;
    if (!sweep(s, by, rng)) return;
  }
}
// Resolve the step at the front of the queue. Returns false when it is a prompt that waits for its player.
function step(s, it, rng) {
  const p = s.players[it.p], drop = () => { s.q.shift(); return true; };
  if (it.k === "power") { s.q.shift(); runPower(s, it.p, it.hab, it.i, rng, undefined, it); return true; }
  if (it.k === "do") { s.q.shift(); doStep(s, it, rng); return true; }
  if (it.k === "habitat") { s.q.shift(); s.q.unshift(...actionSteps(s, it.p, it.hab)); ev(s, it.p, `took the ${HAB[it.hab].name} action: ${HAB[it.hab].action.toLowerCase()}.`); return true; }
  if (it.k === "pinkFire") { s.q.shift(); pink(s, it.p, it.kind, { ...it, gained: p.turnFood }, rng); return true; }
  if (it.k === "endTurn" || it.k === "roundScore" || it.k === "gameEnd") {
    if (it.k === "endTurn" && p.endDiscard > 0 && p.hand.length) { s.q.unshift({ p: it.p, k: "card", n: Math.min(p.endDiscard, p.hand.length) }); p.endDiscard = 0; return true; }
    // "At the end of their turn" effects, one at a time: each may ask its owner a question.
    if (s.after.length) { later(s, s.after.shift(), rng); return true; }
    s.q.shift(); (it.k === "endTurn" ? endTurn : it.k === "roundScore" ? roundScore : gameEnd)(s, rng); return true;
  }
  if (it.k === "food") {
    if (it.n <= 0) return drop();
    if (!s.feeder.length) { refillFeeder(s, rng); ev(s, it.p, "rolled a fresh birdfeeder."); }
    if (it.only && !s.feeder.some((f) => f.split("/").some((k) => it.only.includes(k)))) { ev(s, it.p, `found no ${[...it.only].map(fname).join(" or ")} in the feeder.`); return drop(); }
    return false;
  }
  if (it.k === "eggs" || it.k === "layOn") return it.n === 0 || !allBirds(p).some((o) => room(o.x) && (!it.only || it.only.some(([h, i]) => p.board[h][i] === o.x))) ? drop() : false;
  if (it.k === "cards") return it.n <= 0 || (!s.tray.length && !s.deck.length && !s.discard.length) ? drop() : false;
  if (it.k === "tuck" && !p.hand.some((c) => !it.only || it.only.includes(c))) return drop();
  if (it.k === "card" && !p.hand.length) return drop();
  if (it.k === "playExtra" && !(it.cards ?? (it.from === "tray" ? s.tray : p.hand)).length) return drop();
  if (it.k === "trade" && !canTrade(s, p, it.hab)) return drop();
  if (it.k === "reset" && !hasFood(p, null, "mat")) return drop();
  if (it.k === "foods" && !hasFood(p, it.only, it.supply ? null : "power")) return drop();
  if (it.k === "trayPick" && !s.tray.some((t) => !it.only || it.only.includes(t))) return drop();
  if (it.k === "chooseFood" && it.n <= 0) return drop();
  return false;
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
      s.phase = "lobby"; s.players = s.players.map((q, i) => ({ ...newPlayer(q.id, q.name, i), ...(q.bot ? { bot: q.bot } : {}) })); s.q = []; s.after = []; s.final = null; s.winners = null; s.round = 0;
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
    return run(s, rng, pi);
  }
  if (it.p !== pi) fail(`Waiting for ${s.players[it.p].name}.`);
  if (!answerPower(s, pi, p, it, a, rng)) answer(s, pi, p, it, a, rng);
  run(s, rng, pi);
}

function answer(s, pi, p, it, a, rng) {
  const skip = a.type === "skip";
  switch (it.k) {
    case "trade": {
      if (skip) { s.q.shift(); return; }
      const pay = matOf(s.opts)[it.hab].pay;
      let up;
      if (a.card != null && pay.includes("card")) { const i = p.hand.indexOf(a.card); if (i < 0) fail("Pick a card from your hand."); s.discard.push(p.hand.splice(i, 1)[0]); up = { what: "card", card: a.card }; }
      else if (a.food != null && (pay.includes("food") || (pay.includes("nectar") && a.food === "n"))) { payFood(p, a.food, "mat", a.from); if (a.food === "n") p.spent[it.hab]++; up = { what: "food", f: a.food }; }
      else if (a.hab != null && pay.includes("egg")) { const x = p.board[a.hab]?.[a.i]; if (!x?.eggs) fail("Pick a bird with an egg."); x.eggs--; up = { what: "egg" }; }
      else fail(`Pay with ${pay.join(" or ")}.`);
      s.q.shift(); pink(s, pi, "upgrade", up, rng);
      const gain = s.q.find((q) => q.p === pi && q.k === GAIN[it.hab] && q.gain); if (gain) gain.n++;
      ev(s, pi, `traded for 1 more ${{ forest: "food", grassland: "egg", wetland: "card" }[it.hab]}.`); return;
    }
    case "reset": {
      s.q.shift(); if (skip) return;
      payFood(p, a.f, "mat", a.from); if (a.f === "n") p.spent[it.hab]++;
      pink(s, pi, "upgrade", { what: "food", f: a.f }, rng);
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
      // With `fx`, FX[fx](ctx, it, got) runs after the last draw; it.got lists the cards drawn.
      p.hand.push(c); it.n--; it.got?.push(c); ev(s, pi, a.from === "deck" ? "drew from the deck." : `took ${nm(c)} from the tray.`);
      if (it.n <= 0) { s.q.shift(); if (it.fx) doStep(s, { ...it, v: it.got }, rng); } return;
    }
    case "chooseFood": {
      const ok = it.only ? [...it.only] : [...BASE_FOODS, ...(s.opts.oceania ? ["n"] : [])];
      if (!ok.includes(a.f) || a.f === it.not) fail("Pick one of the foods shown.");
      if (it.all) { for (const q of s.players) gainFood(q, a.f); ev(s, pi, `named ${fname(a.f)}: every player gained 1.`); }
      else { gainFood(p, a.f); ev(s, pi, `gained 1 ${fname(a.f)}.`); }
      it.n--; return;
    }
    case "playExtra": {
      if (skip) { s.q.shift(); if (it.cards) s.discard.push(...it.cards); return; }
      const pre = s.q.shift(); try { playBird(s, pi, { ...a, hab: it.target ?? a.hab }, it, rng); } catch (e) { s.q.unshift(pre); throw e; }
      return;
    }
    case "bonusPick": {
      if (!it.opts.includes(a.id)) fail("Pick one of the bonus cards shown.");
      p.bonus.push(a.id); it.opts = it.opts.filter((o) => o !== a.id); it.keep = (it.keep ?? 1) - 1;
      if (it.keep <= 0 || !it.opts.length) { s.q.shift(); dropBonus(s, ...it.opts); }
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
    round: s.round, first: s.first, turn: s.turn, cubes: turnsIn(s), shared: s.shared ?? [],
    tray: s.tray, feeder: s.feeder, deck: s.deck.length, goals: s.goals, goalCounts: s.goalCounts, prompt,
    canReroll: feederSame(s) || !s.feeder.length,
    players: s.players.map((p, i) => ({
      name: p.name, color: p.color, online: online.includes(p.id), food: p.food, board: p.board, cubes: p.cubes, used: p.used,
      goalPts: p.goalPts, spent: p.spent, handCount: p.hand.length, bonusCount: p.bonus.length,
      hand: i === me ? p.hand : null, bonus: i === me || s.phase === "over" ? p.bonus : null,
      setup: i === me && p.setup ? p.setup : p.setup ? { done: p.setup.done } : null,
      score: tally(p, s).total - (s.phase === "over" ? 0 : tally(p, s).bonus),
    })),
    final: s.final, winners: s.winners, events: s.events.slice(-60), seq: s.seq, rolls: s.rolls ?? [], serverNow: Date.now(),
  };
}

// Resolve whatever is queued up to the next question. For tools and tests that queue steps by hand.
export const settle = (s, rng = Math.random) => run(s, rng, s.turn);

// Party stats: every player is their own side, placed by final total; the engine's winners (food tie-break) share 1st.
export function result(s) {
  if (s.phase !== "over") return null;
  const place = (i) => (s.winners.includes(i) ? 1 : Math.max(2, 1 + s.final.filter((t) => t.total > s.final[i].total).length));
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: place(i) })), scores: Object.fromEntries(s.players.map((p, i) => [p.id, s.final[i].total])) };
}
