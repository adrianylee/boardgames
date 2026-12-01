// The online shell: landing, invite join, lobby, and the socket driver that feeds the Night Shift table.
import {$, SETTINGS, refusal, settingRow, mountTable, setDriver, renderTable, resetTable, say} from './table.js';
import {TOOL_NOTICE} from './engine.js';
import {mountRules} from './rules.js';

const TINTS = ['#7dffa0', '#3fae78', '#4aa0b8', '#b89a4a', '#8a6fc4', '#4ab88a', '#c46f8a', '#6f8ac4', '#b8784a', '#8ab84a'];
const MAX_SEATS = 10, MIN_SEATS = 3;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const codeOf = v => String(v || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const invite = code => new URL('/?room=' + code, location.origin).href;

/* Seats: sessionStorage keeps one seat per tab, localStorage brings it back in a new tab or after a restart. */
const seatKey = code => 'the-gang-seat-' + code;
const store = {
  token: code => { try { return sessionStorage.getItem(seatKey(code)) ?? localStorage.getItem(seatKey(code)); } catch { return null; } },
  save(seat) { try { sessionStorage.setItem(seatKey(seat.code), seat.token); localStorage.setItem(seatKey(seat.code), seat.token); localStorage.setItem('the-gang-recent', seat.code); } catch {} },
  forget(code) { try { sessionStorage.removeItem(seatKey(code)); localStorage.removeItem(seatKey(code)); } catch {} },
  recent: () => { try { return localStorage.getItem('the-gang-recent'); } catch { return null; } },
  name: () => { try { return localStorage.getItem('the-gang-name') || ''; } catch { return ''; } },
  setName: name => { try { localStorage.setItem('the-gang-name', name); } catch {} },
};

let room = codeOf(new URLSearchParams(location.search).get('room'));
let seat = null, ws = null, S = null, lastEvent = null, leaving = false, retryTimer = 0, retries = 0, mode = 'create';

async function post(path, body) {
  const res = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || 'Request failed.'), {status: res.status});
  return data;
}

/* ---------- socket driver: the same method names as solo.js, so the table code is unchanged ---------- */
function send(action) {
  if (ws?.readyState !== WebSocket.OPEN) throw Error('Reconnecting to the room. Try again in a moment.');
  ws.send(JSON.stringify(action));
}
const driver = {
  get view() { return S; },
  send,
  ready: () => send({type: 'ready'}),
  claim: chip => send({type: 'claim', chip, exit: false}),
  release: chip => send({type: 'release', chip, exit: false}),
  claimExit: chip => send({type: 'claim', chip, exit: true}),
  releaseExit: chip => send({type: 'release', chip, exit: true}),
  reveal: tool => send({type: 'reveal', ...tool}),
  nextHeist: () => send({type: 'next-heist'}),
  restart: () => send({type: 'restart'}),
};

/* The server sends whole views, not actions. Recover the one action the table animates (keycard swipes, reveal zoom). */
function deriveEvent(a, b) {
  if (!a || !b.heist) return null;
  if (a.heist !== b.heist) return {type: a.heist ? 'next-heist' : 'start'};
  if (a.round === b.round) {
    for (const [key, exit] of [['chips', false], ['exits', true]]) {
      for (const c of b[key]) {
        const o = a[key].find(x => x.id === c.id);
        if (o && o.owner !== c.owner) return c.owner === null ? {type: 'release', chip: c.id, exit, by: o.owner} : {type: 'claim', chip: c.id, exit, by: c.owner};
      }
    }
  }
  const revealed = b.revealed.find(i => !a.revealed.includes(i));
  if (revealed !== undefined) return {type: 'reveal', by: revealed};
  const ready = b.ready.find(id => !a.ready.includes(id));
  if (ready) return {type: 'ready', by: b.players.findIndex(p => p.id === ready)};
  return null;
}

function onState(next) {
  const before = S;
  S = next;
  if (S.phase === 'lobby') { pendingKey = null; show('lobby'); renderLobby(); }
  else {
    if (!before || before.phase === 'lobby' || before.code !== S.code) { resetTable(); lastEvent = null; scrollTo(0, 0); }
    lastEvent = deriveEvent(before, S) ?? lastEvent;
    show('game');
    renderTable(S, lastEvent);
  }
  renderBanner();
}

function setConn(state, text) {
  $('conn').dataset.state = state;
  $('conn').title = text;
}
function connect() {
  clearTimeout(retryTimer);
  leaving = false;
  setConn('wait', 'Connecting');
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/${seat.code}/socket?token=${encodeURIComponent(seat.token)}`);
  ws = socket;
  socket.onopen = () => { retries = 0; setConn('on', 'Online'); };
  socket.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'state') onState(m.state);
    else if (m.type === 'error') showError(m.message);
  };
  socket.onclose = e => {
    if (ws !== socket || leaving) return;
    setConn('off', 'Offline');
    if (e.code === 4001) return showError('This seat is open in another tab. Refresh to take it back here.');
    if (e.code === 4002) return toLanding('You were removed from the room.');
    retryTimer = setTimeout(reconnect, Math.min(10000, 800 * 2 ** retries++));
  };
}
/* A dropped socket retries with the same seat; a seat the server no longer knows sends the player back to the landing. */
async function reconnect() {
  try { await post(`/api/${seat.code}/resume`, {token: seat.token}); connect(); }
  catch (e) {
    if (e.status === 403 || e.status === 404) { store.forget(seat.code); toLanding(e.message); }
    else retryTimer = setTimeout(reconnect, Math.min(10000, 800 * 2 ** retries++));
  }
}
function enter(j) {
  seat = j; room = j.code;
  store.save(j);
  history.replaceState(null, '', '/?room=' + j.code);
  connect();
}
function showError(message) {
  if (S?.phase === 'lobby' && !$('lobby').hidden && pendingKey) {
    rowError = {key: pendingKey, message};
    pendingKey = null;
    renderLobby();
    document.querySelector('.row-err')?.scrollIntoView({block: 'nearest'});
  } else if (S?.phase === 'lobby' && !$('lobby').hidden) {
    $('lobbyError').textContent = message;
    clearTimeout(showError.t);
    showError.t = setTimeout(() => { $('lobbyError').textContent = ''; }, 6000);
  } else if (!$('game').hidden) say(message);
  else toast(message);
}
function toast(text) {
  const t = $('toast');
  t.textContent = text; t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- screens and banner ---------- */
function show(id) {
  for (const k of ['home', 'lobby', 'game']) $(k).hidden = k !== id;
  document.body.dataset.screen = id;
}
function renderBanner() {
  const seated = !!(S && seat);
  $('roomPill').hidden = !seated && !room;
  $('conn').hidden = !seated;
  $('roomCode').textContent = seated ? S.code : room;
  $('copyInvite').hidden = !seated;
  $('leaveBtn').hidden = !seated;
  const host = seated && S.host === S.me, playing = seated && S.phase !== 'lobby';
  $('gearWrap').hidden = !(host && playing);
  if (!$('gearWrap').hidden) {
    $('gearRestart').disabled = S.phase !== 'over';
    $('gearNote').textContent = S.phase === 'over' ? 'Takes the whole crew back to the lobby with the same seats.' : 'A new shift opens once this one ends.';
  } else closeGear();
}
const closeGear = () => { $('gearMenu').hidden = true; $('gear').setAttribute('aria-expanded', 'false'); };
$('gear').addEventListener('click', e => { e.stopPropagation(); const open = $('gearMenu').hidden; $('gearMenu').hidden = !open; $('gear').setAttribute('aria-expanded', String(open)); });
$('gearMenu').addEventListener('click', e => e.stopPropagation());
document.addEventListener('click', closeGear);
$('gearSettings').addEventListener('click', () => { closeGear(); openReadOnlySettings(); });
$('gearRestart').addEventListener('click', () => { closeGear(); try { driver.restart(); } catch (e) { showError(e.message); } });
$('leaveBtn').addEventListener('click', () => toLanding(''));

async function copyInvite(button) {
  const url = invite(S.code), label = button.querySelector('span') ?? button, old = label.textContent;
  try {
    await navigator.clipboard.writeText(url);
    label.textContent = 'COPIED!';
    setTimeout(() => { label.textContent = old; }, 1500);
  } catch {
    if (!$('lobby').hidden) $('shareLink').select();
    toast('Copy the invite link from your address bar.');
  }
}
$('copyInvite').addEventListener('click', e => copyInvite(e.currentTarget));
$('copyShare').addEventListener('click', e => copyInvite(e.currentTarget));

/* ---------- landing ---------- */
function toLanding(message) {
  leaving = true;
  clearTimeout(retryTimer);
  ws?.close();
  ws = null; S = null; seat = null; lastEvent = null;
  room = '';
  history.replaceState(null, '', '/');
  renderBanner();
  showLanding();
  $('entryError').textContent = message || '';
}
function showLanding() {
  show('home');
  renderBanner();
  const invited = !!room;
  $('entryTabs').hidden = invited;
  $('inviteTitle').hidden = !invited;
  $('codeChip').hidden = !invited;
  $('codeChipText').textContent = room;
  $('newRoomLink').hidden = !invited;
  const recent = store.recent();
  const resumable = !invited && recent && store.token(recent);
  $('resumeLink').hidden = !resumable;
  if (resumable) { $('resumeLink').textContent = `Return to room ${recent}`; $('resumeLink').dataset.code = recent; }
  $('nameInput').value ||= store.name();
  choose(invited ? 'join' : mode);
  if (invited) ($('nameInput').value ? $('entrySubmit') : $('nameInput')).focus();
}
function choose(next) {
  mode = next;
  for (const [tab, m] of [['tabCreate', 'create'], ['tabJoin', 'join']]) {
    $(tab).setAttribute('aria-selected', String(mode === m));
    $(tab).tabIndex = mode === m ? 0 : -1;
  }
  $('entryForm').setAttribute('aria-labelledby', mode === 'join' ? 'tabJoin' : 'tabCreate');
  $('joinFields').hidden = mode !== 'join' || !!room;
  $('entrySubmit').textContent = mode === 'join' ? 'JOIN ROOM' : 'CREATE ROOM';
  $('entryError').textContent = '';
}
$('tabCreate').addEventListener('click', () => choose('create'));
$('tabJoin').addEventListener('click', () => choose('join'));
$('entryTabs').addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
  e.preventDefault();
  choose(e.key === 'Home' ? 'create' : e.key === 'End' ? 'join' : mode === 'create' ? 'join' : 'create');
  $(mode === 'join' ? 'tabJoin' : 'tabCreate').focus();
});
/* The code field takes a code or a pasted invite link. */
const codeFrom = value => {
  try { const r = new URL(value.trim()).searchParams.get('room'); if (r) return codeOf(r); } catch {}
  return codeOf(value);
};
$('codeInput').addEventListener('input', e => { if (!/[/:?=]/.test(e.target.value)) e.target.value = codeOf(e.target.value); });
$('entryForm').addEventListener('submit', async e => {
  e.preventDefault();
  const button = $('entrySubmit');
  if (button.disabled) return;
  const name = $('nameInput').value.replace(/\s+/g, ' ').trim();
  const code = room || codeFrom($('codeInput').value);
  $('entryError').textContent = '';
  if (!name) return ($('entryError').textContent = 'Enter your name.');
  if (mode === 'join' && code.length !== 4) return ($('entryError').textContent = 'Room codes are 4 letters.');
  store.setName(name);
  button.disabled = true;
  button.textContent = mode === 'join' ? 'JOINING…' : 'CREATING…';
  try { enter(await post(mode === 'join' ? `/api/${code}/join` : '/api/create', {name})); }
  catch (err) { $('entryError').textContent = err.message; }
  finally { button.disabled = false; button.textContent = mode === 'join' ? 'JOIN ROOM' : 'CREATE ROOM'; }
});
$('newRoomLink').addEventListener('click', e => { e.preventDefault(); room = ''; history.replaceState(null, '', '/'); mode = 'create'; showLanding(); });
$('resumeLink').addEventListener('click', () => { room = $('resumeLink').dataset.code; resume(); });

/* ---------- lobby ---------- */
function renderLobby() {
  const host = S.host === S.me, n = S.players.length, settings = S.settings ?? SETTINGS;
  $('lobbyCode').textContent = S.code;
  $('shareLink').value = invite(S.code);
  $('seatCount').textContent = `${n}/${MAX_SEATS}`;
  $('seats').innerHTML = S.players.map((p, i) => `<li class="${p.online ? '' : 'off'}"><i class="dot" style="background:${TINTS[i % TINTS.length]}"></i><span class="sn">${esc(p.name)}${p.id === S.me ? ' <em>(you)</em>' : ''}</span>${p.id === S.host ? '<span class="tag host">HOST</span>' : ''}${p.online ? '' : '<span class="tag">OFFLINE</span>'}</li>`).join('')
    + (n < MAX_SEATS ? '<li class="open">OPEN SEAT · SHARE THE INVITE</li>' : '');
  $('settingsWho').textContent = host ? 'you set these' : 'host sets these';
  $('lobbySettings').innerHTML = settings.map(s => settingRow(s, S.config[s.key], !host, s.key === 'morePlayers' && n > 6 ? 'required for 7 or more crew' : '')
    + (rowError?.key === s.key ? `<div class="refusal row-err" role="alert"><b>CONSOLE REFUSED THIS CHANGE</b>${esc(rowError.message)}</div>` : '')).join('');
  $('toolBox').innerHTML = S.config.tools ? `<p class="notice">${esc(S.config.toolInventorySource === 'provisional' ? TOOL_NOTICE : 'Host-provided tool inventory.')}</p>${host ? '<details class="tooldeck"><summary>IMPORT TOOL INVENTORY</summary><label for="toolDeck">Ten entries of goggles, lockpick, smoke and phone, as a JSON list.</label><textarea id="toolDeck" rows="3" placeholder=\'["goggles","lockpick", ...]\'></textarea><button class="btn sm cy" id="importTools" type="button">IMPORT</button></details>' : ''}` : '';
  const refused = n >= MIN_SEATS ? refusal(n, S.config) : null;
  $('lobbyRefusal').innerHTML = refused ? `<b>CONSOLE REFUSES THIS SHIFT</b>${esc(refused)}` : '';
  $('startBtn').hidden = !host;
  $('startBtn').disabled = n < MIN_SEATS || !!refused;
  const crew = n < MIN_SEATS ? `You need ${MIN_SEATS} to ${MAX_SEATS} crew. Share the invite link.` : n > 6 && !S.config.morePlayers ? `${n} crew need More Players switched on.` : `${n} crew on camera.`;
  $('lobbyNote').textContent = host ? (n >= MIN_SEATS && !refused ? `${crew} Start when everyone is here.` : crew) : `Waiting for the host to start the shift. ${crew}`;
}
/* A refused change names the row it came from; the next server state (an accepted change) clears it. */
let pendingKey = null, rowError = null;
function configure(key, value) {
  $('lobbyError').textContent = '';
  pendingKey = key; rowError = null;
  try { send({type: 'configure', config: {[key]: value}}); } catch (e) { showError(e.message); }
}
$('lobbySettings').addEventListener('click', e => {
  const b = e.target.closest('[data-set]');
  if (!b || b.tagName === 'SELECT' || b.disabled || S?.host !== S?.me) return;
  configure(b.dataset.set, b.dataset.val !== undefined ? JSON.parse(b.dataset.val) : !S.config[b.dataset.set]);
});
$('lobbySettings').addEventListener('change', e => {
  const s = e.target.closest('select[data-set]');
  if (s) configure(s.dataset.set, JSON.parse(s.value));
});
$('toolBox').addEventListener('click', e => {
  if (e.target.id !== 'importTools') return;
  try { send({type: 'configure', config: {toolDeck: JSON.parse($('toolDeck').value)}}); }
  catch (err) { showError(err instanceof SyntaxError ? 'Use a JSON list, for example ["goggles","lockpick"].' : err.message); }
});
$('startBtn').addEventListener('click', () => { try { send({type: 'start'}); } catch (e) { showError(e.message); } });

/* During a shift the settings are fixed; the console shows them locked. */
function openReadOnlySettings() {
  if (!S) return;
  $('set-title').textContent = 'SHIFT SETTINGS';
  $('set-sub').textContent = S.host === S.me ? 'Locked for this shift. Change them in the lobby after NEW SHIFT.' : 'Locked for this shift. The host sets them in the lobby.';
  $('set-list').innerHTML = SETTINGS.map(s => settingRow(s, S.config[s.key], true)).join('');
  $('set-notice').textContent = S.config.tools ? TOOL_NOTICE : '';
  $('set-error').textContent = '';
  $('set-apply').hidden = true;
  $('set-cancel').textContent = 'CLOSE';
  $('settings').showModal();
}

/* ---------- boot ---------- */
mountTable($('table'), {online: true, restart: () => driver.restart(), settings: openReadOnlySettings});
setDriver(driver);
mountRules($('rulesBtn'));
async function resume() {
  const token = room && store.token(room);
  if (token) {
    try { return enter(await post(`/api/${room}/resume`, {token})); }
    catch { store.forget(room); }
  }
  showLanding();
}
renderBanner();
resume();
window.__gang = {get state() { return S; }, get seat() { return seat; }, driver};
