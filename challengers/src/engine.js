// Rules engine for the Sandcastle Open tournament (a retheme of a capture-the-flag deck-building tournament).
// Pure functions over plain JSON state. Every random draw uses the seeded generator kept in the state.
import { BEACH } from '../public/mechanics-beach.js';
import { BASE } from '../public/mechanics-base.js';
import { STARTERS, ROBOT, PLAN, TROPHY_FANS } from '../public/mechanics-extra.js';
import { TRAINERS } from '../public/mechanics-trainers.js';

const fail = (m) => { throw Error(m); };
export const SEATS = 6;
export const SIX_SETS = { beach: ['U', 'B', 'C', 'M', 'T', 'F'], base: ['K', 'V', 'P', 'H', 'O', 'W'] };
export const BASICS = ['R', 'Y'];

// ---------- card definitions ----------
export const DEFS = {};
for (const [id, set, lvl, pow, copies, fx] of [...BEACH, ...BASE, ...STARTERS, ...ROBOT]) DEFS[id] = { id, set, lvl, pow, copies, fx: fx || null };
const groupOf = (d) => (d.fx?.k === 'sharesSeatWithSame' || d.id === 'S-1' ? 'newcomer' : d.id);
const isWild = (d) => d.set === 'R';
const hasSet = (d, set) => d.set === set || (isWild(d) && set !== 'S' && set !== 'X');

// ---------- trainers ----------
const TRAINER = Object.fromEntries(TRAINERS.map((t) => [t.id, t]));
const trainerOf = (s, pi) => TRAINER[s.players[pi].trainer?.id] ?? null;
const rule = (s, pi, k) => trainerOf(s, pi)?.rules.find((r) => r.k === k);

// ---------- rng ----------
function rand(s) { let t = (s.rng = (s.rng + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------- setup ----------
// players: [{ id, name, bot? }]; a bot is a lobby seat the table plays for itself with a Robo-Crab deck, but who ranks and wins trophies like a person. opts: { basic: 'R'|'Y', sets: [5 set keys], robotLevel: 1..5, trainers: boolean }
export function createGame({ players, opts = {}, seed = 1 }) {
  if (!players?.length || players.length > 8) fail('Sandcastle Open is for 1 to 8 players.');
  const s = { v: 1, rng: seed | 0, opts: normalizeOpts(opts), inst: {}, next: 1, players: [], piles: {}, round: 0, phase: 'deck', log: [], seq: 0 };
  const mk = (def) => { const u = s.next++; s.inst[u] = def; return u; };
  // level piles from the basic set plus the five chosen sets
  for (const L of ['A', 'B', 'C']) s.piles[L] = { draw: [], discard: [] };
  for (const d of Object.values(DEFS)) {
    if (d.lvl === 'S' || d.lvl === 'X' || d.lvl === 'R') continue;
    if (d.set !== s.opts.basic && !s.opts.sets.includes(d.set)) continue;
    for (let i = 0; i < d.copies; i++) s.piles[d.lvl].draw.push(mk(d.id));
  }
  for (const L of ['A', 'B', 'C']) shuffle(s, s.piles[L].draw);
  players.forEach((p, i) => {
    const base = { id: p.id, name: p.name, fans: 0, trophies: [], lostPrev: false, wins: 0 };
    s.players.push(p.bot ? { ...base, robot: false, bot: true, deck: robotDeck(s).map(mk) } : { ...base, robot: false, deck: STARTER_LIST(i).map(mk) });
  });
  const seated = s.players.length;
  // The filler Robo-Crab takes the odd seat (and is the opponent in a solo game); it never ranks or wins trophies.
  if (seated % 2 === 1) s.players.push({ id: 'robot', name: 'Robo-Crab', robot: true, deck: robotDeck(s).map(mk), fans: 0, trophies: [], lostPrev: false, wins: 0 });
  s.mode = seated === 1 ? 'solo' : seated === 2 ? 'duel' : 'tournament';
  s.schedule = makeSchedule(s.players.length, s);
  // one face-down trophy stack per beach: a trophy per round, fans drawn from that round's pool
  s.beaches = s.players.length / 2;
  s.trophyStacks = Array.from({ length: s.beaches }, () => []);
  for (let r = 1; r <= 7; r++) {
    const pool = shuffle(s, [...TROPHY_FANS[r]]);
    for (let b = 0; b < s.beaches; b++) s.trophyStacks[b].push({ r, fans: pool[b % pool.length] });
  }
  if (s.opts.trainers) {
    // solo picks from all 16; 2 to 5 players are dealt 3 each, 6 to 8 are dealt 2 each
    const pile = shuffle(s, TRAINERS.map((t) => t.id)), n = seated === 1 ? pile.length : seated <= 5 ? 3 : 2;
    for (const p of s.players) if (!plays(p)) p.offer = pile.splice(0, n);
  }
  startRound(s);
  return s;
}
// A robot's fixed deck, stronger with each robotLevel. Every robot draws its own cards from the Robo-Crab pool.
function robotDeck(s) {
  const deck = ['X-1', 'X-2', 'X-3', 'X-4', 'X-5', 'X-5', 'X-5', 'X-5'];
  const rcards = shuffle(s, ROBOT.filter((r) => r[2] === 'R').map((r) => r[0]));
  const lvl = s.opts.robotLevel;
  if (lvl >= 2) deck[0] = rcards.pop();
  if (lvl >= 3) deck[1] = rcards.pop();
  if (lvl >= 4) deck[2] = rcards.pop();
  if (lvl >= 5) deck.splice(3, 1, rcards.pop(), rcards.pop());
  if (s.opts.trainers) deck.push('X-5');
  return deck;
}
const STARTER_LIST = (i) => STARTERS.flatMap(([id, , , , copies]) => Array(copies).fill(id));

export function normalizeOpts(o) {
  const basic = BASICS.includes(o.basic) ? o.basic : 'R';
  const all = [...SIX_SETS.beach, ...SIX_SETS.base];
  let sets = Array.isArray(o.sets) ? [...new Set(o.sets.filter((x) => all.includes(x)))] : [];
  if (sets.length !== 5) sets = SIX_SETS.beach.filter((x) => x !== 'F');
  const robotLevel = Math.max(1, Math.min(5, o.robotLevel | 0 || 1));
  return { basic, sets, robotLevel, trainers: o.trainers === true };
}

// Round-robin pairings (circle method) repeated over the 7 rounds.
function makeSchedule(n, s) {
  const order = shuffle(s, [...Array(n).keys()]);
  const rounds = [];
  for (let r = 0; r < 7; r++) {
    const k = r % (n - 1 || 1), arr = [order[0], ...rotate(order.slice(1), k)], pairs = [];
    for (let i = 0; i < n / 2; i++) pairs.push([arr[i], arr[n - 1 - i]]);
    rounds.push(pairs);
  }
  return rounds;
}
const rotate = (a, k) => a.map((_, i) => a[(i + k) % a.length]);

function log(s, msg, m) { s.log.unshift({ n: ++s.seq, msg, m: m ?? null }); if (s.log.length > 80) s.log.length = 80; }
const nm = (s, pi) => s.players[pi].name;

// ---------- deck phase ----------
function startRound(s) {
  s.round++;
  s.phase = 'deck';
  s.matches = [];
  s.dp = {};
  s.players.forEach((p, i) => {
    if (plays(p)) return;
    s.dp[i] = { stage: p.offer ? 'trainer' : 'option', opt: null, drawn: [], picked: [], redrawn: false, queue: [], prompt: null };
    if (p.trainer) p.trainer.used = false;
    const consolation = rule(s, i, 'roundFansIfLostPrevious');
    if (consolation && p.lostPrev) p.fans += consolation.v;
  });
  log(s, `Round ${s.round} begins. Build your deck.`);
}
function startFinalPrep(s) {
  s.phase = 'finalprep';
  const [a, b] = finalists(s);
  s.final = { a, b };
  for (const p of s.players) if (p.trainer) p.trainer.used = false;
  const prep = (i) => ({ stage: s.players[i].bot ? 'ready' : 'remove' });
  s.dp = { [a]: prep(a), [b]: prep(b) };
  log(s, `${nm(s, a)} and ${nm(s, b)} reach the Sunset Final.`);
  maybeStartMatches(s);
}
export const planFor = (s, r = s.round) => PLAN[r - 1];

function drawPile(s, L, n) {
  const P = s.piles[L], out = [];
  for (let i = 0; i < n; i++) {
    if (!P.draw.length) { P.draw = shuffle(s, P.discard); P.discard = []; }
    if (!P.draw.length) break;
    out.push(P.draw.shift());
  }
  return out;
}
const toTray = (s, u) => { const d = DEFS[s.inst[u]]; if (['A', 'B', 'C'].includes(d.lvl)) s.piles[d.lvl].discard.push(u); };

function deckAct(s, pi, a) {
  const D = s.dp[pi], P = s.players[pi];
  if (!D) fail('You have nothing to do in this phase.');
  if (D.prompt) {
    if (a.t !== 'answer') fail('Answer the open question first.');
    return resolvePickPrompt(s, pi, a.v);
  }
  switch (a.t) {
    case 'trainer': {
      if (D.stage !== 'trainer') fail('You already have a trainer.');
      const t = TRAINER[a.id];
      if (!t || !P.offer.includes(t.id)) fail('Pick one of your trainer cards.');
      P.trainer = { id: t.id, used: false }; delete P.offer;
      for (const r of t.rules) {
        if (r.k === 'round1Fans') P.fans += r.v;
        if (r.k === 'round1Remove') { const u = P.deck.find((x) => s.inst[x] === r.card); if (u != null) P.deck = P.deck.filter((x) => x !== u); }
      }
      D.stage = 'option';
      return;
    }
    case 'option': {
      if (D.stage !== 'option') fail('You already chose a pile.');
      const opt = planFor(s).opts[a.i | 0];
      if (!opt) fail('Pick one of the plan options.');
      D.opt = a.i | 0; D.drawn = drawPile(s, opt.lv, rule(s, pi, 'drawSize')?.n ?? 5); D.picked = []; D.stage = 'pick';
      if (opt.fans) P.fans += opt.fans;
      return;
    }
    case 'pick': {
      if (D.stage !== 'pick') fail('Draw cards first.');
      const u = a.u | 0;
      if (!D.drawn.includes(u)) fail('That card is not in your draw.');
      const need = planFor(s).opts[D.opt].n;
      if (D.picked.includes(u)) D.picked = D.picked.filter((x) => x !== u);
      else if (D.picked.length < need) D.picked.push(u);
      return;
    }
    case 'redraw': {
      if (D.stage !== 'pick') fail('Draw cards first.');
      if (D.redrawn) fail('You can redraw once per deck phase.');
      const need = planFor(s).opts[D.opt].n;
      if (D.picked.length >= need) fail('You already picked all your cards.');
      const drop = D.drawn.filter((u) => !D.picked.includes(u));
      drop.forEach((u) => toTray(s, u));
      D.drawn = [...D.picked, ...drawPile(s, planFor(s).opts[D.opt].lv, drop.length)];
      D.redrawn = true;
      return;
    }
    case 'confirm': {
      if (D.stage !== 'pick') fail('Draw cards first.');
      const need = Math.min(planFor(s).opts[D.opt].n, D.drawn.length);
      if (D.picked.length !== need) fail(`Pick ${need} card${need === 1 ? '' : 's'}.`);
      D.drawn = D.drawn.filter((u) => !D.picked.includes(u));
      P.deck.push(...D.picked);
      D.queue = D.picked.filter((u) => DEFS[s.inst[u]].fx?.k?.startsWith('whenPicked'));
      D.stage = 'whenPicked';
      return runPickQueue(s, pi);
    }
    case 'remove': {
      if (D.stage !== 'remove') fail('Finish picking first.');
      const rem = [...new Set((a.us || []).map((x) => x | 0))];
      if (!rem.every((u) => P.deck.includes(u))) fail('You can only remove cards from your deck.');
      if (P.deck.length - rem.length < 1) fail('Keep at least one card.');
      P.deck = P.deck.filter((u) => !rem.includes(u));
      rem.forEach((u) => toTray(s, u));
      D.stage = 'ready';
      return maybeStartMatches(s);
    }
    case 'unready': {
      if (D.stage !== 'ready' || s.phase === 'match') fail('Too late to change.');
      D.stage = 'remove'; return;
    }
    default: fail('Unknown action.');
  }
}

function runPickQueue(s, pi) {
  const D = s.dp[pi], P = s.players[pi];
  while (D.queue.length) {
    const u = D.queue.shift(), fx = DEFS[s.inst[u]].fx;
    switch (fx.k) {
      case 'whenPickedFans': P.fans += fx.v; break;
      case 'whenPickedExtraFromA': {
        const three = drawPile(s, 'A', fx.draw);
        if (three.length) { D.prompt = { k: 'extraFrom', from: three, src: u }; return; }
        break;
      }
      case 'whenPickedRemoveForExtra':
        if (D.drawn.length) { D.prompt = { k: 'removeForExtra', src: u, optional: true }; return; }
        break;
      case 'whenPickedRemoveSetForExtra':
        if (D.drawn.length && P.deck.filter((x) => hasSet(DEFS[s.inst[x]], fx.set) && x !== u).length >= fx.n) { D.prompt = { k: 'removeSetForExtra', src: u, set: fx.set, n: fx.n }; return; }
        break;
      case 'whenPickedMustRemovePowerMin':
        D.prompt = { k: 'mustRemove', src: u, min: fx.min }; return;
    }
  }
  D.drawn.forEach((u) => toTray(s, u)); D.drawn = [];
  D.stage = 'remove';
}

function resolvePickPrompt(s, pi, v) {
  const D = s.dp[pi], P = s.players[pi], pr = D.prompt;
  switch (pr.k) {
    case 'extraFrom': {
      const u = v | 0; if (!pr.from.includes(u)) fail('Pick one of the three cards.');
      P.deck.push(u); pr.from.filter((x) => x !== u).forEach((x) => toTray(s, x));
      if (DEFS[s.inst[u]].fx?.k?.startsWith('whenPicked')) D.queue.push(u);
      break;
    }
    case 'removeForExtra': {
      if (v == null) break;
      const { remove, pick } = v; if (!P.deck.includes(remove | 0) || !D.drawn.includes(pick | 0)) fail('Choose a deck card to remove and a drawn card to add.');
      P.deck = P.deck.filter((x) => x !== (remove | 0)); toTray(s, remove | 0);
      D.drawn = D.drawn.filter((x) => x !== (pick | 0)); P.deck.push(pick | 0);
      if (DEFS[s.inst[pick | 0]].fx?.k?.startsWith('whenPicked')) D.queue.push(pick | 0);
      break;
    }
    case 'removeSetForExtra': {
      if (v == null) break;
      const rem = (v.remove || []).map((x) => x | 0);
      if (rem.length !== pr.n || !rem.every((x) => P.deck.includes(x) && hasSet(DEFS[s.inst[x]], pr.set))) fail(`Choose ${pr.n} matching cards to remove.`);
      if (!D.drawn.includes(v.pick | 0)) fail('Choose a drawn card to add.');
      P.deck = P.deck.filter((x) => !rem.includes(x)); rem.forEach((x) => toTray(s, x));
      D.drawn = D.drawn.filter((x) => x !== (v.pick | 0)); P.deck.push(v.pick | 0);
      break;
    }
    case 'mustRemove': {
      const u = v | 0; if (!P.deck.includes(u) || DEFS[s.inst[u]].pow < pr.min) fail(`Remove a card with base power ${pr.min} or more.`);
      P.deck = P.deck.filter((x) => x !== u); toTray(s, u);
      break;
    }
  }
  D.prompt = null;
  runPickQueue(s, pi);
}

function maybeStartMatches(s) {
  if (!Object.values(s.dp).every((d) => d.stage === 'ready')) return;
  if (s.phase === 'finalprep') return startFinal(s);
  s.phase = 'match';
  s.matches = s.schedule[s.round - 1].map(([a, b], beach) => newMatch(s, a, b, beach));
  s.matches.forEach((m) => openMatch(s, m));
  runRobots(s);
}
function startFinal(s) {
  s.phase = 'final';
  s.matches = [newMatch(s, s.final.a, s.final.b, 0)];
  s.matches[0].final = true;
  openMatch(s, s.matches[0]);
  runRobots(s);
}

// ---------- matches ----------
function newMatch(s, a, b, beach) {
  const side = (pi) => ({ pi, deck: shuffle(s, [...s.players[pi].deck]), stack: [], bench: [], exhaust: [], imm: {}, atk: {}, next: [], removed: [] });
  return { id: `${s.round}-${beach}`, beach, round: s.round, sides: [side(a), side(b)], holder: null, attacker: null, prompt: null, over: null, ev: [], n: 0, cont: null };
}
const topTrophy = (s, pi) => Math.max(0, ...s.players[pi].trophies.map((t) => t.r));
function openMatch(s, m) {
  const [A, B] = m.sides.map((x) => x.pi);
  let first;
  const ta = topTrophy(s, A), tb = topTrophy(s, B);
  if (s.round > 1 && ta !== tb) first = ta > tb ? 0 : 1; else first = rand(s) < 0.5 ? 0 : 1;
  m.attacker = first; // the opener reveals with nothing to beat, then takes the flag
  ev(s, m, { t: 'open', side: first });
  m.sides.forEach((_, si) => matchStart(s, m, si));
  if (m.prompt) m.cont = { k: 'opening' }; else revealOne(s, m, true);
}
// Trainer rules that fire before the first reveal of a match.
function matchStart(s, m, si) {
  const S = m.sides[si], t = trainerOf(s, S.pi);
  for (const r of t?.rules ?? []) {
    if (r.k === 'matchStartPileToBench') { const us = drawPile(s, r.pile, 1).filter((x) => toBench(s, m, si, x)); if (us.length) ev(s, m, { t: 'bench', side: si, us }); }
    if (r.k === 'matchStartMill') for (let i = 0; i < r.n && S.deck.length; i++) toExhaust(s, m, si, S.deck.shift());
    if (r.k === 'matchStartReorder' && S.deck.length > 1 && !m.prompt) ask(s, m, si, { k: 'order', us: S.deck.slice(0, r.n), trainer: t.id });
  }
}
function ev(s, m, e) { m.ev.push({ ...e, n: ++m.n }); if (m.ev.length > 60) m.ev.splice(0, m.ev.length - 60); }
const def = (s, u) => DEFS[s.inst[u]];
const opp = (i) => 1 - i;

// --- power ---
export function cardPower(s, m, si, u) {
  const S = m.sides[si], d = def(s, u), O = m.sides[opp(si)], P = s.players[S.pi];
  const role = m.holder === si && S.stack.at(-1) === u ? 'flag' : m.attacker === si && S.stack.includes(u) ? 'attack' : 'none';
  let b = (S.imm[u] || 0) + (role === 'attack' ? S.atk[u] || 0 : 0);
  const fx = d.fx;
  if (fx && role === 'attack') {
    if (fx.k === 'atkPlusPerFanToken') b += P.fans * fx.v;
    if (fx.k === 'atkPlusPerExhaust') b += S.exhaust.length * fx.v;
    if (fx.k === 'atkPlus') b += fx.v;
    if (fx.k === 'atkPlusPerOppTrophy') b += s.players[O.pi].trophies.length * fx.v;
  }
  if (fx && role === 'flag') {
    if (fx.k === 'flagPlus') b += fx.v;
    if (fx.k === 'flagPlusPerEmptySeat') b += emptySeats(s, S) * fx.v;
    if (fx.k === 'flagPlusPerBenchSet') b += liveSeats(S).flatMap((seat) => seat.cards).filter((x) => hasSet(def(s, x), fx.set)).length * fx.v;
  }
  for (const seat of liveSeats(S)) for (const bu of seat.cards) {
    const f = def(s, bu).fx; if (!f) continue;
    if (f.k === 'benchSetAtk' && role === 'attack' && hasSet(d, f.set)) b += f.v;
    if (f.k === 'benchSetAll' && hasSet(d, f.set) && role !== 'none') b += f.v;
    if (f.k === 'benchBuffsCard' && groupOf(d) === groupOf(DEFS[f.target]) && role !== 'none') b += f.v;
    if (f.k === 'benchPowerAtk' && role === 'attack' && d.pow === f.pow) b += f.v;
    if (f.k === 'benchSetFlag' && role === 'flag' && hasSet(d, f.set)) b += f.v;
    if (f.k === 'benchPowerFlag' && role === 'flag' && d.pow === f.pow) b += f.v;
    if (f.k === 'benchAllAtk' && role === 'attack') b += f.v;
    if (f.k === 'benchPowerAll' && d.pow === f.pow && role !== 'none') b += f.v;
    if (f.k === 'benchFlagAll' && role === 'flag') b += f.v;
  }
  if (role !== 'none') for (const r of trainerOf(s, S.pi)?.rules ?? []) {
    if (r.k === 'powerPlus' && r.role === role && (r.pow == null || d.pow === r.pow) && (!r.set || hasSet(d, r.set))) b += r.v;
    if (r.k === 'collectSeat') { const kept = collected(s, S); if (kept && hasSet(d, kept.set)) b += r.v; }
  }
  if (fx?.k === 'doubleBonuses') b *= 2;
  return d.pow + b;
}
export function total(s, m, si) {
  const S = m.sides[si];
  if (!S.stack.length) return 0;
  if (m.holder === si) return cardPower(s, m, si, S.stack.at(-1));
  return S.stack.reduce((t, u) => t + cardPower(s, m, si, u), 0);
}
// A seat is { cards, span?, kind? }. kind 'chill' and 'collect' are the trainer seats closest to the player.
// Cards on a chill seat are out of the match: no effect reads them and no effect may pick them.
const seatsOf = (s, S) => rule(s, S.pi, 'benchShape')?.seats ?? SEATS;
const seatsUsed = (S) => S.bench.reduce((n, seat) => n + (seat.span || 1), 0);
const emptySeats = (s, S) => Math.max(0, seatsOf(s, S) - seatsUsed(S));
const liveSeats = (S) => S.bench.filter((seat) => seat.kind !== 'chill');
const benchCards = (S) => liveSeats(S).flatMap((seat) => seat.cards);
const BENCH_AURAS = new Set(['benchSetAtk', 'benchSetAll', 'benchBuffsCard', 'benchPowerAtk', 'benchSetFlag', 'benchPowerFlag', 'benchAllAtk', 'benchPowerAll', 'benchFlagAll']);
const hasIcon = (d) => d.set !== 'S' && d.set !== 'X';
function collected(s, S) {
  const u = S.bench.find((seat) => seat.kind === 'collect')?.cards[0], d = u == null ? null : def(s, u);
  return d && hasIcon(d) ? d : null;
}

// --- moving cards ---
function toExhaust(s, m, si, u) {
  const S = m.sides[si];
  if (def(s, u).fx?.k === 'exhaustGoesToDeckTop') { S.deck.unshift(u); return; }
  S.exhaust.push(u);
}
function takeFromBench(S, u) {
  for (const seat of S.bench) { const i = seat.cards.indexOf(u); if (i >= 0) { seat.cards.splice(i, 1); break; } }
  S.bench = S.bench.filter((seat) => seat.cards.length);
}
function removeForever(s, m, si, u) {
  const S = m.sides[si];
  S.removed.push(u);
  const P = s.players[S.pi]; P.deck = P.deck.filter((x) => x !== u);
  if (['A', 'B', 'C'].includes(def(s, u).lvl)) s.piles[def(s, u).lvl].discard.push(u);
}
// Puts one card on a bench. Returns false when the bench has no room (that side loses).
function toBench(s, m, si, u) {
  const S = m.sides[si], d = def(s, u);
  if (d.fx?.k === 'toExhaustNotBench') { toExhaust(s, m, si, u); return true; }
  const cap = rule(s, S.pi, 'benchShape')?.cap ?? Infinity;
  const seat = S.bench.find((x) => !x.kind && x.cards.length < cap && groupOf(def(s, x.cards[0])) === groupOf(d));
  if (seat) { seat.cards.push(u); return true; }
  const need = d.fx?.k === 'takesTwoSeats' ? 2 : 1;
  const chill = rule(s, S.pi, 'chillSeat'), collect = rule(s, S.pi, 'collectSeat');
  // the trainer seat is one of the player's seats, kept for the cards its rule allows
  const free = seatsOf(s, S) - (chill || collect ? 1 : 0) - S.bench.reduce((n, x) => n + (x.kind ? 0 : x.span || 1), 0);
  const roomElsewhere = free >= need;
  if (chill && need === 1) {
    const cs = S.bench.find((x) => x.kind === 'chill'), held = (cs?.cards ?? []).reduce((n, x) => n + def(s, x).pow, 0);
    // seats are filled automatically: a card that helps from the bench keeps an ordinary seat while one is free
    if (held + d.pow <= chill.max && !(roomElsewhere && BENCH_AURAS.has(d.fx?.k))) {
      if (cs) cs.cards.push(u); else S.bench.unshift({ cards: [u], kind: 'chill' });
      return true;
    }
  }
  if (collect && need === 1 && !collect.not.includes(d.set) && !S.bench.some((x) => x.kind === 'collect') && (hasIcon(d) || !roomElsewhere)) {
    S.bench.unshift({ cards: [u], kind: 'collect' });
    return true;
  }
  if (!roomElsewhere) return false;
  S.bench.push(need === 2 ? { cards: [u], span: 2 } : { cards: [u] });
  return true;
}
function lose(s, m, si, reason) {
  if (m.over) return;
  m.over = { winner: opp(si), reason };
  m.prompt = null; m.cont = null;
  ev(s, m, { t: 'over', winner: opp(si), reason });
  log(s, `${nm(s, m.sides[opp(si)].pi)} beats ${nm(s, m.sides[si].pi)}: ${reason}`, m.id);
  finishMatch(s, m);
}

// --- reveal flow ---
// The current attacker reveals one card, resolves it, and compares totals. Prompts pause the flow in m.cont.
function revealOne(s, m, opening = false) {
  if (m.over || m.prompt) return;
  const si = m.attacker, S = m.sides[si];
  if (!S.deck.length) return lose(s, m, si, opening ? 'had no cards to start the match.' : `could not reach ${total(s, m, opp(si))}.`);
  const u = S.deck.shift();
  S.stack.push(u);
  for (const nb of S.next.splice(0)) { if (nb.atk) S.atk[u] = (S.atk[u] || 0) + nb.v; else S.imm[u] = (S.imm[u] || 0) + nb.v; }
  ev(s, m, { t: 'reveal', side: si, u });
  // a defending card that collects fans per attacker
  if (!opening && m.holder != null) {
    const top = m.sides[m.holder].stack.at(-1), f = def(s, top).fx;
    if (f?.k === 'flagFansPerAttacker') { s.players[m.sides[m.holder].pi].fans += f.v; ev(s, m, { t: 'fans', side: m.holder, v: f.v }); }
  }
  m.cont = { k: 'afterImmediate', si, u, opening };
  immediate(s, m, si, u);
  if (!m.prompt) continueFlow(s, m);
}

function continueFlow(s, m) {
  while (m.cont && !m.prompt && !m.over) {
    const c = m.cont; m.cont = null;
    if (c.k === 'afterImmediate') afterImmediate(s, m, c);
    else if (c.k === 'afterFlagLoss') afterFlagLoss(s, m, c);
    else if (c.k === 'afterFlip') tryTakeFlag(s, m, c.si);
    else if (c.k === 'opening') revealOne(s, m, true);
  }
  // an attacker with nothing left to reveal loses at once
  if (!m.over && !m.prompt && m.holder != null && !m.sides[m.attacker].deck.length) lose(s, m, m.attacker, `could not reach ${total(s, m, m.holder)}.`);
}

function afterImmediate(s, m, { si, u, opening }) {
  if (m.over) return;
  const S = m.sides[si];
  if (opening) { m.holder = si; m.attacker = opp(si); ev(s, m, { t: 'flag', side: si, u, have: total(s, m, si), need: 0 }); onFlag(s, m, si, u); return; }
  if (tryTakeFlag(s, m, si)) return;
  ev(s, m, { t: 'short', side: si, u, have: total(s, m, si), need: total(s, m, opp(si)) });
  noFlagWin(s, m, si, u);
}
// The attack is compared with the flag card after every reveal and after every trainer flip.
function tryTakeFlag(s, m, si) {
  const D = opp(si), u = m.sides[si].stack.at(-1);
  if (m.over || m.holder !== D || u == null) return false;
  const have = total(s, m, si), need = total(s, m, D);
  if (have < need) return false;
  // flag changes hands: the losing side's flag-loss effect first, then its stack goes to the bench
  const lostTop = m.sides[D].stack.at(-1);
  ev(s, m, { t: 'flag', side: si, u, have, need });
  m.cont = { k: 'afterFlagLoss', si, u, D, lostTop };
  flagLoss(s, m, D, lostTop);
  return true;
}

function afterFlagLoss(s, m, { si, u, D }) {
  const Dside = m.sides[D];
  const lost = Dside.stack.splice(0).reverse();
  for (const x of lost) {
    if (Dside.goneToExhaust?.includes(x)) continue;
    if (!toBench(s, m, D, x)) return lose(s, m, D, 'ran out of bench seats.');
  }
  Dside.goneToExhaust = [];
  ev(s, m, { t: 'bench', side: D, us: lost });
  m.holder = si; m.attacker = D;
  // the attacking stack slides under the new flag card; attack-only bonuses end
  m.sides[si].atk = {};
  onFlag(s, m, si, u);
}

function onFlag(s, m, si, u) {
  const f = def(s, u).fx; if (!f) return;
  const P = s.players[m.sides[si].pi];
  if (f.k === 'onFlagFans') { P.fans += f.v; ev(s, m, { t: 'fans', side: si, v: f.v }); }
  if (f.k === 'onFlagOppMillToBench') {
    const O = m.sides[opp(si)];
    if (O.deck.length) { const x = O.deck.shift(); if (!toBench(s, m, opp(si), x)) return lose(s, m, opp(si), 'ran out of bench seats.'); ev(s, m, { t: 'bench', side: opp(si), us: [x] }); }
  }
}

function flagLoss(s, m, D, u) {
  const f = def(s, u)?.fx, S = m.sides[D];
  S.goneToExhaust = [];
  if (!f) return;
  switch (f.k) {
    case 'flagLossSelfExhaust': S.goneToExhaust.push(u); toExhaust(s, m, D, u); break;
    case 'flagLossNextPlus': S.next.push({ v: f.v, atk: true }); break;
    case 'flagLossRemoveSelfPileToExhaust': S.goneToExhaust.push(u); removeForever(s, m, D, u); drawPile(s, f.pile, 1).forEach((x) => toExhaust(s, m, D, x)); break;
    case 'flagLossSearchToTop': if (S.deck.length) ask(s, m, D, { k: 'pickCards', from: 'deck', min: 1, max: 1, fx: 'toTop', src: u }); break;
    case 'flagLossTop2SplitTopBottom': if (S.deck.length >= 2) ask(s, m, D, { k: 'split2', us: S.deck.slice(0, 2), src: u }); break;
  }
}

function noFlagWin(s, m, si, u) {
  const f = def(s, u).fx, S = m.sides[si], P = s.players[S.pi]; if (!f) return;
  switch (f.k) {
    case 'noFlagWinFans': P.fans += f.v; ev(s, m, { t: 'fans', side: si, v: f.v }); break;
    case 'noFlagWinNextPlus': S.next.push({ v: f.v }); break;
    case 'noFlagWinPileUnderDeck': drawPile(s, f.pile, 1).forEach((x) => S.deck.push(x)); break;
    case 'noFlagWinBenchLevelToTop': { const c = benchCards(S).filter((x) => def(s, x).lvl === f.lvl); if (c.length) ask(s, m, si, { k: 'pickCards', from: 'bench', filter: { lvl: f.lvl }, min: 1, max: 1, fx: 'benchToTop', src: u }); break; }
    case 'noFlagWinBenchSetToTop': { const c = benchCards(S).filter((x) => hasSet(def(s, x), f.set)); if (c.length) ask(s, m, si, { k: 'pickCards', from: 'bench', filter: { set: f.set }, min: 1, max: 1, fx: 'benchToTop', src: u }); break; }
  }
}

// Effects of a revealed card that has no timing keyword.
function immediate(s, m, si, u) {
  const d = def(s, u), f = d.fx, S = m.sides[si], O = m.sides[opp(si)], P = s.players[S.pi];
  if (!f) return;
  const bench = benchCards(S), add = (v) => { S.imm[u] = (S.imm[u] || 0) + v; };
  const fans = (v) => { P.fans += v; ev(s, m, { t: 'fans', side: si, v }); };
  switch (f.k) {
    case 'peekTopKeepOrBottom': if (S.deck.length) ask(s, m, si, { k: 'topOrBottom', u: S.deck[0], end: 'top', src: u }); break;
    case 'peekBottomTopOrBottom': if (S.deck.length) ask(s, m, si, { k: 'topOrBottom', u: S.deck.at(-1), end: 'bottom', src: u }); break;
    case 'plusPerDistinctBenchPower': add(new Set(bench.map((x) => def(s, x).pow)).size * f.v); break;
    case 'fansIfLostPrevious': if (P.lostPrev) fans(f.v); break;
    case 'fansIfSetOnBench': if (bench.some((x) => hasSet(def(s, x), f.set))) fans(f.v); break;
    case 'plusPerFiveFans': add(Math.floor(P.fans / 5) * f.v); break;
    case 'mayExhaustLowestBench': if (bench.length) { const lo = Math.min(...bench.map((x) => def(s, x).pow)); ask(s, m, si, { k: 'pickCards', from: 'bench', filter: { powEq: lo }, min: 0, max: 1, fx: 'exhaust', src: u }); } break;
    case 'plusPerBenchCardPowerMax': add(bench.filter((x) => def(s, x).pow <= f.max).length * f.v); break;
    case 'searchDeckToTop': if (S.deck.length) ask(s, m, si, { k: 'pickCards', from: 'deck', min: 1, max: 1, fx: 'toTop', src: u }); break;
    case 'searchDeckToBottom': if (S.deck.length) ask(s, m, si, { k: 'pickCards', from: 'deck', min: 1, max: 1, fx: 'toBottom', src: u }); break;
    case 'pileTopToOwnExhaust': drawPile(s, f.pile, 1).forEach((x) => toExhaust(s, m, si, x)); break;
    case 'exhaustToDeckBottom': if (S.exhaust.length) ask(s, m, si, { k: 'pickCards', from: 'exhaust', min: 1, max: 1, fx: 'exhaustToBottom', src: u }); break;
    case 'exhaustSetFromBench': if (bench.some((x) => hasSet(def(s, x), f.set))) ask(s, m, si, { k: 'pickCards', from: 'bench', filter: { set: f.set }, min: 0, max: f.n, fx: 'exhaust', src: u }); break;
    case 'top3SplitBottomTopExhaust': if (S.deck.length) ask(s, m, si, { k: 'split3', us: S.deck.slice(0, 3), src: u }); break;
    case 'benchLevelToDeckTop': if (bench.some((x) => def(s, x).lvl === f.lvl)) ask(s, m, si, { k: 'pickCards', from: 'bench', filter: { lvl: f.lvl }, min: 1, max: 1, fx: 'benchToTop', src: u }); break;
    case 'plusIfNoBenchPowerAtLeast': if (!bench.some((x) => def(s, x).pow >= f.min)) add(f.v); break;
    case 'plusPerCardOnChosenSeat': if (liveSeats(S).length) ask(s, m, si, { k: 'pickSeat', whose: 'own', fx: 'countSeat', src: u }); break;
    case 'pileTopToDeckTop': drawPile(s, f.pile, 1).forEach((x) => S.deck.unshift(x)); break;
    case 'plusIfOppExhaust': if (O.exhaust.length) add(f.v); break;
    case 'oppBenchCardToExhaust': if (benchCards(O).length) ask(s, m, si, { k: 'pickCards', from: 'oppBench', min: 1, max: 1, fx: 'oppExhaust', src: u }); break;
    case 'mayOppBenchCardToExhaust': if (benchCards(O).length) ask(s, m, si, { k: 'pickCards', from: 'oppBench', min: 0, max: 1, fx: 'oppExhaust', src: u }); break;
    case 'loseIfBenchLevel': if (bench.some((x) => def(s, x).lvl === f.lvl)) lose(s, m, si, 'revealed a card that cannot fly with a level C card on the bench.'); break;
    case 'plusIfCardBelow': if (S.stack.length > 1) add(f.v); break;
    case 'oppMillIfSetOnBench': if (bench.some((x) => hasSet(def(s, x), f.set)) && O.deck.length) toExhaust(s, m, opp(si), O.deck.shift()); break;
    case 'oppMill': if (O.deck.length) toExhaust(s, m, opp(si), O.deck.shift()); break;
    case 'mayRemoveBenchForPlus': if (bench.length) ask(s, m, si, { k: 'pickCards', from: 'bench', min: 0, max: 1, fx: 'removeForPlus', v: f.v, src: u }); break;
    case 'exhaustChosenSeat': if (liveSeats(S).length) ask(s, m, si, { k: 'pickSeat', whose: 'own', fx: 'exhaustSeat', src: u }); break;
    case 'removeBenchLevel': if (bench.some((x) => def(s, x).lvl === f.lvl)) ask(s, m, si, { k: 'pickCards', from: 'bench', filter: { lvl: f.lvl }, min: 1, max: 1, fx: 'remove', src: u }); break;
    case 'top2SplitTopBottom': if (S.deck.length >= 2) ask(s, m, si, { k: 'split2', us: S.deck.slice(0, 2), src: u }); break;
    case 'plusPerDistinctBenchSet': { const sets = new Set(); bench.forEach((x) => { const dd = def(s, x); if (isWild(dd)) [s.opts.basic, ...s.opts.sets].forEach((k) => sets.add(k)); else if (!['S', 'X'].includes(dd.set)) sets.add(dd.set); }); add(sets.size * f.v); break; }
    case 'fansIfTrophiesAtMost': if (P.trophies.length <= f.max) fans(f.v); break;
    case 'plusIfNoBenchSet': if (!bench.some((x) => hasSet(def(s, x), f.set))) add(f.v); break;
    case 'plusIfBenchPowerExact': if (bench.some((x) => def(s, x).pow === f.pow)) add(f.v); break;
    case 'plusPerBenchPowerExact': add(bench.filter((x) => def(s, x).pow === f.pow).length * f.v); break;
    case 'mayExhaustBenchPowerMax': if (bench.some((x) => def(s, x).pow <= f.max)) ask(s, m, si, { k: 'pickCards', from: 'bench', filter: { powMax: f.max }, min: 0, max: 1, fx: 'exhaust', src: u }); break;
    case 'benchCardsToTop': if (bench.some((x) => groupOf(def(s, x)) === groupOf(DEFS[f.target]))) ask(s, m, si, { k: 'pickCards', from: 'bench', filter: { group: groupOf(DEFS[f.target]) }, min: 0, max: f.n, fx: 'benchToTop', src: u }); break;
    case 'reorderTop': if (S.deck.length > 1) ask(s, m, si, { k: 'order', us: S.deck.slice(0, f.n), src: u }); break;
    case 'fansIfDeckAtMost': if (S.deck.length <= f.max) fans(f.v); break;
    case 'plusPerEmptySeat': add(emptySeats(s, S) * f.v); break;
    case 'mayExhaustBenchCards': if (bench.length) ask(s, m, si, { k: 'pickCards', from: 'bench', min: 0, max: f.n, fx: 'exhaust', src: u }); break;
    case 'benchPowerToTop': if (bench.some((x) => def(s, x).pow === f.pow)) ask(s, m, si, { k: 'pickCards', from: 'bench', filter: { powEq: f.pow }, min: 1, max: 1, fx: 'benchToTop', src: u }); break;
    case 'plusPerBenchSet': add(bench.filter((x) => hasSet(def(s, x), f.set)).length * f.v); break;
    case 'pileTopNUnderDeck': drawPile(s, f.pile, f.n).forEach((x) => S.deck.push(x)); break;
    case 'pileTopToOppDeckTop': drawPile(s, f.pile, 1).forEach((x) => O.deck.unshift(x)); break;
    case 'plusIfSetOnBench': if (bench.some((x) => hasSet(def(s, x), f.set))) add(f.v); break;
    case 'plusIfDeckAtMost': if (S.deck.length <= f.max) add(f.v); break;
    case 'deckBottomToExhaust': if (S.deck.length) toExhaust(s, m, si, S.deck.pop()); break;
    case 'selfMillTop': for (let i = 0; i < f.n && S.deck.length; i++) toExhaust(s, m, si, S.deck.shift()); break;
  }
}

// ---------- prompts ----------
function ask(s, m, si, pr) { m.prompt = { ...pr, side: si }; ev(s, m, { t: 'ask', side: si, k: pr.k, src: pr.src }); }

export function promptOptions(s, m, pr = m.prompt) {
  if (!pr) return null;
  const S = m.sides[pr.side], O = m.sides[opp(pr.side)];
  if (pr.k === 'pickSeat') return S.bench.flatMap((seat, i) => (seat.kind === 'chill' ? [] : [i]));
  if (pr.k === 'pickCards') {
    const pool = pr.from === 'deck' ? S.deck : pr.from === 'exhaust' ? S.exhaust : pr.from === 'oppBench' ? benchCards(O) : benchCards(S);
    return pool.filter((x) => {
      const d = def(s, x), F = pr.filter || {};
      if (F.lvl && d.lvl !== F.lvl) return false;
      if (F.set && !hasSet(d, F.set)) return false;
      if (F.powEq != null && d.pow !== F.powEq) return false;
      if (F.powMax != null && d.pow > F.powMax) return false;
      if (F.powMin != null && d.pow < F.powMin) return false;
      if (F.group && groupOf(d) !== F.group) return false;
      return true;
    });
  }
  return null;
}

function answer(s, m, si, v) {
  const pr = m.prompt; if (!pr || pr.side !== si) fail('Nothing to answer.');
  const S = m.sides[si], O = m.sides[opp(si)];
  switch (pr.k) {
    case 'topOrBottom': {
      const where = v === 'bottom' ? 'bottom' : 'top', i = pr.end === 'top' ? 0 : S.deck.length - 1, u = S.deck[i];
      S.deck.splice(i, 1); if (where === 'top') S.deck.unshift(u); else S.deck.push(u);
      break;
    }
    case 'pickCards': {
      const legal = promptOptions(s, m), pick = [...new Set((Array.isArray(v) ? v : []).map((x) => x | 0))];
      if (pick.length < Math.min(pr.min, legal.length) || pick.length > pr.max || !pick.every((x) => legal.includes(x))) fail('Pick from the highlighted cards.');
      for (const x of pick) {
        if (pr.fx === 'toTop') { S.deck.splice(S.deck.indexOf(x), 1); S.deck.unshift(x); }
        if (pr.fx === 'toBottom') { S.deck.splice(S.deck.indexOf(x), 1); S.deck.push(x); }
        if (pr.fx === 'exhaustToBottom') { S.exhaust.splice(S.exhaust.indexOf(x), 1); S.deck.push(x); }
        if (pr.fx === 'exhaustToTop') { S.exhaust.splice(S.exhaust.indexOf(x), 1); S.deck.unshift(x); }
        if (pr.fx === 'removeForPile') { takeFromBench(S, x); removeForever(s, m, si, x); drawPile(s, pr.pile, 1).forEach((y) => toExhaust(s, m, si, y)); }
        if (pr.fx === 'exhaust') { takeFromBench(S, x); toExhaust(s, m, si, x); }
        if (pr.fx === 'benchToTop') { takeFromBench(S, x); S.deck.unshift(x); }
        if (pr.fx === 'oppExhaust') { takeFromBench(O, x); toExhaust(s, m, opp(si), x); }
        if (pr.fx === 'remove') { takeFromBench(S, x); removeForever(s, m, si, x); }
        if (pr.fx === 'removeForPlus') { takeFromBench(S, x); removeForever(s, m, si, x); S.imm[pr.src] = (S.imm[pr.src] || 0) + pr.v; }
      }
      break;
    }
    case 'pickSeat': {
      const i = v | 0, seat = S.bench[i]; if (!seat || seat.kind === 'chill') fail('Pick one of your seats.');
      if (pr.fx === 'countSeat') S.imm[pr.src] = (S.imm[pr.src] || 0) + seat.cards.length;
      if (pr.fx === 'exhaustSeat') { S.bench.splice(i, 1); seat.cards.forEach((x) => toExhaust(s, m, si, x)); }
      break;
    }
    case 'split2': {
      const top = v | 0; if (!pr.us.includes(top)) fail('Pick the card to keep on top.');
      const other = pr.us.find((x) => x !== top);
      S.deck = S.deck.filter((x) => !pr.us.includes(x)); S.deck.unshift(top); S.deck.push(other);
      break;
    }
    case 'split3': {
      const { top, bottom } = v || {}, us = pr.us;
      if (us.length === 1) { /* the single card is put on the exhaust pile */ S.deck.shift(); toExhaust(s, m, si, us[0]); break; }
      if (!us.includes(top | 0) || !us.includes(bottom | 0) || (top | 0) === (bottom | 0)) fail('Choose one card for the top and one for the bottom.');
      const rest = us.filter((x) => x !== (top | 0) && x !== (bottom | 0));
      S.deck = S.deck.filter((x) => !us.includes(x)); S.deck.unshift(top | 0); S.deck.push(bottom | 0); rest.forEach((x) => toExhaust(s, m, si, x));
      break;
    }
    case 'order': {
      const ord = (Array.isArray(v) ? v : []).map((x) => x | 0);
      if (ord.length !== pr.us.length || !pr.us.every((x) => ord.includes(x))) fail('Put all the cards in order.');
      S.deck = [...ord, ...S.deck.filter((x) => !pr.us.includes(x))];
      break;
    }
  }
  m.prompt = null;
  ev(s, m, { t: 'answered', side: si, k: pr.k });
  continueFlow(s, m);
}

// ---------- trainer flips ----------
// What flipping this side's trainer would do right now: { ask: prompt } or { plus: { u, v } }, or null when it has nothing to act on.
function flipEffect(s, m, si) {
  const S = m.sides[si], t = trainerOf(s, S.pi), f = t?.flip;
  if (!f) return null;
  const pick = (from, fx, filter, more) => {
    const pr = { k: 'pickCards', from, filter, min: 1, max: 1, fx, trainer: t.id, ...more };
    return promptOptions(s, m, { ...pr, side: si }).length ? { ask: pr } : null;
  };
  switch (f.k) {
    case 'benchToTop': return pick('bench', 'benchToTop', { powMax: f.powMax, lvl: f.lvl });
    case 'benchToExhaust': return pick('bench', 'exhaust', { powMax: f.powMax });
    case 'searchDeck': return pick('deck', f.to === 'top' ? 'toTop' : 'toBottom');
    case 'exhaustToTop': return pick('exhaust', 'exhaustToTop');
    case 'removeBenchForPile': return pick('bench', 'removeForPile', { powMin: f.powMin }, { pile: f.pile });
    case 'reorderTop': return S.deck.length > 1 ? { ask: { k: 'order', us: S.deck.slice(0, f.n), trainer: t.id } } : null;
    case 'lastCardPlus': return S.stack.length ? { plus: { u: S.stack.at(-1), v: f.v } } : null;
  }
  return null;
}
export function canFlip(s, m, si) {
  return !m.over && !m.prompt && m.holder != null && m.attacker === si && s.players[m.sides[si].pi].trainer?.used === false && !!flipEffect(s, m, si);
}
function flip(s, m, si) {
  const S = m.sides[si], T = s.players[S.pi].trainer;
  if (!trainerOf(s, S.pi)?.flip) fail('Your trainer has no flip ability.');
  if (T.used) fail('You already flipped your trainer this match.');
  if (m.prompt) fail('Waiting for an answer.');
  if (m.holder == null || m.attacker !== si) fail('Flip your trainer during your own attack.');
  const e = flipEffect(s, m, si);
  if (!e) fail('Your trainer has nothing to act on right now.');
  T.used = true;
  ev(s, m, { t: 'flip', side: si, id: T.id });
  m.cont = { k: 'afterFlip', si };
  if (e.ask) ask(s, m, si, e.ask); else { S.atk[e.plus.u] = (S.atk[e.plus.u] || 0) + e.plus.v; continueFlow(s, m); }
}

// Robot and default answers: simple, legal choices.
function autoAnswer(s, m) {
  const pr = m.prompt, S = m.sides[pr.side];
  switch (pr.k) {
    case 'topOrBottom': { const d = def(s, pr.u); return d.pow >= 3 ? 'top' : 'bottom'; }
    case 'pickCards': {
      const legal = promptOptions(s, m).sort((a, b) => def(s, b).pow - def(s, a).pow);
      const good = ['toTop', 'benchToTop'].includes(pr.fx) ? legal : pr.fx === 'oppExhaust' ? legal : [...legal].reverse();
      return good.slice(0, pr.min > 0 ? Math.max(pr.min, 1) : pr.fx === 'exhaust' ? pr.max : 0).slice(0, pr.max);
    }
    case 'pickSeat': { let bi = promptOptions(s, m)[0]; S.bench.forEach((x, i) => { if (x.kind !== 'chill' && x.cards.length > S.bench[bi].cards.length) bi = i; }); return bi; }
    case 'split2': return [...pr.us].sort((a, b) => def(s, b).pow - def(s, a).pow)[0];
    case 'split3': { const o = [...pr.us].sort((a, b) => def(s, b).pow - def(s, a).pow); return o.length === 1 ? {} : { top: o[0], bottom: o[1] }; }
    case 'order': return [...pr.us].sort((a, b) => def(s, b).pow - def(s, a).pow);
  }
}

// With s.pace set (live tables), robots wait for robotStep so people can watch each reveal.
function runRobots(s) {
  if (s.pace) return;
  for (let guard = 0; guard < 500; guard++) if (!robotStep(s)) return;
}
export const plays = (p) => p.robot || p.bot;
const robotTurn = (s, m) => !m.over && m.attacker != null && plays(s.players[m.sides[m.prompt ? m.prompt.side : m.attacker].pi]);
export const robotPending = (s) => (s.phase === 'match' || s.phase === 'final') && s.matches.some((m) => robotTurn(s, m));
// One robot move in every match that waits on the robot. Returns true if anything moved.
export function robotStep(s) {
  let moved = false;
  for (const m of s.matches || []) {
    if (!robotTurn(s, m)) continue;
    if (m.prompt) answer(s, m, m.prompt.side, autoAnswer(s, m)); else revealOne(s, m);
    moved = true;
  }
  return moved;
}

// ---------- match end, round end ----------
function finishMatch(s, m) {
  const w = m.sides[m.over.winner], l = m.sides[opp(m.over.winner)];
  for (const side of m.sides) {
    const P = s.players[side.pi];
    P.deck = [...side.deck, ...side.stack, ...side.bench.flatMap((seat) => seat.cards), ...side.exhaust].filter((u) => !side.removed.includes(u));
  }
  const W = s.players[w.pi], L = s.players[l.pi];
  W.lostPrev = false; L.lostPrev = true; W.wins++;
  if (m.final) { s.phase = 'over'; s.winner = w.pi; log(s, `${W.name} wins the Sunset Final and the Sandcastle Open!`); return; }
  const trophy = s.trophyStacks[m.beach][s.round - 1];
  if (!W.robot || s.mode === 'solo') { W.trophies.push(trophy); m.trophy = { to: w.pi, r: trophy.r }; }
  maybeEndRound(s);
}
export const fansOf = (s, pi) => s.players[pi].fans + s.players[pi].trophies.reduce((t, x) => t + x.fans, 0);

function maybeEndRound(s) {
  if (!s.matches.every((m) => m.over)) return;
  if (s.mode !== 'tournament') {
    const [a, b] = [0, 1], fa = fansOf(s, a), fb = fansOf(s, b);
    if (Math.abs(fa - fb) >= 11) { s.phase = 'over'; s.winner = fa > fb ? a : b; log(s, `${nm(s, s.winner)} wins by 11 or more fans.`); return; }
    if (s.round >= 7) { s.phase = 'over'; s.winner = rank(s)[0]; log(s, `${nm(s, s.winner)} wins the Sandcastle Open with the most fans.`); return; }
    return startRound(s);
  }
  if (s.round >= 7) return startFinalPrep(s);
  startRound(s);
}
export function rank(s) {
  return s.players.map((_, i) => i).filter((i) => !s.players[i].robot || s.mode === 'solo').sort((a, b) => {
    const A = s.players[a], B = s.players[b];
    return fansOf(s, b) - fansOf(s, a) || B.trophies.length - A.trophies.length || topTrophy(s, b) - topTrophy(s, a) || a - b;
  });
}
const finalists = (s) => rank(s).slice(0, 2);

// ---------- actions ----------
export function act(s, pid, a) {
  const pi = s.players.findIndex((p) => p.id === pid);
  if (pi < 0) fail('You are not in this game.');
  if (s.phase === 'over') fail('The tournament is over.');
  if (s.phase === 'deck' || s.phase === 'finalprep') return deckAct(s, pi, a || {});
  const m = s.matches.find((x) => x.sides.some((y) => y.pi === pi) && !x.over);
  if (!m) fail('Your match is over. Watch the other beaches while they finish.');
  const si = m.sides.findIndex((y) => y.pi === pi);
  if (a?.t === 'reveal') {
    if (m.prompt) fail('Waiting for an answer.');
    if (m.attacker !== si) fail('You are holding the flag. Your rival is attacking.');
    revealOne(s, m);
  } else if (a?.t === 'answer') answer(s, m, si, a.v);
  else if (a?.t === 'flip') flip(s, m, si);
  else fail('Unknown action.');
  runRobots(s);
}

// Who the table is waiting on (player ids), for nudges and the lobby.
export function waitingOn(s) {
  if (s.phase === 'over') return [];
  if (s.phase === 'deck' || s.phase === 'finalprep') return Object.entries(s.dp).filter(([, d]) => d.stage !== 'ready').map(([i]) => s.players[i].id);
  return s.matches.filter((m) => !m.over).map((m) => s.players[m.sides[m.prompt ? m.prompt.side : m.attacker].pi].id);
}

// ---------- views ----------
export function view(s, pid) {
  const me = s.players.findIndex((p) => p.id === pid);
  const card = (u) => ({ u, id: s.inst[u] });
  return {
    phase: s.phase, round: s.round, mode: s.mode, opts: s.opts, me, winner: s.winner ?? null,
    plan: PLAN.map((r) => r.opts), final: s.final ?? null,
    piles: Object.fromEntries(Object.entries(s.piles).map(([k, v]) => [k, v.draw.length + v.discard.length])),
    players: s.players.map((p, i) => ({
      name: p.name, robot: p.robot, bot: !!p.bot, fans: p.fans, trophies: i === me || s.mode !== 'tournament' || s.phase === 'over' ? p.trophies : p.trophies.map((t) => ({ r: t.r })),
      total: i === me || s.mode !== 'tournament' || s.phase === 'over' ? fansOf(s, i) : null, deckSize: p.deck.length, wins: p.wins,
      stage: s.dp?.[i]?.stage ?? null, trainer: p.trainer ?? null,
    })),
    offer: me >= 0 ? s.players[me].offer ?? null : null,
    deck: me >= 0 ? s.players[me].deck.map(card) : [],
    dp: me >= 0 && s.dp?.[me] ? { ...s.dp[me], drawn: s.dp[me].drawn?.map(card), prompt: s.dp[me].prompt ? { ...s.dp[me].prompt, from: s.dp[me].prompt.from?.map(card) } : null } : null,
    matches: (s.matches || []).map((m) => ({
      id: m.id, beach: m.beach, final: !!m.final, holder: m.holder, attacker: m.attacker, over: m.over, trophy: m.trophy ?? null,
      canFlip: m.sides.some((S, si) => S.pi === me && canFlip(s, m, si)),
      sides: m.sides.map((S, si) => ({
        pi: S.pi, deck: S.deck.length, exhaust: S.exhaust.map(card), seats: seatsOf(s, S), bench: S.bench.map((seat) => ({ span: seat.span || 1, kind: seat.kind ?? null, cards: seat.cards.map(card) })),
        stack: S.stack.map((u) => ({ ...card(u), p: cardPower(s, m, si, u) })), total: total(s, m, si),
        // the deck order is private; a side sees its own deck only while a prompt lets it search
        deckCards: S.pi === me && m.prompt?.side === si && m.prompt.from === 'deck' ? S.deck.map(card) : null,
      })),
      prompt: m.prompt ? { side: m.prompt.side, k: m.prompt.k, src: m.prompt.src, ...(s.players[m.sides[m.prompt.side].pi].id === pid ? { ...m.prompt, us: m.prompt.us?.map(card), u: m.prompt.u ? card(m.prompt.u) : undefined, legal: promptOptions(s, m) } : {}) } : null,
      ev: m.ev.slice(-30),
    })),
    log: s.log.slice(0, 30),
  };
}

// Party stats. Duel and solo end with one winner. A tournament puts the two finalists first (the Final's winner, then
// the loser) and ranks everyone else by the engine's own standings; the robot, who never ranks, is placed last.
export const variantOf = (o) => (o.trainers ? 'trainers' : o.basic === 'Y' || o.sets.some((k) => SIX_SETS.base.includes(k)) ? 'base' : 'cup');
export function result(s) {
  if (s.phase !== 'over') return null;
  const places = new Map();
  if (s.mode === 'tournament') {
    const order = rank(s), finalists = order.slice(0, 2);
    [s.winner, ...finalists.filter((i) => i !== s.winner), ...order.filter((i) => !finalists.includes(i))].forEach((i, n) => places.set(i, n + 1));
  } else s.players.forEach((_, i) => places.set(i, i === s.winner ? 1 : 2));
  const last = places.size + 1;
  return { kind: 'versus', mode: variantOf(s.opts), sides: s.players.map((p, i) => ({ players: [p.id], place: places.get(i) ?? last })) };
}
