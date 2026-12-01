// Animation director. Pure core: GameEvent[] -> timeline items with durations, plus what the HUD must still hold back
// while the timeline plays. The runner sequences items through an injected `play`, so node tests drive it with a fake clock.
import { isAdjacent } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import type { Card, CureStatus, GameEvent, LossReason, PlayerId } from '../../engine/types.ts';

export const EPIDEMIC_STEP_MS = 5000;

export const DURATION = {
  drive: 900,
  teleport: 1400,
  share: 1300,
  treat: 700,
  build: 1000,
  cure: 2400,
  eradicate: 3200,
  infect: 750,
  spread: 420,
  outbreak: 2000,
  prevented: 400,
  draw: 350,
  drawEpidemic: 1400,
  event: 1000,
  store: 700,
  forecast: 900,
  quiet: 1200,
  removeInfection: 900,
  turn: 1100,
  won: 6000,
  lost: 6000,
} as const;

export type ArcKind = 'drive' | 'direct' | 'charter' | 'shuttle' | 'airlift';
export type EpidemicStep = 'increase' | 'infect' | 'intensify';

/** A cube batch that lands when its item starts. */
export interface CubeLanding {
  city: CityId;
  disease: Disease;
  n: number;
}

export type ItemBody =
  | { k: 'move'; player: PlayerId; from: CityId; to: CityId; arc: ArcKind; teleport: boolean }
  | { k: 'share'; from: PlayerId; to: PlayerId; city: CityId }
  | { k: 'treat'; city: CityId; disease: Disease; n: number }
  | { k: 'build'; city: CityId }
  | { k: 'cure'; disease: Disease }
  | { k: 'eradicate'; disease: Disease }
  | { k: 'infect'; city: CityId; disease: Disease }
  | { k: 'spread'; from: CityId | null; city: CityId; disease: Disease }
  | { k: 'prevented'; city: CityId; disease: Disease }
  | { k: 'outbreak'; city: CityId; disease: Disease; count: number; chain: number; cause: CityId | null }
  | { k: 'epidemic'; step: EpidemicStep; ordinal: number; of: number; rate?: number; rateIndex?: number; city?: CityId; disease?: Disease; cards?: number }
  | { k: 'draw'; player: PlayerId; card: Card; epidemic: boolean }
  | { k: 'event'; player: PlayerId; event: string }
  | { k: 'store'; player: PlayerId; event: string }
  | { k: 'forecast'; player: PlayerId }
  | { k: 'quiet' }
  | { k: 'removeInfection'; city: CityId }
  | { k: 'turn'; player: PlayerId }
  | { k: 'end'; result: 'won' | 'lost'; reason: LossReason | null };

export type TimelineItem = ItemBody & { ms: number; cubes: CubeLanding[] };

const ARC: Record<string, ArcKind> = {
  drive: 'drive', directFlight: 'direct', charterFlight: 'charter', shuttleFlight: 'shuttle', airlift: 'airlift', opsMove: 'charter',
};

type Data = Record<string, unknown>;
const str = <T extends string>(d: Data, k: string): T => d[k] as T;
const num = (d: Data, k: string): number => Number(d[k] ?? 0);

/** Turn the events of one accepted action into a timeline. Cube events fold into the item that caused them. */
export function planTimeline(events: readonly GameEvent[]): TimelineItem[] {
  const out: TimelineItem[] = [];
  const of = events.filter((e) => e.tag === 'epidemic' && (e.data as Data | undefined)?.step === 'increase').length;
  let ordinal = 0;
  let lastOutbreak: CityId | null = null;
  const push = (body: ItemBody, ms: number): void => {
    out.push({ ...body, ms, cubes: [] } as TimelineItem);
  };

  for (const e of events) {
    const d = (e.data ?? {}) as Data;
    switch (e.tag) {
      case 'move': {
        const via = str<string>(d, 'via');
        const from = str<CityId>(d, 'from');
        const to = str<CityId>(d, 'to');
        const adjacent = isAdjacent(from, to);
        const arc: ArcKind = ARC[via] ?? (adjacent ? 'drive' : 'direct');
        const teleport = !(via === 'drive' || (via === 'dispatch' && adjacent));
        push({ k: 'move', player: str(d, 'player'), from, to, arc: teleport && arc === 'drive' ? 'direct' : arc, teleport }, teleport ? DURATION.teleport : DURATION.drive);
        break;
      }
      case 'share':
        push({ k: 'share', from: str(d, 'from'), to: str(d, 'to'), city: str(d, 'city') }, DURATION.share);
        break;
      case 'treat':
        push({ k: 'treat', city: str(d, 'city'), disease: str(d, 'disease'), n: num(d, 'n') }, DURATION.treat);
        break;
      case 'station':
        if (d.removed !== undefined || d.by !== undefined) push({ k: 'build', city: str(d, 'city') }, DURATION.build);
        break;
      case 'cure':
        push({ k: 'cure', disease: str(d, 'disease') }, DURATION.cure);
        break;
      case 'eradicate':
        push({ k: 'eradicate', disease: str(d, 'disease') }, DURATION.eradicate);
        break;
      case 'infect':
        if (d.source === 'setup') break;
        push({ k: 'infect', city: str(d, 'city'), disease: str(d, 'disease') }, DURATION.infect);
        break;
      case 'cubes': {
        if (d.source === 'setup') break;
        const landing: CubeLanding = { city: str(d, 'city'), disease: str(d, 'disease'), n: num(d, 'n') };
        const prev = out.at(-1);
        const owner =
          d.source === 'outbreak' ? null
          : d.source === 'epidemic' ? (prev?.k === 'epidemic' && prev.step === 'infect' && prev.city === landing.city ? prev : null)
          : prev?.k === 'infect' && prev.city === landing.city ? prev : null;
        if (owner) owner.cubes.push(landing);
        else {
          push({ k: 'spread', from: d.source === 'outbreak' ? lastOutbreak : null, city: landing.city, disease: landing.disease }, DURATION.spread);
          out.at(-1)!.cubes.push(landing);
        }
        break;
      }
      case 'cubesPrevented':
        if (d.source === 'setup') break;
        push({ k: 'prevented', city: str(d, 'city'), disease: str(d, 'disease') }, DURATION.prevented);
        break;
      case 'outbreak':
        lastOutbreak = str<CityId>(d, 'city');
        push({ k: 'outbreak', city: lastOutbreak, disease: str(d, 'disease'), count: num(d, 'count'), chain: num(d, 'chain'), cause: (d.cause as CityId | null) ?? null }, DURATION.outbreak);
        break;
      case 'epidemic': {
        const step = str<EpidemicStep>(d, 'step');
        if (step === 'increase') ordinal++;
        const n = Math.max(ordinal, 1);
        const total = Math.max(of, n);
        if (step === 'increase') push({ k: 'epidemic', step, ordinal: n, of: total, rate: num(d, 'rate'), rateIndex: num(d, 'rateIndex') }, EPIDEMIC_STEP_MS);
        else if (step === 'infect') push({ k: 'epidemic', step, ordinal: n, of: total, city: str<CityId>(d, 'city'), disease: str<Disease>(d, 'disease') }, EPIDEMIC_STEP_MS);
        else push({ k: 'epidemic', step: 'intensify', ordinal: n, of: total, cards: num(d, 'cards') }, EPIDEMIC_STEP_MS);
        break;
      }
      case 'draw': {
        const card = d.card as Card;
        const epidemic = card?.kind === 'epidemic';
        push({ k: 'draw', player: str(d, 'player'), card, epidemic }, epidemic ? DURATION.drawEpidemic : DURATION.draw);
        break;
      }
      case 'event':
        push({ k: 'event', player: str(d, 'player'), event: str(d, 'event') }, DURATION.event);
        break;
      case 'store':
        push({ k: 'store', player: str(d, 'player'), event: str(d, 'event') }, DURATION.store);
        break;
      case 'forecast':
        push({ k: 'forecast', player: str(d, 'player') }, DURATION.forecast);
        break;
      case 'quietNight': case 'infectSkipped':
        push({ k: 'quiet' }, DURATION.quiet);
        break;
      case 'removeInfectionCard':
        push({ k: 'removeInfection', city: str(d, 'city') }, DURATION.removeInfection);
        break;
      case 'turn':
        push({ k: 'turn', player: str(d, 'player') }, DURATION.turn);
        break;
      case 'win':
        push({ k: 'end', result: 'won', reason: null }, DURATION.won);
        break;
      case 'lose':
        push({ k: 'end', result: 'lost', reason: (d.reason as LossReason | undefined) ?? null }, DURATION.lost);
        break;
      default:
        break;
    }
  }
  return out;
}

export const totalMs = (items: readonly TimelineItem[]): number => items.reduce((n, i) => n + i.ms, 0);

/** What the HUD still hides because these items have not started: cubes, outbreak steps, the rate marker and cure markers. */
export interface Held {
  cubes: Map<CityId, Partial<Record<Disease, number>>>;
  outbreaks: number;
  /** infection rate index to show instead of the state's, or null */
  rateIndex: number | null;
  cures: Partial<Record<Disease, CureStatus>>;
  /** cubes per colour still to leave the supply */
  supply: Partial<Record<Disease, number>>;
  /** the win or loss has not been shown yet: the HUD keeps showing a game in progress */
  ending: boolean;
}

export function heldBack(items: readonly TimelineItem[]): Held {
  const cubes = new Map<CityId, Partial<Record<Disease, number>>>();
  let outbreaks = 0;
  let rateIndex: number | null = null;
  let ending = false;
  const supply: Partial<Record<Disease, number>> = {};
  const cures: Partial<Record<Disease, CureStatus>> = {};
  for (const it of items) {
    for (const c of it.cubes) {
      const rec = cubes.get(c.city) ?? {};
      rec[c.disease] = (rec[c.disease] ?? 0) + c.n;
      cubes.set(c.city, rec);
      supply[c.disease] = (supply[c.disease] ?? 0) + c.n;
    }
    if (it.k === 'outbreak') outbreaks++;
    if (it.k === 'epidemic' && it.step === 'increase' && rateIndex === null) rateIndex = Math.max(0, (it.rateIndex ?? 1) - 1);
    if (it.k === 'cure') cures[it.disease] = 'uncured';
    if (it.k === 'eradicate' && cures[it.disease] !== 'uncured') cures[it.disease] = 'cured';
    if (it.k === 'end') ending = true;
  }
  return { cubes, supply, outbreaks, rateIndex, cures, ending };
}

// ---------- runner ----------

export interface RunnerDeps {
  /** start the item's effects; the runner waits `item.ms` (or until skipped) */
  play(item: TimelineItem): void;
  /** stop every running effect immediately (skip) */
  stop(): void;
  /** the queue or busy flag changed */
  onChange(): void;
  sleep(ms: number, signal: AbortSignal): Promise<void>;
}

export interface Runner {
  enqueue(items: readonly TimelineItem[]): void;
  skip(): void;
  readonly busy: boolean;
  /** items not yet started, across every queued batch */
  remaining(): readonly TimelineItem[];
  /** the item playing now */
  current(): TimelineItem | null;
}

export function createRunner(deps: RunnerDeps): Runner {
  const queue: TimelineItem[] = [];
  let playing: TimelineItem | null = null;
  let abort: AbortController | null = null;
  let running = false;

  async function pump(): Promise<void> {
    if (running) return;
    running = true;
    while (queue.length) {
      playing = queue.shift()!;
      abort = new AbortController();
      deps.play(playing);
      deps.onChange();
      await deps.sleep(playing.ms, abort.signal);
    }
    playing = null;
    abort = null;
    running = false;
    deps.onChange();
  }

  return {
    enqueue(items) {
      const visible = items.filter((i) => i.ms > 0);
      if (!visible.length) return;
      queue.push(...visible);
      deps.onChange();
      void pump();
    },
    skip() {
      if (!running) return;
      queue.length = 0;
      abort?.abort();
      deps.stop();
    },
    get busy() {
      return running;
    },
    remaining: () => queue,
    current: () => playing,
  };
}

/** setTimeout-backed sleep that resolves early when the signal aborts. */
export function realSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const t = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      resolve();
    }, { once: true });
  });
}
