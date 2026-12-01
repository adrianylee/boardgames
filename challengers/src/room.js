// Lobby and table logic around the rules engine. Pure functions over plain JSON; the Durable Object persists and broadcasts.
import { addBot as seatBot } from '../../shared/party/bots.js';
import { createGame, act as gameAct, view as gameView, waitingOn as gameWaiting, normalizeOpts, SIX_SETS, robotPending, robotStep, plays, result as gameResult } from './engine.js';

export const MAX_PLAYERS = 8;
export const COLORS = ['#ff6f59', '#3a6fd8', '#f4b63b', '#2fa7b8', '#b983ff', '#4f9a3c', '#e98bb1', '#8a5a2b'];
const fail = (m) => { throw Error(m); };
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export function createRoom(code, name, id) {
  return { code, host: id, phase: 'lobby', opts: { basic: 'R', sets: SIX_SETS.beach.filter((k) => k !== 'F'), robotLevel: 1, base: false, trainers: false }, players: [{ id, name, color: COLORS[0] }], game: null };
}
export function join(s, name, id) {
  if (s.phase !== 'lobby') fail('This tournament has already started.');
  if (s.players.length >= MAX_PLAYERS) fail(`This table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail('That name is taken at this table.');
  const taken = s.players.map((p) => p.color);
  s.players.push({ id, name, color: COLORS.find((c) => !taken.includes(c)) });
}
// A lobby bot is an ordinary seat flagged bot; the engine plays it with a Robo-Crab deck.
export const addBot = (s) => seatBot(s, join, 'normal');

// Applies the hub lobby's settings (ticket.o) through the room's own opts action, then each person's colour. Bots take
// the colours nobody chose.
export function configure(s, o, roster = []) {
  const all = [...SIX_SETS.beach, ...SIX_SETS.base];
  act(s, s.host, { type: 'opts', opts: { base: !!o.base, basic: o.basic, robotLevel: o.robotLevel, trainers: !!o.trainers } });
  const allowed = s.opts.base ? all : SIX_SETS.beach;
  const want = allowed.filter((k) => o['set' + k]);
  const sets = [...want, ...['U', 'B', 'C', 'M', 'T', 'F', ...SIX_SETS.base].filter((k) => allowed.includes(k) && !want.includes(k))].slice(0, 5);
  for (const k of s.opts.sets.filter((x) => !sets.includes(x))) act(s, s.host, { type: 'opts', opts: { toggleSet: k } });
  for (const k of sets.filter((x) => !s.opts.sets.includes(x))) act(s, s.host, { type: 'opts', opts: { toggleSet: k } });
  const chosen = roster.map((r) => r.c?.color).filter((c) => COLORS.includes(c));
  roster.forEach((r, i) => { if (COLORS.includes(r.c?.color)) s.players[i].color = r.c.color; });
  const free = COLORS.filter((c) => !chosen.includes(c));
  s.players.slice(roster.length).forEach((p, i) => { p.color = free[i % free.length]; });
}
export const seated = (s, id) => s.players.some((p) => p.id === id);

function randomSets(s) {
  const pool = s.opts.base ? [...SIX_SETS.beach, ...SIX_SETS.base] : [...SIX_SETS.beach];
  const out = [];
  while (out.length < 5) { const k = pool[seed() % pool.length]; if (!out.includes(k)) out.push(k); }
  s.opts.sets = out;
  if (s.opts.base) s.opts.basic = seed() % 2 ? 'R' : 'Y';
}

export function act(s, id, a) {
  if (!seated(s, id)) fail('You are not seated at this table.');
  const host = () => { if (s.host !== id) fail('Only the host can change the setup.'); if (s.phase !== 'lobby') fail('The tournament has started.'); };
  switch (a?.type) {
    case 'opts': {
      host();
      const o = a.opts || {};
      if (typeof o.base === 'boolean') {
        s.opts.base = o.base;
        if (!o.base) { s.opts.basic = 'R'; s.opts.sets = s.opts.sets.filter((k) => SIX_SETS.beach.includes(k)); while (s.opts.sets.length < 5) s.opts.sets.push(SIX_SETS.beach.find((k) => !s.opts.sets.includes(k))); }
      }
      if (['R', 'Y'].includes(o.basic) && (s.opts.base || o.basic === 'R')) s.opts.basic = o.basic;
      if (o.robotLevel) s.opts.robotLevel = Math.max(1, Math.min(5, o.robotLevel | 0));
      if (typeof o.trainers === 'boolean') s.opts.trainers = o.trainers;
      if (o.toggleSet) {
        const k = o.toggleSet, allowed = s.opts.base ? [...SIX_SETS.beach, ...SIX_SETS.base] : SIX_SETS.beach;
        if (!allowed.includes(k)) fail('That set is not available.');
        if (s.opts.sets.includes(k)) s.opts.sets = s.opts.sets.filter((x) => x !== k);
        else if (s.opts.sets.length < 5) s.opts.sets.push(k);
        else fail('Pick exactly 5 sets. Turn one off first.');
      }
      return;
    }
    case 'randomize': host(); randomSets(s); return;
    case 'start': {
      if (s.host !== id) fail('Only the host can start.');
      if (s.phase !== 'lobby') fail('The tournament has already started.');
      if (s.opts.sets.length !== 5) fail('Pick exactly 5 sets before starting.');
      s.game = createGame({ players: s.players.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot })), opts: normalizeOpts(s.opts), seed: seed() });
      s.game.pace = true;
      s.phase = 'game';
      return;
    }
    case 'rematch':
      if (s.host !== id) fail('Only the host can set up a new tournament.');
      if (s.phase !== 'game' || s.game.phase !== 'over') fail('The tournament is not over.');
      s.game = null; s.phase = 'lobby';
      return;
    case 'remove': {
      if (s.host !== id || s.phase !== 'lobby') fail('Only the host can remove players in the lobby.');
      if (a.id === id) fail('You cannot remove yourself.');
      s.players = s.players.filter((p) => p.id !== a.id);
      return;
    }
    case 'leave':
      if (s.phase !== 'lobby') fail('You cannot leave during a tournament.');
      s.players = s.players.filter((p) => p.id !== id);
      if (s.host === id && s.players.length) s.host = s.players[0].id;
      return;
    default:
      if (s.phase !== 'game') fail('The tournament has not started.');
      return gameAct(s.game, id, a);
  }
}
export function view(s, id, online = []) {
  return {
    code: s.code, phase: s.phase, host: s.host, me: id, opts: s.opts,
    players: s.players.map((p) => ({ id: p.id, name: p.name, color: p.color, bot: !!p.bot, online: online.includes(p.id) })),
    game: s.game ? gameView(s.game, id) : null,
  };
}
export function waitingOn(s) { return s.phase === 'game' ? gameWaiting(s.game).filter((id) => !plays(s.game.players.find((p) => p.id === id))) : []; }
// Robots move on a timer so people can follow each reveal.
export const ROBOT_MS = 950;
export const robotDue = (s) => s.phase === 'game' && robotPending(s.game);
export function robotTick(s) { return s.phase === 'game' && robotStep(s.game); }
export const result = (s) => (s.phase === 'game' ? gameResult(s.game) : null);
