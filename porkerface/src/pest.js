// Pest Poker: Cockroach Poker, with the Royal edition as a variant. A card travels under a party cup.
// cards[id] = { k: kind, royal?: true, sp?: "joker" | "blank" }. hands and table hold card ids.

export const KINDS = ["cockroach", "mosquito", "fly", "lice", "rat", "scorpion", "spider", "stinkbug"];
export const ROYAL_KINDS = KINDS.filter((k) => k !== "spider");

export function truth(card, claim) {
  if (card.sp === "blank") return false;
  if (card.sp === "joker") return claim !== "royal";
  return claim === card.k || (claim === "royal" && !!card.royal);
}
const fits = (card, claim) => !card.sp && (claim === "royal" ? !!card.royal : card.k === claim);

export function setup(n, ctx, { royal = false, loseAt = 4 } = {}) {
  const kinds = royal ? ROYAL_KINDS : KINDS;
  const cards = kinds.flatMap((k) => Array.from({ length: 8 }, () => ({ k })));
  if (royal) cards.push(...kinds.map((k) => ({ k, royal: true })), { k: "joker", sp: "joker" }, { k: "blank", sp: "blank" });
  const deck = cards.map((_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) { const j = ctx.int(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const starter = ctx.int(n), hands = Array.from({ length: n }, () => []);
  let penalty = [];
  if (royal) {
    penalty = deck.splice(0, 7);
    const each = Math.floor(deck.length / n), extra = deck.length - each * n;
    for (let k = 0; k < n; k++) hands[(starter + k) % n] = deck.splice(0, each);
    if (extra) hands[starter].push(deck.shift());
    penalty.unshift(...deck.splice(0));
  } else {
    deck.forEach((id, k) => hands[(starter + k) % n].push(id));
  }
  return {
    kind: "pest", royal, loseAt, cards, hands, table: hands.map(() => []), penalty,
    stage: "offer", turn: starter, starter, offer: null, special: null, loser: null, reason: null,
  };
}

export const waiting = (g) => (g.stage === "over" ? [] : [g.turn]);
const unseen = (g, me) => g.hands.map((_, i) => i).filter((i) => i !== me && !g.offer.seen.includes(i));
const validClaim = (g, c) => (g.royal ? [...ROYAL_KINDS, "royal"] : KINDS).includes(c);

function counts(g, seat) {
  const c = {};
  for (const id of g.table[seat]) { const k = g.cards[id]; if (!k.sp) c[k.k] = (c[k.k] ?? 0) + 1; }
  return c;
}
const info = (g, id) => ({ id, ...g.cards[id] });

function lose(g, seat, reason, ctx) {
  Object.assign(g, { stage: "over", loser: seat, reason, turn: null, offer: null, special: null });
  ctx.emit({ t: "over", loser: seat, reason });
}

function nextTurn(g, seat, ctx) {
  if (Object.values(counts(g, seat)).some((v) => v >= g.loseAt)) return lose(g, seat, "set", ctx);
  Object.assign(g, { stage: "offer", turn: seat, offer: null, special: null });
  if (!g.hands[seat].length) return lose(g, seat, "empty", ctx);
}

function drawPenalty(g, seat, ctx) {
  if (!g.penalty.length) return;
  const id = g.penalty.pop(), card = g.cards[id];
  (card.sp ? g.hands : g.table)[seat].push(id);
  ctx.emit({ t: "penalty", seat, card: info(g, id), top: g.penalty.length ? info(g, g.penalty.at(-1)) : null });
  if (card.royal) drawPenalty(g, seat, ctx);
}

export function act(g, seat, a, ctx) {
  if (g.turn !== seat) throw Error("It is not your move.");
  if (g.stage === "offer" && a.type === "offer") {
    const id = Number(a.card), to = Math.floor(Number(a.to)), hand = g.hands[seat], at = hand.indexOf(id);
    if (at < 0) throw Error("That card is not in your hand.");
    if (to === seat || !g.hands[to]) throw Error("Slide the cup to another pig.");
    if (!validClaim(g, a.claim)) throw Error("Name a pest.");
    hand.splice(at, 1);
    g.offer = { card: id, from: seat, to, claim: a.claim, seen: [seat] };
    Object.assign(g, { stage: "respond", turn: to });
    ctx.emit({ t: "offer", from: seat, to, claim: a.claim });
    return;
  }
  if (g.stage === "respond" && a.type === "peek") {
    if (!unseen(g, seat).length) throw Error("Everyone has seen this one. You must call it.");
    g.offer.seen.push(seat);
    g.stage = "peeked";
    ctx.emit({ t: "peek", seat });
    return;
  }
  if (g.stage === "peeked" && a.type === "pass") {
    const to = Math.floor(Number(a.to));
    if (!unseen(g, seat).includes(to)) throw Error("Pass to a pig who has not seen it.");
    if (!validClaim(g, a.claim)) throw Error("Name a pest.");
    Object.assign(g.offer, { from: seat, to, claim: a.claim });
    Object.assign(g, { stage: "respond", turn: to });
    ctx.emit({ t: "pass", from: seat, to, claim: a.claim });
    return;
  }
  if (g.stage === "respond" && a.type === "call") {
    const { card: id, from, claim } = g.offer, card = g.cards[id], says = !!a.says;
    const correct = says === truth(card, claim), to = correct ? from : seat;
    ctx.emit({ t: "call", seat, from, says, claim, correct, to, card: info(g, id) });
    if (card.sp) {
      g.hands[to].push(id);
      Object.assign(g, { stage: "special", turn: to, offer: null, special: { seat: to, claim } });
      ctx.emit({ t: "special", seat: to, claim, sp: card.sp });
      // A pig holding nothing but special cards can never place what the special demands.
      if (!g.hands[to].some((x) => !g.cards[x].sp)) lose(g, to, "empty", ctx);
      return;
    }
    g.table[to].push(id);
    if (card.royal) drawPenalty(g, to, ctx);
    return nextTurn(g, to, ctx);
  }
  if (g.stage === "special" && a.type === "place") {
    const ids = [...new Set((a.cards ?? []).map(Number))], hand = g.hands[seat], claim = g.special.claim;
    const plain = hand.filter((id) => !g.cards[id].sp);
    if (!ids.every((id) => plain.includes(id))) throw Error("Pick cards from your hand.");
    const ok = (ids.length === 1 && fits(g.cards[ids[0]], claim)) || ids.length === Math.min(2, plain.length);
    if (!ok) throw Error(`Place one ${claim} or any two other cards.`);
    for (const id of ids) { hand.splice(hand.indexOf(id), 1); g.table[seat].push(id); }
    ctx.emit({ t: "placed", seat, cards: ids.map((id) => info(g, id)) });
    for (const id of ids) if (g.cards[id].royal) drawPenalty(g, seat, ctx);
    return nextTurn(g, seat, ctx);
  }
  throw Error("That move is not allowed now.");
}

export function view(g, me) {
  const o = g.offer;
  return {
    kind: g.kind, royal: g.royal, loseAt: g.loseAt, stage: g.stage, turn: g.turn, starter: g.starter, loser: g.loser, reason: g.reason,
    special: g.special,
    penalty: { n: g.penalty.length, top: g.penalty.length ? info(g, g.penalty.at(-1)) : null },
    hands: g.hands.map((h) => h.length),
    myHand: (g.hands[me] ?? []).map((id) => info(g, id)),
    table: g.table.map((t) => t.map((id) => info(g, id))),
    offer: o && { from: o.from, to: o.to, claim: o.claim, seen: o.seen, canPass: g.turn === me && unseen(g, me).length > 0,
      card: o.seen.includes(me) ? info(g, o.card) : null },
  };
}

export function bot(g, seat, rand) {
  const pick = (xs) => xs[Math.floor(rand() * xs.length)], kinds = g.royal ? ROYAL_KINDS : KINDS;
  const others = g.hands.map((_, i) => i).filter((i) => i !== seat);
  const lie = (card) => (rand() < 0.5 && !card.sp ? (card.royal && rand() < 0.5 ? "royal" : card.k) : pick(kinds));
  if (g.stage === "offer") {
    const id = pick(g.hands[seat]);
    return { type: "offer", card: id, to: pick(others), claim: lie(g.cards[id]) };
  }
  if (g.stage === "respond") {
    if (unseen(g, seat).length && rand() < 0.35) return { type: "peek" };
    const { claim } = g.offer;
    const known = [...g.hands[seat], ...g.table.flat()].filter((id) => fits(g.cards[id], claim)).length;
    const left = Math.max(0, (claim === "royal" ? kinds.length : 9) - known);
    return { type: "call", says: rand() < (left / 9) * 0.85 };
  }
  if (g.stage === "peeked") return { type: "pass", to: pick(unseen(g, seat)), claim: lie(g.cards[g.offer.card]) };
  if (g.stage === "special") {
    const plain = g.hands[seat].filter((id) => !g.cards[id].sp), match = plain.find((id) => fits(g.cards[id], g.special.claim));
    if (match !== undefined) return { type: "place", cards: [match] };
    return { type: "place", cards: plain.slice(0, 2) };
  }
  return null;
}
