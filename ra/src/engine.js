// Ra — authoritative rules engine. Pure functions over a plain JSON state.
// Follows the Pharaoh Edition rulebook, with the optional Traders expansion.

export const BASE_TILES = {
  ra: 30, pharaoh: 25, nile: 25, flood: 12, gold: 5, god: 8,
  art: 5, religion: 5, writing: 5, agriculture: 5, astronomy: 5,
  sphinx: 5, pyramids: 5, obelisks: 5, statues: 5, mortuary: 5, shrine: 5, temple: 5, steppyramid: 5,
  funeral: 2, drought: 2, war: 4, earthquake: 2,
};
export const TRADER_TILES = { trader: 20 };
export const CIV = ["art", "religion", "writing", "agriculture", "astronomy"];
export const MON = ["sphinx", "pyramids", "obelisks", "statues", "mortuary", "shrine", "temple", "steppyramid"];
export const DISASTERS = { funeral: "pharaoh", drought: "river", war: "civ", earthquake: "mon" };
// Tiles discarded when an epoch ends; everything else stays for the whole game.
const EPOCH_DISCARD = ["god", "gold", "flood", "trader", ...CIV];
export const TRACK_SIZE = 8;
export const RA_SPACES = { 2: 6, 3: 8, 4: 9, 5: 10 };
export const SUN_GROUPS = {
  2: [[9, 6, 5, 2], [8, 7, 4, 3]],
  3: [[13, 8, 5, 2], [12, 9, 6, 3], [11, 10, 7, 4]],
  4: [[13, 6, 2], [12, 7, 3], [11, 8, 4], [10, 9, 5]],
  5: [[16, 7, 2], [15, 8, 3], [14, 9, 4], [13, 10, 5], [12, 11, 6]],
};
export const COLORS = ["#e2574c", "#2a9d8f", "#e9a23b", "#7c6cf0", "#3d8fe0"];
const START_SCORE = 10;

const fail = (m) => { throw Error(m); };
const isDisaster = (t) => t in DISASTERS;
const count = (p, t) => p.tiles[t] ?? 0;
const sumOf = (p, list) => list.reduce((n, t) => n + count(p, t), 0);

export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function createRoom(code, name, id) {
  return {
    code, host: id, phase: "lobby", options: { traders: false },
    players: [{ id, name, color: COLORS[0], suns: [], tiles: {}, score: 0, crates: 0 }],
    bag: [], track: [], epoch: 0, raCount: 0, raMax: 0, centerSun: 1, turn: 0,
    auction: null, pending: null, godChain: false, scoring: null, winners: null,
    seq: 0, events: [],
  };
}

export const BOT_LEVELS = ["normal", "hard"];
const BOT_NAMES = ["Imhotep", "Nefertari", "Khufu", "Hatshepsut", "Ramses", "Tiye", "Sneferu", "Ahmose"];
const freeColor = (s) => COLORS.find((c) => !s.players.some((p) => p.color === c));

export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= 5) fail("This table is full (5 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push({ id, name, color: freeColor(s), suns: [], tiles: {}, score: 0, crates: 0 });
}

function addBot(s, level, rng) {
  if (!BOT_LEVELS.includes(level)) fail("Pick Normal or Hard.");
  const name = BOT_NAMES.find((b) => !s.players.some((p) => p.name.toLowerCase() === b.toLowerCase())) ?? "Bot " + (s.players.length + 1);
  join(s, name, "bot-" + Math.floor(rng() * 2 ** 48).toString(36));
  s.players.at(-1).bot = level;
}

function emit(s, e) {
  s.events.push({ seq: ++s.seq, ...e });
  if (s.events.length > 60) s.events.splice(0, s.events.length - 60);
}

const hasSun = (p) => p.suns.some((x) => !x.used);
const maxSun = (p) => Math.max(...p.suns.map((x) => x.v));
function nextActive(s, from) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (hasSun(s.players[i])) return i;
  }
  return null;
}
function firstPlayer(s) {
  let best = 0;
  s.players.forEach((p, i) => { if (maxSun(p) > maxSun(s.players[best])) best = i; });
  return best;
}

export function start(s, rng = Math.random) {
  const n = s.players.length;
  if (n < 2) fail("Ra needs at least 2 players.");
  const counts = { ...BASE_TILES, ...(s.options.traders ? TRADER_TILES : {}) };
  s.bag = shuffle(Object.entries(counts).flatMap(([t, c]) => Array(c).fill(t)), rng);
  const groups = shuffle(SUN_GROUPS[n].map((g) => [...g]), rng);
  s.players.forEach((p, i) => {
    p.suns = groups[i].map((v) => ({ v, used: false }));
    p.tiles = {}; p.score = START_SCORE; p.crates = 0;
  });
  Object.assign(s, { phase: "play", epoch: 1, raCount: 0, raMax: RA_SPACES[n], track: [], centerSun: 1,
    auction: null, pending: null, godChain: false, scoring: null, winners: null });
  s.turn = firstPlayer(s);
  emit(s, { t: "start", epoch: 1 });
}

// ---------- tiles, traders, disasters ----------
function give(s, pi, tile) {
  const p = s.players[pi];
  p.tiles[tile] = count(p, tile) + 1;
}
function remove(p, tile, n) {
  const k = Math.min(n, count(p, tile));
  if (k) p.tiles[tile] -= k;
  if (!p.tiles[tile]) delete p.tiles[tile];
  return k;
}
function tradersClaimed(s, pi, k) {
  if (!k) return;
  const gains = [];
  s.players.forEach((q, i) => {
    const got = i === pi ? 0 : k * count(q, "trader");
    if (got) { q.crates += got; gains.push({ p: i, n: got }); }
  });
  if (gains.length) emit(s, { t: "crates", by: pi, gains });
}
function catTiles(p, cat) {
  const list = cat === "civ" ? CIV : MON;
  return list.filter((t) => count(p, t) > 0);
}
// Works through queued disasters. Returns false when it stops for a player choice.
function processDisasters(s) {
  const d = s.pending;
  while (d.queue.length) {
    const type = d.queue[0], cat = DISASTERS[type], p = s.players[d.player];
    let lost = [];
    if (cat === "pharaoh") {
      lost = Array(remove(p, "pharaoh", 2)).fill("pharaoh");
    } else if (cat === "river") {
      const f = remove(p, "flood", 2);
      lost = [...Array(f).fill("flood"), ...Array(remove(p, "nile", 2 - f)).fill("nile")];
    } else {
      const owned = catTiles(p, cat), total = owned.reduce((n, t) => n + count(p, t), 0);
      if (total > 2 && owned.length > 1) {
        Object.assign(d, { type, cat, need: 2 });
        s.phase = "disaster";
        return false;
      }
      for (const t of owned) lost.push(...Array(remove(p, t, 2 - lost.length)).fill(t));
    }
    emit(s, { t: "disaster", by: d.player, type, lost });
    d.queue.shift();
  }
  return true;
}
function afterDisasters(s) {
  const resume = s.pending.resume;
  s.pending = null;
  if (resume === "auction") afterAuction(s);
  else afterGod(s);
}

// ---------- turn flow ----------
function allSunsUsed(s) { return s.players.every((p) => !hasSun(p)); }
function afterAuction(s) {
  const ra = s.auction.ra;
  s.auction = null;
  if (allSunsUsed(s)) return endEpoch(s, "suns");
  s.phase = "play";
  s.turn = nextActive(s, ra);
}
function canGod(s, pi) {
  return count(s.players[pi], "god") > 0 && s.track.some((t) => t !== "god");
}
function afterGod(s) {
  s.phase = "play";
  if (canGod(s, s.turn)) { s.godChain = true; return; }
  s.godChain = false;
  s.turn = nextActive(s, s.turn);
}

function beginAuction(s, ra, reason) {
  const n = s.players.length, order = [];
  for (let k = 1; k <= n; k++) {
    const i = (ra + k) % n;
    if (hasSun(s.players[i])) order.push(i);
  }
  s.auction = { ra, reason, full: s.track.length >= TRACK_SIZE, order, pos: 0, high: null, bids: [] };
  s.phase = "auction";
  emit(s, { t: "auction", by: ra, reason });
  if (!order.length) resolveAuction(s);
}
export function mustBid(s) {
  const a = s.auction;
  return !!a && a.reason === "invoke" && !a.full && !a.high && a.order[a.pos] === a.ra;
}
function resolveAuction(s) {
  const a = s.auction;
  if (!a.high) {
    if (a.reason === "invoke" && a.full) { emit(s, { t: "trackDiscard", tiles: [...s.track] }); s.track = []; }
    else emit(s, { t: "noSale" });
    return afterAuction(s);
  }
  const pi = a.high.p, p = s.players[pi], tiles = s.track;
  const sun = p.suns.find((x) => x.v === a.high.v && !x.used);
  const got = s.centerSun;
  sun.v = got; sun.used = true; s.centerSun = a.high.v;
  s.track = [];
  for (const t of tiles) if (!isDisaster(t)) give(s, pi, t);
  emit(s, { t: "win", by: pi, tiles: [...tiles], paid: a.high.v, got });
  tradersClaimed(s, pi, tiles.filter((t) => t === "trader").length);
  s.pending = { player: pi, queue: tiles.filter(isDisaster), resume: "auction" };
  if (processDisasters(s)) afterDisasters(s);
}

// ---------- scoring ----------
export function scoreEpoch(s) {
  const P = s.players, final = s.epoch === 3;
  const ph = P.map((p) => count(p, "pharaoh")), phMax = Math.max(...ph), phMin = Math.min(...ph);
  const sunTotals = P.map((p) => p.suns.reduce((n, x) => n + x.v, 0));
  const sMax = Math.max(...sunTotals), sMin = Math.min(...sunTotals);
  return P.map((p, i) => {
    const r = { gods: 2 * count(p, "god"), gold: 3 * count(p, "gold"), pharaoh: 0, nile: 0, civ: 0, mon: 0, suns: 0, traders: 0 };
    if (phMax !== phMin) r.pharaoh = ph[i] === phMax ? 5 : ph[i] === phMin ? -2 : 0;
    r.nile = count(p, "flood") + (count(p, "flood") ? count(p, "nile") : 0);
    const civTypes = CIV.filter((t) => count(p, t)).length;
    r.civ = civTypes === 0 ? -5 : civTypes >= 3 ? (civTypes - 2) * 5 : 0;
    if (final) {
      const types = MON.filter((t) => count(p, t));
      r.mon = types.length >= 8 ? 15 : types.length === 7 ? 10 : types.length;
      for (const t of types) { const c = count(p, t); if (c >= 3) r.mon += (Math.min(c, 5) - 2) * 5; }
      if (sMax !== sMin) r.suns = sunTotals[i] === sMax ? 5 : sunTotals[i] === sMin ? -5 : 0;
    }
    if (s.options.traders) r.traders = count(p, "trader") + p.crates;
    r.total = Object.values(r).reduce((a, b) => a + b, 0);
    r.before = p.score;
    r.after = Math.max(0, p.score + r.total);
    r.sunTotal = sunTotals[i];
    return r;
  });
}
function endEpoch(s, why) {
  const rows = scoreEpoch(s);
  rows.forEach((r, i) => { s.players[i].score = r.after; });
  s.scoring = { epoch: s.epoch, why, rows, holdings: s.players.map((p) => ({ tiles: { ...p.tiles }, crates: p.crates })), leftover: [...s.track] };
  s.auction = null; s.pending = null; s.godChain = false;
  emit(s, { t: "epochEnd", epoch: s.epoch, why });
  if (s.epoch === 3) {
    const top = Math.max(...s.players.map((p) => p.score));
    let tied = s.players.map((p, i) => i).filter((i) => s.players[i].score === top);
    if (tied.length > 1) { const hi = Math.max(...tied.map((i) => maxSun(s.players[i]))); tied = tied.filter((i) => maxSun(s.players[i]) === hi); }
    s.winners = tied;
    s.phase = "over";
  } else s.phase = "scoring";
}
function nextEpoch(s) {
  for (const p of s.players) {
    for (const t of EPOCH_DISCARD) delete p.tiles[t];
    p.crates = 0;
    for (const x of p.suns) x.used = false;
  }
  s.track = []; s.raCount = 0; s.epoch++; s.scoring = null;
  s.phase = "play"; s.turn = firstPlayer(s);
  emit(s, { t: "start", epoch: s.epoch });
}

// ---------- actions ----------
export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not seated at this table.");
  const p = s.players[pi], isHost = s.host === id;
  switch (a.type) {
    case "option":
      if (s.phase !== "lobby" || !isHost) fail("Only the host can change options in the lobby.");
      if (a.key !== "traders") fail("Unknown option.");
      s.options.traders = !!a.value;
      return;
    case "addBot":
      if (s.phase !== "lobby" || !isHost) fail("Only the host can add bots in the lobby.");
      return addBot(s, a.level, rng);
    case "removeBot": {
      if (s.phase !== "lobby" || !isHost) fail("Only the host can remove bots in the lobby.");
      const k = Number(a.seat);
      if (!s.players[k]?.bot) fail("That seat is not a bot.");
      s.players.splice(k, 1);
      return;
    }
    case "start":
      if (s.phase !== "lobby" || !isHost) fail("Only the host can start the game.");
      return start(s, rng);
    case "next":
      if (s.phase !== "scoring") fail("Nothing to continue.");
      if (!isHost) fail("The host begins the next epoch.");
      return nextEpoch(s);
    case "rematch":
      if (s.phase !== "over" || !isHost) fail("Only the host can set up a new game.");
      Object.assign(s, { phase: "lobby", scoring: null, winners: null, track: [], epoch: 0, raCount: 0, auction: null });
      for (const q of s.players) Object.assign(q, { suns: [], tiles: {}, crates: 0, score: 0 });
      return;
  }
  if (s.phase === "play") {
    if (s.turn !== pi) fail("It is not your turn.");
    if (a.type === "endTurn") {
      if (!s.godChain) fail("Choose an action.");
      s.godChain = false; s.turn = nextActive(s, pi);
      return;
    }
    if (a.type === "god") {
      const slot = Number(a.slot), tile = s.track[slot];
      if (!count(p, "god")) fail("You have no God tile to spend.");
      if (!tile) fail("Pick a tile on the auction track.");
      if (tile === "god") fail("A God tile cannot take another God tile.");
      remove(p, "god", 1);
      s.track.splice(slot, 1);
      if (!isDisaster(tile)) give(s, pi, tile);
      emit(s, { t: "god", by: pi, tile, slot });
      if (tile === "trader") tradersClaimed(s, pi, 1);
      s.pending = { player: pi, queue: isDisaster(tile) ? [tile] : [], resume: "god" };
      if (processDisasters(s)) afterDisasters(s);
      return;
    }
    if (s.godChain) fail("Spend another God tile or end your turn.");
    if (a.type === "draw") {
      if (s.track.length >= TRACK_SIZE) fail("The auction track is full — invoke Ra or spend a God tile.");
      if (!s.bag.length) fail("The bag is empty.");
      const tile = s.bag.pop();
      if (tile === "ra") {
        s.raCount++;
        emit(s, { t: "ra", by: pi, n: s.raCount });
        if (s.raCount >= s.raMax) return endEpoch(s, "ra");
        return beginAuction(s, pi, "draw");
      }
      s.track.push(tile);
      emit(s, { t: "draw", by: pi, tile, slot: s.track.length - 1 });
      s.turn = nextActive(s, pi);
      return;
    }
    if (a.type === "invoke") {
      emit(s, { t: "invoke", by: pi });
      return beginAuction(s, pi, "invoke");
    }
    fail("Unknown action.");
  }
  if (s.phase === "auction") {
    const au = s.auction;
    if (au.order[au.pos] !== pi) fail("It is not your turn to bid.");
    if (a.type === "pass") {
      if (mustBid(s)) fail("Everyone passed — you invoked Ra, so you must bid.");
      au.bids.push({ p: pi, v: null });
      emit(s, { t: "pass", by: pi });
    } else if (a.type === "bid") {
      const v = Number(a.v);
      if (!p.suns.some((x) => x.v === v && !x.used)) fail("You do not have that sun disk available.");
      if (au.high && v <= au.high.v) fail("You must bid higher than " + au.high.v + ".");
      au.high = { p: pi, v };
      au.bids.push({ p: pi, v });
      emit(s, { t: "bid", by: pi, v });
    } else fail("Bid or pass.");
    if (++au.pos >= au.order.length) resolveAuction(s);
    return;
  }
  if (s.phase === "disaster") {
    const d = s.pending;
    if (d.player !== pi) fail("Another player is resolving a disaster.");
    if (a.type !== "discard" || !Array.isArray(a.picks) || a.picks.length !== d.need) fail("Choose " + d.need + " tiles to discard.");
    const list = d.cat === "civ" ? CIV : MON, want = {};
    for (const t of a.picks) { if (!list.includes(t)) fail("That tile is not affected."); want[t] = (want[t] ?? 0) + 1; }
    for (const [t, n] of Object.entries(want)) if (count(p, t) < n) fail("You do not have those tiles.");
    for (const t of a.picks) remove(p, t, 1);
    emit(s, { t: "disaster", by: pi, type: d.type, lost: [...a.picks] });
    d.queue.shift();
    delete d.type; delete d.cat; delete d.need;
    if (processDisasters(s)) afterDisasters(s);
    return;
  }
  fail("That is not possible right now.");
}

// The seat whose decision the game is waiting on, or -1 (lobby, scoring and game over wait on the host).
export function waitingSeat(s) {
  if (s.phase === "play") return s.turn;
  if (s.phase === "auction") return s.auction.order[s.auction.pos] ?? -1;
  if (s.phase === "disaster") return s.pending.player;
  return -1;
}

// What a seated player (or spectator id) may see. Only the bag order is secret.
export function view(s, id, online = []) {
  const { bag, ...rest } = s;
  const left = {};
  for (const t of bag) left[t] = (left[t] ?? 0) + 1;
  return {
    ...rest,
    you: s.players.findIndex((p) => p.id === id),
    isHost: s.host === id,
    bagCount: bag.length, bagLeft: left,
    mustBid: s.phase === "auction" ? mustBid(s) : false,
    players: s.players.map((p) => ({ ...p, id: undefined, bot: p.bot ?? null, online: !!p.bot || online.includes(p.id), host: p.id === s.host })),
    host: undefined,
  };
}

// Party stats: every player is their own side, placed by score; the engine's winners (with the sun tie-break) share 1st.
export function result(s) {
  if (s.phase !== "over") return null;
  const place = (p, i) => (s.winners.includes(i) ? 1 : Math.max(2, 1 + s.players.filter((q) => q.score > p.score).length));
  return { kind: "versus", mode: s.options.traders ? "traders" : null, sides: s.players.map((p, i) => ({ players: [p.id], place: place(p, i) })) };
}
