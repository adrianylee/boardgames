// Dutch Blitz card rules shared by the server engine and the browser, so the browser can show legal drops and apply
// its own plays at once while the server stays the judge.
// A card is one integer: deck * 40 + colour * 10 + (value - 1). Colours 0 red, 1 blue (boy cards), 2 yellow, 3 green (girl cards).
export const COLORS = ["red", "blue", "yellow", "green"];
export const DECKS = [
  { name: "Pump", set: 1 }, { name: "Carriage", set: 1 }, { name: "Pail", set: 1 }, { name: "Plow", set: 1 },
  { name: "Windmill", set: 2 }, { name: "Lantern", set: 2 }, { name: "Churn", set: 2 }, { name: "Barn", set: 2 },
];
export const MIN_PLAYERS = 2, MAX_PLAYERS = DECKS.length, BLITZ_SIZE = 10;

export const deckOf = (id) => Math.floor(id / 40);
export const colorOf = (id) => Math.floor(id / 10) % 4;
export const valueOf = (id) => (id % 10) + 1;
export const isBoy = (id) => colorOf(id) < 2;
export const cardId = (deck, color, value) => deck * 40 + color * 10 + value - 1;
export const deckCards = (deck) => Array.from({ length: 40 }, (_, i) => deck * 40 + i);
export const postCount = (players) => (players === 2 ? 5 : 3);
export const setsFor = (players) => (players > 4 ? 2 : 1);

// A 1 always starts a new Dutch pile; anything else goes on a pile of its colour showing one less.
export const fitsDutch = (card, top) => (top == null ? valueOf(card) === 1 : colorOf(card) === colorOf(top) && valueOf(card) === valueOf(top) + 1);
// Post piles run down, one less each time, alternating boy and girl cards.
export const fitsPost = (card, top) => top != null && valueOf(card) === valueOf(top) - 1 && isBoy(card) !== isBoy(top);

const topOf = (a) => (a.length ? a[a.length - 1] : null);
function source(me, m) {
  if (m.from === "blitz") return me.blitz;
  if (m.from === "wood") return me.wood;
  if (m.from === "post" && Number.isInteger(m.fi) && me.posts[m.fi]) return me.posts[m.fi];
  return null;
}

// Why a move is illegal, or null. `me` is { blitz, posts, wood } (arrays, top last); `piles` is [{ id, cards }].
// m = { card, from: 'blitz'|'wood'|'post', fi, to: 'dutch'|'post', ti } where ti is a pile id (or null for a new pile)
// or a post index.
export function moveError(me, piles, m) {
  const src = source(me, m);
  if (!src) return "Pick a card from your Blitz, Post or Wood pile.";
  if (!src.length || topOf(src) !== m.card) return "That card is no longer on top.";
  if (m.to === "dutch") {
    if (valueOf(m.card) === 1) return null;
    const pile = piles.find((p) => p.id === m.ti);
    if (!pile) return "Only a 1 can start a new Dutch pile.";
    if (!fitsDutch(m.card, topOf(pile.cards))) return pile.cards.length && colorOf(topOf(pile.cards)) === colorOf(m.card) && valueOf(topOf(pile.cards)) >= valueOf(m.card)
      ? "Too slow! Someone got there first." : "Dutch piles go up by one in a single colour.";
    return null;
  }
  if (m.to === "post") {
    const dst = me.posts[m.ti];
    if (!dst) return "No such Post pile.";
    if (m.from === "post" && m.fi === m.ti) return "Pick a different Post pile.";
    if (!fitsPost(m.card, topOf(dst))) return "Post piles go down by one, alternating boy and girl cards.";
    return null;
  }
  return "Play onto a Dutch pile or one of your Post piles.";
}

// Applies a legal move in place. A Post pile left empty refills from the top of the Blitz pile at once.
// Returns the Dutch pile the card landed on, if any.
export function applyMove(me, piles, m, newPileId) {
  source(me, m).pop();
  let pile = null;
  if (m.to === "dutch") {
    if (valueOf(m.card) === 1) piles.push((pile = { id: newPileId, cards: [] }));
    else pile = piles.find((p) => p.id === m.ti);
    pile.cards.push(m.card);
  } else me.posts[m.ti].push(m.card);
  for (const post of me.posts) if (!post.length && me.blitz.length) post.push(me.blitz.pop());
  return pile;
}

// Any Dutch pile this card could go on right now (a 1 always can): used for double-click plays.
export function dutchTarget(card, piles) {
  if (valueOf(card) === 1) return { ti: null };
  const p = piles.find((x) => fitsDutch(card, topOf(x.cards)));
  return p ? { ti: p.id } : null;
}
