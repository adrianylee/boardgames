import {
  brewWitch, buy, defaultSettings, drawToken, placeHeld, placeLaidOut, player, resolveDecision, RuleError, setDropletTarget,
  startGame, stopBrewing, useFlask,
} from '../game/engine.ts';
import type { Game, Rng, Settings } from '../game/engine.ts';
import { LOCO_BOOKS } from '../game/data.ts';
import type { LocoBook } from '../game/data.ts';

type Message = Record<string, unknown>;
interface Seat { id: string }
export interface RoomSettings {
  bookSet: number | 'random' | 'custom';
  books: Settings['books'];
  locoChoice: LocoBook | 'random' | 'none';
  cauldronSide: Settings['cauldronSide'];
  witches: boolean;
  overflow: boolean;
  alchemists: boolean;
  expansionFortunes: boolean;
  stats: boolean;
}
interface RoomGame { players: Seat[]; game: Game | null; nextGameVersion?: number; settings: RoomSettings }

export function defaultRoomSettings(): RoomSettings {
  const base = defaultSettings();
  return { bookSet: 1, books: base.books, locoChoice: 'none', cauldronSide: 'standard', witches: false, overflow: false, alchemists: false, expansionFortunes: true, stats: true };
}

const int = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

export function readSettings(input: unknown): RoomSettings {
  if (!input || typeof input !== 'object') throw new RuleError('Invalid settings.');
  const data = input as Record<string, unknown>;
  const fallback = defaultRoomSettings();
  const bookSet = data.bookSet === 'random' || data.bookSet === 'custom' ? data.bookSet : int(data.bookSet, 1, 6) ? data.bookSet as number : 1;
  const books = { ...fallback.books };
  const raw = (data.books ?? {}) as Record<string, unknown>;
  for (const color of ['blue', 'red', 'yellow', 'green', 'purple'] as const) if (int(raw[color], 1, 6)) books[color] = raw[color] as number;
  if (raw.black === 0 || raw.black === 5 || raw.black === 6) books.black = raw.black;
  const locoChoice = data.locoChoice === 'random' || data.locoChoice === 'none' || LOCO_BOOKS.includes(data.locoChoice as LocoBook)
    ? data.locoChoice as RoomSettings['locoChoice'] : 'none';
  return {
    bookSet, books, locoChoice,
    cauldronSide: data.cauldronSide === 'tubes' ? 'tubes' : 'standard',
    witches: data.witches === true, overflow: data.overflow === true, alchemists: data.alchemists === true,
    expansionFortunes: data.expansionFortunes !== false, stats: data.stats !== false,
  };
}

export function resolveSettings(room: RoomSettings, random: Rng): Settings {
  let books = { ...room.books };
  const set = room.bookSet === 'random' ? 1 + Math.floor(random() * 6) : room.bookSet;
  if (set !== 'custom') books = { blue: set, red: set, yellow: set, green: set, purple: set, black: set >= 5 ? set as 5 | 6 : 0, loco: null };
  books.loco = room.locoChoice === 'none' ? null : room.locoChoice === 'random' ? LOCO_BOOKS[Math.floor(random() * 6)] : room.locoChoice;
  return {
    books, cauldronSide: room.cauldronSide, witches: room.witches, overflow: room.overflow, alchemists: room.alchemists,
    expansionFortunes: room.expansionFortunes, stats: room.stats,
  };
}

export function gameCommand(room: RoomGame, playerId: string, data: Message, random: Rng = Math.random, connected?: ReadonlySet<string>) {
  const seat = room.players.find(entry => entry.id === playerId);
  if (!seat) throw new RuleError('This seat is no longer in the room.');
  if (data.type === 'settings') {
    if (room.players[0] !== seat) throw new RuleError('Only the host can change room settings.');
    if (room.game) throw new RuleError('Settings are locked once the game starts.');
    room.settings = readSettings(data.settings);
    return true;
  }
  if (data.type === 'start') {
    if (room.players[0] !== seat) throw new RuleError('Only the host can start a game.');
    if (room.game) throw new RuleError('A game is already at this table.');
    const players = connected ? room.players.filter(entry => connected.has(entry.id)) : room.players;
    if (players.length < 2) throw new RuleError('Invite at least one other connected brewer.');
    const version = room.nextGameVersion ?? 0;
    room.game = startGame(players, resolveSettings(room.settings, random), random);
    room.players = players;
    room.game.version = version;
    return true;
  }
  const game = room.game;
  if (!game) throw new RuleError('The game has not started.');
  if (data.version !== game.version) throw new RuleError('The table changed. Try again.');
  if (game.phase === 'finished') throw new RuleError('The game is over.');
  const p = player(game, playerId);
  switch (data.type) {
    case 'draw': drawToken(game, p, random); break;
    case 'stop': stopBrewing(game, p, random); break;
    case 'flask': useFlask(game, p); break;
    case 'place-held':
      if (typeof data.tokenId !== 'number') throw new RuleError('Choose a token.');
      placeHeld(game, p, data.tokenId, random);
      break;
    case 'place-laid':
      if (typeof data.tokenId !== 'number') throw new RuleError('Choose a token.');
      placeLaidOut(game, p, data.tokenId, random);
      break;
    case 'witch':
      if (typeof data.witch !== 'string') throw new RuleError('Choose a witch.');
      brewWitch(game, p, data.witch, random);
      break;
    case 'decide':
      if (typeof data.decisionId !== 'number' || typeof data.choice !== 'string' || data.choice.length > 64) throw new RuleError('Invalid choice.');
      resolveDecision(game, p, data.decisionId, data.choice, random, data.payload);
      break;
    case 'buy': buy(game, p, data.payload, random); break;
    case 'droplet-target': setDropletTarget(game, p, data.target); break;
    default: throw new RuleError('Unknown room command.');
  }
  return true;
}
