// The campaign layer's public surface. Signatures are frozen, bodies live in the sibling modules.
import type { Campaign, LegacyCommand, LegacyResult, GameOutcome, Month, Half } from './types.ts';
import type { LegacyOverlay, SeatSpec, PlayerId } from '../engine/types.ts';
import type { EventId } from './ids.ts';
import { newCampaign as freshCampaign } from './campaign.ts';
import { applyCommand } from './commands.ts';
import { buildOverlay, recordGame, fundedPool } from './games.ts';
import { nextFunding as fundingAfter, nextSlot as slotAfter } from './calendar.ts';

export const notImplemented = (name: string): never => {
  throw new Error(`${name} not implemented`);
};

export { isCampaignOver } from './calendar.ts';
export { availability } from './availability.ts';
export type { Availability } from './availability.ts';

/** A fresh January campaign with the full Reset Kit stock. Funding 4. */
export function newCampaign(): Campaign {
  return freshCampaign();
}

/** Between-game steps: open door/package, reveal card, create characters, pick upgrades. Pure. */
export function applyLegacyCommand(c: Campaign, cmd: LegacyCommand): LegacyResult<Campaign> {
  return applyCommand(c, cmd);
}

/** Build the overlay for the next game. `seats` pairs members with the characters they play. */
export function overlayFor(c: Campaign, seats: Array<{ playerId: PlayerId; characterId: string }>, funded: EventId[]): LegacyResult<LegacyOverlay> {
  return buildOverlay(c, seats, funded);
}

/** Record the game result: calendar row, funding change, month advance, lost characters, scars, panic, owed upgrades. */
export function finishGame(c: Campaign, o: GameOutcome, seats: SeatSpec[]): LegacyResult<Campaign> {
  return recordGame(c, o, seats);
}

/** Funding after a result: win -2, early lose +2, late lose +2, clamped 0..10. */
export function nextFunding(funding: number, won: boolean): number {
  return fundingAfter(funding, won);
}

export function nextSlot(month: Month, half: Half, won: boolean): { month: Month | 13; half: Half } {
  return slotAfter(month, half, won);
}

/** Funded events selectable this game (count = funding level, max by pool). */
export function fundedEventPool(c: Campaign): EventId[] {
  void c;
  return fundedPool();
}
