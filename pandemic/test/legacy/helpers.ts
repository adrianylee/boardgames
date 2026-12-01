import assert from 'node:assert/strict';
import type { Campaign, GameOutcome, LegacyCommand } from '../../src/legacy/types.ts';
import { newCampaign, applyLegacyCommand, overlayFor, finishGame, fundedEventPool } from '../../src/legacy/api.ts';
import type { RoleId, SeatSpec } from '../../src/engine/types.ts';

/** Apply a command that must succeed. */
export function must(c: Campaign, cmd: LegacyCommand): Campaign {
  const r = applyLegacyCommand(c, cmd);
  assert.ok(r.ok, r.ok ? '' : `${cmd.t} failed: ${r.error}`);
  return r.value;
}

export function mustFail(c: Campaign, cmd: LegacyCommand, pattern?: RegExp): void {
  const before = JSON.stringify(c);
  const r = applyLegacyCommand(c, cmd);
  assert.equal(r.ok, false, `${cmd.t} should have failed`);
  if (!r.ok && pattern) assert.match(r.error, pattern);
  assert.equal(JSON.stringify(c), before, 'a failed command must not touch its input');
}

export const ROLES: RoleId[] = ['medic', 'scientist', 'researcher', 'dispatcher', 'generalist'];

/** A campaign with the five characters c1..c5 (owners p1..p5) in ROLES order. */
export function withCharacters(c: Campaign = newCampaign(), count = 5): Campaign {
  let cur = c;
  for (let i = 0; i < count; i++) {
    cur = must(cur, { t: 'createCharacter', owner: `p${i + 1}`, name: `Agent ${i + 1}`, role: ROLES[i] as RoleId });
  }
  return cur;
}

export interface PlayOptions {
  won: boolean;
  characters?: string[];
  outcome?: Partial<GameOutcome>;
  date?: string;
}

/** Start a game with the given characters (default c1, c2) and finish it. Returns the new campaign and the seats used. */
export function playGame(c: Campaign, o: PlayOptions): { campaign: Campaign; seats: SeatSpec[] } {
  const ids = o.characters ?? ['c1', 'c2'];
  const seatsIn = ids.map((characterId, i) => ({ playerId: `p${i + 1}`, characterId }));
  const funded = fundedEventPool(c).slice(0, Math.min(c.funding, fundedEventPool(c).length));
  const overlay = overlayFor(c, seatsIn, funded);
  assert.ok(overlay.ok, overlay.ok ? '' : overlay.error);
  const seats = overlay.value.seats;
  const outcome: GameOutcome = {
    won: o.won, date: o.date ?? '2026-01-01', lostCharacters: [], scars: [], panic: {}, destroyedStations: [], eradicated: [], ...o.outcome,
  };
  const r = finishGame(c, outcome, seats);
  assert.ok(r.ok, r.ok ? '' : r.error);
  return { campaign: r.value, seats };
}
