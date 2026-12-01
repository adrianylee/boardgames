// Remote Treatment. The card text is not in the supplied files; rulebook p15 only rules on its timing: it cannot be played
// between drawing an infection card and resolving it (that card's outbreaks included), and can be played before the next
// flip. So it is unplayable while an outbreak is queued, and removes the cubes the player names, which the table confirms.
import { DISEASES } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import { ALL_CITIES, cityName, say } from '../board.ts';
import { registerEvent } from '../extensions.ts';
import { queuedOutbreakCities } from '../flow.ts';
import type { EventArgs, GameState } from '../types.ts';
import { codaOf } from './rows.ts';
import { isLegacy, owe } from './state.ts';

const treatable = (g: GameState, d: Disease) => {
  const coda = codaOf(g, d);
  return coda === null || coda === 'coda403a';
};

function cubesOn(g: GameState): Array<{ city: CityId; disease: Disease }> {
  return ALL_CITIES.flatMap((city) => DISEASES.filter((d) => g.cities[city].cubes[d] > 0 && treatable(g, d)).map((disease) => ({ city, disease })));
}

registerEvent({
  id: 'remoteTreatment',
  label: 'Remote Treatment',
  playable: (g) => isLegacy(g) && queuedOutbreakCities(g).length === 0 && cubesOn(g).length > 0,
  check: (g, _actor, a) => {
    if (!isLegacy(g)) return 'Remote Treatment is not an event in this game';
    if (queuedOutbreakCities(g).length > 0) return 'Remote Treatment cannot be played while an infection card is still resolving';
    const list = a.cubes ?? [];
    if (list.length === 0) return 'name the cubes to remove';
    const want = new Map<string, number>();
    for (const c of list) {
      if (!(ALL_CITIES as readonly string[]).includes(c.city) || !(DISEASES as readonly string[]).includes(c.disease)) return 'unknown city or disease';
      if (!Number.isInteger(c.n) || c.n < 1) return 'remove at least one cube per entry';
      if (!treatable(g, c.disease)) return `${codaOf(g, c.disease)}: this disease cannot be treated`;
      const k = `${c.city}:${c.disease}`;
      want.set(k, (want.get(k) ?? 0) + c.n);
      if (want.get(k)! > g.cities[c.city].cubes[c.disease]) return `there are not that many ${c.disease} cubes in ${cityName(c.city)}`;
    }
    return null;
  },
  apply: (g, _actor, a) => {
    for (const c of a.cubes!) {
      g.cities[c.city].cubes[c.disease] -= c.n;
      g.cubeSupply[c.disease] += c.n;
      say(g, `Remote Treatment removes ${c.n} ${c.disease} cube(s) from ${cityName(c.city)}.`, 'event', { city: c.city, disease: c.disease, n: c.n });
    }
    owe(g, {
      k: 'table',
      ruleId: 'remoteTreatment',
      prompt: 'Remote Treatment: its card text is not in the supplied files. Check that the cubes removed match the card.',
    });
  },
  enumerate: (g) => cubesOn(g).map(({ city, disease }): EventArgs => ({ cubes: [{ city, disease, n: 1 }] })),
});
