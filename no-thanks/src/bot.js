// No Thanks!: bot brain. Reads only what a seated player sees: the card, the pot, its own chips and every player's taken cards.
import { cardPoints } from "./engine.js";

export const ERR_RATE = { normal: 0.22, hard: 0.03 };

export const botToMove = (s) => s.phase === "play" && !!s.players[s.turn]?.bot;

// Points gained by taking now: new card points minus the chips on it. Negative is a bargain.
function takeCost(p, card, pot) {
  return cardPoints([...p.cards, card]) - cardPoints(p.cards) - pot;
}

// A bot short of chips can no longer afford to wait, so it accepts a worse card the fewer chips it holds.
function bestAction(s, p) {
  if (p.chips === 0) return "take";
  const cost = takeCost(p, s.card, s.pot);
  if (cost <= 0) return "take";
  const tolerance = p.chips >= 8 ? 0 : p.chips >= 5 ? 2 : p.chips >= 3 ? 5 : 9;
  return cost <= tolerance ? "take" : "pass";
}

export function botMove(s, seat, rng = Math.random) {
  const p = s.players[seat], best = bestAction(s, p);
  const legal = p.chips > 0 ? ["pass", "take"] : ["take"];
  const wrong = legal.filter((t) => t !== best);
  const type = wrong.length && rng() < ERR_RATE[p.level] ? wrong[0] : best;
  return { type };
}
