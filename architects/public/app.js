/* Architects table client: the room connection, the landing and lobby, and the V2 Terrace Cliffs table driven by
   server frames. The server holds the engine; this page only sees its own seat's getPlayerView and legal moves. */
import { Scene, shapeSvg, PCOL, PSHAPE_NAME, QS, REDUCED, THREE } from './scene.js';
import { RES, OPEN, SEAT_IDS, BLD, APP, sumArr, pl, handLen, strength, boardTotal, actorOf, cardPotential } from './scenario.js';
import { celebrate, POP, POP_STREAMERS } from './celebrate.js';

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage may be blocked */ } }, del: (k) => { try { localStorage.removeItem(k); } catch { /* storage may be blocked */ } } };
const KEY = { seat: (code) => 'architects-seat-' + code, name: 'architects-name', last: 'architects-last', theme: 'architects-theme', sound: 'architects-sound' };

/* ---------- names: buildings and apprentices from the shared art, people from the seats ---------- */
const bName = (id) => ARCH_BUILDINGS.name(id);
const aName = (id) => ARCH_APPRENTICES.name(id);
const named = (text) => String(text).replace(/\{([ab]):([\w-]+)\}/g, (_, k, id) => (k === 'b' ? bName(id) : aName(id)));
const RES_NAME = { wood: 'Wood', stone: 'Stone', clay: 'Clay', gold: 'Gold', marble: 'Marble', silver: 'Silver' };
const SKILL_NAME = { carpentry: 'Carpentry', tiling: 'Tiling', masonry: 'Masonry' };
const LOC_NAME = { forest: 'Forest', quarry: 'Quarry', mines: 'Mines', silversmith: 'Silversmith', storehouse: 'Storehouse', workshop: 'Workshop', 'town-centre': 'Town Centre', 'tax-stand': 'Tax Stand', guardhouse: 'Watch Keep', 'black-market': 'Black Market', guildhall: 'Guildhall' };
const resName = (r) => RES_NAME[r];
const resTxt = (o, sep = ', ') => Object.entries(o).filter(([, n]) => n).map(([r, n]) => `${n} ${resName(r)}`).join(sep) || 'nothing';
const pName = (pid) => App.f?.seats.find((x) => x.pid === pid)?.name ?? pid;

function effectText(e) {
  switch (e.kind) {
    case 'gain': return `Gain ${resTxt(e.resources)}`;
    case 'virtue': return `${e.amount > 0 ? '+' : ''}${e.amount} Virtue`;
    case 'draw': return `Draw ${e.amount} plan${e.amount > 1 ? 's' : ''}`;
    case 'score': {
      const m = e.metric.startsWith('skill:') ? SKILL_NAME[e.metric.slice(6)] + ' skill' : e.metric === 'buildings' ? 'building' : e.metric === 'cathedral-level' ? 'cathedral level' : resName(e.metric);
      return `${e.multiplier ?? 1} pt per ${e.divisor > 1 ? e.divisor + ' ' : ''}${m}`;
    }
    case 'majority': return `Most ${e.metric === 'buildings' ? 'buildings' : resName(e.metric)}: +${e.amount} pts`;
    default: return e.kind;
  }
}
function bInfo(id) {
  const b = BLD[id];
  return { id, name: bName(id), cost: b.cost, costTxt: resTxt(b.cost), skills: b.skills, virtue: b.virtue, points: b.points, now: b.effects.map(effectText), end: b.endEffects.map((e) => 'End: ' + effectText(e)) };
}
function aInfo(id) {
  const a = APP[id], notes = [];
  if (a.modifiers.workers) for (const [l, n] of Object.entries(a.modifiers.workers)) notes.push(`+${n} strength at ${LOC_NAME[l]}`);
  if (a.modifiers.hireDiscount) notes.push('Hiring costs 1 less');
  if (a.modifiers.captureDiscount) notes.push('Captures cost 1 less');
  if (a.modifiers.guardhouseDiscount) notes.push('Watch Keep costs 1 less');
  for (const [ev, es] of Object.entries(a.triggers)) notes.push(`${ev.startsWith('place:') ? 'On ' + LOC_NAME[ev.slice(6)] : ev === 'build' ? 'On build' : 'On reset'}: ${es.map(effectText).join(', ')}`);
  for (const t of a.trades) notes.push(`Trade ${resTxt(t.cost)} for ${resTxt(t.gain)}`);
  return { id, name: aName(id), skills: a.skills, virtue: a.virtue, notes };
}

/* ---------- state ---------- */
const App = { S: null, f: null, s: null, prev: null, human: null, gameNo: null, sel: new Set(), byLoc: {}, cmds: [], ctx: null, pending: false, errors: [], screen: null, first: true, lastNudge: 0, lastCheer: 0 };
window.__arch = { App, Scene, get s() { return App.s; }, get f() { return App.f; }, send: (a) => send(a), drop: () => ws?.close() };

/* ---------- shared board3 art ---------- */
const ART_URL = {};
const racerSvg = (id, cls = 'ac-art') => ARCH_APPRENTICES.svg(id).replace('<svg', `<svg class="${cls}" aria-hidden="true" preserveAspectRatio="xMidYMax meet"`);
async function prepArt() { for (const id of Object.keys(BLD)) ART_URL[id] = await ARCH_BUILDINGS.cardImage(id, THREE, 256); }

/* ---------- icons ---------- */
const IC = {
  wood: '<rect x="3" y="7" width="16" height="10" rx="2" fill="#b9814f"/><ellipse cx="19" cy="12" rx="2.6" ry="5" fill="#e6c9a0"/>',
  stone: '<polygon points="3,17 5,9 11,5 19,8 21,16 13,20" fill="#aeb4bd"/><path d="M5 9l8 4 8-5" fill="none"/>',
  clay: '<rect x="3" y="7" width="18" height="10" rx="2" fill="#d0694a"/><path d="M3 12h18M9 7v5M15 12v5" fill="none"/>',
  gold: '<polygon points="2,18 6,9 18,9 22,18" fill="#f7bb2f"/><path d="M8 13h8" fill="none"/>',
  marble: '<polygon points="12,3 21,8 21,17 12,22 3,17 3,8" fill="#f7f4ee"/><path d="M3 8l9 5 9-5M12 13v9" fill="none"/>',
  silver: '<circle cx="12" cy="12" r="9" fill="#dae2ec"/><circle cx="12" cy="12" r="5" fill="none"/>',
  virtue: '<path d="M12 2l2.6 6.4L21 9l-5 4.4L17.5 20 12 16.6 6.5 20 8 13.4 3 9l6.4-.6z" fill="#b98cf0"/>',
  debt: '<rect x="5" y="3" width="14" height="18" rx="2" fill="#f2a79d"/><path d="M9 8h6M9 12h6" fill="none"/>',
  plans: '<rect x="4" y="3" width="16" height="18" rx="2" fill="#bfe0ff"/><path d="M7 8h10M7 12h10M7 16h6" fill="none"/>',
  cath: '<path d="M12 1v5M10 3h4M6 21V11l6-5 6 5v10zM10 21v-5a2 2 0 0 1 4 0v5" fill="#f7f4ee"/>',
  carpentry: '<path d="M3 15l12-9 6 6-12 9z" fill="#b9814f"/><path d="M7 14l2 2M10 12l2 2M13 10l2 2" fill="none"/>',
  tiling: '<rect x="3" y="3" width="8" height="8" fill="#d0694a"/><rect x="13" y="3" width="8" height="8" fill="#f7f4ee"/><rect x="3" y="13" width="8" height="8" fill="#f7f4ee"/><rect x="13" y="13" width="8" height="8" fill="#d0694a"/>',
  masonry: '<path d="M3 18L14 5l7 5-11 13z" fill="#aeb4bd"/><path d="M14 5l-2 6" fill="none"/>',
  jail: '<rect x="3" y="4" width="18" height="16" rx="2" fill="#c9cdd3"/><path d="M8 4v16M12 4v16M16 4v16" fill="none"/>',
  rope: '<circle cx="12" cy="12" r="8" fill="#e6c9a0"/><circle cx="12" cy="12" r="3.5" fill="#fff"/>',
  star: '<path d="M12 2l2.6 6.4L21 9l-5 4.4L17.5 20 12 16.6 6.5 20 8 13.4 3 9l6.4-.6z" fill="#fff"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" fill="#ffd98a"/>',
};
const icon = (n, title) => `<svg class="ic" viewBox="0 0 24 24" stroke="#2b2e33" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" ${title ? 'role="img"' : 'aria-hidden="true"'}>${title ? `<title>${esc(title)}</title>` : ''}${IC[n]}</svg>`;
const costHtml = (cost) => Object.entries(cost).filter(([, n]) => n).map(([r, n]) => `<span>${n}${icon(r, resName(r))}</span>`).join('');
const virtueChip = (v) => (v ? `<span class="vchip${v < 0 ? ' neg' : ''}" title="Virtue">${v > 0 ? '+' : ''}${v}${icon('virtue')}</span>` : '');

/* ---------- cards ---------- */
function buildingCard(id, { cls = '', attrs = '' } = {}) {
  const b = bInfo(id), color = b.skills.length > 1 ? 'mixed' : b.skills[0] ?? 'none', lines = [...b.now, ...b.end];
  return `<button class="bcard ${cls}" data-color="${color}" data-pv="b:${id}" ${attrs}>
    <span class="bc-meta"><span class="bc-cost" title="Cost: ${esc(b.costTxt)}">${costHtml(b.cost)}</span>${virtueChip(b.virtue)}<span class="coin" title="${b.points} points">${b.points}</span></span>
    <img class="bc-art" src="${ART_URL[id] ?? ''}" alt="">
    <span class="bc-title">${esc(b.name)}${b.skills.map((k) => icon(k, 'Needs ' + SKILL_NAME[k])).join('')}</span>
    <span class="bc-effect">${lines.length ? lines.map(esc).join('. ') + '.' : b.virtue ? 'A virtuous work.' : 'Points only.'}</span></button>`;
}
function apprenticeCard(id, { cls = '', attrs = '', cost = null, bonus = 0, big = false } = {}) {
  const a = aInfo(id), skill = a.skills.length > 1 ? 'mixed' : a.skills[0];
  return `<button class="acard ${cls}${big ? ' big' : ''}" data-skill="${skill}" data-pv="a:${id}" ${attrs}>
    <span class="ac-band"><span>${esc(a.name)}</span>${cost === null ? '' : `<span class="coin silver" title="Hire for ${cost} silver">${cost}</span>`}</span>
    <span class="ac-body">${racerSvg(id)}<span class="ac-text">
      <span class="ac-skills">${a.skills.map((k) => icon(k, SKILL_NAME[k])).join('')}${virtueChip(a.virtue)}${bonus ? `<span class="vchip" title="Silver left on the card">+${bonus}${icon('silver')}</span>` : ''}</span>
      <span class="ac-power">${a.skills.map((k) => SKILL_NAME[k]).join(' + ')}</span>
      <span class="ac-effect">${a.notes.length ? a.notes.map(esc).join('. ') + '.' : 'A steady pair of hands.'}</span></span></span></button>`;
}

/* ---------- derived state ---------- */
const BOX_INFO = {
  forest: 'Gather wood. One more for every worker you already have here.', quarry: 'Gather stone. One more for every worker you already have here.',
  mines: 'Dig clay or gold. More workers dig more.', silversmith: 'Earn silver. More workers earn more.', storehouse: 'Trade resources for virtue or marble, one trade per worker here.',
  workshop: 'Hire an apprentice or draw building plans.', 'town-centre': 'Pay silver to capture every worker a player has in one box.', 'tax-stand': 'Take the whole tax pile. Costs 2 virtue.',
  guardhouse: 'Jail your captives for silver, free your own workers, or pay a debt.', guildhall: 'Build a plan or raise the Cathedral. Workers stay here until the game ends.',
  prison: 'Jailed workers wait here until their owner frees them at the Watch Keep.', captives: 'Captured workers wait here, grouped by owner, until they are jailed or ransomed.',
  cathedral: 'Each stack shows how far a player has raised the Cathedral. Send a worker to the Guildhall to add a level.', bm: 'A Black Market stall. Costs silver and virtue. When all three stalls fill, their workers go to Prison.',
};
const boxLoc = (id) => (id.startsWith('bm') ? { loc: 'black-market', slot: Number(id[2]) } : { loc: id });
const variantsFor = (id) => {
  if (id === 'cathedral') return (App.byLoc.guildhall ?? []).filter((v) => v.cathedral);
  const { loc, slot } = boxLoc(id); return (App.byLoc[loc] ?? []).filter((v) => slot === undefined || v.slot === slot);
};
const seatOf = (pid) => App.f.seats.find((x) => x.pid === pid);
const isBot = (pid) => !!seatOf(pid)?.bot;
const myAuto = () => !!seatOf(App.human)?.auto;
const isOnline = (pid) => isBot(pid) || (App.S?.onlinePids ?? []).includes(pid);
function statusOf(ctx) {
  const s = ctx.s, a = ctx.actor, you = a === App.human;
  if (s.phase === 'finished') return ['Game over', 'The Guildhall is full. Final scores are in.'];
  if (s.phase === 'draft') return ['Draft', ctx.humanTurn ? 'Keep one plan and pass the rest to the left.' : `Everyone keeps one plan and passes the rest. Waiting on ${ctx.waiting.map(pName).join(', ')}.`];
  if (s.phase === 'market-choice') return [you ? 'Your pick' : `${pName(a)} picks`, 'Five Black Market plans, keep one.'];
  if (s.phase === 'reset') return ['Black Market reset', 'Stall workers go to Prison.'];
  if (s.phase === 'discard') return [you ? 'Your turn' : `${pName(a)}'s turn`, you ? `Discard ${ctx.discard.need} plan(s) to keep six.` : 'Trimming their hand.'];
  if (s.phase === 'endgame') return ['Final scoring', 'Endgame effects resolve.'];
  if (you && myAuto()) return ['Your turn', 'Auto-play is choosing for your seat.'];
  if (you) return ['Your turn', pl(s, a).available ? 'Click a glowing dotted box to send a worker.' : 'No free workers. Click a box to take a group back.'];
  return [`${pName(a)}'s turn`, isBot(a) ? 'The bot is thinking.' : isOnline(a) ? 'Thinking.' : 'Away from the table. Nudge them when they are back.'];
}
function buildCtx() {
  const f = App.f, s = f.view, humanTurn = f.mine && !App.pending && !myAuto();
  App.cmds = []; App.byLoc = {};
  const legal = humanTurn ? f.legal.map((v) => ({ ...v, label: named(v.label) })) : [];
  for (const v of legal) (App.byLoc[v.loc] ??= []).push(v);
  return { s, view: s, humanTurn, legal, discard: humanTurn && f.discard ? { need: f.discard } : null, score: f.scores, actor: actorOf(s), waiting: f.waiting, guildMax: f.guildMax };
}
const reg = (cmd) => { App.cmds.push(cmd); return App.cmds.length - 1; };

/* ---------- table rendering ---------- */
function renderChips(ctx) {
  const s = ctx.s;
  $('#chips').innerHTML = `<span class="chip">Round ${Math.floor(s.turnNumber / s.players.length) + 1}</span><span class="chip" title="Silver waiting at the Tax Stand">${icon('silver')}Tax ${s.tax}</span><span class="chip" title="Guildhall spaces filled">Guildhall ${s.guildhall.length}/${ctx.guildMax}</span>${s.finalTurns !== null && s.phase !== 'finished' ? '<span class="chip final">Final round</span>' : ''}<span class="chip sample" title="The printed card faces are not in the source files, so this table plays the engine's scenario pack.">Sample deck</span>`;
}
function nudgeTargets(ctx) { return ctx.waiting.filter((pid) => pid !== App.human && !isBot(pid) && isOnline(pid)); }
function renderTurn(ctx) {
  const [head, sub] = statusOf(ctx), last = App.f.log[0], targets = nudgeTargets(ctx);
  const show = App.nudgeShow && Date.now() - App.nudgeShow.at < 1500 ? App.nudgeShow.count : 0;
  $('#turn').innerHTML = `<div class="turn-main"><h2>${esc(head)}</h2><p>${esc(sub)}</p></div>
    <div class="turn-mid">${last ? `${shapeSvg(last.pid, 16)}<span><b>${esc(pName(last.pid))}</b> ${esc(named(last.text))}</span>` : `<span>${ctx.s.players.length} architects arrive at the dock.</span>`}</div>
    <div class="turn-actions"><button class="switch" data-ctl="auto" aria-pressed="${myAuto()}" title="Let the bot play your seat"><i></i>Auto-play</button>${targets.length ? `<button class="secondary nudge" data-ctl="nudge" title="Nudge ${esc(targets.map(pName).join(', '))}">${icon('bell')}Nudge${show ? `<span class="celebrate-count nudge-count">×${show}</span>` : ''}</button>` : ''}</div>`;
}
function renderPlayers(ctx) {
  const s = ctx.s;
  $('#players').style.setProperty('--n', s.players.length);
  $('#players').dataset.n = s.players.length;
  $('#players').innerHTML = s.players.map((p) => {
    const onBoard = boardTotal(s, p) + s.guildhall.filter((x) => x === p.id).length + s.marketWorkers.filter((x) => x === p.id).length;
    const taken = sumArr(s.players.map((q) => q.captured[p.id])), holds = sumArr(Object.values(p.captured)), handN = handLen(p);
    const thumbs = [...p.apprentices.map((id) => `<button class="th ap" data-pv="a:${id}" aria-label="${esc(aName(id))}">${racerSvg(id, '')}</button>`), ...p.buildings.map((id) => `<button class="th" data-pv="b:${id}" aria-label="${esc(bName(id))}"><img src="${ART_URL[id] ?? ''}" alt=""></button>`)];
    const online = isOnline(p.id), tag = isBot(p.id) ? '<span class="you">bot</span>' : p.id === App.human ? '<span class="you">you</span>' : '';
    return `<section class="panel pp${online ? '' : ' away'}" id="pp-${p.id}" data-p="${p.id}" style="--pc:${PCOL[p.id]}" ${ctx.actor === p.id && s.phase !== 'finished' ? 'data-active' : ''}>
      <div class="pp-head">${shapeSvg(p.id, 18)}<b>${esc(pName(p.id))}</b>${tag}<i class="presence${online ? ' on' : ''}" role="img" aria-label="${online ? 'Online' : 'Away'}" title="${online ? 'Online' : 'Away'}"></i><span class="pts" data-stat="score" title="Points so far">${icon('star')}${ctx.score[p.id].total}</span></div>
      <div class="res">${RES.map((r) => `<span class="rc${p.resources[r] ? '' : ' zero'}" data-res="${r}" title="${esc(resName(r))}">${icon(r)}${p.resources[r]}</span>`).join('')}</div>
      <div class="stats"><span class="st" data-stat="virtue" title="Virtue">${icon('virtue')}${p.virtue}</span><span class="st${p.unpaidDebts ? ' bad' : ''}" title="Unpaid debts, paid debts">${icon('debt')}${p.unpaidDebts}·${p.paidDebts}</span><span class="st" title="Cathedral level">${icon('cath')}${p.cathedral}</span><span class="st" title="Plans in hand">${icon('plans')}${handN}</span></div>
      <div class="wk"><span class="legend" title="${esc(pName(p.id))}'s workers on the island">${shapeSvg(p.id, 16)}${PSHAPE_NAME[p.id]}</span>
        <span class="wk-row"><span class="st" title="Workers ready to place">Ready ${p.available}</span><span class="st" title="Workers standing on the island">Island ${onBoard}</span></span>
        <span class="wk-row"><span class="st${p.prison ? ' bad' : ''}" title="Workers in Prison">${icon('jail')}${p.prison}</span><span class="st${taken ? ' bad' : ''}" title="Workers captured by rivals">${icon('rope')}${taken} lost</span><span class="st" title="Rival workers this player holds">${holds} held</span></span></div>
      <div class="thumbs">${thumbs.join('') || '<span class="none">No apprentices or buildings yet</span>'}</div></section>`;
  }).join('');
}
const hireVariants = (r, c) => [...(App.byLoc.workshop ?? []), ...(App.byLoc['black-market'] ?? [])].filter((v) => v.cmd.mode === 'hire' && v.cmd.row === r && v.cmd.column === c);
function renderWorkshop(ctx) {
  const s = ctx.s, p = pl(s, App.human), st = strength(s, p, 'workshop'), cards = [];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 2; r++) {
    const e = s.display[r]?.[c]; if (!e) { cards.push('<span></span>'); continue; }
    cards.push(apprenticeCard(e.id, { cls: hireVariants(r, c).length ? 'ok' : '', attrs: `data-appr="${r},${c}"`, cost: 4 + Math.max(0, c + 1 - st), bonus: e.silver }));
  }
  $('#workshop').innerHTML = `<div class="ws-head"><span class="eyebrow">Apprentices for hire</span><span>Cheapest first</span></div><div class="ws-grid">${cards.join('')}</div>`;
}
function renderHand(ctx) {
  const p = pl(ctx.s, App.human), skills = new Set(p.apprentices.flatMap((id) => APP[id].skills)), guild = App.byLoc.guildhall ?? [];
  const cards = p.hand.map((id) => {
    const pot = cardPotential(p, id, skills), ok = guild.some((v) => v.card === id);
    return buildingCard(id, { cls: `${ok ? 'ok' : pot.short || pot.missing ? 'dim' : ''}${App.sel.has(id) ? ' sel' : ''}`, attrs: `data-card="${id}"` });
  });
  const note = ctx.discard ? `Click ${ctx.discard.need} plan(s) to discard.` : 'Glowing plans can be built now at the Guildhall.';
  $('#hand').innerHTML = `<div class="hand-head"><span class="eyebrow">Your plans · ${p.hand.length}</span><span>${note}</span></div><div class="hand-cards">${cards.join('') || '<span class="none">No plans in hand. Draw some at the Workshop.</span>'}</div>`;
}
function renderLog() {
  $('#activity').innerHTML = `<span class="eyebrow">Game log</span><ol class="feed">${App.f.log.map((e) => `<li style="--pc:${PCOL[e.pid]}"><b>${esc(pName(e.pid))}</b> ${esc(named(e.text))}</li>`).join('') || '<li style="--pc:var(--outline)">The table is set.</li>'}</ol>`;
}
function renderPick(ctx) {
  const s = ctx.s, el = $('#pick'); let html = '';
  if (s.phase === 'finished') {
    const rows = s.players.map((p) => ({ p, t: ctx.score[p.id].total })).sort((a, b) => b.t - a.t), win = App.f.winners ?? [rows[0].p.id];
    const title = win.length > 1 ? `${win.map(pName).join(' and ')} share the win` : `${pName(win[0])} ${win[0] === App.human ? 'win' : 'wins'}`;
    const host = App.S.you === App.S.host;
    html = `<h3>Final scores · ${esc(title)}</h3>${rows.map((r) => `<div class="result-row${win.includes(r.p.id) ? ' win' : ''}" style="--pc:${PCOL[r.p.id]}">${shapeSvg(r.p.id, 18)}<span>${esc(pName(r.p.id))} · ${r.p.buildings.length} buildings · cathedral ${r.p.cathedral}</span><span>${r.t} pts</span></div>`).join('')}
      <div class="pick-actions"><button class="secondary cheer" data-ctl="cheer" type="button">Congratulate</button>${host ? '<button class="primary" data-ctl="rematch" type="button">Back to the lobby</button>' : '<span class="muted">Waiting for the host to open the lobby.</span>'}</div>`;
  } else if (ctx.humanTurn && (s.phase === 'draft' || s.phase === 'market-choice')) {
    html = `<h3>${s.phase === 'draft' ? `Draft ${s.draftRound + 1} of 3 · keep one plan` : 'Black Market plans · keep one'}</h3><div class="pick-cards">${ctx.legal.map((v) => buildingCard(v.card, { attrs: `data-cmd="${reg(v.cmd)}"` })).join('')}</div>`;
  }
  el.hidden = !html; if (el.innerHTML !== html || !html) el.innerHTML = html;
}
function refresh(events = [], animate = true) {
  if (!App.f) return;
  const ctx = buildCtx(); App.ctx = ctx;
  renderChips(ctx); renderTurn(ctx); renderPlayers(ctx); renderWorkshop(ctx); renderHand(ctx); renderLog(); renderPick(ctx);
  if (!document.querySelector('[data-pv]:hover')) $('#preview').hidden = true;
  Scene.setLegal(Object.keys(Scene.BOXES).filter((id) => variantsFor(id).length));
  if (Scene.ready) Scene.sync(ctx.s, animate);
  if (events.length && animate) flights(events);
}

/* ---------- event diff between two views, for flights, sounds and notices ---------- */
function diffEvents(prev, next, sp, sn) {
  const ev = [];
  next.players.forEach((q, i) => {
    const o = prev.players[i];
    for (const r of RES) if (q.resources[r] !== o.resources[r]) ev.push({ k: 'res', p: q.id, r, d: q.resources[r] - o.resources[r] });
    if (q.virtue !== o.virtue) ev.push({ k: 'virtue', p: q.id, d: q.virtue - o.virtue });
    if (q.cathedral !== o.cathedral) ev.push({ k: 'cathedral', p: q.id, level: q.cathedral });
    for (const id of q.buildings) if (!o.buildings.includes(id)) ev.push({ k: 'build', p: q.id, id });
    if (sn[q.id].total !== sp[q.id].total) ev.push({ k: 'score', p: q.id, d: sn[q.id].total - sp[q.id].total });
  });
  if (next.phase === 'reset' && prev.phase !== 'reset') ev.push({ k: 'reset' });
  if (next.finalTurns !== null && prev.finalTurns === null) ev.push({ k: 'final' });
  return ev;
}

/* ---------- coins and resources fly between the island and the panels ---------- */
function flights(events) {
  if (REDUCED.matches || QS.get('noanim') === '1') return;
  const last = App.f.last, boxId = last?.loc === 'black-market' ? 'bm' + last.slot : last?.loc, at = Scene.screenOf(Scene.BOXES[boxId] ? boxId : 'guildhall');
  let n = 0;
  for (const e of events) {
    const panel = $(`.pp[data-p="${e.p}"]`); if (!panel) continue;
    const target = e.k === 'res' ? $(`[data-res="${e.r}"]`, panel) : e.k === 'virtue' ? $('[data-stat="virtue"]', panel) : e.k === 'score' ? $('[data-stat="score"]', panel) : null;
    if (!target) continue;
    if (e.k === 'score') { setTimeout(() => bump(target), 700); continue; }
    const r = target.getBoundingClientRect(), to = { x: r.left + r.width / 2, y: r.top + r.height / 2 }, gain = e.d > 0;
    fly(gain ? at : to, gain ? to : at, `${gain ? '+' : ''}${e.d}${icon(e.k === 'res' ? e.r : 'virtue')}`, 120 * n++ + (gain ? 380 : 0), gain ? target : null);
  }
}
function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function fly(from, to, html, delay, target) {
  const el = document.createElement('span'); el.className = 'fly'; el.innerHTML = html; el.style.opacity = 0; $('#flights').appendChild(el);
  const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 70 }, at = (p, s) => `translate(${p.x}px,${p.y}px) translate(-50%,-50%) scale(${s})`;
  const a = el.animate([{ transform: at(from, 0.6), opacity: 0 }, { transform: at(from, 1.15), opacity: 1, offset: 0.12 }, { transform: at(mid, 1.1), opacity: 1, offset: 0.55 }, { transform: at(to, 0.7), opacity: 0.9 }], { duration: 760, delay, easing: 'ease-in-out', fill: 'both' });
  a.onfinish = () => { el.remove(); if (target?.isConnected) bump(target); };
}

/* ---------- notices, tooltip, preview, chooser ---------- */
function notice(text, big = false, cls = '') {
  const el = document.createElement('div'); el.className = 'notice' + (big ? ' big' : '') + (cls ? ' ' + cls : ''); el.textContent = text; $('#notices').appendChild(el);
  setTimeout(() => el.remove(), big ? 3600 : 2800);
}
function place(el, x, y, pad = 14) {
  el.hidden = false; const w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + pad)) + 'px'; el.style.top = Math.max(8, Math.min(innerHeight - h - 8, y + pad)) + 'px';
}
function boxTip(id, ev) {
  const tip = $('#tip'); if (!id || !App.s) { tip.hidden = true; return; }
  const s = App.s, rows = [];
  const row = (pid, n, extra = '') => rows.push(`<li>${shapeSvg(pid, 14)}${esc(pName(pid))} ×${n}${extra}</li>`);
  if (id === 'captives') { for (const h of s.players) for (const o of s.players) if (h.captured[o.id]) row(o.id, h.captured[o.id], ` · held by ${esc(pName(h.id))}`); }
  else if (id === 'prison') { for (const p of s.players) if (p.prison) row(p.id, p.prison); }
  else if (id === 'cathedral') { for (const p of s.players) rows.push(`<li>${shapeSvg(p.id, 14)}${esc(pName(p.id))} · level ${p.cathedral}</li>`); }
  else if (id === 'guildhall') { for (const p of s.players) { const n = s.guildhall.filter((x) => x === p.id).length; if (n) row(p.id, n); } }
  else if (id.startsWith('bm')) { const pid = s.marketWorkers[Number(id[2])]; if (pid) row(pid, 1); }
  else for (const p of s.players) if (s.board[id][p.id]) row(p.id, s.board[id][p.id]);
  const vs = variantsFor(id), hint = vs.length === 1 ? vs[0].label : vs.length ? `${vs.length} ways to use this box. Click to choose.` : '';
  tip.innerHTML = `<h4>${esc(Scene.BOXES[id].label === 'Captured' ? 'Captured workers' : id.startsWith('bm') ? 'Black Market · ' + Scene.BOXES[id].label : Scene.BOXES[id].label)}</h4><span>${BOX_INFO[id.startsWith('bm') ? 'bm' : id]}</span><ul>${rows.join('') || '<li>No workers here.</li>'}</ul>${hint ? `<em>${esc(hint)}</em>` : ''}`;
  place(tip, ev.clientX, ev.clientY);
}
function showPreview(el) {
  const pv = $('#preview'), [kind, id] = el.dataset.pv.split(':');
  pv.innerHTML = kind === 'b' ? buildingCard(id) : apprenticeCard(id, { big: true });
  pv.hidden = false; const r = el.getBoundingClientRect(), w = pv.offsetWidth, h = pv.offsetHeight, gap = 6;
  /* Anchor beside the hovered card: left-rail icons open to their right, workshop cards to their left, hand cards above.
     Nothing that starts outside the right rail may cross into it, so the game log stays visible. */
  const rail = $('.rail-right').getBoundingClientRect(), inRight = el.closest('.rail-right'), inLeft = el.closest('.rail-left');
  let x, y;
  if (inLeft) { x = r.right + gap; y = r.top + r.height / 2 - h / 2; }
  else if (inRight) { x = Math.min(r.left, rail.left) - w - gap; y = r.top + r.height / 2 - h / 2; }
  else { x = r.left + r.width / 2 - w / 2; y = r.top - h - gap; }
  const maxX = inRight || !rail.width ? innerWidth - w - 8 : rail.left - w - 8;
  pv.style.left = Math.max(8, Math.min(maxX, x)) + 'px'; pv.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + 'px';
}
document.addEventListener('mouseover', (e) => { const el = e.target.closest?.('[data-pv]'); if (el && !el.closest('#preview')) showPreview(el); });
document.addEventListener('mouseout', (e) => { const el = e.target.closest?.('[data-pv]'); if (el && !el.contains(e.relatedTarget)) $('#preview').hidden = true; });

function closeChooser() { $('#chooser')?.remove(); }
function openChooser(x, y, title, variants) {
  closeChooser(); $('#tip').hidden = true; $('#preview').hidden = true;
  const box = document.createElement('div'); box.id = 'chooser'; box.className = 'chooser panel';
  box.innerHTML = `<h4>${esc(title)}</h4><div class="ch-list">${variants.map((v, i) => `<button class="ch-item" data-i="${i}">${esc(v.label)}</button>`).join('')}</div><button class="ch-x" aria-label="Close">×</button>`;
  document.body.appendChild(box); place(box, x, y, 6);
  box.addEventListener('click', (e) => {
    if (e.target.closest('.ch-x')) return closeChooser();
    const b = e.target.closest('.ch-item'); if (!b) return;
    const v = variants[Number(b.dataset.i)]; closeChooser(); humanCommit(v.cmd);
  });
}

/* ---------- moves go to the server; the next frame shows the result ---------- */
function humanCommit(cmd) {
  if (App.pending || !App.f?.mine) return;
  App.pending = true; send({ type: 'act', cmd }); refresh([], false);
}

/* ---------- table input ---------- */
Scene.onHover = (id, ev) => boxTip(id, ev);
Scene.onPick = (id, ev) => {
  closeChooser(); if (!id || !App.ctx) return;
  const vs = variantsFor(id), b = Scene.BOXES[id];
  if (!vs.length) return notice(!App.ctx.humanTurn ? 'Wait for your turn.' : b.passive ? BOX_INFO[id] : App.ctx.discard ? 'Discard plans from your hand first.' : `You cannot use the ${b.label} right now.`);
  if (vs.length === 1) return humanCommit(vs[0].cmd);
  openChooser(ev.clientX, ev.clientY, id.startsWith('bm') ? 'Black Market · ' + b.label : b.label, vs);
};
let cheerPresses = 0;
document.addEventListener('click', (e) => {
  const t = e.target; if (App.screen !== 'table' || t.closest('#chooser') || t.closest('#scene')) return;
  const ctl = t.closest('[data-ctl]');
  if (ctl) {
    if (ctl.dataset.ctl === 'nudge') send({ type: 'nudge' });
    else if (ctl.dataset.ctl === 'auto') send({ type: 'auto', on: !myAuto() });
    else if (ctl.dataset.ctl === 'cheer') send({ type: 'congratulate' });
    else if (ctl.dataset.ctl === 'rematch') send({ type: 'rematch' });
    return;
  }
  closeChooser(); const ctx = App.ctx; if (!ctx) return;
  const cmdEl = t.closest('[data-cmd]');
  if (cmdEl && ctx.humanTurn) return humanCommit(App.cmds[Number(cmdEl.dataset.cmd)]);
  const card = t.closest('[data-card]'), ap = t.closest('[data-appr]'), r = (card ?? ap)?.getBoundingClientRect();
  if (card && ctx.discard) {
    const id = card.dataset.card; App.sel.has(id) ? App.sel.delete(id) : App.sel.add(id);
    if (App.sel.size === ctx.discard.need) { const ids = [...App.sel]; App.sel.clear(); humanCommit({ type: 'discard', cardIds: ids }); } else refresh([], false);
    return;
  }
  if (card) {
    const id = card.dataset.card, vs = (App.byLoc.guildhall ?? []).filter((v) => v.card === id || (v.cathedral && v.cmd.discardId === id));
    if (!ctx.humanTurn) return notice('Wait for your turn.');
    if (!vs.length) return notice('This plan needs skills or resources you do not have yet.');
    return openChooser(r.left, r.top - 120, bName(id), vs);
  }
  if (ap) {
    const [row, col] = ap.dataset.appr.split(',').map(Number), vs = hireVariants(row, col);
    if (!vs.length) return notice(ctx.humanTurn ? 'You cannot hire this apprentice right now. Hiring costs silver.' : 'Wait for your turn.');
    return openChooser(r.left - 310, r.top, aName(App.s.display[row][col].id), vs);
  }
});
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeChooser(); });

/* ---------- sound ---------- */
let audio = null, soundOn = store.get(KEY.sound) !== 'off';
function tone(freq, { type = 'triangle', gain = 0.08, dur = 0.16, at = 0 } = {}) {
  if (!soundOn || !audio || audio.state !== 'running') return;
  const o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + at; o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + dur + 0.01);
}
const blip = (freq) => tone(freq);
const bell = () => { tone(1318, { type: 'sine', gain: 0.12, dur: 0.9 }); tone(1976, { type: 'sine', gain: 0.05, dur: 0.6 }); tone(1318, { type: 'sine', gain: 0.08, dur: 0.7, at: 0.22 }); };
addEventListener('pointerdown', () => { if (!audio && soundOn) audio = new AudioContext(); }, { once: true });

/* ---------- connection ---------- */
let ws = null, seat = null, retry = 0, retryT = 0, lastMsg = Date.now();
let room = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const inviteUrl = (code) => new URL('/?room=' + code, location.origin).href;
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || 'Something went wrong.');
  return j;
}
function enter(j) {
  seat = j; room = j.code;
  store.set(KEY.seat(j.code), j.token); store.set(KEY.last, j.code);
  history.replaceState(null, '', '/?room=' + j.code);
  connect();
}
function setConn(ok) {
  const c = $('#conn'); c.classList.toggle('off', !ok); c.setAttribute('aria-label', ok ? 'Online' : 'Reconnecting');
  $('#roomCode').title = ok ? `Room ${room} · online` : `Room ${room} · reconnecting`;
}
function connect() {
  clearTimeout(retryT);
  const old = ws;
  if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch { /* already closed */ } }
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const sock = (ws = new WebSocket(`${proto}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); setConn(true); };
  sock.onmessage = (e) => {
    lastMsg = Date.now();
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.type === 'state') onState(m.state);
    else if (m.type === 'error') onError(m.message);
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    setConn(false);
    if (e.code === 4001) { notice('This seat was opened in another tab. Reload to play here.', true); return; }
    if (e.code === 4003) { store.del(KEY.seat(room)); location.href = '/'; return; }
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => {
  if (!seat || ws?.readyState !== 1) return;
  ws.send('ping');
  setTimeout(() => { if (ws?.readyState === 1 && Date.now() - lastMsg > 12000) connect(); }, 6000);
}, 15000);
function resync() {
  if (!seat || document.hidden) return;
  if (!ws || ws.readyState > 1) connect();
  else if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'sync' }));
}
document.addEventListener('visibilitychange', resync);
addEventListener('online', resync);
addEventListener('pageshow', resync);
function send(a) { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else { App.pending = false; notice('Reconnecting…'); } }
function onError(message) {
  App.pending = false; App.errors.push(message);
  if (App.screen === 'lobby') $('#lobbyErr').textContent = message; else notice(message);
  if (App.f) refresh([], false);
}

/* ---------- screens ---------- */
function show(id) {
  if (App.screen === id) return;
  App.screen = id; document.body.dataset.screen = id;
  for (const k of ['home', 'lobby', 'table']) $('#' + k).hidden = k !== id;
  $('#roomCodeText').textContent = room; $('#roomCode').title = 'Room ' + room;
  if (id !== 'table') $('#chips').innerHTML = '';
}

function onState(S) {
  App.S = S;
  if (S.error) App.errors.push(S.error);
  if (!S.game) { App.f = App.s = App.prev = null; App.gameNo = null; show('lobby'); renderLobby(S); App.first = false; return; }
  const f = S.game, fresh = f.no !== App.gameNo;
  if (fresh) { App.gameNo = f.no; App.prev = null; App.sel.clear(); Scene.reset(f.seats.map((x) => x.pid)); }
  const prev = App.f, changed = !prev || prev.seq !== f.seq;
  App.f = f; App.s = f.view; App.human = f.me;
  if (changed) App.pending = false;
  show('table');
  const events = prev && changed && !fresh ? diffEvents(prev.view, f.view, prev.scores, f.scores) : [];
  refresh(events, !!prev && !fresh);
  if (changed && prev && !fresh) {
    blip(events.some((e) => e.k === 'build' || e.k === 'cathedral') ? 660 : 440);
    if (events.some((e) => e.k === 'reset')) notice('Black Market reset. Stall workers go to Prison.', true);
    if (events.some((e) => e.k === 'final')) notice('Final round. The Guildhall is full.', true);
    for (const e of events) if (e.k === 'build') notice(`${pName(e.p)} built ${bName(e.id)}.`); else if (e.k === 'cathedral') notice(`${pName(e.p)} raised the Cathedral to level ${e.level}.`);
    if (f.view.phase === 'finished' && prev.view.phase !== 'finished') { celebrate({ seed: 1, ribbons: true, sound: POP_STREAMERS }); notice('Game over. Final scores are in.', true); }
  }
  if (S.nudge && S.nudge.id !== App.lastNudge && !App.first) onNudge(S.nudge);
  App.lastNudge = S.nudge?.id ?? 0;
  if (S.cheer && S.cheer.id !== App.lastCheer && !App.first) onCheer(S.cheer);
  App.lastCheer = S.cheer?.id ?? 0;
  App.first = false;
}
function shake(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 700); }
function onNudge(n) {
  const to = n.to.includes(App.human) ? 'you' : n.to.map(pName).join(', ');
  notice(`${pName(n.from)} nudged ${to}${n.count > 1 ? ` ×${n.count}` : ''}.`, false, 'nudge-notice');
  n.to.forEach((pid) => shake($(`#pp-${pid}`)));
  if (n.to.includes(App.human)) { bell(); shake($('#table')); }
  if (n.from === App.human) { App.nudgeShow = { count: n.count, at: Date.now() }; setTimeout(() => refresh([], false), 1550); refresh([], false); }
}
function onCheer(c) {
  const streamers = c.count % 2 === 0;
  celebrate({ seed: c.count, ribbons: streamers, sound: streamers ? POP_STREAMERS : POP });
  const btn = $('.cheer'); if (!btn) return;
  btn.querySelector('.celebrate-count')?.remove();
  const badge = Object.assign(document.createElement('span'), { className: 'celebrate-count', textContent: '×' + c.count });
  btn.append(badge); setTimeout(() => badge.remove(), 2000);
  if (c.from && c.from !== App.human) notice(`${pName(c.from)} sends congratulations.`);
}

/* ---------- landing ---------- */
const params = new URLSearchParams(location.search);
const inviteMode = !!room;
function setTab(tab) {
  const join = tab === 'join';
  $('#tabCreate').setAttribute('aria-selected', !join); $('#tabCreate').setAttribute('aria-pressed', !join);
  $('#tabJoin').setAttribute('aria-selected', join); $('#tabJoin').setAttribute('aria-pressed', join);
  $('#entry').dataset.tab = tab;
  $('#entryBtn').textContent = join ? 'Join room' : 'Create room';
  $('#homeErr').textContent = '';
}
const roomFrom = (v) => { const m = String(v).match(/[?&]room=([A-Za-z]{4})/); return (m ? m[1] : String(v)).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); };
function renderHome() {
  show('home');
  $('#nameInput').value = store.get(KEY.name) ?? '';
  if (inviteMode) {
    $('#entry').dataset.tab = 'join'; $('#entry').classList.add('invite');
    $('#entryTabs').hidden = true; $('#codeField').hidden = true; $('#lockedCode').hidden = false; $('#lockedCodeText').textContent = room;
    $('#inviteTitle').hidden = false; $('#newRoomLink').hidden = false; $('#entryBtn').textContent = 'Join room';
    $('#roomCodeText').textContent = room;
    (($('#nameInput').value.trim() ? $('#entryBtn') : $('#nameInput'))).focus();
  } else {
    setTab('create');
    const last = store.get(KEY.last);
    if (last && store.get(KEY.seat(last))) { const a = $('#resumeLink'); a.hidden = false; a.href = '/?room=' + last; a.textContent = `Return to room ${last}`; }
    $('#nameInput').focus();
  }
}
$('#entryTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { setTab(b.dataset.tab); (b.dataset.tab === 'join' ? $('#codeInput') : $('#nameInput')).focus(); } });
$('#codeInput').addEventListener('input', (e) => { const v = e.target.value; e.target.value = /room=/i.test(v) ? roomFrom(v) : v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); });
$('#entryForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const join = $('#entry').dataset.tab === 'join', name = $('#nameInput').value.replace(/\s+/g, ' ').trim(), err = $('#homeErr');
  const code = inviteMode ? room : roomFrom($('#codeInput').value);
  if (!name) { err.textContent = 'Pick a name for the table.'; $('#nameInput').focus(); return; }
  if (join && code.length !== 4) { err.textContent = 'Room codes are 4 letters.'; $('#codeInput').focus(); return; }
  store.set(KEY.name, name); err.textContent = '';
  const btn = $('#entryBtn'), label = btn.textContent; btn.disabled = true; btn.textContent = join ? 'Joining…' : 'Creating…';
  try { enter(await post(join ? `/api/${code}/join` : '/api/create', { name })); }
  catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = label; }
});

/* ---------- lobby ---------- */
let confirmAction = null;
function renderLobby(S) {
  const L = S.lobby, host = S.you === S.host, n = L.players.length, seats = Math.max(L.opts.seats, n);
  $('#lobbyCode').textContent = S.code;
  $('#shareLink').value = inviteUrl(S.code);
  const rows = SEAT_IDS.slice(0, seats).map((pid, i) => {
    const p = L.players[i];
    if (!p) return `<li class="seat bot" style="--pc:${PCOL[pid]}">${shapeSvg(pid, 18)}<span><b>Bot</b><small>Fills this seat when the game starts</small></span><span class="tag">bot</span></li>`;
    const online = S.online.includes(i);
    return `<li class="seat${online ? '' : ' away'}" style="--pc:${PCOL[pid]}">${shapeSvg(pid, 18)}<span><b>${esc(p.name)}${i === S.you ? ' <em>(you)</em>' : ''}</b><small>${online ? 'Online' : 'Away'}</small></span>${i === S.host ? '<span class="tag host">Host</span>' : ''}<i class="presence${online ? ' on' : ''}" aria-label="${online ? 'Online' : 'Away'}"></i>${host && i !== S.you ? `<button class="link-btn" data-kick="${i}" type="button">Remove</button>` : ''}</li>`;
  });
  $('#seatList').innerHTML = rows.join('');
  $('#seatsSeg').innerHTML = [2, 3, 4, 5].map((k) => `<button type="button" data-seats="${k}" aria-pressed="${k === seats}" ${host && k >= n ? '' : 'disabled'}>${k}</button>`).join('');
  const bots = seats - n;
  $('#lobbyNote').textContent = host ? (bots ? `${bots} bot${bots > 1 ? 's' : ''} will take the empty seat${bots > 1 ? 's' : ''}. Share the invite to swap them for friends.` : 'Every seat is taken. Start when everyone is ready.') : 'Waiting for the host to start.';
  $('#startBtn').hidden = !host;
  $('#lobbyErr').textContent = '';
}
$('#seatsSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-seats]'); if (b && !b.disabled) send({ type: 'opts', opts: { seats: Number(b.dataset.seats) } }); });
$('#seatList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-kick]'); if (!b) return;
  const i = Number(b.dataset.kick), name = App.S.lobby.players[i]?.name;
  confirmAction = () => send({ type: 'kick', seat: i });
  $('#confirmText').textContent = `Remove ${name} from the table?`; $('#confirm').showModal();
});
$('#confirm').addEventListener('close', () => { if ($('#confirm').returnValue === 'yes') confirmAction?.(); confirmAction = null; });
$('#startBtn').addEventListener('click', () => send({ type: 'start' }));
async function copyInvite(btn) {
  const url = inviteUrl(room);
  try { await navigator.clipboard.writeText(url); const old = btn.innerHTML; btn.querySelector('span') ? (btn.querySelector('span').textContent = 'Copied!') : (btn.textContent = 'Copied!'); setTimeout(() => { btn.innerHTML = old; }, 1500); notice('Invite link copied.'); }
  catch { $('#shareLink')?.select(); notice('Copy the invite link from your address bar.'); }
}
$('#shareCopy').addEventListener('click', (e) => copyInvite(e.currentTarget));
$('#copyBtn').addEventListener('click', (e) => copyInvite(e.currentTarget));
$('#leaveBtn').addEventListener('click', (e) => {
  if (App.screen === 'lobby' && App.S && App.S.lobby.players.length > 1) { e.preventDefault(); send({ type: 'leave' }); store.del(KEY.seat(room)); setTimeout(() => { location.href = '/'; }, 150); }
});

/* ---------- banner tools ---------- */
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'; store.set(KEY.theme, dark ? 'dark' : 'light');
  $('#themeBtn').setAttribute('aria-pressed', dark); $('#themeBtn').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'); if (Scene.ready) Scene.setTheme(dark);
}
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme !== 'dark');
$('#soundBtn').onclick = () => { soundOn = !soundOn; store.set(KEY.sound, soundOn ? 'on' : 'off'); $('#soundBtn').setAttribute('aria-pressed', soundOn); $('#soundBtn').setAttribute('aria-label', soundOn ? 'Mute game sounds' : 'Enable game sounds'); };
$('#rulesBtn').onclick = () => $('#rules').showModal();

/* ---------- hero art on the landing: three plans fanned over an apprentice ---------- */
function renderHero() {
  const ids = ['bld33', 'bld24', 'bld40'];
  $('#hero').innerHTML = `<div class="hero-fan">${ids.map((id, i) => buildingCard(id, { cls: `hero-card c${i}`, attrs: 'tabindex="-1"' })).join('')}</div>${apprenticeCard('app17', { cls: 'hero-app', attrs: 'tabindex="-1"', big: true })}`;
}

/* ---------- boot ---------- */
(async function boot() {
  $('#soundBtn').setAttribute('aria-pressed', soundOn);
  setTheme(store.get(KEY.theme) === 'dark');
  const token = room ? store.get(KEY.seat(room)) : null;
  if (room && token) {
    try { enter(await post(`/api/${room}/resume`, { token })); }
    catch { store.del(KEY.seat(room)); renderHome(); }
  } else renderHome();
  await prepArt();
  renderHero();
  await Scene.init();
  setTheme(document.documentElement.dataset.theme === 'dark');
  if (App.f) refresh([], false);
  setTimeout(() => $('#boardHint')?.remove(), 9000);
  window.__arch.ready = true;
})();
