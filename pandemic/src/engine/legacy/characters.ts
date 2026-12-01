// Scars and lost characters (rulebook p5 and p13).
import { START_CITY } from '../../data/map.ts';
import { SCAR_IDS } from '../../legacy/ids.ts';
import type { ScarId } from '../../legacy/ids.ts';
import { cityName, lose, say, stationCities } from '../board.ts';
import type { GameState, PlayerState } from '../types.ts';
import { CIVILIAN, characters, isCharacter, owe, rt } from './state.ts';

export const SCAR_SLOTS = 2;

/** A scar fits in a free slot, or on top of Determined ("You may put a scar on top of this upgrade"). */
export const scarRoom = (p: PlayerState): boolean => p.scars.length < SCAR_SLOTS || p.upgrades.includes('determined');

/** Scars the group can stick now that this character does not already carry, in sheet order. */
export function availableScars(g: GameState, p: PlayerState): ScarId[] {
  const pool = rt(g).scarPool;
  return SCAR_IDS.filter((s) => !p.scars.includes(s) && (pool === null || (pool[s] ?? 0) > 0));
}

export function giveScar(g: GameState, p: PlayerState, scar: ScarId): void {
  if (p.scars.length >= SCAR_SLOTS) {
    p.upgrades.splice(p.upgrades.indexOf('determined'), 1);
    say(g, `${p.name}'s scar covers the Determined upgrade.`, 'scar', { player: p.id });
  }
  p.scars.push(scar);
  const pool = rt(g).scarPool;
  if (pool) pool[scar] = Math.max(0, (pool[scar] ?? 0) - 1);
  g.legacy!.scarredThisGame.push({ player: p.id, scar });
  say(g, `${p.name} gains the scar ${scar}.`, 'scar', { player: p.id, scar });
}

/**
 * The character is lost (rulebook p5): its card is destroyed, its cards discarded, and the player continues with the
 * Civilian card from a research station city. Remaining actions are kept. Losing every character loses the game.
 */
export function loseCharacter(g: GameState, p: PlayerState, why: string): void {
  if (!isCharacter(p)) return;
  g.legacy!.lostCharacters.push(p.id);
  say(g, `${p.name} is lost (${why}).`, 'lost', { player: p.id });
  g.playerDiscard.push(...p.hand);
  p.hand = [];
  p.upgrades = [];
  p.scars = [];
  p.relationships = [];
  p.role = CIVILIAN;
  if (characters(g).length === 0) {
    lose(g, 'lostAllCharacters', 'Every character has been lost.');
    return;
  }
  owe(g, { k: 'relocate', player: p.id });
}

/** Research station cities a pawn may be placed in; the ruins of Atlanta when there are none. */
export function stationsOrAtlanta(g: GameState): typeof START_CITY[] {
  const s = stationCities(g);
  return s.length ? s : [START_CITY];
}

export function place(g: GameState, p: PlayerState, city: typeof START_CITY): void {
  p.city = city;
  say(g, `${p.name} is placed in ${cityName(city)}.`, 'move', { player: p.id });
}
