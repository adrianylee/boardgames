import { mountLanding, FOOTER } from './landing.js';
import { createStage } from './stage.js';
import { monsterKey, monsterColor, paintPortrait, drawFace, FACES } from './sprites.js';
import { sound, music, sfx, bell } from './sound.js';
import { cardHTML, miniHTML, paintArt, glyph } from './cardart.js';

const app = document.querySelector('#app');
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const pad = n => String(n ?? 0).padStart(2, '0');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('quiet-motion');
const LABEL = { '1':'ONE', '2':'TWO', '3':'THREE', heart:'HEART', energy:'ENERGY', claw:'SMASH' };
const HINT = { roll:'CLICK DICE TO HOLD / R TO ROLL', resolve:'RESOLVING THE DICE', buy:'BUY POWERS, SWEEP OR END TURN', end:'ENDING THE TURN', over:'THE NIGHT IS OVER' };
const SIDE_BLURB = { orange:'THE CLASSIC ORANGE FACES.', green:'THE GREEN FACES ONLY.', mix:'EACH TILE LANDS ON A RANDOM SIDE.' };
const DEMO = [['nightjaw', 'NIGHTJAW'], ['hydra', 'BRINE HYDRA'], ['coil', 'COIL KING'], ['rex', 'PYLON REX'], ['mantis', 'NEON MANTIS'], ['golem', 'SCRAP GOLEM']];
const LEVELS = [3, 6, 10];
const PROBE_WINDOW_MS = 3500;

let state = null, session = null, ws = null, retry = null, attempt = 0;
let mode = null, stage = null, conn = { text: 'OFFLINE', live: false }, attract = null;
let seenNudge, nudgeN = 0, nudgeTimer = null, logKey = null, chatKey = null, rollIv = null, shopFx = null;
// Local UI state: a die-picking mode (Stretchy, Herd Culler, Plot Twist, Psychic Probe), a voluntary copy chooser
// (Mimic or Fluxling before the first roll), the shop view, and the draft answer of the open prompt.
let pick = null, chooser = null, shopView = 'market', draft = null;
const rolling = new Set();
try { session = JSON.parse(sessionStorage.getItem('midnight-seat')); } catch {}

function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 3800); }
const meIdx = () => state.players.findIndex(p => p.id === state.me);
const idxOf = id => state.players.findIndex(p => p.id === id);
const color = i => i >= 0 && state?.players[i] ? monsterColor(state.players[i], i) : '#9a8cc4';
const nameOf = i => state.players[i]?.name ?? 'MONSTER';
const tag = i => `<b style="color:${color(i)}">${esc(nameOf(i))}</b>`;
const who = id => tag(idxOf(id));
const monsterName = id => state.monsters?.find(m => m.id === id)?.name ?? id;
const cardOf = id => state.catalog.cards.find(c => c.id === id);
const tileOf = id => state.catalog.tiles.find(t => t.id === id);
const keyOf = c => (c.level ? 'tile:' : 'card:') + c.id;
const findPower = key => { const [kind, id] = key.split(':'); return kind === 'tile' ? tileOf(id) : cardOf(id); };
const powersOf = p => [...p.cards.map(cardOf), ...p.tiles.map(tileOf)].filter(Boolean);
// Card ids whose power a monster has right now: its own keeps plus a live Mimic or Fluxling copy.
const usable = p => [...p.cards, ...(p.mimicActive ? [p.mimic.card] : []), ...(p.fluxActive ? [p.flux.card] : [])];
const has = (p, id) => usable(p).includes(id);
const tokensOf = (p, id) => ['own', 'mimic', 'flux'].reduce((n, via) => n + (p.tokens?.[`${via}:${id}`] ?? 0), 0);
const sideCls = c => c.level ? ` side-${c.side}` : '';
const mini = (c, extra = '') => miniHTML(c, extra + sideCls(c));
const card = (c, o) => cardHTML(c, o).replace('class="pc ', `class="pc${sideCls(c)} `);
const rich = t => esc(t).replace(/\{(\w+)\}/g, (m, k) => `<b class="tk ${esc(k)}">${esc(k)}</b>`);

// Text tokens ({star}, {energy}, {1}...) render as tiny pixel icons: dice faces from sprites.js, the star from cardart.
function iconize(root) {
  root.querySelectorAll('.tk:not([data-ic])').forEach(b => {
    const k = [...b.classList].find(x => x !== 'tk') ?? '';
    b.dataset.ic = k; b.setAttribute('role', 'img'); b.setAttribute('aria-label', k); b.textContent = '';
    const cv = document.createElement('canvas');
    if (k === 'star') { cv.width = cv.height = 20; const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(glyph('stars'), 0, 0); }
    else if (FACES.includes(k)) { cv.width = cv.height = 13; drawFace(cv, k); }
    else { b.textContent = k.toUpperCase(); return; }
    b.appendChild(cv);
  });
}
const paint = root => { paintArt(root, findPower); iconize(root); };
function paintNames(text) {
  const names = state.players.map((p, i) => [p.name, i]).filter(([n]) => n.length > 1).sort((a, b) => b[0].length - a[0].length);
  if (!names.length) return esc(text);
  const re = new RegExp(names.map(([n]) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  let out = '', last = 0;
  text.replace(re, (m, off) => { out += esc(text.slice(last, off)) + tag(names.find(([n]) => n === m)[1]); last = off + m.length; return m; });
  return out + esc(text.slice(last));
}

// HUD numbers can lag the state while an effect is in flight: a hit lowers HP on impact,
// and stars and energy tick up as each flying token lands. A hold is the value still shown.
const holds = new Map();
const shown = (i, stat) => holds.get(`${i}:${stat}`) ?? state.players[i][stat];
function hold(i, stat, v) {
  if (reduced()) return;
  holds.set(`${i}:${stat}`, v);
  setTimeout(() => { if (holds.has(`${i}:${stat}`)) release(i, stat); }, 6000);
}
function release(i, stat) { holds.delete(`${i}:${stat}`); if (mode === 'game') paintPanel(i); }
function step(i, stat, last) {
  const k = `${i}:${stat}`; if (!holds.has(k)) return;
  const v = holds.get(k) + 1;
  if (last || v >= state.players[i][stat]) holds.delete(k); else holds.set(k, v);
  paintPanel(i);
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
  mode = 'landing'; state = null; holds.clear(); hideZoom();
  let name = ''; try { name = sessionStorage.getItem('midnight-name') || ''; } catch {}
  const wrap = mountLanding({ root: app, name, room: new URLSearchParams(location.search).get('room'), resume: session?.code, onCreate: () => openRoom(false), onJoin: () => openRoom(true), onResume: () => connect(), onHelp: () => $('#help').showModal() });
  setStage(wrap);
  stage.setModel({ bay: false, monsters: DEMO.map(([id, label], i) => { const p = { monster: id }; return { i, key: monsterKey(p, i), color: monsterColor(p, i), label, me: false, alive: true, loc: i === 2 ? 'city' : null }; }) });
  attract = setInterval(() => {
    const s = stage; if (mode !== 'landing' || !s) return;
    s.assault([0, 1, 3, 4, 5][Math.floor(Math.random() * 5)], [{ i: 2 }], () => { s.hurt(2); s.float(2, '-1', '#ff3b5c'); s.burst(2, 'spark', 10); s.shake(); });
  }, 3200);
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
  if (mode !== want) { mode = want; logKey = chatKey = null; rolling.clear(); clearInterval(rollIv); holds.clear(); hideZoom(); pick = chooser = draft = null; shopView = 'market'; want === 'lobby' ? mountLobby() : mountGame(); update(null); }
  else update(old);
  handleNudge();
}
function update(old) {
  const snap = old && mode === 'game' ? snapshot() : null;
  stage.setModel(stageModel());
  const me = state.players[meIdx()];
  music.theme(mode === 'game' && state.phase !== 'over' && me?.hp > 0 && me.location ? 'tokyo' : 'city');
  setConn(conn.text, conn.live);
  if (mode === 'lobby') updateLobby();
  else {
    const lag = snap ? effects(old, state, snap) : 0;
    settleModes();
    updateHud(); updateCenter(); updateDice(old); updateTrack(snap); updateShop(); updateLog(); updatePrompt(old); updateOver(old, lag);
    if (zoomAnchor && !zoomAnchor.isConnected) hideZoom();
  }
  updateChat();
}
const ctrl = (invite) => `<div class="ctrl"><button class="mini" data-ui="invite">${invite}</button><button class="mini" data-ui="rules">RULES</button><button class="mini ${sound.on ? 'on' : ''}" data-ui="sfx">SFX ${sound.on ? 'ON' : 'OFF'}</button><button class="mini ${music.on ? 'on' : ''}" data-ui="music">BGM ${music.on ? 'ON' : 'OFF'}</button><button class="mini" data-ui="leave">EXIT</button></div>`;
const stageHTML = extra => `<main class="stagewrap" id="stageWrap"><div class="stage-inner"><canvas></canvas><div class="overlay"></div></div>${extra}</main>`;
const chatHTML = () => `<div class="panel" id="chatPanel"><div class="ph"><span>MONSTER RADIO</span><span>CHAT</span></div><div id="chatMsgs"></div><form id="chatForm"><input id="chatInput" class="field" maxlength="300" placeholder="SAY SOMETHING" aria-label="Chat message" autocomplete="off"><button class="btn sm alt">SEND</button></form></div>`;
function paintPortraits(root = document) {
  root.querySelectorAll('canvas[data-por]').forEach(c => paintPortrait(c, monsterKey(state.players[+c.dataset.por], +c.dataset.por)));
  root.querySelectorAll('canvas[data-mon]').forEach(c => paintPortrait(c, monsterKey({ monster: c.dataset.mon }, +c.dataset.k)));
}

function mountLobby() {
  app.innerHTML = `<div class="lobby">
  <header class="lobbybar box"><div class="logo">KING OF<b>MIDNIGHT</b></div><div class="roomline">ROOM <b>${esc(state.code)}</b> <span id="conn"></span></div>${ctrl('COPY INVITE')}</header>
  ${stageHTML('<div class="banner" id="banner"></div>')}
  <section class="lobbybottom"><div class="panel" id="cast"></div><div class="panel" id="setup"></div>${chatHTML()}</section>
  ${FOOTER}</div>`;
  setStage($('#stageWrap'));
}
// Player select: every monster in the catalog. A taken one names its owner; clicking a free one switches to it.
function updateLobby() {
  const n = state.players.length, host = state.host === state.me, mine = state.players[meIdx()]?.monster;
  $('#banner').innerHTML = `<span>PLAYER SELECT</span><b>${n} / 6 MONSTERS</b>`;
  const owner = id => state.players.findIndex(p => p.monster === id);
  $('#cast').innerHTML = `<div class="ph"><span>PLAYER SELECT</span><span>${n} OF 6 SEATS</span></div><div class="castgrid">${state.monsters.map((m, k) => {
    const i = owner(m.id), p = state.players[i], me = m.id === mine, c = monsterColor({ monster: m.id }, k);
    const line = p ? `<span class="own">${esc(p.name)}</span>${p.id === state.me ? '<span class="tag">YOU</span>' : ''}${p.id === state.host ? '<span class="tag host">HOST</span>' : ''}${p.bot ? `<span class="tag">BOT ${esc(p.level.toUpperCase())}</span>` : ''}<span class="dot ${state.online.includes(p.id) ? 'on' : ''}" title="${state.online.includes(p.id) ? 'Connected' : 'Disconnected'}"></span>` : '<span class="free">FREE</span>';
    return `<button class="seat${p ? ' taken' : ''}${me ? ' mine' : ''}" style="--c:${c}" ${p && !me ? 'disabled' : ''} ${p ? '' : `data-send='${esc(JSON.stringify({ type: 'monster', id: m.id }))}'`} aria-pressed="${me}" title="${esc(m.name)}${p ? ' (' + esc(p.name) + ')' : ''}">
      <canvas class="por" width="22" height="22" data-mon="${esc(m.id)}" data-k="${k}"></canvas><span class="who"><b>${esc(m.name.toUpperCase())}</b><small>${line}</small></span></button>`;
  }).join('')}</div>`;
  paintPortraits($('#cast'));
  const lock = host ? '' : 'disabled', side = state.wickedSide ?? 'orange';
  $('#setup').innerHTML = `<div class="ph"><span>TONIGHT'S EDITION</span><span>${host ? 'HOST' : 'HOST ONLY'}</span></div>
  <label class="check"><input id="wickToggle" type="checkbox" ${state.wickedness ? 'checked' : ''} ${lock}> WICKEDNESS TILES</label>
  <div class="seg3" role="group" aria-label="Wickedness tile side">${['orange', 'green', 'mix'].map(k => `<button class="sidebtn ${k}${side === k ? ' on' : ''}" aria-pressed="${side === k}" ${host && state.wickedness ? '' : 'disabled'} data-send='${esc(JSON.stringify({ type: 'settings', wickedSide: k }))}'>${k.toUpperCase()}</button>`).join('')}</div>
  <p class="note">${state.wickedness ? SIDE_BLURB[side] : 'NO TILES TONIGHT.'} 75 POWER CARDS, 20 TWO-SIDED TILES.</p>
  ${botPanel(host, n)}
  <button class="btn" data-act="start" ${!host || n < 2 ? 'disabled' : ''}>${host ? (n < 2 ? 'NEED 2 PLAYERS' : 'START THE NIGHT') : 'WAITING FOR HOST'}</button>`;
}

const botPanel = (host, n) => !host ? '' : `<div class="botbar"><span>ADD BOT</span>${['normal', 'hard'].map(level => `<button class="btn sm alt" ${n >= 6 ? 'disabled' : ''} data-send='${esc(JSON.stringify({ type: 'addBot', level }))}'>${level.toUpperCase()}</button>`).join('')}</div>`
  + state.players.filter(p => p.bot).map(p => `<div class="botrow"><span>${esc(p.name)} <small>BOT ${esc(p.level.toUpperCase())}</small></span><button class="btn sm" data-send='${esc(JSON.stringify({ type: 'removeBot', id: p.id }))}'>REMOVE</button></div>`).join('');

function hudPanel(p, i, right) {
  return `<div class="pp ${right ? 'right' : ''}" data-i="${i}" style="--c:${color(i)}">
  <canvas class="por" width="22" height="22" data-por="${i}" title="${esc(monsterName(p.monster))}"></canvas>
  <div class="nmrow"><span class="tag">${i === meIdx() ? 'YOU' : p.bot ? 'BOT' : 'P' + (i + 1)}</span><span class="nm">${esc(p.name)}</span><span class="dot"></span><span class="crown"></span><span class="turnmark">${right ? '&gt;' : '&lt;'}</span></div>
  <div class="hpwrap"><div class="hp"><div class="chip"></div><div class="main"></div><div class="ticks"></div></div><span class="hpn"></span></div>
  <div class="vpwrap" title="Victory points: first to 20 wins"><div class="vpbar"><div class="fill"></div><div class="ticks"></div></div><span class="vpn">00</span></div>
  <div class="stats"><span class="enbox"><span class="lab">EN</span><span class="enicons"></span><span class="enn">0</span></span>${state.wickedness ? '<span class="wkbox"><span class="lab">WK</span><span class="wkn">0</span></span>' : ''}<span class="ctrs"></span></div>
  <div class="minis"></div></div>`;
}
function mountGame() {
  const n = state.players.length, L = Math.ceil(n / 2), panels = state.players.map((p, i) => hudPanel(p, i, i >= L));
  app.innerHTML = `<div class="game${n > 4 ? ' tight' : ''}">
  <header id="hud" style="--l:${L};--r:${n - L}">${panels.slice(0, L).join('')}
    <div id="center" class="box"><div class="logo">KING OF<b>MIDNIGHT</b></div><div class="turnbox">NIGHT<span id="round">01</span></div><div class="roomline">ROOM <b>${esc(state.code)}</b> <span id="conn"></span></div>${ctrl('INVITE')}</div>
    ${panels.slice(L).join('')}</header>
  <section class="panel" id="dicePanel"><div class="dhead"><span id="diceTitle">DICE</span><span class="pipsrow">ROLLS <span class="pips" id="pips"></span></span></div>
    <div id="dice"></div>
    <div class="btns" id="diceBtns"></div></section>
  ${stageHTML('<div id="prompt" role="dialog" aria-live="polite"></div><div id="over"></div>')}
  <aside class="panel" id="track">${trackHTML()}</aside>
  <section id="bottom">
    <div class="panel" id="shop"><div class="ph"><span>ITEM SHOP <b id="shopWho"></b></span><span>DECK <b id="deckN">0</b></span></div>
      <div class="shopgrid"><div id="shopCards"></div><div class="shopside"><div class="wallet"><span class="lab">YOUR ENERGY</span><b id="shopEn">0</b></div><button class="btn alt sm" id="stealBtn" data-ui="steal" hidden>TENTACLES</button><button class="btn alt sm" data-act="sweep">SWEEP 2E</button><button class="btn sm" data-act="end">END TURN</button></div></div></div>
    <div class="panel" id="logPanel"><div class="ph"><span>BATTLE LOG</span></div><ul id="log"></ul></div>
    ${chatHTML()}
  </section></div>`;
  paintPortraits();
  setStage($('#stageWrap'));
}

function paintPanel(i) {
  const p = state.players[i], el = $(`.pp[data-i="${i}"]`); if (!el || !p) return;
  const q = s => el.querySelector(s), hp = shown(i, 'hp'), stars = shown(i, 'stars'), en = shown(i, 'energy');
  el.classList.toggle('active', state.waiting === p.id && state.phase !== 'over');
  el.classList.toggle('dead', hp <= 0);
  el.classList.toggle('tokyo', !!p.location);
  el.classList.toggle('low', hp > 0 && hp <= 3);
  q('.crown').textContent = p.location === 'bay' ? 'BAY' : 'TOKYO';
  q('.dot').classList.toggle('on', state.online.includes(p.id));
  q('.dot').title = state.online.includes(p.id) ? 'Connected' : 'Disconnected';
  const pct = Math.max(0, Math.min(100, hp / p.maxHp * 100));
  el.style.setProperty('--max', p.maxHp);
  q('.main').style.width = pct + '%';
  clearTimeout(el.chipT);
  if (pct < (el.chipPct ?? pct) && !reduced()) el.chipT = setTimeout(() => { q('.chip').style.width = pct + '%'; el.chipPct = pct; }, 480);
  else { q('.chip').style.width = pct + '%'; el.chipPct = pct; }
  q('.hpn').textContent = hp;
  const vp = q('.vpn'), v = pad(stars);
  if (vp.textContent !== v) { vp.textContent = v; vp.classList.remove('bump'); void vp.offsetWidth; vp.classList.add('bump'); }
  q('.vpbar .fill').style.width = Math.min(20, stars) / 20 * 100 + '%';
  el.classList.toggle('won', stars >= 20);
  const bolts = q('.enicons'), have = bolts.children.length;
  for (let k = have; k < en; k++) { const b = document.createElement('i'); b.className = bolts.dataset.ready ? 'bolt fresh' : 'bolt'; b.style.animationDelay = (k - have) * 60 + 'ms'; bolts.append(b); }
  for (let k = have; k > en; k--) bolts.lastChild.remove();
  bolts.style.setProperty('--n', Math.max(2, en)); bolts.dataset.ready = 1;
  q('.enn').textContent = en;
  if (q('.wkn')) q('.wkn').textContent = p.wicked;
  const ctrs = [p.poison ? `<span class="ctr psn" title="${p.poison} poison: lose 1 health each per counter at the end of the turn">PSN ${p.poison}</span>` : '',
    p.shrink ? `<span class="ctr shr" title="${p.shrink} shrink: roll 1 less die each">SHR ${p.shrink}</span>` : '',
    p.bond ? `<span class="ctr bond" title="Sidekick of ${esc(nameOf(idxOf(p.bond)))}">SIDEKICK</span>` : ''].join('');
  if (q('.ctrs').innerHTML !== ctrs) q('.ctrs').innerHTML = ctrs;
  const copies = [['mimic', p.mimic, p.mimicActive, 'MIMIC'], ['flux', p.flux, p.fluxActive, 'FLUXLING']].filter(([, ref]) => ref && cardOf(ref.card));
  const owned = powersOf(p), key = JSON.stringify([owned.map(keyOf), copies.map(([k, ref, on]) => [k, ref.card, on]), p.tokens]), box = q('.minis');
  if (box.dataset.key !== key) {
    const had = new Set(JSON.parse(box.dataset.key || '[[]]')[0]), first = box.dataset.key === undefined;
    const badge = c => { const n = c.level ? 0 : p.tokens?.['own:' + c.id]; return n ? `<i class="ct">${n}</i>` : ''; };
    box.innerHTML = owned.map(c => mini(c, !first && !had.has(keyOf(c)) ? ' fresh' : '').replace(/<\/button>$/, badge(c) + '</button>')).join('')
      + copies.map(([k, ref, on, label]) => { const n = p.tokens?.[`${k}:${ref.card}`]; return mini(cardOf(ref.card), ` copy${on ? '' : ' idle'}`).replace(/<\/button>$/, `<i class="cp">${label[0]}</i>${n ? `<i class="ct">${n}</i>` : ''}</button>`).replace('aria-label="', `title="${label} copy of ${esc(nameOf(idxOf(ref.owner)))}'s card" aria-label="${label} copy: `); }).join('');
    box.classList.toggle('many', owned.length + copies.length > 7);
    box.dataset.key = key; paint(box);
  }
}
const updateHud = () => state.players.forEach((_, i) => paintPanel(i));
function updateCenter() { $('#round').textContent = pad(state.round); }

function trackHTML() {
  let h = '<div class="thead"><span>WICKED</span><b class="tside"></b><b class="toff">OFF</b></div><div class="tgrid">';
  for (let v = 10; v >= 0; v--) {
    const at = `--r:${11 - v};--c:${v + 1}`;
    h += `<span class="tn${LEVELS.includes(v) ? ' thr' : ''}" data-l="${v}" style="${at}">${v}</span><div class="tcell${LEVELS.includes(v) ? ' thr' : ''}" data-v="${v}" style="${at}"></div>`;
  }
  return h + LEVELS.map(L => `<div class="tgroup" data-l="${L}" style="--r:${Math.max(1, 10 - L)};--c:${L === 10 ? 9 : L}"></div>`).join('') + '</div>';
}
function updateTrack(snap) {
  const el = $('#track'); el.classList.toggle('off', !state.wickedness);
  el.querySelector('.tside').textContent = state.wickedness ? (state.wickedSide ?? 'orange').toUpperCase() : '';
  el.querySelector('.tside').className = 'tside ' + (state.wickedSide ?? 'orange');
  state.players.forEach((p, i) => {
    let tok = el.querySelector(`.tok[data-i="${i}"]`);
    if (!tok) { tok = document.createElement('div'); tok.className = 'tok'; tok.dataset.i = i; tok.style.setProperty('--c', color(i)); tok.title = p.name; tok.innerHTML = `<canvas width="22" height="22" data-por="${i}"></canvas>`; paintPortraits(tok); }
    tok.classList.toggle('dead', p.hp <= 0);
    tok.classList.toggle('turn', state.turn === i && state.phase !== 'over');
    const cell = el.querySelector(`.tcell[data-v="${Math.min(10, p.wicked)}"]`);
    if (tok.parentNode !== cell) cell.appendChild(tok);
  });
  el.querySelectorAll('.tcell').forEach(c => c.style.setProperty('--n', Math.max(2, c.children.length)));
  if (snap && !reduced()) state.players.forEach((p, i) => {
    const from = snap.tokens[i], tok = el.querySelector(`.tok[data-i="${i}"]`); if (!from || !tok) return;
    const to = tok.getBoundingClientRect(), dx = from.left - to.left, dy = from.top - to.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    const n = Math.max(1, Math.abs(p.wicked - (snap.wicked[i] ?? p.wicked))), frames = [];
    for (let k = 0; k <= n; k++) { const f = 1 - k / n; frames.push({ transform: `translate(${dx * f}px,${dy * f}px)`, offset: k / n }); if (k < n) frames.push({ transform: `translate(${dx * (f - .5 / n)}px,${dy * (f - .5 / n) - 8}px)`, offset: (k + .5) / n }); }
    tok.animate(frames, { duration: 240 * n, easing: 'linear' });
  });
  // One face per physical tile was fixed at the start (orange, green or a random mix); claimed ones leave the track.
  const avail = state.available ?? [];
  LEVELS.forEach(L => {
    const g = el.querySelector(`.tgroup[data-l="${L}"]`), tiles = avail.map(tileOf).filter(t => t && t.level === L);
    const key = tiles.map(t => t.id).join(',');
    if (g.dataset.key !== key) { g.innerHTML = tiles.map(t => mini(t)).join(''); g.dataset.key = key; paint(g); }
  });
}

// ---- Dice strip and the abilities a monster can trigger from its cards.
const inPlay = () => ['roll', 'resolve', 'buy', 'end'].includes(state.phase);
const myTurn = () => state.players[state.turn]?.id === state.me;
function abilities() {
  const p = state.players[meIdx()]; if (!p || p.hp <= 0 || !inPlay()) return [];
  const ts = state.ts ?? {}, roll = state.phase === 'roll' && !state.prompt, act = roll && myTurn(), rolled = state.rolls > 0, list = [];
  const add = (id, label, o) => list.push({ id, key: (o.tile ? 'tile:' : 'card:') + id, label, ...o });
  if (has(p, 'rapid-healing')) add('rapid-healing', 'HEAL 2E', { send: { type: 'rapidHeal' }, can: p.energy >= 2 && p.hp < p.maxHp });
  if (has(p, 'sleep-walker')) add('sleep-walker', '1VP 3E', { send: { type: 'sleepWalker' }, can: p.energy >= 3 });
  if (act) {
    const smoke = tokensOf(p, 'smoke-cloud');
    if (has(p, 'smoke-cloud')) add('smoke-cloud', `+ROLL ${smoke}`, { send: { type: 'extraRoll', card: 'smoke-cloud' }, can: smoke > 0 });
    if (has(p, 'telepath')) add('telepath', '+ROLL 1E', { send: { type: 'extraRoll', card: 'telepath' }, can: p.energy >= 1 });
    if (has(p, 'herd-culler')) add('herd-culler', 'DIE TO 1', { pick: 'herd-culler', can: rolled && !ts.herd });
    if (has(p, 'stretchy')) add('stretchy', 'CHANGE 2E', { pick: 'stretchy', can: rolled && p.energy >= 2 });
    if (has(p, 'plot-twist')) add('plot-twist', 'TWIST', { pick: 'plot-twist', can: rolled });
    if (p.cards.includes('mimic')) add('mimic', 'MIMIC 1E', { chooser: 'mimic', can: !rolled && p.energy >= 1 && copyOptions().length > 0 });
    if (p.tiles.includes('fluxling')) add('fluxling', 'FLUX', { tile: true, chooser: 'fluxling', can: !rolled && copyOptions().length > 0 });
  }
  if (roll && !myTurn() && has(p, 'psychic-probe')) add('psychic-probe', 'PROBE', { pick: 'probe', can: rolled && !(ts.probed ?? []).includes(p.id) });
  return list;
}
const copyOptions = () => state.players.filter(o => o.hp > 0).flatMap(o => [...new Set(o.cards)].filter(c => c !== 'mimic').map(card => ({ owner: o.id, card })));
// Drop a die-picking mode or a chooser once the state no longer allows it (the turn moved on, a prompt opened...).
function settleModes() {
  const ab = abilities();
  if (pick && !ab.some(a => a.pick === pick.card && a.can)) pick = null;
  if (chooser && !ab.some(a => a.chooser === chooser && a.can)) chooser = null;
}
// The probe window is timed on the server clock; the countdown here runs from when this client first saw it.
let probeWin = null;
function windowLeft() {
  const w = state.window; if (!w) { probeWin = null; clearInterval(windowLeft.iv); windowLeft.iv = null; return 0; }
  if (probeWin?.until !== w.until) {
    probeWin = { until: w.until, end: Date.now() + PROBE_WINDOW_MS };
    if (w.ids.includes(state.me)) { toast('PSYCHIC PROBE: REROLL ONE OF THEIR DICE NOW, OR PASS.'); sfx('turn'); }
    windowLeft.iv ??= setInterval(() => { if (mode === 'game') updateDice(); }, 250);
  }
  return Math.max(0, Math.ceil((probeWin.end - Date.now()) / 1000));
}
function dieHTML(i) { return `<button class="die" data-die="${i}"><canvas width="13" height="13"></canvas></button>`; }
function animateRoll(idx, short) {
  clearInterval(rollIv); rolling.clear();
  const els = $$('#dice .die');
  if (reduced() || !idx.length) return;
  idx.forEach(i => rolling.add(i));
  rollIv = setInterval(() => { idx.forEach(i => { if (rolling.has(i) && els[i]) { drawFace(els[i].firstChild, FACES[Math.floor(Math.random() * 6)]); els[i].style.transform = `translate(${Math.floor(Math.random() * 5) - 2}px,${Math.floor(Math.random() * 5) - 2}px)`; } }); sfx('tick'); }, 55);
  const iv = rollIv;
  idx.forEach((i, k) => setTimeout(() => {
    if (iv !== rollIv || !rolling.has(i) || !els[i]) return;
    rolling.delete(i); const el = els[i]; el.style.transform = ''; drawFace(el.firstChild, state.dice?.[i]);
    el.classList.remove('thunk'); void el.offsetWidth; el.classList.add('thunk'); sfx('thunk');
    if (!rolling.size) clearInterval(iv);
  }, (short ? 260 : 420) + k * 110));
}
function updateDice(old) {
  const ph = state.phase, cur = state.turn, mine = myTurn(), me = state.players[meIdx()];
  const dice = state.dice ?? [], locked = state.locked ?? [], rollsMax = state.rollsMax ?? 3, box = $('#dice');
  if (box.children.length !== dice.length) { rolling.clear(); clearInterval(rollIv); box.innerHTML = dice.map((_, i) => dieHTML(i)).join(''); box.style.setProperty('--n', dice.length); }
  $('#dicePanel').style.setProperty('--c', color(cur));
  $('#diceTitle').innerHTML = ph === 'over' ? 'DICE' : mine ? `<b>${ph === 'roll' ? 'YOUR ROLL' : 'YOUR DICE'}</b>` : `${tag(cur)} ${ph === 'roll' ? 'ROLLING' : 'DICE'}`;
  $('#pips').innerHTML = Array.from({ length: rollsMax }, (_, k) => `<span class="pip ${ph === 'roll' && k >= state.rolls ? 'on' : ''}"></span>`).join('');
  const sameTurn = old && old.phase === 'roll' && ph === 'roll' && old.turn === state.turn && old.round === state.round && old.dice?.length === dice.length;
  if (sameTurn && state.rolls > old.rolls) animateRoll(dice.map((_, i) => i).filter(i => state.rolls === 1 || !locked[i]));
  else if (sameTurn) animateRoll(dice.map((f, i) => f !== old.dice[i] ? i : -1).filter(i => i >= 0), true);
  const dweller = mine && me && has(me, 'background-dweller') && dice.some((f, i) => f === '3' && !locked[i]);
  const win = state.window, left = windowLeft(), act = mine && ph === 'roll' && !state.prompt && !win;
  const bonusFrom = dice.length - Math.min(dice.length, state.bonusDice ?? 0), tampered = state.ts?.tampered ?? {};
  $$('#dice .die').forEach((el, i) => {
    const f = dice[i] ?? null, held = ph === 'roll' && !!locked[i], by = idxOf(tampered[i]);
    el.classList.toggle('bonus', i >= bonusFrom); el.classList.toggle('tampered', by >= 0);
    el.style.setProperty('--tc', by >= 0 ? color(by) : 'transparent');
    el.title = by >= 0 ? `Rerolled by ${nameOf(by)}'s Psychic Probe` : i >= bonusFrom ? 'Extra die from a card' : '';
    el.classList.toggle('kept', held); el.classList.toggle('spent', !!f && ph !== 'roll'); el.classList.toggle('pick', !!pick);
    el.disabled = !(pick ? f : act && state.rolls > 0 && state.rolls < rollsMax);
    el.setAttribute('aria-label', `Die ${i + 1}: ${LABEL[f] || 'not rolled'}${held ? ', held' : ''}`);
    if (!rolling.has(i)) drawFace(el.firstChild, f);
  });
  let b = '';
  if (ph === 'roll' && !pick) {
    const more = state.rolls < rollsMax, can = act && (more ? !(state.rolls && locked.every(Boolean)) : dweller);
    b += `<button class="btn" data-act="roll" ${can ? '' : 'disabled'}>${!state.rolls ? 'ROLL' : more || !dweller ? 'REROLL' : 'REROLL 3S'}</button><button class="btn alt" data-act="resolve" ${act && state.rolls ? '' : 'disabled'}>${win ? `PROBE? ${left}` : 'RESOLVE'}</button>`;
    if (win?.ids.includes(state.me)) b += `<button class="btn sm alt" data-send='${esc(JSON.stringify({ type: 'pass' }))}'>PASS ${left}</button>`;
  }
  if (pick?.die !== undefined) b += `<div class="faces"><span class="lab">TURN DIE ${pick.die + 1} INTO</span>${FACES.map(f => `<button class="btn sm face" data-face="${f}" aria-label="${LABEL[f]}"><canvas width="13" height="13" data-face="${f}"></canvas></button>`).join('')}</div>`;
  const ab = abilities();
  if (ab.length) b += `<div class="abil">${ab.map(a => `<button class="ab${pick?.card === a.pick && a.pick ? ' on' : ''}${chooser === a.chooser && a.chooser ? ' on' : ''}" data-ab="${a.id}" data-zoom="${a.key}" ${a.can ? '' : 'aria-disabled="true"'} title="${esc(findPower(a.key)?.name ?? a.id)}"><canvas width="20" height="20" data-art="${a.key}"></canvas>${a.label}</button>`).join('')}${pick || chooser ? '<button class="btn sm alt" data-ui="cancel">CANCEL</button>' : ''}</div>`;
  const w = idxOf(state.waiting);
  if (!state.prompt && state.waiting !== state.me && w >= 0 && ph !== 'over') b += `<button class="btn alt sm" id="nudgeBtn" data-ui="nudge" title="Nudge ${esc(nameOf(w))}">NUDGE${nudgeN ? ' ×' + nudgeN : ''}</button>`;
  const hint = pick ? (pick.card === 'probe' ? `PICK ONE OF ${tag(cur)}'S DICE TO REROLL` : pick.die === undefined ? 'PICK A DIE TO CHANGE' : 'PICK THE NEW FACE')
    : win && ph === 'roll' ? (win.ids.includes(state.me) ? `PROBE A DIE OR PASS: ${left}` : `RIVALS MAY PSYCHIC PROBE: ${left}`)
    : state.prompt ? (state.prompt.player === state.me ? 'YOUR CALL' : `WAITING FOR ${tag(w)}`)
    : state.waiting === state.me ? HINT[ph] ?? '' : ph === 'over' ? HINT.over : `WAITING FOR ${tag(w)}`;
  b += `<div class="hint">${hint}${state.stomp ? `<br><span class="stomp">STOMP: ${tag(idxOf(state.stomp))}</span>` : ''}</div>`;
  if ($('#diceBtns').dataset.html !== b) { $('#diceBtns').innerHTML = b; $('#diceBtns').dataset.html = b; $$('#diceBtns canvas[data-face]').forEach(c => drawFace(c, c.dataset.face)); paint($('#diceBtns')); }
}

// ---- Shop: the market, the Made in a Lab deck top, and other monsters' keeps for Parasitic Tentacles.
function updateShop() {
  const mi = meIdx(), me = state.players[mi], ph = state.phase, myBuy = ph === 'buy' && !state.prompt && myTurn();
  const price = id => state.prices?.[id] ?? cardOf(id).cost, afford = id => myBuy && me.energy >= price(id);
  const tentacles = myBuy && has(me, 'parasitic-tentacles'), prey = tentacles ? state.players.flatMap((o, i) => o.id === me.id || o.hp <= 0 ? [] : o.cards.map(id => ({ i, o, id }))) : [];
  if (!tentacles) shopView = 'market';
  $('#shop').classList.toggle('shop-off', !myBuy);
  $('#shopWho').innerHTML = !myBuy && ph === 'buy' && !state.prompt ? `/ ${tag(state.turn)} BROWSING` : '';
  $('#shopEn').textContent = shown(mi, 'energy');
  $('#deckN').textContent = state.deckCount ?? 0;
  const steal = $('#stealBtn'); steal.hidden = !tentacles; steal.textContent = shopView === 'steal' ? 'MARKET' : `TENTACLES ${prey.length}`; steal.disabled = !prey.length && shopView !== 'steal';
  $('[data-act="sweep"]').disabled = !(myBuy && me.energy >= 2);
  const end = $('[data-act="end"]'); end.disabled = !myBuy; end.textContent = myBuy ? 'END TURN' : 'WAIT...';
  const box = $('#shopCards'), fx = shopFx; shopFx = null;
  const key = JSON.stringify([shopView, state.market, state.labTop, myBuy, me.energy, state.prices, prey.map(x => x.i + x.id)]);
  if (box.dataset.key === key) return;
  box.classList.toggle('steal', shopView === 'steal');
  if (shopView === 'steal') {
    box.innerHTML = prey.map(({ i, o, id }) => optHTML(cardOf(id), { send: afford(id) ? { type: 'buy', id, from: o.id } : null, sub: `${esc(o.name)} · ${price(id)}E`, color: color(i) })).join('') || '<p class="note">NOBODY HAS A KEEP CARD.</p>';
    box.dataset.key = key; box.dataset.market = ''; paint(box); return;
  }
  const before = new Set((box.dataset.market || '').split(',').filter(Boolean)), items = state.market.map(id => ({ id })), lab = state.labTop && cardOf(state.labTop);
  if (lab) items.push({ id: state.labTop, from: 'deck' });
  box.style.setProperty('--n', items.length);
  box.innerHTML = items.map(({ id, from }) => {
    const c = cardOf(id), cost = price(id), fresh = box.dataset.market !== undefined && !before.has(id) && !from;
    const html = card(c, { cost, buy: { can: afford(id) }, fresh: fresh && !reduced() ? (fx?.swept ? ' flipin late' : ' flipin') : '' }).replace('class="pc', `class="pc${me.energy < cost ? ' poor' : ''}`);
    return from ? `<div class="labtop" data-from="deck"><span class="rib">LAB: DECK TOP</span>${html}</div>` : html;
  }).join('');
  box.dataset.key = key; box.dataset.market = state.market.join(',');
  paint(box);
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

// ---- Prompts. Each kind renders an interactive box for the prompted monster and a read-only one for everyone else.
// Buttons carry their whole answer as data-send JSON; steppers edit the local draft and re-render.
const sendAttr = a => a ? ` data-send='${esc(JSON.stringify(a))}'` : '';
const btn = (label, a, cls = '') => `<button class="btn ${cls}"${sendAttr(a)}>${label}</button>`;
function optHTML(c, { send, sub = '', text = false, on = false, toggle, color: col } = {}) {
  const k = keyOf(c), ro = !send && !toggle;
  return `<button class="opt ${c.level ? 'tile' : c.kind === 'keep' ? 'keep' : 'discard'}${sideCls(c)}${on ? ' on' : ''}${ro ? ' ro' : ''}"${sendAttr(send)}${toggle ? ` data-draft="${toggle}"` : ''} data-zoom="${esc(k)}" ${ro ? 'aria-disabled="true"' : ''}${col ? ` style="--c:${col}"` : ''}>
    <canvas width="20" height="20" data-art="${esc(k)}"></canvas><span class="o-name">${esc(c.name.toUpperCase())}</span>${sub ? `<span class="o-sub">${sub}</span>` : ''}${text ? `<span class="o-text">${rich(c.text)}</span>` : ''}</button>`;
}
const opts = list => `<div class="opts">${list.join('')}</div>`;
const step3 = (field, v, label) => `<div class="stepper"><span class="lab">${label}</span><button class="mini" data-draft="${field}:-1" aria-label="Less">-</button><b>${v}</b><button class="mini" data-draft="${field}:1" aria-label="More">+</button></div>`;
const where = id => state.players[idxOf(id)]?.location === 'bay' ? 'TOKYO BAY' : 'TOKYO';
function copyList(kind, list, interactive) {
  return opts(list.map(({ owner, card: id }) => optHTML(cardOf(id), { send: interactive ? { type: kind, owner, card: id } : null, sub: esc(nameOf(idxOf(owner))), color: color(idxOf(owner)) })));
}
const PROMPTS = {
  tile: {
    wait: pr => `${who(pr.player)} CLAIMS A LEVEL ${pr.level} TILE`,
    ask: pr => `<p>YOU ARE WICKED! CLAIM A LEVEL ${pr.level} TILE</p>${opts(pr.options.map(id => optHTML(tileOf(id), { send: { type: 'tile', id }, text: true })))}<div class="row">${btn('DECLINE', { type: 'skipTile' }, 'sm alt')}</div>`,
    view: pr => opts(pr.options.map(id => optHTML(tileOf(id), { text: true })))
  },
  yield: {
    wait: pr => pr.jets ? `${who(pr.player)} CAN JET OUT OF ${where(pr.player)} BEFORE ${pr.damage} DAMAGE` : `${who(pr.player)} IS HIT! STAY IN ${where(pr.player)} OR YIELD`,
    ask: pr => `<p>${pr.jets ? `JETS! YIELD ${where(pr.player)} AND DODGE ${pr.damage} DAMAGE,<br>OR STAY AND TAKE IT` : `YOU TOOK A HIT! ${state.players[idxOf(pr.player)].hp} HP LEFT.<br>YIELD ${where(pr.player)} OR STAY?`}</p><div class="row">${btn('YIELD', { type: 'yield', leave: true })}${btn('STAY', { type: 'yield', leave: false }, 'alt')}</div>`
  },
  react: {
    wait: pr => `${who(pr.player)} MAY DODGE ${pr.damage} DAMAGE`,
    ask: pr => `<p>${pr.from ? who(pr.from) + ' HITS YOU FOR' : 'YOU TAKE'} ${pr.damage} DAMAGE</p><div class="row">${pr.options.map(o => o === 'wings'
      ? `<button class="btn alt react"${sendAttr({ type: 'react', use: 'wings' })} data-zoom="card:wings"><canvas width="20" height="20" data-art="card:wings"></canvas>WINGS 2E: NO DAMAGE</button>`
      : `<button class="btn alt react"${sendAttr({ type: 'react', use: 'super-jump' })} data-zoom="card:super-jump"><canvas width="20" height="20" data-art="card:super-jump"></canvas>JUMP 1E: -1</button>`).join('')}${btn('TAKE IT', { type: 'react', use: null })}</div>`
  },
  hearts: {
    wait: pr => `${who(pr.player)} SPENDS ${pr.hearts} <b class="tk heart">heart</b>`,
    ask: pr => {
      const d = draftOf(pr), gifts = Object.values(d.heal).reduce((a, b) => a + b, 0), left = pr.hearts - d.poison - d.shrink - gifts;
      const answer = { type: 'hearts', ...(d.poison ? { poison: d.poison } : {}), ...(d.shrink ? { shrink: d.shrink } : {}), ...(gifts ? { heal: Object.fromEntries(Object.entries(d.heal).filter(([, n]) => n)) } : {}) };
      return `<p>SPEND ${pr.hearts} <b class="tk heart">heart</b></p><div class="steps">${pr.poison ? step3('poison', d.poison, `DROP POISON (${pr.poison})`) : ''}${pr.shrink ? step3('shrink', d.shrink, `DROP SHRINK (${pr.shrink})`) : ''}${pr.healTargets.map(id => step3('heal.' + id, d.heal[id] ?? 0, `RAY ${tag(idxOf(id))} (2E EACH)`)).join('')}</div>
      <p class="sub">${left ? (pr.selfHeal ? `${left} LEFT HEALS YOU` : `${left} LEFT: NO HEALING IN TOKYO`) : 'ALL HEARTS SPENT'}</p><div class="row">${btn('CONFIRM', answer)}</div>`;
    }
  },
  mimic: {
    wait: pr => `${who(pr.player)} PICKS A CARD TO MIMIC`,
    ask: pr => `<p>MIMIC: COPY A KEEP CARD IN PLAY</p>${copyList('mimic', pr.options, true)}`,
    view: pr => copyList('mimic', pr.options, false)
  },
  fluxling: {
    wait: pr => `${who(pr.player)} PICKS A CARD FOR FLUXLING`,
    ask: pr => `<p>FLUXLING: COPY A KEEP CARD IN PLAY</p>${copyList('fluxling', pr.options, true)}`,
    view: pr => copyList('fluxling', pr.options, false)
  },
  batteries: {
    wait: pr => `${who(pr.player)} CHARGES MONSTER BATTERIES`,
    ask: pr => { const d = draftOf(pr); return `<p>MONSTER BATTERIES: MOVE ENERGY ONTO IT.<br>THE BANK MATCHES IT. 0 DISCARDS THE CARD.</p>${step3('amount', d.amount, `PUT (MAX ${pr.max})`)}<p class="sub">STORES ${d.amount * 2} <b class="tk energy">energy</b>, 2 BACK EACH TURN</p><div class="row">${btn(d.amount ? `CHARGE ${d.amount}E` : 'DISCARD IT', { type: 'batteries', amount: d.amount })}</div>`; }
  },
  metamorph: {
    wait: pr => `${who(pr.player)} MAY SELL KEEP CARDS (METAMORPH)`,
    ask: pr => {
      const d = draftOf(pr), ids = d.sel.map(k => pr.options[k]), back = ids.reduce((n, id) => n + cardOf(id).cost, 0);
      return `<p>METAMORPH: SELL KEEP CARDS FOR THEIR COST</p>${opts(pr.options.map((id, k) => optHTML(cardOf(id), { toggle: 'sel:' + k, on: d.sel.includes(k), sub: `+${cardOf(id).cost}E` })))}<div class="row">${btn(ids.length ? `SELL ${ids.length} FOR ${back}E` : 'KEEP ALL', { type: 'metamorph', ids })}</div>`;
    },
    view: pr => opts(pr.options.map(id => optHTML(cardOf(id))))
  },
  opportunist: {
    wait: pr => `${who(pr.player)} MAY SNAP UP A NEW CARD (OPPORTUNIST)`,
    ask: pr => `<p>OPPORTUNIST! BUY THE NEW CARD NOW?</p>${opts([optHTML(cardOf(pr.card), { text: true, sub: `${pr.price}E` })])}<div class="row">${btn(`BUY ${pr.price}E`, { type: 'opportunist', buy: true })}${btn('PASS', { type: 'opportunist', buy: false }, 'alt')}</div>`,
    view: pr => opts([optHTML(cardOf(pr.card), { sub: `${pr.price}E` })])
  },
  unstableDna: {
    wait: pr => `${who(pr.player)} MAY SWAP UNSTABLE DNA WITH ${who(pr.from)}`,
    ask: pr => `<p>UNSTABLE DNA: TAKE A CARD FROM ${who(pr.from)}<br>AND GIVE THEM UNSTABLE DNA</p>${opts(pr.options.map(id => optHTML(cardOf(id), { send: { type: 'unstableDna', card: id } })))}<div class="row">${btn('KEEP MY DNA', { type: 'unstableDna', card: null }, 'sm alt')}</div>`,
    view: pr => opts(pr.options.map(id => optHTML(cardOf(id))))
  },
  freezeTime: {
    wait: pr => `${who(pr.player)} MAY FREEZE TIME`,
    ask: pr => `<p>FREEZE TIME! TAKE ANOTHER TURN<br>WITH ${pr.dice} DICE?</p><div class="row">${btn('FREEZE TIME', { type: 'freezeTime', take: true })}${btn('NO', { type: 'freezeTime', take: false }, 'alt')}</div>`
  }
};
function draftOf(pr) {
  const key = JSON.stringify(pr);
  if (draft?.key !== key) draft = { key, poison: 0, shrink: 0, heal: {}, amount: pr.max ?? 0, sel: [] };
  return draft;
}
function editDraft(spec) {
  const pr = state.prompt; if (!pr || pr.player !== state.me) return;
  const d = draftOf(pr), [field, raw] = spec.split(':'), n = +raw;
  if (field === 'sel') { d.sel = d.sel.includes(n) ? d.sel.filter(k => k !== n) : [...d.sel, n]; return updatePrompt(); }
  if (field === 'amount') { d.amount = Math.max(0, Math.min(pr.max, d.amount + n)); return updatePrompt(); }
  const used = () => d.poison + d.shrink + Object.values(d.heal).reduce((a, b) => a + b, 0);
  if (n > 0 && used() >= pr.hearts) return;
  if (field === 'poison') d.poison = Math.max(0, Math.min(pr.poison, d.poison + n));
  else if (field === 'shrink') d.shrink = Math.max(0, Math.min(pr.shrink, d.shrink + n));
  else if (field.startsWith('heal.')) {
    const id = field.slice(5), q = state.players[idxOf(id)];
    d.heal[id] = Math.max(0, Math.min(q.maxHp - q.hp, (d.heal[id] ?? 0) + n));
  }
  updatePrompt();
}
function updatePrompt(old) {
  const el = $('#prompt'), pr = state.prompt;
  let html = '', cls = '';
  if (pr && PROMPTS[pr.kind]) {
    const P = PROMPTS[pr.kind];
    if (pr.player === state.me) { html = P.ask(pr); cls = 'mine'; }
    else html = `<p class="wait"><span class="lab">WAITING</span><br>${P.wait(pr)}</p>${P.view ? P.view(pr) : ''}<button class="btn alt sm" id="nudgeBtn" data-ui="nudge" title="Nudge ${esc(nameOf(idxOf(pr.player)))}">NUDGE${nudgeN ? ' ×' + nudgeN : ''}</button>`;
    if (pr.player === state.me && JSON.stringify(old?.prompt) !== JSON.stringify(pr)) sfx('keep');
  } else if (chooser) {
    html = `<p>${chooser === 'mimic' ? 'MIMIC: PAY 1E TO COPY A NEW CARD' : 'FLUXLING: COPY A NEW CARD'}</p>${copyList(chooser, copyOptions(), true)}<div class="row"><button class="btn sm alt" data-ui="cancel">CANCEL</button></div>`;
    cls = 'mine';
  }
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; paint(el); }
  el.classList.toggle('show', !!html); el.classList.toggle('mine', cls === 'mine');
  el.style.setProperty('--c', pr ? color(idxOf(pr.player)) : 'var(--vp)');
}
function updateOver(old, lag) {
  const el = $('#over');
  if (state.phase !== 'over') { el.classList.remove('show'); el.innerHTML = ''; return; }
  const won = state.winners.includes(state.me), w = state.winners.map(id => idxOf(id));
  const ranked = state.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.stars - a.p.stars || b.p.hp - a.p.hp);
  el.innerHTML = `<h2>${won ? 'YOU WIN!' : 'GAME OVER'}</h2><p>${w.length ? w.map(tag).join(' &amp; ') + (w.length > 1 ? ' RULE' : ' RULES') + ' THE CITY' : 'THE CITY OUTLASTED EVERYONE'}</p>
  <ol class="scores">${ranked.map(({ p, i }) => `<li>${tag(i)}<span>${pad(p.stars)} VP</span><span>${p.hp > 0 ? p.hp + ' HP' : 'K.O.'}</span></li>`).join('')}</ol>
  ${state.host === state.me ? '<button class="btn alt" data-act="restart">PLAY AGAIN</button><p class="blinker">PRESS ENTER</p>' : '<p class="blinker">WAITING FOR THE HOST</p>'}<button class="mini" data-ui="leave">EXIT ROOM</button>`;
  clearTimeout(el.t);
  if (old && old.phase !== 'over' && !reduced()) el.t = setTimeout(() => el.classList.add('show'), 900 + lag); else el.classList.add('show');
}

// Effects. Everything below is derived from the old and new state, so every client plays the same show.
function snapshot() {
  const grab = sel => Object.fromEntries($$(sel).map(e => [e.dataset.card || e.dataset.zoom, { rect: e.getBoundingClientRect(), html: e.outerHTML }]));
  return {
    shop: grab('#shopCards .pc'), tiles: grab('#track .mc'),
    minis: Object.fromEntries($$('.pp').map(el => [el.dataset.i, [...el.querySelectorAll('.minis .mc:not(.copy)')].map(e => ({ key: e.dataset.zoom, rect: e.getBoundingClientRect(), html: e.outerHTML }))])),
    tokens: Object.fromEntries($$('#track .tok').map(t => [t.dataset.i, t.getBoundingClientRect()])),
    wicked: state.players.map(p => p.wicked)
  };
}
const later = (ms, fn) => ms > 0 ? setTimeout(fn, ms) : fn();
const center = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
function fxLayer() { let l = $('#fx'); if (!l) { l = document.createElement('div'); l.id = 'fx'; l.setAttribute('aria-hidden', 'true'); document.body.appendChild(l); } return l; }
function flashPanel(i, cls) { const el = $(`.pp[data-i="${i}"]`); if (!el || reduced()) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
function token(kind) {
  const e = document.createElement('div'), cv = document.createElement('canvas');
  e.className = 'flytok ' + kind; cv.width = cv.height = 20;
  const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(glyph(kind === 'cube' ? 'energy' : 'stars'), 0, 0);
  e.appendChild(cv); return e;
}
// Tokens arc from a source point to a HUD element (or a point), landing one by one.
function fly(from, to, kind, n, delay, onLand = () => {}) {
  if (reduced() || !from.length) { for (let k = 0; k < n; k++) onLand(k); return; }
  for (let k = 0; k < n; k++) setTimeout(() => {
    const target = typeof to === 'string' ? $(to) : null; if (typeof to === 'string' && !target) return onLand(k);
    const t = target ? center(target.getBoundingClientRect()) : to, f = from[k % from.length];
    const fx = f.x + (Math.random() - .5) * 16, fy = f.y + (Math.random() - .5) * 16;
    const mx = (fx + t.x) / 2 + (Math.random() - .5) * 80, my = Math.min(fy, t.y) - 50 - Math.random() * 50;
    const e = token(kind); fxLayer().appendChild(e);
    const at = (x, y, s) => `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s})`;
    e.animate([{ transform: at(fx, fy, .4) }, { transform: at(fx, fy - 14, 1.3), offset: .12 }, { transform: at(mx, my, 1.1), offset: .5 }, { transform: at(t.x, t.y, .7) }], { duration: 700, easing: 'cubic-bezier(.4,0,.6,1)' })
      .onfinish = () => { e.remove(); onLand(k); };
  }, delay + k * 90);
}
function ghost(item) {
  const e = document.createElement('div'); e.className = 'flycard'; e.innerHTML = item.html;
  Object.assign(e.style, { left: item.rect.left + 'px', top: item.rect.top + 'px', width: item.rect.width + 'px', height: item.rect.height + 'px' });
  fxLayer().appendChild(e); paint(e); return e;
}
// A card snapshot flies from where it sat to a HUD panel. Returns its flight time.
function flyCard(item, toEl, delay = 0) {
  if (!item || !toEl || reduced()) return 0;
  const e = ghost(item), r = item.rect, t = toEl.getBoundingClientRect(), s = Math.max(.12, Math.min(1, 40 / r.width));
  const dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height / 2);
  e.animate([{ transform: 'none' }, { transform: `translate(${dx * .4}px,${dy * .4 - 60}px) scale(${(1 + s) / 1.6}) rotate(-8deg)`, offset: .45 }, { transform: `translate(${dx}px,${dy}px) scale(${s}) rotate(4deg)`, opacity: .6 }], { duration: 620, delay, easing: 'cubic-bezier(.5,0,.5,1)', fill: 'backwards' })
    .onfinish = () => e.remove();
  return 620 + delay;
}
// A card leaving play tumbles off its HUD slot and fades.
function discardCard(item, delay) {
  if (!item || reduced()) return;
  const e = ghost(item);
  e.animate([{ transform: 'none', filter: 'brightness(2)' }, { transform: 'translate(6px,-10px) rotate(12deg)', offset: .3 }, { transform: 'translate(14px,46px) rotate(40deg) scale(.5)', opacity: 0 }], { duration: 700, delay, easing: 'steps(8)', fill: 'backwards' }).onfinish = () => e.remove();
  sfx('flip', delay);
}
function flipOut(items) {
  if (reduced()) return;
  Object.values(items).forEach((item, k) => {
    const e = ghost(item);
    e.animate([{ transform: 'perspective(500px) rotateY(0)' }, { transform: 'perspective(500px) rotateY(90deg)', opacity: .3 }], { duration: 260, delay: k * 70, easing: 'ease-in', fill: 'forwards' }).onfinish = () => e.remove();
    sfx('flip', k * 70);
  });
}
function diceAt(faces) { return $$('#dice .die').filter((_, k) => faces.includes(state.dice?.[k])).map(e => center(e.getBoundingClientRect())); }
function nearestFirst(a, hits) {
  const left = [...hits], out = []; let at = stage.client(a);
  while (left.length) {
    left.sort((p, q) => Math.abs((stage.client(p.i)?.x ?? 0) - (at?.x ?? 0)) - Math.abs((stage.client(q.i)?.x ?? 0) - (at?.x ?? 0)));
    const h = left.shift(); out.push(h); at = stage.client(h.i);
  }
  return out;
}
const bag = ids => ids.reduce((m, id) => (m[id] = (m[id] || 0) + 1, m), {});
const minus = (a, b) => Object.entries(a).flatMap(([id, n]) => Array(Math.max(0, n - (b[id] || 0))).fill(id));
function effects(old, s, snap) {
  const T = old.turn, same = i => old.players[i]?.id === s.players[i].id;
  const fresh = s.events.filter(e => e.id > (old.events.at(-1)?.id ?? 0)).map(e => e.text);
  const panel = (i, sel = '') => $(`.pp[data-i="${i}"] ${sel}`.trim());
  // Purchases are read from the log: discard cards never reach a hand, so the state alone cannot show them.
  const buys = fresh.flatMap(t => s.players.flatMap((p, i) => {
    if (!t.startsWith(p.name + ' buys ')) return [];
    const rest = t.slice(p.name.length + 6).replace(/\.$/, ''), c = s.catalog.cards.filter(c => rest === c.name || rest.startsWith(c.name + ' from ')).sort((a, b) => b.name.length - a.name.length)[0];
    return c ? [{ i, c, from: rest !== c.name }] : [];
  }));
  const swept = fresh.some(t => t.endsWith(' sweeps the market.'));
  shopFx = { swept };
  let lag = 0;
  for (const b of buys) if (!b.from) { sfx('buy'); lag = Math.max(lag, flyCard(snap.shop['card:' + b.c.id], b.c.kind === 'keep' ? panel(b.i, '.minis') : panel(b.i))); }
  const claimed = same(T) ? s.players[T].tiles.filter(id => !old.players[T].tiles.includes(id)) : [];
  for (const id of claimed) { sfx('buy'); lag = Math.max(lag, flyCard(snap.tiles['tile:' + id], panel(T, '.minis'))); }
  if (swept) { sfx('sweep'); flipOut(snap.shop); }
  // Keep cards that changed hands fly between panels (Parasitic Tentacles, Unstable DNA); the rest that left were discarded.
  const moves = s.players.map((p, i) => same(i) ? { add: minus(bag(p.cards), bag(old.players[i].cards)), rem: minus(bag(old.players[i].cards), bag(p.cards)) } : { add: [], rem: [] });
  const take = (i, id) => { const item = snap.minis[i]?.find(x => x.key === 'card:' + id && !x.used); if (item) item.used = true; return item; };
  moves.forEach((m, b) => m.add.forEach(id => {
    const a = moves.findIndex((o, k) => k !== b && o.rem.includes(id)); if (a < 0) return;
    moves[a].rem.splice(moves[a].rem.indexOf(id), 1);
    lag = Math.max(lag, flyCard(take(a, id), panel(b, '.minis'), 80)); sfx('buy', 80);
  }));
  moves.forEach((m, a) => { if (s.players[a].hp > 0) m.rem.forEach((id, k) => { discardCard(take(a, id), k * 90); later(lag, () => stage.float(a, 'DISCARD', '#9a8cc4')); }); });

  // Dice resolve automatically now: a turn that left its roll phase scored its dice in this update.
  const resolved = ['roll', 'resolve'].includes(old.phase) && same(T) && old.turn === s.turn;
  const fromDice = old.phase === 'roll' && resolved ? old.dice ?? [] : [];
  const hits = s.players.map((p, i) => ({ i, dmg: same(i) ? old.players[i].hp - p.hp : 0, ko: p.hp <= 0 })).filter(h => h.dmg > 0);
  if (hits.length) {
    hits.forEach(h => hold(h.i, 'hp', old.players[h.i].hp));
    let first = true;
    const strike = h => {
      release(h.i, 'hp'); stage.float(h.i, `-${h.dmg}`, '#ff3b5c'); stage.burst(h.i, 'spark', 14); stage.freeze(90); stage.shake(); flashPanel(h.i, 'struck'); sfx('hit');
      if (h.ko) { stage.ko(h.i); stage.burst(h.i, 'boom', 28); stage.pop('K.O.!', 'ko'); sfx('ko', 380); }
      else { stage.hurt(h.i); if (first) stage.pop('HIT!'); }
      first = false;
    };
    const victims = hits.filter(h => h.i !== T), self = hits.filter(h => h.i === T);
    if (resolved && victims.length) {
      const t = stage.assault(T, nearestFirst(T, victims), strike);
      later(t, () => self.forEach(strike)); lag = Math.max(lag, t + (self.length ? 200 : 0));
    } else {
      later(lag, () => { if (victims.length) { stage.attack(T); stage.ring(T, '#ff4fd8'); stage.shake(); sfx('blast'); } setTimeout(() => hits.forEach(strike), reduced() || !victims.length ? 0 : 200); });
      lag += victims.length ? 520 : 200;
    }
  }

  const shopItem = buys.map(b => b.i === T && snap.shop['card:' + b.c.id]).find(Boolean), fromCard = shopItem ? [center(shopItem.rect)] : null;
  const triples = ['1', '2', '3'].filter(f => fromDice.filter(x => x === f).length >= 3);
  const losers = s.players.map((p, i) => ({ i, n: same(i) ? old.players[i].stars - p.stars : 0 })).filter(x => x.n > 0);
  const vpAt = i => { const e = panel(i, '.vpn'); return e ? center(e.getBoundingClientRect()) : null; };
  const spenders = new Set([...buys.map(b => b.i), ...(swept ? [T] : [])]);
  s.players.forEach((p, i) => {
    if (!same(i)) return;
    const o = old.players[i], here = () => { const c = stage.client(i); return c ? [c] : []; };
    if (p.hp > o.hp) later(lag, () => { stage.burst(i, 'plus', 16); stage.float(i, `+${p.hp - o.hp} HP`, '#4cff7a'); flashPanel(i, 'healed'); sfx('heal'); });
    if (p.stars > o.stars) {
      const n = p.stars - o.stars, k = Math.min(n, 8), stolen = losers.filter(x => x.i !== i).map(x => vpAt(x.i)).filter(Boolean);
      const src = stolen.length ? stolen : i === T && triples.length ? diceAt(triples) : i === T && fromCard ? fromCard : null;
      hold(i, 'stars', o.stars);
      later(lag, () => { stage.burst(i, 'star', 10); stage.float(i, `+${n} VP`, '#ffd23f'); });
      fly(src || here(), `.pp[data-i="${i}"] .vpn`, 'star', k, lag + 120, j => { step(i, 'stars', j === k - 1); sfx('star'); });
    }
    if (p.stars < o.stars) {
      const n = o.stars - p.stars, from = vpAt(i);
      later(lag, () => { stage.float(i, `-${n} VP`, '#ff8a1c'); flashPanel(i, 'drained'); });
      if (from && !s.players.some((q, k) => k !== i && same(k) && q.stars > old.players[k].stars)) { const c = stage.client(i); if (c) fly([from], { x: c.x, y: c.y - 40 }, 'star', Math.min(n, 5), lag); }
    }
    if (p.energy > o.energy) {
      const n = p.energy - o.energy, k = Math.min(n, 10);
      const src = i === T && fromDice.includes('energy') ? diceAt(['energy']) : i === T && fromCard ? fromCard : null;
      hold(i, 'energy', o.energy);
      later(lag, () => stage.float(i, `+${n} EN`, '#39ff14'));
      fly(src || here(), `.pp[data-i="${i}"] .enbox`, 'cube', k, lag, j => { step(i, 'energy', j === k - 1); flashPanel(i, 'charged'); sfx('cube'); if (i === meIdx()) $('#shopEn').textContent = shown(i, 'energy'); });
    }
    if (p.energy < o.energy && !spenders.has(i) && p.hp > 0) later(lag, () => stage.float(i, `-${o.energy - p.energy} EN`, '#1a8fa0'));
    for (const [k, label, col] of [['poison', 'PSN', '#9dff4a'], ['shrink', 'SHR', '#c77dff']]) {
      const d = (p[k] ?? 0) - (o[k] ?? 0); if (!d || p.hp <= 0) continue;
      later(lag + 120, () => { stage.float(i, `${d > 0 ? '+' : ''}${d} ${label}`, col); if (d > 0) { stage.burst(i, 'wick', 8); flashPanel(i, 'toxic'); sfx(k === 'poison' ? 'wicked' : 'leave'); } else sfx('heal'); });
    }
    if (p.wicked > o.wicked) {
      const climb = 240 * (Math.min(10, p.wicked) - Math.min(10, o.wicked));
      later(lag, () => { stage.float(i, `+${p.wicked - o.wicked} WK`, '#ff4fd8'); stage.burst(i, 'wick', 10); });
      LEVELS.filter(L => o.wicked < L && p.wicked >= L).forEach(L => setTimeout(() => {
        $$(`#track [data-l="${L}"]`).forEach(e => { e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); });
        stage.pop(`WICKED ${L}!`, 'small wk'); sfx('wicked');
      }, Math.max(0, climb)));
    }
    if (p.location && !o.location) later(lag, () => { stage.pop(p.location === 'bay' ? 'BAY!' : 'TOKYO!', 'small'); sfx('enter'); });
    if (!p.location && o.location && p.hp > 0) later(lag, () => { stage.pop('YIELD!', 'small'); sfx('leave'); });
    if (p.bond && !o.bond) later(lag + 400, () => stage.pop('SIDEKICK!', 'small wk'));
  });
  if (fresh.some(t => t.includes(' has a child'))) later(lag + 400, () => { stage.pop('IT HAS A CHILD!', 'small'); sfx('enter'); });
  if (fresh.some(t => t.includes('Wings negate') || t.includes('spreads Wings'))) later(lag, () => stage.pop('WINGS!', 'small'));
  if (fresh.some(t => t.includes(' Super Jumps '))) later(lag, () => stage.pop('SUPER JUMP!', 'small'));
  if (s.stomp && s.stomp !== old.stomp) later(lag, () => { stage.pop('THUNDER STOMP!', 'small wk'); stage.shake(); sfx('blast'); });
  if ((s.extra?.length ?? 0) > (old.extra?.length ?? 0)) later(lag, () => { stage.pop('EXTRA TURN!', 'small'); sfx('turn'); });
  if (s.phase === 'roll' && s.rolls === 0 && (s.turn !== old.turn || s.round !== old.round || old.phase !== 'roll')) {
    const again = s.turn !== s.seat, me = s.players[s.turn].id === s.me;
    later(lag, () => { stage.pop(again ? (me ? 'YOUR TURN AGAIN' : s.players[s.turn].name.toUpperCase() + ' AGAIN') : me ? 'YOUR TURN' : s.players[s.turn].name.toUpperCase(), 'small'); sfx('turn'); });
  }
  if (s.phase === 'over' && old.phase !== 'over') sfx('win', lag);
  return lag;
}

// Card zoom: one fixed layer on body, so no panel's overflow can clip it. It never takes pointer events.
let zoomAnchor = null, lastPointer = 'mouse';
function showZoom(anchor) {
  const c = findPower(anchor.dataset.zoom); if (!c) return;
  let z = $('#zoom');
  if (!z) { z = document.createElement('div'); z.id = 'zoom'; z.setAttribute('role', 'tooltip'); document.body.appendChild(z); }
  zoomAnchor = anchor;
  z.innerHTML = card(c, { size: 'xl', cost: state?.prices?.[c.id] ?? c.cost }); paint(z);
  z.classList.remove('show'); z.style.left = '0px'; z.style.top = '0px';
  const r = anchor.getBoundingClientRect(), W = innerWidth, H = innerHeight, m = 8, zw = z.offsetWidth, zh = z.offsetHeight;
  let top = r.bottom + m, origin = 'top';
  if (top + zh > H - m) { top = r.top - m - zh; origin = 'bottom'; }
  let left = r.left + r.width / 2 - zw / 2;
  if (top < m) {
    top = Math.min(H - zh - m, Math.max(m, r.top + r.height / 2 - zh / 2));
    left = r.left - m - zw >= m ? r.left - m - zw : r.right + m; origin = r.left - m - zw >= m ? 'right' : 'left';
  }
  left = Math.min(W - zw - m, Math.max(m, left));
  Object.assign(z.style, { left: left + 'px', top: top + 'px', transformOrigin: `${Math.min(100, Math.max(0, (r.left + r.width / 2 - left) / zw * 100))}% ${origin === 'bottom' ? '100%' : origin === 'top' ? '0%' : '50%'}` });
  requestAnimationFrame(() => z.classList.add('show'));
}
function hideZoom() { zoomAnchor = null; $('#zoom')?.classList.remove('show'); }
document.addEventListener('pointerdown', e => { lastPointer = e.pointerType; if (zoomAnchor && !e.target.closest('[data-zoom]')) hideZoom(); }, true);
document.addEventListener('pointerover', e => { const a = e.target.closest?.('[data-zoom]'); if (a && e.pointerType === 'mouse' && a !== zoomAnchor) showZoom(a); });
document.addEventListener('pointerout', e => { const a = e.target.closest?.('[data-zoom]'); if (a && a === zoomAnchor && e.pointerType === 'mouse' && !a.contains(e.relatedTarget)) hideZoom(); });
document.addEventListener('focusin', e => { const a = e.target.closest?.('[data-zoom]'); if (a && lastPointer === 'mouse') showZoom(a); });
document.addEventListener('focusout', e => { if (e.target === zoomAnchor && lastPointer === 'mouse') hideZoom(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { hideZoom(); if (pick || chooser) ui.cancel(); } });
addEventListener('resize', hideZoom);
addEventListener('scroll', hideZoom);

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
const refresh = () => { if (mode === 'game') { updateDice(); updatePrompt(); } };
const ui = {
  async invite() { try { const u = new URL(location.href); u.searchParams.set('room', state.code); await navigator.clipboard.writeText(u.toString()); toast('ROOM INVITE COPIED.'); } catch { toast(`ROOM ${state.code}: SHARE THIS PAGE URL.`); } },
  rules() { $('#help').showModal(); },
  sfx() { sound.set(!sound.on); $$('[data-ui="sfx"]').forEach(b => { b.textContent = 'SFX ' + (sound.on ? 'ON' : 'OFF'); b.classList.toggle('on', sound.on); }); },
  music() { music.set(!music.on); $$('[data-ui="music"]').forEach(b => { b.textContent = 'BGM ' + (music.on ? 'ON' : 'OFF'); b.classList.toggle('on', music.on); }); },
  steal() { shopView = shopView === 'steal' ? 'market' : 'steal'; updateShop(); },
  cancel() { pick = chooser = null; refresh(); },
  leave, nudge
};
function useAbility(id) {
  const a = abilities().find(x => x.id === id); if (!a) return;
  if (!a.can) return toast(`${(findPower(a.key)?.name ?? id).toUpperCase()} CANNOT BE USED RIGHT NOW.`);
  if (a.send) return send(a.send);
  if (a.pick) { pick = pick?.card === a.pick ? null : { card: a.pick }; chooser = null; }
  if (a.chooser) { chooser = chooser === a.chooser ? null : a.chooser; pick = null; }
  refresh();
}
function clickDie(i) {
  if (pick?.card === 'probe') { send({ type: 'probe', index: i }); pick = null; return refresh(); }
  if (pick?.card === 'herd-culler') { send({ type: 'change', index: i, face: '1', card: 'herd-culler' }); pick = null; return refresh(); }
  if (pick) { pick = { ...pick, die: i }; return refresh(); }
  sfx('keep'); send({ type: 'lock', index: i });
}
app.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.send) { const a = JSON.parse(d.send); send(a); if (a.type === 'mimic' || a.type === 'fluxling') chooser = null; if (a.type === 'buy' && a.from && a.from !== 'deck') shopView = 'market'; }
  else if (d.draft) editDraft(d.draft);
  else if (d.ab) useAbility(d.ab);
  else if (d.face && pick?.die !== undefined) { send({ type: 'change', index: pick.die, face: d.face, card: pick.card }); pick = null; refresh(); }
  else if (d.buy) { const from = t.closest('[data-from]')?.dataset.from; send({ type: 'buy', id: d.buy, ...(from ? { from } : {}) }); }
  else if (d.act) send({ type: d.act });
  else if (d.die !== undefined) clickDie(+d.die);
  else if (d.ui) ui[d.ui]();
  else if (d.zoom) { if (lastPointer !== 'mouse') zoomAnchor === t ? hideZoom() : showZoom(t); }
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
