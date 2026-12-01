// Packets zero to XV, the door to packet map and the eight package boxes, from "01 - Readme.pdf" and "Packet Inserts.pdf".
import type { CodaId, RuleId } from './ids.ts';
import type { PacketId } from './catalog.ts';
import { PACKET_IDS } from './catalog.ts';

export type { PacketId };

export interface PacketEffects {
  /** Package boxes the insert tells you to open */
  readonly opensPackages: readonly number[];
  /** packet I: the sticker goes on the disease with the most cubes on the board. The caller names the disease. */
  readonly placesCoda?: CodaId;
  /** the insert says "Replace COdA-403x with this sticker" */
  readonly replacesCoda?: { readonly from: CodaId; readonly to: CodaId };
  /** packet IX: number of Time Ticks On sleeves to put on the Epidemic cards */
  readonly timeTicksOnSleeves?: number;
  /** insert says "Open Package 7 ONLY when you have everything the Immunologist needs": never automatic */
  readonly packageOpensOnlyByHand?: number;
}

export interface PacketDef {
  readonly id: PacketId;
  /** dossier doors this packet stands in for, in the printed order. Packet zero has none. */
  readonly doors: readonly number[];
  /** the insert text exactly as printed */
  readonly instruction: string;
  /** contents as listed in the Readme */
  readonly contents: readonly string[];
  readonly effects: PacketEffects;
}

const none: PacketEffects = { opensPackages: [] };

const p = (id: PacketId, doors: number[], instruction: string, contents: string[], effects: PacketEffects = none): PacketDef => ({ id, doors, instruction, contents, effects });

export const PACKETS: Readonly<Record<PacketId, PacketDef>> = {
  zero: p('zero', [], 'Starting Items.', [
    'Sticker Sheet "Zero" items (Disease mutations, Scars, Upgrades)',
    '3 Unfunded event sleeves: Grassroots Program, Trending Data Experimental Program.',
    '8 white circle stickers with houses drawn on them',
    '6 white circle stickers with houses drawn on them and then X\'ed out.',
    'City Panic stickers: 42 white "1", 34 yellow "2", 34 yellow "3", 27 orange "4", 20 red "5" or "X"',
  ]),
  I: p('I', [19], 'Place this sticker in the tracking area of the disease with the most cubes on the board.', ['Sticker Sheet I items (COdA-403a sticker)'], {
    opensPackages: [], placesCoda: 'coda403a',
  }),
  II: p('II', [9, 1, 6], 'Open Package 1. Replace COdA-403a with this sticker.', ['Sticker Sheet II items (COdA-403b sticker, Relationships)'], {
    opensPackages: [1], replacesCoda: { from: 'coda403a', to: 'coda403b' },
  }),
  III: p('III', [43, 5], 'Open Package 2.', ['Sticker Sheet III items (Scars)'], { opensPackages: [2] }),
  IV: p('IV', [21, 22], 'Use these stickers to mark starting military bases. Purchase these as game end upgrades.', [
    'Sticker Sheet IV items (Upgrades)',
    '8 Starting Military Base stickers (green circle stickers with houses drawn on them)',
  ]),
  V: p(
    'V', [29, 36, 33, 31, 16],
    'Open Package 3. Replace COdA-403b with this sticker. The first city to gain a Faded figure is City Zero, mark it with this sticker. Use these stickers to mark Faded cities.',
    [
      'Sticker Sheet V items (COdA-403c stickers, Scars)',
      'Faded city stickers (1 green circle sticker with a star to denote City Zero, 44 green circle stickers to represent faded cities)',
      '1 Unfunded event sleeve: Air Strike',
    ],
    { opensPackages: [3], replacesCoda: { from: 'coda403b', to: 'coda403c' } },
  ),
  VI: p('VI', [20, 42, 25, 26], 'Open Package 4. Replace COdA-403c with this sticker.', ['Sticker Sheet VI items (COdA-403d stickers, Relationships)'], {
    opensPackages: [4], replacesCoda: { from: 'coda403c', to: 'coda403d' },
  }),
  VII: p('VII', [8], 'Use these stickers to mark permanent roadblocks. Purchase 3 of them for 1 game end upgrade. You do not need to put roadblock tokens on top of permanent roadblocks at the start of the game.', [
    'Sticker Sheet VII items. These are numbered to make it easier to cut them into 15 different strips, each representing 1 permanent roadblock.',
  ]),
  VIII: p('VIII', [46, 17, 3, 2], 'No special instructions.', ['9 Equipment Sleeves (3 x Hazmat Suit, 2 x Grenade Belt, 2 x Drone Escort, 1 x Field Hospital, 1 x Induced Pluripotent Stem Cells)']),
  IX: p('IX', [44, 47], 'Open Package 5. Apply these sleeves to the Epidemic Cards.', ['5 x Time Ticks On sleeves'], { opensPackages: [5], timeTicksOnSleeves: 5 }),
  X: p('X', [37, 35, 18], 'No special instructions.', ['Sticker Sheet X items (Upgrade)', '3 Equipment sleeves. (2 x Binoculars, 1 x Field Hospital)']),
  XI: p('XI', [30], 'Open Package 7 ONLY when you have everything the Immunologist needs.', ['Nothing but the packet insert'], { opensPackages: [], packageOpensOnlyByHand: 7 }),
  XII: p('XII', [24, 28, 23, 27], 'No special instructions.', [
    'Sticker Sheet XII items (Upgrades)',
    'Unfunded Event Upgrades (Tactical Centers Now Online, Nuclear Option)',
    '2 Equipment Sleeves (Med Kit, Grenade Belt)',
  ]),
  XIII: p('XIII', [15, 7], 'No special instructions.', ['6 Equipment Sleeves (3 x Riot Gear, 2 x Parachute, 1 x Grenade Belt)']),
  XIV: p('XIV', [38, 13, 14], 'Use these stickers to mark when a starting military base is destroyed due to Sabotage.', [
    'Sticker Sheet XIV items (Upgrades)',
    '8 Destroyed Military Base stickers (green circle stickers with houses drawn on them and then X\'ed out)',
    '2 Equipment Sleeves (2 x C4)',
  ]),
  XV: p(
    'XV', [4, 34, 12, 32],
    'Use these stickers to mark vaccinated cities. Use these stickers to mark starting vaccine factories. Purchase these as game end upgrades. Use these stickers to mark when a starting vaccine factory is destroyed due to rioting.',
    [
      'Sticker Sheet XV items (Scars)',
      '42 Quarantined City stickers (small orange circle stickers)',
      '4 Starting Vaccine Factory stickers (orange circle stickers with houses drawn on them)',
      '4 Destroyed Vaccine Factory stickers (orange circle stickers with X\'ed out houses)',
      '6 Equipment Sleeves (3 x Aerosol Unit, 3 x BioReactor)',
    ],
  ),
};

/** Door number to the packet whose cover lists it. */
export const DOOR_TO_PACKET: Readonly<Record<number, PacketId>> = Object.fromEntries(
  PACKET_IDS.flatMap((id) => PACKETS[id].doors.map((d) => [d, id] as const)),
);

/** Highest door number printed on any packet cover. Numbers between 1 and this that no packet lists are dossier doors the kit has no packet for. */
export const MAX_MAPPED_DOOR = Math.max(...Object.keys(DOOR_TO_PACKET).map(Number));

export const unmappedDoors = (): number[] => Array.from({ length: MAX_MAPPED_DOOR }, (_, i) => i + 1).filter((d) => !(d in DOOR_TO_PACKET));

// ---------- package boxes ----------
export const PACKAGE_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export interface PackageDef {
  readonly n: number;
  /** Readme "Package Boxes" line */
  readonly contents: string;
  /** which cards are inside, when the Readme names them */
  readonly cards: readonly string[];
  /** rules that become available when the box is opened. See docs/rules-decisions-legacy.md for why each is chosen. */
  readonly unlocksRules: readonly RuleId[];
}

export const PACKAGES: Readonly<Record<number, PackageDef>> = {
  1: { n: 1, contents: 'Quarantine Tokens', cards: [], unlocksRules: [] },
  2: { n: 2, contents: 'Military Bases', cards: [], unlocksRules: [] },
  3: { n: 3, contents: 'Faded Figures', cards: [], unlocksRules: ['fadedFigures'] },
  4: { n: 4, contents: 'Roadblock Tokens', cards: [], unlocksRules: [] },
  5: { n: 5, contents: 'Search and Target Tokens', cards: [], unlocksRules: [] },
  // P6-5 is the sabotage rule card (Rules Cards.pdf). Opening Package 6 is its unlock trigger.
  6: { n: 6, contents: 'Cards marked P6-1 through P6-5', cards: ['P6-1', 'P6-2', 'P6-3', 'P6-4', 'P6-5'], unlocksRules: ['sabotage', 'theirNetworkIsExpanding'] },
  7: { n: 7, contents: 'Cards marked P7-1 through P7-8, Vaccine factories, Vaccine doses.', cards: ['P7-1', 'P7-2', 'P7-3', 'P7-4', 'P7-5', 'P7-6', 'P7-7', 'P7-8'], unlocksRules: ['vaccinate'] },
  8: { n: 8, contents: 'Cards marked P8-1 through P8-4', cards: ['P8-1', 'P8-2', 'P8-3', 'P8-4'], unlocksRules: [] },
};

/** Packets that are physically in the player's hands: zero always, any other once one of its doors was opened. */
export function openedPackets(openedDoors: readonly number[]): Set<PacketId> {
  const set = new Set<PacketId>(['zero']);
  for (const d of openedDoors) {
    const id = DOOR_TO_PACKET[d];
    if (id) set.add(id);
  }
  return set;
}
