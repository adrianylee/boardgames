export const COLORS = ["p", "b", "g", "y"];
export const COLOR_NAME = { p: "pink", b: "blue", g: "green", y: "yellow", s: "submarine" };

export const suitOf = (c) => c[0];
export const valueOf = (c) => Number(c[1]);
export const isSub = (c) => c[0] === "s";

export function fullDeck() {
  const cards = [];
  for (const s of COLORS) for (let v = 1; v <= 9; v++) cards.push(s + v);
  for (let v = 1; v <= 4; v++) cards.push("s" + v);
  return cards;
}

export const tricksPerMission = (n) => Math.floor(40 / n);

// Subs trump; otherwise the highest card of the led colour wins.
export function trickWinner(plays) {
  const subs = plays.filter((x) => isSub(x.card));
  const pool = subs.length ? subs : plays.filter((x) => suitOf(x.card) === suitOf(plays[0].card));
  return pool.reduce((a, b) => (valueOf(b.card) > valueOf(a.card) ? b : a)).p;
}

// Must follow the led suit (colour or submarine) when able.
export function legalCards(hand, lead) {
  if (!lead) return [...hand];
  const follow = hand.filter((c) => suitOf(c) === suitOf(lead));
  return follow.length ? follow : [...hand];
}

// A card may be communicated only when it is the highest, lowest or only card of its colour in hand.
export function commPosition(hand, card) {
  if (isSub(card) || !hand.includes(card)) return null;
  const same = hand.filter((c) => suitOf(c) === suitOf(card)).map(valueOf);
  const v = valueOf(card);
  if (same.length === 1) return "only";
  if (v === Math.max(...same)) return "top";
  if (v === Math.min(...same)) return "bottom";
  return null;
}

export function commChoices(hand) {
  return hand.filter((c) => commPosition(hand, c));
}

export function rng(state) {
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let t = state.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function shuffle(state, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng(state) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
