const integer = (v, min = 0) => Number.isInteger(v) && v >= min;
const require = (v, message) => { if (!v) throw new Error(message); };
const optional = (v, test) => v === undefined || test(v);

const EFFECT_SCHEMAS = {
  king: e => optional(e.adjacent, v => v === true),
  move: e => ['own', 'opposing', 'any'].includes(e.owner) && optional(e.max, v => integer(v, 1)) && optional(e.maxOwn, integer) && optional(e.maxOpposing, integer) && optional(e.source, v => v === 'one'),
  'place-own': e => integer(e.max, 1),
  either: e => Array.isArray(e.options) && e.options.length >= 2 && e.options.every(o => o?.kind !== 'either' && validEffect(o)),
  veto: () => true,
  decay: e => e.count === 'all' || integer(e.count, 1),
  'return-each': () => true,
  withdrawal: e => integer(e.max, 1),
  'secret-withdrawal': e => integer(e.min, 1) && (e.count === 'all' || integer(e.count, 1)),
  'score-region': () => true,
  'score-tier': e => Array.isArray(e.values) && e.values.length > 0 && e.values.every(v => integer(v, 1)),
  'score-castillo': () => true,
  'score-first-only': () => true,
  'score-extreme': e => ['most', 'least'].includes(e.which),
  'scoring-tile': () => true,
  'recover-power': () => true,
  'court-gain': e => integer(e.count, 1),
  'move-grande': () => true,
  'secret-scoring': () => true,
  eviction: () => true,
};
export const EFFECTS = Object.freeze(Object.keys(EFFECT_SCHEMAS));
export const CAPABILITIES = Object.freeze({ players: [3, 4, 5], shortGame: true, mergeStacks: true, twoPlayerDummy: false, expansions: [] });

function validEffect(e) {
  return Boolean(e && Object.hasOwn(EFFECT_SCHEMAS, e.kind) && EFFECT_SCHEMAS[e.kind](e));
}

export function validatePack(pack) {
  require(pack && typeof pack === 'object', 'Missing content pack');
  require(pack.mode === 'scenario' || pack.mode === 'base', 'Pack mode must be base or scenario');
  require(typeof pack.provenance === 'string' && pack.provenance.trim(), 'Content provenance is required');
  require(Array.isArray(pack.regions) && pack.regions.length === 9, 'Nine regions in scoring order are required');
  const ids = pack.regions.map(r => r.id);
  require(ids.every(id => typeof id === 'string' && id !== 'castillo') && new Set(ids).size === 9, 'Region IDs must be unique');
  for (const r of pack.regions) {
    require(typeof r.name === 'string' && r.name, 'Each region needs a display name');
    require(Array.isArray(r.scores) && r.scores.length === 3 && r.scores.every(v => integer(v)), 'Each region needs three scoring values');
    require(Array.isArray(r.neighbors) && new Set(r.neighbors).size === r.neighbors.length && r.neighbors.every(id => id !== r.id && ids.includes(id)), 'Invalid region neighbors');
    require(r.neighbors.every(id => pack.regions.find(x => x.id === id).neighbors.includes(r.id)), 'Region adjacency must be symmetric');
  }
  require(Array.isArray(pack.castilloScores) && pack.castilloScores.length === 3 && pack.castilloScores.every(v => integer(v)), 'Castillo scores required');
  require(Array.isArray(pack.scoringTiles) && pack.scoringTiles.length === 2 && pack.scoringTiles.every(t => Array.isArray(t) && t.length === 3 && t.every(v => integer(v))), 'Two scoring tiles required');
  require(pack.recruitment && Array.from({ length: 13 }, (_, i) => i + 1).every(v => integer(pack.recruitment[v])), 'Recruitment limits for all power values 1-13 are required');
  require(pack.recruitment[9] === 2, 'Power 9 recruits 2 Caballeros (rulebook p5)');
  require(pack.recruitment[12] === 0 && pack.recruitment[13] === 0, 'Power 12 and 13 recruit no Caballeros (rulebook p5)');
  require(Array.isArray(pack.stacks) && pack.stacks.length === 5 && pack.stacks.every((s, i) => Array.isArray(s) && (i === 4 ? s.length === 1 : [10, 11].includes(s.length))), 'Stacks 1-4 need 10 or 11 cards and stack 5 holds only the King card');
  const cards = pack.stacks.flat();
  require(cards.every(c => typeof c.id === 'string' && c.id) && new Set(cards.map(c => c.id)).size === cards.length, 'Unique action card IDs required');
  for (const c of cards) {
    require(integer(c.placements), 'Placement limits must be nonnegative integers');
    require(validEffect(c.effect), `Unsupported or malformed card effect: ${c.effect?.kind}`);
  }
  const king = pack.stacks[4][0];
  require(king.effect.kind === 'king' && !king.effect.adjacent && king.placements === 5 && king.reusable === true, 'Fifth stack must hold the reusable King card with 5 placements');
  require(cards.every(c => c === king || !c.reusable), 'Only the King card is reusable');
  return pack;
}

export function createScenarioPack() {
  const regionIds = Array.from({ length: 9 }, (_, i) => `region-${i + 1}`);
  const pack = {
    mode: 'scenario', provenance: 'Synthetic deterministic test fixture on a ring map. Not the real board or deck.',
    regions: regionIds.map((id, i) => ({ id, name: `Scenario region ${i + 1}`, scores: [5, 3, 1], neighbors: [regionIds[(i + 8) % 9], regionIds[(i + 1) % 9]] })),
    castilloScores: [5, 3, 1], scoringTiles: [[8, 4, 0], [4, 0, 0]],
    recruitment: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [i + 1, i + 1 >= 12 ? 0 : 2])),
    stacks: Array.from({ length: 5 }, (_, i) => Array.from({ length: i === 4 ? 1 : 10 }, (_, j) => i === 4
      ? { id: 'kings-card', name: "King's Card", text: 'Move the King to any region.', placements: 5, reusable: true, effect: { kind: 'king' } }
      : { id: `scenario-${i + 1}-${j + 1}`, name: 'Scenario card', text: 'Score a chosen region.', placements: i + 1, effect: { kind: 'score-region' } }))
  };
  return validatePack(pack);
}
