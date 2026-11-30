import { chooseMove, rankMoves } from '../game/bot.ts';
import type { BotCommand, BotLevel } from '../game/bot.ts';
import { RuleError, waitingOn } from '../game/engine.ts';
import type { Game, Rng } from '../game/engine.ts';
import { bagEntries, matchView } from '../game/view.ts';
import { gameCommand } from './game-commands.ts';
import type { RoomSettings } from './game-commands.ts';

interface Seat { id: string; bot?: boolean; level?: BotLevel }
interface BotRoom { players: Seat[]; game: Game | null; settings: RoomSettings }

/** Bots the table is waiting on right now. */
export function botsToMove(room: BotRoom): Seat[] {
  const game = room.game;
  if (!game || game.phase === 'finished') return [];
  const waiting = new Set(waitingOn(game));
  return room.players.filter(seat => seat.bot && waiting.has(seat.id));
}

/**
 * One move for a bot, already checked against a copy of the table through the same command path humans use.
 * The bot sees its own view of the game and its own bag, nothing else.
 */
export function botMove(room: BotRoom, botId: string, rng: Rng = Math.random): BotCommand | null {
  const game = room.game;
  const seat = room.players.find(entry => entry.id === botId);
  const own = game?.players.find(entry => entry.id === botId);
  if (!game || !seat?.bot || !own) return null;
  const ranked = rankMoves(matchView(game, botId), botId, bagEntries(own.bag)).map(command => ({ ...command, version: game.version }));
  const first = chooseMove(ranked, seat.level ?? 'normal', rng);
  for (const command of first ? [first, ...ranked.filter(entry => entry !== first)] : []) {
    try {
      gameCommand({ ...room, game: structuredClone(game) }, botId, command, rng);
      return command;
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
    }
  }
  return null;
}
