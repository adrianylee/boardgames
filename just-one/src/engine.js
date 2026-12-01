// Just One — cooperative word game. Rules engine.
import { WORDS } from "./words.js";
const fail = (m) => { throw Error(m); };
export const SEATS = ["#e8590c", "#2f6df6", "#2e9b4f", "#c2255c", "#8b5cf6", "#0ca5b8", "#b07b1e"];
const CARDS = 13, HURRY_MS = 30000;
function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const ev = (s, e) => { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > 80) s.events.splice(0, s.events.length - 80); };
// The first seven seats have fixed colours; every seat after that gets its own hue so the table never runs out.
const seatColor = (k) => SEATS[k] ?? `hsl(${Math.round((k * 137.508) % 360)} 62% 42%)`;
// `late` marks someone who joined while a card was in play. They sit out until the next card starts.
const newPlayer = (id, name, k, late = false) => ({ id, name, color: seatColor(k), late });
// Loose match for duplicates and guesses: case, spaces, punctuation, accents and a plural "s"/"es" are ignored.
export function norm(t) {
  let w = String(t ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (w.length > 4 && /(ch|sh|ss|x|z)es$/.test(w)) w = w.slice(0, -2); else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return w;
}

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", players: [newPlayer(id, name, 0)], deck: [], card: null, guesser: 0, verifier: null, pick: null, clues: {}, guess: null, hurry: { votes: [], until: null }, score: 0, lost: 0, results: [], seq: 0, events: [] };
}
// There is no seat limit. Joining is open in every phase; a card already in play keeps the players it started with.
export function join(s, name, id) {
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  s.players.push(newPlayer(id, name, s.players.length, !["lobby", "over"].includes(s.phase)));
}
// Players in the current card, by seat index. New seats are appended, so joining never renumbers anyone.
const seated = (s) => s.players.flatMap((p, i) => (p.late ? [] : [i]));
const givers = (s) => seated(s).filter((i) => i !== s.guesser);
// With exactly 3 players each clue giver writes two clues (two stands). Clues are keyed "player:slot".
export const per = (s) => (seated(s).length === 3 ? 2 : 1);
const done = (s, i) => Array.from({ length: per(s) }, (_, k) => s.clues[`${i}:${k}`]).every(Boolean);
export const waitingOn = (s) => {
  const id = (i) => s.players[i]?.id ?? null;
  if (s.phase === "pick" || s.phase === "guess") return id(s.guesser);
  if (s.phase === "clues") return id(givers(s).find((i) => !done(s, i)) ?? null);
  if (s.phase === "verify" || s.phase === "judge") return id(s.verifier);
  if (s.phase === "result") return s.host;
  return null;
};

function newRound(s, rng) {
  for (const p of s.players) p.late = false;
  if (!s.deck.length) { s.phase = "over"; ev(s, { t: "over", score: s.score }); return; }
  s.card = s.deck.shift(); s.pick = null; s.clues = {}; s.guess = null; s.hurry = { votes: [], until: null };
  // The verifier rotates: always the player one seat after the guesser.
  s.verifier = (s.guesser + 1) % s.players.length; void rng;
  s.phase = "pick"; ev(s, { t: "round", guesser: s.guesser, left: s.deck.length + 1 });
}
function toVerify(s) {
  // Exact (normalised) duplicates are cancelled automatically; the verifier checks the rest.
  const by = new Map();
  for (const [i, c] of Object.entries(s.clues)) { const k = norm(c.text); by.set(k, [...(by.get(k) ?? []), i]); }
  for (const [, ix] of by) if (ix.length > 1) for (const i of ix) s.clues[i].dup = true;
  for (const c of Object.values(s.clues)) c.invalid = !!c.dup || norm(c.text) === norm(s.word());
  s.phase = "verify"; ev(s, { t: "verify", by: s.verifier });
}
function score(s, outcome) {
  if (outcome === "right") s.score++;
  else if (outcome === "wrong") { s.lost++; if (s.deck.length) { s.deck.shift(); s.lost++; } }
  else s.lost++;
  s.results.push({ word: s.word(), guess: s.guess?.text ?? null, outcome });
  s.phase = "result"; ev(s, { t: "outcome", outcome, word: s.word(), guess: s.guess?.text ?? null });
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not at this table.");
  const host = s.host === id, now = Date.now();
  s.word = function () { return this.card?.[this.pick - 1] ?? null; };
  try {
    switch (a?.type) {
      case "start": {
        if (!host) fail("Only the host can start.");
        if (s.players.length < 3) fail("Just One needs at least 3 players.");
        const words = shuffle([...WORDS], rng);
        s.deck = Array.from({ length: CARDS }, (_, k) => words.slice(k * 5, k * 5 + 5));
        s.score = 0; s.lost = 0; s.results = []; s.guesser = Math.floor(rng() * s.players.length);
        ev(s, { t: "start" }); return newRound(s, rng);
      }
      case "pick": {
        if (s.phase !== "pick" || pi !== s.guesser) fail("Only the guesser picks a number.");
        const n = Number(a.n); if (!(n >= 1 && n <= 5)) fail("Pick a number from 1 to 5.");
        s.pick = n; s.phase = "clues"; ev(s, { t: "picked", n }); return;
      }
      case "clue": {
        if (s.players[pi].late) fail("You joined during this card. You're in from the next one.");
        if (s.phase !== "clues" || pi === s.guesser) fail("You cannot write a clue now.");
        const text = String(a.text ?? "").replace(/\s+/g, " ").trim().slice(0, 24);
        if (!text) fail("Write a one-word clue.");
        if (/\s/.test(text)) fail("Clues are a single word.");
        let slot = Math.max(0, Math.min(per(s) - 1, Number(a.slot) || 0));
        if (s.clues[`${pi}:${slot}`]) { const free = Array.from({ length: per(s) }, (_, k) => k).find((k) => !s.clues[`${pi}:${k}`]); if (free == null) fail("Your clues are already pinned."); slot = free; }
        s.clues[`${pi}:${slot}`] = { text, by: pi, slot };
        ev(s, { t: "clue", by: pi, slot });
        if (givers(s).every((i) => done(s, i))) toVerify(s);
        return;
      }
      case "unclue": {
        const key = `${pi}:${Number(a.slot) || 0}`;
        if (s.phase !== "clues" || !s.clues[key]) fail("Nothing to take back.");
        delete s.clues[key]; return;
      }
      case "mark": {
        if (s.phase !== "verify" || pi !== s.verifier) fail("Only the verifier checks the clues.");
        const c = s.clues[String(a.of)]; if (!c) fail("No such clue.");
        c.invalid = !c.invalid; return;
      }
      case "verified": {
        if (s.phase !== "verify" || pi !== s.verifier) fail("Only the verifier confirms.");
        s.phase = "guess"; ev(s, { t: "guessing", valid: Object.values(s.clues).filter((c) => !c.invalid).length }); return;
      }
      case "hurry": {
        if (s.phase !== "guess" || pi === s.guesser || s.players[pi].late) fail("Only clue givers can vote to hurry.");
        if (s.hurry.until) fail("The timer is already running.");
        if (!s.hurry.votes.includes(pi)) s.hurry.votes.push(pi);
        if (s.hurry.votes.length > givers(s).length / 2) { s.hurry.until = now + HURRY_MS; ev(s, { t: "hurry" }); }
        return;
      }
      case "timeout": {
        if (s.phase !== "guess" || !s.hurry.until || now < s.hurry.until - 1000) fail("Time is not up.");
        s.guess = null; return score(s, "pass");
      }
      case "guess": {
        if (s.phase !== "guess" || pi !== s.guesser) fail("Only the guesser guesses.");
        const text = String(a.text ?? "").trim().slice(0, 40);
        if (!text) fail("Type your guess, or pass.");
        if (/\s/.test(text)) fail("Guess a single word.");
        s.guess = { text };
        if (norm(text) === norm(s.word())) return score(s, "right");
        s.phase = "judge"; ev(s, { t: "judge", by: s.verifier }); return;
      }
      case "pass": { if (s.phase !== "guess" || pi !== s.guesser) fail("Only the guesser can pass."); s.guess = null; return score(s, "pass"); }
      case "rule": {
        if (s.phase !== "judge" || pi !== s.verifier) fail("Only the verifier rules on the guess.");
        return score(s, a.ok ? "right" : "wrong");
      }
      case "next": {
        if (s.phase !== "result") fail("Nothing to continue.");
        s.guesser = (s.guesser + 1) % s.players.length; return newRound(s, rng);
      }
    }
    fail("Unknown action.");
  } finally { delete s.word; }
}

export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), g = you === s.guesser;
  const word = s.card?.[s.pick - 1] ?? null, ph = s.phase;
  const showClue = (k) => (ph === "verify" || ph === "judge") ? !g : ph === "guess" ? true : ph === "result" || ph === "over" ? true : Number(String(k).split(":")[0]) === you;
  const clues = {};
  for (const [i, c] of Object.entries(s.clues)) {
    if (g && ph === "guess" && c.invalid) { clues[i] = { hidden: true, removed: true }; continue; }
    clues[i] = showClue(i) ? c : { hidden: true };
  }
  return {
    code: s.code, phase: ph, you, isHost: s.host === id, guesser: s.guesser, verifier: s.verifier,
    card: g && !["result", "over"].includes(ph) ? null : s.card, pick: s.pick, word: g && !["result", "over"].includes(ph) ? null : word,
    clues, per: per(s), guess: s.guess, hurry: { votes: s.hurry.votes.length, need: Math.floor(givers(s).length / 2) + 1, until: s.hurry.until, mine: s.hurry.votes.includes(you) },
    score: s.score, lost: s.lost, left: s.deck.length + (["lobby", "over"].includes(ph) ? 0 : 1), total: CARDS, results: s.results, now: Date.now(), seq: s.seq, events: s.events,
    players: s.players.map((p) => ({ name: p.name, color: p.color, online: online.includes(p.id), host: p.id === s.host, late: !!p.late })),
  };
}

// Party stats: a team succeeds with 8 or more of the 13 cards guessed.
export const SUCCESS_CARDS = 8;
export function result(s) {
  if (s.phase !== "over") return null;
  return { kind: "coop", mode: null, players: s.players.map((p) => p.id), success: s.score >= SUCCESS_CARDS, reached: s.score, unit: "cards", goal: SUCCESS_CARDS, of: CARDS };
}
