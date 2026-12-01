import { getLegalActions, bonuses, score } from '../../src/engine.js';

const COLORS = ['black', 'white', 'red', 'blue', 'green'];

function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const makeRng = mulberry;

function need(state, pid, card) {
  const me = state.players.find(p => p.id === pid), b = bonuses(state, pid), n = {};
  let total = 0;
  for (const c of COLORS) { n[c] = Math.max(0, card.cost[c] - b[c] - me.tokens[c]); total += n[c]; }
  return { n, total };
}

export function chooseAction(state, pid, rng) {
  const legal = getLegalActions(state, pid);
  if (!legal.length) return null;
  const me = state.players.find(p => p.id === pid), defs = state.cardDefinitions;
  const held = Object.values(me.tokens).reduce((a, b) => a + b, 0);
  if (state.phase === 'chooseNoble') return legal[0];
  const b = bonuses(state, pid);
  const wanted = [...state.market[1], ...state.market[2], ...state.market[3], ...me.reserved].filter(Boolean).map(id => defs[id]);
  let target = null, best = -1;
  for (const card of wanted) {
    const { total } = need(state, pid, card);
    const v = (card.points + 1.2) / (total + 1.5) + (b[card.bonus] < 4 ? 0.12 : 0);
    if (v > best) { best = v; target = card; }
  }
  const tNeed = target ? need(state, pid, target).n : {};
  const noblePull = c => state.nobles.reduce((s, id) => s + Math.max(0, (state.nobleDefinitions[id].requirement[c] ?? 0) - b[c] > 0 ? 1 : 0), 0);
  if (state.phase === 'returnTokens') {
    let pick = legal[0], bestScore = -Infinity;
    for (const a of legal) {
      let s = 0;
      for (const c of [...COLORS, 'gold']) s -= a.tokens[c] * ((c === 'gold' ? 4 : 0) + (tNeed[c] ?? 0) * 3 + 0.5) ;
      s += rng() * 0.2;
      if (s > bestScore) { bestScore = s; pick = a; }
    }
    return pick;
  }
  let pick = legal[0], bestScore = -Infinity;
  const late = state.turn > 90;
  for (const a of legal) {
    let s = rng() * 0.6;
    if (a.type === 'buy') {
      const c = defs[a.cardId];
      s += 50 + c.points * 14 + (b[c.bonus] < 3 ? 4 : 0) + c.tier * 2 + noblePull(c.bonus) * 1.5;
      if (c.points === 0 && state.turn > 20 && late) s += 10;
    } else if (a.type === 'take') {
      for (const c of a.colors) s += (tNeed[c] ?? 0) > 0 ? 4 : 0.8 + noblePull(c) * 0.3;
      s -= Math.max(0, held + a.colors.length - 10) * 2.5;
    } else if (a.type === 'takeDouble') {
      s += (tNeed[a.color] ?? 0) >= 2 ? 6 : 0.4;
      s -= Math.max(0, held + 2 - 10) * 2.5;
    } else if (a.type === 'reserve') {
      const c = a.cardId ? defs[a.cardId] : null;
      s += state.bank.gold > 0 && me.reserved.length < 2 ? 1.6 : -2;
      if (c && c.points >= 3) s += 2.5;
      if (held >= 9) s -= 3;
      if (a.tier) s -= 1;
    }
    if (s > bestScore) { bestScore = s; pick = a; }
  }
  return pick;
}

export const leader = (state, pid) => score(state, pid);
