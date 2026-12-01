// The Legacy Deck cursor and the rule cards from "Rules Cards.pdf". The deck is a one-way trip.
import type { RuleId } from './ids.ts';
import type { LegacyResult } from './types.ts';

export const LEGACY_DECK_SIZE = 62;

/** Rule card printed "LD nn S" sits in front of card nn: you may use its rules once card nn is reached. */
export const LEGACY_DECK_RULE_CARDS: ReadonlyArray<{ readonly card: number; readonly label: string; readonly text: string; readonly unlocks: readonly RuleId[] }> = [
  { card: 7, label: 'LD 07 S', text: 'You may now take the Quarantine action.', unlocks: ['quarantine'] },
  { card: 16, label: 'LD 16 S', text: 'You may now take the Military Shuttle Flight action.', unlocks: ['militaryShuttle'] },
  {
    card: 25,
    label: 'LD 25 S',
    text: 'You may now take the Build Roadblocks action. The Accelerated Incubation rule is now in effect. (Page 11)',
    unlocks: ['buildRoadblocks', 'acceleratedIncubation'],
  },
  { card: 29, label: 'LD 29 S', text: 'You may now take the Equip action. You may use the Equipment end game upgrade. (Page 14)', unlocks: ['equip'] },
  { card: 32, label: 'LD 32 S', text: 'You may now take the Search action.', unlocks: ['search'] },
  { card: 37, label: 'LD 37 S', text: 'You may now take the Self Sacrifice action.', unlocks: ['selfSacrifice'] },
];

/** P6-5 S is not on the Legacy Deck. It lives in Package 6, so opening Package 6 unlocks it (see packets.ts PACKAGES[6]). */
export const P6_5_RULE_CARD = {
  label: 'P6-5 S',
  text: 'You may now take the Sabotage action. "Their Network Is Expanding" is now in effect. (Page 7) During Step 4 of Setup, place a starting military base sticker and a military base to the first city you add disease cubes or faded figures to that does not contain a starting or sabotaged military base sticker. If there are no starting military base stickers left, ignore this effect.',
  unlocks: ['sabotage', 'theirNetworkIsExpanding'] as readonly RuleId[],
} as const;

/** Move the cursor to card `n` (cards revealed so far). Returns the new cursor and every rule whose card was crossed. */
export function advanceLegacyDeck(pos: number, n: number): LegacyResult<{ pos: number; unlocked: RuleId[] }> {
  if (!Number.isInteger(n) || n < 1 || n > LEGACY_DECK_SIZE) return { ok: false, error: `Legacy card ${String(n)} is not between 1 and ${LEGACY_DECK_SIZE}` };
  if (n <= pos) return { ok: false, error: `The Legacy Deck is a one-way trip: card ${n} is at or behind the cursor (${pos})` };
  const unlocked = LEGACY_DECK_RULE_CARDS.filter((r) => r.card > pos && r.card <= n).flatMap((r) => r.unlocks);
  return { ok: true, value: { pos: n, unlocked } };
}
