// Pure lobby and table state machine. No I/O, no clock, no randomness: the caller supplies `now` and the seed.
// Mutating functions change the Room in place and throw RoomError when a request is not allowed, so the
// Worker runs them on a structuredClone and keeps the clone only when nothing threw.
import { createGame, legalActions, reduce, viewFor } from '../engine/base.ts';
import { ACTIONS } from '../engine/actions.ts';
import { BASE_ROLES } from '../engine/types.ts';
import type { Action, GameEvent, GameState, GameView, PlayerId, RoleId } from '../engine/types.ts';

export const LIMITS = { min: 2, max: 4 } as const;
export const DIFFICULTIES = ['introductory', 'standard', 'heroic'] as const;
export const ROLE_MODES = ['random', 'draft', 'choose'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export type RoleMode = (typeof ROLE_MODES)[number];
export const EPIDEMICS: Record<Difficulty, number> = { introductory: 4, standard: 5, heroic: 6 };

export const HOST_GRACE_MS = 45_000;
export const NUDGE_STREAK_MS = 2000;
export const NUDGE_MIN_GAP_MS = 250;
export const CHEER_STREAK_MS = 2000;
export const CHEER_MIN_GAP_MS = 150;
export const UNDO_KEEP = 8;
const LOG_KEEP = 40;
const GAME_LOG_VIEW = 80;

export class RoomError extends Error {}
function fail(message: string): never {
  throw new RoomError(message);
}

export interface Seat {
  /** session id, stable for the life of the seat (not secret) */
  id: string;
  name: string;
  online: boolean;
  /** role picked in the lobby (draft and choose modes) */
  role: RoleId | null;
  /** engine player id, assigned at start */
  pid: PlayerId | null;
}

export interface Nudge {
  id: number;
  from: string;
  to: string;
  at: number;
  count: number;
}
export interface Cheer {
  id: number;
  from: string;
  at: number;
  count: number;
}
export interface TableMsg {
  id: number;
  text: string;
}
/** The game as it stood before one undoable action. `state.log` is stored empty: the log only grows, so a restore keeps the first `logLength` entries of the current log. */
export interface UndoEntry {
  label: string;
  state: GameState;
  logLength: number;
}
export interface Undone {
  id: number;
  from: string;
  label: string;
}

export interface Room {
  code: string;
  phase: 'lobby' | 'game';
  seats: Seat[];
  host: string;
  opts: { difficulty: Difficulty; roleMode: RoleMode; touchMove: boolean };
  game: GameState | null;
  /** counts accepted game actions; the client uses it to order `events` frames */
  seq: number;
  /** snapshots of the current turn's undoable actions, oldest first, at most UNDO_KEEP */
  undo: UndoEntry[];
  undone: Undone | null;
  msgs: TableMsg[];
  nudge: Nudge | null;
  cheer: Cheer | null;
  lastNudgeAt: Record<string, number>;
  lastCheerAt: Record<string, number>;
  hostGoneAt: number | null;
}

export type OptsPatch = { difficulty?: unknown; roleMode?: unknown; touchMove?: unknown };

// ---------- helpers ----------

const cleanName = (v: unknown): string => String(v ?? '').replace(/\s+/g, ' ').trim();
const isRole = (v: unknown): v is RoleId => typeof v === 'string' && (BASE_ROLES as readonly string[]).includes(v);

function seatOf(r: Room, id: string): Seat {
  return r.seats.find((s) => s.id === id) ?? fail('You are not seated at this table.');
}
const seatIndex = (r: Room, id: string): number => r.seats.findIndex((s) => s.id === id);

function say(r: Room, text: string): void {
  r.msgs.push({ id: (r.msgs.at(-1)?.id ?? 0) + 1, text });
  if (r.msgs.length > LOG_KEEP) r.msgs.splice(0, r.msgs.length - LOG_KEEP);
}

function requireLobby(r: Room): void {
  if (r.phase !== 'lobby') fail('The game has already started.');
}
function requireHost(r: Room, id: string): void {
  seatOf(r, id);
  if (r.host !== id) fail('Only the host can do that.');
}
const resetRoles = (r: Room): void => {
  for (const s of r.seats) s.role = null;
};

// ---------- lifecycle ----------

export function createRoom(code: string, name: string, id: string): Room {
  const clean = cleanName(name);
  if (!clean || clean.length > 20) fail('Use a name of 1-20 characters.');
  return {
    code,
    phase: 'lobby',
    seats: [{ id, name: clean, online: false, role: null, pid: null }],
    host: id,
    opts: { difficulty: 'standard', roleMode: 'random', touchMove: false },
    game: null,
    seq: 0,
    undo: [],
    undone: null,
    msgs: [],
    nudge: null,
    cheer: null,
    lastNudgeAt: {},
    lastCheerAt: {},
    hostGoneAt: null,
  };
}

/** Fills fields added after a room was first stored, so rooms saved by an older build keep working. */
export function upgrade(r: Room): Room {
  r.opts.touchMove ??= false;
  r.undo ??= [];
  r.undone ??= null;
  return r;
}

export function join(r: Room, name: string, id: string): void {
  requireLobby(r);
  const clean = cleanName(name);
  if (!clean || clean.length > 20) fail('Use a name of 1-20 characters.');
  if (r.seats.length >= LIMITS.max) fail('This table is full.');
  if (r.seats.some((s) => s.name.toLowerCase() === clean.toLowerCase())) fail('That name is already taken at this table.');
  r.seats.push({ id, name: clean, online: false, role: null, pid: null });
  say(r, `${clean} joined.`);
}

/** Remove a seat (leave or host removal). A draft restarts because the pick order changed. */
function dropSeat(r: Room, id: string): void {
  const i = seatIndex(r, id);
  const [gone] = r.seats.splice(i, 1);
  if (r.opts.roleMode === 'draft') resetRoles(r);
  delete r.lastNudgeAt[id];
  delete r.lastCheerAt[id];
  if (r.host === id && r.seats.length) {
    const next = r.seats.find((s) => s.online) ?? r.seats[0]!;
    r.host = next.id;
    r.hostGoneAt = null;
    say(r, `${next.name} is now the host.`);
  }
  if (gone) say(r, `${gone.name} left.`);
}

export function leave(r: Room, id: string): void {
  seatOf(r, id);
  requireLobby(r);
  dropSeat(r, id);
}

export function remove(r: Room, by: string, targetSeat: number): void {
  requireLobby(r);
  requireHost(r, by);
  const target = r.seats[targetSeat] ?? fail('No such seat.');
  if (target.id === by) fail('Use leave to give up your own seat.');
  dropSeat(r, target.id);
}

export function makeHost(r: Room, by: string, targetSeat: number): void {
  requireHost(r, by);
  const target = r.seats[targetSeat] ?? fail('No such seat.');
  r.host = target.id;
  r.hostGoneAt = null;
  say(r, `${target.name} is now the host.`);
}

export function setOpts(r: Room, by: string, patch: OptsPatch): void {
  requireLobby(r);
  requireHost(r, by);
  if (patch.difficulty !== undefined) {
    if (!(DIFFICULTIES as readonly unknown[]).includes(patch.difficulty)) fail('Unknown difficulty.');
    r.opts.difficulty = patch.difficulty as Difficulty;
  }
  if (patch.roleMode !== undefined) {
    if (!(ROLE_MODES as readonly unknown[]).includes(patch.roleMode)) fail('Unknown role mode.');
    if (patch.roleMode !== r.opts.roleMode) resetRoles(r);
    r.opts.roleMode = patch.roleMode as RoleMode;
  }
  if (patch.touchMove !== undefined) {
    if (typeof patch.touchMove !== 'boolean') fail('Touch move is on or off.');
    r.opts.touchMove = patch.touchMove;
  }
}

// ---------- roles ----------

/** Seat index whose turn it is to pick in a draft, or null when it is not a draft or everyone has picked. */
export function draftTurn(r: Room): number | null {
  if (r.phase !== 'lobby' || r.opts.roleMode !== 'draft') return null;
  const i = r.seats.findIndex((s) => !s.role);
  return i < 0 ? null : i;
}

export const takenRoles = (r: Room): RoleId[] => r.seats.flatMap((s) => (s.role ? [s.role] : []));

export function pickRole(r: Room, id: string, role: unknown): void {
  requireLobby(r);
  const me = seatOf(r, id);
  const mode = r.opts.roleMode;
  if (mode === 'random') fail('Roles are dealt at random in this game.');
  if (role === null) {
    if (mode === 'draft') fail('A drafted role cannot be taken back.');
    me.role = null;
    return;
  }
  if (!isRole(role)) fail('Unknown role.');
  if (r.seats.some((s) => s.id !== id && s.role === role)) fail('That role is already taken.');
  if (mode === 'draft') {
    const turn = draftTurn(r);
    if (turn === null) fail('The draft is over.');
    if (r.seats[turn]!.id !== id) fail(`It is ${r.seats[turn]!.name}'s turn to pick.`);
  }
  me.role = role;
}

// ---------- start ----------

export function canStart(r: Room): string | null {
  if (r.phase !== 'lobby') return 'The game has already started.';
  if (r.seats.length < LIMITS.min) return `Pandemic needs ${LIMITS.min} to ${LIMITS.max} players.`;
  if (r.opts.roleMode !== 'random' && r.seats.some((s) => !s.role)) {
    return r.opts.roleMode === 'draft' ? 'Everyone must draft a role first.' : 'Everyone must choose a role first.';
  }
  return null;
}

/** `seed` comes from the server's crypto source, never from a client. */
export function start(r: Room, by: string, seed: number): void {
  requireLobby(r);
  requireHost(r, by);
  const blocked = canStart(r);
  if (blocked) fail(blocked);
  const random = r.opts.roleMode === 'random';
  const game = createGame({
    mode: 'base',
    seed: seed | 0,
    epidemics: EPIDEMICS[r.opts.difficulty],
    players: r.seats.map((s, i) => ({ id: `p${i}`, name: s.name, ...(random || !s.role ? {} : { role: s.role }) })),
  });
  r.seats.forEach((s, i) => {
    s.pid = `p${i}`;
    s.role = game.players[i]?.role ?? s.role;
  });
  r.game = game;
  r.phase = 'game';
  r.seq = 0;
  r.undo = [];
  r.undone = null;
  r.nudge = null;
  r.cheer = null;
  say(r, `The game begins on ${r.opts.difficulty} difficulty.`);
}

/** Back to the lobby after the game is over. Seats stay, roles clear. */
export function toLobby(r: Room, by: string): void {
  requireHost(r, by);
  if (r.phase !== 'game' || !r.game) fail('There is no game to leave.');
  if (r.game!.status === 'playing') fail('The game is still in progress.');
  r.phase = 'lobby';
  r.game = null;
  r.seq = 0;
  r.undo = [];
  r.undone = null;
  r.nudge = null;
  r.cheer = null;
  for (const s of r.seats) {
    s.pid = null;
    s.role = null;
  }
}

// ---------- game ----------

export function act(r: Room, id: string, action: unknown): GameEvent[] {
  const me = seatOf(r, id);
  if (r.phase !== 'game' || !r.game || !me.pid) return fail('The game has not started.');
  if (!action || typeof action !== 'object' || typeof (action as { t?: unknown }).t !== 'string') return fail('Malformed action.');
  const before = r.game;
  const res = reduce(before, me.pid, action as Action);
  if (!res.ok) return fail(res.error);
  r.game = res.state;
  r.seq++;
  r.undo = nextUndo(r, before, me.pid, action as Action);
  return [...res.events, ...autoConfirm(r)];
}

// ---------- undo and touch move ----------

/**
 * The undo stack after `actor` played `action` on `before`. An entry is pushed for a turn action the
 * turn player takes with no decision open. The stack survives only the turn player's own follow-ups
 * (their consent request being answered, their own hand-limit discard). Anything else empties it:
 * events, endActions, other players' moves, leaving the actions phase, the game ending, or any use of the rng.
 */
function nextUndo(r: Room, before: GameState, actor: PlayerId, action: Action): UndoEntry[] {
  const after = r.game!;
  if (r.opts.touchMove) return [];
  if (after.status !== 'playing' || after.turn.phase !== 'actions' || after.turn.player !== before.turn.player || after.rng !== before.rng) return [];
  const turnPlayer = before.turn.player;
  const p = before.pending;
  if (!p) {
    if (actor !== turnPlayer || before.turn.phase !== 'actions' || action.t === 'playEvent' || action.t === 'endActions') return [];
    const label = (ACTIONS as Record<string, { label(g: GameState, a: Action): string } | undefined>)[action.t]?.label(before, action) ?? action.t;
    return [...r.undo, { label, state: structuredClone({ ...before, log: [] }), logLength: before.log.length }].slice(-UNDO_KEEP);
  }
  if (action.t === 'respond' && p.t === 'consent' && p.requester === turnPlayer && p.responder === actor && p.action.t !== 'playEvent') {
    return action.accept ? r.undo : r.undo.slice(0, -1);
  }
  if (action.t === 'discard' && p.t === 'discardForLimit' && p.player === turnPlayer && actor === turnPlayer) return r.undo;
  return [];
}

/** With touch move on, the turn player's last action also ends their actions phase. */
function autoConfirm(r: Room): GameEvent[] {
  const g = r.game!;
  if (!r.opts.touchMove || g.status !== 'playing' || g.pending || g.turn.phase !== 'actions' || g.turn.actionsLeft > 0) return [];
  const res = reduce(g, g.turn.player, { t: 'endActions' });
  if (!res.ok) return [];
  r.game = res.state;
  r.seq++;
  return res.events;
}

/** Why `id` cannot undo right now, or null when they can. */
export function undoBlocker(r: Room, id: string): string | null {
  const me = r.seats.find((s) => s.id === id);
  const g = r.game;
  if (!me || r.phase !== 'game' || !g || !me.pid) return 'The game has not started.';
  if (r.opts.touchMove) return 'Touch move is on: actions stand once played.';
  if (g.status !== 'playing') return 'The game is over.';
  if (g.turn.player !== me.pid) return 'Only the player whose turn it is can undo.';
  if (g.pending) return 'Finish the open decision first.';
  if (g.turn.phase !== 'actions' || r.undo.length === 0) return 'Nothing to undo.';
  return null;
}

export function undo(r: Room, id: string): void {
  const why = undoBlocker(r, id);
  if (why) fail(why);
  const top = r.undo.pop()!;
  r.game = { ...top.state, log: r.game!.log.slice(0, top.logLength) };
  r.undone = { id: (r.undone?.id ?? 0) + 1, from: id, label: top.label };
  say(r, `${seatOf(r, id).name} undid ${top.label}.`);
}

/** Seat id of the player the game is waiting on, or null. */
export function waitingOn(r: Room): string | null {
  const g = r.game;
  if (r.phase !== 'game' || !g || g.status !== 'playing') return null;
  const p = g.pending;
  const pid: PlayerId =
    p?.t === 'consent' ? p.responder : p && 'player' in p && typeof p.player === 'string' ? p.player : g.turn.player;
  return r.seats.find((s) => s.pid === pid)?.id ?? null;
}

// ---------- table talk ----------

export function nudge(r: Room, id: string, now: number): void {
  seatOf(r, id);
  const to = waitingOn(r);
  if (!to) fail('Nobody to nudge right now.');
  if (to === id) fail('It is your move.');
  if (now - (r.lastNudgeAt[id] ?? -Infinity) < NUDGE_MIN_GAP_MS) fail('Easy there.');
  r.lastNudgeAt[id] = now;
  const prev = r.nudge;
  const repeat = !!prev && prev.from === id && prev.to === to && now - prev.at < NUDGE_STREAK_MS;
  r.nudge = { id: (prev?.id ?? 0) + 1, from: id, to: to!, at: now, count: repeat ? prev!.count + 1 : 1 };
}

export function cheer(r: Room, id: string, now: number): void {
  seatOf(r, id);
  if (r.phase !== 'game') fail('Nothing to cheer yet.');
  if (now - (r.lastCheerAt[id] ?? -Infinity) < CHEER_MIN_GAP_MS) fail('Easy there.');
  r.lastCheerAt[id] = now;
  const prev = r.cheer;
  r.cheer = { id: (prev?.id ?? 0) + 1, from: id, at: now, count: prev && now - prev.at < CHEER_STREAK_MS ? prev.count + 1 : 1 };
}

// ---------- presence ----------

/** Apply the set of seat ids that have a live socket. Starts the host-grace clock when the host drops. */
export function syncOnline(r: Room, online: Iterable<string>, now: number): void {
  const on = new Set(online);
  for (const s of r.seats) s.online = on.has(s.id);
  const hostOnline = on.has(r.host);
  if (hostOnline) r.hostGoneAt = null;
  else if (r.seats.some((s) => s.online)) r.hostGoneAt ??= now;
  else r.hostGoneAt = null;
}

/** Hand the host role to the first online seat once the previous host has been gone past the grace period. */
export function promoteHost(r: Room, now: number): boolean {
  if (r.hostGoneAt === null || now - r.hostGoneAt < HOST_GRACE_MS) return false;
  const next = r.seats.find((s) => s.online && s.id !== r.host);
  if (!next) return false;
  r.host = next.id;
  r.hostGoneAt = null;
  say(r, `${next.name} is now the host.`);
  return true;
}

// ---------- view ----------

export interface RoomView {
  code: string;
  phase: Room['phase'];
  you: number;
  host: number;
  players: Array<{ name: string; online: boolean; seat: number; role: RoleId | null }>;
  opts: Room['opts'];
  draft: { turn: number | null; taken: RoleId[] };
  limits: typeof LIMITS;
  canStart: string | null;
  waiting: number | null;
  game: GameView | null;
  log: TableMsg[];
  nudge: { id: number; from: number; to: number; count: number } | null;
  cheer: { id: number; from: number; count: number } | null;
  seq: number;
  /** the viewer may send `undo` now */
  canUndo: boolean;
  /** label of the action an undo would take back; null when the viewer cannot undo */
  undoLabel: string | null;
  /** the last undo, for a one-shot toast: diff by id like nudge */
  undone: { id: number; from: number; label: string } | null;
}

export function view(r: Room, viewerId: string | null): RoomView {
  const idx = (id: string): number => seatIndex(r, id);
  const seat = viewerId ? r.seats.find((s) => s.id === viewerId) : undefined;
  let game: GameView | null = null;
  if (r.game) {
    game = viewFor(r.game, seat?.pid ?? null);
    if (game.log.length > GAME_LOG_VIEW) game.log = game.log.slice(-GAME_LOG_VIEW);
  }
  const waiting = waitingOn(r);
  const canUndo = !!viewerId && undoBlocker(r, viewerId) === null;
  return {
    code: r.code,
    phase: r.phase,
    you: viewerId ? idx(viewerId) : -1,
    host: idx(r.host),
    players: r.seats.map((s, i) => ({ name: s.name, online: s.online, seat: i, role: r.game?.players.find((p) => p.id === s.pid)?.role ?? s.role })),
    opts: { ...r.opts },
    draft: { turn: draftTurn(r), taken: takenRoles(r) },
    limits: LIMITS,
    canStart: canStart(r),
    waiting: waiting ? idx(waiting) : null,
    game,
    log: r.msgs,
    nudge: r.nudge ? { id: r.nudge.id, from: idx(r.nudge.from), to: idx(r.nudge.to), count: r.nudge.count } : null,
    cheer: r.cheer ? { id: r.cheer.id, from: idx(r.cheer.from), count: r.cheer.count } : null,
    seq: r.seq,
    canUndo,
    undoLabel: canUndo ? r.undo.at(-1)!.label : null,
    undone: r.undone ? { id: r.undone.id, from: idx(r.undone.from), label: r.undone.label } : null,
  };
}

// ---------- party result ----------

/** The hub's co-op report (shared/party/README.md). Players are seat ids, which the party roster sets. */
export interface CoopResult {
  kind: 'coop';
  mode: null;
  players: string[];
  success: boolean;
  /** cures discovered */
  reached: number;
  unit: 'cures';
  goal: 4;
  of: 4;
}

/** Null until the game is won or lost. Difficulty is left out of `mode`, so every game shares one board. */
export function result(r: Room): CoopResult | null {
  const g = r.game;
  if (r.phase !== 'game' || !g || g.status === 'playing') return null;
  const reached = Object.values(g.cures).filter((c) => c !== 'uncured').length;
  return { kind: 'coop', mode: null, players: r.seats.map((s) => s.id), success: g.status === 'won', reached, unit: 'cures', goal: 4, of: 4 };
}

/** Actions a seat could take right now, for tests and bots. */
export function options(r: Room, id: string) {
  const me = seatOf(r, id);
  return r.game && me.pid ? legalActions(r.game, me.pid) : [];
}
