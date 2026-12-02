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

// A game's settings come from its party.json (copied in by scripts/game-options.mjs) and are changed on the game's own
// setup screen. The ticket carries the defaults, so a table that never shows its setup screen still starts configured.
export const defaultOptions = (g) => Object.fromEntries((g.options ?? []).map((o) => [o.key, o.default]));

// Each seat's default picks. A unique pick (a colour) goes to the seats in roster order.
export function defaultCosmetics(g, pids) {
  const out = Object.fromEntries(pids.map((p) => [p, {}]));
  for (const c of g.cosmetics ?? []) pids.forEach((p, i) => { out[p][c.key] = ((c.unique && c.choices[i]) || c.choices[0]).value; });
  return out;
}
