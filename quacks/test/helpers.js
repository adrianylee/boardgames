import {
  brewWitch, buy, canDraw, defaultSettings, drawToken, placeHeld, priceOf, resolveDecision, shopTurn, startGame, stopBrewing,
  useFlask, waitingOn, witchAvailable,
} from '../src/game/engine.ts';
import { shopKinds } from '../src/game/data.ts';

export function seededRandom(seed = 1) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13; state >>>= 0;
    state = (state ^ (state >>> 17)) >>> 0;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export const seats = n => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}` }));

export function newGame(n = 2, overrides = {}, rng = seededRandom(7)) {
  const settings = { ...defaultSettings(), ...overrides, books: { ...defaultSettings().books, ...(overrides.books ?? {}) } };
  return startGame(seats(n), settings, rng);
}

/** Puts exact tokens in a bag; the game draws index 0 when rng returns 0. */
export function setBag(game, p, tokens) {
  p.bag = tokens.map(([color, value]) => ({ id: ++game.nextId, color, value }));
}
export const zero = () => 0;

/** A fresh game in the brew phase with fortune side effects wiped, for deterministic rule tests. */
export function cleanBrew(n = 2, overrides = {}) {
  const game = newGame(n, overrides);
  toBrew(game);
  game.fortune = null;
  for (const p of game.players) {
    Object.assign(p, { vp: 0, rubies: 1, droplet: 0, tube: 0, flask: true, ratBonus: 0, cauldron: [], held: [], laidOut: [], queue: [] });
  }
  return game;
}

/** Advance a fresh game into the brew phase, answering fortune choices passively. */
export function toBrew(game, rng = zero) {
  for (let i = 0; i < 20 && game.phase !== 'brew'; i++) {
    for (const p of game.players) {
      const d = p.queue[0];
      if (!d) continue;
      const choice = d.kind === 'patient' ? d.options[0] : d.kind === 'fortune'
        ? (d.card === 'choices' ? 'rubies' : d.card === 'market' ? 'vp' : 'skip') : 'skip';
      resolveDecision(game, p, d.id, choice, rng);
    }
  }
  return game;
}

/** A random but legal bot used to fuzz complete games. */
export function botStep(game, rng) {
  const ids = waitingOn(game);
  if (!ids.length) return false;
  const chosen = ids[Math.floor(rng() * ids.length)];
  const p = game.players.find(entry => entry.id === chosen);
  const d = p.queue[0];
  if (game.phase === 'shop' && shopTurn(game) === p.id) {
    const kinds = shopKinds(game.settings.books).filter(kind => (game.supply[`${kind.color}:${kind.value}`] ?? 0) > 0 &&
      (kind.color !== 'yellow' || game.round >= 2) && (kind.color !== 'purple' || game.round >= 3));
    let budget = p.money;
    const items = [];
    for (let i = 0; i < 2 && kinds.length; i++) {
      const kind = kinds[Math.floor(rng() * kinds.length)];
      const price = priceOf(game, kind.color, kind.value);
      if (price <= budget && !items.some(item => item.color === kind.color)) { items.push({ color: kind.color, value: kind.value }); budget -= price; }
    }
    const witch = ['b-double', 'b-ruby', 'b-copy'].find(id => witchAvailable(game, p, id) && rng() < .3);
    buy(game, p, { items, witch }, rng);
    return true;
  }
  if (d) {
    resolveDecision(game, p, d.id, botChoice(game, p, d, rng), rng, d.kind === 'bonus-shop' ? { items: [] } : undefined);
    return true;
  }
  if (game.phase === 'brew' && p.status === 'brewing') {
    if (p.held.length && rng() < .5) { placeHeld(game, p, p.held[0].id, rng); return true; }
    const last = p.cauldron.at(-1);
    if (last && p.flaskReady === last.token.id && p.flask && rng() < .5) { useFlask(game, p); return true; }
    if (witchAvailable(game, p, 's-six') && rng() < .05 && p.bag.length) { brewWitch(game, p, 's-six', rng); return true; }
    if (witchAvailable(game, p, 's-whites') && rng() < .05 && p.cauldron.some(e => e.token.color === 'white')) { brewWitch(game, p, 's-whites', rng); return true; }
    const risk = p.cauldron.filter(e => e.token.color === 'white').reduce((s, e) => s + e.token.value, 0);
    if (canDraw(game, p) && (p.cauldron.length < 2 || rng() > risk / 10)) { drawToken(game, p, rng); return true; }
    stopBrewing(game, p, rng);
    return true;
  }
  throw new Error(`Bot stuck: ${p.id} in ${game.phase}/${game.stage} status ${p.status}`);
}

function botChoice(game, p, d, rng) {
  const coin = () => rng() < .5;
  switch (d.kind) {
    case 'skull1': case 'six': return coin() && d.tokens.length ? String(d.tokens[0].id) : 'none';
    case 'mandrake1': case 'yellow6': case 'newt': case 'blast': return coin() ? 'yes' : 'no';
    case 'devil': return ['double', 'return', 'none'][Math.floor(rng() * 3)];
    case 'goiter': return coin() ? 'ruby' : 'normal';
    case 'locoE': {
      const options = p.cauldron.filter(e => e.token.color !== 'white');
      return options.length && coin() ? String(options[0].token.id) : 'none';
    }
    case 'red2': return ['place', 'save', 'bag'][Math.floor(rng() * 3)];
    case 'exploded': return coin() ? 'flask' : 'accept';
    case 'patient': return d.options[0];
    case 'fortune':
      if (d.card === 'choices') return coin() ? 'rubies' : 'black:1';
      if (d.card === 'market') return coin() ? 'vp' : 'ruby';
      if (d.card === 'sweep') return 'yes';
      return 'skip';
    case 'essence': return String(Math.floor(rng() * (d.max + 1)));
    case 'gas': return 'skip';
    case 'green2': return d.value === 1 ? 'orange:1' : d.value === 2 ? 'blue:1' : 'purple:1';
    case 'green4': return String(Math.min(d.count, p.rubies));
    case 'green5': {
      const options = p.cauldron.filter(e => e.token.value <= d.maxValue && e.token.color !== 'loco');
      return options.length && coin() ? String(options[0].token.id) : 'none';
    }
    case 'purple2': return String(Math.min(d.count, 3));
    case 'purple4': {
      const t = p.cauldron.find(e => ['green', 'blue', 'red', 'yellow'].includes(e.token.color) && e.token.value === 1);
      return t && (game.supply[`${t.token.color}:2`] ?? 0) > 0 ? `${t.token.id}>2` : 'skip';
    }
    case 'bonus-shop': return 'buy';
    case 'score': {
      const gold = ['g-colors', 'g-rubies', 'g-dump', 'g-cheap'].find(id => witchAvailable(game, p, id));
      if (gold && coin()) return gold;
      return p.scoreChoice === 'both' ? 'continue' : coin() ? 'vp' : 'shop';
    }
    case 'rubies':
      if (game.round === 9) return p.rubies >= 2 ? 'vp' : 'done';
      if (!p.flask && p.rubies >= 2) return 'flask';
      return p.rubies >= 2 && coin() ? 'droplet' : 'done';
    default: return 'skip';
  }
}

export function playOut(game, rng, limit = 20000) {
  let steps = 0;
  while (game.phase !== 'finished') {
    if (++steps > limit) throw new Error(`Game did not finish (round ${game.round}, phase ${game.phase}/${game.stage}).`);
    botStep(game, rng);
  }
  return steps;
}
