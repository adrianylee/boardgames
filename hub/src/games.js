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

// Lobby settings. A game declares host options and per-player picks in its own party.json, copied here by
// scripts/game-options.mjs: options [{ key, label, type: "toggle" | "choice" | "number", default, choices, min, max }]
// and cosmetics [{ key, label, type: "choice", choices, unique }]. Values from the lobby are checked against them.
export function validValue(o, v) {
  if (o.type === "toggle") return typeof v === "boolean";
  if (o.type === "number") return Number.isFinite(v) && v >= (o.min ?? -Infinity) && v <= (o.max ?? Infinity);
  if (o.type === "choice") return o.choices.some((c) => c.value === v);
  return false;
}
// Every option with the host's valid choice or its default. An option hidden by "when" takes its default, since a
// setting nobody can see must not change the game.
export function resolveOptions(g, raw = {}) {
  const out = {};
  for (const o of g?.options ?? []) out[o.key] = validValue(o, raw[o.key]) ? raw[o.key] : o.default;
  for (const o of g?.options ?? []) if (o.when && !Object.entries(o.when).every(([k, v]) => out[k] === v)) out[o.key] = o.default;
  return out;
}
// Each member's picks, filled with defaults; a unique pick (a colour) goes to whoever chose it first, and anyone
// without one gets the next free choice in order.
export function resolveCosmetics(g, members) {
  const out = new Map(members.map((m) => [m.pid, {}]));
  for (const c of g?.cosmetics ?? []) {
    const taken = new Set();
    for (const m of members) {
      const v = m.picks?.[c.key];
      if (validValue(c, v) && !(c.unique && taken.has(v))) { out.get(m.pid)[c.key] = v; taken.add(v); }
    }
    for (const m of members) {
      if (c.key in out.get(m.pid)) continue;
      const free = c.choices.find((x) => !c.unique || !taken.has(x.value)) ?? c.choices[0];
      out.get(m.pid)[c.key] = free.value; taken.add(free.value);
    }
  }
  return out;
}

// A choice (or a toggle when on) may only suit some table sizes: { minPlayers, maxPlayers } on the choice or toggle.
// Returns the first chosen setting this many players can't use, as a sentence, or null.
export function optionsMisfit(g, options, n) {
  for (const o of g?.options ?? []) {
    const v = options[o.key], rule = o.type === "choice" ? o.choices.find((c) => c.value === v) : o.type === "toggle" && v ? o : null;
    if (!rule) continue;
    const name = o.type === "choice" ? `${o.label}: ${rule.label}` : o.label;
    if (rule.minPlayers && n < rule.minPlayers) return `${name} needs at least ${rule.minPlayers} players (bots count), and the lobby has ${n}.`;
    if (rule.maxPlayers && n > rule.maxPlayers) return `${name} is for at most ${rule.maxPlayers} players (bots count), and the lobby has ${n}.`;
  }
  return null;
}
