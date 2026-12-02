// Gobblet rules. The room holds every full stack; view() only ever reveals the top piece,
// so what lies underneath has to be remembered.
export const LINES = (() => {
  const L = [];
  for (let i = 0; i < 4; i++) { L.push([0, 1, 2, 3].map((j) => i * 4 + j)); L.push([0, 1, 2, 3].map((j) => j * 4 + i)); }
  L.push([0, 5, 10, 15], [3, 6, 9, 12]);
  return L;
})();
export const TEAMS = [{ name: "Rose", color: "#c8102e" }, { name: "Frost", color: "#1f5fbf" }];
const tos = (st) => st[st.length - 1];

const fresh = (first) => ({
  cells: Array.from({ length: 16 }, () => []),
  res: [0, 1].map((p) => [0, 1, 2].map(() => [1, 2, 3, 4].map((s) => ({ p, s })))),
  turn: first, winner: null, line: null, last: null,
});

export function createRoom(code, name, id) {
  return { code, host: id, players: [{ id, name }], phase: "lobby", first: 0, score: [0, 0], seq: 0, ...fresh(0) };
}

const LEVELS = ["normal", "hard"];
const BOT_NAMES = { normal: "Normal bot", hard: "Hard bot" };

export function join(s, name, id) {
  if (s.players.some((p) => p.id === id)) return;
  if (s.players.length >= 2) throw Error("This table already has two players.");
  s.players.push({ id, name });
}

const opponentLineThrough = (s, p, to) => {
  const o = 1 - p;
  return tos(s.cells[to])?.p === o && LINES.some((l) => l.includes(to) && l.filter((i) => tos(s.cells[i])?.p === o).length === 3);
};

export const legal = (s) => (s.phase === "play" ? movesFor(s, s.turn) : []);

export function movesFor(s, p) {
  const out = [], srcs = [];
  s.res[p].forEach((st, i) => { if (st.length) srcs.push(["r", i]); });
  s.cells.forEach((st, i) => { if (tos(st)?.p === p) srcs.push(["c", i]); });
  for (const [kind, i] of srcs) {
    const pc = kind === "r" ? tos(s.res[p][i]) : tos(s.cells[i]);
    for (let to = 0; to < 16; to++) {
      if (kind === "c" && i === to) continue;
      const t = tos(s.cells[to]);
      if (t && t.s >= pc.s) continue;
      if (t && kind === "r" && !opponentLineThrough(s, p, to)) continue;
      out.push([kind, i, to]);
    }
  }
  return out;
}

const lineOwner = (s, l) => { const a = l.map((i) => tos(s.cells[i])?.p); return a[0] != null && a.every((x) => x === a[0]) ? a[0] : null; };

function move(s, by, kind, i, to) {
  if (!legal(s).some((m) => m[0] === kind && m[1] === i && m[2] === to)) throw Error("That move is not allowed.");
  const covered = tos(s.cells[to]) ?? null;
  const pc = kind === "r" ? s.res[by][i].pop() : s.cells[i].pop();
  s.cells[to].push(pc);
  s.last = { seq: ++s.seq, by, kind, from: i, to, s: pc.s, covered, revealed: kind === "c" ? tos(s.cells[i]) ?? null : null };
  let mine = null, theirs = null;
  for (const l of LINES) { const o = lineOwner(s, l); if (o === by) mine ??= l; else if (o === 1 - by) theirs ??= l; }
  const line = mine ?? theirs;
  if (line) { s.winner = mine ? by : 1 - by; s.line = line; s.phase = "over"; s.score[s.winner]++; }
  else s.turn = 1 - by;
}

export function act(s, id, a) {
  const me = s.players.findIndex((p) => p.id === id);
  if (me < 0) throw Error("You are not seated at this table.");
  if (a?.type === "addBot") {
    if (s.host !== id) throw Error("Only the host can add a bot.");
    if (s.phase === "play") throw Error("Add a bot between games.");
    if (s.players.length >= 2) throw Error("This table is full.");
    if (!LEVELS.includes(a.level)) throw Error("Pick Normal or Hard.");
    s.players.push({ id: "bot-" + Math.floor(Math.random() * 1e12).toString(36), name: BOT_NAMES[a.level], bot: a.level });
    return;
  }
  if (a?.type === "removeBot") {
    if (s.host !== id) throw Error("Only the host can remove a bot.");
    if (s.phase === "play") throw Error("Remove a bot between games.");
    if (!s.players[a.seat]?.bot) throw Error("That seat is not a bot.");
    s.players.splice(a.seat, 1);
    s.score = [0, 0];
    return;
  }
  if (a?.type === "start") {
    if (s.phase === "play") throw Error("A game is already running.");
    if (s.players.length < 2) throw Error("Waiting for a second player.");
    if (s.phase === "over") s.first = 1 - s.first;
    Object.assign(s, fresh(s.first), { phase: "play" });
    return;
  }
  if (a?.type === "move") {
    if (s.phase !== "play") throw Error("The game is not running.");
    if (me !== s.turn) throw Error("It is not your turn.");
    const [kind, i] = Array.isArray(a.from) ? a.from : [];
    const to = a.to;
    if (!(kind === "r" || kind === "c") || !Number.isInteger(i) || !Number.isInteger(to)) throw Error("Bad move.");
    return move(s, me, kind, i, to);
  }
  throw Error("Unknown action.");
}

export const waitingOn = (s) => (s.phase === "play" ? s.players[s.turn]?.id ?? null : null);

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id);
  const piece = (x) => (x ? { p: x.p, s: x.s } : null);
  return {
    code: s.code, phase: s.phase, you, isHost: s.host === id, first: s.first, score: s.score,
    players: s.players.map((p, i) => ({ name: p.name, team: TEAMS[i].name, color: TEAMS[i].color, online: !!p.bot || online.includes(p.id), bot: p.bot ?? null })),
    cells: s.cells.map((st) => piece(tos(st))),
    res: s.res.map((r) => r.map((st) => ({ s: tos(st)?.s ?? 0, n: st.length }))),
    turn: s.turn, winner: s.winner, line: s.line,
    last: s.last && { ...s.last, covered: piece(s.last.covered), revealed: piece(s.last.revealed) },
  };
}

// Party stats: the player who completed a line wins; the other seat takes 2nd.
export function result(s) {
  if (s.phase !== "over") return null;
  return { kind: "versus", mode: null, sides: s.players.map((p, i) => ({ players: [p.id], place: i === s.winner ? 1 : 2 })) };
}
