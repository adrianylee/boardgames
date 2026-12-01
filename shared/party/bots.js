// Server-side bots for the house room template (see no-thanks/src/worker.js). A bot is an ordinary player marked
// bot: "normal" | "hard". A game opts in by exporting botMoves(s, id, level, rng) from its engine: the actions that
// seat could take right now, best first, or [] when it has nothing to do. The room plays the first one its rules accept,
// so a weak or stale suggestion costs a turn's quality, never a stuck table. Bots read only what their seat could see.
const NAMES = ["Ada", "Bix", "Cog", "Dot", "Echo", "Fizz", "Gear", "Hex", "Ion", "Jinx", "Kit", "Lux"];
export const LEVELS = ["normal", "hard"];
export const level = (v) => (LEVELS.includes(v) ? v : "normal");
export const BOT_DELAY = 1100;

// Seats a bot through the game's own join, so every rule about seats and names still applies.
export function addBot(s, join, lv) {
  const taken = new Set(s.players.map((p) => p.name.toLowerCase()));
  const name = NAMES.map((n) => `${n} (bot)`).find((n) => !taken.has(n.toLowerCase())) ?? `Bot ${s.players.length + 1}`;
  const id = `bot-${crypto.randomUUID()}`;
  join(s, name, id);
  s.players.find((p) => p.id === id).bot = level(lv);
}

// The first bot move the rules accept: { id, a, next } with `next` the state after it, or null when no bot can act.
export function nextBotMove(s, act, botMoves, rng = Math.random) {
  for (const p of s.players) {
    if (!p.bot) continue;
    for (const a of botMoves(s, p.id, p.bot, rng) ?? []) {
      const next = structuredClone(s);
      try { act(next, p.id, a, rng); return { id: p.id, a, next }; } catch {}
    }
  }
  return null;
}

// Helpers for engines writing botMoves.
export const shuffled = (list, rng = Math.random) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
// Orders candidates by score, best first. Normal adds noise so it plays reasonably but beatably; hard plays it straight.
export function ranked(cands, score, lv, rng = Math.random, noise = 0.35) {
  const scored = cands.map((a) => ({ a, v: score(a) }));
  const spread = Math.max(1, ...scored.map((x) => Math.abs(x.v)));
  if (lv !== "hard") for (const x of scored) x.v += (rng() - 0.5) * 2 * noise * spread;
  return scored.sort((x, y) => y.v - x.v).map((x) => x.a);
}
