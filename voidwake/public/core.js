// Voidwake client core: the latest room view, the socket, and the small helpers every screen shares.
import { SYNDICATES, SIGNALS, LEADERS, LEGACIES, AMBITIONS } from './data.js';
import { ROMAN } from './art.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* storage blocked */ } },
};
export const KEY = { seat: (c) => 'voidwake-seat-' + c, name: 'voidwake-name', last: 'voidwake-last', sound: 'voidwake-sound' };

export const COUNCIL = Object.fromEntries([...SYNDICATES.map((c) => [c.id, { ...c, kind: 'syndicate' }]), ...SIGNALS.map((c) => [c.id, { ...c, kind: 'signal' }])]);
export const LEADER = Object.fromEntries(LEADERS.map((l) => [l.id, l]));
export const LEGACY = Object.fromEntries(LEGACIES.map((l) => [l.id, l]));
export const ACT = { tax: 'Tax', repair: 'Repair', influence: 'Influence', battle: 'Battle', move: 'Move', secure: 'Secure', build: 'Build' };
export const sysName = (id) => (id?.startsWith('g') ? `Gate ${ROMAN[+id.slice(1) - 1]}` : String(id).toUpperCase());
export const cardSuit = (c) => c.split('-')[0];
export const cardNum = (c) => +c.split('-')[1];
export const ambName = (a) => AMBITIONS[a]?.name ?? a;

// The room view from the server (`S`), the one before it (`prev`), and what the player has half-chosen (`ui`).
export const app = { S: null, prev: null, board: null, render: () => {} };
export const ui = { sel: null, seize: false, seizeCard: null, declare: '', flow: null, rollSeq: 0, scoreSeen: 0, lastBuild: 'city' };
export const G = () => app.S?.game;
export const ME = () => app.S?.you ?? -1;
export const PL = (p) => G().players[p];
export const nameOf = (p) => app.S.players[p]?.name ?? 'Someone';
export const colorOf = (p) => app.S.players[p]?.color ?? '#8c95bd';
export const myHand = () => (Array.isArray(G()?.players[ME()]?.hand) ? G().players[ME()].hand : []);
export const who = (p) => `<span style="color:${colorOf(p)}">${esc(nameOf(p))}</span>`;

// ---------- sound ----------
let actx = null, soundOn = store.get(KEY.sound) !== 'off';
function tone(f, { at = 0, dur = 0.2, type = 'sine', gain = 0.1, slide = 0 } = {}) {
  const t = actx.currentTime + at, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + 0.05);
}
const SOUNDS = {
  turn() { tone(660, { dur: 0.14, gain: 0.07 }); tone(990, { at: 0.1, dur: 0.22, gain: 0.07 }); },
  card() { tone(260, { dur: 0.08, type: 'triangle', gain: 0.06, slide: -80 }); },
  dice() { for (let i = 0; i < 6; i++) tone(180 + Math.random() * 200, { at: i * 0.05, dur: 0.05, type: 'square', gain: 0.03 }); },
  score() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.1, dur: 0.5, type: 'triangle', gain: 0.08 })); },
};
export function sfx(n) {
  if (!soundOn) return;
  try { actx ??= new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); SOUNDS[n]?.(); } catch { /* no audio device */ }
}
export const sound = { get on() { return soundOn; }, toggle() { soundOn = !soundOn; store.set(KEY.sound, soundOn ? 'on' : 'off'); } };

// ---------- toasts ----------
export function toast(html, cls = '', ms = 4200) {
  const el = document.createElement('div'); el.className = 'toast ' + cls; el.innerHTML = html;
  $('#toasts').append(el);
  setTimeout(() => { el.style.opacity = 0; setTimeout(() => el.remove(), 400); }, ms);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
}

// ---------- connection ----------
let ws = null, seat = null, retry = 0, retryT = 0, lastMsg = Date.now(), onState = () => {};
export const net = { get seat() { return seat; }, room: '' };
export async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || 'Something went wrong.');
  return j;
}
export function enter(j, handler) {
  seat = j; net.room = j.code; onState = handler;
  store.set(KEY.seat(j.code), j.token); store.set(KEY.last, j.code);
  history.replaceState(null, '', '/?room=' + j.code);
  connect();
}
function connect() {
  clearTimeout(retryT);
  const old = ws;
  if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch { /* already closed */ } }
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const sock = (ws = new WebSocket(`${proto}//${location.host}/api/${net.room}/socket?token=${encodeURIComponent(seat.token)}`));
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
    if (e.code === 4002 || e.code === 4003) { store.del(KEY.seat(net.room)); location.href = '/'; return; }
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
export function send(a) { if (ws?.readyState === 1) { ws.send(JSON.stringify(a)); return true; } toast('Reconnecting…'); return false; }
