// Ink Atlas: the room around the tile-laying rules in public/core, which the client loads too so it draws and
// highlights from the same code. The room is plain data: `game` is the core Game's snapshot, rebuilt for each action.
import { Game, COLORS } from "../public/core/engine.js";
import { addBot, level } from "../../shared/party/bots.js";
export { botMoves } from "./bots.js";

const fail = (m) => { throw Error(m); };
export const MIN_PLAYERS = 2, MAX_PLAYERS = 6;
export const EXPANSIONS = ["taverns", "merchants", "wyrm", "river", "hermit"];
const HEXES = COLORS.map((c) => c.hex);
const LOG_KEPT = 80;
const freeColor = (s) => HEXES.find((h) => !s.players.some((p) => p.color === h));

export function createRoom(code, name, id) {
  return {
    code, host: id, phase: "lobby", players: [{ id, name, color: HEXES[0] }],
    opts: Object.fromEntries(EXPANSIONS.map((k) => [k, false])), game: null, games: 0, seq: 0, log: [],
  };
}

export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This map is already under way. Join when it is finished.");
  if (s.players.length >= MAX_PLAYERS) fail("This table is full.");
  s.players.push({ id, name, color: freeColor(s) });
}

export const waitingOn = (s) => (s.phase === "play" ? s.players[s.game.current].id : null);

// A turn can produce more events than the log keeps (the final scoring), and the client animates every one of them.
function record(s, g) {
  const events = g.takeEvents().map((e) => ({ seq: ++s.seq, ...e }));
  s.log = [...s.log, ...events].slice(-Math.max(LOG_KEPT, events.length));
  s.game = g.toJSON();
  if (g.phase === "over") s.phase = "over";
}

function start(s, rng) {
  if (s.players.length < MIN_PLAYERS) fail(`Ink Atlas needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players. Add a bot or invite someone.`);
  const g = new Game({
    players: s.players.map((p) => ({ name: p.name, color: p.color, bot: !!p.bot })),
    exp: s.opts, seed: Math.floor(rng() * 2 ** 32),
  });
  s.phase = "play"; s.games++; s.log = [];
  record(s, g);
}

const int = (v) => (Number.isInteger(v) ? v : fail("That move is not on the map."));

function move(g, a) {
  switch (a.type) {
    case "place": return g.placeTile(int(a.x), int(a.y), int(a.rot));
    case "meeple": return g.placeMeeple({ x: int(a.x), y: int(a.y), f: int(a.f), kind: String(a.kind) }, { mason: !!a.mason, pig: !!a.pig });
    case "recall":
      if (!g.meepleOptions().some((o) => o.kind === "hermitReturn")) fail("Your hermit is not on the map.");
      return g.placeMeeple({ kind: "hermitReturn" });
    case "skip":
      if (g.phase === "meeple") return g.placeMeeple(null);
      if (g.phase === "sprite") return g.placeSprite(null);
      return fail("There is nothing to skip.");
    case "sprite": return g.placeSprite(int(a.fig));
    case "orient": return g.orientWyrm(int(a.dir));
    case "roost": return g.returnWyrm(int(a.x), int(a.y));
    default: return fail("Unknown action.");
  }
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not at this table.");
  const host = s.host === id, lobby = s.phase === "lobby";
  switch (a?.type) {
    case "opts":
      if (!host || !lobby) fail("Only the host can change the supplements, before the map is begun.");
      if (!EXPANSIONS.includes(a.key)) fail("Unknown supplement.");
      s.opts[a.key] = !!a.value;
      return;
    case "color":
      if (!lobby) fail("Colours are fixed once the map is begun.");
      if (!HEXES.includes(a.color)) fail("Pick one of the six colours.");
      if (s.players.some((p, i) => i !== pi && p.color === a.color)) fail("That colour is taken.");
      s.players[pi].color = a.color;
      return;
    case "addBot":
      if (!host || !lobby) fail("Only the host can add a bot, before the map is begun.");
      return addBot(s, join, level(a.level));
    case "removeBot":
    case "kick": {
      if (!host || !lobby) fail("Only the host can remove a seat, before the map is begun.");
      const q = s.players[a.seat];
      if (!q || a.seat === pi || (a.type === "removeBot" && !q.bot)) fail("Pick another seat to remove.");
      s.players.splice(a.seat, 1);
      return;
    }
    case "start":
      if (!host || !lobby) fail("Only the host can begin the map, from the setup screen.");
      return start(s, rng);
    case "again":
      if (!host || s.phase !== "over") fail("Only the host can set up a new map, once this one is finished.");
      s.phase = "lobby"; s.game = null; s.log = [];
      return;
  }
  if (s.phase !== "play") fail("The map is not being drawn right now.");
  if (s.game.current !== pi) fail("It is not your turn.");
  const g = Game.fromJSON(s.game);
  move(g, a);
  record(s, g);
}

// Everyone sees the whole map; only the order of the tiles still to come is hidden.
export function view(s, id, online = []) {
  const { deck, riverDeck, rs, ...open } = s.game ?? {};
  return {
    code: s.code, phase: s.phase, you: s.players.findIndex((p) => p.id === id), isHost: s.host === id,
    opts: s.opts, games: s.games, seq: s.seq, log: s.log,
    players: s.players.map((p) => ({ name: p.name, color: p.color, bot: p.bot ?? null, host: p.id === s.host, online: !!p.bot || online.includes(p.id) })),
    game: s.game ? { ...open, left: deck.length + riverDeck.length } : null,
  };
}

// Party stats: highest score wins and equal scores share a place.
export function result(s) {
  if (s.phase !== "over") return null;
  const scores = s.game.players.map((p) => p.score);
  return {
    kind: "versus", mode: null,
    sides: s.players.map((p, i) => ({ players: [p.id], place: 1 + scores.filter((v) => v > scores[i]).length })),
    scores: Object.fromEntries(s.players.map((p, i) => [p.id, scores[i]])),
  };
}

// Hub settings: the host's supplements and each person's colour pick. A pick that a bot was already given is swapped
// with it, so the roster's choices always win. Never throws: the table may still be one person waiting for the rest.
export function configure(s, o = {}, roster = []) {
  for (const k of EXPANSIONS) if (k in o) s.opts[k] = !!o[k];
  for (const r of roster) {
    const p = s.players.find((q) => q.id === r.p), c = r.c?.color;
    if (!p || !HEXES.includes(c) || p.color === c) continue;
    const holder = s.players.find((q) => q.color === c);
    if (holder) holder.color = p.color;
    p.color = c;
  }
}
