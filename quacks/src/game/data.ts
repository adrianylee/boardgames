// Static game data for Quacks: All-In. Values marked AUDIT in RULES_AUDIT.md are
// best-known reconstructions and can be corrected here without touching rule code.

export type Color = 'orange' | 'white' | 'green' | 'blue' | 'red' | 'yellow' | 'purple' | 'black' | 'loco';
export const COLORS: Color[] = ['orange', 'white', 'green', 'blue', 'red', 'yellow', 'purple', 'black', 'loco'];
export const SHOP_COLORS: Color[] = ['orange', 'green', 'blue', 'red', 'yellow', 'purple', 'black', 'loco'];
export const COLOR_NAMES: Record<Color, string> = {
  orange: 'Pumpkin', white: 'Boomberry', green: 'Spider', blue: 'Skull', red: 'Toadstool',
  yellow: 'Mandrake', purple: 'Ghost', black: 'Moth', loco: 'Locoweed',
};

/** Cauldron spaces: [money, victory points, ruby]. Index 0 is the droplet's starting space. */
export const TRACK: readonly (readonly [number, number, 0 | 1])[] = [
  [0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0], [4, 0, 0], [5, 0, 1], [6, 1, 0], [7, 1, 0], [8, 1, 0], [9, 1, 1],
  [10, 2, 0], [11, 2, 0], [12, 2, 0], [13, 2, 1], [14, 3, 0], [15, 3, 0], [15, 3, 1], [16, 3, 0], [16, 4, 0], [17, 4, 0],
  [17, 4, 1], [18, 4, 0], [18, 5, 0], [19, 5, 0], [19, 5, 1], [20, 5, 0], [20, 6, 0], [21, 6, 0], [21, 6, 1], [22, 7, 0],
  [22, 7, 1], [23, 7, 0], [23, 8, 0], [24, 8, 0], [24, 8, 1], [25, 9, 0], [25, 9, 1], [26, 9, 0], [26, 10, 0], [27, 10, 0],
  [27, 10, 1], [28, 11, 0], [28, 11, 1], [29, 11, 0], [29, 12, 0], [30, 12, 0], [30, 12, 1], [31, 12, 0], [31, 13, 0], [32, 13, 0],
  [32, 13, 1], [33, 14, 0], [33, 14, 1], [35, 15, 0],
];
/** The last space a token can be placed on (printed "33"). */
export const LAST_SPACE = TRACK.length - 2;
/** The final scoring space beyond the last token space (printed "35"). */
export const END_SPACE = TRACK.length - 1;

/** Scoreboard spaces carrying a rat tail (repeat every 50). AUDIT: read from the rulebook art. */
export const RAT_TAILS = [2, 5, 8, 11, 14, 17, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50];

export function ratTailsBetween(low: number, high: number) {
  let count = 0;
  for (let score = Math.max(0, low) + 1; score <= high; score++) {
    const lap = ((score - 1) % 50) + 1;
    if (RAT_TAILS.includes(lap)) count++;
  }
  return count;
}

export type DieFace = 'vp1' | 'vp2' | 'ruby' | 'droplet' | 'orange';
/** Bonus die faces. AUDIT: the rulebook shows five symbols; the sixth face repeats 1 VP as in the original. */
export const DIE: DieFace[] = ['vp1', 'vp1', 'vp2', 'ruby', 'droplet', 'orange'];
export const DIE_LABEL: Record<DieFace, string> = {
  vp1: '1 victory point', vp2: '2 victory points', ruby: '1 ruby', droplet: 'Move droplet 1 space', orange: 'Pumpkin 1 into bag',
};

/** Test tube track on the flipped cauldron (second droplet). Index 0 is the start. */
export type TubeBonus = { kind: 'start' } | { kind: 'ruby' } | { kind: 'vp'; n: number } | { kind: 'token'; color: Color; value: number };
export const TUBES: TubeBonus[] = [
  { kind: 'start' }, { kind: 'ruby' }, { kind: 'vp', n: 1 }, { kind: 'token', color: 'blue', value: 1 }, { kind: 'vp', n: 2 },
  { kind: 'token', color: 'black', value: 1 }, { kind: 'vp', n: 2 }, { kind: 'token', color: 'red', value: 2 }, { kind: 'vp', n: 3 },
  { kind: 'token', color: 'purple', value: 1 }, { kind: 'vp', n: 3 }, { kind: 'token', color: 'yellow', value: 1 },
];

export type BookId = string;
/** Selected book per ingredient color. */
export interface Books {
  blue: number; red: number; yellow: number; green: number; purple: number;
  /** 0 = base moth book (2-player and 3+ sides), 5 or 6 = set books. */
  black: 0 | 5 | 6;
  /** Locoweed book A–F, or null when locoweed is not in the game. */
  loco: LocoBook | null;
}
export type LocoBook = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export const LOCO_BOOKS: LocoBook[] = ['A', 'B', 'C', 'D', 'E', 'F'];

/** Costs by book: [1-value, 2-value, 4-value]. */
export const COSTS: Record<'blue' | 'red' | 'yellow' | 'green', Record<number, [number, number, number]>> = {
  blue: { 1: [5, 10, 19], 2: [5, 10, 19], 3: [4, 8, 14], 4: [5, 10, 19], 5: [8, 15, 19], 6: [5, 10, 18] },
  red: { 1: [6, 10, 16], 2: [4, 8, 14], 3: [5, 9, 15], 4: [7, 11, 17], 5: [6, 11, 18], 6: [7, 11, 17] },
  yellow: { 1: [8, 12, 18], 2: [9, 13, 19], 3: [8, 12, 18], 4: [8, 12, 18], 5: [10, 14, 20], 6: [8, 12, 18] },
  green: { 1: [4, 8, 14], 2: [6, 11, 18], 3: [6, 11, 21], 4: [4, 8, 14], 5: [5, 9, 16], 6: [4, 8, 14] },
};
export const PURPLE_COST: Record<number, number> = { 1: 9, 2: 12, 3: 10, 4: 11, 5: 9, 6: 16 };
export const BLACK_COST: Record<number, number> = { 0: 10, 5: 10, 6: 9 };
export const LOCO_COST: Record<LocoBook, number> = { A: 8, B: 10, C: 11, D: 16, E: 10, F: 12 };
export const ORANGE_COST: Record<number, number> = { 1: 3, 6: 22 };

export function costOf(books: Books, color: Color, value: number): number | null {
  if (color === 'orange') return ORANGE_COST[value] ?? null;
  if (color === 'purple') return value === 1 ? PURPLE_COST[books.purple] : null;
  if (color === 'black') return value === 1 ? BLACK_COST[books.black] : null;
  if (color === 'loco') return books.loco && value === 1 ? LOCO_COST[books.loco] : null;
  if (color === 'white') return null;
  const index = [1, 2, 4].indexOf(value);
  return index < 0 ? null : COSTS[color][books[color]][index];
}

/** Purchasable token kinds for a book selection, in shop order. */
export function shopKinds(books: Books): { color: Color; value: number; cost: number }[] {
  const kinds: { color: Color; value: number; cost: number }[] = [];
  const add = (color: Color, value: number) => {
    const cost = costOf(books, color, value);
    if (cost !== null) kinds.push({ color, value, cost });
  };
  add('orange', 1); add('orange', 6);
  for (const color of ['green', 'blue', 'red', 'yellow'] as const) for (const value of [1, 2, 4]) add(color, value);
  add('purple', 1); add('black', 1);
  if (books.loco) add('loco', 1);
  return kinds;
}

/** Shop supply for a 5-player table. AUDIT: counts reconstructed; scaled above 5 players. */
export const SUPPLY_5: Record<string, number> = {
  'orange:1': 20, 'orange:6': 5,
  'green:1': 14, 'green:2': 9, 'green:4': 10,
  'blue:1': 14, 'blue:2': 9, 'blue:4': 10,
  'red:1': 14, 'red:2': 9, 'red:4': 10,
  'yellow:1': 12, 'yellow:2': 8, 'yellow:4': 10,
  'purple:1': 15, 'black:1': 18, 'loco:1': 15,
};
export function supplyFor(players: number): Record<string, number> {
  const scale = Math.max(1, players / 5);
  return Object.fromEntries(Object.entries(SUPPLY_5).map(([key, count]) => [key, Math.ceil(count * scale)]));
}

export const STARTING_BAG: [Color, number][] = [
  ['white', 1], ['white', 1], ['white', 1], ['white', 1], ['white', 2], ['white', 2], ['white', 3], ['orange', 1], ['green', 1],
];

/** Book sets 1–6: the same bookmark count for every color. Locoweed is chosen separately. */
export function booksForSet(set: number): Omit<Books, 'loco'> {
  return { blue: set, red: set, yellow: set, green: set, purple: set, black: set >= 5 ? set as 5 | 6 : 0 };
}

// ---------- Book rules text (abbreviated, shown in the app) ----------
export const BOOK_TEXT: Record<string, string> = {
  'orange': 'No effect. Pumpkins just move.',
  'blue:1': 'Skull: after placing, draw 1/2/4 tokens (by its value). You may place one of them now; return the rest.',
  'blue:2': 'Skull: if you explode within the next 1/2/4 tokens drawn, you still score victory points and money (no bonus die). Windows do not stack.',
  'blue:3': 'Skull: placed directly on a ruby space → take 1 ruby.',
  'blue:4': 'Skull: placed directly on a ruby space → score 1/2/4 victory points.',
  'blue:5': 'Skull: with at least 1/2/4 pumpkins in your cauldron, score 1/2/4 victory points.',
  'blue:6': 'Skull: look back 1/2/4 tokens; take a ruby for each white 1 among them.',
  'red:1': 'Toadstool: +1 space with 1–2 pumpkins in your cauldron, +2 with 3 or more.',
  'red:2': 'Toadstool: set it aside. After you stop or explode, place it as your final token or save it for a later round.',
  'red:3': 'Toadstool: if the previous token is white, add that white value to its movement.',
  'red:4': 'Toadstool: once any toadstool is in your cauldron, white 1 tokens move 2 spaces.',
  'red:5': 'Toadstool: every toadstool moves as if it were the highest toadstool drawn this round.',
  'red:6': 'Toadstool: immediately draw an extra token and hold it. You must place it sometime this round, even after stopping.',
  'yellow:1': 'Mandrake: if the previous token is white, you may put that white back in your bag.',
  'yellow:2': 'Mandrake: the next token you place moves double its printed value.',
  'yellow:3': 'Mandrake: 1–2 mandrakes raise your explosion limit to 8; 3 or more raise it to 9.',
  'yellow:4': 'Mandrake: your 1st/2nd/3rd mandrake moves +1/+2/+3 extra spaces.',
  'yellow:5': 'Mandrake: draw an extra token, add its printed value to the movement, and return it (locoweed counts 1).',
  'yellow:6': 'Mandrake: you may pay 1 ruby to move it 3 extra spaces.',
  'black:0:2': 'Moth (2 players): as many moths as your opponent → droplet +1. More moths → droplet +1 and 1 ruby.',
  'black:0:3': 'Moth (3+ players): more moths than one neighbour → droplet +1. More than both → droplet +1 and 1 ruby.',
  'black:5': 'Moth: when bought it goes into the left player\'s bag and you move your droplet 1. After brewing, take a ruby per moth in the left player\'s cauldron; they also take that many if a moth is in their final two.',
  'black:6': 'Moth: the furthest moth\'s owner moves their droplet 1; the second furthest takes 1 ruby. Ties share.',
  'green:1': 'Spider: in your final two tokens → 1 ruby each.',
  'green:2': 'Spider: in your final two → gain a token (1: pumpkin, 2: skull 1 or toadstool 1, 4: mandrake 1 or ghost 1).',
  'green:3': 'Spider: if your whites total exactly 7, move your last token forward by the sum of all spider values.',
  'green:4': 'Spider: in your final two → you may pay 1 ruby each to move your droplet 1.',
  'green:5': 'Spider: in your final two → set aside a cauldron token of value ≤ the spider; it is your first token next round.',
  'green:6': 'Spider: in your final two → roll the bonus die for each.',
  'purple:1': 'Ghost: 1 ghost → 1 VP. 2 → 1 VP and a ruby. 3+ → 2 VP and droplet +1.',
  'purple:2': 'Ghost: return ghosts for a reward. 1: moth 1, 1 VP, ruby. 2: spider 1, skull 2, 3 VP, droplet. 3: mandrake 4, 6 VP, ruby, droplet 2.',
  'purple:3': 'Ghost: each ghost scores by its space: under 10 → 0, 10+ → 1, 20+ → 2, 30+ → 3.',
  'purple:4': 'Ghost: upgrade one cauldron token. 1 ghost: 1→2. 2 ghosts: 2→4. 3+ ghosts: 1→4. New token goes to your bag.',
  'purple:5': 'Ghost: add the VP numbers under your ghosts; immediately buy up to 2 tokens of different colors with that much.',
  'purple:6': 'Ghost: score victory points equal to the printed value of the token placed after it.',
  'loco:A': 'Locoweed: moves your rat bonus this round + 1 (max 4).',
  'loco:B': 'Locoweed: copies the color, value and ability of your last non-white token (else moves 1, no ability).',
  'loco:C': 'Locoweed: moves 1. Each locoweed adds 1 essence when distilling (Alchemists).',
  'loco:D': 'Locoweed: moves by the number of different non-white colors in your cauldron, including itself.',
  'loco:E': 'Locoweed: moves 1. You may return any non-white token from your cauldron to your bag.',
  'loco:F': 'Locoweed: moves by the total of your white values (min 1, max 4).',
};

// ---------- Witches ----------
export type WitchTier = 'bronze' | 'silver' | 'gold';
export interface Witch { id: string; tier: WitchTier; name: string; text: string; timing: 'shop' | 'brew' | 'explode' | 'score' }
export const WITCHES: Witch[] = [
  { id: 'b-double', tier: 'bronze', name: 'Penny Doubler', timing: 'shop', text: 'While shopping, double your money (still at most 2 tokens of different colors). In the final round it doubles money for victory points.' },
  { id: 'b-upgrade', tier: 'bronze', name: 'Upgrade Witch', timing: 'shop', text: 'While shopping, upgrade both of your final two tokens, or one token anywhere in your cauldron (1→2, 2→4). Works even if you exploded and took points.' },
  { id: 'b-copy', tier: 'bronze', name: 'Twin Market', timing: 'shop', text: 'While shopping, take a free extra copy of a token you bought.' },
  { id: 'b-ruby', tier: 'bronze', name: 'Gem Purse', timing: 'shop', text: 'While shopping, add 2 money for each ruby you own (you keep the rubies).' },
  { id: 's-explode', tier: 'silver', name: 'Blast Warden', timing: 'explode', text: 'When your cauldron explodes, still score victory points AND shop, and roll the bonus die if you went furthest.' },
  { id: 's-whites', tier: 'silver', name: 'Berry Picker', timing: 'brew', text: 'While brewing, return your last two placed white tokens (or one) to your bag. Not after exploding.' },
  { id: 's-flask', tier: 'silver', name: 'Flask Keeper', timing: 'explode', text: 'After exploding, use your full flask to return the last white token and keep brewing.' },
  { id: 's-six', tier: 'silver', name: 'Six Draw', timing: 'brew', text: 'While brewing, draw 6 tokens and place any of them in any order, resolving effects. Return the rest.' },
  { id: 'g-colors', tier: 'gold', name: 'Rainbow Sage', timing: 'score', text: 'While scoring, score for different non-white colors in your cauldron: 1–4 → 3, 5 → 4, 6 → 7, 7 → 10, 8 → 14.' },
  { id: 'g-rubies', tier: 'gold', name: 'Gem Harvest', timing: 'score', text: 'Instead of a single bonus ruby, take rubies equal to the victory points on your final space. Works if you exploded and shop.' },
  { id: 'g-cheap', tier: 'gold', name: 'Thrifty Alchemy', timing: 'score', text: 'This round, refilling your flask and moving your droplet cost 1 ruby instead of 2.' },
  { id: 'g-dump', tier: 'gold', name: 'Bag Dump', timing: 'score', text: 'While scoring, empty your bag: 2 VP per non-white 2, 4 or 6 token, and per ghost and locoweed.' },
];
export const GOLD_COLORS_VP = (colors: number) => colors >= 8 ? 14 : colors === 7 ? 10 : colors === 6 ? 7 : colors === 5 ? 4 : colors >= 1 ? 3 : 0;

// ---------- Alchemists: patients and essence ----------
export interface EssenceSpace { vp?: number; rat?: number; oval?: number }
export interface Patient { id: string; name: string; text: string; setup?: [Color, number][]; ladder: EssenceSpace[] }
const spendLadder: EssenceSpace[] = [{}, { vp: 1 }, { rat: 1 }, { vp: 1 }, { vp: 2 }, { rat: 1 }, { vp: 2 }, { vp: 3 }, { rat: 1 }, { vp: 3 }, { vp: 4 }];
const ovalLadder = (ovals: number[]): EssenceSpace[] => [{}, { vp: 1 }, { rat: 1 }, { oval: ovals[0] }, { vp: 2 }, { rat: 1 }, { oval: ovals[1] }, { vp: 3 }, { rat: 1 }, { oval: ovals[2] }, { vp: 4, oval: ovals[3] }];
/** AUDIT: essence card values are reconstructed; patient texts follow the rulebook. */
export const PATIENTS: Patient[] = [
  { id: 'midas', name: 'Midas Tongue', ladder: ovalLadder([2, 3, 4, 5]), text: 'Oval bonus: before drawing next round, draw the shown number of tokens; return boomberries and lay out the rest. You may place a laid-out token instead of drawing (not after exploding).' },
  { id: 'hex', name: 'Seasonal Hex', ladder: ovalLadder([1, 2, 2, 3]), text: 'Oval bonus: after distilling, draw the shown number of tokens one by one and place them with effects. Boomberries are placed but cannot explode you.' },
  { id: 'goiter', name: 'Grocer\'s Goiter', setup: [['orange', 1]], ladder: spendLadder, text: 'Start with an extra pumpkin. When you draw a pumpkin, you may spend 2 essence to place it on the next open ruby space instead.' },
  { id: 'devil', name: 'Shoulder Devil', ladder: spendLadder, text: 'When you draw a boomberry, spend 2 essence to move it twice as far, or 3 essence to return it to your bag. Not if it explodes you.' },
  { id: 'newt', name: 'Eye of Newt', ladder: spendLadder, text: 'When a token lands directly on a ruby space, spend 2 essence: 1-value → ruby; 2-value or moth → roll the bonus die; 3-value or ghost → mandrake 1; 4, 6 or locoweed → 3 VP.' },
  { id: 'cough', name: 'Warping Cough', setup: [['red', 1], ['blue', 1]], ladder: spendLadder, text: 'Start with an extra toadstool 1 and skull 1. While brewing, return a non-white, non-locoweed cauldron token to your bag by spending essence equal to its value.' },
  { id: 'gas', name: 'Greater Gas', ladder: [{}, { rat: 1 }, { oval: 4 }, { oval: 5 }, { oval: 6 }, { oval: 8 }, { oval: 10 }, { oval: 12 }, { oval: 14 }, { oval: 16 }, { oval: 19 }], text: 'After distilling, buy a token costing up to the shown value and put it in your bag. Space 1 gives 1 rat movement instead.' },
  { id: 'titan', name: 'Titanitis', ladder: [{}, { vp: 1 }, { oval: 1 }, { vp: 2 }, { oval: 2 }, { rat: 1, vp: 1 }, { vp: 3 }, { oval: 3 }, { oval: 4 }, { vp: 5 }, { oval: 5 }], text: 'After distilling, take the shown bonus: 1 ruby · pumpkin 1 · skull 1 · 2 rubies · mandrake 1 and 3 VP.' },
];
export const TITAN_BONUS: Record<number, { rubies?: number; token?: [Color, number]; vp?: number }> = {
  1: { rubies: 1 }, 2: { token: ['orange', 1] }, 3: { token: ['blue', 1] }, 4: { rubies: 2 }, 5: { token: ['yellow', 1], vp: 3 },
};

// ---------- Fortune teller cards ----------
export type FortuneKind = 'now' | 'round';
export interface Fortune { id: string; name: string; kind: FortuneKind; text: string; deck: 'base' | 'witches' | 'alchemists' }
/** AUDIT: the printed deck was not available; this deck is reconstructed in the same spirit. */
export const FORTUNES: Fortune[] = [
  { id: 'choices', deck: 'base', kind: 'now', name: 'Choices, Choices', text: 'Everyone chooses: take a moth 1, OR any 2-value token, OR 3 rubies.' },
  { id: 'lucky-roll', deck: 'base', kind: 'now', name: 'Lucky Roll', text: 'Everyone rolls the bonus die once.' },
  { id: 'ruby-rain', deck: 'base', kind: 'now', name: 'Ruby Rain', text: 'Everyone takes 1 ruby.' },
  { id: 'underdog', deck: 'base', kind: 'now', name: 'Underdog', text: 'The player(s) with the fewest victory points move their droplet 1 space.' },
  { id: 'sweep', deck: 'base', kind: 'now', name: 'Sweep the Cellar', text: 'Everyone may remove one white 1 from their bag for the rest of the game.' },
  { id: 'head-start', deck: 'base', kind: 'now', name: 'Head Start', text: 'Everyone moves their droplet 1 space.' },
  { id: 'patch', deck: 'base', kind: 'now', name: 'Pumpkin Patch', text: 'Everyone takes a pumpkin 1 into their bag.' },
  { id: 'market', deck: 'base', kind: 'now', name: 'Midnight Market', text: 'Everyone chooses: score 2 VP, OR take 1 ruby and refill your flask.' },
  { id: 'fair-share', deck: 'base', kind: 'now', name: 'Fair Share', text: 'The player(s) with the fewest rubies take 2 rubies.' },
  { id: 'fresh-flask', deck: 'base', kind: 'now', name: 'Fresh Flask', text: 'Everyone refills their flask.' },
  { id: 'gift-spider', deck: 'base', kind: 'now', name: 'Spider Silk', text: 'Everyone takes a spider 1 into their bag.' },
  { id: 'leaders-tax', deck: 'base', kind: 'now', name: 'Leader\'s Tax', text: 'The player(s) in the lead give up 1 ruby (if they have one); everyone else scores 1 VP.' },
  { id: 'steady', deck: 'base', kind: 'round', name: 'Steady Hands', text: 'This round your explosion limit is 1 higher.' },
  { id: 'pumpkin-season', deck: 'base', kind: 'round', name: 'Pumpkin Season', text: 'This round, buying a pumpkin gives you a second one for free.' },
  { id: 'second-wind', deck: 'base', kind: 'round', name: 'Second Wind', text: 'This round you may return the first white you draw to your bag without using your flask.' },
  { id: 'bargain', deck: 'base', kind: 'round', name: 'Bargain Day', text: 'This round every token costs 2 less (minimum 1).' },
  { id: 'ruby-fever', deck: 'base', kind: 'round', name: 'Ruby Fever', text: 'This round a ruby on your final space gives 2 rubies.' },
  { id: 'rat-race', deck: 'base', kind: 'round', name: 'Rat Race', text: 'Rats move one extra space at the end of this round (not for the leader).' },
  { id: 'golden-ladle', deck: 'base', kind: 'round', name: 'Golden Ladle', text: 'This round the bonus die winner rolls twice.' },
  { id: 'quick-start', deck: 'base', kind: 'round', name: 'Quick Start', text: 'This round your first token moves 1 extra space.' },
  { id: 'soft-landing', deck: 'base', kind: 'round', name: 'Soft Landing', text: 'This round, exploded players also score 2 VP.' },
  { id: 'brave', deck: 'base', kind: 'round', name: 'Brave Brewers', text: 'This round, players who did not explode take 1 ruby.' },
  { id: 'variety', deck: 'base', kind: 'round', name: 'Spice of Life', text: 'While scoring this round, score 1 VP for every 2 different non-white colors in your cauldron.' },
  { id: 'moon', deck: 'base', kind: 'round', name: 'Mandrake Moon', text: 'This round mandrakes cost 3 less (once they are available).' },
  { id: 'witch-market', deck: 'witches', kind: 'now', name: 'Witch Market', text: 'You may spend an unused witch penny to take any token from the supply.' },
  { id: 'hex-tax', deck: 'witches', kind: 'now', name: 'Penny Pinch', text: 'You may discard an unused witch penny for 4 victory points.' },
  { id: 'brimming', deck: 'witches', kind: 'round', name: 'Brimming Bowl', text: 'This round, overflow bowl tokens score their full value instead of half.' },
  { id: 'essence-pump', deck: 'alchemists', kind: 'round', name: 'Essence Pump', text: 'This round, after distilling, move your essence forward by the value of your last placed token (max 3).' },
  { id: 'cauldron-explosion', deck: 'alchemists', kind: 'round', name: 'Cauldron Explosion', text: 'This round, exploding gives you +2 essence when distilling.' },
  { id: 'distilled', deck: 'alchemists', kind: 'now', name: 'Distilled Luck', text: 'Everyone gains 1 ruby per patient bonus space they reached last round (max 2).' },
];

export const PLAYER_COLORS = [
  { id: 'red', name: 'Ruby', hex: '#ef4a5a' },
  { id: 'blue', name: 'Sapphire', hex: '#3d7bf0' },
  { id: 'green', name: 'Emerald', hex: '#2fb36b' },
  { id: 'yellow', name: 'Amber', hex: '#f2b72e' },
  { id: 'purple', name: 'Amethyst', hex: '#9b5cf0' },
  { id: 'teal', name: 'Lagoon', hex: '#15b5b0' },
  { id: 'pink', name: 'Rose', hex: '#ff6fb1' },
  { id: 'slate', name: 'Slate', hex: '#5f6b85' },
] as const;
export const MAX_PLAYERS = 8;
export const ROUNDS = 9;
