// What a finished legacy game hands the campaign layer (finishGame). Reads stored state, so it is defensive: the server
// calls it on whatever state it persisted.
import type { CityId, Disease } from '../../data/map.ts';
import type { GameOutcome } from '../../legacy/types.ts';
import type { GameState, PlayerId } from '../types.ts';
import type { LegacyState } from './state.ts';

export interface SeatCharacter {
  playerId: PlayerId;
  characterId: string;
}

export function outcomeOf(state: GameState, seats: SeatCharacter[], date: string = new Date().toISOString().slice(0, 10)): GameOutcome {
  const lg = (state.legacy ?? {}) as Partial<LegacyState>;
  const charOf = new Map(seats.map((s) => [s.playerId, s.characterId]));
  const panic: GameOutcome['panic'] = {};
  for (const city of lg.panickedThisGame ?? []) panic[city] = (panic[city] ?? 0) + 1;
  const outcome: GameOutcome = {
    won: state.status === 'won',
    date,
    lostCharacters: [...new Set((lg.lostCharacters ?? []).flatMap((p) => (charOf.has(p) ? [charOf.get(p)!] : [])))],
    scars: (lg.scarredThisGame ?? []).flatMap((s) => (charOf.has(s.player) ? [{ character: charOf.get(s.player)!, scar: s.scar }] : [])),
    panic,
    destroyedStations: [...new Set<CityId>(lg.destroyedStations ?? [])],
    eradicated: (Object.keys(state.cures ?? {}) as Disease[]).filter((d) => state.cures[d] === 'eradicated'),
    fadedCities: [...(lg.fadedCities ?? [])],
  };
  if (lg.cityZero) outcome.cityZero = lg.cityZero;
  return outcome;
}
