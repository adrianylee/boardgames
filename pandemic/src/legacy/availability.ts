// What the group may actually stick right now: kit stock, limited to the packets that were opened.
// `Campaign.stock` is the remaining kit total. Packet gating is derived: an item that ships in an unopened packet is not in hand yet.
import type { Campaign } from './types.ts';
import type { ScarId, UpgradeId, MutationId, EventId, EquipmentId, RelationshipKind } from './ids.ts';
import { MUTATION_IDS, SCAR_IDS, UPGRADE_IDS, EQUIPMENT_IDS, RELATIONSHIP_KINDS } from './ids.ts';
import type { PacketId, Source } from './catalog.ts';
import { SCARS, UPGRADES, MUTATIONS, EQUIPMENT, EVENTS, COUNTED_ITEMS, RELATIONSHIPS, totalOf, openedCountOf, UNFUNDED_EVENT_IDS } from './catalog.ts';
import { openedPackets } from './packets.ts';

/** In hand = opened-packet total minus what was already used (total minus stock), never above stock. */
const inHand = (sources: readonly Source[], stock: number, opened: ReadonlySet<PacketId>): number => {
  const used = totalOf(sources) - stock;
  return Math.max(0, Math.min(stock, openedCountOf(sources, opened) - used));
};

const numericSources = (item: keyof typeof COUNTED_ITEMS): Source[] =>
  COUNTED_ITEMS[item].sources.flatMap((s) => (typeof s.count === 'number' ? [{ packet: s.packet, count: s.count }] : []));

export interface Availability {
  scars: Partial<Record<ScarId, number>>;
  upgrades: Partial<Record<UpgradeId, number>>;
  mutations: Partial<Record<MutationId, number>>;
  equipment: Partial<Record<EquipmentId, number>>;
  unfundedEvents: Partial<Record<EventId, number>>;
  startingResearchStations: number;
  startingMilitaryBases: number;
  startingVaccineFactories: number;
  permanentRoadblocks: number;
  /** full relationships (a pair of stickers) still placeable, by kind */
  relationships: Record<RelationshipKind, number>;
}

export function availability(c: Campaign): Availability {
  const opened = openedPackets(c.openedDoors);
  const s = c.stock;
  const out: Availability = {
    scars: {}, upgrades: {}, mutations: {}, equipment: {}, unfundedEvents: {},
    startingResearchStations: inHand(numericSources('startingResearchStation'), s.startingResearchStations, opened),
    startingMilitaryBases: inHand(numericSources('startingMilitaryBase'), s.startingMilitaryBases, opened),
    startingVaccineFactories: inHand(numericSources('startingVaccineFactory'), s.startingVaccineFactories, opened),
    permanentRoadblocks: inHand(numericSources('roadblockStrip'), s.permanentRoadblocks, opened),
    relationships: { friends: 0, rivals: 0, coworkers: 0, family: 0 },
  };
  for (const id of SCAR_IDS) out.scars[id] = inHand(SCARS[id].sources, s.scars[id] ?? 0, opened);
  for (const id of UPGRADE_IDS) out.upgrades[id] = inHand(UPGRADES[id].sources, s.upgrades[id] ?? 0, opened);
  for (const id of MUTATION_IDS) out.mutations[id] = inHand(MUTATIONS[id].sources, s.mutations[id] ?? 0, opened);
  for (const id of EQUIPMENT_IDS) out.equipment[id] = inHand(EQUIPMENT[id].sources, s.equipment[id] ?? 0, opened);
  for (const id of UNFUNDED_EVENT_IDS) {
    out.unfundedEvents[id] = inHand(EVENTS[id].sources, s.unfundedEvents.filter((e) => e === id).length, opened);
  }
  for (const kind of RELATIONSHIP_KINDS) {
    const capacityStickers = openedCountOf(RELATIONSHIPS[kind].sources, opened);
    const placed = c.characters.reduce((n, ch) => n + ch.relationships.filter((r) => r.kind === kind).length, 0);
    out.relationships[kind] = Math.max(0, Math.floor((capacityStickers - placed) / RELATIONSHIPS[kind].stickersPerRelationship));
  }
  return out;
}
