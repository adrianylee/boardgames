// Featherfield: authoritative rules engine. Pure functions over plain JSON.
// Turn flow is a queue (s.q) of steps. Automatic steps resolve at once; prompt steps wait for
// the named player's answer. The room calls act() for every message and then sends view().
import { BIRD, BIRDS, HAB, HABS, TRADE_AT, EGG_COST, CUBES, DICE, BONUS, BONUS_BY, GOALS, GOAL_BY, GOAL_PTS, BASE_FOODS, FOOD, HAB_SHORT, NEST_SHORT,
  powerColor, covers, autoPay, rankPoints, tally } from "../public/rules.js";

const SEATS = ["#c0884a", "#3f7fb5", "#b8564a", "#5f8f5a", "#8a5aa8"];
const fail = (m) => { throw Error(m); };
export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
const emptyFood = () => ({ w: 0, s: 0, f: 0, b: 0, m: 0, n: 0 });
const newPlayer = (id, name, n) => ({ id, name, color: SEATS[n], hand: [], bonus: [], food: emptyFood(), board: { forest: [], grassland: [], wetland: [] },
  cubes: { forest: 0, grassland: 0, wetland: 0, play: 0 }, used: 0, goalPts: [], spent: { forest: 0, grassland: 0, wetland: 0 }, nectarPts: 0, setup: null });
const ev = (s, p, msg, extra = {}) => { s.events.push({ seq: ++s.seq, p, msg, ...extra }); if (s.events.length > 120) s.events.splice(0, s.events.length - 120); };
const nm = (id) => BIRD[id].name;
const fname = (k) => FOOD[k].name.toLowerCase();

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", opts: { europe: true, oceania: false, goals: "compete" }, players: [newPlayer(id, name, 0)],
    deck: [], discard: [], tray: [], bonusDeck: [], feeder: [], dice: "base", goals: [], goalCounts: [], round: 0, first: 0, turn: 0, q: [], seq: 0, events: [], final: null, winners: null };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= 5) fail("This table is full (5 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push(newPlayer(id, name, s.players.length));
}

/* ---------------- helpers ---------------- */
const allBirds = (p) => HABS.flatMap((h) => p.board[h].map((x, i) => ({ x, h, i })));
const room = (x) => x.eggs < BIRD[x.id].eggs;
const nestOk = (x, n) => BIRD[x.id].nest === (NEST_SHORT[n] ?? n) || BIRD[x.id].nest === "any";
const eggTotal = (p) => allBirds(p).reduce((a, { x }) => a + x.eggs, 0);
const foodTotal = (p) => Object.values(p.food).reduce((a, n) => a + n, 0);
function draw(s, rng) {
  if (!s.deck.length) { s.deck = shuffle(s.discard, rng); s.discard = []; }
  return s.deck.pop() ?? null;
}
function drawTo(s, p, n, rng) { let k = 0; for (; k < n; k++) { const c = draw(s, rng); if (!c) break; p.hand.push(c); } return k; }
const roll = (s, rng) => { const faces = DICE[s.dice]; return faces[Math.floor(rng() * faces.length)]; };
function refillFeeder(s, rng) { s.feeder = Array.from({ length: 5 }, () => roll(s, rng)); }
const feederSame = (s) => s.feeder.length > 0 && s.feeder.every((f) => f === s.feeder[0]);
function refillTray(s, rng) { while (s.tray.length < 3) { const c = draw(s, rng); if (!c) break; s.tray.push(c); } }
const idxOf = (s, id) => s.players.findIndex((p) => p.id === id);

/* ---------------- lobby & setup ---------------- */
function begin(s, rng) {
  const sets = ["b", ...(s.opts.europe ? ["e"] : []), ...(s.opts.oceania ? ["o"] : [])];
  s.deck = shuffle(BIRDS.filter((b) => sets.includes(b.set)).map((b) => b.id), rng); s.discard = [];
  s.bonusDeck = shuffle(BONUS.filter((b) => sets.includes(b.set)).map((b) => b.id), rng);
  s.goals = shuffle(GOALS.filter((g) => sets.includes(g.set)).map((g) => g.id), rng).slice(0, 4);
  s.goalCounts = [];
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
  return true;
}
function startPlay(s, rng) {
  for (const p of s.players) {
    const drop = p.setup.birds.filter((id) => !p.hand.includes(id)); s.discard.push(...drop);
    s.bonusDeck.unshift(...p.setup.bonus.filter((b) => !p.bonus.includes(b)));
    if (s.opts.oceania) p.food.n = 1;
    p.setup = null;
  }
  s.phase = "play"; s.round = 1; s.turn = s.first;
  ev(s, null, `Round 1. ${CUBES[0]} actions each.`, { round: 1 });
}

/* ---------------- turn flow ---------------- */
function startTurn(s) { const p = s.players[s.turn]; for (const { x } of allBirds(p)) x.pk = false; }
function endTurn(s, rng) {
  refillTray(s, rng);
  const cubes = CUBES[s.round - 1], n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (s.turn + k) % n;
    if (s.players[i].used < cubes) { s.turn = i; startTurn(s); return; }
  }
  roundEnd(s, rng);
}
function roundEnd(s, rng) {
  // Round-end powers, nectar wash-out, goal scoring, then the next round.
  s.players.forEach((p, pi) => { for (const { x, h, i } of allBirds(p)) if (powerColor(BIRD[x.id].power) === "teal") runPower(s, pi, h, i, rng, true); });
  if (s.opts.oceania) for (const p of s.players) if (p.food.n) { ev(s, idxOf(s, p.id), `lost ${p.food.n} unspent nectar.`); p.food.n = 0; }
  const goal = GOAL_BY[s.goals[s.round - 1]], counts = s.players.map((p) => goal.f(p));
  const pts = s.opts.goals === "friendly" ? counts.map((c) => Math.min(c, 5)) : rankPoints(counts, GOAL_PTS[s.round - 1]);
  s.players.forEach((p, i) => p.goalPts.push(pts[i]));
  s.goalCounts.push({ counts, pts });
  ev(s, null, `Round ${s.round} goal (${goal.text}) scored.`, { goal: s.round });
  for (const p of s.players) { p.used = 0; p.cubes = { forest: 0, grassland: 0, wetland: 0, play: p.cubes.play }; }
  s.discard.push(...s.tray); s.tray = []; refillTray(s, rng);
  if (s.round >= 4) return gameEnd(s, rng);
  for (const p of s.players) p.cubes.play = 0;
  s.round++; s.first = (s.first + 1) % s.players.length; s.turn = s.first; startTurn(s);
  ev(s, null, `Round ${s.round}. ${CUBES[s.round - 1]} actions each.`, { round: s.round });
}
function gameEnd(s, rng) {
  s.players.forEach((p, pi) => { for (const { x, h, i } of allBirds(p)) if (powerColor(BIRD[x.id].power) === "yellow") runPower(s, pi, h, i, rng, true); });
  if (s.opts.oceania) for (const h of HABS) { const pts = rankPoints(s.players.map((p) => p.spent[h]), [5, 2]); s.players.forEach((p, i) => (p.nectarPts += pts[i])); }
  s.final = s.players.map((p) => tally(p, s));
  const best = Math.max(...s.final.map((t) => t.total));
  const top = s.players.map((p, i) => i).filter((i) => s.final[i].total === best);
  const food = Math.max(...top.map((i) => foodTotal(s.players[i])));
  s.winners = top.filter((i) => foodTotal(s.players[i]) === food);
  s.phase = "over"; s.q = [];
  ev(s, null, `Game over. ${s.winners.map((i) => s.players[i].name).join(" and ")} win${s.winners.length > 1 ? "" : "s"} with ${best} points.`);
}

/* ---------------- pink powers (resolved automatically) ---------------- */
function pink(s, actor, kind, data = {}) {
  const n = s.players.length;
  for (let k = 1; k < n; k++) {
    const qi = (actor + k) % n, q = s.players[qi];
    for (const { x } of allBirds(q)) {
      const code = BIRD[x.id].power; if (x.pk || !code || code[0] !== "P") continue;
      const [c, a, b] = code.split(":");
      let used = false;
      if (c === "Pe" && kind === "eggs") {
        const t = [x, ...allBirds(q).map((o) => o.x)].filter((o) => nestOk(o, a) && room(o)).sort((u, v) => (v === x) - (u === x) || (BIRD[v.id].eggs - v.eggs) - (BIRD[u.id].eggs - u.eggs))[0];
        if (t) { t.eggs++; used = true; ev(s, qi, `${nm(x.id)} laid 1 egg on ${nm(t.id)}.`); }
      } else if (c === "Pg" && kind === "food") {
        const d = s.feeder.findIndex((f) => f.split("/").includes(a));
        if (d >= 0) { s.feeder.splice(d, 1); q.food[a]++; used = true; ev(s, qi, `${nm(x.id)} took 1 ${fname(a)} from the feeder.`); }
      } else if (c === "Pf" && kind === "play" && HAB_SHORT[a] === data.hab) { q.food[b]++; used = true; ev(s, qi, `${nm(x.id)} gained 1 ${fname(b)}.`); }
      else if (c === "Pp" && kind === "hunt") { q.food[a]++; used = true; ev(s, qi, `${nm(x.id)} gained 1 ${fname(a)}.`); }
      if (used) x.pk = true;
    }
  }
}

/* ---------------- powers ---------------- */
function runPower(s, pi, hab, idx, rng, auto = false) {
  const p = s.players[pi], x = p.board[hab][idx]; if (!x) return;
  const b = BIRD[x.id], [c, a, bb] = (b.power ?? "").split(":");
  const say = (m) => ev(s, pi, `${b.name}: ${m}`);
  const prompt = (o) => s.q.unshift({ p: pi, hab, i: idx, ...o });
  const hunt = () => pink(s, pi, "hunt");
  switch (c) {
    case "gs": case "Tg": p.food[a]++; say(`gained 1 ${fname(a)}.`); break;
    case "gf": case "gfc": {
      const d = s.feeder.findIndex((f) => f.split("/").includes(a));
      if (d < 0) { say(`no ${fname(a)} in the feeder.`); break; }
      s.feeder.splice(d, 1);
      if (c === "gfc") { x.cache++; say(`cached 1 ${fname(a)} from the feeder.`); } else { p.food[a]++; say(`took 1 ${fname(a)} from the feeder.`); }
      break;
    }
    case "cs": case "Tc": x.cache++; say(`cached 1 ${a === "*" ? "food" : fname(a)}.`); break;
    case "Yc": x.cache += +bb; say(`cached ${bb} ${fname(a)}.`); break;
    case "ag": for (const q of s.players) q.food[a]++; say(`every player gained 1 ${fname(a)}.`); break;
    case "pd": {
      const n = 5 - s.feeder.length; const rolled = Array.from({ length: n }, () => roll(s, rng));
      const hit = rolled.some((f) => f.split("/").includes(a));
      if (hit) { x.cache++; hunt(); }
      say(n ? `rolled ${n} ${n > 1 ? "dice" : "die"} and ${hit ? `caught a ${fname(a)}` : "missed"}.` : "no dice outside the feeder to roll.");
      break;
    }
    case "pl": {
      const t = draw(s, rng); if (!t) break;
      if (BIRD[t].len < +a) { x.tuck++; hunt(); say(`caught ${nm(t)} (${BIRD[t].len} cm) and tucked it.`); }
      else { s.discard.push(t); say(`missed ${nm(t)} (${BIRD[t].len} cm).`); }
      break;
    }
    case "lt": case "Tl": if (room(x)) { x.eggs++; say("laid 1 egg on itself."); } break;
    case "Wl": { const n = Math.min(+a, b.eggs - x.eggs); x.eggs += n; if (n) say(`laid ${n} egg${n > 1 ? "s" : ""} on itself.`); break; }
    case "ln": case "Yl": { let n = 0; for (const o of allBirds(p)) if (nestOk(o.x, a) && room(o.x)) { o.x.eggs++; n++; } say(`laid ${n} egg${n === 1 ? "" : "s"}.`); break; }
    case "la": if (allBirds(p).some((o) => room(o.x))) prompt({ k: "layOn" }); break;
    case "ad": for (const q of s.players) drawTo(s, q, 1, rng); say("every player drew 1 card."); break;
    case "ef": if (allBirds(p).some((o) => o.x !== x && o.x.eggs)) prompt({ k: "eggOff" }); break;
    case "td": case "tf": if (p.hand.length) prompt({ k: "tuck", then: c === "td" ? "draw" : a }); break;
    case "tk": case "Tk": { const t = draw(s, rng); if (t) { x.tuck++; say("tucked the top card of the deck."); } break; }
    case "Yk": { let n = 0; for (let k = 0; k < +a; k++) if (draw(s, rng)) { x.tuck++; n++; } say(`tucked ${n} cards from the deck.`); break; }
    case "dr": case "Wd": case "Td": { const n = drawTo(s, p, +(a ?? 1), rng); say(`drew ${n} card${n === 1 ? "" : "s"}.`); break; }
    case "rp": {
      const opts = p.board[hab].map((o, k) => k).filter((k) => k !== idx && powerColor(BIRD[p.board[hab][k].id].power) === "brown" && !/^rp/.test(BIRD[p.board[hab][k].id].power));
      if (opts.length) prompt({ k: "repeat", opts }); break;
    }
    case "Wg": p.food[a] += +bb; say(`gained ${bb} ${fname(a)}.`); break;
    case "Wp": if (p.hand.length && p.board[HAB_SHORT[a]].length < 5) prompt({ k: "playExtra", target: HAB_SHORT[a] }); break;
    case "Wb": { const two = [s.bonusDeck.pop(), s.bonusDeck.pop()].filter(Boolean); if (two.length) prompt({ k: "bonusPick", opts: two }); break; }
    case "Wa": { let n = 0; s.feeder = s.feeder.filter((f) => { if (f.split("/").includes(a)) { n++; return false; } return true; }); p.food[a] += n; say(`took ${n} ${fname(a)} from the feeder.`); break; }
    default: break;
  }
}

/* ---------------- actions ---------------- */
function takeAction(s, pi, hab, rng) {
  const p = s.players[pi], col = p.board[hab].length, n = HAB[hab].gains[col];
  p.used++; p.cubes[hab]++;
  const steps = [];
  const canTrade = TRADE_AT[col] && (hab === "forest" ? p.hand.length > 0 : hab === "grassland" ? foodTotal(p) > 0 : eggTotal(p) > 0);
  if (canTrade) steps.push({ p: pi, k: "trade", hab });
  steps.push({ p: pi, k: { forest: "food", grassland: "eggs", wetland: "cards" }[hab], n });
  steps.push({ p: pi, k: "pinkFire", kind: { forest: "food", grassland: "eggs", wetland: "cards" }[hab] });
  for (let i = p.board[hab].length - 1; i >= 0; i--) if (powerColor(BIRD[p.board[hab][i].id].power) === "brown") steps.push({ p: pi, k: "power", hab, i });
  steps.push({ p: pi, k: "endTurn" });
  s.q.push(...steps);
  ev(s, pi, `went to the ${HAB[hab].name} to ${HAB[hab].action.toLowerCase()}.`);
}
function playBird(s, pi, a, extra) {
  const p = s.players[pi], b = BIRD[a.bird];
  if (!b || !p.hand.includes(a.bird)) fail("That bird is not in your hand.");
  const hab = a.hab; if (!HABS.includes(hab) || !b.hab.includes(hab)) fail(`${b.name} cannot live in that habitat.`);
  if (extra && hab !== extra) fail(`This bird must go in your ${HAB[extra].name}.`);
  const col = p.board[hab].length; if (col >= 5) fail("That habitat is full.");
  const eggCost = EGG_COST[col];
  if (eggTotal(p) < eggCost) fail(`That space costs ${eggCost} egg${eggCost > 1 ? "s" : ""}.`);
  const wild = s.opts.oceania;
  const pay = a.pay ?? autoPay(b, p.food, wild);
  if (!pay) fail(`Not enough food for ${b.name}.`);
  const have = { ...p.food }; for (const f of pay) { if (!(have[f] > 0)) fail("You do not have that food."); have[f]--; }
  if (!covers(b, pay, wild)) fail("That food does not pay for this bird.");
  // eggs
  const from = a.eggsFrom ?? [];
  if (from.length && from.length !== eggCost) fail(`Choose ${eggCost} egg${eggCost > 1 ? "s" : ""} to pay.`);
  const take = [];
  if (from.length) { const left = new Map(); for (const [h, i] of from) { const x = p.board[h]?.[i]; if (!x) fail("No bird there."); left.set(x, (left.get(x) ?? x.eggs) - 1); if (left.get(x) < 0) fail("Not enough eggs on that bird."); take.push(x); } }
  else { const pool = allBirds(p).map((o) => o.x); for (let k = 0; k < eggCost; k++) { const x = pool.filter((o) => o.eggs - take.filter((t) => t === o).length > 0).sort((u, v) => (v.eggs - take.filter((t) => t === v).length) - (u.eggs - take.filter((t) => t === u).length))[0]; take.push(x); } }
  for (const x of take) x.eggs--;
  p.food = have; p.spent[hab] += pay.filter((f) => f === "n").length;
  p.hand.splice(p.hand.indexOf(a.bird), 1);
  p.board[hab].push({ id: a.bird, eggs: 0, cache: 0, tuck: 0, pk: false });
  if (!extra) { p.used++; p.cubes.play++; }
  ev(s, pi, `played ${b.name} in the ${HAB[hab].name}.`, { bird: a.bird });
  const steps = [];
  if (powerColor(b.power) === "white") steps.push({ p: pi, k: "power", hab, i: col });
  steps.push({ p: pi, k: "pinkFire", kind: "play", hab });
  if (!extra) steps.push({ p: pi, k: "endTurn" });
  s.q.unshift(...steps);
}

// Drop prompts that can no longer be answered; resolve automatic steps.
function run(s, rng) {
  for (let guard = 0; guard < 500 && s.phase === "play"; guard++) {
    const it = s.q[0]; if (!it) return;
    const p = s.players[it.p];
    if (it.k === "power") { s.q.shift(); runPower(s, it.p, it.hab, it.i, rng); continue; }
    if (it.k === "pinkFire") { s.q.shift(); pink(s, it.p, it.kind, it); continue; }
    if (it.k === "endTurn") { s.q.shift(); endTurn(s, rng); continue; }
    if (it.k === "food") { if (it.n <= 0) { s.q.shift(); continue; } if (!s.feeder.length) { refillFeeder(s, rng); ev(s, it.p, "rolled a fresh birdfeeder."); } return; }
    if (it.k === "eggs" || it.k === "layOn") { if (it.n === 0 || !allBirds(p).some((o) => room(o.x))) { s.q.shift(); continue; } return; }
    if (it.k === "cards") { if (it.n <= 0 || (!s.tray.length && !s.deck.length && !s.discard.length)) { s.q.shift(); continue; } return; }
    if (it.k === "tuck" && !p.hand.length) { s.q.shift(); continue; }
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
      for (const k of ["europe", "oceania"]) if (k in a) s.opts[k] = !!a[k];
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
      if (s.players.every((q) => q.setup.done)) { startPlay(s, rng); startTurn(s); }
      return;
    }
    case "rematch": {
      if (s.phase !== "over") fail("The game is still going.");
      if (id !== s.host) fail("Only the host can start a rematch.");
      s.phase = "lobby"; s.players = s.players.map((q, i) => newPlayer(q.id, q.name, i)); s.q = []; s.final = null; s.winners = null; s.round = 0;
      ev(s, null, "Back to the lobby for a rematch."); return;
    }
  }
  if (s.phase !== "play") fail("The game is not in play.");
  const it = s.q[0];
  if (!it) {
    if (s.turn !== pi) fail("It is not your turn.");
    if (a.type === "play") playBird(s, pi, a);
    else if (a.type === "action" && HABS.includes(a.hab)) takeAction(s, pi, a.hab, rng);
    else fail("Choose an action.");
    return run(s, rng);
  }
  if (it.p !== pi) fail(`Waiting for ${s.players[it.p].name}.`);
  answer(s, pi, p, it, a, rng);
  run(s, rng);
}

function answer(s, pi, p, it, a, rng) {
  const skip = a.type === "skip";
  switch (it.k) {
    case "trade": {
      s.q.shift(); if (skip) return;
      const next = s.q[0];
      if (it.hab === "forest") { const i = p.hand.indexOf(a.card); if (i < 0) fail("Pick a card from your hand."); s.discard.push(p.hand.splice(i, 1)[0]); }
      else if (it.hab === "grassland") { if (!(p.food[a.food] > 0)) fail("Pick a food you have."); p.food[a.food]--; if (a.food === "n") p.spent.grassland++; }
      else { const x = p.board[a.hab]?.[a.i]; if (!x?.eggs) fail("Pick a bird with an egg."); x.eggs--; }
      next.n++; ev(s, pi, `traded for 1 more ${{ forest: "food", grassland: "egg", wetland: "card" }[it.hab]}.`); return;
    }
    case "food": {
      if (a.type === "reroll") { if (!feederSame(s)) fail("You can reroll only when every die shows the same food."); refillFeeder(s, rng); ev(s, pi, "rerolled the birdfeeder."); return; }
      const face = s.feeder[a.i]; if (!face) fail("Pick a die in the feeder.");
      const opts = face.split("/"), f = opts.includes(a.f) ? a.f : opts[0];
      s.feeder.splice(a.i, 1); p.food[f]++; it.n--;
      ev(s, pi, `took 1 ${fname(f)}.`); return;
    }
    case "eggs": case "layOn": {
      if (skip) { s.q.shift(); return; }
      const x = p.board[a.hab]?.[a.i]; if (!x) fail("Pick one of your birds."); if (!room(x)) fail(`${nm(x.id)} has no room.`);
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
    case "tuck": {
      s.q.shift(); if (skip) return;
      const i = p.hand.indexOf(a.card); if (i < 0) fail("Pick a card from your hand.");
      p.hand.splice(i, 1); const x = p.board[it.hab][it.i]; x.tuck++;
      if (it.then === "draw") { drawTo(s, p, 1, rng); ev(s, pi, `${nm(x.id)}: tucked a card and drew 1.`); }
      else { p.food[it.then]++; ev(s, pi, `${nm(x.id)}: tucked a card and gained 1 ${fname(it.then)}.`); }
      return;
    }
    case "eggOff": {
      s.q.shift(); if (skip) return;
      const src = p.board[it.hab][it.i], x = p.board[a.hab]?.[a.i]; if (!x || x === src || !x.eggs) fail("Pick another bird with an egg.");
      x.eggs--; s.q.unshift({ p: pi, k: "chooseFood", n: 2, src: src.id }); ev(s, pi, `${nm(src.id)}: discarded an egg from ${nm(x.id)}.`); return;
    }
    case "chooseFood": {
      if (!BASE_FOODS.includes(a.f) && !(a.f === "n" && s.opts.oceania)) fail("Pick a food.");
      p.food[a.f]++; it.n--; ev(s, pi, `gained 1 ${fname(a.f)}.`); return;
    }
    case "repeat": {
      s.q.shift(); if (skip) return;
      if (!it.opts.includes(a.i)) fail("Pick another brown power in this habitat.");
      ev(s, pi, `${nm(p.board[it.hab][it.i].id)} repeats ${nm(p.board[it.hab][a.i].id)}.`);
      runPower(s, pi, it.hab, a.i, rng); return;
    }
    case "playExtra": {
      if (skip) { s.q.shift(); return; }
      s.q.shift(); playBird(s, pi, { ...a, hab: it.target }, it.target); return;
    }
    case "bonusPick": {
      if (!it.opts.includes(a.id)) fail("Pick one of the two bonus cards.");
      s.q.shift(); p.bonus.push(a.id); s.bonusDeck.unshift(...it.opts.filter((o) => o !== a.id)); ev(s, pi, "kept a new bonus card."); return;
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
