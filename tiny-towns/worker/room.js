// Lobby and table logic around the rules engine. Pure functions over plain JSON; the Durable Object persists and broadcasts.
import { createGame, applyAction, getPlayerView, getLegalActions } from "../src/engine.js";

export const MAX_PLAYERS = 6;
export const COLORS = ["#ef5350", "#4da3ff", "#ffe14d", "#b57bee", "#ff7eb6", "#2fd6b0"];
const fail = (m) => { throw Error(m); };
const pickColor = (taken) => {
  const free = COLORS.filter((c) => !taken.includes(c));
  return free[Math.floor(Math.random() * free.length)];
};

export function createRoom(code, name, id) {
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  return { code, host: id, phase: "lobby", opts: { fortune: false, monuments: false }, players: [{ id, name, color }], game: null };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= MAX_PLAYERS) fail(`This table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push({ id, name, color: pickColor(s.players.map((p) => p.color)) });
}
export const seated = (s, id) => s.players.some((p) => p.id === id);

function tryStart(s) {
  const ids = s.players.map((p) => p.id);
  return createGame({ players: ids, seed: crypto.getRandomValues(new Uint32Array(1))[0], fortune: s.opts.fortune, monuments: s.opts.monuments });
}
const startError = (s) => {
  try { tryStart(s); return null; } catch (e) { return e.message; }
};

export function act(s, id, a) {
  if (!seated(s, id)) fail("You are not seated at this table.");
  switch (a?.type) {
    case "opts":
      if (s.host !== id || s.phase !== "lobby") fail("Only the host can change the setup.");
      for (const k of Object.keys(s.opts)) if (typeof a.opts?.[k] === "boolean") s.opts[k] = a.opts[k];
      return;
    case "start":
      if (s.host !== id) fail("Only the host can start.");
      if (s.phase !== "lobby") fail("The game has already started.");
      s.game = tryStart(s);
      s.phase = "game";
      return;
    case "rematch":
      if (s.host !== id) fail("Only the host can set up a new game.");
      if (s.phase !== "game" || s.game.phase !== "ended") fail("The game is not over.");
      s.game = null; s.phase = "lobby";
      return;
    case "remove": {
      if (s.host !== id || s.phase !== "lobby") fail("Only the host can remove a player, in the lobby.");
      const target = s.players[a.index];
      if (!target || target.id === id) fail("Choose another player.");
      s.players = s.players.filter((p) => p.id !== target.id);
      return;
    }
    case "leave":
      if (s.phase !== "lobby") return;
      s.players = s.players.filter((p) => p.id !== id);
      if (s.host === id && s.players.length) s.host = s.players[0].id;
      return;
    case "play":
      if (s.phase !== "game") fail("The game has not started.");
      s.game = applyAction(s.game, id, a.action);
      return;
    default: fail("Unknown action.");
  }
}

export function waitingOn(s) {
  if (s.phase !== "game" || s.game.phase === "ended") return [];
  return s.players.map((p) => p.id).filter((id) => getLegalActions(s.game, id).length > 0);
}

const LOG_TAIL = 80;
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id);
  const players = s.players.map((p) => ({ id: p.id, name: p.name, color: p.color, online: online.includes(p.id), host: p.id === s.host }));
  const out = { code: s.code, phase: s.phase, opts: s.opts, you, youId: id, isHost: s.host === id, max: MAX_PLAYERS, players, game: null, legal: [], startError: null };
  if (s.phase === "lobby") {
    out.startError = s.players.length < 1 ? "Nobody is seated." : startError(s);
    return out;
  }
  const g = getPlayerView(s.game, id);
  g.logLen = g.log.length;
  g.log = g.log.slice(-LOG_TAIL);
  out.game = g;
  out.legal = getLegalActions(s.game, id);
  out.waiting = waitingOn(s);
  return out;
}
