import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, viewFor } from '../../src/engine/api.ts';
import type { Card } from '../../src/engine/types.ts';
import { act, calmLegacy, choose, city, endTurn, hand, options, pl, refuse, resync, rtOf, setPanicLevel, topInfection } from './helpers.ts';

const epidemic: Card = { kind: 'epidemic', n: 1 };

test('Forecaster sees the top 2 infection cards at the start of the turn; Friends see the top 2 player cards', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist', upgrades: ['forecaster'], relationships: [{ kind: 'friends', with: 'p1' }] }]);
  const s = structuredClone(g);
  s.playerDeck = [city('moscow'), city('baghdad'), city('lima'), city('tokyo'), ...s.playerDeck.filter((c) => !(c.kind === 'city' && ['moscow', 'baghdad', 'lima', 'tokyo'].includes(c.city)))];
  topInfection(s, ['sydney', 'manila', 'osaka', 'seoul']);
  const after = act(s, 'p1', { t: 'endActions' });
  const peeks = after.log.filter((e) => e.tag === 'peek');
  assert.deepEqual(peeks.map((e) => e.data?.cards), [['osaka', 'seoul'], [city('lima'), city('tokyo')]]);
});

test('PTSD opens a table rule at the start of the holder\'s turn', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist', scars: ['ptsd'] }]);
  const after = endTurn(g, ['sydney', 'lima']);
  assert.equal(after.pending?.t, 'tableRule');
  assert.equal((after.pending as { ruleId: string }).ruleId, 'ptsd');
  refuse(after, 'p2', { t: 'drive', to: 'chicago' });
  assert.equal(act(after, 'p1', { t: 'tableRuleDone' }).pending, null);
});

test('Obsessed discards one card when the turn ends on an even hand', () => {
  const g = calmLegacy([{ role: 'medic', scars: ['obsessed'] }, { role: 'scientist' }]);
  hand(g, 'p1', ['tokyo', 'lima']);
  resync(g);
  const after = endTurn(g, ['sydney', 'manila']);
  assert.equal(after.turn.player, 'p2');
  assert.equal(after.pending?.t, 'chooseCard');
  const done = act(after, 'p1', choose({ card: city('tokyo') }));
  assert.equal(pl(done, 'p1').hand.length, 3);
});

test('Demoralized discards a card when an Epidemic is revealed; Accelerated Incubation and Time Ticks On open table rules', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist', scars: ['demoralized'] }], { rules: ['panicLevels', 'scars', 'acceleratedIncubation'], timeTicksOn: 1 });
  hand(g, 'p2', ['tokyo']);
  resync(g);
  const after = endTurn(g, ['sydney', 'manila'], [epidemic, city('moscow')]);
  assert.equal(after.pending?.t, 'tableRule');
  assert.equal((after.pending as { ruleId: string }).ruleId, 'timeTicksOn', 'the sleeve shows when the card is drawn, before Increase');
  assert.equal(after.infectionRateIndex, 0);
  const next = act(after, 'p1', { t: 'tableRuleDone' });
  assert.equal(next.infectionRateIndex, 1);
  assert.deepEqual(pl(next, 'p2').hand, [], 'the only card is discarded without asking');
  assert.equal((next.pending as { ruleId: string }).ruleId, 'acceleratedIncubation');
});

test('Rivals may discard two cards to pick up a card their rival discarded', () => {
  const g = calmLegacy([{ role: 'medic', relationships: [{ kind: 'rivals', with: 'p2' }] }, { role: 'scientist', relationships: [{ kind: 'rivals', with: 'p1' }] }]);
  hand(g, 'p1', ['tokyo', 'osaka', 'seoul']);
  hand(g, 'p2', ['lima', 'cairo', 'paris']);
  resync(g);
  const flown = act(g, 'p1', { t: 'directFlight', to: 'tokyo' });
  assert.equal(flown.pending?.t, 'chooseCard');
  assert.ok(options(flown, 'p2').some((o) => o.action.t === 'respond'));
  const declined = act(flown, 'p2', { t: 'respond', accept: false });
  assert.equal(declined.pending, null);
  const took = act(flown, 'p2', choose({ card: city('tokyo'), pay: [city('lima'), city('cairo')] }));
  assert.deepEqual(pl(took, 'p2').hand, [city('paris'), city('tokyo')]);
  assert.equal(took.pending?.t, 'chooseCard', 'p2 discarded two cards, so p1 may pick one of them up');
  assert.equal((took.pending as { player: string }).player, 'p1');
});

test('Weakened discards equipment down to 2', () => {
  const g = calmLegacy([{ role: 'medic', scars: ['weakened'] }, { role: 'scientist' }]);
  pl(g, 'p1').hand = [{ kind: 'equipment', equipment: 'medKit' }, { kind: 'equipment', equipment: 'c4' }, city('tokyo')];
  resync(g);
  pl(g, 'p1').hand.push({ kind: 'equipment', equipment: 'parachute' });
  const after = act(g, 'p1', { t: 'drive', to: 'chicago' });
  assert.equal(after.pending?.t, 'chooseCard');
  const done = act(after, 'p1', choose({ card: { kind: 'equipment', equipment: 'c4' } }));
  assert.equal(pl(done, 'p1').hand.filter((c) => c.kind === 'equipment').length, 2);
  assert.equal(done.pending, null);
});

test('COdA-403c infections place Faded figures instead of cubes; 403d adds one when a matching player card is drawn', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }]);
  g.diseaseLegacy!.blue.coda = 'coda403d';
  const after = endTurn(g, ['paris', 'sydney'], [city('london'), city('tokyo')]);
  assert.equal(after.cities.paris.cubes.blue, 0);
  assert.equal(after.cities.paris.legacy!.fadedFigures, 1);
  assert.equal(after.cities.london.legacy!.fadedFigures, 1);
  assert.equal(after.cubeSupply.blue, 24);
  assert.deepEqual(rtOf(after).fadedCities, ['london', 'paris']);
  assert.equal(rtOf(after).cityZero, 'london');
});

test('Remote Treatment removes named cubes, but not while an infection card is still resolving', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }], { fundedEvents: ['remoteTreatment'] });
  pl(g, 'p2').hand = [{ kind: 'event', event: 'remoteTreatment' }];
  g.cities.paris.cubes.blue = 3;
  g.cities.lima.cubes.yellow = 1;
  g.cubeSupply.blue -= 3;
  g.cubeSupply.yellow -= 1;
  resync(g);
  const now = act(g, 'p2', { t: 'playEvent', event: 'remoteTreatment', owner: 'p2', args: { cubes: [{ city: 'paris', disease: 'blue', n: 2 }] } });
  assert.equal(now.cities.paris.cubes.blue, 1);
  assert.equal(now.pending?.t, 'tableRule');

  pl(g, 'p1').hand = [{ kind: 'event', event: 'oneQuietNight' }];
  resync(g);
  const before = endTurn(g, ['paris', 'lima', 'sydney']);
  assert.deepEqual(before.pending, { t: 'eventWindow', reason: 'infectCard' });
  const flipping = act(before, 'p1', { t: 'proceed' });
  assert.deepEqual(flipping.pending, { t: 'eventWindow', reason: 'outbreak', city: 'paris' });
  refuse(flipping, 'p2', { t: 'playEvent', event: 'remoteTreatment', owner: 'p2', args: { cubes: [{ city: 'lima', disease: 'yellow', n: 1 }] } }, 'still resolving');
  const next = act(flipping, 'p1', { t: 'proceed' });
  assert.deepEqual(next.pending, { t: 'eventWindow', reason: 'infectCard' });
  act(next, 'p2', { t: 'playEvent', event: 'remoteTreatment', owner: 'p2', args: { cubes: [{ city: 'lima', disease: 'yellow', n: 1 }] } });
});

test('a Forecast in a legacy game stays hidden from the other players, legacy runtime included', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }], { fundedEvents: ['forecast'] });
  pl(g, 'p1').hand = [{ kind: 'event', event: 'forecast' }];
  resync(g);
  const after = act(g, 'p1', { t: 'playEvent', event: 'forecast', owner: 'p1' });
  assert.equal(after.pending?.t, 'forecast');
  const top = (after.pending as { cards: string[] }).cards;
  const other = JSON.stringify(viewFor(after, 'p2'));
  assert.ok(top.length > 0);
  assert.ok(!other.includes(JSON.stringify(top)), 'the peeked order is not in the other view');
  assert.ok(JSON.stringify(viewFor(after, 'p1')).includes(JSON.stringify(top)), 'the forecaster sees it');
  assert.equal(rtOf(after).seen.pending, null);
});

test('Remote Treatment is not an event in base games', () => {
  const g = createGame({ mode: 'base', seed: 1, epidemics: 4, players: [{ id: 'a', name: 'A', role: 'medic' }, { id: 'b', name: 'B', role: 'scientist' }] });
  g.players[0]!.hand = [{ kind: 'event', event: 'remoteTreatment' }];
  g.cities.paris.cubes.blue = 1;
  refuse(g, 'a', { t: 'playEvent', event: 'remoteTreatment', owner: 'a', args: { cubes: [{ city: 'paris', disease: 'blue', n: 1 }] } }, 'not an event');
});

test('scars still owed when the game ends are given at once', () => {
  const g = calmLegacy([{ role: 'medic' }, { role: 'scientist' }], { scarPool: { ptsd: 1, insomniac: 1 } });
  g.outbreaks = 7;
  g.cities.paris.cubes.blue = 3;
  g.cubeSupply.blue -= 3;
  pl(g, 'p2').city = 'paris';
  setPanicLevel(g, 'paris', 1);
  resync(g);
  const after = endTurn(g, ['paris', 'sydney']);
  assert.equal(after.status, 'lost');
  assert.equal(after.pending, null);
  assert.deepEqual(after.legacy!.scarredThisGame, [{ player: 'p2', scar: 'ptsd' }]);
  assert.deepEqual(after.legacy!.panickedThisGame, ['paris']);
});
