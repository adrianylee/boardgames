// Minimal fake WebAudio graph for node tests. Counts nodes and tracks start/stop.
import type { DocLike } from '../../src/client/audio/engine.ts';
import type { Timer } from '../../src/client/audio/music.ts';

export class FakeParam {
  value = 0;
  events: string[] = [];
  setValueAtTime(v: number, _t: number) { this.value = v; this.events.push('set'); return this; }
  linearRampToValueAtTime(v: number, _t: number) { this.value = v; this.events.push('lin'); return this; }
  exponentialRampToValueAtTime(v: number, _t: number) {
    if (!(v > 0)) throw new Error('exponential ramp to non-positive value');
    this.value = v; this.events.push('exp'); return this;
  }
  setTargetAtTime(v: number, _t: number, tc: number) {
    if (!(tc > 0)) throw new Error('bad time constant');
    this.value = v; this.events.push('target'); return this;
  }
  cancelScheduledValues(_t: number) { this.events.push('cancel'); return this; }
}

export class FakeNode {
  connections: FakeNode[] = [];
  disconnected = false;
  readonly kind: string;
  readonly ctx: FakeContext;
  constructor(kind: string, ctx: FakeContext) { this.kind = kind; this.ctx = ctx; ctx.nodes.push(this); }
  connect(n: FakeNode) { this.connections.push(n); return n; }
  disconnect() { this.disconnected = true; }
}

export class FakeGain extends FakeNode { gain = new FakeParam(); constructor(c: FakeContext) { super('gain', c); this.gain.value = 1; } }
export class FakeFilter extends FakeNode {
  type = 'lowpass'; frequency = new FakeParam(); Q = new FakeParam();
  constructor(c: FakeContext) { super('filter', c); }
}
export class FakeSource extends FakeNode {
  type = 'sine'; frequency = new FakeParam(); detune = new FakeParam();
  buffer: unknown = null; loop = false;
  started: number | null = null; stopped: number | null | 'now' = null;
  constructor(kind: string, c: FakeContext) { super(kind, c); }
  start(t = 0, _offset?: number, dur?: number) {
    if (this.started !== null) throw new Error('started twice');
    this.started = t;
    if (dur !== undefined) this.stopped = t + dur;
  }
  stop(t = 0) { if (this.started === null) throw new Error('stop before start'); this.stopped = t; }
}

export class FakeContext {
  nodes: FakeNode[] = [];
  currentTime = 0;
  sampleRate = 8000;
  state: 'suspended' | 'running' = 'suspended';
  destination = new FakeNode('destination', this);
  resumeCalls = 0;
  suspendCalls = 0;
  createGain() { return new FakeGain(this); }
  createBiquadFilter() { return new FakeFilter(this); }
  createOscillator() { return new FakeSource('osc', this); }
  createBufferSource() { return new FakeSource('buf', this); }
  createDynamicsCompressor() {
    const n = new FakeNode('comp', this) as FakeNode & Record<string, FakeParam>;
    for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = new FakeParam();
    return n;
  }
  createConvolver() { const n = new FakeNode('conv', this) as FakeNode & { buffer: unknown }; n.buffer = null; return n; }
  createBuffer(ch: number, len: number) {
    const data = Array.from({ length: ch }, () => new Float32Array(len));
    return { getChannelData: (i: number) => data[i] as Float32Array };
  }
  resume() { this.resumeCalls++; this.state = 'running'; return Promise.resolve(); }
  suspend() { this.suspendCalls++; this.state = 'suspended'; return Promise.resolve(); }

  sources() { return this.nodes.filter((n): n is FakeSource => n instanceof FakeSource); }
}

export class ManualTimer implements Timer {
  intervals = new Map<number, () => void>();
  timeouts: { at: number; fn: () => void }[] = [];
  now = 0;
  private id = 0;
  every(fn: () => void) { const id = ++this.id; this.intervals.set(id, fn); return () => { this.intervals.delete(id); }; }
  after(fn: () => void, ms: number) { this.timeouts.push({ at: this.now + ms, fn }); }
  /** advance wall time in ms, firing interval ticks every 120ms and due timeouts */
  advance(ctx: FakeContext, ms: number) {
    for (let t = 0; t < ms; t += 120) {
      this.now += 120;
      ctx.currentTime += 0.12;
      for (const fn of [...this.intervals.values()]) fn();
      const due = this.timeouts.filter(x => x.at <= this.now);
      this.timeouts = this.timeouts.filter(x => x.at > this.now);
      for (const d of due) d.fn();
    }
  }
}

export class FakeStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

export class FakeDoc implements DocLike {
  hidden = false;
  listeners = new Map<string, Set<() => void>>();
  addEventListener(type: string, fn: () => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }
  removeEventListener(type: string, fn: () => void) { this.listeners.get(type)?.delete(fn); }
  fire(type: string) { for (const fn of [...(this.listeners.get(type) ?? [])]) fn(); }
}
