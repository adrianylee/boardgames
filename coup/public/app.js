const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const app = $('#app');
const params = new URLSearchParams(location.search);
const reduced = () => document.body.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

const FOOTER = 'Not affiliated with Indie Boards &amp; Cards or La Mame Games. Made using AI assistance. Please support the original creators and buy the game here: <a href="https://boardgamegeek.com/boardgame/131357/coup">Coup</a>';
const ROLES = {
  Duke: { code: 'GILDED', title: 'The Treasurer', abil: 'TAX +3 · blocks Foreign Aid', edge: '#b3261e' },
  Assassin: { code: 'NIGHTSHADE', title: 'The Cleaner', abil: 'Pay 3: target burns a file', edge: '#121d35' },
  Captain: { code: 'ANCHOR', title: 'The Attaché', abil: 'STEAL 2 · blocks stealing', edge: '#2f5d8a' },
  Ambassador: { code: 'SWITCHBOARD', title: 'The Courier', abil: 'EXCHANGE · blocks stealing', edge: '#4f7a5a' },
  Contessa: { code: 'VELVET', title: 'The Hostess', abil: 'Blocks assassination', edge: '#8a1a14' },
};
const ROLE_NAMES = Object.keys(ROLES);
const ACTS = {
  income: { n: 'INCOME', d: '+1 token · unblockable' },
  aid: { n: 'FOREIGN AID', d: '+2 · a DUKE may block', blockers: ['Duke'] },
  coup: { n: 'COUP', d: 'pay 7 · target burns a file', cost: 7, target: true },
  tax: { n: 'TAX', d: '+3 tokens', role: 'Duke' },
  assassinate: { n: 'ASSASSINATE', d: 'pay 3 · target burns a file', role: 'Assassin', cost: 3, target: true, blockers: ['Contessa'] },
  steal: { n: 'STEAL', d: 'take 2 from a target', role: 'Captain', target: true, blockers: ['Captain', 'Ambassador'] },
  exchange: { n: 'EXCHANGE', d: 'draw 2, keep the best', role: 'Ambassador' },
};
const STATIONS = ['LONDON', 'VIENNA', 'LISBON', 'BERLIN', 'PRAGUE', 'HAVANA'];
const BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6Zm-2 15a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>';
const NUDGE_WINDOW = 1500;

let s = null, prev = null, seat = null, ws = null, retry = 0, leaving = false, reconnectT = null, connState = 'OFFLINE';
let view = null, targeting = null, keep = [], pouchClosed = false, provedIndex = null, overClosed = false, nudgeSeen, nudgeCount = 0, nudgeAt = 0, toastT = null;
let soundOn = localStorage.getItem('coup-sound') !== 'off';
const anims = new Map();

/* ---------- small helpers ---------- */
const person = (id) => s?.players.find((p) => p.id === id);
const seatOf = (id) => Math.max(0, s.players.findIndex((p) => p.id === id));
const live = (p) => p.cards.some((c) => !c.revealed);
const N = (p) => esc(String(p?.name ?? 'A rival').toUpperCase());
const R = (role) => esc(String(role).toUpperCase());
const holds = (p, role) => p.cards.some((c) => !c.revealed && c.role === role);
const turnPlayer = () => s.players[s.turn];
const animFor = (key) => { const a = anims.get(key); return a && a.until > Date.now() ? a : null; };
function mark(key, kind, ms, extra = {}) {
  anims.set(key, { kind, until: Date.now() + ms, ...extra });
  setTimeout(() => s && render(), ms + 40);
}
function put(el, html) { if (el && el._html !== html) { el.innerHTML = html; el._html = html; } }

function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 5000);
}
function bell() {
  if (!soundOn) return;
  try {
    const ctx = new AudioContext(), now = ctx.currentTime;
    for (const [f, at] of [[1318, 0], [988, 0.16]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, now + at); g.gain.exponentialRampToValueAtTime(0.3, now + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.9);
      o.start(now + at); o.stop(now + at + 1);
    }
    setTimeout(() => ctx.close(), 1400);
  } catch {}
}

/* ---------- networking ---------- */
async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const v = await r.json();
  if (!r.ok) throw Error(v.error || 'Request failed.');
  return v;
}
function send(a) {
  if (ws?.readyState !== 1) { toast('The line is reconnecting.'); return false; }
  ws.send(JSON.stringify(a));
  if (a.type !== 'chat' && a.type !== 'nudge') { targeting = null; keep = []; }
  return true;
}
function setConn(v) { connState = v; if (s) render(); }
function connect(credentials) {
  seat = credentials; sessionStorage.setItem('coup-seat', JSON.stringify(seat));
  leaving = false; clearTimeout(reconnectT); nudgeSeen = undefined;
  if (ws) { ws.onclose = null; ws.close(); }
  ws = new WebSocket((location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/api/' + seat.code + '/socket?token=' + encodeURIComponent(seat.token));
  setConn('CONNECTING');
  ws.onopen = () => { retry = 0; setConn('LINE LIVE'); };
  ws.onmessage = (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.type === 'error') toast(m.message);
    if (m.type === 'state') receive(m.state);
  };
  ws.onclose = (e) => {
    setConn('LINE LOST');
    if (leaving) return;
    if (e.code === 4001) { toast('This seat was opened in another tab.'); return; }
    reconnectT = setTimeout(() => connect(seat), Math.min(15000, 1000 * 2 ** retry++));
  };
  ws.onerror = () => {};
}
setInterval(() => { if (ws?.readyState === 1) ws.send('ping'); }, 25000);

/* ---------- state diffs drive the one-shot effects ---------- */
let flights = [];
function receive(next) {
  prev = s; s = next;
  if (prev && prev.phase !== s.phase) { targeting = null; keep = []; pouchClosed = false; }
  if (s.phase !== 'over') overClosed = false;
  diff(prev, s);
  handleNudge();
  render();
}
function diff(old, cur) {
  flights = [];
  if (!old || old.code !== cur.code || old.phase === 'lobby' || cur.phase === 'lobby') return;
  const deltas = [];
  for (const p of cur.players) {
    const o = old.players.find((x) => x.id === p.id);
    if (!o) continue;
    if (p.coins !== o.coins) { deltas.push({ id: p.id, d: p.coins - o.coins }); mark('coins:' + p.id, 'bump', 600); }
    p.cards.forEach((c, i) => { if (c.revealed && o.cards[i] && !o.cards[i].revealed) mark(p.id + ':' + i, 'reveal', 1600); });
  }
  const used = new Set();
  for (const g of deltas.filter((x) => x.d > 0)) {
    const src = deltas.find((l) => l.d === -g.d && !used.has(l));
    if (src && cur.treasury === old.treasury) { used.add(src); flights.push([src.id, g.id, g.d]); }
    else flights.push([null, g.id, g.d]);
  }
  for (const l of deltas.filter((x) => x.d < 0 && !used.has(x))) flights.push([l.id, null, -l.d]);

  const fresh = cur.log.filter((l) => l.n > (old.log.at(-1)?.n ?? 0));
  const ch = old.pending?.challenge;
  if (ch && fresh.some((l) => / proves /.test(l.text))) {
    const claimant = cur.players.find((p) => p.id === ch.claimant);
    if (claimant?.id === cur.me && provedIndex != null) mark(cur.me + ':' + provedIndex, 'swap', 900);
    else if (claimant) {
      const i = claimant.cards.findIndex((c) => !c.revealed);
      if (i >= 0) mark(claimant.id + ':' + i, 'verify', 1900, { role: ch.role });
    }
    provedIndex = null;
  }
  if (old.phase === 'exchange' && cur.phase !== 'exchange' && old.pending) {
    const p = cur.players.find((x) => x.id === old.pending.actor);
    p?.cards.forEach((c, i) => { if (!c.revealed) mark(p.id + ':' + i, 'swap', 900); });
  }
}
function handleNudge() {
  const n = s.nudge, id = n?.id ?? null;
  if (nudgeSeen === undefined) { nudgeSeen = id; return; }
  if (id === null || id === nudgeSeen) return;
  nudgeSeen = id;
  if (n.to === seatOf(s.me) && s.players[n.to]?.id === s.me) {
    bell();
    const el = $('#table') || $('#lobby');
    if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
    toast(`${s.players[n.from]?.name ?? 'An agent'} nudged you${n.count > 1 ? ' ×' + n.count : ''}. It's your move.`);
  }
}

/* Who the table is waiting on, for highlights and the nudge button. */
function waitingIds() {
  const p = s.pending, alive = s.players.filter(live);
  switch (s.phase) {
    case 'turn': return [turnPlayer().id];
    case 'loss': return [s.loss.id];
    case 'prove': return [p.challenge.claimant];
    case 'exchange': return [p.actor];
    case 'select': return s.selected ? s.players.filter((x) => x.id !== s.me).map((x) => x.id) : [s.me];
    case 'respond': return alive.filter((x) => x.id !== p.actor && !p.passed.includes(x.id)).map((x) => x.id);
    case 'block-response': return alive.filter((x) => x.id !== p.block.id && !p.passed.includes(x.id)).map((x) => x.id);
    case 'block': return alive.filter((x) => x.id !== p.actor && (!ACTS[p.action].target || x.id === p.target) && !p.passed.includes(x.id)).map((x) => x.id);
    default: return [];
  }
}

/* ---------- art ---------- */
const por = (role) => `<svg viewBox="0 0 100 120" preserveAspectRatio="xMidYMid slice"><use href="#r-${role.toLowerCase()}" width="100" height="120"/></svg>`;
const mug = (id) => `<svg viewBox="0 0 80 96"><use href="#m${seatOf(id) % 6}" width="80" height="96"/></svg>`;
function smallFile(pid, c, i) {
  const a = animFor(pid + ':' + i), role = c.role ?? a?.role;
  const cls = ['file'];
  if (c.revealed || a?.kind === 'verify') cls.push('open');
  if (c.revealed) cls.push('up');
  if (a) cls.push('anim-' + a.kind);
  const show = role && (c.revealed || a?.kind === 'verify');
  return `<div class="${cls.join(' ')}"><div class="file-in"${show ? ` data-role="${role.toLowerCase()}"` : ''}>${show ? por(role) + `<div class="f-role">${R(role)}</div>` : ''}<div class="stamp exposed">EXPOSED</div><div class="stamp verified">VERIFIED</div></div>`
    + `<div class="file-cover"><div class="fc-tab">No.${(i + 1) * 17 + 300}</div><div class="fc-cls">CLASSIFIED</div><div class="fc-tie"></div></div></div>`;
}
function dossier(role, o = {}) {
  const r = ROLES[role], i = o.i ?? 0, cls = ['dossier'];
  if (o.up) cls.push('up');
  if (o.anim) cls.push('anim-' + o.anim);
  if (o.pick) cls.push('pickable');
  if (o.sel) cls.push('sel');
  const tag = o.cmd ? 'button' : 'div';
  return `<${tag} class="${cls.join(' ')}" data-role="${role.toLowerCase()}"${o.cmd ? ` type="button" data-cmd="${o.cmd}" aria-label="${esc(o.label || role)}"` : ''}>
    <div class="d-tab">FILE 0${i + 1}</div>
    <div class="d-paper"><div class="d-photo"><span class="clip"></span>${por(role)}</div>
      <div class="d-role">${R(role)}</div><div class="d-code">CODENAME ${r.code} · ${r.title}</div>
      <div class="d-abil">${r.abil}</div><div class="d-seal">${o.up ? 'COMPROMISED' : 'SEALED · EYES ONLY'}</div></div>
    <div class="stamp exposed">EXPOSED</div><div class="stamp verified">VERIFIED</div></${tag}>`;
}
const blankDossier = (i, text) => `<div class="dossier blank"><div class="d-tab">FILE 0${i + 1}</div><div class="d-paper">${text}</div></div>`;
function dialSVG() {
  let holes = '';
  for (let k = 0; k < 10; k++) {
    const a = (-230 + k * 26) * Math.PI / 180, x = 60 + 36 * Math.cos(a), y = 60 + 36 * Math.sin(a);
    holes += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="#efe4c8" stroke="#000" stroke-width="1.5"/><text x="${x.toFixed(1)}" y="${(y + 3.4).toFixed(1)}" text-anchor="middle" font-size="9" font-family="Courier Prime" font-weight="700" fill="#1d2c4c">${(k + 1) % 10}</text>`;
  }
  return `<svg class="dial" viewBox="0 0 120 120" aria-hidden="true">
    <circle cx="60" cy="60" r="57" fill="none" stroke="#d6cbb0" stroke-width="5"/>
    <circle cx="60" cy="60" r="57" fill="none" stroke="#b3261e" stroke-width="5" pathLength="100" stroke-dasharray="100" transform="rotate(-90 60 60)"/>
    <circle cx="60" cy="60" r="51" fill="#171717"/><g class="wheel">${holes}</g>
    <circle cx="60" cy="60" r="19" fill="#efe4c8" stroke="#000"/>
    <text x="60" y="58" text-anchor="middle" font-size="7" font-family="Stardos Stencil" font-weight="700" fill="#b3261e">CASE</text>
    <text x="60" y="68" text-anchor="middle" font-size="8" font-family="Stardos Stencil" font-weight="700" fill="#1d2c4c">${esc(s.code)}</text>
    <path d="M95 82 L106 92" stroke="#b9bec3" stroke-width="5" stroke-linecap="round"/></svg>`;
}
const manualHTML = () => ROLE_NAMES.map((r, i) => dossier(r, { i })).join('');

/* ---------- views ---------- */
function ensureView(name, build) {
  if (view === name) return false;
  view = name; app.innerHTML = build();
  document.body.classList.toggle('on-table', name === 'table');
  return true;
}
function titleHTML() {
  const cls = connState === 'LINE LIVE' ? 'ok' : connState === 'LINE LOST' ? 'bad' : '';
  return `<h1>OPERATION<br><span>COUP</span></h1><p>Case <b>${esc(s.code)}</b> · <span class="line-state ${cls}">${connState}</span></p>
    <div class="title-btns"><button class="sbtn" data-cmd="copy">INVITE</button><button class="sbtn" data-cmd="rules">MANUAL</button><button class="sbtn" data-cmd="settings">SETTINGS</button><button class="sbtn red" data-cmd="leave">LEAVE</button></div>`;
}
function syncAgents(list) {
  const cork = $('#cork'), key = list.map((p) => p.id).join(',');
  if (cork.dataset.key === key) return;
  cork.dataset.key = key;
  $$('.agent', cork).forEach((e) => e.remove());
  for (const p of list) { const el = document.createElement('div'); el.className = 'agent'; el.dataset.pid = p.id; cork.append(el); }
}
const agentEl = (id) => $(`.agent[data-pid="${id}"]`);

function renderHome() {
  if (view === 'home') return;
  ensureView('home', () => `<div id="home"><section class="home-desk"><div class="folder">
    <div class="folder-tab">CASE FILE 62-B · BUREAU OF COURT AFFAIRS</div>
    <div class="brief paper"><div class="topsecret">TOP SECRET</div><h1>OPERATION<br><span>COUP</span></h1>
      <p class="lead">Two to six agents. Two sealed files each. Every claim can be a lie. Challenge a lie and the liar burns a file. Challenge the truth and you burn one. The last agent with a live file wins.</p>
      <div class="fan" aria-hidden="true">${dossier('Captain', { i: 0 })}${dossier('Duke', { i: 1 })}${dossier('Contessa', { i: 2 })}</div></div>
    <div class="enlist paper"><span class="paperclip"></span><h2>AGENT ENLISTMENT</h2>
      <div class="stackrow"><label class="field" for="name">CODENAME</label><input id="name" class="typed" maxlength="20" placeholder="Your name" autocomplete="nickname"></div>
      <div class="entry-tabs" role="tablist"><button type="button" role="tab" class="etab" data-cmd="tab:create">NEW CASE</button><button type="button" role="tab" class="etab" data-cmd="tab:join">JOIN A CASE</button></div>
      <div class="entry-pane" data-pane="create" role="tabpanel"><p class="pane-note">Open a fresh case and send the invite to your rivals.</p><button class="pbtn solid" data-cmd="create">OPEN A NEW CASE</button></div>
      <div class="entry-pane" data-pane="join" role="tabpanel"><div class="row"><div><label class="field" for="code">CASE NUMBER</label><input id="code" class="typed" maxlength="4" placeholder="ABCD" value="${esc((params.get('room') || '').toUpperCase())}"></div><button class="pbtn red" data-cmd="join">JOIN</button></div></div>
      ${seat ? `<button class="pbtn" data-cmd="resume">RETURN TO CASE ${esc(seat.code)}</button>` : ''}
      <div class="links"><button class="sbtn" data-cmd="rules">FIELD MANUAL</button><button class="sbtn" data-cmd="settings">SETTINGS</button><button class="sbtn" data-cmd="legal">LEGAL NOTICE</button></div></div>
    </div></section><footer class="site-foot">${FOOTER}</footer></div>`);
  showEntryTab(params.get('room') ? 'join' : 'create');
  if (params.get('room')) $('#name').focus();
}
function showEntryTab(tab) {
  $$('.etab').forEach((b) => { const on = b.dataset.cmd === 'tab:' + tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  $$('.entry-pane').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
}

const wireHTML = () => `<div class="cables paper"><h3>INTERCEPTED CABLES</h3><div class="chatlog" id="chatlog"></div></div>
  <form class="machine" id="chatform"><div class="mlab"><span class="led"></span>WIRE</div><input id="chatinput" maxlength="300" placeholder="Make your case" aria-label="Chat message" autocomplete="off"><button>SEND</button></form>`;
function renderChat() {
  const log = $('#chatlog');
  const html = (s.chat || []).slice(-60).map((m) => `<p><b>${N(s.players[m.p])}:</b> ${esc(m.text)}</p>`).join('') || '<p class="empty">No cables yet. Negotiate, threaten, deny.</p>';
  if (log._html !== html) { put(log, html); log.scrollTop = log.scrollHeight; }
}

function renderLobby() {
  ensureView('lobby', () => `<div id="lobby"><section class="cork" id="cork" aria-label="Agents"><div class="board-title" id="title"></div></section>
    <div class="lobby-desk"><div class="casefile paper" id="casefile"></div><div class="lobby-manual paper"><h2>FIELD MANUAL · THE COURT</h2><div class="manual">${manualHTML()}</div></div></div>
    <aside id="tape">${wireHTML()}</aside>
    <footer class="site-foot">${FOOTER} · <button class="linkbtn" data-cmd="legal">Legal notice</button></footer></div>`);
  const cork = $('#cork');
  cork.style.setProperty('--n', Math.max(3, s.players.length));
  cork.classList.toggle('many', s.players.length > 3);
  syncAgents(s.players);
  put($('#title'), titleHTML());
  for (const p of s.players) {
    const el = agentEl(p.id);
    el.className = 'agent' + (p.online ? '' : ' away');
    put(el, `<span class="pushpin"></span><div class="polaroid"><span class="clip"></span>${mug(p.id)}<div class="plate">${N(p)}</div></div>
      <div class="agent-info"><div class="tag">AGENT ${N(p)} <small>· ${STATIONS[seatOf(p.id) % 6]}</small></div>
      ${p.id === s.me ? '<span class="away-flag">YOU</span>' : ''}${p.id === s.host ? '<span class="away-flag">HOST</span>' : ''}${p.online ? '' : '<span class="away-flag">AWAY</span>'}</div>`);
  }
  const host = s.me === s.host;
  put($('#casefile'), `<h2>CASE ${esc(s.code)} · ROSTER</h2>
    <p>${s.players.length} of 6 agents on file. Each begins with two sealed files and two tokens. In a two-player game the first agent starts with one token.</p>
    <ul class="roster">${s.players.map((p, i) => `<li class="${p.online ? '' : 'off'}">${String(i + 1).padStart(2, '0')} · ${N(p)}<small>${[p.id === s.me && 'YOU', p.id === s.host && 'HOST', !p.online && 'AWAY'].filter(Boolean).join(' · ')}</small></li>`).join('')}</ul>
    <label><input id="variant" type="checkbox" ${s.variant ? 'checked' : ''} ${host ? '' : 'disabled'}> Two-player draft variant. Choose one file, then draw one.</label>
    ${host ? `<div class="ctl"><button class="pbtn solid" data-cmd="start" ${s.players.length < 2 ? 'disabled' : ''}>DEAL THE FILES</button><button class="pbtn" data-cmd="copy">COPY INVITE</button></div>
      ${s.players.length < 2 ? '<p>Invite at least one rival with the case number or the invite link.</p>' : ''}`
      : `<p>Waiting for the host to deal<span class="dots"></span></p><div class="ctl"><button class="pbtn" data-cmd="copy">COPY INVITE</button></div>`}`);
  renderChat();
}

function renderTable() {
  const built = ensureView('table', () => `<div id="table">
    <section class="cork" id="cork" aria-label="Opponents"><div class="board-title" id="title"></div></section>
    <section id="desk"><div class="props">
      <svg id="lamp" viewBox="0 0 100 110" aria-hidden="true"><ellipse cx="28" cy="102" rx="24" ry="6" fill="#151a14"/><ellipse cx="28" cy="99" rx="22" ry="6" fill="#2f3a2c"/>
        <path d="M28 98 L22 56 L40 24" stroke="#3b4637" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="22" cy="56" r="4" fill="#6a7660"/>
        <g id="lamp-shade"><path d="M34 14 L64 10 L76 40 L44 48Z" fill="#33503a" stroke="#1b2a1e" stroke-width="2"/><path d="M44 48 L76 40" stroke="#c7b98a" stroke-width="2"/><ellipse class="bulb" cx="60" cy="45" rx="11" ry="4" fill="#fff3c4" transform="rotate(-14 60 45)"/></g>
        <circle id="lamp-origin" cx="60" cy="46" r="1" fill="none"/></svg>
      <div class="stacks"><div><div class="deck"><i></i><i></i><i></i></div><div class="lbl" id="deck-lbl"></div></div>
        <div class="bank"><div class="tray" id="bank">${Array.from({ length: 9 }, (_, i) => `<span class="can" style="left:${8 + (i % 4) * 17 + (i > 3 ? 8 : 0) + (i > 7 ? 8 : 0)}%;top:${i < 4 ? 46 : i < 8 ? 22 : 4}%"></span>`).join('')}</div><div class="lbl" id="bank-lbl"></div></div></div>
      <div class="dossier-note">Every claim can be a lie. Challenge a lie and the liar burns a file. Challenge the truth and <b>you</b> burn one.</div></div>
      <div id="panel"></div></section>
    <section id="hand" aria-label="Your drawer"><div class="me" id="me"></div><div id="hand-cards"></div><div id="ops"></div></section>
    <aside id="tape" aria-label="Teletype log"><div class="tape-paper"><div class="tape-scroll" id="tty"></div></div>${wireHTML()}</aside></div>`);
  if (built) tape.fresh = true;

  const me = person(s.me), waiting = waitingIds(), opp = s.players.filter((p) => p.id !== s.me);
  const over = s.phase === 'over', active = !over && s.phase !== 'select' ? turnPlayer()?.id : null;
  const cork = $('#cork');
  cork.style.setProperty('--n', Math.max(2, opp.length));
  cork.classList.toggle('many', opp.length > 3);
  syncAgents(opp);
  put($('#title'), titleHTML());
  for (const p of opp) {
    const el = agentEl(p.id), target = targeting && live(p);
    el.className = 'agent' + (p.id === active ? ' active' : '') + (live(p) || s.phase === 'select' ? '' : ' dead') + (waiting.includes(p.id) && !over ? ' waiting' : '') + (target ? ' targetable' : '') + (p.online ? '' : ' away');
    if (target) el.dataset.cmd = 'target:' + p.id; else delete el.dataset.cmd;
    put(el, `<span class="pushpin"></span><div class="polaroid"><span class="clip"></span>${mug(p.id)}<div class="plate">${N(p)}</div></div>
      <div class="agent-info"><div class="tag">AGENT ${N(p)} <small>· ${STATIONS[seatOf(p.id) % 6]}</small></div>
      <div class="coins${animFor('coins:' + p.id) ? ' bump' : ''}" data-coins="${p.id}"><span class="can"></span><b>${p.coins}</b></div>
      <div class="files">${p.cards.length ? p.cards.map((c, i) => smallFile(p.id, c, i)).join('') : '<div class="file empty"></div><div class="file empty"></div>'}</div>
      ${p.online ? '' : '<span class="away-flag">LINE DOWN</span>'}</div>`);
  }
  put($('#deck-lbl'), `COURT FILES · ${s.deckCount}`);
  put($('#bank-lbl'), `TREASURY · ${s.treasury}`);

  const meEl = $('#me');
  meEl.className = 'me' + (s.me === active ? ' active' : '') + (live(me) || s.phase === 'select' ? '' : ' dead') + (waiting.includes(s.me) && !over ? ' waiting' : '');
  put(meEl, `<span class="pushpin"></span><div class="polaroid">${mug(s.me)}<div class="plate">${N(me)} · YOU</div></div>
    <div class="coins${animFor('coins:' + s.me) ? ' bump' : ''}" data-coins="${s.me}"><span class="can"></span><b>${me.coins}</b></div>`);

  const ch = s.pending?.challenge;
  const pickFor = (c, i) => {
    if (c.revealed) return null;
    if (s.phase === 'loss' && s.loss.id === s.me) return 'lose:' + i;
    if (s.phase === 'prove' && ch?.claimant === s.me && c.role === ch.role) return 'prove:' + i;
    return null;
  };
  put($('#hand-cards'), me.cards.length
    ? me.cards.map((c, i) => { const cmd = pickFor(c, i), a = animFor(s.me + ':' + i); return dossier(c.role, { i, up: c.revealed, anim: a?.kind, cmd, pick: !!cmd, label: cmd?.startsWith('prove') ? 'Produce ' + c.role : 'Expose ' + c.role }); }).join('')
    : blankDossier(0, 'Awaiting<br>your file') + blankDossier(1, 'Drawn after<br>the draft'));

  const myTurn = s.phase === 'turn' && active === s.me && live(me);
  put($('#ops'), Object.entries(ACTS).map(([k, a]) => {
    const ok = myTurn && !(me.coins >= 10 && k !== 'coup') && me.coins >= (a.cost ?? 0);
    const claim = a.role ? `<span class="held ${holds(me, a.role) ? 'y' : 'n'}">${holds(me, a.role) ? 'HELD' : 'BLUFF'}</span>` : '';
    const sub = a.role ? `claim ${R(a.role)} · ${a.d}` : a.d;
    return `<button class="op${targeting === k ? ' sel' : ''}" data-cmd="op:${k}" style="--edge:${a.role ? ROLES[a.role].edge : '#7c8796'}" ${ok ? '' : 'disabled'}>${claim}<span class="op-n">${a.n}</span><span class="op-d">${sub}</span></button>`;
  }).join('') + `<div class="op-note">${!live(me) && me.cards.length ? 'Your cover is blown. Watch the case unfold.' : me.coins >= 10 ? 'Ten tokens: a COUP is mandatory.' : myTurn ? 'Claims need not be true.' : 'Operations open on your turn.'}</div>`);

  const spec = panelSpec(me, waiting);
  const panel = $('#panel');
  panel.className = 'mode-' + spec.mode;
  put(panel, `<div class="pn-banner"></div><div>${dialSVG()}</div><div class="pn-main"><div class="pn-kick">${spec.kicker}</div><div class="pn-title">${spec.title}</div><div class="pn-body">${spec.body || ''}</div>
    ${spec.buttons?.length ? `<div class="pn-btns">${spec.buttons.map((b) => `<button class="pbtn ${b.cls || ''}" data-cmd="${b.cmd}">${b.label}</button>`).join('')}</div>` : ''}</div>`);
  renderChat();
}

function claimTitle(actor, action, target) {
  const r = `<em class="rd">${R(ACTS[action].role)}</em>`;
  return {
    tax: `<em>${N(actor)}</em> claims ${r} to collect <em>TAX</em> (+3).`,
    assassinate: `<em>${N(actor)}</em> claims ${r} to eliminate <em>${N(target)}</em>.`,
    steal: `<em>${N(actor)}</em> claims ${r} to steal from <em>${N(target)}</em>.`,
    exchange: `<em>${N(actor)}</em> claims ${r} to exchange files.`,
  }[action];
}
function panelSpec(me, waiting) {
  const p = s.pending, alive = live(me), actor = p && person(p.actor), target = p && person(p.target);
  const passed = p?.passed.includes(s.me);
  const wait = (txt) => `<span class="dots">${txt}</span>`;
  let spec;
  switch (s.phase) {
    case 'select':
      spec = s.selected
        ? { mode: 'status', kicker: 'TWO-PLAYER DRAFT', title: 'Your opening file is <em>sealed</em>.', body: wait('Waiting for your rival') }
        : { mode: 'loss', kicker: 'TWO-PLAYER DRAFT', title: 'Choose your <em>opening</em> file.', body: 'Pick one role from the pouch. Your second file is drawn from the court.' };
      break;
    case 'turn': {
      const t = turnPlayer();
      if (t.id === s.me && targeting) spec = { mode: 'select', kicker: `${ACTS[targeting].n} · SELECT TARGET`, title: 'Pick an agent on the <em>corkboard</em>.', body: targeting === 'steal' ? 'You take up to 2 tokens.' : 'The target burns one file.', buttons: [{ label: 'CANCEL', cmd: 'cancel' }] };
      else if (t.id === s.me) spec = { mode: 'status', kicker: `YOUR MOVE · AGENT ${N(me)}`, title: me.coins >= 10 ? 'Ten tokens on the desk. You <em class="rd">must</em> stage a <em>COUP</em>.' : 'Choose an operation from your drawer.', body: 'Character operations are claims. Bluff if you dare.' };
      else spec = { mode: 'status', kicker: `AGENT ${N(t)} · ON THE MOVE`, title: wait('Planning an operation'), body: 'Watch the claims. You will get a chance to challenge or block.' };
      break;
    }
    case 'respond': {
      const can = alive && p.actor !== s.me && !passed;
      spec = { mode: 'intercept', kicker: `INTERCEPT · ${N(actor)} ON THE LINE`, title: claimTitle(actor, p.action, target),
        body: can ? `Do you believe the ${R(ACTS[p.action].role)} claim? Letting it pass is final for this window.` : passed ? 'You let it pass. ' + wait('Waiting on the other agents') : wait('The other agents are listening'),
        buttons: can ? [{ label: 'CHALLENGE', cmd: 'challenge', cls: 'red' }, { label: 'LET IT PASS', cmd: 'pass' }] : [] };
      break;
    }
    case 'block': {
      const def = ACTS[p.action], can = alive && p.actor !== s.me && !passed && (!def.target || p.target === s.me);
      const victim = p.target === s.me ? 'you' : `<em>${N(target)}</em>`;
      const what = p.action === 'aid' ? `<em>${N(actor)}</em> requests <em>FOREIGN AID</em> (+2).` : p.action === 'steal' ? `<em>${N(actor)}</em> moves to <em class="rd">STEAL</em> from ${victim}.` : `<em>${N(actor)}</em> has sent the <em class="rd">ASSASSIN</em> for ${victim}.`;
      spec = { mode: can ? 'block' : 'status', kicker: 'INTERCEPT · COUNTER-OPERATION', title: what,
        body: can ? 'Block it by claiming a character. Your claim can be challenged.' : passed ? 'You allowed it. ' + wait('Waiting on the others') : wait(p.action === 'aid' ? 'Any Duke on the line' : N(target) + ' considers a block'),
        buttons: can ? [...def.blockers.map((r) => ({ label: `BLOCK AS ${R(r)}`, cmd: 'block:' + r, cls: 'red' })), { label: 'ALLOW', cmd: 'pass' }] : [] };
      break;
    }
    case 'block-response': {
      const blocker = person(p.block.id), can = alive && p.block.id !== s.me && !passed;
      spec = { mode: 'intercept', kicker: 'INTERCEPT · COUNTER-OPERATION', title: `<em>${N(blocker)}</em> claims <em class="rd">${R(p.block.role)}</em> to block ${N(actor)}'s <em>${ACTS[p.action].n}</em>.`,
        body: can ? 'Challenge the block, or accept it and the operation fails.' : passed ? 'You accepted the block. ' + wait('Waiting on the others') : wait('The other agents weigh the block'),
        buttons: can ? [{ label: 'CHALLENGE BLOCK', cmd: 'challenge', cls: 'red' }, { label: 'ACCEPT BLOCK', cmd: 'pass' }] : [] };
      break;
    }
    case 'prove': {
      const c = p.challenge, mine = c.claimant === s.me;
      spec = { mode: 'prove', kicker: 'INTERROGATION', title: `<em>${N(person(c.challenger))}</em> challenges <em>${N(person(c.claimant))}</em>'s <em class="rd">${R(c.role)}</em>.`,
        body: mine ? (holds(me, c.role) ? `The lamp is on you. Click your ${R(c.role)} file to produce it, or concede and burn a file.` : `The lamp is on you. You hold no ${R(c.role)}. Concede and burn a file.`) : 'The lamp swings round. Produce the file or burn one.',
        buttons: mine ? [{ label: 'CONCEDE', cmd: 'concede', cls: 'red' }] : [] };
      break;
    }
    case 'loss':
      spec = s.loss.id === s.me
        ? { mode: 'loss', kicker: 'DIRECTIVE · LOSE INFLUENCE', title: 'Burn one of <em class="rd">your</em> files.', body: 'Click a dossier in your drawer to expose it.' }
        : { mode: 'status', kicker: 'DIRECTIVE', title: `<em>${N(person(s.loss.id))}</em> must burn a file.`, body: wait('Choosing which file to expose') };
      break;
    case 'exchange':
      spec = s.exchange
        ? { mode: 'loss', kicker: 'EXCHANGE · COURIER POUCH', title: 'Choose the files to <em>keep</em>.', body: 'The pouch is open on your desk.', buttons: [{ label: 'OPEN POUCH', cmd: 'pouch' }] }
        : { mode: 'status', kicker: 'EXCHANGE · COURIER POUCH', title: `<em>${N(actor)}</em> is exchanging files with the court.`, body: wait('Sorting the pouch') };
      break;
    case 'over': {
      const host = s.me === s.host;
      spec = { mode: 'status', kicker: 'CASE CLOSED', title: `<em>${N(person(s.winner))}</em> ${s.winner === s.me ? '(you) ' : ''}wins.`, body: host ? 'Open a new case to play again.' : 'Waiting for the host to open a new case.',
        buttons: host ? [{ label: 'OPEN A NEW CASE', cmd: 'restart', cls: 'red' }] : [] };
      break;
    }
    default: spec = { mode: 'status', kicker: 'BUREAU WIRE', title: wait('Waiting for the court') };
  }
  if (waiting.length && !waiting.includes(s.me) && s.phase !== 'over') {
    const count = Date.now() - nudgeAt < NUDGE_WINDOW && nudgeCount > 1 ? ` ×${nudgeCount}` : '';
    (spec.buttons ||= []).push({ label: `<span class="nudge">${BELL}NUDGE${count}</span>`, cmd: 'nudge' });
  }
  return spec;
}

function modalHTML() {
  if (view !== 'table') return '';
  if (s.phase === 'select' && !s.selected) return `<h2>TWO-PLAYER DRAFT</h2><p>Choose one opening file. Your second file is drawn from the court.</p>
    <div class="xpool">${ROLE_NAMES.map((r, i) => dossier(r, { i, cmd: 'select:' + r, label: 'Choose ' + r })).join('')}</div>`;
  if (s.phase === 'exchange' && s.exchange && !pouchClosed) {
    const n = s.exchange.count;
    return `<h2>EXCHANGE · COURIER POUCH</h2><p>Keep ${n} file${n > 1 ? 's' : ''}. The rest go back to the court.</p>
      <div class="xpool">${s.exchange.pool.map((r, i) => dossier(r, { i, cmd: 'keep:' + i, sel: keep.includes(i), label: 'Keep ' + r })).join('')}</div>
      <div class="mrow"><button class="pbtn" data-cmd="closemodal">LOOK AT THE BOARD</button><button class="pbtn red" data-cmd="keepdone" ${keep.length === n ? '' : 'disabled'}>SEAL ${n} FILE${n > 1 ? 'S' : ''}</button></div>`;
  }
  if (s.phase === 'over' && !overClosed) {
    const w = person(s.winner), host = s.me === s.host;
    return `<h2>CASE ${esc(s.code)}</h2><div class="big-stamp">CASE CLOSED</div>
      <p>${s.winner === s.me ? 'You outlasted the bureau. Every rival file is exposed.' : `Agent ${N(w)} is the last with a live file. Your cover is blown.`}</p>
      ${host ? '' : '<p>Waiting for the host to open a new case.</p>'}
      <div class="mrow"><button class="pbtn" data-cmd="closemodal">VIEW THE BOARD</button>${host ? '<button class="pbtn red" data-cmd="restart">OPEN A NEW CASE</button>' : ''}</div>`;
  }
  return '';
}

/* ---------- teletype ---------- */
const tape = { code: null, last: 0, gen: 0, chain: Promise.resolve(), fresh: true };
const ttyKind = (t) => /challenges|loses|exiled|concedes|fails/i.test(t) ? 'red' : /declares|claims|proves|block stands/i.test(t) ? 'navy' : /convenes|is ready|holds the last/i.test(t) ? 'rule' : '';
const stamp = (n) => { const m = 4 * 60 + 10 + n * 2; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}${String(m % 60).padStart(2, '0')}Z`; };
function ttyLine(text, kind, ts, typed) {
  const g = tape.gen;
  tape.chain = tape.chain.then(() => new Promise((done) => {
    const box = $('#tty');
    if (g !== tape.gen || !box) return done();
    const line = document.createElement('div');
    line.className = 'tty ' + kind;
    line.innerHTML = `<span class="ts">${ts}</span> <span class="tx"></span><span class="cur"></span>`;
    box.append(line);
    while (box.children.length > 60) box.firstChild.remove();
    const tx = $('.tx', line), m = $('#chatform');
    if (!typed || reduced()) { tx.textContent = text; $('.cur', line).remove(); return done(); }
    m?.classList.add('busy');
    let i = 0;
    const step = () => {
      if (g !== tape.gen) return done();
      i = Math.min(text.length, i + 2); tx.textContent = text.slice(0, i);
      if (i < text.length) setTimeout(step, 14); else { $('.cur', line)?.remove(); m?.classList.remove('busy'); done(); }
    };
    step();
  }));
}
function syncTape() {
  const maxN = s.log.at(-1)?.n ?? 0;
  if (tape.fresh || tape.code !== s.code || maxN < tape.last) {
    tape.gen++; tape.chain = Promise.resolve(); $('#tty').innerHTML = '';
    tape.code = s.code; tape.last = 0;
    ttyLine(`-- CASE ${s.code} OPENED --`, 'rule', stamp(0), false);
  }
  const typed = !tape.fresh;
  tape.fresh = false;
  for (const l of s.log.filter((x) => x.n > tape.last).slice(-40)) ttyLine(l.text, ttyKind(l.text), stamp(l.n), typed);
  tape.last = maxN;
}

/* ---------- effects: coins, red string, lamp ---------- */
function center(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function fly(fromEl, toEl, n) {
  if (reduced() || !n || !fromEl || !toEl) return;
  const a = center(fromEl), b = center(toEl);
  for (let k = 0; k < n; k++) {
    const c = document.createElement('span');
    c.className = 'can fly'; c.style.left = (a.x - 11) + 'px'; c.style.top = (a.y - 11) + 'px'; document.body.append(c);
    const mid = { x: (b.x - a.x) / 2, y: Math.min(0, b.y - a.y) / 2 - 50 };
    c.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${mid.x}px,${mid.y}px) scale(1.3) rotate(180deg)` }, { transform: `translate(${b.x - a.x}px,${b.y - a.y}px) scale(.9) rotate(360deg)` }],
      { duration: 650, delay: k * 110, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both' });
    setTimeout(() => c.remove(), 700 + k * 110);
  }
}
const coinEl = (id) => (id ? $(`[data-coins="${id}"]`) : $('#bank'));
const pinOf = (id) => (id === s.me ? $('#me .pushpin') : $(`.agent[data-pid="${id}"] .pushpin`));
let stringKey = null;
function drawString(a, b, key) {
  const ea = pinOf(a), eb = pinOf(b);
  if (!ea || !eb) return clearString();
  const pa = center(ea), pb = center(eb), path = $('#str-path');
  const sag = Math.max(pa.y, pb.y) + 60 + Math.abs(pa.x - pb.x) * .08;
  path.setAttribute('d', `M${pa.x} ${pa.y} Q${(pa.x + pb.x) / 2} ${sag} ${pb.x} ${pb.y}`);
  for (const [id, pt] of [['#str-a', pa], ['#str-b', pb]]) { const c = $(id); c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); c.setAttribute('r', 5); }
  path.setAttribute('opacity', 1);
  if (key !== stringKey && !reduced()) {
    const len = path.getTotalLength();
    path.style.strokeDasharray = len;
    path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 650, easing: 'ease-out' });
  }
  stringKey = key;
}
function clearString() {
  stringKey = null; $('#str-path').setAttribute('opacity', 0);
  $('#str-a').setAttribute('r', 0); $('#str-b').setAttribute('r', 0);
}
let lampFor = null;
function lampOn(id, animate) {
  const fx = $('#lampfx'), lamp = $('#lamp');
  const target = id === s.me ? $('#hand-cards') : agentEl(id);
  if (!target || !lamp) return;
  const o = center($('#lamp-origin')), t = center(target);
  const ang = Math.atan2(t.x - o.x, -(t.y - o.y)) * 180 / Math.PI;
  fx.style.setProperty('--lx', o.x + 'px'); fx.style.setProperty('--ly', o.y + 'px');
  if (animate) {
    fx.classList.add('snap'); fx.style.setProperty('--ang', (ang + (ang > 90 ? 75 : -75)) + 'deg');
    void fx.offsetWidth; fx.classList.remove('snap');
    requestAnimationFrame(() => fx.style.setProperty('--ang', ang + 'deg'));
  } else fx.style.setProperty('--ang', ang + 'deg');
  fx.classList.add('on');
  $('#lamp-shade').style.transform = `rotate(${ang - 150}deg)`;
  lamp.classList.add('lit');
  $$('.spot').forEach((e) => e !== target && e.classList.remove('spot'));
  target.classList.add('spot');
  lampFor = id;
}
function lampOff() {
  lampFor = null;
  $('#lampfx').classList.remove('on');
  $('#lamp')?.classList.remove('lit');
  const shade = $('#lamp-shade'); if (shade) shade.style.transform = '';
  $$('.spot').forEach((e) => e.classList.remove('spot'));
}
function effects(animate = true) {
  if (view !== 'table') { clearString(); lampOff(); return; }
  const p = s.pending;
  if (p?.target && s.phase !== 'turn' && s.phase !== 'over') drawString(p.actor, p.target, p.actor + '>' + p.target);
  else clearString();
  if (s.phase === 'prove') lampOn(p.challenge.claimant, animate && lampFor !== p.challenge.claimant);
  else if (lampFor) lampOff();
  if (animate) for (const [from, to, n] of flights) fly(coinEl(from), coinEl(to), Math.min(n, 4));
  flights = [];
}
addEventListener('resize', () => { if (s && view === 'table') effects(false); });

/* ---------- render ---------- */
function render() {
  if (!s) { renderHome(); effects(); $('#modal').classList.remove('show'); return; }
  if (s.phase === 'lobby') renderLobby(); else renderTable();
  const html = modalHTML();
  put($('#mbox'), html);
  $('#modal').classList.toggle('show', !!html);
  if (view === 'table') syncTape();
  effects();
}

/* ---------- commands ---------- */
async function enter(joining) {
  try {
    const name = $('#name').value.trim(), code = $('#code').value.trim().toUpperCase();
    if (!name) throw Error('Enter your codename first.');
    if (joining && !/^[A-Z]{4}$/.test(code)) throw Error('Use a four-letter case number.');
    connect(await post(joining ? '/api/' + code + '/join' : '/api/create', { name }));
  } catch (e) { toast(e.message); }
}
async function copyInvite() {
  const u = new URL(location.origin + location.pathname); u.searchParams.set('room', s.code);
  try { await navigator.clipboard.writeText(u.href); toast('Invite copied. Case ' + s.code + '.'); } catch { toast(u.href); }
}
function leave() {
  leaving = true; clearTimeout(reconnectT); ws?.close(); ws = null; s = null; prev = null; connState = 'OFFLINE'; view = null;
  render();
}
function command(c) {
  const i = c.indexOf(':'), k = i < 0 ? c : c.slice(0, i), v = i < 0 ? '' : c.slice(i + 1);
  switch (k) {
    case 'create': return enter(false);
    case 'join': return enter(true);
    case 'tab': return showEntryTab(v);
    case 'resume': return connect(seat);
    case 'rules': case 'settings': case 'legal': return $('#' + k).showModal();
    case 'copy': return copyInvite();
    case 'leave': return leave();
    case 'op':
      if (ACTS[v].target) { targeting = targeting === v ? null : v; return render(); }
      return send({ type: 'action', action: v });
    case 'target': return send({ type: 'action', action: targeting, target: v });
    case 'cancel': targeting = null; return render();
    case 'pass': case 'challenge': case 'concede': case 'start': case 'restart': return send({ type: k });
    case 'block': return send({ type: 'block', role: v });
    case 'lose': return send({ type: 'lose', index: Number(v) });
    case 'prove': provedIndex = Number(v); return send({ type: 'prove', index: Number(v) });
    case 'select': return send({ type: 'select', role: v });
    case 'keep': {
      const n = Number(v);
      if (keep.includes(n)) keep = keep.filter((x) => x !== n); else if (keep.length < s.exchange.count) keep = [...keep, n];
      return render();
    }
    case 'keepdone': return send({ type: 'exchange', keep: [...keep] });
    case 'pouch': pouchClosed = false; return render();
    case 'closemodal':
      if (s.phase === 'over') overClosed = true; else pouchClosed = true;
      return render();
    case 'nudge': {
      const now = Date.now();
      nudgeCount = now - nudgeAt < NUDGE_WINDOW ? nudgeCount + 1 : 1; nudgeAt = now;
      if (send({ type: 'nudge' })) { render(); setTimeout(() => s && render(), NUDGE_WINDOW + 50); }
      return;
    }
  }
}
document.addEventListener('click', (e) => {
  const close = e.target.closest('[data-close]');
  if (close) return close.closest('dialog').close();
  const t = e.target.closest('[data-cmd]');
  if (t && !t.disabled) command(t.dataset.cmd);
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'variant') send({ type: 'configure', variant: e.target.checked });
  if (e.target.id === 'reduce-motion') { document.body.classList.toggle('reduce-motion', e.target.checked); localStorage.setItem('coup-reduce-motion', String(e.target.checked)); }
  if (e.target.id === 'sound') { soundOn = e.target.checked; localStorage.setItem('coup-sound', soundOn ? 'on' : 'off'); }
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'chatform') return;
  e.preventDefault();
  const input = $('#chatinput');
  if (input.value.trim() && send({ type: 'chat', text: input.value })) input.value = '';
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'name') enter($('.etab.on')?.dataset.cmd === 'tab:join');
  if (e.target.id === 'code') enter(true);
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && targeting) { targeting = null; render(); } });

$('#manual').innerHTML = manualHTML();
const rm = localStorage.getItem('coup-reduce-motion') === 'true';
document.body.classList.toggle('reduce-motion', rm);
$('#reduce-motion').checked = rm;
$('#sound').checked = soundOn;
const bellVolume = $('#bell-volume'), bellKey = 'party-volume:coup';
const bellOutput = bellVolume.nextElementSibling;
function showBellVolume() {
  bellVolume.value = soundOn ? localStorage.getItem(bellKey) ?? '100' : '0';
  bellOutput.textContent = bellVolume.value + '%';
  bellVolume.setAttribute('aria-valuetext', bellOutput.textContent);
}
bellVolume.oninput = () => {
  const value = bellVolume.value;
  if (Number(value) > 0 && !soundOn) $('#sound').click();
  try { localStorage.setItem(bellKey, value); } catch {}
  window.dispatchEvent(new StorageEvent('storage', { key: bellKey, newValue: value }));
  showBellVolume();
};
new MutationObserver(showBellVolume).observe($('#settings'), { attributes: true, attributeFilter: ['open'] });
showBellVolume();
try { seat = JSON.parse(sessionStorage.getItem('coup-seat')); } catch { seat = null; }
render();
if (seat) post('/api/' + seat.code + '/resume', { token: seat.token }).then(connect).catch(() => { sessionStorage.removeItem('coup-seat'); seat = null; view = null; render(); });
