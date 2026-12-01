import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign, overlayFor, finishGame, nextFunding, nextSlot, fundedEventPool, isCampaignOver } from '../../src/legacy/api.ts';
import type { Campaign, GameOutcome } from '../../src/legacy/types.ts';
import { must, mustFail, withCharacters, playGame } from './helpers.ts';

test('nextFunding: win -2, lose +2, clamped', () => {
  assert.equal(nextFunding(4, true), 2);
  assert.equal(nextFunding(4, false), 6);
  assert.equal(nextFunding(1, true), 0);
  assert.equal(nextFunding(0, true), 0);
  assert.equal(nextFunding(9, false), 10);
  assert.equal(nextFunding(10, false), 10);
});

test('nextSlot: win advances, early lose replays late, late lose advances', () => {
  assert.deepEqual(nextSlot(3, 'early', true), { month: 4, half: 'early' });
  assert.deepEqual(nextSlot(3, 'late', true), { month: 4, half: 'early' });
  assert.deepEqual(nextSlot(3, 'early', false), { month: 3, half: 'late' });
  assert.deepEqual(nextSlot(3, 'late', false), { month: 4, half: 'early' });
  assert.deepEqual(nextSlot(12, 'early', true), { month: 13, half: 'early' });
  assert.deepEqual(nextSlot(12, 'early', false), { month: 12, half: 'late' });
  assert.deepEqual(nextSlot(12, 'late', false), { month: 13, half: 'early' });
});

test('fundedEventPool and overlayFor: funded count equals funding, capped by the pool', () => {
  const c = withCharacters();
  const pool = fundedEventPool(c);
  assert.ok(pool.length >= 5);
  const seats = [{ playerId: 'p1', characterId: 'c1' }, { playerId: 'p2', characterId: 'c2' }];
  const r = overlayFor(c, seats, pool.slice(0, 4));
  assert.ok(r.ok);
  assert.equal(r.ok && r.value.fundedEvents.length, 4);
  assert.equal(r.ok && r.value.funding, 4);
  assert.equal(overlayFor(c, seats, pool.slice(0, 3)).ok, false);
  assert.equal(overlayFor(c, seats, pool.slice(0, 5)).ok, false);
  assert.equal(overlayFor(c, seats, [pool[0]!, pool[0]!, pool[1]!, pool[2]!]).ok, false, 'duplicates');
  assert.equal(overlayFor(c, seats, ['grassrootsProgram', pool[0]!, pool[1]!, pool[2]!]).ok, false, 'unfunded sleeve is not a funded event');

  const rich: Campaign = { ...c, funding: 10 };
  const all = overlayFor(rich, seats, pool);
  assert.ok(all.ok, 'funding above the pool size is capped by the pool');
  assert.equal(overlayFor(rich, seats, pool.slice(0, pool.length - 1)).ok, false);

  const broke: Campaign = { ...c, funding: 0 };
  assert.deepEqual(overlayFor(broke, seats, []).ok && (overlayFor(broke, seats, []) as { value: { fundedEvents: string[] } }).value.fundedEvents, []);
});

test('overlayFor: seats come from characters, relationships follow seated partners', () => {
  let c = withCharacters();
  c = must(c, { t: 'openDoor', door: 19, disease: 'blue' });
  c = must(c, { t: 'openDoor', door: 9 });
  c = must(c, { t: 'applyScar', character: 'c1', scar: 'ptsd' });
  c = must(c, { t: 'addRelationship', a: 'c1', b: 'c2', kind: 'friends' });
  c = must(c, { t: 'openDoor', door: 5 });
  c = must(c, { t: 'nameDisease', disease: 'blue', name: 'Blue Flu' });
  const pool = fundedEventPool(c).slice(0, 4);
  const both = overlayFor(c, [{ playerId: 'm1', characterId: 'c1' }, { playerId: 'm2', characterId: 'c2' }], pool);
  assert.ok(both.ok);
  if (!both.ok) return;
  assert.deepEqual(both.value.seats[0], {
    playerId: 'm1', name: 'Agent 1', role: 'medic', upgrades: [], scars: ['ptsd'], relationships: [{ kind: 'friends', with: 'm2' }],
  });
  assert.equal(both.value.diseases.blue.name, 'Blue Flu');
  assert.equal(both.value.diseases.blue.coda, 'coda403b');
  assert.ok(both.value.rules.includes('scars'));
  assert.equal(both.value.cities.atlanta?.structures?.researchStation.permanent, true);

  const apart = overlayFor(c, [{ playerId: 'm1', characterId: 'c1' }, { playerId: 'm3', characterId: 'c3' }], pool);
  assert.ok(apart.ok);
  assert.deepEqual(apart.ok && apart.value.seats[0]?.relationships, []);

  // the overlay is a copy
  both.value.cities.atlanta = {};
  assert.ok(c.cities.atlanta?.structures);
});

test('overlayFor: rejects bad seats', () => {
  let c = withCharacters();
  const pool = fundedEventPool(c).slice(0, 4);
  const s = (playerId: string, characterId: string) => ({ playerId, characterId });
  assert.equal(overlayFor(c, [s('a', 'c1')], pool).ok, false, 'one player');
  assert.equal(overlayFor(c, [s('a', 'c1'), s('b', 'c2'), s('c', 'c3'), s('d', 'c4'), s('e', 'c5')], pool).ok, false, 'five players');
  assert.equal(overlayFor(c, [s('a', 'c1'), s('a', 'c2')], pool).ok, false, 'player twice');
  assert.equal(overlayFor(c, [s('a', 'c1'), s('b', 'c1')], pool).ok, false, 'character twice');
  assert.equal(overlayFor(c, [s('a', 'c1'), s('b', 'zz')], pool).ok, false, 'unknown character');
  c = must(c, { t: 'applyScar', character: 'c2', scar: 'ptsd' });
  c = must(c, { t: 'applyScar', character: 'c2', scar: 'insomniac' });
  c = must(c, { t: 'applyScar', character: 'c2', scar: 'overcautious' });
  const lost = overlayFor(c, [s('a', 'c1'), s('b', 'c2')], pool);
  assert.equal(lost.ok, false);
  assert.match(lost.ok ? '' : lost.error, /lost/);
});

const outcome = (o: Partial<GameOutcome>): GameOutcome => ({
  won: true, date: '2026-02-03', lostCharacters: [], scars: [], panic: {}, destroyedStations: [], eradicated: [], ...o,
});

test('finishGame: calendar row, funding, month advance, owed upgrades', () => {
  const c = withCharacters();
  const { campaign: won, seats } = playGame(c, { won: true, date: '2026-03-04' });
  assert.deepEqual(won.calendar, [{
    month: 1, half: 'early', funding: 4, date: '2026-03-04',
    players: seats.map((p) => ({ playerId: p.playerId, name: p.name, role: p.role })), result: 'win', upgrades: [],
  }]);
  assert.equal(won.funding, 2);
  assert.equal(won.month, 2);
  assert.equal(won.half, 'early');
  assert.equal(won.upgradesOwed, 2);
  assert.equal(won.inGame, false);

  const { campaign: lostEarly } = playGame(c, { won: false });
  assert.equal(lostEarly.funding, 6);
  assert.equal(lostEarly.month, 1);
  assert.equal(lostEarly.half, 'late');
  assert.equal(lostEarly.calendar[0]?.result, 'lose');

  const { campaign: lostLate } = playGame(lostEarly, { won: false });
  assert.equal(lostLate.funding, 8);
  assert.equal(lostLate.month, 2);
  assert.equal(lostLate.half, 'early');
  assert.deepEqual(lostLate.calendar.map((e) => [e.month, e.half, e.funding]), [[1, 'early', 4], [1, 'late', 6]]);
});

test('finishGame: lost characters, scars, a full character is lost, destroyed stations, panic', () => {
  let c = withCharacters();
  c = must(c, { t: 'applyScar', character: 'c2', scar: 'ptsd' });
  c = must(c, { t: 'applyScar', character: 'c2', scar: 'insomniac' });
  const input = JSON.stringify(c);
  const r = finishGame(c, outcome({
    won: false,
    lostCharacters: ['c3'],
    scars: [{ character: 'c1', scar: 'overcautious' }, { character: 'c2', scar: 'obsessed' }],
    panic: { chicago: 1, atlanta: 2, london: 3 },
    destroyedStations: ['atlanta'],
    eradicated: ['yellow'],
    cityZero: 'lima',
    fadedCities: ['lima', 'bogota'],
  }), [{ playerId: 'p1', name: 'Agent 1', role: 'medic', upgrades: [], scars: [], relationships: [] }]);
  assert.equal(JSON.stringify(c), input, 'input untouched');
  assert.ok(r.ok);
  if (!r.ok) return;
  const n = r.value;
  assert.equal(n.characters[2]?.lost, true, 'reported lost');
  assert.deepEqual(n.characters[0]?.scars, ['overcautious']);
  assert.equal(n.characters[1]?.lost, true, 'third scar loses the character');
  assert.deepEqual(n.characters[1]?.scars, ['ptsd', 'insomniac']);
  assert.equal(n.stock.scars.overcautious, 1);
  assert.equal(n.stock.scars.obsessed, 1, 'overflow scar is not spent');
  assert.equal(n.cities.chicago?.panic, 1);
  assert.equal(n.cities.atlanta?.panic, 2);
  assert.equal(n.cities.london?.panic, 3);
  assert.deepEqual(n.stock.panic, { 1: 42 - 3, 2: 34 - 2, 3: 34 - 1, 4: 27, 5: 20 });
  assert.deepEqual(n.cities.atlanta?.structures?.researchStation, { present: false, permanent: true, destroyedSticker: true });
  assert.equal(n.cities.lima?.cityZero, true);
  assert.equal(n.cities.lima?.faded, true);
  assert.equal(n.cities.bogota?.faded, true);
  assert.equal(n.cities.bogota?.cityZero, undefined);
});

test('finishGame: panic accumulates across games, caps at 5, a rioting city destroys its starting station', () => {
  let c = withCharacters();
  c = playGame(c, { won: true, outcome: { panic: { paris: 1 } } }).campaign;
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'startingResearchStation', city: 'paris' } });
  assert.equal(c.cities.paris?.structures?.researchStation.present, true);
  c = playGame(c, { won: true, outcome: { panic: { paris: 1 } } }).campaign;
  assert.equal(c.cities.paris?.panic, 2);
  assert.equal(c.cities.paris?.structures?.researchStation.destroyedSticker, true);
  c = playGame(c, { won: true, outcome: { panic: { paris: 9 } } }).campaign;
  assert.equal(c.cities.paris?.panic, 5);
  assert.equal(c.stock.panic[5], 19);
  assert.equal(c.stock.panic[1], 41);
});

test('finishGame: validates the outcome', () => {
  const c = withCharacters();
  const seats = [{ playerId: 'p1', name: 'Agent 1', role: 'medic' as const, upgrades: [], scars: [], relationships: [] }];
  assert.equal(finishGame(c, outcome({ lostCharacters: ['nope'] }), seats).ok, false);
  assert.equal(finishGame(c, outcome({ scars: [{ character: 'c1', scar: 'nope' as 'ptsd' }] }), seats).ok, false);
  assert.equal(finishGame(c, outcome({ panic: { narnia: 1 } as never }), seats).ok, false);
  assert.equal(finishGame(c, outcome({ eradicated: ['green' as 'red'] }), seats).ok, false);
  assert.equal(finishGame(c, outcome({ date: '' }), seats).ok, false);
});

// ---------- game end upgrades ----------
const afterWin = (c: Campaign, o: Partial<GameOutcome> = {}) => playGame(c, { won: true, outcome: o }).campaign;

test('upgrades: two per game, counted down, recorded on the calendar row', () => {
  let c = afterWin(withCharacters());
  mustFail(newCampaign(), { t: 'chooseUpgrade', choice: { kind: 'startingResearchStation', city: 'paris' } }, /No game end upgrades/);
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'startingResearchStation', city: 'paris' } });
  assert.equal(c.upgradesOwed, 1);
  assert.equal(c.stock.startingResearchStations, 7);
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'unfundedEvent', event: 'grassrootsProgram', city: 'london' } });
  assert.equal(c.upgradesOwed, 0);
  assert.deepEqual(c.calendar[0]?.upgrades, ['starting research station in paris', 'unfunded event grassrootsProgram on london']);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'startingResearchStation', city: 'rome' as 'paris' } }, /No game end upgrades/);
});

test('upgrade: unfunded event', () => {
  const c = afterWin(withCharacters());
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'unfundedEvent', event: 'airlift', city: 'london' } }, /not an unfunded event/);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'unfundedEvent', event: 'airStrike', city: 'london' } }, /sleeve available/);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'unfundedEvent', event: 'grassrootsProgram', city: 'narnia' as 'paris' } }, /Unknown city/);
  const a = must(c, { t: 'chooseUpgrade', choice: { kind: 'unfundedEvent', event: 'grassrootsProgram', city: 'london' } });
  assert.equal(a.unfundedEvents.london, 'grassrootsProgram');
  assert.ok(!a.stock.unfundedEvents.includes('grassrootsProgram'));
  mustFail(a, { t: 'chooseUpgrade', choice: { kind: 'unfundedEvent', event: 'trendingDataExperimentalProgram', city: 'london' } }, /one sticker/);
  mustFail(a, { t: 'chooseUpgrade', choice: { kind: 'unfundedEvent', event: 'grassrootsProgram', city: 'paris' } }, /sleeve available/);
  const chain = must(must(must(a, { t: 'openDoor', door: 19, disease: 'blue' }), { t: 'openDoor', door: 9 }), { t: 'openDoor', door: 29 });
  const b = must(chain, { t: 'chooseUpgrade', choice: { kind: 'unfundedEvent', event: 'airStrike', city: 'paris' } });
  assert.equal(b.unfundedEvents.paris, 'airStrike');
});

test('upgrade: starting research station', () => {
  let c = afterWin(withCharacters(), { panic: { milan: 2 } });
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'startingResearchStation', city: 'atlanta' } }, /already has/);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'startingResearchStation', city: 'milan' } }, /rioting/);
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'startingResearchStation', city: 'chicago' } });
  assert.deepEqual(c.cities.chicago?.structures?.researchStation, { present: true, permanent: true, destroyedSticker: false });
  assert.equal(c.cities.chicago?.structures?.militaryBase.permanent, false);
});

test('upgrade: character upgrades follow slots, last game and stock', () => {
  let c = withCharacters();
  c = must(c, { t: 'openDoor', door: 21 });
  c = playGame(c, { won: true, characters: ['c1', 'c2', 'c5'] }).campaign;
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c3', upgrade: 'grizzled', slot: 0 } }, /not in the last game/);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c1', upgrade: 'grizzled', slot: 2 } }, /slots 0 to 1/);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c1', upgrade: 'hacker', slot: 0 } }, /No hacker/);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c1', upgrade: 'nope' as 'hacker', slot: 0 } }, /Unknown upgrade/);
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c1', upgrade: 'grizzled', slot: 0 } });
  assert.deepEqual(c.characters[0]?.upgrades, ['grizzled']);
  assert.equal(c.stock.upgrades.grizzled, 0);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c1', upgrade: 'grizzled', slot: 1 } }, /No grizzled/);

  // second game: two upgrades fill both slots; a third sticks over the first
  c = playGame(c, { won: true, characters: ['c1', 'c5'] }).campaign;
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c1', upgrade: 'pilot', slot: 1 } });
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c5', upgrade: 'veteran', slot: 0 } });
  assert.deepEqual(c.characters[0]?.upgrades, ['grizzled', 'pilot']);
  c = playGame(c, { won: true, characters: ['c1', 'c5'] }).campaign;
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c1', upgrade: 'forecaster', slot: 0 } });
  assert.deepEqual(c.characters[0]?.upgrades, ['forecaster', 'pilot'], 'stuck over the old upgrade');
  // Generalist (c5) has four slots
  for (const [i, upgrade] of (['flexible', 'archiveAccess', 'localConnections'] as const).entries()) {
    if (c.upgradesOwed === 0) c = playGame(c, { won: true, characters: ['c1', 'c5'] }).campaign;
    c = must(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c5', upgrade, slot: i + 1 } });
  }
  assert.equal(c.characters[4]?.upgrades.length, 4);
});

test('upgrade: a lost character cannot be upgraded', () => {
  const c = playGame(withCharacters(), { won: false, outcome: { lostCharacters: ['c1'] } }).campaign;
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c1', upgrade: 'grizzled', slot: 0 } }, /lost/);
});

test('upgrade: positive mutation only for a disease eradicated in the last game', () => {
  let c = afterWin(withCharacters(), { eradicated: ['blue'] });
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'positiveMutation', disease: 'red', mutation: 'commonStructure' } }, /not eradicated/);
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'positiveMutation', disease: 'blue', mutation: 'commonStructure' } });
  assert.deepEqual(c.diseases.blue.mutations, ['commonStructure']);
  assert.equal(c.stock.mutations.commonStructure, 2);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'positiveMutation', disease: 'blue', mutation: 'commonStructure' } }, /already has/);
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'positiveMutation', disease: 'blue', mutation: 'suppressed' } });
  assert.equal(c.stock.mutations.suppressed, 0);
  c = afterWin(c, { eradicated: [] });
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'positiveMutation', disease: 'blue', mutation: 'easierAgents' } }, /not eradicated/);
});

test('upgrade: military bases, vaccine factories need their packet', () => {
  let c = afterWin(withCharacters());
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'startingMilitaryBase', city: 'tokyo' } }, /No starting military base/);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'startingVaccineFactory', city: 'tokyo' } }, /No starting vaccine factory/);
  c = must(c, { t: 'openDoor', door: 21 });
  c = must(c, { t: 'openDoor', door: 4 });
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'startingMilitaryBase', city: 'tokyo' } });
  assert.deepEqual(c.cities.tokyo?.structures?.militaryBase, { present: true, permanent: true, destroyedSticker: false });
  assert.equal(c.stock.startingMilitaryBases, 7);
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'startingVaccineFactory', city: 'tokyo' } });
  assert.equal(c.cities.tokyo?.structures?.vaccineFactory.permanent, true, 'one of each structure per city');
  assert.equal(c.stock.startingVaccineFactories, 3);
  c = afterWin(c);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'startingMilitaryBase', city: 'tokyo' } }, /already has/);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'startingVaccineFactory', city: 'tokyo' } }, /already has/);
});

test('upgrade: permanent roadblocks come three strips at a time on connected cities', () => {
  let c = afterWin(withCharacters());
  const edges: Array<['atlanta' | 'chicago' | 'washington' | 'miami', 'atlanta' | 'chicago' | 'washington' | 'miami']> = [['atlanta', 'chicago'], ['atlanta', 'washington'], ['atlanta', 'miami']];
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'permanentRoadblocks', edges } }, /Not enough permanent roadblock strips/);
  c = must(c, { t: 'openDoor', door: 8 });
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'permanentRoadblocks', edges: edges.slice(0, 2) } }, /exactly 3/);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'permanentRoadblocks', edges: [['atlanta', 'tokyo'], ...edges.slice(0, 2)] } }, /not connected/);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'permanentRoadblocks', edges: [['atlanta', 'chicago'], ['chicago', 'atlanta'], ['atlanta', 'miami']] } }, /already sits/);
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'permanentRoadblocks', edges } });
  assert.equal(c.permanentRoadblocks.length, 3);
  assert.equal(c.stock.permanentRoadblocks, 12);
  c = afterWin(c);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'permanentRoadblocks', edges: [['chicago', 'atlanta'], ['atlanta', 'washington'], ['atlanta', 'miami']] } }, /already sits/);
});

test('upgrade: equipment needs LD 29, a packet, and a free City card', () => {
  let c = afterWin(withCharacters());
  c = must(c, { t: 'openDoor', door: 46 });
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'equipment', equipment: 'hazmatSuit', city: 'london' } }, /card 29/);
  c = must(c, { t: 'revealLegacyCard', n: 29 });
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'equipment', equipment: 'c4', city: 'london' } }, /No c4/);
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'equipment', equipment: 'hazmatSuit', city: 'london' } });
  assert.equal(c.equipment.london, 'hazmatSuit');
  assert.equal(c.stock.equipment.hazmatSuit, 2);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'equipment', equipment: 'hazmatSuit', city: 'london' } }, /one sticker/);
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'unfundedEvent', event: 'grassrootsProgram', city: 'paris' } });
  c = afterWin(c);
  mustFail(c, { t: 'chooseUpgrade', choice: { kind: 'equipment', equipment: 'droneEscort', city: 'paris' } }, /one sticker/);
});

test('equipment spread over several packets: Grenade Belt 2 + 1 + 1', () => {
  let c = withCharacters();
  c = must(c, { t: 'revealLegacyCard', n: 29 });
  const buy = (city: string): Campaign => {
    c = afterWin(c);
    return (c = must(c, { t: 'chooseUpgrade', choice: { kind: 'equipment', equipment: 'grenadeBelt', city: city as 'paris' } }));
  };
  mustFail(afterWin(c), { t: 'chooseUpgrade', choice: { kind: 'equipment', equipment: 'grenadeBelt', city: 'paris' } }, /No grenadeBelt/);
  c = must(c, { t: 'openDoor', door: 46 });
  buy('paris');
  buy('london');
  mustFail(afterWin(c), { t: 'chooseUpgrade', choice: { kind: 'equipment', equipment: 'grenadeBelt', city: 'milan' } }, /No grenadeBelt/);
  c = must(c, { t: 'openDoor', door: 15 });
  buy('milan');
  assert.equal(c.stock.equipment.grenadeBelt, 1);
  assert.equal(isCampaignOver(c), false);
});
