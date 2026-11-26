// Engine handlers for group b2 (brown "when activated" powers). See the power registry contract.
import { BIRD, HABS, HAB, HAB_SHORT, wingUnder } from "../../public/rules.js";
import { ev, nm, fname, draw, drawTo, refillFeeder, feederSame, roll, dieFor, gainFood, adjacent, allBirds, span, room, foodTotal } from "../table.js";

export const RUN = {};
export const FX = {};
export const FOODS = {};
export const TUCK = {};
export const PINK = {};

const num = (n) => Array.from({ length: n }, (_, k) => k + 1);
const hit = (face, f) => face.split("/").includes(f);
const faceName = (face) => face.split("/").map(fname).join(" or ");
const wing = (id) => (BIRD[id].len == null ? "flightless" : `${BIRD[id].len} cm`);
const cardOpt = (id, verb) => ({ v: id, label: `${verb} ${nm(id)} (${wing(id)})` });
const hasCards = (s) => s.deck.length + s.discard.length > 0;
const others = (c) => c.s.players.map((_, k) => k).filter((k) => k !== c.pi);
const win = (c) => { if (c.b?.hunter) c.hunted(); };
const lay = (c, n) => { const k = Math.max(0, Math.min(n, BIRD[c.x.id].eggs - c.x.eggs)); c.x.eggs += k; return k; };
const give = (c, f, qi) => { c.p.food[f]--; gainFood(c.s.players[qi], f); };
// Discarding a nectar for a power puts it on the spent-nectar space of the bird's habitat.
const pay = (c, f) => { c.p.food[f]--; if (f === "n") c.p.spent[c.hab]++; };
const eggWord = (k) => `${k} egg${k === 1 ? "" : "s"}`;
const askGive = (c, fx, f, extra = {}) => {
  const rest = others(c);
  if (c.p.food[f] > 0 && rest.length) c.ask({ k: "pick", fx, f, optional: true, ...extra, opts: rest.map((v) => ({ v, label: `Give 1 ${fname(f)} to ${c.s.players[v].name}` })) });
};

// Birds whose space overlaps this bird's column (a sideways bird covers two columns), this bird included.
function column(p, hab, idx) {
  const cols = (h) => { let n = 0; return p.board[h].map((x) => { const r = [n, n + (x.wide ? 1 : 0)]; n = r[1] + 1; return r; }); };
  const [lo, hi] = cols(hab)[idx];
  return HABS.flatMap((h) => { const rs = cols(h); return p.board[h].map((x, i) => ({ x, h, i, r: rs[i] })).filter(({ r: [a, b] }) => a <= hi && b >= lo); });
}
const copier = (code) => /^(repeat|repeatHunt|copy|b2phainopepla|b2starling)/.test(code ?? "");

/* ---------------- supply and feeder ---------------- */
RUN.b2lowFood = (c) => {
  const have = foodTotal(c.p);
  if (have < +c.args[0]) c.ask({ k: "food", n: 1 }); else c.say(`has ${have} food, so takes nothing.`);
};
RUN.b2feederAny = (c) => c.ask({ k: "food", n: 1 });
RUN.b2allGainPlus = (c) => {
  const f = c.args[0];
  for (const q of c.s.players) gainFood(q, f);
  gainFood(c.p, f); c.say(`every player gained 1 ${fname(f)}, and you gained 1 more.`);
};
RUN.b2otherHas = (c) => {
  const f = c.args[0];
  if (others(c).some((k) => c.s.players[k].food[f] > 0)) { gainFood(c.p, f); c.say(`gained 1 ${fname(f)}.`); win(c); } else c.say(`no other player has ${fname(f)}.`);
};
RUN.b2noneFeeder = (c) => {
  const [a, b] = c.args;
  if (c.s.feeder.some((d) => hit(d, a))) return c.say(`the birdfeeder shows ${fname(a)}.`);
  gainFood(c.p, b); c.say(`no ${fname(a)} in the birdfeeder, gained 1 ${fname(b)}.`);
};
RUN.b2neighborCache = (c) => {
  const [side, f] = c.args, n = c.s.players.length;
  if (n < 2) return c.say("there is no neighbour.");
  const q = c.s.players[side === "L" ? (c.pi + 1) % n : (c.pi - 1 + n) % n];
  if (q.food[f] > 0) { c.x.cache++; c.say(`${q.name} has ${fname(f)}: cached 1 ${fname(f)}.`); } else c.say(`${q.name} has no ${fname(f)}.`);
};
RUN.b2convAny = (c) => {
  const [r, g] = c.args, n = c.p.food[r];
  if (n > 0) c.ask({ k: "pick", fx: "b2convAny", r, g, optional: true, opts: num(n).map((k) => ({ v: k, label: `Discard ${k} ${fname(r)}, gain ${k} ${fname(g)}` })) });
};
FX.b2convAny = (c, it, v) => {
  const k = Math.min(+v, c.p.food[it.r]); if (k <= 0) return;
  c.p.food[it.r] -= k; gainFood(c.p, it.g, k); c.say(`discarded ${k} ${fname(it.r)} and gained ${k} ${fname(it.g)}.`);
};
RUN.b2swap = (c) => {
  const [a, b] = c.args;
  if (c.p.food[a] > 0) c.ask({ k: "pick", fx: "b2swap", a, b, optional: true, opts: [{ v: "yes", label: `Discard 1 ${fname(a)} to gain 1 ${fname(b)}` }] });
};
FX.b2swap = (c, it) => { if (c.p.food[it.a] > 0) { pay(c, it.a); gainFood(c.p, it.b); c.say(`discarded 1 ${fname(it.a)} and gained 1 ${fname(it.b)}.`); } };
RUN.b2gainOrConv = (c) => {
  const [f, g] = c.args;
  if (!(c.p.food[f] > 0)) { gainFood(c.p, f); return c.say(`gained 1 ${fname(f)}.`); }
  c.ask({ k: "pick", fx: "b2gainOrConv", f, g, opts: [{ v: "gain", label: `Gain 1 ${fname(f)}` }, { v: "conv", label: `Discard 1 ${fname(f)} to gain 1 ${fname(g)}` }] });
};
FX.b2gainOrConv = (c, it, v) => {
  if (v === "conv" && c.p.food[it.f] > 0) { pay(c, it.f); gainFood(c.p, it.g); c.say(`discarded 1 ${fname(it.f)} and gained 1 ${fname(it.g)}.`); }
  else { gainFood(c.p, it.f); c.say(`gained 1 ${fname(it.f)}.`); }
};
RUN.b2frigate = (c) => {
  const { s, pi } = c, n = s.players.length, items = [];
  for (let k = 0; k < n; k++) {
    const qi = (pi + k) % n, opts = [];
    s.players[qi].board.wetland.forEach((x, i) => { if (x.eggs > 0) opts.push({ v: i, label: `Discard 1 egg from ${nm(x.id)}` }); });
    if (opts.length) items.push({ p: qi, k: "pick", fx: "b2frigate", optional: true, opts, ...(qi === pi ? { hab: c.hab, i: c.idx } : {}) });
  }
  s.q.unshift(...items);
  if (!items.length) c.say("no player has an egg on a wetland bird.");
};
FX.b2frigate = (c, it, v) => {
  const x = c.p.board.wetland[+v]; if (!x?.eggs) return;
  x.eggs--; ev(c.s, c.pi, `discarded 1 egg from ${nm(x.id)} (Lesser Frigatebird) and gains 1 food.`);
  c.ask({ k: "chooseFood", n: 1 });
};
RUN.b2pipit = (c) => {
  const f = c.args[0], { s, pi } = c, n = s.players.length, items = [];
  gainFood(c.p, f); c.say(`gained 1 ${fname(f)}.`);
  for (let k = 1; k < n; k++) {
    const qi = (pi + k) % n, opts = [];
    allBirds(s.players[qi]).forEach((o) => { if (o.x.eggs > 0) opts.push({ v: `${o.h}:${o.i}`, label: `Discard 1 egg from ${nm(o.x.id)} to gain 1 ${fname(f)}` }); });
    if (opts.length) items.push({ p: qi, k: "pick", fx: "b2pipit", f, optional: true, opts });
  }
  s.q.unshift(...items);
};
FX.b2pipit = (c, it, v) => {
  const [h, i] = String(v).split(":"), x = c.p.board[h]?.[+i]; if (!x?.eggs) return;
  x.eggs--; gainFood(c.p, it.f); ev(c.s, c.pi, `discarded 1 egg from ${nm(x.id)} and gained 1 ${fname(it.f)} (Tree Pipit).`);
};

/* ---------------- eggs ---------------- */
RUN.b2payLay = (c) => {
  const [f, n] = c.args;
  if (c.p.food[f] > 0 && room(c.x)) c.ask({ k: "pick", fx: "b2payLay", f, n: +n, optional: true, opts: [{ v: "yes", label: `Discard 1 ${fname(f)} to lay ${eggWord(+n)}` }] });
};
FX.b2payLay = (c, it) => {
  if (!c.x || !(c.p.food[it.f] > 0)) return;
  pay(c, it.f); c.say(`discarded 1 ${fname(it.f)} and laid ${eggWord(lay(c, it.n))}.`);
};
RUN.b2cacheLay = (c) => {
  const [f, n] = c.args;
  if (c.p.food[f] > 0 && room(c.x)) c.ask({ k: "pick", fx: "b2cacheLay", f, n: +n, optional: true, opts: [{ v: "yes", label: `Cache 1 ${fname(f)} to lay ${eggWord(+n)}` }] });
};
FX.b2cacheLay = (c, it) => {
  if (!c.x || !(c.p.food[it.f] > 0)) return;
  c.p.food[it.f]--; c.x.cache++; c.say(`cached 1 ${fname(it.f)} and laid ${eggWord(lay(c, it.n))}.`);
};
RUN.b2discLay = (c) => {
  const f = c.args[0], n = Math.min(c.p.food[f], BIRD[c.x.id].eggs - c.x.eggs);
  if (n > 0) c.ask({ k: "pick", fx: "b2discLay", f, optional: true, opts: num(n).map((k) => ({ v: k, label: `Discard ${k} ${fname(f)}, lay ${eggWord(k)}` })) });
};
FX.b2discLay = (c, it, v) => {
  if (!c.x) return;
  const k = Math.min(+v, c.p.food[it.f], BIRD[c.x.id].eggs - c.x.eggs); if (k <= 0) return;
  c.p.food[it.f] -= k; c.x.eggs += k; c.say(`discarded ${k} ${fname(it.f)} and laid ${eggWord(k)}.`);
};
RUN.b2column = (c) => {
  let n = 0;
  for (const o of column(c.p, c.hab, c.idx)) if (room(o.x)) { o.x.eggs++; n++; }
  c.say(`laid ${eggWord(n)} in this column.`);
};
RUN.b2shelduck = (c) => {
  if (adjacent(c.p, c.hab, c.idx).some(([h, i]) => c.p.board[h][i].eggs > 0)) c.ask({ k: "cards", n: 1 });
  else c.say(`no egg next to it, laid ${eggWord(lay(c, 1))} on itself.`);
};
RUN.b2bothLay = (c) => c.pickPlayer("b2bothLay");
FX.b2bothLay = (c, it, v) => {
  c.s.q.unshift({ p: v, k: "layOn" });
  c.ask({ k: "layOn" }); c.say(`you and ${c.s.players[v].name} each lay 1 egg.`);
};
RUN.b2tuckLay = (c) => { if (c.p.hand.length) c.ask({ k: "tuck", then: "b2tuckLay" }); };
TUCK.b2tuckLay = (c) => { c.say("tucked a card from hand."); c.ask({ k: "layOn" }); };
RUN.b2stitch = (c) => {
  const opts = Object.keys(c.p.food).filter((f) => c.p.food[f] > 0).map((f) => ({ v: f, label: `Discard 1 ${fname(f)}` }));
  if (opts.length && hasCards(c.s)) c.ask({ k: "pick", fx: "b2stitch", l: +c.args[0], o: +c.args[1], optional: true, opts });
};
FX.b2stitch = (c, it, v) => {
  if (!c.x || !(c.p.food[v] > 0)) return;
  pay(c, v); const id = draw(c.s, c.rng); if (!id) return c.say(`discarded 1 ${fname(v)}; the deck is empty.`);
  c.s.discard.push(id);
  const left = BIRD[id].beakLeft, k = lay(c, left ? it.l : it.o);
  c.say(`discarded 1 ${fname(v)}, drew ${nm(id)} (beak points ${left ? "left" : "right"}) and laid ${eggWord(k)}.`);
};

/* ---------------- tucking ---------------- */
RUN.b2tuckFoodOr = (c) => { if (c.p.hand.length) c.ask({ k: "tuck", then: "b2tuckFoodOr", foods: c.args[0] }); };
TUCK.b2tuckFoodOr = (c, it) => { c.say("tucked a card from hand."); c.ask({ k: "chooseFood", n: 1, only: it.foods }); };
RUN.b2tuckFeeder = (c) => { if (c.p.hand.length) c.ask({ k: "tuck", then: "b2tuckFeeder" }); };
TUCK.b2tuckFeeder = (c) => { c.say("tucked a card from hand."); c.ask({ k: "food", n: 1 }); };
RUN.b2drawTuck = (c) => {
  const n = drawTo(c.s, c.p, 1, c.rng); c.say(n ? "drew 1 card." : "the deck is empty.");
  if (c.p.hand.length) c.ask({ k: "tuck", then: "b2plain" });
};
RUN.b2pintail = (c) => { if (c.p.hand.length) c.ask({ k: "tuck", then: "b2pintail", redraws: +c.args[0] }); };
function pintailAgain(c, id, left) {
  if (left > 0) c.ask({ k: "pick", fx: "b2pintail", last: id, left, optional: true, opts: [{ v: "again", label: `Discard ${nm(id)} and draw another card` }] });
}
TUCK.b2pintail = (c, it) => {
  const id = draw(c.s, c.rng);
  if (!id) return c.say("tucked a card; the deck is empty.");
  c.p.hand.push(id); c.say("tucked a card and drew 1.");
  pintailAgain(c, id, it.redraws);
};
FX.b2pintail = (c, it) => {
  const i = c.p.hand.lastIndexOf(it.last); if (i < 0) return;
  c.s.discard.push(c.p.hand.splice(i, 1)[0]);
  const id = draw(c.s, c.rng); if (!id) return;
  c.p.hand.push(id); c.say(`discarded ${nm(it.last)} and drew another card.`);
  pintailAgain(c, id, it.left - 1);
};
RUN.b2tuckSmallCache = (c) => {
  const opts = c.p.hand.filter((id) => wingUnder(BIRD[id], +c.args[0])).map((id) => cardOpt(id, "Tuck"));
  if (opts.length) c.ask({ k: "pick", fx: "b2tuckSmallCache", f: c.args[1], optional: true, opts });
};
FX.b2tuckSmallCache = (c, it, v) => {
  const i = c.p.hand.indexOf(v); if (i < 0 || !c.x) return;
  c.p.hand.splice(i, 1); c.tuckCard(); c.x.cache++; c.say(`tucked a card from hand and cached 1 ${fname(it.f)}.`); win(c);
};
RUN.b2scaup = (c) => {
  const f = c.args[0], id = draw(c.s, c.rng); if (!id) return c.say("the deck is empty.");
  if (BIRD[id].cost.includes(f)) { c.s.discard.push(id); gainFood(c.p, f); c.say(`drew ${nm(id)}, discarded it and gained 1 ${fname(f)}.`); }
  else { c.say("drew a card and tucked it."); c.tuckCard(); }
};
RUN.b2turnstone = (c) => {
  const f = c.args[0], id = draw(c.s, c.rng); if (!id) return c.say("the deck is empty.");
  c.s.discard.push(id);
  if (BIRD[id].cost.includes(f)) { gainFood(c.p, f); c.say(`discarded ${nm(id)} and gained 1 ${fname(f)}.`); } else c.say(`discarded ${nm(id)}.`);
};
RUN.b2lookHab = (c) => {
  const hab = HAB_SHORT[c.args[0]], id = draw(c.s, c.rng); if (!id) return c.say("the deck is empty.");
  if (BIRD[id].hab.includes(hab)) { c.say(`${nm(id)} can live in the ${HAB[hab].name}: tucked it.`); c.tuckCard(); win(c); }
  else { c.s.discard.push(id); c.say(`${nm(id)} cannot live in the ${HAB[hab].name}: discarded it.`); }
};
function trayTuck(c, id) {
  const t = c.s.tray.indexOf(id); if (t < 0) return false;
  c.s.tray.splice(t, 1); c.say(`tucked ${nm(id)} from the tray.`); c.tuckCard(); return true;
}
RUN.b2trayTuck = (c) => {
  const ids = c.s.tray.filter((id) => wingUnder(BIRD[id], +c.args[0]));
  if (!ids.length) return c.say("no small enough bird in the tray.");
  if (ids.length === 1) { if (trayTuck(c, ids[0])) win(c); return; }
  c.ask({ k: "pick", fx: "b2trayTuck", opts: ids.map((id) => cardOpt(id, "Tuck")) });
};
FX.b2trayTuck = (c, it, v) => { if (trayTuck(c, v)) win(c); };
RUN.b2prairie = (c) => {
  const [cm, f] = c.args, s = c.s;
  const opts = s.tray.filter((id) => wingUnder(BIRD[id], +cm)).map((id) => ({ v: `tray:${id}`, label: `Tuck ${nm(id)} (${wing(id)}) from the tray` }));
  if (!s.feeder.length || s.feeder.some((d) => hit(d, f))) opts.push({ v: "die", label: `Cache 1 ${fname(f)} from the birdfeeder` });
  if (opts.length) c.ask({ k: "pick", fx: "b2prairie", f, optional: true, opts });
};
FX.b2prairie = (c, it, v) => {
  if (v === "die") {
    const d = dieFor(c.s, it.f, c.rng); if (d < 0) return c.say(`found no ${fname(it.f)} in the birdfeeder.`);
    c.s.feeder.splice(d, 1); c.x.cache++; c.say(`cached 1 ${fname(it.f)} from the birdfeeder.`); return win(c);
  }
  if (trayTuck(c, String(v).slice(5))) win(c);
};
RUN.b2trayHab = (c) => {
  const hab = HAB_SHORT[c.args[0]], only = c.s.tray.filter((id) => BIRD[id].hab.includes(hab));
  if (only.length) c.ask({ k: "trayPick", only }); else c.say(`no ${HAB[hab].name} bird in the tray.`);
};
RUN.b2swan = (c) => {
  if (!c.p.hand.length) return c.say("has no card to tuck.");
  c.say("tucks a card behind up to 3 birds in this column.");
  const chain = c.s.seq;
  c.s.q.unshift(...column(c.p, c.hab, c.idx).map((o) => ({ p: c.pi, k: "tuck", then: "b2swan", hab: o.h, i: o.i, chain })));
};
// The card drawn for tucking at least once waits behind the last tuck prompt of the chain.
TUCK.b2swan = (c, it) => {
  const { s } = c;
  if (s.q.some((q) => q.chain === it.chain && q.k === "cards")) return;
  let last = -1; s.q.forEach((q, k) => { if (q.chain === it.chain) last = k; });
  s.q.splice(last + 1, 0, { p: c.pi, k: "cards", n: 1, chain: it.chain });
};

/* ---------------- cards ---------------- */
RUN.b2savi = (c) => {
  for (const k of others(c)) drawTo(c.s, c.s.players[k], 1, c.rng);
  c.say("every other player drew 1 card."); c.ask({ k: "cards", n: 2 });
};
RUN.b2cacheDraw = (c) => {
  const f = c.args[0];
  if (c.p.food[f] > 0 && hasCards(c.s)) c.ask({ k: "pick", fx: "b2cacheDraw", f, optional: true, opts: [{ v: "yes", label: `Cache 1 ${fname(f)} to draw 1 card` }] });
};
FX.b2cacheDraw = (c, it) => {
  if (!c.x || !(c.p.food[it.f] > 0)) return;
  c.p.food[it.f]--; c.x.cache++; drawTo(c.s, c.p, 1, c.rng); c.say(`cached 1 ${fname(it.f)} and drew 1 card.`);
};
RUN.b2dabchick = (c) => {
  const ids = []; for (let k = 0; k < 3; k++) { const id = draw(c.s, c.rng); if (id) ids.push(id); }
  c.say(`drew ${ids.length} card${ids.length === 1 ? "" : "s"}.`);
  if (ids.length === 1) c.p.hand.push(ids[0]);
  else if (ids.length) c.ask({ k: "pick", fx: "b2dabKeep", ids, opts: ids.map((id) => ({ v: id, label: `Keep ${nm(id)}` })) });
};
FX.b2dabKeep = (c, it, v) => {
  c.p.hand.push(v);
  const rest = it.ids.filter((id) => id !== v);
  if (rest.length === 1) { c.s.deck.push(rest[0]); return c.say("kept 1 card and put 1 on top of the deck."); }
  c.ask({ k: "pick", fx: "b2dabTop", rest, opts: rest.map((id) => ({ v: id, label: `Put ${nm(id)} on top of the deck, discard the other` })) });
};
FX.b2dabTop = (c, it, v) => {
  c.s.deck.push(v); c.s.discard.push(...it.rest.filter((id) => id !== v));
  c.say("kept 1 card, put 1 on top of the deck and discarded 1.");
};
function bleedEnd(c, drawn, lim) {
  if (!drawn.length) return c.say("stopped without drawing.");
  if (drawn.reduce((a, id) => a + BIRD[id].pts, 0) < lim) { for (let k = 0; k < drawn.length; k++) c.tuckCard(); c.say(`stopped and tucked ${drawn.length} drawn card${drawn.length === 1 ? "" : "s"}.`); }
  else { c.s.discard.push(...drawn); c.say(`stopped and discarded ${drawn.map(nm).join(", ")}.`); }
}
function bleed(c, drawn, left, lim) {
  const total = drawn.reduce((a, id) => a + BIRD[id].pts, 0);
  if (left <= 0 || !hasCards(c.s)) return bleedEnd(c, drawn, lim);
  c.ask({ k: "pick", fx: "b2bleed", drawn, left, lim, opts: [
    { v: "draw", label: drawn.length ? `Draw another card (${total} points so far)` : "Draw a card" },
    { v: "stop", label: drawn.length ? `Stop at ${total} points and ${total < lim ? "tuck" : "discard"} the cards` : "Stop without drawing" },
  ] });
}
RUN.b2bleed = (c) => bleed(c, [], +c.args[0], +c.args[1]);
FX.b2bleed = (c, it, v) => {
  if (v === "stop") return bleedEnd(c, it.drawn, it.lim);
  const id = draw(c.s, c.rng); if (!id) return bleedEnd(c, it.drawn, it.lim);
  c.say("drew a card."); bleed(c, [...it.drawn, id], it.left - 1, it.lim);
};
RUN.b2duck = (c) => {
  const ids = []; for (let k = 0; k < 2; k++) { const id = draw(c.s, c.rng); if (id) ids.push(id); }
  c.say(`drew ${ids.length} card${ids.length === 1 ? "" : "s"}.`);
  if (ids.length === 1) c.p.hand.push(ids[0]);
  else if (ids.length) c.ask({ k: "pick", fx: "b2duckKeep", ids, opts: ids.map((id) => ({ v: id, label: `Keep ${nm(id)}` })) });
};
FX.b2duckKeep = (c, it, v) => {
  const other = it.ids.find((id) => id !== v); c.p.hand.push(v);
  if (!others(c).length) { c.s.discard.push(other); return c.say("kept 1 card; no other player to give the second to, so it is discarded."); }
  c.pickPlayer("b2duckGive", { card: other });
};
FX.b2duckGive = (c, it, v) => { c.s.players[v].hand.push(it.card); c.say(`kept 1 card and gave 1 to ${c.s.players[v].name}.`); };
RUN.b2starling = (c) => {
  const id = draw(c.s, c.rng); if (!id) return c.say("the deck is empty.");
  c.s.discard.push(id); const b = BIRD[id]; c.say(`drew and discarded ${b.name}.`);
  if (b.color === "brown" && b.power) c.ask({ k: "pick", fx: "b2starling", card: id, optional: true, opts: [{ v: "copy", label: `Copy the power of ${b.name}` }] });
};
FX.b2starling = (c, it) => { c.say(`copies ${nm(it.card)}.`); c.run(BIRD[it.card].power); };
RUN.b2surf = (c) => {
  for (const q of c.s.players) drawTo(c.s, q, 1, c.rng);
  c.say("every player drew 1 card.");
  if (c.p.hand.length && c.s.tray.length) c.ask({ k: "pick", fx: "b2surfHand", optional: true, opts: c.p.hand.map((id) => cardOpt(id, "Trade away")) });
};
FX.b2surfHand = (c, it, v) => c.ask({ k: "pick", fx: "b2surfTray", give: v, optional: true, opts: c.s.tray.map((id) => cardOpt(id, "Take")) });
FX.b2surfTray = (c, it, v) => {
  const t = c.s.tray.indexOf(v), h = c.p.hand.indexOf(it.give); if (t < 0 || h < 0) return;
  c.s.tray[t] = it.give; c.p.hand[h] = v; c.say(`traded ${nm(it.give)} for ${nm(v)} from the tray.`);
};

/* ---------------- dice and the birdfeeder ---------------- */
RUN.b2resetMay = (c) => {
  c.ask({ k: "food", n: 1, only: c.args[0] });
  c.ask({ k: "pick", fx: "b2resetMay", optional: true, opts: [{ v: "reset", label: "Reset the birdfeeder first" }] });
};
FX.b2resetMay = (c) => { refillFeeder(c.s, c.rng); c.say("reset the birdfeeder."); };
RUN.b2tanager = (c) => {
  c.ask({ k: "pick", fx: "b2tanager", f: c.args[0], opts: [{ v: "reset", label: "Reset the birdfeeder first" }, { v: "keep", label: "Keep the birdfeeder as it is" }] });
};
FX.b2tanager = (c, it, v) => {
  const { s } = c, [a, b] = [...it.f];
  if (v === "reset") { refillFeeder(s, c.rng); c.say("reset the birdfeeder."); } else if (!s.feeder.length) refillFeeder(s, c.rng);
  const hasA = s.feeder.some((d) => hit(d, a)), hasB = s.feeder.some((d) => hit(d, b));
  if (!hasA && !hasB) return c.say(`found no ${fname(a)} or ${fname(b)} in the birdfeeder.`);
  s.q.unshift(...others(c).map((k) => ({ p: k, k: "chooseFood", n: 1, only: it.f })));
  if (hasB) c.ask({ k: "food", n: 1, only: b });
  if (hasA) c.ask({ k: "food", n: 1, only: a });
};
RUN.b2sunbird = (c) => {
  const { s } = c, n = s.players.length;
  refillFeeder(s, c.rng); c.say("reset the birdfeeder.");
  s.q.unshift(...s.players.map((_, k) => ({ p: (c.pi + k) % n, k: "food", n: 1, ...(k ? {} : { hab: c.hab, i: c.idx }) })));
};
RUN.b2rollGainCache = (c) => {
  const f = c.args[0], dice = Array.from({ length: 5 - c.s.feeder.length }, () => roll(c.s, c.rng));
  if (!dice.length) return c.say("no dice outside the birdfeeder to roll.");
  if (!dice.some((d) => hit(d, f))) return c.say(`rolled ${dice.length} dice and found no ${fname(f)}.`);
  gainFood(c.p, f); c.x.cache++; c.say(`rolled ${fname(f)}: gained 1 and cached 1.`); win(c);
};
function plover(c, n, f, held) {
  let face = null, rolls = 0, got = false;
  while (rolls < n && !got) { face = roll(c.s, c.rng); rolls++; got = hit(face, f); }
  if (held >= 0) c.s.feeder[held] = face;
  if (got) { c.x.cache++; c.say(`rolled ${fname(f)} on roll ${rolls} and cached 1.`); win(c); } else c.say(`rolled ${rolls} time${rolls === 1 ? "" : "s"} and found no ${fname(f)}.`);
}
RUN.b2plover = (c) => {
  const [n, f] = c.args;
  if (c.s.feeder.length < 5) return plover(c, +n, f, -1);
  c.ask({ k: "pick", fx: "b2plover", n, f, opts: [...new Set(c.s.feeder)].map((face) => ({ v: face, label: `Roll a ${faceName(face)} die from the birdfeeder` })) });
};
FX.b2plover = (c, it, v) => { const d = c.s.feeder.indexOf(v); if (d >= 0) plover(c, +it.n, it.f, d); };
function crossbillTake(c, f) {
  const { s } = c; if (!s.feeder.length) { refillFeeder(s, c.rng); c.say("rolled a fresh birdfeeder."); }
  const faces = [...new Set(s.feeder)];
  if (faces.length === 1) return crossbillDone(c, faces[0], f);
  c.ask({ k: "pick", fx: "b2crossbillDie", f, opts: faces.map((face) => ({ v: face, label: `Remove a ${faceName(face)} die` })) });
}
function crossbillDone(c, face, f) {
  const d = c.s.feeder.indexOf(face); if (d < 0) return;
  c.s.feeder.splice(d, 1); gainFood(c.p, f); c.say(`removed a ${faceName(face)} die and gained 1 ${fname(f)}.`);
}
RUN.b2crossbill = (c) => {
  const f = c.args[0];
  if (feederSame(c.s)) c.ask({ k: "pick", fx: "b2crossbillReroll", f, opts: [{ v: "reroll", label: "Roll all the dice again first" }, { v: "keep", label: "Keep the dice as they are" }] });
  else crossbillTake(c, f);
};
FX.b2crossbillReroll = (c, it, v) => {
  if (v === "reroll") { refillFeeder(c.s, c.rng); c.say("rolled the birdfeeder again."); }
  crossbillTake(c, it.f);
};
FX.b2crossbillDie = (c, it, v) => crossbillDone(c, v, it.f);
RUN.b2magpie = (c) => {
  const { p } = c, opts = [];
  for (const f of Object.keys(p.food)) if (p.food[f] > 0) opts.push({ v: `f:${f}`, label: `Discard 1 ${fname(f)}` });
  for (const o of allBirds(p)) if (o.x.eggs > 0) opts.push({ v: `e:${o.h}:${o.i}`, label: `Discard 1 egg from ${nm(o.x.id)}` });
  for (const id of p.hand) opts.push({ v: `c:${id}`, label: `Discard ${nm(id)}` });
  if (opts.length) c.ask({ k: "pick", fx: "b2magpie", optional: true, opts });
};
FX.b2magpie = (c, it, v) => {
  const [kind, a, b] = String(v).split(":"), { p } = c;
  if (kind === "f") { if (!(p.food[a] > 0)) return; pay(c, a); }
  else if (kind === "e") { const x = p.board[a]?.[+b]; if (!x?.eggs) return; x.eggs--; }
  else { const i = p.hand.indexOf(a); if (i < 0) return; c.s.discard.push(p.hand.splice(i, 1)[0]); }
  c.say(`discarded ${kind === "f" ? `1 ${fname(a)}` : kind === "e" ? "1 egg" : "1 card"} to take 2 dice.`);
  c.ask({ k: "food", n: 1, cache: true });
  c.ask({ k: "food", n: 1 });
};
RUN.b2heron = (c) => {
  const f = c.args[0], { s } = c;
  refillFeeder(s, c.rng);
  const n = s.feeder.filter((d) => hit(d, f)).length;
  s.feeder = s.feeder.filter((d) => !hit(d, f)); gainFood(c.p, f, n);
  c.say(`reset the birdfeeder and took ${n} ${fname(f)}.`);
  if (!n) return;
  win(c);
  c.ask({ k: "pick", fx: "b2heron", f, optional: true, opts: num(n).map((k) => ({ v: k, label: `Cache ${k} ${fname(f)} on this bird` })) });
};
FX.b2heron = (c, it, v) => {
  const k = Math.min(+v, c.p.food[it.f]); if (k <= 0 || !c.x) return;
  c.p.food[it.f] -= k; c.x.cache += k; c.say(`cached ${k} ${fname(it.f)}.`);
};
RUN.b2seaEagle = (c) => {
  const fs = c.args[0], { s } = c;
  refillFeeder(s, c.rng); c.say("reset the birdfeeder.");
  if (!s.feeder.some((d) => [...fs].some((f) => hit(d, f)))) return c.say(`found no ${[...fs].map(fname).join(" or ")} in the birdfeeder.`);
  s.q.unshift({ p: c.pi, k: "pinkFire", kind: "hunt" });
  c.ask({ k: "food", n: 1, only: fs, cache: true });
};
RUN.b2screech = (c) => {
  const { s } = c; s.feeder = s.feeder.map(() => roll(s, c.rng));
  const got = [...c.args[0]].filter((f) => s.feeder.some((d) => hit(d, f)));
  c.x.cache += got.length; refillFeeder(s, c.rng);
  c.say(got.length ? `rolled the birdfeeder dice, cached ${got.map((f) => `1 ${fname(f)}`).join(" and ")} and reset the birdfeeder.` : "rolled the birdfeeder dice, found nothing to cache and reset the birdfeeder.");
  if (got.length) win(c);
};

/* ---------------- other players, placing birds, copying ---------------- */
RUN.b2tern = (c) => askGive(c, "b2tern", c.args[0]);
FX.b2tern = (c, it, v) => {
  if (!(c.p.food[it.f] > 0) || !c.x) return;
  give(c, it.f, v); const n = c.tuckFromDeck(1), e = lay(c, 1);
  c.say(`gave 1 ${fname(it.f)} to ${c.s.players[v].name}, tucked ${n} card${n === 1 ? "" : "s"} from the deck and laid ${eggWord(e)}.`);
};
RUN.b2parrot = (c) => askGive(c, "b2parrot", "n", { e: +c.args[0], d: +c.args[1] });
FX.b2parrot = (c, it, v) => {
  if (!(c.p.food.n > 0) || !c.x) return;
  give(c, "n", v); c.say(`gave 1 nectar to ${c.s.players[v].name}.`);
  const opts = [];
  if (room(c.x)) opts.push({ v: "lay", label: `Lay ${eggWord(it.e)} on this bird` });
  opts.push({ v: "dice", label: `Take ${it.d} dice from the birdfeeder` });
  c.ask({ k: "pick", fx: "b2parrotPick", e: it.e, d: it.d, opts });
};
FX.b2parrotPick = (c, it, v) => {
  if (v === "lay") c.say(`laid ${eggWord(lay(c, it.e))}.`); else c.ask({ k: "food", n: it.d });
};
RUN.b2phainopepla = (c) => {
  const opts = adjacent(c.p, c.hab, c.idx).map(([h, i]) => ({ h, i, b: BIRD[c.p.board[h][i].id] })).filter(({ b }) => b.color === "brown" && !copier(b.power))
    .map(({ h, i, b }) => ({ v: `${h}:${i}`, label: `Activate ${b.name} (${HAB[h].name})` }));
  if (!opts.length) return c.say("no adjacent bird has a brown power it can use.");
  if (opts.length === 1) return FX.b2phainopepla(c, {}, opts[0].v);
  c.ask({ k: "pick", fx: "b2phainopepla", opts });
};
FX.b2phainopepla = (c, it, v) => {
  const [h, i] = String(v).split(":"), x = c.p.board[h]?.[+i]; if (!x) return;
  c.say(`activates ${nm(x.id)}.`); c.s.q.unshift({ p: c.pi, k: "power", hab: h, i: +i });
};
RUN.b2eggPlay = (c) => {
  const hab = HAB_SHORT[c.args[0]];
  if (span(c.p.board[hab]) >= 5 || !c.p.hand.some((id) => BIRD[id].hab.includes(hab))) return c.say(`cannot play another bird in the ${HAB[hab].name}.`);
  const opts = allBirds(c.p).filter((o) => o.x.eggs > 0).map((o) => ({ v: `${o.h}:${o.i}`, label: `Discard 1 egg from ${nm(o.x.id)} (${HAB[o.h].name})` }));
  if (opts.length) c.ask({ k: "pick", fx: "b2eggPlay", target: hab, optional: true, opts });
};
FX.b2eggPlay = (c, it, v) => {
  const [h, i] = String(v).split(":"), x = c.p.board[h]?.[+i]; if (!x?.eggs) return;
  x.eggs--; c.say(`discarded 1 egg from ${nm(x.id)}.`);
  c.ask({ k: "playExtra", target: it.target });
};
