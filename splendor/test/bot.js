// The greedy test player shared by the room tests and the socket end-to-end run.
const COLORS = ['black', 'white', 'red', 'blue', 'green'];
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// A greedy player that sees only its own frame: buy the best card it can, else take what its cheapest target needs.
export function choose(S, rng = Math.random, blindRate = 0) {
  const g = S.game, me = g.players.find((p) => p.seat === S.you);
  if (S.returnNeed) {
    const tokens = { black: 0, white: 0, red: 0, blue: 0, green: 0, gold: 0 }, left = { ...me.tokens };
    for (let k = 0; k < S.returnNeed; k++) {
      const c = [...COLORS].sort((a, b) => left[b] - left[a])[0];
      const pick = left[c] > 0 ? c : 'gold';
      left[pick]--; tokens[pick]++;
    }
    return { type: 'returnTokens', tokens };
  }
  const legal = S.legal;
  if (!legal.length) return null;
  if (legal[0].type === 'chooseNoble') return legal[0];
  const def = (id) => g.cards[id];
  const bonus = Object.fromEntries(COLORS.map((c) => [c, me.purchased.filter((id) => def(id).bonus === c).length]));
  const buys = legal.filter((a) => a.type === 'buy');
  if (buys.length) return buys.sort((a, b) => def(b.cardId).points - def(a.cardId).points || rng() - 0.5)[0];
  const blind = legal.filter((a) => a.type === 'reserve' && a.tier);
  if (blind.length && me.reserved.length < 2 && rng() < blindRate) return blind[Math.floor(rng() * blind.length)];
  const targets = [...Object.values(g.market).flat().filter(Boolean), ...me.reserved.filter((r) => typeof r === 'string')];
  const need = (id) => Object.fromEntries(COLORS.map((c) => [c, Math.max(0, def(id).cost[c] - bonus[c] - me.tokens[c])]));
  const target = targets.sort((a, b) => sum(need(a)) - def(a).points - (sum(need(b)) - def(b).points))[0];
  const want = target ? need(target) : {};
  const takes = legal.filter((a) => a.type === 'take' || a.type === 'takeDouble');
  if (takes.length) {
    const score = (a) => (a.type === 'take' ? a.colors.reduce((s, c) => s + (want[c] > 0 ? 1 : 0.2), 0) : want[a.color] >= 2 ? 2.2 : 0.1) + rng() * 0.1;
    return takes.sort((a, b) => score(b) - score(a))[0];
  }
  return legal.find((a) => a.type === 'reserve') ?? legal[0];
}
