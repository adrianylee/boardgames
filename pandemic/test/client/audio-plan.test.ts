import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MusicController, SFX_KINDS, SFX_KEY, MUSIC_KEY, Settings, SfxGate, clampLevel, fadeSeconds, sceneFor, tensionOf,
  type MusicDriver, type SceneHandle, type SceneSpec,
} from '../../src/client/audio/plan.ts';
import { RECIPES, recipeDuration } from '../../src/client/audio/recipes.ts';
import { FakeStorage } from './audio-fake.ts';

class LogDriver implements MusicDriver {
  log: string[] = [];
  pending = new Map<number, () => void>();
  private id = 0;
  start(spec: SceneSpec, fadeIn: number): SceneHandle {
    const h = { id: ++this.id };
    this.log.push(`start ${spec.key} ${fadeIn}`);
    return h;
  }
  stop(h: SceneHandle, fadeOut: number, done: () => void) {
    this.log.push(`stop ${h.id} ${fadeOut}`);
    this.pending.set(h.id, done);
  }
  finish(id: number) { this.pending.get(id)?.(); this.pending.delete(id); }
}

test('every SfxKind has a sane recipe', () => {
  assert.equal(SFX_KINDS.length, 19);
  for (const kind of SFX_KINDS) {
    const r = RECIPES[kind];
    assert.ok(r, `recipe for ${kind}`);
    assert.ok(r.voices.length > 0 && r.gain > 0 && r.wet >= 0 && r.wet <= 1, kind);
    for (const v of r.voices) {
      assert.ok(v.t >= 0 && v.d > 0 && v.g > 0, `${kind} timing`);
      assert.ok(v.f > 0 && (v.f2 === undefined || v.f2 > 0), `${kind} freq`);
      if (v.k === 'tone' && v.lp2) assert.ok(v.lp && v.lp2 > 0);
    }
    const long = kind === 'epidemic' || kind === 'pandemic';
    const dur = recipeDuration(r);
    assert.ok(dur <= (long ? 7 : 3), `${kind} duration ${dur}`);
    if (!long) assert.ok(dur <= 2.6, `${kind} stays short`);
  }
  assert.ok(recipeDuration(RECIPES.epidemic) >= 5, 'epidemic tail reaches 5s');
  assert.ok(recipeDuration(RECIPES.pandemic) >= 6, 'pandemic decays long');
});

test('recipes are distinct from each other', () => {
  const sigs = new Set(SFX_KINDS.map(k => JSON.stringify(RECIPES[k].voices)));
  assert.equal(sigs.size, SFX_KINDS.length);
});

test('levels 0..8 map to monotonic non-decreasing tension', () => {
  let prev = -1;
  for (let l = 0; l <= 8; l++) {
    const t = tensionOf('game', l);
    assert.ok(t >= prev, `level ${l}`);
    prev = t;
  }
  assert.ok(tensionOf('game', 8) > tensionOf('game', 0));
  assert.equal(tensionOf('idle', 5), 0);
  assert.equal(tensionOf('lost', 0), 1);
  assert.equal(tensionOf('won', 7), 0);
});

test('layers escalate in clear tiers', () => {
  const s = (l: number) => sceneFor('game', l);
  assert.deepEqual([0, 1].map(l => s(l).mood), ['calm', 'calm']);
  assert.deepEqual([2, 3].map(l => s(l).mood), ['uneasy', 'uneasy']);
  assert.deepEqual([4, 5].map(l => s(l).mood), ['tense', 'tense']);
  assert.deepEqual([6, 7].map(l => s(l).mood), ['frantic', 'frantic']);
  assert.equal(s(8).mood, 'dread');
  for (let l = 0; l <= 3; l++) assert.equal(s(l).layers.pulse + s(l).layers.heartbeat, 0, `no pulse/heartbeat below 4 (${l})`);
  for (let l = 4; l <= 8; l++) assert.ok(s(l).layers.pulse > 0 && s(l).layers.heartbeat > 0, `pulse+heartbeat at ${l}`);
  assert.equal(s(1).layers.stabs, 0);
  assert.ok(s(2).layers.stabs > 0);
  for (let l = 1; l <= 7; l++) {
    assert.ok(s(l).bpm >= s(l - 1).bpm, `tempo non-decreasing to 7 (${l})`);
    assert.ok(s(l).layers.ostinato >= s(l - 1).layers.ostinato);
    assert.ok(s(l).layers.stabs >= s(l - 1).layers.stabs);
  }
  assert.ok(s(8).bpm < s(7).bpm, 'dread slows down');
});

test('scene keys: clamp, idle/lost/won', () => {
  assert.equal(clampLevel(12), 8);
  assert.equal(clampLevel(-3), 0);
  assert.equal(clampLevel(NaN), 0);
  assert.equal(clampLevel(2.6), 3);
  assert.equal(sceneFor('game', 99).key, 'game:8');
  assert.equal(sceneFor('idle', 5).key, 'idle');
  assert.equal(sceneFor('lost', 3).gesture, 'collapse');
  assert.equal(sceneFor('won', 3).gesture, 'resolve');
});

test('controller dedupes repeated setMusic and crossfades on change', () => {
  const d = new LogDriver();
  const c = new MusicController(d);
  c.setReady(true);
  c.set('game', 2);
  c.set('game', 2);
  c.set('game', 2);
  assert.deepEqual(d.log, ['start game:2 2.2']);
  c.set('game', 3);
  assert.deepEqual(d.log, ['start game:2 2.2', 'stop 1 2.5', 'start game:3 2.5']);
  assert.equal(c.snapshot().activeKey, 'game:3');
  assert.equal(c.snapshot().fading, 1);
  d.finish(1);
  assert.equal(c.snapshot().fading, 0);
  c.set('game', 3);
  assert.equal(d.log.length, 3);
});

test('controller waits for ready, honours mute, restarts on unmute', () => {
  const d = new LogDriver();
  const c = new MusicController(d);
  c.set('game', 4);
  assert.deepEqual(d.log, [], 'nothing before unlock');
  c.setReady(true);
  assert.deepEqual(d.log, ['start game:4 2.2']);
  c.setEnabled(false);
  assert.equal(d.log[1], 'stop 1 1.2');
  c.set('game', 6);
  assert.equal(c.snapshot().activeKey, null, 'muted stays silent');
  c.setEnabled(true);
  assert.equal(c.snapshot().activeKey, 'game:6');
  assert.equal(c.snapshot().desiredKey, 'game:6');
});

test('rapid level changes cap the number of fading scenes', () => {
  const d = new LogDriver();
  const c = new MusicController(d);
  c.setReady(true);
  for (let l = 0; l <= 8; l++) c.set('game', l);
  assert.ok(c.snapshot().fading <= 2);
  assert.equal(c.snapshot().activeKey, 'game:8');
});

test('fade lengths: faster into lost/won, slower between levels', () => {
  const a = sceneFor('game', 2), b = sceneFor('game', 3);
  assert.ok(fadeSeconds(a, sceneFor('lost', 0)) < fadeSeconds(a, b));
  assert.equal(fadeSeconds(null, b), 2.2);
});

test('mute state persists in localStorage keys and defaults on', () => {
  const store = new FakeStorage();
  const s1 = new Settings(store);
  assert.equal(s1.sfxOn, true);
  assert.equal(s1.musicOn, true);
  s1.setSfx(false);
  s1.setMusic(false);
  assert.equal(store.getItem('pandemic-sfx'), '0');
  assert.equal(store.getItem('pandemic-music'), '0');
  assert.equal(SFX_KEY, 'pandemic-sfx');
  assert.equal(MUSIC_KEY, 'pandemic-music');
  const s2 = new Settings(store);
  assert.equal(s2.sfxOn, false);
  assert.equal(s2.musicOn, false);
  s2.setSfx(true);
  assert.equal(new Settings(store).sfxOn, true);
  assert.equal(new Settings(store).musicOn, false);
});

test('settings survive broken or missing storage', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const s = new Settings(broken);
  assert.equal(s.sfxOn, true);
  s.setSfx(false);
  assert.equal(s.sfxOn, false);
  assert.equal(new Settings(null).musicOn, true);
});

test('sfx gate drops same-kind bursts but not different kinds', () => {
  const g = new SfxGate();
  assert.equal(g.allow('tick', 1), true);
  assert.equal(g.allow('tick', 1.01), false);
  assert.equal(g.allow('select', 1.01), true);
  assert.equal(g.allow('tick', 1.2), true);
});
