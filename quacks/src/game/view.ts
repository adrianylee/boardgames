import {
  bookText, canDraw, explosionLimit, eff, lastPlaced, lastPos, priceOf, shopAvailable, shopTurn, startPos, waitingOn,
  whiteTotal, witchAvailable,
} from './engine.ts';
import type { Decision, Game, GameEvent, Placed, Settings, Stage, Token } from './engine.ts';
import { pullStats } from './stats.ts';
import type { BagEntry, PullStats } from './stats.ts';
import { shopKinds } from './data.ts';
import type { Color, DieFace, WitchTier } from './data.ts';

export interface PublicPlayer {
  id: string;
  cauldron: Placed[];
  overflow: Token[];
  droplet: number;
  tube: number;
  ratBonus: number;
  start: number;
  vp: number;
  rubies: number;
  flask: boolean;
  status: 'waiting' | 'brewing' | 'done';
  stopped: boolean;
  exploded: boolean;
  protectedExplosion: boolean;
  bagCount: number;
  held: Token[];
  laidOut: Token[];
  asideCount: number;
  savedCount: number;
  carryCount: number;
  witchUsed: Partial<Record<WitchTier, string>>;
  essence: number;
  patient: string | null;
  finalSpace: number;
  lastFinal: number;
  scoreChoice: 'both' | 'vp' | 'shop' | null;
  money: number;
  whiteTotal: number;
  limit: number;
  deciding: Decision['kind'] | null;
  stats: { draws: number; explosions: number; bonusRolls: number };
}

export interface PrivateState {
  /** Empty while brewing: the bag is secret until the shop opens. */
  bag: BagEntry[];
  /** Every token the player owns (bag, cauldron and set aside). Empty while brewing. */
  owned: BagEntry[];
  queue: Decision[];
  stats: PullStats | null;
  canDraw: boolean;
  canFlask: boolean;
  canStop: boolean;
  dropletTarget: 'cauldron' | 'tube';
  cheapRubies: boolean;
  witches: { id: string; available: boolean }[];
  shop: { color: Color; value: number; cost: number; stock: number; available: boolean }[];
}

export interface GameView {
  version: number;
  phase: Game['phase'];
  stage: Stage | null;
  round: number;
  startPlayerId: string;
  fortune: string | null;
  deckCount: number;
  witches: string[];
  patients: string[];
  settings: Settings;
  supply: Record<string, number>;
  players: PublicPlayer[];
  me: PrivateState | null;
  shopTurn: string | null;
  waitingOn: string[];
  events: GameEvent[];
  rolls: { id: number; playerId: string; face: DieFace; at: number }[];
  winners: string[];
  books: [Color, string][];
  serverNow: number;
}

export function bagEntries(tokens: Token[]): BagEntry[] {
  const map = new Map<string, BagEntry>();
  for (const t of tokens) {
    const k = `${t.color}:${t.value}`;
    const entry = map.get(k) ?? { color: t.color, value: t.value, count: 0 };
    entry.count++;
    map.set(k, entry);
  }
  const order: Color[] = ['white', 'orange', 'green', 'blue', 'red', 'yellow', 'purple', 'black', 'loco'];
  return [...map.values()].sort((a, b) => order.indexOf(a.color) - order.indexOf(b.color) || a.value - b.value);
}

export function matchView(game: Game, viewerId: string): GameView {
  const viewer = game.players.find(p => p.id === viewerId);
  const players: PublicPlayer[] = game.players.map(p => ({
    id: p.id, cauldron: p.cauldron, overflow: p.overflow, droplet: p.droplet, tube: p.tube, ratBonus: p.ratBonus,
    start: startPos(p), vp: p.vp, rubies: p.rubies, flask: p.flask, status: p.status, stopped: p.stopped, exploded: p.exploded,
    protectedExplosion: p.protectedExplosion, bagCount: p.bag.length, held: p.held, laidOut: p.laidOut,
    asideCount: p.redAside.length, savedCount: p.redSaved.length + p.redNext.length, carryCount: p.carry.length,
    witchUsed: p.witchUsed, essence: p.essence, patient: p.patient, finalSpace: p.finalSpace, lastFinal: p.lastFinal,
    scoreChoice: p.scoreChoice, money: p.money, whiteTotal: whiteTotal(p), limit: explosionLimit(game, p),
    deciding: p.queue[0]?.kind ?? null, stats: p.stats,
  }));
  let me: PrivateState | null = null;
  if (viewer) {
    const bag = bagEntries(viewer.bag);
    const last = lastPlaced(viewer);
    const free = game.fortune === 'second-wind' && viewer.whitesDrawn === 1 && !viewer.witchRound.includes('second-wind');
    me = {
      bag: game.phase === 'brew' ? [] : bag,
      owned: game.phase === 'brew' ? [] : bagEntries([
        ...viewer.bag, ...viewer.cauldron.map(entry => entry.token), ...viewer.overflow, ...viewer.held, ...viewer.laidOut,
        ...viewer.redAside, ...viewer.redSaved, ...viewer.redNext, ...viewer.carry,
      ]),
      queue: viewer.queue,
      stats: game.settings.stats && game.phase === 'brew'
        ? pullStats(bag, whiteTotal(viewer), explosionLimit(game, viewer), lastPos(viewer)) : null,
      canDraw: canDraw(game, viewer),
      canFlask: game.phase === 'brew' && !!last && viewer.flaskReady === last.token.id && eff(last).color === 'white' && (viewer.flask || free),
      canStop: game.phase === 'brew' && viewer.status === 'brewing' && !viewer.stopped && !viewer.exploded && !viewer.queue.length &&
        (viewer.cauldron.length > 0 || viewer.held.length > 0),
      dropletTarget: viewer.dropletTarget,
      cheapRubies: viewer.witchRound.includes('g-cheap'),
      witches: game.witches.map(id => ({ id, available: witchAvailable(game, viewer, id) })),
      shop: shopKinds(game.settings.books).map(kind => ({
        ...kind,
        cost: priceOf(game, kind.color, kind.value) ?? kind.cost,
        stock: game.supply[`${kind.color}:${kind.value}`] ?? 0,
        available: shopAvailable(game, kind.color),
      })),
    };
  }
  return {
    version: game.version, phase: game.phase, stage: game.stage, round: game.round,
    startPlayerId: game.players[game.startSeat].id, fortune: game.fortune, deckCount: game.deck.length,
    witches: game.witches, patients: game.patients, settings: game.settings, supply: game.supply, players, me,
    shopTurn: shopTurn(game), waitingOn: waitingOn(game), events: game.events.slice(-150), rolls: game.rolls,
    winners: game.winners, books: bookText(game), serverNow: Date.now(),
  };
}
