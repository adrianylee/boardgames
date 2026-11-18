// The power and roll banners: which powers the table hears about, read from real race trails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, reply, rig, playOut } from './helpers.js';
import { RACERS } from '../src/racers.js';
import { mulberry32 } from '../src/boards.js';
import '../public/announce.js';

const { hits, sentence, rollLine } = globalThis.MAAnnounce;
const B = 'rerunner';
const set = (s, ...p) => p.forEach((v, i) => { if (v != null) s.race.racers['r' + i].pos = v; });
const go = (s, ...dice) => { rig(s, ...dice); reply(s, { o: 'roll' }); };
const owners = (s) => Object.fromEntries(Object.values(s.race.racers).map((r) => [r.key, r.owner]));
// Owners at the start of the race, since these trails run from the start.
const startOwners = (s, list) => Object.fromEntries(list.map((o, i) => ['r' + i, o]));
const name = (s) => (key, owner = s.race.racers[key].owner) => `P${owner}'s ${RACERS[s.race.racers[key].id].name}`;
const announced = (s, own) => hits(s.race.fx, own ?? owners(s)).map((h) => `${name(s)(h.r, h.owner)}: ${sentence(h, name(s))}`);

test('a power that trips another player\'s racer is announced, naming both', () => {
  const s = game([B, 'banana']); set(s, null, 2); go(s, 4);
  assert.deepEqual(announced(s), ["P1's Banana: trips P0's Re-Runner"]);
});
test('a power on a racer the same player controls is not announced', () => {
  const s = game([B, 'banana'], { owners: [0, 0] }); set(s, null, 2); go(s, 4);
  assert.deepEqual(announced(s), []);
});
test('a kick back says how far', () => {
  const s = game(['centaur', B]); set(s, null, 3); go(s, 5);
  assert.deepEqual(announced(s), ["P0's Centaur: sends P1's Re-Runner back 2"]);
});
test('Scoocher reacting to a power is never credited to that power', () => {
  const s = game([B, 'banana', 'scoocher']); set(s, null, 2, 10); go(s, 4);
  assert.deepEqual(announced(s), ["P1's Banana: trips P0's Re-Runner"]);
  assert.ok(s.race.fx.some((f) => f.t === 'power' && f.p === 'scoocher'), 'Scoocher did scooch');
});
test('rent is announced from the point chips written before the burst', () => {
  const s = game([B, 'hotel'], { points: [2, 0] }); set(s, null, 3); go(s, 3);
  assert.deepEqual(announced(s), ["P1's Hotel: takes 1 point from P0's Re-Runner"]);
});
test('a modifier on someone else\'s main move says what it did', () => {
  const s = game([B, 'gunk']); go(s, 3);
  const said = announced(s);
  assert.equal(said.length, 1);
  assert.match(said[0], /^P1's Gunk: -1 to P0's Re-Runner's move$/);
});
test('Kraken pulling everyone in names every racer it grabbed', () => {
  const s = game(['kraken', B, B], { owners: [0, 1, 2] }); set(s, 6, 1, 3);
  reply(s, true);
  assert.deepEqual(announced(s), ["P0's Kraken: warps P1's Re-Runner and P2's Re-Runner to space 6, then trips P1's Re-Runner and P2's Re-Runner"]);
});
test('a Switcharoo trade names who held each racer before the swap', () => {
  const s = game(['switcharoo', B]); set(s, null, 1);
  const before = owners(s);
  go(s, 1);
  if (s.race.prompt?.p === 'switcharoo') reply(s, 'r1');
  assert.deepEqual(announced(s, before), ["P0's Switcharoo: trades racers with P1's Re-Runner"]);
});
test('rolls read as the racer and its player', () => {
  const s = game(['blunderdog', B]); go(s, 4);
  const f = s.race.fx.find((x) => x.t === 'dice');
  assert.equal(rollLine(f, name(s)), "P0's Blunderdog rolls 4");
  assert.equal(rollLine({ ...f, dice: [2, 2, 5], why: 'duel' }, name(s)), "P0's Blunderdog rolls 2, 2, 5 in the duel");
});
test('across many random races, an announcement never names the power\'s own player', () => {
  const ids = Object.keys(RACERS).filter((id) => id !== 'rerunner');
  let n = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const pick = [0, 1, 2, 3].map((k) => ids[(seed * 7 + k * 13) % ids.length]);
    const s = game(pick, { seed, board: ['mildMile', 'wildWilds', 'twistyTwirl', 'whirlyWorld'][seed % 4] }), own = startOwners(s, [0, 1, 2, 3]);
    playOut(s, seed);
    for (const h of hits(s.race.fx, own)) {
      n++;
      for (const e of h.effects) for (const k of e.keys) assert.notEqual(h.owners[k], h.owner, `${h.p} announced on its own player`);
      assert.ok(sentence(h, name(s)).length > 0);
    }
  }
  assert.ok(n > 50, `only ${n} announcements in 120 races`);
});
test('every power that can act on other racers gets announced somewhere in a run of random races', () => {
  const ids = Object.keys(RACERS).filter((id) => id !== 'rerunner'), seen = new Set();
  // Each race takes the next five racers of a deck that is reshuffled whenever it runs out, so every racer comes up equally often.
  const rng = mulberry32(7);
  let deck = [];
  for (let seed = 1; seed <= 600; seed++) {
    if (deck.length < 5) { deck = [...ids]; for (let k = deck.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [deck[k], deck[j]] = [deck[j], deck[k]]; } }
    const pick = deck.splice(0, 5);
    const s = game(pick, { seed }), own = startOwners(s, [0, 1, 2, 3, 4]);
    playOut(s, seed);
    for (const h of hits(s.race.fx, own)) seen.add(h.p);
  }
  const missing = [...Object.keys(globalThis.MAAnnounce.CAUSES), 'gunk', 'coach', 'null', 'stepdad'].filter((p) => !seen.has(p));
  assert.deepEqual(missing, []);
});
