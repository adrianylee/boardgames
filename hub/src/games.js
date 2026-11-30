import list from "../public/games.json" with { type: "json" };

// "3–7" -> [3, 7], "2" -> [2, 2], "2+" -> [2, Infinity]. Same rule as the shelf's player filter.
export function seats(p) {
  const n = String(p).match(/\d+/g)?.map(Number) ?? [];
  if (!n.length) return [1, Infinity];
  return [n[0], /\+\s*$/.test(p) ? Infinity : n[1] ?? n[0]];
}

// A lobby of n people can play a game when n fits under its maximum and either meets its minimum or bots fill the rest.
export function fits(g, n) {
  const [min, max] = seats(g.players);
  return n >= 1 && n <= max && (n >= min || !!g.bots);
}

export const GAMES = new Map(list.map((g) => [g.id, g]));
