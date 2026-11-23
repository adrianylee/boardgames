export const RESOURCES = ['wood', 'stone', 'clay', 'gold', 'marble', 'silver'];
export const SKILLS = ['carpentry', 'tiling', 'masonry'];
export const OPEN_LOCATIONS = ['forest', 'quarry', 'mines', 'silversmith', 'storehouse', 'workshop', 'town-centre', 'tax-stand', 'guardhouse'];
export const VIRTUE_POINTS = [-9, -8, -7, -5, -3, -1, 0, 0, 0, 0, 1, 2, 3, 5, 7];
export const INITIAL_LARGE_MARKET = { marble: 2, stone: 1, wood: 1 };
export const CATHEDRAL = [
  { cost: { gold: 1 }, capacity: 5, points: 2 },
  { mixed: 4, capacity: 4, points: 4 },
  { cost: { marble: 1 }, capacity: 3, points: 7 },
  { mixed: 8, capacity: 2, points: 12 },
  { cost: { gold: 2, marble: 2 }, capacity: 1, points: 20 },
];
export const GUILD_ROWS = { 2: [4, 3, 3, 3], 3: [4, 4, 4, 4], 4: [5, 5, 5, 5], 5: [6, 6, 6, 6] };
export const PROFILES = {
  ada: { prison: 0, silver: 0, virtue: 11, resources: { gold: 1 }, extraCards: 1, taxDiscount: 1 },
  bertha: { prison: 0, silver: 3, virtue: 8, extraCards: 1, imprisonBonus: 2 },
  caroline: { prison: 8, silver: 10, virtue: 3, resources: { marble: 1 }, debts: 1, marketDraw: 1 },
  clovis: { prison: 0, silver: 1, virtue: 10, resources: { marble: 1, clay: 1 }, buildDraw: 1 },
  emma: { prison: 14, silver: 11, virtue: 0, resources: { gold: 1, marble: 1 }, debtGain: { silver: 1, clay: 1 } },
  fara: { prison: 2, silver: 5, virtue: 6, resources: { stone: 1, wood: 1 }, resetRelease: 1 },
  frederick: { prison: 0, silver: 4, virtue: 7, resources: { stone: 1 }, freeCathedralCard: true },
  guntram: { prison: 12, silver: 9, virtue: 0, resources: { gold: 2 }, debts: 1, virtueSilver: true },
  rudolf: { prison: 0, silver: 3, virtue: 9, resources: { wood: 1 }, hireDiscount: 1, apprenticeLimit: 6 },
  therese: { prison: 4, silver: 5, virtue: 5, extraCards: 1, interchangeablePrecious: true },
};
export function requireRule(condition, message) { if (!condition) throw new Error(message); }
export function integer(value, min = 0) { return Number.isSafeInteger(value) && value >= min; }
export function validateResources(value) {
  requireRule(value && typeof value === 'object' && !Array.isArray(value), 'Resource map required');
  for (const [key, n] of Object.entries(value)) requireRule(RESOURCES.includes(key) && integer(n), `Invalid resource ${key}`);
}
const METRICS = [...RESOURCES, 'buildings', 'paid-debts', 'unpaid-debts', 'captured-workers', 'cathedral-level', 'basic-resources', 'skill-sets', ...SKILLS.map(s => `skill:${s}`)];
const EVENTS = ['build', 'cathedral', 'gain-marble', 'gain-debt', 'pay-debt', 'imprison', 'reset', ...OPEN_LOCATIONS.map(x => `place:${x}`), 'place:black-market', 'place:guildhall'];
export function validateEffects(effects) {
  requireRule(Array.isArray(effects), 'Effect list required');
  for (const e of effects) {
    requireRule(e && typeof e === 'object', 'Invalid effect');
    const fields = { gain: ['resources'], virtue: ['amount'], debt: ['amount'], draw: ['amount'], 'destroy-debt': ['amount'], 'pay-debt': ['amount'], 'release-prison': ['amount'], capture: ['amount'], 'release-captured': [], imprison: [], hire: [], reward: [], 'discard-apprentice': [], library: [], guildhall: [], place: ['location'], choice: ['options'], 'choose-resource': ['options'], score: ['metric', 'divisor', 'multiplier'], 'virtue-metric': ['metric', 'divisor', 'multiplier'], majority: ['metric', 'amount', 'reward'] };
    requireRule(Object.hasOwn(fields, e.kind), 'Unsupported effect ' + e.kind);
    requireRule(Object.keys(e).every(k => ['kind', 'condition', 'optional', 'target', ...(fields[e.kind] ?? [])].includes(k)), 'Unsupported effect field');
    requireRule(e.optional === undefined || (typeof e.optional === 'boolean' && ['hire', 'release-prison', 'destroy-debt'].includes(e.kind)), 'Unsupported optional effect');
    requireRule(e.condition === undefined || ['no-prison', 'prison-at-least-three'].includes(e.condition), 'Unsupported condition');
    requireRule(e.target === undefined || e.target === 'all', 'Unsupported effect target');
    if (e.target === 'all') requireRule(['gain', 'virtue', 'draw', 'release-prison'].includes(e.kind) && !e.optional, 'Only automatic effects may target all players');
    if (e.kind === 'choice') { requireRule(Array.isArray(e.options) && e.options.length > 0, 'Choice branches required'); e.options.forEach(validateEffects); }
    else if (e.kind === 'place') requireRule(OPEN_LOCATIONS.includes(e.location), 'Extra placement must name an open location');
    else if (e.kind === 'gain') validateResources(e.resources);
    else if (e.kind === 'virtue') requireRule(Number.isSafeInteger(e.amount), 'Invalid virtue effect');
    else if (['debt', 'draw', 'destroy-debt', 'pay-debt', 'release-prison', 'capture'].includes(e.kind)) requireRule(integer(e.amount, 1), 'Invalid effect amount');
    else if (['release-captured', 'imprison', 'hire', 'reward', 'discard-apprentice', 'library', 'guildhall'].includes(e.kind)) {}
    else if (e.kind === 'choose-resource') {
      requireRule(Array.isArray(e.options) && e.options.length > 0, 'Resource options required');
      e.options.forEach(validateResources);
    } else if (['score', 'virtue-metric', 'majority'].includes(e.kind)) {
      requireRule(METRICS.includes(e.metric), 'Unsupported metric');
      if (e.kind === 'majority') requireRule(integer(e.amount) && ['points', 'virtue'].includes(e.reward), 'Invalid majority effect');
      else requireRule(integer(e.divisor, 1) && (e.multiplier === undefined || Number.isSafeInteger(e.multiplier)), 'Invalid metric effect');
    } else throw new Error(`Unsupported effect ${e.kind}`);
  }
}
export function validatePack(pack) {
  requireRule(pack && typeof pack === 'object', 'Missing content pack. Supplied PDFs omit full card faces; provide verified cards or an explicit scenario pack.');
  for (const key of ['buildings', 'apprentices', 'markets', 'rewards']) requireRule(Array.isArray(pack[key]), `Missing ${key}`);
  if (pack.scenario !== true) {
    for (const [key, n] of Object.entries({ buildings: 40, apprentices: 40, markets: 10, rewards: 11 })) requireRule(pack[key].length === n, `Incomplete standard content: ${key} requires ${n} verified card faces`);
  }
  const ids = new Set();
  for (const card of [...pack.buildings, ...pack.apprentices, ...pack.markets, ...pack.rewards]) {
    requireRule(typeof card.id === 'string' && card.id.length > 0 && !ids.has(card.id), 'Card IDs must be globally unique'); ids.add(card.id);
  }
  requireRule(pack.buildings.length >= 8 && pack.apprentices.length >= 8 && pack.markets.length >= 2, 'Scenario requires at least 8 buildings, 8 apprentices, and 2 market cards');
  for (const c of pack.buildings) {
    validateResources(c.cost);
    requireRule(Array.isArray(c.skills) && c.skills.every(x => SKILLS.includes(x)), 'Missing or invalid building skills');
    requireRule(Number.isSafeInteger(c.virtue) && integer(c.points), 'Missing printed building values');
    validateEffects(c.effects); validateEffects(c.endEffects);
    requireRule(c.endEffects.every(e => ['virtue', 'score', 'virtue-metric', 'majority', 'release-prison'].includes(e.kind)), 'Unsupported endgame effect');
  }
  const mods = ['workers', 'hireDiscount', 'captureDiscount', 'guardhouseDiscount', 'marketDiscount', 'taxVirtueReduction', 'marketVirtueReduction'];
  for (const c of pack.apprentices) {
    requireRule(Array.isArray(c.skills) && c.skills.every(x => SKILLS.includes(x)) && Number.isSafeInteger(c.virtue), 'Missing apprentice printed values');
    requireRule(c.modifiers && c.triggers && Array.isArray(c.trades), 'Missing apprentice abilities');
    for (const [k, n] of Object.entries(c.modifiers)) {
      requireRule(mods.includes(k), `Unsupported modifier ${k}`);
      if (k === 'workers') { requireRule(n && typeof n === 'object' && !Array.isArray(n), 'Worker modifiers must be a map'); for (const [l, amount] of Object.entries(n)) requireRule(OPEN_LOCATIONS.includes(l) && integer(amount), 'Invalid worker modifier'); }
      else requireRule(integer(n), 'Invalid modifier');
    }
    for (const [event, effects] of Object.entries(c.triggers)) {
      requireRule(EVENTS.includes(event), `Unsupported trigger ${event}`); validateEffects(effects);
      requireRule(effects.every(e => ['gain', 'virtue', 'debt', 'draw', 'release-prison'].includes(e.kind)), 'Triggers may only have automatic effects');
      requireRule(!(event === 'gain-marble' && effects.some(e => e.kind === 'gain' && e.resources.marble)), 'Recursive marble trigger');
      requireRule(!(event === 'gain-debt' && effects.some(e => e.kind === 'debt' || (e.kind === 'virtue' && e.amount < 0))), 'Recursive debt trigger');
    }
    for (const t of c.trades) { requireRule(typeof t.id === 'string', 'Trade ID required'); validateResources(t.cost); validateResources(t.gain); requireRule(Number.isSafeInteger(t.virtue), 'Trade virtue required'); }
  }
  if (pack.initialLargeMarket !== undefined) { validateResources(pack.initialLargeMarket); requireRule(pack.scenario === true, 'Standard pack cannot override the printed initial market'); }
  for (const c of pack.markets) { validateResources(c.small); validateResources(c.large); }
  for (const c of pack.rewards) { validateEffects(c.effects); requireRule(c.effects.every(e => ['gain', 'virtue', 'debt', 'draw', 'release-prison'].includes(e.kind) && !e.optional), 'Reward cards require automatic effects'); }
  return pack;
}
