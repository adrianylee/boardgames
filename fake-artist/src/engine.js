// A Fake Artist Goes to New York: pure rules. No I/O; the worker passes who is away and a random source.
import { CATEGORIES } from "../public/categories.js";

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 10;
export const LINES_EACH = 2;
export const TARGETS = [3, 5, 7, 10];
export const W = 1000, H = 750;
const MAX_POINTS = 1500;

// Hand-picked from the Okabe-Ito and Tol palettes, spaced by hue and lightness so every pair reads apart on paper.
export const PALETTE = [
  ["Ink", "#1d1d22"], ["Vermilion", "#d55e00"], ["Marigold", "#e69f00"], ["Cobalt", "#0b5fb0"], ["Sky", "#56b4e9"],
  ["Jade", "#009e73"], ["Orchid", "#cc79a7"], ["Violet", "#6a3d9a"], ["Wine", "#882255"], ["Olive", "#8c8c14"],
];

const clean = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const shuffle = (list, rng) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const fail = (msg) => { throw Error(msg); };
const byId = (s, id) => s.players.find((p) => p.id === id);

export function createRoom(code, name, id, rng = Math.random) {
  const s = { code, phase: "lobby", host: id, opts: { target: 5 }, palette: shuffle(PALETTE.map((p) => p[0]), rng), players: [], round: null, history: [], roundNo: 0, lastQm: null, winners: [], games: 0 };
  join(s, name, id);
  return s;
}

export function join(s, name, id) {
  if (s.players.length >= MAX_PLAYERS) fail(`This table is full (${MAX_PLAYERS} players).`);
  const taken = new Set(s.players.map((p) => p.color));
  const color = s.palette.find((c) => !taken.has(c));
  // Someone who sits down mid-round watches it out and is dealt in when the next round starts.
  s.players.push({ id, name: clean(name, 20), color, score: 0, out: s.phase === "play" && !!s.round && s.round.stage !== "done" });
  return s;
}

export const colorHex = (name) => PALETTE.find((p) => p[0] === name)?.[1] ?? "#777";

// Seat order starting just after `id`, wrapping round the table.
const after = (s, id) => {
  const i = s.players.findIndex((p) => p.id === id);
  return s.players.map((_, k) => s.players[(i + 1 + k) % s.players.length]).map((p) => p.id);
};

function startRound(s, qm) {
  for (const p of s.players) p.out = false;
  s.lastQm = qm;
  s.round = { n: ++s.roundNo, qm, stage: "choose", category: null, word: null, fake: null, dealt: after(s, qm).filter((id) => id !== qm),
    order: [], turn: 0, lines: [], skipped: [], votes: {}, accused: null, guess: null, outcome: null };
}

// The next Question Master is the next seat to the left of the last one who is not away.
function nextQm(s, away, from = s.lastQm) {
  const seats = from ? after(s, from) : s.players.map((p) => p.id);
  return seats.find((id) => !away.has(id)) ?? seats[0];
}

export function normalise(text) {
  let t = String(text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  return t.replace(/^(a|an|the) /, "").replace(/ /g, "");
}
// The same title, allowing a plural on either side.
export function sameTitle(a, b) {
  const forms = (t) => { const n = normalise(t); return [n, n.replace(/s$/, ""), n.replace(/es$/, "")]; };
  const fb = forms(b);
  return !!normalise(a) && forms(a).some((f) => fb.includes(f));
}

export function parseStroke(pts) {
  if (!Array.isArray(pts) || pts.length < 4 || pts.length % 2 || pts.length > MAX_POINTS * 2) fail("Draw one line, then submit it.");
  const out = pts.map((v, i) => { const n = Math.round(Number(v)); if (!Number.isFinite(n)) fail("That line is not valid."); return Math.max(0, Math.min(i % 2 ? H : W, n)); });
  let len = 0;
  for (let i = 2; i < out.length; i += 2) len += Math.hypot(out[i] - out[i - 2], out[i + 1] - out[i - 1]);
  if (len < 6) fail("That line is too short. Draw a longer one.");
  return out;
}

function tally(s) {
  const r = s.round, count = new Map();
  for (const t of Object.values(r.votes)) count.set(t, (count.get(t) ?? 0) + 1);
  const max = Math.max(0, ...count.values());
  const tops = [...count].filter(([, n]) => n === max).map(([id]) => id);
  r.accused = max > 0 && tops.length === 1 ? tops[0] : null;
  r.tied = max > 0 && tops.length > 1 ? tops : null;
  if (r.accused && r.accused === r.fake) r.stage = "guess";
  else finish(s, "fake", r.tied ? "tie" : "wrong");
}

function finish(s, side, outcome) {
  const r = s.round, points = {};
  if (side === "fake") { points[r.fake] = 2; points[r.qm] = 2; }
  else for (const id of r.dealt) if (id !== r.fake) points[id] = 1;
  for (const [id, n] of Object.entries(points)) { const p = byId(s, id); if (p) p.score += n; }
  r.stage = "done"; r.outcome = outcome; r.winner = side; r.points = points;
  s.history.push({ n: r.n, qm: r.qm, fake: r.fake, category: r.category, word: r.word, lines: r.lines, votes: r.votes, accused: r.accused, guess: r.guess, outcome, winner: side, points });
  const best = Math.max(...s.players.map((p) => p.score));
  if (best >= s.opts.target) { s.phase = "over"; s.winners = s.players.filter((p) => p.score === best).map((p) => p.id); }
}

// Moves the round past anyone who is away: their drawing turn, their vote, their Question Master duties, the guess.
export function settle(s, away = new Set()) {
  const r = s.round;
  if (s.phase !== "play" || !r) return s;
  if (r.stage === "choose" && away.has(r.qm)) {
    const qm = nextQm(s, away, r.qm);
    if (qm !== r.qm && !away.has(qm)) { s.roundNo--; startRound(s, qm); }
  }
  if (r !== s.round) return settle(s, away);
  if (r.stage === "draw") {
    while (r.turn < r.order.length && away.has(r.order[r.turn])) r.skipped.push(r.order[r.turn++]);
    if (r.turn >= r.order.length) r.stage = "vote";
  }
  if (r.stage === "vote") {
    const voters = r.dealt.filter((id) => !away.has(id));
    if (voters.length && voters.every((id) => r.votes[id])) tally(s);
  }
  if (r.stage === "guess" && away.has(r.fake)) { r.guess = null; finish(s, "artists", "caught"); }
  if (r.stage === "judge" && away.has(r.qm)) finish(s, "artists", "caught");
  return s;
}

export function act(s, id, a, { away = new Set(), rng = Math.random } = {}) {
  if (!byId(s, id)) fail("You are not seated at this table.");
  const r = s.round, type = a?.type;
  if (type === "opts") {
    if (s.phase !== "lobby" || id !== s.host) fail("Only the host can change the rules before the game.");
    if (!TARGETS.includes(a.target)) fail("Pick a target score from the list.");
    s.opts.target = a.target;
  } else if (type === "kick") {
    if (s.phase !== "lobby" || id !== s.host) fail("Only the host can remove players before the game.");
    if (a.id === id) fail("You cannot remove yourself.");
    s.players = s.players.filter((p) => p.id !== a.id);
  } else if (type === "leave") {
    if (s.phase !== "lobby") return s;
    s.players = s.players.filter((p) => p.id !== id);
    if (s.host === id) s.host = s.players[0]?.id ?? null;
  } else if (type === "start") {
    if (id !== s.host) fail("Only the host can start the game.");
    if (s.phase === "play") fail("The game is already running.");
    if (s.players.length < MIN_PLAYERS) fail(`You need at least ${MIN_PLAYERS} players.`);
    for (const p of s.players) p.score = 0;
    s.history = []; s.roundNo = 0; s.winners = []; s.games++; s.phase = "play";
    const present = s.players.filter((p) => !away.has(p.id));
    startRound(s, (present.length ? present : s.players)[Math.floor(rng() * (present.length || s.players.length))].id);
  } else if (type === "choose") {
    if (s.phase !== "play" || r.stage !== "choose") fail("The title is already set.");
    if (id !== r.qm) fail("Only the Question Master picks the title.");
    if (!CATEGORIES.includes(a.category)) fail("Pick a category from the list.");
    const word = clean(a.word, 40);
    if (!word) fail("Type the secret title first.");
    const first = r.dealt.includes(a.first) ? a.first : r.dealt[0];
    const lap = [...r.dealt.slice(r.dealt.indexOf(first)), ...r.dealt.slice(0, r.dealt.indexOf(first))];
    const pool = r.dealt.filter((p) => !away.has(p));
    Object.assign(r, { category: a.category, word, stage: "draw", turn: 0, order: Array.from({ length: LINES_EACH }, () => lap).flat(),
      fake: (pool.length ? pool : r.dealt)[Math.floor(rng() * (pool.length || r.dealt.length))] });
  } else if (type === "draw") {
    if (s.phase !== "play" || r.stage !== "draw" || r.order[r.turn] !== id) fail("It is not your turn to draw.");
    r.lines.push({ by: id, pts: parseStroke(a.pts) });
    if (++r.turn >= r.order.length) r.stage = "vote";
  } else if (type === "vote") {
    if (s.phase !== "play" || r.stage !== "vote") fail("Voting is not open.");
    if (!r.dealt.includes(id)) fail("Only the artists vote.");
    if (a.target === id || !r.dealt.includes(a.target)) fail("Point at one of the other artists.");
    r.votes[id] = a.target;
  } else if (type === "guess") {
    if (s.phase !== "play" || r.stage !== "guess" || id !== r.fake) fail("Only the caught Fake Artist guesses.");
    const guess = clean(a.guess, 40);
    if (!guess) fail("Type your guess.");
    r.guess = guess;
    if (sameTitle(guess, r.word)) finish(s, "fake", "guessed");
    else r.stage = "judge";
  } else if (type === "judge") {
    if (s.phase !== "play" || r.stage !== "judge" || id !== r.qm) fail("Only the Question Master judges the guess.");
    a.ok ? finish(s, "fake", "guessed") : finish(s, "artists", "caught");
  } else if (type === "next") {
    if (s.phase !== "play" || a.n !== r.n) return s;
    if (r.stage !== "done") fail("The round is still going.");
    startRound(s, nextQm(s, away));
  } else fail("Unknown move.");
  return settle(s, away);
}

// Who the table is waiting on, for the nudge and the whose-turn strip.
export function waitingOn(s, away = new Set()) {
  const r = s.round;
  if (s.phase !== "play" || !r) return [];
  const ids = r.stage === "choose" || r.stage === "judge" ? [r.qm]
    : r.stage === "draw" ? [r.order[r.turn]]
    : r.stage === "vote" ? r.dealt.filter((id) => !r.votes[id])
    : r.stage === "guess" ? [r.fake] : [];
  return ids.filter((id) => id && !away.has(id));
}

export function view(s, id, online = [], away = new Set()) {
  const on = new Set(online), r = s.round, me = byId(s, id);
  const rv = r && (() => {
    const done = r.stage === "done", inRound = r.dealt.includes(id) || r.qm === id;
    const knows = done || id === r.qm || (r.dealt.includes(id) && id !== r.fake);
    const counted = ["guess", "judge", "done"].includes(r.stage);
    return { n: r.n, qm: r.qm, stage: r.stage, category: r.category, word: knows ? r.word : null, dealt: r.dealt, order: r.order, turn: r.turn,
      drawer: r.stage === "draw" ? r.order[r.turn] : null, lines: r.lines, skipped: r.skipped,
      fake: done || id === r.qm || (counted && r.accused === r.fake) ? r.fake : null, youAreFake: id === r.fake && r.stage !== "choose",
      inRound, voted: Object.keys(r.votes), myVote: r.votes[id] ?? null, votes: counted ? r.votes : null,
      accused: counted ? r.accused : null, tied: counted ? r.tied ?? null : null, guess: r.guess, outcome: r.outcome, winner: r.winner ?? null, points: r.points ?? null };
  })();
  return {
    code: s.code, phase: s.phase, opts: s.opts, games: s.games, youId: id, you: s.players.findIndex((p) => p.id === id), isHost: id === s.host,
    min: MIN_PLAYERS, max: MAX_PLAYERS, targets: TARGETS, w: W, h: H,
    players: s.players.map((p) => ({ id: p.id, name: p.name, color: colorHex(p.color), colorName: p.color, score: p.score, out: p.out, host: p.id === s.host, online: on.has(p.id), away: away.has(p.id) })),
    round: rv, history: s.history, winners: s.winners, waiting: waitingOn(s, away), you_out: me?.out ?? false,
  };
}

// Party stats: every artist is their own side; the engine's winners share 1st, the rest place by score.
export function result(s) {
  if (s.phase !== "over") return null;
  const place = (p) => (s.winners.includes(p.id) ? 1 : 1 + s.players.filter((q) => q.score > p.score).length);
  return { kind: "versus", mode: null, sides: s.players.map((p) => ({ players: [p.id], place: place(p) })) };
}
