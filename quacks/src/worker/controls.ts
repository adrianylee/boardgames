import { autoResolve, player, RuleError, waitingOn } from '../game/engine.ts';
import type { Game, Rng } from '../game/engine.ts';

export type VoteKind = 'skip' | 'end';
interface Vote { id: number; kind: VoteKind; initiator: string; target?: string; ballots: Record<string, boolean>; at: number }

export interface TableControls {
  revision: number;
  vote?: Vote;
  nudges?: { id: number; senderId: string; target: string; at: number }[];
  replayReady?: string[];
  cheers?: { id: number; senderId: string; at: number }[];
  result?: { revision: number; text: string; at: number };
}

interface Room { game: Game | null; controls?: TableControls; players: { id: string; name: string; bot?: 'normal' | 'hard' }[]; nextGameVersion?: number }

export function resolveVote(room: Room, connected: ReadonlySet<string>, random: Rng = Math.random) {
  const { game, controls } = room;
  const vote = controls?.vote;
  if (!game || !controls || !vote) return false;
  const electorate = game.players.filter(entry => connected.has(entry.id) && entry.id !== vote.target);
  const threshold = Math.floor(electorate.length / 2) + 1;
  const yes = electorate.filter(entry => vote.ballots[entry.id] === true).length;
  const no = electorate.filter(entry => vote.ballots[entry.id] === false).length;
  const passed = yes >= threshold;
  if (!passed && electorate.length > 0 && no < threshold && yes + no !== electorate.length) return false;
  delete controls.vote;
  const name = room.players.find(entry => entry.id === vote.target)?.name ?? 'the player';
  const text = passed ? (vote.kind === 'end' ? 'The table voted to end the game now.' : `The table moved ${name} along.`) : 'The vote did not pass.';
  controls.result = { revision: ++controls.revision, text, at: Date.now() };
  if (passed) {
    if (vote.kind === 'end') endGameNow(game);
    else if (vote.target) autoResolve(game, player(game, vote.target), random);
  }
  return true;
}

function endGameNow(game: Game) {
  game.phase = 'finished';
  game.stage = null;
  game.finishedAt = Date.now();
  game.endedEarly = true;
  const best = Math.max(...game.players.map(entry => entry.vp));
  game.winners = game.players.filter(entry => entry.vp === best).map(entry => entry.id);
  game.events.push({ id: ++game.nextId, at: Date.now(), text: 'The table ended the game early.', round: game.round, kind: 'finish' });
}

export function resolveRematch(room: Room, connected: ReadonlySet<string>) {
  if (room.game?.phase !== 'finished') return false;
  const seats = room.players.filter(seat => seat.bot || connected.has(seat.id));
  const people = seats.filter(seat => !seat.bot);
  const ready = room.controls?.replayReady;
  if (!people.length || !ready || people.some(seat => !ready.includes(seat.id))) return false;
  const host = seats.indexOf(people[0]);
  if (host > 0) seats.unshift(...seats.splice(host, 1));
  room.nextGameVersion = room.game.version + 1;
  room.players = seats;
  room.game = null;
  delete room.controls;
  return true;
}

export function controlsCommand(room: Room, playerId: string, data: Record<string, unknown>, connected: ReadonlySet<string>, random: Rng = Math.random) {
  const game = room.game;
  if (!game) throw new RuleError('Table controls are available during a game.');
  const controls = room.controls ??= { revision: 0 };
  const at = Date.now();
  if (data.type === 'rematch') {
    if (game.phase !== 'finished') throw new RuleError('The game must be finished.');
    const ready = controls.replayReady ??= [];
    if (!ready.includes(playerId)) ready.push(playerId);
    controls.revision++;
    resolveRematch(room, connected);
    return;
  }
  if (data.type === 'cheer') {
    controls.cheers = [...(controls.cheers ?? []).filter(entry => at - entry.at < 4000), { id: controls.revision + 1, senderId: playerId, at }];
    controls.revision++;
    return;
  }
  if (game.phase === 'finished') throw new RuleError('The game is over.');
  if (data.type === 'nudge') {
    const target = typeof data.target === 'string' ? data.target : '';
    if (target === playerId) throw new RuleError('You cannot nudge yourself.');
    if (!waitingOn(game).includes(target)) throw new RuleError('That brewer is not holding up the table.');
    const recent = (controls.nudges ?? []).filter(entry => at - entry.at < 5000);
    if (recent.some(entry => entry.senderId === playerId && entry.target === target && at - entry.at < 250)) throw new RuleError('Give them a moment.');
    controls.nudges = [...recent, { id: controls.revision + 1, senderId: playerId, target, at }];
  } else if (data.type === 'vote-start') {
    if (data.kind !== 'skip' && data.kind !== 'end') throw new RuleError('Choose a vote.');
    if (controls.vote) throw new RuleError('A vote is already open.');
    const target = data.kind === 'skip' && typeof data.target === 'string' ? data.target : undefined;
    if (data.kind === 'skip' && (!target || !waitingOn(game).includes(target) || target === playerId)) throw new RuleError('Choose a brewer the table is waiting on.');
    controls.vote = { id: controls.revision + 1, kind: data.kind, initiator: playerId, target, ballots: { [playerId]: true }, at };
  } else if (data.type === 'vote-cast') {
    if (!controls.vote || typeof data.yes !== 'boolean' || data.voteId !== controls.vote.id) throw new RuleError('This vote has changed. Try again.');
    if (controls.vote.target === playerId) throw new RuleError('You cannot vote on moving yourself along.');
    controls.vote.ballots[playerId] = data.yes;
  } else throw new RuleError('Unknown table control.');
  controls.revision++;
  resolveVote(room, connected, random);
}
