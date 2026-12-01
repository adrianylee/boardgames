const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
const KEY = {name: 'dnup-name', theme: 'dnup-theme', sound: 'dnup-sound', last: 'dnup-last-room', seat: code => `dnup-seat-${code}`};
const DECK_SIZE = {2: 26, 3: 30, 4: 36, 5: 40};
const SEAT_COLORS =['#f25f5c', '#3a86ff', '#ffb000', '#1f9e74', '#8f5cf7'];
const cleanCode = text => String(text ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const roomFrom = text => { const m = String(text).match(/[?&]room=([A-Za-z]{4})/); return cleanCode(m ? m[1] : text); };
const inviteUrl = code => new URL(`/?room=${code}`, location.origin).href;

let room = cleanCode(new URLSearchParams(location.search).get('room'));
let seat = null, socket = null, state = null, leaving = false, mode = 'create';
const selected = new Set();

const face = item => ({top: item.values[item.flipped ? 1 : 0], bottom: item.values[item.flipped ? 0 : 1]});
const byTopValue = (x, y) => face(x).top - face(y).top || face(x).bottom - face(y).bottom;
const corner = (big, small, where) => `<span class="idx ${where}" aria-hidden="true"><b class="v${big}">${big}</b><i class="v${small}">${small}</i></span>`;
function card(item, selectable = false) {
  const {top, bottom} = face(item), tag = selectable ? 'button' : 'span', on = selected.has(item.id);
  const attrs = selectable ? `data-card="${esc(item.id)}" aria-pressed="${on}"` : 'role="img"';
  return `<${tag} class="card${on ? ' selected' : ''}" style="--a:var(--c${top});--b:var(--c${bottom})" aria-label="${top}, other end ${bottom}${item.start ? ', starting card' : ''}" ${attrs}>${corner(top, bottom, 'top')}${corner(bottom, top, 'bot')}${item.start ? '<span class="star" aria-hidden="true">★</span>' : ''}</${tag}>`;
}

let audio;
function chime(notes) {
  if (localStorage.getItem(KEY.sound) === 'off') return;
  try {
    audio ||= new AudioContext();
    notes.forEach((freq, i) => {
      const t = audio.currentTime + i * .09, osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = 'triangle'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(.07, t); gain.gain.exponentialRampToValueAtTime(.0001, t + .25);
      osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + .26);
    });
  } catch {}
}

function syncToggles() {
  const dark = document.documentElement.dataset.theme === 'dark', soundOn = localStorage.getItem(KEY.sound) !== 'off';
  $('theme').setAttribute('aria-pressed', String(dark));
  $('theme').title = $('theme').ariaLabel = dark ? 'Light theme' : 'Dark theme';
  $('sound').setAttribute('aria-pressed', String(soundOn));
  $('sound').title = $('sound').ariaLabel = soundOn ? 'Mute sound' : 'Turn sound on';
}
$('theme').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next; localStorage.setItem(KEY.theme, next); syncToggles();
};
$('sound').onclick = () => { localStorage.setItem(KEY.sound, localStorage.getItem(KEY.sound) === 'off' ? 'on' : 'off'); syncToggles(); chime([660]); };
$('rules-open').onclick = () => $('rules').showModal();

async function copyInvite(button) {
  const label = button.querySelector('span') || button, before = label.textContent;
  try { await navigator.clipboard.writeText(inviteUrl(state.code)); label.textContent = 'Copied!'; }
  catch { $('share').select(); label.textContent = 'Copy it from the address bar'; }
  setTimeout(() => { label.textContent = before; }, 1500);
}
$('copy-invite').onclick = () => copyInvite($('copy-invite'));
$('share-copy').onclick = () => copyInvite($('share-copy'));

$('leave').onclick = () => {
  if (!confirm('Leave this room? You can rejoin from the invite link while the game is in the lobby.')) return;
  leaving = true; socket?.close();
  if (state) localStorage.removeItem(KEY.seat(state.code));
  location.href = '/';
};

function show(screen) {
  for (const id of ['home', 'lobby', 'table']) $(id).hidden = id !== screen;
  const seated = screen !== 'home';
  $('copy-invite').hidden = $('leave').hidden = !seated;
  $('room-pill').hidden = !seated && !room;
  $('room-code').textContent = state?.code || room;
  document.title = seated ? `DNUP · ${state.code}` : 'DNUP';
}

function setMode(next) {
  mode = next;
  $('tab-create').setAttribute('aria-selected', String(mode === 'create'));
  $('tab-join').setAttribute('aria-selected', String(mode !== 'create'));
  $('code-row').hidden = mode === 'create';
  $('submit').textContent = mode === 'create' ? 'Create room' : 'Join room';
  $('entry-error').textContent = '';
}
$('tab-create').onclick = () => setMode('create');
$('tab-join').onclick = () => setMode('join');
$('code').oninput = () => { const code = roomFrom($('code').value); if ($('code').value !== code) $('code').value = code; };

function renderHome() {
  $('name').value = localStorage.getItem(KEY.name) || '';
  $('hero').innerHTML = [{id: 'h1', values: [7, 3]}, {id: 'h2', values: [1, 5], start: true}, {id: 'h3', values: [9, 6]}].map(c => card(c)).join('');
  if (room) {
    setMode('invite');
    $('tabs').hidden = true; $('invite-title').hidden = false; $('new-room').hidden = false;
    $('code').value = room; $('code').readOnly = true; $('code').classList.add('chip');
  } else {
    setMode('create');
    const last = localStorage.getItem(KEY.last);
    if (last && localStorage.getItem(KEY.seat(last))) { $('resume').hidden = false; $('resume').textContent = `Return to room ${last}`; $('resume').href = `/?room=${last}`; }
  }
  show('home');
  ($('name').value && room ? $('submit') : $('name')).focus();
}

async function post(path, data) {
  const response = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)});
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error || 'Request failed.');
  return result;
}

$('entry-form').onsubmit = async event => {
  event.preventDefault();
  const name = $('name').value.trim(), code = roomFrom($('code').value);
  if (!name) return void ($('entry-error').textContent = 'Enter your name.');
  if (mode !== 'create' && code.length !== 4) return void ($('entry-error').textContent = 'Room codes are 4 letters.');
  const label = $('submit').textContent;
  $('submit').disabled = true; $('submit').textContent = mode === 'create' ? 'Creating…' : 'Joining…';
  try {
    localStorage.setItem(KEY.name, name);
    enter(await post(mode === 'create' ? '/api/create' : `/api/${code}/join`, {name}));
  } catch (error) {
    $('entry-error').textContent = error.message;
    $('submit').disabled = false; $('submit').textContent = label;
  }
};

function enter(newSeat) {
  seat = newSeat; room = seat.code;
  localStorage.setItem(KEY.seat(seat.code), JSON.stringify(seat));
  localStorage.setItem(KEY.last, seat.code);
  history.replaceState(null, '', `/?room=${seat.code}`);
  connect();
}

function connect() {
  socket = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/${seat.code}/socket?token=${encodeURIComponent(seat.token)}`);
  socket.onopen = () => { $('conn-dot').className = 'dot on'; $('conn-dot').title = 'Connected'; };
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.type === 'error') return void ($(state?.phase === 'lobby' ? 'lobby-note' : 'table-error').textContent = message.message);
    if (message.type !== 'state') return;
    const before = state;
    state = message.state;
    for (const id of [...selected]) if (!state.players.find(p => p.id === seat.id)?.hand?.some(c => c.id === id)) selected.delete(id);
    if (before && state.waitingOn === seat.id && before.waitingOn !== seat.id && state.phase === 'turn') chime([523, 659, 784]);
    else if (before && state.log.length !== before.log.length) chime([440]);
    render();
  };
  socket.onclose = () => {
    $('conn-dot').className = 'dot off'; $('conn-dot').title = 'Reconnecting';
    if (!leaving) setTimeout(connect, 2000);
  };
}
function send(action) {
  if (socket?.readyState !== WebSocket.OPEN) return void ($('table-error').textContent = 'Reconnecting. Try again in a moment.');
  $('table-error').textContent = '';
  socket.send(JSON.stringify(action));
}

function render() {
  if (state.phase === 'lobby') renderLobby(); else renderTable();
}

function renderLobby() {
  const host = state.host === seat.id, count = state.players.length;
  $('lobby-code').textContent = state.code;
  $('share').value = inviteUrl(state.code);
  $('seats').innerHTML = state.players.map((p, i) => `<li class="${p.online ? '' : 'away'}"><span class="seat-dot" style="background:${SEAT_COLORS[i]}"></span>${esc(p.name)}${p.id === seat.id ? ' <em>(you)</em>' : ''}${p.id === state.host ? '<span class="tag">Host</span>' : ''}${p.online ? '' : '<span class="tag muted">away</span>'}</li>`).join('')
    + Array.from({length: 5 - count}, () => '<li class="open"><span class="seat-dot"></span>Open seat</li>').join('');
  const seats = Math.max(2, count), deckSize = DECK_SIZE[seats];
  $('settings').innerHTML = `<div class="rule"><div><b>Deck for ${seats} players</b><small>Cards whose removal symbol excludes this player count are taken out. Every deal uses all remaining cards.</small></div><span class="pill">${deckSize} cards · ${deckSize / seats} each</span></div>
    ${seats === 2 ? '<div class="rule"><div><b>Two-player rules</b><small>Each player owns two play areas and takes two turns in a row. Win two rounds to win the game.</small></div><span class="pill">On</span></div>' : ''}`;
  $('start').hidden = !host;
  $('start').disabled = count < 2;
  $('start').onclick = () => send({type: 'start'});
  $('lobby-note').textContent = host ? (count < 2 ? 'You need 2 to 5 players. Share the invite.' : `${count} players seated. Start when everyone is here.`) : 'Waiting for the host to start.';
  show('lobby');
}

function renderTable() {
  const me = state.players.find(p => p.id === seat.id), host = state.host === seat.id;
  const myTurn = state.phase === 'turn' && state.players[state.turn.seat].id === seat.id;
  const two = state.players.length === 2;
  $('chips').innerHTML = `<span class="chip">Round ${state.round}</span>${two && state.turn ? `<span class="chip">Area ${state.turn.zone + 1}</span>` : ''}<span class="chip">${state.discardCount} discarded</span>`;
  $('players').innerHTML = state.players.map((p, i) => `<div class="player${state.turn?.seat === i && state.phase === 'turn' ? ' current' : ''}${p.online ? '' : ' away'}" style="--seat:${SEAT_COLORS[i]}"><span class="seat-dot"></span><div><b>${esc(p.name)}${p.id === seat.id ? ' (you)' : ''}</b><small>${p.count} cards${state.out.includes(i) ? ' · out' : ''}</small></div><span class="tokens" aria-label="${p.score} tokens">${'<i class="on"></i>'.repeat(Math.min(p.score, 4))}${'<i></i>'.repeat(Math.max(0, 4 - p.score))}</span></div>`).join('');
  const turnName = state.turn ? esc(state.players[state.turn.seat].name) : '';
  $('status').innerHTML = state.phase === 'turn' ? (myTurn ? '<b>Your turn.</b> Play a set, add one card to an opponent’s set, take a set, or rotate your hand.' : `Waiting for ${turnName}.`)
    : state.phase === 'round-over' ? `Round ${state.round} is over.${host ? ' <button class="primary" id="next">Deal next round</button>' : ' Waiting for the host to deal.'}`
    : `<b>${esc(state.players.find(p => p.id === state.winner)?.name)} wins!</b>${host ? ' <button class="primary" id="restart">Play again</button>' : ''}`;
  $('sets').innerHTML = state.table.map(set => {
    const owner = state.players[set.seat], theirs = owner.id !== seat.id;
    const value = face(set.cards[0]).top;
    return `<div class="set" style="--seat:${SEAT_COLORS[set.seat]}"><p><span class="seat-dot"></span>${esc(owner.name)}${two ? ` · Area ${set.zone + 1}` : ''}<span class="set-meta">${set.cards.length} × ${value}</span></p><div class="cards">${set.cards.map(c => card(c)).join('')}</div>${myTurn && theirs ? `<div class="set-actions"><button class="secondary" data-take="${set.seat}:${set.zone}">Take set</button><button class="secondary" data-add="${set.seat}:${set.zone}">Add 1 selected</button></div>` : ''}</div>`;
  }).join('') || '<p class="empty">No sets on the table yet.</p>';
  const hand = [...(me.hand || [])].sort(byTopValue);
  $('hand').innerHTML = hand.map(c => card(c, myTurn)).join('');
  $('hand').classList.toggle('tight', hand.length > 16);
  $('actions').innerHTML = myTurn ? `<button class="primary" id="play" disabled>Play selected</button><button class="secondary" id="rotate">Rotate whole hand</button><span id="selection-count"></span>` : '';
  syncSelection();
  for (const [id, type] of [['next', 'next-round'], ['restart', 'restart'], ['rotate', 'rotate']]) if ($(id)) $(id).onclick = () => send({type});
  if ($('play')) $('play').onclick = () => send({type: 'play', cards: [...selected]});
  document.querySelectorAll('[data-card]').forEach(button => { button.onclick = () => {
    const id = button.dataset.card;
    selected.has(id) ? selected.delete(id) : selected.add(id);
    button.classList.toggle('selected', selected.has(id));
    button.setAttribute('aria-pressed', String(selected.has(id)));
    syncSelection();
  }; });
  for (const type of ['take', 'add']) document.querySelectorAll(`[data-${type}]`).forEach(button => { button.onclick = () => {
    const [s, zone] = button.dataset[type].split(':').map(Number);
    send({type, seat: s, zone, ...(type === 'add' ? {cards: [...selected]} : {})});
  }; });
  $('log').innerHTML = state.log.map(line => `<li>${esc(line)}</li>`).join('');
  show('table');
}
function syncSelection() {
  if (!$('play')) return;
  $('play').disabled = selected.size === 0;
  $('selection-count').textContent = selected.size ? `${selected.size} selected` : 'Tap cards to select';
  document.querySelectorAll('[data-add]').forEach(b => { b.disabled = selected.size !== 1; });
}

syncToggles();
const saved = room && JSON.parse(localStorage.getItem(KEY.seat(room)) || 'null');
if (saved) {
  try { enter(await post(`/api/${room}/resume`, {token: saved.token})); }
  catch { localStorage.removeItem(KEY.seat(room)); renderHome(); }
} else renderHome();
