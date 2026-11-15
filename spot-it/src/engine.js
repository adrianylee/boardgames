// Spot It — rules engine. 55 cards × 8 symbols built from a finite projective plane of order 7,
// so any two cards share exactly one symbol. Five simultaneous mini-games.
const fail = (m) => { throw Error(m); };
export const SEATS = ["#e8364e", "#2f6df6", "#2e9b4f", "#f59f00", "#8b5cf6", "#0ca5b8", "#e8590c", "#c2255c"];
export const GAMES = {
  tower: { name: "The Tower", goal: "Collect the most cards.", text: "Find the symbol shared by your top card and the centre card. First to tap it takes the centre card onto their pile." },
  well: { name: "The Well", goal: "Be the first to run out of cards.", text: "Find the symbol shared by your top card and the centre card. Tap it to throw your card onto the centre." },
  potato: { name: "Hot Potato", goal: "Hold the fewest cards after 5 rounds.", text: "Find a symbol shared by your card and another player's card. Tap it on their card to hand them your whole stack. A round ends when one player holds every card." },
  gift: { name: "The Poisoned Gift", goal: "Have the fewest cards.", text: "Find the symbol shared by the centre card and another player's card. Tap it on their card to give them the centre card." },
  triplet: { name: "Triplet", goal: "Collect the most cards.", text: "Nine cards are face up. Select 3 cards that all share one symbol to take them." },
};
const LOCK_MS = 1500;
const ROUNDS = 5;

// Projective plane of order 7: 57 points, 57 lines, 8 points per line, any two lines meet once.
export function buildDeck() {
  const n = 7, cards = [];
  for (let i = 0; i <= n; i++) { const c = [0]; for (let j = 0; j < n; j++) c.push(1 + i * n + j); cards.push(c); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const c = [1 + i]; for (let k = 0; k < n; k++) c.push(1 + n + n * k + ((i * k + j) % n)); cards.push(c); }
  return cards.slice(0, 55);
}
export const DECK = buildDeck();
export const shared = (a, b) => DECK[a].filter((x) => DECK[b].includes(x));

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 80) s.events.splice(0, s.events.length - 80); };
const newPlayer = (id, name, k) => ({ id, name, color: SEATS[k], pile: [], score: 0, wins: 0, lock: 0 });

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", game: "tower", players: [newPlayer(id, name, 0)], center: [], board: [], deck: [], round: 0, result: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase === "play") fail("A game is in progress. Join between games.");
  if (s.players.length >= 8) fail("The table is full (8 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name, s.players.length));
}
export const waitingOn = () => null;

function deal(s, rng) {
  const g = s.game, deck = shuffle(DECK.map((_, i) => i), rng), n = s.players.length;
  for (const p of s.players) { p.pile = []; p.lock = 0; }
  s.center = []; s.board = []; s.deck = [];
  if (g === "tower" || g === "gift") { for (const p of s.players) p.pile = [deck.pop()]; s.center = deck; }
  if (g === "well") { s.center = [deck.pop()]; let k = 0; while (deck.length) s.players[k++ % n].pile.push(deck.pop()); }
  if (g === "potato") { for (const p of s.players) p.pile = [deck.pop()]; s.deck = deck; }
  if (g === "triplet") { s.board = deck.splice(0, 9); s.deck = deck; ensureTriplet(s); }
}
const top = (a) => a[a.length - 1];
function start(s, rng) {
  if (s.players.length < 2) fail("Spot It needs at least 2 players.");
  for (const p of s.players) p.score = 0;
  s.round = 1; s.result = null; s.phase = "play";
  deal(s, rng);
  ev(s, { t: "start", game: s.game });
}
function lockout(s, pi) { s.players[pi].lock = Date.now() + LOCK_MS; ev(s, { t: "wrong", by: pi }); }
function triplets(board) {
  const count = new Map();
  board.forEach((c, i) => DECK[c].forEach((x) => count.set(x, [...(count.get(x) ?? []), i])));
  return [...count.entries()].filter(([, ix]) => ix.length >= 3);
}
// If no 3 visible cards share a symbol, keep adding cards from the deck (up to 12 visible).
function ensureTriplet(s) { while (!triplets(s.board).length && s.deck.length && s.board.length < 12) s.board.push(s.deck.pop()); }

function finish(s, why) {
  s.phase = "over";
  const g = s.game, n = s.players.length;
  const val = (p) => (g === "tower" || g === "triplet" ? p.pile.length : g === "well" ? p.pile.length : g === "gift" ? p.pile.length : p.score);
  const best = g === "tower" || g === "triplet" ? Math.max(...s.players.map(val)) : Math.min(...s.players.map(val));
  const winners = s.players.map((p, i) => i).filter((i) => val(s.players[i]) === best);
  for (const i of winners) s.players[i].wins++;
  s.result = { winners, scores: s.players.map(val), why };
  ev(s, { t: "over", winners });
  void n;
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not at this table.");
  const host = s.host === id;
  if (a?.type === "game") { if (!host) fail("Only the host picks the mini-game."); if (s.phase === "play") fail("Finish this game first."); if (!GAMES[a.game]) fail("Unknown game."); s.game = a.game; return; }
  if (a?.type === "start") { if (!host) fail("Only the host can start."); if (s.phase === "play") fail("Already playing."); return start(s, rng); }
  if (a?.type === "stop") { if (!host || s.phase !== "play") fail("Nothing to stop."); return finish(s, "stopped"); }
  if (s.phase !== "play") fail("No game is running.");
  if (p.lock > Date.now()) fail("Too fast! Wait a moment after a wrong tap.");
  const g = s.game, sym = Number(a.sym);
  if (a.type === "match") {
    if (g === "tower" || g === "well") {
      const c = top(s.center), mine = top(p.pile);
      if (c == null || mine == null) fail("Nothing to match.");
      if (!(DECK[c].includes(sym) && DECK[mine].includes(sym))) return lockout(s, pi);
      if (g === "tower") { p.pile.push(s.center.pop()); ev(s, { t: "take", by: pi, sym }); if (!s.center.length) finish(s, "empty"); return; }
      s.center.push(p.pile.pop()); ev(s, { t: "drop", by: pi, sym });
      if (!p.pile.length) { s.phase = "over"; s.players[pi].wins++; s.result = { winners: [pi], scores: s.players.map((q) => q.pile.length) }; ev(s, { t: "over", winners: [pi] }); }
      return;
    }
    if (g === "potato" || g === "gift") {
      const ti = Number(a.target), t = s.players[ti];
      if (!t || ti === pi || !t.pile.length) fail("Tap a symbol on another player's card.");
      const from = g === "potato" ? top(p.pile) : top(s.center);
      if (from == null) fail("Nothing to match.");
      if (!(DECK[from].includes(sym) && DECK[top(t.pile)].includes(sym))) return lockout(s, pi);
      if (g === "gift") { t.pile.push(s.center.pop()); ev(s, { t: "gift", by: pi, to: ti, sym }); if (!s.center.length) finish(s, "empty"); return; }
      t.pile.push(...p.pile.splice(0)); ev(s, { t: "potato", by: pi, to: ti, sym });
      const holder = s.players.findIndex((q) => q.pile.length === s.players.length);
      if (holder >= 0) {
        s.players[holder].score += s.players.length; ev(s, { t: "roundEnd", loser: holder, round: s.round });
        if (s.round >= ROUNDS || s.deck.length < s.players.length) return finish(s, "rounds");
        s.round++; for (const q of s.players) q.pile = [s.deck.pop()];
      }
      return;
    }
  }
  if (a.type === "triplet") {
    if (g !== "triplet") fail("Not in this game.");
    const ix = [...new Set((a.cards ?? []).map(Number))];
    if (ix.length !== 3 || ix.some((i) => s.board[i] == null)) fail("Select exactly 3 cards.");
    const common = DECK[s.board[ix[0]]].filter((x) => DECK[s.board[ix[1]]].includes(x) && DECK[s.board[ix[2]]].includes(x));
    if (!common.length) return lockout(s, pi);
    ix.sort((x, y) => y - x).forEach((i) => p.pile.push(s.board.splice(i, 1)[0]));
    while (s.board.length < 9 && s.deck.length) s.board.push(s.deck.pop());
    ensureTriplet(s);
    ev(s, { t: "triplet", by: pi, sym: common[0] });
    if (!triplets(s.board).length) finish(s, "none");
    return;
  }
  fail("Unknown action.");
}

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id);
  return {
    code: s.code, phase: s.phase, game: s.game, games: GAMES, you, isHost: s.host === id, round: s.round, rounds: ROUNDS,
    center: s.center.length ? { top: top(s.center), count: s.center.length } : null, board: s.board, deck: s.deck.length,
    cards: DECK, result: s.result, seq: s.seq, events: s.events, now: Date.now(),
    players: s.players.map((p) => ({ name: p.name, color: p.color, online: online.includes(p.id), host: p.id === s.host, top: top(p.pile) ?? null, count: p.pile.length, score: p.score, wins: p.wins, lock: p.lock })),
  };
}
