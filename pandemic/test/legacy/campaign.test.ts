import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign, overlayFor, finishGame, fundedEventPool, isCampaignOver, applyLegacyCommand } from '../../src/legacy/api.ts';
import type { Campaign } from '../../src/legacy/types.ts';
import { must, withCharacters, playGame } from './helpers.ts';

const roundTrip = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

test('Campaign survives JSON.stringify/parse at every step', () => {
  let c = newCampaign();
  assert.deepEqual(roundTrip(c), c);
  c = withCharacters(c);
  c = must(c, { t: 'openDoor', door: 19, disease: 'black' });
  c = must(c, { t: 'openDoor', door: 21 });
  c = must(c, { t: 'revealLegacyCard', n: 16 });
  c = must(c, { t: 'applyScar', character: 'c1', scar: 'ptsd' });
  c = playGame(c, { won: true, outcome: { eradicated: ['black'], panic: { cairo: 2 }, cityZero: 'lima', fadedCities: ['lima'] } }).campaign;
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'positiveMutation', disease: 'black', mutation: 'easierAgents' } });
  c = must(c, { t: 'chooseUpgrade', choice: { kind: 'startingMilitaryBase', city: 'cairo' } });
  assert.deepEqual(roundTrip(c), c);
  // a restored campaign keeps working
  const restored = roundTrip(c);
  const next = playGame(restored, { won: false });
  assert.equal(next.campaign.month, 2);
  assert.equal(next.campaign.half, 'late');
  // the eradicated memory also survives the round trip
  const again = must(playGame(restored, { won: true, outcome: { eradicated: ['red'] } }).campaign, { t: 'chooseUpgrade', choice: { kind: 'positiveMutation', disease: 'red', mutation: 'suppressed' } });
  assert.deepEqual(again.diseases.red.mutations, ['suppressed']);
});

test('a scripted full year with wins and losses', () => {
  let c = withCharacters();
  c = must(c, { t: 'openDoor', door: 19, disease: 'blue' });
  c = must(c, { t: 'revealLegacyCard', n: 7 });

  // [month, half, result] we expect to play, in order
  const script: Array<{ won: boolean }> = [
    { won: true },                    // Jan early win -> Feb
    { won: false }, { won: true },    // Feb early lose, late win -> Mar
    { won: false }, { won: false },   // Mar early lose, late lose -> Apr
    { won: true }, { won: true }, { won: true }, // Apr, May, Jun
    { won: true },                    // Jul
    { won: false }, { won: false },   // Aug early lose, late lose -> Sep
    { won: true }, { won: true }, { won: true }, // Sep, Oct, Nov
    { won: false }, { won: false },   // Dec early lose, late lose -> end
  ];
  const expectedFunding = [4, 2, 4, 2, 4, 6, 4, 2, 0, 0, 2, 4, 2, 0, 0, 2];
  const expectedSlots = [
    [1, 'early'], [2, 'early'], [2, 'late'], [3, 'early'], [3, 'late'], [4, 'early'], [5, 'early'], [6, 'early'], [7, 'early'],
    [8, 'early'], [8, 'late'], [9, 'early'], [10, 'early'], [11, 'early'], [12, 'early'], [12, 'late'],
  ];

  script.forEach((step, i) => {
    assert.equal(isCampaignOver(c), false, `game ${i} should still be playable`);
    assert.equal(c.funding, expectedFunding[i], `funding before game ${i}`);
    assert.deepEqual([c.month, c.half], expectedSlots[i], `slot of game ${i}`);
    if (c.upgradesOwed > 0 && i < 8) {
      c = must(c, { t: 'chooseUpgrade', choice: { kind: 'startingResearchStation', city: (['chicago', 'paris', 'london', 'madrid', 'essen', 'milan', 'moscow', 'tehran'] as const)[i]! } });
    }
    if (c.upgradesOwed > 0 && i < 2) {
      c = must(c, { t: 'chooseUpgrade', choice: { kind: 'unfundedEvent', event: i === 0 ? 'grassrootsProgram' : 'trendingDataExperimentalProgram', city: (['sydney', 'tokyo'] as const)[i]! } });
    }
    c = playGame(c, { won: step.won, date: `2026-01-${String(i + 1).padStart(2, '0')}`, outcome: i === 4 ? { panic: { sydney: 1 } } : {} }).campaign;
    c = roundTrip(c);
  });

  assert.equal(c.calendar.length, script.length);
  assert.deepEqual(c.calendar.map((e) => e.result === 'win'), script.map((s) => s.won));
  assert.equal(c.month, 12, 'the year ended in December');
  assert.equal(c.half, 'late');
  assert.equal(c.funding, 4, 'last game started at 2 and lost');
  assert.equal(isCampaignOver(c), true);
  assert.equal(c.upgradesOwed, 2, 'the last game still owes its upgrades');

  const seats = [{ playerId: 'p1', characterId: 'c1' }, { playerId: 'p2', characterId: 'c2' }];
  assert.equal(overlayFor(c, seats, fundedEventPool(c).slice(0, 2)).ok, false, 'no game after December');
  const done = finishGame(c, { won: true, date: '2026-12-31', lostCharacters: [], scars: [], panic: {}, destroyedStations: [], eradicated: [] }, []);
  assert.equal(done.ok, false);
  assert.match(done.ok ? '' : done.error, /year is over/);

  // the last upgrades can still be chosen
  const final = must(c, { t: 'chooseUpgrade', choice: { kind: 'startingResearchStation', city: 'tokyo' } });
  assert.equal(final.upgradesOwed, 1);
  assert.equal(c.stock.startingResearchStations, 1, 'seven of the eight stickers were bought over the year');
  assert.equal(c.stock.unfundedEvents.length, 4, 'one unfunded sleeve was bought');
});

test('a December win ends the year at once', () => {
  let c: Campaign = { ...withCharacters(), month: 12, half: 'early' };
  assert.equal(isCampaignOver(c), false);
  c = playGame(c, { won: true }).campaign;
  assert.equal(c.month, 12);
  assert.equal(isCampaignOver(c), true);
});

test('a December early loss replays the late half', () => {
  let c: Campaign = { ...withCharacters(), month: 12, half: 'early' };
  c = playGame(c, { won: false }).campaign;
  assert.equal(c.half, 'late');
  assert.equal(isCampaignOver(c), false);
  c = playGame(c, { won: false }).campaign;
  assert.equal(isCampaignOver(c), true);
});

test('a lost character stays lost through the year and cannot be seated', () => {
  let c = withCharacters();
  c = playGame(c, { won: false, outcome: { lostCharacters: ['c2'] } }).campaign;
  const r = overlayFor(c, [{ playerId: 'p1', characterId: 'c1' }, { playerId: 'p2', characterId: 'c2' }], fundedEventPool(c).slice(0, 6));
  assert.equal(r.ok, false);
  const withOthers = overlayFor(c, [{ playerId: 'p1', characterId: 'c1' }, { playerId: 'p3', characterId: 'c3' }], fundedEventPool(c).slice(0, 6));
  assert.ok(withOthers.ok);
  // the lost Scientist card is torn up: the role cannot be created again
  assert.equal(applyLegacyCommand(c, { t: 'createCharacter', owner: 'p9', name: 'Again', role: 'scientist' }).ok, false);
});
