// Pure scheduling layer: no WebAudio, no DOM. Everything here runs in node.
import type { MusicState, SfxKind } from './index.ts';

export const SFX_PRESENCE: Record<SfxKind, true> = {
  move: true, teleport: true, share: true, cure: true, eradicate: true, epidemic: true, outbreak: true,
  pandemic: true, infect: true, build: true, treat: true, event: true, draw: true, nudge: true,
  select: true, error: true, win: true, tick: true,
};
export const SFX_KINDS = Object.keys(SFX_PRESENCE) as SfxKind[];

export const MAX_LEVEL = 8;
export function clampLevel(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(MAX_LEVEL, Math.max(0, Math.round(n)));
}

export type Gesture = 'none' | 'collapse' | 'resolve';
export type MoodName = 'ambient' | 'calm' | 'uneasy' | 'tense' | 'frantic' | 'dread' | 'lost' | 'won';

export interface Layers {
  drone: number;
  pad: number;
  pulse: number;
  ostinato: number;
  ostinatoDensity: number;
  perc: number;
  heartbeat: number;
  stabs: number;
}

export interface SceneSpec {
  key: string;
  state: MusicState;
  level: number;
  mood: MoodName;
  tension: number;
  bpm: number;
  layers: Layers;
  gesture: Gesture;
  /** semitones above the root for ostinato notes */
  scale: readonly number[];
  /** semitones above the root for the sustained pad chord */
  chord: readonly number[];
  /** extra detuned cluster note on the drone, in semitones above root, or null */
  cluster: number | null;
  /** drone/pad lowpass cutoff in Hz */
  brightness: number;
}

const ROOT_PENTA = [0, 2, 7, 9, 12, 14, 19, 21];
const MINOR = [0, 2, 3, 7, 8, 10, 12, 14];
const PHRYGIAN = [0, 1, 3, 7, 8, 12, 13, 15];
const DIM = [0, 1, 3, 6, 7, 12, 13, 18];
const MAJOR_PENTA = [0, 4, 7, 9, 12, 16, 19, 21];

interface LevelRow {
  mood: MoodName;
  tension: number;
  bpm: number;
  layers: Layers;
  scale: readonly number[];
  chord: readonly number[];
  cluster: number | null;
  brightness: number;
}

const L = (drone: number, pad: number, pulse: number, ostinato: number, ostinatoDensity: number, perc: number, heartbeat: number, stabs: number): Layers =>
  ({ drone, pad, pulse, ostinato, ostinatoDensity, perc, heartbeat, stabs });

/** Index = outbreak count. 0-1 calm, 2-3 uneasy, 4-5 tense, 6-7 frantic, 8 dread. */
const LEVELS: readonly LevelRow[] = [
  { mood: 'calm', tension: 0.05, bpm: 60, layers: L(0.5, 0.5, 0, 0.12, 0.25, 0, 0, 0), scale: ROOT_PENTA, chord: [0, 7, 14], cluster: null, brightness: 380 },
  { mood: 'calm', tension: 0.12, bpm: 64, layers: L(0.55, 0.5, 0, 0.2, 0.4, 0, 0, 0), scale: ROOT_PENTA, chord: [0, 7, 14, 21], cluster: null, brightness: 420 },
  { mood: 'uneasy', tension: 0.26, bpm: 70, layers: L(0.6, 0.45, 0, 0.35, 0.6, 0, 0, 0.25), scale: MINOR, chord: [0, 3, 7, 14], cluster: 1, brightness: 460 },
  { mood: 'uneasy', tension: 0.36, bpm: 76, layers: L(0.65, 0.4, 0, 0.45, 0.7, 0, 0, 0.4), scale: MINOR, chord: [0, 3, 7, 8], cluster: 1, brightness: 520 },
  { mood: 'tense', tension: 0.5, bpm: 88, layers: L(0.7, 0.35, 0.35, 0.5, 0.8, 0.25, 0.35, 0.45), scale: PHRYGIAN, chord: [0, 3, 7, 8], cluster: 1, brightness: 600 },
  { mood: 'tense', tension: 0.62, bpm: 96, layers: L(0.7, 0.3, 0.45, 0.55, 0.85, 0.35, 0.5, 0.55), scale: PHRYGIAN, chord: [0, 3, 6, 8], cluster: 1, brightness: 680 },
  { mood: 'frantic', tension: 0.78, bpm: 118, layers: L(0.75, 0.25, 0.6, 0.65, 1, 0.6, 0.5, 0.75), scale: DIM, chord: [0, 3, 6, 10], cluster: 6, brightness: 820 },
  { mood: 'frantic', tension: 0.9, bpm: 132, layers: L(0.8, 0.2, 0.7, 0.7, 1, 0.8, 0.55, 0.9), scale: DIM, chord: [0, 3, 6, 9], cluster: 6, brightness: 940 },
  { mood: 'dread', tension: 1, bpm: 52, layers: L(0.95, 0.35, 0.25, 0.3, 0.3, 0.15, 0.8, 0.6), scale: DIM, chord: [0, 1, 6, 7], cluster: 6, brightness: 520 },
];

export function levelRow(level: number): LevelRow {
  return LEVELS[clampLevel(level)] as LevelRow;
}

export function tensionOf(state: MusicState, outbreaks: number): number {
  if (state === 'idle' || state === 'won') return 0;
  if (state === 'lost') return 1;
  return levelRow(outbreaks).tension;
}

export function sceneFor(state: MusicState, outbreaks: number): SceneSpec {
  const level = clampLevel(outbreaks);
  if (state === 'idle') {
    return { key: 'idle', state, level: 0, mood: 'ambient', tension: 0, bpm: 48, gesture: 'none', scale: ROOT_PENTA, chord: [0, 7, 14], cluster: null, brightness: 300, layers: L(0.3, 0.4, 0, 0.06, 0.15, 0, 0, 0) };
  }
  if (state === 'lost') {
    return { key: 'lost', state, level: MAX_LEVEL, mood: 'lost', tension: 1, bpm: 40, gesture: 'collapse', scale: DIM, chord: [0, 3, 6], cluster: 1, brightness: 260, layers: L(0.7, 0.18, 0, 0, 0, 0, 0, 0.12) };
  }
  if (state === 'won') {
    return { key: 'won', state, level: 0, mood: 'won', tension: 0, bpm: 72, gesture: 'resolve', scale: MAJOR_PENTA, chord: [0, 4, 7, 14], cluster: null, brightness: 700, layers: L(0.4, 0.55, 0, 0.3, 0.45, 0, 0, 0) };
  }
  const r = levelRow(level);
  return { key: `game:${level}`, state, level, mood: r.mood, tension: r.tension, bpm: r.bpm, gesture: 'none', scale: r.scale, chord: r.chord, cluster: r.cluster, brightness: r.brightness, layers: r.layers };
}

export function fadeSeconds(from: SceneSpec | null, to: SceneSpec): number {
  if (to.state === 'lost') return 1.2;
  if (to.state === 'won') return 1.6;
  if (!from) return 2.2;
  if (from.state === 'game' && to.state === 'game') return 2.5;
  return 3;
}

export interface SceneHandle { readonly id: number }
export interface MusicDriver {
  start(spec: SceneSpec, fadeIn: number): SceneHandle;
  /** `done` is called once the scene's nodes are released. */
  stop(handle: SceneHandle, fadeOut: number, done: () => void): void;
}

const MAX_FADING = 2;

/** Decides what plays when; the driver does the WebAudio work. */
export class MusicController {
  private desired: SceneSpec | null = null;
  private active: { spec: SceneSpec; handle: SceneHandle } | null = null;
  private fading: { handle: SceneHandle; release: () => void }[] = [];
  private enabled = true;
  private ready = false;

  private readonly driver: MusicDriver;
  constructor(driver: MusicDriver) { this.driver = driver; }

  set(state: MusicState, outbreaks: number): void {
    const spec = sceneFor(state, outbreaks);
    if (this.desired?.key === spec.key) return;
    this.desired = spec;
    this.apply();
  }

  setEnabled(on: boolean): void {
    if (this.enabled === on) return;
    this.enabled = on;
    this.apply();
  }

  /** Becomes true once an audio context exists. */
  setReady(on: boolean): void {
    if (this.ready === on) return;
    this.ready = on;
    this.apply();
  }

  snapshot(): { activeKey: string | null; desiredKey: string | null; fading: number } {
    return { activeKey: this.active?.spec.key ?? null, desiredKey: this.desired?.key ?? null, fading: this.fading.length };
  }

  private apply(): void {
    const target = this.enabled && this.ready ? this.desired : null;
    if ((target?.key ?? null) === (this.active?.spec.key ?? null)) return;
    const from = this.active?.spec ?? null;
    if (this.active) {
      const old = this.active.handle;
      const fade = target ? fadeSeconds(from, target) : 1.2;
      const entry = { handle: old, release: () => { this.fading = this.fading.filter(f => f !== entry); } };
      this.fading.push(entry);
      this.active = null;
      this.driver.stop(old, fade, entry.release);
      while (this.fading.length > MAX_FADING) {
        const oldest = this.fading[0] as { handle: SceneHandle; release: () => void };
        this.driver.stop(oldest.handle, 0.05, oldest.release);
        this.fading.shift();
      }
    }
    if (target) this.active = { spec: target, handle: this.driver.start(target, fadeSeconds(from, target)) };
  }
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export const SFX_KEY = 'pandemic-sfx';
export const MUSIC_KEY = 'pandemic-music';

/** Channel levels are 0..1. Existing saved mute flags map to the slider endpoints. */
export class Settings {
  private sfx: number;
  private music: number;
  private readonly storage: StorageLike | null;
  constructor(storage: StorageLike | null) {
    this.storage = storage;
    this.sfx = this.read(SFX_KEY);
    this.music = this.read(MUSIC_KEY);
  }
  get sfxOn(): boolean { return this.sfx > 0; }
  get musicOn(): boolean { return this.music > 0; }
  get sfxVolume(): number { return this.sfx; }
  get musicVolume(): number { return this.music; }
  setSfx(on: boolean): void { this.setSfxVolume(Number(on)); }
  setMusic(on: boolean): void { this.setMusicVolume(Number(on)); }
  setSfxVolume(volume: number): void { this.sfx = this.write(SFX_KEY, volume); }
  setMusicVolume(volume: number): void { this.music = this.write(MUSIC_KEY, volume); }
  private read(key: string): number {
    try {
      const value = this.storage?.getItem(key);
      if (value === 'false') return 0;
      if (!value?.trim()) return 1;
      const volume = Number(value);
      if (volume >= 0 && volume <= 1) return volume;
    } catch { /* storage blocked */ }
    return 1;
  }
  private write(key: string, volume: number): number {
    const bounded = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0;
    try { this.storage?.setItem(key, String(bounded)); } catch { /* storage blocked */ }
    return bounded;
  }
}

const MIN_GAP: Partial<Record<SfxKind, number>> = { tick: 0.05, select: 0.04, move: 0.12, error: 0.15, draw: 0.06, infect: 0.05 };
const DEFAULT_GAP = 0.03;

/** Drops same-kind sfx that arrive faster than they can sound distinct. */
export class SfxGate {
  private last = new Map<SfxKind, number>();
  allow(kind: SfxKind, nowSec: number): boolean {
    const prev = this.last.get(kind);
    if (prev !== undefined && nowSec - prev < (MIN_GAP[kind] ?? DEFAULT_GAP)) return false;
    this.last.set(kind, nowSec);
    return true;
  }
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
