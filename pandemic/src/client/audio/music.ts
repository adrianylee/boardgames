// WebAudio side of the adaptive music: one self-scheduling Scene per SceneSpec.
import { hashString, midiHz, mulberry32, type MusicDriver, type SceneHandle, type SceneSpec } from './plan.ts';

export interface Timer {
  every(fn: () => void, ms: number): () => void;
  after(fn: () => void, ms: number): void;
}

export interface MusicGraph {
  ctx: AudioContext;
  out: AudioNode;
  reverbIn: AudioNode;
  noise: AudioBuffer;
  timer: Timer;
}

const ROOT = 38;
const LOOKAHEAD = 0.6;
const TICK_MS = 120;

interface NoteOpts { lp?: number; a?: number; det?: number; f2?: number; pan?: number }

class Scene {
  private readonly bus: GainNode;
  private readonly send: GainNode;
  private readonly stoppers: (() => void)[] = [];
  private readonly rng: () => number;
  private readonly stepDur: number;
  private nextStep: number;
  private step = 0;
  private nextBeat: number;
  private cancelTick: (() => void) | null = null;
  private dead = false;

  private readonly g: MusicGraph;
  private readonly spec: SceneSpec;
  constructor(g: MusicGraph, spec: SceneSpec, fadeIn: number) {
    this.g = g;
    this.spec = spec;
    const { ctx } = g;
    const now = ctx.currentTime;
    this.rng = mulberry32(hashString(spec.key));
    this.stepDur = 60 / spec.bpm / 4;
    this.nextStep = now + 0.08;
    this.nextBeat = now + 0.4;
    this.bus = ctx.createGain();
    this.bus.gain.setValueAtTime(0, now);
    this.bus.gain.setTargetAtTime(1, now, Math.max(0.02, fadeIn / 4));
    this.bus.connect(g.out);
    this.send = ctx.createGain();
    this.send.gain.value = spec.mood === 'frantic' ? 0.18 : 0.38;
    this.bus.connect(this.send);
    this.send.connect(g.reverbIn);
    this.buildDrone();
    this.buildPad();
    this.gesture(now + 0.1);
    this.pump();
    this.cancelTick = g.timer.every(() => this.pump(), TICK_MS);
  }

  stop(fadeOut: number, done: () => void): void {
    if (this.dead) { done(); return; }
    this.dead = true;
    this.cancelTick?.();
    const { ctx } = this.g;
    const now = ctx.currentTime;
    this.bus.gain.cancelScheduledValues(now);
    this.bus.gain.setTargetAtTime(0, now, Math.max(0.01, fadeOut / 4));
    this.g.timer.after(() => {
      for (const s of this.stoppers) { try { s(); } catch { /* already stopped */ } }
      this.bus.disconnect();
      this.send.disconnect();
      done();
    }, (fadeOut + 0.35) * 1000);
  }

  private persist(type: OscillatorType, freq: number, dest: AudioNode, gain: number, lp: number, det = 0): GainNode {
    const { ctx } = this.g;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = det;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lp;
    const gn = ctx.createGain();
    gn.gain.value = gain;
    osc.connect(f); f.connect(gn); gn.connect(dest);
    osc.start();
    this.stoppers.push(() => osc.stop());
    return gn;
  }

  private lfo(rate: number, depth: number, target: AudioParam): void {
    const { ctx } = this.g;
    const osc = ctx.createOscillator();
    osc.frequency.value = rate;
    const gn = ctx.createGain();
    gn.gain.value = depth;
    osc.connect(gn); gn.connect(target);
    osc.start();
    this.stoppers.push(() => osc.stop());
  }

  private buildDrone(): void {
    const { layers, brightness, tension, cluster } = this.spec;
    if (layers.drone <= 0) return;
    const gain = layers.drone * 0.2;
    const dest = this.bus;
    const lowA = this.persist('sawtooth', midiHz(ROOT), dest, gain, brightness, -4);
    this.persist('sawtooth', midiHz(ROOT), dest, gain * 0.7, brightness, 5);
    this.persist('sawtooth', midiHz(ROOT + 7), dest, gain * 0.35, brightness * 0.8);
    this.persist('sine', midiHz(ROOT - 12), dest, gain * 0.9, 200);
    if (cluster !== null) this.persist('sawtooth', midiHz(ROOT + cluster) * 1.006, dest, gain * 0.5 * tension, brightness * 0.9);
    this.lfo(0.07, gain * 0.25, lowA.gain);
  }

  private buildPad(): void {
    const { layers, chord, brightness } = this.spec;
    if (layers.pad <= 0) return;
    const gain = layers.pad * 0.05;
    chord.forEach((semi, i) => {
      const gn = this.persist('triangle', midiHz(ROOT + 12 + semi), this.bus, gain, brightness * 2.2, -7);
      this.persist('triangle', midiHz(ROOT + 12 + semi), this.bus, gain, brightness * 2.2, 7);
      this.lfo(0.05 + i * 0.013, gain * 0.5, gn.gain);
    });
  }

  private gesture(t: number): void {
    if (this.spec.gesture === 'collapse') {
      [50, 53, 57, 62].forEach((m, i) => {
        this.note(t + i * 0.05, 9, 'sawtooth', midiHz(m), 0.07, { f2: midiHz(m) * 0.25, a: 0.15, lp: 1400, det: 14 });
      });
      this.noiseHit(t, 6, 'lowpass', 240, 0.22, 60, 0.4);
    } else if (this.spec.gesture === 'resolve') {
      [62, 66, 69, 74].forEach((m, i) => {
        this.note(t + 0.2 + i * 0.12, 6, 'triangle', midiHz(m), 0.07, { a: 0.8, lp: 2600, det: 6 });
      });
      [74, 78, 81, 86, 90, 93, 98, 102].forEach((m, i) => {
        this.note(t + 0.6 + i * 0.22, 1.4, 'sine', midiHz(m), 0.05, { a: 0.005 });
      });
    }
  }

  private pump(): void {
    if (this.dead) return;
    const now = this.g.ctx.currentTime;
    const horizon = now + LOOKAHEAD;
    if (this.nextStep < now - 0.3) this.nextStep = now + 0.05;
    if (this.nextBeat < now - 0.3) this.nextBeat = now + 0.05;
    while (this.nextStep < horizon) {
      this.playStep(this.step, this.nextStep);
      this.nextStep += this.stepDur;
      this.step++;
    }
    const hb = this.spec.layers.heartbeat;
    if (hb > 0) {
      const period = this.heartPeriod();
      while (this.nextBeat < horizon) {
        this.heart(this.nextBeat, hb);
        this.nextBeat += period * (this.spec.mood === 'dread' ? 0.85 + this.rng() * 0.4 : 1);
      }
    }
  }

  private heartPeriod(): number {
    const { mood, level } = this.spec;
    if (mood === 'dread') return 1.7;
    return 1.2 - (level - 4) * 0.19;
  }

  private heart(t: number, gain: number): void {
    this.thump(t, 66, 36, 0.14, gain * 0.5);
    this.thump(t + 0.22, 58, 34, 0.12, gain * 0.36);
  }

  private thump(t: number, f: number, f2: number, d: number, g: number): void {
    this.note(t, d, 'sine', f, g, { f2, a: 0.004 });
  }

  private playStep(step: number, t: number): void {
    const { layers, mood, scale, stepDur, tension } = { ...this.spec, stepDur: this.stepDur };
    const beat = step % 4 === 0;
    const bar = step % 16 === 0;

    if (layers.pulse > 0) {
      const fast = mood === 'frantic';
      const on = mood === 'dread' ? step % 8 === 0 : fast ? true : step % 2 === 0;
      if (on) {
        const pat = [0, 0, 12, 0, 0, 0, 7, 0, 0, 0, 12, 0, 0, 1, 0, 7];
        const semi = pat[step % 16] ?? 0;
        const accent = beat ? 1 : 0.6;
        this.note(t, stepDur * 1.5, 'sawtooth', midiHz(ROOT + semi), layers.pulse * 0.14 * accent, { lp: 380 + tension * 500, a: 0.004 });
      }
    }

    if (layers.ostinato > 0) {
      const calmish = mood === 'calm' || mood === 'ambient' || mood === 'won';
      const gate = calmish ? step % 4 === 2 || step % 8 === 5 : mood === 'frantic' ? true : step % 2 === 0;
      if (gate && this.rng() < layers.ostinatoDensity) {
        const pat = [0, 2, 4, 2, 1, 3, 5, 3, 0, 2, 4, 6, 5, 3, 2, 1];
        const deg = pat[step % 16] ?? 0;
        const semi = scale[deg % scale.length] ?? 0;
        if (calmish) {
          this.note(t, 1.6, 'triangle', midiHz(ROOT + 24 + semi), layers.ostinato * 0.16, { a: 0.005 });
          this.note(t, 0.8, 'sine', midiHz(ROOT + 36 + semi), layers.ostinato * 0.05, { a: 0.005 });
        } else {
          const dur = stepDur * (mood === 'frantic' ? 2.2 : 3.2);
          const g = layers.ostinato * 0.085;
          this.note(t, dur, 'sawtooth', midiHz(ROOT + 12 + semi), g, { a: 0.03, lp: 1100 + tension * 1700, det: 9 });
          this.note(t, dur, 'sawtooth', midiHz(ROOT + 12 + semi), g * 0.8, { a: 0.03, lp: 1100 + tension * 1700, det: -9 });
        }
      }
    }

    if (layers.perc > 0) {
      const p = layers.perc;
      if (beat || (mood === 'frantic' && step % 8 === 6)) this.note(t, 0.2, 'sine', 125, p * 0.55, { f2: 42, a: 0.003 });
      if (p >= 0.5 && step % 8 === 4) {
        this.noiseHit(t, 0.14, 'bandpass', 1900, p * 0.22, 1500, 0.002, 1.2);
        this.note(t, 0.1, 'triangle', 190, p * 0.15, { f2: 140, a: 0.002 });
      }
      if (p >= 0.75 && step % 2 === 0) this.noiseHit(t, 0.035, 'highpass', 7200, p * 0.07, 7200, 0.001);
      if (mood === 'dread' && step % 16 === 8) this.note(t, 1.2, 'sine', 70, p * 0.5, { f2: 30, a: 0.01 });
    }

    if (bar && layers.stabs > 0 && this.rng() < layers.stabs * 0.85) {
      const offs = [0, 0, 6, 10][Math.floor(this.rng() * 4)] ?? 0;
      this.stab(t + offs * stepDur, layers.stabs);
    }
  }

  private stab(t: number, strength: number): void {
    const dread = this.spec.mood === 'dread';
    const base = dread ? ROOT : ROOT + 24;
    const dur = dread ? 3 : 0.55;
    const cl = [0, 1, 6, this.rng() < 0.5 ? 10 : 11];
    cl.forEach((s, i) => {
      this.note(t, dur, 'sawtooth', midiHz(base + s), strength * (dread ? 0.1 : 0.075) * (i === 0 ? 1 : 0.75), { a: dread ? 0.4 : 0.008, lp: dread ? 500 : 2000, det: i * 4 - 6 });
    });
  }

  private note(t: number, dur: number, type: OscillatorType, freq: number, gain: number, o: NoteOpts = {}): void {
    if (this.dead) return;
    const { ctx } = this.g;
    const a = o.a ?? 0.01;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    if (o.det) osc.detune.value = o.det;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + a);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      osc.connect(f);
      node = f;
    }
    node.connect(env);
    env.connect(this.bus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private noiseHit(t: number, dur: number, type: BiquadFilterType, f: number, gain: number, f2: number, a = 0.005, q = 0.8): void {
    if (this.dead) return;
    const { ctx } = this.g;
    const src = ctx.createBufferSource();
    src.buffer = this.g.noise;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(f, t);
    if (f2 !== f) filt.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + a);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(env); env.connect(this.bus);
    src.start(t, this.rng() * 1.5, dur + 0.05);
  }
}

export interface MusicRuntime extends MusicDriver {
  liveScenes(): number;
}

export function createMusicDriver(g: MusicGraph): MusicRuntime {
  const scenes = new Map<number, Scene>();
  let nextId = 1;
  return {
    start(spec, fadeIn): SceneHandle {
      const id = nextId++;
      scenes.set(id, new Scene(g, spec, fadeIn));
      return { id };
    },
    stop(handle, fadeOut, done) {
      const s = scenes.get(handle.id);
      if (!s) { done(); return; }
      s.stop(fadeOut, () => { scenes.delete(handle.id); done(); });
    },
    liveScenes: () => scenes.size,
  };
}
