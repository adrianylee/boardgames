export const RANK_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Royal flush'];
export function compareScores(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference) return Math.sign(difference);
  }
  return 0;
}
function score(cards) {
  const counts = new Map();
  for (const card of cards) counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const values = cards.map(card => card.rank).sort((a, b) => b - a);
  const distinct = [...new Set(values)];
  const flush = cards.length === 5 && cards[0].suit !== null && cards.every(card => card.suit === cards[0].suit);
  let straight = 0;
  if (distinct.length === 5) {
    if (distinct[0] - distinct[4] === 4) straight = distinct[0];
    else if (distinct.join(',') === '14,5,4,3,2') straight = 5;
  }
  if (flush && straight) return [straight === 14 ? 9 : 8, straight];
  if (groups[0][1] >= 4) return [7, groups[0][0], values.find(v => v !== groups[0][0]) ?? groups[0][0]];
  if (groups[0][1] === 3 && groups[1]?.[1] === 2) return [6, groups[0][0], groups[1][0]];
  if (flush) return [5, ...values];
  if (straight) return [4, straight];
  if (groups[0][1] === 3) return [3, groups[0][0], ...values.filter(v => v !== groups[0][0])];
  if (groups[0][1] === 2 && groups[1]?.[1] === 2) return [2, Math.max(groups[0][0], groups[1][0]), Math.min(groups[0][0], groups[1][0]), ...values.filter(v => v !== groups[0][0] && v !== groups[1][0])];
  if (groups[0][1] === 2) return [1, groups[0][0], ...values.filter(v => v !== groups[0][0])];
  return [0, ...values];
}
function choose(items, size, callback, start = 0, selected = []) {
  if (selected.length === size) { callback(selected); return; }
  for (let i = start; i <= items.length - (size - selected.length); i++) choose(items, size, callback, i + 1, [...selected, items[i]]);
}
// A position is an array of alternative cards (a community Joker stack); a hand uses at most one card from each.
// Without `exact` the best five come from anywhere. With exact = [fromPocket, fromCommunity] (Omaha) the hand
// takes exactly that many from each side, or as many as exist while the table is still filling.
export function evaluateHand(pocket, community = [], exact = null) {
  let best = null;
  const own = pocket.map(card => [card]);
  const groups = exact
    ? [[own, Math.min(exact[0], own.length)], [community, Math.min(exact[1], community.length)]]
    : [[[...own, ...community], Math.min(5, own.length + community.length)]];
  function alternatives(positions, index, hand) {
    if (index === positions.length) {
      const value = score(hand);
      if (!best || compareScores(value, best.score) > 0) best = {score: value, cards: [...hand], rank: RANK_NAMES[value[0]]};
      return;
    }
    for (const card of positions[index]) alternatives(positions, index + 1, [...hand, card]);
  }
  function pick(group, chosen) {
    if (group === groups.length) { if (chosen.length) alternatives(chosen, 0, []); return; }
    const [positions, size] = groups[group];
    choose(positions, size, selected => pick(group + 1, [...chosen, ...selected]));
  }
  pick(0, []);
  return best ?? {score: [0], cards: [], rank: RANK_NAMES[0]};
}
export function compareHands(a, b, muscleA = false, muscleB = false) {
  if (a.score[0] !== b.score[0]) return Math.sign(a.score[0] - b.score[0]);
  if (muscleA !== muscleB) return muscleA ? 1 : -1;
  return compareScores(a.score, b.score);
}
