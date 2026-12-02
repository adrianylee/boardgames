// That's Not a Hat — rules engine. Pure: no I/O, no timers. A card is its gift index (one card per gift);
// its arrow lives in s.dirs[g] (+1 passes to the next seat, clockwise on screen; -1 to the previous seat).
// The turn is a four-state machine: draw -> show -> offer -> (accept -> give -> offer ...) | (refuse -> draw ...).
const fail = (m) => { throw Error(m); };
export const GIFT_COUNT = 60, MAX_PLAYERS = 8, PENALTY_LIMIT = 3, SHOW_MS = 2000;
const OPTIONS = ["oneWay", "rounds", "columns"];

function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 60) s.events.splice(0, s.events.length - 60); };
export const BOT_LEVELS = ["normal", "hard"];
const BOT_NAMES = ["Dot", "Rex", "Mabel", "Gus", "Pearl", "Otis", "Hattie", "Sol"];
const newPlayer = (id, name, bot = null) => ({ id, name, bot, gifts: [], pile: [], total: 0, scores: [] });
// Two-gift columns are the rulebook's 2-player rule, and an optional harder mode for bigger tables.
export const columns = (s) => s.settings.columns || s.players.length === 2;
const seatAt = (s, from, dir) => (from + dir + s.players.length) % s.players.length;

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", players: [newPlayer(id, name)], settings: { oneWay: false, rounds: false, columns: false },
    dirs: [], shop: [], turn: null, round: 0, rounds: 1, starter: 0, result: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("A game is in progress. Join when it is back in the lobby.");
  if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name));
}
export function waitingOn(s) {
  if (s.phase !== "play") return s.host;
  return s.players[s.turn.t === "offer" ? s.turn.to : s.turn.who].id;
}

function deal(s, rng) {
  const all = Array.from({ length: GIFT_COUNT }, (_, g) => g);
  const one = rng() < 0.5 ? 1 : -1;
  s.dirs = [];
  shuffle([...all], rng).forEach((g, i) => { s.dirs[g] = s.settings.oneWay ? one : i < GIFT_COUNT / 2 ? 1 : -1; });
  s.shop = shuffle(all, rng);
  const k = columns(s) ? 2 : 1;
  for (const p of s.players) { p.pile = []; p.gifts = Array.from({ length: k }, () => ({ g: s.shop.pop(), up: true })); }
  s.round++;
  s.phase = "play";
  s.result = null;
  s.turn = { t: "draw", who: s.starter };
  ev(s, { t: "deal", round: s.round, who: s.starter });
}
function newGame(s, rng) {
  for (const p of s.players) { p.total = 0; p.scores = []; }
  s.round = 0;
  s.rounds = s.settings.rounds ? s.players.length : 1;
  s.starter = Math.floor(rng() * s.players.length);
  deal(s, rng);
}
function endRound(s, loser, reason) {
  for (const p of s.players) { p.scores.push(p.pile.length); p.total += p.pile.length; for (const c of p.gifts) c.up = true; }
  s.turn = null;
  s.starter = loser;
  const last = s.round >= s.rounds, low = Math.min(...s.players.map((p) => p.total));
  s.phase = last ? "over" : "roundEnd";
  s.result = { reason, loser, winners: last ? s.players.flatMap((p, i) => (p.total === low ? [i] : [])) : [] };
  ev(s, { t: last ? "over" : "roundEnd", round: s.round, reason, loser, winners: s.result.winners });
}

export function act(s, id, a, rng = Math.random, now = Date.now()) {
  const me = s.players.findIndex((p) => p.id === id), T = s.turn;
  if (me < 0) fail("You are not at this table.");
  const hostOnly = () => { if (s.host !== id) fail("Only the host can do that."); };
  const playing = () => { if (s.phase !== "play") fail("No round is being played."); };
  switch (a?.type) {
    case "settings":
      hostOnly(); if (s.phase !== "lobby") fail("Options are set in the lobby.");
      for (const k of OPTIONS) if (k in a) s.settings[k] = !!a[k];
      return;
    case "addBot": {
      hostOnly(); if (s.phase !== "lobby") fail("Bots can only be added in the lobby.");
      if (s.players.length >= MAX_PLAYERS) fail(`The table is full (${MAX_PLAYERS} players).`);
      if (!BOT_LEVELS.includes(a.level)) fail("Pick Normal or Hard.");
      const name = BOT_NAMES.find((b) => !s.players.some((p) => p.name.toLowerCase() === b.toLowerCase())) ?? `Bot ${s.players.length + 1}`;
      let id;
      do id = "bot-" + Math.floor(rng() * 2 ** 40).toString(36); while (s.players.some((p) => p.id === id));
      s.players.push(newPlayer(id, name, a.level));
      return;
    }
    case "kick": {
      hostOnly(); if (s.phase !== "lobby") fail("Players can only be removed in the lobby.");
      const k = Number(a.player);
      if (!Number.isInteger(k) || !s.players[k] || k === me) fail("Pick another player.");
      if (s.mem) delete s.mem[s.players[k].id];
      s.players.splice(k, 1);
      return;
    }
    case "start":
      hostOnly(); if (s.phase !== "lobby") fail("The game has already started.");
      if (s.players.length < 2) fail("You need at least 2 players.");
      return newGame(s, rng);
    case "next":
      hostOnly(); if (s.phase !== "roundEnd") fail("There is no next round to start.");
      return deal(s, rng);
    case "again":
      hostOnly(); if (s.phase !== "over") fail("The game is not over yet.");
      return newGame(s, rng);
    case "lobby":
      hostOnly(); if (s.phase === "lobby") fail("Already in the lobby.");
      for (const p of s.players) { p.gifts = []; p.pile = []; p.total = 0; p.scores = []; }
      s.phase = "lobby"; s.turn = null; s.shop = []; s.result = null; s.round = 0;
      return ev(s, { t: "lobby" });
    case "draw": {
      playing(); if (T.t !== "draw" || T.who !== me) fail("It is not your turn to draw.");
      const g = s.shop.pop();
      if (s.players[me].pile.length) {
        s.players[me].gifts.push({ g, up: true });
        s.turn = { t: "give", who: me };
      } else {
        s.turn = { t: "show", who: me, g, readyAt: now + SHOW_MS };
      }
      return ev(s, { t: "draw", who: me, g, dir: s.dirs[g], next: s.shop.at(-1) ?? null, left: s.shop.length });
    }
    case "give": {
      playing();
      const claim = a.name;
      if (!Number.isInteger(claim) || claim < 0 || claim >= GIFT_COUNT) fail("Pick a gift name.");
      let g, up, src;
      if (T.t === "show" && T.who === me) {
        if (now < T.readyAt) fail("Let everyone have a look first.");
        g = T.g; up = true; src = "shop";
      } else if (T.t === "give" && T.who === me) {
        ({ g, up } = s.players[me].gifts.shift()); src = "gift";
      } else fail("It is not your turn to give.");
      const to = seatAt(s, me, s.dirs[g]);
      s.turn = { t: "offer", from: me, to, g, claim };
      // The face is public only if the card was face up when it left (fresh from the shop, or a setup gift).
      return ev(s, { t: "give", from: me, to, claim, src, dir: s.dirs[g], ...(up ? { g } : {}) });
    }
    case "accept":
      playing(); if (T.t !== "offer" || T.to !== me) fail("Nobody is offering you a gift.");
      s.players[me].gifts.push({ g: T.g, up: false });
      s.turn = { t: "give", who: me };
      return ev(s, { t: "accept", who: me, from: T.from });
    case "refuse": {
      playing(); if (T.t !== "offer" || T.to !== me) fail("Nobody is offering you a gift.");
      const loser = T.claim === T.g ? me : T.from, pile = s.players[loser].pile;
      pile.push(T.g);
      ev(s, { t: "refuse", who: me, from: T.from, claim: T.claim, g: T.g, loser, points: pile.length });
      if (pile.length >= PENALTY_LIMIT) return endRound(s, loser, "limit");
      if (!s.shop.length) return endRound(s, loser, "shop");
      s.turn = { t: "draw", who: loser };
      return;
    }
    default: fail("Unknown action.");
  }
}

function turnView(s) {
  const T = s.turn;
  if (!T) return null;
  if (T.t === "draw") return { t: "draw", who: T.who };
  if (T.t === "show") return { t: "show", who: T.who, g: T.g, dir: s.dirs[T.g], to: seatAt(s, T.who, s.dirs[T.g]), readyAt: T.readyAt };
  if (T.t === "give") { const dir = s.dirs[s.players[T.who].gifts[0].g]; return { t: "give", who: T.who, dir, to: seatAt(s, T.who, dir) }; }
  return { t: "offer", from: T.from, to: T.to, claim: T.claim, dir: s.dirs[T.g] };
}
// What one seat may see. A face-down card is { up: false, dir } for everyone, its holder included, and carries no id:
// the arrow is printed on the back, the face is nobody's to know.
export function view(s, id, online = []) {
  return {
    code: s.code, phase: s.phase, you: s.players.findIndex((p) => p.id === id), isHost: s.host === id,
    players: s.players.map((p) => ({ name: p.name, host: p.id === s.host, bot: p.bot ?? null, online: !!p.bot || online.includes(p.id), pile: [...p.pile], total: p.total, scores: [...p.scores],
      gifts: p.gifts.map((c) => (c.up ? { up: true, g: c.g, dir: s.dirs[c.g] } : { up: false, dir: s.dirs[c.g] })) })),
    settings: { ...s.settings }, columns: columns(s), shop: { count: s.shop.length, top: s.shop.at(-1) ?? null }, turn: turnView(s),
    round: s.round, rounds: s.rounds, result: s.result, seq: s.seq, events: s.events, now: Date.now(), limit: PENALTY_LIMIT, maxPlayers: MAX_PLAYERS,
  };
}

// Party stats: fewest penalty points wins and ties share a place. Reported once, when the last round ends.
export function result(s) {
  if (s.phase !== "over") return null;
  return { kind: "versus", mode: null, sides: s.players.map((p) => ({ players: [p.id], place: 1 + s.players.filter((q) => q.total < p.total).length })) };
}
