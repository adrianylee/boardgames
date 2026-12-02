// Love Letter — rules engine (current edition: 21 cards with Spy and Chancellor, 2–6 players).
const fail = (m) => { throw Error(m); };
// Bright seat colours that read well on the dark green table.
export const SEATS = ["#ff7a8a", "#6cc4ff", "#ffd166", "#c39bff", "#7be495", "#ffa45c"];
export const CARDS = {
  0: { name: "Spy", count: 2, text: "No effect when played. At the end of the round, if you are the only player still in the round who played or discarded a Spy, gain a favor token." },
  1: { name: "Guard", count: 6, text: "Choose another player and name a non-Guard card. If they hold it, they are out of the round." },
  2: { name: "Priest", count: 2, text: "Choose another player and secretly look at their hand." },
  3: { name: "Baron", count: 2, text: "Choose another player. Secretly compare hands; the lower value is out of the round." },
  4: { name: "Handmaid", count: 2, text: "Until your next turn, other players cannot choose you for their cards' effects." },
  5: { name: "Prince", count: 2, text: "Choose any player (including yourself). They discard their hand without effect and draw a new one." },
  6: { name: "Chancellor", count: 2, text: "Draw 2 cards. Keep one of the cards in your hand and put the other two on the bottom of the deck." },
  7: { name: "King", count: 1, text: "Choose another player and trade hands with them." },
  8: { name: "Countess", count: 1, text: "If you hold the King or a Prince, you must play the Countess." },
  9: { name: "Princess", count: 1, text: "If you play or discard the Princess for any reason, you are out of the round." },
};
export const GOAL = { 2: 6, 3: 5, 4: 4, 5: 3, 6: 3 };
const TARGETS = new Set([1, 2, 3, 5, 7]);
function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// The court: every card discarded or removed this round, in order (2-player set-aside cards first).
const toCourt = (s, by, c, how) => { (s.court ??= []).push({ c, by, how }); };
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 120) s.events.splice(0, s.events.length - 120); };
const newPlayer = (id, name, k, bot) => ({ id, name, color: SEATS[k], hand: [], discards: [], out: false, protected: false, tokens: 0, spy: false, peek: null, ...(bot && { bot }) });
const BOT_NAMES = ["Ada", "Bram", "Cleo", "Dov", "Edda", "Finn"];

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", players: [newPlayer(id, name, 0)], deck: [], aside: null, faceUp: [], turn: 0, round: 0, pending: null, roundResult: null, winners: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby" && s.phase !== "over") fail("A game is in progress. Join between games.");
  if (s.players.length >= 6) fail("The table is full (6 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name, s.players.length));
}
export const waitingOn = (s) => {
  if (s.phase === "play") return s.players[s.pending?.by ?? s.turn]?.id ?? null;
  if (s.phase === "roundEnd" || s.phase === "over") return s.host;
  return null;
};

function startRound(s, first, rng) {
  const deck = [];
  for (const [v, c] of Object.entries(CARDS)) for (let k = 0; k < c.count; k++) deck.push(Number(v));
  shuffle(deck, rng);
  s.aside = deck.pop();
  s.faceUp = s.players.length === 2 ? deck.splice(-3) : [];
  s.court = s.faceUp.map((c) => ({ c, by: null, how: "aside" }));
  for (const p of s.players) { p.hand = [deck.pop()]; p.discards = []; p.out = false; p.protected = false; p.spy = false; p.peek = null; }
  s.deck = deck; s.round++; s.roundResult = null; s.pending = null; s.phase = "play";
  s.turn = first;
  ev(s, { t: "round", n: s.round, first });
  beginTurn(s);
}
function beginTurn(s) {
  const p = s.players[s.turn];
  p.protected = false;
  if (s.deck.length) p.hand.push(s.deck.pop());
  ev(s, { t: "turn", by: s.turn });
}
const alive = (s) => s.players.map((p, i) => i).filter((i) => !s.players[i].out);
function knockOut(s, pi, why) {
  const p = s.players[pi];
  p.out = true;
  for (const c of p.hand) { p.discards.push(c); toCourt(s, pi, c, "out"); if (c === 0) p.spy = true; }
  ev(s, { t: "out", who: pi, why, cards: p.hand }); p.hand = [];
}
function discard(s, pi, card, why) {
  const p = s.players[pi];
  p.hand.splice(p.hand.indexOf(card), 1); p.discards.push(card); toCourt(s, pi, card, "discard");
  if (card === 0) p.spy = true;
  if (card === 9) { ev(s, { t: "princess", who: pi, why }); knockOut(s, pi, "princess"); }
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not at this table.");
  const host = s.host === id, n = s.players.length;
  if (a?.type === "addBot") {
    if (!host) fail("Only the host can add bots.");
    if (s.phase !== "lobby" && s.phase !== "over") fail("Add bots between games.");
    if (n >= 6) fail("The table is full (6 players).");
    if (a.level !== "normal" && a.level !== "hard") fail("Choose Normal or Hard.");
    const name = BOT_NAMES.map((b) => `${b} (bot)`).find((b) => !s.players.some((x) => x.name.toLowerCase() === b.toLowerCase())) ?? `Bot ${n + 1}`;
    s.players.push(newPlayer(`bot-${Math.floor(rng() * 1e9).toString(36)}${n}`, name, n, a.level));
    return;
  }
  if (a?.type === "removeBot") {
    if (!host) fail("Only the host can remove bots.");
    if (s.phase !== "lobby" && s.phase !== "over") fail("Remove bots between games.");
    const q = s.players[Number(a.seat)];
    if (!q?.bot) fail("That seat is not a bot.");
    s.players.splice(Number(a.seat), 1);
    s.players.forEach((x, i) => { x.color = SEATS[i]; });
    return;
  }
  if (a?.type === "start") {
    if (!host) fail("Only the host can start.");
    if (s.phase === "play" || s.phase === "roundEnd") fail("A game is in progress.");
    if (n < 2) fail("Love Letter needs 2 to 6 players.");
    for (const q of s.players) q.tokens = 0;
    s.round = 0; s.winners = null;
    return startRound(s, Math.floor(rng() * n), rng);
  }
  if (a?.type === "next") {
    if (!host || s.phase !== "roundEnd") fail("Nothing to continue.");
    const w = s.roundResult.winners;
    return startRound(s, w.length === 1 ? w[0] : w[Math.floor(rng() * w.length)], rng);
  }
  if (s.phase !== "play") fail("No round is in progress.");
  if (s.pending) {
    if (s.pending.by !== pi) fail("Waiting for another player.");
    if (a.type !== "chancellor") fail("Choose which card to keep.");
    const opts = p.hand, keep = Number(a.keep);
    if (!(keep >= 0 && keep < opts.length)) fail("Choose a card to keep.");
    const kept = opts[keep];
    let rest = opts.filter((_, i) => i !== keep);
    // a.order: hand indices of the returned cards, first = very bottom of the deck.
    if (Array.isArray(a.order)) {
      const ord = a.order.map(Number), want = opts.map((_, i) => i).filter((i) => i !== keep);
      if (ord.length !== want.length || [...ord].sort().join() !== [...want].sort().join()) fail("Put the other cards in order.");
      rest = ord.map((i) => opts[i]);
    } else if (a.flip) rest.reverse();
    s.deck.unshift(...rest); p.hand = [kept]; s.pending = null;
    ev(s, { t: "chancellor", by: pi, returned: rest.length });
    return endTurn(s);
  }
  if (pi !== s.turn) fail("It is not your turn.");
  if (a.type !== "play") fail("Play one of your cards.");
  const card = p.hand[Number(a.index)];
  if (card == null) fail("Choose one of your cards.");
  const other = p.hand[1 - Number(a.index)];
  if (card !== 8 && other === 8 && (card === 7 || card === 5)) fail("You must play the Countess while holding the King or a Prince.");
  const ti = a.target == null ? null : Number(a.target), t = s.players[ti];
  const valid = (j) => s.players[j] && !s.players[j].out && !s.players[j].protected;
  const othersValid = alive(s).filter((j) => j !== pi && valid(j));
  if (TARGETS.has(card)) {
    if (card === 5) { if (ti == null || !(ti === pi || valid(ti))) fail("Choose a player who is still in and not protected (or yourself)."); }
    else if (othersValid.length) { if (ti == null || ti === pi || !valid(ti)) fail("Choose another player who is in the round and not protected."); }
  }
  p.hand.splice(Number(a.index), 1); p.discards.push(card); toCourt(s, pi, card, "play");
  if (card === 0) p.spy = true;
  const noTarget = TARGETS.has(card) && card !== 5 && !othersValid.length;
  ev(s, { t: "play", by: pi, card, target: noTarget ? null : ti, guess: card === 1 && !noTarget ? Number(a.guess) : undefined, noEffect: noTarget || undefined });
  if (!noTarget) switch (card) {
    case 1: {
      const g = Number(a.guess); if (!(g >= 0 && g <= 9) || g === 1) { p.hand.push(card); p.discards.pop(); s.court.pop(); s.events.pop(); s.seq--; fail("Name a card other than the Guard."); }
      if (t.hand[0] === g) { ev(s, { t: "guardHit", by: pi, who: ti, card: g }); knockOut(s, ti, "guard"); } else ev(s, { t: "guardMiss", by: pi, who: ti, card: g });
      break;
    }
    case 2: p.peek = { of: ti, card: t.hand[0], seq: s.seq + 1 }; ev(s, { t: "priest", by: pi, who: ti }); break;
    case 3: {
      const mine = p.hand[0], theirs = t.hand[0];
      p.peek = { of: ti, card: theirs, seq: s.seq + 1, mine }; t.peek = { of: pi, card: mine, seq: s.seq + 1, mine: theirs };
      if (mine > theirs) { ev(s, { t: "baron", by: pi, who: ti, loser: ti }); knockOut(s, ti, "baron"); }
      else if (theirs > mine) { ev(s, { t: "baron", by: pi, who: ti, loser: pi }); knockOut(s, pi, "baron"); }
      else ev(s, { t: "baron", by: pi, who: ti, loser: null });
      break;
    }
    case 4: p.protected = true; break;
    case 5: {
      const q = s.players[ti], old = q.hand[0];
      ev(s, { t: "prince", by: pi, who: ti, card: old });
      q.hand = []; q.discards.push(old); toCourt(s, ti, old, "prince"); if (old === 0) q.spy = true;
      if (old === 9) { ev(s, { t: "princess", who: ti, why: "prince" }); q.out = true; break; }
      if (s.deck.length) q.hand = [s.deck.pop()]; else { q.hand = [s.aside]; s.aside = null; }
      break;
    }
    case 6: {
      const drawn = s.deck.splice(-2).reverse(); p.hand.push(...drawn);
      if (drawn.length) { s.pending = { type: "chancellor", by: pi }; ev(s, { t: "drawn", by: pi, k: drawn.length }); return; }
      break;
    }
    case 7: { const tmp = p.hand; p.hand = t.hand; t.hand = tmp; ev(s, { t: "king", by: pi, who: ti }); break; }
    case 9: ev(s, { t: "princess", who: pi, why: "played" }); p.out = true; for (const c of p.hand) { p.discards.push(c); toCourt(s, pi, c, "out"); } p.hand = []; break;
  }
  return endTurn(s);
}

function endTurn(s) {
  const al = alive(s);
  if (al.length <= 1 || !s.deck.length) return endRound(s, al);
  let k = s.turn;
  do k = (k + 1) % s.players.length; while (s.players[k].out);
  s.turn = k;
  beginTurn(s);
}
function endRound(s, al) {
  let winners;
  if (al.length === 1) winners = al;
  else { const best = Math.max(...al.map((i) => s.players[i].hand[0])); winners = al.filter((i) => s.players[i].hand[0] === best); }
  const spies = al.filter((i) => s.players[i].spy);
  const spy = spies.length === 1 ? spies[0] : null;
  for (const i of winners) s.players[i].tokens++;
  if (spy != null) s.players[spy].tokens++;
  s.roundResult = { winners, spy, hands: s.players.map((p) => (p.out ? null : p.hand[0])) };
  ev(s, { t: "roundEnd", winners, spy });
  const goal = GOAL[s.players.length];
  const champs = s.players.map((p, i) => i).filter((i) => s.players[i].tokens >= goal);
  if (champs.length) { s.phase = "over"; s.winners = champs; ev(s, { t: "over", winners: champs }); return; }
  s.phase = "roundEnd";
}

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), reveal = s.phase === "roundEnd" || s.phase === "over";
  return {
    code: s.code, phase: s.phase, you, isHost: s.host === id, turn: s.turn, round: s.round, goal: GOAL[Math.max(2, s.players.length)] ?? 3,
    deck: s.deck.length, asideGone: s.aside == null, faceUp: s.faceUp, court: s.court ?? [], cards: CARDS, pending: s.pending, roundResult: s.roundResult, winners: s.winners,
    seq: s.seq, events: s.events,
    players: s.players.map((p, i) => ({
      name: p.name, color: SEATS[i % SEATS.length], online: !!p.bot || online.includes(p.id), bot: p.bot ?? null, host: p.id === s.host,
      hand: i === you || (reveal && !p.out) ? p.hand : null, handCount: p.hand.length, discards: p.discards, out: p.out, protected: p.protected, tokens: p.tokens, spy: p.spy,
      peek: i === you ? p.peek : null,
    })),
  };
}

// Party stats: the engine's winners (everyone at the token goal) share 1st; the rest are placed by tokens.
export function result(s) {
  if (s.phase !== "over") return null;
  const place = (p, i) => (s.winners.includes(i) ? 1 : 1 + s.winners.length + s.players.filter((q, j) => !s.winners.includes(j) && q.tokens > p.tokens).length);
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: place(p, i) })) };
}
