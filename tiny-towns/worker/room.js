// Lobby and table logic around the rules engine. Pure functions over plain JSON; the Durable Object persists and broadcasts.
import { createGame, applyAction, removePlayer, getPlayerView, getLegalActions, randomCharter, charterChoices, BASE_CHARTER, result as gameResult } from "../src/engine.js";
import { playMoves } from "./bot.js";

export const MAX_PLAYERS = 6;
export const COLORS = ["#ef5350", "#4da3ff", "#ffe14d", "#b57bee", "#ff7eb6", "#2fd6b0"];
const fail = (m) => { throw Error(m); };
const pickColor = (taken) => {
  const free = COLORS.filter((c) => !taken.includes(c));
  return free[Math.floor(Math.random() * free.length)];
};

export function createRoom(code, name, id) {
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  return { code, host: id, phase: "lobby", opts: { fortune: false, monuments: false, charter: "base", buildings: [...BASE_CHARTER] }, players: [{ id, name, color }], game: null };
}

// ---------- the town charter ----------
// opts.charter is how the host chose it: "base" (the rulebook's first-game set), "random", or "custom" (edited slot by slot).
// opts.buildings is the charter itself, the Cottage first and then one building per type, so everyone sees it before the start.
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
export const choicesFor = (s) => charterChoices({ players: s.players.length, fortune: s.opts.fortune });
const roll = (s) => randomCharter({ players: s.players.length, fortune: s.opts.fortune }, seed());
// Keeps the charter legal for the house rules and the table size. A slot that no longer fits is dealt again at random.
function fitCharter(s) {
  if ((s.opts.charter ??= "base") === "base") { s.opts.buildings = [...BASE_CHARTER]; return; }
  const groups = choicesFor(s), fresh = roll(s);
  s.opts.buildings = ["cottage", ...Object.keys(groups).map((type, i) => (s.opts.buildings ?? []).find((id) => groups[type].includes(id)) ?? fresh[i + 1])];
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= MAX_PLAYERS) fail(`This table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push({ id, name, color: pickColor(s.players.map((p) => p.color)) });
  fitCharter(s);
}
// The hub lobby's settings (party.json), applied through the host's own setup actions so every check still runs.
export function configure(s, o) {
  const charter = o.charter === "random" ? "random" : "base";
  act(s, s.host, { type: "opts", opts: { fortune: !!o.fortune, monuments: !!o.monuments, charter } });
  if (o.charter !== "custom") return;
  const groups = choicesFor(s);
  for (const [type, ids] of Object.entries(groups)) if (ids.includes(o["charter_" + type])) act(s, s.host, { type: "charterPick", building: o["charter_" + type] });
}

export const seated = (s, id) => s.players.some((p) => p.id === id);

function tryStart(s) {
  const ids = s.players.map((p) => p.id);
  return createGame({ players: ids, seed: seed(), fortune: s.opts.fortune, monuments: s.opts.monuments, buildings: s.opts.buildings });
}
const startError = (s) => {
  try { tryStart(s); return null; } catch (e) { return e.message; }
};

export function act(s, id, a) {
  if (!seated(s, id)) fail("You are not seated at this table.");
  switch (a?.type) {
    case "opts": {
      if (s.host !== id || s.phase !== "lobby") fail("Only the host can change the setup.");
      const fortune = s.opts.fortune;
      for (const k of ["fortune", "monuments"]) if (typeof a.opts?.[k] === "boolean") s.opts[k] = a.opts[k];
      if (["base", "random"].includes(a.opts?.charter) && a.opts.charter !== s.opts.charter) {
        s.opts.charter = a.opts.charter;
        if (a.opts.charter === "random") s.opts.buildings = roll(s);
      } else if (s.opts.charter === "random" && fortune !== s.opts.fortune) s.opts.buildings = roll(s);
      fitCharter(s);
      return;
    }
    case "charterRoll":
      if (s.host !== id || s.phase !== "lobby") fail("Only the host can change the setup.");
      s.opts.charter = "random"; s.opts.buildings = roll(s);
      return;
    case "charterPick": {
      if (s.host !== id || s.phase !== "lobby") fail("Only the host can change the setup.");
      const type = Object.entries(choicesFor(s)).find(([, ids]) => ids.includes(a.building))?.[0];
      if (!type) fail("That building cannot join the charter with these house rules.");
      const groups = choicesFor(s);
      s.opts.buildings = s.opts.buildings.map((b) => (groups[type].includes(b) ? a.building : b));
      s.opts.charter = "custom";
      return;
    }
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
      fitCharter(s);
      return;
    }
    case "leave":
      if (s.phase !== "lobby") return;
      s.players = s.players.filter((p) => p.id !== id);
      if (s.host === id && s.players.length) s.host = s.players[0].id;
      if (s.players.length) fitCharter(s);
      return;
    case "play":
      if (s.phase !== "game") fail("The game has not started.");
      s.game = applyAction(s.game, id, a.action);
      return;
    default: fail("Unknown action.");
  }
}

// Monuments completed between two room states, as table events. They are sent once to whoever is connected and never stored.
export function builtMonuments(before, after) {
  if (before.phase !== "game" || after.phase !== "game") return [];
  return after.players.flatMap((p, i) => {
    const was = before.game.players[p.id], now = after.game.players[p.id];
    return !was?.monumentBuilt && now?.monumentBuilt && typeof now.monument === "string" ? [{ kind: "monument", player: i, monument: now.monument }] : [];
  });
}

export function waitingOn(s) {
  if (s.phase !== "game" || s.game.phase === "ended") return [];
  return s.players.map((p) => p.id).filter((id) => getLegalActions(s.game, id).length > 0);
}

// Bots: the moves a bot seat could make now, best first, each wrapped the way a person's play arrives.
export function botMoves(s, id, level, rng = Math.random) {
  if (s.phase !== "game" || s.game.phase === "ended") return [];
  return playMoves(s.game, id, level, rng).map((action) => ({ type: "play", action }));
}
export const result = (s) => gameResult(s.game);

const LOG_TAIL = 80;
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id);
  const players = s.players.map((p) => ({ id: p.id, name: p.name, color: p.color, online: online.includes(p.id), host: p.id === s.host }));
  const out = { code: s.code, phase: s.phase, opts: s.opts, you, youId: id, isHost: s.host === id, max: MAX_PLAYERS, players, game: null, legal: [], startError: null, removed: removed(s, id) };
  if (s.phase === "lobby") {
    out.startError = s.players.length < 1 ? "Nobody is seated." : startError(s);
    out.charterChoices = choicesFor(s);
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

// ---------- vote to kick ----------
// A record is { state, offline, vote, notice, cool, voteSeq }. The server owns it: clients only ask to start or join a vote.
export const KICK_GRACE_MS = 15000;
export const KICK_COOLDOWN_MS = 60000;
const inGame = (s) => s.phase === "game" && s.game.phase !== "ended";
export const removed = (s, id) => s.phase === "game" && s.game.players[id]?.status === "left";
const nameOf = (s, id) => s.players.find((p) => p.id === id)?.name ?? "That player";

// Connected players who may vote: seated, online, still in the game, and not the target.
export function voters(rec, online) {
  const target = rec.vote?.target;
  return rec.state.players.map((p) => p.id).filter((id) => id !== target && online.includes(id) && !removed(rec.state, id));
}
export const majority = (n) => Math.floor(n / 2) + 1;
const count = (list, eligible) => list.filter((id) => eligible.includes(id)).length;

// Records when each seat dropped off, so the grace period survives hibernation. Returns true when anything changed.
export function trackOffline(rec, online, now) {
  const s = rec.state, off = (rec.offline ??= {});
  let changed = false;
  for (const p of s.players) {
    const away = inGame(s) && !online.includes(p.id) && !removed(s, p.id);
    if (away && off[p.id] === undefined) { off[p.id] = now; changed = true; }
    else if (!away && off[p.id] !== undefined) { delete off[p.id]; changed = true; }
  }
  return changed;
}

function announce(rec, kind, target) {
  rec.notice = { id: (rec.notice?.id ?? 0) + 1, kind, target };
  rec.vote = null;
  return true;
}

// Ends the open vote when it can no longer stay open. Returns true when the record changed.
export function settleVote(rec, online, now) {
  const v = rec.vote;
  if (!v) return false;
  const s = rec.state;
  if (!inGame(s) || removed(s, v.target)) { rec.vote = null; return true; }
  if (online.includes(v.target)) return announce(rec, "cancelled", v.target);
  const list = voters(rec, online), needed = majority(list.length);
  if (count(v.yes, list) >= needed) {
    s.game = removePlayer(s.game, v.target);
    delete rec.offline?.[v.target];
    if (s.host === v.target) s.host = list.find((id) => id !== v.target) ?? s.host;
    return announce(rec, "removed", v.target);
  }
  if (count(v.no, list) > list.length - needed) {
    (rec.cool ??= {})[v.target] = now;
    return announce(rec, "failed", v.target);
  }
  return false;
}

export function housekeep(rec, online, now) {
  const tracked = trackOffline(rec, online, now);
  return settleVote(rec, online, now) || tracked;
}

export function startKick(rec, voterId, targetId, online, now) {
  const s = rec.state;
  if (!inGame(s)) fail("There is no game in progress.");
  if (!seated(s, voterId) || removed(s, voterId)) fail("You are not in this game.");
  if (!online.includes(voterId)) fail("You are not connected.");
  if (!seated(s, targetId) || removed(s, targetId)) fail("That player is not in the game.");
  if (targetId === voterId) fail("You cannot vote to kick yourself.");
  const since = rec.offline?.[targetId];
  if (online.includes(targetId) || since === undefined || now - since < KICK_GRACE_MS) fail(`${nameOf(s, targetId)} has not been disconnected long enough.`);
  if (rec.vote) {
    if (rec.vote.target !== targetId) fail("Another vote is already open.");
    return castVote(rec, voterId, rec.vote.id, "kick", online, now);
  }
  const wait = KICK_COOLDOWN_MS - (now - (rec.cool?.[targetId] ?? -Infinity));
  if (wait > 0) fail(`The last vote on ${nameOf(s, targetId)} failed. Try again in ${Math.ceil(wait / 1000)} s.`);
  rec.vote = { id: (rec.voteSeq = (rec.voteSeq ?? 0) + 1), target: targetId, starter: voterId, yes: [voterId], no: [], at: now };
  settleVote(rec, online, now);
}

export function castVote(rec, voterId, voteId, choice, online, now) {
  const v = rec.vote;
  if (!v || v.id !== voteId) fail("That vote has ended.");
  if (choice !== "kick" && choice !== "keep") fail("Choose Kick or Keep.");
  if (!voters(rec, online).includes(voterId)) fail("You cannot vote on this.");
  if (v.yes.includes(voterId) || v.no.includes(voterId)) fail("You already voted.");
  (choice === "kick" ? v.yes : v.no).push(voterId);
  settleVote(rec, online, now);
}

// What each client needs: how long each seat has been away, the open vote with its live tally, and the latest outcome.
export function kickView(rec, id, online, now) {
  const s = rec.state, idx = (pid) => s.players.findIndex((p) => p.id === pid), v = rec.vote;
  const out = { away: s.players.map((p) => (rec.offline?.[p.id] === undefined ? null : now - rec.offline[p.id])), vote: null, notice: rec.notice ? { id: rec.notice.id, kind: rec.notice.kind, target: idx(rec.notice.target) } : null };
  if (v) {
    const list = voters(rec, online);
    out.vote = { id: v.id, target: idx(v.target), yes: count(v.yes, list), no: count(v.no, list), needed: majority(list.length), voters: list.length, canVote: list.includes(id), mine: v.yes.includes(id) ? "kick" : v.no.includes(id) ? "keep" : null };
  }
  return out;
}
