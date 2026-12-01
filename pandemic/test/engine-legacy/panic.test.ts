import test from 'node:test';
import assert from 'node:assert/strict';
import type { CityId } from '../../src/data/map.ts';
import type { GameState } from '../../src/engine/types.ts';
import { act, calmLegacy, choose, city, endTurn, hand, options, panic, pl, refuse, resync, rtOf, setPanicLevel } from './helpers.ts';

function cubes(g: GameState, c: CityId, n = 3): void {
  g.cities[c].cubes.blue = n;
  g.cubeSupply.blue -= n;
}

function parisOutbreak(g: GameState): GameState {
  cubes(g, 'paris');
  resync(g);
  return endTurn(g, ['paris', 'sydney']);
}

test('an outbreak raises the panic level of the outbreaking city by one', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  const after = parisOutbreak(g);
  assert.equal(after.outbreaks, 1);
  assert.equal(panic(after, 'paris'), 1);
  assert.deepEqual(after.legacy!.panickedThisGame, ['paris']);
});

test('reaching rioting destroys the research station; a starting station becomes a destroyed sticker', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  setPanicLevel(g, 'paris', 1);
  g.cities.paris.structures.researchStation = { present: true, permanent: true, destroyedSticker: false };
  g.stationsInSupply--;
  const after = parisOutbreak(g);
  assert.equal(panic(after, 'paris'), 2);
  assert.equal(after.cities.paris.structures.researchStation.present, false);
  assert.equal(after.cities.paris.structures.researchStation.destroyedSticker, true);
  assert.equal(after.stationsInSupply, 5);
  assert.deepEqual(rtOf(after).destroyedStations, ['paris']);
});

test('a fallen city takes no new panic sticker', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  setPanicLevel(g, 'paris', 5);
  const after = parisOutbreak(g);
  assert.equal(panic(after, 'paris'), 5);
  assert.deepEqual(after.legacy!.panickedThisGame, []);
});

test('characters in an outbreaking city choose an available scar', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }], { scarPool: { insomniac: 1, overcautious: 1 } });
  pl(g, 'p2').city = 'paris';
  const after = parisOutbreak(g);
  assert.equal(after.pending?.t, 'chooseCard');
  assert.deepEqual(options(after, 'p2').map((o) => o.action), [choose({ scar: 'insomniac' }), choose({ scar: 'overcautious' })]);
  assert.deepEqual(options(after, 'p1'), [], 'only the scarred player answers');
  const done = act(after, 'p2', choose({ scar: 'overcautious' }));
  assert.deepEqual(pl(done, 'p2').scars, ['overcautious']);
  assert.deepEqual(done.legacy!.scarredThisGame, [{ player: 'p2', scar: 'overcautious' }]);
  assert.equal(rtOf(done).scarPool!.overcautious, 0);
});

test('Grizzled does not gain a scar; only the one scar left is given without asking', () => {
  const g = calmLegacy([{ role: 'medic', upgrades: ['grizzled'] }, { role: 'scientist' }], { scarPool: { ptsd: 1 } });
  pl(g, 'p1').city = 'paris';
  pl(g, 'p2').city = 'paris';
  const after = parisOutbreak(g);
  assert.deepEqual(pl(after, 'p1').scars, []);
  assert.deepEqual(pl(after, 'p2').scars, ['ptsd']);
});

test('no room for a scar loses the character, unless Determined takes the scar', () => {
  const g = calmLegacy([{ role: 'medic', scars: ['insomniac', 'ptsd'] }, { role: 'scientist', scars: ['exhausted', 'panicky'], upgrades: ['determined'] }, { role: 'researcher' }], { scarPool: { hobbled: 1 } });
  for (const id of ['p1', 'p2']) pl(g, id).city = 'paris';
  hand(g, 'p1', ['tokyo', 'lima']);
  const after = parisOutbreak(g);
  assert.ok(after.legacy!.lostCharacters.includes('p1'));
  assert.equal(pl(after, 'p1').role, 'civilian');
  assert.deepEqual(pl(after, 'p1').hand, []);
  assert.equal(pl(after, 'p1').city, 'atlanta', 'placed at the only research station');
  assert.deepEqual(pl(after, 'p2').scars, ['exhausted', 'panicky', 'hobbled']);
  assert.deepEqual(pl(after, 'p2').upgrades, []);
  assert.equal(after.status, 'playing');
});

test('a character in a city when it falls is lost and continues as a Civilian at a chosen station', () => {
  const g = calmLegacy([{ role: 'generalist' }, { role: 'scientist' }]);
  setPanicLevel(g, 'paris', 4);
  g.cities.lima.structures.researchStation.present = true;
  g.stationsInSupply--;
  pl(g, 'p2').city = 'paris';
  const after = parisOutbreak(g);
  assert.equal(panic(after, 'paris'), 5);
  assert.deepEqual(after.legacy!.lostCharacters, ['p2']);
  assert.equal(after.pending?.t, 'chooseCard');
  const placed = act(after, 'p2', choose({ city: 'lima' }));
  assert.equal(pl(placed, 'p2').city, 'lima');
  assert.equal(placed.turn.player, 'p2');
  assert.equal(placed.turn.actionsLeft, 4, 'the Civilian has no Generalist row');
  assert.ok(options(placed, 'p2').some((o) => o.action.t === 'drive'), 'the Civilian keeps playing');
});

test('losing every character loses the game', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  setPanicLevel(g, 'paris', 4);
  for (const p of g.players) p.city = 'paris';
  const after = parisOutbreak(g);
  assert.equal(after.status, 'lost');
  assert.equal(after.endReason, 'lostAllCharacters');
});

test('when a chain would pass the 8th outbreak the group picks which cities outbreak and panic', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  g.outbreaks = 6;
  for (const c of ['paris', 'london', 'essen', 'madrid'] as CityId[]) cubes(g, c);
  resync(g);
  const after = endTurn(g, ['paris', 'sydney']);
  assert.equal(after.outbreaks, 7);
  assert.deepEqual(after.pending, { t: 'chooseOutbreakOrder', cities: ['london', 'madrid', 'essen'], limit: 1 });
  refuse(after, 'p1', choose({ cities: ['london', 'essen'] }), 'exactly 1');
  const done = act(after, 'p2', choose({ cities: ['madrid'] }));
  assert.equal(done.status, 'lost');
  assert.equal(done.outbreaks, 8);
  assert.deepEqual(done.legacy!.panickedThisGame, ['paris', 'madrid']);
});

test('no Direct or Charter Flight into or out of a rioting city; shuttle flights are fine', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  setPanicLevel(g, 'paris', 2);
  hand(g, 'p1', ['paris', 'atlanta']);
  resync(g);
  refuse(g, 'p1', { t: 'directFlight', to: 'paris' }, 'rioting');
  g.cities.paris.structures.researchStation.present = false;
  const there = structuredClone(g);
  pl(there, 'p1').city = 'paris';
  resync(there);
  refuse(there, 'p1', { t: 'charterFlight', to: 'lima' }, 'rioting');
  g.cities.paris.structures.researchStation.present = true;
  act(g, 'p1', { t: 'shuttleFlight', to: 'paris' });
});

test('no research station can be built in a rioting city', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  setPanicLevel(g, 'paris', 3);
  pl(g, 'p1').city = 'paris';
  hand(g, 'p1', ['paris']);
  resync(g);
  refuse(g, 'p1', { t: 'buildStation' }, 'rioting');
});

test('Drive/Ferry into a collapsing city costs a card of its colour; a fallen city costs two', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  setPanicLevel(g, 'chicago', 4);
  hand(g, 'p1', ['tokyo']);
  resync(g);
  refuse(g, 'p1', { t: 'drive', to: 'chicago' }, 'blue');
  hand(g, 'p1', ['tokyo', 'paris']);
  resync(g);
  const after = act(g, 'p1', { t: 'drive', to: 'chicago' });
  assert.deepEqual(pl(after, 'p1').hand, [city('tokyo')]);
  assert.deepEqual(after.playerDiscard.at(-1), city('paris'));

  setPanicLevel(g, 'chicago', 5);
  refuse(g, 'p1', { t: 'drive', to: 'chicago' }, 'blue');
  hand(g, 'p1', ['paris', 'london', 'madrid']);
  resync(g);
  const fallen = act(g, 'p1', { t: 'drive', to: 'chicago' });
  assert.equal(fallen.pending?.t, 'chooseCard', 'three blue cards: the player picks');
  const one = act(fallen, 'p1', choose({ card: city('london') }));
  const two = act(one, 'p1', choose({ card: city('paris') }));
  assert.deepEqual(pl(two, 'p1').hand, [city('madrid')]);
});

test('the Dispatcher pays from her own hand when she drives a pawn into a collapsing city', () => {
  const g = calmLegacy([{ role: 'dispatcher' }, { role: 'scientist' }]);
  setPanicLevel(g, 'chicago', 4);
  hand(g, 'p1', ['paris']);
  hand(g, 'p2', ['london']);
  resync(g);
  const asked = act(g, 'p1', { t: 'dispatcherMove', pawn: 'p2', to: 'chicago', mode: 'drive' });
  const after = act(asked, 'p2', { t: 'respond', accept: true });
  assert.equal(pl(after, 'p2').city, 'chicago');
  assert.deepEqual(pl(after, 'p1').hand, []);
  assert.deepEqual(pl(after, 'p2').hand, [city('london')]);
});
