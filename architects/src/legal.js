/* Every legal command for a seat, each proven by running the real reducer, and the bot that picks from them.
   Ported from the V2 prototype's logic.js. Labels name buildings and apprentices with {b:id} and {a:id} tokens,
   which the table replaces with the shared art's name(id). `pub` is the log line other seats see. */
import { applyAction, scoreGame } from './engine.js';
import { OPEN, BLD, APP, MARKET, INITIAL_LARGE, sumArr, pl, strength, actorOf, cardPotential } from '../public/scenario.js';

const RES_NAME = { wood: 'Wood', stone: 'Stone', clay: 'Clay', gold: 'Gold', marble: 'Marble', silver: 'Silver' };
const LOC_NAME = { forest: 'Forest', quarry: 'Quarry', mines: 'Mines', silversmith: 'Silversmith', storehouse: 'Storehouse', workshop: 'Workshop', 'town-centre': 'Town Centre', 'tax-stand': 'Tax Stand', guardhouse: 'Watch Keep', 'black-market': 'Black Market', guildhall: 'Guildhall' };
const bN = (id) => `{b:${id}}`;
const aN = (id) => `{a:${id}}`;
const resTxt = (o, sep = ', ') => Object.entries(o).filter(([, n]) => n).map(([r, n]) => `${n} ${RES_NAME[r]}`).join(sep) || 'nothing';

export function tryAct(s, pid, cmd) { try { return applyAction(s, pid, cmd); } catch { return null; } }

function storeSeqs(p, n) {
  const have = { ...p.resources };
  const pick = (from, k) => {
    const pay = {}; let need = k; const order = [...from].sort((a, b) => have[b] - have[a]);
    for (const r of order) { const t = Math.min(have[r], need); if (t) { pay[r] = t; need -= t; } }
    return need === 0 ? pay : null;
  };
  const spendOf = (pay) => () => { for (const [r, k] of Object.entries(pay)) have[r] -= k; };
  const results = [];
  const dfs = (seq, minIdx) => {
    const saved = { ...have };
    let extended = false;
    const choices = [
      () => { const pay = pick(['clay', 'wood', 'stone'], 2); return pay && { act: { type: 'virtue', payment: pay }, apply: spendOf(pay) }; },
      () => { const pay = pick(['wood', 'stone'], 3); return pay && { act: { type: 'marble', payment: pay }, apply: spendOf(pay) }; },
    ];
    p.apprentices.forEach((aid) => APP[aid].trades.forEach((t) => choices.push(() => Object.entries(t.cost).every(([r, k]) => have[r] >= k) && { act: { type: 'trade', apprenticeId: aid, tradeId: t.id }, apply: () => { for (const [r, k] of Object.entries(t.cost)) have[r] -= k; for (const [r, k] of Object.entries(t.gain)) have[r] += k; } })));
    if (seq.length < n) {
      for (let i = minIdx; i < choices.length; i++) {
        const c = choices[i]();
        if (c) { c.apply(); extended = true; dfs([...seq, c.act], i); Object.assign(have, saved); }
      }
    }
    if (!extended && seq.length) results.push(seq);
  };
  dfs([], 0);
  return results.slice(0, 24);
}

function captureSets(s, p, n) {
  const targets = [];
  for (const loc of OPEN) for (const q of s.players) {
    const own = q.id === p.id, cnt = s.board[loc][q.id] + (own && loc === 'town-centre' ? 1 : 0);
    if (cnt > 0) targets.push({ location: loc, playerId: q.id, cnt, own });
  }
  const mk = (t) => ({ location: t.location, playerId: t.playerId });
  const sets = targets.map((t) => [mk(t)]);
  const foes = targets.filter((t) => !t.own).sort((a, b) => b.cnt - a.cnt).slice(0, 6);
  if (n >= 2) for (let i = 0; i < foes.length; i++) for (let j = i + 1; j < foes.length; j++) sets.push([mk(foes[i]), mk(foes[j])]);
  const greedy = foes.slice(0, n).map(mk); if (greedy.length > 1) sets.push(greedy);
  const mixed = [...foes.slice(0, 1), ...targets.filter((t) => t.own).slice(0, 1)].map(mk); if (mixed.length > 1) sets.push(mixed);
  return sets.slice(0, 40);
}

const GUARD_ACTS = [{ type: 'imprison' }, { type: 'release-prison' }, { type: 'release-captured', method: 'silver' }, { type: 'release-captured', method: 'debt' }, { type: 'pay-debt' }];
function guardSeqs(s, n, pid) {
  const out = [];
  const dfs = (seq) => {
    if (seq.length >= Math.min(n, 3)) return;
    for (const a of GUARD_ACTS) {
      const next = [...seq, a];
      if (tryAct(s, pid, { type: 'place', location: 'guardhouse', actions: next })) { out.push(next); dfs(next); }
    }
  };
  dfs([]);
  return out.slice(0, 40);
}
const guardLabel = (a) => ({ imprison: 'Jail captives', 'release-prison': 'Free my jailed workers', 'release-captured': a.method === 'debt' ? 'Free captives (take a debt)' : 'Ransom captives (5 silver)', 'pay-debt': 'Pay a debt (6 silver)' }[a.type]);

function placeVariants(s, pid, names) {
  const p = pl(s, pid), out = [];
  const add = (loc, label, cmd, extra = {}) => out.push({ loc, label, cmd, ...extra });
  const st = (l) => strength(s, p, l);
  add('forest', `Gather ${st('forest')} Wood`, { type: 'place', location: 'forest' });
  add('quarry', `Gather ${st('quarry')} Stone`, { type: 'place', location: 'quarry' });
  add('mines', `Dig ${st('mines') + 1} Clay`, { type: 'place', location: 'mines', resource: 'clay' });
  add('mines', `Dig ${Math.floor(st('mines') / 2)} Gold`, { type: 'place', location: 'mines', resource: 'gold' });
  add('silversmith', `Earn ${st('silversmith') + 1} Silver`, { type: 'place', location: 'silversmith' });
  add('tax-stand', `Seize ${s.tax} Silver of tax (-2 Virtue)`, { type: 'place', location: 'tax-stand' });
  for (const seq of storeSeqs(p, st('storehouse'))) {
    const txt = seq.map((a) => (a.type === 'virtue' ? `${resTxt(a.payment, '+')} → +1 Virtue` : a.type === 'marble' ? `${resTxt(a.payment, '+')} → 1 Marble` : `${aN(a.apprenticeId)} trade`)).join('; ');
    add('storehouse', txt, { type: 'place', location: 'storehouse', actions: seq });
  }
  add('storehouse', 'Place without trading', { type: 'place', location: 'storehouse', actions: [] }, { weak: true });
  const k = 1 + Math.floor(st('workshop') / 2);
  add('workshop', `Draw ${k} building plan${k > 1 ? 's' : ''}`, { type: 'place', location: 'workshop', mode: 'plans' });
  s.display.forEach((row, r) => row.forEach((e, c) => {
    const skips = Math.max(0, c + 1 - st('workshop'));
    add('workshop', `Hire ${aN(e.id)} · ${4 + skips} silver${e.silver ? ` (+${e.silver} on card)` : ''}`, { type: 'place', location: 'workshop', mode: 'hire', row: r, column: c }, { appr: e.id });
  }));
  for (const set of captureSets(s, p, st('town-centre'))) {
    const txt = set.map((c) => `${c.playerId === pid ? 'my' : names[c.playerId] + "'s"} ${s.board[c.location][c.playerId] + (c.playerId === pid && c.location === 'town-centre' ? 1 : 0)} at ${LOC_NAME[c.location]}`).join(' and ');
    add('town-centre', `Capture ${txt}`, { type: 'place', location: 'town-centre', captures: set });
  }
  add('town-centre', 'Place without capturing', { type: 'place', location: 'town-centre', captures: [] }, { weak: true });
  for (const seq of guardSeqs(s, st('guardhouse'), pid)) add('guardhouse', seq.map(guardLabel).join(', then '), { type: 'place', location: 'guardhouse', actions: seq });
  const stall = ['left', 'middle', 'right'];
  [0, 2].forEach((slot) => {
    const id = slot === 0 ? s.smallMarket[0] : s.largeMarket[0];
    const bundle = slot === 0 ? MARKET[id]?.small : id ? MARKET[id].large : INITIAL_LARGE;
    add('black-market', `${stall[slot]} stall · ${slot + 1} silver · ${bundle ? resTxt(bundle) : '?'}`, { type: 'place', location: 'black-market', slot }, { slot });
  });
  add('black-market', 'middle stall · 2 silver · draw 5 plans, keep 1', { type: 'place', location: 'black-market', slot: 1, mode: 'plans' }, { slot: 1 });
  s.display.forEach((row, r) => row.forEach((e, c) => add('black-market', `middle stall · 2 silver · take ${aN(e.id)} free`, { type: 'place', location: 'black-market', slot: 1, mode: 'hire', row: r, column: c }, { slot: 1, appr: e.id })));
  for (const id of p.hand) add('guildhall', `Build ${bN(id)} (${resTxt(BLD[id].cost)})`, { type: 'place', location: 'guildhall', mode: 'build', cardId: id }, { card: id });
  const next = [{ gold: 1 }, { mixed: 4 }, { marble: 1 }, { mixed: 8 }, { gold: 2, marble: 2 }][p.cathedral];
  if (next) {
    const pays = next.mixed ? [{ wood: Math.min(p.resources.wood, next.mixed), stone: next.mixed - Math.min(p.resources.wood, next.mixed) }, { stone: Math.min(p.resources.stone, next.mixed), wood: next.mixed - Math.min(p.resources.stone, next.mixed) }] : [null];
    const seen = new Set();
    for (const pay of pays) {
      const payment = pay ? Object.fromEntries(Object.entries(pay).filter(([, n]) => n)) : undefined;
      const key = JSON.stringify(payment); if (seen.has(key)) continue; seen.add(key);
      const paid = payment ? ` (pay ${resTxt(payment)})` : '';
      for (const id of p.hand) add('guildhall', `Raise the Cathedral, discard ${bN(id)}${paid}`, { type: 'place', location: 'guildhall', mode: 'cathedral', discardId: id, ...(payment ? { payment } : {}) }, { cathedral: true, pub: `Raise the Cathedral to level ${p.cathedral + 1}${paid}` });
    }
  }
  return out;
}

/* Reset and endgame resolve automatically for every seat, as in the prototype, so they are never offered here. */
export function legalActions(s, pid, names) {
  const out = [];
  const keep = (v) => { if (tryAct(s, pid, v.cmd)) out.push(v); };
  if (s.phase === 'draft') {
    if (!Object.hasOwn(s.draftPicked, pid)) for (const id of s.draftHands[pid] ?? []) keep({ loc: 'draft', label: `Keep ${bN(id)}`, pub: 'kept a draft plan', cmd: { type: 'draft', cardId: id }, card: id });
    return out;
  }
  if (actorOf(s) !== pid) return out;
  const p = pl(s, pid);
  if (s.phase === 'market-choice') { for (const id of s.pendingMarket.cards) keep({ loc: 'market-choice', label: `Keep ${bN(id)}`, pub: 'kept one Black Market plan', cmd: { type: 'choose-market-plan', cardId: id }, card: id }); return out; }
  if (s.phase !== 'play') return out;
  if (p.available === 0) {
    for (const l of OPEN) if (s.board[l][pid] > 0) keep({ loc: l, label: `Take back ${s.board[l][pid]} worker${s.board[l][pid] > 1 ? 's' : ''} from ${LOC_NAME[l]}`, cmd: { type: 'retrieve', location: l }, retrieve: true });
    return out;
  }
  placeVariants(s, pid, names).forEach(keep);
  return out;
}

export function autoCommand(s) {
  if (s.phase === 'reset') return { type: 'resolve-reset' };
  if (s.phase === 'endgame') return { type: 'resolve-endgame' };
  return null;
}

/* ---------- the bot: the prototype's one-ply utility search ---------- */
function aiTargets(p) {
  const skills = new Set(p.apprentices.flatMap((id) => APP[id].skills));
  const ranked = p.hand.map((id) => cardPotential(p, id, skills)).sort((a, b) => b.value - a.value);
  const need = {}, needSkill = new Set();
  ranked.slice(0, 2).forEach((c, i) => {
    for (const [r, n] of Object.entries(BLD[c.id].cost)) need[r] = Math.max(need[r] ?? 0, n * (i ? 0.6 : 1));
    for (const x of BLD[c.id].skills) if (!skills.has(x)) needSkill.add(x);
  });
  return { ranked, need, needSkill, skills };
}
function utility(s, pid) {
  const p = pl(s, pid), sc = scoreGame(s)[pid];
  const { ranked, need, needSkill, skills } = aiTargets(p);
  let u = sc.total - sc.resources;
  u += 0.6 * (p.resources.gold + p.resources.marble);
  for (const r of ['wood', 'stone', 'clay']) { const have = p.resources[r], want = Math.ceil(need[r] ?? 0); u += Math.min(have, want) * 1.0 + Math.max(0, have - want) * 0.1; }
  u += Math.min(p.resources.silver, 4) * (p.apprentices.length < 3 ? 0.5 : 0.25) + p.resources.silver * 0.1;
  u += p.apprentices.length * 0.5 + skills.size * 0.8;
  for (const x of needSkill) if (skills.has(x)) u += 2.5;
  u += (ranked[0]?.value ?? 0) * 0.5 + (ranked[1]?.value ?? 0) * 0.2 + p.hand.length * 0.15;
  u += p.available * 0.1 + sumArr(s.players.filter((q) => q.id !== pid).map((q) => q.captured[pid])) * -0.5 - p.prison * 0.5;
  u += sumArr(Object.values(p.captured)) * 0.3;
  u += s.guildhall.filter((x) => x === pid).length * 4.5 + p.cathedral * 1.5;
  u += p.virtue >= 5 ? 0.4 : -1.2 + p.virtue * 0.15;
  if (p.virtue >= 10) u -= 1.5;
  return u;
}

/* Returns the chosen legal variant ({cmd, label, pub}) or null. `rnd` is a 0..1 generator. */
export function botMove(s, pid, names, rnd) {
  const p = pl(s, pid);
  if (s.phase === 'discard') {
    if (actorOf(s) !== pid) return null;
    const rank = [...p.hand].sort((a, b) => (BLD[a].points - sumArr(Object.values(BLD[a].cost)) * 0.3) - (BLD[b].points - sumArr(Object.values(BLD[b].cost)) * 0.3));
    const n = p.hand.length - 6;
    return { cmd: { type: 'discard', cardIds: rank.slice(0, n) }, label: `discarded ${n} plan${n > 1 ? 's' : ''}` };
  }
  const acts = legalActions(s, pid, names);
  if (!acts.length) return null;
  if (s.phase === 'draft' || s.phase === 'market-choice') {
    let best = acts[0], bu = -1e9;
    for (const a of acts) { const b = BLD[a.card]; const u = b.points - sumArr(Object.values(b.cost)) * 0.45 - b.skills.length * 0.7 + rnd() * 0.8; if (u > bu) { bu = u; best = a; } }
    return best;
  }
  const base = utility(s, pid);
  let best = null, bu = -1e9;
  for (const a of acts) {
    const n = tryAct(s, pid, a.cmd); if (!n) continue;
    let u = utility(n, pid) - base + rnd() * 0.5;
    if (a.weak) u -= 2;
    if (n.phase === 'market-choice') u += 0.8;
    if (u > bu) { bu = u; best = a; }
  }
  return best ?? acts[0];
}
