// The browser client: site shell (landing, lobby, banner), the race HUD, and the event queue that animates the
// table from what is drawn toward what the server says. Rules are never re-implemented here: previews call rules.js.
import {TRACKS, getTrack} from './tracks.js';
import * as R from './rules.js';
import {CAR_COLORS} from './kit.js';
import {createTable, tokenSVG} from './scene.js';
import {SYMBOLS, CATEGORIES, WEATHER_BY_ID, ROAD_BY_ID} from './modules.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const FLAME = '<svg viewBox="0 0 24 24"><path d="M12.6 1.8c.7 3.6-2.9 5.6-2.9 9.3 0 1.6 1 2.8 2.3 2.8 1.5 0 2.3-1.2 2.1-2.9 2.9 1.7 4.6 4.6 4.6 7.4 0 3.7-3 5.8-6.7 5.8S5.3 22 5.3 18.4c0-6.4 7.9-8.5 7.3-16.6z"/></svg>';
const STEPS = ['Shift', 'Play', 'Reveal & Move', 'Adrenaline', 'React', 'Slipstream', 'Check Corner', 'Discard', 'Replenish'];
const MOVE_STEP = {speed: 2, adrenaline: 3, direct: 4, boost: 4, accelerate: 4, slipstream: 5};
const HEAT_STEP = {shift: 0, upgrade: 2, boost: 4, corner: 6};
const DECIDE_STEP = {plan: 0, brake: 2, react: 4, slip: 5, discard: 7};
const GARAGE_LABEL = {off: 'Off', basic: 'Basic', advanced: 'Basic + Advanced'};
const CAT_COLOR = {'4wd': '#7d6a4f', brakes: '#5d6f82', cooling: '#1fa3b0', body: '#a5642c', rpm: '#8b58cf', tires: '#4a4440', wings: '#3a7be0', turbo: '#e2453c', fuel: '#f0862a', pedal: '#43a84a', suspension: '#c2548a'};
// Short badge text for each upgrade symbol. The full wording comes from SYMBOLS in modules.js as a tooltip.
const SYM_SHORT = {
  heat: n => `${FLAME}${n}`, scrap: n => `Scrap ${n}`, adjust: n => `Limit ${n > 0 ? '+' : ''}${n}`, oneTime: () => 'One use',
  cooldown: n => `Cool ${n}`, slip: n => `Slip +${n}`, reduceStress: n => `−${n} Stress`, refresh: () => 'Refresh',
  salvage: n => `Salvage ${n}`, direct: () => 'Direct', accelerate: () => 'Accel',
};
// Engine Heat after the weather's setup, as rules.prepareDecks deals it.
const engineStart = wx => { const w = WEATHER_BY_ID[wx]?.setup ?? {}; return R.ENGINE_HEAT + (w.heat ?? 0) - (w.heatToDeck ?? 0) - (w.heatToDiscard ?? 0); };
const cornerHeat = R.cornerHeat;
const TINT = {desert: '#e0b06e', forest: '#86bb62', tropical: '#8fd0a0', riviera: '#d9c88f', polder: '#9fd07a', airfield: '#a9c98a'};
const ORD = ['', '1ST', '2ND', '3RD', '4TH', '5TH', '6TH'];
const REVEAL_START = 0.6, REVEAL_GAP = 1.5;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const params = new URLSearchParams(location.search);
let room = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const invited = !!room;
const seatKey = code => 'heat-seat-' + code;
let seat = null, ws = null, S = null, lastSeq = 0, needSnap = true, connected = false;
// `tick` counts states received. An answer is pending until the next state arrives (an action can change the race
// without adding an event, so the event sequence number cannot tell).
let queue = [], playing = false, D = null, hand = [], logLines = [], tick = 0, sentAt = -1, finaleKey = '';
// Choices in progress for the current decision. The React ones mirror the fields of the 'react' action.
const ui = {
  gear: 1, sel: [], dis: new Set(), cool: 0, coolAuto: true, boost: false, kind: null, tab: invited ? 'join' : 'create',
  brake: {}, direct: new Set(), stress: new Set(), salvage: new Set(), accel: false, adr: true, refresh: new Set(),
};
let renderedHand = new Map();

const table = await createTable($('#c'), $('#floats'));

// ---------- sound ----------
let soundOn = localStorage.getItem('heat-sound') !== 'off', actx = null;
function tone(f, at = 0, dur = 0.15, type = 'sine', g = 0.06) {
  if (!soundOn || table.instant) return;
  try {
    actx ??= new AudioContext();
    const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur);
  } catch {}
}
const SFX = {
  click: () => tone(520, 0, 0.06, 'triangle'),
  reveal: () => tone(660, 0, 0.08, 'triangle'),
  move: n => { for (let i = 0; i < Math.min(n, 8); i++) tone(150 + i * 22, i * 0.09, 0.09, 'sawtooth', 0.025); },
  heat: () => { tone(180, 0, 0.25, 'sawtooth', 0.05); tone(120, 0.08, 0.3, 'sawtooth', 0.05); },
  cool: () => tone(880, 0, 0.2, 'sine', 0.04),
  good: () => { tone(660, 0, 0.1); tone(880, 0.09, 0.14); },
  bad: () => { tone(220, 0, 0.18, 'square', 0.05); tone(165, 0.14, 0.25, 'square', 0.05); },
  spin: () => { for (let i = 0; i < 8; i++) tone(700 - i * 60, i * 0.07, 0.1, 'sawtooth', 0.04); },
  finish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.25, 'triangle', 0.07)),
  turn: () => { tone(440, 0, 0.1); tone(660, 0.1, 0.16); },
};
const syncSound = () => { $('#soundBtn').classList.toggle('off', !soundOn); $('#soundBtn').setAttribute('aria-pressed', soundOn); };
$('#soundBtn').onclick = () => { soundOn = !soundOn; localStorage.setItem('heat-sound', soundOn ? 'on' : 'off'); syncSound(); };
syncSound();

// ---------- network ----------
async function post(path, body) {
  const r = await fetch(path, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || 'Something went wrong.');
  return j;
}
function enter(j) {
  seat = j; room = j.code;
  localStorage.setItem(seatKey(room), j.token);
  localStorage.setItem('heat-last-room', room);
  history.replaceState(null, '', '/?room=' + room);
  connect();
}
function connect() {
  const sock = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  let ping = null;
  sock.onopen = () => { connected = true; needSnap = true; ping = setInterval(() => sock.readyState === 1 && sock.send('ping'), 25000); renderTop(); };
  sock.onmessage = m => {
    if (m.data === 'pong') return;
    const msg = JSON.parse(m.data);
    if (msg.type === 'state') onState(msg.state);
    else if (msg.type === 'error') { sentAt = -1; toast(esc(msg.message)); renderDecide(); }
    else if (msg.type === 'congrats') onCongrats(msg);
  };
  sock.onclose = e => {
    clearInterval(ping);
    if (ws !== sock) return;
    connected = false; renderTop();
    if (e.code === 4001) return openModal('<h2>Opened elsewhere</h2><p>This seat was opened in another tab. Reload to take it back here.</p><div class="foot"><button class="btn primary" data-reload>Reload</button></div>');
    if (e.code === 4002) { localStorage.removeItem(seatKey(room)); return openModal('<h2>Removed</h2><p>The host removed you from this table.</p><div class="foot"><a class="btn primary" href="/">Back to the start</a></div>'); }
    setTimeout(() => { if (ws === sock) connect(); }, 1200);
  };
}
const send = a => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };

// ---------- landing ----------
const cleanCode = v => { const m = String(v).match(/[?&]room=([A-Za-z]{4})/); return (m ? m[1] : String(v)).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); };
function syncEntry() {
  const join = ui.tab === 'join';
  $('#entryTabs').hidden = invited;
  $('#joinTitle').hidden = !invited;
  $('#newLink').hidden = !invited;
  $('#codeField').hidden = !join;
  $('#codeInput').readOnly = invited;
  for (const b of $('#entryTabs').children) { const on = b.dataset.tab === ui.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
  $('#seatBtn').textContent = join ? 'Join room' : 'Create room';
  const lastRoom = localStorage.getItem('heat-last-room');
  const canResume = !invited && lastRoom && localStorage.getItem(seatKey(lastRoom));
  $('#resumeLink').hidden = !canResume;
  if (canResume) { $('#resumeLink').textContent = 'Return to room ' + lastRoom; $('#resumeLink').href = '/?room=' + lastRoom; }
}
$('#entryTabs').onclick = e => { const t = e.target.closest('[data-tab]'); if (!t) return; ui.tab = t.dataset.tab; $('#homeErr').textContent = ''; syncEntry(); };
$('#codeInput').oninput = e => { if (!invited) e.target.value = cleanCode(e.target.value); };
$('#seatForm').onsubmit = async e => {
  e.preventDefault();
  const name = $('#nameInput').value.replace(/\s+/g, ' ').trim(), join = ui.tab === 'join', code = cleanCode($('#codeInput').value);
  const err = $('#homeErr'), btn = $('#seatBtn');
  err.textContent = '';
  if (!name) return void (err.textContent = 'Enter your name.');
  if (join && code.length !== 4) return void (err.textContent = 'Room codes are 4 letters.');
  localStorage.setItem('heat-name', name);
  btn.disabled = true; btn.textContent = join ? 'Joining…' : 'Creating…';
  try { enter(await post(join ? `/api/${code}/join` : '/api/create', {name})); }
  catch (x) { err.textContent = x.message; btn.disabled = false; syncEntry(); }
};
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, {token})); } catch { localStorage.removeItem(seatKey(room)); } }
  $('#nameInput').value = localStorage.getItem('heat-name') || '';
  $('#codeInput').value = room;
  syncEntry();
  render();
  ($('#nameInput').value && invited ? $('#seatBtn') : $('#nameInput')).focus();
}

// ---------- scene plumbing ----------
let shownTrack = null, loading = Promise.resolve(), carsKey = '';
function showTrack(id) {
  if (shownTrack === id) return loading;
  shownTrack = id;
  carsKey = '';
  return (loading = table.load(id).then(palette => {
    if (!palette) return;
    document.documentElement.style.setProperty('--sky', `linear-gradient(180deg,${palette.sky[0]} 0%,${palette.sky[1]} 45%,${palette.sky[2]} 100%)`);
    document.documentElement.style.setProperty('--accent', palette.accent);
    document.querySelector('meta[name=theme-color]').content = palette.sky[0];
  }));
}
// Cars are rebuilt when the circuit or the grid changes. Returns true when it did, so the caller places them.
function syncCars(count, force = false) {
  const key = shownTrack + ':' + count;
  if (key === carsKey && !force) return false;
  carsKey = key;
  table.setCars([...Array(count)].map((_, i) => ({seat: i, color: CAR_COLORS[i]})));
  return true;
}
const gridSlot = i => [-1 - Math.floor(i / 2), i % 2];
async function showParked(trackId, count) {
  await showTrack(trackId);
  if (shownTrack !== trackId || (S && S.phase !== 'lobby')) return;
  if (syncCars(count)) for (let i = 0; i < count; i++) table.placeCar(i, ...gridSlot(i));
}
function layoutInsets() {
  const vis = el => el && !el.hidden && el.offsetParent !== null;
  const w = innerWidth, h = innerHeight;
  let left = 0, right = 0, top = 56, bottom = 0;
  if (!$('#game').hidden && $('#game').classList.contains('drafting')) top = 0;
  else if (!$('#game').hidden) {
    if (vis($('#board')) && w > 780) left = $('#board').getBoundingClientRect().right;
    if (w > 780) right = w - $('#act').getBoundingClientRect().left;
    bottom = Math.max(0, h - $('#hand').getBoundingClientRect().top - 10);
  } else if (!$('#lobby').hidden && w > 1000) left = $('#lobbyCard').getBoundingClientRect().right;
  else if (!$('#home').hidden) top = 0;
  table.setInsets({left, right, top, bottom});
}
addEventListener('resize', layoutInsets);

// Weather and road tokens on the diorama, the sky tint and the weather chip. `r` is a race view or null.
let modulesKey = '';
function syncModules(r) {
  const key = r ? `${shownTrack}:${r.trackId}:${r.weather}:${JSON.stringify(r.road)}` : '';
  if (r && shownTrack !== r.trackId) return;
  if (key === modulesKey) return;
  modulesKey = key;
  table.setModules(r ? {weather: r.weather, road: r.road} : {});
  if (r?.weather) document.documentElement.dataset.wx = r.weather; else delete document.documentElement.dataset.wx;
  const chip = $('#wxChip'), w = r && WEATHER_BY_ID[r.weather];
  chip.hidden = !w;
  if (w) {
    chip.innerHTML = `${tokenSVG('weather', w.id)}<span class="lbl-t">${esc(w.name)}</span>`;
    chip.title = `${w.name}: ${w.text}`;
  }
}
function weatherHTML() {
  const r = S?.race, w = r && WEATHER_BY_ID[r.weather];
  if (!w) return '';
  const sectors = Object.entries(r.road ?? {}).filter(([, id]) => id === 'weather').map(([n]) => `T${n}`);
  return `<h2>${tokenSVG('weather', w.id)} ${esc(w.name)}</h2><p>${esc(w.text)}</p>
    <p class="note">${sectors.length ? `The weather effect applies in the sectors after ${sectors.join(' and ')}, where a Weather road token lies. The setup applied to every car.` : 'No sector holds a Weather road token, so only the setup applies.'}</p>
    <div class="foot"><button class="btn primary" data-close>OK</button></div>`;
}
$('#wxChip').onclick = () => openModal(weatherHTML());

// ---------- state ----------
const me = () => S.race.cars[S.you];
const pname = i => (i === S.you ? 'You' : esc(S.players[i]?.name ?? '?'));
const badge = i => `<i class="hn" style="--hc:${CAR_COLORS[i]}">${i + 1}</i>`;
const nm = i => `${badge(i)} ${pname(i)}`;
const verb = (i, v) => (i === S.you ? v : v + (/(s|sh|ch|x)$/.test(v) ? 'es' : 's'));
// A stand-in race state for the pure helpers in rules.js: public facts plus your own hand.
const raceState = () => ({...S.race, cars: S.race.cars.map(c => (c.seat === S.you ? {...c, hand: S.race.me.hand, pos: D?.cars[c.seat].pos ?? c.pos} : c))});
const decision = () => (!playing && !queue.length && S?.race?.me?.decision && sentAt !== tick ? S.race.me.decision : null);

function onState(next) {
  S = next;
  table.speed = S.options.pace;
  tick++;
  if (!S.race) {
    if (D) { carsKey = ''; table.focusHome(); }
    queue = []; D = null; lastSeq = S.seq;
    hideFinale(); render();
    return;
  }
  const fresh = S.events.filter(e => e.seq > lastSeq);
  const gap = fresh.length > 0 && fresh[0].seq !== lastSeq + 1;
  lastSeq = S.seq;
  // With nothing drawn yet (first state, reconnect, missed events) the table snaps to the server's state. The one
  // exception is a race that has only just started, which plays its start from the grid.
  const justStarted = fresh[0]?.type === 'start' && fresh.every(e => e.type === 'start' || e.type === 'draftRound');
  if (needSnap || !D || gap) { needSnap = false; D = null; queue = justStarted ? fresh : []; }
  else queue.push(...fresh);
  render();
  pump();
}

function snap() {
  const r = S.race;
  D = {
    raceNo: S.raceNo, round: r.round, turn: r.turn, step: r.phase === 'plan' || r.phase === 'draft' ? -1 : DECIDE_STEP[r.phase] ?? 2,
    cars: r.cars.map(c => ({
      pos: c.pos, spot: c.spot, gear: c.gear, engine: r.phase === 'draft' ? engineStart(r.weather) : c.engine, finished: c.finished, place: c.place,
      backs: (r.phase === 'plan' ? r.planned.includes(c.seat) : r.order.includes(c.seat)) ? c.play : 0,
    })),
    draft: r.draft ? {
      round: r.draft.round, back: r.draft.back, order: [...r.draft.order], offer: [...r.draft.offer], done: r.phase !== 'draft',
      garages: Object.fromEntries(r.cars.map(c => [c.seat, c.garage.map((key, i) => ({id: `g${c.seat}-${i}`, kind: 'upgrade', key}))])),
    } : null,
  };
  hand = [...(r.me?.hand ?? [])];
  syncCars(r.cars.length, true);
  r.cars.forEach(c => {
    if (c.finished) { table.toPodium(c.seat, c.place, {jump: true}); table.flag(c.seat); }
    else table.placeCar(c.seat, c.pos, c.spot);
  });
  if (r.turn != null && r.shown) { trayShow(r.turn); r.shown.forEach(c => trayAdd(c)); $('#trayTot').innerHTML = `${r.turnInfo.speed}<small>speed</small>`; }
  else trayHide();
  if (r.phase === 'over') { table.focusPodium(); showFinale(false); } else { hideFinale(); table.focusHome(); }
}

async function pump() {
  if (playing) return;
  playing = true;
  try {
    while (S?.race) {
      if (!D) {
        if (queue[0]?.type !== 'start') { await showTrack(S.race.trackId); if (!S?.race) break; if (!D) snap(); renderGame(); }
      }
      const e = queue.shift();
      if (!e) break;
      table.instant = queue.length > 70;
      try { await (ON[e.type] ?? ON.other)(e); } catch (err) { console.error('event failed', e, err); }
      table.emit(e);
    }
  } finally {
    table.instant = false;
    playing = false;
  }
  if (S?.race) settle();
}

// Once every event has played, the server's state is the truth: fix anything the animation left different.
function settle() {
  const r = S.race;
  r.cars.forEach(c => {
    const d = D.cars[c.seat];
    if (!c.finished && (d.pos !== c.pos || d.spot !== c.spot)) table.placeCar(c.seat, c.pos, c.spot);
    if (c.finished && !d.finished) { table.toPodium(c.seat, c.place, {jump: true}); table.flag(c.seat); }
    Object.assign(d, {pos: c.pos, spot: c.spot, gear: c.gear, engine: r.phase === 'draft' ? engineStart(r.weather) : c.engine, finished: c.finished, place: c.place});
    d.backs = (r.phase === 'plan' ? r.planned.includes(c.seat) : r.order.includes(c.seat)) ? c.play : 0;
  });
  D.round = r.round; D.turn = r.turn;
  hand = [...(r.me?.hand ?? [])];
  if (r.turn == null) trayHide();
  const dec = decision();
  if (dec && autoAnswer(dec)) return;
  if (dec && ui.kind !== dec.kind + ':' + r.round + ':' + r.turn) beginDecision(dec);
  if (!dec) ui.kind = null;
  renderGame();
}

// Decisions with nothing to choose answer themselves, so the race never waits on an empty click.
function autoAnswer(dec) {
  const car = S.race.me;
  if (dec.kind === 'react') {
    const o = dec.react;
    const extras = o.reduceStress || o.salvage || o.accelerate?.length || o.refresh?.length || o.direct?.length;
    if (!o.cooldown && !o.canBoost && !extras) return act({type: 'react', cooldown: 0, boost: false}), true;
  }
  if (dec.kind === 'discard' && !car.hand.some(R.discardable)) return act({type: 'discard', cards: []}), true;
  return false;
}
function beginDecision(dec) {
  const r = S.race;
  ui.kind = dec.kind + ':' + r.round + ':' + r.turn;
  if (dec.kind === 'plan') { ui.gear = me().gear; ui.sel = []; toast(`<b>Your plan</b> · Round ${r.round}`, true); SFX.turn(); }
  if (dec.kind === 'draft') { toast(`<b>Your pick</b> · Garage round ${D.draft?.round ?? 1}`, true); SFX.turn(); }
  if (dec.kind === 'brake') { ui.brake = Object.fromEntries(dec.brake.map(b => [b.id, Math.max(...b.choices)])); SFX.turn(); }
  if (dec.kind === 'react') {
    const o = dec.react;
    Object.assign(ui, {cool: o.cooldown, coolAuto: true, boost: false, accel: false, adr: true, direct: new Set(), salvage: new Set(), refresh: new Set(o.refresh)});
    ui.stress = new Set(S.race.me.hand.filter(c => c.kind === 'stress').slice(0, o.reduceStress).map(c => c.id));
  }
  if (dec.kind === 'discard') ui.dis = new Set();
  if (dec.kind === 'draft') return;
  setStep(DECIDE_STEP[dec.kind] ?? D.step);
  table.focusCar(S.you, dec.kind === 'plan' ? 20 : 16);
}
function act(a) {
  sentAt = tick;
  send(a);
  table.clearLanding();
  SFX.click();
  renderGame();
}

// ---------- rendering: shell ----------
const inviteURL = () => new URL('/?room=' + room, location.origin).href;
function show(id) { for (const k of ['home', 'lobby', 'game']) $('#' + k).hidden = k !== id; }
function render() {
  if (!S) { show('home'); renderTop(); showParked(TRACKS[0].id, 6); layoutInsets(); return; }
  if (S.phase === 'lobby') { show('lobby'); renderTop(); renderLobby(); layoutInsets(); table.clearLanding(); syncModules(null); return; }
  show('game');
  renderTop();
  if (D) renderGame();
  layoutInsets();
}
function renderTop() {
  const racing = !!S?.race;
  $('#roomTag').hidden = !S;
  if (S) $('#roomTag').innerHTML = `<span class="dot${connected ? '' : ' off'}" title="${connected ? 'Connected' : 'Reconnecting'}"></span>${esc(S.code)}`;
  $('#inviteBtn').hidden = !S;
  $('#leaveBtn').hidden = !S;
  $('#camBtn').hidden = !racing;
  $('#boardBtn').hidden = !racing;
  $('#chips').hidden = !racing;
  $('#roundInfo').hidden = !racing;
  const seg = $('#paceSeg');
  seg.hidden = !racing;
  if (racing) {
    const host = S.host === S.you;
    seg.title = host ? 'Race pace for everyone' : 'Race pace, set by the host';
    seg.innerHTML = [1, 2, 4].map(p => `<button type="button" data-pace="${p}" class="${S.options.pace === p ? 'on' : ''}" ${host ? '' : 'disabled'}>${p}×</button>`).join('');
    const t = getTrack(S.race.trackId);
    $('#roundInfo').textContent = `${t.name} · Round ${D?.round ?? S.race.round}`;
  }
}
$('#paceSeg').onclick = e => { const b = e.target.closest('[data-pace]'); if (b && !b.disabled) send({type: 'opts', pace: +b.dataset.pace}); };
$('#camBtn').onclick = () => { const on = !table.overview; table.setOverview(on); $('#camBtn').classList.toggle('on', on); $('#camBtn').setAttribute('aria-pressed', on); if (!on && D?.turn != null) table.focusCar(D.turn); };
$('#boardBtn').onclick = () => $('#board').classList.toggle('open');
$('#rulesBtn').onclick = () => openModal(rulesHTML());
$('#leaveBtn').onclick = () => openModal(`<h2>Leave the table?</h2><p>${S?.phase === 'race' ? 'Your car stays in the race. Anyone at the table can hand it to a bot while you are away, and you can come back with the room link.' : 'You can come back with the room link.'}</p><div class="foot"><button class="btn" data-close>Stay</button><a class="btn primary" href="/">Leave</a></div>`);
async function copyInvite(btn) {
  try { await navigator.clipboard.writeText(inviteURL()); toast('Invite link copied'); if (btn?.dataset.copy !== undefined) { btn.textContent = 'Copied!'; setTimeout(() => { btn.textContent = 'Copy invite'; }, 1500); } }
  catch { const i = $('#shareInput'); if (i) { i.focus(); i.select(); } toast('Copy the invite link from your address bar'); }
}
$('#roomTag').onclick = () => copyInvite();
$('#inviteBtn').onclick = () => copyInvite();

function miniMap(t) {
  const {minX, maxX, minY, maxY} = t.bounds, pad = 2.6;
  const X = x => (x - minX + pad).toFixed(2), Y = y => (maxY - y + pad).toFixed(2);
  const d = t.points.filter((_, i) => i % 4 === 0).map((p, i) => `${i ? 'L' : 'M'}${X(p.x)},${Y(p.y)}`).join('') + 'Z';
  const s0 = t.at(0), s1 = t.at(1.6);
  const turns = t.corners.map(c => {
    const p = t.at(c.line), out = c.turn > 0 ? -1 : 1, x = p.x - Math.sin(p.angle) * out * 1.9, y = p.y + Math.cos(p.angle) * out * 1.9;
    return `<circle cx="${X(x)}" cy="${Y(y)}" r="1.25" fill="#2e2a24"/><text x="${X(x)}" y="${(+Y(y) + 0.52).toFixed(2)}" font-size="1.5" text-anchor="middle" fill="#ffd86b" font-family="Fredoka,sans-serif" font-weight="700">${c.n}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${(maxX - minX + pad * 2).toFixed(1)} ${(maxY - minY + pad * 2).toFixed(1)}" role="img" aria-label="${esc(t.name)} map with ${t.corners.length} numbered turns">
    <path d="${d}" fill="none" stroke="#fff7e0" stroke-opacity=".75" stroke-width="2" stroke-linejoin="round"/>
    <path d="${d}" fill="none" stroke="#5b5550" stroke-width="1.25" stroke-linejoin="round"/>
    <path d="M${X(s0.x)},${Y(s0.y)}L${X(s1.x)},${Y(s1.y)}" stroke="#fff" stroke-width="1.25" stroke-dasharray=".4 .4"/>${turns}</svg>`;
}
const lapsLabel = t => `${t.laps[0]}–${t.laps[1]} laps`;
const moduleSummary = m => {
  const on = [m.garage !== 'off' && `Garage (${GARAGE_LABEL[m.garage].toLowerCase()})`, m.weather && 'Weather', m.road && 'Road Conditions'].filter(Boolean);
  return on.length ? on.join(' · ') : 'base game';
};

// Room settings live here. Each setting is one `.rule` row inside the Race box; guests see them locked.
function renderLobby() {
  const host = S.host === S.you, t = getTrack(S.options.track), full = S.players.length >= 6;
  const lock = host ? '' : 'disabled', mods = S.options.modules;
  const onOff = (label, key, note) => `<div class="rule"><div><b>${label}</b><small>${note}</small></div><div class="seg">${[false, true].map(v => `<button type="button" data-mod="${key}" data-on="${v}" class="${mods[key] === v ? 'on' : ''}" ${lock}>${v ? 'On' : 'Off'}</button>`).join('')}</div></div>`;
  const seats = S.players.map((p, i) => `<li class="${p.online ? '' : 'off'}" style="--pc:${CAR_COLORS[i]}"><span class="dot"></span><span class="nm">${esc(p.name)}</span>${i === S.you ? '<small>you</small>' : ''}${p.bot ? `<small>${p.bot} bot</small>` : ''}${!p.bot && !p.online ? '<small>away</small>' : ''}${i === S.host ? '<span class="hosttag">Host</span>' : ''}${host && i !== S.you ? `<button class="x" data-kick="${i}" title="Remove ${esc(p.name)}" aria-label="Remove ${esc(p.name)}">✕</button>` : ''}</li>`).join('');
  const open = full ? '' : '<li class="open">Open seat</li>';
  const note = S.players.length < 2 ? (host ? 'A race needs at least 2 cars. Share the invite or add a bot.' : 'Waiting for more drivers.') : host ? `${plural(S.players.length, 'car')} on the grid. Start when everyone is here.` : 'Waiting for the host to start.';
  $('#lobbyCard').innerHTML = `
    <div class="lobbyhead"><h1>Heat</h1><span class="note">Pedal to the Metal</span><span class="code" title="Room code">${esc(S.code)}</span></div>
    <div class="share"><input id="shareInput" readonly value="${esc(inviteURL())}" aria-label="Invite link"><button class="btn" data-copy>Copy invite</button></div>
    <div class="lobbygrid">
      <div class="box"><h3>On the grid <small>${S.players.length} / 6</small></h3><ul class="seats">${seats}${open}</ul>
        ${host ? `<div class="botrow"><span>Add a bot</span><button class="btn" data-bot="normal" ${full ? 'disabled' : ''}>Normal</button><button class="btn" data-bot="hard" ${full ? 'disabled' : ''}>Hard</button></div>` : ''}</div>
      <div class="box" id="raceBox"><h3>Race <small>${host ? 'you choose' : 'the host chooses'}</small></h3>
        <div class="tracks">${TRACKS.map(x => { const tr = getTrack(x.id); return `<button class="trk ${x.id === t.id ? 'on' : ''}" data-track="${x.id}" ${lock} style="--tc:${TINT[x.theme] ?? '#9fc777'}">${miniMap(tr)}<b>${esc(tr.name)}</b><small>${tr.length} spaces · ${lapsLabel(tr)}</small></button>`; }).join('')}</div>
        <div class="trkinfo" style="--tc:${TINT[t.theme] ?? '#9fc777'}">${miniMap(t)}<div><h4>${esc(t.name)}</h4><p class="meta">${esc(t.place)} · ${t.length} spaces · ${plural(t.corners.length, 'turn')} · ${t.long ? 'long' : 'short'}</p><p>${esc(t.blurb)}</p></div></div>
        <div class="rule"><div><b>Laps</b><small>${t.long ? 'Long circuits run 1 or 2 laps.' : 'Short circuits run 2 or 3 laps.'}</small></div><div class="seg">${t.laps.map(n => `<button type="button" data-laps="${n}" class="${S.options.laps === n ? 'on' : ''}" ${lock}>${n}</button>`).join('')}</div></div>
      </div>
      <div class="box" id="modBox"><h3>Modules <small>${moduleSummary(mods)}</small></h3>
        <div class="rule"><div><b>Garage</b><small>Draft upgrade cards before the race.</small></div><div class="seg">${Object.keys(GARAGE_LABEL).map(g => `<button type="button" data-garage="${g}" class="${mods.garage === g ? 'on' : ''}" ${lock}>${GARAGE_LABEL[g]}</button>`).join('')}</div></div>
        ${onOff('Weather', 'weather', 'One weather token, drawn at random: a setup for every car and an effect in weather sectors.')}
        ${onOff('Road Conditions', 'road', 'A random token on every corner: a new limit, Overheat, or a special sector after it.')}
      </div>
    </div>
    <p class="note">${note}</p>
    ${host ? `<button class="btn primary ${S.players.length >= 2 ? 'pulse' : ''}" data-start ${S.players.length < 2 ? 'disabled' : ''}>Start the race</button>` : ''}`;
  showParked(S.options.track, S.players.length);
}
$('#lobbyCard').onclick = e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.copy !== undefined) return copyInvite(b);
  if (b.dataset.track) return send({type: 'opts', track: b.dataset.track});
  if (b.dataset.laps) return send({type: 'opts', laps: +b.dataset.laps});
  if (b.dataset.garage) return send({type: 'opts', garage: b.dataset.garage});
  if (b.dataset.mod) return send({type: 'opts', [b.dataset.mod]: b.dataset.on === 'true'});
  if (b.dataset.bot) return send({type: 'addBot', level: b.dataset.bot});
  if (b.dataset.start !== undefined) return send({type: 'start'});
  if (b.dataset.kick) {
    const i = +b.dataset.kick, p = S.players[i];
    if (p.bot) return send({type: 'kick', seat: i});
    openModal(`<h2>Remove ${esc(p.name)}?</h2><p>They will lose their seat at this table.</p><div class="foot"><button class="btn" data-close>Keep</button><button class="btn primary" data-kick="${i}">Remove</button></div>`);
  }
};

// ---------- rendering: race HUD ----------
function cardFace(c) {
  if (c.kind === 'speed') return {hc: ['', '#43a84a', '#1fb0bb', '#3a7be0', '#8b58cf'][c.value] ?? '#3a7be0', label: 'Speed', big: c.value, foot: `Move ${c.value}`};
  if (c.kind === 'upgrade') return {hc: c.value ? '#f0862a' : '#9a8f80', label: 'Upgrade', big: c.value, foot: c.value ? 'Big push' : 'Zero, a safe crawl'};
  if (c.kind === 'stress') return {hc: '#e9b213', label: 'Stress', big: '?', foot: 'Flip for speed'};
  return {hc: '#e2453c', label: 'Heat', big: FLAME, foot: 'Stuck. Cool it down'};
}
// A Garage upgrade: category, name, speed (fixed, the Brakes choices, or ? for a flip) and its symbols, mandatory
// ones filled. Hovering a symbol shows its rule from modules.js.
const speedLabel = up => (up.flip ? '?' : up.choices ? up.choices.join('/') : up.speed);
function symBadges(up) {
  return Object.entries(up.sym ?? {}).map(([k, n]) => {
    const s = SYMBOLS[k];
    return `<span class="sym${s.mandatory ? ' must' : ''}" title="${esc(`${s.label} (${s.mandatory ? 'mandatory, when revealed' : 'optional, in your React step'}): ${s.text(n)}`)}">${SYM_SHORT[k](n)}</span>`;
  }).join('');
}
function upgradeHTML(c, cls = 'card up') {
  const up = R.upgradeOf(c);
  const tip = up.flip ? 'Flips for a Speed card, like Stress' : up.choices ? `Pick ${up.choices.join(' or ')} when revealed` : `Speed ${up.speed}`;
  return `<button class="${cls}" data-id="${esc(c.id)}" style="--hc:${CAT_COLOR[up.cat]}"><div class="ch"><span class="cat">${esc(CATEGORIES[up.cat])}</span>${up.level === 'advanced' ? '<i class="adv" title="Advanced upgrade">A</i>' : ''}</div><div class="un">${esc(up.name)}</div><div class="cb${up.choices ? ' multi' : ''}" title="${esc(tip)}">${speedLabel(up)}</div><div class="syms">${symBadges(up)}</div></button>`;
}
function cardHTML(c) {
  if (R.upgradeOf(c)) return upgradeHTML(c);
  const f = cardFace(c);
  const bar = R.isSpeed(c) ? `<div class="bar"><i style="width:${Math.min(100, (c.value / 5) * 100)}%"></i></div>` : '';
  return `<button class="card" data-id="${esc(c.id)}" style="--hc:${f.hc}"><div class="ch"><span class="disc">${c.kind === 'heat' ? '!' : c.kind === 'stress' ? 'S' : c.value}</span>${f.label}</div><div class="cb">${f.big}</div>${bar}<div class="cf">${f.foot}</div></button>`;
}
function miniHTML(c, tag = '') {
  const up = R.upgradeOf(c);
  if (up) {
    const big = up.choices && c.value ? c.value : speedLabel(up);
    return `<div class="mini up${tag ? ' tagged' : ''}" data-id="${esc(c.id)}" style="--hc:${CAT_COLOR[up.cat]}" title="${esc(`${CATEGORIES[up.cat]}: ${up.name}`)}"><div class="ch">${esc(up.name)}</div><div class="cb${String(big).length > 2 ? ' multi' : ''}">${big}</div><div class="msyms">${Object.keys(up.sym ?? {}).map(k => `<i class="${SYMBOLS[k].mandatory ? 'must' : ''}"></i>`).join('')}</div>${tag ? `<div class="tagx">${tag}</div>` : ''}</div>`;
  }
  const f = cardFace(c);
  return `<div class="mini${tag ? ' tagged' : ''}" data-id="${esc(c.id)}" style="--hc:${f.hc}"><div class="ch">${f.label}</div><div class="cb">${f.big}</div>${tag ? `<div class="tagx">${tag}</div>` : ''}</div>`;
}
function toast(html, big = false) {
  if (table.instant) return;
  const box = $('#toasts');
  while (box.children.length >= 3) box.firstChild.remove();
  const el = document.createElement('div');
  el.className = 'toast' + (big ? ' big' : '');
  el.innerHTML = html;
  box.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, big ? 2600 : 2000);
}
function log(html) { logLines.unshift(html); logLines.length = Math.min(logLines.length, 7); $('#log').innerHTML = logLines.map(l => `<li>${l}</li>`).join(''); }
function setStep(i) { D.step = i; $('#steps').innerHTML = STEPS.map((s, k) => `<li class="${k === i ? 'on' : k < i ? 'done' : ''}"><i></i>${s}</li>`).join(''); }

function standing() {
  return S.race.cars.map(c => c.seat).sort((a, b) => {
    const x = D.cars[a], y = D.cars[b];
    if (x.finished && y.finished) return x.place - y.place;
    if (x.finished !== y.finished) return x.finished ? -1 : 1;
    return y.pos - x.pos || x.spot - y.spot;
  });
}
function renderChips() {
  const box = $('#chips'), waiting = playing || queue.length ? [] : S.race.waiting;
  const old = new Map([...box.children].map(el => [el.dataset.seat, el.getBoundingClientRect().left]));
  box.innerHTML = standing().map((i, k) => {
    const d = D.cars[i], p = S.players[i];
    const place = d.finished ? `<span class="flag p${Math.min(d.place, 4)}">P${d.place}</span>` : '';
    const backs = Array.from({length: d.backs}, () => '<i></i>').join('');
    const title = `${esc(p.name)}${p.bot ? ` (${p.bot} bot)` : p.away ? ' (a bot is driving)' : p.online ? '' : ' (offline)'}`;
    return `<div class="pchip${i === S.you ? ' me' : ''}${D.turn === i ? ' active' : ''}${p.online || p.away ? '' : ' off'}" data-seat="${i}" style="--pc:${CAR_COLORS[i]}" title="${title}"><span class="p">${k + 1}</span><span class="av">${esc(p.name[0].toUpperCase())}</span><span class="nm">${esc(p.name)}</span><span class="g">G${d.gear}</span><span class="ht">${FLAME}${d.engine}</span>${place}${waiting.includes(i) ? '<span class="wait" title="Deciding"></span>' : ''}<span class="backs">${backs}</span></div>`;
  }).join('');
  for (const el of box.children) {
    const was = old.get(el.dataset.seat);
    if (was == null || table.instant) continue;
    const dx = was - el.getBoundingClientRect().left;
    if (Math.abs(dx) > 2) el.animate([{transform: `translateX(${dx}px)`}, {transform: 'none'}], {duration: 450 / table.speed, easing: 'cubic-bezier(.3,1.4,.5,1)'});
  }
}
function bumpChip(i) { const el = $(`#chips [data-seat="${i}"]`); if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

function renderPips(fresh = 0) {
  const n = D.cars[S.you].engine, max = Math.max(R.ENGINE_HEAT, n);
  $('#pips').innerHTML = Array.from({length: max}, (_, i) => `<span class="pip${i >= n ? ' gone' : ''}${i >= n - fresh && i < n ? ' fresh' : ''}">${FLAME}</span>`).join('');
  $('#enginen').textContent = `${n} left`;
}
function renderBoard() {
  const you = S.you, d = D.cars[you], car = me(), t = getTrack(S.race.trackId);
  $('#board').style.setProperty('--pc', CAR_COLORS[you]);
  $('#bh').innerHTML = `<span class="dot"></span><h3>${esc(S.players[you].name)}</h3><span class="pos">P${d.finished ? d.place : standing().indexOf(you) + 1}<small> / ${S.race.cars.length}</small></span>`;
  renderPips();
  const stat = (k, v, id = '') => `<div class="stat" ${id ? `id="${id}"` : ''}><b>${v}</b><span>${k}</span></div>`;
  $('#stats').innerHTML = stat('Deck', car.deck, 'deckStat') + stat('Discard', car.discard, 'discStat') + stat('Heat', hand.filter(c => c.kind === 'heat').length) + stat('Stress', hand.filter(c => c.kind === 'stress').length);
  const state = raceState();
  const lap = Math.min(S.race.laps, Math.max(1, Math.floor(d.pos / t.length) + 1));
  $('#lapinfo').textContent = d.finished ? 'finished' : `lap ${lap} of ${S.race.laps}`;
  const ahead = d.finished ? [] : R.cornersCrossed(state, d.pos, d.pos + t.length);
  const next = ahead[0];
  const rows = t.corners.map(c => {
    const a = ahead.find(x => x.n === c.n);
    const tok = S.race.road?.[c.n], info = tok && ROAD_BY_ID[tok];
    const lim = R.cornerLimit(state, c), moved = lim !== c.limit ? (lim > c.limit ? ' up' : ' down') : '';
    const icon = info ? `<span class="tok" title="${esc(`${info.name}: ${info.text}${info.kind === 'sector' ? ` (the stretch from T${c.n} to the next corner)` : ''}`)}">${tokenSVG(tok, S.race.weather)}</span>` : '<span class="tok"></span>';
    return `<li class="${next?.n === c.n ? 'next' : ''}"><span class="tn">T${c.n}</span><span class="nm">${esc(c.name)}</span>${icon}<span class="in">${a ? `in ${a.abs - d.pos}` : ''}</span><span class="lim${moved}${info?.id === 'overheat' ? ' hot' : ''}" title="Speed limit${moved ? ` (printed ${c.limit})` : ''}">${lim}</span></li>`;
  });
  if (!d.finished) rows.push(`<li class="fin ${next ? '' : 'next'}"><span class="tn">🏁</span><span class="nm">Finish line</span><span class="tok"></span><span class="in">in ${Math.max(0, S.race.finishLine - d.pos)}</span></li>`);
  $('#turns').innerHTML = rows.join('');
  const garage = S.race.cars[you].garage ?? [];
  $('#garageInfo').hidden = !garage.length;
  $('#garageInfo').innerHTML = garage.length ? `<div class="lbl"><span>Your garage</span></div><div class="glist">${garage.map(k => { const up = R.upgradeOf({kind: 'upgrade', key: k}); return `<span style="--hc:${CAT_COLOR[up.cat]}" title="${esc(CATEGORIES[up.cat])}">${esc(up.name)}</span>`; }).join('')}</div>` : '';
  renderDial();
}

const GA = g => 162 - (g - 1) * 48;
function gearOptions() { const dec = decision(); return dec?.kind === 'plan' ? dec.plan.gears : null; }
function renderDial() {
  const svg = $('#dial'), opts = gearOptions(), cur = D.cars[S.you].gear;
  const allowed = opts ?? [{gear: cur, heatCost: 0}], g = opts ? ui.gear : cur;
  if (!svg.dataset.built) {
    svg.dataset.built = 1;
    let s = '<path d="M18 104 A82 82 0 0 1 182 104" fill="none" stroke="#efe4cf" stroke-width="14" stroke-linecap="round"/><path d="M18 104 A82 82 0 0 1 182 104" fill="none" stroke="url(#gg)" stroke-width="6" stroke-linecap="round"/><defs><linearGradient id="gg"><stop offset="0" stop-color="#43a84a"/><stop offset=".5" stop-color="#f0b52e"/><stop offset="1" stop-color="#e2453c"/></linearGradient></defs>';
    for (let k = 1; k <= 4; k++) {
      const a = GA(k) * Math.PI / 180, x = 100 + Math.cos(a) * 82, y = 104 - Math.sin(a) * 82;
      s += `<g class="notch" data-g="${k}"><circle cx="${x}" cy="${y}" r="14" fill="#fff" stroke="#e2d2b3" stroke-width="2"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="15" fill="#2e2a24">${k}</text><g class="cost" opacity="0"><title>Costs 1 Heat</title><circle cx="${x + 12}" cy="${y - 12}" r="8.5" fill="#e2453c" stroke="#fff" stroke-width="1.5"/><path transform="translate(${x + 6.6},${y - 17.6}) scale(.45)" fill="#fff" d="M12.6 1.8c.7 3.6-2.9 5.6-2.9 9.3 0 1.6 1 2.8 2.3 2.8 1.5 0 2.3-1.2 2.1-2.9 2.9 1.7 4.6 4.6 4.6 7.4 0 3.7-3 5.8-6.7 5.8S5.3 22 5.3 18.4c0-6.4 7.9-8.5 7.3-16.6z"/></g></g>`;
    }
    s += '<g class="lever"><line x1="100" y1="104" x2="100" y2="40" stroke="#2e2a24" stroke-width="6" stroke-linecap="round"/><circle cx="100" cy="36" r="11" fill="#d8463a" stroke="#fff" stroke-width="3"/></g><circle cx="100" cy="104" r="15" fill="#2e2a24"/><text id="dialG" x="100" y="110" text-anchor="middle" font-size="17" fill="#ffd86b">1</text><circle id="fromMark" r="4" fill="#2e2a24"/>';
    svg.innerHTML = s;
    bindDial(svg);
  }
  for (const n of svg.querySelectorAll('.notch')) {
    const k = +n.dataset.g, opt = allowed.find(o => o.gear === k);
    n.classList.toggle('off', !opt);
    n.querySelector('circle').setAttribute('fill', k === g ? '#2e2a24' : '#fff');
    n.querySelector('text').setAttribute('fill', k === g ? '#ffd86b' : '#2e2a24');
    n.querySelector('.cost').setAttribute('opacity', opt?.heatCost ? 1 : 0);
  }
  svg.querySelector('.lever').style.transform = `rotate(${90 - GA(g)}deg)`;
  svg.querySelector('#dialG').textContent = g;
  const fa = GA(cur) * Math.PI / 180, fm = svg.querySelector('#fromMark');
  fm.setAttribute('cx', 100 + Math.cos(fa) * 62); fm.setAttribute('cy', 104 - Math.sin(fa) * 62);
  $('#gearhint').textContent = opts ? 'drag, click or keys 1-4' : `in gear ${cur}`;
}
function bindDial(svg) {
  let dragging = false;
  const pick = e => {
    const opts = gearOptions();
    if (!opts) return;
    const r = svg.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * 200 - 100, y = 104 - (e.clientY - r.top) / r.height * 122;
    const ang = Math.atan2(Math.max(0, y), x) * 180 / Math.PI;
    setGear(opts.map(o => o.gear).reduce((best, g) => (Math.abs(GA(g) - ang) < Math.abs(GA(best) - ang) ? g : best)));
  };
  svg.addEventListener('pointerdown', e => { dragging = true; svg.setPointerCapture(e.pointerId); pick(e); });
  svg.addEventListener('pointermove', e => { if (dragging) { svg.classList.add('drag'); pick(e); } });
  svg.addEventListener('pointerup', () => { dragging = false; svg.classList.remove('drag'); renderDial(); });
}
function setGear(g) {
  const opts = gearOptions();
  if (!opts?.some(o => o.gear === g) || ui.gear === g) return;
  ui.gear = g;
  while (ui.sel.length > g) ui.sel.shift();
  SFX.click();
  renderDial(); renderHandSel(); renderDecide();
}

function renderHand() {
  const box = $('#hand'), next = new Map();
  let fresh = 0;
  for (const c of hand) {
    let el = renderedHand.get(c.id);
    if (!el) {
      const t = document.createElement('div');
      t.innerHTML = cardHTML(c);
      el = t.firstChild;
      if (!table.instant) { el.classList.add('deal'); el.style.animationDelay = `${(fresh++ * 90) / table.speed}ms`; }
      el.addEventListener('click', () => clickCard(c.id, el));
      el.addEventListener('animationend', () => { el.classList.remove('deal', 'nope'); el.style.animationDelay = ''; });
    }
    next.set(c.id, el);
  }
  for (const [id, el] of renderedHand) if (!next.has(id)) el.remove();
  hand.forEach(c => box.appendChild(next.get(c.id)));
  renderedHand = next;
  renderHandSel();
}
function renderHandSel() {
  const kind = decision()?.kind;
  for (const c of hand) {
    const el = renderedHand.get(c.id);
    if (!el) continue;
    const reactPick = kind === 'react' && (reactDirect(c) || reactStress(c));
    el.classList.toggle('sel', (kind === 'plan' && ui.sel.includes(c.id)) || (kind === 'react' && ui.direct.has(c.id)));
    el.classList.toggle('dis', kind === 'discard' && ui.dis.has(c.id));
    el.classList.toggle('drop', kind === 'react' && ui.stress.has(c.id));
    el.classList.toggle('dim', (kind === 'plan' && !R.playable(c)) || (kind === 'discard' && !R.discardable(c)) || (kind === 'react' && !reactPick));
  }
}
function clickCard(id, el) {
  const c = hand.find(h => h.id === id), kind = decision()?.kind;
  const nope = () => { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); };
  if (!c || !kind) return nope();
  if (kind === 'plan') {
    if (!R.playable(c)) { toast('Heat cards cannot be played'); return nope(); }
    if (ui.sel.includes(id)) ui.sel = ui.sel.filter(x => x !== id);
    else { ui.sel.push(id); while (ui.sel.length > ui.gear) ui.sel.shift(); }
  } else if (kind === 'discard') {
    if (!R.discardable(c)) { toast(c.kind === 'heat' ? 'Heat stays until you cool it down' : 'Stress cannot be discarded'); return nope(); }
    ui.dis.has(id) ? ui.dis.delete(id) : ui.dis.add(id);
  } else if (kind === 'react' && reactDirect(c)) {
    ui.direct.has(id) ? ui.direct.delete(id) : ui.direct.add(id);
  } else if (kind === 'react' && reactStress(c)) {
    if (ui.stress.has(id)) ui.stress.delete(id);
    else if (ui.stress.size < reactPreview().stressCap) ui.stress.add(id);
    else { toast(`You can drop ${plural(reactPreview().stressCap, 'Stress card')} this turn`); return nope(); }
  } else return nope();
  SFX.click();
  renderHandSel(); renderDecide();
}

const heatOf = (corners, speed, adjust = 0) => corners.reduce((s, c) => s + cornerHeat(c, speed, adjust), 0);

// React choices, in the order rules.react applies them: direct play first, so a direct card's symbols raise the
// other caps; then cooldown, stress, salvage, adrenaline, boost, accelerate. Returns the caps and the speed range.
const reactDirect = c => decision()?.react?.direct.includes(c.id);
const reactStress = c => c.kind === 'stress' && reactPreview().stressCap > 0;
function reactPreview() {
  const o = decision().react, t = S.race.turnInfo, car = S.race.me, d = D.cars[S.you];
  const dsel = car.hand.filter(c => ui.direct.has(c.id));
  const dsym = k => dsel.reduce((s, c) => s + +(R.symOf(c)[k] ?? 0), 0);
  const count = kind => car.hand.filter(c => c.kind === kind && !ui.direct.has(c.id)).length;
  const coolCap = o.weather === 'noCooling' ? 0 : Math.min(count('heat'), o.cooldown + dsym('cooldown'));
  const stressCap = Math.min(count('stress'), o.reduceStress + dsym('reduceStress'));
  const salvCap = Math.min(car.discard.length, o.salvage + dsym('salvage'));
  if (ui.coolAuto) ui.cool = coolCap;
  ui.cool = Math.min(ui.cool, coolCap);
  for (const id of [...ui.stress]) if (!car.hand.some(c => c.id === id)) ui.stress.delete(id);
  while (ui.stress.size > stressCap) ui.stress.delete([...ui.stress].at(-1));
  while (ui.salvage.size > salvCap) ui.salvage.delete([...ui.salvage].at(-1));
  const range = dsel.map(R.cardRange), adr = o.adrenaline && ui.adr ? 1 : 0, boost = ui.boost && o.canBoost ? 1 : 0;
  const accelCount = o.accelerate.length + dsel.filter(c => R.symOf(c).accelerate).length;
  const played = car.play.length + dsel.length + dsel.filter(c => R.upgradeOf(c)?.flip).length + boost;
  const accelGain = accelCount * played;
  const extra = adr + (ui.accel ? accelGain : 0);
  const lo = t.speed + range.reduce((s, [a]) => s + a, 0) + extra + boost, hi = t.speed + range.reduce((s, [, b]) => s + b, 0) + extra + boost * 4;
  const adjust = t.adjust + dsym('adjust');
  const state = raceState(), cross = sp => R.cornersCrossed(state, t.startPos, d.pos + sp - t.speed);
  const corners = cross(hi).map(c => ({...c, limit: c.limit + adjust}));
  return {
    adr, coolCap, stressCap, salvCap, accelCount, accelGain, lo, hi, corners,
    heatLo: heatOf(cross(lo), lo, adjust), heatHi: heatOf(cross(hi), hi, adjust),
    budget: d.engine + ui.cool - (boost && !o.freeBoost ? 1 : 0) - dsym('heat'),
  };
}
function openSalvage() {
  const cap = reactPreview().salvCap, pile = S.race.me.discard;
  openModal(`<h2>Salvage</h2><p>Pick up to ${plural(cap, 'card')} from your discard pile to shuffle back into your deck.</p><div class="salvgrid" id="salvGrid">${pile.map(cardHTML).join('')}</div><div class="foot"><span class="note" id="salvN"></span><button class="btn primary" data-close>Done</button></div>`);
  const sync = () => {
    for (const el of $('#salvGrid').children) el.classList.toggle('sel', ui.salvage.has(el.dataset.id));
    $('#salvN').textContent = `${ui.salvage.size} of ${cap} picked`;
  };
  $('#salvGrid').onclick = e => {
    const el = e.target.closest('.card');
    if (!el) return;
    const id = el.dataset.id;
    if (ui.salvage.has(id)) ui.salvage.delete(id);
    else if (ui.salvage.size < cap) ui.salvage.add(id);
    else { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); return; }
    SFX.click(); sync(); renderDecide();
  };
  sync();
}
const turnTag = c => `T${c.n} <i class="hn" style="--hc:#d8463a">${c.limit}</i>`;
function cornerRows(corners, lo, hi, heatLeft, label = 'Heat cost') {
  if (!corners.length) return '<div class="r"><span>Corners</span><b class="ok">none in reach</b></div>';
  const spin = hi > heatLeft;
  return `<div class="r"><span>Corners</span><b style="font:700 12px Nunito">${corners.map(turnTag).join(' ')}</b></div><div class="r"><span>${label}</span><b class="${spin ? 'warn' : hi ? '' : 'ok'}">${lo === hi ? hi : `${lo}–${hi}`}${spin ? ' · spin risk!' : ''}</b></div>`;
}

// The landing line: where the selected cards put the car, by rules.projection (no Heat, Slipstream or other cars).
function updateLanding() {
  const dec = decision();
  if (dec?.kind === 'slip') {
    const d = D.cars[S.you], n = dec.slip ?? 2;
    return table.setLanding({seat: S.you, from: d.pos, spot: d.spot, toMin: d.pos + n, toMax: d.pos + n, labelMin: `Slipstream +${n}`});
  }
  if (dec?.kind !== 'plan' || !ui.sel.length) { ui.span = null; return table.clearLanding(); }
  const p = R.projection(raceState(), S.you, ui.sel), d = D.cars[S.you];
  const heatLeft = d.engine - (dec.plan.gears.find(o => o.gear === ui.gear)?.heatCost ?? 0);
  const label = (text, corners) => {
    const heat = corners.reduce((s, c) => s + c.heat, 0);
    return {html: text + (corners.length ? `<small>${corners.map(c => `T${c.n} ${c.heat ? `+${c.heat} Heat` : 'ok'}`).join(' · ')}</small>` : ''), warn: heat > heatLeft};
  };
  const range = p.max > p.min;
  const lo = label(range ? `At least ${p.min}` : `Speed ${p.min}`, p.cornersMin), hi = label(`Up to ${p.max}`, p.cornersMax);
  table.setLanding({seat: S.you, from: p.from, spot: d.spot, toMin: p.toMin, toMax: p.toMax, labelMin: lo.html, warnMin: lo.warn, labelMax: hi.html, warnMax: hi.warn});
  const span = p.from + ':' + p.toMax;
  if (ui.span !== span) { ui.span = span; table.focusSpan(p.from, p.toMax + 1); }
}

function waitingHTML() {
  const r = S.race;
  if (playing || queue.length) {
    const who = D.turn;
    return `<div class="prompt">${who != null ? `${nm(who)} ${who === S.you ? 'are' : 'is'} driving` : 'Racing'}<span class="dots"></span></div>`;
  }
  if (r.phase === 'over') return '<div class="prompt">Race over</div>';
  const others = r.waiting.filter(i => i !== S.you);
  const doing = {plan: 'plan', draft: 'pick an upgrade', brake: 'set their brakes'}[r.phase] ?? 'decide';
  let h = `<div class="prompt">${others.length ? `Waiting for ${others.map(nm).join(', ')} to ${doing}` : 'Waiting'}<span class="dots"></span></div>`;
  for (const i of others) {
    const p = S.players[i];
    if (!p.bot && !p.away && !p.online) h += `<div class="note">${esc(p.name)} is offline.</div><button class="btn" data-away="${i}">Let a bot drive for ${esc(p.name)}</button>`;
  }
  return h;
}
// The decision panel. One branch per decision kind from rules.legal; the React branch builds its rows in order
// (adrenaline, cooldown, corner preview, boost), so further React options slot in as more rows before Confirm.
function renderDecide() {
  const box = $('#decide');
  if (!S?.race || !D) { box.innerHTML = ''; return; }
  const dec = decision(), d = D.cars[S.you], state = raceState();
  updateLanding();
  if (!dec) { box.innerHTML = waitingHTML(); return; }
  let h = '';
  if (dec.kind === 'plan') {
    const opt = dec.plan.gears.find(o => o.gear === ui.gear), cluttered = dec.plan.playableCount < ui.gear;
    const p = R.projection(state, S.you, ui.sel), n = ui.sel.length, ready = cluttered || n === ui.gear;
    const heatLeft = d.engine - (opt?.heatCost || 0);
    h = `<div class="prompt">Gear <b>${ui.gear}</b>${opt?.heatCost ? ' (two gears at once, 1 Heat)' : ''}: play <b>${plural(ui.gear, 'card')}</b>. Selected ${n}/${ui.gear}.</div><div class="pv">`;
    if (cluttered) h += `<div class="r"><span>Hand</span><b class="warn">Cluttered: no move</b></div><div class="note">Only ${plural(dec.plan.playableCount, 'playable card')}. Pick a lower gear or accept a stall.</div>`;
    else {
      h += `<div class="r"><span>Speed</span><b class="big">${n ? (p.min === p.max ? p.min : `${p.min}–${p.max}`) : '–'}</b></div>`;
      if (n) h += cornerRows(p.cornersMax, p.cornersMin.reduce((s, c) => s + c.heat, 0), p.cornersMax.reduce((s, c) => s + c.heat, 0), heatLeft);
      h += `<div class="r"><span>Cooldown after</span><b>${R.COOLDOWN_BY_GEAR[ui.gear]}</b></div>`;
    }
    h += `</div><button class="btn primary pulse" id="goBtn" ${ready ? '' : 'disabled'}>${cluttered ? 'Stall in gear ' + ui.gear : ready ? `Go! Gear ${ui.gear}` : `Pick ${ui.gear - n} more`}</button>`;
    box.innerHTML = h;
    $('#goBtn').onclick = () => act({type: 'plan', gear: ui.gear, cards: cluttered ? [] : [...ui.sel]});
  } else if (dec.kind === 'draft') {
    const left = D.draft?.offer.length ?? 0;
    box.innerHTML = `<div class="prompt"><b>Your pick.</b> Click an upgrade in the Garage to add it to your deck.</div><div class="note">${plural(left, 'card')} on offer. Hover a symbol to read it.</div>`;
  } else if (dec.kind === 'brake') {
    const t = S.race.turnInfo, play = S.race.me.play, ids = new Set(dec.brake.map(b => b.id));
    const rest = play.filter(c => !ids.has(c.id)).map(R.cardRange);
    const chosen = dec.brake.reduce((s, b) => s + (ui.brake[b.id] ?? b.choices[0]), 0);
    const lo = rest.reduce((s, [a]) => s + a, 0) + chosen, hi = rest.reduce((s, [, b]) => s + b, 0) + chosen;
    const adjust = play.reduce((s, c) => s + (R.symOf(c).adjust ?? 0), 0), upHeat = play.reduce((s, c) => s + (R.symOf(c).heat ?? 0), 0);
    const corners = R.cornersCrossed(state, t.startPos, t.startPos + hi).map(c => ({...c, limit: c.limit + adjust}));
    const cost = sp => R.cornersCrossed(state, t.startPos, t.startPos + sp).reduce((s, c) => s + cornerHeat(c, sp, adjust), 0);
    h = `<div class="prompt">Your <b>Brakes</b> are revealed: pick the speed each one gives.</div>`;
    for (const b of dec.brake) {
      const up = R.upgradeOf({kind: 'upgrade', key: b.key});
      h += `<div class="brakerow"><span>${esc(up.name)}</span><div class="seg">${b.choices.map(v => `<button type="button" data-brake="${esc(b.id)}" data-v="${v}" class="${ui.brake[b.id] === v ? 'on' : ''}">${v}</button>`).join('')}</div></div>`;
    }
    h += `<div class="pv"><div class="r"><span>Speed</span><b class="big">${lo === hi ? lo : `${lo}–${hi}`}</b></div>${cornerRows(corners, cost(lo), cost(hi), d.engine - upHeat)}</div><button class="btn primary pulse" id="goBtn">Reveal at speed ${lo === hi ? lo : `${lo}–${hi}`}</button>`;
    box.innerHTML = h;
    box.querySelectorAll('[data-brake]').forEach(btn => { btn.onclick = () => { ui.brake[btn.dataset.brake] = +btn.dataset.v; SFX.click(); renderDecide(); }; });
    $('#goBtn').onclick = () => act({type: 'brake', values: Object.fromEntries(dec.brake.map(b => [b.id, ui.brake[b.id] ?? b.choices[0]]))});
  } else if (dec.kind === 'react') {
    const o = dec.react, t = S.race.turnInfo, p = reactPreview(), car = S.race.me;
    const toggle = (id, on, html, off = false) => `<button class="btn toggle${on ? ' on' : ''}" id="${id}" ${off ? 'disabled' : ''}>${html}</button>`;
    h = `<div class="prompt">You moved <b>${t.speed}</b>. React before the corner check.</div>`;
    if (o.weather) h += `<div class="note wxnote">${tokenSVG('weather', S.race.weather)} ${esc(WEATHER_BY_ID[S.race.weather]?.name ?? 'Weather')} sector: ${o.weather === 'cooling' ? '+1 Cooldown' : o.weather === 'noCooling' ? 'no Cooldown' : o.weather === 'noSlip' ? 'no Slipstream' : '+2 Slipstream'}.</div>`;
    h += '<div class="pv" id="reactRows">';
    if (o.direct.length) {
      h += `<div class="r"><span>Direct play</span><b class="small">${ui.direct.size ? plural(ui.direct.size, 'card') : 'none'}</b></div><div class="chiprow">${car.hand.filter(reactDirect).map(c => { const up = R.upgradeOf(c); return `<button class="btn chipb${ui.direct.has(c.id) ? ' on' : ''}" data-direct="${esc(c.id)}">${esc(up.name)} · ${speedLabel(up)}</button>`; }).join('')}</div>`;
    }
    if (o.adrenaline) h += toggle('adrBtn', ui.adr, 'Adrenaline: +1 space (the +1 Cooldown is yours either way)');
    if (p.coolCap || o.cooldown) h += `<div class="r"><span>Cool down</span><div class="stepper"><button class="btn" id="cMinus" aria-label="Less cooldown">−</button><b>${ui.cool}</b><button class="btn" id="cPlus" aria-label="More cooldown">+</button></div></div><div class="note">Return up to ${p.coolCap} Heat from your hand to the engine.</div>`;
    if (p.stressCap) h += `<div class="r"><span>Reduce Stress</span><b class="small">${ui.stress.size} / ${p.stressCap}</b></div><div class="note">Click Stress cards in your hand to discard them.</div>`;
    if (p.salvCap) h += `<div class="r"><span>Salvage</span><button class="btn" id="salvBtn">${ui.salvage.size ? `${ui.salvage.size} picked` : 'Open discard'} · up to ${p.salvCap}</button></div>`;
    h += `<div class="r"><span>Speed</span><b class="big">${p.lo === p.hi ? p.lo : `${p.lo}–${p.hi}`}</b></div>`;
    h += cornerRows(p.corners, p.heatLo, p.heatHi, p.budget, 'Corner Heat');
    h += '</div>';
    h += toggle('boostBtn', ui.boost, `${FLAME} Boost: ${o.freeBoost ? '<b class="free">free</b> in Heat Control' : 'pay 1 Heat'}, flip for speed`, !o.canBoost);
    if (p.accelCount) h += toggle('accelBtn', ui.accel, `Accelerate +${p.accelGain}${ui.boost ? ' (with the Boost card)' : ''}`);
    for (const id of o.refresh) { const c = car.play.find(x => x.id === id); if (c) h += `<button class="btn toggle${ui.refresh.has(id) ? ' on' : ''}" data-refresh="${esc(id)}">Refresh ${esc(R.upgradeOf(c).name)}: back on top of your deck</button>`; }
    h += '<button class="btn primary pulse" id="goBtn">Confirm</button>';
    box.innerHTML = h;
    $('#cMinus') && ($('#cMinus').onclick = () => { ui.coolAuto = false; ui.cool = Math.max(0, ui.cool - 1); renderDecide(); });
    $('#cPlus') && ($('#cPlus').onclick = () => { ui.coolAuto = false; ui.cool = Math.min(p.coolCap, ui.cool + 1); renderDecide(); });
    $('#salvBtn') && ($('#salvBtn').onclick = openSalvage);
    $('#boostBtn').onclick = () => { ui.boost = !ui.boost; renderDecide(); };
    $('#adrBtn') && ($('#adrBtn').onclick = () => { ui.adr = !ui.adr; renderDecide(); });
    $('#accelBtn') && ($('#accelBtn').onclick = () => { ui.accel = !ui.accel; renderDecide(); });
    box.querySelectorAll('[data-direct]').forEach(b => { b.onclick = () => { const id = b.dataset.direct; ui.direct.has(id) ? ui.direct.delete(id) : ui.direct.add(id); renderHandSel(); renderDecide(); }; });
    box.querySelectorAll('[data-refresh]').forEach(b => { b.onclick = () => { const id = b.dataset.refresh; ui.refresh.has(id) ? ui.refresh.delete(id) : ui.refresh.add(id); renderDecide(); }; });
    $('#goBtn').onclick = () => act({
      type: 'react', adrenaline: ui.adr, direct: [...ui.direct], cooldown: ui.cool, reduceStress: [...ui.stress], salvage: [...ui.salvage],
      boost: ui.boost && o.canBoost, accelerate: ui.accel && p.accelCount > 0, refresh: [...ui.refresh],
    });
  } else if (dec.kind === 'slip') {
    const t = S.race.turnInfo, n = dec.slip ?? 2;
    const now = heatOf(R.cornersCrossed(state, t.startPos, d.pos), t.speed, t.adjust), cost = heatOf(R.cornersCrossed(state, t.startPos, d.pos + n), t.speed, t.adjust);
    box.innerHTML = `<div class="prompt">You are tucked in behind a car. <b>Slipstream</b> ${n} spaces ahead?</div><div class="pv"><div class="r"><span>Heat now</span><b>${now}</b></div><div class="r"><span>Heat if you slip</span><b class="${cost > d.engine ? 'warn' : cost > now ? '' : 'ok'}">${cost}${cost > d.engine ? ' · spin!' : ''}</b></div><div class="note">Slipstream adds spaces but not speed, so corners check your speed of ${t.speed}.</div></div><div class="row"><button class="btn" id="noBtn">Stay</button><button class="btn primary" id="goBtn" style="flex:2">Slip +${n}</button></div>`;
    $('#noBtn').onclick = () => act({type: 'slip', take: false});
    $('#goBtn').onclick = () => act({type: 'slip', take: true});
  } else if (dec.kind === 'discard') {
    const n = ui.dis.size;
    box.innerHTML = `<div class="prompt">Click speed cards to <b>discard</b>, then draw back to ${R.HAND_SIZE}.</div><div class="note">Heat and Stress stay in your hand.</div><button class="btn primary pulse" id="goBtn">${n ? `Discard ${n} & draw` : 'Keep hand & draw'}</button>`;
    $('#goBtn').onclick = () => act({type: 'discard', cards: [...ui.dis]});
  } else box.innerHTML = `<div class="prompt">This table is waiting on a decision this version cannot show (${esc(dec.kind)}).</div>`;
}
for (const id of ['#decide', '#draft']) $(id).addEventListener('click', e => { const b = e.target.closest('[data-away]'); if (b) send({type: 'away', seat: +b.dataset.away, on: true}); });
addEventListener('keydown', e => {
  if (e.target.matches?.('input')) return;
  if (/^[1-4]$/.test(e.key)) setGear(+e.key);
  if (e.key === 'Enter') { const b = $('#goBtn'); if (b && !b.disabled && !$('#game').hidden && $('#modal').hidden) b.click(); }
  if (e.key === 'Escape') closeModal();
});

function renderGame() {
  if (!D) return;
  renderTop(); renderChips(); renderBoard(); renderHand(); renderDecide(); renderDraft();
  syncModules(S.race);
  if ($('#steps').children.length === 0) setStep(D.step);
}

// ---------- the Garage draft ----------
// D.draft is the drawn draft: the offer on the table, who still picks this round and each car's garage so far.
// Picks are appended in place so a card only animates when it arrives.
const draftOrder = d => (d.round % 2 ? [...d.back] : [...d.back].reverse());
function renderDraft() {
  const el = $('#draft'), d = D?.draft, on = !!d && !d.done && d.round > 0;
  if ($('#game').classList.contains('drafting') !== on) { $('#game').classList.toggle('drafting', on); requestAnimationFrame(layoutInsets); }
  el.hidden = !on;
  if (!on) { el.innerHTML = ''; el.dataset.key = ''; return; }
  const n = S.race.cars.length, pick = d.order[0], mineNow = decision()?.kind === 'draft';
  const full = draftOrder(d), done = full.length - d.order.length;
  // The strip always lists the grid from the back; the arrow shows which way this round runs.
  const back = d.back.map((s, k) => `<span class="ord${s === pick ? ' now' : ''}${full.indexOf(s) < done ? ' done' : ''}" style="--pc:${CAR_COLORS[s]}" title="Grid P${n - k}">${badge(s)} ${pname(s)}</span>`);
  const arrow = d.round % 2 ? '→' : '←';
  const head = `<div class="dhead"><h2>Garage</h2><span class="dround">Round ${d.round} of ${R.DRAFT_ROUNDS}</span><div class="dorder"><small>Pick order ${arrow}</small>${back.join(`<i class="arr">${arrow}</i>`)}</div></div>
    <p class="dprompt">${pick == null ? 'Dealing…' : mineNow ? '<b>Your pick.</b> Click an upgrade to add it to your deck.' : `${nm(pick)} ${pick === S.you ? 'pick' : 'is picking'}<span class="dots"></span>`} <span class="note">The back of the grid picks first and the order snakes each round.</span>${pick != null && !playing && !queue.length && pick !== S.you && !S.players[pick].bot && !S.players[pick].away && !S.players[pick].online ? ` <button class="btn" data-away="${pick}">Let a bot pick for ${esc(S.players[pick].name)}</button>` : ''}</p>`;
  const key = `${S.raceNo}:${d.round}`;
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.innerHTML = `<div class="dtop"></div><div class="offer" id="offer"></div><div class="garages" id="garages">${S.race.cars.map(c => `<div class="grow" data-seat="${c.seat}" style="--pc:${CAR_COLORS[c.seat]}"><span class="gname">${badge(c.seat)} ${pname(c.seat)}</span><div class="gslots">${Array.from({length: R.DRAFT_ROUNDS}, () => '<i class="slot"></i>').join('')}</div></div>`).join('')}</div>`;
    d.offer.forEach((c, i) => addOfferCard(c, i));
  }
  el.querySelector('.dtop').innerHTML = head;
  for (const row of el.querySelectorAll('.grow')) {
    const seat = +row.dataset.seat, have = d.garages[seat] ?? [], slots = row.querySelectorAll('.slot');
    row.classList.toggle('now', seat === pick);
    have.forEach((c, i) => { if (slots[i] && !slots[i].firstChild) slots[i].innerHTML = miniHTML(c); });
  }
  el.querySelectorAll('#offer .card').forEach(c => c.classList.toggle('pick', mineNow));
}
function addOfferCard(c, i) {
  const t = document.createElement('div');
  t.innerHTML = upgradeHTML(c, 'card up big');
  const el = t.firstChild;
  if (!table.instant) { el.classList.add('deal'); el.style.animationDelay = `${(i * 110) / table.speed}ms`; }
  el.addEventListener('animationend', () => { el.classList.remove('deal'); el.style.animationDelay = ''; });
  el.addEventListener('click', () => {
    if (decision()?.kind !== 'draft') { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); return; }
    el.classList.add('chosen');
    act({type: 'draft', card: c.id});
  });
  $('#offer').appendChild(el);
}

// ---------- tray and flyers ----------
function trayShow(i) {
  $('#tray').style.setProperty('--pc', CAR_COLORS[i]);
  $('#trayWho').innerHTML = `<span class="av">${esc(S.players[i].name[0].toUpperCase())}</span>${esc(S.players[i].name)}`;
  $('#trayCards').innerHTML = ''; $('#trayTot').innerHTML = '';
  $('#tray').classList.add('show');
}
const trayHide = () => $('#tray').classList.remove('show');
function trayAdd(card, tag) { const t = document.createElement('div'); t.innerHTML = miniHTML(card, tag); const el = t.firstChild; $('#trayCards').appendChild(el); return el; }
function flyEl(html, a, b, ms, lift = 80, delay = 0) {
  if (table.instant) return Promise.resolve();
  const el = document.createElement('div');
  el.className = 'fly'; el.innerHTML = html;
  document.body.appendChild(el);
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  const tr = (x, y, s) => `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s})`;
  const an = el.animate([{transform: tr(x0, y0, 0.5), opacity: 0}, {transform: tr(x0, y0 - 10, 1.15), opacity: 1, offset: 0.15}, {transform: tr((x0 + x1) / 2, Math.min(y0, y1) - lift, 1), offset: 0.55}, {transform: tr(x1, y1, 0.7), opacity: 1}], {duration: ms / table.speed, delay: delay / table.speed, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both'});
  return Promise.race([an.finished, new Promise(r => setTimeout(r, (ms + delay) / table.speed + 120))]).then(() => el.remove());
}
function flyFlames(n, fromEl, toEl, cool = false) {
  if (!fromEl || !toEl || !fromEl.getClientRects().length || !toEl.getClientRects().length) return table.wait(300);
  const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
  return Promise.all(Array.from({length: n}, (_, i) => flyEl(`<span class="flamechip${cool ? ' cool' : ''}">${FLAME}</span>`, a, b, 700, 70, i * 130)));
}

// ---------- event animations ----------
// Each handler moves the drawn state D one event forward. They read the event, not S, which may already be ahead.
const mine = e => e.seat === S.you;
const ON = {
  async other() { await table.wait(120); },
  async start(e) {
    hideFinale();
    logLines = [];
    await showTrack(e.track);
    syncCars(e.grid.length, true);
    const dr = S.race?.draft;
    D = {
      raceNo: e.raceNo, round: 1, turn: null, step: -1,
      cars: e.grid.map(g => ({pos: g.pos, spot: g.spot, gear: 1, engine: engineStart(S.race?.weather), finished: false, place: null, backs: 0})),
      draft: dr ? {round: 0, back: dr.back, order: [], offer: [], done: false, garages: Object.fromEntries(e.grid.map((_, i) => [i, []]))} : null,
    };
    e.grid.forEach((g, i) => table.placeCar(i, g.pos, g.spot));
    hand = [...(S.race?.me?.hand ?? [])];
    trayHide();
    table.setOverview(false); $('#camBtn').classList.remove('on');
    table.focusHome();
    renderGame(); setStep(-1); layoutInsets();
    const t = getTrack(e.track), w = WEATHER_BY_ID[S.race?.weather];
    if (w) log(`${tokenSVG('weather', w.id)} <b>${esc(w.name)}</b>: ${esc(w.text)}`);
    if (D.draft) { log('<b>Garage draft</b> before the lights go out'); await table.wait(500); return; }
    toast(`<b>${esc(t.name)}</b> · ${plural(e.laps, 'lap')} · lights out!${w ? ` · ${esc(w.name)}` : ''}`, true);
    SFX.finish();
    log(`<b>${esc(t.name)}</b>, ${plural(e.laps, 'lap')}`);
    await table.wait(1100);
  },
  async round(e) { D.round = e.round; D.turn = null; setStep(-1); trayHide(); renderTop(); renderChips(); log(`<b>Round ${e.round}</b>`); await table.wait(400); },
  async shift(e) {
    D.cars[e.seat].gear = e.to;
    log(`${nm(e.seat)} ${verb(e.seat, 'shift')} ${e.from} → ${e.to}`);
    if (!mine(e)) table.float(`Gear ${e.to}`, e.seat, CAR_COLORS[e.seat]); else renderDial();
    renderChips();
    await table.wait(140);
  },
  async heat(e) {
    setStep(HEAT_STEP[e.reason] ?? D.step);
    D.cars[e.seat].engine -= e.n;
    log(`${nm(e.seat)} ${verb(e.seat, 'pay')} ${e.n} Heat (${e.reason === 'shift' ? 'two gears' : e.reason})`);
    table.float(`−${e.n} Heat`, e.seat, '#d8463a', true);
    table.heatPuff(e.seat, e.n);
    SFX.heat();
    renderChips();
    if (mine(e)) { const from = $('#pips'); renderPips(); await flyFlames(e.n, from, $('#discStat')); $('#discStat')?.classList.add('pop'); }
    else await table.wait(450);
  },
  async planned(e) {
    D.cars[e.seat].backs = e.count;
    if (mine(e)) { hand = hand.filter(c => !ui.sel.includes(c.id)); ui.sel = []; renderHand(); }
    renderChips(); bumpChip(e.seat);
    await table.wait(180);
  },
  async resolve(e) {
    setStep(2);
    toast(`Reveal: ${e.order.map(badge).join(' ')}`, true);
    await table.wait(550);
  },
  async turn(e) {
    D.turn = e.seat;
    D.cars[e.seat].backs = 0;
    table.focusCar(e.seat);
    renderChips(); bumpChip(e.seat);
    trayShow(e.seat);
    setStep(2);
    renderDecide();
    if (mine(e)) SFX.turn();
    await table.wait(450);
  },
  async reveal(e) { for (const card of e.cards) { trayAdd(card); SFX.reveal(); await table.wait(150); } await table.wait(100); },
  async flip(e) {
    const el = trayAdd(e.card, e.reason === 'stress' ? 'stress flip' : `${e.reason} flip`);
    SFX.reveal();
    await table.wait(330);
    if (!e.kept) { el.classList.add('lost'); await table.wait(120); }
  },
  async speed(e) { $('#trayTot').innerHTML = `${e.speed}<small>speed</small>`; log(`${nm(e.seat)} ${verb(e.seat, 'reveal')} speed ${e.speed}`); await table.wait(280); },
  async move(e) {
    setStep(MOVE_STEP[e.reason] ?? 2);
    const n = Math.abs(e.to - e.from), d = D.cars[e.seat];
    table.focusCar(e.seat);
    if (e.reason === 'boost') table.float(`Boost +${n}`, e.seat, '#f0862a', true);
    if (n) SFX.move(n);
    await table.moveCar(e.seat, e.from, e.fromSpot, e.to, e.spot, {slip: e.reason === 'slipstream'});
    d.pos = e.to; d.spot = e.spot;
    // Speed added in React (adrenaline, direct play, boost, accelerate) counts for the corners, so the tray adds it.
    if (['adrenaline', 'direct', 'boost', 'accelerate'].includes(e.reason)) {
      const tot = $('#trayTot'), now = parseInt(tot.textContent);
      if (!Number.isNaN(now)) tot.innerHTML = `${now + n}<small>speed</small>`;
    }
    if (e.blocked) table.float('Blocked!', e.seat, '#7a6c5b');
    renderChips();
    if (mine(e)) renderBoard();
    await table.wait(100);
  },
  async adrenaline(e) { setStep(3); table.float('Adrenaline!', e.seat, '#43a84a', true); log(`${nm(e.seat)} ${verb(e.seat, 'get')} adrenaline`); await table.wait(330); },
  async cooldown(e) {
    setStep(4);
    D.cars[e.seat].engine += e.n;
    table.float(`Cooldown ${e.n}`, e.seat, '#3a7be0');
    table.coolPuff(e.seat, e.n);
    SFX.cool();
    log(`${nm(e.seat)} ${verb(e.seat, 'cool')} ${e.n} Heat`);
    if (mine(e)) {
      const gone = hand.filter(c => c.kind === 'heat').slice(0, e.n);
      const from = renderedHand.get(gone[0]?.id) ?? $('#hand');
      await flyFlames(e.n, from, $('#pips'), true);
      hand = hand.filter(c => !gone.includes(c));
      renderHand(); renderPips(e.n); renderBoard();
    } else await table.wait(380);
    renderChips();
  },
  async boost(e) { log(`${nm(e.seat)} ${verb(e.seat, 'boost')} +${e.value}`); await table.wait(180); },
  async slipstream(e) { setStep(5); table.float(`Slipstream +${e.n}`, e.seat, '#1fb0bb', true); log(`${nm(e.seat)} ${verb(e.seat, 'slipstream')} ${e.n} spaces`); await table.wait(330); },

  // ----- Garage draft -----
  async draftRound(e) {
    const d = D.draft;
    if (!d) return;
    Object.assign(d, {round: e.round, offer: [...e.offer], done: false});
    d.order = draftOrder(d);
    renderDraft();
    toast(`<b>Garage</b> · round ${e.round} of ${R.DRAFT_ROUNDS}`, true);
    log(`<b>Garage round ${e.round}</b>: ${plural(e.offer.length, 'upgrade')} on offer`);
    SFX.reveal();
    await table.wait(500 + e.offer.length * 110);
  },
  async drafted(e) {
    const d = D.draft;
    if (!d) return;
    const from = $(`#offer .card[data-id="${CSS.escape(e.card.id)}"]`);
    const a = from?.getBoundingClientRect();
    d.offer = d.offer.filter(c => c.id !== e.card.id);
    (d.garages[e.seat] ??= []).push(e.card);
    d.order.shift();
    const slot = $(`#garages .grow[data-seat="${e.seat}"] .slot:nth-child(${d.garages[e.seat].length})`);
    const b = slot?.getBoundingClientRect();
    from?.classList.add('taken');
    log(`${nm(e.seat)} ${verb(e.seat, 'draft')} ${esc(R.upgradeOf(e.card).name)}`);
    SFX.good();
    if (a && b) await flyEl(miniHTML(e.card), a, b, 750, 60);
    from?.remove();
    renderDraft();
    await table.wait(150);
  },
  async draftDone() {
    const d = D.draft;
    if (!d) return;
    toast('<b>Garage closed</b> · upgrades shuffled into every deck', true);
    log('Upgrades shuffled in. <b>Lights out!</b>');
    const rows = [...document.querySelectorAll('#garages .grow')];
    rows.forEach(r => r.classList.add('shuffle'));
    await table.wait(700);
    const to = { left: innerWidth / 2 - 40, top: innerHeight - 120, width: 80, height: 100 };
    const mineCards = d.garages[S.you] ?? [];
    await Promise.all(mineCards.map((c, i) => {
      const slot = $(`#garages .grow[data-seat="${S.you}"] .slot:nth-child(${i + 1})`);
      return slot ? flyEl(miniHTML(c), slot.getBoundingClientRect(), to, 700, 90, i * 120) : null;
    }));
    d.done = true;
    D.cars.forEach(c => { c.engine = engineStart(S.race?.weather); });
    hand = [...(S.race?.me?.hand ?? [])];
    renderGame();
    SFX.finish();
    toast(`<b>${esc(getTrack(S.race.trackId).name)}</b> · lights out!`, true);
    await table.wait(900);
  },

  // ----- upgrades and the new React options -----
  async brake(e) {
    for (const [id, v] of Object.entries(e.values)) {
      const el = $(`#trayCards [data-id="${CSS.escape(id)}"] .cb`);
      if (el) { el.textContent = v; el.classList.remove('multi'); el.parentElement.classList.add('stamp'); }
    }
    const vals = Object.values(e.values);
    table.float(`Brakes ${vals.join(' + ')}`, e.seat, '#5d6f82', true);
    log(`${nm(e.seat)} ${verb(e.seat, 'brake')} at ${vals.join(' and ')}`);
    SFX.reveal();
    await table.wait(550);
  },
  async unpaid(e) {
    const el = $(`#trayCards [data-id="${CSS.escape(e.card.id)}"]`);
    if (el) { el.classList.add('lost'); el.insertAdjacentHTML('beforeend', '<div class="tagx">no heat</div>'); }
    table.float('No Heat to pay!', e.seat, '#d8463a', true);
    log(`${nm(e.seat)} cannot pay for ${esc(R.upgradeOf(e.card)?.name ?? 'an upgrade')}: discarded, flip instead`);
    SFX.bad();
    await table.wait(800);
  },
  async scrap(e) {
    const el = trayAdd(e.card, 'scrap');
    el.classList.add('lost');
    log(`${nm(e.seat)} ${verb(e.seat, 'scrap')} a card from the deck`);
    await table.wait(420);
  },
  async direct(e) {
    setStep(4);
    trayAdd(e.card, 'direct');
    table.float('Direct play!', e.seat, '#8b58cf', true);
    log(`${nm(e.seat)} ${verb(e.seat, 'play')} ${esc(R.upgradeOf(e.card)?.name ?? 'a card')} straight from hand`);
    SFX.reveal();
    if (mine(e)) { hand = hand.filter(c => c.id !== e.card.id); renderHand(); }
    await table.wait(600);
  },
  async reduceStress(e) {
    setStep(4);
    table.float(`−${e.n} Stress`, e.seat, '#b98407');
    log(`${nm(e.seat)} ${verb(e.seat, 'drop')} ${plural(e.n, 'Stress card')}`);
    if (mine(e)) {
      const keep = new Set((S.race?.me?.hand ?? []).map(c => c.id));
      const gone = hand.filter(c => c.kind === 'stress' && !keep.has(c.id)).slice(0, e.n);
      const from = renderedHand.get(gone[0]?.id);
      if (from && $('#discStat')) await flyEl(miniHTML(gone[0]), from.getBoundingClientRect(), $('#discStat').getBoundingClientRect(), 600);
      hand = hand.filter(c => !gone.includes(c));
      renderHand();
    } else await table.wait(500);
  },
  async salvage(e) {
    setStep(4);
    table.float(`Salvage ${e.n}`, e.seat, '#43a84a');
    log(`${nm(e.seat)} ${verb(e.seat, 'salvage')} ${plural(e.n, 'card')} into the deck`);
    if (mine(e) && e.cards && $('#discStat') && $('#deckStat')) {
      const a = $('#discStat').getBoundingClientRect(), b = $('#deckStat').getBoundingClientRect();
      await Promise.all(e.cards.map((c, i) => flyEl(miniHTML(c), a, b, 650, 50, i * 120)));
    } else await table.wait(600);
  },
  async accelerate(e) {
    setStep(4);
    table.float(`Accelerate +${e.n}`, e.seat, '#43a84a', true);
    log(`${nm(e.seat)} ${verb(e.seat, 'accelerate')} +${e.n}`);
    SFX.good();
    await table.wait(450);
  },
  async refresh(e) {
    const el = $(`#trayCards [data-id="${CSS.escape(e.card.id)}"]`);
    if (el) { el.classList.add('lost'); el.insertAdjacentHTML('beforeend', '<div class="tagx">to deck</div>'); }
    table.float('Refresh', e.seat, '#c2548a');
    log(`${nm(e.seat)} ${verb(e.seat, 'put')} ${esc(R.upgradeOf(e.card)?.name ?? 'a card')} back on the deck`);
    await table.wait(450);
  },
  async oneTime(e) {
    for (const c of e.cards) {
      const el = $(`#trayCards [data-id="${CSS.escape(c.id)}"]`);
      if (el) { el.classList.add('burn'); el.insertAdjacentHTML('beforeend', '<div class="tagx">used up</div>'); }
    }
    table.float('Used up', e.seat, '#f0862a');
    log(`${nm(e.seat)} ${verb(e.seat, 'use')} up ${e.cards.map(c => esc(R.upgradeOf(c)?.name ?? 'a card')).join(', ')}`);
    await table.wait(600);
  },
  async heatControl(e) {
    table.float('Free boost!', e.seat, '#1fa3b0', true);
    table.coolPuff(e.seat, 2);
    log(`${nm(e.seat)} ${verb(e.seat, 'boost')} for free in Heat Control`);
    SFX.cool();
    await table.wait(400);
  },
  async corner(e) {
    setStep(6);
    const bad = e.over > 0, c = e.corner;
    log(`${nm(e.seat)} ${verb(e.seat, 'take')} T${c.n} ${esc(c.name)} (${c.limit}) at ${e.speed}${bad ? `, ${e.over} over` : ''}`);
    bad ? SFX.bad() : SFX.good();
    await table.cornerPulse(c.line, bad, bad ? `T${c.n} ${esc(c.name)}: ${e.speed} in a ${c.limit}!` : `T${c.n} ${esc(c.name)} ✓`);
  },
  async spinout(e) {
    setStep(6);
    const d = D.cars[e.seat];
    toast(`${nm(e.seat)} ${verb(e.seat, 'spin')} out at <b>T${e.corner.n} ${esc(e.corner.name)}</b>! +${e.stress} Stress`, true);
    log(`${nm(e.seat)} ${verb(e.seat, 'spin')} out, back to gear 1`);
    SFX.spin();
    if (mine(e) && !table.instant) { $('#game').classList.add('shake'); setTimeout(() => $('#game').classList.remove('shake'), 600); }
    table.focusCar(e.seat);
    await table.spinCar(e.seat, e.from, e.fromSpot, e.to, e.spot);
    d.pos = e.to; d.spot = e.spot; d.gear = 1;
    if (mine(e)) { for (let i = 0; i < e.stress; i++) hand.push({id: 'spin' + e.seq + i, kind: 'stress', value: 0}); renderHand(); renderBoard(); }
    renderChips();
    await table.wait(200);
  },
  async cluttered(e) {
    D.cars[e.seat].gear = 1;
    toast(`${nm(e.seat)} ${e.seat === S.you ? 'are' : 'is'} cluttered with Heat and cannot move`, true);
    log(`${nm(e.seat)} ${verb(e.seat, 'stall')} with a cluttered hand`);
    table.smokeAt(e.seat, 6);
    renderChips();
    await table.wait(600);
  },
  async discard(e) {
    setStep(7);
    log(`${nm(e.seat)} ${verb(e.seat, 'discard')} ${plural(e.n, 'card')}`);
    if (mine(e) && e.cards) { const ids = new Set(e.cards.map(c => c.id)); hand = hand.filter(c => !ids.has(c.id)); renderHand(); }
    await table.wait(230);
  },
  async reshuffle(e) { table.float('Reshuffle', e.seat, '#7a6c5b'); await table.wait(280); },
  async draw(e) {
    setStep(8);
    if (mine(e)) { hand = [...(S.race?.me?.hand ?? hand)]; renderHand(); renderBoard(); }
    await table.wait(230);
  },
  async cross(e) {
    toast(`${nm(e.seat)} ${verb(e.seat, 'cross')} the finish line!`, true);
    log(`${nm(e.seat)} ${verb(e.seat, 'cross')} the line`);
    table.flag(e.seat);
    SFX.finish();
    await table.wait(480);
  },
  async finish(e) {
    const d = D.cars[e.seat];
    d.finished = true; d.place = e.place;
    log(`${nm(e.seat)} ${verb(e.seat, 'finish')} ${ORD[e.place]}`);
    table.flag(e.seat);
    table.focusPodium();
    renderChips();
    if (mine(e)) renderBoard();
    await table.toPodium(e.seat, e.place);
    table.float(ORD[e.place], e.seat, '#b98407', true);
    await table.wait(450);
  },
  async over() {
    D.turn = null;
    trayHide();
    table.focusPodium();
    table.confetti();
    renderGame();
    showFinale(true);
  },
};

// ---------- the podium overlay ----------
const carIcon = color => `<svg viewBox="0 0 96 60"><ellipse cx="48" cy="54" rx="40" ry="4" fill="#0003"/><path d="M6 40c0-8 8-10 16-12l10-10c3-3 8-4 14-4h10c6 0 10 3 12 8l2 6h12c5 0 8 3 8 8v6H6z" fill="${color}" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M36 26l6-7h12c3 0 5 2 6 7z" fill="#cfe8f2"/><circle cx="48" cy="15" r="7" fill="#fbf7ee" stroke="#2e2a24" stroke-width="2"/><rect x="2" y="16" width="14" height="5" rx="2" fill="${color}" stroke="#fff" stroke-width="2"/><rect x="7" y="20" width="4" height="12" fill="#3b3430"/><circle cx="24" cy="44" r="10" fill="#2b2724"/><circle cx="24" cy="44" r="4.5" fill="#eee4cf"/><circle cx="72" cy="44" r="10" fill="#2b2724"/><circle cx="72" cy="44" r="4.5" fill="#eee4cf"/></svg>`;
function showFinale(replay) {
  const r = S.race;
  if (!r || r.phase !== 'over') return;
  const key = S.raceNo + ':' + r.finishOrder.join();
  const host = S.host === S.you, order = r.finishOrder, podium = order.slice(0, 3), t = getTrack(r.trackId);
  const at = k => (replay ? REVEAL_START + REVEAL_GAP * (podium.length - 1 - k) : 0).toFixed(2), firstAt = +at(0), after = (firstAt + (replay ? 1.1 : 0)).toFixed(2);
  const who = i => esc(S.players[i]?.name ?? '?');
  const body = `<div class="stagepod" style="--first:${firstAt}s">${podium.map((i, k) => `<div class="step p${k + 1}" style="--at:${at(k)}s">${k === 0 ? '<div class="spot" aria-hidden="true"></div>' : ''}<div class="champ">${carIcon(CAR_COLORS[i])}<b style="--pc:${CAR_COLORS[i]}"><i></i>${who(i)}</b></div><div class="block"><span class="rank">${ORD[k + 1]}</span></div></div>`).join('')}</div>
    <p class="verdict" style="--after:${after}s">${order[0] === S.you ? 'You win' : `${who(order[0])} wins`} at ${esc(t.name)}!</p>
    <table class="rtab" style="--after:${after}s"><tr><th></th><th>Driver</th><th>Spin-outs</th><th>Engine heat left</th></tr>${order.map((i, k) => `<tr class="${k === 0 ? 'win' : ''}"><td>${k + 1}</td><td>${badge(i)} ${who(i)}${S.players[i]?.bot ? ' <small>bot</small>' : ''}</td><td>${r.cars[i].spins}</td><td>${r.cars[i].engine}</td></tr>`).join('')}</table>
    <div class="foot" style="--after:${after}s"><button class="btn gold" id="cheerBtn">Congratulate</button>${host ? '<button class="btn" data-fin="lobby">Change circuit</button><button class="btn primary" data-fin="rematch">Rematch</button>' : '<span class="note">The host can start a rematch.</span>'}</div>`;
  const el = $('#finale');
  if (finaleKey === key && !el.hidden) { if (!replay) return; }
  finaleKey = key;
  el.hidden = false;
  $('#hand').hidden = true;
  el.innerHTML = `<div class="panel finale" style="--after:${after}s"><div class="fhead"><h2>Final standings · ${esc(t.name)}</h2><button class="btn" id="finMin" aria-pressed="false">Show the podium</button></div>${body}</div>`;
  if (replay) setTimeout(() => { if (finaleKey === key && !el.hidden) { SFX.finish(); celebrate({seed: 0, sound: '/confetti-pop-sound-effect.mp3'}); table.confetti(); } }, firstAt * 1000);
}
function hideFinale() { $('#hand').hidden = false; $('#finale').hidden = true; $('#finale').innerHTML = ''; finaleKey = ''; }
$('#finale').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'cheerBtn') return send({type: 'congrats'});
  if (b.id === 'finMin') { const card = $('.finale'), min = card.classList.toggle('min'); b.textContent = min ? 'Show the results' : 'Show the podium'; b.setAttribute('aria-pressed', min); return; }
  if (b.dataset.fin) send({type: b.dataset.fin});
};
function onCongrats(m) {
  const streamers = m.n % 2 === 0;
  celebrate({seed: m.n, ribbons: streamers, sound: soundOn ? (streamers ? '/confetti-pop-sound-effect.mp3' : '/confetti-pop.mp3') : null});
  table.confetti(60);
  const btn = $('#cheerBtn');
  if (!btn) return;
  btn.querySelector('.celebrate-count')?.remove();
  const count = Object.assign(document.createElement('span'), {className: 'celebrate-count', textContent: '×' + m.n});
  btn.append(count);
  setTimeout(() => count.remove(), 2000);
}
// The shared celebration from the confetti-celebrate skill: 48 leaf-swaying flakes and optional canvas streamers.
function celebrate({seed = 0, ribbons = true, sound, colors = ['#ffcb62', '#f282ad', '#70d6a0', '#68b3ff']} = {}) {
  if (sound && soundOn) { const a = new Audio(sound); a.volume = 0.2; a.play().catch(() => {}); }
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
    const frames = Array.from({length: 21}, (_, f) => {
      const p = f / 20;
      return {transform: `translate(${origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase)}px,${height * (leavesEarly ? 0.77 : 1.07) * p}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1};
    });
    flake.animate(frames, {duration: leavesEarly ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: i % 13 * 21, fill: 'both'}).finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement('canvas'), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext('2d');
    ink.scale(scale, scale); ink.lineCap = 'round'; ink.lineJoin = 'round';
    layer.append(canvas);
    const list = Array.from({length: 14}, (_, i) => {
      const left = (i + seed) % 2 === 0;
      return {x: left ? -8 : width + 8, y: height * (0.48 + Math.random() * 0.3), vx: (left ? 1 : -1) * Math.min(width, 950) * (0.36 + Math.random() * 0.45), vy: -height * (0.46 + Math.random() * 0.47), phase: Math.random() * Math.PI * 2, thickness: 2 + Math.random() * 3, points: []};
    });
    const start = performance.now();
    let previous = start;
    const frame = now => {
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
        r.points.unshift({x: r.x, y: r.y, time: age});
        while (r.points.at(-1)?.time < age - 0.36) r.points.pop();
        ink.strokeStyle = colors[i % colors.length];
        ink.lineWidth = r.thickness;
        ink.beginPath();
        r.points.forEach((pt, j) => {
          const curl = Math.sin(time * 9 - j * 0.5 + r.phase) * Math.min(j * 1.3, 13);
          if (j === 0) ink.moveTo(pt.x, pt.y); else ink.lineTo(pt.x + curl, pt.y + curl * 0.4);
        });
        ink.stroke();
      });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  setTimeout(() => layer.remove(), 4250);
}

// ---------- modal ----------
function openModal(html) { $('#modalCard').innerHTML = html; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; }
$('#modal').onclick = e => {
  if (e.target === $('#modal') || e.target.closest('[data-close]')) return closeModal();
  if (e.target.closest('[data-reload]')) return location.reload();
  const k = e.target.closest('[data-kick]');
  if (k) { send({type: 'kick', seat: +k.dataset.kick}); closeModal(); }
};
function rulesHTML() {
  return `<h2>How to play</h2>
    <p>Race your car round the circuit. Everyone plans at once, then cars move one at a time from the leader back. First across the line after the last lap wins.</p>
    <h3>Each round</h3>
    <ul>
      <li><b>Shift</b> the gear lever up or down by one for free, or by two for 1 Heat. Your gear is how many cards you play.</li>
      <li><b>Play</b> that many cards face down. Your speed is their total. A Stress card flips your deck until a Speed card turns up.</li>
      <li><b>Adrenaline</b> helps the car in last place (the last two with 5 or more cars): one more cooldown, and you may move +1 space.</li>
      <li><b>React</b>: cool down Heat from your hand back into the engine (3 in 1st gear, 1 in 2nd), or Boost for 1 Heat to flip one more Speed card.</li>
      <li><b>Slipstream</b>: end next to or right behind a car and you may move 2 more spaces.</li>
      <li><b>Corners</b>: every turn has a number (T1, T2…) and a speed limit. Cross its line faster than the limit and pay the difference in Heat. If you cannot pay, you spin out: back before the line, extra Stress, down to 1st gear.</li>
      <li><b>Discard</b> unwanted Speed cards and draw back to 7. Heat cards stuck in your hand clog it up.</li>
    </ul>
    <h3>Modules</h3>
    <p>The host can switch on three optional modules in the lobby. Each is set up at random when the race starts.</p>
    <ul>
      <li><b>Garage</b> (Basic, or Basic + Advanced): before the race, three draft rounds each lay out three more upgrades than there are cars, and everyone takes one. The back of the grid picks first and the order snakes back each round. Your three upgrades replace the base upgrade cards and are shuffled into your deck. The upgrade deck is our own design, built from the published symbols.</li>
      <li>An upgrade shows its category, name, speed and symbols. Filled symbols are mandatory and apply when the card is revealed: pay Heat, Scrap cards from your deck, Adjust your corner limits, One-time use. If you cannot pay an upgrade's Heat, it is discarded and you flip for a Speed card instead. <b>Brakes</b> let you pick their speed when they are revealed. <b>4 Wheel Drive</b> flips for speed like Stress.</li>
      <li>Outlined symbols are optional and used in React, always in this order: Direct Play (play the card from your hand now), Cooldown, Reduce Stress (discard Stress from your hand), Salvage (shuffle cards from your discard pile back into your deck), Adrenaline, Boost, Accelerate (+1 speed for each card in your play area this turn, for each Accelerate card), Refresh (put the card back on top of your deck).</li>
      <li><b>Weather</b>: one of six tokens. Its setup (more or less Stress, Heat in the deck or discard, a bigger engine) applies to every car. Its effect applies only in sectors that hold a Weather road token. The chip in the top bar shows it.</li>
      <li><b>Road Conditions</b>: one token per corner, from a bag of twelve (two of each). Corner tokens change that corner: +1 or −1 to its limit (never below 1), or Overheat (+1 Heat when you go over). Sector tokens apply from that corner's line to the next one: Slipstream Boost (+1 space), Heat Control (Boost for free) or Weather. The start straight belongs to the last corner's sector. Tokens stand by the road and show in the Turns list.</li>
    </ul>
    <h3>The landing line</h3>
    <p>While you pick cards, a glowing line on the track shows where they would take you, with a ghost car on the landing space. A Stress card makes it a range, shown as a fainter stretch. It does not count Heat you spend, Slipstream, Adrenaline or cars in the way.</p>
    <h3>Controls</h3>
    <p>Click or drag the gear lever, or press 1 to 4. Click cards to select them. Enter confirms. Drag the scene to look around, scroll to zoom, and ◎ switches to the overview camera.</p>
    <div class="foot"><button class="btn primary" data-close>Got it</button></div>`;
}

boot();
