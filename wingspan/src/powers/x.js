// Engine handlers for group x power codes. See the power registry contract.
import { BIRD, HABS, HAB_SHORT, BASE_FOODS, BONUS_BY, bonusPoints, wingUnder, cachedFood } from "../../public/rules.js";
import { ev, nm, fname, shuffle, allBirds, span, room, nestOk, foodTotal, gainFood, spendFood, hasFood, draw, drawTo, roll, refillFeeder, refillTray,
  layBest, adjacent, lineOf, colsOf, dropBonus } from "../table.js";

const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// Players clockwise, starting with the bird's owner.
const order = (ctx) => ctx.s.players.map((_, k) => (ctx.pi + k) % ctx.s.players.length);
const lay = (x, n = 1) => { const k = Math.max(0, Math.min(n, BIRD[x.id].eggs - x.eggs)); x.eggs += k; return k; };
const layEach = (ctx, birds, n = 1) => { const k = birds.reduce((a, x) => a + lay(x, n), 0); ctx.say(`laid ${plural(k, "egg")}.`); };
const cache = (ctx, n, what = "food") => { ctx.x.cache += n; ctx.say(`cached ${n} ${what}.`); };
const spots = (list) => list.map(({ h, i }) => [h, i]);
const cardOpt = (v) => ({ v, label: nm(v) });
const bonusOpt = (v) => ({ v, label: BONUS_BY[v].name });
// The same handlers, acting for another player (prompts raised go to that player).
const as = (ctx, k) => ({ ...ctx, pi: k, p: ctx.s.players[k], ask: (o) => { ctx.s.q.unshift({ p: k, hab: ctx.hab, i: ctx.idx, ...o }); } });
// Take every die showing `f` out of the birdfeeder. Returns how many.
const takeAll = (s, f) => { const before = s.feeder.length; s.feeder = s.feeder.filter((face) => !face.split("/").includes(f)); return before - s.feeder.length; };
const showing = (s, f) => s.feeder.filter((face) => face.split("/").includes(f)).length;

/* ---------------- bonus cards ---------------- */
const keep = (ctx, ids) => { ctx.p.bonus.push(...ids); if (ids.length) ev(ctx.s, ctx.pi, `kept ${plural(ids.length, "new bonus card")}.`); };
const pickBonus = (ctx, ids, n = 1) => { if (ids.length) ctx.ask({ k: "bonusPick", opts: ids, keep: n }); };
// Ask the player to discard up to `left` of their bonus cards, one click each. When that is over,
// DONE[next](ctx, it) runs with it.count cards discarded.
const DONE = {};
function askDrop(ctx, o) {
  const it = { count: 0, ...o };
  if (!ctx.p.bonus.length || it.left <= 0) return DONE[it.next]?.(ctx, it);
  ctx.ask({ ...it, k: "pick", fx: "xDrop", look: "bonus", opts: ctx.p.bonus.map(bonusOpt), text: it.label ?? `discard a bonus card${it.left > 1 ? ` (${it.left} to go)` : ""}` });
}
// Deal `cards` out one each, in `turns` order; the owner takes whatever is left (bird cards) or it is discarded (bonus cards).
function draft(ctx, what, cards, turns, owner = ctx.pi) {
  const { s } = ctx, give = (k, v) => { (what === "bonus" ? s.players[k].bonus : s.players[k].hand).push(v); ev(s, k, what === "bonus" ? "kept a new bonus card." : `took ${nm(v)}.`); };
  if (!cards.length) return;
  if (!turns.length) { if (what === "bonus") dropBonus(s, ...cards); else for (const v of cards) give(owner, v); return; }
  if (cards.length === 1) return give(turns[0], cards[0]);
  s.q.unshift({ p: turns[0], hab: ctx.hab, i: ctx.idx, owner, k: "pick", fx: "xDraft", look: what, what, cards, turns, opts: cards.map(what === "bonus" ? bonusOpt : cardOpt), text: what === "bonus" ? "keep 1 of these bonus cards" : "take 1 of these cards" });
}
function passStep(ctx, owner, turns) {
  const { s } = ctx, n = s.players.length;
  while (turns.length && (n < 2 || !s.players[turns[0]].bonus.length)) turns = turns.slice(1);
  if (!turns.length) return askDrop(as(ctx, owner), { left: 1 });
  const k = turns[0];
  s.q.unshift({ p: k, hab: ctx.hab, i: ctx.idx, owner, k: "pick", fx: "xPass", look: "bonus", turns, opts: s.players[k].bonus.map(bonusOpt), text: `give 1 bonus card to ${s.players[(k + 1) % n].name}` });
}
const cycle = (ctx, times) => { if (times > 0) askDrop(ctx, { left: 1, optional: true, next: "xCycle", times, label: `discard a bonus card to draw a new one (${times} left)` }); };
const redraw = (ctx, last, left) => { if (left > 0) ctx.ask({ k: "pick", fx: "xRedraw", look: "bonus", optional: true, last, left, opts: [bonusOpt(last)], text: `you drew this bonus card. Click it to discard it and draw another (${left} left)` }); };
Object.assign(DONE, {
  xFish: (ctx, it) => { if (it.count) cache(ctx, it.count * it.n, fname(it.f)); },
  xFishDraw: (ctx, it) => { DONE.xFish(ctx, it); keep(ctx, ctx.drawBonus(1)); },
  xSwapDraw: (ctx, it) => keep(ctx, ctx.drawBonus(it.count + 1)),
  xTrade: (ctx, it) => { if (!it.count) return; ctx.ask({ k: "cards", n: 1 }); pickBonus(ctx, ctx.drawBonus(it.n)); },
  xCycle: (ctx, it) => { if (!it.count) return; keep(ctx, ctx.drawBonus(1)); cycle(ctx, it.times - 1); },
});

/* ---------------- tucking from hand ---------------- */
const tuckDone = (ctx, it) => {
  if (!it.count) return;
  if (it.mode === "draw") ctx.ask({ k: "cards", n: it.count });
  if (it.mode === "bonus") pickBonus(ctx, ctx.drawBonus(it.count));
};
const tuckUpTo = (ctx, left, mode) => { if (left > 0 && ctx.p.hand.length) ctx.ask({ k: "tuck", then: "xTuckN", left, count: 0, ...(mode ? { mode } : {}) }); };

/* ---------------- eggs moved by hand ---------------- */
const movable = (p) => { const all = allBirds(p); return spots(all.filter(({ x }) => x.eggs && all.some((o) => o.x !== x && room(o.x)))); };
const askMove = (ctx, left) => { const only = movable(ctx.p); if (left > 0 && only.length) ctx.ask({ k: "bird", fx: "xMoveFrom", left, only, optional: true, text: `move an egg (${left} left): click the bird to take it from` }); };

function allThree(ctx, again) {
  const { s, pi, hab, idx } = ctx, steps = [];
  for (const k of order(ctx)) { drawTo(s, s.players[k], 1, ctx.rng); steps.push({ p: k, hab, i: idx, owner: pi, k: "chooseFood", n: 1 }, { p: k, hab, i: idx, owner: pi, k: "layOn" }); }
  if (again) steps.push({ p: pi, hab, i: idx, k: "pick", fx: "xAgain", optional: true, opts: [{ v: "again", label: "Everyone does all three again" }] });
  s.q.unshift(...steps); ctx.say("every player drew 1 card, and now gains 1 food and lays 1 egg.");
}
const askSpent = (ctx, left) => {
  if (!left.length) return;
  const name = (f) => (f === "?" ? "food" : fname(f));
  ctx.ask({ k: "pick", fx: "xSpent", optional: true, left, opts: [{ v: "all", label: `Cache all ${left.length} food spent` }, ...[...new Set(left)].map((f) => ({ v: f, label: `Cache 1 ${name(f)}` }))] });
};
const THEN = {
  d: (ctx) => ctx.ask({ k: "food", n: 1 }),
  e: (ctx) => ctx.ask({ k: "layOn" }),
  c: (ctx) => ctx.ask({ k: "cards", n: 1 }),
  k: (ctx) => ctx.ask({ k: "cards", n: 3, got: [], fx: "xKeepOf" }),
};
const THEN_LABEL = { d: "Take 1 die from the birdfeeder", e: "Lay 1 egg on a bird", c: "Draw 1 card" };
const PLAYED = { bonus: "xPlayBonus", spent: "xPlaySpent", eggs: "xPlayEggs", brown: "xPlayBrown" };

export const RUN = {
  /* cached food that may be spent: see cachedFood() in rules.js */
  xStore: (ctx) => cache(ctx, 1, fname(ctx.args[0])),
  xStoreIf: (ctx) => { if (ctx.x.cache < +ctx.args[1]) cache(ctx, +ctx.args[1], fname(ctx.args[0])); },
  xStoreEgg: (ctx) => cache(ctx, +ctx.args[1], fname(ctx.args[0])),
  xGull: (ctx) => {
    const { s } = ctx, top = s.discard.at(-1); if (!top) return ctx.say("the discard pile is empty.");
    const cost = BIRD[top].cost, kinds = cost.includes("*") ? [...BASE_FOODS, ...(s.opts.oceania ? ["n"] : [])] : [...new Set(cost)];
    if (!kinds.length) return ctx.say(`${nm(top)} costs no food.`);
    if (kinds.length === 1) return FX.xGull(ctx, null, kinds[0]);
    ctx.ask({ k: "pick", fx: "xGull", opts: kinds.map((v) => ({ v, label: `Cache 1 ${fname(v)}` })), text: `${nm(top)} is on top of the discard pile` });
  },
  xPtarmigan: (ctx) => ctx.ask({ k: "food", n: 1, only: ctx.args[0], cache: true }),

  /* round end */
  xBareRow: (ctx) => {
    const rows = HABS.filter((h) => ctx.p.board[h].length && ctx.p.board[h].every((o) => !o.eggs) && ctx.p.board[h].some(room));
    if (rows.length) ctx.ask({ k: "pick", fx: "xBareRow", optional: true, opts: rows.map((v) => ({ v, label: `Lay on each bird in the ${{ forest: "Woodland", grassland: "Meadow", wetland: "Wetland" }[v]}` })) });
  },
  xHunterCache: (ctx) => {
    const n = (q) => allBirds(q).filter(({ x }) => BIRD[x.id].hunter).length, best = [...ctx.s.players].sort((u, v) => n(v) - n(u))[0];
    ctx.x.cache += n(best); ctx.say(`${best.name} has ${plural(n(best), "hunter")}: cached ${n(best)} ${fname(ctx.args[0])}.`);
  },
  xDouble: () => {},
  xLayPerNest: (ctx) => { const n = allBirds(ctx.p).filter(({ x }) => x !== ctx.x && nestOk(x, ctx.args[0])).length; ctx.say(`laid ${plural(lay(ctx.x, n), "egg")} on itself.`); },
  xCubes: (ctx) => ctx.pickPlayer("xCubes", { row: HAB_SHORT[ctx.args[0]], mode: ctx.args[1] }),
  xResetAll: (ctx) => { const { s, p } = ctx, f = ctx.args[0]; refillFeeder(s, ctx.rng); const n = takeAll(s, f); gainFood(p, f, n); ctx.say(`reset the birdfeeder and took ${n} ${fname(f)}.`); },
  xTuckUpTo: (ctx) => tuckUpTo(ctx, +ctx.args[0], ctx.args[1]),
  xColumns: (ctx) => {
    const { p } = ctx, cols = HABS.map((h) => colsOf(p.board[h]));
    for (let c = 4; c >= 0; c--) { const at = cols.map((row) => row.findIndex(([a, b]) => a <= c && b >= c)); if (at.every((i) => i >= 0)) ctx.ask({ k: "layOn", only: HABS.map((h, k) => [h, at[k]]) }); }
  },
  xTuckCost: (ctx) => { if (ctx.p.hand.length) ctx.ask({ k: "tuck", then: "xTuckCost", f: ctx.args[0] }); },
  xMoveEggs: (ctx) => askMove(ctx, +ctx.args[0]),
  xRollCache: (ctx) => {
    const { s } = ctx, [f, times] = ctx.args, dice = 5 - s.feeder.length; let n = 0;
    for (let t = 0; t < +times; t++) for (let d = 0; d < dice; d++) if (roll(s, ctx.rng).split("/").includes(f)) n++;
    ctx.x.cache += n; if (n) ctx.hunted();
    ctx.say(dice ? `rolled ${plural(dice, "die").replace("dies", "dice")} ${times} times and cached ${n} ${fname(f)}.` : "no dice outside the feeder to roll.");
  },
  xEachHab: (ctx) => { if (HABS.every((h) => ctx.p.board[h].some((o) => o.eggs >= +ctx.args[0]))) ctx.say(`laid ${plural(lay(ctx.x, +ctx.args[1]), "egg")} on itself.`); },
  xSnipe: (ctx) => {
    const { s, p } = ctx, n = ["forest", "grassland", "wetland", "play"].filter((k) => p.cubes[k] > 0).length, cards = [];
    for (let k = 0; k < n; k++) { const c = draw(s, ctx.rng); if (c) cards.push(c); }
    if (cards.length) ctx.ask({ k: "pick", fx: "xSnipe", look: "cards", cards, opts: cards.map(cardOpt), text: "choose 1 card to keep or tuck; the others are discarded" });
  },
  xNearHunter: (ctx) => { if (ctx.p.board[ctx.hab].some((o) => o !== ctx.x && BIRD[o.id].hunter)) ctx.say(`laid ${plural(lay(ctx.x, +ctx.args[0]), "egg")} on itself.`); },
  xFoodEgg: (ctx) => {
    const only = ctx.args[0] === "*" ? null : ctx.args[0];
    if (room(ctx.x) && hasFood(ctx.p, only, "power")) ctx.ask({ k: "foods", fx: "xFoodEgg", only, max: +ctx.args[1], count: 0, optional: true, text: `discard up to ${ctx.args[1]} food, laying 1 egg here for each` });
  },
  xTuckPer: (ctx) => {
    const { p, x, hab, idx } = ctx, all = allBirds(p);
    const n = { row: p.board[hab].length - 1, cross: lineOf(p, hab, idx).length, star: all.filter((o) => BIRD[o.x.id].nest === "any").length, flock: all.filter((o) => BIRD[o.x.id].flock).length }[ctx.args[0]];
    ctx.say(`tucked ${plural(ctx.tuckFromDeck(n, x), "card")} from the deck.`);
  },
  xCacheDice: (ctx) => { if (foodTotal(ctx.p)) ctx.ask({ k: "foods", fx: "xCacheDice", max: +ctx.args[0], count: 0, optional: true, supply: true, unspent: true, text: `cache up to ${ctx.args[0]} food from your supply here, taking 1 die for each` }); },
  xResetDraw: (ctx) => {
    const { s } = ctx; refillFeeder(s, ctx.rng); const n = showing(s, ctx.args[0]);
    ctx.say(`reset the birdfeeder: ${n} ${fname(ctx.args[0])} showing.`);
    if (n) ctx.ask({ k: "cards", n, got: [], fx: "xTuckGot" });
  },
  xResetFace: (ctx) => {
    const { s } = ctx; refillFeeder(s, ctx.rng);
    const faces = [...new Set(s.feeder)];
    ctx.ask({ k: "pick", fx: "xResetFace", opts: faces.map((v) => ({ v, label: `${s.feeder.filter((f) => f === v).length} × ${v.split("/").map(fname).join("/")}` })), text: "remove every die showing one face" });
  },

  /* when played */
  xDraft: (ctx) => {
    const { s } = ctx, n = s.players.length + 1, cards = [];
    if (ctx.args[0] === "discard") { shuffle(s.discard, ctx.rng); cards.push(...s.discard.splice(-n)); }
    else for (let k = 0; k < n; k++) { const c = draw(s, ctx.rng); if (c) cards.push(c); }
    if (!cards.length) return ctx.say("found no cards to draw.");
    ctx.say(`turned over ${cards.map(nm).join(", ")}.`); draft(ctx, "cards", cards, order(ctx));
  },
  xTrayAll: (ctx) => { const { s, p } = ctx; ctx.say(`took ${plural(s.tray.length, "card")} from the tray.`); p.hand.push(...s.tray.splice(0)); },
  xBonusThen: (ctx) => {
    keep(ctx, ctx.drawBonus(1));
    const opts = [...ctx.args[0]];
    if (opts.length === 1) THEN[opts[0]](ctx); else ctx.ask({ k: "pick", fx: "xThen", opts: opts.map((v) => ({ v, label: THEN_LABEL[v] })) });
  },
  xBonusDrop: (ctx) => { keep(ctx, ctx.drawBonus(+ctx.args[0])); askDrop(ctx, { left: +ctx.args[1] }); },
  xPlay: (ctx) => {
    const [h, off, mode] = ctx.args, target = h === "here" ? ctx.hab : h === "any" ? null : HAB_SHORT[h];
    if (target && span(ctx.p.board[target]) >= 5) return ctx.say("has no free space to play a bird into.");
    ctx.ask({ k: "playExtra", target, eggOff: +off || 0, ...(mode === "tray" ? { from: "tray" } : {}), ...(PLAYED[mode] ? { then: PLAYED[mode] } : {}) });
  },
  xEggsTuck: (ctx) => {
    const only = spots(allBirds(ctx.p).filter(({ x }) => x.eggs && nestOk(x, ctx.args[0])));
    if (only.length) ctx.ask({ k: "bird", fx: "xEggsTuck", only, optional: true, text: "click a lit bird to discard all its eggs and tuck 2 cards for each" });
  },
  xBonusPer: (ctx) => pickBonus(ctx, ctx.drawBonus(ctx.p.board[HAB_SHORT[ctx.args[0]]].length)),
  xLayRow: (ctx) => layEach(ctx, ctx.p.board[HAB_SHORT[ctx.args[0]]]),
  xBonusDug: (ctx) => {
    const { s } = ctx, pile = (s.bonusDiscard ??= []); if (!pile.length) return ctx.say("there are no discarded bonus cards.");
    if (ctx.args[0] !== "all") shuffle(pile, ctx.rng);
    pickBonus(ctx, ctx.args[0] === "all" ? pile.splice(0) : pile.splice(-+ctx.args[0]));
  },
  xBonusRedraw: (ctx) => { const got = ctx.drawBonus(1); keep(ctx, got); if (got.length) redraw(ctx, got[0], +ctx.args[0]); },
  xBonusScore: (ctx) => {
    const got = ctx.drawBonus(+ctx.args[0]); if (!got.length) return;
    const best = got.sort((u, v) => bonusPoints(BONUS_BY[v], ctx.p) - bonusPoints(BONUS_BY[u], ctx.p))[0], pts = bonusPoints(BONUS_BY[best], ctx.p);
    dropBonus(ctx.s, ...got); ctx.x.cache += pts; ctx.say(`scored ${BONUS_BY[best].name} for ${pts}: cached ${pts} ${fname(ctx.args[1])}.`);
  },
  xGoalTile: (ctx) => {
    const { s, p, x } = ctx, gone = (s.goalGone ??= []);
    if (s.goalCounts.length >= s.round || gone.includes(s.round)) return ctx.say("this round's goal is no longer there to cache.");
    // The tile is not food, so it must not set off "when another player caches food".
    gone.push(s.round); x.cache++; p.cached = (p.cached ?? 0) + 1;
    ctx.say(`cached the round ${s.round} goal. Nobody scores it, and later rounds have 1 more turn.`);
  },
  xBonusCache: (ctx) => {
    const [max, n, f, when] = ctx.args;
    if (when === "before") keep(ctx, ctx.drawBonus(1));
    askDrop(ctx, { left: +max, optional: true, next: when === "before" ? "xFish" : "xFishDraw", n: +n, f, label: `discard a bonus card to cache ${n} ${fname(f)}` });
  },
  xAllThree: (ctx) => allThree(ctx, true),
  xEggsPlay: (ctx) => {
    const [n, from, to] = ctx.args, row = HAB_SHORT[from], only = spots(allBirds(ctx.p).filter(({ x, h }) => h === row && x.eggs));
    if (ctx.p.board[row].reduce((a, o) => a + o.eggs, 0) >= +n) ctx.ask({ k: "bird", fx: "xEggsPlay", left: +n, row, to: HAB_SHORT[to], only, optional: true, text: `discard ${n} eggs from lit birds to play a bird for no eggs` });
  },
  xBonusAll: (ctx) => { for (const k of order(ctx)) keep(as(ctx, k), ctx.drawBonus(1, k)); keep(ctx, ctx.drawBonus(1)); },
  xBonusDraft: (ctx) => draft(ctx, "bonus", ctx.drawBonus(ctx.s.players.length), order(ctx)),
  xBonusSwap: (ctx) => askDrop(ctx, { left: 99, optional: true, next: "xSwapDraw", label: "discard any of your bonus cards; you draw that many, plus 1" }),
  xCardSwap: (ctx) => { if (ctx.p.hand.length) ctx.ask({ k: "card", n: ctx.p.hand.length, optional: true, fx: "xCardSwap", count: 0 }); else ctx.ask({ k: "cards", n: 1 }); },
  xSwift: (ctx) => {
    const { s, p, pi, hab } = ctx;
    if (!ctx.step?.cube) return ctx.say("was not played with an action cube, so there is no cube to move.");
    p.cubes.play--; p.cubes[hab]++; s.q.unshift({ p: pi, k: "habitat", hab });
  },
  xSiskin: (ctx) => {
    const { s, pi, hab, idx } = ctx, [eggs, need, tuck] = ctx.args;
    const asks = order(ctx).slice(1).filter((k) => foodTotal(s.players[k])).map((k) => ({ p: k, hab, i: idx, owner: pi, k: "foods", fx: "xSiskin", max: 1, optional: true, supply: true, unspent: true, eggs: +eggs, text: `give ${s.players[pi].name} 1 food to lay ${eggs} eggs on your birds` }));
    s.q.unshift(...asks, { p: pi, hab, i: idx, k: "do", fx: "xSiskinEnd", got: 0, need: +need, tuck: +tuck });
  },
  xNeighborKinds: (ctx) => {
    const { s, p, pi } = ctx, n = s.players.length; if (n < 2) return ctx.say("has no neighbour.");
    const q = s.players[ctx.args[0] === "L" ? (pi + 1) % n : (pi - 1 + n) % n], kinds = Object.keys(q.food).filter((f) => q.food[f] > 0);
    for (const f of kinds) gainFood(p, f);
    ctx.say(kinds.length ? `gained ${kinds.map(fname).join(", ")}.` : `${q.name} has no food.`);
  },
  xBonusTrade: (ctx) => askDrop(ctx, { left: 1, optional: true, next: "xTrade", n: +ctx.args[0], label: `discard a bonus card to draw ${ctx.args[0]} and keep 1` }),
  xBonusPass: (ctx) => { keep(ctx, ctx.drawBonus(+ctx.args[0])); passStep(ctx, ctx.pi, order(ctx)); },
  xBonusGive: (ctx) => {
    if (ctx.s.players.length > 1 && ctx.p.bonus.length) ctx.ask({ k: "pick", fx: "xGive", look: "bonus", optional: true, n: +ctx.args[0], opts: ctx.p.bonus.map(bonusOpt), text: "give 1 bonus card to another player" });
  },
  xBonusCycle: (ctx) => { keep(ctx, ctx.drawBonus(1)); cycle(ctx, +ctx.args[0]); },
  xBonusFood: (ctx) => {
    const [f, n] = ctx.args, drawn = ctx.drawBonus(+n); if (!drawn.length) return;
    if (hasFood(ctx.p, f, "power")) ctx.ask({ k: "foods", fx: "xPlover", only: f, max: 99, optional: true, drawn, text: `discard ${fname(f)} to draw 2 more bonus cards for each` });
    else pickBonus(ctx, drawn);
  },
  xBonusCrowd: (ctx) => { keep(ctx, ctx.drawBonus(+ctx.args[0])); if (ctx.p.board[ctx.hab].length > 1) askDrop(ctx, { left: 1 }); },
  xAllLayNest: (ctx) => {
    ctx.s.players.forEach((q, k) => { const n = allBirds(q).filter(({ x }) => nestOk(x, ctx.args[0])).reduce((a, { x }) => a + lay(x), 0); ev(ctx.s, k, `laid ${plural(n, "egg")} (${ctx.b.name}).`); });
  },
  xBonusTwo: (ctx) => {
    const { p } = ctx, mode = ctx.args[0], got = ctx.drawBonus(2); if (got.length < 2) return keep(ctx, got);
    const both = mode === "both" && foodTotal(p) + cachedFood(p, "power").length >= 2;
    ctx.ask({ k: "pick", fx: "xTwo", look: "bonus", mode, got, opts: [...got.map(bonusOpt), ...(both ? [{ v: "both", label: "Discard 2 food to keep both" }] : [])],
      text: { give: "keep 1; the other goes to another player", score: "keep 1; the other is scored for eggs now and discarded", both: "keep 1", reveal: "keep 1; every player scores the other at game end" }[mode] });
  },
  xResetTuck: (ctx) => {
    const { s, p } = ctx, f = ctx.args[0]; refillFeeder(s, ctx.rng);
    const n = takeAll(s, f); gainFood(p, f, n);
    ctx.say(`reset the birdfeeder, took ${n} ${fname(f)} and tucked ${plural(ctx.tuckFromDeck(s.feeder.length), "card")}.`);
  },

  /* game end */
  xTuckRow: (ctx) => { let n = 0; for (const o of ctx.p.board[HAB_SHORT[ctx.args[0]]]) n += ctx.tuckFromDeck(1, o); ctx.say(`tucked ${plural(n, "card")} from the deck.`); },
  xEggsPer: (ctx) => { const n = Math.floor(ctx.p.board[HAB_SHORT[ctx.args[1]]].reduce((a, o) => a + o.eggs, 0) / +ctx.args[0]); ctx.say(`laid ${plural(lay(ctx.x, n), "egg")} on itself.`); },
  xLaySmall: (ctx) => layEach(ctx, allBirds(ctx.p).map((o) => o.x).filter((o) => wingUnder(BIRD[o.id], +ctx.args[0]))),
  xBonusRival: (ctx) => ctx.pickPlayer("xRival"),
  xDovekie: (ctx) => {
    const { s } = ctx, n = (q) => allBirds(q).filter(({ x }) => BIRD[x.id].color === "yellow").length;
    const best = [ctx.p, ...s.players].sort((u, v) => n(v) - n(u))[0], cards = [];
    for (let k = 0; k < n(best); k++) { const c = draw(s, ctx.rng); if (c) cards.push(c); }
    ctx.say(`${best.name} has ${plural(n(best), "game-end bird")}: drew ${plural(cards.length, "card")}.`);
    if (cards.length) ctx.ask({ k: "playExtra", target: null, free: true, cards });
  },
  xCachePer: (ctx) => cache(ctx, ctx.p.board[HAB_SHORT[ctx.args[0]]].filter((o) => BIRD[o.id].cost.some((f) => ctx.args[1].includes(f))).length),
  xKinds: (ctx) => { if (Object.values(ctx.p.food).filter((n) => n > 0).length === +ctx.args[0]) cache(ctx, +ctx.args[1]); },
  xLayNear: (ctx) => layEach(ctx, adjacent(ctx.p, ctx.hab, ctx.idx).map(([h, i]) => ctx.p.board[h][i]).filter((o) => nestOk(o, ctx.args[1])), +ctx.args[0]),
  xPenguin: (ctx) => {
    const { s } = ctx, [n, f, c] = ctx.args, cards = [];
    for (let k = 0; k < +n; k++) { const t = draw(s, ctx.rng); if (t) cards.push(t); }
    if (cards.length) ctx.ask({ k: "playExtra", target: null, free: true, cards, then: "xPenguinFish", f, n: +c });
  },
  xResetCache: (ctx) => {
    const { s } = ctx, [f, times] = ctx.args; let n = 0;
    for (let t = 0; t < +times; t++) { refillFeeder(s, ctx.rng); n += showing(s, f); }
    ctx.x.cache += n; ctx.say(`reset the birdfeeder ${times} times and cached ${n} ${fname(f)}.`);
  },
  xLayCost: (ctx) => layEach(ctx, allBirds(ctx.p).map((o) => o.x).filter((o) => BIRD[o.id].cost.includes(ctx.args[0]))),
  xCopyEnd: (ctx) => {
    const { s, pi, x } = ctx, n = s.players.length, who = [...new Set([pi, (pi + 1) % n, (pi - 1 + n) % n])];
    const opts = who.flatMap((k) => allBirds(s.players[k]).filter((o) => o.x !== x && BIRD[o.x.id].color === "yellow" && !/^(xCopyEnd|xDouble)/.test(BIRD[o.x.id].power))
      .map((o) => ({ v: `${k}:${o.h}:${o.i}`, label: `${nm(o.x.id)}${k === pi ? "" : ` (${s.players[k].name})`}` })));
    if (opts.length) ctx.ask({ k: "pick", fx: "xCopyEnd", optional: true, opts, text: "copy a game-end power" }); else ctx.say("nothing to copy.");
  },
  xLayCross: (ctx) => layEach(ctx, [ctx.x, ...lineOf(ctx.p, ctx.hab, ctx.idx).map((o) => o.x)]),
  xHuntAll: (ctx) => {
    const { s, pi } = ctx, hunters = allBirds(ctx.p).filter(({ x }) => BIRD[x.id].hunter && BIRD[x.id].color === "brown");
    if (!hunters.length) return;
    ctx.then("xHuntEnd", { base: s.hunts ?? 0 });
    s.q.unshift(...hunters.map(({ h, i }) => ({ p: pi, k: "power", hab: h, i })));
  },
};

export const FX = {
  xGull: (ctx, it, v) => { ctx.x.held = (ctx.x.held ?? "") + v; cache(ctx, 1, fname(v)); },
  xBareRow: (ctx, it, v) => layEach(ctx, ctx.p.board[v]),
  xCubes: (ctx, it, v) => {
    const q = ctx.s.players[v], n = q.cubes[it.row];
    if (it.mode === "lay") ctx.say(`${q.name} has ${plural(n, "cube")} there: laid ${plural(lay(ctx.x, n), "egg")}.`);
    else if (it.mode === "deck") ctx.say(`${q.name} has ${plural(n, "cube")} there: tucked ${plural(ctx.tuckFromDeck(n), "card")}.`);
    else { ctx.say(`${q.name} has ${plural(n, "cube")} there.`); tuckUpTo(ctx, n, "draw"); }
  },
  xMoveFrom: (ctx, it, [h, i]) => {
    const only = spots(allBirds(ctx.p).filter((o) => !(o.h === h && o.i === i) && room(o.x)));
    ctx.ask({ k: "bird", fx: "xMoveTo", left: it.left, from: [h, i], only, text: `click the bird that gets the egg from ${nm(ctx.p.board[h][i].id)}` });
  },
  xMoveTo: (ctx, it, [h, i]) => {
    const from = ctx.p.board[it.from[0]][it.from[1]], to = ctx.p.board[h][i];
    from.eggs--; to.eggs++; ctx.say(`moved 1 egg from ${nm(from.id)} to ${nm(to.id)}.`); askMove(ctx, it.left - 1);
  },
  xSnipe: (ctx, it, v) => {
    ctx.s.discard.push(...it.cards.filter((c) => c !== v));
    ctx.ask({ k: "pick", fx: "xSnipeTo", card: v, opts: [{ v: "keep", label: `Put ${nm(v)} in your hand` }, { v: "tuck", label: `Tuck ${nm(v)} behind this bird` }] });
  },
  xSnipeTo: (ctx, it, v) => { if (v === "keep") { ctx.p.hand.push(it.card); ctx.say("kept 1 card."); } else { ctx.say("tucked 1 card."); ctx.tuckCard(); } },
  xTuckGot: (ctx, it, got) => { if (got?.length) ctx.ask({ k: "tuck", then: "xTuckOnly", only: got }); },
  xResetFace: (ctx, it, v) => {
    const { s } = ctx, n = s.feeder.filter((f) => f === v).length; s.feeder = s.feeder.filter((f) => f !== v);
    ctx.say(`removed ${plural(n, "die").replace("dies", "dice")} and laid ${plural(lay(ctx.x, n), "egg")}.`);
  },
  xDraft: (ctx, it, v) => {
    const { s, pi, p } = ctx;
    (it.what === "bonus" ? p.bonus : p.hand).push(v); ev(s, pi, it.what === "bonus" ? "kept a new bonus card." : `took ${nm(v)}.`);
    draft({ s, hab: it.hab, idx: it.i }, it.what, it.cards.filter((c) => c !== v), it.turns.slice(1), it.owner);
  },
  xThen: (ctx, it, v) => THEN[v](ctx),
  xKeepOf: (ctx, it, got) => { if (got.length > 1) ctx.ask({ k: "pick", fx: "xKeepOne", look: "cards", cards: got, opts: got.map(cardOpt), text: "keep 1 of the cards you drew; the others are discarded" }); },
  xKeepOne: (ctx, it, v) => { for (const c of it.cards) if (c !== v && ctx.p.hand.includes(c)) { ctx.p.hand.splice(ctx.p.hand.indexOf(c), 1); ctx.s.discard.push(c); } },
  xDrop: (ctx, it, v) => {
    const { s, p } = ctx; p.bonus.splice(p.bonus.indexOf(v), 1); dropBonus(s, v); ev(s, ctx.pi, "discarded a bonus card.");
    askDrop(ctx, { ...it, left: it.left - 1, count: it.count + 1 });
  },
  xPlayBonus: (ctx) => keep(ctx, ctx.drawBonus(1)),
  xPlaySpent: (ctx, it) => askSpent(ctx, it.paid),
  xSpent: (ctx, it, v) => {
    if (v === "all") return cache(ctx, it.left.length);
    const left = [...it.left]; left.splice(left.indexOf(v), 1); cache(ctx, 1); askSpent(ctx, left);
  },
  xPlayEggs: (ctx, it) => { const y = ctx.p.board[it.at[0]][it.at[1]]; layEach(ctx, y === ctx.x ? [y] : [ctx.x, y]); },
  xPlayBrown: (ctx, it) => {
    const y = ctx.p.board[it.at[0]][it.at[1]];
    if (BIRD[y.id].color === "brown") ctx.ask({ k: "pick", fx: "xActivate", at: it.at, optional: true, opts: [{ v: "go", label: `Activate ${nm(y.id)}` }] });
  },
  xActivate: (ctx, it) => { ctx.s.q.unshift({ p: ctx.pi, k: "power", hab: it.at[0], i: it.at[1] }); },
  xEggsTuck: (ctx, it, [h, i]) => { const y = ctx.p.board[h][i], n = y.eggs; y.eggs = 0; ctx.say(`discarded ${plural(n, "egg")} from ${nm(y.id)} and tucked ${plural(ctx.tuckFromDeck(2 * n), "card")}.`); },
  xRedraw: (ctx, it) => {
    const { s, p } = ctx; p.bonus.splice(p.bonus.indexOf(it.last), 1); dropBonus(s, it.last);
    const got = ctx.drawBonus(1); keep(ctx, got); if (got.length) redraw(ctx, got[0], it.left - 1);
  },
  xAgain: (ctx) => allThree(ctx, false),
  xEggsPlay: (ctx, it, [h, i]) => {
    const { p } = ctx; p.board[h][i].eggs--;
    if (it.left > 1) ctx.ask({ ...it, left: it.left - 1, optional: false, only: spots(allBirds(p).filter((o) => o.h === it.row && o.x.eggs)) });
    else { ctx.say("discarded the eggs."); ctx.ask({ k: "playExtra", target: it.to, noEgg: true }); }
  },
  xCardSwap: (ctx, it, count) => ctx.ask({ k: "cards", n: count + 1 }),
  xSiskinEnd: (ctx, it) => { if (it.got < it.need) ctx.say(`received ${it.got} food: tucked ${plural(ctx.tuckFromDeck(it.tuck), "card")}.`); else ctx.say(`received ${it.got} food.`); },
  xPass: (ctx, it, v) => {
    const { s, pi, p } = ctx, q = s.players[(pi + 1) % s.players.length];
    p.bonus.splice(p.bonus.indexOf(v), 1); q.bonus.push(v); ev(s, pi, `gave a bonus card to ${q.name}.`);
    passStep({ s, hab: it.hab, idx: it.i }, it.owner, it.turns.slice(1));
  },
  xGive: (ctx, it, v) => ctx.pickPlayer("xGiveTo", { card: v, n: it.n }),
  xGiveTo: (ctx, it, v) => {
    const { s, p } = ctx, at = p.bonus.indexOf(it.card); if (at < 0) return;
    p.bonus.splice(at, 1); s.players[v].bonus.push(it.card); ctx.say(`gave a bonus card to ${s.players[v].name}.`);
    keep(ctx, ctx.drawBonus(it.n)); lay(ctx.x);
  },
  xTwo: (ctx, it, v) => {
    const { s, p } = ctx;
    if (v === "both") return ctx.ask({ k: "foods", fx: "xPay2", max: 2, count: 0, optional: false, got: it.got, text: "discard 2 food to keep both bonus cards" });
    const other = it.got.find((c) => c !== v); keep(ctx, [v]);
    if (it.mode === "give") { if (s.players.length > 1) ctx.pickPlayer("xHand", { card: other }); else dropBonus(s, other); }
    else if (it.mode === "score") { const pts = bonusPoints(BONUS_BY[other], p); dropBonus(s, other); ctx.say(`scored ${BONUS_BY[other].name} for ${pts}: laid ${plural(lay(ctx.x, pts), "egg")}.`); }
    else if (it.mode === "reveal") { (s.shared ??= []).push(other); ctx.say(`revealed ${BONUS_BY[other].name}: every player scores it at game end.`); }
    else dropBonus(s, other);
  },
  xHand: (ctx, it, v) => { ctx.s.players[v].bonus.push(it.card); ctx.say(`gave a bonus card to ${ctx.s.players[v].name}.`); },
  xRival: (ctx, it, v) => {
    const q = ctx.s.players[v], n = allBirds(q).filter(({ x }) => BIRD[x.id].bonusPower).length;
    ctx.say(`${q.name} has ${plural(n, "bonus-card bird")}.`); pickBonus(ctx, ctx.drawBonus(n));
  },
  xPenguinFish: (ctx, it) => { if (BIRD[it.bird].cost.includes(it.f)) cache(ctx, it.n, fname(it.f)); },
  xCopyEnd: (ctx, it, v) => {
    const [k, h, i] = v.split(":"), src = ctx.s.players[+k].board[h]?.[+i]; if (!src) return;
    ctx.say(`copies ${nm(src.id)}.`); ctx.run(BIRD[src.id].power);
  },
  xHuntEnd: (ctx, it) => { const n = (ctx.s.hunts ?? 0) - it.base; ctx.x.cache += n; ctx.say(`${plural(n, "hunt")} succeeded: cached ${n} food.`); },
  /* end-of-turn effects raised by pink powers */
  xDrawOne: (ctx) => ctx.ask({ k: "cards", n: 1 }),
  xTrayOne: (ctx) => { const { s } = ctx; if (!s.tray.length) refillTray(s, ctx.rng); if (s.tray.length) ctx.ask({ k: "trayPick" }); },
  xDeckOne: (ctx) => { if (drawTo(ctx.s, ctx.p, 1, ctx.rng)) ctx.say("drew 1 card from the deck."); },
  xSkylark: (ctx) => { const got = ctx.drawBonus(1); keep(ctx, got); if (got.length) askDrop(ctx, { left: 1 }); },
};

export const FOODS = {
  xFoodEgg: (ctx, it) => {
    lay(ctx.x); it.count++; ctx.say("discarded 1 food and laid 1 egg.");
    if (it.count >= it.max || !room(ctx.x) || !hasFood(ctx.p, it.only, "power")) ctx.s.q.shift();
  },
  xCacheDice: (ctx, it, f) => {
    cache(ctx, 1, fname(f)); it.count++;
    if (it.count >= it.max || !foodTotal(ctx.p)) { ctx.s.q.shift(); ctx.ask({ k: "food", n: it.count }); }
  },
  xSiskin: (ctx, it, f) => {
    const { s, pi } = ctx, owner = s.players[it.owner];
    s.q.shift(); gainFood(owner, f); ev(s, pi, `gave ${owner.name} 1 ${fname(f)} to lay ${plural(it.eggs, "egg")}.`);
    const end = s.q.find((q) => q.k === "do" && q.fx === "xSiskinEnd" && q.p === it.owner); if (end) end.got++;
    s.q.unshift(...Array.from({ length: it.eggs }, () => ({ p: pi, hab: it.hab, i: it.i, owner: it.owner, k: "layOn" })));
  },
  xPlover: (ctx, it) => {
    const more = ctx.drawBonus(2); it.drawn.push(...more);
    if (!more.length || !hasFood(ctx.p, it.only, "power")) { ctx.s.q.shift(); pickBonus(ctx, it.drawn); }
  },
  xPay2: (ctx, it) => { if (++it.count >= it.max) { ctx.s.q.shift(); keep(ctx, it.got); } },
};

export const TUCK = {
  xTuckN: (ctx, it) => {
    const next = { ...it, left: it.left - 1, count: it.count + 1 };
    if (next.left > 0 && ctx.p.hand.length) ctx.ask(next); else tuckDone(ctx, next);
  },
  xTuckCost: (ctx, it, target, card) => { const n = BIRD[card].cost.filter((f) => f === it.f).length; cache(ctx, n, fname(it.f)); },
  xTuckOnly: (ctx, it, target, card) => { const only = it.only.filter((c) => c !== card); if (only.length) ctx.ask({ ...it, only }); },
  xBunting: (ctx) => { ctx.say("tucked a card from hand."); ctx.later("xDrawOne"); },
};

export const SKIP = {
  xTuckN: tuckDone,
  xDrop: (ctx, it) => DONE[it.next]?.(ctx, it),
  xCacheDice: (ctx, it) => { if (it.count) ctx.ask({ k: "food", n: it.count }); },
  xPlover: (ctx, it) => pickBonus(ctx, it.drawn),
  // Declining leaves the power unused, so it may still fire before its owner's next turn.
  xBunting: (ctx) => { if (ctx.x) ctx.x.pk = false; },
};

export const PINK = {
  xpBunting: (ctx, kind) => { if (kind !== "tuck" || !ctx.p.hand.length) return false; ctx.ask({ k: "tuck", then: "xBunting" }); return true; },
  xpLaySmall: (ctx, kind) => { const t = kind === "eggs" && layBest(ctx.p, (o) => wingUnder(BIRD[o.id], +ctx.args[0])); if (t) ctx.say(`laid 1 egg on ${nm(t.id)}.`); return !!t; },
  xpLay: (ctx, kind) => {
    if (kind !== "eggs") return false;
    const t = ctx.args[0] === "this" ? (room(ctx.x) ? ctx.x : null) : layBest(ctx.p, (o) => o !== ctx.x && ctx.p.board[ctx.hab].includes(o));
    if (t && ctx.args[0] === "this") t.eggs++;
    if (t) ctx.say(`laid 1 egg on ${nm(t.id)}.`);
    return !!t;
  },
  xpGain: (ctx, kind, data) => { const f = ctx.args[0]; if (kind !== "gain" || !data.gained.includes(f)) return false; gainFood(ctx.p, f); ctx.say(`gained 1 ${fname(f)}.`); return true; },
  xpCache: (ctx, kind) => { if (kind !== "cache") return false; cache(ctx, 1); return true; },
  xpCachePay: (ctx, kind) => {
    const f = kind === "cache" && spendFood(ctx.p, "*"); if (!f) return false;
    cache(ctx, 1, `${fname(f)} from their own supply`); ctx.later("die"); return true;
  },
  xpDraw: (ctx, kind) => { if (kind !== "cards") return false; ctx.later(ctx.args[0] === "tray" ? "xTrayOne" : "xDeckOne"); return true; },
  xpPlayNest: (ctx, kind, data) => {
    const t = kind === "play" && BIRD[data.bird].nest === "any" && layBest(ctx.p, (o) => BIRD[o.id].nest === "any");
    if (t) ctx.say(`laid 1 egg on ${nm(t.id)}.`); return !!t;
  },
  xpPlayLay: (ctx, kind, data) => { if (kind !== "play" || data.hab !== HAB_SHORT[ctx.args[0]] || !room(ctx.x)) return false; ctx.x.eggs++; ctx.say("laid 1 egg on itself."); return true; },
  xpPlayCost: (ctx, kind, data) => {
    const b = kind === "play" && BIRD[data.bird]; if (!b || (b.alt ? 1 : b.cost.length) !== +ctx.args[0]) return false;
    ctx.ask({ k: "cards", n: 1 }); return true;
  },
  xpPlayWhite: (ctx, kind, data) => { if (kind !== "play" || BIRD[data.bird].color !== "white") return false; ctx.ask({ k: "food", n: 1 }); return true; },
  xpTuckFlock: (ctx, kind, data) => {
    if (kind !== "tuck" || !data.bird || !BIRD[data.bird].flock) return false;
    const n = ctx.tuckFromDeck(1); if (n) ctx.say("tucked a card from the deck."); return !!n;
  },
  xpReset: (ctx, kind) => { if (kind !== "reset") return false; ctx.later("die", { cache: ctx.args[0] === "cache" }); return true; },
  xpBonus: (ctx, kind) => { if (kind !== "bonus") return false; ctx.later("xSkylark"); return true; },
  xpUpgrade: (ctx, kind, data) => {
    if (kind !== "upgrade") return false;
    const { s, x } = ctx;
    if (data.what === "food") cache(ctx, 1, fname(data.f));
    else if (data.what === "egg") { if (!room(x)) return false; x.eggs++; ctx.say("laid the discarded egg on itself."); }
    else { if (s.discard.at(-1) === data.card) s.discard.pop(); ctx.say("tucked the discarded card."); ctx.tuckCard(); }
    return true;
  },
};
