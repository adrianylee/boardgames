// El Grande table client. F is the server's latest frame, V its player view.
// D is the local draft for the prompt you are answering; it resets whenever the question changes.
// The 3D map lives in scene.js and the sound in audio.js; both load lazily and the table works without them.
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sum = (xs, f = (x) => x) => xs.reduce((n, x) => n + f(x), 0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const load = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

let F = null, V = null, seat = null, ws = null, retry = 0, retryT = 0, lastSeq = 0, fresh = true;
let D = { key: '' };
let chronicle = [];
let endShownFor = 0;
const cardNames = {};
const seatKey = (c) => 'eg-seat-' + c;
const roomFrom = (v) => { const m = String(v).match(/[?&]room=([A-Za-z]{4})/); return (m ? m[1] : String(v)).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); };
let room = roomFrom(new URLSearchParams(location.search).get('room') || '');
const inviteURL = () => new URL('/?room=' + room, location.origin).href;

// ---------- audio ----------
const silent = { init() {}, play() {}, startMusic() {}, stopMusic() {}, setMasterVolume() {}, setMusicVolume() {}, setSfxVolume() {} };
let audio = silent, gestured = false;
const { muted, ...savedAudio } = load('eg-audio', {});
const prefs = { master: muted ? 0 : 1, music: 0.45, sfx: 0.8, ...savedAudio };
const celebrationAudio = new Set();
function applyAudio() {
  audio.setMasterVolume(prefs.master); audio.setMusicVolume(prefs.music); audio.setSfxVolume(prefs.sfx);
  $('#masterVol').value = Math.round(prefs.master * 100);
  $('#musicVol').value = Math.round(prefs.music * 100);
  $('#sfxVol').value = Math.round(prefs.sfx * 100);
  $('#soundBtn').classList.toggle('off', prefs.master === 0);
  for (const clip of celebrationAudio) clip.volume = 0.2 * prefs.master * prefs.sfx;
}
function wake() {
  if (gestured || audio === silent) return;
  gestured = true;
  try { audio.init(); applyAudio(); audio.startMusic(); } catch (e) { console.warn('audio', e); }
}
import('/audio.js').then((m) => { audio = m.audio; applyAudio(); }).catch((e) => console.warn('audio unavailable', e));
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, wake, { capture: true });
const sfx = (name) => { if (gestured) try { audio.play(name); } catch {} };
$('#soundBtn').onclick = () => { const pop = $('#soundPop'); pop.hidden = !pop.hidden; $('#soundBtn').setAttribute('aria-expanded', String(!pop.hidden)); };
$('#masterVol').oninput = (e) => { prefs.master = e.target.value / 100; save('eg-audio', prefs); applyAudio(); };
$('#musicVol').oninput = (e) => { prefs.music = e.target.value / 100; save('eg-audio', prefs); applyAudio(); };
$('#sfxVol').oninput = (e) => { prefs.sfx = e.target.value / 100; save('eg-audio', prefs); applyAudio(); sfx('click'); };
document.addEventListener('click', (e) => { if (!e.target.closest('.soundwrap')) $('#soundPop').hidden = true; });
applyAudio();

// ---------- scene ----------
let scene = null, sceneKey = '', sceneFailed = false, labelsOn = load('eg-labels', true), pickHandler = null;
async function syncScene(events) {
  if (!V) return;
  const players = V.players.map((p) => ({ id: p.id, name: seatOf(p.id).name, color: seatOf(p.id).color }));
  const key = `${F.room.games}|${F.room.you}|${players.map((p) => p.id + p.name).join(',')}`;
  if (key === sceneKey) { scene?.update(V, events); return; }
  if (sceneFailed) return;
  sceneKey = key;
  scene?.dispose(); scene = null;
  try {
    const { createScene } = await import('/scene.js');
    if (key !== sceneKey) return;
    const pack = { ...V.pack, regions: V.regions.map(({ pieces, ...r }) => r) };
    scene = createScene($('#map'), { pack, players, viewerId: F.room.you, audio: { play: sfx } });
    scene.onPick((id) => pickHandler?.(id));
    scene.setLabels(labelsOn);
    scene.update(V, []);
    renderPrompt();
  } catch (e) {
    sceneFailed = true; console.warn('3D map unavailable', e);
    $('#map').innerHTML = '<p class="nomap">The 3D map could not load. Pick regions from the buttons in the prompt.</p>';
  }
}
const idle = () => Promise.race([scene?.whenIdle?.() ?? Promise.resolve(), sleep(4500)]);
$('#labelsBtn').onclick = () => { labelsOn = !labelsOn; save('eg-labels', labelsOn); scene?.setLabels(labelsOn); $('#labelsBtn').setAttribute('aria-pressed', String(labelsOn)); };
$('#labelsBtn').setAttribute('aria-pressed', String(labelsOn));
$('#camBtn').onclick = () => scene?.resetCamera();

// ---------- connection ----------
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || 'Something went wrong.');
  return j;
}
function enter(j) {
  seat = j; room = j.code;
  try { localStorage.setItem(seatKey(j.code), j.token); localStorage.setItem('eg-last', j.code); } catch {}
  history.replaceState(null, '', '/?room=' + j.code);
  connect();
}
function connect() {
  clearTimeout(retryT);
  if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; $('#roomPill').classList.add('on'); };
  sock.onmessage = (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.type === 'state') onFrame(m);
    else if (m.type === 'congrats') onCongrats(m);
    else if (m.type === 'error') { toast(m.message, 'bad'); sfx('error'); D.sent = false; renderPrompt(); }
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    $('#roomPill').classList.remove('on');
    if (e.code === 4001) return modal(`<h2>Seat opened elsewhere</h2><p>This seat is now open in another tab.</p><div class="foot"><button class="btn primary" data-m="retake">Play here</button></div>`, { retake: () => { closeModal(); connect(); } });
    if (e.code === 4002) { forget(); return modal(`<h2>You left the table</h2><p>Your seat at ${esc(room)} is gone.</p><div class="foot"><a class="btn primary" href="/">Back to the start</a></div>`); }
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
const forget = () => { try { localStorage.removeItem(seatKey(room)); if (localStorage.getItem('eg-last') === room) localStorage.removeItem('eg-last'); } catch {} seat = null; };
setInterval(() => { if (ws?.readyState === 1) ws.send('ping'); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else toast('Reconnecting...', 'bad'); };
const act = (command) => { if (D.sent) return; D.sent = true; sfx('click'); send({ type: 'act', command }); renderPrompt(); };

// ---------- landing ----------
let mode = 'create';
function setMode(m) {
  mode = m;
  $('#tabCreate').setAttribute('aria-selected', String(m === 'create'));
  $('#tabJoin').setAttribute('aria-selected', String(m !== 'create'));
  $('#codeField').hidden = m === 'create';
  $('#entryBtn').textContent = m === 'create' ? 'Create room' : 'Join room';
  $('#entryErr').textContent = '';
}
$('#tabCreate').onclick = () => setMode('create');
$('#tabJoin').onclick = () => setMode('join');
$('#codeInput').oninput = (e) => { e.target.value = roomFrom(e.target.value); };
$('#entryForm').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('#nameInput').value.trim(), code = roomFrom($('#codeInput').value), btn = $('#entryBtn');
  if (!name) return ($('#entryErr').textContent = 'Enter your name first.');
  if (mode !== 'create' && code.length !== 4) return ($('#entryErr').textContent = 'Room codes are 4 letters.');
  try { localStorage.setItem('eg-name', name); } catch {}
  btn.disabled = true; btn.textContent = mode === 'create' ? 'Creating...' : 'Joining...';
  try { enter(await post(mode === 'create' ? '/api/create' : `/api/${code}/join`, { name })); }
  catch (err) { $('#entryErr').textContent = err.message; }
  finally { btn.disabled = false; setMode(mode); }
};
async function boot() {
  let token = null;
  try { token = room && localStorage.getItem(seatKey(room)); } catch {}
  if (room && token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { forget(); } }
  show('home');
  $('#nameInput').value = localStorage.getItem('eg-name') || '';
  if (room) {
    setMode('invite'); $('#tabs').hidden = true; $('#inviteTitle').hidden = false; $('#newRoomLink').hidden = false;
    $('#codeInput').value = room; $('#codeInput').readOnly = true;
    ($('#nameInput').value ? $('#entryBtn') : $('#nameInput')).focus();
  } else {
    setMode('create');
    const last = localStorage.getItem('eg-last');
    if (last && localStorage.getItem(seatKey(last))) { const a = $('#resumeLink'); a.hidden = false; a.textContent = `Return to room ${last}`; a.href = '/?room=' + last; }
  }
}
function show(id) {
  for (const s of ['home', 'lobby', 'table']) $('#' + s).hidden = s !== id;
  document.body.dataset.screen = id;
  const seated = id !== 'home';
  for (const b of ['#roomPill', '#copyBtn', '#leaveBtn']) $(b).hidden = !seated;
  for (const b of ['#labelsBtn', '#camBtn']) $(b).hidden = id !== 'table';
}
async function copyInvite(btn) {
  try { await navigator.clipboard.writeText(inviteURL()); toast('Invite link copied.'); if (btn) { const t = btn.querySelector('span') ?? btn; const old = t.textContent; t.textContent = 'Copied!'; setTimeout(() => (t.textContent = old), 1500); } }
  catch { toast('Copy the invite link from your address bar.'); }
}
$('#copyBtn').onclick = (e) => copyInvite(e.currentTarget);
$('#roomPill').onclick = () => copyInvite();
$('#leaveBtn').onclick = () => {
  const lobbyGuest = F?.room.phase !== 'play' && F?.room.host !== F?.room.you;
  modal(`<h2>Leave the table?</h2><p>${lobbyGuest ? 'Your seat opens up for someone else.' : 'Your seat stays yours. Come back with the invite link, or the host can let a bot play it.'}</p><div class="foot"><button class="btn" data-m="close">Stay</button><button class="btn primary" data-m="leave">Leave</button></div>`, {
    leave: () => { if (lobbyGuest) send({ type: 'leave' }); else { if (ws) ws.onclose = null; ws?.close(); } location.href = '/'; },
  });
};

// ---------- helpers over the view ----------
const me = () => V.players.find((p) => p.id === F.room.you);
const seatOf = (id) => F.room.seats.find((s) => s.id === id) ?? { name: id, color: '#ccc' };
const pname = (id) => (id === F.room.you ? 'You' : seatOf(id).name);
const who = (id) => `<b class="who" style="--pc:${seatOf(id).color}">${esc(pname(id))}</b>`;
const region = (id) => V.regions.find((r) => r.id === id);
const rname = (id) => (id === 'castillo' ? 'Castillo' : id == null ? 'Court' : region(id)?.name ?? id);
const unlocked = () => V.regions.filter((r) => r.id !== V.king);
const curCard = () => V.openCards.find((c) => c.id === V.turn?.cardId);
const scoresAt = (id) => V.tiles.find((t) => t.location === id)?.scores ?? (id === 'castillo' ? V.pack.castilloScores : region(id).scores);
const mapCount = (pid) => sum(V.regions, (r) => r.pieces[pid]);
const opponentsOf = (pid) => { const i = V.players.findIndex((p) => p.id === pid); return V.players.map((_, k) => V.players[(i + k) % V.players.length].id).slice(1); };
const isHost = () => F.room.host === F.room.you;
const tileLabel = (t) => t.scores.filter((v, i) => v || i === 0).join('/');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const SPANISH = {
  Intrigue: 'Intriga', Veto: 'Veto', 'Decay of Authority': 'Decadencia', 'Return One Each': 'Destierro', 'Angry King!': '¡El Rey se enoja!', 'Civil War': 'Guerra civil',
  'Secret Withdrawal': 'Retirada secreta', 'Special Scoring': 'Recuento', Outposts: 'Avanzadas', Fiesta: 'Fiesta', Revelation: 'Revelación', Fair: 'Feria',
  'Mobile Scoreboard': 'Marcador móvil', 'Power of the Cards': 'Poder de las cartas', 'The Court': 'La Corte', Grande: 'El Grande', Eviction: 'Desahucio',
  'Royal Advisor': 'Consejero real', "King's Card": 'Carta del Rey',
};
const ICON = {
  king: 'M3 18h18M4 18L3 7l5 4 4-7 4 7 5-4-1 11', move: 'M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4', 'place-own': 'M5 14a7 7 0 0114 0v2H5zM5 19h14M12 7V4',
  either: 'M4 8h14M14 4l4 4-4 4M5 19h14M8 15a4 4 0 018 0', veto: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8 9l8 6M16 9l-8 6', decay: 'M20 12H7M11 7l-5 5 5 5M20 5v14',
  'return-each': 'M20 12H7M11 7l-5 5 5 5M20 5v14', withdrawal: 'M3 7l4 3 5-6 5 6 4-3-2 11H5zM3 21L21 3', 'secret-withdrawal': 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v9l6 4',
  'score-region': 'M3 9l2-5h14l2 5M3 9h18M5 9v10h14V9M9 19v-6h6v6', 'score-tier': 'M7 21V8l-1-3h2v2h2V5h2v2h2V5h2l-1 3v13M5 21h14M10 21v-5h4v5',
  'score-castillo': 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6', 'score-first-only': 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.7L7.1 18.2 8 12.7 4 8.8 9.5 8z',
  'score-extreme': 'M4 20V10M10 20V4M16 20v-8M22 20H2', 'scoring-tile': 'M12 3a5 5 0 100 10 5 5 0 000-10zM8 13l-2 8 6-3 6 3-2-8', 'recover-power': 'M12 3v6M12 15v6M3 12h6M15 12h6M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3',
  'court-gain': 'M4 12h13M13 7l5 5-5 5M4 6v12', 'move-grande': 'M3 11l9-7 9 7M6 10v10h12V10M10 20v-5h4v5', 'secret-scoring': 'M4 4l12 12M20 4L8 16M3 17l4 4M21 17l-4 4',
  eviction: 'M3 11l9-7 9 7M6 10v10h5M16 14l5 3-5 3M11 17h10',
};
const icon = (kind, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[kind] ?? ICON.king}"/></svg>`;
const kindOf = (card) => card.effect.kind;
function cardHTML(c, { big = false } = {}) {
  return `<div class="cardface${big ? ' big' : ''}${c.stack === 4 ? ' king' : ''}"><span class="stack" title="Stack ${c.stack + 1}">${ROMAN[c.stack]}</span>${icon(kindOf(c))}
    <span class="nm">${esc(c.name)}${SPANISH[c.name] && SPANISH[c.name] !== c.name ? ` <i>${esc(SPANISH[c.name])}</i>` : ''}</span>
    <span class="tx">${esc(c.text)}</span><span class="pl" title="Place up to ${c.placements}"><b>${c.placements}</b><small>place</small></span></div>`;
}

// ---------- frames ----------
function onFrame(f) {
  const first = fresh; fresh = false;
  const prevPhase = F?.room.phase;
  F = f; V = f.view;
  for (const c of V?.openCards ?? []) cardNames[c.id] = c.name;
  const events = f.events.filter((e) => e.seq > lastSeq);
  if (first || f.events[0]?.seq > lastSeq + 1 && events.length === f.events.length) chronicle = [];
  lastSeq = Math.max(lastSeq, f.seq);
  if (f.room.phase === 'lobby') { lastSeq = f.seq; chronicle = []; }
  chronicle.push(...events);
  chronicle = chronicle.slice(-200);
  $('#roomCode').textContent = f.room.code;
  if (f.room.phase === 'lobby') { show('lobby'); closeResults(); closeModal(); renderLobby(); scene?.dispose(); scene = null; sceneKey = ''; return; }
  show('table');
  if (prevPhase === 'over' && f.room.phase === 'play') { closeModal(); endShownFor = 0; }
  syncScene(first ? [] : events);
  render();
  if (!first) react(events);
  else if (f.room.phase === 'over') showEnd();
}

function react(events) {
  const mine = F.room.you;
  for (const e of events) {
    switch (e.t) {
      case 'start': flash(`Game ${e.game}`, 'The Grandes take their seats'); sfx('gate'); break;
      case 'round': flash(`Round ${e.round}`, V.round % 3 === 0 ? 'General scoring at the end of this round' : 'New court cards are revealed'); sfx('card'); break;
      case 'bid': sfx('bid'); break;
      case 'turn': if (e.player === mine) { flash('Your turn', 'Recruit, then take a court card'); sfx('turn'); } break;
      case 'choose': sfx('card'); break;
      case 'place': if (sum(e.placements.filter((m) => m.to !== 'castillo'), (m) => m.count)) sfx('place'); break;
      case 'castillo': flash(`${pname(e.player)} ${e.player === mine ? 'throw' : 'throws'} ${e.count} into the Castillo`, '', seatOf(e.player).color); sfx('castle'); break;
      case 'special': sfx(e.kind === 'move' || e.kind === 'either' ? 'march' : e.kind === 'withdrawal' || e.kind === 'decay' ? 'clash' : 'card'); break;
      case 'veto-ask': if (V.pending?.queue?.[0]?.player === mine) { flash('Veto?', 'You may stop this action'); sfx('veto'); } break;
      case 'veto': if (e.prevent) { flash('Veto!', `${pname(e.player)} ${e.player === mine ? 'stop' : 'stops'} the action`, seatOf(e.player).color); sfx('veto'); } break;
      case 'return': sfx('fight'); break;
      case 'king': flash('The King moves', `to ${rname(e.to)}`); sfx('king'); break;
      case 'disc': sfx('disc'); break;
      case 'general': flash('General scoring', 'Set your secret disc for the Castillo'); sfx('gate'); break;
      case 'reveal': sfx('reveal'); break;
      case 'end': sfx('win'); break;
    }
  }
  const scoring = events.filter((e) => e.t === 'score' || e.t === 'reveal');
  const ending = events.some((e) => e.t === 'end');
  if (scoring.length) idle().then(() => showResults(events)).then(() => ending && showEnd());
  else if (ending) idle().then(showEnd);
}

// ---------- rendering ----------
function render() {
  if (!V) return;
  renderStatus(); renderPlayers(); renderTrack(); renderCards(); renderLog(); renderPrompt();
}
const PHASE = { power: 'Bidding', recruit: 'Recruiting', 'choose-action': 'Choosing a card', place: 'Placing', special: 'Action', veto: 'Veto', response: 'Angry King', secret: 'Secret discs', finished: 'Final scores' };
function renderStatus() {
  const pips = V.roundSchedule.map((r, i) => `<span class="rd${r % 3 === 0 ? ' gs' : ''}${i < V.roundIndex ? ' done' : ''}${i === V.roundIndex && V.phase !== 'finished' ? ' now' : ''}" title="Round ${r}${r % 3 === 0 ? ', general scoring' : ''}">${r}</span>`).join('');
  $('#status').innerHTML = `<div class="rounds">${pips}</div><div class="phase"><b>${PHASE[V.phase]}</b><span>King in ${esc(rname(V.king))}</span><span class="decks" title="Cards left in stacks I to IV">${V.deckCounts.slice(0, 4).join(' / ')}</span></div>`;
}
function renderPlayers() {
  const order = V.turnOrder?.length && Object.keys(V.bids).length === V.players.length ? V.turnOrder.map((i) => V.players[i].id) : [];
  $('#players').innerHTML = V.players.map((p, i) => {
    const s = seatOf(p.id), mine = p.id === F.room.you, acting = V.awaiting.includes(p.id);
    const castillo = mine ? V.castillo[p.id] : '?';
    const bid = V.bids[p.id];
    const veto = V.vetoes.filter((v) => v.player === p.id).length;
    const cover = isHost() && F.room.phase === 'play' && !s.bot && !mine && (!s.online || s.away)
      ? `<button class="mini" data-cover="${p.id}" data-on="${s.away ? '' : '1'}">${s.away ? 'Bot playing · stop' : 'Let a bot play'}</button>` : '';
    return `<div class="pp${acting ? ' acting' : ''}${mine ? ' me' : ''}${s.online ? '' : ' off'}" style="--pc:${s.color}">
      <div class="top"><i class="dot"></i><span class="nm">${esc(s.name)}${mine ? ' <small>(you)</small>' : ''}${s.bot ? ' <small class="tag">bot</small>' : ''}${s.away ? ' <small class="tag">bot covers</small>' : ''}</span>
      ${V.players[V.firstPlayer]?.id === p.id ? '<span class="first" title="Bids first this round">&#9819;</span>' : ''}<span class="sc">${p.score}</span></div>
      <div class="stats"><span title="Court: Caballeros ready to place"><b>${p.court}</b><small>Court</small></span><span title="Province: the supply"><b>${p.province}</b><small>Province</small></span><span title="${mine ? 'Your Caballeros in the Castillo' : 'Hidden in the Castillo'}"><b>${castillo}</b><small>Castillo</small></span><span title="Caballeros in regions"><b>${mapCount(p.id)}</b><small>Map</small></span></div>
      <div class="line">${bid ? `<span class="bid">Power <b>${bid}</b>${order.length ? ` · ${order.indexOf(p.id) + 1}${['st', 'nd', 'rd'][order.indexOf(p.id)] ?? 'th'}` : ''}</span>` : V.phase === 'power' ? '<span class="dim">no bid yet</span>' : ''}
      <span class="dim">Grande: ${esc(rname(p.grande))}</span><span class="dim">${p.powerCount} cards</span>${veto ? `<span class="veto" title="Holds a Veto">Veto</span>` : ''}</div>${cover}</div>`;
  }).join('');
  for (const b of $$('[data-cover]')) b.onclick = () => send({ type: 'cover', seat: b.dataset.cover, on: b.dataset.on === '1' });
}
function renderTrack() {
  const top = Math.max(...V.players.map((p) => p.score));
  const max = Math.max(100, Math.ceil((top + 5) / 10) * 10);
  const ticks = Array.from({ length: max / 10 + 1 }, (_, i) => `<span class="tick" style="left:${(i * 10 / max) * 100}%">${i * 10}</span>`).join('');
  const sorted = [...V.players].sort((a, b) => a.score - b.score);
  const marks = V.players.map((p) => `<span class="mk" style="left:${(p.score / max) * 100}%;--pc:${seatOf(p.id).color};--lane:${sorted.indexOf(p)}" title="${esc(seatOf(p.id).name)}: ${p.score}"><b>${p.score}</b></span>`).join('');
  $('#track').innerHTML = `<div class="line">${ticks}${marks}</div>`;
}
function renderCards() {
  const pickable = myTurn() && V.phase === 'choose-action';
  const held = V.vetoes.map((v) => `<div class="held" style="--pc:${seatOf(v.player).color}">${icon('veto')}<span>${esc(seatOf(v.player).name)} holds a Veto until round ${v.expires}</span></div>`).join('');
  $('#cards').innerHTML = V.openCards.map((c) => `<button class="cardbtn${pickable ? ' playable' : ''}${D.cardId === c.id ? ' sel' : ''}${V.turn?.cardId === c.id ? ' taken' : ''}" data-card="${c.id}" ${pickable ? '' : 'tabindex="-1"'}>${cardHTML(c)}</button>`).join('') + held
    + (V.openCards.length ? '' : '<p class="dim">The next cards are revealed at the start of the round.</p>');
  for (const b of $$('[data-card]')) b.onclick = () => { if (!pickable) return; D.cardId = b.dataset.card; sfx('card'); renderCards(); renderPrompt(); };
}
function renderLog() {
  const el = $('#log');
  el.innerHTML = chronicle.slice(-60).map((e) => `<p class="${e.t}"${e.player ? ` style="--pc:${seatOf(e.player).color}"` : ''}>${esc(e.text)}</p>`).join('');
  el.scrollTop = el.scrollHeight;
}
function renderFan(sel, playable) {
  const hand = new Set(me().powers);
  const played = new Map(Object.entries(V.bids).map(([id, v]) => [v, id]));
  $('#fan').innerHTML = Array.from({ length: 13 }, (_, i) => i + 1).map((n, i) => {
    const by = played.get(n), ok = playable && hand.has(n) && !by;
    const cls = hand.has(n) ? (by ? ' blocked' : '') : by === F.room.you ? ' played' : ' spent';
    return `<button class="power${cls}${ok ? ' playable' : ''}${sel === n ? ' sel' : ''}" data-power="${n}" style="--r:${((i - 6) * 2.2).toFixed(1)}deg;--y:${((i - 6) ** 2 * 0.55).toFixed(1)}px" ${ok ? '' : 'disabled'} title="Power ${n}: recruit up to ${V.pack.recruitment[n]}${by ? `. Played by ${esc(seatOf(by).name)}` : ''}"><i>${n}</i><span>+${V.pack.recruitment[n]}</span>${by && by !== F.room.you ? `<em style="--pc:${seatOf(by).color}"></em>` : ''}</button>`;
  }).join('');
  for (const b of $$('[data-power]')) {
    b.onclick = () => { D.value = Number(b.dataset.power); sfx('card'); renderPrompt(); };
    b.ondblclick = () => act({ type: 'play-power', value: Number(b.dataset.power) });
  }
}

// ---------- prompts ----------
const myTurn = () => V && F.room.phase === 'play' && V.awaiting.includes(F.room.you);
function draftKey() {
  return JSON.stringify([F.room.games, V.phase, V.round, V.turn?.player, V.turn?.cardId, V.turn?.steps?.length, V.pending?.kind, V.pending?.index, V.pending?.queue?.length, Object.keys(V.bids).length, myTurn()]);
}
function renderPrompt() {
  if (!V) return;
  const key = draftKey();
  if (key !== D.key) D = { key };
  const p = myTurn() ? buildPrompt() : waitingPrompt();
  const pick = p.pick ?? { regions: [], castillo: false, multi: false };
  pickHandler = p.onPick ?? null;
  scene?.setPick(pick);
  const dock = $('#dock');
  dock.classList.toggle('mine', myTurn());
  const targets = [...pick.regions, ...(pick.castillo ? ['castillo'] : [])];
  const chips = targets.length ? `<div class="targets" aria-label="Choose on the map or here">${targets.map((id) => `<button class="chip ghost" data-pick="${id}">${esc(rname(id))}</button>`).join('')}</div>` : '';
  dock.innerHTML = `<div class="ptitle">${p.title}</div>${p.hint ? `<div class="phint">${p.hint}</div>` : ''}${p.body ?? ''}${chips}
    ${p.buttons?.length ? `<div class="pbtns">${p.buttons.map((b, i) => `<button class="btn${b.primary ? ' primary' : ''}" data-b="${i}" ${b.disabled || D.sent ? 'disabled' : ''}>${b.label}</button>`).join('')}</div>` : ''}`;
  for (const b of $$('[data-b]', dock)) b.onclick = () => p.buttons[b.dataset.b].run();
  for (const b of $$('[data-pick]', dock)) b.onclick = () => pickHandler?.(b.dataset.pick);
  for (const b of $$('[data-on]', dock)) if (p.on?.[b.dataset.on]) b.onclick = () => { p.on[b.dataset.on](b.dataset.v); };
  for (const s of $$('select[data-sel]', dock)) s.onchange = () => p.on?.[s.dataset.sel]?.(s.value);
  renderFan(V.phase === 'power' ? D.value : null, myTurn() && V.phase === 'power');
}
const rerender = () => { renderPrompt(); renderCards(); };
const stepper = (name, value, min, max, label = '') => `<span class="stepper">${label ? `<small>${label}</small>` : ''}<button data-on="${name}" data-v="-1" ${value <= min ? 'disabled' : ''} aria-label="Fewer">&minus;</button><b>${value}</b><button data-on="${name}" data-v="1" ${value >= max ? 'disabled' : ''} aria-label="More">+</button></span>`;
const tally = (name, entries) => entries.length ? `<div class="tally">${entries.map(([id, n, extra = '']) => `<span class="chip on">${esc(rname(id))} <b>${n}</b>${extra}<button data-on="${name}" data-v="${id}" aria-label="Remove one">&times;</button></span>`).join('')}</div>` : '';
const skipBtn = { label: 'Skip the action', run: () => act({ type: 'special', skip: true }) };

function waitingPrompt() {
  if (F.room.phase === 'over' || V.phase === 'finished') return { title: 'The game is over', hint: 'Final standings are on the scoreboard.', buttons: [{ label: 'Show results', primary: true, run: showEnd }] };
  const names = V.awaiting.map(who).join(', ');
  const verbs = { power: 'to play a Power card', recruit: 'to recruit', 'choose-action': 'to choose a court card', place: 'to place Caballeros', special: 'to use the action', veto: 'to decide on the Veto', response: 'to return 3 Caballeros' };
  if (V.phase === 'secret') {
    const done = V.pending.submitted ?? [];
    const mineDone = V.pending.choices[F.room.you];
    const waiting = V.pending.players.filter((id) => !done.includes(id));
    return {
      title: `Waiting for ${waiting.map(who).join(', ')}`,
      hint: `${secretTitle()}.${V.pending.players.includes(F.room.you) ? ` Your disc: <b>${esc(rname(mineDone))}</b>.` : ''}`,
      body: `<div class="discs">${V.pending.players.map((id) => `<span class="chip${done.includes(id) ? ' on' : ''}" style="--pc:${seatOf(id).color}">${esc(pname(id))} ${done.includes(id) ? '&#128274;' : '...'}</span>`).join('')}</div>`,
    };
  }
  let hint = '';
  if (V.turn?.cardId && ['place', 'special', 'veto', 'response'].includes(V.phase)) hint = `Playing <b>${esc(curCard()?.name)}</b>: ${esc(curCard()?.text)}`;
  if (V.phase === 'veto') { const ann = [...chronicle].reverse().find((e) => e.t === 'special'); if (ann) hint = esc(ann.text); }
  return { title: `Waiting for ${names} ${verbs[V.phase] ?? ''}`, hint };
}
function secretTitle() {
  const p = V.pending;
  return { general: 'General scoring: where do the Castillo Caballeros go?', eviction: `Eviction from ${rname(p.source)}`, 'secret-withdrawal': p.count === 'all' ? 'Civil War: each rival empties one region' : `Secret withdrawal: each rival returns ${p.count} from one region`, 'secret-scoring': 'Secret scoring: regions picked by exactly one player score' }[p.kind];
}

function buildPrompt() {
  switch (V.phase) {
    case 'power': return powerPrompt();
    case 'recruit': return recruitPrompt();
    case 'choose-action': return choosePrompt();
    case 'place': return placePrompt();
    case 'special': return specialPrompt();
    case 'veto': return vetoPrompt();
    case 'response': return responsePrompt();
    case 'secret': return secretPrompt();
    default: return waitingPrompt();
  }
}

function powerPrompt() {
  const v = D.value, rec = V.pack.recruitment;
  const played = Object.entries(V.bids).map(([id, n]) => `${who(id)} ${n}`).join(', ');
  return {
    title: 'Play a Power card',
    hint: v ? `Power <b>${v}</b> recruits up to <b>${rec[v]}</b> Caballeros. Higher cards choose a court card earlier.` : `Pick a card from your hand below. The highest card acts first and lower cards recruit more. A value already played this round is blocked.${played ? ` Played: ${played}.` : ''}`,
    buttons: [{ label: v ? `Play Power ${v}` : 'Play', primary: true, disabled: !v, run: () => act({ type: 'play-power', value: v }) }],
  };
}

function recruitPrompt() {
  const p = me(), limit = V.pack.recruitment[V.bids[p.id]], onField = sum(unlocked(), (r) => r.pieces[p.id]);
  const max = Math.min(limit, p.province + onField);
  D.count ??= Math.min(limit, p.province);
  D.fb ??= {};
  const need = Math.max(0, D.count - p.province), got = sum(Object.values(D.fb));
  if (got > need) D.fb = {};
  const left = (id) => region(id).pieces[p.id] - (D.fb[id] ?? 0);
  const fbRegions = need ? unlocked().filter((r) => left(r.id) > 0).map((r) => r.id) : [];
  const fallback = Object.entries(D.fb).filter(([, n]) => n > 0).map(([region, count]) => ({ region, count }));
  return {
    title: `Recruit up to ${limit}`,
    hint: need ? `Your Province has only ${p.province}. Call back ${need - got} more of your own from the map (never the King's region).` : `Move Caballeros from your Province (${p.province}) to your Court (${p.court}).`,
    body: `<div class="row">${stepper('count', D.count, 0, max, 'Caballeros')}</div>${tally('unfb', fallback.map((m) => [m.region, m.count]))}`,
    pick: { regions: got < need ? fbRegions : [], castillo: false, multi: true },
    onPick: (id) => { if (fbRegions.includes(id) && got < need) { D.fb[id] = (D.fb[id] ?? 0) + 1; sfx('click'); rerender(); } },
    on: {
      count: (d) => { D.count = Math.max(0, Math.min(max, D.count + Number(d))); rerender(); },
      unfb: (id) => { D.fb[id] -= 1; rerender(); },
    },
    buttons: [{ label: `Recruit ${D.count}`, primary: true, disabled: need !== got, run: () => act({ type: 'recruit', count: D.count, ...(fallback.length ? { fallback } : {}) }) }],
  };
}

function choosePrompt() {
  const c = V.openCards.find((x) => x.id === D.cardId);
  if (!c) {
    return {
      title: 'Choose a court card',
      hint: 'Pick one of the open cards. It sets how many Caballeros you may place next to the King and which action you get.',
      body: `<div class="choices">${V.openCards.map((x) => `<button class="chip" data-on="card" data-v="${x.id}">${ROMAN[x.stack]} · ${esc(x.name)}</button>`).join('')}</div>`,
      on: { card: (id) => { D.cardId = id; sfx('card'); rerender(); } },
    };
  }
  return {
    title: `Take ${esc(c.name)}?`,
    hint: 'Choose the order. The action and the placement both happen this turn.',
    body: cardHTML(c, { big: true }),
    buttons: [
      { label: 'Place first, then act', primary: true, run: () => act({ type: 'choose-action', cardId: c.id, order: 'place-first' }) },
      { label: 'Act first, then place', run: () => act({ type: 'choose-action', cardId: c.id, order: 'special-first' }) },
      { label: 'Other card', run: () => { D.cardId = null; rerender(); } },
    ],
  };
}

// Placing several Caballeros one click at a time, into regions (and the Castillo when allowed).
function placementBuilder({ max, regions, castillo, title, hint, done }) {
  D.pl ??= {};
  const total = sum(Object.values(D.pl));
  const list = Object.entries(D.pl).filter(([, n]) => n > 0);
  return {
    title, hint: `${hint} <b>${total}</b> of ${max} chosen.`,
    body: tally('unplace', list.map(([id, n]) => [id, n])),
    pick: { regions: total < max ? regions : [], castillo: castillo && total < max, multi: true },
    onPick: (id) => { if (total < max && (regions.includes(id) || (castillo && id === 'castillo'))) { D.pl[id] = (D.pl[id] ?? 0) + 1; sfx('place'); rerender(); } },
    on: { unplace: (id) => { D.pl[id] -= 1; rerender(); } },
    buttons: [
      { label: total ? `Place ${total}` : 'Place none', primary: true, run: () => done(list.map(([to, count]) => ({ to, count }))) },
      ...(total ? [{ label: 'Clear', run: () => { D.pl = {}; rerender(); } }] : []),
    ],
  };
}

function placePrompt() {
  const c = curCard(), p = me(), max = Math.min(c.placements, p.court);
  const then = V.turn.steps.length > 1 ? ' Your action comes next.' : '';
  return placementBuilder({
    max, regions: region(V.king).neighbors, castillo: true,
    title: `Place up to ${max} Caballeros`,
    hint: `${esc(c.name)} lets you place ${c.placements} from your Court (${p.court}) into regions next to the King in ${esc(rname(V.king))}, or into the Castillo.${then}`,
    done: (placements) => act({ type: 'place', placements }),
  });
}

function scoreTargets(e) {
  if (e.kind === 'score-tier') return V.regions.filter((r) => e.values.includes(scoresAt(r.id)[0])).map((r) => r.id);
  if (e.kind === 'score-first-only') return V.regions.map((r) => r.id);
  if (e.kind === 'score-extreme') {
    const totals = V.regions.map((r) => [r.id, sum(Object.values(r.pieces))]).filter(([, n]) => n > 0);
    if (!totals.length) return [];
    const pick = (e.which === 'most' ? Math.max : Math.min)(...totals.map(([, n]) => n));
    return totals.filter(([, n]) => n === pick).map(([id]) => id);
  }
  return null;
}

function specialPrompt() {
  const c = curCard(), e = c.effect;
  const then = V.turn.steps.length > 1 ? ' Placement comes next.' : '';
  const head = { title: `${esc(c.name)}`, hint: `${esc(c.text)}${then}` };
  const withSkip = (p) => ({ ...head, ...p, hint: p.hint ?? head.hint, buttons: [...(p.buttons ?? []), skipBtn] });
  const regionsFromLegal = () => F.legal.filter((x) => x.region).map((x) => x.region);
  const pickOne = (label, sendFor) => {
    const options = regionsFromLegal();
    return withSkip({
      body: D.region ? `<p class="sel">Chosen: <b>${esc(rname(D.region))}</b></p>` : '<p class="dim">Click a highlighted region.</p>',
      pick: { regions: options.filter((id) => id !== 'castillo'), castillo: options.includes('castillo'), multi: false },
      onPick: (id) => { if (options.includes(id)) { D.region = id; scene?.focus?.(id); sfx('click'); rerender(); } },
      buttons: [{ label: D.region ? `${label} ${esc(rname(D.region))}` : label, primary: true, disabled: !D.region, run: () => act(sendFor(D.region)) }],
    });
  };
  const confirmOnly = (label, extra = '') => withSkip({ body: extra, buttons: [{ label, primary: true, run: () => act({ type: 'special' }) }] });
  const kind = e.kind;
  if (kind === 'either') {
    if (D.option == null) {
      return withSkip({
        body: `<div class="choices"><button class="chip" data-on="opt" data-v="0">Move your own Caballeros away from one region</button><button class="chip" data-on="opt" data-v="1">Place up to 2 from Court into any regions</button></div>`,
        on: { opt: (v) => { D.option = Number(v); rerender(); } },
      });
    }
    const sub = e.options[D.option];
    return withSkip(sub.kind === 'move' ? moveBuilder(sub, { option: D.option }) : reinforceBuilder(sub, { option: D.option }));
  }
  switch (kind) {
    case 'move': return withSkip(moveBuilder(e, {}));
    case 'place-own': return withSkip(reinforceBuilder(e, {}));
    case 'king': return pickOne('Send the King to', (region) => ({ type: 'special', region }));
    case 'move-grande': return pickOne('Move your Grande to', (region) => ({ type: 'special', region }));
    case 'score-region': return pickOne('Score', (region) => ({ type: 'special', region }));
    case 'eviction': return pickOne('Evict from', (region) => ({ type: 'special', region }));
    case 'veto': return confirmOnly('Take the Veto', '<p class="dim">The card stays with you. Once, until the end of next round, you may stop another player\'s announced action, fully or partly.</p>');
    case 'decay': return confirmOnly('Strip their Courts');
    case 'withdrawal': return confirmOnly('Anger the King', '<p class="dim">Each rival chooses which 3 Caballeros to return, from Court or regions.</p>');
    case 'secret-withdrawal': return confirmOnly('Force the withdrawal', '<p class="dim">Each rival secretly picks a region on their disc.</p>');
    case 'secret-scoring': return confirmOnly('Call for discs', '<p class="dim">Everyone, you included, secretly picks a region.</p>');
    case 'score-castillo': return confirmOnly('Score the Castillo');
    case 'return-each': return withSkip(returnEachBuilder());
    case 'scoring-tile': return withSkip(tileBuilder());
    case 'recover-power': {
      const values = F.legal.filter((x) => x.value).map((x) => x.value);
      return withSkip({
        body: `<div class="choices">${values.map((v) => `<button class="chip${D.value === v ? ' on' : ''}" data-on="val" data-v="${v}">Power ${v}</button>`).join('')}</div>`,
        on: { val: (v) => { D.value = Number(v); rerender(); } },
        buttons: [{ label: D.value ? `Take back ${D.value}` : 'Take back', primary: true, disabled: !D.value, run: () => act({ type: 'special', value: D.value }) }],
      });
    }
    case 'court-gain': {
      const opts = F.legal.filter((x) => !x.skip);
      const label = (o) => o.fallback ? `Take ${o.count}: ${me().province} from the Province and ${o.fallback.map((m) => `${m.count} from ${rname(m.region)}`).join(', ')}` : `Take ${Math.min(2, me().province)} from the Province`;
      return withSkip({
        body: `<div class="choices">${opts.map((o, i) => `<button class="chip" data-on="cg" data-v="${i}">${esc(label(o))}</button>`).join('')}</div>`,
        on: { cg: (i) => { const { type, ...rest } = opts[i]; act({ type: 'special', ...rest }); } },
      });
    }
    case 'score-tier': case 'score-first-only': case 'score-extreme': {
      const targets = scoreTargets(e);
      D.order ??= targets;
      const changed = D.order.join() !== targets.join();
      return withSkip({
        body: targets.length
          ? `<p class="dim">These regions score, in this order. The order only matters if a Veto stops the scoring partway.</p><ol class="order">${D.order.map((id, i) => `<li><span>${esc(rname(id))} <small>${scoresAt(id).join('/')}</small></span>${i ? `<button class="mini" data-on="up" data-v="${i}" aria-label="Earlier">&uarr;</button>` : ''}</li>`).join('')}</ol>`
          : '<p class="dim">No region qualifies right now. Scoring does nothing.</p>',
        on: { up: (i) => { i = Number(i); const o = [...D.order]; [o[i - 1], o[i]] = [o[i], o[i - 1]]; D.order = o; rerender(); } },
        buttons: [{ label: 'Score now', primary: true, run: () => act({ type: 'special', ...(changed ? { order: D.order } : {}) }) }],
      });
    }
  }
  return withSkip({ buttons: [{ label: 'Use the action', primary: true, run: () => act({ type: 'special' }) }] });
}

function reinforceBuilder(e, extra) {
  const p = me(), max = Math.min(e.max, p.court);
  return placementBuilder({
    max, regions: unlocked().map((r) => r.id), castillo: false,
    title: `Place up to ${max} more`, hint: `From your Court (${p.court}) into any regions except the King's. Never the Castillo.`,
    done: (placements) => act({ type: 'special', ...extra, placements }),
  });
}

function moveBuilder(e, extra) {
  const mine = F.room.you;
  D.moves ??= [];
  const total = sum(D.moves, (m) => m.count), own = sum(D.moves.filter((m) => m.player === mine), (m) => m.count);
  const allowed = (pid) => e.owner === 'any' || (e.owner === 'own') === (pid === mine);
  const cap = (pid) => Math.min((e.max ?? Infinity) - total, pid === mine ? (e.maxOwn ?? Infinity) - own : (e.maxOpposing ?? Infinity) - (total - own));
  const used = (rid, pid) => sum(D.moves.filter((m) => m.from === rid && m.player === pid), (m) => m.count);
  const avail = (rid, pid) => region(rid).pieces[pid] - used(rid, pid);
  const movable = (rid, pid) => allowed(pid) && avail(rid, pid) > 0 && cap(pid) > 0;
  const sources = unlocked().filter((r) => (e.source !== 'one' || !D.moves.length || D.moves[0].from === r.id) && V.players.some((p) => movable(r.id, p.id))).map((r) => r.id);
  const owners = D.from ? V.players.filter((p) => movable(D.from, p.id)).map((p) => p.id) : [];
  if (D.from && owners.length === 1) D.who = owners[0];
  const maxN = D.from && D.who ? Math.min(avail(D.from, D.who), cap(D.who)) : 0;
  if (maxN) D.n = Math.max(1, Math.min(maxN, D.n ?? maxN));
  const dests = D.from && D.who ? unlocked().map((r) => r.id).filter((id) => id !== D.from) : [];
  const limits = [e.max != null ? `up to ${e.max} in all` : 'any number', e.maxOwn != null ? `${e.maxOwn} of yours` : '', e.maxOpposing != null ? `${e.maxOpposing} of rivals'` : '', e.owner === 'own' ? 'your own only' : e.owner === 'opposing' ? 'rivals only' : '', e.source === 'one' ? 'all from one region' : ''].filter(Boolean).join(', ');
  let step = '<p class="dim">Click a region to move Caballeros out of.</p>';
  if (!sources.length && !D.from) step = '<p class="dim">Nothing more can move.</p>';
  if (D.from && !D.who) step = `<p>From <b>${esc(rname(D.from))}</b>, whose Caballeros?</p><div class="choices">${owners.map((id) => `<button class="chip" data-on="who" data-v="${id}" style="--pc:${seatOf(id).color}">${esc(pname(id))} (${avail(D.from, id)})</button>`).join('')}</div>`;
  if (D.from && D.who) step = `<p>From <b>${esc(rname(D.from))}</b>: ${stepper('n', D.n, 1, maxN, `${esc(pname(D.who))}'s`)} Now click the destination region or the Castillo.</p>`;
  const list = D.moves.map((m, i) => `<li style="--pc:${seatOf(m.player).color}"><i class="dot"></i>${m.count} ${esc(m.player === mine ? 'of yours' : `of ${seatOf(m.player).name}'s`)}: ${esc(rname(m.from))} &rarr; ${esc(rname(m.to))}<button class="mini" data-on="unmove" data-v="${i}" aria-label="Undo this move">&times;</button></li>`).join('');
  return {
    hint: `${esc(curCard().text)} <span class="dim">(${limits})</span>`,
    body: `${list ? `<ul class="moves">${list}</ul>` : ''}${step}`,
    pick: D.from && D.who ? { regions: dests, castillo: true, multi: false } : { regions: sources, castillo: false, multi: false },
    onPick: (id) => {
      if (D.from && D.who) {
        if (id === D.from) { D.from = D.who = D.n = null; return rerender(); }
        if (id !== 'castillo' && !dests.includes(id)) return;
        const same = D.moves.find((m) => m.player === D.who && m.from === D.from && m.to === id);
        if (same) same.count += D.n; else D.moves.push({ player: D.who, from: D.from, to: id, count: D.n });
        D.from = D.who = D.n = null; sfx('march');
      } else if (sources.includes(id)) { D.from = id; D.who = null; D.n = null; scene?.focus?.(id); sfx('click'); }
      rerender();
    },
    on: {
      who: (id) => { D.who = id; D.n = null; rerender(); },
      n: (d) => { D.n += Number(d); rerender(); },
      unmove: (i) => { D.moves.splice(Number(i), 1); rerender(); },
    },
    buttons: [
      { label: D.moves.length ? `Carry out ${plural(total, 'move')}` : 'Move nobody', primary: true, run: () => act({ type: 'special', ...extra, moves: D.moves }) },
      ...(D.from ? [{ label: 'Cancel selection', run: () => { D.from = D.who = D.n = null; rerender(); } }] : []),
    ],
  };
}

function returnEachBuilder() {
  const required = opponentsOf(F.room.you).filter((id) => sum(unlocked(), (r) => r.pieces[id]) > 0);
  D.re ??= Object.fromEntries(required.map((id) => [id, unlocked().filter((r) => r.pieces[id] > 0).sort((a, b) => b.pieces[id] - a.pieces[id])[0].id]));
  return {
    body: required.length ? `<div class="formrows">${required.map((id) => `<label style="--pc:${seatOf(id).color}"><i class="dot"></i>${esc(seatOf(id).name)} returns one from <select data-sel="re:${id}">${unlocked().filter((r) => r.pieces[id] > 0).map((r) => `<option value="${r.id}" ${D.re[id] === r.id ? 'selected' : ''}>${esc(r.name)} (${r.pieces[id]})</option>`).join('')}</select></label>`).join('')}</div>` : '<p class="dim">No rival has a Caballero outside the King\'s region.</p>',
    on: Object.fromEntries(required.map((id) => [`re:${id}`, (v) => { D.re[id] = v; }])),
    buttons: [{ label: 'Send them home', primary: true, run: () => act({ type: 'special', removals: required.map((id) => ({ player: id, region: D.re[id] })) }) }],
  };
}

function tileBuilder() {
  const free = (loc) => !V.tiles.some((t) => t.location === loc);
  const movable = V.tiles.filter((t) => t.location !== V.king);
  if (movable.length === 1) D.tile ??= movable[0].id;
  const spots = unlocked().map((r) => r.id).filter(free);
  return {
    body: `<div class="choices">${V.tiles.map((t) => `<button class="chip${D.tile === t.id ? ' on' : ''}" data-on="tile" data-v="${t.id}" ${t.location === V.king ? 'disabled title="Stuck in the King\'s region"' : ''}>${tileLabel(t)} scoreboard · ${t.location ? esc(rname(t.location)) : 'beside the board'}</button>`).join('')}</div>${D.tile ? '<p class="dim">Now click the region or the Castillo that gets it.</p>' : ''}`,
    pick: D.tile ? { regions: spots, castillo: free('castillo'), multi: false } : null,
    onPick: (id) => { if (D.tile && (spots.includes(id) || (id === 'castillo' && free('castillo')))) act({ type: 'special', tileId: D.tile, region: id }); },
    on: { tile: (id) => { D.tile = id; rerender(); } },
  };
}

function vetoParts(command) {
  const card = curCard();
  const e = card.effect.kind === 'either' ? card.effect.options[command.option] : card.effect;
  for (const key of ['moves', 'placements', 'removals']) if (Array.isArray(command[key])) return command[key].length;
  return scoreTargets(e)?.length ?? 1;
}
function vetoPrompt() {
  const c = curCard(), cmd = V.pending.command, parts = vetoParts(cmd);
  const ann = [...chronicle].reverse().find((e) => e.t === 'special');
  D.after ??= 0;
  return {
    title: `Use your Veto against ${esc(c.name)}?`,
    hint: esc(ann?.text ?? c.text),
    body: parts > 1 ? `<div class="row">${stepper('after', D.after, 0, parts - 1, 'Let this many parts happen first')}</div><p class="dim">${D.after ? `The first ${D.after} of ${parts} parts go ahead, then the action stops.` : 'The whole action is stopped.'}</p>` : '<p class="dim">Your Veto card is spent if you use it.</p>',
    on: { after: (d) => { D.after = Math.max(0, Math.min(parts - 1, D.after + Number(d))); rerender(); } },
    buttons: [
      { label: D.after ? `Veto after ${D.after}` : 'Veto it', primary: true, run: () => act({ type: 'veto', prevent: true, ...(D.after ? { after: D.after } : {}) }) },
      { label: 'Let it happen', run: () => act({ type: 'veto', prevent: false }) },
    ],
  };
}

function responsePrompt() {
  const p = me(), max = V.pending.max;
  D.rc ??= 0; D.rf ??= {};
  const fromMap = sum(Object.values(D.rf)), total = D.rc + fromMap;
  const left = (id) => region(id).pieces[p.id] - (D.rf[id] ?? 0);
  const regions = unlocked().filter((r) => left(r.id) > 0).map((r) => r.id);
  return {
    title: `The King is angry: return ${max} Caballeros`,
    hint: `Take them from your Court (${p.court}) and/or your regions (not the King's). <b>${total}</b> of ${max} chosen.`,
    body: `<div class="row">${stepper('rc', D.rc, 0, Math.min(p.court, max - fromMap), 'From Court')}</div>${tally('unrf', Object.entries(D.rf).filter(([, n]) => n > 0))}`,
    pick: { regions: total < max ? regions : [], castillo: false, multi: true },
    onPick: (id) => { if (total < max && regions.includes(id)) { D.rf[id] = (D.rf[id] ?? 0) + 1; sfx('click'); rerender(); } },
    on: { rc: (d) => { D.rc = Math.max(0, D.rc + Number(d)); rerender(); }, unrf: (id) => { D.rf[id] -= 1; rerender(); } },
    buttons: [{ label: `Return ${total}`, primary: true, disabled: total !== max, run: () => act({ type: 'respond', removals: [...(D.rc ? [{ from: 'court', count: D.rc }] : []), ...Object.entries(D.rf).filter(([, n]) => n > 0).map(([from, count]) => ({ from, count }))] }) }],
  };
}

function secretPrompt() {
  const p = V.pending, options = F.legal.map((x) => x.region);
  const has = (id) => options.includes(id);
  const myCount = (id) => region(id)?.pieces[F.room.you] ?? 0;
  const text = {
    general: `You have <b>${V.castillo[F.room.you]}</b> in the Castillo. They move to the region on your disc (not the King's), or back to Court. The Castillo scores first, then the Caballeros move out and every region scores.`,
    eviction: `Your <b>${myCount(p.source)}</b> Caballeros leave ${esc(rname(p.source))}. Pick where they go. The King's region (${esc(rname(V.king))}) sends them to your Court.`,
    'secret-withdrawal': p.count === 'all' ? 'Pick a region where you have a Caballero. All of yours there return to the Province.' : `Pick a region where you have at least ${p.min}. ${p.count} of yours there return to the Province.`,
    'secret-scoring': 'Pick a region. Every region picked by exactly one player scores.',
  }[p.kind];
  const sel = D.disc;
  return {
    title: secretTitle(),
    hint: text,
    body: dial(options, sel, p.kind === 'general'),
    pick: { regions: options.filter((x) => x && x !== 'castillo'), castillo: false, multi: false },
    onPick: (id) => { if (has(id)) { D.disc = id; sfx('disc'); rerender(); } },
    on: { disc: (id) => { D.disc = id === 'court' ? null : id; sfx('disc'); rerender(); } },
    buttons: [{ label: sel === undefined ? 'Lock disc' : `Lock disc on ${esc(rname(sel))}`, primary: true, disabled: sel === undefined, run: () => act({ type: 'secret', region: D.disc }) }],
  };
}
// The secret disc: nine wedges in board order, Court at the hub for general scoring.
function dial(options, sel, court) {
  const n = V.regions.length, R = 92, r0 = 36, cx = 100, cy = 100;
  const pt = (a, rad) => [cx + rad * Math.sin(a), cy - rad * Math.cos(a)];
  const wedges = V.regions.map((reg, i) => {
    const a0 = (i / n) * 2 * Math.PI + 0.02, a1 = ((i + 1) / n) * 2 * Math.PI - 0.02, am = (a0 + a1) / 2;
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R), [x2, y2] = pt(a1, r0), [x3, y3] = pt(a0, r0), [tx, ty] = pt(am, (R + r0) / 2);
    const on = options.includes(reg.id);
    return `<g class="wedge${on ? '' : ' no'}${sel === reg.id ? ' sel' : ''}" ${on ? `data-on="disc" data-v="${reg.id}" role="button" tabindex="0" aria-label="${esc(reg.name)}"` : ''}><path d="M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z"/><text x="${tx}" y="${ty}" transform="rotate(${(am * 180) / Math.PI > 90 && (am * 180) / Math.PI < 270 ? (am * 180) / Math.PI + 180 : (am * 180) / Math.PI} ${tx} ${ty})">${esc(reg.name.replace('Castilla la ', 'C. '))}</text></g>`;
  }).join('');
  const i = V.regions.findIndex((x) => x.id === sel);
  const needle = i >= 0 ? `<path class="needle" d="M100 100L96 64L100 52L104 64Z" transform="rotate(${((i + 0.5) / n) * 360} 100 100)"/>` : '';
  const hub = court ? `<g class="wedge hub${sel === null ? ' sel' : ''}" data-on="disc" data-v="court" role="button" tabindex="0" aria-label="Court"><circle cx="100" cy="100" r="30"/><text x="100" y="104">Court</text></g>` : '<circle class="hubplain" cx="100" cy="100" r="30"/>';
  return `<div class="dialwrap"><svg class="dial" viewBox="0 0 200 200">${wedges}${needle}${hub}</svg></div>`;
}

// ---------- results, flashes, end ----------
let resultsT = 0;
function closeResults() { $('#results').hidden = true; clearTimeout(resultsT); }
function showResults(events) {
  const scores = events.filter((e) => e.t === 'score');
  const reveal = events.find((e) => e.t === 'reveal');
  const special = [...chronicle].reverse().find((e) => e.t === 'special');
  const general = scores.some((e) => e.general);
  const ids = V.players.map((p) => p.id);
  const totals = Object.fromEntries(ids.map((id) => [id, 0]));
  const rows = scores.map((s) => {
    for (const id of ids) totals[id] += s.points[id] ?? 0;
    const loc = s.location, reg = region(loc);
    const counts = (id) => (loc === 'castillo' || !reg.pieces[id] ? '' : reg.pieces[id]);
    const marks = loc !== 'castillo' ? `${V.king === loc ? ' <span title="The King is here: +2 to a sole leader">&#9819;</span>' : ''}${V.players.filter((p) => p.grande === loc).map((p) => ` <span class="g" style="--pc:${seatOf(p.id).color}" title="${esc(seatOf(p.id).name)}'s Grande: +2 to its owner as sole leader">G</span>`).join('')}` : '';
    return `<tr><th>${esc(rname(loc))}<small>${scoresAt(loc).filter((v, i) => i < (ids.length === 3 ? 2 : 3)).join(' / ')}</small>${marks}</th>${ids.map((id) => `<td style="--pc:${seatOf(id).color}"${s.points[id] ? ' class="pts"' : ''}>${s.points[id] ? `+${s.points[id]}` : '·'}${counts(id) !== '' && counts(id) !== undefined ? `<small>${counts(id)} cab.</small>` : ''}</td>`).join('')}</tr>`;
  }).join('');
  const revealHTML = reveal ? `<div class="revealed"><b>Discs revealed</b>${Object.entries(reveal.choices).map(([id, loc]) => `<span class="chip on" style="--pc:${seatOf(id).color}"><i class="dot"></i>${esc(pname(id))}: ${esc(rname(loc))}</span>`).join('')}</div>` : '';
  const title = general ? `General scoring · round ${V.phase === 'finished' ? V.round : V.roundSchedule[V.roundIndex - 1] ?? V.round}` : reveal && !scores.length ? secretTitleFor(reveal.kind) : special ? esc(cardNames[special.cardId] ?? 'Scoring') : 'Scoring';
  $('#results').innerHTML = `<div class="glass rescard"><h2>${title}</h2>${revealHTML}${scores.length ? `<table class="restable"><thead><tr><th></th>${ids.map((id) => `<th style="--pc:${seatOf(id).color}"><i class="dot"></i>${esc(pname(id))}</th>`).join('')}</tr></thead><tbody>${rows}</tbody>${scores.length > 1 ? `<tfoot><tr><th>Total</th>${ids.map((id) => `<td style="--pc:${seatOf(id).color}">+${totals[id]}</td>`).join('')}</tr></tfoot>` : ''}</table>` : ''}<div class="foot"><button class="btn primary" id="resOk">Continue</button></div></div>`;
  $('#results').hidden = false;
  if (scores.some((s) => Object.values(s.points).some((n) => n > 0))) { sfx('score'); setTimeout(() => sfx('coin'), 350); }
  clearTimeout(resultsT);
  return new Promise((resolve) => {
    const done = () => { closeResults(); resolve(); };
    $('#resOk').onclick = done;
    resultsT = setTimeout(done, general ? 14000 : 7000);
  });
}
const secretTitleFor = (kind) => ({ general: 'Castillo discs', eviction: 'Eviction', 'secret-withdrawal': 'Secret withdrawal', 'secret-scoring': 'Secret scoring' }[kind] ?? 'Discs');

let flashT = 0;
function flash(text, sub = '', color = '') {
  const el = $('#flash');
  el.innerHTML = `<div class="flash-in"${color ? ` style="--pc:${color}"` : ''}><b>${esc(text)}</b>${sub ? `<i>${esc(sub)}</i>` : ''}</div>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(flashT); flashT = setTimeout(() => el.classList.remove('show'), REDUCED ? 1000 : 2000);
}

function showEnd() {
  if (F.room.phase !== 'over' || endShownFor === F.room.games) return;
  endShownFor = F.room.games;
  const rows = [...V.players].sort((a, b) => b.score - a.score);
  const crown = V.winners.length > 1 ? `${V.winners.map((id) => esc(pname(id))).join(' and ')} share the crown` : `${esc(pname(V.winners[0]))} ${V.winners[0] === F.room.you ? 'win' : 'wins'} the crown`;
  modal(`<h2 class="endh">${crown}</h2><ol class="standings">${rows.map((p, i) => `<li style="--pc:${seatOf(p.id).color}"><span class="rank">${i + 1}</span><i class="dot"></i><span>${esc(seatOf(p.id).name)}${p.id === F.room.you ? ' (you)' : ''}</span><b>${p.score}</b></li>`).join('')}</ol>
    <div class="foot"><button class="btn" id="cheerBtn" data-m="cheer">Congratulate</button>${isHost() ? '<button class="btn" data-m="lobby">Back to lobby</button><button class="btn primary" data-m="rematch">Rematch</button>' : '<span class="dim">Waiting for the host to start a rematch.</span>'}<button class="btn" data-m="close">View the board</button></div>`, {
    cheer: () => send({ type: 'congrats' }),
    rematch: () => send({ type: 'start' }),
    lobby: () => send({ type: 'lobby' }),
  });
  if (V.winners.includes(F.room.you)) celebrate({ seed: 1, ribbons: true, sound: '/confetti-pop-sound-effect.mp3' });
  else celebrate({ seed: 2, ribbons: false });
}
function onCongrats(m) {
  const streamer = m.n % 2 === 0;
  celebrate({ seed: m.n, ribbons: streamer, sound: streamer ? '/confetti-pop-sound-effect.mp3' : '/confetti-pop.mp3' });
  const btn = $('#cheerBtn');
  if (btn) { btn.querySelector('.celebrate-count')?.remove(); const b = Object.assign(document.createElement('span'), { className: 'celebrate-count', textContent: '×' + m.n }); btn.append(b); setTimeout(() => b.remove(), 2000); }
}
function celebrate({ seed = 0, ribbons = true, sound, colors = ['#f0c878', '#f0509a', '#19c9b0', '#8c9bff'] } = {}) {
  if (sound && prefs.master > 0 && prefs.sfx > 0) {
    const clip = new Audio(sound);
    const forget = () => celebrationAudio.delete(clip);
    clip.volume = 0.2 * prefs.master * prefs.sfx;
    celebrationAudio.add(clip);
    clip.addEventListener('ended', forget, { once: true });
    clip.play().catch(forget);
  }
  if (REDUCED) return;
  const width = innerWidth, height = innerHeight;
  const layer = Object.assign(document.createElement('div'), { className: 'celebrate-layer' });
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement('i');
    const early = i % 4 === 0, dir = i % 8 === 0 ? -1 : 1;
    const origin = early ? width * (dir < 0 ? 0.1 : 0.9) : Math.random() * width;
    const drift = early ? dir * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    flake.style.background = colors[(i + seed) % colors.length];
    layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => {
      const p = f / 20;
      return { transform: `translate(${origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase)}px,${height * (early ? 0.77 : 1.07) * p}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 };
    });
    flake.animate(frames, { duration: early ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: 'both' }).finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement('canvas'), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext('2d');
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = 'round'; ink.lineJoin = 'round'; layer.append(canvas);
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
          ink.strokeStyle = colors[i % colors.length]; ink.lineWidth = r.thickness; ink.beginPath();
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

// ---------- lobby ----------
function renderLobby() {
  const R = F.room, host = isHost(), n = R.settings.seats;
  const slots = Array.from({ length: n }, (_, i) => R.seats[i]);
  const rows = slots.map((s) => s
    ? `<li class="${s.online ? '' : 'off'}" style="--pc:${s.color}"><i class="dot"></i><span>${esc(s.name)}${s.id === R.you ? ' <small>(you)</small>' : ''}</span>${s.id === R.host ? '<small class="tag gold">Host</small>' : ''}${s.bot ? '<small class="tag">Bot</small>' : ''}${!s.bot && !s.online ? '<small class="tag">away</small>' : ''}${host && s.id !== R.you ? `<button class="mini" data-l="remove" data-v="${s.id}">Remove</button>` : ''}</li>`
    : `<li class="open"><i class="dot"></i><span>Open seat</span>${host ? '<button class="mini" data-l="add-bot">Add bot</button>' : ''}</li>`).join('');
  const lock = host ? '' : 'disabled';
  const missing = n - R.seats.length;
  const note = host ? (missing ? `${plural(missing, 'seat')} still open. Share the invite or fill with bots.` : 'Everyone is seated.') : 'Waiting for the host to start.';
  $('#lobbyCard').innerHTML = `<div class="lhead"><h2>El Grande</h2><div class="code">Room <b>${esc(R.code)}</b></div></div>
    <div class="share"><input readonly value="${esc(inviteURL())}" aria-label="Invite link"><button class="btn" data-l="copy">Copy invite</button></div>
    <div class="lgrid">
      <section><h3>At the table</h3><ul class="seats">${rows}</ul>${host && missing ? '<button class="btn ghost wide" data-l="fill-bots">Fill empty seats with bots</button>' : ''}</section>
      <section><h3>House rules ${host ? '' : '<small>(the host decides)</small>'}</h3>
        <div class="rule"><div><b>Players</b><small>3 to 5 seats around the table.</small></div><div class="seg">${[3, 4, 5].map((k) => `<button data-l="seats" data-v="${k}" aria-pressed="${n === k}" ${lock || (k < R.seats.length ? 'disabled' : '')}>${k}</button>`).join('')}</div></div>
        <label class="rule"><div><b>Short game</b><small>Six rounds (2, 3, 5, 6, 8, 9). General scoring still follows rounds 3, 6 and 9.</small></div><input type="checkbox" data-l="shortGame" ${R.settings.shortGame ? 'checked' : ''} ${lock}></label>
        ${n === 3 ? `<label class="rule"><div><b>Merge stacks II and III</b><small>Three-player variant: one shuffled stack of both, so four cards are on offer each round.</small></div><input type="checkbox" data-l="mergeStacks" ${R.settings.mergeStacks ? 'checked' : ''} ${lock}></label>` : ''}
      </section>
    </div>
    <p class="note">${note}</p>
    <div class="foot">${host ? '' : '<button class="btn" data-l="leave">Leave</button>'}${host ? `<button class="btn primary" data-l="start" ${missing ? 'disabled' : ''}>Start the game</button>` : ''}</div>`;
  for (const b of $$('[data-l]', $('#lobbyCard'))) {
    const t = b.dataset.l;
    const run = {
      copy: () => copyInvite(b),
      'add-bot': () => send({ type: 'add-bot' }),
      'fill-bots': () => send({ type: 'fill-bots' }),
      remove: () => modal(`<h2>Remove ${esc(seatOf(b.dataset.v).name)}?</h2><p>The seat opens up again.</p><div class="foot"><button class="btn" data-m="close">Keep</button><button class="btn primary" data-m="ok">Remove</button></div>`, { ok: () => { send({ type: 'remove', seat: b.dataset.v }); closeModal(); } }),
      seats: () => send({ type: 'settings', seats: Number(b.dataset.v) }),
      shortGame: () => send({ type: 'settings', shortGame: b.checked }),
      mergeStacks: () => send({ type: 'settings', mergeStacks: b.checked }),
      start: () => { wake(); send({ type: 'start' }); },
      leave: () => { send({ type: 'leave' }); },
    }[t];
    if (b.type === 'checkbox') b.onchange = run; else b.onclick = run;
  }
}

// ---------- modal, toasts, rules ----------
function modal(html, handlers = {}) {
  $('#modalCard').innerHTML = html; $('#modal').hidden = false;
  for (const b of $$('[data-m]', $('#modalCard'))) b.onclick = () => (b.dataset.m === 'close' ? closeModal() : handlers[b.dataset.m]?.());
}
function closeModal() { $('#modal').hidden = true; }
$('#modal').onclick = (e) => { if (e.target.id === 'modal') closeModal(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); closeResults(); } });
function toast(text, cls = '') {
  const el = Object.assign(document.createElement('div'), { className: `toast ${cls}`, textContent: text });
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 3800);
}
$('#rulesBtn').onclick = () => modal(`<h2>How El Grande plays</h2><div class="rules">
  <p><b>Goal.</b> Have the most points after round 9. Regions score for the players with the most, second most and third most Caballeros (two places with 3 players). Ties drop to the next place. A sole leader gets +2 where the King stands and +2 where their own Grande stands.</p>
  <p><b>1. Power cards.</b> Each round everyone plays one of their 13 Power cards, starting with the first player. Nobody may match a value already played this round. Higher cards go first. Lower cards recruit more.</p>
  <p><b>2. Recruit.</b> Move up to the card's number of Caballeros from your Province to your Court.</p>
  <p><b>3. Court card.</b> Take one of the open court cards. Place up to its number of Caballeros from Court into regions next to the King, or into the Castillo, and use its action before or after placing. You may skip the action.</p>
  <p><b>4. The Castillo.</b> Throws are public, the total stays hidden. After rounds 3, 6 and 9 everyone first sets a secret disc for their Castillo Caballeros (one region, or back to Court). Then the Castillo scores, the discs are revealed and the Caballeros move out, and finally every region scores.</p>
  <p><b>The King's region</b> is closed: nobody places into it, moves into or out of it, or returns Caballeros from it.</p>
  <p><b>On this table.</b> Click regions on the map, or the buttons in the prompt, to answer each question. Drag to turn the map and scroll to zoom.</p></div>
  <div class="foot"><button class="btn primary" data-m="close">Back to the table</button></div>`);

boot();
