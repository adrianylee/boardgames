import { createGame, applyAction, getPlayerView, getLegalActions, bonuses, score } from '../../src/engine.js';
import { loadTheme, THEME, COLORS, cardHtml, nobleHtml, chip, icon, esc, tipHtml, nobleTip } from './cardview.js';
import { fx, init as fxInit, dur, sleep, rectOf, fly, pop, bump, banner, confetti } from './fx.js';
import { chooseAction, makeRng } from './ai.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const HUMAN = 'you';
const SEATS = [{ id: 'you', name: 'You', spirit: 'gold' }, { id: 'vesper', name: 'Madame Vesper', spirit: 'green' }, { id: 'tom', name: 'Old Tom', spirit: 'black' }];
const seatName = id => SEATS.find(s => s.id === id).name;
const TIERS = { 1: ['I', 'Highballs & easy pours'], 2: ['II', 'Classic cocktails'], 3: ['III', 'Signature & tiki'] };
const params = new URLSearchParams(location.search);

let state = null, ui = null, aiRng = null, gameToken = 0, looping = false;
const tipEl = () => $('#tip');

function coin(c, extra = '') {
  const s = THEME.spirits[c];
  return `<span class="coin ${extra}" data-c="${c}" style="--c:${s.color};--rim:${s.rim};--ink:${s.ink}">${icon(c)}</span>`;
}

// ---------- rendering ----------
function render(hold = []) {
  hideTip();
  const view = getPlayerView(state, HUMAN);
  const humanTurn = state.currentPlayer === HUMAN && !ui.auto && state.phase !== 'finished';
  const legal = humanTurn ? getLegalActions(state, HUMAN) : [];
  const buyIds = new Set(legal.filter(a => a.type === 'buy').map(a => a.cardId));
  const resIds = new Set(legal.filter(a => a.type === 'reserve' && a.cardId).map(a => a.cardId));
  const resTiers = new Set(legal.filter(a => a.type === 'reserve' && a.tier).map(a => a.tier));
  ui.legal = legal;
  const myB = bonuses(state, HUMAN);

  $('#nobles').innerHTML = `<div class="sect">Patrons</div>` + view.nobles.map(id => nobleHtml(state.nobleDefinitions[id], { cls: humanTurn && state.phase === 'chooseNoble' && legal.some(a => a.nobleId === id) ? 'choosable' : '' })).join('');

  $('#market').innerHTML = [3, 2, 1].map(t => {
    const cnt = view.decks[t];
    const deckSel = ui.cardSel === 'deck:' + t;
    const cards = view.market[t].map((id, i) => {
      if (!id) return `<div class="slot" data-key="slot:${t}:${i}"><div class="empty">Sold out</div></div>`;
      const sel = ui.cardSel === id;
      const cls = [buyIds.has(id) ? 'can-buy' : '', humanTurn && !buyIds.has(id) && resIds.has(id) ? 'can-res' : '', sel ? 'sel' : '', hold.includes('card:' + id) ? 'hold' : ''].join(' ');
      const acts = sel ? `<div class="acts"><button data-act="buy" ${buyIds.has(id) ? '' : 'disabled'}>Buy</button><button data-act="reserve" ${resIds.has(id) ? '' : 'disabled'}>Reserve</button></div>` : '';
      return `<div class="slot" data-key="slot:${t}:${i}">${cardHtml(state.cardDefinitions[id], { cls, bonus: humanTurn ? myB : null }).replace(/<\/div>\s*$/, acts + '</div>')}</div>`;
    }).join('');
    return `<div class="row" data-tier="${t}"><div class="deck t${t} ${cnt ? '' : 'out'} ${resTiers.has(t) ? 'can-res' : ''} ${deckSel ? 'sel' : ''}" data-key="deck:${t}" data-tier="${t}"><b>${TIERS[t][0]}</b><span class="dn">${cnt}</span><small>cards left</small>${deckSel ? `<div class="acts"><button data-act="reserve-deck" ${resTiers.has(t) ? '' : 'disabled'}>Reserve top</button></div>` : ''}</div>${cards}<div class="tlabel"><b>Tier ${TIERS[t][0]}</b><span>${TIERS[t][1]}</span></div></div>`;
  }).join('');

  const sel = ui.sel;
  const selCount = c => sel.filter(x => x === c).length;
  $('#bank').innerHTML = `<div class="piles">${[...COLORS, 'gold'].map(c => {
    const n = state.bank[c], shown = n - selCount(c), can = humanTurn && c !== 'gold' && n > 0;
    const stack = Array.from({ length: Math.min(shown, 7) }, (_, i) => `<span class="cw" style="bottom:${i * 4}px">${coin(c)}</span>`).join('');
    return `<div class="pile ${can ? 'avail' : ''} ${selCount(c) ? 'sel' : ''} ${c === 'gold' ? 'wild' : ''}" data-c="${c}" data-key="bank:${c}" title="${esc(THEME.spirits[c].name)}"><div class="stack">${stack}</div><span class="cnt">${shown}</span><span class="pn">${esc(THEME.spirits[c].short)}</span></div>`;
  }).join('')}</div>
<div class="tray"><div class="tlbl">${humanTurn ? 'Your pour' : 'Bar tray'}</div><div class="slots">${[0, 1, 2].map(i => `<span class="tslot ${sel[i] ? 'full' : ''}">${sel[i] ? coin(sel[i]) : ''}</span>`).join('')}</div><button id="take" ${takeAction() ? '' : 'disabled'}>Take</button><button id="clear" ${sel.length ? '' : 'disabled'}>Clear</button></div>`;

  $('#players').innerHTML = view.players.map(p => playerHtml(p, view, hold, buyIds)).join('');
  $('#prompt').textContent = promptText();
  $('#auto').setAttribute('aria-pressed', ui.auto);
  $('#auto').classList.toggle('on', ui.auto);
  $$('.spd').forEach(b => b.classList.toggle('on', Number(b.dataset.s) === fx.speed));
  renderDialog(legal);
  $('#stage').classList.toggle('myturn', humanTurn);
}

function playerHtml(p, view, hold, buyIds) {
  const seat = SEATS.find(s => s.id === p.id), mine = p.id === HUMAN;
  const b = bonuses(state, p.id);
  const active = state.currentPlayer === p.id;
  const toks = [...COLORS, 'gold'].map(c => `<span class="ptok ${p.tokens[c] ? '' : 'zero'}" data-c="${c}" data-key="ptok:${p.id}:${c}" data-n="${p.tokens[c]}">${coin(c)}<i>${p.tokens[c]}</i></span>`).join('');
  const cols = COLORS.map(c => {
    const ids = p.purchased.filter(id => state.cardDefinitions[id].bonus === c);
    const off = ids.length > 1 ? Math.min(13, Math.floor(76 / (ids.length - 1))) : 13;
    const tiles = ids.map((id, i) => `<div class="tile ${hold.includes('tab:' + id) ? 'hold' : ''}" data-id="${id}" data-tip="${id}" data-key="tab:${id}" style="top:${i * off}px;--acc:${THEME.spirits[c].color}"><img src="${THEME.cards[id].art}" alt="" draggable="false"><span class="tp">${state.cardDefinitions[id].points || ''}</span></div>`).join('');
    return `<div class="tcol" data-c="${c}"><div class="tb" style="--c:${THEME.spirits[c].color};--ink:${THEME.spirits[c].ink}">${icon(c)}<b data-bonus="${c}">${b[c]}</b></div><div class="tstack">${tiles}</div></div>`;
  }).join('');
  const res = [0, 1, 2].map(i => {
    const r = p.reserved[i];
    if (!r) return `<div class="rslot empty" data-key="res:${p.id}:${i}"></div>`;
    if (typeof r === 'string') {
      const d = state.cardDefinitions[r], sel = ui.cardSel === r, can = buyIds.has(r);
      return `<div class="rslot"><div class="rcard ${can ? 'can-buy' : ''} ${sel ? 'sel' : ''} ${hold.includes('res:' + p.id + ':' + i) ? 'hold' : ''}" data-id="${r}" data-tip="${r}" data-key="res:${p.id}:${i}" data-points="${d.points}" data-bonus="${d.bonus}" style="--acc:${THEME.spirits[d.bonus].color}"><img src="${THEME.cards[r].art}" alt="" draggable="false"><span class="pts">${d.points || ''}</span><span class="bonus">${icon(d.bonus)}</span><div class="rc">${COLORS.filter(c => d.cost[c] > 0).map(c => `<u style="background:${THEME.spirits[c].color};color:${THEME.spirits[c].ink}">${d.cost[c]}</u>`).join('')}</div>${sel ? `<div class="acts"><button data-act="buy" ${can ? '' : 'disabled'}>Buy</button></div>` : ''}</div></div>`;
    }
    return `<div class="rslot"><div class="rcard back ${hold.includes('res:' + p.id + ':' + i) ? 'hold' : ''}" data-key="res:${p.id}:${i}"><b>${TIERS[r.tier][0]}</b></div></div>`;
  }).join('');
  const nobs = p.nobles.map(id => `<div class="pnob ${hold.includes('nob:' + p.id + ':' + id) ? 'hold' : ''}" data-key="nob:${p.id}:${id}" data-tip="n:${id}" data-id="${id}"><img src="${THEME.patrons[id].art}" alt="${esc(THEME.patrons[id].name)}" draggable="false"></div>`).join('');
  const nt = Object.values(p.tokens).reduce((a, c) => a + c, 0);
  return `<section class="player ${active ? 'active' : ''} ${mine ? 'me' : ''}" data-pid="${p.id}" data-key="pl:${p.id}">
<header><span class="av">${coin(seat.spirit)}</span><span class="pname">${esc(seat.name)}</span><span class="tcount ${nt > 10 ? 'over' : ''}">${nt}/10 tokens</span><span class="score" data-key="score:${p.id}" data-score="${p.score}"><b>${p.score}</b> pts</span></header>
<div class="ptoks">${toks}</div><div class="pbody"><div class="tab">${cols}</div><div class="rside"><div class="rlbl">Reserved</div><div class="rrow">${res}</div><div class="nrow">${nobs}</div></div></div></section>`;
}

function renderDialog(legal) {
  const d = $('#dialog');
  const p = state.players.find(q => q.id === HUMAN);
  if (state.phase === 'finished') {
    const w = state.result.winners.map(seatName).join(' and ');
    const rows = state.result.standings.map(s => `<li><span>${esc(seatName(s.id))}</span><b>${s.points} pts</b><small>${s.developments} drinks</small></li>`).join('');
    d.className = 'dialog show end';
    d.innerHTML = `<div class="dbox"><h2>Last call!</h2><p class="big">${esc(w)} ${state.result.winners.length > 1 ? 'share the win' : 'wins'}</p><ol>${rows}</ol><button id="newgame2">Pour another round</button></div>`;
    return;
  }
  if (state.currentPlayer === HUMAN && !ui.auto && state.phase === 'returnTokens') {
    const need = Object.values(p.tokens).reduce((a, c) => a + c, 0) - 10;
    const have = ui.ret ?? (ui.ret = {});
    const sum = Object.values(have).reduce((a, c) => a + c, 0);
    d.className = 'dialog show';
    d.innerHTML = `<div class="dbox"><h3>Too many bottles</h3><p>Return ${need} token${need > 1 ? 's' : ''} to the bar. Click a bottle to put it back.</p><div class="rtoks">${[...COLORS, 'gold'].filter(c => p.tokens[c] > 0).map(c => `<button class="rtok" data-c="${c}">${coin(c)}<i>${p.tokens[c] - (have[c] ?? 0)}</i>${have[c] ? `<em>-${have[c]}</em>` : ''}</button>`).join('')}</div><div class="dbtn"><button id="ret-undo" ${sum ? '' : 'disabled'}>Undo</button><button id="ret-ok" ${sum === need ? '' : 'disabled'}>Return ${sum}/${need}</button></div></div>`;
    return;
  }
  if (state.currentPlayer === HUMAN && !ui.auto && state.phase === 'chooseNoble') {
    ui.dialog = 'noble';
    d.className = 'dialog show nobledlg';
    d.innerHTML = `<div class="dbox"><h3>Choose a patron</h3><p>Several patrons want to visit your bar. Pick one.</p><div class="nchoices">${legal.map(a => nobleHtml(state.nobleDefinitions[a.nobleId], { cls: 'choosable' })).join('')}</div></div>`;
    return;
  }
  ui.dialog = null;
  d.className = 'dialog';
  d.innerHTML = '';
}

function promptText() {
  if (state.phase === 'finished') return 'The bar is closed. Final scores are in.';
  const cur = state.currentPlayer;
  if (cur !== HUMAN || ui.auto) return ui.auto && cur === HUMAN ? 'Auto-play is mixing your turn.' : `${seatName(cur)} is mixing a move.`;
  if (state.phase === 'returnTokens') return 'Too many bottles. Return tokens to ten.';
  if (state.phase === 'chooseNoble') return 'A patron visits. Choose one.';
  if (ui.sel.length) return takeAction() ? `Taking ${ui.sel.map(c => THEME.spirits[c].short).join(', ')}. Press Take.` : `Picking ${ui.sel.map(c => THEME.spirits[c].short).join(', ')}. Add another spirit.`;
  if (ui.cardSel) return 'Choose Buy or Reserve on the highlighted drink.';
  const can = ui.legal.some(a => a.type === 'buy');
  return can ? 'Your turn. You can afford a drink. Buy it, or take spirits.' : 'Your turn. Take 3 different spirits or 2 of one, or reserve a drink.';
}

// ---------- token selection ----------
function takeAction() {
  const s = ui.sel;
  if (!s.length) return null;
  if (s.length === 2 && s[0] === s[1]) return ui.legal.find(a => a.type === 'takeDouble' && a.color === s[0]) ?? null;
  return ui.legal.find(a => a.type === 'take' && a.colors.length === s.length && s.every(c => a.colors.includes(c))) ?? null;
}
function toggleToken(c) {
  const s = ui.sel, n = s.filter(x => x === c).length;
  if (n === 1 && s.length === 1 && state.bank[c] >= 4) s.push(c);
  else if (n) ui.sel = s.filter(x => x !== c);
  else if (s.length === 2 && s[0] === s[1]) ui.sel = [c];
  else if (s.length < 3) s.push(c);
  else return shake($('.tray'));
  ui.cardSel = null;
  render();
}
function shake(el) { if (el && !fx.reduced) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 240 }); }

// ---------- actions and animation ----------
const cardBack = t => `<div class="card back t${t}"><b>${TIERS[t][0]}</b></div>`;
const centered = (r, w, h) => r && ({ x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - h / 2, w, h });
const R = key => rectOf($(`[data-key="${key}"]`));

async function perform(pid, action) {
  ui.busy = true; ui.sel = []; ui.cardSel = null; ui.ret = null;
  const prev = state;
  let next;
  try { next = applyAction(prev, pid, action); } catch (e) { console.error('illegal action', action, e); ui.busy = false; return; }
  const pp = prev.players.find(p => p.id === pid), np = next.players.find(p => p.id === pid);
  const hold = [], jobs = [];
  const tier = action.cardId ? prev.cardDefinitions[action.cardId].tier : action.tier;
  let cardFrom = null, cardHtmlStr = '', refillId = null, refillTier = null;
  const resIdx = pp.reserved.indexOf(action.cardId);
  if (action.cardId && resIdx < 0) {
    const el = $(`[data-key="card:${action.cardId}"]`);
    cardFrom = rectOf(el); cardHtmlStr = el ? el.outerHTML.replace('can-buy', '').replace('sel', '') : '';
    const t = tier, i = prev.market[t].indexOf(action.cardId);
    refillId = next.market[t][i]; refillTier = t;
  } else if (action.cardId) {
    cardFrom = centered(R(`res:${pid}:${resIdx}`), 128, 164);
    cardHtmlStr = cardHtml(prev.cardDefinitions[action.cardId]);
  } else if (action.type === 'reserve') {
    cardFrom = centered(R(`deck:${tier}`), 128, 164); cardHtmlStr = cardBack(tier);
  }
  const deckFrom = refillTier ? R(`deck:${refillTier}`) : null;
  const nobleBefore = np.nobles.find(id => !pp.nobles.includes(id));
  const nobleEl = nobleBefore ? $(`[data-key="noble:${nobleBefore}"]`) : null;
  const nobleFrom = rectOf(nobleEl), nobleHtmlStr = nobleEl ? nobleEl.outerHTML : '';
  const scoreBefore = score(prev, pid), tokDelta = c => np.tokens[c] - pp.tokens[c];

  if (action.type === 'buy') hold.push('tab:' + action.cardId);
  if (action.type === 'reserve') hold.push(`res:${pid}:${np.reserved.length - 1}`);
  if (refillId) hold.push('card:' + refillId);
  if (nobleBefore) hold.push(`nob:${pid}:${nobleBefore}`);

  state = next;
  render(hold);

  const coinFly = (c, from, to, delay) => fly(coin(c), centered(from, 34, 34), centered(to, 26, 26), { dur: 520, delay, arc: 30 });
  const bankR = c => R(`bank:${c}`), tokR = c => R(`ptok:${pid}:${c}`);
  let d = 0;
  if (action.type === 'take' || action.type === 'takeDouble') {
    for (const c of COLORS) for (let k = 0; k < tokDelta(c); k++) jobs.push(coinFly(c, bankR(c), tokR(c), (d++) * 110));
  } else if (action.type === 'returnTokens') {
    for (const c of [...COLORS, 'gold']) for (let k = 0; k < -tokDelta(c); k++) jobs.push(coinFly(c, tokR(c), bankR(c), (d++) * 110));
  } else if (action.type === 'buy') {
    jobs.push(fly(cardHtmlStr, cardFrom, R('tab:' + action.cardId), { dur: 760, arc: 70, rot: -6 }));
    for (const c of [...COLORS, 'gold']) for (let k = 0; k < -tokDelta(c); k++) jobs.push(coinFly(c, tokR(c), bankR(c), 150 + (d++) * 90));
  } else if (action.type === 'reserve') {
    jobs.push(fly(cardHtmlStr, cardFrom, R(`res:${pid}:${np.reserved.length - 1}`), { dur: 700, arc: 60, rot: 8 }));
    if (tokDelta('gold') > 0) jobs.push(coinFly('gold', bankR('gold'), tokR('gold'), 250));
  }
  await Promise.all(jobs);
  hold.filter(h => !h.startsWith('card:')).forEach(k => $$(`[data-key="${k}"]`).forEach(e => e.classList.remove('hold')));
  if (hold.some(h => h.startsWith('tab:') || h.startsWith('res:'))) { const el = $(`[data-key="${hold[0]}"]`); if (el && !fx.reduced) el.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: dur(300) }); }
  if (refillId) {
    const dest = R('card:' + refillId);
    await fly(cardBack(refillTier), centered(deckFrom, 128, 164), dest, { dur: 560, arc: 30 });
    $$(`[data-key="card:${refillId}"]`).forEach(e => e.classList.remove('hold'));
  }
  const gained = score(next, pid) - scoreBefore;
  if (gained > 0 && !nobleBefore) { pop('+' + gained, R(`score:${pid}`), 'gain'); bump($(`[data-key="score:${pid}"]`)); }
  if (nobleBefore) {
    const dest = R(`nob:${pid}:${nobleBefore}`);
    const pname = THEME.patrons[nobleBefore].name;
    banner(`${esc(pname)} visits ${esc(seatName(pid))}!`, '+3 points', 'noble');
    await fly(nobleHtmlStr, nobleFrom, dest, { dur: 900, arc: 90, rot: 4 });
    $$(`[data-key="nob:${pid}:${nobleBefore}"]`).forEach(e => e.classList.remove('hold'));
    const c = dest ? { x: dest.x + dest.w / 2, y: dest.y + dest.h / 2 } : { x: 900, y: 300 };
    confetti(c.x, c.y, 120, 1.2);
    pop('+' + gained, R(`score:${pid}`), 'gain big'); bump($(`[data-key="score:${pid}"]`));
    await sleep(dur(500));
  }
  ui.busy = false;
}

async function advance() {
  if (looping) return;
  looping = true;
  const my = gameToken;
  try {
    while (my === gameToken) {
      if (state.phase === 'finished') { render(); const w = $('#dialog'); confetti(640, 300, 200, 1.5); confetti(380, 200, 120); confetti(900, 200, 120); break; }
      const pid = state.currentPlayer;
      const human = pid === HUMAN && !ui.auto;
      if (state.phase === 'turn' && ui.lastPlayer !== pid) {
        ui.lastPlayer = pid;
        banner(pid === HUMAN ? 'Your turn' : `${esc(seatName(pid))}`, pid === HUMAN ? 'Pour yourself a move' : 'is mixing', pid === HUMAN ? 'you' : '');
      }
      if (human) { render(); break; }
      render();
      await sleep(Math.max(70, dur(state.phase === 'turn' ? 1000 : 500)));
      if (my !== gameToken) break;
      const act = chooseAction(state, pid, aiRng);
      await perform(pid, act);
    }
  } finally { looping = false; }
}

async function humanDo(action) {
  if (ui.busy || !action) return;
  await perform(HUMAN, action);
  advance();
}

// ---------- tooltip ----------
let tipTimer = 0;
function hideTip() { clearTimeout(tipTimer); const t = tipEl(); if (t) t.classList.remove('show'); }
function showTip(el) {
  const id = el.dataset.tip;
  if (!id) return;
  const t = tipEl();
  t.innerHTML = id.startsWith('n:') ? nobleTip(id.slice(2), state.nobleDefinitions[id.slice(2)]) : tipHtml(id, state.cardDefinitions[id]);
  t.classList.add('show');
  const r = el.getBoundingClientRect(), tw = t.offsetWidth, th = t.offsetHeight;
  let x = r.right + 10; if (x + tw > innerWidth - 6) x = r.left - tw - 10; if (x < 6) x = Math.max(6, Math.min(innerWidth - tw - 6, r.left));
  let y = r.top + r.height / 2 - th / 2; y = Math.max(6, Math.min(innerHeight - th - 6, y));
  t.style.left = x + 'px'; t.style.top = y + 'px';
}

// ---------- boot ----------
function layout() {
  const s = Math.min(innerWidth / 1280, innerHeight / 760), st = $('#stage');
  st.style.transform = `scale(${s})`;
  st.style.left = (innerWidth - 1280 * s) / 2 + 'px'; st.style.top = (innerHeight - 760 * s) / 2 + 'px';
}

function newGame() {
  gameToken++; looping = false;
  const seed = params.has('seed') ? Number(params.get('seed')) : Math.floor(Math.random() * 4294967295);
  state = createGame({ players: SEATS.map(s => s.id), seed, mode: 'standard', nobles: THEME.nobles });
  aiRng = makeRng(seed ^ 0x9e3779b9);
  ui = { sel: [], cardSel: null, ret: null, busy: false, auto: params.get('auto') === '1', lastPlayer: null, legal: [], dialog: null };
  $('#fxlayer').innerHTML = '';
  render();
  advance();
}

function wire() {
  const st = $('#stage');
  st.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('#auto')) { ui.auto = !ui.auto; ui.sel = []; ui.cardSel = null; render(); if (!ui.busy) advance(); return; }
    const sp = t.closest('.spd'); if (sp) { fx.speed = Number(sp.dataset.s); render(); return; }
    if (t.closest('#newgame') || t.closest('#newgame2')) return newGame();
    if (ui.busy || state.phase === 'finished') return;
    if (t.closest('#take')) return humanDo(takeAction());
    if (t.closest('#clear')) { ui.sel = []; return render(); }
    const rt = t.closest('.rtok');
    if (rt) { const c = rt.dataset.c, me = state.players.find(p => p.id === HUMAN), need = Object.values(me.tokens).reduce((a, v) => a + v, 0) - 10; const sum = Object.values(ui.ret ?? {}).reduce((a, v) => a + v, 0); ui.ret = ui.ret ?? {}; if (sum < need && (ui.ret[c] ?? 0) < me.tokens[c]) ui.ret[c] = (ui.ret[c] ?? 0) + 1; return render(); }
    if (t.closest('#ret-undo')) { ui.ret = {}; return render(); }
    if (t.closest('#ret-ok')) return humanDo({ type: 'returnTokens', tokens: { black: 0, white: 0, red: 0, blue: 0, green: 0, gold: 0, ...ui.ret } });
    const nb = t.closest('.noble.choosable');
    if (nb && state.phase === 'chooseNoble') return humanDo({ type: 'chooseNoble', nobleId: nb.dataset.id });
    if (state.currentPlayer !== HUMAN || ui.auto || state.phase !== 'turn') return;
    const pile = t.closest('.pile.avail'); if (pile) return toggleToken(pile.dataset.c);
    const act = t.closest('button[data-act]');
    if (act && !act.disabled) {
      const a = act.dataset.act, id = ui.cardSel;
      if (a === 'buy') return humanDo({ type: 'buy', cardId: id });
      if (a === 'reserve') return humanDo({ type: 'reserve', cardId: id });
      if (a === 'reserve-deck') return humanDo({ type: 'reserve', tier: Number(id.split(':')[1]) });
    }
    const card = t.closest('.slot .card[data-id], .rcard[data-id]');
    if (card && !t.closest('.player:not(.me)')) { ui.cardSel = ui.cardSel === card.dataset.id ? null : card.dataset.id; ui.sel = []; return render(); }
    const deck = t.closest('.deck'); if (deck && !deck.classList.contains('out')) { const k = 'deck:' + deck.dataset.tier; ui.cardSel = ui.cardSel === k ? null : k; ui.sel = []; return render(); }
    if (ui.cardSel) { ui.cardSel = null; render(); }
  });
  st.addEventListener('mouseover', e => { const el = e.target.closest('[data-tip]'); if (!el) return; clearTimeout(tipTimer); tipTimer = setTimeout(() => showTip(el), 140); });
  st.addEventListener('mouseout', e => { if (e.target.closest('[data-tip]')) hideTip(); });
  addEventListener('resize', layout);
}

(async function boot() {
  await loadTheme();
  fx.speed = Number(params.get('speed') ?? 1);
  fxInit($('#stage'), $('#fxlayer'), $('#fxc'));
  layout(); wire();
  newGame();
  window.__game = { get state() { return state; }, get ui() { return ui; }, setAuto(v) { ui.auto = v; render(); if (!ui.busy) advance(); }, setSpeed(v) { fx.speed = v; } };
})();
