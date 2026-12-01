/* One game at a table: the seats, the authoritative engine state, the shared log, and the automatic moves
   (bots, plus the reset and endgame resolutions the prototype also ran for people). Pure data, no I/O. */
import { createGame, applyAction, getPlayerView, scoreGame } from './engine.js';
import { PACK, SEAT_IDS, GUILD_TOTAL, actorOf, handLen, pl } from '../public/scenario.js';
import { legalActions, botMove, autoCommand } from './legal.js';

export const BOT_NAMES = ['Berta', 'Osric', 'Wynn', 'Hilde', 'Ulric'];
export const BOT_DELAY = 1100, AUTO_DELAY = 450;
const LOG_MAX = 40;

/* humans: [{id, name}] in seat order. Seats past the humans go to bots. */
export function startTable(humans, seatCount, seed) {
  const n = Math.max(humans.length, seatCount);
  const taken = new Set(humans.map((h) => h.name.toLowerCase()));
  const botNames = BOT_NAMES.filter((b) => !taken.has(b.toLowerCase()));
  const seats = SEAT_IDS.slice(0, n).map((pid, i) => (humans[i] ? { pid, id: humans[i].id, name: humans[i].name, bot: false } : { pid, id: null, name: botNames.shift(), bot: true }));
  const state = createGame(seats.map((s) => s.pid), { pack: PACK, seed });
  return { seats, state, log: [], last: null, seq: 0, ai: (seed ^ 0x9e3779b9) >>> 0 || 7 };
}

export const pidOf = (g, userId) => g.seats.find((s) => s.id === userId)?.pid ?? null;
const seat = (g, pid) => g.seats.find((s) => s.pid === pid);
/* A bot seat, or a person who switched on Auto-play for their own seat. */
const automatic = (x) => !!x && (x.bot || x.auto);
export function setAuto(g, pid, on) { const x = seat(g, pid); if (!x || x.bot) throw Error('Only people can switch Auto-play.'); x.auto = !!on; }
const names = (g) => Object.fromEntries(g.seats.map((s) => [s.pid, s.name]));

function rnd(g) { let x = g.ai; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; g.ai = x; return x / 4294967296; }

function commit(g, pid, cmd, text) {
  const before = g.state.phase;
  g.state = applyAction(g.state, pid, cmd);
  g.seq++;
  g.last = { pid, loc: cmd.location ?? null, slot: cmd.slot ?? null, phase: before };
  if (text) { g.log.unshift({ pid, text }); g.log.length = Math.min(g.log.length, LOG_MAX); }
}

/* Who the table is waiting on: seats that must choose before anything can happen. */
export function waitingOn(g) {
  const s = g.state;
  if (s.phase === 'finished' || s.phase === 'reset' || s.phase === 'endgame') return [];
  if (s.phase === 'draft') return s.players.filter((p) => !Object.hasOwn(s.draftPicked, p.id)).map((p) => p.id);
  return [actorOf(s)];
}
const canAct = (g, pid) => waitingOn(g).includes(pid);

/* A person's move. Outside discards it must be one of the legal variants, so the log can describe it. */
export function act(g, pid, cmd) {
  const s = g.state;
  if (!pid || !canAct(g, pid)) throw Error(s.phase === 'finished' ? 'The game is over.' : 'Wait for your turn.');
  if (!cmd || typeof cmd !== 'object') throw Error('Choose a move.');
  if (s.phase === 'discard') {
    if (cmd.type !== 'discard') throw Error('Discard plans down to six first.');
    commit(g, pid, { type: 'discard', cardIds: cmd.cardIds }, `discarded ${cmd.cardIds?.length ?? 0} plan(s)`);
    return;
  }
  const key = JSON.stringify(cmd), v = legalActions(s, pid, names(g)).find((x) => JSON.stringify(x.cmd) === key);
  if (!v) throw Error('That move is not available.');
  commit(g, pid, v.cmd, s.phase === 'draft' ? null : v.pub ?? v.label);
}

/* The next automatic move and how long the table should wait before it, or null when people must act. */
export function autoDue(g) {
  const s = g.state;
  if (s.phase === 'finished') return null;
  if (autoCommand(s)) return AUTO_DELAY;
  if (s.phase === 'draft') return g.seats.some((x) => automatic(x) && !Object.hasOwn(s.draftPicked, x.pid)) ? AUTO_DELAY : null;
  return automatic(seat(g, actorOf(s))) ? BOT_DELAY : null;
}

/* Runs one automatic step. Returns false when there was nothing to do. Throws if a bot is stuck. */
export function autoStep(g) {
  const s = g.state, auto = autoCommand(s);
  if (s.phase === 'finished') return false;
  if (auto) { commit(g, actorOf(s), auto, null); return true; }
  if (s.phase === 'draft') {
    const bots = g.seats.filter((x) => automatic(x) && !Object.hasOwn(s.draftPicked, x.pid));
    for (const b of bots) { const m = botMove(g.state, b.pid, names(g), () => rnd(g)); if (!m) throw Error(`${b.name} has no draft pick.`); commit(g, b.pid, m.cmd, null); }
    return bots.length > 0;
  }
  const pid = actorOf(s), who = seat(g, pid);
  if (!automatic(who)) return false;
  const m = botMove(s, pid, names(g), () => rnd(g));
  if (!m) throw Error(`${who.name} has no legal move.`);
  commit(g, pid, m.cmd, m.pub ?? m.label);
  return true;
}

/* Party stats: one side per seat in the engine's finishing order (total, then virtue, then silver), so its winners
   share 1st. A bot seat has no user id and reports under its seat id. */
export function result(g) {
  const s = g?.state;
  if (s?.phase !== 'finished') return null;
  const key = (p) => [s.scores[p.id].total, p.virtue, p.resources.silver];
  const beats = (q, p) => { const a = key(q), b = key(p), i = a.findIndex((x, k) => x !== b[k]); return i >= 0 && a[i] > b[i]; };
  return { kind: 'versus', mode: null, sides: s.players.map((p) => {
    const x = seat(g, p.id);
    return { players: [x.bot ? 'bot-' + x.pid : x.id], place: 1 + s.players.filter((q) => beats(q, p)).length };
  }) };
}

/* What one seat may see. A null pid is a watcher with no hand. */
export function seatFrame(g, pid) {
  const s = g.state, mine = !!pid && canAct(g, pid);
  const view = getPlayerView(s, pid);
  return {
    seq: g.seq,
    me: pid,
    seats: g.seats.map(({ pid: p, name, bot, auto }) => ({ pid: p, name, bot, auto: !!auto })),
    view,
    scores: scoreGame(s),
    mine,
    legal: mine && s.phase !== 'discard' ? legalActions(s, pid, names(g)).map(({ loc, label, cmd, slot, card, appr, cathedral, retrieve, weak }) => ({ loc, label, cmd, slot, card, appr, cathedral, retrieve, weak })) : [],
    discard: mine && s.phase === 'discard' ? handLen(pl(s, pid)) - 6 : 0,
    waiting: waitingOn(g),
    log: g.log,
    last: g.last,
    guildMax: GUILD_TOTAL[s.players.length],
    winners: s.winners,
  };
}
