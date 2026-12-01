import { loadTheme, THEME, COLORS, cardHtml, nobleHtml, icon, esc, tipHtml, nobleTip } from './cardview.js';
import { fx, init as fxInit, dur, sleep, rectOf, fly, pop, bump, banner, confetti } from './fx.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const TOKENS = [...COLORS, 'gold'];
const TIERS = { 1: ['I', 'Highballs & easy pours'], 2: ['II', 'Classic cocktails'], 3: ['III', 'Signature & tiki'] };
const STAGE_W = 1280, STAGE_H = 800, PLAYERS_H = 744;
const TRACK_MAX = 15;
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const params = new URLSearchParams(location.search);
let room = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const invited = !!room;
const seatKey = (code) => 'splendor-seat-' + code;
let seat = null, ws = null, S = null, connected = false, leaving = false;
let queue = [], playing = false, animating = false;
const ui = { tab: invited ? 'join' : 'create', sel: [], cardSel: null, ret: {}, talk: false, unread: 0, seenChat: 0, seenNudge: 0, nudgeAt: 0, endShown: '', endHidden: false };

// ---------- sound ----------
let soundOn = localStorage.getItem('splendor-sound') !== 'off', actx = null;
function tone(f, at = 0, len = 0.15, type = 'sine', g = 0.05) {
  if (!soundOn) return;
  try {
    actx ??= new AudioContext();
    const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(v).connect(actx.destination); o.start(t); o.stop(t + len);
  } catch {}
}
const SFX = {
  clink: (n = 1) => { for (let i = 0; i < Math.min(n, 4); i++) tone(1500 + i * 180, i * 0.09, 0.12, 'triangle', 0.035); },
  pour: () => { tone(330, 0, 0.12, 'triangle'); tone(495, 0.08, 0.18, 'triangle'); },
  turn: () => { tone(523, 0, 0.12); tone(784, 0.11, 0.2); },
  patron: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.24, 'triangle', 0.06)),
  bell: () => [0, 0.22].forEach((a) => tone(1046, a, 0.5, 'sine', 0.09)),
  end: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.3, 'triangle', 0.07)),
};
function syncSound() { for (const b of [$('#soundBtn'), $('#soundBtn2')]) { b.classList.toggle('off', !soundOn); b.setAttribute('aria-pressed', soundOn); } }
for (const b of [$('#soundBtn'), $('#soundBtn2')]) b.onclick = () => { soundOn = !soundOn; localStorage.setItem('splendor-sound', soundOn ? 'on' : 'off'); syncSound(); };

// ---------- network ----------
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || 'Something went wrong.');
  return j;
}
function enter(j) {
  seat = j; room = j.code;
  localStorage.setItem(seatKey(room), j.token);
  localStorage.setItem('splendor-last-room', room);
  history.replaceState(null, '', '/?room=' + room);
  connect();
}
function connect() {
  const sock = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  let ping = null;
  heard = Date.now();
  sock.onopen = () => {
    connected = true; renderTop();
    ping = setInterval(() => { if (Date.now() - heard > 60000) return revive(); if (sock.readyState === 1) sock.send('ping'); }, 20000);
  };
  sock.onmessage = (m) => {
    heard = Date.now();
    if (m.data === 'pong') return;
    const msg = JSON.parse(m.data);
    if (msg.type === 'state') onFrame(msg.state);
    else if (msg.type === 'error') toast(esc(msg.message));
    else if (msg.type === 'congrats') onCongrats(msg);
  };
  sock.onclose = (e) => {
    clearInterval(ping);
    if (ws !== sock || leaving) return;
    connected = false; renderTop();
    if (e.code === 4001) return openModal('<h2>Opened elsewhere</h2><p>This seat was opened in another tab. Reload to take it back here.</p><div class="foot"><button class="btn primary" data-reload>Reload</button></div>');
    if (e.code === 4002) { localStorage.removeItem(seatKey(room)); return openModal('<h2>Removed</h2><p>The host removed you from this bar.</p><div class="foot"><a class="btn primary" href="/">Back to the start</a></div>'); }
    setTimeout(() => { if (ws === sock) connect(); }, 1200);
  };
}
// A socket can die without a close event (a sleeping laptop, a restarted room). Open a fresh one;
// the old one's close is ignored because it is no longer `ws`, and the server sends the full table on connect.
let heard = 0, moveCheck = 0;
function revive() { const old = ws; connect(); try { old?.close(3000); } catch {} }
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
function move(action) {
  ui.sel = []; ui.cardSel = null; ui.ret = {};
  send({ type: 'move', action });
  const seq = S.seq;
  clearTimeout(moveCheck);
  moveCheck = setTimeout(() => { if (S?.seq === seq && Date.now() - heard > 4000) revive(); }, 5000);
}

// ---------- landing ----------
const cleanCode = (v) => { const m = String(v).match(/[?&]room=([A-Za-z]{4})/); return (m ? m[1] : String(v)).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); };
function syncEntry() {
  const join = ui.tab === 'join';
  $('#entryTabs').hidden = invited;
  $('#joinTitle').hidden = !invited;
  $('#newLink').hidden = !invited;
  $('#codeField').hidden = !join;
  $('#codeInput').readOnly = invited;
  for (const b of $('#entryTabs').children) { const on = b.dataset.tab === ui.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
  $('#seatBtn').textContent = join ? 'Join room' : 'Create room';
  const last = localStorage.getItem('splendor-last-room');
  const canResume = !invited && last && localStorage.getItem(seatKey(last));
  $('#resumeLink').hidden = !canResume;
  if (canResume) { $('#resumeLink').textContent = 'Return to room ' + last; $('#resumeLink').href = '/?room=' + last; }
}
$('#entryTabs').onclick = (e) => { const t = e.target.closest('[data-tab]'); if (!t) return; ui.tab = t.dataset.tab; $('#homeErr').textContent = ''; syncEntry(); };
$('#codeInput').oninput = (e) => { if (!invited) e.target.value = cleanCode(e.target.value); };
$('#seatForm').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('#nameInput').value.replace(/\s+/g, ' ').trim(), join = ui.tab === 'join', code = cleanCode($('#codeInput').value);
  const err = $('#homeErr'), btn = $('#seatBtn');
  err.textContent = '';
  if (!name) return void (err.textContent = 'Enter your name.');
  if (join && code.length !== 4) return void (err.textContent = 'Room codes are 4 letters.');
  localStorage.setItem('splendor-name', name);
  btn.disabled = true; btn.textContent = join ? 'Joining…' : 'Creating…';
  try { enter(await post(join ? `/api/${code}/join` : '/api/create', { name })); }
  catch (x) { err.textContent = x.message; btn.disabled = false; syncEntry(); }
};
const HERO = [
  { id: 'dev-green-04', tier: 1, bonus: 'green', points: 0, cost: { black: 1, white: 1, red: 1, blue: 1, green: 0 } },
  { id: 'dev-red-14', tier: 2, bonus: 'red', points: 3, cost: { black: 0, white: 0, red: 6, blue: 0, green: 0 } },
  { id: 'dev-blue-18', tier: 3, bonus: 'blue', points: 5, cost: { black: 0, white: 7, red: 0, blue: 3, green: 0 } },
];

// ---------- screens ----------
const inviteURL = () => new URL('/?room=' + room, location.origin).href;
function show(id) { for (const k of ['home', 'lobby', 'game']) $('#' + k).hidden = k !== id; $('#siteTop').hidden = id === 'game'; }
function render() {
  if (!S) { show('home'); renderTop(); return; }
  if (S.phase === 'lobby') { show('lobby'); renderTop(); renderLobby(); return; }
  show('game');
  renderTop();
  layout();
  renderTable();
}
function renderTop() {
  const pill = S ? `<span class="dot${connected ? '' : ' off'}" title="${connected ? 'Connected' : 'Reconnecting'}"></span>${esc(S.code)}` : '';
  $('#roomTag').hidden = !S; $('#roomTag').innerHTML = pill; $('#roomTag2').innerHTML = pill;
  $('#inviteBtn').hidden = !S;
  $('#leaveBtn').hidden = !S;
}
async function copyInvite(btn) {
  try {
    await navigator.clipboard.writeText(inviteURL());
    toast('Invite link copied');
    if (btn?.dataset.copy !== undefined) { btn.textContent = 'Copied!'; setTimeout(() => { btn.textContent = 'Copy invite'; }, 1500); }
  } catch { const i = $('#shareInput'); if (i) { i.focus(); i.select(); } toast('Copy the invite link from your address bar'); }
}
for (const id of ['#roomTag', '#roomTag2', '#inviteBtn', '#inviteBtn2']) $(id).onclick = () => copyInvite();
for (const id of ['#rulesBtn', '#rulesBtn2']) $(id).onclick = () => openModal(rulesHTML());
for (const id of ['#leaveBtn', '#leaveBtn2']) $(id).onclick = () => openModal(`<h2>Leave the bar?</h2><p>${S?.phase === 'play' ? 'Your seat stays at the table. Come back with the room link to keep playing.' : 'You give up your seat. You can rejoin with the invite link.'}</p><div class="foot"><button class="btn" data-close>Stay</button><button class="btn primary" data-leave>Leave</button></div>`);

const coin = (c, extra = '') => { const s = THEME.spirits[c]; return `<span class="coin ${extra}" data-c="${c}" style="--c:${s.color};--rim:${s.rim};--ink:${s.ink}">${icon(c)}</span>`; };
const nameOf = (i) => (i === S.you ? 'You' : S.players[i]?.name ?? '?');
const ownName = (i) => S.players[i]?.name ?? '?';

function renderLobby() {
  const host = S.host === S.you, n = S.players.length;
  const seats = S.players.map((p, i) => `<li class="${p.online ? '' : 'off'}">${coin(p.spirit, 'sm')}<span class="who">${esc(p.name)}</span>${i === S.you ? '<small>you</small>' : ''}${p.online ? '' : '<small>away</small>'}${i === S.host ? '<span class="hosttag">Host</span>' : ''}${host && i !== S.you ? `<button class="x" data-kick="${i}" title="Remove ${esc(p.name)}" aria-label="Remove ${esc(p.name)}">✕</button>` : ''}</li>`).join('');
  const open = Array.from({ length: 4 - n }, () => '<li class="open">Open seat</li>').join('');
  const gems = n <= 2 ? 4 : n === 3 ? 5 : 7;
  const note = n < 2 ? (host ? 'You need 2 to 4 players. Share the invite.' : 'Waiting for more players.') : host ? `${plural(n, 'player')} at the bar. Start when everyone is here.` : 'Waiting for the host to start.';
  $('#lobbyCard').innerHTML = `
    <div class="lobbyhead"><h1>Splendor <i>&amp;</i> Spirits</h1><span class="code" title="Room code">${esc(S.code)}</span></div>
    <div class="share"><input id="shareInput" readonly value="${esc(inviteURL())}" aria-label="Invite link"><button class="btn" data-copy>Copy invite</button></div>
    <div class="lobbygrid">
      <div class="box"><h3>At the bar <small>${n} / 4</small></h3><ul class="seats">${seats}${open}</ul></div>
      <div class="box"><h3>Tonight's setup <small>set by player count</small></h3>
        <div class="rule"><div><b>Bottles on the bar</b><small>Each spirit starts with this many. Bitters is wild.</small></div><span class="val">${gems} each, 5 bitters</span></div>
        <div class="rule"><div><b>Patrons</b><small>One more than the number of players.</small></div><span class="val">${Math.max(n, 2) + 1}</span></div>
        <div class="rule"><div><b>Goal</b><small>Reach 15 points, then the round finishes.</small></div><span class="val">15 points</span></div>
      </div>
    </div>
    <p class="note">${note}</p>
    ${host ? `<button class="btn primary big" data-start ${n < 2 ? 'disabled' : ''}>Start the game</button>` : ''}`;
}
$('#lobbyCard').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.copy !== undefined) return copyInvite(b);
  if (b.dataset.start !== undefined) return send({ type: 'start' });
  if (b.dataset.kick) {
    const i = +b.dataset.kick;
    openModal(`<h2>Remove ${esc(S.players[i].name)}?</h2><p>They lose their seat at this bar.</p><div class="foot"><button class="btn" data-close>Keep</button><button class="btn primary" data-kick="${i}">Remove</button></div>`);
  }
};

// ---------- table ----------
const G = () => S.game;
const mine = () => G().players.find((p) => p.seat === S.you);
const moving = () => animating || queue.some((f) => f.seq !== S.seq);
const myTurn = () => S.phase === 'play' && G().current === S.you && !moving();
function bonusOf(p) {
  const b = Object.fromEntries(COLORS.map((c) => [c, 0]));
  for (const id of p.purchased) b[G().cards[id].bonus]++;
  return b;
}
function layout() {
  const s = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H), st = $('#stage');
  st.style.transform = `scale(${s})`;
  st.style.left = (innerWidth - STAGE_W * s) / 2 + 'px'; st.style.top = (innerHeight - STAGE_H * s) / 2 + 'px';
}
addEventListener('resize', () => { if (S && S.phase !== 'lobby') layout(); });

function renderTable(hold = []) {
  hideTip();
  const g = G(), turn = myTurn(), legal = turn ? S.legal : [];
  const buyIds = new Set(legal.filter((a) => a.type === 'buy').map((a) => a.cardId));
  const resIds = new Set(legal.filter((a) => a.type === 'reserve' && a.cardId).map((a) => a.cardId));
  const resTiers = new Set(legal.filter((a) => a.type === 'reserve' && a.tier).map((a) => a.tier));
  const myB = mine() ? bonusOf(mine()) : null;
  const choosing = turn && g.phase === 'chooseNoble';

  $('#nobles').className = g.nobles.length > 4 ? 'many' : '';
  $('#nobles').innerHTML = `<div class="sect">Patrons</div>` + g.nobles.map((id) => nobleHtml(g.nobleDefs[id], { cls: choosing && legal.some((a) => a.nobleId === id) ? 'choosable' : '' })).join('');

  $('#market').innerHTML = [3, 2, 1].map((t) => {
    const cnt = g.decks[t], deckSel = ui.cardSel === 'deck:' + t;
    const cards = g.market[t].map((id, i) => {
      if (!id) return `<div class="slot" data-key="slot:${t}:${i}"><div class="empty">Sold out</div></div>`;
      const sel = ui.cardSel === id;
      const cls = [buyIds.has(id) ? 'can-buy' : '', turn && !buyIds.has(id) && resIds.has(id) ? 'can-res' : '', sel ? 'sel' : '', hold.includes('card:' + id) ? 'hold' : ''].join(' ');
      const acts = sel ? `<div class="acts"><button data-act="buy" ${buyIds.has(id) ? '' : 'disabled'}>Buy</button><button data-act="reserve" ${resIds.has(id) ? '' : 'disabled'}>Reserve</button></div>` : '';
      return `<div class="slot" data-key="slot:${t}:${i}">${cardHtml(g.cards[id], { cls, bonus: turn ? myB : null }).replace(/<\/div>\s*$/, acts + '</div>')}</div>`;
    }).join('');
    return `<div class="row" data-tier="${t}"><div class="deck t${t} ${cnt ? '' : 'out'} ${resTiers.has(t) ? 'can-res' : ''} ${deckSel ? 'sel' : ''}" data-key="deck:${t}" data-tier="${t}"><b>${TIERS[t][0]}</b><span class="dn">${cnt}</span><small>cards left</small>${deckSel ? `<div class="acts"><button data-act="reserve-deck" ${resTiers.has(t) ? '' : 'disabled'}>Reserve top</button></div>` : ''}</div>${cards}<div class="tlabel"><b>Tier ${TIERS[t][0]}</b><span>${TIERS[t][1]}</span></div></div>`;
  }).join('');

  const sel = ui.sel, selCount = (c) => sel.filter((x) => x === c).length;
  $('#bank').innerHTML = `<div class="piles">${TOKENS.map((c) => {
    const n = g.bank[c], shown = n - selCount(c), can = turn && g.phase === 'turn' && c !== 'gold' && n > 0;
    const stack = Array.from({ length: Math.min(shown, 7) }, (_, i) => `<span class="cw" style="bottom:${i * 4}px">${coin(c)}</span>`).join('');
    return `<div class="pile ${can ? 'avail' : ''} ${selCount(c) ? 'sel' : ''} ${c === 'gold' ? 'wild' : ''}" data-c="${c}" data-key="bank:${c}" title="${esc(THEME.spirits[c].name)}${c === 'gold' ? ' (wild, comes with a reserve)' : ''}"><div class="stack">${stack}</div><span class="cnt">${shown}</span><span class="pn">${esc(THEME.spirits[c].short)}</span></div>`;
  }).join('')}</div>
<div class="tray"><div class="tlbl">${turn ? 'Your pour' : 'Bar tray'}</div><div class="slots">${[0, 1, 2].map((i) => `<span class="tslot ${sel[i] ? 'full' : ''}">${sel[i] ? coin(sel[i]) : ''}</span>`).join('')}</div><button id="take" ${takeAction() ? '' : 'disabled'}>Take</button><button id="clear" ${sel.length ? '' : 'disabled'}>Clear</button></div>`;

  renderTrack();
  const n = g.order.length, ph = Math.floor((PLAYERS_H - 6 * (n - 1)) / n);
  $('#players').className = 'n' + n;
  $('#players').innerHTML = g.order.map((s) => playerHtml(g.players.find((p) => p.seat === s), hold, buyIds, ph, n)).join('');
  $('#prompt').textContent = promptText();
  renderDialog(legal);
  renderTalk();
  $('#stage').classList.toggle('myturn', turn);
  const hovered = [...document.querySelectorAll('#stage [data-tip]:hover')].pop();
  if (hovered) tipTimer = setTimeout(() => showTip(hovered), 140);
}

function renderTrack() {
  const g = G(), cells = Array.from({ length: TRACK_MAX + 1 }, (_, i) => `<span class="cell ${i === TRACK_MAX ? 'goal' : ''}" data-v="${i}"><i>${i === TRACK_MAX ? '15 · Last call' : i}</i></span>`).join('');
  const at = {};
  const marks = g.order.map((s) => {
    const p = g.players.find((q) => q.seat === s), v = Math.min(p.score, TRACK_MAX), k = (at[v] = (at[v] ?? 0) + 1) - 1;
    return `<span class="mk ${s === S.you ? 'me' : ''}" data-key="mk:${s}" style="left:${60 + v * 45 + k * 8}px;top:${6 + (k % 2) * 8}px" title="${esc(ownName(s))}: ${p.score}">${coin(S.players[s].spirit)}<b>${esc(ownName(s).slice(0, 1).toUpperCase())}</b></span>`;
  }).join('');
  $('#track').innerHTML = `<div class="tk-l">Score</div><div class="cells">${cells}</div>${marks}`;
}

function playerHtml(p, hold, buyIds, ph, n) {
  const s = p.seat, isMe = s === S.you, g = G(), b = bonusOf(p), active = g.current === s && S.phase === 'play';
  const stackH = n === 2 ? 220 : n === 3 ? 128 : 74, maxOff = n === 2 ? 22 : 13;
  const toks = TOKENS.map((c) => `<span class="ptok ${p.tokens[c] ? '' : 'zero'}" data-c="${c}" data-key="ptok:${s}:${c}" data-n="${p.tokens[c]}">${coin(c)}<i>${p.tokens[c]}</i></span>`).join('');
  const cols = COLORS.map((c) => {
    const ids = p.purchased.filter((id) => g.cards[id].bonus === c);
    const off = ids.length > 1 ? Math.min(maxOff, Math.floor((stackH - 37) / (ids.length - 1))) : maxOff;
    const tiles = ids.map((id, i) => `<div class="tile ${hold.includes('tab:' + id) ? 'hold' : ''}" data-id="${id}" data-tip="${id}" data-key="tab:${id}" style="top:${i * off}px;--acc:${THEME.spirits[c].color}"><img src="${THEME.cards[id].art}" alt="" draggable="false"><span class="tp">${g.cards[id].points || ''}</span></div>`).join('');
    return `<div class="tcol" data-c="${c}"><div class="tb" style="--c:${THEME.spirits[c].color};--ink:${THEME.spirits[c].ink}">${icon(c)}<b data-bonus="${c}">${b[c]}</b></div><div class="tstack" style="height:${stackH}px">${tiles}</div></div>`;
  }).join('');
  const res = [0, 1, 2].map((i) => {
    const r = p.reserved[i], key = `res:${s}:${i}`, h = hold.includes(key) ? 'hold' : '';
    if (!r) return `<div class="rslot empty" data-key="${key}"></div>`;
    if (typeof r === 'string') {
      const d = g.cards[r], sel = ui.cardSel === r, can = buyIds.has(r);
      return `<div class="rslot"><div class="rcard ${can ? 'can-buy' : ''} ${sel ? 'sel' : ''} ${h}" data-id="${r}" data-tip="${r}" data-key="${key}" style="--acc:${THEME.spirits[d.bonus].color}"><img src="${THEME.cards[r].art}" alt="" draggable="false"><span class="pts">${d.points || ''}</span><span class="bonus">${icon(d.bonus)}</span><div class="rc">${COLORS.filter((c) => d.cost[c] > 0).map((c) => `<u style="background:${THEME.spirits[c].color};color:${THEME.spirits[c].ink}">${d.cost[c]}</u>`).join('')}</div>${sel ? `<div class="acts"><button data-act="buy" ${can ? '' : 'disabled'}>Buy</button></div>` : ''}</div></div>`;
    }
    return `<div class="rslot"><div class="rcard back ${h}" data-key="${key}" title="A reserved tier ${TIERS[r.tier][0]} drink"><b>${TIERS[r.tier][0]}</b></div></div>`;
  }).join('');
  const nobs = p.nobles.map((id) => `<span class="pnob ${hold.includes(`nob:${s}:${id}`) ? 'hold' : ''}" data-key="nob:${s}:${id}" data-tip="n:${id}" data-id="${id}"><img src="${THEME.patrons[id].art}" alt="${esc(THEME.patrons[id].name)}" draggable="false"></span>`).join('');
  const nt = sum(p.tokens), info = S.players[s];
  const nd = S.nudge, mineNudge = nd && nd.from === S.you && nd.to === s && Date.now() - ui.nudgeAt < 1500;
  const nudge = active && !isMe ? `<button class="nudge" data-nudge title="Nudge ${esc(info.name)}">Nudge${mineNudge && nd.count > 1 ? ` ×${nd.count}` : ''}</button>` : '';
  return `<section class="player ${active ? 'active' : ''} ${isMe ? 'me' : ''} ${info.online ? '' : 'away'}" data-seat="${s}" data-key="pl:${s}" style="height:${ph}px">
<header><span class="av">${coin(info.spirit)}</span><span class="pname">${esc(info.name)}${isMe ? ' <small>(you)</small>' : ''}${info.online ? '' : ' <small>away</small>'}</span><span class="tcount ${nt > 10 ? 'over' : ''}">${nt}/10</span><span class="nrow">${nobs}</span>${nudge}<span class="score" data-key="score:${s}"><b>${p.score}</b> pts</span></header>
<div class="ptoks">${toks}</div><div class="pbody"><div class="tab">${cols}</div><div class="rside"><div class="rlbl">Reserved</div><div class="rrow">${res}</div></div></div></section>`;
}

function renderDialog(legal) {
  const d = $('#dialog'), g = G();
  if (S.phase === 'over' && g.result) {
    if (ui.endHidden) { d.className = 'dialog'; d.innerHTML = '<button class="reopen" data-end-show>Show the results</button>'; d.classList.add('peek'); return; }
    const w = g.result.winners.map(nameOf);
    const won = g.result.winners.includes(S.you);
    const head = won && w.length === 1 ? 'You win the night!' : `${esc(w.join(' and '))} ${w.length > 1 ? 'share the win' : 'wins'}`;
    const rows = g.result.standings.map((r, i) => `<li class="${g.result.winners.includes(r.seat) ? 'win' : ''}"><span class="rk">${i + 1}</span>${coin(S.players[r.seat].spirit, 'sm')}<span class="who">${esc(ownName(r.seat))}${r.seat === S.you ? ' <small>(you)</small>' : ''}</span><b>${r.points} pts</b><small>${plural(r.developments, 'drink')}</small></li>`).join('');
    const host = S.host === S.you;
    d.className = 'dialog show end';
    d.innerHTML = `<div class="dbox"><h2>Last call!</h2><p class="big">${head}</p><ol>${rows}</ol><p class="tie">Ties go to the bar with fewer drinks.</p><div class="dbtn"><button id="cheerBtn" class="ghost">Congratulate</button><button class="ghost" data-end-hide>See the table</button>${host ? '<button id="rematch">Pour another round</button>' : ''}</div>${host ? '' : '<p class="wait">Waiting for the host to pour another round.</p>'}</div>`;
    return;
  }
  d.classList.remove('peek');
  const me = mine();
  if (myTurn() && g.phase === 'returnTokens') {
    const need = S.returnNeed, have = ui.ret, got = sum(have);
    d.className = 'dialog show';
    d.innerHTML = `<div class="dbox"><h3>Too many bottles</h3><p>You can hold ten. Return ${plural(need, 'bottle')} to the bar. Click a bottle to put it back.</p><div class="rtoks">${TOKENS.filter((c) => me.tokens[c] > 0).map((c) => `<button class="rtok" data-c="${c}" title="Return ${esc(THEME.spirits[c].name)}">${coin(c)}<i>${me.tokens[c] - (have[c] ?? 0)}</i>${have[c] ? `<em>-${have[c]}</em>` : ''}</button>`).join('')}</div><div class="dbtn"><button id="ret-undo" class="ghost" ${got ? '' : 'disabled'}>Undo</button><button id="ret-ok" ${got === need ? '' : 'disabled'}>Return ${got}/${need}</button></div></div>`;
    return;
  }
  if (myTurn() && g.phase === 'chooseNoble') {
    d.className = 'dialog show nobledlg';
    d.innerHTML = `<div class="dbox"><h3>Choose a patron</h3><p>Several patrons want to visit your bar. Pick one.</p><div class="nchoices">${legal.map((a) => nobleHtml(g.nobleDefs[a.nobleId], { cls: 'choosable' })).join('')}</div></div>`;
    return;
  }
  d.className = 'dialog';
  d.innerHTML = '';
}

function promptText() {
  const g = G();
  if (S.phase === 'over') return 'The bar is closed. Final scores are in.';
  const cur = g.current, last = g.finalRound ? 'Last round! ' : '';
  if (cur !== S.you) return `${last}${ownName(cur)} is mixing a move.`;
  if (moving()) return `${last}Pouring…`;
  if (g.phase === 'returnTokens') return 'Too many bottles. Return some to keep ten.';
  if (g.phase === 'chooseNoble') return 'Patrons are lining up. Choose one.';
  const short = (c) => THEME.spirits[c].short;
  if (ui.sel.length) return takeAction() ? `Taking ${ui.sel.map(short).join(', ')}. Press Take.` : `Picking ${ui.sel.map(short).join(', ')}. Add another spirit.`;
  if (ui.cardSel) return 'Choose Buy or Reserve on the highlighted drink.';
  return `${last}${S.legal.some((a) => a.type === 'buy') ? 'Your turn. You can afford a drink. Buy it, or take spirits.' : 'Your turn. Take 3 different spirits or 2 of one, or reserve a drink.'}`;
}

// ---------- your move ----------
function takeAction() {
  const s = ui.sel;
  if (!s.length || !myTurn()) return null;
  if (s.length === 2 && s[0] === s[1]) return S.legal.find((a) => a.type === 'takeDouble' && a.color === s[0]) ?? null;
  return S.legal.find((a) => a.type === 'take' && a.colors.length === s.length && s.every((c) => a.colors.includes(c))) ?? null;
}
function toggleToken(c) {
  const s = ui.sel, n = s.filter((x) => x === c).length;
  if (n === 1 && s.length === 1 && G().bank[c] >= 4) s.push(c);
  else if (n) ui.sel = s.filter((x) => x !== c);
  else if (s.length === 2 && s[0] === s[1]) ui.sel = [c];
  else if (s.length < 3) s.push(c);
  else return shake($('.tray'));
  ui.cardSel = null;
  SFX.clink();
  renderTable();
}
function shake(el) { if (el && !fx.reduced) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 240 }); }

function wireTable() {
  const st = $('#stage');
  st.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('#talkBtn')) { ui.talk = !ui.talk; ui.unread = 0; renderTalk(); if (ui.talk) $('#chatInput').focus(); return; }
    if (t.closest('#talk')) return;
    if (t.closest('[data-nudge]')) { ui.nudgeAt = Date.now(); return send({ type: 'nudge' }); }
    if (t.closest('#cheerBtn')) return send({ type: 'congrats' });
    if (t.closest('#rematch')) return send({ type: 'start' });
    if (t.closest('[data-end-hide]')) { ui.endHidden = true; return renderTable(); }
    if (t.closest('[data-end-show]')) { ui.endHidden = false; return renderTable(); }
    if (!S || S.phase !== 'play' || !myTurn()) return;
    const g = G();
    if (t.closest('#take')) return takeAction() && move(takeAction());
    if (t.closest('#clear')) { ui.sel = []; return renderTable(); }
    const rt = t.closest('.rtok');
    if (rt) { const c = rt.dataset.c, have = ui.ret; if (sum(have) < S.returnNeed && (have[c] ?? 0) < mine().tokens[c]) have[c] = (have[c] ?? 0) + 1; return renderTable(); }
    if (t.closest('#ret-undo')) { ui.ret = {}; return renderTable(); }
    if (t.closest('#ret-ok')) return move({ type: 'returnTokens', tokens: { black: 0, white: 0, red: 0, blue: 0, green: 0, gold: 0, ...ui.ret } });
    const nb = t.closest('.noble.choosable');
    if (nb && g.phase === 'chooseNoble') return move({ type: 'chooseNoble', nobleId: nb.dataset.id });
    if (g.phase !== 'turn') return;
    const pile = t.closest('.pile.avail'); if (pile) return toggleToken(pile.dataset.c);
    const act = t.closest('button[data-act]');
    if (act && !act.disabled) {
      const a = act.dataset.act, id = ui.cardSel;
      if (a === 'buy') return move({ type: 'buy', cardId: id });
      if (a === 'reserve') return move({ type: 'reserve', cardId: id });
      if (a === 'reserve-deck') return move({ type: 'reserve', tier: Number(id.split(':')[1]) });
    }
    const card = t.closest('.slot .card[data-id], .rcard[data-id]');
    if (card && !t.closest('.player:not(.me)')) { ui.cardSel = ui.cardSel === card.dataset.id ? null : card.dataset.id; ui.sel = []; return renderTable(); }
    const deck = t.closest('.deck'); if (deck && !deck.classList.contains('out')) { const k = 'deck:' + deck.dataset.tier; ui.cardSel = ui.cardSel === k ? null : k; ui.sel = []; return renderTable(); }
    if (ui.cardSel) { ui.cardSel = null; renderTable(); }
  });
  st.addEventListener('mouseover', (e) => { const el = e.target.closest('[data-tip]'); if (!el) return; clearTimeout(tipTimer); tipTimer = setTimeout(() => showTip(el), 140); });
  st.addEventListener('mouseout', (e) => { if (e.target.closest('[data-tip]')) hideTip(); });
  $('#chatForm').onsubmit = (e) => { e.preventDefault(); const v = $('#chatInput').value.trim(); if (v) send({ type: 'chat', text: v }); $('#chatInput').value = ''; };
}

// ---------- tooltip ----------
let tipTimer = 0;
function hideTip() { clearTimeout(tipTimer); $('#tip').classList.remove('show'); }
function showTip(el) {
  const id = el.dataset.tip, g = S?.game;
  if (!id || !g) return;
  const t = $('#tip');
  if (id.startsWith('n:')) { const def = g.nobleDefs[id.slice(2)]; if (!def) return; t.innerHTML = nobleTip(id.slice(2), def); }
  else { const def = g.cards[id]; if (!def) return; t.innerHTML = tipHtml(id, def); }
  t.classList.add('show');
  const r = el.getBoundingClientRect(), tw = t.offsetWidth, th = t.offsetHeight;
  let x = r.right + 10; if (x + tw > innerWidth - 6) x = r.left - tw - 10; if (x < 6) x = Math.max(6, Math.min(innerWidth - tw - 6, r.left));
  let y = r.top + r.height / 2 - th / 2; y = Math.max(6, Math.min(innerHeight - th - 6, y));
  t.style.left = x + 'px'; t.style.top = y + 'px';
}

// ---------- log and chat ----------
function logLine(e) {
  const who = `<b>${esc(nameOf(e.by))}</b>`, sp = (c) => esc(THEME.spirits[c].short), drink = (id) => esc(THEME.cards[id]?.name ?? 'a drink');
  let text = '';
  if (e.type === 'take') text = `${who} took ${e.colors.map(sp).join(', ')}`;
  else if (e.type === 'takeDouble') text = `${who} took two ${sp(e.color)}`;
  else if (e.type === 'returnTokens') text = `${who} returned ${TOKENS.filter((c) => e.tokens[c]).map((c) => `${e.tokens[c]} ${sp(c)}`).join(', ')}`;
  else if (e.type === 'reserve') text = `${who} reserved ${e.cardId ? drink(e.cardId) : `a hidden tier ${TIERS[e.tier][0]} drink`}${e.gold ? ' and took bitters' : ''}`;
  else if (e.type === 'buy') text = `${who} mixed ${drink(e.cardId)}`;
  else if (e.type === 'chooseNoble') text = `${who} chose a patron`;
  if (e.noble) text += `. ${esc(THEME.patrons[e.noble].name)} visits`;
  return text;
}
function renderTalk() {
  const open = ui.talk;
  $('#talk').hidden = !open;
  $('#talkBtn').setAttribute('aria-pressed', open);
  $('#talkBtn').classList.toggle('on', open);
  $('#unread').hidden = !ui.unread || open;
  $('#unread').textContent = ui.unread;
  if (!open || !S) return;
  $('#logList').innerHTML = S.log.slice(-40).reverse().map((e) => `<li>${logLine(e)}.</li>`).join('') || '<li class="none">No moves yet.</li>';
  $('#chatList').innerHTML = S.chat.slice(-30).map((m) => `<li><b>${esc(m.p >= 0 ? nameOf(m.p) : m.name)}</b> ${esc(m.text)}</li>`).join('') || '<li class="none">No chat yet. Say hello.</li>';
  $('#chatList').scrollTop = 1e6;
}

// ---------- frames and animation ----------
function onFrame(next) {
  const first = !S;
  notices(next, first);
  queue.push(next);
  if (!playing) pump();
}
function notices(next, first) {
  const lastChat = next.chat.at(-1)?.id ?? 0;
  if (!first && lastChat > ui.seenChat) {
    for (const m of next.chat.filter((c) => c.id > ui.seenChat && c.p !== next.you)) {
      if (!ui.talk) { ui.unread++; toast(`<b>${esc(m.name)}</b> ${esc(m.text)}`); }
    }
  }
  ui.seenChat = lastChat;
  const nid = next.nudge?.id ?? 0;
  if (!first && nid > ui.seenNudge && next.nudge.to === next.you) {
    SFX.bell();
    toast(`<b>${esc(next.players[next.nudge.from]?.name ?? 'Someone')}</b> nudged you${next.nudge.count > 1 ? ` ×${next.nudge.count}` : ''}. It is your move!`);
    const g = $('#game'); g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake');
  }
  if (nid > ui.seenNudge && next.nudge.from === next.you) setTimeout(() => S && S.phase === 'play' && renderTable(), 1600);
  ui.seenNudge = nid;
}
async function pump() {
  playing = true;
  try {
    while (queue.length) {
      const next = queue.shift(), prev = S;
      const animate = prev?.game && next.game && next.last && prev.games === next.games && next.seq === prev.seq + 1 && next.last.seq === next.seq && queue.length < 3 && !document.hidden;
      if (next.seq !== prev?.seq) { ui.sel = []; ui.cardSel = null; ui.ret = {}; }
      if (animate) { animating = true; try { await animateMove(prev, next); } finally { animating = false; } }
      else { S = next; settle(prev); }
    }
  } catch (e) { console.error(e); }
  finally { playing = false; if (S) render(); }
}
function settle(prev) {
  render();
  if (!S.game) return;
  const g = S.game;
  if (S.phase === 'play' && g.current === S.you && (prev?.game?.current !== S.you || prev?.games !== S.games) && g.phase === 'turn') { banner('Your turn', 'Pour yourself a move', 'you'); SFX.turn(); }
  if (g.finalRound && prev?.game && !prev.game.finalRound && prev.games === S.games) banner('Last round', 'Someone reached 15', 'noble');
  const endKey = `${S.code}:${S.games}`;
  if (S.phase === 'over' && ui.endShown !== endKey) {
    ui.endShown = endKey; ui.endHidden = false; render();
    if (prev?.phase === 'play') { SFX.end(); confetti(640, 300, 200, 1.5); confetti(380, 200, 120); confetti(900, 200, 120); celebrate({ seed: 1, ribbons: true }); }
  }
  if (S.phase === 'play' && ui.endShown && prev?.phase === 'over') ui.endHidden = false;
}

const cardBack = (t) => `<div class="card back t${t}"><b>${TIERS[t][0]}</b></div>`;
const centered = (r, w, h) => r && ({ x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - h / 2, w, h });
const R = (key) => rectOf($(`[data-key="${key}"]`));

async function animateMove(prev, next) {
  const e = next.last, s = e.by;
  const pp = prev.game.players.find((p) => p.seat === s), np = next.game.players.find((p) => p.seat === s);
  const defs = { ...prev.game.cards, ...next.game.cards };
  const hold = [], jobs = [];
  let cardFrom = null, cardStr = '', refillId = null, refillTier = null;
  const tier = e.cardId ? defs[e.cardId].tier : e.tier;
  if (e.cardId && !(e.type === 'buy' && e.slot >= 0)) {
    const el = $(`[data-key="card:${e.cardId}"]`);
    cardFrom = rectOf(el); cardStr = el ? el.outerHTML.replace(/can-buy|can-res|\bsel\b/g, '') : '';
    const i = prev.game.market[tier].indexOf(e.cardId);
    if (i >= 0) { refillId = next.game.market[tier][i]; refillTier = tier; }
  } else if (e.type === 'buy') {
    cardFrom = centered(R(`res:${s}:${e.slot}`), 128, 164); cardStr = cardHtml(defs[e.cardId]);
  } else if (e.type === 'reserve') {
    cardFrom = centered(R(`deck:${tier}`), 128, 164); cardStr = cardBack(tier);
  }
  const deckFrom = refillTier ? R(`deck:${refillTier}`) : null;
  const nobleEl = e.noble ? $(`[data-key="noble:${e.noble}"]`) : null;
  const nobleFrom = rectOf(nobleEl), nobleStr = nobleEl ? nobleEl.outerHTML.replace('choosable', '') : '';
  const delta = (c) => np.tokens[c] - pp.tokens[c];
  const resSlot = e.type === 'reserve' ? e.slot : -1;
  if (e.type === 'buy') hold.push('tab:' + e.cardId);
  if (resSlot >= 0) hold.push(`res:${s}:${resSlot}`);
  if (refillId) hold.push('card:' + refillId);
  if (e.noble) hold.push(`nob:${s}:${e.noble}`);

  S = next;
  ui.sel = []; ui.cardSel = null; ui.ret = {};
  renderTable(hold);

  const coinFly = (c, from, to, delay) => fly(coin(c), centered(from, 34, 34), centered(to, 26, 26), { dur: 520, delay, arc: 30 });
  const bankR = (c) => R(`bank:${c}`), tokR = (c) => R(`ptok:${s}:${c}`);
  let d = 0;
  if (e.type === 'take' || e.type === 'takeDouble') {
    SFX.clink(3);
    for (const c of COLORS) for (let k = 0; k < delta(c); k++) jobs.push(coinFly(c, bankR(c), tokR(c), (d++) * 110));
  } else if (e.type === 'returnTokens') {
    for (const c of TOKENS) for (let k = 0; k < -delta(c); k++) jobs.push(coinFly(c, tokR(c), bankR(c), (d++) * 110));
  } else if (e.type === 'buy') {
    SFX.pour();
    jobs.push(fly(cardStr, cardFrom, R('tab:' + e.cardId), { dur: 760, arc: 70, rot: -6 }));
    for (const c of TOKENS) for (let k = 0; k < -delta(c); k++) jobs.push(coinFly(c, tokR(c), bankR(c), 150 + (d++) * 90));
  } else if (e.type === 'reserve') {
    jobs.push(fly(cardStr, cardFrom, R(`res:${s}:${resSlot}`), { dur: 700, arc: 60, rot: 8 }));
    if (delta('gold') > 0) jobs.push(coinFly('gold', bankR('gold'), tokR('gold'), 250));
  }
  await Promise.all(jobs);
  const reveal = (k) => $$(`[data-key="${k}"]`).forEach((el) => el.classList.remove('hold'));
  hold.filter((h) => !h.startsWith('card:') && !h.startsWith('nob:')).forEach(reveal);
  if (refillId) {
    await fly(cardBack(refillTier), centered(deckFrom, 128, 164), R('card:' + refillId), { dur: 560, arc: 30 });
    reveal('card:' + refillId);
  }
  const gained = np.score - pp.score;
  if (e.noble) {
    const dest = R(`nob:${s}:${e.noble}`);
    SFX.patron();
    banner(`${esc(THEME.patrons[e.noble].name)} visits ${esc(s === S.you ? 'you' : ownName(s))}!`, '+3 points', 'noble');
    await fly(nobleStr, nobleFrom, dest, { dur: 900, arc: 90, rot: 4 });
    reveal(`nob:${s}:${e.noble}`);
    const c = dest ? { x: dest.x + dest.w / 2, y: dest.y + dest.h / 2 } : { x: 900, y: 300 };
    confetti(c.x, c.y, 120, 1.2);
  }
  reveal(`nob:${s}:${e.noble}`);
  if (gained > 0) { pop('+' + gained, R(`score:${s}`), e.noble ? 'gain big' : 'gain'); bump($(`[data-key="score:${s}"]`)); bump($(`[data-key="mk:${s}"]`)); }
  if (e.noble) await sleep(dur(400));
  settle(prev);
}

// ---------- celebration (confetti-celebrate skill) ----------
function onCongrats(m) {
  const streamers = m.n % 2 === 0;
  celebrate({ seed: m.n, ribbons: streamers, sound: soundOn ? (streamers ? '/confetti-pop-sound-effect.mp3' : '/confetti-pop.mp3') : null });
  const btn = $('#cheerBtn');
  if (!btn) return;
  btn.querySelector('.celebrate-count')?.remove();
  const count = Object.assign(document.createElement('span'), { className: 'celebrate-count', textContent: '×' + m.n });
  btn.append(count);
  setTimeout(() => count.remove(), 2000);
}
function celebrate({ seed = 0, ribbons = true, sound, colors = ['#e3a91f', '#c8381a', '#2a9b4f', '#1f78d1', '#dfeaf3'] } = {}) {
  if (sound) { const a = new Audio(sound); a.volume = 0.2; a.play().catch(() => {}); }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const width = innerWidth, height = innerHeight;
  const layer = document.createElement('div');
  layer.className = 'celebrate-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement('i');
    const leavesEarly = i % 4 === 0, direction = i % 8 === 0 ? -1 : 1;
    const origin = leavesEarly ? width * (direction < 0 ? 0.1 : 0.9) : Math.random() * width;
    const drift = leavesEarly ? direction * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    flake.style.background = colors[(i + seed) % colors.length];
    layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => {
      const p = f / 20;
      const x = origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase);
      const y = height * (leavesEarly ? 0.77 : 1.07) * p;
      return { transform: `translate(${x}px,${y}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 };
    });
    flake.animate(frames, { duration: leavesEarly ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: 'both' })
      .finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement('canvas'), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext('2d');
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = 'round'; ink.lineJoin = 'round';
      layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => {
        const left = (i + seed) % 2 === 0;
        return { x: left ? -8 : width + 8, y: height * (0.48 + Math.random() * 0.3), vx: (left ? 1 : -1) * Math.min(width, 950) * (0.36 + Math.random() * 0.45), vy: -height * (0.46 + Math.random() * 0.47), phase: Math.random() * Math.PI * 2, thickness: 2 + Math.random() * 3, points: [] };
      });
      const start = performance.now();
      let previous = start;
      const frame = (now) => {
        const age = (now - start) / 1000;
        if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, 0.05);
        previous = now;
        ink.clearRect(0, 0, width, height);
        ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * 0.026;
          if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * 0.7) * dt;
          r.vy += (height * 0.64 - r.vy * 0.36) * dt;
          r.x += r.vx * dt; r.y += r.vy * dt;
          r.points.unshift({ x: r.x, y: r.y, time: age });
          while (r.points.at(-1)?.time < age - 0.36) r.points.pop();
          ink.strokeStyle = colors[i % colors.length]; ink.lineWidth = r.thickness;
          ink.beginPath();
          r.points.forEach((pt, j) => { const curl = Math.sin(time * 9 - j * 0.5 + r.phase) * Math.min(j * 1.3, 13); if (j === 0) ink.moveTo(pt.x, pt.y); else ink.lineTo(pt.x + curl, pt.y + curl * 0.4); });
          ink.stroke();
        });
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
  setTimeout(() => layer.remove(), 4250);
}

// ---------- toasts and modal ----------
function toast(html) {
  const el = document.createElement('div');
  el.className = 'toast'; el.innerHTML = html;
  $('#toasts').append(el);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 3600);
}
function openModal(html) { $('#modalCard').innerHTML = html; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; }
$('#modal').onclick = (e) => {
  if (e.target === $('#modal') || e.target.closest('[data-close]')) return closeModal();
  if (e.target.closest('[data-reload]')) return location.reload();
  if (e.target.closest('[data-leave]')) {
    leaving = true;
    if (S && S.phase !== 'play') { send({ type: 'leave' }); localStorage.removeItem(seatKey(room)); }
    setTimeout(() => { location.href = '/'; }, 120);
    return;
  }
  const k = e.target.closest('[data-kick]');
  if (k) { send({ type: 'kick', seat: +k.dataset.kick }); closeModal(); }
};
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); if (ui.talk) { ui.talk = false; renderTalk(); } } });
function rulesHTML() {
  return `<h2>How to play</h2>
    <p>You run a bar. Collect bottles of spirits, mix them into cocktails, and win over patrons. The first bar to reach 15 points triggers last call: the round finishes so everyone has the same number of turns, then the highest score wins. Ties go to the bar with fewer drinks.</p>
    <h3>On your turn, do one thing</h3>
    <ul>
      <li><b>Take 3 different spirits</b> from the bar.</li>
      <li><b>Take 2 of the same spirit</b>, only if that pile has 4 or more.</li>
      <li><b>Reserve a drink</b> from the menu, or the top of a tier deck blind. You also take one Bitters, the wild bottle. You can hold 3 reserved drinks; only you can see blind ones.</li>
      <li><b>Mix a drink</b> from the menu or your reserved drinks by paying its cost in bottles. Bitters pays for any spirit.</li>
    </ul>
    <h3>Your bar</h3>
    <p>Every drink you mix adds one bottle of its spirit to your bar for good, shown on its top-right badge. Each one counts as a free bottle of that spirit on every later drink. Points sit in the top-left corner.</p>
    <p>You may hold 10 bottles. Take more and you return the extra before your turn ends.</p>
    <h3>Patrons</h3>
    <p>A patron visits at the end of your turn when your bar shows the bottles they ask for. Each is worth 3 points. If several qualify, you choose one.</p>
    <h3>Spirits</h3>
    <div class="spiritkey">${TOKENS.map((c) => `<span>${coin(c, 'sm')}<b>${esc(THEME.spirits[c].name)}</b><small>${esc(THEME.spirits[c].bottle)}</small></span>`).join('')}</div>
    <p>Hover a drink for its recipe.</p>
    <div class="foot"><button class="btn primary" data-close>Got it</button></div>`;
}

// ---------- boot ----------
async function boot() {
  await loadTheme();
  fx.speed = Number(params.get('speed') ?? 1) || 1;
  fxInit($('#stage'), $('#fxlayer'), $('#fxc'));
  wireTable();
  syncSound();
  $('#heroFan').innerHTML = HERO.map((d, i) => `<div class="fc f${i}">${cardHtml(d)}</div>`).join('');
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $('#nameInput').value = localStorage.getItem('splendor-name') || '';
  $('#codeInput').value = room;
  syncEntry();
  render();
  ($('#nameInput').value && invited ? $('#seatBtn') : $('#nameInput')).focus();
}
window.__bar = { get S() { return S; }, get busy() { return playing || queue.length > 0; }, set speed(v) { fx.speed = v; }, move };
boot();
