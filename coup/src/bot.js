// Bots decide from public state plus their own hand, and answer through the same `act` path as humans.
import { ACTIONS, ROLES } from './engine.js';

const ERR = { normal: 0.22, hard: 0.03 };
const KEEP = { Duke: 5, Captain: 4, Assassin: 4, Contessa: 3, Ambassador: 2 };
const alive = (p) => p.cards.some((c) => !c.revealed);
const hidden = (p) => p.cards.filter((c) => !c.revealed);
const pick = (a, rng) => a[Math.floor(rng() * a.length)];

const claimOf = (s) => {
  const p = s.pending;
  return s.phase === 'block-response' ? { claimant: p.block.id, role: p.block.role } : { claimant: p.actor, role: ACTIONS[p.action].role };
};
const blockersOf = (s) => {
  const p = s.pending;
  return s.players.filter((x) => alive(x) && x.id !== p.actor && (!ACTIONS[p.action].target || x.id === p.target));
};
const respondersOf = (s) => {
  const p = s.pending, skip = s.phase === 'block-response' ? p.block.id : p.actor;
  return s.players.filter((x) => alive(x) && x.id !== skip);
};

// Ids of every player the engine is currently waiting on.
function waiting(s) {
  switch (s.phase) {
    case 'turn': return [s.players[s.turn].id];
    case 'loss': return [s.loss.id];
    case 'prove': return [s.pending.challenge.claimant];
    case 'exchange': return [s.exchange.id];
    case 'select': return s.players.filter((p) => !s.selections[p.id]).map((p) => p.id);
    case 'respond': case 'block-response': return respondersOf(s).filter((p) => !s.pending.passed.includes(p.id)).map((p) => p.id);
    case 'block': return blockersOf(s).filter((p) => !s.pending.passed.includes(p.id)).map((p) => p.id);
    default: return [];
  }
}

export function botToMove(s) {
  return s.players.findIndex((p) => p.bot && waiting(s).includes(p.id));
}

// Chance that someone holds a given role, from the copies I can't account for among the cards I can't see.
function chanceHas(s, me, role) {
  const mine = hidden(me).filter((c) => c.role === role).length;
  const shown = s.players.reduce((n, p) => n + p.cards.filter((c) => c.revealed && c.role === role).length, 0);
  const unseenCopies = 3 - mine - shown;
  if (unseenCopies <= 0) return 0;
  const totalShown = s.players.reduce((n, p) => n + p.cards.filter((c) => c.revealed).length, 0);
  const unknown = Math.max(unseenCopies, 15 - hidden(me).length - totalShown);
  return 1 - (1 - unseenCopies / unknown) ** 2;
}

function turnOptions(s, me) {
  const targets = s.players.filter((p) => p.id !== me.id && alive(p));
  const has = (r) => hidden(me).some((c) => c.role === r);
  const rich = [...targets].sort((a, b) => b.coins - a.coins || hidden(b).length - hidden(a).length);
  const strong = [...targets].sort((a, b) => hidden(b).length - hidden(a).length || b.coins - a.coins);
  const opts = [];
  const add = (action, score, target) => opts.push({ a: { type: 'action', action, ...(target ? { target: target.id } : {}) }, score });
  if (me.coins >= 10) { add('coup', 100, strong[0]); strong.slice(1).forEach((t) => add('coup', 50, t)); return opts; }
  if (me.coins >= 7) add('coup', 90, strong[0]);
  if (me.coins >= 3 && has('Assassin')) add('assassinate', 80, strong[0]);
  if (has('Captain') && rich[0].coins >= 2) add('steal', 70, rich[0]);
  if (has('Duke')) add('tax', 75);
  else add('tax', 45);
  if (has('Ambassador')) add('exchange', 40);
  add('income', 30);
  add('aid', 35);
  if (me.coins >= 7) strong.slice(1).forEach((t) => add('coup', 20, t));
  if (me.coins >= 3 && !has('Assassin') && me.coins >= 5) add('assassinate', 25, strong[0]);
  if (!has('Captain') && rich[0].coins >= 3 && me.coins < 7) add('steal', 28, rich[0]);
  return opts;
}

function challengeOptions(s, me) {
  const { claimant, role } = claimOf(s), p = s.pending;
  const chance = chanceHas(s, me, role);
  const targetedAtMe = p.target === me.id && (p.action === 'assassinate' || s.phase === 'block-response');
  const myAction = p.actor === me.id;
  let limit = 0.25;
  if (hidden(me).length === 1 && p.action === 'assassinate' && s.phase === 'respond' && p.target === me.id) limit = 0.7;
  else if (targetedAtMe) limit = 0.4;
  else if (myAction && p.paid) limit = 0.4;
  if (p.action === 'assassinate' && p.target === me.id && s.phase === 'respond' && hidden(me).some((c) => c.role === 'Contessa')) limit = Math.min(limit, 0.1);
  if (chance === 0 && claimant !== me.id) limit = 1;
  const good = chance < limit;
  return [{ a: { type: good ? 'challenge' : 'pass' }, score: 1 }, { a: { type: good ? 'pass' : 'challenge' }, score: 0 }];
}

function blockOptions(s, me) {
  const p = s.pending, def = ACTIONS[p.action], opts = [];
  const real = def.blocks.find((r) => hidden(me).some((c) => c.role === r));
  const lastLife = hidden(me).length === 1;
  const hit = p.target === me.id;
  let block = null;
  if (real) block = real;
  else if (hit && lastLife && p.action === 'assassinate') block = 'Contessa';
  else if (hit && lastLife && p.action === 'steal' && me.coins >= 2 && chanceHas(s, me, 'Captain') < 0.5) block = 'Captain';
  if (block) {
    opts.push({ a: { type: 'block', role: block }, score: 2 });
    opts.push({ a: { type: 'pass' }, score: 1 });
  } else {
    opts.push({ a: { type: 'pass' }, score: 2 });
    for (const r of def.blocks) opts.push({ a: { type: 'block', role: r }, score: 0 });
  }
  return opts;
}

function exchangeOptions(s, me) {
  const ex = s.exchange, n = ex.count, idx = ex.pool.map((_, i) => i);
  const subsets = (arr, k) => k === 0 ? [[]] : arr.flatMap((x, i) => subsets(arr.slice(i + 1), k - 1).map((r) => [x, ...r]));
  return subsets(idx, n).map((keep) => {
    const roles = keep.map((i) => ex.pool[i]);
    const score = roles.reduce((t, r, i) => t + KEEP[r] - (roles.indexOf(r) < i ? 2.5 : 0), 0);
    return { a: { type: 'exchange', keep }, score };
  });
}

function options(s, me) {
  switch (s.phase) {
    case 'turn': return turnOptions(s, me);
    case 'respond': case 'block-response': return challengeOptions(s, me);
    case 'block': return blockOptions(s, me);
    case 'prove': {
      const role = s.pending.challenge.role, i = me.cards.findIndex((c) => !c.revealed && c.role === role);
      return i >= 0 ? [{ a: { type: 'prove', index: i }, score: 2 }, { a: { type: 'concede' }, score: 1 }] : [{ a: { type: 'concede' }, score: 1 }];
    }
    case 'loss': return me.cards.flatMap((c, i) => c.revealed ? [] : [{ a: { type: 'lose', index: i }, score: -KEEP[c.role] }]);
    case 'exchange': return exchangeOptions(s, me);
    case 'select': return ROLES.map((r) => ({ a: { type: 'select', role: r }, score: KEEP[r] + (r === 'Duke' ? 1 : 0) }));
    default: return [];
  }
}

// Returns one legal action for the bot seat. Errors are always legal, never a different kind of move.
export function botMove(s, seat, rng = Math.random) {
  const me = s.players[seat];
  const opts = options(s, me).sort((a, b) => b.score - a.score);
  if (!opts.length) throw Error('The bot has nothing to do.');
  if (opts.length > 1 && rng() < ERR[me.level]) return pick(opts.slice(1), rng).a;
  return opts[0].a;
}
