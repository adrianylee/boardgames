// City-level legacy effects: panic levels (rulebook p4, p13, p15) and Faded figures (COdA-403c/d, Packet V).
import type { CityId, Disease } from '../../data/map.ts';
import { cityName, say } from '../board.ts';
import type { GameState } from '../types.ts';
import { characters, FALLEN, RIOTING, owe, panicOf, rt, setPanic } from './state.ts';
import type { PanicLevel } from './state.ts';

export const PANIC_NAMES = ['no panic', 'unstable', 'rioting', 'rioting', 'collapsing', 'fallen'] as const;

/**
 * Raise a city's panic by one level. A fallen city takes no new sticker. Reaching rioting destroys the research station
 * there (and a vaccine factory, per the Packet XV destroyed-factory sticker). Returns true when the city just fell.
 */
export function raisePanic(g: GameState, city: CityId): boolean {
  const before = panicOf(g, city);
  if (before >= FALLEN) return false;
  const after = (before + 1) as PanicLevel;
  setPanic(g, city, after);
  g.legacy!.panickedThisGame.push(city);
  say(g, `${cityName(city)} panic rises to ${after} (${PANIC_NAMES[after]}).`, 'panic', { city, level: after });
  if (after >= RIOTING) destroyStructures(g, city);
  return after === FALLEN;
}

function destroyStructures(g: GameState, city: CityId): void {
  const s = g.cities[city].structures;
  if (s.researchStation.present) {
    s.researchStation.present = false;
    g.stationsInSupply++;
    if (s.researchStation.permanent) {
      s.researchStation.destroyedSticker = true;
      rt(g).destroyedStations.push(city);
    }
    say(g, `Riots destroy the research station in ${cityName(city)}.`, 'station', { city });
  }
  if (s.vaccineFactory.present) {
    s.vaccineFactory.present = false;
    if (s.vaccineFactory.permanent) s.vaccineFactory.destroyedSticker = true;
    say(g, `Riots destroy the vaccine factory in ${cityName(city)}.`, 'station', { city });
  }
}

/** COdA-403c/d diseases cannot be cured or treated: the disease has no cubes, it places Faded figures. */
export function placesFigures(g: GameState, d: Disease): boolean {
  const coda = g.diseaseLegacy?.[d]?.coda;
  return coda === 'coda403c' || coda === 'coda403d';
}

/** One Faded figure on `city`, converting it to a Faded city. The first city to gain one is City Zero (Packet V). */
export function addFadedFigure(g: GameState, city: CityId, why: string): void {
  const lc = g.cities[city].legacy;
  if (!lc) return;
  if (lc.fadedFigures >= 3) {
    owe(g, {
      k: 'table',
      ruleId: 'fadedFigures',
      prompt: `${cityName(city)} already holds 3 Faded figures and would gain another (${why}). The rule for this is not in the supplied files: resolve it at the table.`,
    });
    return;
  }
  lc.fadedFigures++;
  say(g, `A Faded figure appears in ${cityName(city)} (${why}).`, 'faded', { city });
  if (!lc.faded) {
    lc.faded = true;
    rt(g).fadedCities.push(city);
  }
  if (!Object.values(g.cities).some((c) => c.legacy?.cityZero)) {
    lc.cityZero = true;
    rt(g).cityZero = city;
    say(g, `${cityName(city)} is City Zero.`, 'faded', { city });
  }
}

export const charactersIn = (g: GameState, city: CityId) => characters(g).filter((p) => p.city === city);
