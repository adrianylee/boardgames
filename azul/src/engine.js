// Azul — authoritative rules engine (base game, coloured wall side). Pure functions over plain JSON.
export const COLORS = ["blue", "yellow", "red", "black", "teal"];
export const FACTORIES = { 2: 5, 3: 7, 4: 9 };
export const FLOOR = [-1, -1, -2, -2, -2, -3, -3];
const SEATS = ["#2f6df6", "#e5484d", "#f0a020", "#2f9e6e"];
const fail = (m) => { throw Error(m); };

// The printed wall: each row is the row above shifted one step right.
export const wallColor = (r, c) => COLORS[(c - r + 5) % 5];
export const wallCol = (r, color) => (COLORS.indexOf(color) + r) % 5;

export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
export const BOT_LEVELS = ["normal", "hard"];
const BOT_NAMES = ["Ana", "Bruno", "Carla", "Diogo", "Eva", "Filipe", "Graca", "Hugo"];
const newPlayer = (id, name, n, bot) => ({ id, name, color: SEATS[n], ...(bot ? { bot } : {}), score: 0, lines: Array.from({ length: 5 }, () => ({ c: null, n: 0 })), wall: Array.from({ length: 5 }, () => [false, false, false, false, false]), floor: [] });
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 80) s.events.splice(0, s.events.length - 80); };

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", players: [newPlayer(id, name, 0)], factories: [], centre: [], marker: "centre", starter: 0, turn: 0, bag: [], lid: [], round: 0, summary: null, winners: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= 4) fail("This table is full (4 players).");
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push(newPlayer(id, name, s.players.length));
}

function fill(s, rng) {
  s.factories = Array.from({ length: FACTORIES[s.players.length] }, () => []);
  for (const f of s.factories) for (let k = 0; k < 4; k++) {
    if (!s.bag.length) { s.bag = shuffle(s.lid, rng); s.lid = []; }   // refill the bag from the lid
    if (!s.bag.length) break;                                         // both empty: the round starts short
    f.push(s.bag.pop());
  }
  s.centre = []; s.marker = "centre"; s.round++; s.turn = s.starter;
  ev(s, { t: "round", round: s.round });
}

// Points for a tile just placed at (r, c): its horizontal and vertical runs, or 1 if it stands alone.
export function placementScore(wall, r, c) {
  const run = (dr, dc) => { let n = 0, y = r + dr, x = c + dc; while (y >= 0 && y < 5 && x >= 0 && x < 5 && wall[y][x]) { n++; y += dr; x += dc; } return n; };
  const h = 1 + run(0, -1) + run(0, 1), v = 1 + run(-1, 0) + run(1, 0);
  return (h > 1 ? h : 0) + (v > 1 ? v : 0) || 1;
}
export function endBonus(wall) {
  const rows = wall.filter((row) => row.every(Boolean)).length;
  const cols = [0, 1, 2, 3, 4].filter((c) => wall.every((row) => row[c])).length;
  const colors = COLORS.filter((col) => [0, 1, 2, 3, 4].every((r) => wall[r][wallCol(r, col)])).length;
  return { rows, cols, colors, pts: rows * 2 + cols * 7 + colors * 10 };
}

function tileWalls(s, rng) {
  const summary = { round: s.round, players: [] };
  s.players.forEach((p, i) => {
    const row = { before: p.score, placed: [], floor: 0, bonus: null };
    p.lines.forEach((ln, r) => {
      if (ln.n !== r + 1) return;
      const c = wallCol(r, ln.c);
      p.wall[r][c] = true;
      const pts = placementScore(p.wall, r, c);
      p.score += pts;
      row.placed.push({ r, c, color: ln.c, pts });
      for (let k = 0; k < r; k++) s.lid.push(ln.c);
      ln.c = null; ln.n = 0;
    });
    const tiles = p.floor.filter((t) => t !== "first");
    row.floor = p.floor.slice(0, FLOOR.length).reduce((a, _, k) => a + FLOOR[k], 0);
    p.score = Math.max(0, p.score + row.floor);
    s.lid.push(...tiles);
    if (p.floor.includes("first")) s.starter = i;
    p.floor = [];
    summary.players.push(row);
  });
  const over = s.players.some((p) => p.wall.some((r) => r.every(Boolean)));
  if (over) {
    s.players.forEach((p, i) => { const b = endBonus(p.wall); p.score += b.pts; summary.players[i].bonus = b; });
    const rows = (p) => p.wall.filter((r) => r.every(Boolean)).length;
    const best = Math.max(...s.players.map((p) => p.score));
    const lead = s.players.filter((p) => p.score === best), most = Math.max(...lead.map(rows));
    s.winners = s.players.map((p, i) => (p.score === best && rows(p) === most ? i : -1)).filter((i) => i >= 0);
    s.phase = "over";
  } else s.phase = "scoring";
  summary.players.forEach((row, i) => { row.after = s.players[i].score; });
  summary.final = over;
  s.summary = summary;
  ev(s, { t: "scored", round: s.round, final: over });
}

export const waitingOn = (s) => (s.phase === "play" ? s.players[s.turn]?.id : s.phase === "scoring" ? s.host : null);

// Lines the current player may legally fill with this colour.
export function legalLines(p, color) {
  return [0, 1, 2, 3, 4].filter((r) => { const ln = p.lines[r]; return ln.n < r + 1 && (ln.c === null || ln.c === color) && !p.wall[r][wallCol(r, color)]; });
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id), p = s.players[pi];
  if (!p) fail("You are not seated at this table.");
  switch (a?.type) {
    case "addBot": {
      if (s.host !== id) fail("Only the host can add a bot.");
      if (s.phase !== "lobby") fail("Bots can only join between games.");
      if (s.players.length >= 4) fail("This table is full (4 players).");
      if (!BOT_LEVELS.includes(a.level)) fail("Choose Normal or Hard.");
      const base = BOT_NAMES.find((n) => !s.players.some((q) => q.name.toLowerCase() === `bot ${n}`.toLowerCase())) ?? "Extra";
      s.players.push(newPlayer("bot-" + Math.floor(rng() * 2 ** 40).toString(36), `Bot ${base}`, s.players.length, a.level));
      return;
    }
    case "removeBot": {
      if (s.host !== id) fail("Only the host can remove a bot.");
      if (s.phase !== "lobby") fail("Bots can only be removed between games.");
      const at = a.seat;
      if (!s.players[at]?.bot) fail("That seat is not a bot.");
      s.players.splice(at, 1);
      s.players.forEach((q, i) => { q.color = SEATS[i]; });
      return;
    }
    case "start": {
      if (s.host !== id) fail("Only the host can start.");
      if (s.phase !== "lobby") fail("The game has already started.");
      if (s.players.length < 2) fail("Azul needs 2 to 4 players.");
      s.bag = shuffle(COLORS.flatMap((c) => Array(20).fill(c)), rng); s.lid = [];
      s.starter = Math.floor(rng() * s.players.length); s.round = 0; s.phase = "play";
      fill(s, rng);
      return;
    }
    case "take": {
      if (s.phase !== "play") fail("Tiles cannot be taken right now.");
      if (pi !== s.turn) fail("It is not your turn.");
      const fromCentre = a.src === "centre", src = fromCentre ? s.centre : s.factories[a.src];
      if (!src || !COLORS.includes(a.color)) fail("Choose tiles to take.");
      const n = src.filter((t) => t === a.color).length;
      if (!n) fail("There are no tiles of that colour there.");
      const toFloor = a.line === "floor";
      if (!toFloor && !legalLines(p, a.color).includes(a.line)) fail("Those tiles cannot go on that pattern line.");
      let first = false;
      if (fromCentre) {
        s.centre = src.filter((t) => t !== a.color);
        if (s.marker === "centre") { s.marker = pi; first = true; p.floor.push("first"); }
      } else {
        s.centre.push(...src.filter((t) => t !== a.color));
        s.factories[a.src] = [];
      }
      let placed = 0;
      if (!toFloor) { const ln = p.lines[a.line]; placed = Math.min(n, a.line + 1 - ln.n); ln.c = a.color; ln.n += placed; }
      let dropped = 0;
      for (let k = 0; k < n - placed; k++) { if (p.floor.length < FLOOR.length) { p.floor.push(a.color); dropped++; } else s.lid.push(a.color); }
      // A first-player marker that found no room on a full floor line still makes you the starter.
      if (first && p.floor.length > FLOOR.length) p.floor.length = FLOOR.length;
      if (first && !p.floor.includes("first")) s.starter = pi;
      ev(s, { t: "take", by: pi, src: a.src, color: a.color, n, line: a.line, placed, dropped, first });
      if (s.factories.every((f) => !f.length) && !s.centre.length) return tileWalls(s, rng);
      s.turn = (s.turn + 1) % s.players.length;
      return;
    }
    case "next": {
      if (s.phase !== "scoring") fail("There is no round to begin.");
      s.phase = "play"; fill(s, rng);
      return;
    }
    case "rematch": {
      if (s.phase !== "over") fail("The game is not over.");
      if (s.host !== id) fail("Only the host can set up a new game.");
      s.players = s.players.map((q, i) => newPlayer(q.id, q.name, i, q.bot));
      Object.assign(s, { phase: "lobby", factories: [], centre: [], marker: "centre", bag: [], lid: [], round: 0, summary: null, winners: null });
      return;
    }
    default: fail("Unknown action.");
  }
}

export function view(s, id, online = []) {
  const { bag, lid, ...rest } = s;
  return { ...rest, you: s.players.findIndex((p) => p.id === id), isHost: s.host === id, bagCount: bag.length, lidCount: lid.length,
    players: s.players.map((p) => ({ ...p, id: undefined, online: !!p.bot || online.includes(p.id), host: p.id === s.host })), host: undefined };
}

// Party stats: every player is their own side, placed by score; the engine's winners (with the row tie-break) share 1st.
export function result(s) {
  if (s.phase !== "over") return null;
  const place = (p, i) => (s.winners.includes(i) ? 1 : Math.max(2, 1 + s.players.filter((q) => q.score > p.score).length));
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: place(p, i) })) };
}
