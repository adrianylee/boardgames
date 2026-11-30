// Kaiten Party bots. A bot sees what its seat sees: its own hand and menu draw, everyone's trays, desserts and hand sizes.
// Every move is a plain action for engine.act, dry-run on a copy before it is returned.
import { CARDS, TYPES } from "../public/cards.js";
import { act, eff, kind, place, scoreRound, scoreDesserts } from "./engine.js";

export const ERR = { normal: 0.22, hard: 0.03 };

export function botSeat(s) {
  if (s.phase === "choose") return s.players.findIndex((p) => p.bot && !p.choice);
  if (s.phase === "menu") return s.players[s.menu.pi].bot ? s.menu.pi : -1;
  return -1;
}
export const botToMove = (s) => botSeat(s) >= 0;

const key = (id) => `${CARDS[id].type}.${CARDS[id].v}`;
const uniq = (ids) => [...new Map(ids.map((id) => [key(id), id])).values()];
const isDessert = (e) => TYPES[kind(e)]?.cat === "dessert";

// The table as the bot can know it, with its own tray ready to be edited.
const world = (s) => ({
  opts: s.opts, turn: s.turn, uraPlace: s.uraPlace, queue: [], events: [], seq: 0, wd: 0.35 + 0.65 * (s.round / s.opts.rounds),
  players: s.players.map((p) => ({ id: p.id, tray: structuredClone(p.tray), desserts: structuredClone(p.desserts), ura: p.ura, score: 0, hand: [] })),
});
const fork = (w, seat) => ({ ...w, queue: [], events: [], players: w.players.map((p, i) => (i === seat ? { ...p, tray: structuredClone(p.tray) } : p)) });

// Rough chance that a set still needing `need` cards gets finished with `left` picks to go.
const chance = (need, left) => (need <= 0 ? 1 : left < need ? 0 : 0.75 ** need * Math.min(1, (left + 1) / (need + 4)));

// Credit for sets that are not complete yet, which the scoring rules count as nothing.
function extra(w, p, left) {
  const n = (k) => p.tray.filter((e) => kind(e) === k).length, icons = (k) => p.tray.filter((e) => kind(e) === k).reduce((a, e) => a + (eff(e).icons ?? 0), 0);
  let x = 0;
  if (n("sashimi") % 3) x += 10 * chance(3 - (n("sashimi") % 3), left);
  if (n("tempura") % 2) x += 5 * chance(1, left);
  if (n("eel") === 1) x += 10 * chance(1, left);
  if (n("tofu") === 1) x += 2 * chance(1, left);
  x += 3.5 * chance(1, left) * p.tray.filter((e) => kind(e) === "wasabi" && !e.nigiri).length;
  x += 1.2 * chance(2, left) * n("chopsticks") + 1.5 * chance(1, left) * n("spoon");
  x += 0.5 * icons("uramaki") + 0.3 * icons("maki") + 0.5 * n("temaki") - n("miso");
  if (w.opts.menu.includes("greentea")) x += 2 * w.wd * ((n("greentea") + p.desserts.filter((e) => kind(e) === "greentea").length) % 4);
  return x;
}
function value(w, seat, left) {
  const round = scoreRound(structuredClone(w))[seat].round;
  const desserts = scoreDesserts({ opts: w.opts, players: w.players.map((p) => ({ desserts: [...p.desserts, ...p.tray.filter(isDessert)] })) })[seat];
  return round + w.wd * desserts + extra(w, w.players[seat], left);
}

// Every way to serve card `id`: which entry a Special Order copies, which cards a Takeout Box flips.
function serve(w, seat, id, left) {
  const p = w.players[seat], type = CARDS[id].type;
  const put = (params) => { const f = fork(w, seat); place(f, seat, id, params); return { ...params, w: f, v: value(f, seat, left) }; };
  if (type === "special") {
    if (!p.tray.length) return [put({})];
    return uniq(p.tray.map((e) => e.copy ?? e.id)).map((t) => put({ copy: p.tray.find((e) => (e.copy ?? e.id) === t).id }));
  }
  if (type === "takeout") {
    const can = p.tray.filter((e) => e.turn < w.turn && !e.flipped).map((e) => e.id);
    let cur = put({ flips: [] });
    for (;;) {
      const next = can.filter((f) => !cur.flips.includes(f)).map((f) => put({ flips: [...cur.flips, f] })).reduce((a, b) => (!a || b.v > a.v ? b : a), null);
      if (!next || next.v <= cur.v + 1e-9) break;
      cur = next;
    }
    return [cur];
  }
  return [put({})];
}
const strip = (o) => ({ ...(o.copy && { copy: o.copy }), ...(o.flips?.length && { flips: o.flips }) });

function chooseOptions(s, seat) {
  const p = s.players[seat], w = world(s), left = p.hand.length - 1, opts = [], singles = [];
  for (const id of uniq(p.hand)) {
    if (CARDS[id].type === "menu") { opts.push({ a: { type: "choose", card: id }, v: value(w, seat, left) + (s.deck.length ? 3.5 : 0) }); continue; }
    for (const o of serve(w, seat, id, left)) { singles.push({ id, ...o }); opts.push({ a: { type: "choose", card: id, ...strip(o) }, v: o.v }); }
  }
  const usable = (k) => p.tray.find((e) => e.turn < s.turn && kind(e) === k && !e.flipped);
  const chop = usable("chopsticks");
  if (chop && p.hand.length > 1) {
    for (const o1 of singles) {
      const base = fork(o1.w, seat);
      base.players[seat].tray = base.players[seat].tray.filter((e) => e.id !== chop.id);
      for (const id2 of uniq(p.hand.filter((x) => x !== o1.id))) {
        if (CARDS[id2].type === "menu") continue;
        for (const o2 of serve(base, seat, id2, left - 1)) {
          const flips = [...new Set([...(o1.flips ?? []), ...(o2.flips ?? [])])];
          opts.push({ a: { type: "choose", card: o1.id, ...(o1.copy && { copy: o1.copy }), ...(flips.length && { flips }), chop: { card: id2, ...(o2.copy && { copy: o2.copy }) } }, v: o2.v });
        }
      }
    }
  }
  const spoon = usable("spoon");
  if (spoon && !chop && singles.length) {
    const sp = spoonOption(s, seat, singles.reduce((a, b) => (b.v > a.v ? b : a)), spoon, left);
    if (sp) opts.push(sp);
  }
  return opts;
}

// Name a dish and hope a neighbour holds it. The bot only knows which cards it has not yet seen.
function spoonOption(s, seat, main, spoon, left) {
  const p = s.players[seat], seen = new Set([...p.hand, ...s.players.flatMap((q) => q.tray.map((e) => e.id))]);
  const others = s.players.reduce((a, q, i) => a + (i === seat ? 0 : Math.max(0, q.hand.length - 1)), 0);
  const inHands = others / Math.max(1, others + s.deck.length);
  const without = fork(main.w, seat);
  without.players[seat].tray = without.players[seat].tray.filter((e) => e.id !== spoon.id);
  const v0 = value(without, seat, left);
  let best = null;
  for (const [type, t] of Object.entries(TYPES)) {
    if (!s.opts.menu.includes(type) || t.cat === "dessert" || ["menu", "special", "takeout"].includes(type)) continue;
    const all = Object.keys(CARDS).filter((id) => CARDS[id].type === type);
    const names = [{ name: type, ids: all }];
    if (t.variants.length > 1) for (const v of t.variants) names.push({ name: `${type}.${v.key}`, ids: all.filter((id) => CARDS[id].v === v.key) });
    for (const { name, ids } of names) {
      const unseen = ids.filter((id) => !seen.has(id)).length;
      if (!unseen) continue;
      const hit = 1 - (1 - inHands) ** unseen;
      // A general name hands over the giver's least valuable version, so assume the worst one.
      const gives = Math.min(...uniq(ids).map((id) => { const f = fork(without, seat); place(f, seat, id, {}); return value(f, seat, left); }));
      const v = hit * gives + (1 - hit) * v0;
      if (!best || v > best.v) best = { v, name };
    }
  }
  return best && { a: { type: "choose", card: main.id, ...strip(main), spoon: best.name }, v: best.v };
}

function menuOptions(s, seat) {
  const w = world(s), opts = [];
  for (const id of uniq(s.menu.drawn.filter((c) => CARDS[c].type !== "menu"))) {
    for (const o of serve(w, seat, id, s.players[seat].hand.length)) opts.push({ a: { type: "menuPick", card: id, ...strip(o) }, v: o.v });
  }
  return opts;
}

// Picks the best option, or with the level's error chance a legal but worse one, and returns the action for engine.act.
export function botMove(s, seat, rng = Math.random) {
  const p = s.players[seat], opts = (s.phase === "menu" ? menuOptions : chooseOptions)(s, seat).sort((a, b) => b.v - a.v);
  const worse = opts.filter((o) => o.v < opts[0].v - 1e-9);
  if (worse.length && rng() < ERR[p.level]) {
    const pick = rng() < 0.5 ? worse[0] : worse[Math.floor(rng() * worse.length)];
    opts.splice(opts.indexOf(pick), 1);
    opts.unshift(pick);
  }
  for (const { a } of opts) {
    try { act(structuredClone(s), p.id, a, () => 0.5); return a; } catch {}
  }
  return s.phase === "menu" ? { type: "menuPick", card: s.menu.drawn.find((c) => CARDS[c].type !== "menu") } : { type: "choose", card: p.hand[0] };
}
