/* The Great Dalmuti client: the room connection, landing and lobby (boardgame-site-ui), and the court table.
   The server holds the rules; this page draws the latest state and animates the difference from the last one. */
import { cardSvg, backSvg, hatSvg, avatarSvg, crestSvg, medalSvg, RANK_NAMES, CLASS_KEY, CLASS_COLOR } from './art.js';
import { celebrate, POP, POP_STREAMERS } from './celebrate.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage may be blocked */ } }, del: (k) => { try { localStorage.removeItem(k); } catch { /* storage may be blocked */ } } };
const KEY = { seat: (code) => 'dalmuti-seat-' + code, name: 'dalmuti-name', last: 'dalmuti-last', theme: 'dalmuti-theme', sound: 'dalmuti-sound', auto: 'dalmuti-autopass' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const pluralName = (nm) => (/s$/.test(nm) ? nm + 'es' : nm + 's');
const rankName = (r, n = 1) => (r === 13 ? (n === 1 ? 'Jester' : 'Jesters') : r === 12 ? 'Peasants' : n === 1 ? RANK_NAMES[r] : pluralName(RANK_NAMES[r]));
const setName = (t) => (t.rank === 13 ? (t.n === 1 ? 'a Jester' : 'two Jesters') : `${t.n === 1 ? 'one ' + RANK_NAMES[t.rank] : t.n + ' ' + rankName(t.rank, t.n)}${t.jesters ? ' (with ' + (t.jesters === 1 ? 'a Jester' : 'both Jesters') + ')' : ''}`);

/* ---------- state ---------- */
let S = null, prevS = null, first = true, lastNudge = 0, screen = null, pending = false, taxKey = '';
let dealAnim = false, sel = new Set(), handKey = '', autoSent = -1, soundOn = store.get(KEY.sound) !== 'off', autoPass = store.get(KEY.auto) !== 'off', nudgeShown = null, overDone = false;
window.__dm = { get S() { return S; }, send: (a) => send(a), drop: () => ws?.close() };

/* ---------- sound: a small synthesised set, no files ---------- */
let actx = null;
const ac = () => (actx ??= new (window.AudioContext || window.webkitAudioContext)());
function tone(freq, { at = 0, dur = 0.2, type = 'sine', gain = 0.12, slide = 0 } = {}) {
  const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
function noise({ at = 0, dur = 0.07, gain = 0.2, freq = 2600 } = {}) {
  const c = ac(), t = c.currentTime + at, len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination); src.start(t);
}
const SOUNDS = {
  deal() { for (let i = 0; i < 9; i++) noise({ at: i * 0.09, dur: 0.05, gain: 0.16, freq: 2200 + (i % 3) * 500 }); },
  play(n = 1) { for (let i = 0; i < Math.min(n, 4); i++) { noise({ at: i * 0.06, dur: 0.06, gain: 0.26, freq: 1800 }); tone(220, { at: i * 0.06, dur: 0.1, type: 'triangle', gain: 0.07, slide: -60 }); } },
  pass() { tone(196, { dur: 0.16, type: 'triangle', gain: 0.08, slide: -40 }); },
  sweep() { noise({ dur: 0.35, gain: 0.14, freq: 900 }); },
  turn() { tone(784, { dur: 0.14, gain: 0.08 }); tone(1047, { at: 0.1, dur: 0.22, gain: 0.08 }); },
  coin() { [0, 0.08, 0.16].forEach((t, i) => { tone(1568 + i * 160, { at: t, dur: 0.18, type: 'triangle', gain: 0.07 }); noise({ at: t, dur: 0.04, gain: 0.12, freq: 4200 }); }); },
  revolt() { tone(130, { dur: 0.9, type: 'sawtooth', gain: 0.1, slide: 40 }); tone(196, { at: 0.1, dur: 0.9, type: 'sawtooth', gain: 0.08, slide: 60 }); noise({ dur: 0.5, gain: 0.2, freq: 300 }); },
  out() { [523, 659, 784].forEach((f, i) => tone(f, { at: i * 0.09, dur: 0.4, type: 'triangle', gain: 0.09 })); },
  bell() { [0, 0.2].forEach((s) => { tone(1046, { at: s, dur: 0.5, gain: 0.16 }); tone(1568, { at: s + 0.01, dur: 0.45, gain: 0.08 }); }); },
  fanfare() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { at: i * 0.12, dur: 0.7, type: 'triangle', gain: 0.12 })); },
};
function sfx(name, ...a) { if (!soundOn) return; try { if (ac().state === 'suspended') actx.resume(); SOUNDS[name]?.(...a); } catch { /* audio unavailable */ } }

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
    else if (m.type === 'congrats') onCheer(m);
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    setConn(false);
    if (e.code === 4001) { notice('This seat was opened in another tab. Reload to play here.'); return; }
    if (e.code === 4002 || e.code === 4003) { store.del(KEY.seat(room)); location.href = '/'; return; }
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
function send(a) { if (ws?.readyState === 1) { ws.send(JSON.stringify(a)); return true; } pending = false; notice('Reconnecting…'); return false; }
function onError(message) {
  pending = false;
  if (screen === 'lobby') $('#lobbyErr').textContent = message; else notice(message);
  if (S) renderDock();
}

/* ---------- notices (bottom right) ---------- */
function notice(text, cls = '', ms = 4200) {
  const el = document.createElement('div'); el.className = 'notice ' + cls; el.innerHTML = text;
  $('#notices').append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 420); }, ms);
}
function banner(title, sub) {
  const el = $('#bannerPop'); el.hidden = true; void el.offsetWidth;
  el.innerHTML = `<b>${esc(title)}</b><span>${esc(sub)}</span>`; el.hidden = false;
  clearTimeout(banner.t); banner.t = setTimeout(() => { el.hidden = true; }, 3500);
}

/* ---------- screens ---------- */
function show(id) {
  if (screen === id) return;
  screen = id; document.body.dataset.screen = id;
  for (const k of ['home', 'lobby', 'table']) $('#' + k).hidden = k !== id;
  $('#roomCodeText').textContent = room;
  if (id !== 'table') $('#chips').innerHTML = '';
}

/* ---------- landing ---------- */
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
    $('#entry').dataset.tab = 'join';
    $('#entryTabs').hidden = true; $('#codeField').hidden = true; $('#lockedCode').hidden = false; $('#lockedCodeText').textContent = room;
    $('#inviteTitle').hidden = false; $('#newRoomLink').hidden = false; $('#entryBtn').textContent = 'Join room';
    $('#roomCodeText').textContent = room;
    ($('#nameInput').value.trim() ? $('#entryBtn') : $('#nameInput')).focus();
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
  if (!name) { err.textContent = 'Pick a name for the court.'; $('#nameInput').focus(); return; }
  if (join && code.length !== 4) { err.textContent = 'Room codes are 4 letters.'; $('#codeInput').focus(); return; }
  store.set(KEY.name, name); err.textContent = '';
  const btn = $('#entryBtn'), label = btn.textContent; btn.disabled = true; btn.textContent = join ? 'Joining…' : 'Creating…';
  try { enter(await post(join ? `/api/${code}/join` : '/api/create', { name })); }
  catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = label; }
});
function renderHero() {
  $('#hero').innerHTML = [1, 9, 13, 12].map((r, i) => cardSvg(r, { cls: 'h' + i })).join('') + `<div class="hats">${['gd', 'ld', 'm', 'lp', 'gp'].map((k) => hatSvg(k)).join('')}</div>`;
  $('#brandMark').innerHTML = crestSvg();
}

/* ---------- lobby ---------- */
function ruleRow(title, blurb, control) { return `<div class="rule"><div><b>${title}</b><small>${blurb}</small></div>${control}</div>`; }
const toggle = (key, on, host) => `<button class="switch" type="button" role="switch" aria-checked="${on}" data-opt="${key}" ${host ? '' : 'disabled'} aria-label="${key}"></button>`;
function renderLobby() {
  const host = S.you === S.host, n = S.players.length, o = S.opts;
  $('#lobbyCode').textContent = S.code; $('#shareLink').value = inviteUrl(S.code);
  $('#seatCount').innerHTML = `<small>${n} of ${S.maxPlayers}, needs ${S.minPlayers} to start</small>`;
  const rows = S.players.map((p, i) => `<li class="seat${p.online ? '' : ' away'}" style="--pc:${CLASS_COLOR.gd}">${avatarSvg('m', p.name).replace('class="avatar"', 'class="avatar" style="width:30px;height:34px"')}<span><b>${esc(p.name)}${i === S.you ? ' <em>(you)</em>' : ''}</b><small>${p.bot ? 'Bot' : p.online ? 'Online' : 'Away'}</small></span>${i === S.host ? '<span class="tag host">Host</span>' : ''}${p.bot ? `<span class="tag">bot � ${p.level}</span>` : `<i class="presence${p.online ? ' on' : ''}" aria-label="${p.online ? 'Online' : 'Away'}"></i>`}${host && i !== S.you ? `<button class="link-btn" data-kick="${i}" type="button">Remove</button>` : ''}</li>`);
  for (let i = n; i < Math.min(S.maxPlayers, Math.max(S.minPlayers, n + 1)); i++) rows.push(`<li class="seat open"><span><b>Open seat</b><small>${i < S.minPlayers ? 'Needed to start' : 'Optional'}</small></span></li>`);
  $('#seatList').innerHTML = rows.join('');
  $('#botBar').hidden = !host;
  for (const b of document.querySelectorAll('[data-addbot]')) b.disabled = n >= S.maxPlayers;
  const hr = [];
  if (n <= 5) hr.push(ruleRow('Stripped deck', 'Four players drop the Peasants and Stonecutters (57 cards). Five drop the Peasants (68 cards).', toggle('stripped', o.stripped, host)));
  hr.push(ruleRow('First deal revolution', 'No taxes on the first hand. A Greater Peon with both Jesters can still call a greater revolution.', toggle('firstRevolution', o.firstRevolution, host)));
  hr.push(ruleRow('Scoring', 'After each hand, 1 point for every player you beat going out. Highest total wins.', toggle('scoring', o.scoring, host)));
  if (o.scoring) hr.push(ruleRow('Hands to play', 'The game ends after this many hands.', `<div class="segmented" role="group" aria-label="Hands to play">${[3, 5, 10, 15, 20].map((k) => `<button type="button" data-hands="${k}" aria-pressed="${k === o.hands}" ${host ? '' : 'disabled'}>${k}</button>`).join('')}</div>`));
  else hr.push(`<p class="lobby-note" style="margin:8px 0 0">Without scoring the game runs until the host ends it between hands.</p>`);
  if (n >= 6) hr.push(ruleRow('Merchant exchange', 'During taxes the highest Merchant may swap one card, blind, with another Merchant.', toggle('exchange', o.exchange, host)));
  $('#ruleList').innerHTML = hr.join('');
  $('#startBtn').hidden = !host; $('#startBtn').disabled = n < S.minPlayers;
  $('#lobbyNote').textContent = host ? (n < S.minPlayers ? `Waiting for ${S.minPlayers - n} more player${S.minPlayers - n > 1 ? 's' : ''}. Share the invite link or add bots.` : 'The Greater Dalmuti is decided by a draw. Start when everyone is here.') : 'Waiting for the host to start.';
  $('#lobbyErr').textContent = '';
}
$('#ruleList').addEventListener('click', (e) => {
  const sw = e.target.closest('[data-opt]'), h = e.target.closest('[data-hands]');
  if (sw && !sw.disabled) send({ type: 'opts', opts: { [sw.dataset.opt]: sw.getAttribute('aria-checked') !== 'true' } });
  if (h && !h.disabled) send({ type: 'opts', opts: { hands: Number(h.dataset.hands) } });
});
$('#seatList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-kick]'); if (!b) return;
  const i = Number(b.dataset.kick), p = S.players[i];
  if (confirm(`Remove ${p.name} from the table?`)) send({ type: 'kick', seat: i });
});
$('#botBar').addEventListener('click', (e) => { const b = e.target.closest('[data-addbot]'); if (b && !b.disabled) send({ type: 'addBot', level: b.dataset.addbot }); });
$('#startBtn').addEventListener('click', () => send({ type: 'start' }));
async function copyInvite(btn) {
  const url = inviteUrl(room), span = btn.querySelector('span') ?? btn, old = span.textContent;
  try { await navigator.clipboard.writeText(url); span.textContent = 'Copied!'; setTimeout(() => { span.textContent = old; }, 1500); notice('Invite link copied.'); }
  catch { $('#shareLink')?.select(); notice('Copy the invite link from your address bar.'); }
}
$('#shareCopy').addEventListener('click', (e) => copyInvite(e.currentTarget));
$('#copyBtn').addEventListener('click', (e) => copyInvite(e.currentTarget));
$('#leaveBtn').addEventListener('click', (e) => {
  if (screen === 'lobby' && S && S.players.filter((p) => !p.bot).length > 1) { e.preventDefault(); send({ type: 'leave' }); store.del(KEY.seat(room)); setTimeout(() => { location.href = '/'; }, 200); }
});

/* ---------- banner tools ---------- */
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'; store.set(KEY.theme, dark ? 'dark' : 'light');
  $('#themeBtn').setAttribute('aria-pressed', dark); $('#themeBtn').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
}
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme !== 'dark');
function syncSound() { $('#soundBtn').setAttribute('aria-pressed', soundOn); $('#soundBtn').setAttribute('aria-label', soundOn ? 'Mute game sounds' : 'Enable game sounds'); }
$('#soundBtn').onclick = () => { soundOn = !soundOn; store.set(KEY.sound, soundOn ? 'on' : 'off'); syncSound(); if (soundOn) sfx('turn'); };
$('#rulesBtn').onclick = () => $('#rules').showModal();
$('#rulesClose').onclick = () => $('#rules').close();

/* ---------- derived helpers ---------- */
const count = (hand, r) => hand.reduce((k, c) => k + (c === r ? 1 : 0), 0);
const me = () => S.you;
const myTurn = () => S.phase === 'play' && S.turn === S.you;
const cls = (p) => (p.cls ? CLASS_KEY[p.cls] : 'm');
// Can this hand top the table at all?
function canTop(hand, t) {
  if (!t) return true;
  const jest = count(hand, 13);
  for (let r = 1; r < t.rank && r <= 12; r++) { const have = count(hand, r); if (have >= 1 && have + Math.min(jest, 2) >= t.n) return true; }
  return false;
}
function curPlay() {
  const hand = S.myHand, ranks = new Set(), jest = [...sel].filter((i) => hand[i] === 13).length;
  for (const i of sel) if (hand[i] !== 13) ranks.add(hand[i]);
  if (ranks.size > 1) return null;
  const natural = sel.size - jest;
  if (!sel.size) return null;
  if (natural === 0) return { rank: 13, natural: 0, jesters: jest };
  return { rank: [...ranks][0], natural, jesters: jest };
}
function playError(p) {
  if (!p) return sel.size ? 'A set is one rank, with Jesters standing in.' : '';
  const n = p.natural + p.jesters, t = S.table;
  if (t) { if (n !== t.n) return `Play exactly ${plural(t.n, 'card')} to top this.`; if (p.rank >= t.rank) return 'That does not outrank the cards on the table.'; }
  return '';
}

/* ---------- state in ---------- */
function onState(N) {
  const P = S; prevS = P; S = N;
  const fresh = !P || P.phase !== N.phase || P.hand !== N.hand || P.dealSeq !== N.dealSeq || P.taxSeq !== N.taxSeq;
  if (N.phase === 'lobby') { show('lobby'); renderLobby(); first = false; return; }
  show('table'); document.body.classList.toggle('still', !fresh);
  const key = N.myHand.join(',') + '|' + N.dealSeq; if (key !== handKey) { sel = new Set(); handKey = key; }
  pending = false; dealAnim = !!P && P.dealSeq !== N.dealSeq && N.phase !== 'deal';
  const rects = ringRects();
  renderTable(P);
  flip(rects);
  if (P && P.phase !== 'lobby') animate(P);
  dealAnim = false;
  if (N.nudge && N.nudge.id !== lastNudge && !first) onNudge(N.nudge);
  lastNudge = N.nudge?.id ?? 0;
  first = false;
}

/* ---------- table rendering ---------- */
const ringPos = (k, n, m) => {
  const th = Math.PI / 2 + ((k - m + n) % n) * 2 * Math.PI / n, cw = $('#court').clientWidth || 900, pw = innerWidth < 640 ? 96 : innerWidth <= 1000 ? 112 : 138;
  return [50 + Math.min(42.5, 50 - (pw / 2 + 6) / cw * 100) * Math.cos(th), 50 + 41 * Math.sin(th)];
};
function passedSeats() {
  if (S.phase !== 'play' || !S.table || S.lastBy == null) return new Set();
  const out = new Set(), n = S.n;
  for (let k = 1; k < n; k++) { const i = (S.lastBy + k) % n; if (i === S.turn) break; if (S.players[i].cards > 0) out.add(i); }
  return out;
}
function plaque(p, i, passed) {
  const m = Math.max(0, S.you), [x, y] = ringPos(i, S.n, m), key = cls(p), turn = S.phase === 'play' && S.turn === i;
  const waiting = S.waiting.includes(i) && S.phase !== 'play';
  const out = S.phase === 'play' && p.out;
  const cnt = S.phase === 'play' || S.phase === 'tax' || S.phase === 'revolution' ? `<span class="cnt" title="${p.cards} cards left">${backSvg()}${p.cards}</span>` : '';
  const ev = S.event, bub = S.phase === 'play' && ev?.type === 'pass' && ev.seat === i && prevS?.seq !== S.seq ? '<span class="bubble">Pass</span>' : passed.has(i) ? '<span class="bubble stay">Pass</span>' : '';
  return `<div class="pl${i === S.you ? ' me' : ''}${turn || waiting ? ' turn' : ''}${p.online ? '' : ' away'}${out ? ' out' : ''}" data-seat="${i}" data-name="${esc(p.name)}" style="left:${x}%;top:${y}%;--pc:${CLASS_COLOR[key]}">${avatarSvg(key, p.name)}<b title="${esc(p.name)}">${esc(p.name)}${i === S.you ? ' (you)' : ''}</b><small>${esc(p.cls ?? '')}</small><div class="meta">${cnt}${S.opts.scoring ? `<span class="pts" title="Points">${p.score} pt${p.score === 1 ? '' : 's'}</span>` : ''}</div>${out ? medalSvg(p.out) : ''}${bub}</div>`;
}
function renderTable(P) {
  const passed = passedSeats();
  $('#ring').innerHTML = S.players.map((p, i) => plaque(p, i, passed)).join('');
  renderChips(); renderCentre(P); renderSide(); renderDock();
}
function renderChips() {
  const o = S.opts, hands = o.scoring ? `Hand ${S.hand} of ${o.hands}` : `Hand ${S.hand}`;
  const cls = S.you >= 0 ? S.players[S.you].cls : null;
  $('#chips').innerHTML = `<span class="chip">${hands}</span>${S.deckSize ? `<span class="chip">${S.deckSize} cards</span>` : ''}${cls ? `<span class="chip">You: ${esc(cls)}</span>` : '<span class="chip">Joining as Merchant</span>'}`;
}
function ringRects() {
  const m = new Map();
  document.querySelectorAll('#ring .pl').forEach((el) => m.set(el.dataset.name, el.getBoundingClientRect()));
  return m;
}
function flip(prev) {
  if (REDUCED || !prev.size) return;
  document.querySelectorAll('#ring .pl').forEach((el) => {
    const a = prev.get(el.dataset.name); if (!a) return;
    const b = el.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
    if (Math.abs(dx) + Math.abs(dy) < 6) return;
    el.animate([{ transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`, zIndex: 9 }, { transform: 'translate(-50%, -50%)', zIndex: 9 }], { duration: 900, easing: 'cubic-bezier(.3,.9,.3,1)' });
  });
}

/* centre panels */
function setHtml(t) {
  const set = [];
  for (let i = 0; i < t.natural; i++) set.push(cardSvg(t.rank));
  for (let i = 0; i < t.jesters; i++) set.push(cardSvg(13, { cls: t.rank === 13 ? '' : 'wild' }));
  return set.join('');
}
function renderCentre() {
  const c = $('#centre'), pl = S.players;
  let h = '';
  if (S.phase === 'play') {
    const t = S.table;
    if (t) h = `<div><div class="set n${Math.min(t.n, 3)}" id="set">${setHtml(t)}</div><div class="set-label">${esc(pl[t.seat].name)} plays ${esc(setName(t))}<small>${S.turn === S.you ? 'Top it, or pass.' : `Waiting on ${esc(pl[S.turn].name)}`}</small></div></div>`;
    else h = `<div class="empty-table">${esc(pl[S.turn].name)} has the lead<small>${S.turn === S.you ? 'Play a set of any rank.' : 'The table is clear.'}</small></div>`;
  } else if (S.phase === 'deal') h = dealPanel();
  else if (S.phase === 'revolution') h = revoPanel();
  else if (S.phase === 'tax') h = taxPanel();
  else if (S.phase === 'over') h = finalPanel();
  c.innerHTML = h;
}
function ledgerHtml() {
  const r = S.results; if (!r) return '';
  return `<div class="ledger${r.order.length > 4 ? ' cols' : ''}">${r.order.map((o, k) => { const i = S.players.findIndex((p) => p.name === o.name), p = S.players[i]; return `<div class="lr" style="animation-delay:${k * 80}ms">${medalSvg(k + 1)}${hatSvg(cls(p ?? {}))}<b>${esc(o.name)}</b><span class="to">${p ? esc(p.cls) : ''}</span><span class="p">${S.opts.scoring ? '+' + o.points : ''}</span></div>`; }).join('')}</div>`;
}
function dealPanel() {
  const pl = S.players, n = S.n, gp = pl[n - 1], iGp = S.you === n - 1;
  let h = '<div class="cpanel">';
  if (S.hand === 1 && S.draw) {
    h += `<h2>The Draw</h2><p>Everyone drew a card. Best card sits highest; Jesters are worst.</p><div class="draw">${S.draw.rounds.map((r, ri) => (ri ? `<span class="redraw">Tie, draw again</span>` : '') + r.map((x, k) => `<figure style="animation-delay:${(ri * 3 + k) * 90}ms">${cardSvg(x.card)}<figcaption>${esc(pl[x.seat].name)}</figcaption></figure>`).join('')).join('')}</div>`;
  } else h += `<h2>Hand ${S.results?.hand ?? S.hand - 1} is done</h2>${ledgerHtml()}`;
  if (S.placing) {
    const gd = S.you === 0;
    h += `<p><b>${esc(S.placing.name)}</b> has arrived and will sit among the Merchants.</p>`;
    h += gd ? `<div class="row">${S.placing.options.map((i) => `<button class="primary small" data-place="${i}">Between ${esc(pl[i - 1].name)} and ${esc(pl[i].name)}</button>`).join('')}</div>` : `<p>Waiting for ${esc(pl[0].name)} (Greater Dalmuti) to choose the seat.</p>`;
  } else {
    h += iGp ? `<p>You are the Greater Peon. Shuffle and deal.</p><div class="row"><button class="primary big" data-deal>Shuffle and deal</button></div>` : `<p>Waiting for ${esc(gp.name)} (Greater Peon) to shuffle and deal.</p>`;
    if (S.you === S.host) h += `<div class="row"><button class="secondary" data-finish>${S.opts.scoring ? 'End the game now' : 'Finish the game'}</button></div>`;
  }
  return h + '</div>';
}
function revoPanel() {
  const holder = S.players[S.revo];
  if (S.revo === S.you) return `<div class="cpanel"><h2>Both Jesters!</h2><p>You were dealt both Jesters. Call a revolution and nobody pays taxes${S.you === S.n - 1 ? '. As the Greater Peon, this is a <b>greater revolution</b>: every seat swaps with its opposite.' : '.'}</p><div class="row"><button class="primary big" data-revo="1">Call the revolution</button><button class="secondary" data-revo="0">Keep quiet</button></div></div>`;
  return `<div class="cpanel"><h2>The court holds its breath</h2><p>${esc(holder.name)} may call a revolution.</p></div>`;
}
function taxPanel() {
  const pl = S.players, t = S.tax;
  const rows = t.pairs.map((p) => {
    const a = pl[p.from], b = pl[p.to], slots = Array.from({ length: p.n }, () => `<span class="slot${p.chosen ? ' filled' : ''}">${p.chosen ? backSvg() : ''}</span>`).join('');
    return `<div class="tx${p.chosen ? ' done' : ''}"><div class="who">${avatarSvg(cls(a), a.name)}<b>${esc(a.name)}</b><small>${esc(a.cls)}</small></div><div class="mid"><div class="slots">${slots}</div><span class="arrow">${p.chosen ? '➜' : '…'}</span><span>${p.chosen ? 'chosen' : `gives any ${p.n}`}</span></div><div class="who">${avatarSvg(cls(b), b.name)}<b>${esc(b.name)}</b><small>${esc(b.cls)}</small></div></div>`;
  }).join('');
  const mer = t.merchant ? `<p style="font-size:14px;margin:4px 0 0">${t.merchant.done ? 'Merchant exchange settled.' : `<b>${esc(pl[t.merchant.from].name)}</b> may swap one card, blind, with another Merchant.`}</p>` : '';
  return `<div class="cpanel"><h2>Tax time</h2><p style="font-size:14px">The Peons hand over their best cards. The Dalmutis give back any they like.</p><div class="tax">${rows}</div>${mer}</div>`;
}
function finalPanel() {
  const f = S.final, win = f.winners, names = win;
  const rows = f.order.map((o, k) => `<div class="lr${win.includes(o.name) ? ' win' : ''}">${medalSvg(k + 1)}<b>${esc(o.name)}</b><span class="p" style="color:var(--gold);font-weight:700">${S.opts.scoring ? o.total + ' pts' : ''}</span></div>`).join('');
  return `<div class="cpanel"><h2>${esc(names.join(' and '))} ${names.length > 1 ? 'share the crown' : 'wears the crown'}</h2><div class="final">${rows}</div><div class="row"><button class="primary cheer" data-cheer>Congratulate</button>${S.you === S.host ? '<button class="secondary" data-rematch>Back to the antechamber</button>' : ''}</div></div>`;
}
$('#centre').addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.deal !== undefined) send({ type: 'deal' });
  else if (t.dataset.revo !== undefined) send({ type: 'revolution', call: t.dataset.revo === '1' });
  else if (t.dataset.place) send({ type: 'place', index: Number(t.dataset.place) });
  else if (t.dataset.finish !== undefined) { if (confirm('End the game now and crown the leader?')) send({ type: 'finish' }); }
  else if (t.dataset.rematch !== undefined) send({ type: 'rematch' });
  else if (t.dataset.cheer !== undefined) send({ type: 'congrats' });
});

/* side panels */
function renderSide() {
  $('#ladder').innerHTML = `<h2 class="label">The court</h2><ol>${S.players.map((p, i) => `<li class="${i === S.you ? 'me' : ''}">${hatSvg(cls(p))}<span><b>${esc(p.name)}</b><small>${esc(p.cls ?? '')}</small></span><span class="pts">${S.opts.scoring ? p.score : ''}</span></li>`).join('')}</ol>${S.pending.length ? `<p style="margin:8px 0 0;font-size:13px;color:var(--muted)">Waiting to join: ${S.pending.map((p) => esc(p.name)).join(', ')}</p>` : ''}`;
  const log = $('#log'); log.innerHTML = S.log.map((l) => `<li>${esc(l)}</li>`).join(''); log.scrollTop = log.scrollHeight;
}

/* ---------- the dock: status, buttons and the hand ---------- */
function renderDock() {
  const status = $('#status'), actions = $('#actions'), you = S.you, pl = S.players;
  let st = '', sub = '', mine = false, acts = '';
  const taxMine = S.phase === 'tax' && S.tax.pairs.find((p) => p.from === you && !p.chosen);
  const merMine = S.phase === 'tax' && S.tax.merchant && S.tax.merchant.from === you && !S.tax.merchant.done;
  if (S.pendingYou) { st = 'You are in the queue.'; sub = 'You will be seated among the Merchants at the next deal.'; }
  else if (S.phase === 'play') {
    if (myTurn()) {
      mine = true; const t = S.table, p = curPlay(), err = playError(p), stuck = t && !canTop(S.myHand, t);
      st = t ? `Your turn. Top ${plural(t.n, 'card')} better than ${rankName(t.rank, t.n)}, or pass.` : 'Your lead. Play a set of one or more cards of the same rank.';
      sub = stuck ? 'You cannot top this set.' : sel.size && err ? err : 'Click cards to pick a set. Jesters stand in for any rank.';
      const ok = p && !err && !pending;
      acts += `<button class="primary" data-play ${ok ? '' : 'disabled'}>${ok ? `Play ${esc(setName({ ...p, n: p.natural + p.jesters }))}` : 'Play'}</button><button class="secondary" data-pass ${t && !pending ? '' : 'disabled'}>Pass</button>`;
      acts += `<label class="autoopt"><input type="checkbox" data-auto ${autoPass ? 'checked' : ''}> Auto-pass when stuck</label>`;
    } else if (S.turn >= 0 && you >= 0) {
      const p = pl[S.turn]; st = `${p.name}'s turn.`; sub = p.online ? '' : 'Away from the table. They will be passed automatically.';
      if (p.online && !p.bot) acts += nudgeBtn();
    }
  } else if (S.phase === 'tax') {
    if (taxMine) {
      mine = true; st = `Pay your tax. Choose ${plural(taxMine.n, 'card')} for ${pl[taxMine.to].name}.`; sub = `${pl[taxMine.to].name} gives you their best ${taxMine.n === 1 ? 'card' : 'cards'} in return.`;
      acts += `<button class="primary" data-tax="${taxMine.n}" ${sel.size === taxMine.n && !pending ? '' : 'disabled'}>Send ${sel.size}/${taxMine.n} to ${esc(pl[taxMine.to].name)}</button>`;
    } else if (merMine) {
      mine = true; st = 'Merchant exchange. Swap one card with another Merchant, blind.'; sub = 'Pick one card from your hand and a Merchant to swap with.';
      const others = pl.map((p, i) => [p, i]).filter(([, i]) => i >= 2 && i <= S.n - 3 && i !== you);
      acts += others.map(([p, i]) => `<button class="primary" data-swap="${i}" ${sel.size === 1 && !pending ? '' : 'disabled'}>Swap with ${esc(p.name)}</button>`).join('') + '<button class="secondary" data-swap="-1">Keep my cards</button>';
    } else { st = 'Taxes are being collected.'; sub = 'Waiting on ' + S.waiting.map((i) => pl[i].name).join(', ') + '.'; if (S.waiting.some((i) => i !== you && pl[i].online && !pl[i].bot)) acts += nudgeBtn(); }
  } else if (S.phase === 'revolution') { st = S.revo === you ? 'You hold both Jesters.' : `${pl[S.revo].name} may call a revolution.`; mine = S.revo === you; }
  else if (S.phase === 'deal') {
    const gp = pl[S.n - 1]; mine = S.placing ? you === 0 : you === S.n - 1;
    st = S.placing ? `${pl[0].name} picks a Merchant seat for ${S.placing.name}.` : you === S.n - 1 ? 'You are the Greater Peon. Deal the cards.' : `${gp.name} deals the next hand.`;
    if (!mine && S.waiting.some((i) => i !== you && pl[i].online && !pl[i].bot)) acts += nudgeBtn();
  } else if (S.phase === 'over') st = 'The game is over.';
  status.className = 'status' + (mine ? ' mine' : ''); status.innerHTML = `${esc(st)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
  actions.innerHTML = acts;
  renderHand();
  scheduleAutoPass();
}
function nudgeBtn() {
  const n = S.nudge, mineN = n && n.from === S.you && nudgeShown === n.id;
  const who = S.waiting.filter((i) => i !== S.you && S.players[i].online && !S.players[i].bot).map((i) => S.players[i].name);
  return `<button class="secondary nudgebtn" data-nudge title="Shake the player the table is waiting on"><svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/></svg>Nudge ${esc(who.join(', '))}${mineN ? `<span class="nudgecount">&times;${n.count}</span>` : ''}</button>`;
}
function renderHand() {
  const el = $('#hand'), hand = S.myHand, wrap = el.parentElement;
  if (!hand.length) { el.innerHTML = S.pendingYou ? '<div class="spectator">Watching until the next deal.</div>' : S.you >= 0 && S.phase !== 'play' && S.phase !== 'tax' && S.phase !== 'revolution' ? '<div class="spectator">Your hand appears at the next deal.</div>' : S.you >= 0 && S.phase === 'play' ? '<div class="spectator">You are out. Enjoy the rest of the hand.</div>' : ''; return; }
  const small = innerWidth < 640, cw = small ? 62 : 82, avail = Math.max(280, wrap.clientWidth - 24), c = hand.length;
  const gaps = hand.filter((r, i) => i && hand[i - 1] !== r).length;
  const step = c > 1 ? Math.min(cw + 6, Math.max(cw * 0.3, (avail - cw - 14 - gaps * 12) / (c - 1))) : cw;
  el.style.setProperty('--cw', cw + 'px'); el.style.setProperty('--ov', cw - step + 'px');
  const t = S.phase === 'play' && myTurn() ? S.table : null, jest = count(hand, 13);
  el.innerHTML = hand.map((r, i) => {
    const gap = i && hand[i - 1] !== r ? ' gap' : '';
    const dim = t && (r === 13 ? t.n === 1 : r >= t.rank || count(hand, r) + Math.min(jest, 2) < t.n) ? ' dim' : '';
    return `<button class="hcard${gap}${sel.has(i) ? ' sel' : ''}${dim}${dealAnim ? ' deal-in' : ''}" data-i="${i}" style="${dealAnim ? `animation-delay:${i * 45}ms` : ''}" aria-pressed="${sel.has(i)}" aria-label="${esc(RANK_NAMES[r])}${sel.has(i) ? ', selected' : ''}">${cardSvg(r)}</button>`;
  }).join('');
}
function pickCard(i) {
  const hand = S.myHand, r = hand[i];
  const taxMine = S.phase === 'tax' && S.tax.pairs.find((p) => p.from === S.you && !p.chosen);
  const merMine = S.phase === 'tax' && S.tax.merchant && S.tax.merchant.from === S.you && !S.tax.merchant.done;
  if (taxMine || merMine) {
    const cap = merMine ? 1 : taxMine.n;
    if (sel.has(i)) sel.delete(i); else { if (sel.size >= cap) sel.delete([...sel][0]); sel.add(i); }
  } else if (myTurn()) {
    const tb = S.table, naturals = [...sel].filter((k) => hand[k] !== 13);
    if (sel.has(i)) sel.delete(i);
    else if (r === 13) sel.add(i);
    else if (naturals.length && hand[naturals[0]] === r) sel.add(i);
    else {
      for (const k of [...sel]) sel.delete(k);
      if (tb) {
        // With a set on the table, tapping a rank fills the set: cards of that rank first, then Jesters.
        const of = (v) => hand.map((x, k) => [x, k]).filter(([x]) => x === v).map(([, k]) => k);
        const nat = of(r).slice(0, tb.n);
        nat.forEach((k) => sel.add(k));
        of(13).slice(0, Math.max(0, tb.n - nat.length)).forEach((k) => sel.add(k));
      } else sel.add(i);
    }
  } else return;
  renderDock();
}
$('#hand').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) pickCard(Number(b.dataset.i)); });
$('#actions').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.play !== undefined) { const p = curPlay(); if (p && !playError(p)) { pending = true; if (send({ type: 'play', ...p })) { sel = new Set(); sfx('play', p.natural + p.jesters); } renderDock(); } }
  else if (b.dataset.pass !== undefined) { pending = true; send({ type: 'pass' }); sfx('pass'); }
  else if (b.dataset.tax !== undefined) { pending = true; send({ type: 'tax', cards: [...sel].map((i) => S.myHand[i]) }); sel = new Set(); }
  else if (b.dataset.swap !== undefined) { const k = Number(b.dataset.swap); pending = true; send(k < 0 ? { type: 'exchange', target: null } : { type: 'exchange', target: k, card: S.myHand[[...sel][0]] }); sel = new Set(); }
  else if (b.dataset.nudge !== undefined) send({ type: 'nudge' });
});
$('#actions').addEventListener('change', (e) => { if (e.target.dataset.auto !== undefined) { autoPass = e.target.checked; store.set(KEY.auto, autoPass ? 'on' : 'off'); scheduleAutoPass(); } });
// Exchange targets are seat indices on the client; the server wants ids, so it resolves them from the seat.
function scheduleAutoPass() {
  if (!autoPass || !S || !myTurn() || !S.table || canTop(S.myHand, S.table) || autoSent === S.seq || pending) return;
  const seq = S.seq; autoSent = seq;
  setTimeout(() => { if (S && S.seq === seq && myTurn() && S.table) { pending = true; send({ type: 'pass' }); } }, 1300);
}

/* ---------- animation ---------- */
const plEl = (seatI) => document.querySelector(`#ring .pl[data-seat="${seatI}"]`);
const centreOf = (r, host) => { const h = host.getBoundingClientRect(); return [r.left + r.width / 2 - h.left, r.top + r.height / 2 - h.top]; };
function fly(cardHtml, from, to, { delay = 0, dur = 520, scale = [0.6, 1], rot = [-14, 0], fade = false, w = 60 } = {}) {
  if (REDUCED) return Promise.resolve();
  const fx = $('#fx'), el = document.createElement('div');
  el.className = 'flycard'; el.style.width = w + 'px'; el.style.height = w * 1.4 + 'px'; el.style.left = -w / 2 + 'px'; el.style.top = -w * 0.7 + 'px'; el.innerHTML = cardHtml; fx.append(el);
  const a = el.animate([
    { transform: `translate(${from[0]}px,${from[1]}px) scale(${scale[0]}) rotate(${rot[0]}deg)`, opacity: 1 },
    { transform: `translate(${to[0]}px,${to[1]}px) scale(${scale[1]}) rotate(${rot[1]}deg)`, opacity: fade ? 0 : 1 },
  ], { duration: dur, delay, easing: 'cubic-bezier(.25,.8,.3,1)', fill: 'both' });
  setTimeout(() => el.remove(), delay + dur + 400);
  return a.finished.then(() => el.remove(), () => el.remove());
}
function animate(P) {
  const fx = $('#fx'), ev = S.event;
  // A new deal: card backs fly from the Greater Peon to every seat.
  if (S.dealSeq !== P.dealSeq && S.phase !== 'deal') {
    sfx('deal');
    const from = centreOf(plEl(S.n - 1)?.getBoundingClientRect() ?? $('#court').getBoundingClientRect(), fx);
    const per = Math.min(5, Math.ceil((S.deckSize ?? 60) / S.n));
    for (let r = 0; r < per; r++) for (let i = 0; i < S.n; i++) { const e = plEl((i) % S.n); if (e) fly(backSvg(), from, centreOf(e.getBoundingClientRect(), fx), { delay: (r * S.n + i) * 38, dur: 420, fade: true, scale: [0.5, 0.4], w: 46 }); }
  }
  if (S.phase === 'revolution' && P.phase !== 'revolution') sfx('turn');
  // Revolutions arrive with the first frame of play.
  if (S.phase === 'play' && P.phase !== 'play' && S.revolution) {
    sfx('revolt');
    if (S.revolution === 'greater') banner('GREATER REVOLUTION!', 'Every seat swaps with its opposite. No taxes.');
    else if (S.revolution === 'revolution') banner('REVOLUTION!', 'Both Jesters in one hand. No taxes this hand.');
    else banner('FIRST DEAL REVOLUTION', 'No taxes on the first hand.');
  }
  if (S.phase === 'play' && S.taxSeq !== P.taxSeq && S.taxLog) showTax();
  if (S.seq !== P.seq && ev && S.phase !== 'tax') {
    if (ev.type === 'play') {
      sfx('play', ev.n);
      const src = plEl(ev.seat), cards = [...document.querySelectorAll('#set .card-svg')];
      if (src && !REDUCED) cards.forEach((c, k) => {
        const a = src.getBoundingClientRect(), b = c.getBoundingClientRect();
        c.animate([{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(.5) rotate(-24deg)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: k * 70, easing: 'cubic-bezier(.2,.9,.3,1.1)', fill: 'backwards' });
      });
      if (ev.out) { setTimeout(() => sfx('out'), 380); }
    } else if (ev.type === 'pass') {
      sfx('pass');
      if (ev.cleared && P.table) sweep(P.table);
    }
    if (ev.handEnd) { sfx('fanfare'); }
  }
  if (S.phase === 'over' && P.phase !== 'over' && !overDone) { overDone = true; setTimeout(() => { celebrate({ seed: 1, ribbons: true, sound: POP_STREAMERS }); sfx('fanfare'); }, 250); }
  if (S.phase !== 'over') overDone = false;
  if (myTurn() && !(P.phase === 'play' && P.turn === S.you)) sfx('turn');
}
// The round is over: the Greater Peon gathers the cards from the table.
function sweep(t) {
  const fx = $('#fx'), host = $('#centre'), from = centreOf(host.getBoundingClientRect(), fx), gp = plEl(S.n - 1), to = gp ? centreOf(gp.getBoundingClientRect(), fx) : from;
  sfx('sweep');
  for (let k = 0; k < t.n; k++) fly(cardSvg(k < t.natural ? t.rank : 13), [from[0] + (k - t.n / 2) * 20, from[1]], to, { delay: 450 + k * 50, dur: 620, scale: [1.2, 0.35], rot: [0, 25], fade: true, w: 66 });
  const gpEl = gp?.querySelector('b'); if (gpEl) gpEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 400, delay: 1000 });
}
// After taxes: show who paid what, with the cards sliding between the pair.
function showTax() {
  const court = $('#court'); court.querySelector('.taxfx')?.remove();
  const pl = S.players, log = S.taxLog, box = document.createElement('div'); box.className = 'taxfx';
  const lane = (cards, id) => `<div class="lane" id="${id}">${cards.map((r) => (r ? cardSvg(r) : backSvg())).join('')}</div>`;
  box.innerHTML = `<div class="cpanel"><h2>Taxes collected</h2><div class="flow">${log.map((e, i) => `<div class="pairrow"><div class="names"><small>${e.kind === 'merchant' ? 'Merchant swap' : e.kind === 'greater' ? 'Greater Dalmuti' : 'Lesser Dalmuti'}</small><b>${esc(pl[e.from].name)}</b></div><div style="display:grid;gap:2px">${lane(e.give, 'tg' + i)}${lane(e.back, 'tb' + i)}</div><div class="names" style="text-align:right"><small>${e.kind === 'merchant' ? 'Merchant' : e.kind === 'greater' ? 'Greater Peon' : 'Lesser Peon'}</small><b>${esc(pl[e.to].name)}</b></div></div>`).join('')}</div><button class="primary" type="button">On with the hand</button></div>`;
  court.append(box); sfx('coin');
  const close = () => { box.remove(); };
  box.querySelector('button').onclick = close; setTimeout(close, 9000);
  if (!REDUCED) log.forEach((e, i) => {
    [['tg' + i, 1], ['tb' + i, -1]].forEach(([id, dir]) => {
      const l = box.querySelector('#' + id), cs = [...l.children], w = l.getBoundingClientRect().width || 160;
      cs.forEach((c, k) => { const base = dir === 1 ? 6 + k * 44 : w - 44 - k * 44, end = dir === 1 ? w - 44 - k * 44 : 6 + k * 44; c.style.left = '0'; c.animate([{ transform: `translateX(${base}px)` }, { transform: `translateX(${base}px)`, offset: 0.25 }, { transform: `translateX(${end}px)` }], { duration: 1500, delay: k * 160, fill: 'both', easing: 'ease-in-out' }); });
    });
  });
  else box.querySelectorAll('.lane .card-svg').forEach((c, k) => { c.style.left = 6 + (k % 3) * 44 + 'px'; });
}

/* ---------- nudge and congratulations ---------- */
function onNudge(n) {
  const to = n.to.includes(S.you) ? 'you' : n.to.map((i) => S.players[i]?.name).join(', ');
  notice(`<b>${esc(S.players[n.from]?.name ?? 'Someone')}</b> nudged ${esc(to)}${n.count > 1 ? ` &times;${n.count}` : ''}.${n.to.includes(S.you) ? ' It is your move.' : ''}`, 'nudge-notice', n.to.includes(S.you) ? 6000 : 3200);
  n.to.forEach((i) => { const e = plEl(i); if (e) { e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); setTimeout(() => e.classList.remove('shake'), 700); } });
  if (n.to.includes(S.you)) { sfx('bell'); const t = $('#table'); t.classList.remove('shake-all'); void t.offsetWidth; t.classList.add('shake-all'); setTimeout(() => t.classList.remove('shake-all'), 700); }
  if (n.from === S.you) { nudgeShown = n.id; renderDock(); setTimeout(() => { nudgeShown = null; if (S) renderDock(); }, 2100); }
}
function onCheer(c) {
  const streamers = c.n % 2 === 0;
  celebrate({ seed: c.n, ribbons: streamers, sound: streamers ? POP_STREAMERS : POP });
  const btn = $('[data-cheer]'); if (!btn) return;
  btn.querySelector('.celebrate-count')?.remove();
  const badge = Object.assign(document.createElement('span'), { className: 'celebrate-count', textContent: '×' + c.n });
  btn.append(badge); setTimeout(() => badge.remove(), 2000);
}

/* ---------- boot ---------- */
(async function boot() {
  syncSound();
  setTheme(store.get(KEY.theme) !== 'light');
  renderHero();
  const token = room ? store.get(KEY.seat(room)) : null;
  if (room && token) {
    try { enter(await post(`/api/${room}/resume`, { token })); }
    catch { store.del(KEY.seat(room)); renderHome(); }
  } else renderHome();
  addEventListener('resize', () => { if (S && screen === 'table') renderHand(); });
  window.__dm.show = (state) => onState(state);
  window.__dm.ready = true;
})();
