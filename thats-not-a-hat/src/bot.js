// Bots for That's Not a Hat. A bot sees what a seated player sees: `view(s, botId)` (public cards, piles and move events)
// plus its own notebook in s.mem[botId], which is built only from that view. It never reads s.shop, s.dirs or a face-down card.
import { act, view, GIFT_COUNT } from "./engine.js";

// Chance that a decision picks a legal option other than the best one.
const ERR = { normal: 0.22, hard: 0.03 };
// How often a bot names a different plausible gift when it cannot be contradicted.
const BLUFF = 0.25;
const pick = (list, rng) => list[Math.floor(rng() * list.length)];

export const botSeat = (s) => {
  if (s.phase !== "play" || !s.turn) return -1;
  const seat = s.turn.t === "offer" ? s.turn.to : s.turn.who;
  return s.players[seat]?.bot ? seat : -1;
};
export const botToMove = (s) => botSeat(s) >= 0;

// The notebook: per seat, a queue of slots { g, c, hops } mirroring that seat's gifts (g is the face when everyone could see it,
// c the last name claimed for it, hops how many unchecked claims it has travelled through), the arrow seen for each gift,
// the shown or offered card in flight, and the run of accepts since the last draw.
const blank = () => ({ seq: 0, q: null, pileLen: [], dir: {}, show: null, offer: null, run: 0 });
const slotsOf = (v, i) => v.players[i].gifts.map((c) => (c.up ? { g: c.g, c: null, hops: 0 } : { g: null, c: null, hops: 0 }));

function rebuild(m, v) {
  m.q = v.players.map((_, i) => slotsOf(v, i));
  m.pileLen = v.players.map((p) => p.pile.length);
  m.run = 0;
  const T = v.turn;
  m.show = T?.t === "show" ? T.g : null;
  m.offer = T?.t === "offer" ? { g: null, c: T.claim, prev: null, hops: 0 } : null;
}
function step(m, e) {
  switch (e.t) {
    case "draw":
      m.dir[e.g] = e.dir; m.run = 0;
      if (m.pileLen[e.who] > 0) m.q[e.who].push({ g: e.g, c: null, hops: 0 }); else m.show = e.g;
      break;
    case "give": {
      let g = null, prev = null, hops = 0;
      if (e.src === "shop") { g = m.show; m.show = null; } else { const sl = m.q[e.from].shift(); g = sl?.g ?? null; prev = sl?.c ?? null; hops = sl?.hops ?? 0; }
      if (e.g != null) g = e.g;
      if (g != null) m.dir[g] = e.dir;
      m.offer = { g, dir: e.dir, c: e.claim, prev, hops };
      break;
    }
    case "accept": {
      const o = m.offer;
      m.q[e.who].push({ g: o?.g ?? null, c: o?.c ?? null, hops: o?.g != null ? 0 : (o?.hops ?? 0) + 1 });
      m.offer = null; m.run++;
      break;
    }
    case "refuse":
      if (m.offer?.dir != null) m.dir[e.g] = m.offer.dir;
      m.pileLen[e.loser] = e.points; m.offer = null; m.run = 0;
      break;
  }
}
function observe(m, v) {
  const fresh = v.events.filter((e) => e.seq > m.seq);
  if (m.q && !fresh.length) return;
  // A deal, an end of round or a gap in the log (the log is trimmed) cannot be replayed, so start again from the view.
  const replay = m.q && fresh[0].seq === m.seq + 1 && !fresh.some((e) => ["deal", "lobby", "roundEnd", "over"].includes(e.t));
  if (replay) fresh.forEach((e) => step(m, e)); else rebuild(m, v);
  m.seq = v.seq;
  v.players.forEach((p, i) => {
    if (m.q[i].length !== p.gifts.length) m.q[i] = slotsOf(v, i);
    p.gifts.forEach((c, j) => { if (c.up) { m.q[i][j].g = c.g; m.dir[c.g] = c.dir; } });
    m.pileLen[i] = p.pile.length;
  });
}
export function watch(s) {
  s.mem ??= {};
  for (const p of s.players) if (p.bot) observe((s.mem[p.id] ??= blank()), view(s, p.id));
}

// Gifts whose names are taken by some other card the table can already place.
function placed(m, v) {
  const set = new Set(v.players.flatMap((p) => p.pile));
  for (const q of m.q) for (const sl of q) if (sl.g != null) set.add(sl.g);
  if (v.turn?.t === "show") set.add(v.turn.g);
  return set;
}
const contradicted = (m, taken, name, dir) => taken.has(name) || (m.dir[name] != null && dir != null && m.dir[name] !== dir);

function claimFor(m, v, seat, rng, level) {
  const T = v.turn, taken = placed(m, v);
  const dir = T.dir, slot = T.t === "show" ? { g: T.g, c: null } : m.q[seat][0];
  const plausible = Array.from({ length: GIFT_COUNT }, (_, g) => g).filter((g) => !contradicted(m, taken, g, dir));
  const known = slot.g != null;
  const best = known ? slot.g : slot.c;
  let claim;
  if (known) {
    // Everyone has seen this gift, so a lie is caught. A long run of safe accepts is only broken by someone bluffing.
    const risk = Math.min(0.6, 0.1 * m.run) * (v.players[seat].pile.length >= 2 ? 0.3 : 1);
    claim = rng() < risk ? pick(plausible.filter((g) => g !== best), rng) : best;
  } else if (best != null && plausible.includes(best)) {
    const others = plausible.filter((g) => g !== best);
    claim = rng() < BLUFF && others.length ? pick(others, rng) : best;
  } else claim = pick(plausible.length ? plausible : [0], rng);
  if (rng() < ERR[level]) {
    const rest = Array.from({ length: GIFT_COUNT }, (_, g) => g).filter((g) => g !== claim);
    return pick(rest, rng);
  }
  return claim;
}

// Whether a refusal is worth it. Refusing a true claim costs the refuser a penalty, refusing a lie costs the giver.
function wantsRefuse(m, v, seat) {
  const T = v.turn, o = m.offer ?? { g: null, c: T.claim, prev: null, hops: 0 };
  if (o.g != null) return T.claim !== o.g;
  const taken = placed(m, v);
  if (contradicted(m, taken, T.claim, T.dir)) return true;
  let p = 1 - 0.75 ** (o.hops + 1);
  if (o.prev != null && o.prev !== T.claim) p = Math.max(p, contradicted(m, taken, o.prev, T.dir) ? 0.4 : 0.8);
  const mine = v.players[seat].pile.length, theirs = v.players[T.from].pile.length;
  return p > (mine >= 2 ? 0.85 : theirs >= 2 ? 0.35 : 0.5);
}

// One action for `seat`, chosen from its own view. Apply it with act(), exactly as a human move goes.
// Returns null when the bot has nothing to do yet (the opening gift is still being looked at).
export function botMove(s, seat, rng = Math.random, now = Date.now()) {
  const me = s.players[seat];
  if (!me?.bot || botSeat(s) !== seat) return null;
  const v = view(s, me.id), m = ((s.mem ??= {})[me.id] ??= blank());
  observe(m, v);
  const T = v.turn;
  if (T.t === "draw") return { type: "draw" };
  if (T.t === "offer") {
    const refuse = wantsRefuse(m, v, seat) !== rng() < (ERR[me.bot] ?? ERR.normal);
    return { type: refuse ? "refuse" : "accept" };
  }
  if (T.t === "show" && now < T.readyAt) return null;
  return { type: "give", name: claimFor(m, v, seat, rng, me.bot in ERR ? me.bot : "normal") };
}

export function playBot(s, rng = Math.random, now = Date.now()) {
  const seat = botSeat(s), a = seat >= 0 ? botMove(s, seat, rng, now) : null;
  if (a) act(s, s.players[seat].id, a, rng, now);
  return a;
}

// The room's bot loop (shared/party/bots.js) asks each bot seat for its moves, best first. A bot that has just been
// shown the opening gift offers nothing until everyone has had their look.
export function botMoves(s, id, level, rng = Math.random) {
  const seat = botSeat(s);
  if (seat < 0 || s.players[seat].id !== id) return [];
  const a = botMove(s, seat, rng);
  return a ? [a] : [];
}
// Every move at a table with bots goes through this, so each bot's notebook sees it.
export function actAndWatch(s, id, a, rng, now) {
  act(s, id, a, rng, now);
  watch(s);
}
