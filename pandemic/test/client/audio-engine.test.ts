import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine, type AudioEnv } from '../../src/client/audio/engine.ts';
import { SFX_KINDS } from '../../src/client/audio/plan.ts';
import { FakeContext, FakeDoc, FakeGain, FakeSource, FakeStorage, ManualTimer } from './audio-fake.ts';

function rig(opts: { noContext?: boolean; storage?: FakeStorage } = {}) {
  const ctx = new FakeContext();
  const timer = new ManualTimer();
  const doc = new FakeDoc();
  const storage = opts.storage ?? new FakeStorage();
  const env: AudioEnv = {
    createContext: () => (opts.noContext ? null : (ctx as unknown as AudioContext)),
    storage, doc, timer,
  };
  return { ctx, timer, doc, storage, engine: new AudioEngine(env) };
}

const busCount = (ctx: FakeContext) => ctx.nodes.filter(n => n instanceof FakeGain).length;

test('no AudioContext: everything is a silent no-op', () => {
  const { engine } = rig({ noContext: true });
  engine.unlock();
  engine.unlock();
  for (const k of SFX_KINDS) engine.sfx(k);
  engine.setMusic(5, 'game');
  engine.setMusicEnabled(false);
  engine.setSfxEnabled(false);
  const s = engine.stats();
  assert.equal(s.supported, false);
  assert.equal(s.sfxPlayed, 0);
  assert.equal(s.liveScenes, 0);
  assert.equal(engine.isMusicEnabled(), false);
});

test('unlock is idempotent and resumes the context', () => {
  const { engine, ctx, doc } = rig();
  assert.equal(engine.stats().contextState, 'none');
  engine.unlock();
  engine.unlock();
  engine.unlock();
  assert.equal(ctx.resumeCalls, 1, 'resumes once while already running');
  assert.equal(ctx.state, 'running');
  assert.equal(engine.stats().unlocked, true);
  assert.equal(doc.listeners.get('pointerdown')?.size, 0, 'gesture listeners removed');
});

test('a first gesture on the page unlocks without anyone calling unlock', () => {
  const { engine, doc } = rig();
  doc.fire('pointerdown');
  assert.equal(engine.stats().unlocked, true);
});

test('every sfx kind plays on the fake graph with balanced start/stop', () => {
  const { engine, ctx } = rig();
  engine.unlock();
  for (const k of SFX_KINDS) {
    ctx.currentTime += 1;
    const before = ctx.sources().length;
    engine.sfx(k);
    const added = ctx.sources().slice(before);
    assert.ok(added.length > 0, `${k} makes sound`);
    for (const s of added) {
      assert.notEqual(s.started, null, `${k} started`);
      assert.notEqual(s.stopped, null, `${k} stopped`);
      assert.ok((s.stopped as number) > (s.started as number), `${k} stop after start`);
    }
  }
  assert.equal(engine.stats().sfxPlayed, SFX_KINDS.length);
});

test('sfx mute creates no nodes and persists', () => {
  const store = new FakeStorage();
  const a = rig({ storage: store });
  a.engine.unlock();
  a.engine.setSfxEnabled(false);
  const nodes = a.ctx.nodes.length;
  a.engine.sfx('win');
  assert.equal(a.ctx.nodes.length, nodes);
  const b = rig({ storage: store });
  assert.equal(b.engine.isSfxEnabled(), false);
  assert.equal(b.engine.isMusicEnabled(), true);
});

test('setMusic repeated with the same level never duplicates a scene', () => {
  const { engine, ctx, timer } = rig();
  engine.setMusic(3, 'game');
  assert.equal(engine.stats().liveScenes, 0, 'waits for unlock');
  engine.unlock();
  assert.equal(engine.stats().liveScenes, 1);
  const buses = busCount(ctx);
  for (let i = 0; i < 20; i++) { engine.setMusic(3, 'game'); timer.advance(ctx, 120); }
  assert.equal(engine.stats().liveScenes, 1);
  assert.equal(busCount(ctx) >= buses, true);
  assert.equal(timer.intervals.size, 1, 'one scheduler');
});

test('level change crossfades then releases the old scene', () => {
  const { engine, ctx, timer } = rig();
  engine.unlock();
  engine.setMusic(1, 'game');
  timer.advance(ctx, 1200);
  engine.setMusic(4, 'game');
  assert.equal(engine.stats().liveScenes, 2, 'both audible during the fade');
  assert.equal(timer.intervals.size, 1, 'only the new scene schedules notes');
  assert.equal(engine.stats().activeScene, 'game:4');
  timer.advance(ctx, 4000);
  assert.equal(engine.stats().liveScenes, 1);
  assert.equal(engine.stats().fadingScenes, 0);
});

test('music scheduler keeps producing notes and every note is stopped', () => {
  const { engine, ctx, timer } = rig();
  engine.unlock();
  engine.setMusic(7, 'game');
  timer.advance(ctx, 3000);
  const openAt3s = ctx.sources().filter(s => s.stopped === null).length;
  timer.advance(ctx, 3000);
  const srcs = ctx.sources();
  assert.ok(srcs.length > 60, `plenty of notes (${srcs.length})`);
  const lastStart = Math.max(...srcs.map(s => s.started ?? 0));
  assert.ok(lastStart > ctx.currentTime, 'scheduled ahead of the clock');
  assert.ok(lastStart <= ctx.currentTime + 1, 'bounded lookahead');
  const unstopped = srcs.filter(s => s.stopped === null).length;
  assert.equal(unstopped, openAt3s, 'no leak: only the fixed drone/pad/lfo oscillators stay open');
});

test('all scene kinds start without throwing on the fake graph', () => {
  const { engine, ctx, timer } = rig();
  engine.unlock();
  const seq: [number, 'idle' | 'game' | 'lost' | 'won'][] = [[0, 'idle'], [0, 'game'], [2, 'game'], [4, 'game'], [6, 'game'], [8, 'game'], [8, 'lost'], [0, 'won']];
  for (const [l, s] of seq) { engine.setMusic(l, s); timer.advance(ctx, 2400); }
  assert.equal(engine.stats().activeScene, 'won');
});

test('music mute stops scenes and unmute resumes the current level', () => {
  const store = new FakeStorage();
  const { engine, ctx, timer } = rig({ storage: store });
  engine.unlock();
  engine.setMusic(5, 'game');
  engine.setMusicEnabled(false);
  timer.advance(ctx, 3000);
  assert.equal(engine.stats().liveScenes, 0);
  assert.equal(store.getItem('pandemic-music'), '0');
  engine.setMusic(6, 'game');
  assert.equal(engine.stats().liveScenes, 0);
  engine.setMusicEnabled(true);
  assert.equal(engine.stats().activeScene, 'game:6');
});

test('page hidden suspends the context, visible resumes it', () => {
  const { engine, ctx, doc } = rig();
  engine.unlock();
  doc.hidden = true;
  doc.fire('visibilitychange');
  assert.equal(ctx.suspendCalls, 1);
  assert.equal(ctx.state, 'suspended');
  const played = engine.stats().sfxPlayed;
  engine.sfx('select');
  assert.equal(engine.stats().sfxPlayed, played, 'no sfx while hidden');
  doc.hidden = false;
  doc.fire('visibilitychange');
  assert.equal(ctx.state, 'running');
});

test('sfx bursts of one kind are throttled', () => {
  const { engine } = rig();
  engine.unlock();
  for (let i = 0; i < 10; i++) engine.sfx('tick');
  assert.equal(engine.stats().sfxPlayed, 1);
  assert.equal(engine.stats().sfxDropped, 9);
});

test('FakeSource sanity', () => {
  const s = new FakeSource('osc', new FakeContext());
  assert.throws(() => s.stop());
});
