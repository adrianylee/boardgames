import { mountLanding, FOOTER } from './landing.js';
import { createStage } from './stage.js';
import { monsterKey, monsterColor, paintPortrait, drawFace, FACES } from './sprites.js';
import { sound, sfx, bell } from './sound.js';

const app = document.querySelector('#app');
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const pad = n => String(n ?? 0).padStart(2, '0');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('quiet-motion');
const LABEL = { '1':'ONE', '2':'TWO', '3':'THREE', heart:'HEAL', energy:'ENERGY', claw:'SMASH' };
const HINT = { roll:'CLICK DICE TO HOLD / R TO ROLL', resolve:'RESOLVE EACH SYMBOL, ANY ORDER', yield:'STAY IN TOKYO OR YIELD?', wicked:'CLAIM A WICKEDNESS TILE', buy:'BUY POWERS, SWEEP OR END TURN', over:'THE NIGHT IS OVER' };
const ABBR = { pulse:'PLS', feast:'FST', reactor:'RCT', siren:'SRN', rumor:'RMR', crown:'CRN', armor:'ARM', claws:'CLW', battery:'BAT', giant:'GNT', cable:'CBL', fame:'FME', lair:'LAR', discount:'DSC', static:'STC', billboard:'BIL', vault:'VLT', hospital:'CLN', w3a:'TRN', w3b:'BRG', w3c:'RFG', w3d:'VNS', w6a:'RAD', w6b:'HID', w6c:'TWR', w6d:'TAB', w10a:'MNE', w10b:'ASC' };
const DEMO = ['Nightjaw', 'Velvet Moth', 'Coil King', 'Moon Ape', 'Static Ghost', 'Iron Bloom'];

let state = null, session = null, ws = null, retry = null, attempt = 0;
let mode = null, stage = null, conn = { text: 'OFFLINE', live: false }, attract = null;
let seenNudge, nudgeN = 0, nudgeTimer = null, logKey = null, chatKey = null, rollIv = null;
const rolling = new Set();
try { session = JSON.parse(sessionStorage.getItem('midnight-seat')); } catch {}

function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 3800); }
const meIdx = () => state.players.findIndex(p => p.id === state.me);
const color = i => i >= 0 && state?.players[i] ? monsterColor(state.players[i], i) : '#9a8cc4';
const nameOf = i => state.players[i]?.name ?? 'MONSTER';
const tag = i => `<b style="color:${color(i)}">${esc(nameOf(i))}</b>`;
const cardOf = id => state.catalog.cards.find(c => c.id === id);
const powersOf = p => [...p.cards.map(cardOf), ...p.tiles.map(id => state.catalog.tiles.find(t => t.id === id))].filter(Boolean);
function paintNames(text) {
  const names = state.players.map((p, i) => [p.name, i]).filter(([n]) => n.length > 1).sort((a, b) => b[0].length - a[0].length);
  if (!names.length) return esc(text);
  const re = new RegExp(names.map(([n]) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  let out = '', last = 0;
  text.replace(re, (m, off) => { out += esc(text.slice(last, off)) + tag(names.find(([n]) => n === m)[1]); last = off + m.length; return m; });
  return out + esc(text.slice(last));
}

function frameLoop(now) { stage?.draw(now); requestAnimationFrame(frameLoop); }
requestAnimationFrame(frameLoop);
function setStage(wrap) { stage?.destroy(); stage = wrap ? createStage(wrap) : null; clearInterval(attract); }
function stageModel() {
  const me = meIdx(), alive = state.players.filter(p => p.hp > 0).length, lobby = state.phase === 'lobby';
  return {
    bay: !lobby && (alive >= 5 || state.players.some(p => p.location === 'bay')),
    monsters: state.players.map((p, i) => ({ i, key: monsterKey(p, i), color: color(i), label: i === me ? 'YOU' : p.name.toUpperCase(), me: i === me, alive: lobby || p.hp > 0, loc: lobby ? null : p.location }))
  };
}

function entry() {
  mode = 'landing'; state = null;
  let name = ''; try { name = sessionStorage.getItem('midnight-name') || ''; } catch {}
  const wrap = mountLanding({ root: app, name, room: new URLSearchParams(location.search).get('room'), resume: session?.code, onCreate: () => openRoom(false), onJoin: () => openRoom(true), onResume: () => connect(), onHelp: () => $('#help').showModal() });
  setStage(wrap);
  stage.setModel({ bay: false, monsters: DEMO.map((m, i) => { const p = { monster: m }; return { i, key: monsterKey(p, i), color: monsterColor(p, i), label: m.toUpperCase(), me: false, alive: true, loc: i === 2 ? 'city' : null }; }) });
  attract = setInterval(() => {
    const s = stage; if (mode !== 'landing' || !s) return;
    s.attack([0, 1, 3, 4, 5][Math.floor(Math.random() * 5)]);
    setTimeout(() => { s.hurt(2); s.float(2, '-1', '#ff3b5c'); s.shake(); }, 170);
  }, 2800);
}
async function api(path, data) { const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); const body = await res.json(); if (!res.ok) throw Error(body.error || 'Unable to connect.'); return body; }
async function openRoom(join) {
  const name = $('#name').value.trim(), code = $('#code').value.trim().toUpperCase();
  if (!name) return toast('Enter your name first.');
  if (join && !/^[A-Z]{4}$/.test(code)) return toast('Enter a four-letter room code.');
  try { sessionStorage.setItem('midnight-name', name); } catch {}
  try {
    session = await api(join ? `/api/${code}/join` : '/api/create', { name });
    sessionStorage.setItem('midnight-seat', JSON.stringify(session));
    const u = new URL(location.href); u.searchParams.set('room', session.code); history.replaceState(null, '', u);
    connect();
  } catch (e) { toast(e.message); }
}

function setConn(text, live = false) { conn = { text, live }; const el = $('#conn'); if (el) { el.textContent = text; el.classList.toggle('live', live); } }
function connect() {
  clearTimeout(retry); if (!session) return;
  setConn('CONNECTING');
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/${session.code}/socket?token=${encodeURIComponent(session.token)}`);
  const sock = ws;
  sock.onopen = () => { attempt = 0; setConn('LIVE', true); sock.send(JSON.stringify({ type: 'sync' })); };
  sock.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch { return toast('Received an unreadable table update.'); }
    if (m.type === 'state') onState(m.state); else if (m.type === 'error') toast(m.message);
  };
  sock.onclose = e => {
    if (sock !== ws) return;
    if ([4001, 4002].includes(e.code)) { setConn('SEAT CLOSED'); toast(e.reason || 'This seat has closed.'); return; }
    setConn('RECONNECTING'); retry = setTimeout(connect, Math.min(1000 * 2 ** attempt++, 10000));
  };
  sock.onerror = () => setConn('CONNECTION LOST');
}
function send(a) { if (ws?.readyState !== WebSocket.OPEN) return toast('The room is reconnecting. Please try again.'); ws.send(JSON.stringify(a)); }
function leave() {
  clearTimeout(retry); const old = ws; ws = null; old?.close(); seenNudge = undefined;
  const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u);
  setConn('OFFLINE'); entry();
}

function onState(s) {
  const old = state; state = s;
  const want = s.phase === 'lobby' ? 'lobby' : 'game';
  if (mode !== want) { mode = want; logKey = chatKey = null; rolling.clear(); clearInterval(rollIv); want === 'lobby' ? mountLobby() : mountGame(); update(null); }
  else update(old);
  handleNudge();
}
function update(old) {
  stage.setModel(stageModel());
  setConn(conn.text, conn.live);
  if (mode === 'lobby') updateLobby();
  else { updateHud(old); updateCenter(); updateDice(old); updateShop(old); updateLog(); updatePrompt(); updateOver(old); if (old) effects(old, state); }
  updateChat();
}
const ctrl = (invite) => `<div class="ctrl"><button class="mini" data-ui="invite">${invite}</button><button class="mini" data-ui="rules">RULES</button><button class="mini ${sound.on ? 'on' : ''}" data-ui="sfx">SFX ${sound.on ? 'ON' : 'OFF'}</button><button class="mini" data-ui="leave">EXIT</button></div>`;
const stageHTML = extra => `<main class="stagewrap" id="stageWrap"><div class="stage-inner"><canvas></canvas><div class="overlay"></div></div>${extra}</main>`;
const chatHTML = () => `<div class="panel" id="chatPanel"><div class="ph"><span>MONSTER RADIO</span><span>CHAT</span></div><div id="chatMsgs"></div><form id="chatForm"><input id="chatInput" class="field" maxlength="300" placeholder="SAY SOMETHING" aria-label="Chat message" autocomplete="off"><button class="btn sm alt">SEND</button></form></div>`;
function paintPortraits() { $$('canvas[data-por]').forEach(c => paintPortrait(c, monsterKey(state.players[+c.dataset.por], +c.dataset.por))); }

function mountLobby() {
  app.innerHTML = `<div class="lobby">
  <header class="lobbybar box"><div class="logo">KING OF<b>MIDNIGHT</b></div><div class="roomline">ROOM <b>${esc(state.code)}</b> <span id="conn"></span></div>${ctrl('COPY INVITE')}</header>
  ${stageHTML('<div class="banner" id="banner"></div>')}
  <section class="lobbybottom"><div class="panel" id="cast"></div><div class="panel" id="setup"></div>${chatHTML()}</section>
  ${FOOTER}</div>`;
  setStage($('#stageWrap'));
}
function updateLobby() {
  const n = state.players.length, host = state.host === state.me;
  $('#banner').innerHTML = `<span>PLAYER SELECT</span><b>${n} / 6 MONSTERS</b>`;
  $('#cast').innerHTML = `<div class="ph"><span>THE CAST</span><span>${n} OF 6</span></div><div class="castgrid">${state.players.map((p, i) => `<div class="seat" style="--c:${color(i)}"><canvas class="por" width="22" height="22" data-por="${i}"></canvas><div class="who"><b>${esc(p.name)}</b><small>${esc(p.monster.toUpperCase())}</small><small>${p.id === state.me ? '<span class="tag">YOU</span>' : ''}${p.id === state.host ? '<span class="tag host">HOST</span>' : ''}<span class="dot ${state.online.includes(p.id) ? 'on' : ''}" title="${state.online.includes(p.id) ? 'Connected' : 'Disconnected'}"></span></small></div></div>`).join('')}${'<div class="seat empty"><span>INSERT COIN</span></div>'.repeat(6 - n)}</div>`;
  paintPortraits();
  $('#setup').innerHTML = `<div class="ph"><span>TONIGHT'S EDITION</span></div><p>BASE GAME + WICKEDNESS. EVERY SEAT IS A REAL PLAYER. THE OPENING CLAW ROLL PICKS WHO GOES FIRST.</p><label class="check"><input id="wickToggle" type="checkbox" ${state.wickedness ? 'checked' : ''} ${host ? '' : 'disabled'}> WICKEDNESS EXPANSION</label><p class="note">Prototype catalog: 18 original power cards and 10 original wickedness tiles. The official card and tile texts are not part of the supplied rules.</p><button class="btn" data-act="start" ${!host || n < 2 ? 'disabled' : ''}>${host ? (n < 2 ? 'NEED 2 PLAYERS' : 'START THE NIGHT') : 'WAITING FOR HOST'}</button>`;
}

function hudPanel(p, i, right) {
  const segs = (cls, marks) => Array.from({ length: 10 }, (_, k) => `<span class="seg ${cls}${marks && [2, 5, 9].includes(k) ? ' mark' : ''}"></span>`).join('');
  return `<div class="pp ${right ? 'right' : ''}" data-i="${i}" style="--c:${color(i)}">
  <canvas class="por" width="22" height="22" data-por="${i}"></canvas>
  <div class="nmrow"><span class="tag">${i === meIdx() ? 'YOU' : 'P' + (i + 1)}</span><span class="nm">${esc(p.name)}</span><span class="dot"></span><span class="crown"></span><span class="turnmark">${right ? '&gt;' : '&lt;'}</span></div>
  <div class="hpwrap"><div class="hp"><div class="chip"></div><div class="main"></div><div class="ticks"></div></div><span class="hpn"></span></div>
  <div class="stats"><span class="vpbox"><span class="lab">VP</span><span class="vpn">00</span></span><span class="enbox"><span class="lab">EN</span>${segs('en')}<span class="enn">0</span></span></div>
  ${state.wickedness ? `<div class="wkbox" title="Wickedness: tiles at 3, 6 and 10"><span class="lab">WK</span>${segs('wk', true)}<span class="wkn">0</span></div>` : ''}
  <div class="cards"></div></div>`;
}
function mountGame() {
  const n = state.players.length, L = Math.ceil(n / 2), panels = state.players.map((p, i) => hudPanel(p, i, i >= L));
  app.innerHTML = `<div class="game${n > 4 ? ' tight' : ''}">
  <header id="hud" style="--l:${L};--r:${n - L}">${panels.slice(0, L).join('')}
    <div id="center" class="box"><div class="logo">KING OF<b>MIDNIGHT</b></div><div class="turnbox">NIGHT<span id="round">01</span></div><div class="roomline">ROOM <b>${esc(state.code)}</b> <span id="conn"></span></div>${ctrl('INVITE')}</div>
    ${panels.slice(L).join('')}</header>
  ${stageHTML('<div id="prompt"></div><div id="over"></div>')}
  <section id="bottom">
    <div class="panel" id="dicePanel"><div class="ph"><span id="diceTitle">DICE</span><span class="pipsrow">ROLLS <span class="pips" id="pips"></span></span></div>
      <div id="dice">${Array.from({ length: 6 }, (_, i) => `<button class="die" data-die="${i}"><canvas width="13" height="13"></canvas></button>`).join('')}</div>
      <div class="btns" id="diceBtns"></div></div>
    <div class="panel" id="shop"><div class="ph"><span>ITEM SHOP <b id="shopWho"></b></span><span>ENERGY <b id="shopEn" class="en">0</b></span></div><div id="shopList"></div></div>
    <div class="panel" id="logPanel"><div class="ph"><span>BATTLE LOG</span></div><ul id="log"></ul></div>
    ${chatHTML()}
  </section></div>`;
  paintPortraits();
  setStage($('#stageWrap'));
}
function updateHud(old) {
  state.players.forEach((p, i) => {
    const el = $(`.pp[data-i="${i}"]`); if (!el) return;
    const q = s => el.querySelector(s), on = (sel, n) => el.querySelectorAll(sel).forEach((s, k) => s.classList.toggle('on', k < Math.min(10, n)));
    el.classList.toggle('active', state.waiting === p.id && state.phase !== 'over');
    el.classList.toggle('dead', p.hp <= 0);
    el.classList.toggle('tokyo', !!p.location);
    el.classList.toggle('low', p.hp > 0 && p.hp <= 3);
    el.classList.toggle('full', p.energy >= 10);
    q('.crown').textContent = p.location === 'bay' ? 'BAY' : 'TOKYO';
    q('.dot').classList.toggle('on', state.online.includes(p.id));
    q('.dot').title = state.online.includes(p.id) ? 'Connected' : 'Disconnected';
    const pct = Math.max(0, p.hp / p.maxHp * 100);
    el.style.setProperty('--max', p.maxHp);
    q('.main').style.width = pct + '%';
    clearTimeout(el.chipT);
    if (old && pct < (el.chipPct ?? 100) && !reduced()) el.chipT = setTimeout(() => { q('.chip').style.width = pct + '%'; el.chipPct = pct; }, 480);
    else { q('.chip').style.width = pct + '%'; el.chipPct = pct; }
    q('.hpn').textContent = p.hp;
    const vp = q('.vpn'), v = pad(p.stars);
    if (vp.textContent !== v) { vp.textContent = v; if (old) { vp.classList.remove('bump'); void vp.offsetWidth; vp.classList.add('bump'); } }
    on('.seg.en', p.energy); q('.enn').textContent = p.energy;
    if (q('.wkn')) { on('.seg.wk', p.wicked); q('.wkn').textContent = p.wicked; }
    const cards = powersOf(p).map(c => `<button class="cd${c.level ? ' wt' : ''}" title="${esc(c.name)}: ${esc(c.text)}" data-power="${esc(c.name.toUpperCase() + (c.level ? ' (WICKED ' + c.level + ')' : '') + ': ' + c.text)}">${c.level ? 'W' + c.level + ' ' : ''}${ABBR[c.id] || c.id.slice(0, 3).toUpperCase()}</button>`).join('');
    if (q('.cards').innerHTML !== cards) q('.cards').innerHTML = cards;
  });
}
function updateCenter() { $('#round').textContent = pad(state.round); }
function animateRoll(idx) {
  clearInterval(rollIv); rolling.clear();
  const els = $$('#dice .die');
  if (reduced()) return;
  idx.forEach(i => rolling.add(i));
  rollIv = setInterval(() => { idx.forEach(i => { if (rolling.has(i)) { drawFace(els[i].firstChild, FACES[Math.floor(Math.random() * 6)]); els[i].style.transform = `translate(${Math.floor(Math.random() * 5) - 2}px,${Math.floor(Math.random() * 5) - 2}px)`; } }); sfx('tick'); }, 55);
  const iv = rollIv;
  idx.forEach((i, k) => setTimeout(() => {
    if (iv !== rollIv || !rolling.has(i)) return;
    rolling.delete(i); const el = els[i]; el.style.transform = ''; drawFace(el.firstChild, state.dice[i]);
    el.classList.remove('thunk'); void el.offsetWidth; el.classList.add('thunk'); sfx('thunk');
    if (!rolling.size) clearInterval(iv);
  }, 420 + k * 110));
}
function updateDice(old) {
  const ph = state.phase, me = state.waiting === state.me, cur = state.turn, mine = state.players[cur]?.id === state.me;
  const waitingI = state.players.findIndex(p => p.id === state.waiting);
  $('#dicePanel').style.setProperty('--c', color(cur));
  $('#diceTitle').innerHTML = ph === 'over' ? 'DICE' : mine ? `<b>${ph === 'roll' ? 'YOUR ROLL' : 'YOUR DICE'}</b>` : `${tag(cur)} ${ph === 'roll' ? 'ROLLING' : 'DICE'}`;
  $('#pips').innerHTML = [0, 1, 2].map(k => `<span class="pip ${ph === 'roll' && k >= state.rolls ? 'on' : ''}"></span>`).join('');
  if (old && old.phase === 'roll' && ph === 'roll' && old.turn === state.turn && old.round === state.round && state.rolls > old.rolls)
    animateRoll([0, 1, 2, 3, 4, 5].filter(i => state.rolls === 1 || !state.locked[i]));
  $$('#dice .die').forEach((el, i) => {
    const f = state.dice?.[i] ?? null, held = ph === 'roll' && !!state.locked?.[i];
    const pend = ph === 'resolve' && !!f && state.pending.includes(f), spent = !!f && (ph === 'resolve' ? !pend : ['yield', 'wicked', 'buy'].includes(ph));
    el.classList.toggle('kept', held); el.classList.toggle('pend', pend); el.classList.toggle('spent', spent);
    el.disabled = !(me && ((ph === 'roll' && state.rolls > 0 && state.rolls < 3) || pend));
    el.setAttribute('aria-label', `Die ${i + 1}: ${LABEL[f] || 'not rolled'}${held ? ', held' : ''}`);
    if (!rolling.has(i)) drawFace(el.firstChild, f);
  });
  let b = '';
  if (ph === 'roll') b += `<button class="btn" data-act="roll" ${!me || state.rolls >= 3 || (state.rolls && state.locked.every(Boolean)) ? 'disabled' : ''}>${state.rolls ? 'REROLL' : 'ROLL'}</button><button class="btn alt" data-act="resolve" ${!me || !state.rolls ? 'disabled' : ''}>RESOLVE</button>`;
  if (ph === 'resolve') b += `<div class="symbols">${state.pending.map(f => `<button class="btn sm" data-symbol="${f}" ${me ? '' : 'disabled'}><canvas width="13" height="13" data-face="${f}"></canvas>${LABEL[f]}</button>`).join('')}</div>`;
  if (!me && waitingI >= 0 && ph !== 'over') b += `<button class="btn alt sm" id="nudgeBtn" data-ui="nudge" title="Nudge ${esc(nameOf(waitingI))}">NUDGE${nudgeN ? ' ×' + nudgeN : ''}</button>`;
  b += `<div class="hint">${me ? HINT[ph] : ph === 'over' ? HINT.over : `WAITING FOR ${tag(waitingI)}`}</div>`;
  $('#diceBtns').innerHTML = b;
  $$('#diceBtns canvas[data-face]').forEach(c => drawFace(c, c.dataset.face));
}
function updateShop(old) {
  const mi = meIdx(), me = state.players[mi], ph = state.phase, myBuy = ph === 'buy' && state.waiting === state.me;
  const discount = powersOf(me).filter(c => c.effect === 'discount').reduce((n, c) => n + c.n, 0);
  $('#shop').classList.toggle('shop-off', !myBuy);
  $('#shopWho').innerHTML = !myBuy && ph === 'buy' ? `/ ${tag(state.turn)} BROWSING` : '';
  $('#shopEn').textContent = me.energy;
  $('#shopList').innerHTML = state.market.map(id => {
    const c = cardOf(id), cost = Math.max(0, c.cost - discount), can = myBuy && me.energy >= cost, fresh = old && !old.market.includes(id);
    return `<button class="item${me.energy < cost ? ' poor' : ''}${fresh ? ' flash' : ''}" data-buy="${c.id}" ${can ? '' : 'disabled'}><span class="cz"></span><span class="nmx">${esc(c.name.toUpperCase())}</span><span class="ty ${c.kind}">${c.kind === 'keep' ? 'KEEP' : 'USE'}</span><span class="cost">${cost}E</span><span class="ds">${esc(c.text)}</span></button>`;
  }).join('') + `<div class="shoprow"><button class="item${me.energy < 2 ? ' poor' : ''}" data-act="sweep" ${myBuy && me.energy >= 2 ? '' : 'disabled'}><span class="cz"></span><span class="nmx">SWEEP SHOP</span><span class="cost">2E</span></button><button class="item" data-act="end" ${myBuy ? '' : 'disabled'}><span class="cz"></span><span class="nmx">${myBuy ? 'END TURN' : 'WAIT...'}</span><span></span></button></div>`;
}
function updateLog() {
  const key = state.events.at(-1)?.id ?? 0; if (key === logKey) return; logKey = key;
  $('#log').innerHTML = state.events.slice(-40).reverse().map(e => `<li>${paintNames(e.text)}</li>`).join('');
}
function updateChat() {
  const list = state.chat || [], key = list.at(-1)?.id ?? 0; if (key === chatKey) return; chatKey = key;
  const box = $('#chatMsgs');
  box.innerHTML = list.slice(-30).map(m => `<div class="msg">${tag(m.p)} ${esc(m.text)}</div>`).join('') || '<div class="msg dim">NO TRANSMISSIONS YET</div>';
  box.scrollTop = box.scrollHeight;
}
function updatePrompt() {
  const el = $('#prompt'), ph = state.phase, me = state.waiting === state.me, w = state.players.findIndex(p => p.id === state.waiting);
  let html = '';
  if (ph === 'yield') {
    const p = state.players[w], where = p.location === 'bay' ? 'TOKYO BAY' : 'TOKYO';
    html = me ? `<p>YOU TOOK A HIT! ${p.hp} HP LEFT.<br>YIELD ${where} OR STAY?</p><div class="row"><button class="btn" data-yield="1">YIELD</button><button class="btn alt" data-yield="0">STAY</button></div>`
      : `<p>${tag(w)} IS HIT!<br>STAY IN ${where} OR YIELD...</p>`;
  }
  if (ph === 'wicked') {
    const tiles = state.catalog.tiles.filter(t => t.level === state.wickedLevel && state.available.includes(t.id));
    html = `<p>${me ? 'YOU ARE' : tag(w) + ' IS'} WICKED!<br>CLAIM A LEVEL ${state.wickedLevel} TILE</p><div class="tiles">${tiles.map(t => `<button class="tile" data-tile="${t.id}" ${me ? '' : 'disabled'}><b>${esc(t.name.toUpperCase())}</b><small>${esc(t.text)}</small></button>`).join('')}</div>${me ? '<button class="btn sm alt" data-act="skipTile">DECLINE TILE</button>' : ''}`;
  }
  el.innerHTML = html; el.classList.toggle('show', !!html);
}
function updateOver(old) {
  const el = $('#over');
  if (state.phase !== 'over') { el.classList.remove('show'); el.innerHTML = ''; return; }
  const won = state.winners.includes(state.me), w = state.winners.map(id => state.players.findIndex(p => p.id === id));
  const ranked = state.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.stars - a.p.stars || b.p.hp - a.p.hp);
  el.innerHTML = `<h2>${won ? 'YOU WIN!' : 'GAME OVER'}</h2><p>${w.length ? w.map(tag).join(' &amp; ') + (w.length > 1 ? ' RULE' : ' RULES') + ' THE CITY' : 'THE CITY OUTLASTED EVERYONE'}</p>
  <ol class="scores">${ranked.map(({ p, i }) => `<li>${tag(i)}<span>${pad(p.stars)} VP</span><span>${p.hp > 0 ? p.hp + ' HP' : 'K.O.'}</span></li>`).join('')}</ol>
  ${state.host === state.me ? '<button class="btn alt" data-act="restart">PLAY AGAIN</button><p class="blinker">PRESS ENTER</p>' : '<p class="blinker">WAITING FOR THE HOST</p>'}<button class="mini" data-ui="leave">EXIT ROOM</button>`;
  clearTimeout(el.t);
  if (old && old.phase !== 'over' && !reduced()) el.t = setTimeout(() => el.classList.add('show'), 900); else el.classList.add('show');
}
function effects(old, s) {
  let hit = false, ko = false;
  s.players.forEach((p, i) => {
    const o = old.players[i]; if (!o || o.id !== p.id) return;
    const dh = p.hp - o.hp;
    if (dh < 0) { hit = true; stage.float(i, `${dh}`, '#ff3b5c'); if (p.hp <= 0) { ko = true; stage.ko(i); } else stage.hurt(i); }
    if (dh > 0) { stage.float(i, `+${dh} HP`, '#4cff7a'); sfx('heal'); }
    if (p.stars > o.stars) { stage.float(i, `+${p.stars - o.stars} VP`, '#ffd23f'); sfx('vp'); }
    if (p.energy > o.energy) { stage.float(i, `+${p.energy - o.energy} EN`, '#3ff0ff'); sfx('en'); }
    if (p.wicked > o.wicked) stage.float(i, `+${p.wicked - o.wicked} WK`, '#ff4fd8');
    if (p.location && !o.location) { stage.pop(p.location === 'bay' ? 'BAY!' : 'TOKYO!', 'small'); sfx('enter'); }
    if (p.cards.length + p.tiles.length > o.cards.length + o.tiles.length) sfx('buy');
  });
  if (hit) {
    const a = old.turn;
    if (s.players[a] && s.players[a].hp >= old.players[a].hp) stage.attack(a);
    stage.freeze(110); stage.shake(); stage.pop(ko ? 'K.O.!' : 'HIT!', ko ? 'ko' : ''); sfx('hit');
    if (ko) setTimeout(() => sfx('ko'), 400);
  }
  if (s.phase === 'roll' && s.rolls === 0 && (s.turn !== old.turn || s.round !== old.round || old.phase !== 'roll')) {
    stage.pop(s.players[s.turn].id === s.me ? 'YOUR TURN' : s.players[s.turn].name.toUpperCase(), 'small'); sfx('turn');
  }
  if (s.phase === 'over' && old.phase !== 'over') sfx('win');
}

function handleNudge() {
  const n = state.nudge, id = n?.id ?? null;
  if (seenNudge === undefined || id === seenNudge) { seenNudge = id; return; }
  seenNudge = id;
  if (n && n.to === meIdx()) {
    bell(); document.body.classList.remove('nudged'); void document.body.offsetWidth; document.body.classList.add('nudged');
    toast(`${nameOf(n.from).toUpperCase()} NUDGED YOU!`);
  }
}
function nudge() {
  send({ type: 'nudge' }); nudgeN++; clearTimeout(nudgeTimer);
  const label = () => { const b = $('#nudgeBtn'); if (b) b.textContent = 'NUDGE' + (nudgeN ? ' ×' + nudgeN : ''); };
  nudgeTimer = setTimeout(() => { nudgeN = 0; label(); }, 1500); label();
}

const ui = {
  async invite() { try { const u = new URL(location.href); u.searchParams.set('room', state.code); await navigator.clipboard.writeText(u.toString()); toast('ROOM INVITE COPIED.'); } catch { toast(`ROOM ${state.code}: SHARE THIS PAGE URL.`); } },
  rules() { $('#help').showModal(); },
  sfx() { sound.set(!sound.on); $$('[data-ui="sfx"]').forEach(b => { b.textContent = 'SFX ' + (sound.on ? 'ON' : 'OFF'); b.classList.toggle('on', sound.on); }); },
  leave, nudge
};
app.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.act) send({ type: d.act });
  else if (d.die !== undefined) { const f = state.dice[+d.die]; if (state.phase === 'resolve') send({ type: 'symbol', face: f }); else { sfx('keep'); send({ type: 'lock', index: +d.die }); } }
  else if (d.symbol) send({ type: 'symbol', face: d.symbol });
  else if (d.buy) send({ type: 'buy', id: d.buy });
  else if (d.tile) send({ type: 'tile', id: d.tile });
  else if (d.yield !== undefined) send({ type: 'yield', leave: d.yield === '1' });
  else if (d.power) toast(d.power);
  else if (d.ui) ui[d.ui]();
});
app.addEventListener('change', e => { if (e.target.id === 'wickToggle') send({ type: 'settings', wickedness: e.target.checked }); });
app.addEventListener('submit', e => {
  if (e.target.id !== 'chatForm') return; e.preventDefault();
  const input = $('#chatInput'), text = input.value.trim(); if (text) { input.value = ''; send({ type: 'chat', text }); }
});
document.addEventListener('keydown', e => {
  if (!state || e.repeat || e.target.closest('input,textarea,select') || $('dialog[open]')) return;
  if ((e.key === 'r' || e.key === 'R') && state.phase === 'roll') { const b = $('[data-act="roll"]'); if (b && !b.disabled) b.click(); }
  if (e.key === 'Enter' && state.phase === 'over' && state.host === state.me) send({ type: 'restart' });
});

entry();
if (session) api(`/api/${session.code}/resume`, { token: session.token }).then(() => connect()).catch(e => { sessionStorage.removeItem('midnight-seat'); session = null; toast(e.message); entry(); });
