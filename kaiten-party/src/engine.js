// Kaiten Party — authoritative rules engine. Pure functions over plain JSON; the worker persists and broadcasts.
import { CARDS, TYPES, COLORS, PRESETS, CATEGORIES, menuProblem } from "../public/cards.js";
import { ranked } from "../../shared/party/bots.js";

const SEATS = ["#ff7a59", "#3f7cc9", "#43a36b", "#e5a91a", "#a45ec9", "#e0567f", "#2fa8a0", "#6b6f7d"];
const fail = (m) => { throw Error(m); };
const card = (id) => CARDS[id];
export const MAX_PLAYERS = 8;
export const handSize = (n) => (n <= 3 ? 10 : n <= 5 ? 9 : n <= 7 ? 8 : 7);
export const dessertsFor = (n, round) => { const t = n <= 5 ? [5, 3, 2] : [7, 5, 3]; return t[Math.min(round, 3) - 1]; };

export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 160) s.events.splice(0, s.events.length - 160); };
const newPlayer = (id, name, n) => ({ id, name, color: SEATS[n], hand: [], tray: [], desserts: [], score: 0, ura: 0, choice: null });
export const DEFAULT_OPTS = { preset: "first", menu: PRESETS.first.types, rounds: 3, pass: "left", gentle: false, hideScores: false, anyCount: false };

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", opts: { ...DEFAULT_OPTS }, players: [newPlayer(id, name, 0)], deck: [], pool: [], inPlay: [],
    round: 0, turn: 0, uraPlace: 0, queue: [], menu: null, summary: null, winners: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This meal has already started.");
  if (s.players.length >= MAX_PLAYERS) fail("This table is full (8 diners).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push(newPlayer(id, name, s.players.length));
}

// ---------- what a played card counts as ----------
// A tray entry is one card in front of a player: { id, turn, copy?: the card a Special Order copies, flipped?: Takeout Box, nigiri?: on a wasabi }.
export const eff = (e) => card(e.copy ?? e.id);
export const kind = (e) => (e.flipped ? "flipped" : eff(e).type);
const colorOf = (e) => TYPES[kind(e)]?.color;
const ofKind = (p, k) => p.tray.filter((e) => kind(e) === k);
const icons = (es) => es.reduce((a, e) => a + (eff(e).icons ?? 0), 0);
const matches = (id, name) => { const c = card(id); return c.type === name || `${c.type}.${c.v}` === name; };

function place(s, pi, id, { copy, flips } = {}) {
  const p = s.players[pi], c = card(id), e = { id, turn: s.turn };
  if (c.type === "menu") { s.queue.push({ kind: "menu", pi, num: c.num, id }); return; }
  if (c.type === "takeout") {
    for (const f of flips ?? []) { const t = p.tray.find((x) => x.id === f); if (t) { t.flipped = true; delete t.nigiri; } }
    ev(s, { t: "takeout", by: pi, n: flips?.length ?? 0 });
    return;
  }
  if (c.type === "special") {
    const target = p.tray.find((x) => x.id === copy) ?? p.tray[0];
    if (!target) { ev(s, { t: "fizzle", by: pi, id }); return; }
    e.copy = target.copy ?? target.id;
    if (target.flipped) e.flipped = true;
  }
  p.tray.push(e);
  if (kind(e) === "nigiri") { const w = p.tray.find((x) => kind(x) === "wasabi" && !x.nigiri); if (w) w.nigiri = id; }
}

// ---------- turn flow ----------
export function waitingOn(s) {
  if (s.phase === "choose") return s.players.filter((p) => !p.choice).map((p) => p.id);
  if (s.phase === "menu") return [s.players[s.menu.pi].id];
  if (s.phase === "scored") return [s.host];
  return [];
}
function reveal(s) {
  const plays = [];
  s.queue = [];
  s.players.forEach((p, pi) => {
    const ch = p.choice;
    p.hand.splice(p.hand.indexOf(ch.card), 1);
    if (ch.chop) {
      p.hand.splice(p.hand.indexOf(ch.chop.card), 1);
      s.queue.push({ kind: "chop", pi, num: eff(p.tray.find((x) => x.id === ch.chopWith)).num, ...ch.chop, with: ch.chopWith });
    }
    if (ch.spoon) s.queue.push({ kind: "spoon", pi, num: eff(p.tray.find((x) => x.id === ch.spoonWith)).num, name: ch.spoon, with: ch.spoonWith });
    place(s, pi, ch.card, ch);
    plays.push({ by: pi, id: ch.card, chop: ch.chop?.card ?? null, spoon: ch.spoon ?? null });
    p.choice = null;
  });
  ev(s, { t: "reveal", round: s.round, turn: s.turn, plays });
  resolve(s);
}
// Bonus actions run lowest card number first; a Menu stops the line until its owner picks.
function resolve(s) {
  s.queue.sort((a, b) => a.num - b.num);
  while (s.queue.length) {
    const q = s.queue[0], p = s.players[q.pi];
    if (q.kind === "menu") {
      if (!s.deck.length) { s.queue.shift(); continue; }
      s.menu = { pi: q.pi, id: q.id, drawn: s.deck.splice(0, 4) };
      s.phase = "menu";
      ev(s, { t: "menu", by: q.pi });
      return;
    }
    s.queue.shift();
    if (q.kind === "chop") {
      const at = p.tray.findIndex((x) => x.id === q.with);
      if (at < 0) continue;
      p.tray.splice(at, 1); p.hand.push(q.with);
      place(s, q.pi, q.card, q);
      ev(s, { t: "chop", by: q.pi, id: q.card });
    } else if (q.kind === "spoon") {
      const at = p.tray.findIndex((x) => x.id === q.with);
      if (at < 0) continue;
      p.tray.splice(at, 1);
      const n = s.players.length;
      let got = null;
      for (let k = 1; k < n && !got; k++) {
        const g = s.players[(q.pi + k) % n], options = g.hand.filter((id) => matches(id, q.name));
        if (!options.length) continue;
        // Asked for a general dish, the giver hands over their least valuable version of it.
        const give = options.sort((a, b) => (card(a).pts ?? card(a).icons ?? 0) - (card(b).pts ?? card(b).icons ?? 0))[0];
        g.hand.splice(g.hand.indexOf(give), 1); g.hand.push(q.with);
        got = { from: (q.pi + k) % n, id: give };
      }
      if (got) place(s, q.pi, got.id, {});
      ev(s, { t: "spoon", by: q.pi, name: q.name, from: got?.from ?? null, id: got?.id ?? null });
    }
  }
  finishTurn(s);
}
function finishTurn(s) {
  const misos = s.players.flatMap((p, pi) => p.tray.filter((e) => e.turn === s.turn && kind(e) === "miso").map((e) => ({ p, e, pi })));
  if (misos.length > 1) {
    for (const { p, e } of misos) p.tray.splice(p.tray.indexOf(e), 1);
    ev(s, { t: "miso", by: misos.map((m) => m.pi) });
  }
  awardUramaki(s, false);
  const n = s.players.length, dir = s.opts.pass === "alternate" && s.round % 2 === 0 ? -1 : 1;
  const hands = s.players.map((p) => p.hand);
  s.players.forEach((p, i) => { p.hand = hands[(i - dir + n) % n]; });
  s.turn++;
  s.phase = "choose";
  if (s.players.every((p) => !p.hand.length)) return endRound(s);
  ev(s, { t: "pass", dir, turn: s.turn });
}
// During a round the race is to 10 icons; at the end the most icons left takes the next unclaimed place.
function awardUramaki(s, roundEnd) {
  const AWARDS = [8, 5, 2];
  const list = s.players.map((p, pi) => ({ p, pi, n: icons(ofKind(p, "uramaki")) })).filter((x) => (roundEnd ? x.n > 0 : x.n >= 10)).sort((a, b) => b.n - a.n);
  const groups = [];
  for (const x of list) (groups.at(-1)?.[0].n === x.n ? groups.at(-1) : groups[groups.push([]) - 1]).push(x);
  for (const g of roundEnd ? groups.slice(0, 1) : groups) {
    if (s.uraPlace >= AWARDS.length) break;
    for (const { p, pi } of g) {
      p.ura += AWARDS[s.uraPlace];
      if (!roundEnd) p.tray = p.tray.filter((e) => kind(e) !== "uramaki");
      ev(s, { t: "uramaki", by: pi, pts: AWARDS[s.uraPlace] });
    }
    s.uraPlace += g.length;
  }
}

// ---------- scoring ----------
const SET = (n, size, pts) => Math.floor(n / size) * pts;
const ladder = (n, table) => table[Math.min(n, table.length - 1)];
// Most and fewest across the table, ties all scoring in full; nothing when everyone is level.
function mostFewest(counts, most, fewest) {
  const hi = Math.max(...counts), lo = Math.min(...counts);
  if (hi === lo) return counts.map(() => 0);
  return counts.map((c) => (c === hi ? most : 0) + (c === lo ? fewest : 0));
}
export function scoreRound(s) {
  const P = s.players, n = P.length, gentle = s.opts.gentle, neg = (v) => (gentle ? 0 : v);
  const parts = P.map(() => ({}));
  const add = (i, k, v) => { if (v) parts[i][k] = (parts[i][k] ?? 0) + v; };
  awardUramaki(s, true);
  P.forEach((p, i) => {
    add(i, "uramaki", p.ura);
    const wasabiOn = new Set(p.tray.filter((e) => kind(e) === "wasabi" && e.nigiri).map((e) => e.nigiri));
    for (const e of ofKind(p, "nigiri")) add(i, "nigiri", eff(e).pts * (wasabiOn.has(e.id) ? 3 : 1));
    add(i, "dumpling", ladder(ofKind(p, "dumpling").length, [0, 1, 3, 6, 10, 15]));
    const eels = ofKind(p, "eel").length;
    add(i, "eel", eels === 1 ? neg(-3) : eels >= 2 ? 7 : 0);
    const shapes = {};
    for (const e of ofKind(p, "onigiri")) shapes[eff(e).v] = (shapes[eff(e).v] ?? 0) + 1;
    for (let left = Object.values(shapes); left.some(Boolean); left = left.map((c) => Math.max(0, c - 1))) add(i, "onigiri", [0, 1, 4, 9, 16][left.filter(Boolean).length]);
    add(i, "miso", 3 * ofKind(p, "miso").length);
    add(i, "sashimi", SET(ofKind(p, "sashimi").length, 3, 10));
    add(i, "tempura", SET(ofKind(p, "tempura").length, 2, 5));
    add(i, "tofu", [0, 2, 6][ofKind(p, "tofu").length] ?? 0);
    add(i, "flipped", 2 * ofKind(p, "flipped").length);
    const byColor = {};
    for (const e of p.tray) { const c = colorOf(e); if (c) byColor[c] = (byColor[c] ?? 0) + 1; }
    add(i, "tea", ofKind(p, "tea").length * Math.max(0, ...Object.values(byColor)));
    p._colors = Object.keys(byColor).length;
  });
  const withEdamame = P.filter((p) => ofKind(p, "edamame").length).length;
  P.forEach((p, i) => { const k = ofKind(p, "edamame").length; if (k) add(i, "edamame", k * Math.min(4, withEdamame - 1)); });
  const maki = P.map((p) => icons(ofKind(p, "maki")));
  const places = n >= 6 ? [6, 4, 2] : [6, 3];
  [...new Set(maki.filter((m) => m > 0))].sort((a, b) => b - a).slice(0, places.length).forEach((m, k) => maki.forEach((c, i) => { if (c === m) add(i, "maki", places[k]); }));
  if (s.opts.menu.includes("temaki")) mostFewest(P.map((p) => ofKind(p, "temaki").length), 4, n === 2 ? 0 : neg(-4)).forEach((v, i) => add(i, "temaki", v));
  const most = Math.max(...P.map((p) => p._colors));
  P.forEach((p, i) => { if (p._colors === most) add(i, "soy", 4 * ofKind(p, "soy").length); delete p._colors; });
  return parts.map((pt) => ({ parts: pt, round: Object.values(pt).reduce((a, b) => a + b, 0) }));
}
export function scoreDesserts(s) {
  const P = s.players, n = P.length, gentle = s.opts.gentle, type = s.opts.menu.find((k) => TYPES[k].cat === "dessert");
  const count = (p) => p.desserts.filter((e) => kind(e) === type).length;
  if (type === "pudding") return mostFewest(P.map(count), 6, n === 2 || gentle ? 0 : -6);
  if (type === "greentea") return P.map((p) => SET(count(p), 4, 12));
  return P.map((p) => ["watermelon", "pineapple", "orange"].reduce((a, f) => {
    const k = p.desserts.filter((e) => kind(e) === "fruit").reduce((m, e) => m + eff(e).fruit.filter((x) => x === f).length, 0);
    return a + Math.max(gentle ? 0 : -2, ladder(k, [-2, 0, 1, 3, 6, 10]));
  }, 0));
}

// ---------- rounds ----------
const menuCards = (s, dessert) => Object.values(CARDS).filter((c) => s.opts.menu.includes(c.type) && (TYPES[c.type].cat === "dessert") === dessert).map((c) => c.id);
function startRound(s, rng) {
  s.round++; s.turn = 1; s.uraPlace = 0; s.queue = []; s.menu = null;
  const held = new Set(s.players.flatMap((p) => p.desserts.map((e) => e.id)));
  s.inPlay.push(...s.pool.splice(0, dessertsFor(s.players.length, s.round)));
  s.deck = shuffle([...menuCards(s, false), ...s.inPlay.filter((id) => !held.has(id))], rng);
  const size = handSize(s.players.length);
  for (const p of s.players) Object.assign(p, { hand: s.deck.splice(0, size), tray: [], ura: 0, choice: null });
  s.phase = "choose";
  ev(s, { t: "round", round: s.round });
}
function endRound(s) {
  const results = scoreRound(s);
  s.players.forEach((p, i) => {
    p.score += results[i].round;
    p.desserts.push(...p.tray.filter((e) => TYPES[kind(e)]?.cat === "dessert"));
  });
  const final = s.round >= s.opts.rounds;
  const dessert = final ? scoreDesserts(s) : null;
  if (dessert) s.players.forEach((p, i) => { p.score += dessert[i]; });
  s.summary = { round: s.round, final, players: results.map((r, i) => ({ ...r, dessert: dessert?.[i] ?? null, total: s.players[i].score })) };
  if (final) {
    const best = Math.max(...s.players.map((p) => p.score));
    const sweets = (p) => p.desserts.length;
    const top = s.players.filter((p) => p.score === best), most = Math.max(...top.map(sweets));
    s.winners = s.players.map((p, i) => (p.score === best && sweets(p) === most ? i : -1)).filter((i) => i >= 0);
    s.phase = "over";
  } else s.phase = "scored";
  ev(s, { t: "scored", round: s.round, final });
}

// ---------- actions ----------
export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not seated at this table.");
  switch (a?.type) {
    case "opts": {
      if (s.host !== id || s.phase !== "lobby") fail("Only the host can change the menu.");
      const o = a.opts ?? {};
      if (o.preset && PRESETS[o.preset]) Object.assign(s.opts, { preset: o.preset, menu: [...PRESETS[o.preset].types] });
      if (Array.isArray(o.menu) && o.menu.every((k) => TYPES[k])) Object.assign(s.opts, { preset: "custom", menu: [...new Set(o.menu)] });
      if ([2, 3, 4].includes(o.rounds)) s.opts.rounds = o.rounds;
      if (["left", "alternate"].includes(o.pass)) s.opts.pass = o.pass;
      for (const k of ["gentle", "hideScores", "anyCount"]) if (typeof o[k] === "boolean") s.opts[k] = o[k];
      return;
    }
    case "start": {
      if (s.host !== id) fail("Only the host can start.");
      if (s.phase !== "lobby") fail("The meal has already started.");
      if (s.players.length < 2) fail("Kaiten Party needs at least 2 diners.");
      const problem = menuProblem(s.opts.menu, s.players.length, s.opts.anyCount);
      if (problem) fail(problem);
      s.pool = shuffle(menuCards(s, true), rng); s.inPlay = []; s.round = 0; s.summary = null; s.winners = null;
      for (const q of s.players) Object.assign(q, { desserts: [], score: 0 });
      ev(s, { t: "start", menu: [...s.opts.menu] });
      startRound(s, rng);
      return;
    }
    case "choose": {
      if (s.phase !== "choose") fail("Wait for the next turn.");
      if (!p.hand.includes(a.card)) fail("Choose a dish from your hand.");
      const ch = { card: a.card, copy: a.copy ?? null, flips: [] };
      if (a.chop) {
        const w = p.tray.find((e) => e.turn < s.turn && kind(e) === "chopsticks");
        if (!w) fail("You have no chopsticks from an earlier turn.");
        if (!p.hand.includes(a.chop.card) || a.chop.card === a.card) fail("Chopsticks take a second, different dish.");
        ch.chop = { card: a.chop.card, copy: a.chop.copy ?? null, flips: [] }; ch.chopWith = w.id;
      }
      if (a.spoon) {
        const w = p.tray.find((e) => e.turn < s.turn && kind(e) === "spoon");
        if (!w) fail("You have no spoon from an earlier turn.");
        const [t, v] = String(a.spoon).split(".");
        if (!s.opts.menu.includes(t) || (v && !TYPES[t].variants.some((x) => x.key === v))) fail("Name a dish on this menu.");
        ch.spoon = a.spoon; ch.spoonWith = w.id;
      }
      for (const [src, dst] of [[a, ch], [a.chop, ch.chop]]) {
        if (!src || !dst) continue;
        if (card(dst.card).type === "takeout") dst.flips = [...new Set(a.flips ?? [])].filter((f) => p.tray.some((e) => e.id === f && e.turn < s.turn && !e.flipped));
        if (card(dst.card).type === "special" && src.copy && !p.tray.some((e) => e.id === src.copy)) fail("Special Order copies a dish you already played this round.");
      }
      if (ch.chop && ch.spoon) fail("Use chopsticks or a spoon, not both at once.");
      p.choice = ch;
      ev(s, { t: "ready", by: pi });
      if (s.players.every((q) => q.choice)) reveal(s);
      return;
    }
    case "unchoose": {
      if (s.phase !== "choose") fail("The dishes are already served.");
      p.choice = null;
      return;
    }
    case "menuPick": {
      if (s.phase !== "menu" || s.menu.pi !== pi) fail("It is not your menu to order from.");
      const m = s.menu;
      if (!m.drawn.includes(a.card) || card(a.card).type === "menu") fail("Order one of the dishes on the menu, other than another menu.");
      s.deck.push(...m.drawn.filter((x) => x !== a.card));
      shuffle(s.deck, rng);
      s.queue.shift(); s.menu = null; s.phase = "choose";
      place(s, pi, a.card, { copy: a.copy, flips: (a.flips ?? []).filter((f) => p.tray.some((e) => e.id === f && e.turn < s.turn)) });
      ev(s, { t: "menuPick", by: pi, id: a.card });
      return resolve(s);
    }
    case "next": {
      if (s.phase !== "scored") fail("There is no round to begin.");
      if (s.host !== id) fail("The host serves the next round.");
      startRound(s, rng);
      return;
    }
    case "rematch": {
      if (s.phase !== "over") fail("The meal is not over.");
      if (s.host !== id) fail("Only the host can set up a new meal.");
      s.players = s.players.map((q, i) => ({ ...newPlayer(q.id, q.name, i), ...(q.bot ? { bot: q.bot } : {}) }));
      Object.assign(s, { phase: "lobby", deck: [], pool: [], inPlay: [], round: 0, turn: 0, queue: [], menu: null, summary: null, winners: null });
      ev(s, { t: "lobby" });
      return;
    }
    default: fail("Unknown action.");
  }
}

// What one seat may see: its own hand, choice and menu draw; everyone's trays and desserts.
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), over = s.phase === "over", hide = s.opts.hideScores && !over;
  return {
    code: s.code, phase: s.phase, opts: s.opts, round: s.round, turn: s.turn, deckCount: s.deck.length,
    menu: s.menu ? { pi: s.menu.pi, drawn: s.menu.pi === you ? s.menu.drawn : null } : null,
    summary: s.summary && { ...s.summary, players: s.summary.players.map((r, i) => (hide && i !== you ? null : r)) },
    winners: s.winners, seq: s.seq, events: s.events, you, isHost: s.host === id, uraPlace: s.uraPlace,
    players: s.players.map((p, i) => ({ name: p.name, color: p.color, tray: p.tray, desserts: p.desserts, ura: p.ura,
      score: hide && i !== you ? null : p.score, handCount: p.hand.length, hand: i === you ? p.hand : null,
      choice: i === you ? p.choice : null, ready: !!p.choice, online: online.includes(p.id), host: p.id === s.host })),
  };
}

// Party stats: one side per diner. The engine's winners (score, then most desserts) share 1st; the rest rank by score.
export function result(s) {
  if (s.phase !== "over") return null;
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: s.winners.includes(i) ? 1 : Math.max(2, 1 + s.players.filter((q) => q.score > p.score).length) })) };
}

// ---------- bots ----------
// A bot picks the dish that most raises its own round score once placed (scored on a copy of the table), plus credit for
// a set it is part-way through while picks remain to finish it: tempura, sashimi, a lone eel, an empty wasabi; desserts
// score at the end, so they get a flat share. Hard plays that straight; Normal adds noise. Only trays are public.
function dishWorth(s, pi, id) {
  const before = scoreRound(structuredClone(s))[pi].round, t = structuredClone(s);
  place(t, pi, id, {});
  const me = t.players[pi], left = Math.min(1, (me.hand.length - 1) / 4), count = (k) => ofKind(me, k).length;
  const open = { tempura: (count("tempura") % 2) * 2.5, sashimi: (count("sashimi") % 3) * 3.3, eel: count("eel") === 1 ? 5 : 0, wasabi: me.tray.some((e) => kind(e) === "wasabi" && !e.nigiri) ? 3 : 0 };
  const later = TYPES[card(id).type]?.cat === "dessert" ? 3 : open[card(id).type] ?? 0;
  return scoreRound(t)[pi].round - before + later * left;
}
export function botMoves(s, id, level, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) return [];
  if (s.phase === "scored") return s.host === id ? [{ type: "next" }] : [];
  if (s.phase === "menu") {
    if (s.menu.pi !== pi) return [];
    const picks = s.menu.drawn.filter((c) => card(c).type !== "menu");
    return ranked(picks, (c) => dishWorth(s, pi, c), level, rng, 1.2).map((c) => ({ type: "menuPick", card: c }));
  }
  if (s.phase !== "choose" || p.choice) return [];
  // Hard also counts what a dish would be worth to the diner its hand passes to, since taking it denies them.
  const n = s.players.length, dir = s.opts.pass === "alternate" && s.round % 2 === 0 ? -1 : 1, nextPi = (pi + dir + n) % n;
  const value = (c) => dishWorth(s, pi, c) + (level === "hard" && n > 1 ? 0.5 * dishWorth(s, nextPi, c) : 0);
  return ranked([...new Set(p.hand)], value, level, rng, 1.2).map((c) => ({ type: "choose", card: c }));
}

// Lobby settings from the hub (shared/party/README.md). The menu the host chose is repaired to suit the table, since the
// table starts by itself and a dish the diner count can't serve would leave it stuck: an unsuitable or duplicate dish
// is swapped for the next suitable one in its course (and a repaired rulebook menu becomes Chef's choice).
export function configure(s, o, roster = []) {
  const host = s.host, n = s.players.length, any = o.anyCount === true;
  act(s, host, { type: "opts", opts: { rounds: o.rounds, pass: o.pass, gentle: o.gentle === true, hideScores: o.hideScores === true, anyCount: any } });
  const ok = (k) => any || (n >= (TYPES[k].minPlayers ?? 0) && n <= (TYPES[k].maxPlayers ?? 8));
  const wanted = o.menu === "custom" ? ["nigiri", o.roll, o.appetizer1, o.appetizer2, o.appetizer3, o.special1, o.special2, o.dessert]
    : PRESETS[o.menu] ? PRESETS[o.menu].types : o.menu === "random" ? [] : PRESETS.first.types;
  const menu = Object.entries(CATEGORIES).flatMap(([cat, c]) => {
    const pool = Object.keys(TYPES).filter((k) => TYPES[k].cat === cat && ok(k));
    const picked = [...new Set(wanted)].filter((k) => pool.includes(k));
    return [...picked, ...shuffle(pool.filter((k) => !picked.includes(k)), Math.random)].slice(0, c.pick);
  });
  const same = PRESETS[o.menu] && menu.length === wanted.length && menu.every((k) => wanted.includes(k));
  act(s, host, { type: "opts", opts: same ? { preset: o.menu } : { menu } });
  const byPick = new Map(roster.map((r) => [r.p, r.c?.color]));
  const taken = new Set([...byPick.values()].filter((c) => SEATS.includes(c)));
  const free = SEATS.filter((c) => !taken.has(c));
  for (const p of s.players) p.color = SEATS.includes(byPick.get(p.id)) ? byPick.get(p.id) : free.shift();
}
