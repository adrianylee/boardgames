// Engine handlers for group b1 power codes. See the power registry contract.
import { BIRD, BASE_FOODS, HAB_SHORT, wingUnder } from "../../public/rules.js";
import { ev, nm, fname, allBirds, span, room, nestOk, foodTotal, gainFood, draw, drawTo, roll, refillFeeder, refillTray, resetTray, takeDie, adjacent, shuffle } from "../table.js";

export const RUN = {}, FX = {}, FOODS = {}, TUCK = {}, PINK = {};

const HNAME = { forest: "Woodland", grassland: "Meadow", wetland: "Wetland" };
// Opposite faces of the birdfeeder die (assumed layout; see report).
const OPPOSITE = { base: { w: "b", b: "w", s: "f", f: "s", m: "w/s", "w/s": "m" }, oceania: { w: "b/n", "b/n": "w", "s/n": "f", f: "s/n", m: "w/s", "w/s": "m" } };
const COPYLESS = /^(repeat|repeatHunt|copy|b1Thrasher|b1Drongo)/;

const others = (s, pi) => s.players.map((_, k) => k).filter((k) => k !== pi);
const fromMe = (s, pi) => s.players.map((_, k) => (pi + k) % s.players.length);
const lay = (x, n) => { const k = Math.max(0, Math.min(n, BIRD[x.id].eggs - x.eggs)); x.eggs += k; return k; };
const take = (c, n) => { const out = []; for (let k = 0; k < n; k++) { const t = draw(c.s, c.rng); if (!t) break; out.push(t); } return out; };
const win = (c) => { if (c.b.hunter) c.hunted(); };
const spots = (p, pred) => allBirds(p).filter(({ x, h, i }) => pred(x, h, i)).map(({ x, h, i }) => ({ v: `${h}:${i}`, label: `${nm(x.id)} (${HNAME[h]})` }));
const at = (p, v) => { const [h, i] = v.split(":"); return p.board[h][+i]; };
const handOpts = (p, pred = () => true) => p.hand.filter(pred).map((id) => ({ v: id, label: nm(id) }));
const trayOpts = (s, pred = () => true) => s.tray.filter(pred).map((id) => ({ v: id, label: nm(id) }));
const fromTray = (s, id) => { const k = s.tray.indexOf(id); if (k >= 0) s.tray.splice(k, 1); return k >= 0; };
const hasFood = (id, f) => BIRD[id].cost.includes(f);
const copyable = (id) => !!BIRD[id].power && !COPYLESS.test(BIRD[id].power);
const toPlayers = (s, pi) => s.players.map((q, k) => ({ v: k, label: k === pi ? `${q.name} (you)` : q.name }));
// Ask a pick; with a single option and nothing optional, resolve it at once.
function choose(c, fx, opts, extra = {}, optional = false) {
  if (!opts.length) return false;
  if (opts.length === 1 && !optional) { FX[fx](c, { hab: c.hab, i: c.idx, fx, ...extra }, opts[0].v); return true; }
  c.ask({ k: "pick", fx, opts, optional, ...extra }); return true;
}
// Put cards back on top of the deck in an order the player picks (first pick ends on top).
function order(c, rest, placed = []) {
  if (rest.length <= 1) { const fin = [...placed, ...rest]; for (let k = fin.length - 1; k >= 0; k--) c.s.deck.push(fin[k]); return; }
  c.ask({ k: "pick", fx: "b1Order", opts: rest.map((id) => ({ v: id, label: `Next from the top: ${nm(id)}` })), rest, placed });
}
FX.b1Order = (c, it, v) => order(c, it.rest.filter((id) => id !== v), [...it.placed, v]);

/* ---------- feeder dice ---------- */
RUN.b1Die = (c) => c.ask({ k: "food", n: 1 });
RUN.b1FewestDie = (c) => {
  const row = HAB_SHORT[c.args[0]], counts = c.s.players.map((q) => q.board[row].length), low = Math.min(...counts);
  const who = fromMe(c.s, c.pi).filter((k) => counts[k] === low);
  c.say(`players with ${low} birds in the ${HNAME[row]} take a die.`);
  for (const k of who.reverse()) c.s.q.unshift({ p: k, hab: c.hab, i: c.idx, k: "food", n: 1 });
};
RUN.b1Wryneck = (c) => {
  const n = c.s.players.length, near = [...new Set([(c.pi + 1) % n, (c.pi - 1 + n) % n])].filter((k) => k !== c.pi);
  if (near.every((k) => foodTotal(c.p) > foodTotal(c.s.players[k]))) c.ask({ k: "food", n: 1 });
  else c.say("a neighbour holds as much food or more.");
};
RUN.b1Plover = (c) => { if (c.p.hand.length) c.ask({ k: "tuck", then: "b1Plover" }); };
TUCK.b1Plover = (c) => { choose(c, "b1PloverStart", toPlayers(c.s, c.pi)); };
FX.b1PloverStart = (c, it, v) => {
  const n = c.s.players.length;
  for (let k = n - 1; k >= 0; k--) c.s.q.unshift({ p: (v + k) % n, hab: c.hab, i: c.idx, k: "food", n: 1 });
  c.say(`each player takes a die, starting with ${c.s.players[v].name}.`);
};
RUN.b1Pair = (c) => {
  const seen = {}; for (const f of c.s.feeder) seen[f] = (seen[f] ?? 0) + 1;
  const opts = Object.keys(seen).filter((f) => seen[f] >= 2).flatMap((f) => f.split("/").map((k) => ({ v: `${f}|${k}`, label: `Take a die showing ${f.split("/").map(fname).join("/")}${f.includes("/") ? `: gain ${fname(k)}` : ""}` })));
  if (!choose(c, "b1Pair", opts)) c.say("no two dice match.");
};
FX.b1Pair = (c, it, v) => {
  const [face, f] = v.split("|"), k = c.s.feeder.indexOf(face); if (k < 0) return;
  c.s.feeder.splice(k, 1); gainFood(c.p, f); c.say(`took a ${fname(f)} die.`);
};
RUN.b1Warbler = (c) => {
  const face = roll(c.s, c.rng), opp = OPPOSITE[c.s.dice][face] ?? face;
  const kinds = [...new Set([...face.split("/"), ...opp.split("/")])];
  c.say(`rolled ${face.split("/").map(fname).join("/")}; the opposite face shows ${opp.split("/").map(fname).join("/")}.`);
  choose(c, "b1Gain", kinds.map((k) => ({ v: k, label: `Gain 1 ${fname(k)}` })));
};
FX.b1Gain = (c, it, v) => { gainFood(c.p, v); c.say(`gained 1 ${fname(v)}.`); };
RUN.b1Absent = (c) => {
  const here = new Set(c.s.feeder.flatMap((f) => f.split("/"))), kinds = [...BASE_FOODS, ...(c.s.opts.oceania ? ["n"] : [])].filter((f) => !here.has(f));
  if (kinds.length) c.ask({ k: "chooseFood", n: 1, only: kinds.join("") });
};

/* ---------- reset the feeder ---------- */
const takeAll = (c, f) => { let n = 0; c.s.feeder = c.s.feeder.filter((d) => (d === f ? (n++, false) : true)); gainFood(c.p, f, n); return n; };
RUN.b1Noddy = (c) => {
  refillFeeder(c.s, c.rng); c.say("reset the birdfeeder.");
  const n = takeAll(c, "f"); c.say(`gained ${n} fish.`);
  if (n && (c.s.deck.length || c.s.discard.length)) c.ask({ k: "foods", fx: "b1Noddy", max: n, only: "f", optional: true, count: 0 });
};
FOODS.b1Noddy = (c, it) => {
  c.tuckFromDeck(1); c.say("discarded 1 fish and tucked a card."); it.count++;
  if (it.count >= it.max || !c.p.food.f) c.s.q.shift();
};
RUN.b1Kite = (c) => {
  refillFeeder(c.s, c.rng); c.say("reset the birdfeeder.");
  if (!takeDie(c.s, c.p, "m", c.rng)) return c.say("no mouse in the feeder.");
  c.say("gained 1 mouse."); win(c);
  const opts = others(c.s, c.pi).map((k) => ({ v: k, label: `Give the mouse to ${c.s.players[k].name}` }));
  if (room(c.x) && opts.length) c.ask({ k: "pick", fx: "b1Kite", optional: true, opts });
};
FX.b1Kite = (c, it, v) => {
  if (!(c.p.food.m > 0)) return;
  c.p.food.m--; c.s.players[v].food.m++; const n = lay(c.x, 3);
  c.say(`gave a mouse to ${c.s.players[v].name} and laid ${n} egg${n === 1 ? "" : "s"}.`);
};
RUN.b1Shrikethrush = (c) => {
  refillFeeder(c.s, c.rng); c.say("reset the birdfeeder.");
  const n = takeAll(c, "m"); c.say(`gained ${n} mouse${n === 1 ? "" : "s"}.`);
  if (!n) return;
  win(c); c.ask({ k: "foods", fx: "b1Shrikethrush", max: n, only: "m", optional: true, count: 0 });
};
FOODS.b1Shrikethrush = (c, it) => {
  c.x.cache++; c.say("cached 1 mouse."); it.count++;
  if (it.count >= it.max || !c.p.food.m) c.s.q.shift();
};
RUN.b1BlueDuck = (c) => {
  refillFeeder(c.s, c.rng); c.say("reset the birdfeeder.");
  if (c.s.feeder.some((f) => f.split("/").includes("m"))) return c.say("there is a mouse in the feeder.");
  if (lay(c.x, 1)) c.say("laid 1 egg on itself.");
};
RUN.b1Eleonora = (c) => {
  const dice = Array.from({ length: 5 - c.s.feeder.length }, () => roll(c.s, c.rng)), hit = dice.some((f) => f.split("/").includes("m"));
  c.say(dice.length ? `rolled ${dice.length} dice and ${hit ? "found a mouse" : "missed"}.` : "no dice outside the feeder to roll.");
  if (hit) { lay(c.x, 1); win(c); }
};

/* ---------- supply food ---------- */
RUN.b1Anyone = (c) => {
  const f = c.args[0];
  if (others(c.s, c.pi).some((k) => c.s.players[k].food[f] > 0)) { gainFood(c.p, f); c.say(`gained 1 ${fname(f)}.`); win(c); }
};
RUN.b1Rosella = (c) => { for (const q of c.s.players) gainFood(q, "n"); gainFood(c.p, "s"); c.say("every player gained 1 nectar; you also gained 1 seed."); };
RUN.b1Crane = (c) => {
  const top = c.s.discard.at(-1);
  if (top && hasFood(top, "s")) { gainFood(c.p, "s"); c.say(`${nm(top)} costs a seed: gained 1 seed.`); }
};
RUN.b1Flycatcher = (c) => {
  const t = draw(c.s, c.rng); if (!t) return;
  c.s.discard.push(t);
  if (hasFood(t, "w")) { gainFood(c.p, "w"); c.x.cache++; c.say(`discarded ${nm(t)}: gained and cached 1 insect.`); } else c.say(`discarded ${nm(t)}.`);
};
RUN.b1Jay = (c) => {
  const have = Object.entries(c.x.ct ?? {}).filter(([, n]) => n > 0).map(([f]) => f);
  if (have.length) c.ask({ k: "pick", fx: "b1Gain", optional: true, opts: have.map((f) => ({ v: f, label: `Gain 1 ${fname(f)}` })) });
  if (foodTotal(c.p)) c.ask({ k: "foods", fx: "b1Jay", max: 1, optional: true });
};
FOODS.b1Jay = (c, it, f) => {
  const x = c.x; x.cache++; x.ct = { ...(x.ct ?? {}), [f]: (x.ct?.[f] ?? 0) + 1 };
  if (f === "n") c.p.spent[it.hab]--;
  c.s.q.shift(); c.say(`cached 1 ${fname(f)}.`);
  const nxt = c.s.q[0], opt = { v: f, label: `Gain 1 ${fname(f)}` };
  if (nxt?.fx === "b1Gain" && nxt.p === c.pi) { if (!nxt.opts.some((o) => o.v === f)) nxt.opts.push(opt); }
  else c.ask({ k: "pick", fx: "b1Gain", optional: true, opts: [opt] });
};
RUN.b1Serin = (c) => {
  const n = foodTotal(c.p); if (!n) return;
  c.ask({ k: "pick", fx: "b1Serin", optional: true, opts: [{ v: "yes", label: `Discard all ${n} food to tuck 3` }] });
};
FX.b1Serin = (c) => {
  if (!foodTotal(c.p)) return;
  c.p.spent[c.hab] += c.p.food.n; for (const f of Object.keys(c.p.food)) c.p.food[f] = 0;
  const n = c.tuckFromDeck(3); c.say(`discarded all food and tucked ${n}.`);
};
RUN.b1Starling = (c) => { if (foodTotal(c.p)) c.ask({ k: "foods", fx: "b1Starling", max: 3, optional: true, count: 0 }); };
FOODS.b1Starling = (c, it) => {
  c.tuckFromDeck(1); it.count++; c.say("discarded 1 food and tucked a card.");
  if (it.count === 1) c.s.q.splice(1, 0, { p: c.pi, hab: c.hab, i: c.idx, k: "food", n: 1 });
  if (it.count >= it.max || !foodTotal(c.p)) c.s.q.shift();
};
RUN.b1Kelp = (c) => { if (foodTotal(c.p) && (c.s.deck.length || c.s.discard.length)) c.ask({ k: "foods", fx: "b1Kelp", max: 99, optional: true }); };
FOODS.b1Kelp = (c) => {
  drawTo(c.s, c.p, 1, c.rng); c.say("discarded 1 food and drew 1 card.");
  if (!foodTotal(c.p) || !(c.s.deck.length || c.s.discard.length)) c.s.q.shift();
};
RUN.b1Bushlark = (c) => { if (c.p.food.s > 0 && room(c.x)) c.ask({ k: "foods", fx: "b1Bushlark", max: 1, only: "s", optional: true }); };
FOODS.b1Bushlark = (c) => { c.s.q.shift(); const n = lay(c.x, 2); c.say(`discarded 1 seed and laid ${n} egg${n === 1 ? "" : "s"}.`); };
RUN.b1Argus = (c) => {
  if (!c.p.board.forest.some((x) => room(x))) return;
  choose(c, "b1Argus", ["w", "s", "b"].filter((f) => c.p.food[f] > 0).map((f) => ({ v: f, label: `Cache 1 ${fname(f)}` })), {}, true);
};
FX.b1Argus = (c, it, v) => {
  if (!(c.p.food[v] > 0)) return;
  c.p.food[v]--; c.x.cache++; c.say(`cached 1 ${fname(v)}.`);
  c.ask({ k: "layOn", only: c.p.board.forest.map((_, i) => ["forest", i]) });
};
RUN.b1Tragopan = (c) => { if (others(c.s, c.pi).length && room(c.x) && foodTotal(c.p)) c.ask({ k: "foods", fx: "b1Tragopan", max: 1, optional: true }); };
FOODS.b1Tragopan = (c, it, f) => {
  c.s.q.shift(); if (f === "n") c.p.spent[it.hab]--;
  c.pickPlayer("b1TragopanGive", { f });
};
FX.b1TragopanGive = (c, it, v) => {
  c.s.players[v].food[it.f]++; const n = lay(c.x, 2);
  c.say(`gave 1 ${fname(it.f)} to ${c.s.players[v].name} and laid ${n} eggs.`);
};
RUN.b1Nutcracker = (c) => nut(c, []);
function nut(c, chosen) {
  const opts = spots(c.p, (x, h, i) => h === "forest" && !chosen.includes(`${h}:${i}`));
  if (!opts.length || !c.p.food.s || chosen.length >= 5) return;
  c.ask({ k: "pick", fx: "b1Nutcracker", optional: true, opts, chosen });
}
FX.b1Nutcracker = (c, it, v) => {
  if (!(c.p.food.s > 0)) return;
  c.p.food.s--; at(c.p, v).cache++; c.say(`cached 1 seed on ${nm(at(c.p, v).id)}.`);
  nut(c, [...it.chosen, v]);
};

/* ---------- eggs ---------- */
RUN.b1Sparrow = (c) => { if ((c.x.eggs === 2 || c.x.eggs === 3) && lay(c.x, 1)) c.say("laid 1 egg on itself."); };
RUN.b1Eider = (c) => {
  if (!c.x.eggs) return;
  choose(c, "b1Eider", adjacent(c.p, c.hab, c.idx).filter(([h, i]) => room(c.p.board[h][i])).map(([h, i]) => ({ v: `${h}:${i}`, label: `Move an egg to ${nm(c.p.board[h][i].id)}` })), {}, true);
};
FX.b1Eider = (c, it, v) => {
  const t = at(c.p, v); if (!c.x.eggs || !t || !room(t)) return;
  c.x.eggs--; t.eggs++; drawTo(c.s, c.p, 1, c.rng); c.say(`moved an egg to ${nm(t.id)} and drew 1 card.`);
};
RUN.b1Wren = (c) => { if (c.p.hand.length) c.ask({ k: "pick", fx: "b1Wren", optional: true, opts: handOpts(c.p) }); };
FX.b1Wren = (c, it, v) => {
  const k = c.p.hand.indexOf(v); if (k < 0) return;
  c.p.hand.splice(k, 1); c.s.discard.push(v);
  const nest = BIRD[v].nest;
  c.say(`discarded ${nm(v)}.`);
  choose(c, "b1WrenLay", spots(c.p, (x) => room(x) && (nest === "any" || nestOk(x, nest))));
};
FX.b1WrenLay = (c, it, v) => { const x = at(c.p, v), n = lay(x, 2); c.say(`laid ${n} egg${n === 1 ? "" : "s"} on ${nm(x.id)}.`); };
RUN.b1Meadowlark = (c) => {
  const n = lay(c.x, 2); c.say(`laid ${n} egg${n === 1 ? "" : "s"} on itself.`);
  for (const k of fromMe(c.s, c.pi).slice(1).reverse()) {
    const only = allBirds(c.s.players[k]).filter(({ x }) => nestOk(x, c.args[0])).map(({ h, i }) => [h, i]);
    if (only.length) c.s.q.unshift({ p: k, hab: c.hab, i: c.idx, k: "layOn", only });
  }
};
RUN.b1CanadaWarbler = (c) => c.ask({ k: "pick", fx: "b1CanadaWarbler", opts: [{ v: "egg", label: "Every player lays 1 egg" }, { v: "card", label: "Every player draws 1 card" }] });
FX.b1CanadaWarbler = (c, it, v) => {
  if (v === "card") { for (const q of c.s.players) drawTo(c.s, q, 1, c.rng); return c.say("every player drew 1 card."); }
  c.say("every player lays 1 egg.");
  for (const k of fromMe(c.s, c.pi).reverse()) c.s.q.unshift({ p: k, hab: c.hab, i: c.idx, k: "layOn" });
};

/* ---------- draw and tuck from the deck ---------- */
RUN.b1BothDraw = (c) => c.pickPlayer("b1BothDraw");
FX.b1BothDraw = (c, it, v) => { drawTo(c.s, c.p, 1, c.rng); drawTo(c.s, c.s.players[v], 1, c.rng); c.say(`you and ${c.s.players[v].name} drew 1 card.`); };
RUN.b1Gull = (c) => {
  const d = take(c, 2);
  choose(c, "b1Gull", d.map((id) => ({ v: id, label: `Tuck ${nm(id)}, keep the other` })), { drawn: d });
};
FX.b1Gull = (c, it, v) => { for (const id of it.drawn) if (id === v) c.tuckCard(); else c.p.hand.push(id); c.say("tucked 1 card and kept the other."); };
RUN.b1Return = (c) => {
  const d = take(c, 2);
  choose(c, "b1Return", d.map((id) => ({ v: id, label: `Keep ${nm(id)}, return the other` })), { drawn: d });
};
FX.b1Return = (c, it, v) => { for (const id of it.drawn) if (id === v) c.p.hand.push(id); else c.s.deck.push(id); c.say("kept 1 card and returned 1 to the deck."); };
RUN.b1Scaup = (c) => {
  const d = take(c, 3);
  choose(c, "b1Scaup", d.flatMap((id) => [{ v: `k:${id}`, label: `Keep ${nm(id)}` }, { v: `t:${id}`, label: `Tuck ${nm(id)}` }]), { drawn: d });
};
FX.b1Scaup = (c, it, v) => {
  const id = v.slice(2);
  if (v[0] === "k") c.p.hand.push(id); else c.tuckCard();
  c.say(`${v[0] === "k" ? "kept" : "tucked"} 1 card.`); order(c, it.drawn.filter((d) => d !== id));
};
RUN.b1Gyr = (c) => {
  const d = take(c, 3), ok = d.filter((id) => wingUnder(BIRD[id], +c.args[0]));
  if (!ok.length) { c.say("no card was small enough."); return order(c, d); }
  choose(c, "b1Gyr", ok.map((id) => ({ v: id, label: `Tuck ${nm(id)}` })), { drawn: d });
};
FX.b1Gyr = (c, it, v) => { c.tuckCard(); win(c); c.say("tucked 1 card."); order(c, it.drawn.filter((d) => d !== v)); };
RUN.b1Goose = (c) => {
  if (!others(c.s, c.pi).length) return c.say("no other player to give a card to.");
  const d = take(c, 2);
  choose(c, "b1Goose", d.map((id) => ({ v: id, label: `Keep ${nm(id)}, give the other` })), { drawn: d });
};
FX.b1Goose = (c, it, v) => {
  c.p.hand.push(v); const rest = it.drawn.filter((id) => id !== v);
  if (rest.length) c.pickPlayer("b1GooseGive", { card: rest[0] });
};
FX.b1GooseGive = (c, it, v) => { c.s.players[v].hand.push(it.card); c.say(`gave a card to ${c.s.players[v].name}.`); };
RUN.b1Teal = (c) => {
  const d = take(c, 3), wet = d.filter((id) => BIRD[id].hab.includes("wetland"));
  c.s.discard.push(...d.filter((id) => !wet.includes(id)));
  if (!wet.length) return c.say("no Wetland bird.");
  choose(c, "b1Teal", wet.flatMap((id) => [{ v: `h:${id}`, label: `Add ${nm(id)} to your hand` }, { v: `t:${id}`, label: `Tuck ${nm(id)}` }]), { drawn: wet });
};
FX.b1Teal = (c, it, v) => {
  const id = v.slice(2);
  if (v[0] === "h") c.p.hand.push(id); else c.tuckCard();
  c.s.discard.push(...it.drawn.filter((d) => d !== id)); c.say(`${v[0] === "h" ? "kept" : "tucked"} ${nm(id)}.`);
};
RUN.b1Ibis = (c) => {
  c.s.discard = shuffle(c.s.discard, c.rng);
  const d = []; for (let k = 0; k < 2 && c.s.discard.length; k++) d.push(c.s.discard.pop());
  choose(c, "b1Ibis", d.flatMap((id) => [{ v: `h:${id}`, label: `Add ${nm(id)} to your hand` }, { v: `t:${id}`, label: `Tuck ${nm(id)}` }]), { drawn: d });
};
FX.b1Ibis = FX.b1Teal;
RUN.b1Nightjar = (c) => {
  const drawn = []; let n = 0;
  for (;;) { const t = draw(c.s, c.rng); if (!t) break; drawn.push(t); if (BIRD[t].hab.includes("forest")) n++; else break; }
  c.s.discard.push(...drawn); c.x.cache += n;
  c.say(`drew ${drawn.length}, ${n} Woodland: cached ${n} insect${n === 1 ? "" : "s"}.`);
  if (n) win(c);
};
RUN.b1Flamingo = (c) => c.pickPlayer("b1Flamingo");
FX.b1Flamingo = (c, it, v) => flam(c, c.s.players[v].cubes.wetland, 0);
function flam(c, left, done) {
  if (left > 0 && c.p.hand.length) return c.ask({ k: "pick", fx: "b1FlamingoTuck", opts: handOpts(c.p), left, done });
  if (done) { drawTo(c.s, c.p, done, c.rng); c.say(`tucked ${done} and drew ${done}.`); }
}
FX.b1FlamingoTuck = (c, it, v) => {
  const k = c.p.hand.indexOf(v); if (k < 0) return;
  c.p.hand.splice(k, 1); c.tuckCard(); flam(c, it.left - 1, it.done + 1);
};
RUN.b1Fernbird = (c) => {
  const t = draw(c.s, c.rng); if (!t) return;
  if (!hasFood(t, "w")) { c.s.discard.push(t); return c.say(`discarded ${nm(t)}.`); }
  const opts = [{ v: "keep", label: `Keep ${nm(t)}` }]; if (room(c.x)) opts.push({ v: "lay", label: `Discard ${nm(t)} and lay 1 egg here` });
  choose(c, "b1Fernbird", opts, { drawn: [t] });
};
FX.b1Fernbird = (c, it, v) => {
  if (v === "keep") { c.p.hand.push(it.drawn[0]); return c.say("kept the card."); }
  c.s.discard.push(it.drawn[0]); lay(c.x, 1); c.say("discarded the card and laid 1 egg.");
};
RUN.b1Falcon = (c) => {
  const t = draw(c.s, c.rng); if (!t) return;
  if (hasFood(t, "w") || hasFood(t, "m")) { c.say(`caught ${nm(t)}.`); c.tuckCard(); win(c); } else { c.s.discard.push(t); c.say(`missed ${nm(t)}.`); }
};
RUN.b1Butcher = (c) => {
  const t = draw(c.s, c.rng); if (!t) return;
  if (wingUnder(BIRD[t], +c.args[0])) { c.x.cache++; c.say(`caught ${nm(t)} and cached 1 ${fname(c.args[1])}.`); c.tuckCard(); win(c); } else { c.s.discard.push(t); c.say(`missed ${nm(t)}.`); }
};

/* ---------- tuck from hand ---------- */
RUN.b1Wigeon = (c) => {
  for (const k of fromMe(c.s, c.pi).reverse()) {
    const q = c.s.players[k], wet = q.board.wetland; if (!q.hand.length || !wet.length) continue;
    const base = { p: k, own: c.pi, oh: c.hab, oi: c.idx };
    if (wet.length === 1) c.s.q.unshift({ ...base, hab: "wetland", i: 0, k: "tuck", then: "b1Wigeon" });
    else c.s.q.unshift({ ...base, hab: "wetland", i: 0, k: "pick", fx: "b1WigeonBird", optional: true, opts: spots(q, (x, h) => h === "wetland") });
  }
};
FX.b1WigeonBird = (c, it, v) => {
  const [, i] = v.split(":");
  c.s.q.unshift({ p: c.pi, own: it.own, oh: it.oh, oi: it.oi, hab: "wetland", i: +i, k: "tuck", then: "b1Wigeon" });
};
TUCK.b1Wigeon = (c, it) => {
  if (c.pi !== it.own) return;
  const wig = c.p.board[it.oh]?.[it.oi]; if (!wig) return;
  const n = c.tuckFromDeck(1, wig); if (n) ev(c.s, c.pi, `${nm(wig.id)}: tucked a card from the deck.`);
};
RUN.b1Herring = (c) => { if (c.p.hand.length && c.s.discard.length) c.ask({ k: "tuck", then: "b1Herring" }); };
TUCK.b1Herring = (c) => { const t = c.s.discard.pop(); if (t) { c.p.hand.push(t); c.say(`took ${nm(t)} from the discard pile.`); } };
RUN.b1Goldcrest = (c) => { if (c.p.hand.length >= 2 && span(c.p.board.forest) < 5) c.ask({ k: "pick", fx: "b1Goldcrest", optional: true, opts: handOpts(c.p) }); };
FX.b1Goldcrest = (c, it, v) => {
  const k = c.p.hand.indexOf(v); if (k < 0) return;
  c.p.hand.splice(k, 1); c.s.discard.push(v); c.say(`discarded ${nm(v)}.`);
  if (c.p.hand.length && span(c.p.board.forest) < 5) c.ask({ k: "playExtra", target: "forest" });
};
RUN.b1Drongo = (c) => {
  const opts = c.p.hand.filter((id) => BIRD[id].color === "brown").flatMap((id) => [{ v: `t:${id}`, label: `Tuck ${nm(id)}` }, ...(copyable(id) ? [{ v: `c:${id}`, label: `Tuck ${nm(id)} and use its power` }] : [])]);
  if (opts.length) c.ask({ k: "pick", fx: "b1Drongo", optional: true, opts });
};
FX.b1Drongo = (c, it, v) => {
  const id = v.slice(2), k = c.p.hand.indexOf(id); if (k < 0) return;
  c.p.hand.splice(k, 1); c.tuckCard(); c.say(`tucked ${nm(id)}.`);
  if (v[0] === "c") c.run(BIRD[id].power);
};
RUN.b1Cockatiel = (c) => { if (c.p.food.s > 0 && c.s.tray.length) c.ask({ k: "foods", fx: "b1Cockatiel", max: 1, only: "s", optional: true }); };
FOODS.b1Cockatiel = (c) => {
  c.s.q.shift(); c.say("discarded 1 seed.");
  choose(c, "b1CockatielTake", trayOpts(c.s));
};
FX.b1CockatielTake = (c, it, v) => { if (fromTray(c.s, v)) { c.tuckCard(); c.say(`tucked ${nm(v)} from the tray.`); } };
RUN.b1Harlequin = (c) => {
  if (!c.s.tray.length) return;
  choose(c, "b1Harlequin", ["w", "f"].filter((f) => c.p.food[f] > 0).map((f) => ({ v: f, label: `Discard 1 ${fname(f)}` })), {}, true);
};
FX.b1Harlequin = (c, it, v) => { if (!(c.p.food[v] > 0)) return; c.p.food[v]--; c.say(`discarded 1 ${fname(v)}.`); trayTuck(c, 2); };
function trayTuck(c, left) {
  if (left > 0 && c.s.tray.length) c.ask({ k: "pick", fx: "b1HarlequinTuck", optional: left < 2, opts: trayOpts(c.s), left });
}
FX.b1HarlequinTuck = (c, it, v) => { if (fromTray(c.s, v)) { c.tuckCard(); c.say(`tucked ${nm(v)} from the tray.`); } trayTuck(c, it.left - 1); };

/* ---------- the bird tray ---------- */
RUN.b1TrayHab = (c) => { const ids = c.s.tray.filter((t) => BIRD[t].hab.includes(HAB_SHORT[c.args[0]])); if (ids.length) c.ask({ k: "trayPick", only: ids }); else c.say("no matching card in the tray."); };
const NEXT = {
  thrasher: (c) => {
    const opts = c.s.tray.filter((t) => BIRD[t].color === "brown").flatMap((id) => [{ v: `d:${id}`, label: `Discard ${nm(id)}` }, ...(copyable(id) ? [{ v: `c:${id}`, label: `Discard ${nm(id)} and use its power` }] : [])]);
    if (opts.length) c.ask({ k: "pick", fx: "b1Thrasher", optional: true, opts }); else c.say("no brown power in the tray.");
  },
  seed: (c) => { const ids = c.s.tray.filter((t) => hasFood(t, "s")); if (ids.length) c.ask({ k: "trayPick", only: ids }); else c.say("no seed card in the tray."); },
  eagle: (c) => eagle(c, 0, 0),
};
const prep = (c, next, canGo) => {
  const opts = [];
  if (next !== "eagle") opts.push({ v: "reset", label: "Reset the tray first" });
  if (c.s.tray.length < 3) opts.push({ v: "refill", label: "Refill the tray first" });
  if (canGo) opts.push({ v: "go", label: "Use the tray as it is" });
  if (opts.length) c.ask({ k: "pick", fx: "b1TrayPrep", optional: true, opts, next });
};
FX.b1TrayPrep = (c, it, v) => {
  if (v === "reset") resetTray(c.s, c.rng); else if (v === "refill") refillTray(c.s, c.rng);
  NEXT[it.next](c);
};
RUN.b1Thrasher = (c) => prep(c, "thrasher", c.s.tray.some((t) => BIRD[t].color === "brown"));
RUN.b1TraySeed = (c) => prep(c, "seed", c.s.tray.some((t) => hasFood(t, "s")));
FX.b1Thrasher = (c, it, v) => {
  const id = v.slice(2); if (!fromTray(c.s, id)) return;
  c.s.discard.push(id); c.say(`discarded ${nm(id)} from the tray.`);
  if (v[0] === "c") c.run(BIRD[id].power);
};
RUN.b1Eagle = (c) => { if (c.s.tray.length < 3) prep(c, "eagle", true); else eagle(c, 0, 0); };
function eagle(c, total, n) {
  const opts = trayOpts(c.s, (t) => total + (BIRD[t].len ?? 0) < 45);
  if (opts.length) c.ask({ k: "pick", fx: "b1Eagle", optional: true, opts, total, n });
}
FX.b1Eagle = (c, it, v) => {
  if (!fromTray(c.s, v)) return;
  c.tuckCard(); c.say(`tucked ${nm(v)} from the tray.`); if (!it.n) win(c);
  eagle(c, it.total + (BIRD[v].len ?? 0), it.n + 1);
};
