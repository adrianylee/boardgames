// Spot It — rules engine. Cards come from a finite projective plane of order 7 (57 cards × 8 symbols),
// so any two cards share exactly one symbol. Five simultaneous mini-games plus a solo Time Trial, an optional tournament
// (the worst player of each game is eliminated), adjustable deck size and per-player handicaps.
const fail = (m) => { throw Error(m); };
export const SEATS = ["#e8364e", "#2f6df6", "#2e9b4f", "#f59f00", "#8b5cf6", "#0ca5b8", "#e8590c", "#c2255c"];
export const GAMES = {
  tower: { name: "The Tower", goal: "Collect the most cards.", text: "Find the symbol shared by your top card and the centre card. First to tap it takes the centre card onto their pile." },
  well: { name: "The Well", goal: "Run out of cards first.", text: "Find the symbol shared by your top card and the centre card. Tap it to throw your card onto the centre. Empty your pile to finish; play goes on until one player is left holding cards." },
  potato: { name: "Hot Potato", goal: "Hold the fewest cards after 5 rounds.", text: "Find a symbol shared by your card and another player's card. Tap it on their card to hand them your whole stack. A round ends when one player holds every card." },
  gift: { name: "The Poisoned Gift", goal: "Have the fewest cards.", text: "Find the symbol shared by the centre card and another player's card. Tap it on their card to give them the centre card." },
  triplet: { name: "Triplet", goal: "Collect the most cards.", text: "Nine cards are face up. Click 3 cards that all share one symbol to take them." },
  "time-trial": { name: "Time Trial", goal: "Clear all 55 cards as fast as you can.", text: "A solo race against the clock. Find the symbol shared by the face-up card and your next card, and tap it to flip to the next card. A wrong tap freezes you for 2 seconds. The clock stops when the deck runs out." },
};
export const SOLO = "time-trial";
export const HANDICAP_GAMES = ["well", "gift", "potato"]; // games where extra starting cards are a penalty
const lockMs = (g) => (g === SOLO ? 2000 : 3000);
const ROUNDS = 5;

// Projective plane of order 7: 57 points, 57 lines, 8 points per line, any two lines meet once.
export function buildDeck() {
  const n = 7, cards = [];
  for (let i = 0; i <= n; i++) { const c = [0]; for (let j = 0; j < n; j++) c.push(1 + i * n + j); cards.push(c); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const c = [1 + i]; for (let k = 0; k < n; k++) c.push(1 + n + n * k + ((i * k + j) % n)); cards.push(c); }
  return cards;
}
export const DECK = buildDeck();            // 57 cards (the full plane of order 7, kept exactly as before)

// Finite field GF(p^k) as add/mul tables over 0..q-1 (digits base p, reduced by an irreducible polynomial).
function field(p, k, poly) {
  const q = p ** k, dig = (x) => Array.from({ length: k }, (_, i) => Math.floor(x / p ** i) % p), num = (d) => d.reduce((s, v, i) => s + v * p ** i, 0);
  const add = [], mul = [];
  for (let a = 0; a < q; a++) { add.push([]); mul.push([]); for (let b = 0; b < q; b++) {
    const da = dig(a), db = dig(b);
    add[a].push(num(da.map((v, i) => (v + db[i]) % p)));
    const prod = new Array(2 * k - 1).fill(0);
    da.forEach((x, i) => db.forEach((y, j) => { prod[i + j] = (prod[i + j] + x * y) % p; }));
    for (let d = prod.length - 1; d >= k; d--) { const c = prod[d]; if (!c) continue; prod[d] = 0; for (let i = 0; i < k; i++) prod[d - k + i] = (prod[d - k + i] - c * poly[i] % p + p * p) % p; }
    mul[a].push(num(prod.slice(0, k)));
  } }
  return { q, add, mul };
}
// Projective plane PG(2,q): points and lines are normalised triples; a card is the points on one line.
function plane(F) {
  const q = F.q, pts = [];
  for (let a = 0; a < q; a++) for (let b = 0; b < q; b++) pts.push([1, a, b]);
  for (let a = 0; a < q; a++) pts.push([0, 1, a]);
  pts.push([0, 0, 1]);
  const dot = (u, v) => F.add[F.add[F.mul[u[0]][v[0]]][F.mul[u[1]][v[1]]]][F.mul[u[2]][v[2]]];
  return pts.map((line) => pts.map((p, i) => (dot(line, p) === 0 ? i : -1)).filter((i) => i >= 0));
}
// Decks by plane order: 7 → 57 cards × 8 symbols, 8 → 73 × 9, 9 → 91 × 10.
export const PLANES = { 7: DECK, 8: plane(field(2, 3, [1, 1, 0])), 9: plane(field(3, 2, [1, 0])) };
export const DECK_SIZES = [55, 57, 73, 91];
export const planeFor = (size) => (size <= 57 ? 7 : size === 73 ? 8 : 9);
export const DECK_STD = 55, DECK_MIN = 55, DECK_MAX = 91;
const cardsOf = (s) => PLANES[s.plane ?? planeFor(s.settings?.deckSize ?? DECK_STD)];
export const shared = (a, b, D = DECK) => D[a].filter((x) => D[b].includes(x));

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 120) s.events.splice(0, s.events.length - 120); };
const newPlayer = (id, name, k) => ({ id, name, color: SEATS[k % SEATS.length], pile: [], score: 0, wins: 0, lock: 0, handicap: 0, out: false });
const top = (a) => a[a.length - 1];
const inGame = (s) => s.players.map((_, i) => i).filter((i) => !s.players[i].out);
const tourLive = (s) => !!(s.tour && !s.tour.done);

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", game: SOLO, players: [newPlayer(id, name, 0)], center: [], board: [], deck: [], round: 0, finishers: [], result: null,
    settings: { deckSize: DECK_STD, tournament: false }, tour: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (tourLive(s)) fail("A tournament is underway. New players can join when it ends.");
  if (s.phase === "play") fail("A game is in progress. Join between games.");
  if (s.players.length >= 8) fail("The table is full (8 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name, s.players.length));
  if (s.game === SOLO) s.game = "tower";
}
export const waitingOn = () => null;

function need(s) {
  const ids = inGame(s), n = ids.length, h = HANDICAP_GAMES.includes(s.game) ? ids.reduce((t, i) => t + (s.players[i].handicap | 0), 0) : 0;
  return { tower: n + 4, gift: n + h + 4, well: n * 2 + h + 1, potato: n * 2 + h, triplet: 12 }[s.game];
}
function deal(s, rng) {
  const g = s.game, ids = inGame(s);
  const size = g === SOLO ? DECK_STD : s.settings.deckSize;
  s.plane = planeFor(size);
  const deck = shuffle(cardsOf(s).map((_, i) => i), rng).slice(0, size);
  const hc = (i) => (HANDICAP_GAMES.includes(g) ? s.players[i].handicap | 0 : 0);
  for (const p of s.players) { p.pile = []; p.lock = 0; }
  s.center = []; s.board = []; s.deck = []; s.finishers = [];
  if (g === "tower") { for (const i of ids) s.players[i].pile = [deck.pop()]; s.center = deck; }
  if (g === "gift") { for (const i of ids) { const p = s.players[i]; p.pile = [deck.pop()]; for (let k = 0; k < hc(i); k++) p.pile.unshift(deck.pop()); } s.center = deck; }
  if (g === "well") { s.center = [deck.pop()]; for (const i of ids) for (let k = 0; k < hc(i); k++) s.players[i].pile.push(deck.pop()); let k = 0; while (deck.length) s.players[ids[k++ % ids.length]].pile.push(deck.pop()); }
  if (g === "potato") { for (const i of ids) { const p = s.players[i]; p.pile = [deck.pop()]; for (let k = 0; k < hc(i); k++) p.pile.unshift(deck.pop()); } s.deck = deck; }
  if (g === "triplet") { s.board = deck.splice(0, 9); s.deck = deck; ensureTriplet(s, rng); }
  if (g === SOLO) { s.center = [deck.pop()]; s.players[ids[0]].pile = deck; }
}
function start(s, rng) {
  if (s.game === SOLO) {
    if (s.players.length !== 1) fail("Time Trial is for one player on their own.");
    s.tour = null; s.players[0].out = false;
  } else {
    if (s.settings.tournament) { if (!tourLive(s)) { for (const p of s.players) p.out = false; s.tour = { game: 0, done: false, votes: [], out: [], champion: null }; } }
    else { s.tour = null; for (const p of s.players) p.out = false; }
    if (inGame(s).length < 2) fail("Spot It needs at least 2 players.");
    if (s.settings.deckSize < need(s)) fail(`${GAMES[s.game].name} needs at least ${need(s)} cards with these settings. Raise the deck size.`);
  }
  for (const p of s.players) p.score = 0;
  s.round = 1; s.result = null; s.phase = "play";
  if (s.tour) { s.tour.game++; s.tour.votes = []; }
  deal(s, rng);
  if (s.game === SOLO) s.started = Date.now();
  ev(s, { t: "start", game: s.game, tour: s.tour?.game ?? 0 });
}
function lockout(s, pi) { s.players[pi].lock = Date.now() + lockMs(s.game); ev(s, { t: "wrong", by: pi }); }
function triplets(board, D) {
  const count = new Map();
  board.forEach((c, i) => { if (c != null) D[c].forEach((x) => count.set(x, [...(count.get(x) ?? []), i])); });
  return [...count.entries()].filter(([, ix]) => ix.length >= 3);
}
// Keep the 3×3 grid: if no 3 visible cards share a symbol, swap cards with the deck until some do.
// Only the `slots` that were just refilled are swapped first, so cards the players did not take stay put.
function ensureTriplet(s, rng = Math.random, slots = null) {
  const pool = (slots ?? s.board.map((_, i) => i)).filter((i) => s.board[i] != null);
  for (const from of slots ? [pool, s.board.map((_, i) => i).filter((i) => s.board[i] != null)] : [pool]) {
    for (let t = 0; t < 400 && !triplets(s.board, cardsOf(s)).length && s.deck.length && from.length; t++) {
      const bi = from[Math.floor(rng() * from.length)], di = Math.floor(rng() * s.deck.length);
      [s.board[bi], s.deck[di]] = [s.deck[di], s.board[bi]];
    }
  }
}

function finish(s, why, rng = Math.random) {
  s.phase = "over";
  const g = s.game, ids = inGame(s);
  const val = (i) => (g === "potato" ? s.players[i].score : s.players[i].pile.length);
  const high = g === "tower" || g === "triplet";
  const order = g === "well" ? [...s.finishers, ...ids.filter((i) => !s.finishers.includes(i)).sort((a, b) => val(a) - val(b))] : [...ids].sort((a, b) => (high ? val(b) - val(a) : val(a) - val(b)));
  const winners = g === "well" && s.finishers.length ? [s.finishers[0]] : ids.filter((i) => val(i) === val(order[0]));
  for (const i of winners) s.players[i].wins++;
  let eliminated = null;
  if (tourLive(s) && why !== "stopped") {
    const worst = g === "well" ? [order.at(-1)] : ids.filter((i) => val(i) === val(order.at(-1)));
    if (worst.length < ids.length) {
      eliminated = worst[Math.floor(rng() * worst.length)];
      s.players[eliminated].out = true; s.tour.out.push(eliminated); ev(s, { t: "eliminated", who: eliminated });
      const left = inGame(s); if (left.length === 1) { s.tour.done = true; s.tour.champion = left[0]; ev(s, { t: "champion", who: left[0] }); }
    }
  }
  s.result = { winners, scores: s.players.map((p, i) => (ids.includes(i) ? val(i) : null)), order, why, eliminated, game: g };
  if (g !== SOLO) return ev(s, { t: "over", winners, eliminated });
  s.result.seconds = why === "done" ? Math.round((Date.now() - s.started) / 100) / 10 : null;
  ev(s, { t: "over", winners, eliminated, seconds: s.result.seconds });
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not at this table.");
  const host = s.host === id, idle = s.phase !== "play";
  switch (a?.type) {
    case "game": if (!host) fail("Only the host picks the mini-game."); if (!idle) fail("Finish this game first."); if (!GAMES[a.game]) fail("Unknown game.");
      if (a.game === SOLO && s.players.length > 1) fail("Time Trial is for one player on their own."); s.game = a.game; return;
    case "deckSize": {
      if (!host) fail("Only the host changes settings."); if (!idle) fail("Finish this game first.");
      const n = Number(a.n); if (!DECK_SIZES.includes(n)) fail("Pick one of the deck sizes."); s.settings.deckSize = n; return;
    }
    case "handicap": { if (!host) fail("Only the host changes settings."); if (!idle) fail("Finish this game first."); const t = s.players[Number(a.player)]; if (!t) fail("Pick a player."); t.handicap = Math.max(0, Math.min(25, Math.round(Number(a.n) || 0))); return; }
    case "tournament": if (!host) fail("Only the host changes settings."); if (tourLive(s)) fail("A tournament is underway. Vote to end it first."); s.settings.tournament = !!a.on; if (!a.on) { s.tour = null; for (const q of s.players) q.out = false; } return;
    case "start": if (!host) fail("Only the host can start."); if (!idle) fail("Already playing."); return start(s, rng);
    case "stop": if (!host || s.phase !== "play") fail("Nothing to stop."); return finish(s, "stopped", rng);
    case "voteEnd": {
      if (!tourLive(s)) fail("No tournament is running.");
      if (p.out) fail("Only players still in the tournament can vote.");
      const v = s.tour.votes; if (v.includes(pi)) v.splice(v.indexOf(pi), 1); else v.push(pi);
      const online = Array.isArray(a.online) ? a.online : s.players.map((q) => q.id);
      const voters = inGame(s).filter((i) => online.includes(s.players[i].id)), yes = v.filter((i) => voters.includes(i)).length;
      ev(s, { t: "vote", by: pi, on: v.includes(pi), yes, of: voters.length });
      if (yes * 2 > voters.length) { s.tour.done = true; s.tour.cancelled = true; ev(s, { t: "tourEnded" }); }
      return;
    }
    case "cheer": {
      if (!p.out) fail("Only eliminated players cheer from the sidelines.");
      const ti = Number(a.target); if (!s.players[ti] || s.players[ti].out) fail("Cheer for a player still in the tournament.");
      ev(s, { t: "cheer", by: pi, to: ti }); return;
    }
  }
  if (s.phase !== "play") fail("No game is running.");
  if (p.out) fail("You're out of this tournament. Cheer the others on!");
  if (p.lock > Date.now()) fail("Penalty! Wait a moment after a wrong tap.");
  const g = s.game, sym = Number(a.sym), ids = inGame(s), D = cardsOf(s);
  if (a.type === "match") {
    if (g === SOLO) {
      const c = top(s.center), next = top(p.pile);
      if (!(D[c].includes(sym) && D[next].includes(sym))) return lockout(s, pi);
      s.center.push(p.pile.pop()); ev(s, { t: "flip", by: pi, sym });
      if (!p.pile.length) finish(s, "done", rng);
      return;
    }
    if (g === "tower" || g === "well") {
      const c = top(s.center), mine = top(p.pile);
      if (c == null || mine == null) fail("Nothing to match.");
      if (!(D[c].includes(sym) && D[mine].includes(sym))) return lockout(s, pi);
      if (g === "tower") { p.pile.push(s.center.pop()); ev(s, { t: "take", by: pi, sym }); if (!s.center.length) finish(s, "empty", rng); return; }
      s.center.push(p.pile.pop()); ev(s, { t: "drop", by: pi, sym });
      if (!p.pile.length) {
        s.finishers.push(pi); ev(s, { t: "finished", by: pi, place: s.finishers.length });
        if (ids.filter((i) => s.players[i].pile.length).length <= 1) finish(s, "well", rng);
      }
      return;
    }
    if (g === "potato" || g === "gift") {
      const ti = Number(a.target), t = s.players[ti];
      if (!t || ti === pi || t.out || !t.pile.length) fail("Tap a symbol on another player's card.");
      const from = g === "potato" ? top(p.pile) : top(s.center);
      if (from == null) fail("Nothing to match.");
      if (!(D[from].includes(sym) && D[top(t.pile)].includes(sym))) return lockout(s, pi);
      if (g === "gift") { t.pile.push(s.center.pop()); ev(s, { t: "gift", by: pi, to: ti, sym }); if (!s.center.length) finish(s, "empty", rng); return; }
      t.pile.push(...p.pile.splice(0)); ev(s, { t: "potato", by: pi, to: ti, sym });
      const total = ids.reduce((n, i) => n + s.players[i].pile.length, 0), holder = ids.find((i) => s.players[i].pile.length === total);
      if (holder != null) {
        s.players[holder].score += total; ev(s, { t: "roundEnd", loser: holder, round: s.round });
        if (s.round >= ROUNDS || s.deck.length < ids.length) return finish(s, "rounds", rng);
        s.round++;
        for (const i of ids) { const q = s.players[i]; q.pile = [s.deck.pop()]; for (let k = 0; k < (q.handicap | 0) && s.deck.length > ids.length; k++) q.pile.unshift(s.deck.pop()); }
      }
      return;
    }
  }
  if (a.type === "triplet") {
    if (g !== "triplet") fail("Not in this game.");
    const ix = [...new Set((a.cards ?? []).map(Number))];
    if (ix.length !== 3 || ix.some((i) => s.board[i] == null)) fail("Select exactly 3 cards.");
    const common = D[s.board[ix[0]]].filter((x) => D[s.board[ix[1]]].includes(x) && D[s.board[ix[2]]].includes(x));
    if (!common.length) return lockout(s, pi);
    const taken = ix.map((i) => s.board[i]);
    p.pile.push(...taken);
    for (const i of ix) s.board[i] = s.deck.length ? s.deck.pop() : null;
    ensureTriplet(s, rng, ix);
    ev(s, { t: "triplet", by: pi, sym: common[0], cards: taken });
    if (!triplets(s.board, cardsOf(s)).length) finish(s, "none", rng);
    return;
  }
  fail("Unknown action.");
}

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id);
  return {
    code: s.code, phase: s.phase, game: s.game, games: GAMES, you, isHost: s.host === id, round: s.round, rounds: ROUNDS,
    center: s.center.length ? { top: top(s.center), count: s.center.length } : null, board: s.board, deck: s.deck.length,
    cards: cardsOf(s), plane: s.plane ?? planeFor(s.settings?.deckSize ?? DECK_STD), deckSizes: DECK_SIZES, result: s.result, seq: s.seq, events: s.events, now: Date.now(), finishers: s.finishers ?? [],
    started: s.started ?? null, lockMs: lockMs(s.game), solo: SOLO,
    settings: s.settings ?? { deckSize: DECK_STD, tournament: false }, deckStd: DECK_STD, deckMin: DECK_MIN, deckMax: DECK_MAX, handicapGames: HANDICAP_GAMES, tour: s.tour ?? null,
    players: s.players.map((p) => ({ name: p.name, color: p.color, online: online.includes(p.id), host: p.id === s.host, top: top(p.pile) ?? null, count: p.pile.length, score: p.score, wins: p.wins, lock: p.lock, handicap: p.handicap | 0, out: !!p.out })),
  };
}

// Party stats: each mini-game ranks on its own board. Players already eliminated from a tournament are not in the game, and a game the host stops early does not count.
// A finished Time Trial is a solo run timed by the server, ranked by fastest time.
export function result(s) {
  const r = s.phase === "over" && s.result;
  if (!r || r.why === "stopped") return null;
  if (r.game === SOLO) return { kind: "solo", mode: SOLO, players: [s.players[r.order[0]].id], seconds: r.seconds };
  const high = s.game === "tower" || s.game === "triplet";
  const better = (a, b) => (high ? a > b : a < b);
  const place = (i) => (r.winners.includes(i) ? 1 : s.game === "well" ? r.order.indexOf(i) + 1 : 1 + r.order.filter((j) => better(r.scores[j], r.scores[i])).length);
  return { kind: "versus", mode: s.game, sides: r.order.map((i) => ({ players: [s.players[i].id], place: place(i) })) };
}

// Lobby settings from the hub (shared/party/README.md): the host's mini-game, deck size and tournament switch go through
// act so its checks run, and each player's colour and self-chosen handicap land on their seat.
export function configure(s, o, roster = []) {
  const game = o.game ?? "tower", n = s.players.length;
  if (game === SOLO && n > 1) fail("Time Trial is for one player on their own. Pick another mini-game, or leave the other players out.");
  if (game !== SOLO && n < 2) fail("This mini-game needs at least 2 players. Pick Time Trial to play alone.");
  act(s, s.host, { type: "game", game });
  if (o.deckSize != null) act(s, s.host, { type: "deckSize", n: o.deckSize });
  act(s, s.host, { type: "tournament", on: !!o.tournament });
  const pick = (i) => roster[i]?.c ?? {}, chosen = new Set(s.players.map((_, i) => pick(i).color).filter(Boolean));
  const free = SEATS.filter((c) => !chosen.has(c));
  s.players.forEach((p, i) => {
    p.color = pick(i).color ?? free.shift() ?? p.color;
    if (pick(i).handicap != null) act(s, s.host, { type: "handicap", player: i, n: pick(i).handicap });
  });
}
