// Voidwake table HUD: every panel around the 3D map, drawn from the latest view, plus the clicks and hovers on them.
import { SUITS, PIPS, NUMBER_AMBITION, AMBITIONS, RESOURCES, RESOURCE_NAMES, SETUPS } from './data.js';
import { ico, RES_INFO, RES_DESC, PLANET_COL, AMB_COL, AMB_RES, SUIT_AMB, SUIT_COLOR, SUIT_INK, SUIT_ICON } from './art.js';
import { cardHTML, councilThumb, councilKind } from './cardart.js';
import { $, $$, esc, plural, app, ui, G, ME, PL, nameOf, colorOf, myHand, who, send, toast, sfx, sound, COUNCIL, LEADER, LEGACY, ACT, sysName, cardSuit, cardNum, ambName } from './core.js';
import { NEW, PRELUDE_CARDS, startAction, resMenu, startCardUse, clickSystem, highlightTargets, renderDecision } from './actions.js';
import { rel, animateChange, rememberHandCard, nudgeToast } from './fx.js';
import { battleStep } from './battle.js';
import { guideHTML, rulesHTML } from './sheets.js';
import { createBoard } from './board3d.js';

const W = 1440, H = 900, TRACK = 318;
const AK = Object.keys(AMBITIONS);
const none = '<span style="color:var(--dim);font-size:10px">none</span>';

function fit() {
  const k = Math.min(innerWidth / W, innerHeight / H);
  $('#frame').style.transform = `translate(${(innerWidth - W * k) / 2}px,${(innerHeight - H * k) / 2}px) scale(${k})`;
  app.board?.setScale(k);
}
addEventListener('resize', fit);

// A new view arrived from the server.
export function renderTable() {
  const S = app.S, g = S.game, before = app.prev?.game ?? null;
  app.board ??= createBoard($('#gl'), $('#labels'), { onPick: clickSystem, onHover: hoverSystem });
  fit();
  if (ui.flow && (g.actor !== ME() || g.decision || g.turn?.stage !== 'act')) ui.flow = null;
  if (ui.sel && !myHand().includes(ui.sel)) { ui.sel = null; ui.seize = false; ui.seizeCard = null; }
  app.board.update({ out: g.out, map: g.map, board: g.board, colors: S.players.map((p) => p.color) });
  battleStep(before, g);
  if (before && g.actor === ME() && before.actor !== ME()) sfx('turn');
  draw();
  animateChange(before, g);
  nudgeToast(S, toast);
  scoreStep(before, g);
}
// Redraw the HUD from the view we already have (after a local choice such as selecting a card).
function draw() {
  renderTop(); renderPlayers(); renderMe(); renderHand(); renderTrick(); renderCouncil(); renderAmb(); renderLog(); renderAct(); renderDecision();
  highlightTargets();
}
app.render = draw;

/* ---------- top bar ---------- */
function renderTop() {
  const S = app.S, g = G(), top = $('#top'), key = `${S.code}|${g.winAt}|${S.players.length}`;
  if (top.dataset.key !== key) {
    top.dataset.key = key;
    let track = '<div class="rail"></div>';
    for (let i = 0; i < g.winAt; i += 3) track += `<div class="tick ${i % 6 === 0 ? 'n' : ''}" data-n="${i}" style="left:${(i / g.winAt) * TRACK}px"></div>`;
    track += `<div class="goal" title="Renown to win">${g.winAt}</div>` + S.players.map((p, i) => `<div class="rm" data-pid="${i}" style="--c:${p.color}"></div>`).join('');
    top.innerHTML = `<div class="brand">VOIDWAKE<small>ROOM ${esc(S.code)} · ${esc(SETUPS.find((x) => x.id === g.setup)?.name ?? '').toUpperCase()}</small></div><div class="sep"></div>
      <div class="row"><span class="h">Chapter</span><div id="chap"></div></div><div class="sep"></div>
      <div class="row"><span class="h">Renown</span><div id="track">${track}</div></div><span class="grow"></span>
      <button class="btn sm" data-top="invite" title="Copy the invite link">Invite</button><button class="btn sm" data-top="sound" data-party-setting="Sound"></button><div class="sep"></div>
      <button class="btn" data-menu="guide" title="Turn-by-turn quick guide">Guide</button><button class="btn" data-menu="rules" title="The full rules">Rules</button><a class="btn" href="/" title="Leave the table">Leave</a>`;
  }
  $('#chap').innerHTML = [1, 2, 3, 4, 5].map((c) => `<span class="ch ${c < g.chapter ? 'done' : ''} ${c === g.chapter ? 'cur' : ''}">${c}</span>`).join('');
  $('[data-top="sound"]').textContent = sound.on ? 'Sound on' : 'Sound off'; $('[data-top="sound"]').setAttribute('aria-pressed', String(sound.on));
  const seen = {};
  g.players.forEach((P, p) => {
    const v = Math.min(P.renown, g.winAt), k = (seen[v] = (seen[v] || 0) + 1) - 1, m = $(`#track .rm[data-pid="${p}"]`);
    m.style.left = (v / g.winAt) * TRACK + 'px'; m.style.top = 6 - k * 6 + 'px'; m.style.zIndex = 5 - k; m.title = `${nameOf(p)}: ${P.renown}`;
  });
}
$('#top').addEventListener('click', (e) => {
  const b = e.target.closest('[data-top]'); if (!b) return;
  if (b.dataset.top === 'sound') { sound.toggle(); renderTop(); }
  if (b.dataset.top === 'invite') { navigator.clipboard?.writeText(new URL('/?room=' + app.S.code, location.origin).href); toast('Invite link copied.'); }
});

/* ---------- resource slots, shared by the rival panels and your board ---------- */
// Slots 1-2 are always open. City 1 sits on slot 3, city 2 on slot 4 and city 3 on slots 5-6; each lifts off when built.
const CITY_ON_SLOT = [null, null, 0, 1, 2, 2];
function slotsHTML(P, big, spend = false) {
  const cls = big ? 'bs' : 'sl';
  let h = '';
  for (let i = 0; i < 6; i++) {
    const r = P.res[i], at = big ? ` data-slot="${i}"` : '';
    if (r) h += `<div class="${cls} f ${spend ? 'spend' : ''} ${P.infamy[r] ? 'inf' : ''}"${at} data-res="${r}" style="--r:${RES_INFO[r].color}">${RES_INFO[r].glyph}</div>`;
    else if (i < P.open) h += `<div class="${cls} e" data-res="empty"></div>`;
    else if (i === 5) h += `<div class="${cls} l span" data-res="city"></div>`;
    else h += `<div class="${cls} l city" data-res="city" data-city="${CITY_ON_SLOT[i]}">${ico('cityTri')}</div>`;
  }
  if (P.vault) h += `<div class="${cls} f vault ${spend ? 'spend' : ''}"${big ? ' data-slot="vault"' : ''} data-res="${P.vault}" style="--r:${RES_INFO[P.vault].color}" title="Held in the Old Vault">${RES_INFO[P.vault].glyph}</div>`;
  return h;
}

/* ---------- players ---------- */
function renderPlayers() {
  const S = app.S, g = G(), me = ME(), nudged = S.nudge?.from === me ? S.nudge : null;
  $('#players').innerHTML = g.players.map((P, p) => {
    const sp = S.players[p], mine = p === me, infamy = RESOURCES.filter((r) => P.infamy[r]);
    const tag = mine ? 'YOU' : sp.bot ? 'BOT' : sp.online ? '' : 'AWAY';
    const canNudge = !mine && me >= 0 && g.actor === p && !sp.bot && sp.online && g.phase !== 'over';
    return `<div class="pp ${g.actor === p ? 'turn' : ''} ${mine ? '' : 'rival'}" data-pid="${p}" style="--c:${sp.color}">
      <div class="pp-h"><b>${esc(sp.name)}</b>${tag ? `<span class="tag ${tag === 'AWAY' ? 'away' : ''}">${tag}</span>` : ''}${g.initiative === p ? `<span class="inim" title="Holds the initiative">${ico('ini')}</span>` : ''}
        <span class="ren">${P.renown}<small>/${g.winAt}</small></span></div>
      <div class="pp-r"><div class="slots">${slotsHTML(P, false)}</div><span class="st" title="Cards in hand">${ico('hand')}<b>${Array.isArray(P.hand) ? P.hand.length : P.hand}</b></span><span class="st" title="Envoys left" style="color:${sp.color}">${ico('envoy')}<b>${P.envoys}</b></span><span class="st" title="Ships in supply">${ico('ship')}<b>${P.ships}</b></span></div>
      <div class="pp-r"><span class="st" title="Trophies">${ico('trophy')}<b>${P.trophies.length}</b></span><span class="st" title="Captives">${ico('captive')}<b>${P.captiveCount}</b></span><span class="st" title="Infamy${infamy.length ? ': ' + infamy.map((r) => RESOURCE_NAMES[r]).join(', ') : ''}" style="color:${infamy.length ? 'var(--bad)' : ''}">${ico('infamy')}<b>${infamy.length}</b></span>
        <span class="st" title="Syndicate cards">${ico('deck')}<b>${P.cards.length}</b></span><span class="syn">${P.cards.map((c) => `<i style="--r:${COUNCIL[c].suit ? RES_INFO[COUNCIL[c].suit].color : '#9fb4ff'}"></i>`).join('')}</span>
        ${canNudge ? `<button class="nudge" data-nudge style="margin-left:auto">NUDGE${nudged ? `<span class="x">×${nudged.count}</span>` : ''}</button>` : `<span class="peek">HOVER · CARDS</span>`}</div>
    </div>`;
  }).join('');
}
$('#players').addEventListener('click', (e) => { if (e.target.closest('[data-nudge]')) send({ type: 'nudge' }); });

/* ---------- your board ---------- */
function renderMe() {
  const S = app.S, g = G(), p = ME();
  if (p < 0) { $('#me').innerHTML = '<div class="h">You are watching this table</div>'; $('#mylead').innerHTML = ''; return; }
  const P = PL(p), T = g.turn, prelude = !!(T && T.p === p && T.stage === 'act' && T.prelude && !g.decision);
  const bonus = [[3, 2], [4, 3]].map(([i, n]) => (P.cityBoard[i] ? `<div class="bs bn city" data-res="bonus" data-city="${i}" style="--c:${colorOf(p)}">${ico('cityTri')}</div>` : `<div class="bs bn ${P.scrapped.includes(i) ? '' : 'on'}" data-res="bonus">+${n}</div>`)).join('');
  const trophies = P.trophies.map((t) => `<span class="tok ${t.kind === 'envoy' ? 'cap' : t.kind === 'ship' ? '' : 'sq'}" style="--c:${colorOf(t.owner)}" title="${esc(nameOf(t.owner))}'s ${t.kind}"></span>`).join('');
  const captives = Object.entries(P.captives).flatMap(([o, k]) => Array.from({ length: k }, () => `<span class="tok cap" style="--c:${colorOf(+o)}" title="${esc(nameOf(+o))}'s envoy"></span>`)).join('');
  const infamy = RESOURCES.filter((r) => P.infamy[r]).map((r) => `<span class="tok" style="--c:${RES_INFO[r].color}" title="Infamy for ${RESOURCE_NAMES[r]}"></span>`).join('');
  $('#me').innerHTML = `<div class="h">Your board · <b style="color:${colorOf(p)}">${S.players[p].colorName}</b> · <b>${P.renown}</b> renown${prelude ? ' · <b style="color:var(--ok)">prelude · click a resource</b>' : ''}</div>
    <div class="row"><div class="bigslots" id="myslots">${slotsHTML(P, true, prelude)}</div><div class="bonus" title="Renown added when you win an ambition outright">${bonus}</div></div>
    <div class="stock"><span class="st" title="Cities left on your board">${ico('city')}<b>${P.cityBoard.filter(Boolean).length}</b> cities</span><span class="st">${ico('port')}<b>${P.starports}</b> ports</span><span class="st">${ico('ship')}<b>${P.ships}</b> ships</span><span class="st" style="color:${colorOf(p)}">${ico('envoy')}<b>${P.envoys}</b> envoys</span></div>
    <div class="boxes"><div class="box"><div class="h">Trophies</div><div class="toks">${trophies || none}</div></div><div class="box"><div class="h">Captives</div><div class="toks">${captives || none}</div></div><div class="box"><div class="h">Infamy</div><div class="toks">${infamy || none}</div></div></div>`;
  const small = (kind, c) => { const use = prelude && PRELUDE_CARDS.has(c.id); return cardHTML(kind, c, 'sm' + (use ? ' use' : ''), `data-pop="${p}"${use ? ` data-use="${c.id}"` : ''}`); };
  const cards = [...(P.leader ? [small('leader', LEADER[P.leader])] : []), ...P.legacies.map((x) => small('legacy', LEGACY[x])), ...P.cards.map((c) => small('council', COUNCIL[c]))];
  $('#mylead').classList.toggle('many', cards.length > 3);
  $('#mylead').innerHTML = `<span class="h">Leader · legacy · syndicates</span>${cards.join('') || '<span style="color:var(--dim);font-size:11px;align-self:center">No Leader or Legacy in this game, and no Syndicate cards yet.</span>'}`;
}
$('#me').addEventListener('click', (e) => { const s = e.target.closest('[data-slot]'); if (s) resMenu(s.dataset.slot === 'vault' ? 'vault' : +s.dataset.slot); });
$('#mylead').addEventListener('click', (e) => { const u = e.target.closest('[data-use]'); if (u) startCardUse(u.dataset.use); });

/* ---------- hand ---------- */
const myPlay = () => { const g = G(), T = g.turn; return !!(T && T.p === ME() && T.stage === 'play' && !g.decision && g.phase === 'play'); };
function legalModes(c) {
  const g = G(), s = cardSuit(c), n = cardNum(c);
  if (g.turn.lead) return { lead: true };
  return { surpass: s === g.leadSuit && n > g.leadNumber, pivot: s !== g.leadSuit, copy: true };
}
function renderHand() {
  const hand = myHand(), mine = myPlay();
  $('#hand').classList.toggle('many', hand.length > 6);
  $('#hand').innerHTML = hand.map((c) => {
    const s = cardSuit(c), n = cardNum(c), a = n === 7 ? 'any' : NUMBER_AMBITION[n], L = mine ? legalModes(c) : {};
    const ambition = !a ? 'no ambition' : a === 'any' ? `${ico('ini')} declares any` : `${ico(a)} ${ambName(a)}`;
    const modes = (mine && G().turn.lead ? ['lead'] : ['surpass', 'pivot', 'copy']).map((m) => `<span class="${L[m] ? 'y' : ''}">${m.toUpperCase()}</span>`).join('');
    return `<div class="acard ${ui.sel === c ? 'sel' : ''} ${mine ? '' : 'off'}" data-card="${c}" style="--s:${SUIT_COLOR[s]};--ink:${SUIT_INK[s]};--a:${a && a !== 'any' ? AMB_COL[a] : 'transparent'}">
      <div class="face"><div class="num">${n}</div><div class="pp2">${'<i></i>'.repeat(PIPS[s][n])}</div><div class="glyph">${ico(SUIT_ICON[s])}</div></div>
      <div class="tx"><div class="t1">${SUITS[s].name.toUpperCase()}</div><div class="t2">${SUITS[s].actions.map((x) => ACT[x]).join(' · ')}</div><div class="t3 ${a ? '' : 'no'}">${ambition}</div></div>
      <div class="md">${modes}</div>${ui.seizeCard === c ? '<span class="pick">SEIZE</span>' : ''}</div>`;
  }).join('') || '<div style="color:var(--mu);padding:40px 20px">Your hand is empty. Waiting for the chapter to end.</div>';
}
$('#hand').addEventListener('click', (e) => {
  const c = e.target.closest('[data-card]')?.dataset.card;
  if (!c || !myPlay()) return;
  if (ui.seize && ui.sel && c !== ui.sel) ui.seizeCard = ui.seizeCard === c ? null : c;
  else { ui.sel = ui.sel === c ? null : c; ui.declare = ''; ui.seize = false; ui.seizeCard = null; }
  draw();
});

/* ---------- trick ---------- */
function miniCard(e, k, R) {
  const bar = `<div class="who" style="--c:${colorOf(e.p)}">${esc(nameOf(e.p)).toUpperCase()}</div>`;
  const seize = R.seized === e.p ? '<div class="mc back seizec" title="Seized the initiative with a second card"></div>' : '';
  if (!e.card) return `<div class="mc back" data-k="${k}"><span class="lbl2">COPY</span>${bar}${seize}</div>`;
  const s = cardSuit(e.card);
  return `<div class="mc" data-k="${k}" style="--s:${SUIT_COLOR[s]};--ink:${SUIT_INK[s]}"><b>${cardNum(e.card)}</b><span class="gl">${ico(SUIT_ICON[s])}</span><span class="sn">${SUITS[s].name.toUpperCase()}</span><span class="md">${k ? e.mode.toUpperCase() : ''}</span>
    ${e.zero ? '<div class="zero" title="An ambition was declared: this lead counts as 0">0</div>' : ''}${R.unions.some((u) => u.target === e.card) ? '<span class="union">UNION</span>' : ''}${bar}${seize}</div>`;
}
function renderTrick() {
  const g = G(), R = g.round, n = g.players.length;
  if (!R) { $('#trick').innerHTML = `<div class="tcol"><div class="h">${g.phase === 'draft' ? 'Draft' : g.phase === 'over' ? 'Game over' : 'Between rounds'}</div><div class="phase">${g.phase === 'draft' ? 'Each power takes a Leader and a Legacy before the first chapter.' : ''}</div></div>`; return; }
  const leader = R.lead?.p ?? g.initiative, order = Array.from({ length: n }, (_, i) => (leader + i) % n);
  const chip = (p) => { const ini = g.initiative === p; return `<span class="oc ${g.actor === p ? 'cur' : ''} ${R.done.includes(p) && g.actor !== p ? 'done' : ''} ${ini ? 'ini' : ''}" ${ini ? 'id="inichip"' : ''} style="--c:${colorOf(p)}">${ini ? '<span class="star">★</span>' : '<i></i>'}<span class="nm2">${esc(nameOf(p))}${ini ? '<small>INITIATIVE</small>' : ''}</span></span>`; };
  const lead = R.lead && { ...R.lead, mode: 'lead' };
  $('#trick').innerHTML = `
    <div class="tcol"><div class="h">Lead</div><div class="cards-row">${lead ? miniCard(lead, 0, R) : '<div class="mc empty">AWAIT<br>LEAD</div>'}</div></div>
    <div class="tcol"><div class="h">Played this round</div><div class="cards-row">${R.plays.map((e, i) => miniCard(e, i + 1, R)).join('')}${'<div class="mc empty" style="opacity:.5"></div>'.repeat(Math.max(0, n - 1 - R.plays.length))}</div></div>
    <div class="tcol" style="margin-left:auto;align-items:flex-end"><div class="h">Turn order${R.seized != null ? ` · <b style="color:var(--warn)">${esc(nameOf(R.seized))} seized</b>` : ''}</div>
      <div class="order">${order.map(chip).join('')}</div>
      <div class="phase" style="text-align:right;max-width:330px">${R.lead ? `Lead: <b style="color:${SUIT_COLOR[g.leadSuit]}">${SUITS[g.leadSuit].name} ${R.lead.zero ? '0 (declared)' : g.leadNumber}</b>` : 'Awaiting the lead card'}</div></div>`;
}

/* ---------- council, ambitions, log ---------- */
function renderCouncil() {
  const g = G(), me = ME(), T = g.turn, picking = ui.flow?.pick === 'council';
  const canSecure = T && T.p === me && T.stage === 'act' && !g.decision && T.actions.includes('secure');
  $('#council').innerHTML = `<div class="h">The Council <span style="float:right">${g.councilDeck} in deck</span></div><div class="crow">` + g.council.map((slot, i) => {
    const c = COUNCIL[slot.card], amb = SUIT_AMB[c.suit], mine = slot.envoys[me] ?? 0;
    const lead = canSecure && mine > 0 && Object.entries(slot.envoys).every(([p, k]) => +p === me || k < mine);
    const env = Object.entries(slot.envoys).filter(([, k]) => k > 0).map(([p, k]) => `<span class="ev" style="--c:${colorOf(+p)}"><i></i>${k}</span>`).join('');
    return `<div class="cc ${amb ? 'fed' : ''} ${picking ? 'tgt' : ''} ${lead ? 'secure-ok' : ''}" data-council="${i}" style="--a:${amb ? AMB_COL[amb] : '#55597a'}">
      <div class="thumb"><img src="${councilThumb(c)}" alt="">${c.raid ? `<span class="raid">${c.raid}${ico('key')}</span>` : ''}<div class="env">${env}</div></div>
      <b>${esc(c.name)}</b><span class="amb">${amb ? ambName(amb).toUpperCase() : c.kind === 'signal' ? 'SIGNAL' : 'NO AMBITION'}</span></div>`;
  }).join('') + '</div>';
}
$('#council').addEventListener('click', (e) => { const c = e.target.closest('[data-council]'); if (c && ui.flow?.pick === 'council') ui.flow.onCouncil(+c.dataset.council); });

function renderAmb() {
  const g = G();
  const mk = (m) => `<div class="mkr ${m.flipped ? 'fl' : ''}">${m.value[0]}<small>${m.value[1]}</small></div>`;
  $('#amb').innerHTML = '<div class="h">Ambitions <span style="float:right">chapter end</span></div>' + AK.map((a) => {
    const on = g.markers.filter((m) => m.at === a), ghost = g.ambitionRes?.[a]?.length ?? 0;
    const c = [...g.players.map((P, p) => ({ p, v: P.counts[a] })), ...(ghost ? [{ p: -1, v: ghost }] : [])].filter((x) => x.v > 0).sort((x, y) => y.v - x.v);
    const top = c.filter((x) => x.v === c[0].v), rest = c.filter((x) => x.v < c[0].v), sec = rest.filter((x) => x.v === rest[0].v);
    const pc = (x) => (x.p < 0 ? `<span title="Resources of the covered planets count as a silent third power"><i style="--c:#777c99"></i>Void ${x.v}</span>` : `<span><i style="--c:${colorOf(x.p)}"></i>${esc(nameOf(x.p))} ${x.v}</span>`);
    const standing = !c.length ? '<span style="color:var(--dim)">nobody yet</span>' : top.length > 1 ? `<span>tie 1st:</span>${top.map(pc).join('')}` : `<span>1st</span>${pc(top[0])}${sec.length === 1 ? `<span>2nd</span>${pc(sec[0])}` : ''}`;
    const feeds = AMB_RES[a] ? `<div class="pl" title="Planets that feed this ambition">${AMB_RES[a].map((r) => `<i style="--p:${PLANET_COL[r]}" data-res="${r}"></i>`).join('')}</div>` : `<div class="pl" style="color:var(--dim);font-size:13px" title="Earned in battle and at the Council">${ico(a === 'despot' ? 'captive' : 'trophy')}</div>`;
    return `<div class="ar ${on.length ? 'live' : ''}" data-amb="${a}" style="--a:${AMB_COL[a]}"><div class="hd"><div class="ic">${ico(a)}</div><div class="nm">${ambName(a)}<small>${esc(AMBITIONS[a].counts.split(' (')[0])}</small></div>${feeds}</div>
      <div class="mk">${on.length ? on.map(mk).join('') : '<span class="none">not declared</span>'}</div><div class="sd">${standing}</div></div>`;
  }).join('') + `<div class="avail" id="avail"><span class="h">Markers left</span>${g.markers.filter((m) => !m.at).map(mk).join('') || none}</div>`;
}
function renderLog() {
  const S = app.S;
  $('#loglist').innerHTML = [...G().logs].reverse().slice(0, 18).map((l) => {
    const p = S.players.findIndex((x) => l.startsWith(x.name));
    return `<div class="le" style="--c:${p >= 0 ? colorOf(p) : 'rgba(184,156,255,.6)'}" title="${esc(l)}">${esc(l)}</div>`;
  }).join('');
}

/* ---------- the action banner: what you can do now ---------- */
function waitingLine() {
  const g = G(), T = g.turn, me = ME(), p = g.actor;
  if (g.phase === 'draft') return g.draft?.picker === me ? 'Your pick: take one Leader or Legacy.' : `${who(g.draft?.picker)} is drafting…`;
  if (g.decision) return g.decision.p === me ? 'Your choice.' : `Waiting on ${who(g.decision.p)}…`;
  if (!T) return '';
  if (T.p === me) return '';
  return `${who(p)} is ${T.stage === 'play' ? (T.lead ? 'choosing a card to lead' : 'choosing a card to follow') : `taking actions · ${SUITS[T.suit]?.name ?? ''} · ${plural(T.pips, 'pip')} left`}…`;
}
function playLine(T) {
  const g = G(), c = ui.sel;
  if (!c) return `<span class="msg">${T.lead ? 'Your lead. Pick a card from your hand to <b>Lead</b>. A 2 to 6 can declare its ambition, a 7 any.' : `Your follow${g.leadSuit ? ` of <b>${SUITS[g.leadSuit].name} ${g.leadNumber}</b>` : ''}. Pick a card to <b>Surpass</b>, <b>Pivot</b> or <b>Copy</b>.`}</span>${T.lead ? '<span class="vs"></span><button class="btn sm" data-do="pass" title="Hand the initiative to the next power with cards">Pass initiative</button>' : ''}`;
  const s = cardSuit(c), n = cardNum(c), L = legalModes(c), offers = g.declarable?.[c] ?? {};
  const declarable = T.lead ? offers.lead : L.surpass ? offers.surpass : offers.pivot;
  const tips = { lead: `Lead: take all ${PIPS[s][n]} pips`, surpass: `Same suit, higher number: all ${PIPS[s][n]} pips`, pivot: 'Another suit: 1 action from your card', copy: 'Face down: 1 action from the lead card' };
  const buttons = Object.keys(L).map((m) => `<button class="btn sm ${L[m] ? 'pri' : ''}" data-play="${m}" ${L[m] ? '' : 'disabled'} title="${tips[m]}">${m}</button>`).join('');
  let extra = '';
  if (declarable?.length) {
    const amb = declarable.includes(ui.declare) ? ui.declare : '', shown = amb || declarable[0];
    extra += `<span class="chk ${amb ? 'on' : ''}" data-do="declare:${amb ? '' : shown}"><span class="bx">${amb ? '✓' : ''}</span>Declare ${declarable.length === 1 || amb ? `${ico(shown)} ${ambName(shown)}` : 'an ambition'}</span>`;
    if (declarable.length > 1) extra += declarable.map((a) => `<button class="btn sm ${amb === a ? 'on' : ''}" data-do="declare:${a}" title="${ambName(a)}" style="width:24px;padding:0">${ico(a)}</button>`).join('');
  }
  if (!T.lead) {
    const can = g.round?.seized == null && g.initiative !== ME() && myHand().length > 1;
    extra += `<span class="chk ${can ? '' : 'dis'} ${can && ui.seize ? 'on' : ''}" data-do="seize"><span class="bx">${can && ui.seize ? '✓' : ''}</span>Seize initiative${ui.seize ? (ui.seizeCard ? `: discard ${SUITS[cardSuit(ui.seizeCard)].name} ${cardNum(ui.seizeCard)}` : ': click a second card') : ''}</span>`;
  }
  return `<span class="suitchip" style="--s:${SUIT_COLOR[s]}">${SUITS[s].name.toUpperCase()} ${n}</span>${buttons}${extra ? '<span class="vs"></span>' + extra : ''}<button class="btn sm" data-do="unsel" title="Deselect">✕</button>`;
}
function actLine(T) {
  const g = G(), P = PL(ME()), R = g.round;
  const card = R.lead?.p === ME() ? R.lead.card : R.plays.find((x) => x.p === ME())?.card;
  const total = card && (T.mode === 'lead' || T.mode === 'surpass') ? PIPS[cardSuit(card)][cardNum(card)] : 1;
  const acts = T.pips > 0 ? T.actions : [];
  const own = (v) => (v.card ? P.cards.includes(v.card) : P.legacies.includes(v.legacy));
  const buttons = acts.map((a) => `<button class="btn sm" data-act="${a}">${ACT[a]}</button>`).join('')
    + Object.entries(NEW).filter(([, v]) => acts.includes(v.base) && own(v)).map(([k, v]) => `<button class="btn sm" data-act="${v.base}" data-via="${k}" title="${esc(v.card ? COUNCIL[v.card].text : LEGACY[v.legacy].text)}">${v.name}</button>`).join('')
    + Object.entries(T.bonus ?? {}).filter(([, k]) => k > 0).map(([a]) => `<button class="btn sm" data-act="${a}" data-src="bonus">Bonus ${ACT[a]}</button>`).join('');
  const hint = T.prelude ? 'Prelude: spend resources or use a card first, or spend a pip.' : T.pips ? 'Spend a pip on an action, or end your turn.' : 'No pips left.';
  return `<span class="suitchip" style="--s:${SUIT_COLOR[T.suit]}">${SUITS[T.suit].name.toUpperCase()} · ${T.mode.toUpperCase()}</span><span class="pips" style="--s:${SUIT_COLOR[T.suit]}">${Array.from({ length: Math.max(total, T.pips) }, (_, i) => `<i class="${i < T.pips ? 'on' : ''}"></i>`).join('')}</span>
    ${T.armed ? '<span class="chipn">ARMED</span>' : ''}${T.pledge ? `<span class="chipn">NEXT: ${ACT[T.pledge].toUpperCase()}</span>` : ''}<span class="vs"></span>${buttons}<span class="vs"></span><span class="msg">${hint}</span><button class="btn sm pri" data-do="end">End turn ⟶</button>`;
}
const flowLine = (f) => `<span class="suitchip" style="--s:var(--acc)">${esc(f.title).toUpperCase()}</span><span class="msg">${f.hint ?? ''}</span>${f.controls ? f.controls() : ''}${f.confirm ? `<button class="btn sm pri" data-do="confirmflow" ${f.ready && !f.ready() ? 'disabled' : ''}>${f.confirmLabel ?? 'Confirm'}</button>` : ''}<button class="btn sm" data-do="cancelflow" title="Cancel">✕</button>`;
function renderAct() {
  const S = app.S, g = G(), T = g.turn, me = ME(), el = $('#act');
  const line = (h) => { el.innerHTML = h ? `<div class="line">${h}</div>` : ''; };
  if (g.phase === 'over') return line(`<span class="msg">${who(g.result.winner)} wins with <b>${g.result.renown[g.result.winner]}</b> renown.</span>${S.you === S.host ? '<span class="vs"></span><button class="btn sm pri" data-do="rematch">Back to lobby</button>' : ''}`);
  const mine = T && T.p === me && !g.decision && g.phase === 'play';
  if (mine && T.stage === 'play') return line(playLine(T));
  if (mine && T.stage === 'act') return line(ui.flow ? flowLine(ui.flow) : actLine(T));
  const text = waitingLine();
  line(text && `${g.actor != null && g.actor !== me ? `<span class="spin" style="--c:${colorOf(g.actor)}"></span>` : ''}<span class="msg">${text}</span>`);
}
function play(mode) {
  if (ui.seize && !ui.seizeCard) return toast('Click a second card to discard for the seize, or untick Seize.');
  const a = { type: 'play', card: ui.sel, mode };
  if (ui.declare) a.declare = ui.declare;
  if (ui.seize) a.seize = ui.seizeCard;
  rememberHandCard($(`.acard[data-card="${ui.sel}"]`));
  sfx('card'); send(a);
  ui.sel = null; ui.seize = false; ui.seizeCard = null; ui.declare = '';
}
$('#act').addEventListener('click', (e) => {
  const b = e.target.closest('[data-play],[data-do],[data-act]'); if (!b || b.disabled) return;
  if (b.dataset.play) return play(b.dataset.play);
  if (b.dataset.act) return startAction(b.dataset.act, b.dataset.via || null, b.dataset.src === 'bonus' ? 'bonus' : 'pip');
  const d = b.dataset.do;
  if (d === 'pass') send({ type: 'pass' });
  else if (d === 'end') send({ type: 'end' });
  else if (d === 'rematch') send({ type: 'rematch' });
  else if (d === 'unsel') { ui.sel = null; ui.seize = false; ui.seizeCard = null; draw(); }
  else if (d === 'seize') { ui.seize = !ui.seize; ui.seizeCard = null; draw(); }
  else if (d.startsWith('declare:')) { ui.declare = d.slice(8); draw(); }
  else if (d === 'cancelflow') { ui.flow = null; draw(); }
  else if (d === 'confirmflow') ui.flow?.confirm?.();
  else if (d.startsWith('flow:')) ui.flow?.on?.(d.slice(5), b);
});
$('#act').addEventListener('change', (e) => ui.flow?.change?.(e.target));

/* ---------- chapter scoring and the end of the game ---------- */
function scoreStep(before, g) {
  const S = app.S, el = $('#score'), last = g.scores.at(-1);
  if (g.phase === 'over') {
    const rows = g.players.map((P, p) => ({ p, r: P.renown })).sort((a, b) => b.r - a.r);
    el.style.setProperty('--c', colorOf(g.result.winner));
    el.innerHTML = `<h2>GAME OVER</h2><div class="winner">${esc(nameOf(g.result.winner))} wins</div>${rows.map((o) => `<div class="srow" style="--c:${colorOf(o.p)}"><i></i>${esc(nameOf(o.p))}<b>${o.r}</b></div>`).join('')}<div class="row"><button class="btn sm" data-score="close">Look at the table</button>${S.you === S.host ? '<button class="btn sm pri" data-score="rematch">Back to lobby</button>' : ''}</div>`;
    if (!before || before.phase !== 'over') { el.classList.add('open'); sfx('score'); }
    return;
  }
  if (!before || before.scores.length >= g.scores.length || !last) return;
  sfx('score');
  app.board.pulse(null, '#b89cff', 14, 1800);
  setTimeout(() => app.board.pulse(null, '#ffb45e', 12, 1600), 250);
  el.innerHTML = `<h2>CHAPTER ${last.chapter} SCORED</h2>${last.lines.length ? last.lines.map((l) => { const p = S.players.findIndex((x) => l.startsWith(x.name)); return `<div class="srow" style="--c:${colorOf(p)}"><i></i>${esc(l)}</div>`; }).join('') : '<p class="hint">Nobody gained renown.</p>'}<div class="row"><button class="btn sm pri" data-score="close">Continue</button></div>`;
  el.classList.add('open');
  clearTimeout(scoreStep.t); scoreStep.t = setTimeout(() => el.classList.remove('open'), 9000);
}
$('#score').addEventListener('click', (e) => {
  const b = e.target.closest('[data-score]'); if (!b) return;
  $('#score').classList.remove('open');
  if (b.dataset.score === 'rematch') send({ type: 'rematch' });
});

/* ---------- map view controls, Guide and Rules ---------- */
$('#viewctl').addEventListener('click', (e) => { const v = e.target.closest('[data-view]'); if (v) app.board?.view(v.dataset.view); });
$('#frame').addEventListener('click', (e) => {
  const m = e.target.closest('[data-menu]'); if (!m) return;
  const k = m.dataset.menu, open = k !== 'close' && !$('#' + k).classList.contains('open');
  $$('.sheet').forEach((x) => x.classList.remove('open'));
  if (!open) return;
  if (k === 'guide' && !$('#guidebody').innerHTML) $('#guidebody').innerHTML = guideHTML();
  if (k === 'rules' && !$('#rulesbody').innerHTML) $('#rulesbody').innerHTML = `<div class="cols">${rulesHTML()}</div>`;
  $('#' + k).classList.add('open');
});

/* ---------- hovers ---------- */
const tip = $('#tip'), lpop = $('#lpop');
function showTip(html, src) { tip.innerHTML = html; tip.dataset.src = src; tip.style.display = 'block'; }
function hideTip(src) { if (tip.dataset.src === src) { tip.style.display = 'none'; tip.dataset.src = ''; } }

function hoverSystem(id, e) {
  const g = G();
  if (!id || !g?.map[id]) return hideTip('sys');
  const m = g.map[id], b = g.board[id], used = b.buildings.filter((x) => !x.extra).length, amb = SUIT_AMB[m.type];
  const ships = Object.entries(b.ships).map(([p, [f, d]]) => `<div class="r" style="--c:${colorOf(+p)}"><i></i>${esc(nameOf(+p))}: ${plural(f, 'fresh ship')}${d ? `, ${d} damaged` : ''}</div>`).join('');
  const blds = b.buildings.map((x) => `<div class="r" style="--c:${colorOf(x.p)}"><i></i>${esc(nameOf(x.p))}'s ${x.kind}${x.fresh ? '' : ' (damaged)'}</div>`).join('');
  const head = m.kind === 'gate' ? `<b>${sysName(id)}</b>` : `<b>${RES_INFO[m.type].glyph} ${RES_INFO[m.type].name} world ${sysName(id)}</b>${m.reshaped ? ' (reshaped)' : ''}<br><span style="color:${PLANET_COL[m.type]}">${amb ? `Feeds ${ambName(amb)}` : 'Feeds no ambition'}</span><br>Building limit <b>${used}/${m.slots}</b>`;
  showTip(`${head}${ships || blds ? ships + blds : '<div class="r">No pieces here</div>'}<div class="r" ${b.control != null ? `style="--c:${colorOf(b.control)}"><i></i>Controlled by ${esc(nameOf(b.control))}` : '>Uncontrolled'}</div>${ui.flow?.pick === 'system' && ui.flow.targets?.().includes(id) ? '<span style="color:var(--acc)">Click to choose</span>' : ''}`, 'sys');
  const a = rel({ left: e.clientX, top: e.clientY, width: 0, height: 0 });
  tip.style.left = Math.min(W - 240, a.x + 16) + 'px'; tip.style.top = Math.min(H - tip.offsetHeight - 8, a.y + 12) + 'px';
}
function resTip(k) {
  if (k === 'empty') return '<b>Empty resource slot</b><br>Taxing a city or raiding puts a resource here. If you gain more than you can hold, you choose what to keep.';
  if (k === 'city') return '<b>City (locked slot)</b><br>Build this city on a planet to open the slot beneath it for one more resource.';
  if (k === 'bonus') return '<b>City bonus</b><br>Build your fourth and fifth cities to uncover +2 and +3 renown, added whenever you win an ambition outright.';
  return `<b style="color:${RES_INFO[k].color}">${RES_INFO[k].glyph} ${RES_INFO[k].name}</b><br>${RES_DESC[k][0]}<br><span style="color:${RES_INFO[k].color}">${RES_DESC[k][1]}</span>`;
}
// Hovering a player's panel (or one of your own small cards) pops up their Leader, Legacy and Syndicate cards at
// full size. Hovering a Council card pops the full card below it.
let lpopKey = '';
function showCards(key, color, title, html, place) {
  if (key !== lpopKey) { lpopKey = key; lpop.style.setProperty('--c', color); lpop.innerHTML = `<div class="who">${title}</div>${html}`; }
  lpop.classList.add('open');
  place(lpop.offsetWidth, lpop.offsetHeight);
}
$('#frame').addEventListener('mouseover', (e) => {
  const r = e.target.closest('[data-res]');
  if (r) { showTip(resTip(r.dataset.res), 'res'); const a = rel(r.getBoundingClientRect()); tip.style.left = Math.min(W - 240, Math.max(8, a.x - 10)) + 'px'; tip.style.top = (a.y > 450 ? a.y - tip.offsetHeight - 10 : a.y + a.h + 10) + 'px'; }
  else hideTip('res');

  const t = e.target.closest('.pp, [data-pop], .cc'), g = G();
  if (!t || !g) { lpop.classList.remove('open'); return; }
  const a = rel(t.getBoundingClientRect());
  if (t.classList.contains('cc')) {
    const c = COUNCIL[g.council[+t.dataset.council]?.card]; if (!c) return;
    return showCards('council' + c.id, '#cfd8ff', `THE COUNCIL · ${councilKind(c)}${c.raid ? ` · RAID COST ${c.raid}` : ''}`, cardHTML('council', c), (w) => { lpop.style.left = Math.min(W - 12 - w, a.x + a.w / 2 - w / 2) + 'px'; lpop.style.top = a.y + a.h + 30 + 'px'; });
  }
  const p = +(t.dataset.pop ?? t.dataset.pid), P = g.players[p]; if (!P) return;
  const cards = [...(P.leader ? [cardHTML('leader', LEADER[P.leader])] : []), ...P.legacies.map((x) => cardHTML('legacy', LEGACY[x])), ...P.cards.map((c) => cardHTML('council', COUNCIL[c]))];
  const own = t.dataset.pop != null;
  showCards(`${p}|${P.leader}|${P.legacies.join()}|${P.cards.join()}`, colorOf(p), `${esc(nameOf(p)).toUpperCase()} · ${own ? 'YOUR CARDS' : 'LEADER, LEGACY & SYNDICATES'}`, cards.join('') || '<div class="off">No Leader or Legacy in this game, and no Syndicate cards held.</div>', (w, h) => {
    if (own) { lpop.style.left = Math.min(W - 12 - w, Math.max(12, a.x + a.w / 2 - w / 2)) + 'px'; lpop.style.top = Math.max(60, a.y - h - 18) + 'px'; }
    else { lpop.style.left = Math.max(12, 1150 - w) + 'px'; lpop.style.top = Math.min(734 - h, Math.max(84, a.y - 20)) + 'px'; }
  });
});
$('#frame').addEventListener('mouseleave', () => { lpop.classList.remove('open'); hideTip('res'); });

// Hook for automated play-tests.
window.__vw = { get S() { return app.S; }, ui, clickSystem, send, get board() { return app.board; } };
