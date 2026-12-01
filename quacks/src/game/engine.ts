import {
  BOOK_TEXT, COLOR_NAMES, DIE, DIE_LABEL, END_SPACE, FORTUNES, GOLD_COLORS_VP, LAST_SPACE, PATIENTS, ROUNDS, STARTING_BAG,
  TITAN_BONUS, TRACK, TUBES, WITCHES, costOf, ratTailsBetween, shopKinds, supplyFor,
} from './data.ts';
import type { Books, Color, DieFace, WitchTier } from './data.ts';

export class RuleError extends Error {}
export type Rng = () => number;

export interface Token { id: number; color: Color; value: number }
export interface Placed { token: Token; pos: number; as?: { color: Color; value: number } }

export interface Settings {
  books: Books;
  cauldronSide: 'standard' | 'tubes';
  witches: boolean;
  overflow: boolean;
  alchemists: boolean;
  expansionFortunes: boolean;
  stats: boolean;
}

export type Decision =
  | { id: number; kind: 'skull1'; tokens: Token[] }
  | { id: number; kind: 'mandrake1' }
  | { id: number; kind: 'yellow6'; token: Token }
  | { id: number; kind: 'devil'; token: Token }
  | { id: number; kind: 'goiter'; token: Token }
  | { id: number; kind: 'newt'; color: Color; value: number }
  | { id: number; kind: 'locoE' }
  | { id: number; kind: 'six'; tokens: Token[] }
  | { id: number; kind: 'red2'; token: Token }
  | { id: number; kind: 'exploded' }
  | { id: number; kind: 'patient'; options: string[] }
  | { id: number; kind: 'fortune'; card: string }
  | { id: number; kind: 'essence'; max: number }
  | { id: number; kind: 'gas'; budget: number }
  | { id: number; kind: 'blast' }
  | { id: number; kind: 'green2'; value: number }
  | { id: number; kind: 'green4'; count: number }
  | { id: number; kind: 'green5'; maxValue: number }
  | { id: number; kind: 'purple2'; count: number }
  | { id: number; kind: 'purple4'; count: number }
  | { id: number; kind: 'bonus-shop'; budget: number }
  | { id: number; kind: 'score' }
  | { id: number; kind: 'shop' }
  | { id: number; kind: 'rubies' };
export type DecisionKind = Decision['kind'];
type DecisionInput = Decision extends infer D ? D extends Decision ? Omit<D, 'id'> : never : never;

export interface PlayerState {
  id: string;
  bag: Token[];
  cauldron: Placed[];
  overflow: Token[];
  droplet: number;
  tube: number;
  dropletTarget: 'cauldron' | 'tube';
  ratBonus: number;
  ratExtra: number;
  vp: number;
  rubies: number;
  flask: boolean;
  status: 'waiting' | 'brewing' | 'done';
  stopped: boolean;
  exploded: boolean;
  protectedExplosion: boolean;
  atEnd: boolean;
  blueWindow: number;
  mandrakeDouble: boolean;
  highestRed: number;
  yellowsPlaced: number;
  whitesDrawn: number;
  flaskReady: number | null;
  held: Token[];
  redAside: Token[];
  redSaved: Token[];
  redNext: Token[];
  finishing: boolean;
  carry: Token[];
  laidOut: Token[];
  midasNext: number;
  queue: Decision[];
  witchUsed: Partial<Record<WitchTier, string>>;
  witchRound: string[];
  essence: number;
  patient: string | null;
  finalSpace: number;
  scoreChoice: 'both' | 'vp' | 'shop' | null;
  money: number;
  blastUsed: boolean;
  gotSpaceRuby: boolean;
  lastFinal: number;
  stats: { draws: number; explosions: number; bonusRolls: number };
}

export type EffectKind = 'spider' | 'ghost' | 'moth';
export interface EffectToken { color: Color; value: number }
/** What a spider, ghost or moth effect gave. `null` on an effect that still waits for the brewer's choice. */
export interface EffectReward { rubies: number; vp: number; droplet: number; tokens: EffectToken[]; note?: string }
/** One step of an end-of-round effect, shown to the whole table as an animation. */
export interface EffectFx {
  effect: EffectKind;
  /** The tokens that triggered it. */
  tokens: EffectToken[];
  because: string;
  reward: EffectReward | null;
  /** Moths compared with other brewers' moths (neighbours). */
  versus?: { playerId: string; count: number; side?: 'left' | 'right' | 'opponent' }[];
}
export interface GameEvent { id: number; at: number; text: string; playerId?: string; kind?: string; face?: DieFace; round: number; fx?: EffectFx }

export type Phase = 'patients' | 'fortune' | 'brew' | 'evaluate' | 'shop' | 'rubies' | 'finished';
export type Stage = 'distill' | 'die' | 'green' | 'purple' | 'score';

export interface Game {
  version: number;
  settings: Settings;
  round: number;
  startSeat: number;
  phase: Phase;
  stage: Stage | null;
  players: PlayerState[];
  supply: Record<string, number>;
  deck: string[];
  fortune: string | null;
  witches: string[];
  patients: string[];
  shopOrder: string[];
  events: GameEvent[];
  nextId: number;
  rolls: { id: number; playerId: string; face: DieFace; at: number }[];
  winners: string[];
  finishedAt?: number;
  /** Set when the table votes to stop before round 9 is scored. */
  endedEarly?: true;
}

// ---------------------------------------------------------------- helpers

const key = (color: Color, value: number) => `${color}:${value}`;
export const eff = (placed: Placed) => placed.as ?? { color: placed.token.color, value: placed.token.value };
const printed = (placed: Placed) => placed.as ? placed.as.value : placed.token.color === 'loco' ? 1 : placed.token.value;
const pick = <T>(list: T[], rng: Rng) => list[Math.floor(rng() * list.length)];

function shuffle<T>(list: T[], rng: Rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function player(game: Game, id: string) {
  const found = game.players.find(entry => entry.id === id);
  if (!found) throw new RuleError('You are not seated in this game.');
  return found;
}

function seatOf(game: Game, p: PlayerState) { return game.players.indexOf(p); }
export function leftOf(game: Game, p: PlayerState) {
  return game.players[(seatOf(game, p) + 1) % game.players.length];
}
export function rightOf(game: Game, p: PlayerState) {
  return game.players[(seatOf(game, p) - 1 + game.players.length) % game.players.length];
}

function log(game: Game, text: string, p?: PlayerState, extra: Partial<GameEvent> = {}) {
  game.events.push({ id: ++game.nextId, at: Date.now(), text, playerId: p?.id, round: game.round, ...extra });
  if (game.events.length > 400) game.events.splice(0, game.events.length - 400);
}

const reward = (given: Partial<EffectReward> = {}): EffectReward => ({ rubies: 0, vp: 0, droplet: 0, tokens: [], ...given });
const chipOf = (placed: Placed): EffectToken => ({ color: eff(placed).color, value: eff(placed).value });

function rewardText(r: EffectReward | null) {
  if (!r) return 'choosing…';
  const parts = [
    r.rubies && `${r.rubies > 0 ? '+' : '-'}${Math.abs(r.rubies)} ${Math.abs(r.rubies) === 1 ? 'ruby' : 'rubies'}`,
    r.vp && `+${r.vp} VP`, r.droplet && `droplet +${r.droplet}`, ...r.tokens.map(t => `+${tokenName(t.color, t.value)}`), r.note,
  ].filter(Boolean);
  return parts.join(', ') || 'no bonus';
}

/** Logs one spider, ghost or moth step as a structured event so every client can animate it. */
function effectEvent(game: Game, p: PlayerState, fx: EffectFx) {
  log(game, `${fx.because}: ${rewardText(fx.reward)}`, p, { kind: 'effect', fx });
}

function token(game: Game, color: Color, value: number): Token {
  return { id: ++game.nextId, color, value };
}

function decide(game: Game, p: PlayerState, decision: DecisionInput, front = false) {
  const full = { ...decision, id: ++game.nextId } as Decision;
  if (front) p.queue.unshift(full); else p.queue.push(full);
}

export function gain(game: Game, p: PlayerState, color: Color, value: number, into: 'bag' = 'bag') {
  const k = key(color, value);
  if (k in game.supply) {
    if (game.supply[k] <= 0) {
      log(game, `could not take a ${tokenName(color, value)} — the supply is empty`, p);
      return false;
    }
    game.supply[k]--;
  }
  if (into === 'bag') p.bag.push(token(game, color, value));
  return true;
}

function returnToSupply(game: Game, t: Token) {
  const k = key(t.color, t.value);
  if (k in game.supply) game.supply[k]++;
}

export function tokenName(color: Color, value: number) {
  return color === 'loco' ? 'locoweed' : `${COLOR_NAMES[color].toLowerCase()} ${value}`;
}

export const witchInGame = (game: Game, id: string) => game.settings.witches && game.witches.includes(id);
const witchTier = (id: string) => WITCHES.find(witch => witch.id === id)!.tier;
export function witchAvailable(game: Game, p: PlayerState, id: string) {
  return witchInGame(game, id) && !p.witchUsed[witchTier(id)];
}
function useWitch(game: Game, p: PlayerState, id: string) {
  if (!witchAvailable(game, p, id)) throw new RuleError('That witch is not available to you.');
  p.witchUsed[witchTier(id)] = id;
  p.witchRound.push(id);
  log(game, `called on ${WITCHES.find(witch => witch.id === id)!.name}`, p, { kind: 'witch' });
}

const fortuneActive = (game: Game, id: string) => game.fortune === id;
export const lastPlaced = (p: PlayerState) => p.cauldron.at(-1);
export function lastPos(p: PlayerState) {
  return p.cauldron.length ? Math.max(...p.cauldron.map(entry => entry.pos)) : startPos(p);
}
export const startPos = (p: PlayerState) => Math.min(p.droplet + p.ratBonus, LAST_SPACE - 1);
export const whiteTotal = (p: PlayerState) =>
  p.cauldron.filter(entry => eff(entry).color === 'white').reduce((sum, entry) => sum + entry.token.value, 0) +
  p.overflow.filter(entry => entry.color === 'white').reduce((sum, entry) => sum + entry.value, 0);
const countColor = (p: PlayerState, color: Color) => p.cauldron.filter(entry => eff(entry).color === color).length;

export function explosionLimit(game: Game, p: PlayerState) {
  let limit = 7;
  if (game.settings.books.yellow === 3) {
    const yellows = countColor(p, 'yellow');
    if (yellows >= 3) limit += 2; else if (yellows >= 1) limit += 1;
  }
  if (fortuneActive(game, 'steady')) limit += 1;
  return limit;
}

export function distinctColors(p: PlayerState) {
  return new Set(p.cauldron.map(entry => eff(entry).color).filter(color => color !== 'white')).size;
}

export function moveDroplet(game: Game, p: PlayerState, steps: number) {
  for (let step = 0; step < steps; step++) {
    if (game.settings.cauldronSide === 'tubes' && p.dropletTarget === 'tube' && p.tube < TUBES.length - 1) {
      p.tube++;
      const bonus = TUBES[p.tube];
      if (bonus.kind === 'ruby') p.rubies++;
      else if (bonus.kind === 'vp') p.vp += bonus.n;
      else if (bonus.kind === 'token') gain(game, p, bonus.color, bonus.value);
      log(game, `moved the test-tube droplet to tube ${p.tube}`, p, { kind: 'droplet' });
    } else if (p.droplet < LAST_SPACE - 1) {
      p.droplet++;
      log(game, `moved their droplet to space ${p.droplet}`, p, { kind: 'droplet' });
    }
  }
}

function rollDie(game: Game, p: PlayerState, rng: Rng) {
  const face = pick(DIE, rng);
  p.stats.bonusRolls++;
  game.rolls.push({ id: ++game.nextId, playerId: p.id, face, at: Date.now() });
  if (game.rolls.length > 20) game.rolls.shift();
  log(game, `rolled the bonus die: ${DIE_LABEL[face]}`, p, { kind: 'die', face });
  if (face === 'vp1') p.vp += 1;
  else if (face === 'vp2') p.vp += 2;
  else if (face === 'ruby') p.rubies++;
  else if (face === 'droplet') moveDroplet(game, p, 1);
  else gain(game, p, 'orange', 1);
}

// ---------------------------------------------------------------- setup

export interface PlayerSeat { id: string }

export function defaultSettings(): Settings {
  return {
    books: { blue: 1, red: 1, yellow: 1, green: 1, purple: 1, black: 0, loco: null },
    cauldronSide: 'standard', witches: false, overflow: false, alchemists: false, expansionFortunes: true, stats: false,
  };
}

export function startGame(seats: PlayerSeat[], settings: Settings, rng: Rng): Game {
  if (seats.length < 2 || seats.length > 8) throw new RuleError('Quacks needs 2 to 8 players.');
  const game: Game = {
    version: 0, settings: structuredClone(settings), round: 1, startSeat: 0, phase: 'fortune', stage: null, players: [],
    supply: supplyFor(seats.length), deck: [], fortune: null, witches: [], patients: [], shopOrder: [], events: [],
    nextId: 0, rolls: [], winners: [],
  };
  if (!settings.books.loco) {
    delete game.supply['loco:1'];
  }
  game.startSeat = Math.floor(rng() * seats.length);
  for (const seat of seats) {
    const p: PlayerState = {
      id: seat.id, bag: [], cauldron: [], overflow: [], droplet: 0, tube: 0, dropletTarget: 'cauldron', ratBonus: 0,
      ratExtra: 0, vp: 0, rubies: 1, flask: true, status: 'waiting', stopped: false, exploded: false,
      protectedExplosion: false, atEnd: false, blueWindow: 0, mandrakeDouble: false, highestRed: 0, yellowsPlaced: 0,
      whitesDrawn: 0, flaskReady: null, held: [], redAside: [], redSaved: [], redNext: [], finishing: false, carry: [], laidOut: [], midasNext: 0,
      queue: [], witchUsed: {}, witchRound: [], essence: 0, patient: null, finalSpace: 0, scoreChoice: null, money: 0,
      blastUsed: false, gotSpaceRuby: false, lastFinal: 0, stats: { draws: 0, explosions: 0, bonusRolls: 0 },
    };
    for (const [color, value] of STARTING_BAG) p.bag.push(token(game, color, value));
    game.players.push(p);
  }
  game.deck = shuffle(FORTUNES.filter(card => card.deck === 'base' ||
    (settings.expansionFortunes && card.deck === 'witches' && settings.witches) ||
    (settings.expansionFortunes && card.deck === 'alchemists' && settings.alchemists)).map(card => card.id), rng);
  if (settings.witches) {
    game.witches = (['bronze', 'silver', 'gold'] as const).map(tier => pick(WITCHES.filter(witch => witch.tier === tier), rng).id);
  }
  log(game, `The game begins. ${seats.length} brewers, start player chosen at random.`);
  if (settings.alchemists) {
    game.patients = shuffle(PATIENTS.map(patient => patient.id), rng).slice(0, 3);
    game.phase = 'patients';
    for (const p of game.players) decide(game, p, { kind: 'patient', options: game.patients });
    return game;
  }
  beginRound(game, rng);
  return game;
}

// ---------------------------------------------------------------- round flow

function beginRound(game: Game, rng: Rng) {
  game.phase = 'fortune';
  game.stage = null;
  if (game.round === 6) {
    for (const p of game.players) p.bag.push(token(game, 'white', 1));
    log(game, 'Round 6: everyone adds a white 1 boomberry to their bag.');
  }
  if (!game.deck.length) {
    game.deck = shuffle(FORTUNES.filter(card => card.deck === 'base').map(card => card.id), rng);
  }
  const card = game.deck.shift()!;
  game.fortune = card;
  const fortune = FORTUNES.find(entry => entry.id === card)!;
  log(game, `Round ${game.round}. The fortune teller reveals “${fortune.name}”: ${fortune.text}`, undefined, { kind: 'fortune' });
  applyFortune(game, card, rng);
  maybeAdvance(game, rng);
}

function applyFortune(game: Game, card: string, rng: Rng) {
  const minVp = Math.min(...game.players.map(p => p.vp));
  const maxVp = Math.max(...game.players.map(p => p.vp));
  const minRubies = Math.min(...game.players.map(p => p.rubies));
  for (const p of game.players) {
    switch (card) {
      case 'choices': case 'sweep': case 'market':
        decide(game, p, { kind: 'fortune', card });
        break;
      case 'witch-market': case 'hex-tax':
        if ((['bronze', 'silver', 'gold'] as const).some(tier => !p.witchUsed[tier])) decide(game, p, { kind: 'fortune', card });
        break;
      case 'lucky-roll': rollDie(game, p, rng); break;
      case 'ruby-rain': p.rubies++; break;
      case 'underdog': if (p.vp === minVp) moveDroplet(game, p, 1); break;
      case 'head-start': moveDroplet(game, p, 1); break;
      case 'patch': gain(game, p, 'orange', 1); break;
      case 'fair-share': if (p.rubies === minRubies) p.rubies += 2; break;
      case 'fresh-flask': p.flask = true; break;
      case 'gift-spider': gain(game, p, 'green', 1); break;
      case 'leaders-tax':
        if (p.vp === maxVp) p.rubies = Math.max(0, p.rubies - 1); else p.vp += 1;
        break;
      case 'distilled': p.rubies += Math.min(2, Math.floor(p.essence / 3)); break;
      default: break;
    }
  }
}

function startBrewing(game: Game, rng: Rng) {
  game.phase = 'brew';
  game.stage = null;
  for (const p of game.players) {
    p.status = 'brewing';
    const carry = p.carry.splice(0);
    for (const t of carry) placeToken(game, p, t, rng);
    if (p.midasNext > 0) {
      const n = p.midasNext;
      p.midasNext = 0;
      for (let i = 0; i < n && p.bag.length; i++) {
        const drawn = p.bag.splice(Math.floor(rng() * p.bag.length), 1)[0];
        if (drawn.color === 'white') p.bag.push(drawn); else p.laidOut.push(drawn);
      }
      if (p.laidOut.length) log(game, `laid out ${p.laidOut.length} token(s) with Midas Tongue`, p);
    }
  }
}

// ---------------------------------------------------------------- brewing

function checkBrewing(p: PlayerState) {
  if (p.status !== 'brewing') throw new RuleError('You are not brewing right now.');
}

export function canDraw(game: Game, p: PlayerState) {
  return game.phase === 'brew' && p.status === 'brewing' && !p.stopped && !p.exploded && !p.queue.length &&
    p.bag.length > 0 && (!p.atEnd || game.settings.overflow);
}

function drawFromBag(p: PlayerState, rng: Rng) {
  return p.bag.splice(Math.floor(rng() * p.bag.length), 1)[0];
}

export function drawToken(game: Game, p: PlayerState, rng: Rng) {
  if (!canDraw(game, p)) throw new RuleError('You cannot draw right now.');
  p.flaskReady = null;
  p.stats.draws++;
  const t = drawFromBag(p, rng);
  receiveDrawn(game, p, t, rng);
  afterAction(game, p, rng);
}

function receiveDrawn(game: Game, p: PlayerState, t: Token, rng: Rng) {
  const books = game.settings.books;
  if (t.color === 'red') p.highestRed = Math.max(p.highestRed, t.value);
  if (p.atEnd && game.settings.overflow) { placeToken(game, p, t, rng); return; }
  if (t.color === 'red' && books.red === 2) {
    p.redAside.push(t);
    log(game, `set aside a ${tokenName('red', t.value)}`, p);
    return;
  }
  if (t.color === 'yellow' && books.yellow === 6 && p.rubies > 0) {
    decide(game, p, { kind: 'yellow6', token: t }, true);
    return;
  }
  if (t.color === 'white' && p.patient === 'devil' && p.essence >= 2 && whiteTotal(p) + t.value <= explosionLimit(game, p)) {
    decide(game, p, { kind: 'devil', token: t }, true);
    return;
  }
  if (t.color === 'orange' && p.patient === 'goiter' && p.essence >= 2 && nextRubySpace(p) !== null) {
    decide(game, p, { kind: 'goiter', token: t }, true);
    return;
  }
  placeToken(game, p, t, rng);
}

function nextRubySpace(p: PlayerState) {
  for (let pos = lastPos(p) + 1; pos <= LAST_SPACE; pos++) if (TRACK[pos][2]) return pos;
  return null;
}

interface PlaceOptions { extra?: number; doubleWhite?: boolean; forcedPos?: number; noExplode?: boolean; auto?: boolean }

export function placeToken(game: Game, p: PlayerState, t: Token, rng: Rng, options: PlaceOptions = {}) {
  const books = game.settings.books;
  if (t.color === 'white') p.whitesDrawn++;
  if (p.atEnd && game.settings.overflow) {
    p.overflow.push(t);
    log(game, `dropped a ${tokenName(t.color, t.value)} into the overflow bowl`, p, { kind: 'overflow' });
    if (t.color === 'white' && !options.noExplode) checkExplosion(game, p, false);
    return;
  }
  const prev = lastPlaced(p);
  const start = lastPos(p);
  const placed: Placed = { token: t, pos: start };
  if (t.color === 'loco' && books.loco === 'B') {
    const source = [...p.cauldron].reverse().find(entry => eff(entry).color !== 'white');
    if (source) placed.as = { ...eff(source) };
  }
  const { color, value } = eff(placed);
  let move = 0;
  if (t.color === 'loco' && !placed.as) {
    const loco = books.loco;
    if (loco === 'A') move = Math.min(p.ratBonus + 1, 4);
    else if (loco === 'D') move = new Set([...p.cauldron.map(entry => eff(entry).color).filter(c => c !== 'white'), 'loco']).size;
    else if (loco === 'F') move = Math.max(1, Math.min(4, whiteTotal(p)));
    else move = 1;
  } else {
    move = value;
    if (color === 'white' && value === 1 && books.red === 4 && countColor(p, 'red') > 0) move = 2;
    if (color === 'red') {
      if (books.red === 1) {
        const oranges = countColor(p, 'orange');
        move += oranges >= 3 ? 2 : oranges >= 1 ? 1 : 0;
      }
      if (books.red === 3 && prev && eff(prev).color === 'white') move += prev.token.value;
      if (books.red === 5) move = Math.max(value, p.highestRed);
    }
    if (color === 'yellow') {
      p.yellowsPlaced++;
      if (books.yellow === 4 && p.yellowsPlaced <= 3) move += p.yellowsPlaced;
      if (books.yellow === 5 && p.bag.length) {
        const peek = p.bag[Math.floor(rng() * p.bag.length)];
        const bonus = peek.color === 'loco' ? 1 : peek.value;
        move += bonus;
        log(game, `peeked a ${tokenName(peek.color, peek.value)} for +${bonus} mandrake movement`, p);
      }
    }
  }
  if (p.mandrakeDouble) {
    move += printed(placed);
    p.mandrakeDouble = false;
  }
  if (options.doubleWhite) move += value;
  if (options.extra) move += options.extra;
  if (fortuneActive(game, 'quick-start') && p.cauldron.length === 0) move += 1;
  placed.pos = options.forcedPos ?? Math.min(start + Math.max(move, 0), LAST_SPACE);
  p.cauldron.push(placed);
  if (placed.pos >= LAST_SPACE) p.atEnd = true;
  log(game, `placed a ${tokenName(t.color, t.value)}${placed.as ? ` (as ${tokenName(placed.as.color, placed.as.value)})` : ''} on space ${placed.pos}`, p, { kind: 'place' });

  const covered = p.blueWindow > 0;
  if (covered) p.blueWindow--;
  if (color === 'white') {
    if (!options.noExplode && checkExplosion(game, p, covered)) return;
    p.flaskReady = t.id;
    return;
  }
  onPlaced(game, p, placed, prev, rng, options);
}

function checkExplosion(game: Game, p: PlayerState, covered: boolean) {
  if (whiteTotal(p) <= explosionLimit(game, p)) return false;
  p.exploded = true;
  p.protectedExplosion = covered;
  p.stats.explosions++;
  p.flaskReady = null;
  for (const pending of p.queue.filter(entry => entry.kind === 'six')) p.bag.push(...(pending as Extract<Decision, { kind: 'six' }>).tokens);
  p.queue = p.queue.filter(entry => entry.kind !== 'six');
  log(game, covered ? 'exploded — but the skull keeps their points and money!' : 'exploded! 💥', p, { kind: 'explode' });
  return true;
}

function onPlaced(game: Game, p: PlayerState, placed: Placed, prev: Placed | undefined, rng: Rng, options: PlaceOptions) {
  const books = game.settings.books;
  const { color, value } = eff(placed);
  const onRuby = TRACK[placed.pos][2] === 1;
  if (color === 'blue') {
    if (books.blue === 1) {
      const tokens: Token[] = [];
      for (let i = 0; i < value && p.bag.length; i++) tokens.push(drawFromBag(p, rng));
      if (tokens.length) {
        if (options.auto) p.bag.push(...tokens);
        else decide(game, p, { kind: 'skull1', tokens }, true);
      }
    }
    if (books.blue === 2) p.blueWindow = Math.max(p.blueWindow, value);
    if (books.blue === 3 && onRuby) { p.rubies++; log(game, 'took a ruby from the skull', p); }
    if (books.blue === 4 && onRuby) { p.vp += value; log(game, `scored ${value} VP from the skull`, p); }
    if (books.blue === 5 && countColor(p, 'orange') >= value) { p.vp += value; log(game, `scored ${value} VP from the skull`, p); }
    if (books.blue === 6) {
      const index = p.cauldron.indexOf(placed);
      const back = p.cauldron.slice(Math.max(0, index - value), index)
        .filter(entry => eff(entry).color === 'white' && entry.token.value === 1).length;
      if (back) { p.rubies += back; log(game, `took ${back} ruby(s) from the skull`, p); }
    }
  }
  if (color === 'red' && books.red === 6 && p.bag.length) {
    const extra = drawFromBag(p, rng);
    p.held.push(extra);
    log(game, `drew a ${tokenName(extra.color, extra.value)} to hold for later`, p);
  }
  if (color === 'yellow') {
    if (books.yellow === 1 && prev && eff(prev).color === 'white' && !options.auto) decide(game, p, { kind: 'mandrake1' }, true);
    if (books.yellow === 2) p.mandrakeDouble = true;
  }
  if (placed.token.color === 'loco' && !placed.as && books.loco === 'E' && !options.auto &&
      p.cauldron.some(entry => eff(entry).color !== 'white')) {
    decide(game, p, { kind: 'locoE' }, true);
  }
  if (onRuby && p.patient === 'newt' && p.essence >= 2 && !options.auto) {
    decide(game, p, { kind: 'newt', color, value: printed(placed) }, true);
  }
}

export function stopBrewing(game: Game, p: PlayerState, rng: Rng) {
  checkBrewing(p);
  if (p.queue.length) throw new RuleError('Finish your current choice first.');
  if (p.stopped || p.exploded) throw new RuleError('You already stopped.');
  if (!p.cauldron.length && !p.held.length) throw new RuleError('Place at least one token before stopping.');
  p.stopped = true;
  p.flaskReady = null;
  log(game, 'stopped brewing', p, { kind: 'stop' });
  afterAction(game, p, rng);
}

/** Resolves end-of-brewing obligations once the player stopped, exploded, or ran out of options. */
function afterAction(game: Game, p: PlayerState, rng: Rng) {
  if (p.status !== 'brewing' || p.queue.length) return maybeAdvance(game, rng);
  const reachedLimit = p.atEnd && !game.settings.overflow;
  const emptyBag = p.bag.length === 0 && !p.laidOut.length;
  if (!p.stopped && !p.exploded && (reachedLimit || emptyBag) && !p.held.length) {
    p.stopped = true;
    log(game, reachedLimit ? 'reached the edge of the cauldron and stopped' : 'ran out of tokens and stopped', p, { kind: 'stop' });
  }
  if (p.stopped || p.exploded) {
    while (p.held.length) {
      placeToken(game, p, p.held.shift()!, rng);
      if (p.queue.length) return maybeAdvance(game, rng);
    }
    if (!p.finishing) {
      p.finishing = true;
      if (p.exploded && witchAvailable(game, p, 's-flask') && p.flask && lastPlaced(p) && eff(lastPlaced(p)!).color === 'white') {
        decide(game, p, { kind: 'exploded' });
      }
      for (const t of p.redAside.splice(0)) decide(game, p, { kind: 'red2', token: t });
      for (const t of p.redSaved.splice(0)) decide(game, p, { kind: 'red2', token: t });
    }
    if (p.queue.length) return maybeAdvance(game, rng);
    p.bag.push(...p.laidOut.splice(0));
    p.status = 'done';
  }
  maybeAdvance(game, rng);
}

export function useFlask(game: Game, p: PlayerState) {
  checkBrewing(p);
  const last = lastPlaced(p);
  const free = fortuneActive(game, 'second-wind') && p.whitesDrawn === 1 && !p.witchRound.includes('second-wind');
  if (!last || p.flaskReady !== last.token.id || (!p.flask && !free)) throw new RuleError('Your flask can only return the boomberry you just placed.');
  p.cauldron.pop();
  p.bag.push(last.token);
  p.flaskReady = null;
  if (p.atEnd && last.pos >= LAST_SPACE) p.atEnd = p.cauldron.some(entry => entry.pos >= LAST_SPACE);
  if (free) {
    p.witchRound.push('second-wind');
    log(game, 'returned the first boomberry for free (Second Wind)', p, { kind: 'flask' });
  } else {
    p.flask = false;
    log(game, 'used their flask to return a boomberry', p, { kind: 'flask' });
  }
}

export function placeHeld(game: Game, p: PlayerState, tokenId: number, rng: Rng) {
  checkBrewing(p);
  if (p.queue.length) throw new RuleError('Finish your current choice first.');
  const index = p.held.findIndex(t => t.id === tokenId);
  if (index < 0) throw new RuleError('That token is not held.');
  if (p.exploded) throw new RuleError('You already exploded.');
  p.flaskReady = null;
  placeToken(game, p, p.held.splice(index, 1)[0], rng);
  afterAction(game, p, rng);
}

export function placeLaidOut(game: Game, p: PlayerState, tokenId: number, rng: Rng) {
  if (!canDraw(game, p) && !(p.bag.length === 0 && p.laidOut.length && p.status === 'brewing' && !p.stopped && !p.exploded && !p.queue.length)) {
    throw new RuleError('You cannot place a token right now.');
  }
  const index = p.laidOut.findIndex(t => t.id === tokenId);
  if (index < 0) throw new RuleError('That token is not laid out.');
  p.flaskReady = null;
  placeToken(game, p, p.laidOut.splice(index, 1)[0], rng);
  afterAction(game, p, rng);
}

export function brewWitch(game: Game, p: PlayerState, witchId: string, rng: Rng) {
  checkBrewing(p);
  if (p.queue.length && witchId !== 's-flask') throw new RuleError('Finish your current choice first.');
  if (witchId === 's-whites') {
    if (p.exploded || p.stopped) throw new RuleError('Berry Picker cannot be used after you stop or explode.');
    const whites = p.cauldron.filter(entry => eff(entry).color === 'white').slice(-2);
    if (!whites.length) throw new RuleError('You have no white tokens to return.');
    useWitch(game, p, witchId);
    for (const entry of whites) {
      p.cauldron.splice(p.cauldron.indexOf(entry), 1);
      p.bag.push(entry.token);
    }
    p.atEnd = p.cauldron.some(entry => entry.pos >= LAST_SPACE);
    p.flaskReady = null;
  } else if (witchId === 's-six') {
    if (p.exploded || p.stopped) throw new RuleError('Six Draw must be used while brewing.');
    if (!p.bag.length) throw new RuleError('Your bag is empty.');
    useWitch(game, p, witchId);
    const tokens: Token[] = [];
    for (let i = 0; i < 6 && p.bag.length; i++) tokens.push(drawFromBag(p, rng));
    decide(game, p, { kind: 'six', tokens }, true);
  } else {
    throw new RuleError('That witch cannot be used while brewing.');
  }
  afterAction(game, p, rng);
}

// ---------------------------------------------------------------- decisions

export type Choice = string;

export function resolveDecision(game: Game, p: PlayerState, decisionId: number, choice: Choice, rng: Rng, payload?: unknown) {
  const decision = p.queue[0];
  if (!decision || decision.id !== decisionId) throw new RuleError('That choice is no longer open.');
  if (game.phase === 'shop' && decision.kind === 'shop') throw new RuleError('Use the shop to buy tokens.');
  applyDecision(game, p, decision, choice, rng, payload);
  if (game.phase === 'brew') afterAction(game, p, rng);
  else maybeAdvance(game, rng);
}

function done(p: PlayerState, decision: Decision) {
  const index = p.queue.indexOf(decision);
  if (index >= 0) p.queue.splice(index, 1);
}

function applyDecision(game: Game, p: PlayerState, decision: Decision, choice: Choice, rng: Rng, payload?: unknown) {
  switch (decision.kind) {
    case 'skull1': {
      done(p, decision);
      const index = decision.tokens.findIndex(t => String(t.id) === choice);
      const chosen = index >= 0 ? decision.tokens.splice(index, 1)[0] : null;
      p.bag.push(...decision.tokens);
      if (chosen) { p.flaskReady = null; receiveDrawn(game, p, chosen, rng); }
      return;
    }
    case 'mandrake1': {
      done(p, decision);
      if (choice !== 'yes') return;
      const yellow = p.cauldron.at(-1);
      const white = p.cauldron.at(-2);
      if (white && eff(white).color === 'white') {
        p.cauldron.splice(p.cauldron.length - 2, 1);
        p.bag.push(white.token);
        log(game, 'put a boomberry back into the bag with the mandrake', p);
      }
      void yellow;
      return;
    }
    case 'yellow6': {
      done(p, decision);
      const pay = choice === 'yes' && p.rubies > 0;
      if (pay) p.rubies--;
      placeToken(game, p, decision.token, rng, { extra: pay ? 3 : 0 });
      return;
    }
    case 'devil': {
      done(p, decision);
      if (choice === 'double' && p.essence >= 2) { p.essence -= 2; placeToken(game, p, decision.token, rng, { doubleWhite: true }); }
      else if (choice === 'return' && p.essence >= 3) { p.essence -= 3; p.bag.push(decision.token); log(game, 'returned a boomberry with the Shoulder Devil', p); }
      else placeToken(game, p, decision.token, rng);
      return;
    }
    case 'goiter': {
      done(p, decision);
      const ruby = nextRubySpace(p);
      if (choice === 'ruby' && ruby !== null && p.essence >= 2) { p.essence -= 2; placeToken(game, p, decision.token, rng, { forcedPos: ruby }); }
      else placeToken(game, p, decision.token, rng);
      return;
    }
    case 'newt': {
      done(p, decision);
      if (choice !== 'yes' || p.essence < 2) return;
      p.essence -= 2;
      const { color, value } = decision;
      if (color === 'loco' || value >= 4) p.vp += 3;
      else if (value === 3 || color === 'purple') gain(game, p, 'yellow', 1);
      else if (value === 2 || color === 'black') rollDie(game, p, rng);
      else p.rubies++;
      log(game, 'used the Eye of Newt', p);
      return;
    }
    case 'locoE': {
      done(p, decision);
      const index = p.cauldron.findIndex(entry => String(entry.token.id) === choice && eff(entry).color !== 'white');
      if (index >= 0) {
        const [entry] = p.cauldron.splice(index, 1);
        p.bag.push(entry.token);
        p.atEnd = p.cauldron.some(other => other.pos >= LAST_SPACE);
        log(game, `returned a ${tokenName(entry.token.color, entry.token.value)} to their bag`, p);
      }
      return;
    }
    case 'six': {
      const index = decision.tokens.findIndex(t => String(t.id) === choice);
      if (index < 0 || p.exploded) {
        done(p, decision);
        p.bag.push(...decision.tokens);
        return;
      }
      const [chosen] = decision.tokens.splice(index, 1);
      p.flaskReady = null;
      receiveDrawn(game, p, chosen, rng);
      if (!decision.tokens.length || p.exploded) { p.bag.push(...decision.tokens); done(p, decision); }
      return;
    }
    case 'red2': {
      done(p, decision);
      if (choice === 'place') {
        const saved = p.atEnd;
        if (!saved) placeToken(game, p, decision.token, rng);
        else p.bag.push(decision.token);
      } else if (choice === 'save') p.redNext.push(decision.token);
      else p.bag.push(decision.token);
      return;
    }
    case 'exploded': {
      done(p, decision);
      if (choice === 'flask' && witchAvailable(game, p, 's-flask') && p.flask) {
        const last = p.cauldron.at(-1);
        if (!last || eff(last).color !== 'white') throw new RuleError('Your last token is not a boomberry.');
        useWitch(game, p, 's-flask');
        p.cauldron.pop();
        p.bag.push(last.token);
        p.flask = false;
        p.exploded = false;
        p.protectedExplosion = false;
        p.stats.explosions--;
        p.atEnd = p.cauldron.some(entry => entry.pos >= LAST_SPACE);
        for (const pending of p.queue.filter(entry => entry.kind === 'red2')) p.redAside.push((pending as Extract<Decision, { kind: 'red2' }>).token);
        p.queue = p.queue.filter(entry => entry.kind !== 'red2');
        p.finishing = false;
        log(game, 'used the Flask Keeper to undo the explosion', p);
      }
      return;
    }
    case 'patient': {
      if (!decision.options.includes(choice)) throw new RuleError('Choose one of the offered patients.');
      done(p, decision);
      p.patient = choice;
      const patient = PATIENTS.find(entry => entry.id === choice)!;
      for (const [color, value] of patient.setup ?? []) p.bag.push(token(game, color, value));
      log(game, `will treat ${patient.name}`, p);
      return;
    }
    case 'fortune': return fortuneDecision(game, p, decision, choice, rng);
    case 'essence': {
      const level = Number(choice);
      if (!Number.isInteger(level) || level < 0 || level > decision.max) throw new RuleError('Choose an essence level.');
      done(p, decision);
      p.essence = level;
      distillReward(game, p, level, rng);
      return;
    }
    case 'gas': {
      if (choice === 'skip') { done(p, decision); return; }
      const [color, value] = choice.split(':');
      const cost = costOf(game.settings.books, color as Color, Number(value));
      if (cost === null || cost > decision.budget) throw new RuleError('That token costs too much.');
      if (!shopAvailable(game, color as Color)) throw new RuleError('That ingredient is not available yet.');
      done(p, decision);
      gain(game, p, color as Color, Number(value));
      return;
    }
    case 'blast': {
      done(p, decision);
      if (choice === 'yes') { useWitch(game, p, 's-explode'); p.blastUsed = true; }
      return;
    }
    case 'green2': {
      const options = decision.value === 1 ? ['orange:1'] : decision.value === 2 ? ['blue:1', 'red:1'] : ['yellow:1', 'purple:1'];
      if (!options.includes(choice) && choice !== 'skip') throw new RuleError('Choose an offered token.');
      done(p, decision);
      const spider = { color: 'green' as Color, value: decision.value };
      if (choice === 'skip') { effectEvent(game, p, { effect: 'spider', tokens: [spider], because: `Spider ${decision.value}`, reward: reward({ note: 'took no bonus token' }) }); return; }
      const [color, value] = choice.split(':');
      gain(game, p, color as Color, Number(value));
      effectEvent(game, p, { effect: 'spider', tokens: [spider], because: `Spider ${decision.value}`, reward: reward({ tokens: [{ color: color as Color, value: Number(value) }] }) });
      return;
    }
    case 'green4': {
      const pay = Number(choice);
      if (!Number.isInteger(pay) || pay < 0 || pay > Math.min(decision.count, p.rubies)) throw new RuleError('Choose how many rubies to pay.');
      done(p, decision);
      p.rubies -= pay;
      moveDroplet(game, p, pay);
      effectEvent(game, p, { effect: 'spider', tokens: [], because: 'Spider droplet payment', reward: pay ? reward({ rubies: -pay, droplet: pay }) : reward({ note: 'paid nothing' }) });
      return;
    }
    case 'green5': {
      done(p, decision);
      const index = p.cauldron.findIndex(entry => String(entry.token.id) === choice && printed(entry) <= decision.maxValue);
      if (index >= 0) {
        const [entry] = p.cauldron.splice(index, 1);
        p.carry.push(entry.token);
        log(game, `set aside a ${tokenName(entry.token.color, entry.token.value)} to start next round`, p);
        effectEvent(game, p, { effect: 'spider', tokens: [], because: 'Spider set-aside', reward: reward({ note: `set aside ${tokenName(entry.token.color, entry.token.value)} for next round` }) });
      } else effectEvent(game, p, { effect: 'spider', tokens: [], because: 'Spider set-aside', reward: reward({ note: 'set nothing aside' }) });
      return;
    }
    case 'purple2': {
      const n = Number(choice);
      if (!Number.isInteger(n) || n < 0 || n > Math.min(decision.count, 3)) throw new RuleError('Choose how many ghosts to return.');
      done(p, decision);
      if (!n) { effectEvent(game, p, { effect: 'ghost', tokens: [], because: 'Ghost trade', reward: reward({ note: 'kept their ghosts' }) }); return; }
      const ghosts = p.cauldron.filter(entry => eff(entry).color === 'purple').slice(0, n);
      for (const entry of ghosts) { p.cauldron.splice(p.cauldron.indexOf(entry), 1); returnToSupply(game, entry.token); }
      if (n === 1) { gain(game, p, 'black', 1); p.vp += 1; p.rubies += 1; }
      if (n === 2) { gain(game, p, 'green', 1); gain(game, p, 'blue', 2); p.vp += 3; moveDroplet(game, p, 1); }
      if (n === 3) { gain(game, p, 'yellow', 4); p.vp += 6; p.rubies += 1; moveDroplet(game, p, 2); }
      const given = n === 1 ? reward({ vp: 1, rubies: 1, tokens: [{ color: 'black', value: 1 }] })
        : n === 2 ? reward({ vp: 3, droplet: 1, tokens: [{ color: 'green', value: 1 }, { color: 'blue', value: 2 }] })
          : reward({ vp: 6, rubies: 1, droplet: 2, tokens: [{ color: 'yellow', value: 4 }] });
      effectEvent(game, p, { effect: 'ghost', tokens: [], because: `Returned ${n} ghost${n === 1 ? '' : 's'}`, reward: given });
      return;
    }
    case 'purple4': {
      if (choice === 'skip') { done(p, decision); return; }
      const [id, to] = choice.split('>');
      const entry = p.cauldron.find(item => String(item.token.id) === id);
      const target = Number(to);
      if (!entry || !upgradeAllowed(decision.count, entry.token, target)) throw new RuleError('That upgrade is not allowed.');
      done(p, decision);
      const from = { color: entry.token.color, value: entry.token.value };
      upgradeToken(game, p, entry, target);
      effectEvent(game, p, { effect: 'ghost', tokens: [from], because: 'Ghost upgrade', reward: reward({ tokens: [{ color: from.color, value: target }], note: `${tokenName(from.color, from.value)} became ${target}` }) });
      return;
    }
    case 'bonus-shop': {
      if (choice === 'skip') { done(p, decision); effectEvent(game, p, { effect: 'ghost', tokens: [], because: 'Ghost bonus shopping', reward: reward({ note: 'bought nothing' }) }); return; }
      done(p, decision);
      purchase(game, p, payload, decision.budget, true);
      return;
    }
    case 'score': return scoreDecision(game, p, decision, choice);
    case 'rubies': {
      if (choice === 'done') { done(p, decision); return; }
      spendRubies(game, p, choice);
      return;
    }
    case 'shop': throw new RuleError('Use the shop to buy tokens.');
  }
}

function upgradeAllowed(count: number, t: Token, target: number) {
  if (!['green', 'blue', 'red', 'yellow'].includes(t.color)) return false;
  const pairs = count >= 3 ? [[1, 2], [2, 4], [1, 4]] : count === 2 ? [[1, 2], [2, 4]] : [[1, 2]];
  return pairs.some(([from, to]) => t.value === from && target === to);
}

function upgradeToken(game: Game, p: PlayerState, entry: Placed, target: number) {
  if ((game.supply[key(entry.token.color, target)] ?? 0) <= 0) throw new RuleError('The supply has run out of that token.');
  p.cauldron.splice(p.cauldron.indexOf(entry), 1);
  returnToSupply(game, entry.token);
  gain(game, p, entry.token.color, target);
  log(game, `upgraded a ${tokenName(entry.token.color, entry.token.value)} to ${target}`, p);
}

function fortuneDecision(game: Game, p: PlayerState, decision: Extract<Decision, { kind: 'fortune' }>, choice: Choice, rng: Rng) {
  void rng;
  switch (decision.card) {
    case 'choices': {
      if (choice === 'rubies') p.rubies += 3;
      else if (choice === 'black:1' || ['green:2', 'blue:2', 'red:2', 'yellow:2'].includes(choice)) {
        const [color, value] = choice.split(':');
        if (!shopAvailable(game, color as Color)) throw new RuleError('That ingredient is not available yet.');
        gain(game, p, color as Color, Number(value));
      } else throw new RuleError('Choose one option.');
      break;
    }
    case 'sweep': {
      if (choice === 'yes') {
        const index = p.bag.findIndex(t => t.color === 'white' && t.value === 1);
        if (index >= 0) { p.bag.splice(index, 1); log(game, 'swept a white 1 out of their bag', p); }
      }
      break;
    }
    case 'market':
      if (choice === 'vp') p.vp += 2;
      else if (choice === 'ruby') { p.rubies += 1; p.flask = true; }
      else throw new RuleError('Choose one option.');
      break;
    case 'witch-market': {
      if (choice !== 'skip') {
        const [tier, color, value] = choice.split(':');
        if (p.witchUsed[tier as WitchTier]) throw new RuleError('That witch penny is spent.');
        if (!shopAvailable(game, color as Color) || costOf(game.settings.books, color as Color, Number(value)) === null) throw new RuleError('Choose an available token.');
        p.witchUsed[tier as WitchTier] = 'market';
        gain(game, p, color as Color, Number(value));
      }
      break;
    }
    case 'hex-tax': {
      if (choice !== 'skip') {
        if (p.witchUsed[choice as WitchTier] || !['bronze', 'silver', 'gold'].includes(choice)) throw new RuleError('That witch penny is spent.');
        p.witchUsed[choice as WitchTier] = 'tax';
        p.vp += 4;
      }
      break;
    }
  }
  done(p, decision);
}

// ---------------------------------------------------------------- evaluation

function finishBrewing(game: Game, rng: Rng) {
  game.phase = 'evaluate';
  for (const p of game.players) {
    const last = p.cauldron.length ? Math.max(...p.cauldron.map(entry => entry.pos)) : startPos(p) - 1;
    p.finalSpace = Math.min(last + 1, END_SPACE);
    if (p.overflow.length || p.atEnd) p.finalSpace = END_SPACE;
  }
  game.stage = 'distill';
  setupStage(game, rng);
}

function setupStage(game: Game, rng: Rng) {
  const stage = game.stage;
  if (stage === 'distill' && game.settings.alchemists) {
    for (const p of game.players) {
      const max = essenceFor(game, p);
      decide(game, p, { kind: 'essence', max });
    }
  }
  if (stage === 'distill') {
    for (const p of game.players) {
      if (p.exploded && !p.protectedExplosion && witchAvailable(game, p, 's-explode')) decide(game, p, { kind: 'blast' });
    }
  }
  if (stage === 'die') {
    const eligible = game.players.filter(p => !p.exploded || p.blastUsed);
    if (eligible.length) {
      const best = Math.max(...eligible.map(p => p.finalSpace));
      for (const p of eligible.filter(entry => entry.finalSpace === best)) {
        rollDie(game, p, rng);
        if (fortuneActive(game, 'golden-ladle')) rollDie(game, p, rng);
      }
    } else log(game, 'Everyone exploded — nobody rolls the bonus die.');
  }
  if (stage === 'green') for (const p of game.players) greenEffects(game, p, rng);
  if (stage === 'purple') for (const p of game.players) purpleEffects(game, p);
  if (stage === 'score') {
    blackEffects(game);
    for (const p of game.players) {
      const space = TRACK[p.finalSpace];
      if (space[2]) {
        const rubies = fortuneActive(game, 'ruby-fever') ? 2 : 1;
        p.rubies += rubies;
        p.gotSpaceRuby = true;
        log(game, `took ${rubies} bonus ruby from their final space`, p, { kind: 'ruby' });
      }
      if (fortuneActive(game, 'brave') && !p.exploded) p.rubies += 1;
      const canBoth = !p.exploded || p.protectedExplosion || p.blastUsed;
      p.scoreChoice = canBoth ? 'both' : null;
      const goldOpen = ['g-colors', 'g-rubies', 'g-cheap', 'g-dump'].some(id => witchAvailable(game, p, id));
      if (!canBoth || goldOpen) decide(game, p, { kind: 'score' });
      else applyScore(game, p);
    }
  }
}

function essenceFor(game: Game, p: PlayerState) {
  let essence = distinctColors(p);
  if (whiteTotal(p) === 7) essence++;
  const left = leftOf(game, p);
  const right = rightOf(game, p);
  const neighbourBlasts = (left.exploded ? 1 : 0) + (right !== left && right.exploded ? 1 : 0);
  essence += game.players.length === 2 ? Math.min(1, neighbourBlasts) : neighbourBlasts;
  if (game.settings.books.loco === 'C') essence += p.cauldron.filter(entry => entry.token.color === 'loco').length;
  if (fortuneActive(game, 'cauldron-explosion') && p.exploded) essence += 2;
  if (fortuneActive(game, 'essence-pump') && p.cauldron.length) essence += Math.min(3, printed(p.cauldron.at(-1)!));
  return Math.min(10, essence);
}

function distillReward(game: Game, p: PlayerState, level: number, rng: Rng) {
  log(game, `distilled ${level} essence`, p, { kind: 'essence' });
  if (game.round === ROUNDS) { p.vp += level; return; }
  const patient = PATIENTS.find(entry => entry.id === p.patient);
  if (!patient) return;
  const space = patient.ladder[level] ?? {};
  if (space.vp) p.vp += space.vp;
  if (space.rat) p.ratExtra += space.rat;
  if (!space.oval) return;
  if (patient.id === 'midas') p.midasNext = space.oval;
  if (patient.id === 'hex') {
    for (let i = 0; i < space.oval && p.bag.length; i++) placeToken(game, p, drawFromBag(p, rng), rng, { noExplode: true, auto: true });
    const last = Math.max(...p.cauldron.map(entry => entry.pos));
    if (!p.exploded) p.finalSpace = Math.min(last + 1, END_SPACE);
  }
  if (patient.id === 'gas') decide(game, p, { kind: 'gas', budget: space.oval });
  if (patient.id === 'titan') {
    const bonus = TITAN_BONUS[space.oval];
    if (bonus?.rubies) p.rubies += bonus.rubies;
    if (bonus?.vp) p.vp += bonus.vp;
    if (bonus?.token) gain(game, p, bonus.token[0], bonus.token[1]);
  }
}

const finalTwo = (p: PlayerState) => p.cauldron.slice(-2);

function greenEffects(game: Game, p: PlayerState, rng: Rng) {
  const book = game.settings.books.green;
  const greens = finalTwo(p).filter(entry => eff(entry).color === 'green');
  const spiders = (extra: Omit<EffectFx, 'effect' | 'tokens' | 'because'>, entries = greens, because = `${greens.length} spider${greens.length === 1 ? '' : 's'} in the final two`) =>
    effectEvent(game, p, { effect: 'spider', tokens: entries.map(chipOf), because, ...extra });
  if (book === 1 && greens.length) { p.rubies += greens.length; spiders({ reward: reward({ rubies: greens.length }) }); }
  if (book === 2 && greens.length) { spiders({ reward: null }); for (const entry of greens) decide(game, p, { kind: 'green2', value: eff(entry).value }); }
  if (book === 3 && whiteTotal(p) === 7 && p.cauldron.length) {
    const bonus = p.cauldron.filter(entry => eff(entry).color === 'green').reduce((sum, entry) => sum + eff(entry).value, 0);
    if (bonus) {
      const last = p.cauldron.at(-1)!;
      last.pos = Math.min(last.pos + bonus, LAST_SPACE);
      if (last.pos >= LAST_SPACE) p.atEnd = true;
      p.finalSpace = p.atEnd ? END_SPACE : Math.min(Math.max(...p.cauldron.map(entry => entry.pos)) + 1, END_SPACE);
      const all = p.cauldron.filter(entry => eff(entry).color === 'green');
      spiders({ reward: reward({ note: `last token moved ${bonus} space${bonus === 1 ? '' : 's'}` }) }, all, `Exactly 7 boomberries and ${all.length} spider${all.length === 1 ? '' : 's'}`);
    }
  }
  if (book === 4 && greens.length && p.rubies) { spiders({ reward: null }); decide(game, p, { kind: 'green4', count: greens.length }); }
  if (book === 5 && greens.length) { spiders({ reward: null }); for (const entry of greens) decide(game, p, { kind: 'green5', maxValue: eff(entry).value }); }
  if (book === 6 && greens.length) {
    spiders({ reward: reward({ note: `rolled the bonus die ${greens.length === 1 ? 'once' : `${greens.length} times`}` }) });
    for (let i = 0; i < greens.length; i++) rollDie(game, p, rng);
  }
}

function purpleEffects(game: Game, p: PlayerState) {
  const book = game.settings.books.purple;
  const ghosts = p.cauldron.filter(entry => eff(entry).color === 'purple');
  const count = ghosts.length;
  if (!count) return;
  const ghostFx = (given: EffectReward | null, because = `${count} ghost${count === 1 ? '' : 's'}`) =>
    effectEvent(game, p, { effect: 'ghost', tokens: ghosts.map(chipOf), because, reward: given });
  if (book === 1) {
    const given = count === 1 ? reward({ vp: 1 }) : count === 2 ? reward({ vp: 1, rubies: 1 }) : reward({ vp: 2, droplet: 1 });
    p.vp += given.vp;
    p.rubies += given.rubies;
    if (given.droplet) moveDroplet(game, p, given.droplet);
    ghostFx(given);
  }
  if (book === 2) { ghostFx(null); decide(game, p, { kind: 'purple2', count }); }
  if (book === 3) {
    const vp = ghosts.reduce((sum, entry) => {
      const money = TRACK[entry.pos][0];
      return sum + (money >= 30 ? 3 : money >= 20 ? 2 : money >= 10 ? 1 : 0);
    }, 0);
    p.vp += vp;
    ghostFx(reward({ vp, note: vp ? undefined : 'ghosts are too early on the track' }), `${count} ghost${count === 1 ? '' : 's'} scored by their space`);
  }
  if (book === 4) { ghostFx(null); decide(game, p, { kind: 'purple4', count }); }
  if (book === 5) {
    const budget = ghosts.reduce((sum, entry) => sum + TRACK[entry.pos][1], 0);
    if (budget > 0) { ghostFx(null, `${count} ghost${count === 1 ? '' : 's'} give ${budget} to spend`); decide(game, p, { kind: 'bonus-shop', budget }); }
    else ghostFx(reward({ note: 'no points under the ghosts, nothing to spend' }));
  }
  if (book === 6) {
    let vp = 0;
    for (const ghost of ghosts) {
      const next = p.cauldron[p.cauldron.indexOf(ghost) + 1];
      if (next) vp += printed(next);
    }
    p.vp += vp;
    ghostFx(reward({ vp, note: vp ? undefined : 'no token after the ghosts' }), `${count} ghost${count === 1 ? '' : 's'} scored by the token after`);
  }
}

function blackEffects(game: Game) {
  const book = game.settings.books.black;
  const moths = (p: PlayerState) => countColor(p, 'black');
  const mothTokens = (p: PlayerState) => p.cauldron.filter(entry => eff(entry).color === 'black').map(chipOf);
  const mothEvent = (p: PlayerState, parts: Omit<EffectFx, 'effect' | 'tokens'> & { tokens?: EffectToken[] }) =>
    effectEvent(game, p, { effect: 'moth', tokens: mothTokens(p), ...parts });
  if (book === 0) {
    if (game.players.length === 2) {
      const [a, b] = game.players;
      for (const [me, other] of [[a, b], [b, a]] as const) {
        if (!moths(me)) continue;
        const equal = moths(me) === moths(other);
        const more = moths(me) > moths(other);
        if (equal || more) moveDroplet(game, me, 1);
        if (more) me.rubies++;
        mothEvent(me, {
          because: `${moths(me)} moth${moths(me) === 1 ? '' : 's'} against ${moths(other)}`,
          reward: equal ? reward({ droplet: 1 }) : more ? reward({ droplet: 1, rubies: 1 }) : reward({ note: 'fewer moths than the opponent' }),
          versus: [{ playerId: other.id, count: moths(other), side: 'opponent' }],
        });
      }
    } else {
      for (const p of game.players) {
        const mine = moths(p);
        if (!mine) continue;
        const left = leftOf(game, p);
        const right = rightOf(game, p);
        const beats = [left, right].filter(n => mine > moths(n)).length;
        if (beats >= 1) moveDroplet(game, p, 1);
        if (beats === 2) p.rubies++;
        mothEvent(p, {
          because: `${mine} moth${mine === 1 ? '' : 's'}: ${beats === 2 ? 'more than both neighbours' : beats === 1 ? 'more than one neighbour' : 'no neighbour beaten'}`,
          reward: beats === 2 ? reward({ droplet: 1, rubies: 1 }) : beats === 1 ? reward({ droplet: 1 }) : reward({ note: 'no bonus' }),
          versus: [{ playerId: left.id, count: moths(left), side: 'left' }, { playerId: right.id, count: moths(right), side: 'right' }],
        });
      }
    }
  }
  if (book === 5) {
    const grants = game.players.map(p => moths(leftOf(game, p)));
    game.players.forEach((p, index) => { p.rubies += grants[index]; });
    for (const [index, p] of game.players.entries()) {
      const own = finalTwo(p).some(entry => eff(entry).color === 'black') ? moths(p) : 0;
      p.rubies += own;
      const left = leftOf(game, p);
      if (!grants[index] && !own) continue;
      mothEvent(p, {
        because: [grants[index] && `${grants[index]} moth${grants[index] === 1 ? '' : 's'} in the left cauldron`, own && `${own} of their own moth${own === 1 ? '' : 's'} in the final two`].filter(Boolean).join(' and '),
        reward: reward({ rubies: grants[index] + own }),
        versus: [{ playerId: left.id, count: grants[index], side: 'left' }],
      });
    }
  }
  if (book === 6) {
    const all = game.players.flatMap(p => p.cauldron.filter(entry => eff(entry).color === 'black').map(entry => ({ p, pos: entry.pos })));
    const positions = [...new Set(all.map(entry => entry.pos))].sort((a, b) => b - a);
    const first = new Set(all.filter(entry => entry.pos === positions[0]).map(entry => entry.p));
    const second = new Set(all.filter(entry => entry.pos === positions[1]).map(entry => entry.p));
    const at = (p: PlayerState, pos: number) => p.cauldron.filter(entry => eff(entry).color === 'black' && entry.pos === pos).map(chipOf);
    for (const p of first) { moveDroplet(game, p, 1); mothEvent(p, { because: 'Furthest moth on the table', tokens: at(p, positions[0]), reward: reward({ droplet: 1 }) }); }
    for (const p of second) { p.rubies++; mothEvent(p, { because: 'Second furthest moth on the table', tokens: at(p, positions[1]), reward: reward({ rubies: 1 }) }); }
  }
}

function scoreDecision(game: Game, p: PlayerState, decision: Decision, choice: Choice) {
  const space = TRACK[p.finalSpace];
  if (choice === 'g-colors') {
    useWitch(game, p, 'g-colors');
    p.vp += GOLD_COLORS_VP(distinctColors(p));
    return;
  }
  if (choice === 'g-rubies') {
    useWitch(game, p, 'g-rubies');
    p.rubies += Math.max(0, space[1] - (p.gotSpaceRuby ? 1 : 0));
    return;
  }
  if (choice === 'g-cheap') { useWitch(game, p, 'g-cheap'); return; }
  if (choice === 'g-dump') {
    useWitch(game, p, 'g-dump');
    const scoring = p.bag.filter(t => (t.color !== 'white' && [2, 4, 6].includes(t.value)) || t.color === 'purple' || t.color === 'loco');
    p.vp += scoring.length * 2;
    log(game, `dumped their bag for ${scoring.length * 2} VP`, p);
    return;
  }
  if (p.scoreChoice === 'both') {
    if (choice !== 'continue') throw new RuleError('Choose an option.');
  } else if (choice === 'vp' || choice === 'shop') {
    p.scoreChoice = choice;
  } else throw new RuleError('Choose victory points or shopping.');
  done(p, decision);
  applyScore(game, p);
}

function applyScore(game: Game, p: PlayerState) {
  const [money, vp] = TRACK[p.finalSpace];
  const overflowBonus = p.overflow.length ? (fortuneActive(game, 'brimming')
    ? p.overflow.reduce((sum, t) => sum + (t.color === 'loco' ? 1 : t.value), 0)
    : Math.floor(p.overflow.reduce((sum, t) => sum + (t.color === 'loco' ? 1 : t.value), 0) / 2)) : 0;
  const takeVp = p.scoreChoice === 'both' || p.scoreChoice === 'vp';
  const takeMoney = p.scoreChoice === 'both' || p.scoreChoice === 'shop';
  if (takeVp) p.vp += vp + overflowBonus;
  p.money = takeMoney ? money : 0;
  if (fortuneActive(game, 'soft-landing') && p.exploded) p.vp += 2;
  if (fortuneActive(game, 'variety')) p.vp += Math.floor(distinctColors(p) / 2);
  log(game, `scored ${takeVp ? vp + overflowBonus : 0} VP${takeMoney ? ` and has ${money} money to spend` : ''}`, p, { kind: 'score' });
}

// ---------------------------------------------------------------- shopping

export function shopAvailable(game: Game, color: Color) {
  if (color === 'yellow') return game.round >= 2;
  if (color === 'purple') return game.round >= 3;
  if (color === 'loco') return !!game.settings.books.loco;
  return color !== 'white';
}

export function priceOf(game: Game, color: Color, value: number) {
  const base = costOf(game.settings.books, color, value);
  if (base === null) return null;
  let cost = base;
  if (fortuneActive(game, 'bargain')) cost = Math.max(1, cost - 2);
  if (fortuneActive(game, 'moon') && color === 'yellow') cost = Math.max(1, cost - 3);
  return cost;
}

export function shopBudget(game: Game, p: PlayerState, witch?: string) {
  let budget = p.money;
  if (witch === 'b-ruby') budget += 2 * p.rubies;
  if (witch === 'b-double') budget *= 2;
  return budget;
}

interface PurchasePayload { items?: { color: Color; value: number }[]; witch?: string; copy?: number; upgrades?: { id: number; to: number }[] }

function purchase(game: Game, p: PlayerState, payload: unknown, budget: number, bonus = false) {
  const data = (payload ?? {}) as PurchasePayload;
  const items = Array.isArray(data.items) ? data.items.slice(0, 2) : [];
  if (game.round === ROUNDS) {
    const vp = Math.floor(budget / 5);
    p.vp += vp;
    log(game, `bought ${vp} VP with ${budget} money`, p, { kind: 'buy' });
    return;
  }
  if (items.length === 2 && items[0].color === items[1].color) throw new RuleError('Two tokens must be different colors.');
  let total = 0;
  const kinds = shopKinds(game.settings.books);
  for (const item of items) {
    if (!kinds.some(kind => kind.color === item.color && kind.value === item.value) || !shopAvailable(game, item.color)) {
      throw new RuleError('That token is not for sale.');
    }
    if ((game.supply[key(item.color, item.value)] ?? 0) <= 0) throw new RuleError('That token is sold out.');
    total += priceOf(game, item.color, item.value)!;
  }
  if (total > budget) throw new RuleError('You cannot afford that.');
  if (items.length === 2 && game.supply[key(items[0].color, items[0].value)] < 1) throw new RuleError('That token is sold out.');
  for (const item of items) {
    const k = key(item.color, item.value);
    game.supply[k]--;
    const bought = token(game, item.color, item.value);
    if (item.color === 'black' && game.settings.books.black === 5) {
      leftOf(game, p).bag.push(bought);
      moveDroplet(game, p, 1);
      log(game, 'sent a moth into their left neighbour\'s bag', p);
    } else p.bag.push(bought);
    if (item.color === 'orange' && fortuneActive(game, 'pumpkin-season')) gain(game, p, 'orange', item.value);
  }
  if (items.length) log(game, `bought ${items.map(item => tokenName(item.color, item.value)).join(' and ')}${bonus ? ' (ghost bonus)' : ''}`, p, { kind: 'buy' });
  else log(game, 'bought nothing', p, { kind: 'buy' });
  if (bonus) effectEvent(game, p, { effect: 'ghost', tokens: [], because: 'Ghost bonus shopping', reward: reward(items.length ? { tokens: items.map(item => ({ color: item.color, value: item.value })) } : { note: 'bought nothing' }) });
}

export function shopTurn(game: Game) {
  return game.phase === 'shop' ? game.shopOrder[0] ?? null : null;
}

export function buy(game: Game, p: PlayerState, payload: unknown, rng: Rng) {
  if (shopTurn(game) !== p.id) throw new RuleError('It is not your turn to shop.');
  const data = (payload ?? {}) as PurchasePayload;
  const witch = typeof data.witch === 'string' ? data.witch : undefined;
  if (witch && !['b-double', 'b-ruby', 'b-copy', 'b-upgrade'].includes(witch)) throw new RuleError('That witch does not help while shopping.');
  if (witch && !witchAvailable(game, p, witch)) throw new RuleError('That witch is not available.');
  const canShop = p.scoreChoice === 'both' || p.scoreChoice === 'shop';
  if (!canShop && witch !== 'b-upgrade' && (data.items?.length ?? 0) > 0) throw new RuleError('You chose victory points this round.');
  if (witch === 'b-upgrade') {
    const ups = Array.isArray(data.upgrades) ? data.upgrades : [];
    const finals = finalTwo(p).map(entry => entry.token.id);
    if (!ups.length || ups.length > 2) throw new RuleError('Choose one or two tokens to upgrade.');
    if (ups.length === 2 && !ups.every(up => finals.includes(up.id))) throw new RuleError('Two upgrades must be your final two tokens.');
    for (const up of ups) {
      const entry = p.cauldron.find(item => item.token.id === up.id);
      if (!entry || !upgradeAllowed(3, entry.token, up.to) || (entry.token.value === 1 && up.to === 4)) throw new RuleError('That upgrade is not allowed.');
    }
    useWitch(game, p, witch);
    for (const up of ups) upgradeToken(game, p, p.cauldron.find(item => item.token.id === up.id)!, up.to);
  } else if (witch) useWitch(game, p, witch);
  const budget = canShop ? shopBudget(game, p, witch) : 0;
  purchase(game, p, canShop ? data : { items: [] }, budget);
  if (witch === 'b-copy' && game.round < ROUNDS) {
    const items = data.items ?? [];
    const copy = items[Number(data.copy ?? 0)] ?? items[0];
    if (copy) gain(game, p, copy.color, copy.value);
  }
  p.money = 0;
  game.shopOrder.shift();
  const decision = p.queue.find(entry => entry.kind === 'shop');
  if (decision) done(p, decision);
  maybeAdvance(game, rng);
}

function spendRubies(game: Game, p: PlayerState, what: string) {
  const cheap = p.witchRound.includes('g-cheap');
  const price = cheap ? 1 : 2;
  if (game.round === ROUNDS) {
    if (what !== 'vp' || p.rubies < 2) throw new RuleError('You need 2 rubies for a victory point.');
    p.rubies -= 2;
    p.vp += 1;
    return;
  }
  if (p.rubies < price) throw new RuleError(`You need ${price} rubies.`);
  if (what === 'flask') {
    if (p.flask) throw new RuleError('Your flask is already full.');
    p.rubies -= price;
    p.flask = true;
    log(game, 'refilled their flask', p, { kind: 'flask-refill' });
  } else if (what === 'droplet') {
    p.rubies -= price;
    moveDroplet(game, p, 1);
  } else throw new RuleError('Choose what to spend rubies on.');
}

export function setDropletTarget(game: Game, p: PlayerState, target: unknown) {
  if (game.settings.cauldronSide !== 'tubes') throw new RuleError('This game does not use test tubes.');
  if (target !== 'cauldron' && target !== 'tube') throw new RuleError('Choose a droplet.');
  p.dropletTarget = target;
}

// ---------------------------------------------------------------- phase machine

function maybeAdvance(game: Game, rng: Rng) {
  for (let guard = 0; guard < 50; guard++) {
    if (!advanceOnce(game, rng)) return;
  }
}

function advanceOnce(game: Game, rng: Rng): boolean {
  const idle = game.players.every(p => p.queue.length === 0);
  switch (game.phase) {
    case 'patients':
      if (!idle) return false;
      beginRound(game, rng);
      return true;
    case 'fortune':
      if (!idle) return false;
      startBrewing(game, rng);
      for (const p of game.players) afterAction(game, p, rng);
      return (game.phase as Phase) !== 'brew';
    case 'brew':
      if (!game.players.every(p => p.status === 'done')) return false;
      finishBrewing(game, rng);
      return true;
    case 'evaluate': {
      if (!idle) return false;
      const order: Stage[] = ['distill', 'die', 'green', 'purple', 'score'];
      const next = order[order.indexOf(game.stage!) + 1];
      if (!next) { beginShop(game); return true; }
      game.stage = next;
      setupStage(game, rng);
      return true;
    }
    case 'shop':
      if (game.shopOrder.length) {
        const current = player(game, game.shopOrder[0]);
        if (!current.queue.some(entry => entry.kind === 'shop')) decide(game, current, { kind: 'shop' });
        return false;
      }
      beginRubies(game);
      return true;
    case 'rubies':
      if (!idle) return false;
      endRound(game, rng);
      return true;
    default:
      return false;
  }
}

function beginShop(game: Game) {
  game.phase = 'shop';
  game.stage = null;
  const n = game.players.length;
  game.shopOrder = [];
  for (let i = 0; i < n; i++) {
    const p = game.players[(game.startSeat + i) % n];
    const canShop = p.scoreChoice === 'both' || p.scoreChoice === 'shop' || witchAvailable(game, p, 'b-upgrade');
    if (canShop) game.shopOrder.push(p.id);
  }
  log(game, game.round === ROUNDS ? 'Final round: money buys victory points (5 money → 1 VP).' : 'Shopping begins with the start player.', undefined, { kind: 'phase' });
}

function beginRubies(game: Game) {
  game.phase = 'rubies';
  for (const p of game.players) {
    const useful = game.round === ROUNDS ? p.rubies >= 2 : p.rubies >= (p.witchRound.includes('g-cheap') ? 1 : 2);
    if (useful) decide(game, p, { kind: 'rubies' });
  }
}

function endRound(game: Game, rng: Rng) {
  if (game.round >= ROUNDS) return finishGame(game);
  const leader = Math.max(...game.players.map(p => p.vp));
  for (const p of game.players) {
    const tails = p.vp === leader ? 0 : ratTailsBetween(p.vp, leader);
    p.ratBonus = tails + p.ratExtra + (fortuneActive(game, 'rat-race') && p.vp !== leader ? 1 : 0);
    p.ratExtra = 0;
    p.lastFinal = p.finalSpace;
    p.bag.push(...p.cauldron.map(entry => entry.token), ...p.overflow, ...p.held.splice(0), ...p.laidOut.splice(0), ...p.redAside.splice(0));
    p.redSaved.push(...p.redNext.splice(0));
    p.finishing = false;
    p.cauldron = [];
    p.overflow = [];
    p.status = 'waiting';
    p.stopped = p.exploded = p.protectedExplosion = p.atEnd = p.mandrakeDouble = p.blastUsed = p.gotSpaceRuby = false;
    p.blueWindow = p.highestRed = p.yellowsPlaced = p.whitesDrawn = p.money = 0;
    p.flaskReady = null;
    p.scoreChoice = null;
    p.witchRound = [];
  }
  game.round++;
  game.startSeat = (game.startSeat + 1) % game.players.length;
  beginRound(game, rng);
}

function finishGame(game: Game) {
  for (const p of game.players) {
    p.lastFinal = p.finalSpace;
    if (game.settings.witches) {
      const unused = (['bronze', 'silver', 'gold'] as const).filter(tier => !p.witchUsed[tier]).length;
      if (unused) { p.vp += unused * 2; log(game, `scored ${unused * 2} VP for unused witch pennies`, p); }
    }
  }
  game.phase = 'finished';
  game.stage = null;
  game.finishedAt = Date.now();
  const best = Math.max(...game.players.map(p => p.vp));
  let leaders = game.players.filter(p => p.vp === best);
  const far = Math.max(...leaders.map(p => p.finalSpace));
  leaders = leaders.filter(p => p.finalSpace === far);
  game.winners = leaders.map(p => p.id);
  log(game, 'The game is over!', undefined, { kind: 'finish' });
}

// Party stats: every brewer is their own side, placed by victory points; the winners (with the farthest-pot tie-break)
// share 1st. A game the table voted to stop early reports nothing.
export function result(game: Game) {
  if (game.phase !== 'finished' || game.endedEarly) return null;
  const place = (p: PlayerState) => (game.winners.includes(p.id) ? 1 : Math.max(2, 1 + game.players.filter(q => q.vp > p.vp).length));
  return { kind: 'versus' as const, mode: null, sides: game.players.map(p => ({ players: [p.id], place: place(p) })) };
}

// ---------------------------------------------------------------- automation (votes / tests)

/** Resolves everything the player is blocking with the most passive legal choice. */
export function autoResolve(game: Game, p: PlayerState, rng: Rng) {
  for (let guard = 0; guard < 40; guard++) {
    if (game.phase === 'finished') return;
    if (game.phase === 'shop' && shopTurn(game) === p.id) { buy(game, p, { items: [] }, rng); continue; }
    const decision = p.queue[0];
    if (decision) {
      const fallback: Record<string, string> = {
        skull1: 'none', mandrake1: 'no', yellow6: 'no', devil: 'none', goiter: 'normal', newt: 'no', locoE: 'none', six: 'none',
        red2: 'bag', exploded: 'accept', fortune: 'skip', blast: 'no', green2: 'skip', green4: '0', green5: 'none', purple2: '0',
        purple4: 'skip', 'bonus-shop': 'skip', rubies: 'done', gas: 'skip',
      };
      let choice = fallback[decision.kind] ?? 'skip';
      if (decision.kind === 'patient') choice = decision.options[0];
      if (decision.kind === 'essence') choice = String(decision.max);
      if (decision.kind === 'score') choice = p.scoreChoice === 'both' ? 'continue' : 'vp';
      if (decision.kind === 'fortune') choice = decision.card === 'choices' ? 'rubies' : decision.card === 'market' ? 'vp' : decision.card === 'sweep' ? 'yes' : 'skip';
      resolveDecision(game, p, decision.id, choice, rng);
      continue;
    }
    if (game.phase === 'brew' && p.status === 'brewing') {
      if (p.held.length) { placeHeld(game, p, p.held[0].id, rng); continue; }
      if (!p.stopped && !p.exploded && (p.cauldron.length || p.held.length)) { stopBrewing(game, p, rng); continue; }
      if (!p.stopped && !p.exploded && canDraw(game, p)) { drawToken(game, p, rng); continue; }
      afterAction(game, p, rng);
      if (p.status === 'brewing' && !p.queue.length) { p.status = 'done'; maybeAdvance(game, rng); }
      continue;
    }
    return;
  }
}

/** Who the table is currently waiting on. */
export function waitingOn(game: Game): string[] {
  if (game.phase === 'finished') return [];
  if (game.phase === 'shop') return game.shopOrder.slice(0, 1);
  if (game.phase === 'brew') return game.players.filter(p => p.status === 'brewing').map(p => p.id);
  return game.players.filter(p => p.queue.length).map(p => p.id);
}

export const bookText = (game: Game) => {
  const b = game.settings.books;
  const moth = b.black === 0 ? `black:0:${game.players.length === 2 ? 2 : 3}` : `black:${b.black}`;
  return [
    ['orange', BOOK_TEXT.orange], ['blue', BOOK_TEXT[`blue:${b.blue}`]], ['red', BOOK_TEXT[`red:${b.red}`]],
    ['yellow', BOOK_TEXT[`yellow:${b.yellow}`]], ['green', BOOK_TEXT[`green:${b.green}`]], ['purple', BOOK_TEXT[`purple:${b.purple}`]],
    ['black', BOOK_TEXT[moth]], ...(b.loco ? [['loco', BOOK_TEXT[`loco:${b.loco}`]]] : []),
  ] as [Color, string][];
};
