/* Voidwake client entry: landing, lobby and the hand-off to the table once a game is running.
   The server holds the rules; this page draws the latest view and turns clicks into actions. */
import { SETUPS } from './data.js';
import { meeple } from './art.js';
import { $, $$, esc, store, KEY, app, ui, post, enter, send, toast } from './core.js';

let screen = null;
const room = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const inviteUrl = (code) => new URL('/?room=' + code, location.origin).href;

/* ---------- screens ---------- */
function show(id) {
  if (screen === id) return;
  screen = id; document.body.dataset.screen = id;
  for (const k of ['home', 'lobby', 'table']) $('#' + k).hidden = k !== id;
}

/* ---------- landing ---------- */
const inviteMode = !!room;
function setTab(tab) {
  $('#entry').dataset.tab = tab;
  $$('#entryTabs button').forEach((b) => { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-selected', b.dataset.tab === tab); });
  $('#entryBtn').textContent = tab === 'join' ? 'Join room' : 'Create room';
  $('#homeErr').textContent = '';
}
const roomFrom = (v) => { const m = String(v).match(/[?&]room=([A-Za-z]{4})/); return (m ? m[1] : String(v)).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); };
function renderHome() {
  show('home');
  $('#nameInput').value = store.get(KEY.name) ?? '';
  if (inviteMode) {
    $('#entry').dataset.tab = 'join'; $('#entryTabs').hidden = true; $('#codeField').hidden = true;
    $('#lockedCode').hidden = false; $('#lockedCodeText').textContent = room; $('#inviteTitle').hidden = false; $('#newRoomLink').hidden = false;
    $('#entryBtn').textContent = 'Join room';
  } else {
    setTab('create');
    const last = store.get(KEY.last);
    if (last && store.get(KEY.seat(last))) { const a = $('#resumeLink'); a.hidden = false; a.href = '/?room=' + last; a.textContent = `Return to room ${last}`; }
  }
}
$('#entryTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
$('#codeInput').addEventListener('input', (e) => { e.target.value = roomFrom(e.target.value); });
$('#entryForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const join = $('#entry').dataset.tab === 'join', name = $('#nameInput').value.replace(/\s+/g, ' ').trim(), err = $('#homeErr');
  const code = inviteMode ? room : roomFrom($('#codeInput').value);
  if (!name) { err.textContent = 'Pick a name.'; return; }
  if (join && code.length !== 4) { err.textContent = 'Room codes are 4 letters.'; return; }
  store.set(KEY.name, name); err.textContent = '';
  const btn = $('#entryBtn'), label = btn.textContent; btn.disabled = true; btn.textContent = join ? 'Joining…' : 'Creating…';
  try { enter(await post(join ? `/api/${code}/join` : '/api/create', { name }), onState); }
  catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = label; }
});

/* ---------- lobby ---------- */
const segBtns = (key, val, opts, host) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-opt="${key}" data-val="${v}" class="${v === val ? 'on' : ''}" ${host ? '' : 'disabled'}>${l}</button>`).join('')}</div>`;
function renderLobby() {
  const S = app.S;
  show('lobby');
  const host = S.you === S.host, n = S.players.length, o = S.opts;
  $('#lobbyCode').textContent = S.code; $('#shareLink').value = inviteUrl(S.code);
  $('#seatCount').innerHTML = `<small style="text-transform:none;letter-spacing:0">${n} of ${S.maxPlayers}, needs ${S.minPlayers}</small>`;
  const rows = S.players.map((p, i) => `<li class="seat">${meeple(p.color)}<span><b>${esc(p.name)}${i === S.you ? ' <em>(you)</em>' : ''}</b><small>${p.bot ? 'Bot' : p.online ? 'Online' : 'Away'} · ${p.colorName}</small></span>${i === S.host ? '<span class="tag">Host</span>' : ''}${host && i !== S.you ? `<button class="link-btn" data-kick="${i}" type="button">Remove</button>` : ''}</li>`);
  for (let i = n; i < S.maxPlayers; i++) rows.push(`<li class="seat open"><span><b>Open seat</b><small>${i < S.minPlayers ? 'Needed to start' : 'Optional'}</small></span></li>`);
  $('#seatList').innerHTML = rows.join('');
  $('#addBot').hidden = !host || n >= S.maxPlayers;
  const fits = SETUPS.filter((x) => x.players === n);
  const setupOk = o.setup === 'random' || fits.some((x) => x.id === o.setup);
  const setupSel = `<select class="sel" data-opt-select="setup" ${host ? '' : 'disabled'}><option value="random" ${o.setup === 'random' ? 'selected' : ''}>Random (${n}-player cards)</option>${SETUPS.map((x) => `<option value="${x.id}" ${x.id === o.setup ? 'selected' : ''} ${x.players === n ? '' : 'disabled'}>${x.players}p · ${esc(x.name)}${x.expert ? ' (expert)' : ''}</option>`).join('')}</select>`;
  $('#ruleList').innerHTML = [
    `<div class="rule"><div><b>Leaders</b><small>Each power drafts a leader with its own start, resources and two abilities. Base has 8, the pack adds 8.</small></div>${segBtns('leaders', o.leaders, [['off', 'Off'], ['base', 'Base'], ['all', 'Base + pack']], host)}</div>`,
    `<div class="rule"><div><b>Legacies</b><small>Each power drafts a lasting ability card. Base has 14, the pack adds 14.</small></div>${segBtns('legacies', o.legacies, [['off', 'Off'], ['base', 'Base'], ['all', 'Base + pack']], host)}</div>`,
    `<div class="rule"><div><b>Setup card</b><small>Which sectors are out of play and where everyone starts. Random picks among the cards for this many players.</small></div>${setupSel}</div>`,
    `<div class="rule"><div><b>Expert setups in random</b><small>Let a random pick include the expert cards.</small></div>${segBtns('expert', String(!!o.expert), [['false', 'No'], ['true', 'Yes']], host)}</div>`,
  ].join('');
  $('#startBtn').hidden = !host;
  $('#startBtn').disabled = n < S.minPlayers || !setupOk;
  $('#lobbyNote').textContent = !setupOk ? 'The chosen setup card is for a different number of players.' : host ? (n < S.minPlayers ? 'Invite a friend or add a bot to begin.' : 'Ready when you are.') : 'Waiting for the host to begin.';
}
$('#lobby').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.kick) send({ type: 'kick', seat: +b.dataset.kick });
  else if (b.dataset.opt) send({ type: 'opts', opts: { [b.dataset.opt]: b.dataset.opt === 'expert' ? b.dataset.val === 'true' : b.dataset.val } });
  else if (b.id === 'addBot') send({ type: 'addBot' });
  else if (b.id === 'startBtn') send({ type: 'start' });
  else if (b.id === 'shareCopy') { navigator.clipboard?.writeText($('#shareLink').value); toast('Invite link copied.'); }
});
$('#lobby').addEventListener('change', (e) => { const s = e.target.closest('[data-opt-select]'); if (s) send({ type: 'opts', opts: { [s.dataset.optSelect]: s.value } }); });

/* ---------- table ---------- */
let table = null;
function onState(next) {
  app.prev = app.S; app.S = next;
  if (next.phase === 'lobby' || !next.game) { ui.flow = null; return renderLobby(); }
  show('table');
  (table ??= import('./table.js')).then((m) => m.renderTable()).catch((e) => toast('The table failed to load: ' + esc(e.message), 'bad', 9000));
}

(async function boot() {
  const token = room ? store.get(KEY.seat(room)) : null;
  if (room && token) {
    try { enter(await post(`/api/${room}/resume`, { token }), onState); return; } catch { store.del(KEY.seat(room)); }
  }
  renderHome();
})();
