// Typed catalog of every sticker the Reset Kit hands out. Texts are copied from "Restart Labels.pdf".
// Counts and packet of origin come from "01 - Readme.pdf" (packet contents) and "02 - Label Division Example.png".
// Anything the supplied files do not state is the literal string 'unspecified', never a guess.
import type { ScarId, UpgradeId, MutationId, CodaId, RelationshipKind, EventId, EquipmentId } from './ids.ts';
import {
  MUTATION_IDS, CODA_IDS, SCAR_IDS, UPGRADE_IDS, RELATIONSHIP_KINDS, EVENT_IDS, EQUIPMENT_IDS,
} from './ids.ts';
import type { StickerStock } from './types.ts';

export const UNSPECIFIED = 'unspecified' as const;
export type Unspecified = typeof UNSPECIFIED;

export const PACKET_IDS = ['zero', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'] as const;
export type PacketId = (typeof PACKET_IDS)[number];

/** `count` of one sticker or sleeve that ships in `packet`. */
export interface Source {
  readonly packet: PacketId;
  readonly count: number;
}

export interface StickerDef<I extends string> {
  readonly id: I;
  /** exact kit text, without the list numbering of the mutation block */
  readonly text: string;
  readonly sources: readonly Source[];
}

const one = (packet: PacketId, count = 1): readonly Source[] => [{ packet, count }];
const def = <I extends string>(id: I, text: string, packet: PacketId, count = 1): StickerDef<I> => ({ id, text, sources: one(packet, count) });

// ---------- mutations (Packet Zero sheet, rows 1 to 4; "Supressed" is the kit's own spelling) ----------
export const MUTATIONS: Readonly<Record<MutationId, StickerDef<MutationId>>> = {
  commonStructure: def('commonStructure', 'Common Structure - Discover Cure anywhere', 'zero', 3),
  efficientSequencing: def('efficientSequencing', 'Efficient Sequencing - No action needed to Discover Cure', 'zero', 3),
  easierAgents: def('easierAgents', 'Easier Agents - One fewer card needed to Discover Cure', 'zero', 2),
  suppressed: def('suppressed', 'Supressed - Treat Disease action removes all cubes', 'zero', 1),
};

// ---------- scars ----------
export const SCARS: Readonly<Record<ScarId, StickerDef<ScarId>>> = {
  ptsd: def('ptsd', 'PTSD: Lose an action if your turn starts in the region you gained this scar', 'zero', 2),
  insomniac: def('insomniac', 'Insomniac: Reduce hand size by 1', 'zero', 2),
  overcautious: def('overcautious', 'Overcautious: One extra card needed to Discover Cure', 'zero', 2),
  fearOfSmallPlanes: def('fearOfSmallPlanes', 'Fear of Small Planes: Discard a card to use Shuttle Flight', 'zero'),
  obsessed: def('obsessed', 'Obsessed: If you end turn with an even # of cards, discard one', 'zero'),
  intimidated: def('intimidated', 'Intimidated: Additional action required to Treat Disease in Rioting/Collapsing/Fallen cities', 'zero'),
  demoralized: def('demoralized', 'Demoralized: Discard a card when an Epidemic card is revealed', 'zero'),
  germaphobic: def('germaphobic', 'Germaphobic: Discard a card (if you have one) to enter a city with a Research Station', 'zero'),
  regretful: def('regretful', 'Regretful: Discard a card if you leave a city with 3 same colored cubes', 'zero'),
  exhausted: def('exhausted', 'Exhausted: You may Drive/Ferry no more than 2 times on your turn', 'III'),
  panicky: def('panicky', 'Panicky: You may never enter a fallen or collapsing city', 'III'),
  hobbled: def('hobbled', 'Hobbled: You may never enter a fallen city.', 'III'),
  terrified: def('terrified', 'Terrified: It takes one more action to Drive/Ferry to a city containing Faded figures', 'V'),
  feeble: def('feeble', 'Feeble: It takes one more action for you to quarantine', 'V'),
  paranoid: def('paranoid', 'Paranoid: You cannot Share Knowledge except with someone you have a relationship with', 'V'),
  monophobic: def('monophobic', 'Monophobic: You may not do the search action unless someone else is in the same city', 'XV'),
  indecisive: def('indecisive', 'Indecisive: You may not do the Build Roadblock Action', 'XV'),
  weakened: def('weakened', 'Weakened: If you ever have more than 2 equipment cards in your hand, discard the excess', 'XV'),
  fearOfNeedles: def('fearOfNeedles', 'Fear of Needles: You cannot do the Vaccinate action', 'XV'),
  hopeless: def('hopeless', 'Hopeless: You cannot build vaccine factories or enter a city with one', 'XV'),
  pyrophobic: def('pyrophobic', 'Pyrophobic: You may not take the Sabotage action', 'XV'),
};

// ---------- upgrades (one of each on the sheet) ----------
export const UPGRADES: Readonly<Record<UpgradeId, StickerDef<UpgradeId>>> = {
  grizzled: def('grizzled', 'Grizzled - Do not gain a scar when in a city that outbreaks', 'zero'),
  flexible: def('flexible', 'Flexible - Action: discard a card to draw card of same color from discard', 'zero'),
  forecaster: def('forecaster', 'Forecaster - Start of turn: Look at the top 2 infection cards', 'zero'),
  archiveAccess: def('archiveAccess', 'Archive Access - Increase your hand size by 1', 'zero'),
  pilot: def('pilot', 'Pilot - Do not discard a card when taking a direct flight, just show you have it', 'zero'),
  localConnections: def('localConnections', 'Local Connections - Once per turn, you may Treat Disease in an adjacent city', 'zero'),
  localPressure: def('localPressure', 'Local Pressure: If you are in a military base, you may use Quarantine on an adjacent city', 'IV'),
  formidable: def('formidable', 'Formidable: You may use a City card from an adjacent city when building any structure', 'IV'),
  veteran: def('veteran', 'Veteran: You may now take the Military Shuttle Flight action', 'IV'),
  chopperPilot: def('chopperPilot', 'Chopper Pilot: Cross any Roadblock without discarding a card when doing Drive/Ferry', 'XII'),
  determined: def('determined', 'Determined: You may put a scar on top of this upgrade', 'XII'),
  hacker: def('hacker', 'Hacker: Increase your hand size by 1', 'XII'),
  shadyBackground: def('shadyBackground', 'Shady Background: Play any card matching the color of the city you are in to Sabotage.', 'XIV'),
  hero: def('hero', 'Hero: You may do Self Sacrifice at any time (It no longer requires an action)', 'XIV'),
  multipleIdentities: def('multipleIdentities', 'Multiple Identities: You may take the Shuttle Flight action to travel between any structures.', 'XIV'),
  paramilitaryEscort: def('paramilitaryEscort', 'Paramilitary Escort: Whenever you leave a city with a Faded figure, remove 1 from that city.', 'X'),
};

// ---------- COdA-403 chain (one sticker each; no StickerStock field, availability is by packet) ----------
export const CODA: Readonly<Record<CodaId, StickerDef<CodaId>>> = {
  coda403a: def('coda403a', 'COdA-403a: Treat Disease requires 2 actions. Cannot be cured', 'I'),
  coda403b: def('coda403b', 'COdA-403b: Cannot be Treated. Cannot be Cured.', 'II'),
  coda403c: def('coda403c', 'COdA-403c: Cannot be Treated or Cured. Place Faded Figures instead of cubes. Convert infected cities to Faded cities', 'V'),
  coda403d: def(
    'coda403d',
    'COdA-403d: Cannot be Treated or Cured. Place Faded Figures instead of cubes. Convert infected cities to Faded cities. Add a Faded figure when drawing a Player Card matching the COdA color if there are less than 3 figures already there (otherwise, ignore)',
    'VI',
  ),
};

/** Next sticker in the chain. 403d is the last. */
export const CODA_NEXT: Readonly<Record<CodaId, CodaId | null>> = { coda403a: 'coda403b', coda403b: 'coda403c', coda403c: 'coda403d', coda403d: null };

// ---------- relationships ----------
// The sheet prints each kind as pairs of identical stickers (one for each dossier). 4 stickers per kind, 2 in Packet II and 2 in Packet VI.
export interface RelationshipDef {
  readonly kind: RelationshipKind;
  readonly text: string;
  readonly sources: readonly Source[];
  /** stickers per relationship (one on each of the two dossiers) */
  readonly stickersPerRelationship: 2;
}

const rel = (kind: RelationshipKind, text: string): RelationshipDef => ({
  kind,
  text,
  sources: [{ packet: 'II', count: 2 }, { packet: 'VI', count: 2 }],
  stickersPerRelationship: 2,
});

export const RELATIONSHIPS: Readonly<Record<RelationshipKind, RelationshipDef>> = {
  friends: rel('friends', 'Friends With: If you start your turn in the same city as a friend, you may look at the top two cards of the Player Deck'),
  rivals: rel('rivals', 'Rivals With: When a rival plays or discards a card, you may immediately discard any two cards to pick it up'),
  coworkers: rel('coworkers', 'Co-workers With: You may Share Knowledge with a co-worker as long as one of you is in the city of the card being passed.'),
  family: rel('family', 'Family Members With: If you start your turn in the same city as a family member, gain one action.'),
};

// ---------- events and equipment: the kit names them, never describes them ----------
export type EventKind = 'base' | 'funded' | 'unfunded';

export interface EventDef {
  readonly id: EventId;
  readonly name: string;
  readonly kind: EventKind;
  /** where the sleeve ships; null for cards that are not in a packet */
  readonly sources: readonly Source[];
  /** the supplied files give no effect text for any event */
  readonly text: Unspecified;
}

const ev = (id: EventId, name: string, kind: EventKind, packet?: PacketId): EventDef => ({ id, name, kind, sources: packet ? one(packet) : [], text: UNSPECIFIED });

export const EVENTS: Readonly<Record<EventId, EventDef>> = {
  airlift: ev('airlift', 'Airlift', 'base'),
  forecast: ev('forecast', 'Forecast', 'base'),
  governmentGrant: ev('governmentGrant', 'Government Grant', 'base'),
  oneQuietNight: ev('oneQuietNight', 'One Quiet Night', 'base'),
  resilientPopulation: ev('resilientPopulation', 'Resilient Population', 'base'),
  remoteTreatment: ev('remoteTreatment', 'Remote Treatment', 'funded'),
  grassrootsProgram: ev('grassrootsProgram', 'Grassroots Program', 'unfunded', 'zero'),
  trendingDataExperimentalProgram: ev('trendingDataExperimentalProgram', 'Trending Data Experimental Program', 'unfunded', 'zero'),
  airStrike: ev('airStrike', 'Air Strike', 'unfunded', 'V'),
  tacticalCentersNowOnline: ev('tacticalCentersNowOnline', 'Tactical Centers Now Online', 'unfunded', 'XII'),
  nuclearOption: ev('nuclearOption', 'Nuclear Option', 'unfunded', 'XII'),
};

export const UNFUNDED_EVENT_IDS: readonly EventId[] = EVENT_IDS.filter((e) => EVENTS[e].kind === 'unfunded');

/**
 * Funded event cards a group may choose from. The kit does not list them. Assumption: every EVENT_IDS entry that is not
 * an unfunded sleeve (docs/rules-decisions-legacy.md).
 */
export const FUNDED_EVENT_IDS: readonly EventId[] = EVENT_IDS.filter((e) => EVENTS[e].kind !== 'unfunded');

export interface EquipmentDef {
  readonly id: EquipmentId;
  readonly name: string;
  readonly sources: readonly Source[];
  readonly text: Unspecified;
}

const eq = (id: EquipmentId, name: string, ...sources: Source[]): EquipmentDef => ({ id, name, sources, text: UNSPECIFIED });

export const EQUIPMENT: Readonly<Record<EquipmentId, EquipmentDef>> = {
  hazmatSuit: eq('hazmatSuit', 'Hazmat Suit', { packet: 'VIII', count: 3 }),
  grenadeBelt: eq('grenadeBelt', 'Grenade Belt', { packet: 'VIII', count: 2 }, { packet: 'XII', count: 1 }, { packet: 'XIII', count: 1 }),
  droneEscort: eq('droneEscort', 'Drone Escort', { packet: 'VIII', count: 2 }),
  fieldHospital: eq('fieldHospital', 'Field Hospital', { packet: 'VIII', count: 1 }, { packet: 'X', count: 1 }),
  inducedPluripotentStemCells: eq('inducedPluripotentStemCells', 'Induced Pluripotent Stem Cells', { packet: 'VIII', count: 1 }),
  binoculars: eq('binoculars', 'Binoculars', { packet: 'X', count: 2 }),
  medKit: eq('medKit', 'Med Kit', { packet: 'XII', count: 1 }),
  riotGear: eq('riotGear', 'Riot Gear', { packet: 'XIII', count: 3 }),
  parachute: eq('parachute', 'Parachute', { packet: 'XIII', count: 2 }),
  c4: eq('c4', 'C4', { packet: 'XIV', count: 2 }),
  aerosolUnit: eq('aerosolUnit', 'Aerosol Unit', { packet: 'XV', count: 3 }),
  bioReactor: eq('bioReactor', 'BioReactor', { packet: 'XV', count: 3 }),
};

// ---------- panic stickers, structures, roadblock strips ----------
export const PANIC_STICKERS: Readonly<Record<1 | 2 | 3 | 4 | 5, { readonly count: number; readonly colour: string; readonly text: string }>> = {
  1: { count: 42, colour: 'white', text: '1' },
  2: { count: 34, colour: 'yellow', text: '2' },
  3: { count: 34, colour: 'yellow', text: '3' },
  4: { count: 27, colour: 'orange', text: '4' },
  5: { count: 20, colour: 'red', text: '5 or X' },
};

export type CountedItem =
  | 'startingResearchStation' | 'destroyedResearchStation'
  | 'startingMilitaryBase' | 'destroyedMilitaryBase'
  | 'startingVaccineFactory' | 'destroyedVaccineFactory'
  | 'roadblockStrip' | 'quarantinedCity' | 'fadedCity' | 'cityZero' | 'vaccinatedCity';

export interface CountedItemDef {
  readonly id: CountedItem;
  readonly text: string;
  readonly sources: ReadonlyArray<{ readonly packet: PacketId; readonly count: number | Unspecified }>;
}

export const COUNTED_ITEMS: Readonly<Record<CountedItem, CountedItemDef>> = {
  startingResearchStation: { id: 'startingResearchStation', text: 'white circle sticker with a house drawn on it', sources: [{ packet: 'zero', count: 8 }] },
  destroyedResearchStation: { id: 'destroyedResearchStation', text: 'white circle sticker with a house drawn on it and X\'ed out', sources: [{ packet: 'zero', count: 6 }] },
  startingMilitaryBase: { id: 'startingMilitaryBase', text: 'green circle sticker with a house drawn on it', sources: [{ packet: 'IV', count: 8 }] },
  destroyedMilitaryBase: { id: 'destroyedMilitaryBase', text: 'green circle sticker with a house drawn on it and then X\'ed out', sources: [{ packet: 'XIV', count: 8 }] },
  startingVaccineFactory: { id: 'startingVaccineFactory', text: 'orange circle sticker with a house drawn on it', sources: [{ packet: 'XV', count: 4 }] },
  destroyedVaccineFactory: { id: 'destroyedVaccineFactory', text: 'orange circle sticker with an X\'ed out house', sources: [{ packet: 'XV', count: 4 }] },
  roadblockStrip: { id: 'roadblockStrip', text: 'numbered strip of Sticker Sheet VII, each strip is 1 permanent roadblock', sources: [{ packet: 'VII', count: 15 }] },
  quarantinedCity: { id: 'quarantinedCity', text: 'small orange circle sticker', sources: [{ packet: 'XV', count: 42 }] },
  // Readme packet V says 44 plus 1 star sticker, the Readme materials list says 42 faded cities. Both printed, we use the packet list.
  fadedCity: { id: 'fadedCity', text: 'green circle sticker to represent a faded city', sources: [{ packet: 'V', count: 44 }] },
  cityZero: { id: 'cityZero', text: 'green circle sticker with a star to denote City Zero', sources: [{ packet: 'V', count: 1 }] },
  vaccinatedCity: { id: 'vaccinatedCity', text: 'orange circle sticker (Avery 5062 "Vaccinated cities")', sources: [{ packet: 'XV', count: UNSPECIFIED }] },
};

// ---------- aggregate helpers ----------
export const totalOf = (sources: readonly Source[]): number => sources.reduce((n, s) => n + s.count, 0);

/** Count of this item that ships in packets present in `opened` (packet zero is always present). */
export const openedCountOf = (sources: readonly Source[], opened: ReadonlySet<PacketId>): number =>
  sources.reduce((n, s) => (s.packet === 'zero' || opened.has(s.packet) ? n + s.count : n), 0);

/** The StickerStock of a brand new kit. */
export function initialStock(): StickerStock {
  const scars: StickerStock['scars'] = {};
  for (const id of SCAR_IDS) scars[id] = totalOf(SCARS[id].sources);
  const upgrades: StickerStock['upgrades'] = {};
  for (const id of UPGRADE_IDS) upgrades[id] = totalOf(UPGRADES[id].sources);
  const mutations: StickerStock['mutations'] = {};
  for (const id of MUTATION_IDS) mutations[id] = totalOf(MUTATIONS[id].sources);
  const equipment: StickerStock['equipment'] = {};
  for (const id of EQUIPMENT_IDS) equipment[id] = totalOf(EQUIPMENT[id].sources);
  const n = (item: CountedItem): number => COUNTED_ITEMS[item].sources.reduce((t, s) => t + (typeof s.count === 'number' ? s.count : 0), 0);
  return {
    scars,
    upgrades,
    mutations,
    startingResearchStations: n('startingResearchStation'),
    startingMilitaryBases: n('startingMilitaryBase'),
    startingVaccineFactories: n('startingVaccineFactory'),
    permanentRoadblocks: n('roadblockStrip'),
    unfundedEvents: UNFUNDED_EVENT_IDS.flatMap((e) => Array.from({ length: totalOf(EVENTS[e].sources) }, () => e)),
    equipment,
    panic: { 1: PANIC_STICKERS[1].count, 2: PANIC_STICKERS[2].count, 3: PANIC_STICKERS[3].count, 4: PANIC_STICKERS[4].count, 5: PANIC_STICKERS[5].count },
  };
}

export { MUTATION_IDS, CODA_IDS, SCAR_IDS, UPGRADE_IDS, RELATIONSHIP_KINDS, EVENT_IDS, EQUIPMENT_IDS };
