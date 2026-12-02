// Runtime: owns the AudioContext, master chain, sfx playback, mute state and visibility handling.
import type { MusicState, SfxKind } from './index.ts';
import { createMusicDriver, type MusicRuntime, type Timer } from './music.ts';
import { MusicController, Settings, SfxGate, type StorageLike } from './plan.ts';
import { RECIPES, type NoiseVoice, type Recipe, type ToneVoice } from './recipes.ts';

export interface DocLike {
  hidden: boolean;
  addEventListener(type: string, fn: () => void, opts?: unknown): void;
  removeEventListener(type: string, fn: () => void): void;
}

export interface AudioEnv {
  createContext: () => AudioContext | null;
  storage: StorageLike | null;
  doc: DocLike | null;
  timer: Timer;
}

export interface AudioStats {
  supported: boolean;
  unlocked: boolean;
  contextState: string;
  sfxPlayed: number;
  sfxDropped: number;
  voicesStarted: number;
  liveScenes: number;
  activeScene: string | null;
  desiredScene: string | null;
  fadingScenes: number;
  sfxOn: boolean;
  musicOn: boolean;
}

const GESTURES = ['pointerdown', 'keydown', 'touchend'];
const SFX_GAIN = 0.85;
const MUSIC_GAIN = 0.5;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private unsupported = false;
  private unlocked = false;
  private sfxBus: GainNode | null = null;
  private reverbIn: GainNode | null = null;
  private sfxVolume: GainNode | null = null;
  private musicVolume: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private music: MusicRuntime | null = null;
  private readonly settings: Settings;
  private readonly gate = new SfxGate();
  private readonly controller: MusicController;
  private readonly driverProxy: MusicRuntime;
  private suspendedByHide = false;
  private played = 0;
  private dropped = 0;
  private voices = 0;
  private gestureFn: (() => void) | null = null;
  private visFn: (() => void) | null = null;

  private readonly env: AudioEnv;
  constructor(env: AudioEnv) {
    this.env = env;
    this.settings = new Settings(env.storage);
    this.driverProxy = {
      start: (spec, fade) => (this.music as MusicRuntime).start(spec, fade),
      stop: (h, fade, done) => (this.music as MusicRuntime).stop(h, fade, done),
      liveScenes: () => this.music?.liveScenes() ?? 0,
    };
    this.controller = new MusicController(this.driverProxy);
    this.controller.setEnabled(this.settings.musicOn);
    if (env.doc) {
      this.visFn = () => this.onVisibility();
      env.doc.addEventListener('visibilitychange', this.visFn);
      this.gestureFn = () => this.unlock();
      for (const g of GESTURES) env.doc.addEventListener(g, this.gestureFn, { capture: true, passive: true });
    }
  }

  unlock(): void {
    if (!this.ensureContext()) return;
    const ctx = this.ctx as AudioContext;
    if (this.env.doc?.hidden) { this.unlocked = true; return; }
    if (ctx.state !== 'running') void Promise.resolve(ctx.resume()).catch(() => {});
    if (!this.unlocked) {
      this.unlocked = true;
      this.controller.setReady(true);
    }
    if (this.gestureFn && this.env.doc) {
      for (const g of GESTURES) this.env.doc.removeEventListener(g, this.gestureFn);
      this.gestureFn = null;
    }
  }

  /** Unlocks without a gesture on this page when the browser already allows sound here: inside the hub lobby's
   *  iframe, which delegates autoplay, the hub page's own first click counts. Otherwise it waits for a gesture. */
  unlockIfAllowed(): void {
    if (!this.ensureContext()) return;
    const ctx = this.ctx as AudioContext;
    if (ctx.state === 'running') return this.unlock();
    void Promise.resolve(ctx.resume()).then(() => { if (ctx.state === 'running') this.unlock(); }, () => {});
  }

  sfx(kind: SfxKind): void {
    if (!this.settings.sfxOn) return;
    if (!this.ensureContext() || this.suspendedByHide) return;
    const ctx = this.ctx as AudioContext;
    const recipe = RECIPES[kind];
    if (!recipe || !this.gate.allow(kind, ctx.currentTime)) { this.dropped++; return; }
    if (ctx.state !== 'running') void Promise.resolve(ctx.resume()).catch(() => {});
    this.play(ctx, recipe);
    this.played++;
  }

  setMusic(outbreaks: number, state: MusicState): void {
    this.controller.set(state, outbreaks);
  }

  setSfxEnabled(on: boolean): void { this.setSfxVolume(Number(on)); }
  isSfxEnabled(): boolean { return this.settings.sfxOn; }
  getSfxVolume(): number { return this.settings.sfxVolume; }
  setSfxVolume(level: number): void {
    this.settings.setSfxVolume(level);
    this.updateVolume(this.sfxVolume, this.settings.sfxVolume);
  }
  setMusicEnabled(on: boolean): void { this.setMusicVolume(Number(on)); }
  isMusicEnabled(): boolean { return this.settings.musicOn; }
  getMusicVolume(): number { return this.settings.musicVolume; }
  setMusicVolume(level: number): void {
    this.settings.setMusicVolume(level);
    this.updateVolume(this.musicVolume, this.settings.musicVolume);
    this.controller.setEnabled(this.settings.musicOn);
  }

  private updateVolume(bus: GainNode | null, level: number): void {
    if (!this.ctx || !bus) return;
    const now = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    if (level === 0) bus.gain.setValueAtTime(0, now);
    else bus.gain.setTargetAtTime(level, now, 0.02);
  }

  stats(): AudioStats {
    const snap = this.controller.snapshot();
    return {
      supported: !this.unsupported,
      unlocked: this.unlocked,
      contextState: this.ctx?.state ?? 'none',
      sfxPlayed: this.played,
      sfxDropped: this.dropped,
      voicesStarted: this.voices,
      liveScenes: this.driverProxy.liveScenes(),
      activeScene: snap.activeKey,
      desiredScene: snap.desiredKey,
      fadingScenes: snap.fading,
      sfxOn: this.settings.sfxOn,
      musicOn: this.settings.musicOn,
    };
  }

  private onVisibility(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.env.doc?.hidden) {
      this.suspendedByHide = true;
      void Promise.resolve(ctx.suspend()).catch(() => {});
    } else if (this.suspendedByHide) {
      this.suspendedByHide = false;
      if (this.unlocked) void Promise.resolve(ctx.resume()).catch(() => {});
    }
  }

  private ensureContext(): boolean {
    if (this.ctx) return true;
    if (this.unsupported) return false;
    let ctx: AudioContext | null = null;
    try { ctx = this.env.createContext(); } catch { ctx = null; }
    if (!ctx) { this.unsupported = true; return false; }
    this.ctx = ctx;
    this.buildGraph(ctx);
    return true;
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = 0.9;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 8;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.25;
    master.connect(limiter);
    limiter.connect(ctx.destination);

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_GAIN;
    const sfxVolume = ctx.createGain();
    sfxVolume.gain.value = this.settings.sfxVolume;
    sfxBus.connect(sfxVolume).connect(master);
    const musicBus = ctx.createGain();
    musicBus.gain.value = MUSIC_GAIN;
    const musicVolume = ctx.createGain();
    musicVolume.gain.value = this.settings.musicVolume;
    musicBus.connect(musicVolume).connect(master);

    const noise = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * 2)), ctx.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    const len = Math.floor(ctx.sampleRate * 2.4);
    const imp = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = imp.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    const reverb = (channel: GainNode): GainNode => {
      const input = ctx.createGain();
      const conv = ctx.createConvolver();
      conv.buffer = imp;
      const wetOut = ctx.createGain();
      wetOut.gain.value = 0.45;
      input.connect(conv).connect(wetOut).connect(channel);
      return input;
    };

    this.sfxBus = sfxBus;
    this.sfxVolume = sfxVolume;
    this.musicVolume = musicVolume;
    this.reverbIn = reverb(sfxVolume);
    this.noise = noise;
    this.music = createMusicDriver({ ctx, out: musicBus, reverbIn: reverb(musicVolume), noise, timer: this.env.timer });
  }

  private play(ctx: AudioContext, recipe: Recipe): void {
    const t0 = ctx.currentTime + 0.012;
    const out = ctx.createGain();
    out.gain.value = recipe.gain;
    out.connect(this.sfxBus as GainNode);
    if (recipe.wet > 0) {
      const wet = ctx.createGain();
      wet.gain.value = recipe.wet;
      out.connect(wet);
      wet.connect(this.reverbIn as GainNode);
    }
    for (const v of recipe.voices) {
      if (v.k === 'tone') this.tone(ctx, out, t0, v);
      else this.noiseVoice(ctx, out, t0, v);
      this.voices++;
    }
  }

  private envelope(ctx: AudioContext, dest: AudioNode, t: number, d: number, g: number, a = 0.004, r?: number): GainNode {
    const env = ctx.createGain();
    const attack = Math.min(a, d * 0.5);
    const rel = Math.min(r ?? d - attack, d - attack);
    const holdEnd = t + d - rel;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(g, t + attack);
    if (holdEnd > t + attack) env.gain.setValueAtTime(g, holdEnd);
    env.gain.exponentialRampToValueAtTime(0.0001, t + d);
    env.connect(dest);
    return env;
  }

  private pannerFor(ctx: AudioContext, dest: AudioNode, pan?: number): AudioNode {
    if (!pan || typeof ctx.createStereoPanner !== 'function') return dest;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(dest);
    return p;
  }

  private tone(ctx: AudioContext, out: AudioNode, t0: number, v: ToneVoice): void {
    const t = t0 + v.t;
    const dest = this.pannerFor(ctx, out, v.pan);
    const env = this.envelope(ctx, dest, t, v.d, v.g * (v.det ? 0.6 : 1), v.a, v.r);
    let head: AudioNode = env;
    if (v.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(v.lp, t);
      if (v.lp2) f.frequency.exponentialRampToValueAtTime(v.lp2, t + v.d);
      f.connect(env);
      head = f;
    }
    const dets = v.det ? [-v.det, v.det] : [0];
    for (const c of dets) {
      const osc = ctx.createOscillator();
      osc.type = v.w;
      osc.frequency.setValueAtTime(v.f, t);
      if (v.f2) osc.frequency.exponentialRampToValueAtTime(v.f2, t + v.d);
      osc.detune.value = c;
      if (v.vib) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = v.vib.rate;
        const lg = ctx.createGain();
        lg.gain.value = v.vib.depth;
        lfo.connect(lg); lg.connect(osc.frequency);
        lfo.start(t); lfo.stop(t + v.d + 0.05);
      }
      osc.connect(head);
      osc.start(t);
      osc.stop(t + v.d + 0.05);
    }
  }

  private noiseVoice(ctx: AudioContext, out: AudioNode, t0: number, v: NoiseVoice): void {
    const t = t0 + v.t;
    const dest = this.pannerFor(ctx, out, v.pan);
    const env = this.envelope(ctx, dest, t, v.d, v.g, v.a, v.r);
    const f = ctx.createBiquadFilter();
    f.type = v.type;
    f.Q.value = v.q ?? 0.8;
    f.frequency.setValueAtTime(v.f, t);
    if (v.f2) f.frequency.exponentialRampToValueAtTime(v.f2, t + v.d);
    f.connect(env);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.connect(f);
    src.start(t, Math.random() * 1.5, v.d + 0.05);
  }

  dispose(): void {
    if (this.env.doc) {
      if (this.visFn) this.env.doc.removeEventListener('visibilitychange', this.visFn);
      if (this.gestureFn) for (const g of GESTURES) this.env.doc.removeEventListener(g, this.gestureFn);
    }
  }
}

export function browserEnv(): AudioEnv {
  const g = globalThis as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
    localStorage?: StorageLike;
    document?: DocLike;
  };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  let storage: StorageLike | null = null;
  try { storage = g.localStorage ?? null; } catch { storage = null; }
  return {
    createContext: () => (Ctor ? new Ctor() : null),
    storage,
    doc: g.document ?? null,
    timer: {
      every: (fn, ms) => { const id = setInterval(fn, ms); return () => clearInterval(id); },
      after: (fn, ms) => { setTimeout(fn, ms); },
    },
  };
}
