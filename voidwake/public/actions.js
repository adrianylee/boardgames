// Voidwake actions: turning a pip, a spent resource or a card ability into the message the server expects.
// A "flow" is a choice in progress (pick a system, a Council card, a count); the action banner draws it.
import { SUITS, AMBITIONS, RESOURCES, RESOURCE_NAMES, DICE } from './data.js';
import { RES_INFO, DICE_COL, ROMAN } from './art.js';
import { cardHTML } from './cardart.js';
import { $, esc, app, ui, G, ME, PL, nameOf, myHand, send, toast, COUNCIL, LEADER, LEGACY, ACT, sysName, cardSuit, cardNum, ambName } from './core.js';

export const NEW = {
  smelt: { base: 'build', card: 's02', name: 'Smelt' }, siphon: { base: 'build', card: 's09', name: 'Siphon' },
  ransom: { base: 'build', card: 's12', name: 'Ransom' }, sentence: { base: 'influence', card: 's12', name: 'Sentence' },
  detain: { base: 'battle', card: 's14', name: 'Detain' }, barter: { base: 'tax', card: 's23', name: 'Barter' },
  summon: { base: 'build', legacy: 'x01', name: 'Summon' }, volley: { base: 'battle', legacy: 'x02', name: 'Volley' },
  cultivate: { base: 'build', legacy: 'x10', name: 'Cultivate' }, regrow: { base: 'repair', legacy: 'x10', name: 'Regrow' },
  haul: { base: 'move', legacy: 'x16', name: 'Haul' }, sacrifice: { base: 'move', legacy: 'x18', name: 'Sacrifice' },
  annex: { base: 'build', legacy: 'x26', name: 'Annex' },
};
export const PRELUDE_CARDS = new Set(['s02', 's03', 's04', 's05', 's06', 's08', 's09', 's10', 's11', 's12', 's13', 's14', 's15', 's16', 's17', 's20', 's23', 's24', 'x19', 'x21', 'x23', 'x24', 'x25', 'x27', 'x28']);
const resChip = (r) => `<span class="sl f" style="--r:${RES_INFO[r].color}">${RES_INFO[r].glyph}</span>`;

const mineIn = (sys, p = ME()) => { const s = G().board[sys].ships[p]; return s ? s[0] + s[1] : 0; };
const freshIn = (sys, p = ME()) => G().board[sys].ships[p]?.[0] ?? 0;
const controls = (sys, p = ME()) => G().board[sys].control === p;
const systemsWhere = (fn) => Object.keys(G().board).filter(fn);
function act(params) { send({ type: 'act', ...params }); ui.flow = null; app.render(); }

export function startAction(action, via = null, src = 'pip') {
  const base = { action, via, src };
  const g = G(), P = PL(ME());
  const simple = (extra = {}) => act({ ...base, ...extra });
  const pickSys = (title, hint, filter, onSystem, more = {}) => { ui.flow = { title, hint, pick: 'system', targets: () => systemsWhere(filter), onSystem, ...more }; app.render(); };
  const pickCouncil = (title, hint, onCouncil) => { ui.flow = { title, hint, pick: 'council', onCouncil }; app.render(); };
  switch (via ?? action) {
    case 'tax': case 'cultivate': return pickSys(via ? NEW[via].name : 'Tax', 'Click a city to tax.', (s) => g.board[s].buildings.some((b) => taxable(g, P, s, b)) || (P.leader === 'l13' && mineIn(s) > 0), (s) => chooseBuilding(s, (b) => taxable(g, P, s, b), (bid) => {
      const extra = {};
      if (bid === 'slot') extra.building = 'slot'; else extra.building = bid;
      const types = g.map[s].kind === 'gate' ? gateTypes(s) : [];
      const leader = P.leader && LEADER[P.leader];
      const go = (as) => {
        if (as) extra.as = as;
        if (leader?.abilities.some((a) => a.key === 'ruthless') && !g.turn.used.ruthless && confirm('Driven: damage this city to tax it again?')) extra.ruthless = true;
        if (leader?.abilities.some((a) => a.key === 'mythic') && g.map[s].kind === 'planet' && !g.map[s].reshaped && P.res.some(Boolean)) {
          const slot = P.res.findIndex((r, i) => r && confirm(`Reshaper: spend your ${RESOURCE_NAMES[r]} (slot ${i + 1}) to turn ${sysName(s)} into a ${RESOURCE_NAMES[r]} world?`));
          if (slot >= 0) extra.mythic = slot;
        }
        simple({ sys: s, ...extra });
      };
      if (types.length > 1) chooseList('Which type to tax?', types.map((t) => [t, RESOURCE_NAMES[t]]), go); else go(types[0]);
    }, { allowSlot: P.leader === 'l13' && mineIn(s) > 0 }));
    case 'build': {
      ui.flow = {
        title: 'Build', hint: 'Choose what to build, then click a system.', pick: 'system', kind: ui.lastBuild ?? 'city',
        controls: () => `<div class="seg">${['city', 'starport', 'ship'].map((k) => `<button class="btn sm ${ui.flow.kind === k ? 'on' : ''}" data-do="flow:${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>`,
        on: (k) => { ui.flow.kind = ui.lastBuild = k; app.render(); },
        targets: () => systemsWhere((s) => ui.flow.kind === 'ship' ? g.board[s].buildings.some((b) => b.kind === 'starport' && (b.p === ME() || P.legacies.includes('x20'))) : (g.map[s].kind === 'planet' && mineIn(s) > 0 && (g.map[s].slots - g.board[s].buildings.filter((b) => !b.extra).length > 0 || (ui.flow.kind === 'city' && P.legacies.includes('x09'))))),
        onSystem: (s) => simple({ sys: s, kind: ui.flow.kind, ruthless: ui.flow.kind === 'ship' && P.leader === 'l10' && !g.turn.used.ruthless && confirm('Driven: damage this starport to build a second ship?') }),
      };
      return app.render();
    }
    case 'repair': return pickSys('Repair', 'Click a system with a damaged ship or building of yours.', (s) => (g.board[s].ships[ME()]?.[1] ?? 0) > 0 || g.board[s].buildings.some((b) => b.p === ME() && !b.fresh), (s) => {
      const dmgB = g.board[s].buildings.filter((b) => b.p === ME() && !b.fresh), dmgS = g.board[s].ships[ME()]?.[1] ?? 0;
      const opts = [...(dmgS ? [['ship', 'A damaged ship']] : []), ...dmgB.map((b) => [b.id, `Your ${b.kind}`])];
      const go = (v) => simple(v === 'ship' ? { sys: s } : { sys: s, building: v });
      if (opts.length > 1) chooseList('Repair which?', opts, go); else go(opts[0][0]);
    });
    case 'move': return startMove(base);
    case 'battle': return pickSys('Battle', 'Click a system where you have ships and a rival has pieces.', (s) => mineIn(s) > 0 && rivalsIn(s).length > 0, (s) => {
      const r = rivalsIn(s);
      const go = (q) => simple({ sys: s, defender: +q });
      if (r.length > 1) chooseList('Attack whom?', r.map((q) => [q, nameOf(q)]), go); else go(r[0]);
    });
    case 'secure': return pickCouncil('Secure', 'Click a Council card where you have the most envoys.', (i) => simple({ slot: i }));
    case 'influence': {
      const twice = (g.turn.mode === 'copy' || g.turn.mode === 'pivot') && src === 'pip' && P.leader === 'l12';
      if (!twice) return pickCouncil('Send an envoy', 'Click a Council card.', (i) => simple({ slot: i }));
      const picked = [];
      return pickCouncil('Send two envoys (Persuasive)', 'Click two Council cards (or the same one twice).', (i) => { picked.push(i); if (picked.length === 2) simple({ slots: picked }); else toast('One more.'); });
    }
    case 'smelt': case 'siphon': case 'sentence': return simple();
    case 'ransom': {
      const caps = Object.entries(P.captives).flatMap(([o, k]) => Array.from({ length: k }, () => +o));
      if (!caps.length) return toast('You hold no captives.');
      const want = [];
      ui.flow = {
        title: 'Ransom', hint: 'Release captives for resources of your choice.', confirm: () => simple({ release: want }), ready: () => want.length > 0,
        controls: () => `${caps.map((o, i) => `<select class="sel" data-i="${i}"><option value="">Keep ${esc(nameOf(o))}'s envoy</option>${RESOURCES.map((r) => `<option value="${r}" ${want.find((w) => w.i === i)?.res === r ? 'selected' : ''}>Release for ${RESOURCE_NAMES[r]}</option>`).join('')}</select>`).join('')}`,
        change: (el) => { const i = +el.dataset.i; const k = want.findIndex((w) => w.i === i); if (k >= 0) want.splice(k, 1); if (el.value) want.push({ i, owner: caps[i], res: el.value }); app.render(); },
      };
      return app.render();
    }
    case 'detain': return pickCouncil('Detain', 'Click a Council card where rivals have fewer envoys than your Arms.', (i) => simple({ slot: i }));
    case 'barter': return pickSys('Barter', 'Click a rival city in a system you control.', (s) => controls(s) && g.board[s].buildings.some((b) => b.kind === 'city' && b.p !== ME()), (s) => chooseBuilding(s, (b) => b.kind === 'city' && b.p !== ME(), (bid) => {
      const owner = g.board[s].buildings.find((b) => b.id === bid).p, theirs = PL(owner).res.filter(Boolean);
      const mine = [...new Set(P.res.filter((r) => r && !theirs.includes(r)))];
      if (!mine.length) return toast('You need a resource they don\'t hold.');
      chooseList('Give them which?', mine.map((r) => [r, RESOURCE_NAMES[r]]), (give) => simple({ sys: s, building: bid, give }));
    }));
    case 'summon': return pickSys('Summon', 'Click a city you control.', (s) => g.board[s].buildings.some((b) => b.kind === 'city' && (b.p === ME() || controls(s))), (s) => chooseBuilding(s, (b) => b.kind === 'city' && (b.p === ME() || controls(s)), (bid) => simple({ sys: s, building: bid })));
    case 'volley': return pickSys('Volley', 'Click a system with your fresh ships.', (s) => freshIn(s) > 0, (from) => {
      pickSys('Volley', 'Click an adjacent target system.', (s) => g.map[from].adj.includes(s) && rivalsIn(s).length > 0, (to) => {
        const r = rivalsIn(to), go = (q) => simple({ sys: from, target: to, defender: +q });
        if (r.length > 1) chooseList('Fire at whom?', r.map((q) => [q, nameOf(q)]), go); else go(r[0]);
      });
    });
    case 'regrow': return pickSys('Regrow', 'Click one of your buildings to swap city and starport.', (s) => g.board[s].buildings.some((b) => b.p === ME()), (s) => chooseBuilding(s, (b) => b.p === ME(), (bid) => simple({ sys: s, building: bid })));
    case 'haul': return pickSys('Haul', 'Click the system to haul from.', (s) => Object.keys(g.board[s].ships).length > 0, (from) => pickSys('Haul', 'Click an adjacent system to haul to.', (s) => g.map[from].adj.includes(s), (to) => {
      const ships = {};
      for (const [q, [f, d]] of Object.entries(g.board[from].ships)) { const k = +prompt(`How many of ${nameOf(+q)}'s ${f + d} ship(s) to haul? (fresh first)`, String(f + d)) || 0; if (k > 0) ships[q] = [Math.min(k, f), Math.max(0, k - f)]; }
      simple({ from, to, ships });
    }));
    case 'sacrifice': return pickSys('Sacrifice', 'Click a system where you have a fresh ship and a rival has ships.', (s) => freshIn(s) > 0 && rivalsIn(s).some((q) => mineIn(s, q) > 0), (s) => {
      const r = rivalsIn(s).filter((q) => mineIn(s, q) > 0), go = (q) => simple({ sys: s, target: +q });
      if (r.length > 1) chooseList('Destroy whose ship?', r.map((q) => [q, nameOf(q)]), go); else go(r[0]);
    });
    case 'annex': return pickSys('Annex', 'Click a rival building in a system you control.', (s) => controls(s) && g.board[s].buildings.some((b) => b.p !== ME()), (s) => chooseBuilding(s, (b) => b.p !== ME(), (bid) => simple({ sys: s, building: bid })));
  }
}
const rivalsIn = (s) => { const g = G(), set = new Set(); for (const [q, [f, d]] of Object.entries(g.board[s].ships)) if (+q !== ME() && f + d > 0) set.add(+q); for (const b of g.board[s].buildings) if (b.p !== ME()) set.add(b.p); return [...set]; };
function gateTypes(s) { const g = G(), sec = g.map[s].sector, set = new Set(); for (const [id, m] of Object.entries(g.map)) if (m.sector === sec && m.kind === 'planet' && g.board[id].buildings.some((b) => b.kind === 'city')) set.add(m.type); return [...set]; }
function chooseBuilding(s, filter, go, { allowSlot = false } = {}) {
  const g = G(), list = g.board[s].buildings.filter(filter);
  const opts = list.map((b) => [b.id, `${b.p === ME() ? 'Your' : nameOf(b.p) + "'s"} ${b.kind}${b.fresh ? '' : ' (damaged)'}`]);
  if (allowSlot) opts.push(['slot', 'The empty slot (Stirring)']);
  if (!opts.length) return toast('Nothing to pick there.');
  if (opts.length === 1) return go(opts[0][0]);
  chooseList('Which one?', opts, go);
}
function chooseList(title, opts, go) {
  const box = $('#decision');
  box.hidden = false;
  box.innerHTML = `<h4>${esc(title)}</h4><div class="row">${opts.map(([v, l]) => `<button class="btn" data-pick="${esc(v)}">${esc(l)}</button>`).join('')}<button class="btn" data-pick-cancel>Cancel</button></div>`;
  box.onclick = (e) => {
    const b = e.target.closest('[data-pick],[data-pick-cancel]'); if (!b) return;
    box.onclick = null; box.hidden = true;
    if (b.hasAttribute('data-pick')) go(b.dataset.pick);
    renderDecision();
  };
}

// Move: click the source, then each system along the path; confirm with ship counts.
function startMove(base) {
  const g = G(), P = PL(ME());
  const flow = ui.flow = {
    title: 'Move', hint: 'Click a system with your ships.', pick: 'system', mark: () => (flow.from === null ? 'src' : flow.path.length ? 'slip' : 'tgt'), from: null, path: [], fresh: 0, damaged: 0,
    targets: () => flow.from === null ? systemsWhere((s) => mineIn(s) > 0) : moveTargets(g, P, flow),
    onSystem: (s) => {
      if (flow.from === null) {
        flow.from = s; const [f, d] = g.board[s].ships[ME()] ?? [0, 0];
        flow.fresh = f; flow.damaged = d;
        if (P.leader === 'l05') { flow.fresh = Math.min(f, 2); flow.damaged = Math.min(d, 2 - flow.fresh); }
        flow.hint = 'Click the next system. From your starport, ships Slipstream on through free gates.';
      } else flow.path.push(s);
      app.render();
    },
    controls: () => flow.from === null ? '' : `<span class="pathview">${[flow.from, ...flow.path].map(sysName).join(' → ')}</span>
      ${stepper('Fresh', 'fresh', flow.fresh, g.board[flow.from].ships[ME()]?.[0] ?? 0)}${stepper('Damaged', 'damaged', flow.damaged, g.board[flow.from].ships[ME()]?.[1] ?? 0)}
      ${flow.path.length ? '<button class="btn sm" data-do="flow:undo">Undo step</button>' : ''}`,
    on: (k) => {
      if (k === 'undo') flow.path.pop();
      const [kind, dir] = k.split(':');
      if (dir) { const max = g.board[flow.from].ships[ME()]?.[kind === 'fresh' ? 0 : 1] ?? 0; flow[kind] = Math.max(0, Math.min(max, flow[kind] + (dir === '+' ? 1 : -1))); }
      app.render();
    },
    ready: () => flow.from !== null && flow.path.length > 0 && flow.fresh + flow.damaged > 0,
    confirm: () => act({ ...base, from: flow.from, groups: [{ path: flow.path, fresh: flow.fresh, damaged: flow.damaged }] }),
    confirmLabel: 'Move',
  };
  app.render();
}
// Mirrors the engine's tax checks so only cities you can actually tax light up.
function taxable(g, P, s, b) {
  if (b.kind !== 'city') return false;
  const me = ME(), L = P.leader && LEADER[P.leader], has = (k) => !!L?.abilities.some((a) => a.key === k);
  const ctl = g.board[s].control === me, seer = g.markers.some((m) => m.at === 'seer'), conq = g.markers.some((m) => m.at === 'conqueror');
  if ((g.turn.taxed ?? []).includes(b.id) && !(P.legacies.includes('x23') && conq)) return false;
  if (b.p === me) return !has('principled') && (!has('callow') || ctl);
  return ctl || (has('inspiring') && mineIn(s) > 0) || (P.legacies.includes('x20') && seer);
}
// Mirrors the engine: one step, then Slipstream from your starport continues through gates nobody else controls.
function moveTargets(g, P, flow) {
  const me = ME(), at = flow.path.at(-1) ?? flow.from;
  if (!flow.path.length) return g.map[at].adj;
  const L = P.leader && LEADER[P.leader];
  const ancient = L?.abilities.some((a) => a.key === 'ancient');
  const communion = P.legacies.includes('x20') && g.markers.some((m) => m.at === 'seer');
  const sling = ancient ? g.map[flow.from].kind === 'gate' : g.board[flow.from].buildings.some((b) => b.kind === 'starport' && (b.p === me || communion));
  const free = (s) => g.map[s].kind === 'gate' && (g.board[s].control === null || g.board[s].control === undefined || g.board[s].control === me);
  let can = sling && flow.path.every(free);
  const surge = P.legacies.includes('x03') && !(flow.damaged > 0);
  if (!can && surge) {
    // Surge Engines: one extra step once the slipstream (or first step) ends.
    let stop = flow.path.findIndex((s) => !sling || !free(s));
    if (stop === -1) stop = flow.path.length - 1;
    if (flow.path.length - 1 === stop) can = true;
  }
  return can ? g.map[at].adj : [];
}
const stepper = (label, key, v, max) => `<span class="step">${label}<button class="btn sm" data-do="flow:${key}:-" ${v <= 0 ? 'disabled' : ''}>−</button><b>${v}</b><button class="btn sm" data-do="flow:${key}:+" ${v >= max ? 'disabled' : ''}>+</button></span>`;

// Spending a resource in the prelude.
export function resMenu(slot) {
  const g = G(), T = g.turn, P = PL(ME());
  if (!(T && T.p === ME() && T.stage === 'act' && T.prelude && !g.decision)) return toast('Resources are spent in your prelude, before your first action.');
  const have = slot === 'vault' ? P.vault : P.res[slot];
  const loyal = { s01: 'alloy', s07: 'fuel', s15: 'arms', s19: 'psi', s21: 'artifact' };
  const asTypes = [have, ...Object.entries(loyal).filter(([c, r]) => P.cards.includes(c) && r !== have).map(([, r]) => r)];
  const opts = [];
  for (const as of asTypes) {
    const label = as === have ? RESOURCE_NAMES[as] : `${RESOURCE_NAMES[have]} as ${RESOURCE_NAMES[as]}`;
    const src = as === have ? { res: slot } : { res: slot, as };
    if (as === 'arms') opts.push([JSON.stringify({ arm: src }), `${label}: let your card battle`]);
    const acts = as === 'alloy' ? ['build', 'repair'] : as === 'fuel' ? ['move'] : as === 'artifact' ? ['secure'] : as === 'psi' ? SUITS[g.leadSuit ?? T.suit].actions : [];
    for (const a of acts) opts.push([JSON.stringify({ a, src }), `${label}: ${ACT[a]}`]);
  }
  chooseList(`Spend ${RESOURCE_NAMES[have]}`, opts, (v) => {
    const o = JSON.parse(v);
    if (o.arm) return send({ type: 'arm', src: o.arm });
    startAction(o.a, null, o.src);
  });
}

// Prelude abilities on Syndicate cards and Legacies.
export function startCardUse(c) {
  const g = G(), P = PL(ME());
  const use = (extra = {}) => { send({ type: 'use', card: c, ...extra }); ui.flow = null; app.render(); };
  const rivals = g.players.map((_, q) => q).filter((q) => q !== ME());
  const pickSys = (hint, filter, go) => { ui.flow = { title: (COUNCIL[c] ?? LEGACY[c]).name, hint, pick: 'system', targets: () => systemsWhere(filter), onSystem: go }; app.render(); };
  switch (c) {
    case 's02': case 's09': case 's08': case 's16': case 's23': case 'x19': case 'x21': case 'x23': return use();
    case 's03': case 's06': { const r = c === 's03' ? 'alloy' : 'fuel'; const who = rivals.filter((q) => PL(q).res.includes(r)); if (!who.length) return toast(`No rival holds ${RESOURCE_NAMES[r]}.`); return chooseList(`Steal ${RESOURCE_NAMES[r]} from`, who.map((q) => [q, nameOf(q)]), (q) => use({ from: +q })); }
    case 's04': case 's05': case 's10': case 's11': {
      const suit = COUNCIL[c].unionSuit, R = g.round;
      const cards = [R?.lead?.card, ...(R?.plays ?? []).filter((x) => x.card && x.mode !== 'copy').map((x) => x.card)].filter((x) => x && cardSuit(x) === suit);
      if (!cards.length) return toast(`No face-up ${SUITS[suit].name} card has been played this round.`);
      return chooseList('Tuck beside which card?', cards.map((x) => [x, `${SUITS[suit].name} ${cardNum(x)}`]), (target) => use({ target }));
    }
    case 's12': case 's13': case 's14': case 's15': return pickSys('Click a system you control for 3 ships.', (s) => controls(s), (s) => use({ sys: s }));
    case 's17': {
      const picked = [];
      ui.flow = { title: 'Far-Listeners', hint: 'Pick hand cards to trade away (optional).', controls: () => myHand().map((x) => `<button class="btn sm ${picked.includes(x) ? 'on' : ''}" data-do="flow:${x}">${SUITS[cardSuit(x)].name} ${cardNum(x)}</button>`).join(''), on: (x) => { const i = picked.indexOf(x); if (i >= 0) picked.splice(i, 1); else picked.push(x); app.render(); }, confirm: () => use({ cards: picked }), confirmLabel: 'Discard and draw' };
      return app.render();
    }
    case 's20': {
      const opts = [];
      for (const q of rivals) { for (const r of new Set(PL(q).res.filter(Boolean))) opts.push([JSON.stringify({ from: q, res: r }), `${nameOf(q)}'s ${RESOURCE_NAMES[r]}`]); for (const x of PL(q).cards) opts.push([JSON.stringify({ from: q, take: x }), `${nameOf(q)}'s ${COUNCIL[x].name}`]); }
      if (!opts.length) return toast('Nothing to steal.');
      return chooseList('Steal what?', opts, (v) => use(JSON.parse(v)));
    }
    case 's24': { const opts = P.res.map((r, i) => r && [i, `Trade your ${RESOURCE_NAMES[r]}`]).filter(Boolean); return chooseList('Trade in which resource for an Artifact?', opts, (i) => use({ slot: +i })); }
    case 'x24': { if (!P.trophies.length) return toast('You have no trophies.'); return chooseList('Return a trophy to send an envoy to', g.council.map((s, i) => [i, COUNCIL[s.card].name]), (i) => use({ slot: +i })); }
    case 'x25': {
      const opts = [['clear', 'Discard this to clear Arms Infamy']];
      for (const [o, k] of Object.entries(P.captives)) if (k > 0) g.council.forEach((s, i) => opts.push([JSON.stringify({ release: +o, slot: i }), `Release ${nameOf(+o)}'s envoy to secure ${COUNCIL[s.card].name}`]));
      return chooseList("Despot's Pride", opts, (v) => (v === 'clear' ? use() : use(JSON.parse(v))));
    }
    case 'x27': return chooseList('Declare which ambition?', Object.keys(AMBITIONS).filter((a) => !g.markers.some((m) => m.at === a)).map((a) => [a, ambName(a)]), (ambition) => use({ ambition }));
    case 'x28': {
      const opts = [['clear', 'Discard this to clear Alloy and Fuel Infamy']];
      P.res.forEach((r, i) => { if (r === 'alloy' || r === 'fuel') for (const t of RESOURCES) opts.push([JSON.stringify({ slot: i, res: t }), `Swap ${RESOURCE_NAMES[r]} (slot ${i + 1}) for ${RESOURCE_NAMES[t]}`]); });
      return chooseList("Magnate's Bargain", opts, (v) => (v === 'clear' ? use({ clear: true }) : use(JSON.parse(v))));
    }
  }
  toast('That card has no prelude ability.');
}

export function clickSystem(sys) {
  const f = ui.flow;
  if (f?.pick === 'system') {
    const t = f.targets?.();
    if (t && !t.includes(sys)) { toast(`${sysName(sys)} isn't a valid choice.`); return; }
    return f.onSystem(sys);
  }
  const d = G()?.decision;
  if (d?.p === ME() && decisionPick[d.kind]) decisionPick[d.kind](sys);
}
// What glows on the map: the systems the open flow (or a pending choice) will accept.
export function highlightTargets() {
  const f = ui.flow, d = G().decision, ids = {};
  if (f?.pick === 'system') { for (const id of f.targets?.() ?? []) ids[id] = f.mark?.() ?? 'tgt'; if (f.from) ids[f.from] = 'src'; }
  else if (d?.p === ME() && d.kind === 'rescue') for (const [id, m] of Object.entries(G().map)) if (m.kind === 'gate') ids[id] = 'tgt';
  app.board?.highlight(ids);
}
const decisionPick = { rescue: (sys) => { if (G().map[sys].kind === 'gate') send({ type: 'choose', sys }); } };

/* ---------- decisions ---------- */
export function renderDecision() {
  const g = G(), d = g.decision, box = $('#decision');
  if (box.onclick && !d) return; // a local chooser is open
  box.classList.remove('draft');
  if (g.phase === 'draft' && g.draft) return renderDraft(box);
  if (!d || d.p !== ME()) { if (!box.onclick) box.hidden = true; return; }
  box.onclick = null;
  const P = PL(ME()), choose = (a) => send({ type: 'choose', ...a });
  const B = (label, a, cls = '') => `<button class="btn ${cls}" data-choose='${esc(JSON.stringify(a))}'>${label}</button>`;
  let h = '';
  switch (d.kind) {
    case 'overflow': {
      ui.keep ??= d.pool.slice(0, d.open);
      h = `<h4>Too many resources</h4><p>You can hold ${d.open}. Click resources to choose which to keep.</p><div class="row">${d.pool.map((r, i) => `<button class="btn sm ${ui.keepIdx?.includes(i) ?? i < d.open ? 'on' : ''}" data-keep="${i}">${resChip(r)} ${RESOURCE_NAMES[r]}</button>`).join('')}</div><div class="row"><button class="btn pri" data-keepok>Keep selected</button></div>`;
      break;
    }
    case 'mulligan': h = `<h4>Your opening hand</h4><p>As the second player you may discard all six cards and draw six new ones once.</p><div class="row">${B('Keep this hand', { redraw: false }, 'pri')}${B('Redraw', { redraw: true })}</div>`; break;
    case 'learned': ui.learn ??= []; h = `<h4>Well Read: keep 2 Legacies</h4><div class="opts">${d.offer.map((x) => cardHTML('legacy', LEGACY[x], 'md' + (ui.learn.includes(x) ? ' sel' : ''), `data-learn="${x}"`)).join('')}</div><div class="row"><button class="btn pri" data-learnok ${ui.learn.length === 2 ? '' : 'disabled'}>Keep these two</button></div>`; break;
    case 'generous': h = `<h4>Openhanded</h4><p>Give a Syndicate card to ${esc(nameOf(d.to))}, the rival with the least renown.</p><div class="row">${P.cards.filter((c) => COUNCIL[c].kind === 'syndicate').map((c) => B(esc(COUNCIL[c].name), { card: c })).join('')}</div>`; break;
    case 'gain-any': h = `<h4>Gain a resource</h4><div class="row">${RESOURCES.map((r) => B(`${resChip(r)} ${RESOURCE_NAMES[r]}`, { res: r })).join('')}</div>`; break;
    case 'bold': ui.bold ??= []; h = `<h4>Rousing: send an envoy to any Council cards</h4><div class="row">${g.council.map((s, i) => `<button class="btn sm ${ui.bold.includes(i) ? 'on' : ''}" data-bold="${i}">${esc(COUNCIL[s.card].name)}</button>`).join('')}</div><div class="row"><button class="btn pri" data-boldok>Send</button></div>`; break;
    case 'far-listen':
      if (d.target === undefined) h = `<h4>Far-Listeners</h4><p>Look at a rival's hand?</p><div class="row">${g.players.map((_, q) => q).filter((q) => q !== ME()).map((q) => B(esc(nameOf(q)), { target: q })).join('')}${B('Skip', { target: null })}</div>`;
      else { ui.swap ??= {}; h = `<h4>${esc(nameOf(d.target))}'s hand</h4><p>Pick one of theirs and one of yours to swap, or skip.</p><div class="row">${d.theirHand.map((c) => `<button class="btn sm ${ui.swap.take === c ? 'on' : ''}" data-take="${c}">${SUITS[cardSuit(c)].name} ${cardNum(c)}</button>`).join('')}</div><div class="row">${myHand().map((c) => `<button class="btn sm ${ui.swap.give === c ? 'on' : ''}" data-give="${c}">Give ${SUITS[cardSuit(c)].name} ${cardNum(c)}</button>`).join('')}</div><div class="row"><button class="btn pri" data-swapok ${ui.swap.take && ui.swap.give ? '' : 'disabled'}>Swap</button>${B('No swap', { target: d.target })}</div>`; }
      break;
    case 'rescue': h = `<h4>Return to the map</h4><p>You have no ships or starports left. Click a gate on the map to place 3 fresh ships.</p>`; break;
    case 'ransack': h = `<h4>Plunder the Council</h4><p>You destroyed a city of ${esc(nameOf(d.victim))}. Take one Council card with their envoys; every rival envoy on it becomes your trophy.</p><div class="row">${g.council.map((s, i) => ((s.envoys[d.victim] ?? 0) > 0 ? B(esc(COUNCIL[s.card].name), { slot: i }) : '')).join('')}</div>`; break;
    case 'cherished': h = `<h4>Cherished</h4><p>The attacker took trophies. Send an envoy to the Council?</p><div class="row">${g.council.map((s, i) => B(esc(COUNCIL[s.card].name), { slot: i })).join('')}${B('No', { slot: null })}</div>`; break;
    case 'b-sensors': h = `<h4>Foresight Grid</h4><p>Pull fresh ships from adjacent systems into the battle?</p><div class="row">${B('No', { moves: [] })}${g.map[g.battle.sys].adj.filter((x) => freshIn(x) > 0).map((x) => B(`All ${freshIn(x)} from ${sysName(x)}`, { moves: [{ from: x, n: freshIn(x) }] })).join('')}</div>`; break;
    case 'b-dice': {
      const L = d.limits; ui.dice ??= { assault: 0, skirmish: Math.min(6, L.total), raid: 0 };
      const D = ui.dice, tot = D.assault + D.skirmish + D.raid;
      const st = (k, max) => `<span class="dk" style="--d:${DICE_COL[k]}"><span class="sw"></span><span class="h">${k}</span><span class="step"><button class="btn sm" data-dice="${k}:-" ${D[k] <= 0 ? 'disabled' : ''}>−</button><b>${D[k]}</b><button class="btn sm" data-dice="${k}:+" ${D[k] >= max || tot >= L.total ? 'disabled' : ''}>+</button></span></span>`;
      h = `<h4>Roll for battle at ${sysName(g.battle.sys)}</h4><p>Up to ${L.total} dice (one per attacking ship, plus bonuses), at most 6 of a kind.${L.raid ? '' : ' No raid dice here.'}${L.wary ? ' Cautious: no more assault than skirmish.' : ''} Skirmish: steady hits. Assault: more hits, but they can hit you and draw intercepts. Raid: keys to steal and building hits.</p><div class="row">${st('skirmish', 6)}${st('assault', 6)}${L.raid ? st('raid', Math.min(6, L.raid)) : ''}</div><div class="row"><button class="btn pri" data-diceok ${tot ? '' : 'disabled'}>Roll ${tot}</button></div>`;
      break;
    }
    case 'b-reroll': {
      ui.rr ??= [];
      const b = d.budget;
      h = `<h4>Reroll?</h4><p>${b.any ? 'Seer\'s Insight: reroll any dice once.' : [b.skirmish && `${b.skirmish} skirmish`, b.assault && `${b.assault} assault`, b.raid && `${b.raid} raid`].filter(Boolean).join(', ') + ' dice may be rerolled.'}</p><div class="row">${g.battle.rolls.map((r, i) => `<button class="btn sm ${ui.rr.includes(i) ? 'on' : ''}" data-rr="${i}">${dieLabel(r)}</button>`).join('')}</div><div class="row"><button class="btn pri" data-rrok>${ui.rr.length ? 'Reroll ' + ui.rr.length : 'Keep the roll'}</button></div>`;
      break;
    }
    case 'b-assign': {
      ui.assign ??= { own: 'spread', enemy: 'focus', building: 'city' };
      const A = ui.assign, f = g.battle.faces;
      const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="btn sm ${A[k] === v ? 'on' : ''}" data-assign="${k}:${v}">${l}</button>`).join('')}</div>`;
      h = `<h4>Resolve the roll</h4><p>${f.hit} hit${f.hit === 1 ? '' : 's'}, ${f.bhit} building hit${f.bhit === 1 ? '' : 's'}, ${f.key} key${f.key === 1 ? '' : 's'}, ${f.self} self-hit${f.self === 1 ? '' : 's'}${f.intercept ? ', and an intercept: each fresh defender hits you once' : ''}.</p>
        <div class="row"><span class="lbl">Your ships</span>${seg('own', [['spread', 'Damage first'], ['focus', 'Lose ships first']])}</div>
        <div class="row"><span class="lbl">Their ships</span>${seg('enemy', [['focus', 'Destroy first'], ['spread', 'Damage first']])}</div>
        <div class="row"><span class="lbl">Buildings</span>${seg('building', [['city', 'Cities first'], ['starport', 'Starports first']])}</div>
        <div class="row"><button class="btn pri" data-assignok>Resolve</button></div>`;
      break;
    }
    case 'b-raid': h = `<h4>Raid: ${g.battle.keys} key${g.battle.keys === 1 ? '' : 's'} left</h4><div class="row">${d.options.map((o) => B(`${o.card ? esc(COUNCIL[o.card].name) : RESOURCE_NAMES[o.what]} (${o.cost} keys)`, { take: o.card ? { card: o.card } : { res: o.res } })).join('')}${B('Stop raiding', { take: null })}</div>`; break;
    case 'rising-tide': h = `<h4>Rising Tide</h4><p>Place a ship in each system of one sector.</p><div class="row">${[...new Set(Object.values(g.map).map((m) => m.sector))].map((s) => B(`Sector ${ROMAN[s - 1]}`, { sector: s })).join('')}</div>`; break;
    case 'crowds-will': h = `<h4>Crowd's Will</h4><p>Declare any ambition?</p><div class="row">${Object.keys(AMBITIONS).map((a) => B(ambName(a), { ambition: a })).join('')}${B('No', { ambition: null })}</div>`; break;
    case 'infamy-spreads': h = `<h4>Infamy Spreads</h4><p>Name a resource: every player, you included, takes Infamy for it.</p><div class="row">${RESOURCES.map((r) => B(RESOURCE_NAMES[r], { res: r })).join('')}${B('Skip', { res: null })}</div>`; break;
    case 'freedom-anthem': {
      const list = Object.entries(g.board).flatMap(([s, b]) => b.buildings.filter((x) => x.kind === 'city' && (x.p === ME() || b.control === ME())).map((x) => ({ s, x })));
      h = `<h4>Freedom Anthem</h4><p>Send a city you control home. If you do, you may seize the initiative.</p><div class="row">${list.map(({ s, x }) => B(`${nameOf(x.p)}'s city at ${sysName(s)} and seize`, { building: x.id, seize: true }) + B(`Just send it home`, { building: x.id, seize: false })).join('')}${B('Skip', { building: null })}</div>`;
      break;
    }
    case 'feud': h = `<h4>Syndicate Feud</h4><p>Steal a Syndicate card from a rival?</p><div class="row">${g.players.flatMap((Q, q) => (q === ME() ? [] : Q.cards.map((c) => B(`${esc(nameOf(q))}'s ${esc(COUNCIL[c].name)}`, { from: q, take: c })))).join('')}${B('Skip', { take: null })}</div>`; break;
    default: h = `<h4>${esc(d.kind)}</h4><div class="row">${B('Continue', {})}</div>`;
  }
  box.hidden = false; box.innerHTML = h;
}
const dieLabel = (r) => `${r.type[0].toUpperCase()}: ${DICE[r.type][r.face].join('+') || 'blank'}`;
$('#decision').addEventListener('click', (e) => {
  if ($('#decision').onclick) return;
  const g = G(), d = g?.decision;
  const t = e.target.closest('button,[data-learn]'); if (!t) return;
  const ds = t.dataset;
  if (ds.choose) { const a = JSON.parse(ds.choose); resetDecisionUI(); return send({ type: 'choose', ...a }); }
  if (!d) return;
  if (ds.keep !== undefined) { const i = +ds.keep; ui.keepIdx ??= d.pool.map((_, k) => k).slice(0, d.open); const k = ui.keepIdx.indexOf(i); if (k >= 0) ui.keepIdx.splice(k, 1); else if (ui.keepIdx.length < d.open) ui.keepIdx.push(i); return renderDecision(); }
  if ('keepok' in ds) { const idx = ui.keepIdx ?? d.pool.map((_, k) => k).slice(0, d.open); const keep = idx.sort((a, b) => a - b).map((i) => d.pool[i]); resetDecisionUI(); return send({ type: 'choose', keep }); }
  if (ds.learn) { const i = ui.learn.indexOf(ds.learn); if (i >= 0) ui.learn.splice(i, 1); else if (ui.learn.length < 2) ui.learn.push(ds.learn); return renderDecision(); }
  if ('learnok' in ds) { const keep = ui.learn; resetDecisionUI(); return send({ type: 'choose', keep }); }
  if (ds.bold !== undefined) { const i = +ds.bold, k = ui.bold.indexOf(i); if (k >= 0) ui.bold.splice(k, 1); else ui.bold.push(i); return renderDecision(); }
  if ('boldok' in ds) { const slots = ui.bold; resetDecisionUI(); return send({ type: 'choose', slots }); }
  if (ds.take) { ui.swap.take = ds.take; return renderDecision(); }
  if (ds.give) { ui.swap.give = ds.give; return renderDecision(); }
  if ('swapok' in ds) { const a = { target: d.target, ...ui.swap }; resetDecisionUI(); return send({ type: 'choose', ...a }); }
  if (ds.dice) { const [k, dir] = ds.dice.split(':'); ui.dice[k] += dir === '+' ? 1 : -1; return renderDecision(); }
  if ('diceok' in ds) { const a = ui.dice; resetDecisionUI(); return send({ type: 'choose', ...a }); }
  if (ds.rr !== undefined) { const i = +ds.rr, k = ui.rr.indexOf(i); if (k >= 0) ui.rr.splice(k, 1); else ui.rr.push(i); return renderDecision(); }
  if ('rrok' in ds) { const dice = ui.rr; resetDecisionUI(); return send({ type: 'choose', dice }); }
  if (ds.assign) { const [k, v] = ds.assign.split(':'); ui.assign[k] = v; return renderDecision(); }
  if ('assignok' in ds) { const a = ui.assign; resetDecisionUI(); return send({ type: 'choose', ...a }); }
});
function resetDecisionUI() { for (const k of ['keep', 'keepIdx', 'learn', 'bold', 'swap', 'dice', 'rr', 'assign']) delete ui[k]; }

function renderDraft(box) {
  const g = G(), D = g.draft, me = ME(), P = PL(me) ?? {}, mine = D.picker === me;
  const needLeader = mine && !P.leader && D.leaders.length > 0, needLegacy = mine && !P.legacies?.length && D.legacies.length > 0;
  const card = (kind, c, can) => cardHTML(kind, c, 'md' + (can ? '' : ' off'), can ? `data-pick-draft="${c.id}"` : '');
  const want = [g.players.some((x) => x.leader) || D.leaders.length ? 'a Leader' : '', g.players.some((x) => x.legacies.length) || D.legacies.length ? 'a Legacy' : ''].filter(Boolean).join(' and ');
  box.hidden = false; box.classList.add('draft');
  box.innerHTML = `<h4>${mine ? 'Your pick' : esc(nameOf(D.picker)) + ' is picking'}</h4><p>In reverse turn order, each power takes one card at a time until everyone has ${want}.</p>
    ${D.leaders.length ? `<div class="h">Leaders</div><div class="opts">${D.leaders.map((id) => card('leader', LEADER[id], needLeader)).join('')}</div>` : ''}
    ${D.legacies.length ? `<div class="h">Legacies</div><div class="opts">${D.legacies.map((id) => card('legacy', LEGACY[id], needLegacy)).join('')}</div>` : ''}`;
}
$('#decision').addEventListener('click', (e) => { const p = e.target.closest('[data-pick-draft]'); if (p) send({ type: 'pick', card: p.dataset.pickDraft }); });
