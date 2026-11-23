export const EFFECTS = Object.freeze(['king', 'move', 'place-own', 'score-region', 'score-value', 'move-grande', 'revelation', 'recover-power', 'scoring-tile', 'withdrawal', 'coup', 'veto', 'rivalries']);
export const CAPABILITIES = Object.freeze({ players: [3, 4, 5], shortGame: true, mergeStacks: true, twoPlayerDummy: false, expansions: [] });
const integer = (v, min = 0) => Number.isInteger(v) && v >= min;
const require = (v, message) => { if (!v) throw new Error(message); };

export function validatePack(pack) {
  require(pack && typeof pack === 'object', 'Missing content pack: the supplied rulebook does not reproduce the complete base deck and power recruitment table. Supply verified content or explicitly use createScenarioPack().');
  require(pack.mode === 'scenario' || pack.mode === 'base', 'Pack mode must be base or scenario');
  require(typeof pack.provenance === 'string' && pack.provenance.trim(), 'Content provenance is required');
  require(Array.isArray(pack.regions) && pack.regions.length === 9, 'Nine regions in scoring order are required');
  const ids = pack.regions.map(r => r.id);
  require(ids.every(id => typeof id === 'string' && id !== 'castillo') && new Set(ids).size === 9, 'Region IDs must be unique');
  for (const r of pack.regions) {
    require(Array.isArray(r.scores) && r.scores.length === 3 && r.scores.every(v => integer(v)), 'Each region needs three scoring values');
    require(Array.isArray(r.neighbors) && new Set(r.neighbors).size === r.neighbors.length && r.neighbors.every(id => id !== r.id && ids.includes(id)), 'Invalid region neighbors');
    require(r.neighbors.every(id => pack.regions.find(x => x.id === id).neighbors.includes(r.id)), 'Region adjacency must be symmetric');
  }
  require(Array.isArray(pack.castilloScores) && pack.castilloScores.length === 3 && pack.castilloScores.every(v => integer(v)), 'Castillo scores required');
  require(Array.isArray(pack.scoringTiles) && pack.scoringTiles.length === 2 && pack.scoringTiles.every(t => Array.isArray(t) && t.length === 3 && t.every(v => integer(v))), 'Two scoring tiles required');
  require(pack.recruitment && Array.from({ length: 13 }, (_, i) => i + 1).every(v => integer(pack.recruitment[v])), 'Recruitment limits for all power values 1-13 are required');
  require(pack.recruitment[9] === 2, 'Power 9 recruits 2 Caballeros (rulebook p5)');
  require(pack.recruitment[12] === 0 && pack.recruitment[13] === 0, 'Power 12 and 13 recruit no Caballeros (rulebook p5)');
  require(Array.isArray(pack.stacks) && pack.stacks.length === 5 && pack.stacks.every((s, i) => Array.isArray(s) && s.length === (i === 4 ? 1 : 10)), 'Base pack requires stacks of 10,10,10,10,1 cards');
  const cards = pack.stacks.flat();
  require(cards.every(c => typeof c.id === 'string') && new Set(cards.map(c => c.id)).size === cards.length, 'Unique action card IDs required');
  for (const c of cards) {
    require(integer(c.placements), 'Placement limits must be nonnegative integers');
    const e = c.effect;
    require(e && EFFECTS.includes(e.kind), `Unsupported card effect: ${e?.kind}`);
    if (['move', 'place-own', 'withdrawal'].includes(e.kind)) require(integer(e.max), 'Movement and withdrawal effects need max');
    if (e.kind === 'move') {
      require(['own', 'opposing', 'any'].includes(e.owner), 'Move owner must be own, opposing, or any');
      require(e.maxOwn === undefined || integer(e.maxOwn), 'Invalid own movement quota');
      require(e.maxOpposing === undefined || integer(e.maxOpposing), 'Invalid opposing movement quota');
      require(e.source === undefined || e.source === 'one', 'Unsupported move source constraint');
      require(e.destination === undefined || e.destination === 'one', 'Unsupported move destination constraint');
    }
    if (e.kind === 'score-value') require(integer(e.value), 'Score-value requires a value');
    if (e.kind === 'place-own') require(e.max === 2, 'Supported place-own effect is Militia, up to 2');
  }
  require(pack.stacks[4][0].effect.kind === 'king' && pack.stacks[4][0].placements === 5, 'Fifth stack must contain the reusable king card with 5 placements');
  return pack;
}

export function createScenarioPack() {
  const regionIds = Array.from({ length: 9 }, (_, i) => `region-${i + 1}`);
  const pack = {
    mode: 'scenario', provenance: 'Synthetic deterministic test fixture. Not the official board, recruitment table, or action deck.',
    regions: regionIds.map((id, i) => ({ id, sourceName: `Scenario region ${i + 1}`, scores: [5, 3, 1], neighbors: [regionIds[(i + 8) % 9], regionIds[(i + 1) % 9]] })),
    castilloScores: [5, 3, 1], scoringTiles: [[4, 0, 0], [8, 4, 0]],
    recruitment: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [i + 1, i + 1 >= 12 ? 0 : 2])),
    stacks: Array.from({ length: 5 }, (_, i) => Array.from({ length: i === 4 ? 1 : 10 }, (_, j) => ({ id: i === 4 ? 'your-majesty' : `scenario-${i + 1}-${j + 1}`, sourceName: 'Scenario card', placements: i + 1, effect: i === 4 ? { kind: 'king' } : { kind: 'score-region' } })))
  };
  return validatePack(pack);
}
