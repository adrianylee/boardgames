import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../../src/engine/api.ts';
import { outcomeOf } from '../../src/engine/legacy/index.ts';
import { applyLegacyCommand, finishGame, fundedEventPool, newCampaign, overlayFor } from '../../src/legacy/api.ts';
import type { Campaign } from '../../src/legacy/types.ts';
import { act, choose, endTurn, pl, resync, rtOf } from './helpers.ts';

function campaignWith(...roles: Array<'medic' | 'scientist' | 'generalist'>): Campaign {
  let c = newCampaign();
  roles.forEach((role, i) => {
    const r = applyLegacyCommand(c, { t: 'createCharacter', owner: `m${i + 1}`, name: `Agent ${i + 1}`, role });
    assert.ok(r.ok);
    c = r.value;
  });
  return c;
}

test('outcomeOf reports panic increments, scars, lost characters, destroyed stations, eradication and faded cities, and finishGame accepts it', () => {
  const c = campaignWith('medic', 'scientist', 'generalist');
  c.cities.atlanta!.panic = 1;
  const seats = [{ playerId: 'm1', characterId: 'c1' }, { playerId: 'm2', characterId: 'c2' }, { playerId: 'm3', characterId: 'c3' }];
  const ov = overlayFor(c, seats, fundedEventPool(c).slice(0, c.funding));
  assert.ok(ov.ok);
  let g = createGame({ mode: 'legacy', seed: 7, epidemics: 5, players: seats.map((s) => ({ id: s.playerId, name: s.playerId })) }, ov.value);
  for (const city of Object.keys(g.cities) as Array<keyof typeof g.cities>) g.cities[city].cubes = { blue: 0, yellow: 0, black: 0, red: 0 };
  g.cubeSupply = { blue: 24, yellow: 24, black: 24, red: 24 };
  g.playerDeck = g.playerDeck.filter((x) => x.kind === 'city');
  for (const p of g.players) p.hand = [];
  g.cities.atlanta.cubes.blue = 3;
  g.cubeSupply.blue = 21;
  assert.equal(rtOf(g).panicLevels.atlanta, 1);
  pl(g, 'm2').scars = ['ptsd', 'insomniac'];
  pl(g, 'm3').city = 'lima';
  g.cures.red = 'eradicated';
  g.cities.cairo.legacy!.faded = true;
  rtOf(g).fadedCities = ['cairo'];
  resync(g);
  g = endTurn(g, ['atlanta', 'sydney']);
  assert.equal(g.pending?.t, 'chooseCard');
  g = act(g, 'm1', choose({ scar: 'hobbled' }));
  const o = outcomeOf(g, seats, '2026-11-29');
  assert.deepEqual(o, {
    won: false,
    date: '2026-11-29',
    lostCharacters: ['c2'],
    scars: [{ character: 'c1', scar: 'hobbled' }],
    panic: { atlanta: 1 },
    destroyedStations: ['atlanta'],
    eradicated: ['red'],
    fadedCities: ['cairo'],
  });
  const next = finishGame(c, o, ov.value.seats);
  assert.ok(next.ok);
  assert.equal(next.value.cities.atlanta?.panic, 2);
  assert.equal(next.value.cities.atlanta?.structures?.researchStation.destroyedSticker, true);
  assert.equal(next.value.characters.find((x) => x.id === 'c2')?.lost, true);
  assert.deepEqual(next.value.characters.find((x) => x.id === 'c1')?.scars, ['hobbled']);
  assert.equal(next.value.upgradesOwed, 2);
});

test('outcomeOf tolerates a state without legacy data', () => {
  const o = outcomeOf({ status: 'won', cures: { blue: 'eradicated' } } as never, [], '2026-01-01');
  assert.deepEqual(o, { won: true, date: '2026-01-01', lostCharacters: [], scars: [], panic: {}, destroyedStations: [], eradicated: ['blue'], fadedCities: [] });
});
