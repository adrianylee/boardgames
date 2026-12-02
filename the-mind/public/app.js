import { renderView } from './view.js';
import { mountLanding } from './landing.js';

const $ = (s) => document.querySelector(s), app = $('#app'), bar = $('#bar');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const COLORS = ['#ff3d8b', '#ff7a1a', '#ffc400', '#2fc95a', '#1fb6ff', '#8a5cff', '#ff4d4d', '#00d1c1', '#c04dff', '#a3d900', '#ff9f1c', '#3d7bff', '#ff66c4', '#00c46a', '#ffd60a', '#6b5bff'];
const MOTION_KEY = 'The Mind-motion';
const LEGAL = 'Not affiliated with Pandasaurus Games. Made using AI assistance. Please support the original creators and buy the game here: <a href="https://pandasaurusgames.com/products/the-mind" target="_blank" rel="noopener">Pandasaurus Games</a>';

const ICONS = {
  brand: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>',
  motion: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.7"/><path d="M12 17.2v.1"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  exit: '<path d="M14 4.5h4.5v15H14"/><path d="M9.5 8 5.5 12l4 4"/><path d="M5.5 12h10"/>',
  quiet: '<path d="M4.5 5.5h15v10h-9l-4.5 3.5v-3.5H4.5z"/><path d="M3 3l18 18"/>',
  heart: '<path class="fill" d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
  star: '<path class="fill" d="M12 2.5 14.2 9.8 21.5 12l-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  level: '<rect x="6" y="3.5" width="12" height="17" rx="2"/><path d="M9.5 8h5M9.5 12h5"/>',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

let state = null, seat = null, ws = null, leaving = false, reconnect = null, retry = 0, conn = 'offline', menuOpen = false;
let motion = true;
try { motion = localStorage.getItem(MOTION_KEY) !== 'off'; } catch {}
document.body.classList.toggle('quiet-motion', !motion);

function toast(text) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 4500);
}
async function post(route, body) {
  const r = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), v = await r.json();
  if (!r.ok) throw Error(v.error || 'Unable to connect.');
  return v;
}
function send(a) { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast('Reconnecting…'); }
function setConn(next) { conn = next; renderBar(); }
function connect(s) {
  seat = s;
  sessionStorage.setItem('mind-seat', JSON.stringify(s));
  leaving = false;
  clearTimeout(reconnect);
  if (ws) { ws.onclose = null; ws.close(); }
  ws = new WebSocket((location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/api/' + s.code + '/socket?token=' + encodeURIComponent(s.token));
  setConn('connecting');
  ws.onopen = () => { retry = 0; setConn('live'); };
  ws.onmessage = (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.type === 'error') toast(m.message);
    if (m.type === 'state') { state = m.state; render(); }
  };
  ws.onclose = (e) => {
    setConn('offline');
    if (e.code === 4002) { toast('You were removed from the room.'); exitRoom(); return; }
    if (!leaving && e.code !== 4001) reconnect = setTimeout(() => connect(seat), Math.min(1000 * 2 ** retry++, 15000));
  };
  ws.onerror = () => {};
}
setInterval(() => { if (ws?.readyState === 1) ws.send('ping'); }, 25000);

function exitRoom() {
  leaving = true;
  clearTimeout(reconnect);
  ws?.close();
  state = null;
  menuOpen = false;
  setConn('offline');
  render();
}

const art = '<svg viewBox="0 0 500 500"><g fill="none" stroke="#5f7fb0" stroke-width="1.5"><circle cx="250" cy="250" r="160"/><ellipse cx="250" cy="250" rx="220" ry="78" transform="rotate(-25 250 250)"/></g><circle cx="250" cy="250" r="108" fill="#1d2b47"/><path d="M212 154Q388 230 212 346Q360 288 318 202Q272 142 212 154" fill="#ffc83d"/><circle cx="82" cy="330" r="12" fill="#ff3d8b"/><circle cx="414" cy="182" r="8" fill="#1fb6ff"/><circle cx="380" cy="380" r="6" fill="#2fc95a"/></svg>';

const player = (id) => state.players.find((p) => p.id === id);
const nameOf = (id) => esc(player(id)?.name ?? 'A player');
const colorOf = (id) => player(id)?.color ?? 'var(--outline)';
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
const LEVELS = { 2: 12, 3: 10, 4: 8 };

function iconButton(id, name, label, extra = '') {
  return `<button id="${id}" class="icon-button" aria-label="${label}" title="${label}" ${extra}>${icon(name)}</button>`;
}
function renderBar() {
  const room = state ? `<span class="room-code">${state.code}<i class="conn ${conn}" title="${{ live: 'Connected', connecting: 'Connecting', offline: 'Offline' }[conn]}"></i></span>` : '';
  const host = state && state.me === state.host;
  const hostItems = !state ? '' : state.phase === 'lobby'
    ? state.players.filter((p) => p.id !== state.me).map((p) => `<button role="menuitem" data-remove="${p.id}">Remove ${esc(p.name)}</button>`).join('')
    : '<button role="menuitem" data-action="restart">New game</button>';
  const gear = host && hostItems ? `<details class="menu" ${menuOpen ? 'open' : ''}><summary class="icon-button" aria-label="Host options" title="Host options">${icon('gear')}</summary><div class="menu-list" role="menu">${hostItems}</div></details>` : '';
  const html = `<div class="brand"><span class="brand-tile">${icon('brand')}</span><b>The Mind</b>${room}</div>
    <div class="bar-actions">
      ${iconButton('motion', 'motion', motion ? 'Animations on' : 'Animations off', `aria-pressed="${motion}" data-party-setting="Animations"`)}
      ${iconButton('help', 'help', 'Rules')}
      ${gear}
      ${state ? `<button id="copy" class="secondary">${icon('copy')}<span>Copy invite</span></button>${iconButton('exit', 'exit', 'Exit room')}` : ''}
    </div>`;
  renderView(bar, html);
  $('#motion').onclick = () => {
    motion = !motion;
    try { localStorage.setItem(MOTION_KEY, motion ? 'on' : 'off'); } catch {}
    document.body.classList.toggle('quiet-motion', !motion);
    renderBar();
  };
  $('#help').onclick = () => $('#rules').showModal();
  const menu = bar.querySelector('.menu');
  if (menu) menu.ontoggle = () => { menuOpen = menu.open; };
  bar.querySelectorAll('[data-remove]').forEach((b) => b.onclick = () => { menuOpen = false; send({ type: 'remove', id: b.dataset.remove }); });
  bar.querySelectorAll('[data-action=restart]').forEach((b) => b.onclick = () => {
    menuOpen = false;
    if (confirm('End this game and return everyone to the lobby?')) send({ type: 'restart' });
    renderBar();
  });
  if (!state) return;
  $('#copy').onclick = async () => {
    const u = new URL(location);
    u.search = '';
    u.searchParams.set('room', state.code);
    u.searchParams.set('mode', 'join');
    try { await navigator.clipboard.writeText(u.href); toast('Invite copied'); } catch { toast(u.href); }
  };
  $('#exit').onclick = exitRoom;
}

function stats() {
  const s = state;
  return `<div class="stats">
    <span class="stat" title="Level">${icon('level')}<b>${s.level}</b><small>/ ${s.maxLevel}</small></span>
    <span class="stat lives" title="Lives">${icon('heart')}<b>${s.lives}</b></span>
    <span class="stat stars" title="Throwing stars">${icon('star')}<b>${s.stars}</b></span>
  </div>`;
}
function lastEventNote() {
  const e = [...state.events].reverse().find((e) => ['mistake', 'star-used', 'pause', 'star-declined'].includes(e.type));
  if (!e || state.events.at(-1).id - e.id > 1) return '';
  return { mistake: 'Life lost', 'star-used': 'Star used', pause: nameOf(e.by) + ' paused', 'star-declined': 'Star declined' }[e.type];
}
function banner() {
  const s = state, me = player(s.me), host = s.me === s.host, n = s.players.length;
  let title, sub = '', actions = '';
  if (s.phase === 'lobby') {
    title = 'Lobby';
    sub = n < 2 ? 'Need 2 players' : plural(n, 'player') + ' · ' + LEVELS[n] + ' levels';
    actions = host ? `<button class="primary" data-action="start" ${n < 2 ? 'disabled' : ''}>Start</button>` : '';
    if (!host) sub += ' · Waiting for host';
  } else if (s.phase === 'focus') {
    title = 'Get ready';
    sub = [lastEventNote(), s.players.filter((p) => p.ready).length + ' of ' + n + ' ready'].filter(Boolean).join(' · ');
    actions = `<button class="primary" data-action="ready" ${me.ready ? 'disabled' : ''}>${me.ready ? icon('check') + 'Ready' : 'Ready'}</button>`;
  } else if (s.phase === 'play') {
    title = me.hand.length ? 'Play your lowest' : 'Hand empty';
    actions = `<button class="secondary" data-action="pause">Pause</button><button class="secondary" data-action="star" ${s.stars ? '' : 'disabled'}>${icon('star')}Star</button>`
      + (me.hand.length ? `<button class="primary" data-play>Play ${me.hand[0]}</button>` : '');
  } else if (s.phase === 'star') {
    const agreed = s.starVote.yes.includes(s.me);
    title = 'Star vote';
    sub = `<i class="dot" style="--c:${colorOf(s.starVote.by)}"></i>${nameOf(s.starVote.by)} proposed · ${s.starVote.yes.length} of ${n} agree`;
    actions = `<button class="secondary" data-vote="no">Decline</button><button class="primary" data-vote="yes" ${agreed ? 'disabled' : ''}>${agreed ? 'Agreed' : 'Agree'}</button>`;
  } else if (s.phase === 'level') {
    title = 'Level ' + s.level + ' complete';
    sub = [s.reward === 'star' ? '+1 star' : s.reward === 'life' ? '+1 life' : '', host ? '' : 'Waiting for host'].filter(Boolean).join(' · ');
    actions = host ? '<button class="primary" data-action="next">Next level</button>' : '';
  } else if (s.phase === 'won') {
    title = 'You won';
    sub = 'All ' + s.maxLevel + ' levels';
    actions = host ? '<button class="primary" data-action="restart">New game</button>' : '';
  } else {
    title = 'Game over';
    sub = 'Reached level ' + s.level;
    actions = host ? '<button class="primary" data-action="restart">New game</button>' : '';
  }
  return `<section class="turn-banner panel phase-${s.phase}">
    <div class="turn-text"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>
    ${s.phase === 'lobby' ? '' : stats()}
    <div class="turn-actions">${actions}</div>
  </section>`;
}

function board() {
  const s = state, me = player(s.me), last = s.played.at(-1);
  const pile = last
    ? `<div class="pile-card" data-motion-key="pile-${last.value}" style="--edge:${colorOf(last.player)}"><span class="corner">${last.value}</span><strong>${last.value}</strong><span class="corner end">${last.value}</span></div><p class="pile-by"><i class="dot" style="--c:${colorOf(last.player)}"></i>${nameOf(last.player)}</p>`
    : '<div class="pile-card empty"><strong>0</strong></div><p class="pile-by">Pile</p>';
  const trail = s.played.slice(-13, -1).map((p) => `<span style="--c:${colorOf(p.player)}">${p.value}</span>`).join('');
  const playable = s.phase === 'play';
  const hand = me.hand.map((n, i) => `<button data-motion-key="hand-${n}" class="card ${i === 0 && playable ? 'playable' : ''}" ${i === 0 && playable ? 'data-play' : 'disabled'} aria-label="${i === 0 && playable ? 'Play ' + n : 'Card ' + n}">${n}</button>`).join('');
  return `<section class="board panel">
    <div class="pile">${pile}</div>
    <div class="trail" aria-label="Earlier cards">${trail}</div>
  </section>
  <section class="hand panel" style="--me:${me.color}">
    <h3>Your hand</h3>
    <div class="cards">${hand || '<p class="muted">No cards</p>'}</div>
  </section>`;
}

function lobby() {
  const s = state, me = player(s.me);
  const swatches = COLORS.map((c) => {
    const owner = s.players.find((p) => p.color === c), mine = owner?.id === s.me, taken = owner && !mine;
    return `<button class="swatch ${mine ? 'mine' : ''}" style="--c:${c}" data-color="${c}" ${taken ? 'disabled' : ''} aria-pressed="${mine}" aria-label="${taken ? 'Taken by ' + esc(owner.name) : 'Colour ' + c}" title="${taken ? esc(owner.name) : ''}">${taken ? esc(owner.name[0].toUpperCase()) : ''}</button>`;
  }).join('');
  return `<section class="lobby panel">
    <div class="lobby-me"><i class="avatar" style="--c:${me.color}">${esc(me.name[0].toUpperCase())}</i><b>${esc(me.name)}</b></div>
    <div class="swatches" role="group" aria-label="Your colour">${swatches}</div>
  </section>`;
}

function status(p) {
  const s = state;
  if (s.phase === 'lobby') return p.id === s.host ? 'Host' : '';
  if (s.phase === 'focus') return p.ready ? 'Ready' : '';
  if (s.phase === 'star') return s.starVote.yes.includes(p.id) ? 'Agreed' : '';
  return '';
}
function players() {
  const s = state, lastBy = s.played.at(-1)?.player;
  const rows = s.players.map((p) => `<li class="player ${p.id === lastBy && s.phase !== 'lobby' ? 'active' : ''} ${p.online ? '' : 'offline'}" style="--c:${p.color}">
    <i class="avatar">${esc(p.name[0].toUpperCase())}</i>
    <span class="who"><b>${esc(p.name)}</b>${p.id === s.me ? '<em>you</em>' : ''}</span>
    <span class="status">${status(p)}</span>
    ${s.phase === 'lobby' ? '' : `<span class="count" title="${plural(p.count, 'card')}">${p.count}</span>`}
    <i class="online" title="${p.online ? 'Online' : 'Offline'}"></i>${s.phase === 'lost' && p.hand?.length ? `<span class="leftover" title="Cards left">${p.hand.join(' · ')}</span>` : ''}
  </li>`).join('');
  return `<section class="panel side-panel"><div class="side-head"><h3>Players</h3><span class="quiet-hint" title="No talking during play">${icon('quiet')}No talking</span></div><ul class="players">${rows}</ul></section>`;
}

const eventText = (e) => ({
  play: () => nameOf(e.by) + ' played ' + e.value,
  mistake: () => 'Life lost · ' + e.lower.flatMap((p) => p.cards).join(', ') + ' discarded',
  'star-used': () => 'Star used · ' + e.discards.map((d) => nameOf(d.player) + ' ' + d.value).join(', '),
  complete: () => 'Level ' + e.level + ' complete' + (e.reward ? ' · +1 ' + e.reward : ''),
  pause: () => nameOf(e.by) + ' paused',
  'star-proposed': () => nameOf(e.by) + ' proposed a star',
  'star-declined': () => nameOf(e.by) + ' declined the star',
  deal: () => 'Level ' + e.level + ' dealt',
  ready: () => 'All ready',
})[e.type]?.() ?? '';
function log() {
  const items = state.events.slice().reverse().map((e) => `<li style="--c:${e.by ? colorOf(e.by) : 'var(--outline)'}">${eventText(e)}</li>`).join('');
  return `<section class="panel side-panel"><h3>Log</h3><ol class="log">${items || '<li class="muted">No moves yet</li>'}</ol></section>`;
}

function bind() {
  app.querySelectorAll('[data-action]').forEach((b) => b.onclick = () => {
    if (b.dataset.action === 'restart' && !confirm('End this game and return everyone to the lobby?')) return;
    send({ type: b.dataset.action });
  });
  app.querySelectorAll('[data-play]').forEach((b) => b.onclick = () => {
    const value = player(state.me).hand[0];
    app.querySelectorAll('[data-play]').forEach((x) => x.disabled = true);
    send({ type: 'play', value });
  });
  app.querySelectorAll('[data-vote]').forEach((b) => b.onclick = () => send({ type: 'vote', yes: b.dataset.vote === 'yes' }));
  app.querySelectorAll('[data-color]').forEach((b) => b.onclick = () => send({ type: 'color', color: b.dataset.color }));
}

async function enter(joining) {
  const name = $('#name').value.trim(), code = $('#code').value.trim().toUpperCase();
  if (!name) throw Error('Enter your name first.');
  if (joining && !/^[A-Z]{4}$/.test(code)) throw Error('Enter a four-letter room code.');
  connect(await post(joining ? '/api/' + code + '/join' : '/api/create', { name }));
}

function render() {
  document.body.classList.toggle('is-landing', !state);
  renderBar();
  if (!state) {
    mountLanding({ root: app, title: 'The Mind', image: art, room: new URLSearchParams(location.search).get('room'), resume: seat?.code, footer: LEGAL, onCreate: () => enter(false), onJoin: () => enter(true), onResume: () => connect(seat) });
    return;
  }
  if (!app.querySelector('.table')) app.innerHTML = '';
  renderView(app, `<div class="table">
    <div class="stage">${banner()}${state.phase === 'lobby' ? lobby() : board()}</div>
    <aside class="sidebar">${players()}${log()}</aside>
  </div>`);
  bind();
}

render();
try {
  const saved = JSON.parse(sessionStorage.getItem('mind-seat'));
  if (saved && !new URLSearchParams(location.search).has('room')) {
    seat = saved;
    post('/api/' + saved.code + '/resume', { token: saved.token }).then(connect).catch(() => { seat = null; sessionStorage.removeItem('mind-seat'); render(); });
  }
} catch {}
