import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign, applyLegacyCommand } from '../../src/legacy/api.ts';
import { must, mustFail, withCharacters, playGame } from './helpers.ts';

test('newCampaign: January early, funding 4, full stock, Atlanta station permanent', () => {
  const c = newCampaign();
  assert.equal(c.month, 1);
  assert.equal(c.half, 'early');
  assert.equal(c.funding, 4);
  assert.equal(c.legacyDeckPos, 0);
  assert.deepEqual(c.calendar, []);
  assert.deepEqual(c.cities.atlanta?.structures?.researchStation, { present: true, permanent: true, destroyedSticker: false });
  assert.equal(c.stock.startingResearchStations, 8, 'Atlanta is printed on the board, not a sticker');
  assert.equal(c.upgradesOwed, 0);
  assert.equal(c.inGame, false);
  assert.equal(c.coda, null);
  assert.deepEqual(c.unlockedRules, ['panicLevels', 'scars']);
});

test('commands are pure: the input campaign is never mutated', () => {
  const c = newCampaign();
  const snapshot = JSON.stringify(c);
  const r = applyLegacyCommand(c, { t: 'createCharacter', owner: 'p1', name: 'Ada', role: 'medic' });
  assert.ok(r.ok);
  assert.equal(JSON.stringify(c), snapshot);
  assert.notEqual(r.ok && r.value, c);
});

test('createCharacter', () => {
  let c = must(newCampaign(), { t: 'createCharacter', owner: 'p1', name: '  Ada  ', role: 'medic' });
  assert.deepEqual(c.characters[0], { id: 'c1', owner: 'p1', name: 'Ada', role: 'medic', upgrades: [], scars: [], relationships: [], lost: false });
  mustFail(c, { t: 'createCharacter', owner: 'p2', name: 'Bo', role: 'medic' }, /already taken/);
  mustFail(c, { t: 'createCharacter', owner: 'p2', name: 'Bo', role: 'operationsExpert' }, /not one of the five/);
  mustFail(c, { t: 'createCharacter', owner: 'p2', name: ' ', role: 'scientist' }, /needs a name/);
  mustFail(c, { t: 'createCharacter', owner: '', name: 'Bo', role: 'scientist' }, /owner/);
  c = must(c, { t: 'createCharacter', owner: 'p2', name: 'Bo', role: 'generalist' });
  assert.equal(c.characters[1]?.id, 'c2');
});

test('doors: packet I needs the disease, II replaces 403a, V and VI continue the chain', () => {
  let c = newCampaign();
  mustFail(c, { t: 'openDoor', door: 19 }, /disease/);
  mustFail(c, { t: 'openDoor', door: 9 }, /not on any disease/);
  c = must(c, { t: 'openDoor', door: 19, disease: 'red' });
  assert.equal(c.diseases.red.coda, 'coda403a');
  assert.equal(c.coda, 'coda403a');
  mustFail(c, { t: 'openDoor', door: 19, disease: 'blue' }, /already open/);

  c = must(c, { t: 'openDoor', door: 9 });
  assert.equal(c.diseases.red.coda, 'coda403b');
  assert.deepEqual(c.openedPackages, [1]);

  const sameChain = must(c, { t: 'openDoor', door: 1 });
  assert.equal(sameChain.diseases.red.coda, 'coda403b', 'the second door of an open packet changes nothing');
  assert.deepEqual(sameChain.openedDoors, [19, 9, 1]);

  c = must(c, { t: 'openDoor', door: 29 });
  assert.equal(c.diseases.red.coda, 'coda403c');
  assert.equal(c.coda, 'coda403c');
  assert.ok(c.openedPackages.includes(3));
  assert.ok(c.unlockedRules.includes('fadedFigures'));

  c = must(c, { t: 'openDoor', door: 20 });
  assert.equal(c.diseases.red.coda, 'coda403d');
  assert.equal(c.coda, 'coda403d');
  assert.ok(c.openedPackages.includes(4));
  assert.equal(c.diseases.blue.coda, null);
});

test('doors: validation, duplicates and the other packages', () => {
  let c = newCampaign();
  mustFail(c, { t: 'openDoor', door: 0 }, /not a dossier door/);
  mustFail(c, { t: 'openDoor', door: 48 }, /not a dossier door/);
  mustFail(c, { t: 'openDoor', door: 2.5 }, /not a dossier door/);
  c = must(c, { t: 'openDoor', door: 43 });
  assert.deepEqual(c.openedPackages, [2]);
  mustFail(c, { t: 'openDoor', door: 43 }, /already open/);
  c = must(c, { t: 'openDoor', door: 44 });
  assert.deepEqual(c.openedPackages, [2, 5]);
  assert.equal(c.timeTicksOn, 5);
  assert.ok(c.unlockedRules.includes('timeTicksOn'));
  c = must(c, { t: 'openDoor', door: 47 });
  assert.equal(c.timeTicksOn, 5, 'second door of packet IX does not apply the sleeves again');
  c = must(c, { t: 'openDoor', door: 10 });
  assert.ok(c.openedDoors.includes(10), 'a door the kit has no packet for is only recorded');
  c = must(c, { t: 'openDoor', door: 30 });
  assert.ok(!c.openedPackages.includes(7), 'packet XI never opens Package 7 by itself');
});

test('packages: manual opening, duplicates, P6 and P7 unlocks', () => {
  let c = newCampaign();
  mustFail(c, { t: 'openPackage', pkg: 0 }, /does not exist/);
  mustFail(c, { t: 'openPackage', pkg: 9 }, /does not exist/);
  c = must(c, { t: 'openPackage', pkg: 6 });
  assert.ok(c.unlockedRules.includes('sabotage') && c.unlockedRules.includes('theirNetworkIsExpanding'));
  mustFail(c, { t: 'openPackage', pkg: 6 }, /already open/);
  c = must(c, { t: 'openPackage', pkg: 7 });
  assert.ok(c.unlockedRules.includes('vaccinate'));
  c = must(c, { t: 'openPackage', pkg: 8 });
  assert.deepEqual(c.openedPackages, [6, 7, 8]);
  const viaDoor = must(must(newCampaign(), { t: 'openDoor', door: 19, disease: 'blue' }), { t: 'openDoor', door: 9 });
  mustFail(viaDoor, { t: 'openPackage', pkg: 1 }, /already open/);
});

test('scars: stock, packet gating, two slots, a third scar loses the character', () => {
  let c = withCharacters();
  c = must(c, { t: 'applyScar', character: 'c1', scar: 'ptsd' });
  c = must(c, { t: 'applyScar', character: 'c2', scar: 'ptsd' });
  assert.equal(c.stock.scars.ptsd, 0);
  mustFail(c, { t: 'applyScar', character: 'c3', scar: 'ptsd' }, /No ptsd scar/);
  mustFail(c, { t: 'applyScar', character: 'c3', scar: 'exhausted' }, /No exhausted scar/);
  mustFail(c, { t: 'applyScar', character: 'c3', scar: 'notAScar' as 'ptsd' }, /Unknown scar/);
  mustFail(c, { t: 'applyScar', character: 'nobody', scar: 'insomniac' }, /Unknown character/);

  c = must(c, { t: 'openDoor', door: 43 });
  c = must(c, { t: 'applyScar', character: 'c1', scar: 'exhausted' });
  assert.deepEqual(c.characters[0]?.scars, ['ptsd', 'exhausted']);
  assert.equal(c.stock.scars.exhausted, 0);

  const full = must(c, { t: 'applyScar', character: 'c1', scar: 'insomniac' });
  assert.equal(full.characters[0]?.lost, true);
  assert.deepEqual(full.characters[0]?.scars, ['ptsd', 'exhausted'], 'the overflow scar is not placed');
  assert.equal(full.stock.scars.insomniac, 2, 'and not spent');
  mustFail(full, { t: 'applyScar', character: 'c1', scar: 'insomniac' }, /already lost/);
});

test('scars: Determined takes a scar on top of itself', () => {
  let c = withCharacters();
  c = must(c, { t: 'openDoor', door: 24 });
  c = must(c, { t: 'applyScar', character: 'c1', scar: 'ptsd' });
  c = must(c, { t: 'applyScar', character: 'c1', scar: 'insomniac' });
  const g = playGame(c, { won: true });
  c = must(g.campaign, { t: 'chooseUpgrade', choice: { kind: 'characterUpgrade', character: 'c1', upgrade: 'determined', slot: 0 } });
  c = must(c, { t: 'applyScar', character: 'c1', scar: 'overcautious' });
  assert.equal(c.characters[0]?.lost, false);
  assert.deepEqual(c.characters[0]?.scars, ['ptsd', 'insomniac', 'overcautious']);
  assert.deepEqual(c.characters[0]?.upgrades, [], 'the covered upgrade is gone');
});

test('relationships: validity, mutual stickers, packet and sticker supply', () => {
  let c = withCharacters();
  mustFail(c, { t: 'addRelationship', a: 'c1', b: 'c2', kind: 'friends' }, /No friends relationship/);
  c = must(c, { t: 'openDoor', door: 19, disease: 'blue' });
  c = must(c, { t: 'openDoor', door: 9 });
  c = must(c, { t: 'addRelationship', a: 'c1', b: 'c2', kind: 'friends' });
  assert.deepEqual(c.characters[0]?.relationships, [{ kind: 'friends', with: 'c2' }]);
  assert.deepEqual(c.characters[1]?.relationships, [{ kind: 'friends', with: 'c1' }]);
  mustFail(c, { t: 'addRelationship', a: 'c1', b: 'c1', kind: 'rivals' }, /themselves/);
  mustFail(c, { t: 'addRelationship', a: 'c1', b: 'c2', kind: 'rivals' }, /already have/);
  mustFail(c, { t: 'addRelationship', a: 'c1', b: 'c9', kind: 'rivals' }, /exist/);
  mustFail(c, { t: 'addRelationship', a: 'c3', b: 'c4', kind: 'friends' }, /No friends/);
  mustFail(c, { t: 'addRelationship', a: 'c3', b: 'c4', kind: 'cousins' as 'friends' }, /Unknown relationship/);
  c = must(c, { t: 'addRelationship', a: 'c3', b: 'c4', kind: 'rivals' });
  c = must(c, { t: 'openDoor', door: 29 });
  c = must(c, { t: 'openDoor', door: 20 });
  c = must(c, { t: 'addRelationship', a: 'c1', b: 'c5', kind: 'friends' });
  mustFail(c, { t: 'addRelationship', a: 'c2', b: 'c4', kind: 'friends' }, /No friends/);
});

test('relationships: a lost character cannot take one', () => {
  let c = withCharacters();
  c = must(c, { t: 'openDoor', door: 19, disease: 'blue' });
  c = must(c, { t: 'openDoor', door: 9 });
  c = must(c, { t: 'applyScar', character: 'c1', scar: 'ptsd' });
  c = must(c, { t: 'applyScar', character: 'c1', scar: 'insomniac' });
  c = must(c, { t: 'applyScar', character: 'c1', scar: 'overcautious' });
  assert.equal(c.characters[0]?.lost, true);
  mustFail(c, { t: 'addRelationship', a: 'c1', b: 'c2', kind: 'friends' }, /lost/);
});

test('nameDisease, setObjectives, setNotes', () => {
  let c = newCampaign();
  c = must(c, { t: 'nameDisease', disease: 'red', name: ' Red Death ' });
  assert.equal(c.diseases.red.name, 'Red Death');
  mustFail(c, { t: 'nameDisease', disease: 'green' as 'red', name: 'x' }, /Unknown disease/);
  mustFail(c, { t: 'nameDisease', disease: 'red', name: '  ' }, /empty/);
  c = must(c, { t: 'setObjectives', objectives: ['Cure a disease'] });
  assert.deepEqual(c.objectives, ['Cure a disease']);
  mustFail(c, { t: 'setObjectives', objectives: [1] as unknown as string[] }, /list of text/);
  c = must(c, { t: 'setNotes', notes: 'hello' });
  assert.equal(c.notes, 'hello');
});

test('an unknown command is a failure value, not a throw', () => {
  const r = applyLegacyCommand(newCampaign(), { t: 'bogus' } as never);
  assert.equal(r.ok, false);
});
