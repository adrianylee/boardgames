import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SCARS, UPGRADES, MUTATIONS, CODA, RELATIONSHIPS, EQUIPMENT, EVENTS, COUNTED_ITEMS, PANIC_STICKERS, initialStock, totalOf, UNSPECIFIED,
  SCAR_IDS, UPGRADE_IDS, MUTATION_IDS, CODA_IDS, RELATIONSHIP_KINDS, EQUIPMENT_IDS, EVENT_IDS,
} from '../../src/legacy/catalog.ts';
import type { PacketId } from '../../src/legacy/catalog.ts';
import { PACKETS, DOOR_TO_PACKET, PACKAGES, unmappedDoors } from '../../src/legacy/packets.ts';

test('every sticker id in ids.ts has a catalog entry with kit text and a packet of origin', () => {
  for (const id of SCAR_IDS) assert.ok(SCARS[id].text.length > 0 && SCARS[id].sources.length === 1, id);
  for (const id of UPGRADE_IDS) assert.ok(UPGRADES[id].text.length > 0 && UPGRADES[id].sources.length === 1, id);
  for (const id of MUTATION_IDS) assert.ok(MUTATIONS[id].text.length > 0, id);
  for (const id of CODA_IDS) assert.ok(CODA[id].text.startsWith('COdA-403'), id);
  for (const k of RELATIONSHIP_KINDS) assert.ok(RELATIONSHIPS[k].text.length > 0, k);
  for (const id of EQUIPMENT_IDS) assert.ok(EQUIPMENT[id].sources.length > 0, id);
  for (const id of EVENT_IDS) assert.equal(EVENTS[id].text, UNSPECIFIED, `${id} effect text is not in the kit`);
});

test('kit texts are verbatim', () => {
  assert.equal(SCARS.ptsd.text, 'PTSD: Lose an action if your turn starts in the region you gained this scar');
  assert.equal(SCARS.hobbled.text, 'Hobbled: You may never enter a fallen city.');
  assert.equal(MUTATIONS.suppressed.text, 'Supressed - Treat Disease action removes all cubes');
  assert.equal(UPGRADES.hero.text, 'Hero: You may do Self Sacrifice at any time (It no longer requires an action)');
  assert.equal(CODA.coda403a.text, 'COdA-403a: Treat Disease requires 2 actions. Cannot be cured');
  assert.equal(CODA.coda403b.text, 'COdA-403b: Cannot be Treated. Cannot be Cured.');
});

test('initial stock matches the Readme counts', () => {
  const s = initialStock();
  assert.equal(s.scars.ptsd, 2);
  assert.equal(s.scars.insomniac, 2);
  assert.equal(s.scars.overcautious, 2);
  assert.equal(s.scars.pyrophobic, 1);
  assert.equal(Object.values(s.scars).reduce((a, b) => a + (b ?? 0), 0), 24);
  assert.deepEqual(s.mutations, { commonStructure: 3, efficientSequencing: 3, easierAgents: 2, suppressed: 1 });
  assert.ok(Object.values(s.upgrades).every((n) => n === 1) && Object.keys(s.upgrades).length === 16);
  assert.deepEqual(s.panic, { 1: 42, 2: 34, 3: 34, 4: 27, 5: 20 });
  assert.equal(s.startingResearchStations, 8);
  assert.equal(s.startingMilitaryBases, 8);
  assert.equal(s.startingVaccineFactories, 4);
  assert.equal(s.permanentRoadblocks, 15);
  assert.deepEqual([...s.unfundedEvents].sort(), ['airStrike', 'grassrootsProgram', 'nuclearOption', 'tacticalCentersNowOnline', 'trendingDataExperimentalProgram']);
  assert.deepEqual(s.equipment, {
    hazmatSuit: 3, grenadeBelt: 4, droneEscort: 2, fieldHospital: 2, inducedPluripotentStemCells: 1, binoculars: 2,
    medKit: 1, riotGear: 3, parachute: 2, c4: 2, aerosolUnit: 3, bioReactor: 3,
  });
  assert.equal(Object.values(s.equipment).reduce((a, b) => a + (b ?? 0), 0), 28);
  assert.equal(COUNTED_ITEMS.quarantinedCity.sources[0]?.count, 42);
  assert.equal(COUNTED_ITEMS.vaccinatedCity.sources[0]?.count, UNSPECIFIED);
  assert.equal(PANIC_STICKERS[5].count, 20);
});

test('packet sleeves add up per packet as the Readme lists them', () => {
  const eqIn = (p: PacketId) => EQUIPMENT_IDS.reduce((n, id) => n + totalOf(EQUIPMENT[id].sources.filter((s) => s.packet === p)), 0);
  const packets: PacketId[] = ['VIII', 'X', 'XII', 'XIII', 'XIV', 'XV'];
  assert.deepEqual(packets.map(eqIn), [9, 3, 2, 6, 2, 6]);
});

test('door to packet map is the printed one', () => {
  assert.deepEqual(PACKETS.I.doors, [19]);
  assert.deepEqual(PACKETS.II.doors, [9, 1, 6]);
  assert.deepEqual(PACKETS.III.doors, [43, 5]);
  assert.deepEqual(PACKETS.IV.doors, [21, 22]);
  assert.deepEqual(PACKETS.V.doors, [29, 36, 33, 31, 16]);
  assert.deepEqual(PACKETS.VI.doors, [20, 42, 25, 26]);
  assert.deepEqual(PACKETS.VII.doors, [8]);
  assert.deepEqual(PACKETS.VIII.doors, [46, 17, 3, 2]);
  assert.deepEqual(PACKETS.IX.doors, [44, 47]);
  assert.deepEqual(PACKETS.X.doors, [37, 35, 18]);
  assert.deepEqual(PACKETS.XI.doors, [30]);
  assert.deepEqual(PACKETS.XII.doors, [24, 28, 23, 27]);
  assert.deepEqual(PACKETS.XIII.doors, [15, 7]);
  assert.deepEqual(PACKETS.XIV.doors, [38, 13, 14]);
  assert.deepEqual(PACKETS.XV.doors, [4, 34, 12, 32]);
  assert.equal(Object.keys(DOOR_TO_PACKET).length, 41);
  assert.deepEqual(unmappedDoors(), [10, 11, 39, 40, 41, 45]);
});

test('packet insert effects', () => {
  assert.equal(PACKETS.I.effects.placesCoda, 'coda403a');
  assert.deepEqual(PACKETS.II.effects, { opensPackages: [1], replacesCoda: { from: 'coda403a', to: 'coda403b' } });
  assert.deepEqual(PACKETS.III.effects.opensPackages, [2]);
  assert.deepEqual(PACKETS.V.effects, { opensPackages: [3], replacesCoda: { from: 'coda403b', to: 'coda403c' } });
  assert.deepEqual(PACKETS.VI.effects, { opensPackages: [4], replacesCoda: { from: 'coda403c', to: 'coda403d' } });
  assert.deepEqual(PACKETS.IX.effects, { opensPackages: [5], timeTicksOnSleeves: 5 });
  assert.deepEqual(PACKETS.XI.effects.opensPackages, []);
  assert.equal(PACKETS.XI.effects.packageOpensOnlyByHand, 7);
  assert.equal(PACKETS.XI.instruction, 'Open Package 7 ONLY when you have everything the Immunologist needs.');
  assert.match(PACKETS.VII.instruction, /Purchase 3 of them for 1 game end upgrade/);
  assert.deepEqual(PACKAGES[6]?.cards, ['P6-1', 'P6-2', 'P6-3', 'P6-4', 'P6-5']);
  assert.equal(PACKAGES[7]?.cards.length, 8);
  assert.equal(PACKAGES[8]?.cards.length, 4);
});
