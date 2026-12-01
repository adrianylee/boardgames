import type { GameEvent } from '../../engine/types.ts';
import * as audio from '../audio/index.ts';
import { $, confirmDialog, dialog, store, toast } from './dom.ts';
import { brandMark, icon } from './art.ts';
import { bindLanding, focusLanding, initLanding, renderLanding } from './landing.ts';
import { bindLobby, renderLobby } from './lobby.ts';
import { mockTransport } from './mock.ts';
import { THEME_KEY, inviteUrl, parseRoom, planBoot, seatColour, seatKey } from './model.ts';
import type { ClientMsg, RoomState } from './model.ts';
import { liveTransport } from './net.ts';
import type { Conn, ConnStatus, Seat, Transport } from './net.ts';
import { RULES_HTML } from './rules.ts';
import { loadTable } from './table.ts';
import type { TableDeps, TableHandle } from './table.ts';

const params = new URLSearchParams(location.search);
const transport: Transport = params.has('mock') ? mockTransport(params) : liveTransport;
/** Inside the hub lobby's iframe. public/party-embed.js hides our banner there and copies its visible buttons into the hub's. */
const embedded = window.parent !== window;

type Screen = 'home' | 'lobby' | 'game';
const app = {
  seat: null as Seat | null,
  state: null as RoomState | null,
  status: 'offline' as ConnStatus,
  conn: null as Conn | null,
  error: '',
  screen: null as Screen | null,
  table: null as TableHandle | null,
  tableToken: 0,
  musicKey: '',
};

const listeners = {
  state: new Set<(s: RoomState) => void>(),
  events: new Set<(e: GameEvent[], seq: number) => void>(),
  error: new Set<(m: string) => void>(),
  status: new Set<(s: ConnStatus) => void>(),
};
const subscribe = <T>(set: Set<T>, fn: T): (() => void) => { set.add(fn); return () => { set.delete(fn); }; };

// ---------- URL ----------

function setRoomUrl(code: string | null): void {
  const u = new URL(location.href);
  if (code) u.searchParams.set('room', code); else u.searchParams.delete('room');
  u.searchParams.delete('as');
  history.replaceState(null, '', u.pathname + (u.search === '?' ? '' : u.search));
}

// ---------- screens ----------

function show(id: Screen): void {
  if (app.screen === id) return;
  app.screen = id;
  for (const s of ['home', 'lobby', 'game'] as const) $(`#${s}`).hidden = s !== id;
  document.body.dataset.screen = id;
  scrollTo(0, 0);
}

function render(): void {
  const s = app.state;
  renderBanner();
  if (!app.seat || !s) {
    teardownTable();
    show('home');
    renderLanding();
    syncMusic();
    return;
  }
  document.title = `Pandemic · ${s.code}`;
  if (s.phase === 'game' && s.game) {
    show('game');
    void ensureTable();
  } else {
    teardownTable();
    show('lobby');
    renderLobby(s, app.error);
  }
  syncMusic();
}

function syncMusic(): void {
  const g = app.state?.phase === 'game' ? app.state.game : null;
  const level = g ? Math.min(8, Math.max(0, g.outbreaks)) : 0;
  const mode = !g ? 'idle' : g.status === 'lost' ? 'lost' : g.status === 'won' ? 'won' : 'game';
  const key = `${level}:${mode}`;
  if (key === app.musicKey) return;
  app.musicKey = key;
  audio.setMusic(level, mode);
}

// ---------- table ----------

function deps(): TableDeps {
  return {
    getState: () => app.state!,
    onState: (fn) => subscribe(listeners.state, fn),
    onEvents: (fn) => subscribe(listeners.events, fn),
    onError: (fn) => subscribe(listeners.error, fn),
    onStatus: (fn) => subscribe(listeners.status, fn),
    status: () => app.status,
    send,
    toast,
    audio,
    seatColour,
  };
}

async function ensureTable(): Promise<void> {
  if (app.table || app.tableToken) return;
  const token = ++app.tableToken;
  const mount = await loadTable();
  if (token !== app.tableToken) return;
  let handle: TableHandle | void;
  try {
    handle = await mount($('#tableHost'), deps());
  } catch (e) {
    app.tableToken = 0;
    toast('The table failed to load. Reload the page.');
    console.error(e);
    return;
  }
  if (token !== app.tableToken) { handle?.destroy(); return; }
  app.table = handle ?? { destroy() {} };
}

function teardownTable(): void {
  app.tableToken = 0;
  app.table?.destroy();
  app.table = null;
  $('#tableHost').innerHTML = '';
}

// ---------- session ----------

function send(msg: ClientMsg): boolean {
  app.error = '';
  const ok = app.conn?.send(msg) ?? false;
  if (!ok) onError('Not connected. Reconnecting…');
  return ok;
}

function onError(message: string): void {
  app.error = message;
  if (app.screen === 'game') {
    if (listeners.error.size) listeners.error.forEach((fn) => fn(message)); else toast(message);
  } else render();
  audio.sfx('error');
}

function enter(seat: Seat): void {
  app.conn?.close();
  app.seat = seat;
  app.state = null;
  app.error = '';
  store.set(seatKey(seat.code), seat.token);
  setRoomUrl(seat.code);
  show('lobby');
  $('#lobby').innerHTML = `<p class="connecting">Connecting to room ${seat.code}…</p>`;
  app.conn = transport.connect(seat, {
    onState(s) {
      app.state = s;
      render();
      listeners.state.forEach((fn) => fn(s));
    },
    onEvents: (events, seq) => listeners.events.forEach((fn) => fn(events, seq)),
    onError,
    onStatus(st) {
      app.status = st;
      renderBanner();
      listeners.status.forEach((fn) => fn(st));
    },
    onEnd: (why) => exitToLanding(why, true),
  });
  renderBanner();
}

function exitToLanding(message = '', forget = false): void {
  const code = app.seat?.code;
  app.conn?.close();
  app.conn = null;
  if (forget && code) store.del(seatKey(code));
  app.seat = null;
  app.state = null;
  app.status = 'offline';
  app.error = '';
  setRoomUrl(null);
  initLanding({ ...landingOpts(), error: message });
  app.screen = null;
  render();
}

// ---------- banner ----------

const STATUS_TEXT: Record<ConnStatus, string> = { online: 'Connected', reconnecting: 'Reconnecting…', connecting: 'Connecting…', offline: 'Offline' };

function renderBanner(): void {
  const seated = !!(app.seat && app.state);
  $('#roomPill').hidden = !app.seat;
  $('#copyInvite').hidden = !app.seat;
  $('#leaveBtn').hidden = !app.seat;
  if (app.seat) {
    $('#roomCode').textContent = app.seat.code;
    const dot = $('#connDot');
    dot.dataset.state = app.status;
    dot.title = STATUS_TEXT[app.status];
    $('#roomPill').title = STATUS_TEXT[app.status];
  }
  document.body.dataset.seated = String(seated);
  const light = document.documentElement.dataset.theme === 'light';
  $('#themeBtn').innerHTML = icon(light ? 'moon' : 'sun');
  $('#themeBtn').setAttribute('aria-pressed', String(light));
  $('#themeBtn').title = $('#themeBtn').ariaLabel = light ? 'Switch to dark theme' : 'Switch to light theme';
  const sfx = audio.isSfxEnabled(), music = audio.isMusicEnabled();
  $('#soundBtn').innerHTML = icon(sfx ? 'sound' : 'soundOff');
  $('#soundBtn').setAttribute('aria-pressed', String(sfx));
  $('#soundBtn').title = $('#soundBtn').ariaLabel = sfx ? 'Sound effects on' : 'Sound effects off';
  $('#musicBtn').innerHTML = icon(music ? 'music' : 'musicOff');
  $('#musicBtn').setAttribute('aria-pressed', String(music));
  $('#musicBtn').title = $('#musicBtn').ariaLabel = music ? 'Music on' : 'Music off';
}

async function copyInvite(): Promise<void> {
  if (!app.seat) return;
  const url = inviteUrl(app.seat.code, location.origin);
  try {
    await navigator.clipboard.writeText(url);
    toast('Invite link copied.');
  } catch {
    const input = document.getElementById('shareInput') as HTMLInputElement | null;
    if (input) { input.select(); toast('Press Ctrl+C to copy the link.'); } else toast('Copy the invite link from your address bar.');
  }
}

async function leave(): Promise<void> {
  if (!app.seat) return;
  const inLobby = app.state?.phase !== 'game';
  const ok = inLobby
    ? await confirmDialog('Leave the room?', 'You give up your seat. You can rejoin from the invite link if there is room.', 'Leave room', true)
    : await confirmDialog('Leave the table?', 'Your seat stays saved on this device. Use "Return to room" on the start page to come back.', 'Leave table');
  if (!ok) return;
  if (inLobby) { app.conn?.send({ type: 'leave' }); exitToLanding('', true); } else exitToLanding();
}

const rules = (): Promise<string> => dialog({ title: 'How to play', body: RULES_HTML, cls: 'wide', actions: [{ id: 'ok', label: 'Got it', cls: 'primary' }] });

const bannerActions: Record<string, (e: Event) => void> = {
  theme() {
    const light = document.documentElement.dataset.theme !== 'light';
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    store.set(THEME_KEY, light ? 'light' : 'dark');
    renderBanner();
  },
  sound() { audio.setSfxEnabled(!audio.isSfxEnabled()); renderBanner(); if (audio.isSfxEnabled()) audio.sfx('select'); },
  music() { audio.setMusicEnabled(!audio.isMusicEnabled()); renderBanner(); },
  rules() { void rules(); },
  copy() { void copyInvite(); },
  leave() { void leave(); },
  home(e) {
    e.preventDefault();
    if (app.seat) void leave();
  },
};

// ---------- boot ----------

function landingOpts(invite: string | null = null): Parameters<typeof initLanding>[0] {
  return { transport, onEnter: enter, onNewRoom: () => { setRoomUrl(null); }, invite };
}

async function boot(): Promise<void> {
  const theme = store.get(THEME_KEY) ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.dataset.theme = theme;
  $('#brandMark').innerHTML = brandMark();
  $('#copyIcon').innerHTML = icon('link', 18);
  $('#rulesBtn').innerHTML = icon('help');
  $('#leaveBtn').innerHTML = icon('exit');

  const unlock = (): void => { audio.unlock(); };
  addEventListener('pointerdown', unlock, { once: true, capture: true });
  addEventListener('keydown', unlock, { once: true, capture: true });
  if (embedded) {
    // party-embed.js copies every visible banner button except invite and leave; the hub banner should get only sound, music and rules.
    $('#themeBtn').hidden = true;
    audio.unlockIfAllowed();
  }

  document.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-banner]');
    if (el) bannerActions[el.dataset.banner!]?.(e);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && app.state) app.conn?.send({ type: 'sync' }); });

  bindLanding();
  bindLobby({ send, state: () => app.state, error: () => app.error }, () => void copyInvite());

  const plan = planBoot(location.search, (code) => store.get(seatKey(code)));
  if (plan.kind === 'resume') {
    try { return enter(await transport.resume(plan.code, plan.token)); } catch { store.del(seatKey(plan.code)); }
    initLanding(landingOpts(plan.code));
  } else if (plan.kind === 'invite') initLanding(landingOpts(plan.code));
  else initLanding(landingOpts());

  const as = params.get('as');
  if (params.has('mock') && (as === 'host' || as === 'guest')) {
    const name = store.get('pandemic-name') ?? 'Ada';
    const room = parseRoom(params.get('room')) || 'MOCK';
    return enter(as === 'host' ? await transport.create(name) : await transport.join(room, name));
  }
  render();
  focusLanding();
}

void boot();
