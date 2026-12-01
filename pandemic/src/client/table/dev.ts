// Dev harness for the table: a local hot-seat base game, a fake room for table talk, a bot and scenario jumps.
// Bundled to public/dev/table.js; open public/dev/table.html. Not part of the shipped app.
import { DISEASES, NEIGHBORS } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import { createGame, legalActions, reduce, viewFor } from '../../engine/base.ts';
import type { Action, Card, GameEvent, GameState, PlayerId } from '../../engine/types.ts';
import * as audio from '../audio/index.ts';
import { mountTable, soundControls } from './index.ts';
import type { TableDeps, TableRoom } from './index.ts';
import { waitingOn } from './model.ts';

const params = new URLSearchParams(location.search);
const NAMES = ['Ana', 'Ben', 'Cleo', 'Dev'];
const players = Math.min(4, Math.max(2, Number(params.get('players') ?? 3)));
const ROLES = ['medic', 'dispatcher', 'scientist', 'contingencyPlanner'] as const;

let seed = Number(params.get('seed') ?? Math.floor(Math.random() * 1e9));
let g: GameState = newGame();
let seq = 0;
let fixedSeat: number | null = params.get('seat') === null ? null : Number(params.get('seat'));
const online = NAMES.slice(0, players).map(() => true);
let nudge: TableRoom['nudge'] = null;

function newGame(): GameState {
  return createGame({
    mode: 'base', seed, epidemics: 5,
    players: NAMES.slice(0, players).map((name, i) => ({ id: `p${i}`, name, role: ROLES[i] })),
    firstPlayer: 'seat',
  } as never);
}

const seatOfPid = (pid: PlayerId | null): number => (pid ? Number(pid.slice(1)) : -1);
const actor = (): PlayerId => waitingOn(g) ?? g.turn.player;
const viewerSeat = (): number => fixedSeat ?? seatOfPid(actor());

const stateFns = new Set<(s: TableRoom) => void>();
const eventFns = new Set<(e: GameEvent[], seq: number) => void>();
const errorFns = new Set<(m: string) => void>();

function room(): TableRoom {
  const you = viewerSeat();
  return {
    you,
    players: g.players.map((p, i) => ({ name: p.name, online: online[i] ?? true, seat: i, role: p.role })),
    game: viewFor(g, `p${you}`),
    waiting: g.status === 'playing' ? seatOfPid(waitingOn(g)) : null,
    nudge,
    seq,
  };
}

function publish(events: GameEvent[]): void {
  if (events.length) {
    seq++;
    for (const f of eventFns) f(events, seq);
  }
  const s = room();
  for (const f of stateFns) f(s);
  drawBar();
}

function apply(pid: PlayerId, action: Action): boolean {
  const r = reduce(g, pid, action);
  if (!r.ok) {
    for (const f of errorFns) f(r.error);
    return false;
  }
  g = r.state;
  publish(r.events);
  return true;
}

const deps: TableDeps = {
  getState: room,
  onState: (f) => (stateFns.add(f), () => stateFns.delete(f)),
  onEvents: (f) => (eventFns.add(f), () => eventFns.delete(f)),
  onError: (f) => (errorFns.add(f), () => errorFns.delete(f)),
  send: (msg) => {
    if (msg.type === 'act') return apply(`p${viewerSeat()}`, msg.action as Action);
    const me = viewerSeat();
    if (msg.type === 'nudge') {
      const to = seatOfPid(waitingOn(g));
      if (to < 0 || to === me) return false;
      nudge = { id: (nudge?.id ?? 0) + 1, from: me, to, count: nudge && nudge.from === me && nudge.to === to ? nudge.count + 1 : 1 };
    }
    publish([]);
    return true;
  },
  audio,
  soundControls: true,
};

// ---------- bot ----------
const WEIGHT: Record<string, number> = { cure: 80, treat: 14, share: 6, buildStation: 3, drive: 8, directFlight: 3, charterFlight: 1, shuttleFlight: 3, dispatcherMove: 2, opsMove: 1, contingencyTake: 2, endActions: 1, discard: 1, proceed: 1, respond: 4, forecastOrder: 1 };

function botAction(): { pid: PlayerId; action: Action } | null {
  const pid = actor();
  const opts = legalActions(g, pid).filter((o) => o.action.t !== 'playEvent');
  if (!opts.length) return null;
  let total = 0;
  const w = opts.map((o) => (total += WEIGHT[o.action.t] ?? 1));
  const r = Math.random() * total;
  return { pid, action: opts[w.findIndex((x) => x >= r)]!.action };
}

function botTurn(): void {
  const start = g.turn.player;
  const events: GameEvent[] = [];
  for (let i = 0; i < 200 && g.status === 'playing'; i++) {
    const b = botAction();
    if (!b) break;
    const r = reduce(g, b.pid, b.action);
    if (!r.ok) break;
    g = r.state;
    events.push(...r.events);
    if (g.turn.player !== start && !g.pending) break;
  }
  publish(events);
}

function botStep(): void {
  const b = botAction();
  if (b) apply(b.pid, b.action);
}

// ---------- scenarios ----------
const city = (c: CityId): Card => ({ kind: 'city', city: c });
const cur = () => g.players.find((p) => p.id === g.turn.player)!;

function takeFromAnywhere(card: Card): void {
  const same = (c: Card) => JSON.stringify(c) === JSON.stringify(card);
  for (const pile of [g.playerDeck, g.playerDiscard, ...g.players.map((p) => p.hand)]) {
    const i = pile.findIndex(same);
    if (i >= 0) pile.splice(i, 1);
  }
}

function give(pid: PlayerId, cards: Card[]): void {
  const p = g.players.find((x) => x.id === pid)!;
  g.playerDeck.push(...p.hand);
  p.hand = [];
  for (const c of cards) {
    takeFromAnywhere(c);
    p.hand.push(c);
  }
}

function topOfPlayerDeck(cards: Card[]): void {
  for (const c of cards) takeFromAnywhere(c);
  g.playerDeck.unshift(...cards);
}

function epidemicsOnTop(n: number): void {
  const eps: Card[] = g.playerDeck.filter((c) => c.kind === 'epidemic').slice(0, n);
  g.playerDeck = g.playerDeck.filter((c) => !eps.includes(c));
  const rest: Card[] = g.playerDeck.filter((c) => c.kind !== 'epidemic');
  const nonEp = rest.slice(0, 2 - eps.length);
  g.playerDeck = [...eps, ...nonEp, ...g.playerDeck.filter((c) => !nonEp.includes(c))];
}

function safeTop(): void {
  const eps = g.playerDeck.filter((c) => c.kind === 'epidemic');
  const rest = g.playerDeck.filter((c) => c.kind !== 'epidemic');
  g.playerDeck = [...rest.slice(0, 2), ...eps, ...rest.slice(2)];
}

function setCubes(c: CityId, d: Disease, n: number): void {
  const had = g.cities[c].cubes[d];
  g.cities[c].cubes[d] = n;
  g.cubeSupply[d] -= n - had;
}

function infectNext(cities: CityId[]): void {
  g.infectionDeck = [...cities, ...g.infectionDeck.filter((c) => !cities.includes(c))];
  g.infectionDiscard = g.infectionDiscard.filter((c) => !cities.includes(c));
}

const endTurn = (): void => {
  apply(g.turn.player, { t: 'endActions' });
};

const SCENARIOS: Record<string, () => void> = {
  'Epidemic': () => { epidemicsOnTop(1); endTurn(); },
  'Double epidemic': () => { epidemicsOnTop(2); endTurn(); },
  'Outbreak chain': () => {
    safeTop();
    setCubes('bangkok', 'red', 3);
    setCubes('hongKong', 'red', 3);
    infectNext(['bangkok', 'lima']);
    endTurn();
  },
  'Ready to share': () => {
    const [a, b] = [cur(), g.players.find((p) => p.id !== g.turn.player)!];
    a.city = 'atlanta';
    b.city = 'atlanta';
    give(a.id, [city('atlanta'), city('lima'), { kind: 'event', event: 'airlift' }]);
    publish([]);
  },
  'Ready to cure': () => {
    const p = cur();
    p.city = 'atlanta';
    give(p.id, (['newYork', 'london', 'paris', 'madrid', 'essen'] as CityId[]).map(city));
    publish([]);
  },
  'Ready to win': () => {
    g.cures.yellow = 'cured';
    g.cures.black = 'cured';
    g.cures.red = 'cured';
    const p = cur();
    p.city = 'atlanta';
    give(p.id, (['newYork', 'london', 'paris', 'madrid', 'essen'] as CityId[]).map(city));
    publish([]);
  },
  'Eradicate next': () => {
    for (const c of Object.keys(g.cities) as CityId[]) setCubes(c, 'blue', 0);
    setCubes('atlanta', 'blue', 2);
    const p = cur();
    p.city = 'atlanta';
    g.cures.blue = 'cured';
    publish([]);
  },
  'Lose (outbreak 8)': () => {
    g.outbreaks = 7;
    safeTop();
    setCubes('lima', 'yellow', 3);
    infectNext(['lima']);
    endTurn();
  },
  'Low cubes': () => {
    g.cubeSupply.red = 2;
    g.cubeSupply.blue = 0;
    publish([]);
  },
  'Hand limit': () => {
    const p = cur();
    give(p.id, (['newYork', 'london', 'paris', 'madrid', 'essen', 'lima', 'tokyo'] as CityId[]).map(city));
    safeTop();
    endTurn();
  },
  'Events everywhere': () => {
    const others = g.players.filter((p) => p.id !== g.turn.player);
    if (others[0]) give(others[0].id, [{ kind: 'event', event: 'airlift' }, { kind: 'event', event: 'governmentGrant' }, city('cairo')]);
    if (others[1]) give(others[1].id, [{ kind: 'event', event: 'oneQuietNight' }, { kind: 'event', event: 'resilientPopulation' }]);
    give(g.turn.player, [{ kind: 'event', event: 'forecast' }, city('tokyo'), city('lima'), city('chicago')]);
    publish([]);
  },
  'Dispatcher turn': () => {
    const d = g.players.find((p) => p.role === 'dispatcher');
    if (d) g.turn = { ...g.turn, player: d.id, actionsLeft: 4, phase: 'actions', used: [] };
    publish([]);
  },
};

// ---------- dev bar ----------
const bar = document.getElementById('devbar')!;
function btn(label: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', fn);
  return b;
}
function drawBar(): void {
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', 'Viewer seat');
  sel.innerHTML = `<option value="">Follow actor (hot seat)</option>${g.players.map((p, i) => `<option value="${i}" ${fixedSeat === i ? 'selected' : ''}>View as ${p.name}</option>`).join('')}`;
  sel.addEventListener('change', () => {
    fixedSeat = sel.value === '' ? null : Number(sel.value);
    publish([]);
  });
  const scen = document.createElement('select');
  scen.setAttribute('aria-label', 'Scenario');
  scen.innerHTML = `<option value="">Scenario...</option>${Object.keys(SCENARIOS).map((k) => `<option>${k}</option>`).join('')}`;
  scen.addEventListener('change', () => {
    const f = SCENARIOS[scen.value];
    scen.value = '';
    f?.();
  });
  bar.replaceChildren(
    btn('Bot step', botStep), btn('Bot turn', botTurn),
    scen, sel,
    btn('Nudge me (as other)', () => {
      const me = viewerSeat();
      const from = (me + 1) % players;
      nudge = { id: (nudge?.id ?? 0) + 1, from, to: me, count: nudge?.to === me ? nudge.count + 1 : 1 };
      publish([]);
    }),
    btn('New game', () => {
      seed = Math.floor(Math.random() * 1e9);
      g = newGame();
      publish([]);
    }),
    soundControls(audio));
}

drawBar();
const handle = mountTable(document.getElementById('table')!, deps);
Object.assign(window as object, {
  dev: {
    get state() { return g; }, set state(s: GameState) { g = s; publish([]); },
    publish, apply, botTurn, botStep, SCENARIOS, handle, NEIGHBORS, DISEASES,
    seat(n: number | null) {
      fixedSeat = n;
      publish([]);
    },
    newGame(s: number) {
      seed = s;
      g = newGame();
      publish([]);
    },
  },
});
