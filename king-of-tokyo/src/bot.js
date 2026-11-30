// Server-side bots. A bot reads the same public state a seated player sees (never the deck) and answers through
// the ordinary act() path, so every move is validated by the engine like a human's.
// Each decision builds its options ranked best first; a bot errs with probability ERR[level] by taking a lower one.
import { CARD } from './cards.js';
import { waitingOn, priceFor, rollsLeft } from './engine.js';

export const ERR = { normal: 0.22, hard: 0.03 };

const byId = (s, id) => s.players.find((p) => p.id === id);
const rank = (items) => items.filter(([score]) => score > -5).sort((a, b) => b[0] - a[0]).map(([, a]) => a);
const choose = (opts, err, rng) => (opts.length > 1 && rng() < err ? opts[1 + Math.floor(rng() * (opts.length - 1))] : opts[0]);

// Who must act now, as a player id, or null. During a Psychic Probe window the bot on the clock only resolves after it closes.
export function botToMove(s, now = Date.now()) {
  if (s.phase === 'lobby' || s.phase === 'over') return null;
  const bot = (id) => (byId(s, id)?.bot ? id : null);
  if (s.window) return s.window.ids.find(bot) ?? (now >= s.window.until ? bot(waitingOn(s)) : null);
  return bot(waitingOn(s));
}

const KEEP = {
  'extra-head': 9, 'nova-breath': 7, 'acid-attack': 7, 'giant-brain': 6, 'even-bigger': 6, 'armor-plating': 6, 'spiked-tail': 6,
  'alpha-monster': 6, urbavore: 6, 'dedicated-news-team': 6, 'friend-of-children': 5, camouflage: 5, 'fire-breathing': 5, burrowing: 5,
  'poison-spit': 5, 'shrink-ray': 5, jets: 5, cannibalistic: 5, 'energy-hoarder': 4, 'solar-powered': 4, herbivore: 4, 'rapid-healing': 4,
  regeneration: 4, 'eater-of-the-dead': 4, opportunist: 4, 'herd-culler': 4, stretchy: 4, telepath: 4, 'complete-destruction': 4,
  omnivore: 4, 'freeze-time': 4, mimic: 4, 'it-has-a-child': 4, 'reflective-hide': 4, 'intimidating-roar': 4, 'super-jump': 4, wings: 4,
  'parasitic-tentacles': 3, 'made-in-a-lab': 3, 'plot-twist': 3, 'smoke-cloud': 3, gourmet: 3, 'poison-quills': 3, 'rooting-for-the-underdog': 3,
  'throw-a-tanker': 3, 'thunder-stomp': 3, 'monster-batteries': 3, 'sleep-walker': 3, 'background-dweller': 3, 'were-only-making-it-stronger': 3,
  metamorph: 2, 'monster-sidekick': 2, 'psychic-probe': 2, 'healing-ray': 1, 'unstable-dna': 1
};
const TILE_SCORE = {
  devious: 6, eternal: 5, tireless: 4, skulking: 3, 'final-roar': 2, underdog: 4, barbs: 5, 'poison-spit': 4,
  'full-regeneration': 5, 'have-it-all': 5, 'evil-lair': 4, 'sonic-boomer': 6, cyberbrain: 8, fluxling: 4, 'widespread-panic': 7, 'defender-of-tokyo': 5,
  skybeam: 5, starburst: 5, 'antimatter-beam': 7, 'final-push': 5
};

// What a card is worth to this monster before its price. Cards that hurt the buyer are worthless unless there is health to spare.
function worth(p, id) {
  const c = CARD[id], hp = p.hp, n = p.cards.length;
  if (c.kind === 'keep') return (KEEP[id] ?? 2) * (p.cards.includes(id) && id !== 'extra-head' ? 0.5 : 1);
  const safe = (need, v) => (hp > need ? v : -9);
  switch (id) {
    case 'apartment-building': return 5;
    case 'commuter-train': return 4;
    case 'corner-store': return 2.5;
    case 'skyscraper': case 'amusement-park': return 6.5;
    case 'drop-from-high-altitude': return p.location ? 4 : 5;
    case 'energize': return 2;
    case 'evacuation-orders': return 5.5;
    case 'fire-blast': return 4.5;
    case 'gas-refinery': return 6.5;
    case 'heal': return hp <= 7 ? 4 : 0;
    case 'jet-fighters': return safe(7, 5.5);
    case 'tanks': return safe(6, 5.5);
    case 'national-guard': return safe(4, 3);
    case 'nuclear-power-plant': return hp < 9 ? 7 : 6;
    case 'vast-storm': return 4;
    case 'army': return safe(n + 3, n * 1.2);
    case 'frenzy': return 5;
    default: return -9;
  }
}
const net = (s, p, id) => worth(p, id) - priceFor(s, p.id, id) * 0.55;
const BUY_AT = 0.8;

// Both rolls of one step must agree, so a roll-phase mistake is drawn from the state, not from the caller's rng.
function stepRng(s) {
  let a = (Math.imul(s.seq + 1, 2654435761) ^ Math.imul(s.rolls + 7, 40503) ^ s.dice.join('').length) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}

// Dice worth holding: claws, energy, hearts when hurt and outside Tokyo, and numbers that already pair up.
function keepSet(s, p) {
  const count = (f) => s.dice.filter((x) => x === f).length;
  return new Set(s.dice.flatMap((f, i) => {
    if (f === 'claw' || f === 'energy') return [i];
    if (f === 'heart') return !p.location && p.hp < 10 ? [i] : [];
    return count(f) >= 2 ? [i] : [];
  }));
}

function rollMove(s, p, err) {
  if (!s.rolls) return { type: 'roll' };
  const r = stepRng(s);
  let keep = keepSet(s, p), stop = !rollsLeft(s) || keep.size === s.dice.length;
  if (r() < err) {
    if (r() < 0.5) stop = true;
    else { keep = new Set(s.dice.flatMap((_, i) => (r() < 0.5 ? [i] : []))); if (keep.size === s.dice.length) keep.delete(0); stop = !rollsLeft(s); }
  }
  if (stop) return { type: 'resolve' };
  const off = s.dice.findIndex((_, i) => s.locked[i] !== keep.has(i));
  return off >= 0 ? { type: 'lock', index: off } : { type: 'roll' };
}

function answer(s, p, pr) {
  switch (pr.kind) {
    case 'tile': return [...pr.options.map((id) => [TILE_SCORE[id] ?? 2, { type: 'tile', id }]), [0.5, { type: 'skipTile' }]];
    case 'yield': {
      const stay = p.hp - (pr.jets ? pr.damage : 0) - 5 + (p.stars >= 15 ? 2 : 0);
      return [[stay, { type: 'yield', leave: false }], [-stay, { type: 'yield', leave: true }]];
    }
    case 'react': {
      const d = pr.damage, deadly = d >= p.hp;
      return [[0.5, { type: 'react', use: null }],
        ...pr.options.map((use) => [use === 'wings' ? (deadly || d >= 3 ? 3 : 0.4) : (deadly || (d >= 2 && p.hp <= 4) ? 2 : 0.3), { type: 'react', use }])];
    }
    case 'hearts': {
      const poison = Math.min(pr.poison, pr.hearts), shrink = Math.min(pr.shrink, pr.hearts - poison);
      return [[2, { type: 'hearts', poison, shrink, heal: {} }], [1, { type: 'hearts', poison: 0, shrink: 0, heal: {} }]];
    }
    case 'mimic': case 'fluxling': return pr.options.map((o) => [worth(p, o.card), { type: pr.kind, owner: o.owner, card: o.card }]);
    case 'batteries': { const best = Math.min(pr.max, 4); return [[2, { type: 'batteries', amount: best }], [1, { type: 'batteries', amount: Math.floor(best / 2) }], [0, { type: 'batteries', amount: 0 }]]; }
    case 'metamorph': return [[2, { type: 'metamorph', ids: [] }], [1, { type: 'metamorph', ids: [pr.options[0]] }]];
    case 'opportunist': return [[net(s, p, pr.card), { type: 'opportunist', buy: true }], [BUY_AT, { type: 'opportunist', buy: false }]];
    case 'unstableDna': return [...pr.options.map((card) => [worth(p, card) - 1, { type: 'unstableDna', card }]), [1.5, { type: 'unstableDna', card: null }]];
    case 'freezeTime': return [[2, { type: 'freezeTime', take: true }], [1, { type: 'freezeTime', take: false }]];
    default: throw Error('Unknown prompt ' + pr.kind);
  }
}

function buyMove(s, p) {
  const items = [[BUY_AT, { type: 'end' }]];
  for (const id of new Set(s.market)) if (priceFor(s, p.id, id) <= p.energy) items.push([net(s, p, id), { type: 'buy', id }]);
  if (p.energy >= 8) items.push([BUY_AT + 0.1, { type: 'sweep' }]);
  if (p.cards.includes('rapid-healing') && p.hp < 10 && p.hp <= 6 && p.energy >= 4) items.push([1, { type: 'rapidHeal' }]);
  if (p.cards.includes('sleep-walker') && p.energy >= 9) items.push([BUY_AT + 0.05, { type: 'sleepWalker' }]);
  return items;
}

// One action for bot `id`, chosen from the public state. Never mutates `s`.
export function botMove(s, id, rng = Math.random) {
  const p = byId(s, id), err = ERR[p.level] ?? ERR.normal;
  if (s.window) return { type: s.window.ids.includes(id) ? 'pass' : 'resolve' };
  if (s.prompt) return choose(rank(answer(s, p, s.prompt)), err, rng);
  if (s.phase === 'roll') return rollMove(s, p, err);
  if (s.phase === 'buy') return choose(rank(buyMove(s, p)), err, rng);
  throw Error('Nothing for a bot to do in phase ' + s.phase);
}

// The least risky legal answer, used only if botMove ever throws or proposes something the engine refuses.
export function safeMove(s, id) {
  const pr = s.prompt;
  if (s.window) return { type: s.window.ids.includes(id) ? 'pass' : 'resolve' };
  if (pr) {
    const quiet = { tile: { type: 'skipTile' }, yield: { type: 'yield', leave: true }, react: { type: 'react', use: null }, hearts: { type: 'hearts', heal: {} },
      batteries: { type: 'batteries', amount: 0 }, metamorph: { type: 'metamorph', ids: [] }, opportunist: { type: 'opportunist', buy: false },
      unstableDna: { type: 'unstableDna', card: null }, freezeTime: { type: 'freezeTime', take: false } }[pr.kind];
    return quiet ?? { type: pr.kind, owner: pr.options[0].owner, card: pr.options[0].card };
  }
  return s.phase === 'roll' ? (s.rolls ? { type: 'resolve' } : { type: 'roll' }) : { type: 'end' };
}
