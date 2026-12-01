// Starting a game (overlayFor) and ending one (finishGame).
import type { Campaign, GameOutcome, LegacyResult } from './types.ts';
import type { LegacyOverlay, PlayerId, SeatSpec } from '../engine/types.ts';
import type { EventId } from './ids.ts';
import { SCAR_IDS } from './ids.ts';
import { FUNDED_EVENT_IDS } from './catalog.ts';
import { nextFunding, nextSlot, isCampaignOver } from './calendar.ts';
import {
  ok, fail, isCity, isDisease, findCharacter, cityEntry, structuresOf, placeScar,
} from './campaign.ts';

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;

/** Funded event cards the group may choose from. The kit does not list them, see docs/rules-decisions-legacy.md. */
export const fundedPool = (): EventId[] => [...FUNDED_EVENT_IDS];

export function buildOverlay(
  c: Campaign,
  seats: Array<{ playerId: PlayerId; characterId: string }>,
  funded: EventId[],
): LegacyResult<LegacyOverlay> {
  if (isCampaignOver(c)) return fail('The year is over: December has been played');
  if (!Array.isArray(seats) || seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) return fail(`A game needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players`);
  const playerIds = new Set<string>();
  const characterIds = new Set<string>();
  for (const s of seats) {
    if (typeof s?.playerId !== 'string' || s.playerId === '') return fail('Every seat needs a player id');
    if (playerIds.has(s.playerId)) return fail(`Player ${s.playerId} sits twice`);
    playerIds.add(s.playerId);
    const ch = findCharacter(c, s.characterId);
    if (!ch) return fail(`Unknown character ${String(s.characterId)}`);
    if (ch.lost) return fail(`${ch.name} is lost and cannot be played`);
    if (characterIds.has(ch.id)) return fail(`${ch.name} sits twice`);
    characterIds.add(ch.id);
  }
  const pool = fundedPool();
  const expected = Math.min(c.funding, pool.length);
  if (!Array.isArray(funded) || funded.length !== expected) return fail(`Pick exactly ${expected} funded events (funding ${c.funding}, ${pool.length} in the pool)`);
  for (const e of funded) if (!pool.includes(e)) return fail(`${String(e)} is not a funded event`);
  if (new Set(funded).size !== funded.length) return fail('A funded event can be chosen once');

  const snapshot = structuredClone(c);
  const playerOf = new Map(seats.map((s) => [s.characterId, s.playerId]));
  const seatSpecs: SeatSpec[] = seats.map((s) => {
    const ch = findCharacter(snapshot, s.characterId);
    if (!ch) throw new Error('unreachable: seat character validated above');
    return {
      playerId: s.playerId,
      name: ch.name,
      role: ch.role,
      upgrades: [...ch.upgrades],
      scars: [...ch.scars],
      relationships: ch.relationships.flatMap((r) => {
        const partner = playerOf.get(r.with);
        return partner === undefined ? [] : [{ kind: r.kind, with: partner }];
      }),
    };
  });
  return ok({
    rules: snapshot.unlockedRules,
    funding: snapshot.funding,
    seats: seatSpecs,
    cities: snapshot.cities,
    diseases: snapshot.diseases,
    fundedEvents: [...funded],
    unfundedEvents: snapshot.unfundedEvents,
    equipment: snapshot.equipment,
    permanentRoadblocks: snapshot.permanentRoadblocks,
    timeTicksOn: snapshot.timeTicksOn,
  });
}

function validateOutcome(c: Campaign, o: GameOutcome): string | null {
  if (typeof o !== 'object' || o === null || typeof o.won !== 'boolean') return 'Outcome needs a won flag';
  if (typeof o.date !== 'string' || o.date === '') return 'Outcome needs a date';
  for (const id of o.lostCharacters ?? []) if (!findCharacter(c, id)) return `Unknown lost character ${String(id)}`;
  for (const s of o.scars ?? []) {
    if (!findCharacter(c, s?.character)) return `Unknown scarred character ${String(s?.character)}`;
    if (!(SCAR_IDS as readonly string[]).includes(s.scar)) return `Unknown scar ${String(s.scar)}`;
  }
  for (const [city, n] of Object.entries(o.panic ?? {})) {
    if (!isCity(city)) return `Unknown city ${city}`;
    if (!Number.isInteger(n) || (n as number) < 0) return `Panic increase for ${city} must be a whole number`;
  }
  for (const city of [...(o.destroyedStations ?? []), ...(o.fadedCities ?? []), ...(o.cityZero ? [o.cityZero] : [])]) {
    if (!isCity(city)) return `Unknown city ${String(city)}`;
  }
  for (const d of o.eradicated ?? []) if (!isDisease(d)) return `Unknown disease ${String(d)}`;
  return null;
}

export function recordGame(input: Campaign, o: GameOutcome, seats: SeatSpec[]): LegacyResult<Campaign> {
  if (isCampaignOver(input)) return fail('The year is over: December has been played');
  const problem = validateOutcome(input, o);
  if (problem) return fail(problem);
  if (!Array.isArray(seats)) return fail('Seats must be a list');

  const c = structuredClone(input) as Campaign & { lastEradicated?: string[] };

  c.calendar.push({
    month: c.month,
    half: c.half,
    funding: c.funding,
    date: o.date,
    players: seats.map((s) => ({ playerId: s.playerId, name: s.name, role: s.role })),
    result: o.won ? 'win' : 'lose',
    upgrades: [],
  });

  for (const id of o.lostCharacters ?? []) {
    const ch = findCharacter(c, id);
    if (ch) ch.lost = true;
  }
  for (const s of o.scars ?? []) {
    const ch = findCharacter(c, s.character);
    if (ch) placeScar(c, ch, s.scar);
  }

  for (const [city, n] of Object.entries(o.panic ?? {})) {
    if (!isCity(city) || !n) continue;
    const entry = cityEntry(c, city);
    const before = entry.panic ?? 0;
    const after = Math.min(5, before + n) as 1 | 2 | 3 | 4 | 5;
    for (let lvl = before + 1; lvl <= after; lvl++) {
      const k = lvl as 1 | 2 | 3 | 4 | 5;
      c.stock.panic[k] = Math.max(0, c.stock.panic[k] - 1);
    }
    entry.panic = after;
    if (after >= 2) destroyStartingStation(c, city);
  }
  for (const city of o.destroyedStations ?? []) destroyStartingStation(c, city);

  for (const city of o.fadedCities ?? []) cityEntry(c, city).faded = true;
  if (o.cityZero && !Object.values(c.cities).some((e) => e?.cityZero)) cityEntry(c, o.cityZero).cityZero = true;

  c.lastEradicated = [...(o.eradicated ?? [])];

  c.funding = nextFunding(c.funding, o.won);
  const next = nextSlot(c.month, c.half, o.won);
  if (next.month !== 13) {
    c.month = next.month;
    c.half = next.half;
  }
  c.upgradesOwed = 2;
  c.inGame = false;
  return ok(c);
}

/** A permanent research station sticker in a rioting city (or a destroyed one) becomes a destroyed-station sticker. */
function destroyStartingStation(c: Campaign, city: Parameters<typeof structuresOf>[1]): void {
  const slot = c.cities[city]?.structures?.researchStation;
  if (slot?.permanent) structuresOf(c, city).researchStation = { present: false, permanent: true, destroyedSticker: true };
}
