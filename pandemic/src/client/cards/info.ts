import type { RoleId } from '../../engine/types.ts';
import type { EventId } from '../../legacy/ids.ts';
import { ROLE_COLOUR } from './palette.ts';

interface RoleInfo {
  name: string;
  colour: string;
  summary: string;
  abilities: string[];
}

const role = (id: RoleId, name: string, summary: string, abilities: string[]): [RoleId, RoleInfo] => [id, { name, colour: ROLE_COLOUR[id], summary, abilities }];

export const ROLE_INFO: Readonly<Record<RoleId, RoleInfo>> = Object.fromEntries([
  role('contingencyPlanner', 'Contingency Planner', 'Recycles an Event card from the discard pile.', [
    'As an action, take an Event card from anywhere in the Player Discard Pile and place it on this Role card.',
    'Only 1 Event card can be on the Role card at a time. It does not count against your hand limit.',
    'When you play the Event card on your Role card, remove it from the game instead of discarding it.',
  ]),
  role('dispatcher', 'Dispatcher', 'Moves other players\' pawns.', [
    'As an action, move any pawn, if its owner agrees, to any city containing another pawn.',
    'Or, as an action, move another player\'s pawn, if its owner agrees, as if it were your own.',
    'When moving a pawn as if it were your own, discard Direct and Charter Flight cards from your own hand. A card discarded for a Charter Flight must match the city the pawn is moving from.',
    'You can only move other players\' pawns, never direct them to do other actions such as Treat Disease.',
    'You may not use the Operations Expert\'s special move when moving the Operations Expert\'s pawn.',
  ]),
  role('medic', 'Medic', 'Clears every cube of a colour and guards cured diseases.', [
    'Treat Disease removes all cubes of one colour from the city, not just 1.',
    'If a disease has been cured, automatically remove all cubes of that colour from your city simply by entering or being there. This takes no action.',
    'The automatic removal can happen on other players\' turns, if you are moved by the Dispatcher or the Airlift Event.',
    'Prevents placing disease cubes (and outbreaks) of cured diseases in your location.',
  ]),
  role('operationsExpert', 'Operations Expert', 'Builds stations anywhere and flies from them.', [
    'As an action, build a research station in your current city without discarding a City card.',
    'Once per turn, as an action, move from a research station to any city by discarding any City card.',
    'The Dispatcher may not use this special move when moving the Operations Expert\'s pawn.',
  ]),
  role('quarantineSpecialist', 'Quarantine Specialist', 'Blocks cubes and outbreaks around her.', [
    'Prevents both outbreaks and the placement of disease cubes in the city she is in and all cities connected to that city.',
    'She does not affect cubes placed during setup.',
  ]),
  role('researcher', 'Researcher', 'Hands out any City card.', [
    'When doing the Share Knowledge action, may give any City card from her hand to another player in the same city, without it having to match her city.',
    'The transfer must be from her hand to the other player\'s hand, but it can occur on either player\'s turn.',
    'Another player in the same city may take any City card from the Researcher (only) when sharing knowledge.',
  ]),
  role('scientist', 'Scientist', 'Cures with only 4 cards.', [
    'Needs only 4 (not 5) City cards of the same disease colour to Discover a Cure for that disease.',
  ]),
  role('generalist', 'Generalist', 'Legacy role: one extra action each turn.', [
    'Takes 1 extra action on each turn (5 instead of 4).',
  ]),
] as [RoleId, RoleInfo][]) as Record<RoleId, RoleInfo>;

export const EVENT_INFO: Readonly<Partial<Record<EventId, { name: string; text: string }>>> = {
  governmentGrant: { name: 'Government Grant', text: 'Add 1 research station to any city (no City card needed).' },
  forecast: { name: 'Forecast', text: 'Draw, look at, and rearrange the top 6 cards of the Infection Deck. Put them back on top.' },
  airlift: { name: 'Airlift', text: 'Move any 1 pawn to any city. Get permission before moving another player\'s pawn.' },
  resilientPopulation: { name: 'Resilient Population', text: 'Remove any 1 card in the Infection Discard Pile from the game. You may play this between the Infect and Intensify steps of an epidemic.' },
  oneQuietNight: { name: 'One Quiet Night', text: 'Skip the next Infect Cities step.' },
};
