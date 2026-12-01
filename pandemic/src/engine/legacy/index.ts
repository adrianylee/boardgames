// Pandemic Legacy Season 1 rules (Reset Kit). Importing this registers every row, action, event, pending handler and
// hook. All of them are inert unless the game is a legacy game. See docs/rules-decisions-legacy-engine.md.
import './rows.ts';
import './obligations.ts';
import './actions.ts';
import './events.ts';
import './hooks.ts';

export { outcomeOf } from './outcome.ts';
export type { SeatCharacter } from './outcome.ts';
export type { LegacyOverlayExt, LegacyRuntime, Obligation, PanicLevel } from './state.ts';
export { panicOf } from './state.ts';
