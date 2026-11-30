/* Voidwake client: room connection, landing, lobby and the 3D table with its HUD.
   The server holds the rules; this page draws the latest view and turns clicks into actions. */
import { SUITS, PIPS, NUMBER_AMBITION, AMBITIONS, SYNDICATES, SIGNALS, LEADERS, LEGACIES, RESOURCES, RESOURCE_NAMES, RESOURCE_PRELUDE, SETUPS, MARKERS } from './data.js';
import { IC, svg, meeple, RES_INFO, SUIT_COLOR, ROMAN } from './art.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* blocked */ } }, del: (k) => { try { localStorage.removeItem(k); } catch { /* blocked */ } } };
const KEY = { seat: (c) => 'voidwake-seat-' + c, name: 'voidwake-name', last: 'voidwake-last', sound: 'voidwake-sound' };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const COUNCIL = Object.fromEntries([...SYNDICATES.map((c) => [c.id, { ...c, kind: 'syndicate' }]), ...SIGNALS.map((c) => [c.id, { ...c, kind: 'signal' }])]);
const LEADER = Object.fromEntries(LEADERS.map((l) => [l.id, l]));
const LEGACY = Object.fromEntries(LEGACIES.map((l) => [l.id, l]));
const ACT = { tax: 'Tax', repair: 'Repair', influence: 'Influence', battle: 'Battle', move: 'Move', secure: 'Secure', build: 'Build' };
const NEW = {
  smelt: { base: 'build', card: 's02', name: 'Smelt' }, siphon: { base: 'build', card: 's09', name: 'Siphon' },
  ransom: { base: 'build', card: 's12', name: 'Ransom' }, sentence: { base: 'influence', card: 's12', name: 'Sentence' },
  detain: { base: 'battle', card: 's14', name: 'Detain' }, barter: { base: 'tax', card: 's23', name: 'Barter' },
  summon: { base: 'build', legacy: 'x01', name: 'Summon' }, volley: { base: 'battle', legacy: 'x02', name: 'Volley' },
  cultivate: { base: 'build', legacy: 'x10', name: 'Cultivate' }, regrow: { base: 'repair', legacy: 'x10', name: 'Regrow' },
  haul: { base: 'move', legacy: 'x16', name: 'Haul' }, sacrifice: { base: 'move', legacy: 'x18', name: 'Sacrifice' },
  annex: { base: 'build', legacy: 'x26', name: 'Annex' },
};
const PRELUDE_CARDS = new Set(['s02', 's03', 's04', 's05', 's06', 's08', 's09', 's10', 's11', 's12', 's13', 's14', 's15', 's16', 's17', 's20', 's23', 's24', 'x19', 'x21', 'x23', 'x24', 'x25', 'x27', 'x28']);
const sysName = (id) => (id?.startsWith('g') ? `Gate ${ROMAN[+id.slice(1) - 1]}` : String(id).toUpperCase());
const cardSuit = (c) => c.split('-')[0], cardNum = (c) => +c.split('-')[1];
const ambName = (a) => AMBITIONS[a]?.name ?? a;
const resChip = (r, size = 13) => `<span class="slot filled" style="--rc:${RES_INFO[r].color};width:${size + 6}px;height:${size + 6}px;display:inline-grid" title="${RES_INFO[r].name}">${svg(r, `width="${size}" height="${size}"`)}</span>`;

/* ---------- state ---------- */
let S = null, prev = null, screen = null, ws = null, seat = null, retry = 0, retryT = 0, lastMsg = Date.now();
let soundOn = store.get(KEY.sound) !== 'off';
const ui = { sel: null, seize: false, seizeCard: null, declare: '', flow: null, rollSeq: 0, drawer: null, scoreSeen: 0 };
let room = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const G = () => S?.game;
const ME = () => S?.you ?? -1;
const PL = (p) => G().players[p];
const nameOf = (p) => S.players[p]?.name ?? 'Someone';
const colorOf = (p) => S.players[p]?.color ?? '#776a5c';
window.__vw = { get S() { return S; }, send: (a) => send(a), get ui() { return ui; } };

/* ---------- sound ---------- */
let actx = null;
const ac = () => (actx ??= new (window.AudioContext || window.webkitAudioContext)());
function tone(f, { at = 0, dur = 0.2, type = 'sine', gain = 0.1, slide = 0 } = {}) {
  const c = ac(), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
}
const SOUNDS = {
  turn() { tone(660, { dur: 0.14, gain: 0.07 }); tone(990, { at: 0.1, dur: 0.22, gain: 0.07 }); },
  card() { tone(260, { dur: 0.08, type: 'triangle', gain: 0.06, slide: -80 }); },
  dice() { for (let i = 0; i < 6; i++) tone(180 + Math.random() * 200, { at: i * 0.05, dur: 0.05, type: 'square', gain: 0.03 }); },
  score() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.1, dur: 0.5, type: 'triangle', gain: 0.08 })); },
};
function sfx(n) { if (!soundOn) return; try { if (ac().state === 'suspended') actx.resume(); SOUNDS[n]?.(); } catch { /* no audio */ } }

/* ---------- connection ---------- */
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
function connect() {
  clearTimeout(retryT);
  const old = ws;
  if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch { /* closed */ } }
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const sock = (ws = new WebSocket(`${proto}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); };
  sock.onmessage = (e) => {
    lastMsg = Date.now();
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.type === 'state') onState(m.state);
    else if (m.type === 'error') toast(esc(m.message), 'bad');
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) { toast('This seat was opened in another tab. Reload to play here.'); return; }
    if (e.code === 4002 || e.code === 4003) { store.del(KEY.seat(room)); location.href = '/'; return; }
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => {
  if (!seat || ws?.readyState !== 1) return;
  ws.send('ping');
  setTimeout(() => { if (ws?.readyState === 1 && Date.now() - lastMsg > 12000) connect(); }, 6000);
}, 15000);
function resync() { if (!seat || document.hidden) return; if (!ws || ws.readyState > 1) connect(); else if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'sync' })); }
document.addEventListener('visibilitychange', resync);
addEventListener('online', resync);
function send(a) { if (ws?.readyState === 1) { ws.send(JSON.stringify(a)); return true; } toast('Reconnecting…'); return false; }

function toast(html, cls = '', ms = 4200) {
  const el = document.createElement('div'); el.className = 'toast ' + cls; el.innerHTML = `<div>${html}</div>`;
  $('#toasts').append(el);
  setTimeout(() => { el.style.opacity = 0; setTimeout(() => el.remove(), 400); }, ms);
}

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
  try { enter(await post(join ? `/api/${code}/join` : '/api/create', { name })); }
  catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = label; }
});

/* ---------- lobby ---------- */
const segBtns = (key, val, opts, host) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-opt="${key}" data-val="${v}" class="${v === val ? 'on' : ''}" ${host ? '' : 'disabled'}>${l}</button>`).join('')}</div>`;
function renderLobby() {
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

/* ---------- state ---------- */
let board = null, boardLoading = null;
async function ensureBoard() {
  if (board || boardLoading) return boardLoading;
  boardLoading = import('./board3d.js').then(({ createBoard }) => {
    board = createBoard($('#gl'), {
      colors: S.players.map((p) => p.color),
      center: () => {
        const wide = innerWidth > 1100;
        const l = wide ? 282 : 0, r = wide ? 320 : 0, dock = $('#dock').offsetHeight + 16;
        return { x: l + (innerWidth - l - r) / 2, y: 56 + (innerHeight - 56 - dock) / 2 };
      },
      onPick: (sys) => clickSystem(sys),
      onHover: (sys, e) => hoverSystem(sys, e),
    });
  }).catch((e) => { toast('3D board failed to load: ' + esc(e.message), 'bad', 9000); });
  return boardLoading;
}

function onState(next) {
  prev = S; S = next;
  if (S.phase === 'lobby' || !S.game) { ui.flow = null; return renderLobby(); }
  show('table');
  ensureBoard().then(() => renderTable());
}

/* ---------- table rendering ---------- */
function renderTable() {
  const g = G();
  if (!g) return;
  const prevG = prev?.game;
  // Drop a stale interaction when the turn moved on.
  if (ui.flow && (g.actor !== ME() || g.decision || g.turn?.stage !== 'act')) ui.flow = null;
  if (ui.sel && !(myHand().includes(ui.sel))) { ui.sel = null; ui.seizeCard = null; }
  if (board) {
    const battleSys = g.lastRoll && g.lastRoll.seq !== prevG?.lastRoll?.seq ? g.lastRoll.sys : null;
    board.update({ out: g.out, map: g.map, board: g.board }, { battleSys });
    if (g.lastRoll && g.lastRoll.seq !== ui.rollSeq) {
      const first = ui.rollSeq === 0 && !prevG;
      ui.rollSeq = g.lastRoll.seq;
      if (!first) { sfx('dice'); board.roll(g.lastRoll.rolls.map((r) => ({ type: r.type, face: r.face }))).then(() => setTimeout(() => board.clearDice(), 2600)); }
    }
  }
  if (prevG && g.actor === ME() && prevG.actor !== ME()) sfx('turn');
  renderTop(); renderPlayers(); renderMyBoard(); renderAmbitions(); renderCouncil(); renderLog(); renderTrick(); renderDock(); renderDecision(); renderBattle(); renderScore();
  highlightTargets();
}
const myHand = () => (Array.isArray(G()?.players[ME()]?.hand) ? G().players[ME()].hand : []);

function renderTop() {
  const g = G();
  const markers = g.markers.map((m) => `<span class="mk ${m.flipped ? 'fl' : ''}" title="${m.at ? 'On ' + ambName(m.at) : 'Available'}">${m.value[0]}<em>/${m.value[1]}</em></span>`).join('');
  $('#top').innerHTML = `
    <div class="brand"><svg width="28" height="28" viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="none" stroke="#e3b766" stroke-width="2"/><circle cx="16" cy="16" r="5" fill="#e3b766"/><path d="M3 20c8-2 18-10 26-12" stroke="#8fd6ff" stroke-width="2" fill="none"/></svg><div><b>VOIDWAKE</b><small>Room ${esc(S.code)}</small></div></div>
    <div class="chap"><span class="lbl">Chapter</span><div class="row">${[1, 2, 3, 4, 5].map((c) => `<i class="${c < g.chapter ? 'done' : c === g.chapter ? 'cur' : ''}">${c}</i>`).join('')}</div></div>
    <div class="ren"><span class="lbl">Renown · first to ${g.winAt}</span><div class="track">${renownTrack()}</div></div>
    <div class="rinfo"><span class="lbl">Markers</span><div class="v ambline">${markers}</div></div>
    <div class="icons">
      <button class="btn sm" id="copyInvite" type="button" title="Copy invite link">Invite</button>
      <button class="btn sm" id="soundBtn" type="button">${soundOn ? 'Sound on' : 'Sound off'}</button>
      <button class="btn sm" id="rulesBtn" type="button">Rules</button>
      <a class="btn sm" href="/" title="Leave the room">Leave</a>
    </div>`;
}
function renownTrack() {
  const g = G(), W = g.winAt;
  let h = '';
  for (let i = 1; i < W; i++) h += `<div class="tick${i % 5 ? '' : ' five'}" style="left:${(i / W) * 100}%">${i % 5 ? '' : `<span>${i}</span>`}</div>`;
  h += '<div class="goal"></div>';
  const by = {};
  g.players.forEach((P, p) => { const v = Math.min(P.renown, W); (by[v] ??= []).push(p); });
  g.players.forEach((P, p) => { const v = Math.min(P.renown, W), k = by[v].indexOf(p); h += `<div class="pawnr" style="--pc:${colorOf(p)};left:calc(${(v / W) * 100}% + ${k * 5}px);top:${3 - k * 3}px" title="${esc(nameOf(p))}: ${P.renown}">${esc(nameOf(p)[0])}</div>`; });
  return h;
}
$('#top').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'rulesBtn') $('#rules').showModal();
  if (b.id === 'soundBtn') { soundOn = !soundOn; store.set(KEY.sound, soundOn ? 'on' : 'off'); renderTop(); }
  if (b.id === 'copyInvite') { navigator.clipboard?.writeText(inviteUrl(S.code)); toast('Invite link copied.'); }
});
$('#rulesClose').addEventListener('click', () => $('#rules').close());

function slotsHTML(P, mine) {
  let h = '';
  for (let i = 0; i < 6; i++) {
    const r = P.res[i];
    if (r) h += `<div class="slot filled ${mine ? 'reslink' : ''}" style="--rc:${RES_INFO[r].color}" title="${RES_INFO[r].name}${mine ? ' (click to spend)' : ''}" data-slot="${i}">${svg(r)}</div>`;
    else if (i < P.open) h += `<div class="slot empty" title="Empty slot"></div>`;
    else h += `<div class="slot locked" title="Build cities to open">${svg('lock')}</div>`;
  }
  if (P.vault) h += `<div class="slot filled ${mine ? 'reslink' : ''}" style="--rc:${RES_INFO[P.vault].color};outline:1px dashed var(--gold)" title="${RES_INFO[P.vault].name} in the Old Vault" data-slot="vault">${svg(P.vault)}</div>`;
  return h;
}
function renderPlayers() {
  const g = G();
  $('#players').innerHTML = g.players.map((P, p) => {
    const turn = g.actor === p;
    const L = P.leader && LEADER[P.leader];
    const infamy = RESOURCES.filter((r) => P.infamy[r]);
    return `<div class="pp panel ${turn ? 'turn' : ''}" style="--pc:${colorOf(p)}">
      <div class="pp-head">${meeple(colorOf(p))}<div class="pp-name"><b>${esc(nameOf(p))}${p === ME() ? ' (you)' : ''}</b><small>${L ? `<span data-tip="leader:${P.leader}">${esc(L.name)}</span>` : S.players[p].colorName}${P.legacies.length ? ' · ' + P.legacies.map((x) => `<span data-tip="legacy:${x}">${esc(LEGACY[x].name)}</span>`).join(', ') : ''}${S.players[p].bot ? ' · bot' : S.players[p].online ? '' : ' · away'}</small></div>
        ${turn ? `<span class="turnflag">${p === ME() ? 'You' : 'Acting'}</span>` : ''}
        ${g.initiative === p ? `<span class="initb" title="Initiative">${svg('crown')}</span>` : ''}
        <div class="pp-ren"><b>${P.renown}</b><small>renown</small></div></div>
      <div class="pp-res">${slotsHTML(P, false)}<span class="handc" title="Cards in hand"><i></i>${Array.isArray(P.hand) ? P.hand.length : P.hand}</span></div>
      <div class="pp-stats">
        <span class="st" title="Envoys left">${meeple(colorOf(p)).replace('class="meep"', 'width="13" height="13"')}${P.envoys}</span>
        <span class="st" title="Ships in supply">${svg('ship')}${P.ships}</span>
        <span class="st ${P.trophies.length ? '' : 'z'}" title="Trophies">${svg('trophy')}${P.trophies.length}</span>
        <span class="st ${P.captiveCount ? '' : 'z'}" title="Captives">${svg('captive')}${P.captiveCount}</span>
        ${infamy.length ? `<span class="st" style="color:#ff9b7a" title="Infamy: ${infamy.map((r) => RESOURCE_NAMES[r]).join(', ')}">${svg('infamy')}${infamy.map((r) => resChip(r, 9)).join('')}</span>` : ''}
        <span class="syn">${P.cards.map((c) => `<i data-tip="council:${c}" style="--rc:${COUNCIL[c].suit ? RES_INFO[COUNCIL[c].suit].color : '#8a6ad0'}"></i>`).join('')}</span>
      </div>
    </div>`;
  }).join('');
}

function renderMyBoard() {
  const g = G(), p = ME();
  if (p < 0) { $('#myboard').innerHTML = '<p class="hint">You are watching.</p>'; return; }
  const P = PL(p), T = g.turn, myTurnPrelude = T && T.p === p && T.stage === 'act' && T.prelude && !g.decision;
  const cities = P.cityBoard.filter(Boolean).length;
  const cardRows = [
    ...P.cards.map((c) => ({ id: c, kind: 'Syndicate', name: COUNCIL[c].name, text: COUNCIL[c].text, color: COUNCIL[c].suit ? RES_INFO[COUNCIL[c].suit].color : '#8a6ad0' })),
    ...P.legacies.map((c) => ({ id: c, kind: 'Legacy', name: LEGACY[c].name, text: LEGACY[c].text, leg: true })),
  ];
  const L = P.leader && LEADER[P.leader];
  $('#myboard').innerHTML = `<h3>Your board <small style="color:${colorOf(p)}">${S.players[p].colorName}</small></h3>
    <div><div class="lbl" style="margin-bottom:4px">Resources · ${P.res.filter(Boolean).length}/${P.open}${myTurnPrelude ? ' · click one to spend it' : ''}</div><div class="mb-slots">${slotsHTML(P, true)}</div></div>
    <div class="mb-row">
      <div class="res-chip" title="Cities left on your board">${svg('city', `style="color:${colorOf(p)}"`)}<div><b>${cities}</b><small>cities</small></div></div>
      <div class="res-chip">${svg('starport', `style="color:${colorOf(p)}"`)}<div><b>${P.starports}</b><small>ports</small></div></div>
      <div class="res-chip">${svg('ship', `style="color:${colorOf(p)}"`)}<div><b>${P.ships}</b><small>ships</small></div></div>
      <div class="res-chip">${meeple(colorOf(p)).replace('class="meep"', 'width="16" height="16"')}<div><b>${P.envoys}</b><small>envoys</small></div></div>
    </div>
    <div class="lbl">City bonus on won ambitions: +${P.bonus}</div>
    <div class="boxes">
      <div class="box"><span class="lbl">Trophies ${P.trophies.length}</span><div class="toks">${P.trophies.map((t) => `<i class="tok ${t.kind === 'ship' ? 'ship' : t.kind === 'envoy' ? '' : 'sq'}" style="--pc:${colorOf(t.owner)}" title="${esc(nameOf(t.owner))}'s ${t.kind}"></i>`).join('')}</div></div>
      <div class="box"><span class="lbl">Captives ${P.captiveCount}</span><div class="toks">${Object.entries(P.captives).flatMap(([o, k]) => Array.from({ length: k }, () => `<i class="tok" style="--pc:${colorOf(+o)}" title="${esc(nameOf(+o))}'s envoy"></i>`)).join('')}</div></div>
    </div>
    ${L ? `<div class="lcard"><span class="k">Leader</span><b>${esc(L.name)}</b>${L.abilities.map((a) => `<p><b style="display:inline;font-size:11px">${esc(a.name)}.</b> ${esc(a.text)}</p>`).join('')}</div>` : ''}
    <div class="mycards">${cardRows.map((c) => `<div class="lcard ${c.leg ? 'leg' : ''}" ${c.color ? `style="border-color:${c.color}66"` : ''}><span class="k">${c.kind}</span><b>${esc(c.name)}</b><p>${esc(c.text)}</p>${myTurnPrelude && PRELUDE_CARDS.has(c.id) ? `<button class="btn sm" data-use="${c.id}" type="button">Use in prelude</button>` : ''}</div>`).join('') || '<span class="hint">No cards yet. Secure them from the Council.</span>'}</div>`;
}
$('#myboard').addEventListener('click', (e) => {
  const u = e.target.closest('[data-use]'); if (u) return startCardUse(u.dataset.use);
  const s = e.target.closest('[data-slot]'); if (s) return resMenu(s.dataset.slot === 'vault' ? 'vault' : +s.dataset.slot);
});

function renderAmbitions() {
  const g = G();
  const rows = Object.keys(AMBITIONS).map((a) => {
    const ms = g.markers.filter((m) => m.at === a);
    const counts = g.players.map((P, p) => ({ p, v: P.counts[a] })).filter((x) => x.v > 0).sort((x, y) => y.v - x.v);
    const ph = g.ambitionRes?.[a]?.length;
    return `<div class="ar ${ms.length ? 'live' : ''}"><div class="ic">${svg(a)}</div><div class="an"><b>${ambName(a)}</b><small>${esc(AMBITIONS[a].counts.split(' (')[0])}</small></div>
      <div class="mks">${ms.map((m) => `<span class="mk ${m.flipped ? 'fl' : ''}">${m.value[0]}<em>/${m.value[1]}</em></span>`).join('')}</div>
      <div class="stand">${counts.map((c) => `<span style="--pc:${colorOf(c.p)}"><i></i>${c.v}</span>`).join('')}${ph ? `<span title="Out-of-play supply counts as a third power"><i style="background:#776a5c"></i>${ph}</span>` : ''}</div></div>`;
  }).join('');
  $('#ambitions').innerHTML = `<h3>Ambitions <small>${g.markers.filter((m) => !m.at).length} markers free</small></h3>${rows}`;
}

function renderCouncil() {
  const g = G(), T = g.turn;
  const flow = ui.flow;
  const targetable = flow?.pick === 'council';
  $('#council').innerHTML = `<h3>Council <small>${g.councilDeck} in deck</small></h3>` + g.council.map((slot, i) => {
    const c = COUNCIL[slot.card];
    const env = Object.entries(slot.envoys).filter(([, k]) => k > 0).map(([p, k]) => `<span class="e" style="--pc:${colorOf(+p)}"><i></i>${k}</span>`).join('');
    const col = c.kind === 'signal' ? '#8a6ad0' : RES_INFO[c.suit].color;
    return `<div class="cc ${targetable ? 'target' : ''} ${(slot.envoys[ME()] ?? 0) > 0 ? 'mine' : ''}" data-council="${i}" data-tip="council:${slot.card}" style="--rc:${col}">
      <div class="strip">${c.kind === 'signal' ? svg('signal') : svg(c.suit)}<span class="raid">${c.kind === 'signal' ? 'SIGNAL' : `${c.raid}${svg('key', 'width="9" height="9"')}`}</span></div>
      <div class="body"><span class="kd">${c.kind === 'signal' ? 'Signal' : 'Syndicate'}</span><div class="nm">${esc(c.name)}</div><div class="tx">${esc(c.text)}</div></div>
      <div class="env">${env}</div></div>`;
  }).join('');
}
$('#council').addEventListener('click', (e) => { const c = e.target.closest('[data-council]'); if (c && ui.flow?.pick === 'council') ui.flow.onCouncil(+c.dataset.council); });

function renderLog() {
  const g = G();
  $('#loglist').innerHTML = [...g.logs].reverse().slice(0, 60).map((l) => {
    const p = S.players.findIndex((x) => l.startsWith(x.name));
    return `<div class="le" style="--pc:${p >= 0 ? colorOf(p) : '#776a5c'}"><i></i><span>${esc(l)}</span></div>`;
  }).join('');
}

function miniCard(c, { zero = false, back = false, who = null } = {}) {
  if (back || !c) return `<div class="mini back"></div>`;
  const s = cardSuit(c), n = cardNum(c);
  return `<div class="mini" style="--sc:${SUIT_COLOR[s]}"><div class="band">${svg(s)}</div><div class="n">${n}</div><div class="s">${SUITS[s].name}</div>${zero ? '<span class="zero">0</span>' : ''}</div>`;
}
function renderTrick() {
  const g = G(), R = g.round;
  if (!R || g.phase === 'draft') { $('#trick').innerHTML = `<div class="tinfo"><span class="big">${g.phase === 'draft' ? 'Draft' : 'Between rounds'}</span></div>`; return; }
  const slots = [];
  if (R.lead) slots.push(`<div class="tslot" style="--pc:${colorOf(R.lead.p)}"><span class="who"><i></i>${esc(nameOf(R.lead.p))}</span>${miniCard(R.lead.card, { zero: R.lead.zero })}<span class="mode lead">LEAD</span></div>`);
  for (const x of R.plays) slots.push(`<div class="tslot" style="--pc:${colorOf(x.p)}"><span class="who"><i></i>${esc(nameOf(x.p))}</span>${miniCard(x.card, { back: !x.card })}<span class="mode">${x.mode.toUpperCase()}</span></div>`);
  if (g.turn && g.turn.stage === 'play') slots.push(`<div class="tslot" style="--pc:${colorOf(g.turn.p)}"><span class="who"><i></i>${esc(nameOf(g.turn.p))}</span><div class="mini empty now"></div><span class="mode">${g.turn.lead ? 'LEADING' : 'NEXT'}</span></div>`);
  $('#trick').innerHTML = `<div class="tinfo"><span class="lbl">Round</span><span class="big">${R.lead ? SUITS[cardSuit(R.lead.card)].name + ' ' + g.leadNumber : 'Awaiting lead'}</span>${R.seized !== null && R.seized !== undefined ? `<span class="seized">${esc(nameOf(R.seized))} seized</span>` : ''}</div><div class="tslots">${slots.join('')}</div>`;
}

/* ---------- hand ---------- */
function cardHTML(c, { sel = false, dis = false, tag = '' } = {}) {
  const s = cardSuit(c), n = cardNum(c), pips = PIPS[s][n], amb = n === 7 ? 'Any ambition' : NUMBER_AMBITION[n] ? ambName(NUMBER_AMBITION[n]) : 'No ambition';
  return `<div class="card ${sel ? 'sel' : ''} ${dis ? 'dis' : ''}" data-card="${c}" style="--sc:${SUIT_COLOR[s]}">
    <div class="ctop">${svg(s)}<span>${SUITS[s].name}</span></div><div class="num">${n}</div>
    <div class="cpips">${'<i></i>'.repeat(pips)}</div><div class="cpl">${pips} action${pips > 1 ? 's' : ''}</div>
    <div class="acts">${SUITS[s].actions.map((a) => `<span>${ACT[a]}</span>`).join('')}</div>
    <div class="camb ${NUMBER_AMBITION[n] || n === 7 ? '' : 'none'}">${svg(n === 7 ? 'any' : NUMBER_AMBITION[n] ?? 'any')}${amb}</div>
    ${tag ? `<span class="picked">${tag}</span>` : ''}<div class="wm">${svg(s)}</div></div>`;
}

/* ---------- the dock: what you can do now ---------- */
function status() {
  const g = G(), T = g.turn, me = ME();
  if (g.phase === 'over') return `<b>${esc(nameOf(g.result.winner))}</b> wins with ${g.result.renown[g.result.winner]} renown.`;
  if (g.phase === 'draft') return g.draft?.picker === me ? 'Your pick: take one Leader or Legacy.' : `${esc(nameOf(g.draft?.picker))} is drafting.`;
  if (g.decision && g.decision.p !== me) return `Waiting on ${esc(nameOf(g.decision.p))}.`;
  if (!T) return '';
  if (T.p !== me) return `${esc(nameOf(T.p))} is ${T.stage === 'play' ? (T.lead ? 'choosing a lead card' : 'choosing a card') : 'taking actions'}.`;
  return '';
}
function renderDock() {
  const g = G(), T = g.turn, me = ME(), bar = $('#actionbar');
  const hand = myHand();
  const myPlay = T && T.p === me && T.stage === 'play' && !g.decision && g.phase === 'play';
  const myAct = T && T.p === me && T.stage === 'act' && !g.decision && g.phase === 'play';
  // Hand
  $('#hand').innerHTML = hand.map((c) => {
    let dis = false;
    if (myPlay && !T.lead && ui.sel === null) dis = false;
    return cardHTML(c, { sel: ui.sel === c, tag: ui.seizeCard === c ? 'SEIZE' : '', dis });
  }).join('');
  if (g.phase === 'over') { bar.innerHTML = `<span class="ttl">${status()}</span><span class="grow"></span>${S.you === S.host ? '<button class="btn gold" data-do="rematch">Back to lobby</button>' : ''}`; return; }
  if (myPlay) return renderPlayBar(bar, T);
  if (myAct) return renderActBar(bar, T);
  bar.innerHTML = `<span class="ttl">${status() || '&nbsp;'}</span><span class="grow"></span>`;
}
function renderPlayBar(bar, T) {
  const g = G(), c = ui.sel;
  if (!c) {
    bar.innerHTML = `<span class="ttl">${T.lead ? 'You hold the initiative. Pick a card to lead.' : `Your turn to follow ${g.leadSuit ? SUITS[g.leadSuit].name + ' ' + g.leadNumber : ''}. Pick a card.`}</span><span class="grow"></span>${T.lead ? '<button class="btn" data-do="pass" title="Pass the initiative to the next player">Pass</button>' : ''}`;
    return;
  }
  const s = cardSuit(c), n = cardNum(c), dec = g.declarable?.[c] ?? {};
  const canSur = !T.lead && s === g.leadSuit && n > g.leadNumber, canPiv = !T.lead && s !== g.leadSuit;
  const decl = (list) => list?.length ? `<select class="sel" id="declSel"><option value="">Don't declare</option>${list.map((a) => `<option value="${a}" ${ui.declare === a ? 'selected' : ''}>Declare ${ambName(a)}</option>`).join('')}</select>` : '';
  const seizeOk = !T.lead && (g.round?.seized === null || g.round?.seized === undefined) && myHand().length > 1;
  if (T.lead) {
    bar.innerHTML = `<span class="ttl">Lead ${SUITS[s].name} ${n}: ${PIPS[s][n]} actions</span>${decl(dec.lead)}<span class="grow"></span><button class="btn" data-do="unsel">Cancel</button><button class="btn gold" data-do="lead">Lead</button>`;
    return;
  }
  bar.innerHTML = `<span class="ttl">${SUITS[s].name} ${n}</span>
    ${canSur ? `<button class="btn gold" data-do="surpass" title="${PIPS[s][n]} actions">Surpass (${PIPS[s][n]})</button>${decl(dec.surpass)}` : ''}
    ${canPiv ? `<button class="btn gold" data-do="pivot" title="One ${SUITS[s].name} action">Pivot (1)</button>${!canSur ? decl(dec.pivot) : ''}` : ''}
    <button class="btn" data-do="copy" title="Face down, one action of the lead suit">Copy (1)</button>
    ${seizeOk ? `<label class="tgl ${ui.seize ? 'on' : ''}" data-do="seize"><span>Seize${ui.seizeCard ? ': ' + SUITS[cardSuit(ui.seizeCard)].name + ' ' + cardNum(ui.seizeCard) : ''}</span><span class="sw"></span></label>` : ''}
    <span class="grow"></span><button class="btn" data-do="unsel">Cancel</button>`;
}
function renderActBar(bar, T) {
  const g = G(), P = PL(ME()), f = ui.flow;
  if (f) {
    bar.innerHTML = `<span class="ttl">${f.title}</span><span class="hint">${f.hint ?? ''}</span>${f.controls ? f.controls() : ''}<span class="grow"></span><button class="btn" data-do="cancelflow">Cancel</button>${f.confirm ? `<button class="btn gold" data-do="confirmflow" ${f.ready && !f.ready() ? 'disabled' : ''}>${f.confirmLabel ?? 'Confirm'}</button>` : ''}`;
    return;
  }
  const pips = `<span class="pips" title="Action pips left">${'<i></i>'.repeat(T.pips)}</span>`;
  const acts = T.pips > 0 ? T.actions : [];
  const buttons = acts.map((a) => `<button class="btn" data-act="${a}">${ACT[a]}</button>`).join('');
  const variants = Object.entries(NEW).filter(([, v]) => acts.includes(v.base) && (v.card ? P.cards.includes(v.card) : P.legacies.includes(v.legacy))).map(([k, v]) => `<button class="btn" data-act="${v.base}" data-via="${k}" title="${esc(v.card ? COUNCIL[v.card].text : LEGACY[v.legacy].text)}">${v.name}</button>`).join('');
  const bonus = Object.entries(T.bonus ?? {}).filter(([, k]) => k > 0).map(([a]) => `<button class="btn" data-act="${a}" data-src="bonus">Bonus ${ACT[a]}</button>`).join('');
  const how = { lead: 'Leading', surpass: 'Surpassing', copy: 'Copying', pivot: 'Pivoting' }[T.mode];
  bar.innerHTML = `<span class="ttl">${how} ${T.suit ? SUITS[T.suit].name : ''} ${pips}</span>${T.prelude ? '<span class="hint">Prelude: spend resources or use cards first.</span>' : ''}${T.armed ? '<span class="chip">Armed</span>' : ''}${T.pledge ? `<span class="chip">Next action: ${ACT[T.pledge]}</span>` : ''}<span class="sep"></span>${buttons}${variants}${bonus}<span class="grow"></span><button class="btn gold" data-do="end">End turn</button>`;
}
$('#dock').addEventListener('click', (e) => {
  const card = e.target.closest('[data-card]');
  if (card) return clickCard(card.dataset.card);
  const b = e.target.closest('[data-do],[data-act]');
  if (!b) return;
  const g = G();
  if (b.dataset.act) return startAction(b.dataset.act, b.dataset.via || null, b.dataset.src === 'bonus' ? 'bonus' : 'pip');
  const d = b.dataset.do;
  const playMsg = (mode) => {
    const a = { type: 'play', card: ui.sel, mode };
    const decl = $('#declSel')?.value; if (decl) a.declare = decl;
    if (ui.seize && ui.seizeCard) a.seize = ui.seizeCard;
    if (ui.seize && !ui.seizeCard) { toast('Pick a second card to seize with.'); return; }
    sfx('card'); send(a); ui.sel = null; ui.seize = false; ui.seizeCard = null; ui.declare = '';
  };
  if (d === 'pass') send({ type: 'pass' });
  else if (d === 'lead') playMsg('lead');
  else if (d === 'surpass' || d === 'copy' || d === 'pivot') playMsg(d);
  else if (d === 'unsel') { ui.sel = null; ui.seize = false; ui.seizeCard = null; renderDock(); }
  else if (d === 'seize') { ui.seize = !ui.seize; if (!ui.seize) ui.seizeCard = null; else toast('Now click the card to discard for seizing.'); renderDock(); }
  else if (d === 'end') send({ type: 'end' });
  else if (d === 'rematch') send({ type: 'rematch' });
  else if (d === 'cancelflow') { ui.flow = null; renderTable(); }
  else if (d === 'confirmflow') ui.flow?.confirm?.();
  else if (d.startsWith('flow:')) ui.flow?.on?.(d.slice(5), b);
});
$('#dock').addEventListener('change', (e) => { if (e.target.id === 'declSel') ui.declare = e.target.value; ui.flow?.change?.(e.target); });
function clickCard(c) {
  const g = G(), T = g.turn;
  if (!(T && T.p === ME() && T.stage === 'play' && !g.decision)) return;
  if (ui.seize && ui.sel && c !== ui.sel) { ui.seizeCard = ui.seizeCard === c ? null : c; return renderDock(); }
  ui.sel = ui.sel === c ? null : c; ui.declare = '';
  if (!ui.sel) { ui.seize = false; ui.seizeCard = null; }
  renderDock();
}

/* ---------- actions and targeting ---------- */
const mineIn = (sys, p = ME()) => { const s = G().board[sys].ships[p]; return s ? s[0] + s[1] : 0; };
const freshIn = (sys, p = ME()) => G().board[sys].ships[p]?.[0] ?? 0;
const controls = (sys, p = ME()) => G().board[sys].control === p;
const systemsWhere = (fn) => Object.keys(G().board).filter(fn);
function act(params) { send({ type: 'act', ...params }); ui.flow = null; renderTable(); }

function startAction(action, via = null, src = 'pip') {
  const base = { action, via, src };
  const g = G(), P = PL(ME());
  const simple = (extra = {}) => act({ ...base, ...extra });
  const pickSys = (title, hint, filter, onSystem, more = {}) => { ui.flow = { title, hint, pick: 'system', targets: () => systemsWhere(filter), onSystem, ...more }; renderTable(); };
  const pickCouncil = (title, hint, onCouncil) => { ui.flow = { title, hint, pick: 'council', onCouncil }; renderTable(); };
  switch (via ?? action) {
    case 'tax': case 'cultivate': return pickSys(via ? NEW[via].name : 'Tax', 'Click a city to tax.', (s) => g.board[s].buildings.some((b) => taxable(g, P, s, b)) || (P.leader === 'l13' && mineIn(s) > 0), (s) => chooseBuilding(s, (b) => taxable(g, P, s, b), (bid) => {
      const extra = {};
      if (bid === 'slot') extra.building = 'slot'; else extra.building = bid;
      const types = g.map[s].kind === 'gate' ? gateTypes(s) : [];
      const leader = P.leader && LEADER[P.leader];
      const go = (as) => {
        if (as) extra.as = as;
        if (leader?.abilities.some((a) => a.key === 'ruthless') && !g.turn.used.ruthless && confirm('Driven: damage this city to tax it again?')) extra.ruthless = true;
        if (leader?.abilities.some((a) => a.key === 'mythic') && g.map[s].kind === 'planet' && !g.map[s].reshaped && P.res.some(Boolean)) {
          const slot = P.res.findIndex((r, i) => r && confirm(`Reshaper: spend your ${RESOURCE_NAMES[r]} (slot ${i + 1}) to turn ${sysName(s)} into a ${RESOURCE_NAMES[r]} world?`));
          if (slot >= 0) extra.mythic = slot;
        }
        simple({ sys: s, ...extra });
      };
      if (types.length > 1) chooseList('Which type to tax?', types.map((t) => [t, RESOURCE_NAMES[t]]), go); else go(types[0]);
    }, { allowSlot: P.leader === 'l13' && mineIn(s) > 0 }));
    case 'build': {
      ui.flow = {
        title: 'Build', hint: 'Choose what to build, then click a system.', pick: 'system', kind: ui.lastBuild ?? 'city',
        controls: () => `<div class="seg">${['city', 'starport', 'ship'].map((k) => `<button data-do="flow:${k}" class="${ui.flow.kind === k ? 'on' : ''}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>`,
        on: (k) => { ui.flow.kind = ui.lastBuild = k; renderTable(); },
        targets: () => systemsWhere((s) => ui.flow.kind === 'ship' ? g.board[s].buildings.some((b) => b.kind === 'starport' && (b.p === ME() || P.legacies.includes('x20'))) : (g.map[s].kind === 'planet' && mineIn(s) > 0 && (g.map[s].slots - g.board[s].buildings.filter((b) => !b.extra).length > 0 || (ui.flow.kind === 'city' && P.legacies.includes('x09'))))),
        onSystem: (s) => simple({ sys: s, kind: ui.flow.kind, ruthless: ui.flow.kind === 'ship' && P.leader === 'l10' && !g.turn.used.ruthless && confirm('Driven: damage this starport to build a second ship?') }),
      };
      return renderTable();
    }
    case 'repair': return pickSys('Repair', 'Click a system with a damaged ship or building of yours.', (s) => (g.board[s].ships[ME()]?.[1] ?? 0) > 0 || g.board[s].buildings.some((b) => b.p === ME() && !b.fresh), (s) => {
      const dmgB = g.board[s].buildings.filter((b) => b.p === ME() && !b.fresh), dmgS = g.board[s].ships[ME()]?.[1] ?? 0;
      const opts = [...(dmgS ? [['ship', 'A damaged ship']] : []), ...dmgB.map((b) => [b.id, `Your ${b.kind}`])];
      const go = (v) => simple(v === 'ship' ? { sys: s } : { sys: s, building: v });
      if (opts.length > 1) chooseList('Repair which?', opts, go); else go(opts[0][0]);
    });
    case 'move': return startMove(base);
    case 'battle': return pickSys('Battle', 'Click a system where you have ships and a rival has pieces.', (s) => mineIn(s) > 0 && rivalsIn(s).length > 0, (s) => {
      const r = rivalsIn(s);
      const go = (q) => simple({ sys: s, defender: +q });
      if (r.length > 1) chooseList('Attack whom?', r.map((q) => [q, nameOf(q)]), go); else go(r[0]);
    });
    case 'secure': return pickCouncil('Secure', 'Click a Council card where you have the most envoys.', (i) => simple({ slot: i }));
    case 'influence': {
      const twice = (g.turn.mode === 'copy' || g.turn.mode === 'pivot') && src === 'pip' && P.leader === 'l12';
      if (!twice) return pickCouncil('Send an envoy', 'Click a Council card.', (i) => simple({ slot: i }));
      const picked = [];
      return pickCouncil('Send two envoys (Persuasive)', 'Click two Council cards (or the same one twice).', (i) => { picked.push(i); if (picked.length === 2) simple({ slots: picked }); else toast('One more.'); });
    }
    case 'smelt': case 'siphon': case 'sentence': return simple();
    case 'ransom': {
      const caps = Object.entries(P.captives).flatMap(([o, k]) => Array.from({ length: k }, () => +o));
      if (!caps.length) return toast('You hold no captives.');
      const want = [];
      ui.flow = {
        title: 'Ransom', hint: 'Release captives for resources of your choice.', confirm: () => simple({ release: want }), ready: () => want.length > 0,
        controls: () => `${caps.map((o, i) => `<select class="sel" data-i="${i}"><option value="">Keep ${esc(nameOf(o))}'s envoy</option>${RESOURCES.map((r) => `<option value="${r}" ${want.find((w) => w.i === i)?.res === r ? 'selected' : ''}>Release for ${RESOURCE_NAMES[r]}</option>`).join('')}</select>`).join('')}`,
        change: (el) => { const i = +el.dataset.i; const k = want.findIndex((w) => w.i === i); if (k >= 0) want.splice(k, 1); if (el.value) want.push({ i, owner: caps[i], res: el.value }); renderDock(); },
      };
      return renderTable();
    }
    case 'detain': return pickCouncil('Detain', 'Click a Council card where rivals have fewer envoys than your Arms.', (i) => simple({ slot: i }));
    case 'barter': return pickSys('Barter', 'Click a rival city in a system you control.', (s) => controls(s) && g.board[s].buildings.some((b) => b.kind === 'city' && b.p !== ME()), (s) => chooseBuilding(s, (b) => b.kind === 'city' && b.p !== ME(), (bid) => {
      const owner = g.board[s].buildings.find((b) => b.id === bid).p, theirs = PL(owner).res.filter(Boolean);
      const mine = [...new Set(P.res.filter((r) => r && !theirs.includes(r)))];
      if (!mine.length) return toast('You need a resource they don\'t hold.');
      chooseList('Give them which?', mine.map((r) => [r, RESOURCE_NAMES[r]]), (give) => simple({ sys: s, building: bid, give }));
    }));
    case 'summon': return pickSys('Summon', 'Click a city you control.', (s) => g.board[s].buildings.some((b) => b.kind === 'city' && (b.p === ME() || controls(s))), (s) => chooseBuilding(s, (b) => b.kind === 'city' && (b.p === ME() || controls(s)), (bid) => simple({ sys: s, building: bid })));
    case 'volley': return pickSys('Volley', 'Click a system with your fresh ships.', (s) => freshIn(s) > 0, (from) => {
      pickSys('Volley', 'Click an adjacent target system.', (s) => g.map[from].adj.includes(s) && rivalsIn(s).length > 0, (to) => {
        const r = rivalsIn(to), go = (q) => simple({ sys: from, target: to, defender: +q });
        if (r.length > 1) chooseList('Fire at whom?', r.map((q) => [q, nameOf(q)]), go); else go(r[0]);
      });
    });
    case 'regrow': return pickSys('Regrow', 'Click one of your buildings to swap city and starport.', (s) => g.board[s].buildings.some((b) => b.p === ME()), (s) => chooseBuilding(s, (b) => b.p === ME(), (bid) => simple({ sys: s, building: bid })));
    case 'haul': return pickSys('Haul', 'Click the system to haul from.', (s) => Object.keys(g.board[s].ships).length > 0, (from) => pickSys('Haul', 'Click an adjacent system to haul to.', (s) => g.map[from].adj.includes(s), (to) => {
      const ships = {};
      for (const [q, [f, d]] of Object.entries(g.board[from].ships)) { const k = +prompt(`How many of ${nameOf(+q)}'s ${f + d} ship(s) to haul? (fresh first)`, String(f + d)) || 0; if (k > 0) ships[q] = [Math.min(k, f), Math.max(0, k - f)]; }
      simple({ from, to, ships });
    }));
    case 'sacrifice': return pickSys('Sacrifice', 'Click a system where you have a fresh ship and a rival has ships.', (s) => freshIn(s) > 0 && rivalsIn(s).some((q) => mineIn(s, q) > 0), (s) => {
      const r = rivalsIn(s).filter((q) => mineIn(s, q) > 0), go = (q) => simple({ sys: s, target: +q });
      if (r.length > 1) chooseList('Destroy whose ship?', r.map((q) => [q, nameOf(q)]), go); else go(r[0]);
    });
    case 'annex': return pickSys('Annex', 'Click a rival building in a system you control.', (s) => controls(s) && g.board[s].buildings.some((b) => b.p !== ME()), (s) => chooseBuilding(s, (b) => b.p !== ME(), (bid) => simple({ sys: s, building: bid })));
  }
}
const rivalsIn = (s) => { const g = G(), set = new Set(); for (const [q, [f, d]] of Object.entries(g.board[s].ships)) if (+q !== ME() && f + d > 0) set.add(+q); for (const b of g.board[s].buildings) if (b.p !== ME()) set.add(b.p); return [...set]; };
function gateTypes(s) { const g = G(), sec = g.map[s].sector, set = new Set(); for (const [id, m] of Object.entries(g.map)) if (m.sector === sec && m.kind === 'planet' && g.board[id].buildings.some((b) => b.kind === 'city')) set.add(m.type); return [...set]; }
function chooseBuilding(s, filter, go, { allowSlot = false } = {}) {
  const g = G(), list = g.board[s].buildings.filter(filter);
  const opts = list.map((b) => [b.id, `${b.p === ME() ? 'Your' : nameOf(b.p) + "'s"} ${b.kind}${b.fresh ? '' : ' (damaged)'}`]);
  if (allowSlot) opts.push(['slot', 'The empty slot (Stirring)']);
  if (!opts.length) return toast('Nothing to pick there.');
  if (opts.length === 1) return go(opts[0][0]);
  chooseList('Which one?', opts, go);
}
function chooseList(title, opts, go) {
  const box = $('#decision');
  box.hidden = false;
  box.innerHTML = `<h4>${esc(title)}</h4><div class="row">${opts.map(([v, l]) => `<button class="btn" data-pick="${esc(v)}">${esc(l)}</button>`).join('')}<button class="btn" data-pick-cancel>Cancel</button></div>`;
  box.onclick = (e) => {
    const b = e.target.closest('[data-pick],[data-pick-cancel]'); if (!b) return;
    box.onclick = null; box.hidden = true;
    if (b.hasAttribute('data-pick')) go(b.dataset.pick);
    renderDecision();
  };
}

// Move: click the source, then each system along the path; confirm with ship counts.
function startMove(base) {
  const g = G(), P = PL(ME());
  const flow = ui.flow = {
    title: 'Move', hint: 'Click a system with your ships.', pick: 'system', from: null, path: [], fresh: 0, damaged: 0,
    targets: () => flow.from === null ? systemsWhere((s) => mineIn(s) > 0) : moveTargets(g, P, flow),
    onSystem: (s) => {
      if (flow.from === null) {
        flow.from = s; const [f, d] = g.board[s].ships[ME()] ?? [0, 0];
        flow.fresh = f; flow.damaged = d;
        if (P.leader === 'l05') { flow.fresh = Math.min(f, 2); flow.damaged = Math.min(d, 2 - flow.fresh); }
        flow.hint = 'Click the next system on the path. Slipstream continues only from your starport through free gates.';
      } else flow.path.push(s);
      renderTable();
    },
    controls: () => flow.from === null ? '' : `<span class="pathview">${[flow.from, ...flow.path].map(sysName).join(' → ')}</span>
      ${stepper('Fresh', 'fresh', flow.fresh, g.board[flow.from].ships[ME()]?.[0] ?? 0)}${stepper('Damaged', 'damaged', flow.damaged, g.board[flow.from].ships[ME()]?.[1] ?? 0)}
      ${flow.path.length ? '<button class="btn sm" data-do="flow:undo">Undo step</button>' : ''}`,
    on: (k) => {
      if (k === 'undo') flow.path.pop();
      const [kind, dir] = k.split(':');
      if (dir) { const max = g.board[flow.from].ships[ME()]?.[kind === 'fresh' ? 0 : 1] ?? 0; flow[kind] = Math.max(0, Math.min(max, flow[kind] + (dir === '+' ? 1 : -1))); }
      renderTable();
    },
    ready: () => flow.from !== null && flow.path.length > 0 && flow.fresh + flow.damaged > 0,
    confirm: () => act({ ...base, from: flow.from, groups: [{ path: flow.path, fresh: flow.fresh, damaged: flow.damaged }] }),
    confirmLabel: 'Move',
  };
  renderTable();
}
// Mirrors the engine's tax checks so only cities you can actually tax light up.
function taxable(g, P, s, b) {
  if (b.kind !== 'city') return false;
  const me = ME(), L = P.leader && LEADER[P.leader], has = (k) => !!L?.abilities.some((a) => a.key === k);
  const ctl = g.board[s].control === me, seer = g.markers.some((m) => m.at === 'seer'), conq = g.markers.some((m) => m.at === 'conqueror');
  if ((g.turn.taxed ?? []).includes(b.id) && !(P.legacies.includes('x23') && conq)) return false;
  if (b.p === me) return !has('principled') && (!has('callow') || ctl);
  return ctl || (has('inspiring') && mineIn(s) > 0) || (P.legacies.includes('x20') && seer);
}
// Mirrors the engine: one step, then Slipstream from your starport continues through gates nobody else controls.
function moveTargets(g, P, flow) {
  const me = ME(), at = flow.path.at(-1) ?? flow.from;
  if (!flow.path.length) return g.map[at].adj;
  const L = P.leader && LEADER[P.leader];
  const ancient = L?.abilities.some((a) => a.key === 'ancient');
  const communion = P.legacies.includes('x20') && g.markers.some((m) => m.at === 'seer');
  const sling = ancient ? g.map[flow.from].kind === 'gate' : g.board[flow.from].buildings.some((b) => b.kind === 'starport' && (b.p === me || communion));
  const free = (s) => g.map[s].kind === 'gate' && (g.board[s].control === null || g.board[s].control === undefined || g.board[s].control === me);
  let can = sling && flow.path.every(free);
  const surge = P.legacies.includes('x03') && !(flow.damaged > 0);
  if (!can && surge) {
    // Surge Engines: one extra step once the slipstream (or first step) ends.
    let stop = flow.path.findIndex((s) => !sling || !free(s));
    if (stop === -1) stop = flow.path.length - 1;
    if (flow.path.length - 1 === stop) can = true;
  }
  return can ? g.map[at].adj : [];
}
const stepper = (label, key, v, max) => `<span class="step">${label}<button data-do="flow:${key}:-" ${v <= 0 ? 'disabled' : ''}>−</button><b>${v}</b><button data-do="flow:${key}:+" ${v >= max ? 'disabled' : ''}>+</button></span>`;

// Spending a resource in the prelude.
function resMenu(slot) {
  const g = G(), T = g.turn, P = PL(ME());
  if (!(T && T.p === ME() && T.stage === 'act' && T.prelude && !g.decision)) return toast('Resources are spent in your prelude, before your first action.');
  const have = slot === 'vault' ? P.vault : P.res[slot];
  const loyal = { s01: 'alloy', s07: 'fuel', s15: 'arms', s19: 'psi', s21: 'artifact' };
  const asTypes = [have, ...Object.entries(loyal).filter(([c, r]) => P.cards.includes(c) && r !== have).map(([, r]) => r)];
  const opts = [];
  for (const as of asTypes) {
    const label = as === have ? RESOURCE_NAMES[as] : `${RESOURCE_NAMES[have]} as ${RESOURCE_NAMES[as]}`;
    const src = as === have ? { res: slot } : { res: slot, as };
    if (as === 'arms') opts.push([JSON.stringify({ arm: src }), `${label}: let your card battle`]);
    const acts = as === 'alloy' ? ['build', 'repair'] : as === 'fuel' ? ['move'] : as === 'artifact' ? ['secure'] : as === 'psi' ? SUITS[g.leadSuit ?? T.suit].actions : [];
    for (const a of acts) opts.push([JSON.stringify({ a, src }), `${label}: ${ACT[a]}`]);
  }
  chooseList(`Spend ${RESOURCE_NAMES[have]}`, opts, (v) => {
    const o = JSON.parse(v);
    if (o.arm) return send({ type: 'arm', src: o.arm });
    startAction(o.a, null, o.src);
  });
}

// Prelude abilities on Syndicate cards and Legacies.
function startCardUse(c) {
  const g = G(), P = PL(ME());
  const use = (extra = {}) => { send({ type: 'use', card: c, ...extra }); ui.flow = null; renderTable(); };
  const rivals = g.players.map((_, q) => q).filter((q) => q !== ME());
  const pickSys = (hint, filter, go) => { ui.flow = { title: (COUNCIL[c] ?? LEGACY[c]).name, hint, pick: 'system', targets: () => systemsWhere(filter), onSystem: go }; renderTable(); };
  switch (c) {
    case 's02': case 's09': case 's08': case 's16': case 's23': case 'x19': case 'x21': case 'x23': return use();
    case 's03': case 's06': { const r = c === 's03' ? 'alloy' : 'fuel'; const who = rivals.filter((q) => PL(q).res.includes(r)); if (!who.length) return toast(`No rival holds ${RESOURCE_NAMES[r]}.`); return chooseList(`Steal ${RESOURCE_NAMES[r]} from`, who.map((q) => [q, nameOf(q)]), (q) => use({ from: +q })); }
    case 's04': case 's05': case 's10': case 's11': {
      const suit = COUNCIL[c].unionSuit, R = g.round;
      const cards = [R?.lead?.card, ...(R?.plays ?? []).filter((x) => x.card && x.mode !== 'copy').map((x) => x.card)].filter((x) => x && cardSuit(x) === suit);
      if (!cards.length) return toast(`No face-up ${SUITS[suit].name} card has been played this round.`);
      return chooseList('Tuck beside which card?', cards.map((x) => [x, `${SUITS[suit].name} ${cardNum(x)}`]), (target) => use({ target }));
    }
    case 's12': case 's13': case 's14': case 's15': return pickSys('Click a system you control for 3 ships.', (s) => controls(s), (s) => use({ sys: s }));
    case 's17': {
      const picked = [];
      ui.flow = { title: 'Far-Listeners', hint: 'Pick hand cards to trade away (optional).', controls: () => myHand().map((x) => `<button class="btn sm ${picked.includes(x) ? 'on' : ''}" data-do="flow:${x}">${SUITS[cardSuit(x)].name} ${cardNum(x)}</button>`).join(''), on: (x) => { const i = picked.indexOf(x); if (i >= 0) picked.splice(i, 1); else picked.push(x); renderDock(); }, confirm: () => use({ cards: picked }), confirmLabel: 'Discard and draw' };
      return renderTable();
    }
    case 's20': {
      const opts = [];
      for (const q of rivals) { for (const r of new Set(PL(q).res.filter(Boolean))) opts.push([JSON.stringify({ from: q, res: r }), `${nameOf(q)}'s ${RESOURCE_NAMES[r]}`]); for (const x of PL(q).cards) opts.push([JSON.stringify({ from: q, take: x }), `${nameOf(q)}'s ${COUNCIL[x].name}`]); }
      if (!opts.length) return toast('Nothing to steal.');
      return chooseList('Steal what?', opts, (v) => use(JSON.parse(v)));
    }
    case 's24': { const opts = P.res.map((r, i) => r && [i, `Trade your ${RESOURCE_NAMES[r]}`]).filter(Boolean); return chooseList('Trade in which resource for an Artifact?', opts, (i) => use({ slot: +i })); }
    case 'x24': { if (!P.trophies.length) return toast('You have no trophies.'); return chooseList('Return a trophy to send an envoy to', g.council.map((s, i) => [i, COUNCIL[s.card].name]), (i) => use({ slot: +i })); }
    case 'x25': {
      const opts = [['clear', 'Discard this to clear Arms Infamy']];
      for (const [o, k] of Object.entries(P.captives)) if (k > 0) g.council.forEach((s, i) => opts.push([JSON.stringify({ release: +o, slot: i }), `Release ${nameOf(+o)}'s envoy to secure ${COUNCIL[s.card].name}`]));
      return chooseList("Despot's Pride", opts, (v) => (v === 'clear' ? use() : use(JSON.parse(v))));
    }
    case 'x27': return chooseList('Declare which ambition?', Object.keys(AMBITIONS).filter((a) => !g.markers.some((m) => m.at === a)).map((a) => [a, ambName(a)]), (ambition) => use({ ambition }));
    case 'x28': {
      const opts = [['clear', 'Discard this to clear Alloy and Fuel Infamy']];
      P.res.forEach((r, i) => { if (r === 'alloy' || r === 'fuel') for (const t of RESOURCES) opts.push([JSON.stringify({ slot: i, res: t }), `Swap ${RESOURCE_NAMES[r]} (slot ${i + 1}) for ${RESOURCE_NAMES[t]}`]); });
      return chooseList("Magnate's Bargain", opts, (v) => (v === 'clear' ? use({ clear: true }) : use(JSON.parse(v))));
    }
  }
  toast('That card has no prelude ability.');
}

function clickSystem(sys) {
  const f = ui.flow;
  if (f?.pick === 'system') {
    const t = f.targets?.();
    if (t && !t.includes(sys)) { toast(`${sysName(sys)} isn't a valid choice.`); return; }
    return f.onSystem(sys);
  }
  const d = G()?.decision;
  if (d?.p === ME() && decisionPick[d.kind]) decisionPick[d.kind](sys);
}
function highlightTargets() {
  if (!board) return;
  const f = ui.flow, d = G().decision;
  if (f?.pick === 'system') return board.highlight(f.targets?.() ?? [], f.from !== null && f.from !== undefined && f.title === 'Move' ? 'gold' : 'gold');
  if (d?.p === ME() && d.kind === 'rescue') return board.highlight(Object.keys(G().map).filter((k) => G().map[k].kind === 'gate'));
  if (d?.p === ME() && d.kind === 'rising-tide') return board.highlight([]);
  board.highlight([]);
}
const decisionPick = { rescue: (sys) => { if (G().map[sys].kind === 'gate') send({ type: 'choose', sys }); } };

/* ---------- decisions ---------- */
function renderDecision() {
  const g = G(), d = g.decision, box = $('#decision');
  if (box.onclick && !d) return; // a local chooser is open
  if (g.phase === 'draft' && g.draft) return renderDraft(box);
  if (!d || d.p !== ME()) { if (!box.onclick) box.hidden = true; return; }
  box.onclick = null;
  const P = PL(ME()), choose = (a) => send({ type: 'choose', ...a });
  const B = (label, a, cls = '') => `<button class="btn ${cls}" data-choose='${esc(JSON.stringify(a))}'>${label}</button>`;
  let h = '';
  switch (d.kind) {
    case 'overflow': {
      ui.keep ??= d.pool.slice(0, d.open);
      h = `<h4>Too many resources</h4><p>You can hold ${d.open}. Click resources to choose which to keep.</p><div class="row">${d.pool.map((r, i) => `<button class="btn sm ${ui.keepIdx?.includes(i) ?? i < d.open ? 'on' : ''}" data-keep="${i}">${resChip(r)} ${RESOURCE_NAMES[r]}</button>`).join('')}</div><div class="row"><button class="btn gold" data-keepok>Keep selected</button></div>`;
      break;
    }
    case 'mulligan': h = `<h4>Your opening hand</h4><p>As the second player you may discard all six cards and draw six new ones once.</p><div class="row">${B('Keep this hand', { redraw: false }, 'gold')}${B('Redraw', { redraw: true })}</div>`; break;
    case 'learned': ui.learn ??= []; h = `<h4>Well Read: keep 2 Legacies</h4><div class="draft"><div class="opts">${d.offer.map((x) => `<div class="lcard leg ${ui.learn.includes(x) ? 'sel' : ''}" data-learn="${x}" style="${ui.learn.includes(x) ? 'outline:2px solid var(--gold)' : ''}"><span class="k">Legacy</span><b>${esc(LEGACY[x].name)}</b><p>${esc(LEGACY[x].text)}</p></div>`).join('')}</div></div><div class="row"><button class="btn gold" data-learnok ${ui.learn.length === 2 ? '' : 'disabled'}>Keep these two</button></div>`; break;
    case 'generous': h = `<h4>Openhanded</h4><p>Give a Syndicate card to ${esc(nameOf(d.to))}, the rival with the least renown.</p><div class="row">${P.cards.filter((c) => COUNCIL[c].kind === 'syndicate').map((c) => B(esc(COUNCIL[c].name), { card: c })).join('')}</div>`; break;
    case 'gain-any': h = `<h4>Gain a resource</h4><div class="row">${RESOURCES.map((r) => B(`${resChip(r)} ${RESOURCE_NAMES[r]}`, { res: r })).join('')}</div>`; break;
    case 'bold': ui.bold ??= []; h = `<h4>Rousing: send an envoy to any Council cards</h4><div class="row">${g.council.map((s, i) => `<button class="btn sm ${ui.bold.includes(i) ? 'on' : ''}" data-bold="${i}">${esc(COUNCIL[s.card].name)}</button>`).join('')}</div><div class="row"><button class="btn gold" data-boldok>Send</button></div>`; break;
    case 'far-listen':
      if (d.target === undefined) h = `<h4>Far-Listeners</h4><p>Look at a rival's hand?</p><div class="row">${g.players.map((_, q) => q).filter((q) => q !== ME()).map((q) => B(esc(nameOf(q)), { target: q })).join('')}${B('Skip', { target: null })}</div>`;
      else { ui.swap ??= {}; h = `<h4>${esc(nameOf(d.target))}'s hand</h4><p>Pick one of theirs and one of yours to swap, or skip.</p><div class="row">${d.theirHand.map((c) => `<button class="btn sm ${ui.swap.take === c ? 'on' : ''}" data-take="${c}">${SUITS[cardSuit(c)].name} ${cardNum(c)}</button>`).join('')}</div><div class="row">${myHand().map((c) => `<button class="btn sm ${ui.swap.give === c ? 'on' : ''}" data-give="${c}">Give ${SUITS[cardSuit(c)].name} ${cardNum(c)}</button>`).join('')}</div><div class="row"><button class="btn gold" data-swapok ${ui.swap.take && ui.swap.give ? '' : 'disabled'}>Swap</button>${B('No swap', { target: d.target })}</div>`; }
      break;
    case 'rescue': h = `<h4>Return to the map</h4><p>You have no ships or starports left. Click a gate on the map to place 3 fresh ships.</p>`; break;
    case 'ransack': h = `<h4>Plunder the Council</h4><p>You destroyed a city of ${esc(nameOf(d.victim))}. Take one Council card with their envoys; every rival envoy on it becomes your trophy.</p><div class="row">${g.council.map((s, i) => ((s.envoys[d.victim] ?? 0) > 0 ? B(esc(COUNCIL[s.card].name), { slot: i }) : '')).join('')}</div>`; break;
    case 'cherished': h = `<h4>Cherished</h4><p>The attacker took trophies. Send an envoy to the Council?</p><div class="row">${g.council.map((s, i) => B(esc(COUNCIL[s.card].name), { slot: i })).join('')}${B('No', { slot: null })}</div>`; break;
    case 'b-sensors': h = `<h4>Foresight Grid</h4><p>Pull fresh ships from adjacent systems into the battle?</p><div class="row">${B('No', { moves: [] })}${g.map[g.battle.sys].adj.filter((x) => freshIn(x) > 0).map((x) => B(`All ${freshIn(x)} from ${sysName(x)}`, { moves: [{ from: x, n: freshIn(x) }] })).join('')}</div>`; break;
    case 'b-dice': {
      const L = d.limits; ui.dice ??= { assault: 0, skirmish: Math.min(6, L.total), raid: 0 };
      const D = ui.dice, tot = D.assault + D.skirmish + D.raid;
      const st = (k, max) => `<span class="step"><i class="dico" style="background:${k === 'skirmish' ? '#e9dfc8' : k === 'assault' ? '#a8262b' : '#2b2b31'}"></i>${k}<button data-dice="${k}:-" ${D[k] <= 0 ? 'disabled' : ''}>−</button><b>${D[k]}</b><button data-dice="${k}:+" ${D[k] >= max || tot >= L.total ? 'disabled' : ''}>+</button></span>`;
      h = `<h4>Roll for battle at ${sysName(g.battle.sys)}</h4><p>Up to ${L.total} dice (one per attacking ship, plus bonuses), at most 6 of a kind.${L.raid ? '' : ' No raid dice here.'}${L.wary ? ' Cautious: no more assault than skirmish.' : ''} Skirmish: steady hits. Assault: more hits, but they can hit you and draw intercepts. Raid: keys to steal and building hits.</p><div class="row">${st('skirmish', 6)}${st('assault', 6)}${L.raid ? st('raid', Math.min(6, L.raid)) : ''}</div><div class="row"><button class="btn gold" data-diceok ${tot ? '' : 'disabled'}>Roll ${tot}</button></div>`;
      break;
    }
    case 'b-reroll': {
      ui.rr ??= [];
      const b = d.budget;
      h = `<h4>Reroll?</h4><p>${b.any ? 'Seer\'s Insight: reroll any dice once.' : [b.skirmish && `${b.skirmish} skirmish`, b.assault && `${b.assault} assault`, b.raid && `${b.raid} raid`].filter(Boolean).join(', ') + ' dice may be rerolled.'}</p><div class="row">${g.battle.rolls.map((r, i) => `<button class="btn sm ${ui.rr.includes(i) ? 'on' : ''}" data-rr="${i}">${dieLabel(r)}</button>`).join('')}</div><div class="row"><button class="btn gold" data-rrok>${ui.rr.length ? 'Reroll ' + ui.rr.length : 'Keep the roll'}</button></div>`;
      break;
    }
    case 'b-assign': {
      ui.assign ??= { own: 'spread', enemy: 'focus', building: 'city' };
      const A = ui.assign, f = g.battle.faces;
      const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-assign="${k}:${v}" class="${A[k] === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
      h = `<h4>Resolve the roll</h4><p>${f.hit} hit${f.hit === 1 ? '' : 's'}, ${f.bhit} building hit${f.bhit === 1 ? '' : 's'}, ${f.key} key${f.key === 1 ? '' : 's'}, ${f.self} self-hit${f.self === 1 ? '' : 's'}${f.intercept ? ', and an intercept: each fresh defender hits you once' : ''}.</p>
        <div class="row"><span class="lbl">Your ships</span>${seg('own', [['spread', 'Damage first'], ['focus', 'Lose ships first']])}</div>
        <div class="row"><span class="lbl">Their ships</span>${seg('enemy', [['focus', 'Destroy first'], ['spread', 'Damage first']])}</div>
        <div class="row"><span class="lbl">Buildings</span>${seg('building', [['city', 'Cities first'], ['starport', 'Starports first']])}</div>
        <div class="row"><button class="btn gold" data-assignok>Resolve</button></div>`;
      break;
    }
    case 'b-raid': h = `<h4>Raid: ${g.battle.keys} key${g.battle.keys === 1 ? '' : 's'} left</h4><div class="row">${d.options.map((o) => B(`${o.card ? esc(COUNCIL[o.card].name) : RESOURCE_NAMES[o.what]} (${o.cost} keys)`, { take: o.card ? { card: o.card } : { res: o.res } })).join('')}${B('Stop raiding', { take: null })}</div>`; break;
    case 'rising-tide': h = `<h4>Rising Tide</h4><p>Place a ship in each system of one sector.</p><div class="row">${[...new Set(Object.values(g.map).map((m) => m.sector))].map((s) => B(`Sector ${ROMAN[s - 1]}`, { sector: s })).join('')}</div>`; break;
    case 'crowds-will': h = `<h4>Crowd's Will</h4><p>Declare any ambition?</p><div class="row">${Object.keys(AMBITIONS).map((a) => B(ambName(a), { ambition: a })).join('')}${B('No', { ambition: null })}</div>`; break;
    case 'infamy-spreads': h = `<h4>Infamy Spreads</h4><p>Name a resource: every player, you included, takes Infamy for it.</p><div class="row">${RESOURCES.map((r) => B(RESOURCE_NAMES[r], { res: r })).join('')}${B('Skip', { res: null })}</div>`; break;
    case 'freedom-anthem': {
      const list = Object.entries(g.board).flatMap(([s, b]) => b.buildings.filter((x) => x.kind === 'city' && (x.p === ME() || b.control === ME())).map((x) => ({ s, x })));
      h = `<h4>Freedom Anthem</h4><p>Send a city you control home. If you do, you may seize the initiative.</p><div class="row">${list.map(({ s, x }) => B(`${nameOf(x.p)}'s city at ${sysName(s)} and seize`, { building: x.id, seize: true }) + B(`Just send it home`, { building: x.id, seize: false })).join('')}${B('Skip', { building: null })}</div>`;
      break;
    }
    case 'feud': h = `<h4>Syndicate Feud</h4><p>Steal a Syndicate card from a rival?</p><div class="row">${g.players.flatMap((Q, q) => (q === ME() ? [] : Q.cards.map((c) => B(`${esc(nameOf(q))}'s ${esc(COUNCIL[c].name)}`, { from: q, take: c })))).join('')}${B('Skip', { take: null })}</div>`; break;
    default: h = `<h4>${esc(d.kind)}</h4><div class="row">${B('Continue', {})}</div>`;
  }
  box.hidden = false; box.innerHTML = h;
}
const dieLabel = (r) => `${r.type[0].toUpperCase()}: ${(window.__dice?.[r.type]?.[r.face] ?? []).join('+') || 'blank'}`;
import('./data.js').then((m) => { window.__dice = m.DICE; });
$('#decision').addEventListener('click', (e) => {
  if ($('#decision').onclick) return;
  const g = G(), d = g?.decision;
  const t = e.target.closest('button,[data-learn]'); if (!t) return;
  const ds = t.dataset;
  if (ds.pickDraft) return send({ type: 'pick', card: ds.pickDraft });
  if (ds.choose) { const a = JSON.parse(ds.choose); resetDecisionUI(); return send({ type: 'choose', ...a }); }
  if (!d) return;
  if (ds.keep !== undefined) { const i = +ds.keep; ui.keepIdx ??= d.pool.map((_, k) => k).slice(0, d.open); const k = ui.keepIdx.indexOf(i); if (k >= 0) ui.keepIdx.splice(k, 1); else if (ui.keepIdx.length < d.open) ui.keepIdx.push(i); return renderDecision(); }
  if ('keepok' in ds) { const idx = ui.keepIdx ?? d.pool.map((_, k) => k).slice(0, d.open); const keep = idx.sort((a, b) => a - b).map((i) => d.pool[i]); resetDecisionUI(); return send({ type: 'choose', keep }); }
  if (ds.learn) { const i = ui.learn.indexOf(ds.learn); if (i >= 0) ui.learn.splice(i, 1); else if (ui.learn.length < 2) ui.learn.push(ds.learn); return renderDecision(); }
  if ('learnok' in ds) { const keep = ui.learn; resetDecisionUI(); return send({ type: 'choose', keep }); }
  if (ds.bold !== undefined) { const i = +ds.bold, k = ui.bold.indexOf(i); if (k >= 0) ui.bold.splice(k, 1); else ui.bold.push(i); return renderDecision(); }
  if ('boldok' in ds) { const slots = ui.bold; resetDecisionUI(); return send({ type: 'choose', slots }); }
  if (ds.take) { ui.swap.take = ds.take; return renderDecision(); }
  if (ds.give) { ui.swap.give = ds.give; return renderDecision(); }
  if ('swapok' in ds) { const a = { target: d.target, ...ui.swap }; resetDecisionUI(); return send({ type: 'choose', ...a }); }
  if (ds.dice) { const [k, dir] = ds.dice.split(':'); ui.dice[k] += dir === '+' ? 1 : -1; return renderDecision(); }
  if ('diceok' in ds) { const a = ui.dice; resetDecisionUI(); return send({ type: 'choose', ...a }); }
  if (ds.rr !== undefined) { const i = +ds.rr, k = ui.rr.indexOf(i); if (k >= 0) ui.rr.splice(k, 1); else ui.rr.push(i); return renderDecision(); }
  if ('rrok' in ds) { const dice = ui.rr; resetDecisionUI(); return send({ type: 'choose', dice }); }
  if (ds.assign) { const [k, v] = ds.assign.split(':'); ui.assign[k] = v; return renderDecision(); }
  if ('assignok' in ds) { const a = ui.assign; resetDecisionUI(); return send({ type: 'choose', ...a }); }
});
function resetDecisionUI() { for (const k of ['keep', 'keepIdx', 'learn', 'bold', 'swap', 'dice', 'rr', 'assign']) delete ui[k]; }

function renderDraft(box) {
  const g = G(), D = g.draft, me = ME(), P = PL(me) ?? {};
  const mine = D.picker === me;
  const needLeader = !P.leader && D.leaders.length, needLegacy = !(P.legacies?.length) && D.legacies.length;
  const L = (id) => { const l = LEADER[id]; return `<div class="lcard ${mine && needLeader ? '' : 'off'}" ${mine && needLeader ? `data-pick-draft="${id}"` : ''}><span class="k">Leader · starts ${l.res.map((r) => RESOURCE_NAMES[r]).join(' + ')}</span><b>${esc(l.name)}</b>${l.abilities.map((a) => `<p><b style="display:inline;font-size:11px">${esc(a.name)}.</b> ${esc(a.text)}</p>`).join('')}</div>`; };
  const X = (id) => `<div class="lcard leg ${mine && needLegacy ? '' : 'off'}" ${mine && needLegacy ? `data-pick-draft="${id}"` : ''}><span class="k">Legacy</span><b>${esc(LEGACY[id].name)}</b><p>${esc(LEGACY[id].text)}</p></div>`;
  box.hidden = false;
  box.innerHTML = `<div class="draft"><h4>${mine ? 'Your pick' : esc(nameOf(D.picker)) + ' is picking'}</h4><p>In reverse turn order, each power takes one card at a time until everyone has ${[g.players[0].leader !== undefined && D.leaders.length || g.players.some((x) => x.leader) ? 'a Leader' : '', D.legacies.length || g.players.some((x) => x.legacies.length) ? 'a Legacy' : ''].filter(Boolean).join(' and ')}.</p>${D.leaders.length ? `<div class="opts">${D.leaders.map(L).join('')}</div>` : ''}${D.legacies.length ? `<div class="opts">${D.legacies.map(X).join('')}</div>` : ''}</div>`;
}
document.addEventListener('click', (e) => { const p = e.target.closest('[data-pick-draft]'); if (p) send({ type: 'pick', card: p.dataset.pickDraft }); });

/* ---------- battle banner and scoring ---------- */
function renderBattle() {
  const g = G(), el = $('#battle'), B = g.battle;
  if (!B) { el.classList.remove('open'); return; }
  el.classList.add('open');
  el.innerHTML = `<h3>Battle at ${sysName(B.sys)} <small>${esc(nameOf(B.att))} attacks ${esc(nameOf(B.def))}</small></h3>${B.rolls ? `<div class="dicerow">${B.rolls.map((r) => `<div class="die ${r.type} in"><div class="fs">${(window.__dice?.[r.type]?.[r.face] ?? []).map((f) => svg(f)).join('')}</div></div>`).join('')}</div>` : '<p class="hint">Choosing dice…</p>'}${B.keys ? `<div class="bres"><span class="in good">${B.keys} keys to raid</span></div>` : ''}`;
}
function renderScore() {
  const g = G(), el = $('#score');
  if (g.phase === 'over') {
    const order = g.players.map((P, p) => ({ p, r: P.renown })).sort((a, b) => b.r - a.r);
    el.classList.add('open');
    el.innerHTML = `<h2>Game over</h2><div class="winner">${esc(nameOf(g.result.winner))} wins</div>${order.map((o, i) => `<div class="srow in"><b>${i + 1}</b><div class="w"><span style="--pc:${colorOf(o.p)}"><i></i>${esc(nameOf(o.p))}</span></div><span class="plus">${o.r}</span></div>`).join('')}${S.you === S.host ? '<div class="row" style="margin-top:10px"><button class="btn gold" data-do="rematch" id="rematchBtn">Back to lobby</button></div>' : ''}`;
    return;
  }
  const last = g.scores.at(-1);
  if (last && g.scores.length > ui.scoreSeen && prev?.game && prev.game.scores.length < g.scores.length) {
    ui.scoreSeen = g.scores.length; sfx('score');
    el.classList.add('open');
    el.innerHTML = `<h2>Chapter ${last.chapter} scored</h2>${last.lines.length ? last.lines.map((l) => `<div class="srow in"><div class="w"><span>${esc(l)}</span></div></div>`).join('') : '<p class="hint">Nobody gained renown.</p>'}<div class="row" style="margin-top:10px"><button class="btn" id="scoreClose">Continue</button></div>`;
    clearTimeout(renderScore.t); renderScore.t = setTimeout(() => el.classList.remove('open'), 9000);
  }
  if (!last) ui.scoreSeen = 0;
}
$('#score').addEventListener('click', (e) => { if (e.target.id === 'scoreClose') $('#score').classList.remove('open'); if (e.target.id === 'rematchBtn') send({ type: 'rematch' }); });

/* ---------- hovers ---------- */
function hoverSystem(sys, e) {
  const tip = $('#tip'), g = G();
  if (!sys || !g?.map[sys]) { tip.style.opacity = 0; return; }
  const m = g.map[sys], b = g.board[sys];
  const rows = Object.entries(b.ships).map(([p, [f, d]]) => `<div class="r" style="--pc:${colorOf(+p)}"><i></i>${esc(nameOf(+p))}: ${plural(f, 'fresh ship')}${d ? `, ${d} damaged` : ''}</div>`).join('') + b.buildings.map((x) => `<div class="r" style="--pc:${colorOf(x.p)}"><i></i>${esc(nameOf(x.p))}'s ${x.kind}${x.fresh ? '' : ' (damaged)'}</div>`).join('');
  tip.innerHTML = `<b>${sysName(sys)}</b> · ${m.kind === 'gate' ? 'Gate' : `${RESOURCE_NAMES[m.type]} planet${m.reshaped ? ' (reshaped)' : ''} · ${plural(m.slots, 'slot')}`}${rows || '<div class="r" style="color:var(--dim)">Empty</div>'}${b.control !== null ? `<div class="r" style="--pc:${colorOf(b.control)};color:var(--muted)"><i></i>Controlled by ${esc(nameOf(b.control))}</div>` : ''}`;
  tip.style.left = Math.min(e.clientX + 16, innerWidth - 240) + 'px'; tip.style.top = e.clientY + 14 + 'px'; tip.style.opacity = 1;
}
document.addEventListener('mouseover', (e) => {
  const t = e.target.closest('[data-tip]'), tip = $('#cardtip');
  if (!t) { tip.style.opacity = 0; return; }
  const [kind, id] = t.dataset.tip.split(':');
  let h = '';
  if (kind === 'council') { const c = COUNCIL[id]; h = `<small>${c.kind === 'signal' ? 'Signal' : `Syndicate · ${RESOURCE_NAMES[c.suit]} · raid ${c.raid}`}</small><b>${esc(c.name)}</b>${esc(c.text)}`; }
  if (kind === 'legacy') { const c = LEGACY[id]; h = `<small>Legacy</small><b>${esc(c.name)}</b>${esc(c.text)}`; }
  if (kind === 'leader') { const c = LEADER[id]; h = `<small>Leader</small><b>${esc(c.name)}</b>${c.abilities.map((a) => `<p style="margin:3px 0"><b style="display:inline;font-size:11.5px">${esc(a.name)}.</b> ${esc(a.text)}</p>`).join('')}`; }
  tip.innerHTML = h;
  const r = t.getBoundingClientRect();
  tip.style.left = Math.min(r.left, innerWidth - 300) + 'px'; tip.style.top = Math.min(r.bottom + 6, innerHeight - 160) + 'px'; tip.style.opacity = h ? 1 : 0;
});
$('#drawers').addEventListener('click', (e) => { const b = e.target.closest('[data-drawer]'); if (!b) return; ui.drawer = ui.drawer === b.dataset.drawer ? null : b.dataset.drawer; $('#table').dataset.drawer = ui.drawer ?? ''; });

/* ---------- boot ---------- */
(async function boot() {
  const token = room ? store.get(KEY.seat(room)) : null;
  if (room && token) {
    try { enter(await post(`/api/${room}/resume`, { token })); return; } catch { store.del(KEY.seat(room)); }
  }
  renderHome();
})();

// Hook for automated play-tests.
window.__vw = { get S() { return S; }, ui, clickSystem };
