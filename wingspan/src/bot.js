// Featherfield bots. A candidate move is exactly what act() takes: a turn move (take a habitat action, play a bird),
// an answer to the prompt at the front of the queue, or the opening pick. A position is valued from one seat by
// evaluate(): points already on the table plus what the seat has stored up (food, cards, an engine of powers, longer
// rows, room for eggs, round goals and bonus cards in reach), all fading as the game runs out of turns.
// Hard scores every candidate by playing it out on a copy and playing the rest of its own turn greedily, then
// compares that position with the one it started from. Normal does the same with noise on the scores.
// A copy reshuffles the draw decks first, so a bot never learns the next card. It reads only its own hand and
// bonus cards plus the public board, tray, feeder and goals.
import { BIRD, HABS, HAB_SHORT, BASE_FOODS, BONUS_BY, GOAL_BY, GOAL_PTS, CUBES, EGG_COST, matOf, rankPoints, tally, bonusPoints, playCost, autoPay, cachedFood } from "../public/rules.js";
import { allBirds, room, span, eggTotal, foodTotal, turnsIn, feederSame, shuffle } from "./table.js";
import { act } from "./engine.js";
import { ranked } from "../../shared/party/bots.js";

const NOISE = 1.6;
const MAX_STEPS = 30;
const MAX_CANDS = 14;
const MAX_ANSWERS = 8;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const SKIP = { type: "skip" };
const answer = (o) => ({ type: "answer", ...o });

/* ---------------- valuing a position ---------------- */
function turnsLeft(s, p) {
  let t = Math.max(0, turnsIn(s) - p.used);
  for (let r = s.round + 1; r <= 4; r++) t += CUBES[r - 1];
  return t;
}
const withBird = (p, id, hab = BIRD[id].hab[0]) => ({ ...p, board: { ...p.board, [hab]: [...p.board[hab], { id, eggs: 0, cache: 0, tuck: 0 }] } });
const bonusCredit = (card, p) => {
  if (card.each) return 0;
  const n = card.f(p), next = card.tiers.find(([m]) => n < m);
  return next ? (next[1] - bonusPoints(card, p)) * 0.5 * (n / next[0]) ** 2 : 0;
};
function cardValue(s, p, id) {
  const b = BIRD[id];
  let v = 0.6 + 0.09 * b.pts + (b.power ? 0.15 : 0);
  for (const c of p.bonus) v += 0.7 * Math.max(0, bonusPoints(BONUS_BY[c], withBird(p, id)) - bonusPoints(BONUS_BY[c], p));
  if (!b.hab.some((h) => span(p.board[h]) < 5)) v -= 0.5;
  return v;
}
// How much each food kind is wanted: the cost food of the cards in hand, less what the seat already holds.
function wants(p) {
  const w = { w: 0, s: 0, f: 0, b: 0, m: 0, n: 0 };
  for (const id of p.hand) {
    const b = BIRD[id], share = (b.alt ? 0.5 : 1) / Math.max(1, b.alt ? 1 : b.cost.length);
    for (const f of b.cost) { if (f === "*") { for (const k of BASE_FOODS) w[k] += share / 5; } else w[f] += share; }
  }
  return w;
}
const foodWant = (p, f, w = wants(p)) => 0.8 + 1.4 * Math.min(1, w[f] ?? 0) - 0.25 * Math.min(p.food[f] ?? 0, 3);
function goalValue(s, pi) {
  const mode = s.opts.goals, gone = s.goalGone ?? [];
  let v = 0;
  for (let r = Math.max(1, s.round); r <= 4; r++) {
    const g = GOAL_BY[s.goals[r - 1]]; if (!g || gone.includes(r)) continue;
    const counts = s.players.map((q) => g.f(q));
    const pts = mode === "friendly" ? Math.min(counts[pi], 5) : rankPoints(counts, GOAL_PTS[r - 1])[pi];
    const rest = Math.max(-1, ...counts.filter((_, i) => i !== pi));
    const slope = mode === "friendly" ? 0.1 * Math.min(counts[pi], 5) : 0.12 * clamp(counts[pi] - rest, -4, 4);
    const now = r === s.round;
    const weight = now ? 0.6 + 0.4 * (s.players[pi].used / Math.max(1, turnsIn(s))) : 0.1;
    v += weight * (pts + slope);
  }
  return v;
}
// What the cards and food in hand are worth: a bird the food can pay for is a play waiting to happen, one it cannot is
// worth the share of its cost already covered, and food that pays for nothing is worth little.
const PLAN = 0.45;
function handPlan(s, p, tl) {
  const ready = clamp((tl - 1) / 5, 0, 1), wild = !!s.opts.oceania, stock = { ...p.food };
  const worth = (id) => { const b = BIRD[id]; return b.pts + POWER[b.color] * Math.max(0, tl - 2) + (b.color === "yellow" ? 1 : 0) + 0.15 * Math.min(b.eggs, 3); };
  const eggsShort = eggTotal(p) < 1;
  let v = 0;
  const hand = [...p.hand].sort((a, b) => worth(b) - worth(a));
  for (const id of hand) {
    const b = BIRD[id], pay = autoPay(b, stock, wild), open = b.hab.some((h) => span(p.board[h]) < 5);
    const full = PLAN * ready * worth(id) * (open ? 1 : 0.2) * (eggsShort ? 0.7 : 1);
    if (pay) { for (const f of pay) stock[f]--; v += full; }
    else { const left = { ...stock }; let hit = 0; for (const f of b.cost) if (left[f] > 0) { left[f]--; hit++; } v += full * 0.3 * hit / Math.max(1, b.cost.length); }
    v += 0.3 * Math.min(1, tl / 5);
  }
  v += Math.min(1, tl / 5) * 0.25 * Math.min(6, Object.values(stock).reduce((a, n) => a + n, 0));
  return v;
}
const POWER = { brown: 0.14, pink: 0.07, teal: 0.05, yellow: 0, white: 0, null: 0 };
export function evaluate(s, pi) {
  const p = s.players[pi], tl = turnsLeft(s, p), tau = Math.min(1, tl / 7);
  let v = tally(p, s).total;
  const birds = allBirds(p);
  let free = 0;
  for (const { x } of birds) { v += POWER[BIRD[x.id].color] * tl; if (BIRD[x.id].color === "yellow") v += 1; free += BIRD[x.id].eggs - x.eggs; }
  v += tau * 0.2 * Math.min(free, 5);
  v += handPlan(s, p, tl);
  for (const h of HABS) { const sp = matOf(s.opts)[h].spaces[Math.min(span(p.board[h]), 5)]; v += (tl / 3) * 0.3 * ({ forest: 0.6, grassland: 0.95, wetland: 0.9 }[h]) * (sp.n + 0.4 * sp.trades); }
  for (const c of p.bonus) v += Math.min(1, (tl + 4) / 10) * bonusCredit(BONUS_BY[c], p);
  return v + goalValue(s, pi);
}

/* ---------------- the opening pick ---------------- */
const subsets = (arr, k) => (k === 0 ? [[]] : arr.flatMap((x, i) => subsets(arr.slice(i + 1), k - 1).map((r) => [x, ...r])));
function setupScore(s, keep, foods, bonus) {
  const stock = { w: 0, s: 0, f: 0, b: 0, m: 0, n: 0 };
  for (const f of foods) stock[f]++;
  const order = [...keep].sort((a, b) => BIRD[a].cost.length - BIRD[b].cost.length);
  let v = 0;
  for (const id of order) {
    const b = BIRD[id], pay = autoPay(b, stock, s.opts.oceania);
    v += 1.1 + 0.28 * b.pts + (b.power ? 0.2 : 0);
    if (pay) { for (const f of pay) stock[f]--; v += 1.5; }
    else v += 0.4 * b.cost.filter((f) => stock[f] > 0).length / Math.max(1, b.cost.length);
  }
  v += 0.25 * Object.values(stock).filter((n) => n > 0).length;
  const hypo = { board: { forest: [], grassland: [], wetland: [] } };
  for (const id of keep) hypo.board[BIRD[id].hab[0]].push({ id, eggs: 0, cache: 0, tuck: 0 });
  const card = BONUS_BY[bonus];
  return v + 0.5 * bonusPoints(card, hypo) + 0.3 * bonusCredit(card, hypo);
}
function setupMoves(s, p) {
  const out = [];
  for (let k = 0; k <= 5; k++) for (const keep of subsets(p.setup.birds, k)) for (const foods of subsets(BASE_FOODS, 5 - k)) for (const bonus of p.setup.bonus) {
    out.push({ a: { type: "setup", birds: keep, food: foods, bonus }, v: setupScore(s, keep, foods, bonus) });
  }
  return out;
}

/* ---------------- candidate moves ---------------- */
function playable(s, p, id, hab, ex = {}) {
  const b = BIRD[id], [code] = (b.power ?? "").split(":");
  if (!b.hab.includes(hab)) return false;
  const col = span(p.board[hab]);
  if (col + (code === "wSideways" ? 2 : 1) > 5) return false;
  if (ex.free) return true;
  const eggCost = ex.noEgg ? 0 : Math.max(0, EGG_COST[col] - (ex.eggOff ?? 0));
  if (eggTotal(p) < eggCost) return false;
  return !!playCost(b, p.food, p.hand.length - (ex.fromHand === false ? 0 : 1), !!s.opts.oceania, cachedFood(p, "play"), false);
}
function turnMoves(s, pi) {
  const p = s.players[pi], out = HABS.map((hab) => ({ type: "action", hab })), plays = [];
  for (const id of p.hand) {
    const b = BIRD[id], [code, ...args] = (b.power ?? "").split(":");
    for (const hab of b.hab) {
      if (code === "wOnTop") p.board[hab].forEach((_, i) => plays.push({ type: "play", bird: id, hab, onTop: i }));
      if (code === "wReplace" && hab === HAB_SHORT[args[0]] && playCost(b, p.food, p.hand.length - 1, !!s.opts.oceania, cachedFood(p, "play"), false)) p.board[hab].forEach((_, i) => plays.push({ type: "play", bird: id, hab, replace: i }));
      if (playable(s, p, id, hab)) plays.push({ type: "play", bird: id, hab });
    }
  }
  plays.sort((u, v) => BIRD[v.bird].pts - BIRD[u.bird].pts);
  return [...out, ...plays].slice(0, MAX_CANDS);
}
const handOf = (p, only) => p.hand.filter((c) => !only || only.includes(c));
const spotsOf = (p, ok = () => true) => allBirds(p).filter((o) => ok(o)).map(({ h, i }) => ({ hab: h, i }));
const inList = (only, h, i) => !only || only.some(([hh, ii]) => hh === h && ii === i);
// What a prompt for this seat can be answered with, as { a, w }: w is a rough preference used to order and to play out cheaply.
function promptMoves(s, pi, it) {
  const p = s.players[pi], out = [], add = (a, w = 0) => out.push({ a, w });
  const cv = (c) => cardValue(s, p, c);
  const want = wants(p);
  switch (it.k) {
    case "food": {
      const seen = new Set();
      s.feeder.forEach((face, i) => {
        if (seen.has(face)) return; seen.add(face);
        for (const f of face.split("/").filter((k) => !it.only || it.only.includes(k))) add(answer({ i, f }), foodWant(p, f, want));
      });
      if (feederSame(s)) add({ type: "reroll" }, -1);
      break;
    }
    case "eggs": case "layOn":
      for (const o of allBirds(p)) if (room(o.x) && inList(it.only, o.h, o.i)) add(answer({ hab: o.h, i: o.i }), 0.1 * (BIRD[o.x.id].eggs - o.x.eggs));
      add(SKIP, -9); break;
    case "cards":
      if (s.deck.length || s.discard.length) add(answer({ from: "deck" }), 0.9);
      s.tray.forEach((id, i) => add(answer({ from: i }), cv(id)));
      break;
    case "trayPick": s.tray.forEach((id, i) => { if (!it.only || it.only.includes(id)) add(answer({ from: i }), cv(id)); }); break;
    case "trade": {
      const pay = matOf(s.opts)[it.hab].pay;
      if (pay.includes("card")) for (const c of p.hand) add(answer({ card: c }), -cv(c));
      for (const f of [...BASE_FOODS, "n"]) if (p.food[f] > 0 && (pay.includes("food") ? f !== "n" || pay.includes("nectar") : pay.includes("nectar") && f === "n")) add(answer({ food: f }), -foodWant(p, f, want));
      if (pay.includes("egg")) for (const o of allBirds(p)) if (o.x.eggs) add(answer({ hab: o.h, i: o.i }), -1);
      add(SKIP, -0.5); break;
    }
    case "reset":
      for (const f of [...BASE_FOODS, "n"]) if (p.food[f] > 0) add(answer({ f }), -foodWant(p, f, want));
      add(SKIP, 0); break;
    case "chooseFood": {
      const ok = it.only ? [...it.only] : [...BASE_FOODS, ...(s.opts.oceania ? ["n"] : [])];
      for (const f of ok) if (f !== it.not) add(answer({ f }), foodWant(p, f, want));
      break;
    }
    case "playExtra": {
      const pool = it.cards ?? (it.from === "tray" ? s.tray : p.hand);
      for (const id of pool) for (const hab of it.target ? [it.target] : BIRD[id].hab) if (playable(s, p, id, hab, { free: it.free, noEgg: it.noEgg, eggOff: it.eggOff, fromHand: pool === p.hand })) add(answer({ type: "play", bird: id, hab }), BIRD[id].pts + cv(id));
      add(SKIP, -1); break;
    }
    case "bonusPick": for (const id of it.opts) add(answer({ id }), bonusPoints(BONUS_BY[id], p) + bonusCredit(BONUS_BY[id], p)); break;
    case "tuck": for (const c of handOf(p, it.only)) add(answer({ card: c }), -cv(c)); add(SKIP, -1); break;
    case "card": for (const c of p.hand) add(answer({ card: c }), -cv(c)); if (it.optional) add(SKIP, -2); break;
    case "bird": for (const [h, i] of it.only) add(answer({ hab: h, i }), 0); if (it.optional) add(SKIP, -1); break;
    case "eggOff": {
      const self = p.board[it.hab]?.[it.i];
      for (const o of allBirds(p)) if (o.x.eggs && !(it.other && o.x === self)) add(answer({ hab: o.h, i: o.i }), -o.x.eggs);
      add(SKIP, 0); break;
    }
    case "repeat": for (const i of it.opts) add(answer({ i }), 0); add(SKIP, -1); break;
    case "pick": for (const o of it.opts) add(answer({ v: o.v }), 0); if (it.optional) add(SKIP, -1); break;
    case "foods": {
      for (const f of [...BASE_FOODS, "n"]) if (p.food[f] > 0 && (!it.only || it.only.includes(f))) add(answer({ f }), -foodWant(p, f, want));
      if (!it.supply) for (const t of cachedFood(p, "power")) if (!it.only || it.only.includes(t.f)) add(answer({ f: t.f, from: [t.h, t.i] }), -0.5);
      if (it.optional !== false) add(SKIP, -1); break;
    }
    default: {
      for (const c of p.hand) add(answer({ card: c }), 0);
      for (const o of allBirds(p)) add(answer({ hab: o.h, i: o.i }), 0);
      for (const o of it.opts ?? []) add(answer({ v: o.v }), 0);
      add(SKIP, -1);
    }
  }
  if (!out.some((m) => m.a === SKIP)) add(SKIP, -9);
  return out.sort((u, v) => v.w - u.w);
}

/* ---------------- playing candidates out ---------------- */
// The kinds whose answer needs the position's value to judge; the rest are chosen from their rough preference.
const JUDGED = new Set(["pick", "foods", "bird", "tuck", "card", "eggOff", "repeat", "playExtra", "bonusPick"]);
function fork(s, rng) {
  const c = structuredClone({ ...s, events: [], rolls: [] });
  c.deck = shuffle(c.deck, rng); c.bonusDeck = shuffle(c.bonusDeck, rng);
  return c;
}
function tryAct(c, id, a, rng) { try { act(c, id, a, rng); return true; } catch { return false; } }
// Play the rest of seat pi's turn on a copy: cheap answers for mechanical prompts, a one-ply look for the rest.
function finish(c, pi, rng) {
  const id = c.players[pi].id;
  for (let k = 0; k < MAX_STEPS && c.phase === "play" && c.q[0]?.p === pi; k++) {
    let moves = promptMoves(c, pi, c.q[0]);
    if (JUDGED.has(c.q[0].k)) {
      const base = evaluate(c, pi);
      moves = [...moves.filter((m) => m.a !== SKIP).slice(0, 6), ...moves.filter((m) => m.a === SKIP)].map((m) => { const t = fork(c, rng); return { a: m.a, w: tryAct(t, id, m.a, rng) ? evaluate(t, pi) - base : -Infinity }; }).sort((u, v) => v.w - u.w);
    }
    if (!moves.some((m) => m.w > -Infinity && tryAct(c, id, m.a, rng))) return;
  }
}

export function scoreAll(s, pi, cands, rng = Math.random, cap = MAX_CANDS) {
  const id = s.players[pi].id, base = evaluate(s, pi), scores = new Map();
  for (const a of cands.slice(0, cap)) {
    const c = fork(s, rng);
    if (!tryAct(c, id, a, rng)) continue;
    finish(c, pi, rng);
    scores.set(a, evaluate(c, pi) - base);
  }
  return scores;
}
export function botMoves(s, id, level, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) return [];
  const p = s.players[pi];
  if (s.phase === "setup") {
    if (!p.setup || p.setup.done) return [];
    const moves = setupMoves(s, p), best = new Map(moves.map((m) => [m.a, m.v]));
    const pick = ranked(moves.map((m) => m.a), (a) => best.get(a), level, rng, 0.25).slice(0, 8);
    return [...pick, { type: "setup", birds: [], food: BASE_FOODS, bonus: p.setup.bonus[0] }];
  }
  if (s.phase !== "play") return [];
  const it = s.q[0];
  let cands;
  if (it) { if (it.p !== pi) return []; cands = promptMoves(s, pi, it).map((m) => m.a); }
  else if (s.turn === pi) cands = turnMoves(s, pi);
  else return [];
  const scores = scoreAll(s, pi, cands, rng, it ? MAX_ANSWERS : MAX_CANDS);
  const scored = cands.filter((a) => scores.has(a)), rest = cands.filter((a) => !scores.has(a));
  return [...ranked(scored, (a) => scores.get(a), level, rng, NOISE), ...rest];
}
