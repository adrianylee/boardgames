// Ticket to Ride table client: the Grand Tour Atlas look with the Departure Board palette and split-flap board.
// S is the server's latest per-player view. D is what the screen shows: a copy of S that new events advance
// one by one, so every move (bots included) animates. Rules come from rules.js; actions go over the socket.
import * as R from './rules.js';

const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f = (n) => Math.round(n * 10) / 10;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;

// Departure Board colours, pulled a touch towards the parchment so they read bright without glowing.
const CC = { purple: '#8E3A9D', white: '#FBF8EE', blue: '#0A68C0', yellow: '#F7BE26', orange: '#EE6E24', black: '#24211F', red: '#D9261C', green: '#07935C', gray: '#B4B0A6', loco: '#b08a3e' };
const PC = { red: '#D9261C', blue: '#0A68C0', green: '#07935C', yellow: '#F7BE26', black: '#24211F' };
const LOCO_BG = `linear-gradient(180deg,${CC.red} 0 25%,${CC.yellow} 25% 50%,${CC.green} 50% 75%,${CC.blue} 75%)`;
const CNAME = { purple: 'Purple', white: 'White', blue: 'Blue', yellow: 'Yellow', orange: 'Orange', black: 'Black', red: 'Red', green: 'Green', loco: 'Locomotive', gray: 'Gray' };
const DARK = new Set(['purple', 'blue', 'black', 'red', 'green']);
const INK = '#2b1d12';
const M = 46;
const NOTES = {
  europe: '45 carriages, 3 stations. Locomotives are wild; a face-up locomotive is your whole draw. Ferries need locomotives, tunnels may cost more. Doubles closed below 4 players. European Express +10.',
  nordic: '40 carriages, no stations. Locomotives only on ferries and tunnels; any 3 cards may stand in for a ferry locomotive. Murmansk–Lieksa takes 4 cards per missing colour. Doubles closed below 3 players. Globetrotter +10.',
};
const TITLES = { europe: ['Europa', 'Carte des Chemins de Fer'], nordic: ['Scandinavia', 'Charta Septentrionalis'] };
const SEAS = {
  europe: [['Oceanus Atlanticus', 46.5, -8.4, 1.1], ['Mare Mediterraneum', 38.6, 7.2, 1], ['Mare Balticum', 57.4, 19.6, .85], ['Pontus Euxinus', 43.1, 32, .85], ['Mare Germanicum', 55.2, 3.6, .8]],
  nordic: [['Mare Norvegicum', 66.6, 8.5, 1.1], ['Sinus Bothnicus', 62.3, 19.4, .8], ['Mare Balticum', 57.6, 19.6, .9], ['Skagerrak', 58.0, 9.3, .7], ['Mare Barentsianum', 70.4, 30.6, .8]],
};

let S = null, D = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true;
let queue = [], playing = false, lastNudge = 0, nudgeAt = 0, overShown = -1, heldCheer = null;
let soundOn = localStorage.getItem('ttr-sound') !== 'off';
let V = {}, builtMap = null;
// Screen-only state: selections, previews and what the event player has queued for the next render.
const U = {
  sel: null, preview: null, mode: null, selOpt: 0, keep: new Set(), keepKey: '', focus: null, hlCities: null,
  tunnelView: null, drawnClaims: new Set(), animClaims: false, newStation: null, dealt: new Set(), bump: new Set(), dispSeq: 0, waiting: false,
};
const params = new URLSearchParams(location.search);
let room = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
const seatKey = (c) => 'ttr-seat-' + c;
const svg = $('#map'), wrap = $('#mapwrap');

/* ---------------- connection ---------------- */
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || 'Something went wrong.');
  return j;
}
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, '', '/?room=' + j.code); connect(); }
function connect() {
  clearTimeout(retryT);
  if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; renderHead(); };
  sock.onmessage = (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.type === 'state') onState(m.state);
    else if (m.type === 'congrats') onCongrats(m);
    else if (m.type === 'error') { U.waiting = false; toast(esc(m.message), 'err'); if (S) render(); }
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p class="hint">This seat is open in another tab.</p><div class="btns" style="justify-content:center"><button class="wax" data-act="retake">Play here</button></div>`);
    if (e.code === 4002) { localStorage.removeItem(seatKey(room)); return openModal(`<h2>Removed</h2><p class="hint">The host removed you from this table.</p><div class="btns" style="justify-content:center"><a class="wax" href="/" style="text-decoration:none">Back to the start</a></div>`); }
    renderHead();
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (ws?.readyState === 1) ws.send('ping'); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) { ws.send(JSON.stringify(a)); return true; } toast('Reconnecting to the table…', 'err'); return false; };
// Game actions lock the controls until the server answers, so a double click never sends a move twice.
const act = (a) => { if (send(a)) { U.waiting = true; render(); } };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $('#home').hidden = false; $('#nameInput').value = localStorage.getItem('ttr-name') || ''; $('#codeInput').value = room; syncSeat();
}
const syncSeat = () => { $('#seatBtn').textContent = $('#codeInput').value.trim() ? 'Join the table' : 'Open a table'; };
$('#codeInput').oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); syncSeat(); };
$('#seatForm').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('#nameInput').value.trim(), code = $('#codeInput').value.trim();
  localStorage.setItem('ttr-name', name);
  try { enter(await post(code ? `/api/${code}/join` : '/api/create', { name })); } catch (err) { $('#homeErr').textContent = err.message; }
};

/* ---------------- sound ---------------- */
let actx = null;
function tone(fr, at = 0, dur = 0.2, type = 'sine', g = 0.07) {
  if (!soundOn) return;
  try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = fr; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {}
}
function noise(at, dur, g = 0.15, fr = 2000) {
  if (!soundOn) return;
  try { actx ??= new AudioContext(); const t = actx.currentTime + at, b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = b; fl.type = 'bandpass'; fl.frequency.value = fr; v.gain.value = g; s.connect(fl).connect(v).connect(actx.destination); s.start(t); } catch {}
}
const sfx = {
  card: () => noise(0, 0.14, 0.2, 2600),
  claim: (n) => { for (let i = 0; i < n; i++) { noise(i * 0.13, 0.08, 0.22, 900); tone(140, i * 0.13, 0.08, 'square', 0.03); } },
  station: () => { tone(220, 0, 0.25, 'triangle', 0.08); noise(0, 0.12, 0.2, 600); },
  flap: () => { for (let i = 0; i < 6; i++) tone(1900, i * 0.045, 0.03, 'square', 0.025); },
  turn: () => { tone(587, 0, 0.18, 'triangle'); tone(880, 0.12, 0.28, 'triangle'); },
  bell: () => [0, 0.22].forEach((a) => { tone(1318, a, 0.9, 'sine', 0.09); tone(2637, a, 0.5, 'sine', 0.03); }),
  fanfare: () => [523, 659, 784, 1047].forEach((fr, i) => tone(fr, i * 0.14, i === 3 ? 0.8 : 0.2, 'triangle', 0.08)),
};

/* ---------------- card art ---------------- */
function motif(t, brass) {
  const k = brass ? '#e2c27a' : INK, c = brass ? '#6e1b1f' : CC[t], hi = brass ? '#e2c27a' : '#fff6dc';
  const wheels = (xs) => xs.map(([x, r]) => `<circle cx="${x}" cy="29" r="${r}" fill="${brass ? '#6e1b1f' : '#4a3a2c'}" stroke="${k}" stroke-width=".9"/><circle cx="${x}" cy="29" r="1" fill="${hi}"/>`).join('');
  const chassis = `<rect x="5" y="24" width="50" height="2.6" fill="${k}"/><path d="M1.5 25h4M54.5 25h4" stroke="${k}" stroke-width="1.4"/>`;
  const rail = `<path d="M-2 33.4h64" stroke="${k}" stroke-width=".8"/>`;
  let b = '', w = [[13, 3.6], [21, 3.6], [39, 3.6], [47, 3.6]];
  switch (t) {
    case 'purple': b = `<path d="M5 9 Q30 2 55 9 L55 24 L5 24 Z" fill="${c}" stroke="${k}"/><path d="M4 9 Q30 1.6 56 9" fill="none" stroke="${k}" stroke-width="1.8"/>${[9, 17, 25, 33, 41].map((x) => `<rect x="${x}" y="11" width="5.5" height="6" rx="1" fill="${hi}" stroke="${k}" stroke-width=".6"/>`).join('')}<rect x="48" y="11" width="4" height="12" fill="none" stroke="${k}" stroke-width=".7"/><path d="M5 19.5h43" stroke="${k}" stroke-width=".5"/>`; break;
    case 'white': b = `<rect x="6" y="6" width="48" height="18" fill="${c}" stroke="${k}"/><path d="M5 6h50" stroke="${k}" stroke-width="2"/>${[12, 18, 24, 36, 42, 48].map((x) => `<path d="M${x} 7v16" stroke="${k}" stroke-width=".45"/>`).join('')}<rect x="26" y="8" width="8" height="15" fill="none" stroke="${k}" stroke-width=".9"/><circle cx="32.5" cy="15.5" r=".8" fill="${k}"/>`; break;
    case 'blue': b = `<rect x="12" y="20" width="36" height="4" fill="${k}"/><rect x="5" y="8" width="50" height="15" rx="7.5" fill="${c}" stroke="${k}"/><rect x="26" y="3.5" width="8" height="5" rx="1" fill="${c}" stroke="${k}" stroke-width=".9"/><path d="M17 8.5v14M43 8.5v14" stroke="${k}" stroke-width=".8"/><path d="M9 12.5 Q30 9.5 51 12.5" stroke="${hi}" stroke-width="1.2" fill="none" opacity=".55"/>`; break;
    case 'yellow': b = `<rect x="6" y="5" width="48" height="19" fill="${c}" stroke="${k}"/><path d="M5 5h50" stroke="${k}" stroke-width="2"/><rect x="23" y="7" width="14" height="16" fill="none" stroke="${k}" stroke-width=".9"/><path d="M23 7l14 16M37 7l-14 16" stroke="${k}" stroke-width=".7"/><path d="M8 9h12M8 13h12M8 17h12M40 9h12M40 13h12M40 17h12" stroke="${k}" stroke-width=".35"/>`; break;
    case 'orange': b = `<path d="M5 7 L55 7 L49 23 L11 23 Z" fill="${c}" stroke="${k}"/>${[15, 23, 31, 39, 47].map((x) => `<path d="M${x} 7.5v15" stroke="${k}" stroke-width=".55"/>`).join('')}<path d="M5 7h50" stroke="${k}" stroke-width="1.8"/>`; w = [[15, 3.6], [23, 3.6], [37, 3.6], [45, 3.6]]; break;
    case 'black': b = `<path d="M7 12 q3 -6 7 -2 q3 -5 7 -1 q4 -6 8 0 q4 -5 8 -1 q4 -5 7 1 q3 -3 7 3" fill="${brass ? '#6e1b1f' : '#5a554d'}" stroke="${k}" stroke-width=".8"/><rect x="6" y="12" width="48" height="12" fill="${c}" stroke="${k}"/>${[14, 22, 30, 38, 46].map((x) => `<path d="M${x} 12.5v11" stroke="${brass ? k : '#8a8174'}" stroke-width=".6"/>`).join('')}`; break;
    case 'red': b = `<rect x="22" y="3" width="16" height="7" fill="${c}" stroke="${k}"/><path d="M20 3h20" stroke="${k}" stroke-width="1.6"/><rect x="25" y="4.5" width="4" height="3.5" fill="${hi}"/><rect x="31" y="4.5" width="4" height="3.5" fill="${hi}"/><rect x="8" y="10" width="44" height="14" fill="${c}" stroke="${k}"/><path d="M6 10h48" stroke="${k}" stroke-width="1.8"/><rect x="14" y="13" width="5" height="5" fill="${hi}" stroke="${k}" stroke-width=".5"/><rect x="41" y="13" width="5" height="5" fill="${hi}" stroke="${k}" stroke-width=".5"/><rect x="27" y="12.5" width="6" height="11" fill="none" stroke="${k}" stroke-width=".8"/><path d="M4 15v9M56 15v9M4 15h4M52 15h4" stroke="${k}" stroke-width=".8"/>`; w = [[16, 3.6], [44, 3.6]]; break;
    case 'green': b = `${[0, 1, 2].map((j) => `<rect x="${7 + j * 2}" y="${16.5 - j * 4.6}" width="${46 - j * 4}" height="5" rx="2.5" fill="${brass ? '#6e1b1f' : '#9b7448'}" stroke="${k}" stroke-width=".7"/>`).join('')}<path d="M8 7v15M52 7v15M24 9v13M36 9v13" stroke="${k}" stroke-width="1.1"/><rect x="5" y="21.5" width="50" height="3" fill="${c}" stroke="${k}" stroke-width=".8"/>`; break;
    case 'loco': {
      const boiler = brass ? '#6e1b1f' : '#2e2a27', cab = brass ? '#6e1b1f' : CC.red;
      b = `<circle cx="20" cy="-2" r="3" fill="${brass ? k : '#cfc4ae'}" opacity=".6"/><circle cx="14" cy="-5" r="4.2" fill="${brass ? k : '#cfc4ae'}" opacity=".42"/><circle cx="7" cy="-6" r="3.4" fill="${brass ? k : '#cfc4ae'}" opacity=".28"/>
        <rect x="16" y="1" width="5" height="9" fill="${boiler}" stroke="${k}" stroke-width=".8"/><path d="M14.5 1h8" stroke="${k}" stroke-width="2"/>
        <rect x="8" y="10" width="33" height="12" rx="5.5" fill="${boiler}" stroke="${k}"/><path d="M12 14h27" stroke="#d8b468" stroke-width="1.1"/>
        <rect x="27" y="6" width="5.5" height="5" rx="2.2" fill="#b08a3e" stroke="${k}" stroke-width=".7"/>
        <rect x="39" y="5" width="15" height="19" fill="${cab}" stroke="${k}"/><path d="M37 4.4h19" stroke="${k}" stroke-width="2"/><rect x="42" y="8" width="8" height="6" fill="${hi}" stroke="${k}" stroke-width=".6"/>
        <path d="M1.5 26.5 L8 17 L8 26.5 Z" fill="${cab}" stroke="${k}" stroke-width=".8"/><rect x="4.5" y="11" width="3.4" height="4.6" fill="#d8b468" stroke="${k}" stroke-width=".6"/>
        <path d="M13 29 L37 29" stroke="${k}" stroke-width="1.4"/>`;
      w = [[13, 3], [25, 4.6], [36.5, 4.6], [48, 3]]; break;
    }
  }
  return rail + b + chassis + wheels(w);
}
const CARD_CACHE = {};
function cardSVG(t) {
  if (CARD_CACHE[t]) return CARD_CACHE[t];
  const isL = t === 'loco', frame = isL ? 'url(#locoG)' : CC[t], tc = DARK.has(t) || isL ? '#fbf3dc' : INK;
  const hatch = [0, 1, 2, 3, 4].map((i) => `<path d="M10 ${20 + i * 2.6}h44" stroke="${INK}" stroke-width=".25" opacity="${.5 - i * .09}"/>`).join('');
  const ground = [0, 1, 2, 3].map((i) => `<path d="M10 ${62 + i * 2.6}h44" stroke="${INK}" stroke-width=".3" opacity="${.25 + i * .1}" stroke-dasharray="${2 + i} ${1.5}"/>`).join('');
  // The locomotive keeps the Departure Board's four bands, with its name on a dark ribbon so it stays legible.
  const label = isL ? `<rect x="10" y="5.6" width="44" height="9" rx="1.5" fill="${INK}" opacity=".78"/>` : '';
  CARD_CACHE[t] = `<svg viewBox="0 0 64 92" class="cs" xmlns="http://www.w3.org/2000/svg">
    <rect x=".75" y=".75" width="62.5" height="90.5" rx="5" fill="#f3e8cc" stroke="${INK}" stroke-width="1.5"/>
    <rect x="3.6" y="3.6" width="56.8" height="84.8" rx="3" fill="${frame}"/>
    <rect x="3.6" y="3.6" width="56.8" height="84.8" rx="3" fill="none" stroke="${INK}" stroke-width=".6"/>
    <rect x="7.5" y="16" width="49" height="60" rx="2" fill="#f6eed6" stroke="${INK}" stroke-width=".7"/>
    <rect x="9" y="17.5" width="46" height="57" rx="1.4" fill="none" stroke="${INK}" stroke-width=".35"/>
    ${hatch}${ground}${label}
    <g transform="translate(8,32) scale(.8)">${motif(t)}</g>
    <text x="32" y="12.4" text-anchor="middle" font-family="IM Fell English SC, Georgia, serif" font-size="${isL ? 7.2 : 8}" fill="${tc}" letter-spacing=".4">${CNAME[t]}</text>
    ${isL ? `<rect x="22" y="79" width="20" height="6.6" rx="1.5" fill="${INK}" opacity=".78"/>` : ''}
    <path d="M22 82.3h20" stroke="${tc}" stroke-width=".5"/><path d="M32 79.6l2.6 2.7 -2.6 2.7 -2.6 -2.7z" fill="${tc}"/>
    <circle cx="18" cy="82.3" r="1" fill="${tc}"/><circle cx="46" cy="82.3" r="1" fill="${tc}"/>
  </svg>`;
  return CARD_CACHE[t];
}
const BACK = `<svg viewBox="0 0 64 92" class="cs" xmlns="http://www.w3.org/2000/svg">
  <rect x=".75" y=".75" width="62.5" height="90.5" rx="5" fill="#6e1b1f" stroke="${INK}" stroke-width="1.5"/>
  <rect x="4" y="4" width="56" height="84" rx="3" fill="url(#loz)" stroke="#d9b66a" stroke-width=".8"/>
  <rect x="6.5" y="6.5" width="51" height="79" rx="2" fill="none" stroke="#d9b66a" stroke-width=".4"/>
  <ellipse cx="32" cy="45" rx="19" ry="23" fill="#5a1418" stroke="#d9b66a" stroke-width="1"/>
  <ellipse cx="32" cy="45" rx="16.5" ry="20.5" fill="none" stroke="#d9b66a" stroke-width=".4"/>
  <g transform="translate(18.5,34) scale(.45)">${motif('loco', true)}</g>
  <text x="32" y="58" text-anchor="middle" font-family="IM Fell English SC, Georgia, serif" font-size="5.4" fill="#e2c27a" letter-spacing=".5">Grand Tour</text>
</svg>`;
function sealSVG(text, sub) {
  const pts = [];
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, r = 44 + (i % 2 ? 2.6 : -1.2) + Math.sin(i * 2.7) * 1.4; pts.push(`${f(50 + Math.cos(a) * r)},${f(50 + Math.sin(a) * r)}`); }
  return `<svg viewBox="0 0 100 100" class="seal"><path d="M${pts.join('L')}Z" fill="url(#waxG)" stroke="#3d0b0e" stroke-width="1.2"/>
    <circle cx="50" cy="50" r="33" fill="none" stroke="#e7b9a0" stroke-width="1.2" opacity=".55"/><circle cx="50" cy="50" r="29" fill="none" stroke="#3d0b0e" stroke-width=".8" opacity=".6"/>
    <text x="50" y="${sub ? 55 : 62}" text-anchor="middle" font-family="IM Fell English, Georgia, serif" font-size="${text.length > 3 ? 20 : 34}" fill="#f4dcc0">${text}</text>
    ${sub ? `<text x="50" y="71" text-anchor="middle" font-family="IM Fell English SC, Georgia, serif" font-size="10" fill="#f4dcc0" letter-spacing="1">${sub}</text>` : ''}</svg>`;
}
const STATION = (c) => `<svg viewBox="-10 -12 20 18"><path d="M-8 5 L-8 -3 L0 -10 L8 -3 L8 5 Z" fill="${c}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><path d="M-9.5 -2.4 L0 -11 L9.5 -2.4" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/><rect x="-2" y="-1" width="4" height="6" fill="#f3e3b8" stroke="${INK}" stroke-width=".7"/><rect x="4.4" y="-8.5" width="2.2" height="4" fill="${INK}"/></svg>`;
const ICON = {
  train: `<svg viewBox="0 0 26 22"><rect x="2" y="3" width="22" height="13" rx="2" fill="currentColor"/><circle cx="7" cy="18.5" r="2.6" fill="currentColor"/><circle cx="19" cy="18.5" r="2.6" fill="currentColor"/><rect x="5" y="6" width="16" height="4" fill="#efe1bd"/></svg>`,
  card: `<svg viewBox="0 0 26 22"><rect x="4" y="2" width="12" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="2" transform="rotate(-12 10 10)"/><rect x="10" y="3" width="12" height="17" rx="2" fill="currentColor"/></svg>`,
  ticket: `<svg viewBox="0 0 26 22"><path d="M2 4h22v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4z" fill="currentColor"/><path d="M17 5v12" stroke="#efe1bd" stroke-width="1.4" stroke-dasharray="2 1.5"/></svg>`,
  station: `<svg viewBox="0 0 26 22"><path d="M4 20V9l9-7 9 7v11z" fill="currentColor"/><rect x="11" y="13" width="4" height="7" fill="#efe1bd"/></svg>`,
  link: `<svg viewBox="0 0 20 20"><path d="M8 12l4-4M7 9l-2 2a3 3 0 0 0 4 4l2-2M13 11l2-2a3 3 0 0 0-4-4L9 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  sound: `<svg viewBox="0 0 20 20"><path d="M3 8h3l5-4v12l-5-4H3z" fill="currentColor"/><path d="M14 6c1.6 1.6 1.6 6.4 0 8" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  book: `<svg viewBox="0 0 20 20"><path d="M3 4h5a2 2 0 0 1 2 2v10a2 2 0 0 0-2-2H3zM17 4h-5a2 2 0 0 0-2 2v10a2 2 0 0 1 2-2h5z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  scroll: `<svg viewBox="0 0 20 20"><path d="M5 3h10v12a2 2 0 0 1-2 2H4a2 2 0 0 0 2-2zM8 7h5M8 10h5M8 13h3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`,
  clock: `<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="#FFD200" stroke-width="2.2"/><path d="M10 5v5l3.5 2" stroke="#FFD200" stroke-width="2.2" fill="none"/></svg>`,
};
const carIcon = (c) => `<svg class="pcar" viewBox="0 0 34 16"><rect x="1" y="1" width="32" height="11" rx="2" fill="${c}" stroke="${INK}" stroke-width="1.2"/><rect x="4" y="3.4" width="26" height="3" fill="#f3e3b8" opacity=".75"/><circle cx="8" cy="13" r="2.4" fill="${INK}"/><circle cx="26" cy="13" r="2.4" fill="${INK}"/></svg>`;
const TIXSTACK = `<svg viewBox="0 0 46 34"><g transform="rotate(-8 23 17)"><path d="M3 7h40v7a3 3 0 0 0 0 6v7H3v-7a3 3 0 0 0 0-6z" fill="#cfdbe3" stroke="${INK}"/></g><g transform="rotate(4 23 17)"><path d="M3 7h40v7a3 3 0 0 0 0 6v7H3v-7a3 3 0 0 0 0-6z" fill="#f4e7c6" stroke="${INK}"/><path d="M33 8v18" stroke="${INK}" stroke-width=".8" stroke-dasharray="2 1.5"/><path d="M8 13h20M8 18h14" stroke="${INK}" stroke-width="1.2"/></g></svg>`;
const SATCHEL = (n) => `<svg viewBox="0 0 120 92">
  ${Array.from({ length: Math.min(n, 5) }, (_, i) => `<rect x="${30 + i * 12}" y="${10 - (i % 2) * 4}" width="30" height="26" rx="1" fill="${i % 2 ? '#efe0b7' : '#f4e7c6'}" stroke="${INK}" transform="rotate(${-10 + i * 6} ${45 + i * 12} 30)"/>`).join('')}
  <path d="M30 30 Q60 -6 90 30" fill="none" stroke="#3a2414" stroke-width="5"/>
  <path d="M10 30 h100 l-6 56 a4 4 0 0 1 -4 4 h-80 a4 4 0 0 1 -4 -4 z" fill="#7a4a28" stroke="#2b1d12" stroke-width="2"/>
  <path d="M14 36 h92" stroke="#5a3418" stroke-width="1.2" stroke-dasharray="3 2"/>
  <path d="M8 28 h104 v18 q-52 18 -104 0 z" fill="#8c5a32" stroke="#2b1d12" stroke-width="2"/>
  <path d="M12 32 h96" stroke="#5a3418" stroke-width="1" stroke-dasharray="3 2"/>
  <rect x="51" y="44" width="18" height="15" rx="2" fill="#d8b468" stroke="#2b1d12" stroke-width="1.5"/><rect x="56" y="48" width="8" height="7" fill="#7a4a28" stroke="#2b1d12"/>
  <text x="60" y="80" text-anchor="middle" font-family="IM Fell English SC, Georgia, serif" font-size="13" fill="#f1dfae">Keep · ${n}</text></svg>`;

/* ---------------- map building ---------------- */
const MAP = () => R.MAPS[D.map];
const RULES = () => R.MAPS[D.map].rules;
function lsq(pairs) { const n = pairs.length; let sx = 0, sy = 0, sxx = 0, sxy = 0; for (const [x, y] of pairs) { sx += x; sy += y; sxx += x * x; sxy += x * y; } const a = (n * sxy - sx * sy) / (n * sxx - sx * sx); return { a, b: (sy - a * sx) / n }; }
function findSpot(w, h, pts, avoid, bias) {
  let best = null;
  for (let y = h / 2 + 4; y <= V.H - h / 2 - 4; y += 14) for (let x = w / 2 + 4; x <= V.W - w / 2 - 4; x += 14) {
    if (avoid.some((a) => Math.abs(a.x - x) < (a.w + w) / 2 + 20 && Math.abs(a.y - y) < (a.h + h) / 2 + 20)) continue;
    let m = 1e9;
    for (const p of pts) { const dx = Math.max(Math.abs(p.x - x) - w / 2, 0), dy = Math.max(Math.abs(p.y - y) - h / 2, 0); const d = dx * dx + dy * dy; if (d < m) m = d; }
    const s = Math.sqrt(m) - bias(x, y);
    if (!best || s > best.s) best = { x, y, w, h, s };
  }
  return best;
}
function buildMap() {
  const m = MAP(), H = 1000, W = Math.round(1000 * m.aspect);
  V = { W, H, pos: {}, geo: {}, id: m.id };
  const cs = Object.values(m.cities);
  for (const c of cs) V.pos[c.id] = { x: c.x * W, y: c.y * H };
  const fx = lsq(cs.map((c) => [c.lon, c.x * W])), fy = lsq(cs.map((c) => [c.lat, c.y * H]));
  V.proj = (lat, lon) => ({ x: fx.a * lon + fx.b, y: fy.a * lat + fy.b });
  V.unlat = (y) => (y - fy.b) / fy.a; V.unlon = (x) => (x - fx.b) / fx.a;
  for (const r of m.routes) {
    const A = V.pos[r.a], B = V.pos[r.b], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
    const ux = dx / d, uy = dy / d, nx = -uy, ny = ux, off = r.lane * 10.5, mg = Math.min(14, d * .16);
    const slot = (d - 2 * mg) / r.len, w = Math.max(4, slot - 2.6), ang = Math.atan2(dy, dx) * 180 / Math.PI;
    const sp = []; for (let i = 0; i < r.len; i++) { const t = mg + slot * (i + .5); sp.push({ x: A.x + ux * t + nx * off, y: A.y + uy * t + ny * off }); }
    V.geo[r.id] = { sp, w, ang, d, ux, uy, nx, ny, mg, A: { x: A.x + nx * off, y: A.y + ny * off }, B: { x: B.x + nx * off, y: B.y + ny * off }, mid: { x: (A.x + B.x) / 2 + nx * off, y: (A.y + B.y) / 2 + ny * off } };
  }
  const obst = [...Object.values(V.pos)];
  for (const r of m.routes) for (const p of V.geo[r.id].sp) obst.push(p);
  const cart = findSpot(310, 118, obst, [], (x, y) => y * .03 + x * .01);
  const comp = findSpot(150, 150, obst, [cart], () => 0);
  svg.setAttribute('viewBox', `${-M} ${-M} ${W + 2 * M} ${H + 2 * M}`);
  svg.innerHTML = defsSVG() + seaSVG() + graticuleSVG() + landSVG() + paperSVG() + mountainsSVG() + seaLabelsSVG() + compassSVG(comp) + cartoucheSVG(cart) + frameSVG()
    + `<rect id="veil" x="${-M}" y="${-M}" width="${W + 2 * M}" height="${H + 2 * M}" fill="#8d8473"/>`
    + `<g id="routes">${m.routes.map(routeSVG).join('')}</g><g id="cars"></g><g id="cities">${cs.map(citySVG).join('')}</g><g id="stations"></g><g id="hl"></g><g id="fx"></g>`;
  U.drawnClaims = new Set();
  builtMap = m.id;
  layout();
}
function defsSVG() {
  return `<defs>
  <pattern id="waves" width="34" height="8" patternUnits="userSpaceOnUse"><path d="M0 4 q4.25 -2.6 8.5 0 t8.5 0 t8.5 0 t8.5 0" fill="none" stroke="#5e4a2e" stroke-width=".7" opacity=".42"/></pattern>
  <filter id="landF" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceGraphic" stdDeviation="13" result="b"/>
    <feColorMatrix in="b" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  12 0 0 0 -5" result="m"/>
    <feMorphology in="m" operator="dilate" radius="2.2" result="d1"/><feComposite in="d1" in2="m" operator="out" result="coast"/>
    <feMorphology in="m" operator="dilate" radius="8" result="d2"/><feMorphology in="m" operator="dilate" radius="9.2" result="d2b"/><feComposite in="d2b" in2="d2" operator="out" result="w1"/>
    <feMorphology in="m" operator="dilate" radius="15" result="d3"/><feMorphology in="m" operator="dilate" radius="16" result="d3b"/><feComposite in="d3b" in2="d3" operator="out" result="w2"/>
    <feMorphology in="m" operator="dilate" radius="22" result="d4"/><feMorphology in="m" operator="dilate" radius="22.8" result="d4b"/><feComposite in="d4b" in2="d4" operator="out" result="w3"/>
    <feFlood flood-color="#efe0b9"/><feComposite in2="m" operator="in" result="landFill"/>
    <feFlood flood-color="#2b1d12"/><feComposite in2="coast" operator="in" result="coastInk"/>
    <feFlood flood-color="#4f3b24" flood-opacity=".55"/><feComposite in2="w1" operator="in" result="w1i"/>
    <feFlood flood-color="#4f3b24" flood-opacity=".35"/><feComposite in2="w2" operator="in" result="w2i"/>
    <feFlood flood-color="#4f3b24" flood-opacity=".2"/><feComposite in2="w3" operator="in" result="w3i"/>
    <feMerge><feMergeNode in="w3i"/><feMergeNode in="w2i"/><feMergeNode in="w1i"/><feMergeNode in="landFill"/><feMergeNode in="coastInk"/></feMerge>
  </filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .25  0 0 0 0 .16  0 0 0 0 .08  0 0 0 -1.1 .9"/></filter>
  <filter id="mottle" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .3  0 0 0 0 .12  0 0 0 .9 -.35"/></filter>
  <radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#5a3c1c" stop-opacity="0"/><stop offset="1" stop-color="#5a3c1c" stop-opacity=".45"/></radialGradient>
  <clipPath id="inner"><rect x="${-M + 20}" y="${-M + 20}" width="${V.W + 2 * M - 40}" height="${V.H + 2 * M - 40}"/></clipPath>
  </defs>`;
}
function seaSVG() { return `<rect x="${-M}" y="${-M}" width="${V.W + 2 * M}" height="${V.H + 2 * M}" fill="#d6c49a"/><rect x="${-M}" y="${-M}" width="${V.W + 2 * M}" height="${V.H + 2 * M}" fill="url(#waves)"/>`; }
function landSVG() {
  const m = MAP(); let s = `<g filter="url(#landF)" clip-path="url(#inner)"><rect x="${-M}" y="${-M}" width="${V.W + 2 * M}" height="${V.H + 2 * M}" fill="#000"/>`;
  for (const r of m.routes) if (!r.ferry) { const A = V.pos[r.a], B = V.pos[r.b]; s += `<line x1="${f(A.x)}" y1="${f(A.y)}" x2="${f(B.x)}" y2="${f(B.y)}" stroke="#fff" stroke-width="34" stroke-linecap="round"/>`; }
  for (const p of Object.values(V.pos)) s += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="40" fill="#fff"/>`;
  for (const [id, p] of Object.entries(V.pos)) {
    const nb = [...new Set(m.routes.filter((r) => !r.ferry && (r.a === id || r.b === id)).map((r) => (r.a === id ? r.b : r.a)))]
      .map((o) => ({ o, a: Math.atan2(V.pos[o].y - p.y, V.pos[o].x - p.x) })).sort((x, y) => x.a - y.a);
    for (let i = 0; i < nb.length && nb.length > 1; i++) {
      const u = nb[i], w = nb[(i + 1) % nb.length]; let da = w.a - u.a; if (da <= 0) da += Math.PI * 2;
      if (da > Math.PI * .8) continue;
      const P = V.pos[u.o], Q = V.pos[w.o];
      s += `<path d="M${f(p.x)} ${f(p.y)}L${f(P.x)} ${f(P.y)}L${f(Q.x)} ${f(Q.y)}Z" fill="#fff"/>`;
    }
  }
  for (const r of m.routes) if (r.ferry) {
    const A = V.pos[r.a], B = V.pos[r.b], t0 = .3, t1 = .7;
    s += `<line x1="${f(A.x + (B.x - A.x) * t0)}" y1="${f(A.y + (B.y - A.y) * t0)}" x2="${f(A.x + (B.x - A.x) * t1)}" y2="${f(A.y + (B.y - A.y) * t1)}" stroke="#000" stroke-width="16" stroke-linecap="round"/>`;
  }
  return s + '</g>';
}
function paperSVG() {
  const r = `x="${-M}" y="${-M}" width="${V.W + 2 * M}" height="${V.H + 2 * M}"`;
  return `<rect ${r} filter="url(#mottle)" opacity=".5" pointer-events="none"/><rect ${r} filter="url(#grain)" opacity=".35" pointer-events="none"/><rect ${r} fill="url(#vig)" pointer-events="none"/>`;
}
function graticuleSVG() {
  const latTop = V.unlat(-M), latBot = V.unlat(V.H + M), lonL = V.unlon(-M), lonR = V.unlon(V.W + M);
  let s = '<g clip-path="url(#inner)" stroke="#4f3b24" stroke-width=".8" stroke-dasharray="1 5" opacity=".7" fill="none">';
  for (let la = Math.ceil(latBot / 5) * 5; la <= latTop; la += 5) { const y = V.proj(la, 0).y; s += `<path d="M${-M} ${f(y)}H${V.W + M}"/>`; }
  for (let lo = Math.ceil(lonL / 5) * 5; lo <= lonR; lo += 5) { const x = V.proj(0, lo).x; s += `<path d="M${f(x)} ${-M}V${V.H + M}"/>`; }
  return s + '</g>';
}
function frameSVG() {
  const x0 = -M + 6, y0 = -M + 6, w = V.W + 2 * M - 12, h = V.H + 2 * M - 12, bw = 9;
  let s = `<g pointer-events="none"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="none" stroke="${INK}" stroke-width="2.4"/>
    <rect x="${x0 + bw}" y="${y0 + bw}" width="${w - 2 * bw}" height="${h - 2 * bw}" fill="none" stroke="${INK}" stroke-width="1.1"/>
    <rect x="${x0 + bw + 4}" y="${y0 + bw + 4}" width="${w - 2 * bw - 8}" height="${h - 2 * bw - 8}" fill="none" stroke="${INK}" stroke-width=".5"/>`;
  const latTop = V.unlat(y0 + bw), latBot = V.unlat(y0 + h - bw), lonL = V.unlon(x0 + bw), lonR = V.unlon(x0 + w - bw);
  for (let la = Math.floor(latBot); la < latTop; la++) {
    if (la % 2) continue;
    const ya = Math.max(y0 + bw, Math.min(y0 + h - bw, V.proj(la + 1, 0).y)), yb = Math.max(y0 + bw, Math.min(y0 + h - bw, V.proj(la, 0).y));
    s += `<rect x="${x0 + 2.5}" y="${f(ya)}" width="${bw - 5}" height="${f(yb - ya)}" fill="${INK}"/><rect x="${x0 + w - bw + 2.5}" y="${f(ya)}" width="${bw - 5}" height="${f(yb - ya)}" fill="${INK}"/>`;
  }
  for (let lo = Math.floor(lonL); lo < lonR; lo++) {
    if (lo % 2) continue;
    const xa = Math.max(x0 + bw, Math.min(x0 + w - bw, V.proj(0, lo).x)), xb = Math.max(x0 + bw, Math.min(x0 + w - bw, V.proj(0, lo + 1).x));
    s += `<rect x="${f(xa)}" y="${y0 + 2.5}" width="${f(xb - xa)}" height="${bw - 5}" fill="${INK}"/><rect x="${f(xa)}" y="${y0 + h - bw + 2.5}" width="${f(xb - xa)}" height="${bw - 5}" fill="${INK}"/>`;
  }
  for (let la = Math.ceil(latBot / 5) * 5; la <= latTop; la += 5) { const y = V.proj(la, 0).y; if (y < y0 + 30 || y > y0 + h - 30) continue; s += `<text x="${x0 + bw + 7}" y="${f(y - 3)}" font-family="IM Fell English, serif" font-size="13" fill="${INK}" opacity=".8">${la}°</text>`; }
  for (let lo = Math.ceil(lonL / 5) * 5; lo <= lonR; lo += 5) { const x = V.proj(0, lo).x; if (x < x0 + 40 || x > x0 + w - 40) continue; s += `<text x="${f(x + 3)}" y="${y0 + h - bw - 7}" font-family="IM Fell English, serif" font-size="13" fill="${INK}" opacity=".8">${Math.abs(lo)}°${lo < 0 ? 'W' : 'E'}</text>`; }
  return s + '</g>';
}
function mountainsSVG() {
  let s = '<g fill="none" stroke="#4f3b24" stroke-width="1.2" stroke-linejoin="round" opacity=".75" pointer-events="none">';
  for (const r of MAP().routes) {
    if (!r.tunnel || (r.twin && r.lane > 0)) continue;
    const g = V.geo[r.id], side = r.twin ? -1 : 1;
    for (const k of [-1, 1]) {
      if (g.d < 90 && k === 1) continue;
      const t = g.d < 90 ? .5 : .5 + k * .22, cx = g.A.x + (g.B.x - g.A.x) * t + g.nx * side * (r.twin ? 30 : 21), cy = g.A.y + (g.B.y - g.A.y) * t + g.ny * side * (r.twin ? 30 : 21);
      s += `<g transform="translate(${f(cx)},${f(cy)})"><path d="M-13 6 L-5 -7 L0 -1 L5 -9 L14 6"/><path d="M-5 -7 L-3 6 M5 -9 L3 6 M7 -5 L9 6 M-7 -3 L-8 6" stroke-width=".6"/><path d="M-16 6h32" stroke-width=".7"/></g>`;
    }
  }
  return s + '</g>';
}
function seaLabelsSVG() {
  return '<g pointer-events="none">' + SEAS[MAP().id].map(([t, la, lo, sc]) => { const p = V.proj(la, lo); return `<text x="${f(p.x)}" y="${f(p.y)}" text-anchor="middle" font-family="IM Fell English, serif" font-style="italic" font-size="${f(22 * sc)}" letter-spacing="${f(5 * sc)}" fill="#4f3b24" opacity=".62">${t}</text>`; }).join('') + '</g>';
}
function compassSVG(c) {
  if (!c) return '';
  const Rr = 62; let s = `<g transform="translate(${c.x},${c.y})" pointer-events="none" opacity=".92">
    <circle r="${Rr + 8}" fill="#efe0b9" opacity=".55"/><circle r="${Rr + 6}" fill="none" stroke="${INK}" stroke-width=".8"/><circle r="${Rr + 2}" fill="none" stroke="${INK}" stroke-width="2"/><circle r="${Rr - 6}" fill="none" stroke="${INK}" stroke-width=".6"/>`;
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, r1 = i % 8 ? Rr - 2 : Rr - 6; s += `<path d="M${f(Math.cos(a) * r1)} ${f(Math.sin(a) * r1)}L${f(Math.cos(a) * (Rr + 2))} ${f(Math.sin(a) * (Rr + 2))}" stroke="${INK}" stroke-width="${i % 8 ? .5 : 1.2}"/>`; }
  const point = (deg, L, wd, col) => {
    const a = (deg - 90) * Math.PI / 180, tx = Math.cos(a) * L, ty = Math.sin(a) * L, px = Math.cos(a + Math.PI / 2) * wd, py = Math.sin(a + Math.PI / 2) * wd;
    return `<path d="M0 0L${f(tx)} ${f(ty)}L${f(px)} ${f(py)}Z" fill="${col}" stroke="${INK}" stroke-width=".7"/><path d="M0 0L${f(tx)} ${f(ty)}L${f(-px)} ${f(-py)}Z" fill="#f3e6c3" stroke="${INK}" stroke-width=".7"/>`;
  };
  for (let i = 0; i < 8; i++) s += point(i * 45 + 22.5, Rr * .55, 6, '#a8823a');
  for (let i = 0; i < 4; i++) s += point(i * 90 + 45, Rr * .72, 8, '#7a1f22');
  for (let i = 0; i < 4; i++) s += point(i * 90, Rr * .98, 10, INK);
  s += `<circle r="6" fill="#d8b468" stroke="${INK}"/><circle r="2" fill="${INK}"/>
    <path d="M0 ${-Rr - 26} q-7 6 -3 13 q-5 -1 -7 3 q5 0 8 3 L0 ${-Rr - 5} L2 ${-Rr - 7} q3 -3 8 -3 q-2 -4 -7 -3 q4 -7 -3 -13z" fill="#7a1f22" stroke="${INK}" stroke-width=".8"/>
    <text y="${Rr + 26}" text-anchor="middle" font-family="IM Fell English SC, serif" font-size="16" fill="${INK}">Meridies</text></g>`;
  return s;
}
function cartoucheSVG(c) {
  if (!c) return '';
  const [title, sub] = TITLES[MAP().id], w = c.w, h = c.h;
  const curl = (sx) => `<path d="M${sx * (w / 2)} ${-h / 2 + 10} c${sx * 18} -4 ${sx * 26} 10 ${sx * 16} 20 c${-sx * 8} 8 ${-sx * 18} 0 ${-sx * 12} -8 c${sx * 4} -5 ${sx * 10} -2 ${sx * 8} 2" fill="none" stroke="${INK}" stroke-width="1.6"/>
    <path d="M${sx * (w / 2)} ${h / 2 - 10} c${sx * 18} 4 ${sx * 26} -10 ${sx * 16} -20 c${-sx * 8} -8 ${-sx * 18} 0 ${-sx * 12} 8 c${sx * 4} 5 ${sx * 10} 2 ${sx * 8} -2" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
  return `<g transform="translate(${c.x},${c.y})" pointer-events="none">
    <rect x="${-w / 2 + 4}" y="${-h / 2 + 5}" width="${w}" height="${h}" fill="#4f3b24" opacity=".25"/>
    <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="#f4e7c6" stroke="${INK}" stroke-width="2"/>
    <rect x="${-w / 2 + 6}" y="${-h / 2 + 6}" width="${w - 12}" height="${h - 12}" fill="none" stroke="${INK}" stroke-width=".8"/>
    ${curl(1)}${curl(-1)}
    <path d="M-34 ${-h / 2} q34 -22 68 0" fill="#f4e7c6" stroke="${INK}" stroke-width="1.6"/><circle cx="0" cy="${-h / 2 - 6}" r="4" fill="#7a1f22" stroke="${INK}"/>
    <text y="-6" text-anchor="middle" font-family="IM Fell English SC, serif" font-size="46" letter-spacing="4" fill="${INK}">${title}</text>
    <path d="M-110 8h90M20 8h90" stroke="${INK}" stroke-width=".8"/><path d="M0 2l6 6-6 6-6-6z" fill="#a8823a" stroke="${INK}" stroke-width=".7"/>
    <text y="32" text-anchor="middle" font-family="IM Fell English, serif" font-style="italic" font-size="17" fill="#7a1f22">${sub}</text>
    <text y="${h / 2 - 12}" text-anchor="middle" font-family="IM Fell English SC, serif" font-size="11" letter-spacing="2" fill="${INK}" opacity=".8">A Grand Tour Atlas · MDCCCCXII</text></g>`;
}
function routeSVG(r) {
  const g = V.geo[r.id], fill = CC[r.color];
  const locoIdx = new Set(); for (let k = 0; k < r.ferry; k++) locoIdx.add(Math.min(r.len - 1, Math.round((k + .5) * r.len / r.ferry - .5)));
  let s = `<g class="route${r.tunnel ? ' tunnel' : ''}${r.ferry ? ' ferry' : ''}" data-r="${r.id}">`;
  g.sp.forEach((p, i) => {
    s += `<g transform="translate(${f(p.x)},${f(p.y)}) rotate(${f(g.ang)})"><rect class="sp" x="${f(-g.w / 2)}" y="-6.5" width="${f(g.w)}" height="13" rx="2.6" fill="${fill}"/>`;
    if (locoIdx.has(i)) s += `<use href="#gLoco" transform="scale(${f(Math.min(.95, (g.w - 2) / 20))})"/>`;
    s += '</g>';
  });
  if (r.tunnel) for (const [pt, dir] of [[g.A, 1], [g.B, -1]]) {
    const t = g.mg - 1.5, x = pt.x + g.ux * t * dir, y = pt.y + g.uy * t * dir, a = g.ang + (dir > 0 ? 90 : -90);
    s += `<path transform="translate(${f(x)},${f(y)}) rotate(${f(a)})" d="M-7 2 L-7 -2 A7 7 0 0 1 7 -2 L7 2" fill="#2b1d12" stroke="#2b1d12" stroke-width="1.2" pointer-events="none"/>`;
  }
  if (r.any4) s += `<g transform="translate(${f(g.mid.x + g.nx * 20)},${f(g.mid.y + g.ny * 20)})" pointer-events="none"><circle r="11" fill="#f4e7c6" stroke="${INK}" stroke-width="1.4"/><text y="4.5" text-anchor="middle" font-family="IM Fell English, serif" font-size="13" fill="#7a1f22">4:1</text></g>`;
  s += `<line class="hit" x1="${f(g.A.x + g.ux * g.mg)}" y1="${f(g.A.y + g.uy * g.mg)}" x2="${f(g.B.x - g.ux * g.mg)}" y2="${f(g.B.y - g.uy * g.mg)}"/></g>`;
  return s;
}
function citySVG(c) {
  const p = V.pos[c.id];
  const dirs = MAP().routes.filter((r) => r.a === c.id || r.b === c.id).map((r) => { const o = V.pos[r.a === c.id ? r.b : r.a]; return Math.atan2(o.y - p.y, o.x - p.x); });
  const cands = [-90, 0, 180, 90, -45, -135, 45, 135].map((d) => d * Math.PI / 180);
  let best = cands[0], bs = -1;
  cands.forEach((a, i) => { let m = Math.PI; for (const d of dirs) { let df = Math.abs(a - d) % (2 * Math.PI); if (df > Math.PI) df = 2 * Math.PI - df; m = Math.min(m, df); } const s = m - i * .03; if (s > bs) { bs = s; best = a; } });
  const cx = Math.cos(best), cy = Math.sin(best), lx = p.x + cx * 14, ly = p.y + cy * 15 + (cy > .3 ? 11 : cy < -.3 ? -1 : 5);
  const anchor = cx > .3 ? 'start' : cx < -.3 ? 'end' : 'middle';
  return `<g class="city" data-c="${esc(c.id)}" transform="translate(${f(p.x)},${f(p.y)})"><circle class="hitc" r="14"/><circle class="ring" r="7.6"/><circle class="dot2" r="2.8"/></g>
    <text class="citylab" data-c="${esc(c.id)}" x="${f(lx)}" y="${f(ly)}" text-anchor="${anchor}">${esc(c.name)}</text>`;
}
function layout() {
  if (!V.W || $('#app').hidden) return;
  const r = wrap.getBoundingClientRect(), vw = V.W + 2 * M, vh = V.H + 2 * M;
  const sc = Math.min((r.width - 20) / vw, (r.height - 20) / vh);
  svg.style.width = Math.max(10, Math.floor(vw * sc)) + 'px'; svg.style.height = Math.max(10, Math.floor(vh * sc)) + 'px';
}

/* ---------------- helpers ---------------- */
const route = (id) => MAP().routeById[id];
const you = () => S.you;
const dme = () => D.players[S.you];
const pname = (i) => (i === S.you ? 'You' : esc(S.players[i]?.name ?? '?'));
const pcol = (i) => PC[D.players[i]?.color] || '#a8823a';
const inGame = (ph) => ['idle', 'tunnel', 'tickets'].includes(ph);
const myTurn = () => !playing && !U.waiting && inGame(S.phase) && S.turn === S.you;
const typeText = (r) => (r.any4 ? 'route (4 cards per missing colour)' : r.tunnel ? 'tunnel' : r.ferry ? `ferry, ${r.ferry} locomotive${r.ferry > 1 ? 's' : ''}` : 'route');
const costCount = (cost) => R.CARD_TYPES.reduce((s, c) => s + (cost?.[c] || 0), 0);
function chips(cost) {
  return '<span class="chips">' + R.CARD_TYPES.filter((t) => cost[t]).map((t) => `<span class="chip${t === 'loco' ? ' loco' : ''}" style="--c:${CC[t]}" title="${CNAME[t]}"><i></i>${cost[t]}</span>`).join('') + '</span>';
}
function toast(msg, kind = '', t = 2.8) {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.innerHTML = msg; el.style.setProperty('--t', t + 's');
  $('#toasts').prepend(el); setTimeout(() => el.remove(), (t + .5) * 1000);
}
function svgToWrap(x, y) { const pt = svg.createSVGPoint(); pt.x = x; pt.y = y; const s = pt.matrixTransform(svg.getScreenCTM()), r = wrap.getBoundingClientRect(); return { x: s.x - r.left, y: s.y - r.top }; }
function clientToSvg(x, y) { const pt = svg.createSVGPoint(); pt.x = x; pt.y = y; return pt.matrixTransform(svg.getScreenCTM().inverse()); }
function cityAt(x, y) {
  const p = clientToSvg(x, y); let best = null, bd = 30;
  for (const [id, c] of Object.entries(V.pos)) { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; best = id; } }
  return best;
}
function openModal(html) { $('#modalCard').innerHTML = html; $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; }
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
function copyInvite(btn) {
  const url = `${location.origin}/?room=${S.code}`, old = btn.innerHTML;
  navigator.clipboard?.writeText(url).then(() => { btn.textContent = 'Link copied'; setTimeout(() => (btn.innerHTML = old), 1400); }, () => toast(esc(url)));
}

/* ---------------- journal lines from events ---------------- */
function lineOf(e) {
  const nm = e.player !== undefined ? pname(e.player) : '', r = e.route && route(e.route), cn = (c) => CNAME[c]?.toLowerCase() ?? c;
  switch (e.type) {
    case 'start': return `A new journey across ${MAP().name}`;
    case 'draw': return e.source === 'face' ? `${nm} took a face-up ${cn(e.card)}` : e.card ? `You drew a ${cn(e.card)} from the deck` : `${nm} drew blind from the deck`;
    case 'faceReset': return 'Three locomotives face up: the market is swept and redealt';
    case 'shuffle': return 'Discards shuffled into a fresh deck';
    case 'claim': return `${nm} laid ${esc(r.a)} – ${esc(r.b)} (+${e.pts})`;
    case 'tunnelReveal': return `${nm} bored the ${esc(r.a)} – ${esc(r.b)} tunnel: ${e.extra} extra`;
    case 'tunnelFail': return `${nm} withdrew from the ${esc(r.a)} – ${esc(r.b)} tunnel`;
    case 'station': return `${nm} raised a station at ${esc(e.city)}`;
    case 'ticketsOffer': return `${nm} drew ${plural(e.count, 'destination ticket')}`;
    case 'ticketsKept': return `${nm} kept ${plural(e.count, 'ticket')}`;
    case 'ticketDone': return e.ticket ? `Ticket fulfilled: ${esc(e.ticket.a)} – ${esc(e.ticket.b)} (${e.ticket.pts})` : null;
    case 'lastRound': return `${nm} ${e.player === S.you ? 'are' : 'is'} down to the last carriages: final round`;
    case 'gameOver': return 'The journey ends at the terminus';
    default: return null;
  }
}

/* ---------------- state + event playback ---------------- */
const snap = () => structuredClone(S);
function onState(next) {
  const prev = S; S = next; U.waiting = false;
  showScreen();
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  const wasFirst = first; first = false;
  const restart = evs.some((e) => e.type === 'start');
  if (wasFirst || !D || S.phase === 'lobby' || restart || evs.length > 40 || prev.players.length !== S.players.length || prev.map !== S.map) {
    queue = []; D = snap(); U.dispSeq = S.seq; U.animClaims = false;
    if (restart || S.phase === 'lobby') resetTable();
    if (S.phase !== 'lobby' && builtMap !== S.map) buildMap();
    render();
    if (restart && !wasFirst) { sfx.flap(); U.dealt = new Set([0, 1, 2, 3, 4]); renderMarket(); }
    if (S.phase === 'over' && overShown !== S.games) { overShown = S.games; setTimeout(showOver, 300); }
  } else if (evs.length) { queue.push(...evs); pump(); }
  else if (!playing) { D = snap(); render(); }
  else render();
  const nid = S.nudge?.id ?? 0;
  if (!wasFirst && nid > lastNudge && S.nudge) {
    nudgeAt = Date.now(); setTimeout(() => S && renderManifest(), 1600);
    if (S.nudge.to === S.you) {
      sfx.bell(); toast(`<b>${esc(S.players[S.nudge.from]?.name ?? 'Someone')}</b> nudged you${S.nudge.count > 1 ? ` ×${S.nudge.count}` : ''}. It's your move!`, 'big', 3.4);
      const g = $('#app'); g.classList.remove('shake'); void g.offsetWidth; g.classList.add('shake');
    }
  }
  lastNudge = nid;
}
function resetTable() {
  closeSlip(); $('#tunnel')?.remove(); U.tunnelView = null; U.mode = null; $('#over').hidden = true;
  $('#cars') && ($('#cars').innerHTML = ''); U.drawnClaims = new Set(); setFocus(null);
}
async function pump() {
  if (playing) return;
  playing = true; render();
  while (queue.length) { const e = queue.shift(); await step(e); U.dispSeq = Math.max(U.dispSeq, e.seq); }
  D = snap(); U.dispSeq = S.seq; playing = false; U.animClaims = false; render();
  if (S.phase === 'over' && overShown !== S.games) {
    overShown = S.games; sfx.fanfare();
    celebrate({ seed: 1, ribbons: true });
    setTimeout(showOver, 1200);
  }
  if (heldCheer) { const m = heldCheer; heldCheer = null; setTimeout(() => onCongrats(m), 1500); }
}
async function step(e) {
  const fast = REDUCED || document.hidden || queue.length > 10;
  const pl = D.players[e.player], mine = e.player === S.you, wait = (ms) => sleep(fast ? 15 : ms);
  switch (e.type) {
    case 'draw': {
      const from = e.source === 'face' ? document.querySelector(`.mc[data-slot="${e.slot}"]`) : $('#deck');
      const rect = from?.getBoundingClientRect();
      pl.cards++; if (mine && e.card) pl.hand[e.card]++;
      if (e.source === 'face') D.faceUp[e.slot] = null; else D.deck = Math.max(0, D.deck - 1);
      D.drawn++; D.turn = e.player;
      render(); sfx.card();
      if (!fast && rect) flyCard(e.player, e.card, e.source === 'face' || (mine && e.card), rect);
      await wait(mine ? 560 : 460); break;
    }
    case 'refill': D.faceUp[e.slot] = e.card; if (e.card) D.deck = Math.max(0, D.deck - 1); U.dealt.add(e.slot); renderMarket(); await wait(220); break;
    case 'faceReset': {
      const deckR = $('#deck')?.getBoundingClientRect();
      if (!fast && deckR) [...document.querySelectorAll('.mc[data-slot]')].forEach((el, i) => { const r = el.getBoundingClientRect(); fly(el.innerHTML, r, { left: deckR.left + 30, top: deckR.top - 160, width: r.width * .7, height: r.height * .7 }, i * 60, true); });
      D.faceUp = [...e.cards]; [0, 1, 2, 3, 4].forEach((i) => U.dealt.add(i));
      await wait(500); renderMarket(); toast('Three locomotives turned face up. The market is swept and redealt.', 'big', 3); await wait(500); break;
    }
    case 'shuffle': D.deck = e.deck; D.discard = 0; render(); await wait(200); break;
    case 'claim': {
      const r = route(e.route);
      D.claims[e.route] = e.player; pl.trains -= r.len; pl.score += e.pts; pl.cards -= costCount(e.cost); D.drawn = 0;
      if (mine && pl.hand) for (const c of R.CARD_TYPES) pl.hand[c] -= e.cost[c] || 0;
      U.animClaims = !fast; U.bump.add(e.player); render();
      if (!fast) { popPoints(e.route, e.pts, e.player); sfx.claim(r.len); }
      const tv = U.tunnelView;
      if (tv && tv.route === e.route) { tv.done = 'built'; settleTunnel(); }
      await wait(r.len * 130 + 450); break;
    }
    case 'tunnelReveal': {
      U.tunnelView = { ...e, color: tunnelColour(e), shown: false };
      D.phase = 'tunnel'; render(); sfx.flap();
      await wait(2300); break;
    }
    case 'tunnelFail': if (U.tunnelView?.route === e.route) { U.tunnelView.done = 'fail'; settleTunnel(); } await wait(500); break;
    case 'station': {
      D.stations[e.city] = e.player; pl.stationsLeft--; pl.cards -= costCount(e.cost);
      if (mine && pl.hand) for (const c of R.CARD_TYPES) pl.hand[c] -= e.cost[c] || 0;
      U.newStation = fast ? null : e.city; U.bump.add(e.player); render(); if (!fast) sfx.station();
      await wait(700); break;
    }
    case 'ticketsOffer': D.ticketDeck = Math.max(0, D.ticketDeck - e.count); render(); await wait(250); break;
    case 'ticketsKept': pl.ticketCount += e.count; U.bump.add(e.player); render(); await wait(250); break;
    case 'ticketDone': if (e.ticket) { toast(`Ticket fulfilled: <b>${esc(e.ticket.a)} – ${esc(e.ticket.b)}</b>, worth ${e.ticket.pts}`); sfx.flap(); } await wait(200); break;
    case 'turn': D.turn = e.player; D.drawn = 0; D.phase = 'idle'; render(); if (mine && !fast) sfx.turn(); await wait(150); break;
    case 'lastRound': toast(`Final round. ${e.player === S.you ? 'You have' : esc(S.players[e.player].name) + ' has'} two or fewer carriages left.`, 'big', 3.6); await wait(500); break;
    case 'gameOver': D.phase = 'over'; D.scores = e.scores; render(); await wait(200); break;
    default: render();
  }
}
// The colour the tunnel is being paid in decides which revealed cards matched. The server only keeps it while the
// tunnel waits, so fall back to the claim that followed (or locomotives alone when no claim did).
function tunnelColour(e) {
  if (S.pending && S.pending.route === e.route) return S.pending.opt.color;
  const c = S.events.find((x) => x.seq > e.seq && x.type === 'claim' && x.route === e.route);
  if (c) return R.COLORS.find((k) => c.cost[k]) || 'loco';
  return 'loco';
}

/* ---------------- render ---------------- */
function showScreen() {
  const lobby = S.phase === 'lobby';
  $('#home').hidden = true; $('#lobby').hidden = !lobby;
  const was = $('#app').hidden; $('#app').hidden = lobby;
  if (was && !lobby) requestAnimationFrame(() => { layout(); renderHand(); });
}
function render() {
  if (!S || !D) return;
  if (S.phase === 'lobby') return renderLobby();
  if (builtMap !== D.map) buildMap();
  renderHead(); renderManifest(); renderTray(); renderMapDyn(); renderPlaque(); renderChooser(); renderBoard(); renderJournal();
  svg.classList.toggle('stationMode', U.mode === 'station');
  if (U.tunnelView && !U.tunnelView.shown) showTunnel();
  if (!playing) {
    if (S.phase === 'tunnel' && S.pending && !U.tunnelView) { U.tunnelView = { player: S.turn, ...S.pending, color: S.pending.opt.color, shown: false, still: true }; showTunnel(); }
    else if (U.tunnelView && !U.tunnelView.done && S.phase !== 'tunnel') { U.tunnelView.done = 'gone'; settleTunnel(); }
    else if (U.tunnelView?.shown && !U.tunnelView.done) refreshTunnelButtons();
  }
  if (U.focus) applyFocus();
  // The host seat moves when the host leaves, and the certificate's host buttons must follow it.
  if (S.phase === 'over' && !$('#over').hidden && $('#over').dataset.host !== String(S.isHost)) showOver();
}
function renderHead() {
  if (!S || S.phase === 'lobby') return;
  const m = R.MAPS[S.map], online = ws?.readyState === 1;
  $('#sideHead').innerHTML = `<span class="dot${online ? '' : ' off'}" title="${online ? 'Connected' : 'Reconnecting'}"></span>
    <span class="ttl">${esc(m.name)} <small>· ${esc(S.code)}${online ? '' : ' · reconnecting'}</small></span>
    <button class="ib" data-act="copy" title="Copy the invite link">${ICON.link}</button>
    ${S.phase === 'over' ? `<button class="ib" data-act="results" title="Final scores">${ICON.scroll}</button>` : ''}
    <button class="ib" data-act="rules" title="Rules">${ICON.book}</button>
    <button class="ib${soundOn ? '' : ' off'}" data-act="sound" data-party-setting="Sound" aria-pressed="${soundOn}" title="Sound ${soundOn ? 'on' : 'off'}">${ICON.sound}</button>`;
}
// Who the table waits on, for the nudge button: in setup the first human still choosing, else the player to move.
function awaited() {
  if (S.phase === 'setup') { const i = S.players.findIndex((p) => p.choosing && !p.bot); return i; }
  return inGame(S.phase) && !S.players[S.turn].bot ? S.turn : -1;
}
function renderManifest() {
  const rules = RULES(), nd = S.nudge, mineN = nd && nd.from === S.you && Date.now() - nudgeAt < 1500, wait = awaited();
  const cur = inGame(D.phase) || playing ? D.turn : -1;
  $('#manifest').innerHTML = `<div class="mh"><span>Passenger Manifest</span><small>points</small></div>` + D.players.map((p, i) => {
    const sp = S.players[i] ?? p, canNudge = wait === i && i !== S.you && !playing;
    return `<div class="mrow${cur === i && D.phase !== 'over' && D.phase !== 'setup' ? ' cur' : ''}${U.bump.has(i) ? ' bump' : ''}" data-p="${i}">
    ${carIcon(pcol(i))}<div class="pn"><span class="dot${sp.online ? '' : ' off'}"></span>${esc(sp.name)}${i === S.you ? ' <em>(you)</em>' : ''}${sp.bot ? ' <span class="badge bot">bot</span>' : ''}${S.phase === 'setup' && sp.choosing ? ' <em>choosing</em>' : ''}</div>
    <div class="psc">${canNudge ? `<button class="nudge" data-act="nudge">Nudge${mineN && nd.count > 1 ? ` ×${nd.count}` : ''}</button>` : ''}${p.score}</div>
    <div class="pst"><span title="Carriages left">${ICON.train}${p.trains}</span><span title="Cards in hand">${ICON.card}${p.cards}</span><span title="Tickets${sp.ticketsDone != null ? `, ${sp.ticketsDone} done` : ''}">${ICON.ticket}${p.ticketCount}</span>${rules.stations ? `<span title="Stations left">${ICON.station}${p.stationsLeft}</span>` : ''}</div></div>`;
  }).join('');
  U.bump.clear();
}
function renderPlaque() {
  let t;
  const ph = playing ? D.phase : S.phase, ti = playing ? D.turn : S.turn, p = S.players[ti], nm = esc(p?.name ?? ''), rules = RULES();
  const meOffer = S.players[S.you]?.offer;
  if (ph === 'setup') t = meOffer ? `Choose your starting tickets: keep at least <b>${rules.keep}</b>` : `Waiting for <b>${S.players.filter((q) => q.choosing).map((q) => esc(q.name)).join(', ')}</b> to choose tickets`;
  else if (ph === 'over') t = 'Terminus. The journey is over';
  else if (ti !== S.you) t = ph === 'tunnel' ? `<b>${nm}</b> is boring a tunnel` : ph === 'tickets' ? `<b>${nm}</b> is reading tickets` : `<b>${nm}</b> is travelling${D.drawn ? ' (second card)' : ''}`;
  else if (playing || U.waiting) t = 'The conductor is checking…';
  else if (ph === 'tunnel') t = 'Your tunnel: <b>pay the extra</b> or withdraw';
  else if (ph === 'tickets') t = 'Choose new tickets: keep at least <b>1</b>';
  else if (U.mode === 'station') t = 'Choose a city for your station (Esc to cancel)';
  else if (S.drawn) t = rules.faceUpLocoLimit ? 'Draw one more card (not a face-up locomotive)' : 'Draw one more card';
  else t = '<b>Your move:</b> draw two cards, lay a route, take tickets' + (rules.stations && S.players[S.you].stationsLeft ? ' or raise a station' : '');
  if (S.finalTurnsLeft !== null && ph !== 'over') t += `<span class="final">· Final round (${plural(S.finalTurnsLeft, 'turn')} left)</span>`;
  $('#plaque').innerHTML = t;
}
function cardW() { const m = document.querySelector('.mc'); return m ? { cw: m.offsetWidth, ch: m.offsetHeight } : { cw: 60, ch: 86 }; }
function renderHand() {
  if (!D || S.you < 0) return;
  const h = dme().hand, types = R.CARD_TYPES.filter((t) => h[t] > 0), box = $('#hand'), bw = box.clientWidth, { cw } = cardW(), n = types.length;
  const stepX = n > 1 ? Math.min(cw * .9, (bw - cw - 24) / (n - 1)) : 0, total = cw + stepX * (n - 1), x0 = Math.max(0, (bw - total) / 2);
  box.innerHTML = types.map((t, i) => { const k = i - (n - 1) / 2; return `<div class="hc${h[t] > 1 ? ' stack' : ''}${h[t] > 2 ? ' stack3' : ''}" data-color="${t}" style="--x:${f(x0 + stepX * i)}px;--r:${f(k * 3)}deg;--y:${f(k * k * 1.3)}px;z-index:${i + 1}" title="${h[t]} × ${CNAME[t]}">${cardSVG(t)}<span class="cnt">${h[t]}</span><span class="cost"></span></div>`; }).join('') || '<div class="empty">Your hand is empty</div>';
  $('#handLbl').innerHTML = `Your Hand <small>${R.handCount(h)} cards · ${dme().trains} carriages</small>`;
  applyPreview();
}
function applyPreview() {
  const cost = U.preview;
  document.querySelectorAll('.hc').forEach((el) => { const n = cost ? cost[el.dataset.color] : 0; el.classList.toggle('pay', !!n); el.querySelector('.cost').textContent = n ? '−' + n : ''; });
}
function renderMarket() {
  const rules = RULES(), barredLoco = rules.faceUpLocoLimit && D.drawn === 1;
  $('#market').innerHTML = D.faceUp.map((c, i) => `<button class="mc${c === 'loco' && barredLoco ? ' barred' : ''}${c ? '' : ' gone'}${U.dealt.has(i) && c ? ' deal' : ''}" data-slot="${i}" style="--i:0" title="${c ? CNAME[c] : 'empty'}">${c ? cardSVG(c) : ''}</button>`).join('')
    + `<button class="mc deck" id="deck" title="Draw blind from the deck">${D.deck ? BACK : ''}<span class="dcnt">${D.deck}</span></button>`;
  $('#mcap').innerHTML = rules.faceUpLocoLimit
    ? (barredLoco ? '<b>Second card:</b> face-up locomotives are barred' : 'A face-up locomotive is your <b>whole</b> draw')
    : 'Locomotives: <b>ferries and tunnels only</b>';
  U.dealt.clear();
}
function renderTray() {
  renderMarket(); renderHand();
  const rules = RULES(), me = dme(), n = rules.stations - me.stationsLeft + 1;
  $('#actions').innerHTML = `<div class="lbl">Other Business</div>
    <button class="tixbtn" id="tixBtn" ${myTurn() && S.phase === 'idle' && !S.drawn && D.ticketDeck ? '' : 'disabled'}>${TIXSTACK}<span>Draw Tickets<small>take 3, keep at least 1 · ${D.ticketDeck} left</small></span></button>
    <div class="stbox">${rules.stations ? `<div class="sl"><span>Stations</span><small>${me.stationsLeft ? `next costs ${plural(n, 'card')} · drag to a city` : 'all raised'}</small></div>
      <div class="tokens">${Array.from({ length: rules.stations }, (_, i) => `<div class="token${i >= me.stationsLeft ? ' used' : ''}" data-tok="${i}">${STATION(pcol(S.you))}</div>`).join('')}</div>`
      : '<div class="sl"><span>Stations</span></div><div class="none">The Nordic map has no stations.</div>'}</div>`;
}
function carsSVG(r, pi, anim) {
  const g = V.geo[r.id], c = pcol(pi), nw = Math.max(1, Math.floor((g.w - 4) / 5));
  return g.sp.map((p, i) => `<g transform="translate(${f(p.x)},${f(p.y)}) rotate(${f(g.ang)})"><g class="car${anim ? ' roll' : ''}" style="animation-delay:${i * 130}ms">
    <rect x="${f(-g.w / 2 + .3)}" y="-7.2" width="${f(g.w - .6)}" height="14.4" rx="2.2" fill="${c}" stroke="#140c06" stroke-width="1.4"/>
    ${Array.from({ length: nw }, (_, k) => `<rect x="${f(-g.w / 2 + 2.5 + k * (g.w - 5) / nw)}" y="-4.6" width="${f((g.w - 5) / nw - 1.2)}" height="3.6" rx=".6" fill="#f3e3b8" opacity=".8"/>`).join('')}
    <path d="M${f(-g.w / 2 + 1.5)} 2.2H${f(g.w / 2 - 1.5)}" stroke="#140c06" stroke-width=".7" opacity=".6"/>
    <circle cx="${f(-g.w / 2 + 4)}" cy="4.6" r="1.7" fill="#140c06"/><circle cx="${f(g.w / 2 - 4)}" cy="4.6" r="1.7" fill="#140c06"/></g></g>`).join('');
}
function renderMapDyn() {
  const cars = $('#cars');
  if (!cars) return;
  if ([...U.drawnClaims].some((rid) => D.claims[rid] === undefined)) { cars.innerHTML = ''; U.drawnClaims = new Set(); }
  for (const [rid, pi] of Object.entries(D.claims)) {
    if (U.drawnClaims.has(rid)) continue;
    U.drawnClaims.add(rid);
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'carg'); g.dataset.r = rid;
    g.innerHTML = carsSVG(route(rid), pi, U.animClaims); cars.appendChild(g);
    if (U.animClaims) { const re = svg.querySelector(`.route[data-r="${rid}"]`); re.classList.remove('flash'); void re.getBBox(); re.classList.add('flash'); }
  }
  for (const r of MAP().routes) {
    const el = svg.querySelector(`.route[data-r="${r.id}"]`), st = D.claims[r.id] === undefined && R.routeState(D, r, S.you);
    el.classList.toggle('closed', st === 'closed'); el.classList.toggle('sel', U.sel === r.id);
  }
  $('#stations').innerHTML = Object.entries(D.stations).map(([c, pi]) => { const p = V.pos[c]; return `<g transform="translate(${f(p.x + 12)},${f(p.y - 10)}) scale(1.45)"><g class="stn${U.newStation === c ? ' drop' : ''}"><path d="M-9 6 L-9 -3 L0 -11 L9 -3 L9 6 Z" fill="${pcol(pi)}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><path d="M-11 -2 L0 -12.5 L11 -2" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><rect x="-2.4" y="-1" width="4.8" height="7" fill="#f3e3b8" stroke="${INK}" stroke-width=".8"/></g></g>`; }).join('');
  U.newStation = null;
}
function renderJournal() {
  const lines = S.events.filter((e) => e.seq <= U.dispSeq).map((e) => [lineOf(e), e.player]).filter(([l]) => l).reverse().slice(0, 40);
  $('#lines').innerHTML = lines.map(([l, p]) => `<div><i style="background:${p === undefined ? '#a8823a' : pcol(p)}"></i><span>${l}</span></div>`).join('');
}
function popPoints(rid, pts, player) {
  const r = route(rid), g = V.geo[rid];
  const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  t.setAttribute('x', f(g.mid.x)); t.setAttribute('y', f(g.mid.y - 14)); t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', 'pop');
  t.style.animationDelay = (r.len * 130 + 200) + 'ms'; t.style.fill = pcol(player); t.textContent = '+' + pts;
  $('#fx').appendChild(t); setTimeout(() => t.remove(), r.len * 130 + 2200);
}
function flyCard(player, card, faceShown, rect) {
  const { ch, cw } = cardW();
  let to;
  if (player === S.you) { const el = document.querySelector(`.hc[data-color="${card}"]`); to = el?.getBoundingClientRect(); if (el) setTimeout(() => el.classList.add('got'), 600); }
  else { const el = document.querySelector(`.mrow[data-p="${player}"]`); const r = el?.getBoundingClientRect(); if (r) to = { left: r.left + 4, top: r.top + 2, width: cw * .4, height: ch * .4 }; }
  if (to) fly(faceShown && card ? cardSVG(card) : BACK, rect, to);
}
function fly(html, from, to, delay = 0, fade = false) {
  const el = document.createElement('div'); el.className = 'flyer'; el.innerHTML = html;
  Object.assign(el.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px', transformOrigin: '0 0' });
  document.body.appendChild(el);
  const dx = to.left - from.left, dy = to.top - from.top, sx = to.width / from.width;
  el.animate([
    { transform: 'translate(0,0) rotate(0) scale(1)', opacity: 1 },
    { transform: `translate(${dx * .5}px,${dy * .5 - 70}px) rotate(-9deg) scale(1.1)`, opacity: 1, offset: .45 },
    { transform: `translate(${dx}px,${dy}px) rotate(${fade ? 25 : 0}deg) scale(${sx})`, opacity: fade ? 0 : 1 },
  ], { duration: 640, delay, easing: 'cubic-bezier(.35,.6,.3,1)', fill: 'both' });
  // A hidden tab pauses animations, so the flyer removes itself on a timer rather than waiting for onfinish.
  setTimeout(() => el.remove(), 700 + delay);
}

/* ---------------- split-flap board ---------------- */
const FL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const COLS = 30;
function setCell(cell, ch, delay, steps) {
  if (cell._t === ch) return;
  cell._t = ch; clearTimeout(cell._to);
  let n = steps ?? (ch === ' ' ? 1 : 2 + Math.floor(Math.random() * 4));
  const span = cell.firstChild;
  const run = () => {
    span.textContent = n > 0 ? FL[Math.floor(Math.random() * FL.length)] : ch;
    cell.classList.remove('f'); void cell.offsetWidth; cell.classList.add('f');
    if (n-- > 0) cell._to = setTimeout(run, 55);
  };
  cell._to = setTimeout(run, delay);
}
function flapRow(row, text) {
  let cells = row.querySelector('.cells');
  if (!cells) {
    row.innerHTML = '<div class="stripe"></div><div class="cells">' + '<div class="fc"><span> </span></div>'.repeat(COLS) + '</div>';
    cells = row.querySelector('.cells');
  }
  const s = text.padEnd(COLS).slice(0, COLS), fast = REDUCED || document.hidden;
  let changed = false;
  [...cells.children].forEach((c, i) => { if (c._t !== s[i]) changed = true; setCell(c, s[i], fast ? 0 : i * 16, fast ? 0 : undefined); });
  return changed;
}
const fit = (s, n, right) => { s = String(s).toUpperCase().slice(0, n); return right ? s.padStart(n) : s.padEnd(n); };
const tline = (from, to, pts, status) => fit(from, 9) + ' ' + fit(to, 9) + ' ' + fit(pts, 2, true) + ' ' + fit(status, 7);
function chooserOffer() {
  if (playing || !S || S.you < 0) return null;
  const me = S.players[S.you];
  if (S.phase === 'setup' && me.offer) return { offer: me.offer, min: RULES().keep, setup: true };
  if (S.phase === 'tickets' && S.turn === S.you && me.offer) return { offer: me.offer, min: 1, setup: false };
  return null;
}
function boardRows() {
  const tv = U.tunnelView;
  if (tv && !tv.gone) {
    const r = route(tv.route), color = tv.color, cardC = (c) => (c === 'loco' ? LOCO_BG : CC[c]);
    const match = (c) => (color === 'loco' ? c === 'loco' : c === color || c === 'loco');
    const rows = tv.revealed.map((c, i) => ({ key: `tun${tv.seq ?? 'x'}-${i}`, text: tline('CARD ' + (i + 1), c === 'loco' ? 'LOCOMOTIV' : c, match(c) ? '+1' : '', match(c) ? 'MATCH' : 'CLEAR'), cls: match(c) ? 'match' : 'clear', stripe: cardC(c) }));
    const st = tv.done === 'built' ? 'LAID' : tv.done === 'fail' ? 'WITHDRN' : tv.extra ? 'HOLD' : 'CLEAR';
    rows.push({ key: `tunx${tv.seq ?? 'x'}`, text: tline('EXTRA', tv.extra ? (tv.canPay ? 'PAYABLE' : 'NO FARE') : 'NONE', String(tv.extra), st), cls: tv.extra && !tv.done ? 'ontime' : 'clear' });
    return { title: 'Tunnel check', sub: `${pname(tv.player)} · <em>${esc(r.a)} → ${esc(r.b)}</em> · paying ${esc(color)}`, rows };
  }
  const c = chooserOffer();
  if (c) {
    return {
      title: 'New services', sub: `Keep at least <em>${c.min}</em> · hover to preview · click to toggle`,
      rows: c.offer.map((t) => ({ key: 'o' + t.id, ticket: t, click: true, text: tline(t.a, t.b, t.pts, U.keep.has(t.id) ? 'KEEP' : 'DROP'), cls: (t.long ? 'long ' : '') + (U.keep.has(t.id) ? 'keep' : 'dim') })),
    };
  }
  const tix = S.players[S.you]?.tickets ?? [];
  const rows = tix.map((t) => {
    const done = R.ticketDone(D, S.you, t), cut = !done && (D.phase === 'over' || !R.ticketPath(D, S.you, t));
    return { key: 't' + t.id, ticket: t, text: tline(t.a, t.b, t.pts, done ? 'ARRIVED' : D.phase === 'over' ? 'MISSED' : cut ? 'CUT OFF' : 'ON TIME'), cls: (t.long ? 'long ' : '') + (done ? 'arr' : cut ? 'cut' : 'ontime'), stripe: done ? '#2f6a34' : t.long ? '#22507c' : 'rgba(43,29,18,.35)', done };
  }).sort((a, b) => a.done - b.done);
  const done = tix.filter((t) => R.ticketDone(D, S.you, t)), pts = done.reduce((s, t) => s + t.pts, 0);
  return { title: 'Departures', sub: `Your tickets · <em>${done.length}/${tix.length}</em> arrived · ${pts} pts secured`, rows };
}
const rowMap = new Map();
function renderBoard() {
  const b = boardRows(), box = $('#brows');
  $('#btitle').innerHTML = ICON.clock + b.title; $('#bsub').innerHTML = b.sub;
  const keys = new Set(b.rows.map((r) => r.key));
  for (const [k, e] of rowMap) if (!keys.has(k)) { e.remove(); rowMap.delete(k); }
  let flipped = false;
  b.rows.forEach((r, i) => {
    let e = rowMap.get(r.key);
    if (!e) { e = document.createElement('div'); rowMap.set(r.key, e); }
    e._ticket = r.ticket || null;
    if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null);
    e.className = 'frow ' + (r.cls || '') + (r.click ? ' click' : '');
    e.dataset.click = r.click ? r.ticket.id : '';
    if (flapRow(e, r.text)) flipped = true;
    e.querySelector('.stripe').style.background = r.stripe || 'rgba(43,29,18,.35)';
  });
  box.querySelector('.bempty')?.remove();
  if (!b.rows.length) box.insertAdjacentHTML('beforeend', '<div class="bempty">NO SERVICES</div>');
  if (flipped && !first) sfx.flap();
}
setInterval(() => { const d = new Date(); const c = $('#bclock'); if (c) c.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }, 1000);

/* ---------------- ticket focus: grey the map except the ticket's cities and path ---------------- */
function setFocus(t) { U.focus = t; applyFocus(); }
function applyFocus() {
  if (!svg.querySelector('#routes')) return;
  svg.querySelectorAll('.hl').forEach((e) => e.classList.remove('hl'));
  const t = U.focus;
  svg.classList.toggle('focus', !!t);
  let s = '';
  if (t) {
    const path = R.ticketPath(D, S.you, t);
    for (const id of path || []) { svg.querySelector(`.route[data-r="${id}"]`)?.classList.add('hl'); svg.querySelector(`.carg[data-r="${id}"]`)?.classList.add('hl'); }
    for (const c of [t.a, t.b]) svg.querySelectorAll(`[data-c="${CSS.escape(c)}"]`).forEach((e) => e.classList.add('hl'));
    if (!path) { const d = arcPath(t.a, t.b); s += `<path class="arc-under" d="${d}"/><path class="arc" d="${d}"/>`; }
    for (const c of [t.a, t.b]) { const p = V.pos[c]; s += `<circle class="hlcity" cx="${f(p.x)}" cy="${f(p.y)}" r="13"/>`; }
  }
  for (const c of U.hlCities || []) { const p = V.pos[c]; if (p) s += `<circle class="hlcity" cx="${f(p.x)}" cy="${f(p.y)}" r="13"/>`; }
  $('#hl').innerHTML = s;
}
function arcPath(a, b) {
  const ca = MAP().cities[a], cb = MAP().cities[b], rad = Math.PI / 180;
  const v = (c) => [Math.cos(c.lat * rad) * Math.cos(c.lon * rad), Math.cos(c.lat * rad) * Math.sin(c.lon * rad), Math.sin(c.lat * rad)];
  const A = v(ca), B = v(cb), om = Math.acos(Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]));
  const P0 = V.proj(ca.lat, ca.lon), P1 = V.proj(cb.lat, cb.lon), E0 = V.pos[a], E1 = V.pos[b];
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, s1 = om ? Math.sin((1 - t) * om) / Math.sin(om) : 1 - t, s2 = om ? Math.sin(t * om) / Math.sin(om) : t;
    const x = A[0] * s1 + B[0] * s2, y = A[1] * s1 + B[1] * s2, z = A[2] * s1 + B[2] * s2;
    const lat = Math.atan2(z, Math.hypot(x, y)) / rad, lon = Math.atan2(y, x) / rad, p = V.proj(lat, lon);
    const exag = Math.sin(t * Math.PI) * Math.min(60, Math.hypot(E1.x - E0.x, E1.y - E0.y) * .12);
    pts.push([p.x + (E0.x - P0.x) * (1 - t) + (E1.x - P1.x) * t, p.y + (E0.y - P0.y) * (1 - t) + (E1.y - P1.y) * t - exag]);
  }
  return 'M' + pts.map((p) => p.map(f).join(' ')).join('L');
}

/* ---------------- route + station slips ---------------- */
function whyNot(r) {
  if (S.phase === 'setup') return 'Choose your starting tickets first.';
  if (S.phase === 'over') return 'The journey is over.';
  const owner = D.claims[r.id];
  if (owner !== undefined) return `Already laid by ${owner === S.you ? 'you' : esc(S.players[owner].name)}.`;
  const st = R.routeState(D, r, S.you), rules = RULES();
  if (st === 'ownTwin') return 'You already own the parallel track.';
  if (st === 'closed') return `Its twin is taken. Double routes need ${rules.doublesNeed}+ players; this table has ${S.players.length}.`;
  if (S.turn !== S.you) return `Wait for your turn. ${esc(S.players[S.turn].name)} is moving.`;
  if (playing || U.waiting) return 'One moment: the last move is still arriving.';
  if (S.phase !== 'idle') return 'Finish the current action first.';
  if (S.drawn) return 'You have drawn one card: draw a second to end the turn.';
  const me = S.players[S.you];
  if (me.trains < r.len) return `You have only ${me.trains} carriages left.`;
  const h = me.hand, need = r.len - r.ferry, cName = r.color === 'gray' ? 'of one colour' : CNAME[r.color].toLowerCase();
  let s = `You need ${need} ${cName}${r.color === 'gray' ? '' : ' cards'}${r.ferry ? ` plus ${r.ferry} locomotive${r.ferry > 1 ? 's' : ''}` : ''}`;
  if (r.color !== 'gray') s += ` (you hold ${h[r.color]} ${CNAME[r.color].toLowerCase()}, ${h.loco} loco)`;
  else s += ` (most you hold of one colour: ${Math.max(...R.COLORS.map((c) => h[c]))}, plus ${h.loco} loco)`;
  if (rules.locoMode !== 'wild' && !r.tunnel && !r.ferry) s += '. On this map locomotives cannot pay for plain routes';
  if (r.any4) s += '. Here any 4 cards may stand in for each missing coloured card';
  if (r.ferry && rules.ferryAny3) s += '. Any 3 cards may stand in for each missing locomotive';
  return s + '.';
}
function placeSlip(el, x, y) {
  const r = wrap.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  let left = x + 34, top = y - h / 2;
  if (left + w > r.width - 8) left = x - w - 34;
  left = Math.max(8, Math.min(left, r.width - w - 8)); top = Math.max(40, Math.min(top, r.height - h - 8));
  el.style.left = left + 'px'; el.style.top = top + 'px';
}
function closeSlip() { document.querySelector('.slip')?.remove(); U.sel = null; U.preview = null; applyPreview(); svg.querySelectorAll('.route.sel').forEach((e) => e.classList.remove('sel')); }
function optsHTML(opts, labelOf) {
  return `<div class="opts${opts.length > 4 && !opts.some((o) => o.any) ? ' grid' : ''}">${opts.map((o, i) => `<button class="opt${i === 0 ? ' on' : ''}" data-o="${i}">${chips(o.cost)}<span class="lbl">${labelOf(o)}</span></button>`).join('')}</div>`;
}
function wireSlip(el, opts, onGo) {
  U.selOpt = 0;
  if (opts.length) { U.preview = opts[0].cost; applyPreview(); }
  el.addEventListener('mouseover', (e) => { const b = e.target.closest('.opt'); if (b) { U.preview = opts[+b.dataset.o].cost; applyPreview(); } });
  el.addEventListener('mouseleave', () => { if (opts.length) { U.preview = opts[U.selOpt].cost; applyPreview(); } });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('.opt');
    if (b) { U.selOpt = +b.dataset.o; el.querySelectorAll('.opt').forEach((x) => x.classList.toggle('on', x === b)); U.preview = opts[U.selOpt].cost; applyPreview(); return; }
    const a = e.target.closest('[data-slip]'); if (!a) return;
    U.hlCities = null; applyFocus();
    if (a.dataset.slip === 'cancel') return closeSlip();
    const opt = U.selOpt; closeSlip(); onGo(opt);
  });
}
function openRouteSlip(rid) {
  closeSlip();
  const r = route(rid), g = V.geo[rid], rules = RULES();
  U.sel = rid; svg.querySelector(`.route[data-r="${rid}"]`).classList.add('sel');
  const can = myTurn() && S.phase === 'idle' && !S.drawn && R.routeState(S, r, S.you) === 'open';
  const opts = can ? R.paymentOptions(S, r, S.you) : [];
  const pts = rules.scoring[r.len] || 0, notes = [];
  if (r.ferry) notes.push(`Ferry: ${r.ferry} locomotive space${r.ferry > 1 ? 's' : ''}${rules.ferryAny3 ? '; any 3 cards may replace a locomotive' : ''}.`);
  if (r.tunnel) notes.push('Tunnel: three cards will be turned; each match (or locomotive) costs one card more.');
  if (r.any4) notes.push('Any 4 cards may stand in for each missing coloured card.');
  if (r.twin && S.players.length < rules.doublesNeed) notes.push('Double route: laying one closes its twin at this table.');
  const el = document.createElement('div'); el.className = 'slip';
  el.innerHTML = `<h3>${esc(r.a)} – ${esc(r.b)}</h3><div class="sub">${plural(r.len, 'space')} · ${CNAME[r.color]} ${typeText(r)} · ${pts} points</div>
    ${opts.length ? optsHTML(opts, (o) => `${o.color === 'loco' || !R.COLORS.some((c) => o.cost[c]) ? 'all locomotives' : 'pay in ' + CNAME[o.color].toLowerCase()}${o.any ? `, ${o.any} as ${r.any4 ? 'colour' : 'loco'}` : ''}`) : `<div class="why">${whyNot(r)}</div>`}
    ${notes.map((n) => `<div class="note">${n}</div>`).join('')}
    <div class="btns"><button class="plain" data-slip="cancel">${opts.length ? 'Cancel' : 'Close'}</button>${opts.length ? `<button class="wax" data-slip="go">${r.tunnel ? 'Bore tunnel' : 'Lay track'}</button>` : ''}</div>`;
  wrap.appendChild(el);
  const p = svgToWrap(g.mid.x, g.mid.y); placeSlip(el, p.x, p.y);
  wireSlip(el, opts, (opt) => act({ type: 'claim', route: rid, opt }));
}
function openStationSlip(city) {
  closeSlip(); U.mode = null; svg.classList.remove('stationMode'); renderPlaque();
  const rules = RULES(), me = S.players[S.you];
  let why = null;
  if (!rules.stations) why = 'There are no stations on this map.';
  else if (!myTurn() || S.phase !== 'idle') why = 'Wait for your turn.';
  else if (S.drawn) why = 'You have drawn one card: draw a second to end the turn.';
  else if (S.stations[city] !== undefined) why = `${S.stations[city] === S.you ? 'You have' : esc(S.players[S.stations[city]].name) + ' has'} a station here already.`;
  else if (!me.stationsLeft) why = 'All three of your stations are raised.';
  const opts = why ? [] : R.stationOptions(S, S.you), n = rules.stations - me.stationsLeft + 1;
  if (!why && !opts.length) why = `Station ${n} costs ${plural(n, 'card')} of one colour. You do not hold enough.`;
  const el = document.createElement('div'); el.className = 'slip';
  el.innerHTML = `<h3>Station at ${esc(city)}</h3><div class="sub">Station ${n} of ${rules.stations || 3} · ${plural(n, 'card')} of one colour</div>
    ${why ? `<div class="why">${why}</div>` : optsHTML(opts, (o) => (o.color === 'loco' ? 'locomotives' : CNAME[o.color].toLowerCase()))}
    <div class="note">At the end, a station lets you borrow one opponent route into ${esc(city)}. Each unused station scores 4.</div>
    <div class="btns"><button class="plain" data-slip="cancel">${why ? 'Close' : 'Cancel'}</button>${why ? '' : '<button class="wax" data-slip="go">Raise station</button>'}</div>`;
  wrap.appendChild(el);
  const p = svgToWrap(V.pos[city].x, V.pos[city].y); placeSlip(el, p.x, p.y);
  U.hlCities = [city]; applyFocus();
  wireSlip(el, opts, (opt) => act({ type: 'station', city, opt }));
}

/* ---------------- ticket chooser ---------------- */
function miniMap(t) {
  const W = V.W, H = V.H, a = V.pos[t.a], b = V.pos[t.b];
  return `<svg class="mini" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${Object.values(V.pos).map((p) => `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="16" fill="#2b1d12" opacity=".22"/>`).join('')}
    <path d="M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}" stroke="#7a1f22" stroke-width="18" stroke-dasharray="30 26" stroke-linecap="round"/>
    <circle cx="${f(a.x)}" cy="${f(a.y)}" r="40" fill="#7a1f22"/><circle cx="${f(b.x)}" cy="${f(b.y)}" r="40" fill="#7a1f22"/></svg>`;
}
function renderChooser() {
  const el = $('#chooser'), c = chooserOffer();
  if (!c) { if (!el.hidden) { el.hidden = true; el.innerHTML = ''; if (U.focus && !S.players[S.you]?.tickets?.some((t) => t.id === U.focus.id)) setFocus(null); } return; }
  const key = c.offer.map((t) => t.id).join(',');
  if (key !== U.keepKey) { U.keepKey = key; U.keep = new Set(); }
  el.hidden = false;
  const k = U.keep;
  el.innerHTML = `<div class="head">${c.setup ? 'Your starting tickets' : 'New destination tickets'} <small>· click a ticket, or drag it into the satchel. Keep at least ${c.min}${c.setup && c.offer.some((t) => t.long) ? '. The blue one is a long Grand Express route' : ''}</small></div>
    <div class="tickets">${c.offer.map((t) => `<div class="ticket${t.long ? ' long' : ''}${k.has(t.id) ? ' kept' : ''}" data-t="${esc(t.id)}">
      <div class="tl"><div class="co">${t.long ? 'Grand Express · 1st class' : 'Billet · 2nd class'}</div><div class="ca">${esc(t.a)}</div><div class="to">to</div><div class="cb">${esc(t.b)}</div></div>
      <div class="tr">${miniMap(t)}<div class="pts">${t.pts}</div></div><div class="punch">Kept</div></div>`).join('')}</div>
    <div class="satchel" id="satchel">${SATCHEL(k.size)}<button class="wax" id="keepBtn" ${k.size < c.min || U.waiting ? 'disabled' : ''}>${k.size < c.min ? `Choose ${c.min - k.size} more` : `Board with ${k.size}`}</button></div>`;
}
function toggleKeep(id) { U.keep.has(id) ? U.keep.delete(id) : U.keep.add(id); renderChooser(); renderBoard(); }
function ticketDrag(e) {
  const t = e.target.closest('.ticket'); if (!t) return;
  const id = t.dataset.t, sx = e.clientX, sy = e.clientY, r = t.getBoundingClientRect();
  let drag = false;
  const inSat = (ev) => { const s = $('#satchel').getBoundingClientRect(); return ev.clientX > s.left - 20 && ev.clientX < s.right + 20 && ev.clientY > s.top - 30 && ev.clientY < s.bottom + 20; };
  const move = (ev) => {
    if (!drag && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) { drag = true; t.classList.add('dragging'); t.style.left = r.left + 'px'; t.style.top = r.top + 'px'; t.style.width = r.width + 'px'; }
    if (drag) { t.style.transform = `translate(${ev.clientX - sx}px,${ev.clientY - sy}px) rotate(-4deg)`; $('#satchel').classList.toggle('over', inSat(ev)); }
  };
  const up = (ev) => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up);
    if (drag) { if (inSat(ev)) U.keep.add(id); else U.keep.delete(id); renderChooser(); renderBoard(); }
    else toggleKeep(id);
    setFocus(null);
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
}
function confirmKeep() {
  const c = chooserOffer(); if (!c || U.keep.size < c.min) return;
  setFocus(null);
  act({ type: c.setup ? 'keepSetup' : 'keepTickets', ids: [...U.keep] });
}

/* ---------------- tunnel overlay ---------------- */
function showTunnel() {
  const t = U.tunnelView; t.shown = true;
  const r = route(t.route), colorName = t.color === 'loco' ? 'locomotive' : CNAME[t.color].toLowerCase(), human = t.player === S.you;
  const match = (c) => (t.color === 'loco' ? c === 'loco' : c === t.color || c === 'loco');
  $('#tunnel')?.remove();
  const el = document.createElement('div'); el.id = 'tunnel'; if (t.still) el.className = 'still';
  el.innerHTML = `<h3>Tunnel · ${esc(r.a)} – ${esc(r.b)}</h3>
    <div class="sub">${human ? 'Three cards are turned from the deck.' : esc(S.players[t.player].name) + ' turns three cards.'} Each ${colorName}${t.color === 'loco' ? '' : ' or locomotive'} costs one more.</div>
    <div class="tn-cards">${t.revealed.map((c, i) => `<div class="tn-card${match(c) ? ' match' : ''}" style="--d:${i * 280}ms"><div class="inner"><div class="face front">${cardSVG(c)}</div><div class="face back">${BACK}</div></div>${match(c) ? '<span class="plus">+1</span>' : ''}</div>`).join('')}
      ${sealSVG(t.extra ? '+' + t.extra : 'Clear', t.extra ? 'extra' : '')}</div>
    <div class="verdict" id="tverdict"></div><div class="btns" id="tbtns"></div>`;
  wrap.appendChild(el);
  el.addEventListener('click', (e) => {
    const a = e.target.closest('[data-tun]'); if (!a) return;
    U.preview = null; applyPreview(); act({ type: 'tunnel', pay: a.dataset.tun === 'yes' }); refreshTunnelButtons();
  });
  refreshTunnelButtons();
}
function tunnelVerdict(t) {
  const nm = esc(S.players[t.player].name), human = t.player === S.you;
  if (t.done === 'built') return human ? 'Your track is laid through the mountain.' : `${nm} lays the track.`;
  if (t.done === 'fail') return human ? 'You withdraw and keep your cards.' : `${nm} withdraws.`;
  if (t.extra === 0) return human ? 'No matches. The tunnel is clear and your track is laid.' : `No matches. ${nm} lays the track.`;
  if (!human) return t.canPay ? `${nm} must find ${plural(t.extra, 'more card')}.` : `${nm} cannot pay and must withdraw.`;
  if (!t.canPay) return `You cannot pay ${t.extra} more. Withdraw and keep your cards.`;
  return `Pay ${chips(t.extraCost)} more, or withdraw and keep your cards.`;
}
function refreshTunnelButtons() {
  const t = U.tunnelView, el = $('#tunnel'); if (!t || !el) return;
  el.querySelector('#tverdict').innerHTML = tunnelVerdict(t);
  const waiting = !t.done && t.player === S.you && t.extra > 0 && S.phase === 'tunnel' && S.pending?.route === t.route && !playing;
  el.querySelector('#tbtns').innerHTML = waiting ? `<button class="plain" data-tun="no" ${U.waiting ? 'disabled' : ''}>Withdraw</button>${t.canPay ? `<button class="wax" data-tun="yes" ${U.waiting ? 'disabled' : ''}>Pay and dig</button>` : ''}` : '';
  if (waiting && !U.waiting && t.canPay) { U.preview = t.extraCost; applyPreview(); }
}
function settleTunnel() {
  const t = U.tunnelView; if (!t) return;
  refreshTunnelButtons();
  setTimeout(() => { if (U.tunnelView === t) { $('#tunnel')?.remove(); U.tunnelView = null; if (S) renderBoard(); } }, t.done === 'gone' ? 0 : 1800);
}

/* ---------------- lobby ---------------- */
function renderLobby() {
  const host = S.isHost, m = R.MAPS[S.map], rules = m.rules, n = S.players.length, cap = Math.min(5, rules.players[1]);
  $('#lobbyCard').innerHTML = `<div class="kicker">Room ${esc(S.code)}</div><h2>Ticket to Ride</h2>
    <div class="row"><button class="plain" data-act="copy">${ICON.link.replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-2px"')} Copy invite link</button></div>
    <div class="maps">${Object.values(R.MAPS).map((mp) => `<button class="mapc${mp.id === S.map ? ' on' : ''}" data-map="${mp.id}" ${host ? '' : 'disabled'}><b>${esc(mp.name)}</b><small>${mp.rules.players[0]}–${mp.rules.players[1]} players · ${mp.summary}</small><small>${NOTES[mp.id]}</small></button>`).join('')}</div>
    <ol class="seats">${S.players.map((p, i) => `<li><span class="dot${p.online ? '' : ' off'}"></span><span class="grow">${esc(p.name)}${i === S.you ? ' <i class="hint">(you)</i>' : ''}</span>${p.host ? '<span class="badge host">host</span>' : ''}${p.bot ? '<span class="badge bot">bot</span>' : ''}${host && i !== S.you ? `<button class="plain sm" data-kick="${i}">Remove</button>` : ''}</li>`).join('')}</ol>
    <p class="hint">${n < rules.players[0] ? `${m.name} needs at least ${rules.players[0]} players. ` : ''}${n}/${cap} seats taken.</p>
    ${host ? `<div class="row"><button class="plain" data-act="addBot" ${n >= cap ? 'disabled' : ''}>Add a bot</button><button class="wax big" data-act="start" ${n < rules.players[0] || n > rules.players[1] ? 'disabled' : ''}>Start the journey</button></div>`
      : '<p class="hint">Waiting for the host to start.</p>'}`;
}

/* ---------------- game over ---------------- */
function showOver() {
  if (!S.scores) return;
  const rows = [...S.scores].sort((a, b) => b.total - a.total), top = rows[0].total, rules = R.MAPS[S.map].rules;
  const bonusName = rules.longestBonus ? 'European Express' : 'Globetrotter', winners = rows.filter((r) => r.total === top).map((r) => r.player);
  const head = winners.includes(S.you) ? (winners.length > 1 ? 'You share the grand tour.' : 'You complete the grand tour first.') : `${winners.map((i) => esc(S.players[i].name)).join(' & ')} ${winners.length > 1 ? 'share' : 'completes'} the grand tour first.`;
  const other = S.map === 'europe' ? 'nordic' : 'europe', canSwap = S.players.length <= R.MAPS[other].rules.players[1];
  const cols = 5 + (rules.stations ? 1 : 0);
  $('#over').innerHTML = `<div class="cert"><h2>Terminus</h2><div class="sub">${head}</div>
    <table><tr><th>Traveller</th><th>Routes</th><th>Tickets</th>${rules.stations ? '<th>Stations</th>' : ''}<th>${bonusName}</th><th>Total</th></tr>
    ${rows.map((r) => `<tr class="${r.total === top ? 'win' : ''}"><td>${carIcon(PC[S.players[r.player].color]).replace('class="pcar"', 'style="width:26px;height:13px;vertical-align:-1px;margin-right:6px"')}${pname(r.player)}</td><td>${r.routes}</td><td>${r.tickets >= 0 ? '+' : ''}${r.tickets} <small>(${r.completed} done)</small></td>${rules.stations ? `<td>${r.stations}</td>` : ''}<td>${r.bonus ? '+' + r.bonus : '·'} <small>${rules.longestBonus ? `(${r.longest} long)` : ''}</small></td><td class="tot">${r.total}</td></tr>
      <tr class="tixrow"><td colspan="${cols}"><div class="tix">${(S.players[r.player].tickets || []).map((t) => { const ok = R.ticketDone(S, r.player, t); return `<span class="${ok ? 'y' : 'n'}">${esc(t.a)} – ${esc(t.b)} ${ok ? '+' : '−'}${t.pts}</span>`; }).join('') || '<i>no tickets</i>'}</div></td></tr>`).join('')}</table>
    <div class="btns"><button class="plain" data-act="closeOver">Inspect the map</button><button class="wax cheer" data-act="cheer">Congratulate</button>
      ${S.isHost ? `<button class="plain" data-act="swap" ${canSwap ? '' : 'disabled title="Too many players for that map"'}>Switch to ${R.MAPS[other].name}</button><button class="wax" data-act="start">Play again</button>` : '<span class="hint">The host can start another journey.</span>'}</div></div>`;
  $('#over').hidden = false; $('#over').dataset.host = S.isHost;
}
function onCongrats(m) {
  if (playing) { heldCheer = m; return; }
  const ribbons = m.n % 2 === 0;
  celebrate({ seed: m.n, ribbons, sound: ribbons ? '/confetti-pop-sound-effect.mp3' : '/confetti-pop.mp3' });
  for (const b of document.querySelectorAll('.cheer')) {
    b.querySelector('.celebrate-count')?.remove();
    const badge = Object.assign(document.createElement('span'), { className: 'celebrate-count', textContent: '×' + m.n });
    b.append(badge); setTimeout(() => badge.remove(), 2000);
  }
}
// Confetti and streamers from the Wits & Wagers congratulate button, inked in the Departure Board colours.
function celebrate({ seed = 0, ribbons = true, sound, colors = [CC.yellow, CC.red, CC.green, CC.blue, CC.purple] } = {}) {
  if (sound && soundOn) { const a = new Audio(sound); a.volume = 0.2; a.play().catch(() => {}); }
  if (REDUCED) return;
  const width = innerWidth, height = innerHeight, layer = document.createElement('div');
  layer.className = 'celebrate-layer'; layer.setAttribute('aria-hidden', 'true'); document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement('i'), early = i % 4 === 0, dir = i % 8 === 0 ? -1 : 1;
    const origin = early ? width * (dir < 0 ? 0.1 : 0.9) : Math.random() * width, drift = early ? dir * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    flake.style.background = colors[(i + seed) % colors.length]; layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, fr) => { const p = fr / 20; return { transform: `translate(${origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase)}px,${height * (early ? 0.77 : 1.07) * p}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 }; });
    flake.animate(frames, { duration: early ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: 'both' }).finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement('canvas'), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext('2d');
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = 'round'; ink.lineJoin = 'round'; layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => { const left = (i + seed) % 2 === 0; return { x: left ? -8 : width + 8, y: height * (0.48 + Math.random() * 0.3), vx: (left ? 1 : -1) * Math.min(width, 950) * (0.36 + Math.random() * 0.45), vy: -height * (0.46 + Math.random() * 0.47), phase: Math.random() * Math.PI * 2, thickness: 2 + Math.random() * 3, points: [] }; });
      const start = performance.now(); let previous = start;
      const frame = (now) => {
        const age = (now - start) / 1000; if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, 0.05); previous = now;
        ink.clearRect(0, 0, width, height); ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * 0.026; if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * 0.7) * dt; r.vy += (height * 0.64 - r.vy * 0.36) * dt;
          r.x += r.vx * dt; r.y += r.vy * dt; r.points.unshift({ x: r.x, y: r.y, time: age });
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
const RULES_HTML = () => `<h2>How to travel</h2><div style="text-align:left;font-size:15.5px;line-height:1.3">
  <p>On your turn do one thing: <b>draw two carriage cards</b> (face up or blind), <b>lay a route</b> by paying cards of its colour, <b>draw three destination tickets</b> and keep at least one${R.MAPS[S.map].rules.stations ? ', or <b>raise a station</b> on a city' : ''}.</p>
  <p>Grey routes take any one colour. Tunnels turn three extra cards; each match costs one more. Ferries need locomotives on their marked spaces.</p>
  <p>${NOTES[S.map]}</p><p>When anyone has two or fewer carriages, everyone gets one last turn. Completed tickets add their points, unfinished ones subtract them.</p>
  <p><i>Hover a ticket on the board to grey the map down to its two cities and the suggested path.</i></p></div>
  <div class="btns" style="justify-content:center"><button class="wax" data-act="closeModal">Close</button></div>`;

/* ---------------- input ---------------- */
document.addEventListener('click', (e) => {
  const kick = e.target.closest('[data-kick]'); if (kick) return send({ type: 'kick', seat: Number(kick.dataset.kick) });
  const mp = e.target.closest('[data-map]'); if (mp && !mp.disabled) { if (mp.dataset.map !== S.map) send({ type: 'map', map: mp.dataset.map }); return; }
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === 'copy') copyInvite(b);
  else if (a === 'retake') { closeModal(); connect(); }
  else if (a === 'closeModal') closeModal();
  else if (a === 'rules') openModal(RULES_HTML());
  else if (a === 'sound') { soundOn = !soundOn; localStorage.setItem('ttr-sound', soundOn ? 'on' : 'off'); renderHead(); }
  else if (a === 'results') showOver();
  else if (a === 'closeOver') $('#over').hidden = true;
  else if (a === 'cheer') send({ type: 'congrats' });
  else if (a === 'swap') send({ type: 'map', map: S.map === 'europe' ? 'nordic' : 'europe' });
  else if (a === 'nudge') { if (send({ type: 'nudge' })) { nudgeAt = Date.now(); } }
  else if (a === 'addBot' || a === 'start') send({ type: a });
});
svg.addEventListener('pointerover', (e) => {
  const re = e.target.closest('.route'); if (!re || !D) return;
  const r = route(re.dataset.r), own = D.claims[r.id], st = own === undefined ? R.routeState(D, r, S.you) : 'claimed';
  re.classList.add('hov');
  const tip = $('#tip');
  tip.innerHTML = `<b>${esc(r.a)} – ${esc(r.b)}</b><br>${r.len} · ${CNAME[r.color]} ${typeText(r)} · ${RULES().scoring[r.len] || 0} pts${own !== undefined ? `<br><i>Laid by ${own === S.you ? 'you' : esc(S.players[own].name)}</i>` : st === 'closed' ? '<br><i>Closed: its twin is taken</i>' : st === 'ownTwin' ? '<br><i>You own the parallel track</i>' : ''}`;
  tip.style.display = 'block';
});
svg.addEventListener('pointerout', (e) => { const re = e.target.closest('.route'); if (re) { re.classList.remove('hov'); $('#tip').style.display = 'none'; } });
svg.addEventListener('pointermove', (e) => { const tip = $('#tip'); if (tip.style.display === 'block') { tip.style.left = Math.min(innerWidth - 270, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 16) + 'px'; } });
svg.addEventListener('click', (e) => {
  const c = e.target.closest('.city');
  if (c && U.mode === 'station') return openStationSlip(c.dataset.c);
  const r = e.target.closest('.route');
  if (r) return openRouteSlip(r.dataset.r);
  if (U.mode === 'station') { U.mode = null; render(); }
  closeSlip(); U.hlCities = null; applyFocus();
});
$('#market').addEventListener('click', (e) => {
  const b = e.target.closest('.mc'); if (!b) return;
  if (!myTurn() || S.phase !== 'idle') return toast(S.phase === 'setup' ? 'Choose your tickets first' : S.turn === S.you ? 'Finish the current action first' : `Wait for your turn: ${esc(S.players[S.turn]?.name ?? '')} is moving`, 'err');
  closeSlip();
  if (b.id === 'deck') { if (!S.deck && !S.discard) return toast('The deck is empty', 'err'); return act({ type: 'takeDeck' }); }
  const slot = +b.dataset.slot;
  if (!R.canTakeFace(S, slot)) { toast(S.faceUp[slot] === 'loco' ? 'A face-up locomotive must be your only card this turn.' : 'You cannot take that card now.', 'err'); b.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 220, iterations: 2 }); return; }
  act({ type: 'takeFace', slot });
});
$('#actions').addEventListener('click', (e) => {
  if (!e.target.closest('#tixBtn')) return;
  if (!myTurn() || S.phase !== 'idle' || S.drawn) return toast('You cannot take tickets now', 'err');
  closeSlip(); act({ type: 'drawTickets' });
});
$('#actions').addEventListener('pointerdown', (e) => {
  const tok = e.target.closest('.token'); if (!tok || tok.classList.contains('used')) return;
  e.preventDefault();
  const sx = e.clientX, sy = e.clientY; let ghost = null, hov = null;
  const move = (ev) => {
    if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) { ghost = document.createElement('div'); ghost.className = 'ghost'; ghost.innerHTML = STATION(pcol(S.you)); document.body.appendChild(ghost); }
    if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; const c = cityAt(ev.clientX, ev.clientY); if (c !== hov) { hov = c; U.hlCities = c ? [c] : null; applyFocus(); } }
  };
  const up = (ev) => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up);
    if (ghost) { ghost.remove(); const c = cityAt(ev.clientX, ev.clientY); U.hlCities = null; applyFocus(); if (c) openStationSlip(c); else toast('Drop the station onto a city', 'err'); }
    else { if (!myTurn() || S.phase !== 'idle' || S.drawn) return toast(S.drawn ? 'Draw your second card first' : 'Wait for your turn', 'err'); closeSlip(); U.mode = 'station'; render(); }
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
});
// Hovering a ticket, on the board or in the chooser, greys the map down to that ticket.
const ticketOf = (el) => {
  const row = el.closest('.frow'); if (row) return row._ticket;
  const tk = el.closest('.ticket'); if (tk) return chooserOffer()?.offer.find((t) => t.id === tk.dataset.t) ?? null;
  return null;
};
for (const box of [$('#brows'), $('#chooser')]) {
  box.addEventListener('mouseover', (e) => { const t = ticketOf(e.target); if (t && t !== U.focus) setFocus(t); });
  box.addEventListener('mouseout', (e) => { const t = ticketOf(e.target); if (t && !(e.relatedTarget && ticketOf(e.relatedTarget) === t)) setFocus(null); });
}
$('#brows').addEventListener('click', (e) => { const row = e.target.closest('.frow'); if (row?.dataset.click) toggleKeep(row.dataset.click); });
$('#chooser').addEventListener('pointerdown', (e) => { if (e.target.closest('.ticket')) { e.preventDefault(); ticketDrag(e); } });
$('#chooser').addEventListener('click', (e) => { if (e.target.closest('#keepBtn')) confirmKeep(); });
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !S) return;
  closeSlip(); if (U.mode) { U.mode = null; render(); } U.hlCities = null; applyFocus();
});
addEventListener('resize', () => { layout(); closeSlip(); if (D && S.phase !== 'lobby') renderHand(); });
document.fonts?.ready.then(() => { if (D && S.phase !== 'lobby') renderHand(); });
window.__ttr = { get S() { return S; }, get D() { return D; }, get U() { return U; }, get playing() { return playing; } };
boot();
