// Between-game commands. Every command clones the campaign, validates, mutates the clone, and returns it. Failures are values.
import type { Campaign, LegacyCommand, LegacyResult, UpgradeChoice } from './types.ts';
import type { CityId } from '../data/map.ts';
import { isAdjacent, edgeKey } from '../data/map.ts';
import { LEGACY_ROLES } from '../engine/types.ts';
import { RELATIONSHIP_KINDS, SCAR_IDS, UPGRADE_IDS, MUTATION_IDS, EQUIPMENT_IDS } from './ids.ts';
import { UNFUNDED_EVENT_IDS } from './catalog.ts';
import { PACKETS, PACKAGES, PACKAGE_NUMBERS, DOOR_TO_PACKET, MAX_MAPPED_DOOR, openedPackets } from './packets.ts';
import { advanceLegacyDeck } from './legacyDeck.ts';
import { availability } from './availability.ts';
import {
  ok, fail, isCity, isDisease, findCharacter, structuresOf, unlock, openPackageInto, placeScar, charactersInLastGame, upgradeSlots,
} from './campaign.ts';

const ROLES: readonly string[] = LEGACY_ROLES;
const PERMANENT_ROADBLOCKS_PER_UPGRADE = 3;
const asString = (v: unknown): v is string => typeof v === 'string';

export function applyCommand(input: Campaign, cmd: LegacyCommand): LegacyResult<Campaign> {
  if (typeof cmd !== 'object' || cmd === null) return fail('Command must be an object');
  const c = structuredClone(input);
  const r = run(c, cmd);
  return r.ok ? ok(c) : r;
}

function run(c: Campaign, cmd: LegacyCommand): LegacyResult<null> {
  switch (cmd.t) {
    case 'createCharacter': return createCharacter(c, cmd);
    case 'revealLegacyCard': return revealCard(c, cmd.n);
    case 'openDoor': return openDoor(c, cmd.door, cmd.disease);
    case 'openPackage': return openPackage(c, cmd.pkg);
    case 'applyScar': return applyScar(c, cmd.character, cmd.scar);
    case 'addRelationship': return addRelationship(c, cmd);
    case 'nameDisease': return nameDisease(c, cmd.disease, cmd.name);
    case 'chooseUpgrade': return chooseUpgrade(c, cmd.choice);
    case 'setObjectives': return setObjectives(c, cmd.objectives);
    case 'setNotes':
      if (!asString(cmd.notes)) return fail('Notes must be text');
      c.notes = cmd.notes;
      return ok(null);
    default: return fail(`Unknown command ${String((cmd as { t?: unknown }).t)}`);
  }
}

const done = ok(null);

function createCharacter(c: Campaign, cmd: Extract<LegacyCommand, { t: 'createCharacter' }>): LegacyResult<null> {
  if (!asString(cmd.owner) || cmd.owner === '') return fail('A character needs an owner');
  if (!asString(cmd.name) || cmd.name.trim() === '') return fail('A character needs a name');
  if (!ROLES.includes(cmd.role)) return fail(`Role ${String(cmd.role)} is not one of the five character cards (${ROLES.join(', ')})`);
  if (c.characters.some((ch) => ch.role === cmd.role)) return fail(`The ${cmd.role} character card is already taken (a lost character's card is torn up and cannot return)`);
  c.characters.push({
    id: `c${c.characters.length + 1}`,
    owner: cmd.owner,
    name: cmd.name.trim(),
    role: cmd.role,
    upgrades: [],
    scars: [],
    relationships: [],
    lost: false,
  });
  return done;
}

function revealCard(c: Campaign, n: number): LegacyResult<null> {
  const r = advanceLegacyDeck(c.legacyDeckPos, n);
  if (!r.ok) return r;
  c.legacyDeckPos = r.value.pos;
  unlock(c, r.value.unlocked);
  return done;
}

function openDoor(c: Campaign, door: number, disease: unknown): LegacyResult<null> {
  if (!Number.isInteger(door) || door < 1 || door > MAX_MAPPED_DOOR) return fail(`Door ${String(door)} is not a dossier door (1 to ${MAX_MAPPED_DOOR})`);
  if (c.openedDoors.includes(door)) return fail(`Door ${door} is already open`);
  const packet = DOOR_TO_PACKET[door];
  const packetWasOpen = packet !== undefined && openedPackets(c.openedDoors).has(packet);
  if (packet !== undefined && !packetWasOpen) {
    const fx = PACKETS[packet].effects;
    if (fx.placesCoda) {
      if (!isDisease(disease)) return fail(`Door ${door} (packet ${packet}) needs the disease with the most cubes on the board`);
      c.diseases[disease].coda = fx.placesCoda;
      c.coda = fx.placesCoda;
    }
    if (fx.replacesCoda) {
      const holder = (Object.keys(c.diseases) as Array<keyof typeof c.diseases>).find((d) => c.diseases[d].coda === fx.replacesCoda?.from);
      if (!holder) return fail(`Packet ${packet} replaces ${fx.replacesCoda.from}, which is not on any disease yet`);
      c.diseases[holder].coda = fx.replacesCoda.to;
      c.coda = fx.replacesCoda.to;
    }
    for (const n of fx.opensPackages) openPackageInto(c, n, PACKAGES[n]?.unlocksRules ?? []);
    if (fx.timeTicksOnSleeves) {
      c.timeTicksOn += fx.timeTicksOnSleeves;
      unlock(c, ['timeTicksOn']);
    }
  }
  c.openedDoors.push(door);
  return done;
}

function openPackage(c: Campaign, pkg: number): LegacyResult<null> {
  if (!(PACKAGE_NUMBERS as readonly number[]).includes(pkg)) return fail(`Package ${String(pkg)} does not exist (1 to 8)`);
  if (c.openedPackages.includes(pkg)) return fail(`Package ${pkg} is already open`);
  openPackageInto(c, pkg, PACKAGES[pkg]?.unlocksRules ?? []);
  return done;
}

function applyScar(c: Campaign, characterId: string, scar: string): LegacyResult<null> {
  const ch = findCharacter(c, characterId);
  if (!ch) return fail(`Unknown character ${String(characterId)}`);
  if (ch.lost) return fail(`${ch.name} is already lost`);
  if (!(SCAR_IDS as readonly string[]).includes(scar)) return fail(`Unknown scar ${String(scar)}`);
  const id = scar as (typeof SCAR_IDS)[number];
  if ((availability(c).scars[id] ?? 0) < 1) return fail(`No ${id} scar sticker available`);
  placeScar(c, ch, id);
  return done;
}

function addRelationship(c: Campaign, cmd: Extract<LegacyCommand, { t: 'addRelationship' }>): LegacyResult<null> {
  if (!(RELATIONSHIP_KINDS as readonly string[]).includes(cmd.kind)) return fail(`Unknown relationship ${String(cmd.kind)}`);
  const a = findCharacter(c, cmd.a);
  const b = findCharacter(c, cmd.b);
  if (!a || !b) return fail('Both characters must exist');
  if (a.id === b.id) return fail('A character cannot have a relationship with themselves');
  if (a.lost || b.lost) return fail('A lost character cannot take a relationship');
  if (a.relationships.some((r) => r.with === b.id)) return fail(`${a.name} and ${b.name} already have a relationship`);
  if (availability(c).relationships[cmd.kind] < 1) return fail(`No ${cmd.kind} relationship stickers available (Packets II and VI hold 2 pairs of each)`);
  a.relationships.push({ kind: cmd.kind, with: b.id });
  b.relationships.push({ kind: cmd.kind, with: a.id });
  return done;
}

function nameDisease(c: Campaign, disease: unknown, name: unknown): LegacyResult<null> {
  if (!isDisease(disease)) return fail(`Unknown disease ${String(disease)}`);
  if (!asString(name) || name.trim() === '') return fail('A disease name cannot be empty');
  c.diseases[disease].name = name.trim();
  return done;
}

function setObjectives(c: Campaign, objectives: unknown): LegacyResult<null> {
  if (!Array.isArray(objectives) || !objectives.every(asString)) return fail('Objectives must be a list of text');
  c.objectives = [...objectives];
  return done;
}

// ---------- game end upgrades ----------
function describe(choice: UpgradeChoice): string {
  switch (choice.kind) {
    case 'unfundedEvent': return `unfunded event ${choice.event} on ${choice.city}`;
    case 'startingResearchStation': return `starting research station in ${choice.city}`;
    case 'characterUpgrade': return `upgrade ${choice.upgrade} for ${choice.character} (slot ${choice.slot})`;
    case 'positiveMutation': return `${choice.mutation} on ${choice.disease}`;
    case 'startingMilitaryBase': return `starting military base in ${choice.city}`;
    case 'startingVaccineFactory': return `starting vaccine factory in ${choice.city}`;
    case 'permanentRoadblocks': return `permanent roadblocks ${choice.edges.map(([x, y]) => `${x}-${y}`).join(', ')}`;
    case 'equipment': return `equipment ${choice.equipment} on ${choice.city}`;
  }
}

function chooseUpgrade(c: Campaign, choice: UpgradeChoice): LegacyResult<null> {
  if (typeof choice !== 'object' || choice === null) return fail('Upgrade choice must be an object');
  if (c.upgradesOwed < 1) return fail('No game end upgrades are owed');
  const avail = availability(c);
  const cityTaken = (city: CityId): string | null =>
    c.unfundedEvents[city] ? `${city} already carries an unfunded event` : c.equipment[city] ? `${city} already carries equipment` : null;
  const needCity = (city: unknown): LegacyResult<null> => (isCity(city) ? done : fail(`Unknown city ${String(city)}`));

  switch (choice.kind) {
    case 'unfundedEvent': {
      const bad = needCity(choice.city);
      if (!bad.ok) return bad;
      if (!UNFUNDED_EVENT_IDS.includes(choice.event)) return fail(`${String(choice.event)} is not an unfunded event`);
      if ((avail.unfundedEvents[choice.event] ?? 0) < 1) return fail(`No ${choice.event} sleeve available`);
      const taken = cityTaken(choice.city);
      if (taken) return fail(`${taken}: a City card takes one sticker`);
      c.unfundedEvents[choice.city] = choice.event;
      c.stock.unfundedEvents.splice(c.stock.unfundedEvents.indexOf(choice.event), 1);
      break;
    }
    case 'startingResearchStation': {
      const bad = needCity(choice.city);
      if (!bad.ok) return bad;
      const entry = c.cities[choice.city];
      const slot = entry?.structures?.researchStation;
      if (slot?.permanent) return fail(`${choice.city} already has a starting research station`);
      if ((entry?.panic ?? 0) >= 2) return fail(`${choice.city} is rioting or worse: research stations cannot be built there`);
      if (avail.startingResearchStations < 1) return fail('No starting research station stickers left');
      structuresOf(c, choice.city).researchStation = { present: true, permanent: true, destroyedSticker: false };
      c.stock.startingResearchStations -= 1;
      break;
    }
    case 'characterUpgrade': {
      const ch = findCharacter(c, choice.character);
      if (!ch) return fail(`Unknown character ${String(choice.character)}`);
      if (ch.lost) return fail(`${ch.name} is lost`);
      if (!charactersInLastGame(c).some((x) => x.id === ch.id)) return fail(`${ch.name} was not in the last game`);
      if (!(UPGRADE_IDS as readonly string[]).includes(choice.upgrade)) return fail(`Unknown upgrade ${String(choice.upgrade)}`);
      const cap = upgradeSlots(ch);
      if (!Number.isInteger(choice.slot) || choice.slot < 0 || choice.slot >= cap) return fail(`${ch.name} has upgrade slots 0 to ${cap - 1}`);
      if ((avail.upgrades[choice.upgrade] ?? 0) < 1) return fail(`No ${choice.upgrade} upgrade sticker available`);
      if (choice.slot < ch.upgrades.length) ch.upgrades[choice.slot] = choice.upgrade;
      else ch.upgrades.push(choice.upgrade);
      c.stock.upgrades[choice.upgrade] = (c.stock.upgrades[choice.upgrade] ?? 0) - 1;
      break;
    }
    case 'positiveMutation': {
      if (!isDisease(choice.disease)) return fail(`Unknown disease ${String(choice.disease)}`);
      if (!(MUTATION_IDS as readonly string[]).includes(choice.mutation)) return fail(`Unknown mutation ${String(choice.mutation)}`);
      const lastEradicated = (c as { lastEradicated?: string[] }).lastEradicated ?? [];
      if (!lastEradicated.includes(choice.disease)) return fail(`${choice.disease} was not eradicated in the last game`);
      if (c.diseases[choice.disease].mutations.includes(choice.mutation)) return fail(`${choice.disease} already has ${choice.mutation}`);
      if ((avail.mutations[choice.mutation] ?? 0) < 1) return fail(`No ${choice.mutation} sticker available`);
      c.diseases[choice.disease].mutations.push(choice.mutation);
      c.stock.mutations[choice.mutation] = (c.stock.mutations[choice.mutation] ?? 0) - 1;
      break;
    }
    case 'startingMilitaryBase': {
      const bad = needCity(choice.city);
      if (!bad.ok) return bad;
      const slot = structuresOf(c, choice.city).militaryBase;
      if (slot.permanent || slot.destroyedSticker) return fail(`${choice.city} already has a starting or sabotaged military base sticker`);
      if (avail.startingMilitaryBases < 1) return fail('No starting military base stickers available');
      structuresOf(c, choice.city).militaryBase = { present: true, permanent: true, destroyedSticker: false };
      c.stock.startingMilitaryBases -= 1;
      break;
    }
    case 'startingVaccineFactory': {
      const bad = needCity(choice.city);
      if (!bad.ok) return bad;
      const slot = structuresOf(c, choice.city).vaccineFactory;
      if (slot.permanent || slot.destroyedSticker) return fail(`${choice.city} already has a starting or destroyed vaccine factory sticker`);
      if (avail.startingVaccineFactories < 1) return fail('No starting vaccine factory stickers available');
      structuresOf(c, choice.city).vaccineFactory = { present: true, permanent: true, destroyedSticker: false };
      c.stock.startingVaccineFactories -= 1;
      break;
    }
    case 'permanentRoadblocks': {
      const edges = choice.edges;
      if (!Array.isArray(edges) || edges.length !== PERMANENT_ROADBLOCKS_PER_UPGRADE) return fail(`One upgrade buys exactly ${PERMANENT_ROADBLOCKS_PER_UPGRADE} permanent roadblocks`);
      const seen = new Set(c.permanentRoadblocks.map(([a, b]) => edgeKey(a, b)));
      for (const edge of edges) {
        const [a, b] = Array.isArray(edge) ? edge : [];
        if (!isCity(a) || !isCity(b)) return fail('A roadblock needs two known cities');
        if (!isAdjacent(a, b)) return fail(`${a} and ${b} are not connected`);
        const key = edgeKey(a, b);
        if (seen.has(key)) return fail(`A permanent roadblock already sits on ${a}-${b}`);
        seen.add(key);
      }
      if (avail.permanentRoadblocks < PERMANENT_ROADBLOCKS_PER_UPGRADE) return fail('Not enough permanent roadblock strips available');
      for (const [a, b] of edges) c.permanentRoadblocks.push([a, b]);
      c.stock.permanentRoadblocks -= PERMANENT_ROADBLOCKS_PER_UPGRADE;
      break;
    }
    case 'equipment': {
      const bad = needCity(choice.city);
      if (!bad.ok) return bad;
      if (!c.unlockedRules.includes('equip')) return fail('The Equipment end game upgrade unlocks at Legacy card 29');
      if (!(EQUIPMENT_IDS as readonly string[]).includes(choice.equipment)) return fail(`Unknown equipment ${String(choice.equipment)}`);
      if ((avail.equipment[choice.equipment] ?? 0) < 1) return fail(`No ${choice.equipment} sleeve available`);
      const taken = cityTaken(choice.city);
      if (taken) return fail(`${taken}: a City card takes one sticker`);
      c.equipment[choice.city] = choice.equipment;
      c.stock.equipment[choice.equipment] = (c.stock.equipment[choice.equipment] ?? 0) - 1;
      break;
    }
    default:
      return fail(`Unknown upgrade kind ${String((choice as { kind?: unknown }).kind)}`);
  }
  c.upgradesOwed -= 1;
  const last = c.calendar[c.calendar.length - 1];
  if (last) last.upgrades.push(describe(choice));
  return done;
}
