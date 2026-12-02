// Sandcastle Open table client. S is the server's latest frame; G is its game view.
// One 3D beach shows the match you are watching; the beach tabs switch between every live match.
import { BEACH } from './mechanics-beach.js';
import { BASE } from './mechanics-base.js';
import { STARTERS, ROBOT } from './mechanics-extra.js';
import { TRAINERS } from './mechanics-trainers.js';
import { SETS, SET_GROUPS, cardName, cardArt, cardText, trainerName, trainerArt, trainerText, TRAINER_COLOR } from './theme.js';
import { critter } from './art.js';

const $ = (q) => document.querySelector(q);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, w, p = w + 's') => `${n} ${n === 1 ? w : p}`;
const store = { get: (k, d = null) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };

// ---------- cards ----------
const DEFS = {};
for (const [id, set, lvl, pow, copies, fx] of [...BEACH, ...BASE, ...STARTERS, ...ROBOT]) DEFS[id] = { id, set, lvl, pow, copies, fx: fx || null };
const INFO = new Map(), SVG = new Map();
function info(id) {
  if (!INFO.has(id)) {
    const d = DEFS[id] || { id, set: 'S', lvl: 'S', pow: 0 }, [setName, color] = SETS[d.set] || ['?', '#999'];
    INFO.set(id, { id, name: cardName(id), color, setName, set: d.set === 'R' ? 0 : d.set, rainbow: d.set === 'R', pow: d.pow, lvl: d.lvl, ...cardArt(id), text: cardText(d) });
  }
  return INFO.get(id);
}
const svg = (id) => { if (!SVG.has(id)) SVG.set(id, critter(info(id))); return SVG.get(id); };
const UID = new Map(); // instance id -> card id, learned from every view
const learn = (c) => { if (c && c.u != null) UID.set(c.u, c.id); return c; };
const cardOf = (u) => ({ u, id: UID.get(u) });
const nameOfU = (u) => (UID.has(u) ? cardName(UID.get(u)) : 'a card');

function mini(c, o = {}) {
  const I = info(c.id), tag = o.act ? 'button' : 'span';
  const boost = c.p != null && c.p !== I.pow ? `<i class="boost">${c.p > I.pow ? '+' : ''}${c.p - I.pow}</i>` : '';
  return `<${tag} class="mc${I.rainbow ? ' rainbow' : ''}${o.lg ? ' lg' : ''}${o.sel ? ' sel' : ''}${o.dim ? ' dim' : ''}" style="--c:${I.color}" data-id="${c.id}"${c.u != null ? ` data-u="${c.u}"` : ''}${o.act ? ` data-act="${o.act}" type="button"` : ''}${o.disabled ? ' disabled' : ''} aria-label="${esc(I.name)}, power ${I.pow}${o.sel ? ', selected' : ''}"><b class="pw">${I.pow}</b><span class="in">${svg(c.id)}<span class="nm">${esc(I.name)}</span></span>${boost}${o.ord ? `<i class="ord">${o.ord}</i>` : ''}</${tag}>`;
}
function bigCard(id) {
  const I = info(id), t = I.text;
  const lvl = ['A', 'B', 'C'].includes(I.lvl) ? ` · Level ${I.lvl}` : I.lvl === 'R' ? ' · Robot' : '';
  return `<div class="bigcard${I.rainbow ? ' rainbow' : ''}" style="--c:${I.color}"><div class="in"><div class="hd"><span class="pw">${I.pow}</span><div><div class="nm">${esc(I.name)}</div><div class="st">${esc(I.setName)}${lvl}</div></div></div><div class="art">${svg(id)}</div>${t ? `${t.when ? `<div class="when">${esc(t.when)}</div>` : ''}<div class="tx">${esc(t.text)}</div>` : '<div class="tx muted">No effect. Just raw power.</div>'}</div></div>`;
}

// ---------- trainers ----------
const TRAINER = Object.fromEntries(TRAINERS.map((t) => [t.id, t]));
const TRSVG = new Map();
const trainerSvg = (id) => { if (!TRSVG.has(id)) TRSVG.set(id, critter({ name: trainerName(id), color: TRAINER_COLOR, ...trainerArt(id) })); return TRSVG.get(id); };
function trainerCard(id) {
  const t = TRAINER[id], tx = trainerText(t);
  return `<div class="bigcard trainer" style="--c:${TRAINER_COLOR}"><div class="in"><div class="hd"><span class="pw">T</span><div><div class="nm">${esc(trainerName(id))}</div><div class="st">Trainer</div></div></div><div class="art">${trainerSvg(id)}</div>${tx.always.map((l) => `<div class="tx">${esc(l)}</div>`).join('')}${tx.flip ? `<div class="when">Flip, once per match, during your attack</div><div class="tx">${esc(tx.flip)}</div>` : ''}</div></div>`;
}
// A player's trainer as a small tag. Hover or tap it to read the card.
function trainerChip(pi) {
  const t = G.players[pi]?.trainer; if (!t) return '';
  const flips = !!TRAINER[t.id].flip;
  return `<span class="trchip${t.used ? ' used' : ''}" data-id="tr:${t.id}">${esc(trainerName(t.id))}${flips ? `<i>${t.used ? 'flipped' : 'flip ready'}</i>` : ''}</span>`;
}

const peekRow = (pw, name, tag, text) => `<div class="sprow"><b class="pw">${pw}</b><span class="nm">${esc(name)}</span><span class="lv">${esc(tag)}</span><p>${esc(text)}</p></div>`;
function setPeek(k) {
  const rows = Object.values(DEFS).filter((d) => d.set === k).map((d) => {
    const I = info(d.id), t = I.text;
    return peekRow(d.pow, I.name, `${d.lvl} x${d.copies}`, t ? `${t.when ? t.when + ': ' : ''}${t.text}` : 'No ability.');
  });
  return `<div class="setpeek"><h4>${esc(SETS[k][0])}</h4>${rows.join('')}</div>`;
}
function trainersPeek() {
  const rows = TRAINERS.map((t) => { const x = trainerText(t); return peekRow('T', trainerName(t.id), t.flip ? 'flip' : 'always', [...x.always, x.flip && `Flip: ${x.flip}`].filter(Boolean).join(' ')); });
  return `<div class="setpeek wide"><h4>Trainers Expansion</h4>${rows.join('')}</div>`;
}
// ---------- hover / tap peek ----------
const peek = $('#peek');
let peekT = 0;
function showPeek(id, x, y) {
  clearTimeout(peekT);
  if (!id) { peek.hidden = true; return; }
  peek.innerHTML = id.startsWith('tr:') ? trainerCard(id.slice(3)) : id.startsWith('set:') ? setPeek(id.slice(4)) : id === 'trainers' ? trainersPeek() : bigCard(id); peek.hidden = false;
  const w = peek.offsetWidth || 230, h = peek.offsetHeight || 330;
  const left = x + 18 + w > innerWidth ? Math.max(8, x - w - 18) : x + 18;
  peek.style.left = left + 'px'; peek.style.top = Math.max(8, Math.min(innerHeight - h - 8, y - h / 2)) + 'px';
}
document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('[data-id]'); if (el) { const r = el.getBoundingClientRect(); showPeek(el.dataset.id, r.right, r.top + r.height / 2); } });
document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse' && e.target.closest('[data-id]') && !e.relatedTarget?.closest?.('[data-id]')) showPeek(null); });
document.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse') return;
  const el = e.target.closest('[data-id]');
  if (!el) return showPeek(null);
  const r = el.getBoundingClientRect(); showPeek(el.dataset.id, r.right, r.top + r.height / 2);
  peekT = setTimeout(() => showPeek(null), 2600);
});

// ---------- connection ----------
let S = null, G = null, ws = null, seat = null, retry = 0, retryT = 0;
const params = new URLSearchParams(location.search);
let room = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const seatKey = (c) => 'sco-seat-' + c;
async function post(path, body) { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'Something went wrong.'); return j; }
function enter(j) { seat = j; room = j.code; store.set(seatKey(j.code), j.token); history.replaceState(null, '', '/?room=' + j.code); connect(); }
function connect() {
  clearTimeout(retryT); if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.type === 'state') onState(m.state);
    else if (m.type === 'error') toast(esc(m.message));
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return modal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn" data-act="retake">Play here</button></div>`);
    if (e.code === 4002) { store.del(seatKey(room)); return modal(`<h2>Removed</h2><p>The host removed you from this table.</p><div class="foot"><a class="btn" href="/">Back to the start</a></div>`); }
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (ws?.readyState === 1) ws.send('ping'); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast('Reconnecting…'); };
const play = (a) => send({ type: 'play', ...a });
async function boot() {
  const token = room && store.get(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { store.del(seatKey(room)); } }
  $('#home').hidden = false; $('#nameInput').value = store.get('sco-name', ''); $('#codeInput').value = room; syncSeat();
}
const syncSeat = () => { $('#seatBtn').textContent = $('#codeInput').value.trim() ? 'Join the table' : 'Start a table'; };
$('#codeInput').oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); syncSeat(); };
$('#seatForm').onsubmit = async (e) => {
  e.preventDefault(); const name = $('#nameInput').value.trim(), code = $('#codeInput').value.trim();
  store.set('sco-name', name);
  try { enter(await post(code ? `/api/${code}/join` : '/api/create', { name })); } catch (err) { $('#homeErr').textContent = err.message; }
};

// ---------- sound ----------
let actx = null, soundOn = store.get('sco-sound') !== 'off';
function tone(f, at = 0, dur = 0.18, type = 'triangle', g = 0.06) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {} }
const sfx = {
  reveal: () => { tone(660, 0, 0.08); tone(880, 0.05, 0.1); },
  flag: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.2)),
  bench: () => tone(220, 0, 0.2, 'sine', 0.08),
  turn: () => { tone(587, 0, 0.15); tone(880, 0.1, 0.25); },
  nudge: () => [0, 0.2].forEach((a) => tone(1046, a, 0.4, 'sine', 0.08)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, i === 3 ? 0.7 : 0.2)),
};
const syncSound = () => { $('#soundBtn').classList.toggle('off', !soundOn); $('#soundBtn').setAttribute('aria-pressed', String(soundOn)); };
$('#soundBtn').onclick = () => { soundOn = !soundOn; store.set('sco-sound', soundOn ? 'on' : 'off'); syncSound(); };
syncSound();

// ---------- helpers over the view ----------
const colorOf = (pi) => S.players[pi]?.color || '#8d99ae';
const pname = (pi) => (pi === G.me ? 'You' : esc(G.players[pi]?.name ?? '?'));
const mine = (m) => m.sides.some((x) => x.pi === G.me);
const mySide = (m) => m.sides.findIndex((x) => x.pi === G.me);
const beachName = (m) => (m.final ? 'Sunset Final' : `Beach ${m.beach + 1}`);
const fansText = (pi) => { const p = G.players[pi]; return p.total != null ? `${p.total}` : `${p.fans}+?`; };
const planText = (o) => `Level ${o.lv}, keep ${o.n}${o.fans ? `, +${plural(o.fans, 'fan')}` : ''}`;

// ---------- state ----------
let watch = null, watchKey = null, lastEv = new Map(), lastNudge = 0, first = true, overShown = false, sel = [], selKey = '', removeSel = [], autoOn = store.get('sco-auto') === 'on', autoT = 0;
function onState(next) {
  const was = S; S = next; G = S.game;
  $('#home').hidden = true; $('#game').hidden = false;
  if (G) {
    G.deck.forEach(learn); G.dp?.drawn?.forEach(learn); G.dp?.prompt?.from?.forEach(learn);
    for (const m of G.matches) for (const x of m.sides) { x.stack.forEach(learn); x.exhaust.forEach(learn); x.bench.forEach((st) => st.cards.forEach(learn)); x.deckCards?.forEach(learn); }
    for (const m of G.matches) { m.prompt?.us?.forEach(learn); learn(m.prompt?.u); }
  }
  pickWatch();
  sounds(was);
  render();
  const nid = S.nudge?.id ?? 0;
  if (!first && nid !== lastNudge && S.nudge && S.nudge.to === S.players.findIndex((p) => p.id === S.me)) {
    sfx.nudge(); toast(`<b>${esc(S.players[S.nudge.from]?.name)}</b> nudged you. The table is waiting on you!`);
    const g = $('#game'); g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake');
  }
  lastNudge = nid; first = false;
  if (G?.phase === 'over' && !overShown) { overShown = true; if (!was || was.game?.phase !== 'over') { sfx.win(); } setTimeout(() => modal(resultsHTML()), was ? 900 : 0); }
  if (G?.phase !== 'over') overShown = false;
}
function pickWatch() {
  const ms = G?.matches || [];
  if (!ms.length) { watch = null; return; }
  const key = `${G.round}-${G.phase === 'final' ? 'f' : 'm'}`;
  const def = (ms.find((m) => mine(m) && !m.over) || ms.find(mine) || ms.find((m) => !m.over) || ms[0]).id;
  if (watchKey !== key) { watchKey = key; watch = def; return; }
  if (!ms.some((m) => m.id === watch)) watch = def;
}
const watched = () => G?.matches.find((m) => m.id === watch) || null;
function sounds(was) {
  if (!G) return;
  for (const m of G.matches) {
    const seen = lastEv.get(m.id) ?? (first ? Infinity : 0), fresh = m.ev.filter((e) => e.n > seen);
    lastEv.set(m.id, m.ev.at(-1)?.n ?? 0);
    if (m.id !== watch || !fresh.length || first) continue;
    if (fresh.some((e) => e.t === 'flag')) sfx.flag(); else if (fresh.some((e) => e.t === 'reveal')) sfx.reveal();
    if (fresh.some((e) => e.t === 'bench')) sfx.bench();
  }
  const myTurn = (g) => g?.matches?.some((m) => mine(m) && !m.over && (m.prompt ? m.prompt.side === mySide(m) : m.attacker === mySide(m)));
  if (!first && myTurn(G) && !myTurn(was?.game)) sfx.turn();
}

// ---------- render ----------
function render() {
  if (!S) return;
  $('#roomTag').textContent = `Room ${S.code}`;
  const ph = S.phase === 'lobby' ? 'lobby' : G.phase;
  $('#roundTag').textContent = ph === 'lobby' ? 'Lobby' : ph === 'deck' ? `Round ${G.round} of 7 · Deck building` : ph === 'match' ? `Round ${G.round} of 7 · Matches` : ph === 'finalprep' || ph === 'final' ? 'Sunset Final' : 'Tournament over';
  const meIdx = S.players.findIndex((p) => p.id === S.me);
  $('#nudgeBtn').hidden = !(S.waiting || []).some((i) => i !== meIdx);
  $('#lobby').hidden = S.phase !== 'lobby';
  $('#table').hidden = S.phase === 'lobby';
  if (S.phase === 'lobby') return renderLobby();
  renderTable();
}

// ---------- lobby ----------
function renderLobby() {
  const host = S.host === S.me, o = S.opts, n = S.players.length;
  const mode = n === 1 ? 'Solo: you play seven rounds against Robo-Crab.' : n === 2 ? 'Duel: seven rounds head to head. A lead of 11 fans wins at once, and there is no final.' : `Tournament: ${n % 2 ? 'Robo-Crab fills the empty seat, ' : ''}everyone plays a match every round, and the two biggest fan bases meet in the Sunset Final.`;
  const groups = o.base ? [...SET_GROUPS.beach, ...SET_GROUPS.base] : SET_GROUPS.beach;
  const dis = host ? '' : ' disabled';
  $('#lobby').innerHTML = `
  <div class="box">
    <h2>Players <span class="muted">(${n} of 8)</span></h2>
    <ul class="plist">${S.players.map((p) => `<li><i class="dot" style="--c:${p.color}"></i><b style="flex:1">${esc(p.name)}${p.id === S.me ? ' (you)' : ''}</b>${p.id === S.host ? '<span class="tag soft">host</span>' : ''}<i class="on${p.online ? ' yes' : ''}" title="${p.online ? 'online' : 'away'}"></i>${host && p.id !== S.me ? `<button class="btn sm ghost" data-act="kick" data-id2="${p.id}">Remove</button>` : ''}</li>`).join('')}</ul>
    <p class="muted">${mode}</p>
    <h3>Invite friends</h3>
    <div class="row"><code style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(location.origin)}/?room=${S.code}</code><button class="btn sm alt" data-act="copy">Copy link</button></div>
    <div class="row" style="margin-top:14px">${host ? `<button class="btn big" data-act="start"${o.sets.length === 5 ? '' : ' disabled'}>Start the tournament</button>` : '<p class="muted">Waiting for the host to start.</p>'}<button class="btn sm ghost" data-act="leave">Leave table</button></div>
  </div>
  <div class="box">
    <h2>Beach setup</h2>
    ${host ? '' : '<p class="muted">Only the host can change these.</p>'}
    <label class="switch"><input type="checkbox" data-act="base"${o.base ? ' checked' : ''}${dis}> Add the six original base-game sets</label>
    <h3>Basic set</h3>
    <div class="seg"><button data-act="basic" data-id="set:R" data-v="R" aria-pressed="${o.basic === 'R'}"${dis}>Sunburst</button><button data-act="basic" data-id="set:Y" data-v="Y" aria-pressed="${o.basic === 'Y'}"${host && o.base ? '' : ' disabled'}>Boardwalk</button></div>
    <p class="muted" style="font-size:14px">${o.basic === 'R' ? 'Sunburst cards count as every set.' : 'Boardwalk is the base game’s basic set.'}</p>
    <h3>Pick 5 sets <span class="muted">(${o.sets.length} of 5)</span> ${host ? '<button class="btn sm alt" data-act="random">Shuffle</button>' : ''}</h3>
    <div class="setgrid">${groups.map((k) => `<button class="setchip" style="--c:${SETS[k][1]}" data-act="set" data-id="set:${k}" data-v="${k}" aria-pressed="${o.sets.includes(k)}"${dis}><i></i>${esc(SETS[k][0])}${SET_GROUPS.base.includes(k) ? ' <span class="muted" style="font-weight:500;font-size:12px">base</span>' : ''}</button>`).join('')}</div>
    <h3>Expansion</h3>
    <label class="switch" data-id="trainers"><input type="checkbox" data-act="trainers"${o.trainers ? ' checked' : ''}${dis}> Trainers Expansion (16 cards)</label>
    <p class="muted" style="font-size:14px">${o.trainers ? `${n === 1 ? 'You pick one of the 16 trainers in round 1.' : `Everyone is dealt ${n <= 5 ? 3 : 2} trainers in round 1 and keeps one.`} A trainer bends a rule for you all tournament, or has a flip ability you can use once per match.${n % 2 ? ' Robo-Crab gets one more Crab Drone and no trainer.' : ''}` : 'Off. Turn it on to give every player a trainer with a rule of their own.'}</p>
    <h3>Robo-Crab strength</h3>
    <div class="seg">${[1, 2, 3, 4, 5].map((v) => `<button data-act="robot" data-v="${v}" aria-pressed="${o.robotLevel === v}"${dis}>${v}</button>`).join('')}</div>
    <p class="muted" style="font-size:14px">${n % 2 ? 'Robo-Crab plays this time.' : 'Only used when the number of players is odd.'}</p>
  </div>`;
}

// ---------- table ----------
// The 3D beach loads on demand, so the table still works if WebGL or the 3D library is unavailable.
const NOSCENE = { show() {}, clear() {}, anchors: () => [], resize() {} };
let scene = null, lbls = null, sceneLoading = false;
async function ensureScene() {
  if (scene || sceneLoading) return;
  sceneLoading = true;
  try {
    const { createScene } = await import('./scene.js');
    scene = createScene($('#scene'), { info, onHover: (id, x, y) => showPeek(id, x, y) });
  } catch (e) { $('#stage').insertAdjacentHTML('beforeend', `<div class="empty">The 3D beach could not start on this device. The chairs above and below still show every card.</div>`); scene = NOSCENE; return; }
  lbls = [0, 1].map(() => { const g = { main: document.createElement('div'), cool: document.createElement('div'), deck: document.createElement('div') }; g.main.className = 'lbl'; g.cool.className = g.deck.className = 'lbl mini'; Object.values(g).forEach((el) => $('#labels').append(el)); return g; });
  scene.onFrame = () => {
    const a = scene.anchors();
    lbls.forEach((g, i) => {
      const p = a[i];
      for (const [k, el] of [['at', g.main], ['cooler', g.cool], ['deck', g.deck]]) {
        if (!p || el.hidden) continue;
        el.style.left = p[k].x + 'px'; el.style.top = p[k].y + 'px';
      }
    });
  };
  new ResizeObserver(() => scene.resize()).observe($('#stage'));
  renderMatch();
}
function renderTable() {
  const deckish = ['deck', 'finalprep'].includes(G.phase);
  renderBeaches();
  $('#deckphase').hidden = !deckish;
  for (const q of ['#railFar', '#railNear', '#stage']) $(q).hidden = deckish && !G.matches.length;
  if (deckish) renderDeckPhase();
  if (!deckish || G.matches.length) { ensureScene(); renderMatch(); }
  renderDock();
  renderSide();
}
function renderBeaches() {
  const ms = G.matches;
  $('#beaches').hidden = ms.length < 2 && !(ms.length === 1 && !mine(ms[0]));
  $('#beaches').innerHTML = ms.map((m) => {
    const [a, b] = m.sides, needs = mine(m) && !m.over && (m.prompt ? m.prompt.side === mySide(m) : m.attacker === mySide(m)) && m.id !== watch;
    const st = m.over ? `${pname(m.sides[m.over.winner].pi)} won` : m.holder == null ? 'starting' : `${pname(m.sides[m.holder].pi)} ${m.sides[m.holder].total} vs ${m.sides[1 - m.holder].total}`;
    return `<button class="beach${needs ? ' needs' : ''}" data-act="watch" data-m="${m.id}" aria-current="${m.id === watch}">${mine(m) ? '<i class="you">You</i>' : ''}<b>${beachName(m)}</b><span>${pname(a.pi)} vs ${pname(b.pi)}</span><span class="muted" style="font-weight:600;font-size:13px">${st}</span></button>`;
  }).join('');
}
function renderMatch() {
  if (!scene) return;
  const m = watched();
  if (!m) { scene.clear(); $('#railFar').innerHTML = $('#railNear').innerHTML = ''; $('#ticker').innerHTML = ''; lbls?.forEach((g) => Object.values(g).forEach((el) => (el.hidden = true))); return; }
  const near = Math.max(0, mySide(m)), colors = G.players.map((_, i) => colorOf(i));
  scene.show(m, near, colors);
  rail($('#railFar'), m, 1 - near); rail($('#railNear'), m, near);
  // totals beside each stack, counts on the coolers and totes
  m.sides.forEach((x, si) => {
    const g = lbls?.[si]; if (!g) return;
    const holder = m.holder === si, atk = m.attacker === si && m.holder != null;
    g.main.hidden = !x.stack.length || m.over;
    g.main.className = 'lbl' + (holder ? ' flag' : '');
    g.main.innerHTML = holder ? `<small>${pname(x.pi)} · pennant</small>${x.total}` : atk ? `<small>${pname(x.pi)} · attack</small>${x.total} / ${m.sides[m.holder].total}` : `${x.total}`;
    g.cool.hidden = !x.exhaust.length; g.cool.textContent = `Cooler ${x.exhaust.length}`;
    g.deck.hidden = false; g.deck.textContent = `Tote ${x.deck}`;
  });
  $('#ticker').innerHTML = m.ev.filter((e) => e.t !== 'answered').slice(-4).map((e) => `<div>${evText(m, e)}</div>`).join('');
}
function evText(m, e) {
  const who = (si) => pname(m.sides[si].pi), you = (si) => m.sides[si].pi === G.me, vb = (si, a, b) => `${who(si)} ${you(si) ? a : b}`;
  switch (e.t) {
    case 'open': return `${vb(e.side, 'reveal', 'reveals')} first.`;
    case 'reveal': return `${vb(e.side, 'reveal', 'reveals')} <b${UID.has(e.u) ? ` data-id="${UID.get(e.u)}"` : ''}>${esc(nameOfU(e.u))}</b>.`;
    case 'flag': return e.need === 0 ? `${vb(e.side, 'plant', 'plants')} the pennant with ${e.have}.` : `${vb(e.side, 'take', 'takes')} the pennant: ${e.have} beats ${e.need}.`;
    case 'short': return `${who(e.side)}: ${e.have} of ${e.need}. Keep going.`;
    case 'bench': return `${plural(e.us.length, 'card')} to ${you(e.side) ? 'your' : who(e.side) + '’s'} beach chairs.`;
    case 'fans': return `${vb(e.side, 'get', 'gets')} ${plural(e.v, 'fan')}.`;
    case 'ask': return `${vb(e.side, 'are', 'is')} choosing…`;
    case 'flip': return `${vb(e.side, 'flip', 'flips')} <b data-id="tr:${e.id}">${esc(trainerName(e.id))}</b>.`;
    case 'over': return `<b>${vb(e.winner, 'win', 'wins')}.</b> ${who(1 - e.winner)} ${esc(e.reason)}`;
    default: return '';
  }
}
function rail(el, m, si) {
  const x = m.sides[si], P = G.players[x.pi], used = x.bench.reduce((n, s) => n + (s.span || 1), 0);
  const pr = m.prompt, canPick = pr && pr.k === 'pickSeat' && pr.side === si && si === mySide(m);
  const seats = x.seats || 6, KIND = { chill: 'resting', collect: 'collector' };
  let html = '';
  x.bench.forEach((st, i) => {
    const top = st.cards.at(-1), pickSeat = canPick && st.kind !== 'chill';
    html += `<div class="seat full${st.span === 2 ? ' span2' : ''}${st.kind ? ' ' + st.kind : ''}${pickSeat ? ' pick' : ''}"${pickSeat ? ` data-act="seat" data-i="${i}" role="button" tabindex="0"` : ''} title="${esc(st.cards.map((c) => cardName(c.id)).join(', '))}">${mini(top)}${st.cards.length > 1 ? `<i class="n">×${st.cards.length}</i>` : ''}${st.kind ? `<i class="kind">${KIND[st.kind]}</i>` : ''}</div>`;
  });
  for (let i = used; i < seats; i++) html += `<div class="seat"><span class="chairno">${i + 1}</span></div>`;
  const left = seats - used;
  el.innerHTML = `<div class="who"><b><i class="dot" style="--c:${colorOf(x.pi)}"></i>${pname(x.pi)}${P.robot || P.bot ? ' 🤖' : ''}</b><span>${fansText(x.pi)} fans · ${plural(P.trophies.length, 'trophy', 'trophies')}</span><span class="${left <= 1 ? 'danger' : ''}">${left} of ${seats} chairs free</span>${trainerChip(x.pi)}</div><div class="seats" style="grid-template-columns:repeat(${seats},minmax(0,1fr))">${html}</div><div class="extra"><span>Tote</span><b>${x.deck}</b><span>Cooler</span><b>${x.exhaust.length}</b></div>`;
}

// ---------- dock: actions and prompts ----------
function renderDock() {
  const d = $('#dock'); clearTimeout(autoT);
  if (G.phase === 'over') {
    const w = G.winner;
    d.innerHTML = `<div class="msg">${w === G.me ? 'You won the Sandcastle Open!' : `${pname(w)} won the Sandcastle Open.`}<small>Final standings are in the side panel.</small></div><button class="btn alt" data-act="results">Results</button>${S.host === S.me ? '<button class="btn" data-act="rematch">New tournament</button>' : ''}`;
    return;
  }
  if (['deck', 'finalprep'].includes(G.phase)) {
    const waiting = G.players.map((p, i) => (p.stage && p.stage !== 'ready' ? pname(i) : null)).filter(Boolean);
    d.innerHTML = `<div class="msg">${G.phase === 'finalprep' ? 'The finalists are getting ready.' : `Round ${G.round}: everyone builds their deck at once.`}<small>${waiting.length ? `Waiting on ${waiting.join(', ').replace(/^You\b/, 'you')}.` : 'Starting the matches…'}</small></div>`;
    return;
  }
  const m = watched(); if (!m) { d.innerHTML = ''; return; }
  const si = mySide(m), live = G.matches.filter((x) => !x.over && x.id !== m.id);
  const myLive = G.matches.find((x) => mine(x) && !x.over);
  const go = (x) => `<button class="btn sm alt" data-act="watch" data-m="${x.id}">Watch ${beachName(x)}</button>`;
  if (si < 0) {
    d.innerHTML = `<div class="msg">Watching ${beachName(m)}: ${pname(m.sides[0].pi)} vs ${pname(m.sides[1].pi)}<small>${m.over ? 'This match is over.' : 'Live. The beach updates with every reveal.'}</small></div>${myLive ? `<button class="btn" data-act="watch" data-m="${myLive.id}">Back to your beach</button>` : ''}`;
    return;
  }
  const rival = pname(m.sides[1 - si].pi);
  if (m.over) {
    const won = m.over.winner === si;
    d.innerHTML = `<div class="msg">${won ? `You beat ${rival}!` : `${rival} won this one.`}<small>${won ? `${rival} ${esc(m.over.reason)}` : `You ${esc(m.over.reason)}`}${m.trophy && m.trophy.to === G.me ? ' You take this beach’s trophy.' : ''}</small></div>${live.slice(0, 3).map(go).join('')}`;
    return;
  }
  const pr = m.prompt;
  if (pr && pr.side === si && pr.k) { d.innerHTML = promptHTML(m, si); return; }
  if (pr) { d.innerHTML = `<div class="msg">${rival} is making a choice…</div>`; return; }
  if (m.attacker === si) {
    const need = m.holder != null ? m.sides[m.holder].total : 0, have = m.sides[si].total;
    const tr = G.players[G.me].trainer, flips = tr && TRAINER[tr.id].flip;
    const flipBtn = flips ? `<button class="btn alt" data-act="flip" data-id="tr:${tr.id}"${m.canFlip ? '' : ' disabled'}>${tr.used ? `${esc(trainerName(tr.id))} is flipped` : `Flip ${esc(trainerName(tr.id))}`}</button>` : '';
    d.innerHTML = `<button class="btn reveal" data-act="reveal">Reveal</button>${flipBtn}<div class="msg">Reach ${need} to take the pennant.<small>You have ${have}. ${plural(m.sides[si].deck, 'card')} left in your tote. Press <kbd>Space</kbd> to reveal.</small></div><label class="switch"><input type="checkbox" data-act="auto"${autoOn ? ' checked' : ''}> Auto</label>`;
    if (autoOn) autoT = setTimeout(() => play({ t: 'reveal' }), 900);
    return;
  }
  d.innerHTML = `<div class="msg">You hold the pennant with ${m.sides[si].total}.<small>${rival} is revealing cards to beat it.</small></div>${live.length ? go(live[0]) : ''}`;
}

const FX_TITLE = {
  toTop: () => 'Pick a card from your tote to put on top.',
  toBottom: () => 'Pick a card from your tote to put on the bottom.',
  exhaustToBottom: () => 'Pick a card from your cooler to slide under your tote.',
  exhaustToTop: () => 'Pick a card from your cooler to put on top of your tote.',
  removeForPile: (p) => `Pick a card in your chairs to remove from your deck for good. The top card of pile ${p.pile} goes in your cooler.`,
  exhaust: (p) => (p.max > 1 ? `Send up to ${p.max} cards from your chairs to your cooler.` : p.min ? 'Send a card from your chairs to your cooler.' : 'You may send a card from your chairs to your cooler.'),
  benchToTop: (p) => (p.max > 1 ? `Put up to ${p.max} cards from your chairs back on top of your tote.` : 'Put a card from your chairs back on top of your tote.'),
  oppExhaust: () => 'Pick a card from your rival’s chairs to send to their cooler.',
  remove: () => 'Pick a card in your chairs to remove from your deck for good.',
  removeForPlus: (p) => `You may remove a card in your chairs from your deck for good to get +${p.v}.`,
};
function promptHTML(m, si) {
  const p = m.prompt, key = `${m.id}:${m.ev.at(-1)?.n}`;
  if (selKey !== key) { selKey = key; sel = []; }
  const src = p.src != null ? `<b${UID.has(p.src) ? ` data-id="${UID.get(p.src)}"` : ''}>${esc(nameOfU(p.src))}</b>: ` : p.trainer ? `<b data-id="tr:${p.trainer}">${esc(trainerName(p.trainer))}</b>: ` : '';
  const box = (title, body, btns = '') => `<div class="prompt"><h4>${src}${title}</h4>${body}<div class="row">${btns}</div></div>`;
  switch (p.k) {
    case 'topOrBottom': {
      const top = p.end === 'top';
      return box(top ? 'This is the top card of your tote.' : 'This is the bottom card of your tote.', `<div class="cards">${mini(p.u, { lg: true })}</div>`,
        `<button class="btn" data-act="ans" data-v="top">${top ? 'Keep it on top' : 'Move it to the top'}</button><button class="btn alt" data-act="ans" data-v="bottom">${top ? 'Put it on the bottom' : 'Leave it at the bottom'}</button>`);
    }
    case 'pickCards': {
      const legal = p.legal || [], need = Math.min(p.min, legal.length), ok = sel.length >= need && sel.length <= p.max;
      const cards = legal.map((u) => mini(cardOf(u), { lg: true, act: 'sel', sel: sel.includes(u) })).join('');
      return box((FX_TITLE[p.fx] || (() => 'Pick cards.'))(p), `<div class="cards">${cards || '<span class="muted">No cards fit.</span>'}</div>`,
        `<button class="btn" data-act="ansSel"${ok ? '' : ' disabled'}>${sel.length ? `Confirm ${plural(sel.length, 'card')}` : 'Confirm'}</button>${p.min === 0 ? '<button class="btn ghost" data-act="ansNone">Skip</button>' : ''}`);
    }
    case 'pickSeat': {
      const x = m.sides[si];
      return box(p.fx === 'countSeat' ? 'Choose one of your chairs. You get +1 for each card on it.' : 'Choose one of your chairs to empty into your cooler.',
        `<div class="cards">${x.bench.map((st, i) => (st.kind === 'chill' ? '' : `<button class="seat full" style="width:76px" data-act="seat" data-i="${i}">${mini(st.cards.at(-1))}<i class="n">×${st.cards.length}</i></button>`)).join('')}</div>`);
    }
    case 'split2':
      return box('Tap the card to keep on top. The other goes to the bottom of your tote.', `<div class="cards">${p.us.map((c) => mini(c, { lg: true, act: 'ansU' })).join('')}</div>`);
    case 'split3': {
      if (p.us.length === 1) return box('Only one card was there. It goes to your cooler.', `<div class="cards">${mini(p.us[0], { lg: true })}</div>`, '<button class="btn" data-act="ansObj">OK</button>');
      const lab = (u) => (sel[0] === u ? 'Top' : sel[1] === u ? 'Bottom' : null);
      return box('Tap one card for the top of your tote, then one for the bottom. Any other card goes to your cooler.', `<div class="cards">${p.us.map((c) => mini(c, { lg: true, act: 'sel', sel: sel.includes(c.u), ord: lab(c.u) })).join('')}</div>`,
        `<button class="btn" data-act="ansSplit"${sel.length === 2 ? '' : ' disabled'}>Confirm</button><button class="btn ghost" data-act="clearSel">Reset</button>`);
    }
    case 'order':
      return box('Tap the cards in the order you want them, top card first.', `<div class="cards">${p.us.map((c) => mini(c, { lg: true, act: 'sel', sel: sel.includes(c.u), ord: sel.includes(c.u) ? sel.indexOf(c.u) + 1 : null })).join('')}</div>`,
        `<button class="btn" data-act="ansOrder"${sel.length === p.us.length ? '' : ' disabled'}>Confirm order</button><button class="btn ghost" data-act="clearSel">Reset</button>`);
  }
  return box('Make a choice.', '');
}

// ---------- deck phase ----------
function renderDeckPhase() {
  const el = $('#deckphase'), d = G.dp, opts = G.plan[G.round - 1] || [];
  const statuses = `<div class="statuses">${G.players.map((p, i) => (p.stage ? `<span class="stat${p.stage === 'ready' ? ' ready' : ''}">${pname(i)}: ${p.stage === 'ready' ? 'ready' : 'building'}</span>` : '')).join('')}</div>`;
  const deckList = `<h3>Your deck <span class="muted">(${G.deck.length})</span></h3><div class="cards">${G.deck.map((c) => mini(c)).join('')}</div>`;
  const myTrainer = G.players[G.me]?.trainer ? `<p class="mytrainer">Your trainer: ${trainerChip(G.me)}</p>` : '';
  if (!d) {
    const f = G.final;
    el.innerHTML = `<h2>The Sunset Final</h2><p>${f ? `${pname(f.a)} and ${pname(f.b)} have the most fans and meet in the final.` : ''} You can watch it when it starts.</p>${statuses}`;
    return;
  }
  const key = `dp:${G.round}:${G.phase}:${d.stage}:${d.prompt?.k ?? ''}`;
  if (selKey !== key) { selKey = key; sel = []; if (d.stage !== 'remove') removeSel = []; }
  let body = '';
  if (d.prompt) {
    const p = d.prompt, src = p.src != null ? `<b>${esc(nameOfU(p.src))}</b>: ` : '';
    if (p.k === 'extraFrom') body = `<h3>${src}pick one more card to add</h3><div class="cards">${p.from.map((c) => mini(c, { lg: true, act: 'dpAnsU' })).join('')}</div>`;
    else if (p.k === 'mustRemove') body = `<h3>${src}remove a card with power ${p.min} or more from your deck</h3><div class="cards">${G.deck.map((c) => mini(c, { lg: true, act: 'dpAnsU', dim: DEFS[c.id].pow < p.min, disabled: DEFS[c.id].pow < p.min })).join('')}</div>`;
    else {
      const n = p.k === 'removeSetForExtra' ? p.n : 1, setOk = (c) => p.k !== 'removeSetForExtra' || DEFS[c.id].set === p.set || DEFS[c.id].set === 'R';
      const rem = sel.filter((u) => G.deck.some((c) => c.u === u)), add = sel.find((u) => d.drawn.some((c) => c.u === u));
      const ok = rem.length === n && add != null;
      body = `<h3>${src}${p.k === 'removeSetForExtra' ? `remove ${plural(n, 'card')} from ${esc(SETS[p.set][0])} to add one leftover card` : 'you may swap a card in your deck for one leftover card'}</h3>
        <p class="muted">Pick ${n === 1 ? 'the card to remove' : `${n} cards to remove`} from your deck, then the card to add.</p>
        <h3>Remove from your deck</h3><div class="cards">${G.deck.filter((c) => c.u !== p.src).map((c) => mini(c, { act: setOk(c) ? 'dpRem' : null, sel: rem.includes(c.u), dim: !setOk(c) })).join('')}</div>
        <h3>Add from the leftovers</h3><div class="cards">${d.drawn.map((c) => mini(c, { lg: true, act: 'dpAdd', sel: add === c.u })).join('')}</div>
        <div class="row"><button class="btn" data-act="dpSwap"${ok ? '' : ' disabled'}>Swap</button><button class="btn ghost" data-act="dpSkip">Skip</button></div>`;
    }
  } else if (d.stage === 'trainer') {
    body = `<h3>Keep one trainer</h3><p class="muted">Your trainer stays with you for the whole tournament. Some change a rule for you all the time. Some have a flip ability you can use once per match, during your own attack.</p>
      <div class="troffer">${(G.offer || []).map((id) => `<div class="trpick">${trainerCard(id)}<button class="btn" data-act="trainer" data-v="${id}">Keep ${esc(trainerName(id))}</button></div>`).join('')}</div>${deckList}`;
  } else if (d.stage === 'option') {
    body = `<h3>Choose where to draw from</h3><div class="opts">${opts.map((o, i) => `<button class="optbtn" data-act="opt" data-i="${i}"><b>Level ${o.lv}</b><span>Draw 5, keep ${o.n}${o.fans ? ` · +${plural(o.fans, 'fan')}` : ''}</span><span>${G.piles[o.lv]} cards in the pile</span></button>`).join('')}</div>${deckList}`;
  } else if (d.stage === 'pick') {
    const o = opts[d.opt], need = Math.min(o.n, d.drawn.length), left = d.drawn.length - d.picked.length;
    body = `<h3>Keep ${need} of these <span class="muted">(${d.picked.length} picked)</span></h3><p class="muted">Tap a card to keep it. You can redraw the cards you haven’t kept once.</p>
      <div class="cards">${d.drawn.map((c) => mini(c, { lg: true, act: 'pick', sel: d.picked.includes(c.u) })).join('')}</div>
      <div class="row"><button class="btn" data-act="confirm"${d.picked.length === need ? '' : ' disabled'}>Add to my deck</button>${!d.redrawn && d.picked.length < need ? `<button class="btn alt" data-act="redraw">Redraw the other ${left}</button>` : ''}</div>${deckList}`;
  } else if (d.stage === 'remove') {
    body = `<h3>Trim your deck <span class="muted">(optional)</span></h3><p class="muted">Tap cards to take them out for good. A smaller deck finds your best cards sooner, but each card you reveal also counts toward the total.</p>
      <div class="cards">${G.deck.map((c) => mini(c, { lg: true, act: 'rem', sel: removeSel.includes(c.u) })).join('')}</div>
      <div class="row"><button class="btn" data-act="ready"${G.deck.length - removeSel.length >= 1 ? '' : ' disabled'}>${removeSel.length ? `Remove ${plural(removeSel.length, 'card')} and get ready` : 'I’m ready'}</button></div>`;
  } else if (d.stage === 'ready') {
    body = `<h3>You’re ready.</h3><p class="muted">The matches start when everyone is ready.</p><div class="row"><button class="btn ghost" data-act="unready">Change my deck</button></div>${deckList}`;
  } else body = '<p class="muted">One moment…</p>';
  el.innerHTML = `<h2>${G.phase === 'finalprep' ? 'Get ready for the Sunset Final' : `Round ${G.round}: build your deck`}</h2>${statuses}${myTrainer}${body}`;
}

// ---------- side panel ----------
function renderSide() {
  const order = G.players.map((_, i) => i).filter((i) => !G.players[i].robot || G.mode === 'solo')
    .sort((a, b) => (G.players[b].total ?? G.players[b].fans) - (G.players[a].total ?? G.players[a].fans) || G.players[b].trophies.length - G.players[a].trophies.length);
  $('#standings').innerHTML = order.map((i) => { const p = G.players[i]; return `<li><i class="dot" style="--c:${colorOf(i)}"></i><span class="nm">${pname(i)}</span><span class="troph">${plural(p.trophies.length, 'trophy', 'trophies')}</span><span class="f">${fansText(i)}</span></li>`; }).join('') +
    (G.mode === 'tournament' ? '<li><small>Trophy fans stay hidden until the end, so others show as “+?”.</small></li>' : '');
  $('#plan').innerHTML = `<table>${G.plan.map((r, i) => `<tr class="${i + 1 === G.round ? 'now' : ''}"><td>${i + 1}</td><td>${r.map(planText).join(' or ')}</td></tr>`).join('')}</table>`;
  $('#log').innerHTML = G.log.map((l) => `<li>${esc(l.msg)}</li>`).join('');
  const chat = S.chat || [], list = $('#chatList'), atEnd = list.scrollTop + list.clientHeight >= list.scrollHeight - 8;
  list.innerHTML = chat.map((c) => `<li><b style="color:${S.players[c.p]?.color || '#555'}">${esc(S.players[c.p]?.name ?? '?')}:</b> ${esc(c.text)}</li>`).join('');
  if (atEnd) list.scrollTop = list.scrollHeight;
}

function resultsHTML() {
  const order = G.players.map((_, i) => i).filter((i) => !G.players[i].robot || G.mode === 'solo').sort((a, b) => (i => G.players[i].total ?? 0)(b) - (i => G.players[i].total ?? 0)(a));
  return `<h2>${G.winner === G.me ? 'You won the Sandcastle Open!' : `${pname(G.winner)} won the Sandcastle Open`}</h2><ol>${order.map((i) => `<li><b>${pname(i)}</b>: ${G.players[i].total} fans, ${plural(G.players[i].trophies.length, 'trophy', 'trophies')}, ${plural(G.players[i].wins, 'match win')}</li>`).join('')}</ol><div class="foot">${S.host === S.me ? '<button class="btn" data-act="rematch">New tournament</button>' : ''}<button class="btn ghost" data-act="close">Close</button></div>`;
}

// ---------- events ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act, m = watched();
  const v = b.dataset.v, u = b.dataset.u != null ? +b.dataset.u : null;
  switch (a) {
    case 'copy': navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`).then(() => toast('Invite link copied.'), () => toast('Copy failed. Share the room code: ' + S.code)); break;
    case 'start': send({ type: 'start' }); break;
    case 'leave': send({ type: 'leave' }); store.del(seatKey(room)); setTimeout(() => (location.href = '/'), 300); break;
    case 'kick': send({ type: 'remove', id: b.dataset.id2 }); break;
    case 'basic': send({ type: 'opts', opts: { basic: v } }); break;
    case 'set': send({ type: 'opts', opts: { toggleSet: v } }); break;
    case 'random': send({ type: 'randomize' }); break;
    case 'robot': send({ type: 'opts', opts: { robotLevel: +v } }); break;
    case 'rematch': send({ type: 'rematch' }); closeModal(); break;
    case 'results': modal(resultsHTML()); break;
    case 'close': closeModal(); break;
    case 'retake': closeModal(); connect(); break;
    case 'watch': watch = b.dataset.m; render(); break;
    case 'reveal': play({ t: 'reveal' }); break;
    case 'flip': play({ t: 'flip' }); break;
    case 'trainer': play({ t: 'trainer', id: v }); break;
    case 'ans': play({ t: 'answer', v }); break;
    case 'ansU': play({ t: 'answer', v: u }); break;
    case 'ansObj': play({ t: 'answer', v: {} }); break;
    case 'ansNone': play({ t: 'answer', v: [] }); break;
    case 'ansSel': play({ t: 'answer', v: sel }); break;
    case 'ansSplit': play({ t: 'answer', v: { top: sel[0], bottom: sel[1] } }); break;
    case 'ansOrder': play({ t: 'answer', v: sel }); break;
    case 'clearSel': sel = []; renderDock(); break;
    case 'seat': play({ t: 'answer', v: +b.dataset.i }); break;
    case 'sel': {
      const p = m?.prompt, max = p?.k === 'pickCards' ? p.max : p?.k === 'split3' ? 2 : 99;
      if (sel.includes(u)) sel = sel.filter((x) => x !== u); else if (sel.length < max) sel.push(u); else if (max === 1) sel = [u];
      renderDock(); break;
    }
    case 'opt': play({ t: 'option', i: +b.dataset.i }); break;
    case 'pick': play({ t: 'pick', u }); break;
    case 'redraw': play({ t: 'redraw' }); break;
    case 'confirm': play({ t: 'confirm' }); break;
    case 'rem': removeSel = removeSel.includes(u) ? removeSel.filter((x) => x !== u) : [...removeSel, u]; renderDeckPhase(); break;
    case 'ready': play({ t: 'remove', us: removeSel }); removeSel = []; break;
    case 'unready': play({ t: 'unready' }); break;
    case 'dpAnsU': play({ t: 'answer', v: u }); break;
    case 'dpRem': {
      const p = G.dp?.prompt, n = p?.k === 'removeSetForExtra' ? p.n : 1, inDeck = (x) => G.deck.some((c) => c.u === x);
      if (sel.includes(u)) sel = sel.filter((x) => x !== u);
      else { const rem = sel.filter(inDeck); if (rem.length >= n) sel = sel.filter((x) => x !== rem[0]); sel.push(u); }
      renderDeckPhase(); break;
    }
    case 'dpAdd': sel = [...sel.filter((x) => !G.dp.drawn.some((c) => c.u === x)), u]; renderDeckPhase(); break;
    case 'dpSwap': {
      const p = G.dp.prompt, rem = sel.filter((x) => G.deck.some((c) => c.u === x)), add = sel.find((x) => G.dp.drawn.some((c) => c.u === x));
      play({ t: 'answer', v: p.k === 'removeSetForExtra' ? { remove: rem, pick: add } : { remove: rem[0], pick: add } }); break;
    }
    case 'dpSkip': play({ t: 'answer', v: null }); break;
  }
});
document.addEventListener('change', (e) => {
  const a = e.target.dataset?.act;
  if (a === 'base') send({ type: 'opts', opts: { base: e.target.checked } });
  if (a === 'trainers') send({ type: 'opts', opts: { trainers: e.target.checked } });
  if (a === 'auto') { autoOn = e.target.checked; store.set('sco-auto', autoOn ? 'on' : 'off'); renderDock(); }
});
document.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea, select')) return;
  if (e.key === ' ' && $('[data-act="reveal"]') && !$('#table').hidden) { e.preventDefault(); play({ t: 'reveal' }); }
  if (e.key === 'Escape') { closeModal(); showPeek(null); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.seat[data-act]')) { e.preventDefault(); e.target.click(); }
});
$('#nudgeBtn').onclick = () => send({ type: 'nudge' });
$('#roomTag').onclick = () => navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`).then(() => toast('Invite link copied.'));
$('#chatForm').onsubmit = (e) => { e.preventDefault(); const t = $('#chatInput').value.trim(); if (t) send({ type: 'chat', text: t }); $('#chatInput').value = ''; };
$('#rulesBtn').onclick = () => modal(RULES);
$('#modal').onclick = (e) => { if (e.target.id === 'modal') closeModal(); };

function toast(html) { const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html; $('#toasts').append(t); setTimeout(() => t.remove(), 3200); }
function modal(html) { $('#modalCard').innerHTML = html; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; }

const RULES = `<h2>How to play</h2>
<p>The Sandcastle Open lasts seven rounds. Each round has two parts.</p>
<p><b>1. Build your deck.</b> Everyone does this at the same time. Pick one option from the round plan, draw five cards from that level and keep the number it says. You may redraw the cards you didn’t keep once. Then you may take any cards out of your deck for good.</p>
<p><b>2. Play your match.</b> Your deck becomes your tote. The first player reveals a card and plants the pennant on it. Then the other player reveals cards one at a time. Each revealed card adds its power to an attack. When the attack equals or beats the power of the card holding the pennant, the attacker takes the pennant. Only the top card counts for whoever holds it.</p>
<p>When you lose the pennant, every card you had out goes to your beach chairs. Cards with the same name share a chair. You have six chairs. If a card needs a seventh, you lose the match. You also lose if your tote runs out before your attack is big enough.</p>
<p><b>Effects.</b> Hover or tap any card to read it. Some fire when revealed, some only while attacking, some while sitting in a chair, some while holding the pennant, and some when they fail to win it.</p>
<p><b>Fans and trophies.</b> Winning a match earns that beach’s trophy, which carries hidden fans. Some cards give fans too. With 3 or more players, the two with the most fans after round 7 meet in the Sunset Final. With 2 players, the most fans wins, or an 11-fan lead wins at once. Solo, you play Robo-Crab.</p>
<p><b>Trainers (expansion).</b> When the host turns the Trainers Expansion on, you keep one trainer in round 1. Hover or tap its tag to read it. Rules on the card apply to you all the time. A flip ability can be used once per match, only while you are attacking, and comes back for the next round. Robo-Crab never has a trainer.</p>
<p><b>Watching.</b> Use the beach tabs to watch any match that is going on. Your rival’s chairs are along the top and yours along the bottom.</p>
<div class="foot"><button class="btn" data-act="close">Got it</button></div>`;

boot();
