// City populations as printed on the base game's City cards (2013 edition), used only to pick the first
// player (rulebook p3, step 6). The rulebook PDF does not list them and src/data/map.ts is frozen, so they
// live here. Figures were transcribed from memory of the printed cards, not from the user's copy; see
// docs/base-rules-audit.md. Only the ranking matters.
import type { CityId } from '../data/map.ts';
import type { Card, PlayerState } from './types.ts';

export const POPULATION: Record<CityId, number> = {
  sanFrancisco: 5_864_000, chicago: 9_121_000, montreal: 3_429_000, newYork: 20_464_000, washington: 4_679_000, atlanta: 4_715_000,
  madrid: 5_427_000, london: 8_586_000, paris: 10_755_000, essen: 575_000, milan: 5_232_000, stPetersburg: 4_879_000,
  losAngeles: 14_900_000, mexicoCity: 19_463_000, miami: 5_582_000, bogota: 8_702_000, lima: 9_121_000, santiago: 6_015_000,
  buenosAires: 13_639_000, saoPaulo: 20_186_000, lagos: 11_547_000, khartoum: 4_887_000, kinshasa: 9_046_000, johannesburg: 3_888_000,
  algiers: 2_946_000, cairo: 14_718_000, istanbul: 13_576_000, moscow: 15_512_000, baghdad: 6_204_000, riyadh: 5_037_000,
  tehran: 7_419_000, karachi: 20_711_000, mumbai: 16_910_000, delhi: 22_242_000, chennai: 8_865_000, kolkata: 14_374_000,
  bangkok: 7_151_000, jakarta: 26_063_000, hoChiMinhCity: 8_314_000, hongKong: 7_106_000, shanghai: 13_482_000, beijing: 17_311_000,
  seoul: 22_547_000, tokyo: 13_189_000, osaka: 2_871_000, taipei: 8_338_000, manila: 20_767_000, sydney: 3_785_000,
};

const best = (hand: Card[]): number => Math.max(0, ...hand.map((c) => (c.kind === 'city' ? POPULATION[c.city] : 0)));

/** The player holding the most populous City card goes first. A tie, or no City cards at all, goes to the earlier seat. */
export function mostPopulousHand(players: readonly PlayerState[]): PlayerState {
  return players.reduce((a, b) => (best(b.hand) > best(a.hand) ? b : a));
}
