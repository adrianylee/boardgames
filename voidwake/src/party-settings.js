import { act, join, COLORS } from "./engine.js";
import { SETUPS } from "./data.js";

// Applies the hub lobby's options (voidwake/party.json) through the engine's "opts" action and seats each colour pick.
// The setup card depends on the player count, so the hub names a kind of card; a kind with no card for this many
// players (Core Clash is a three-player card) leaves the pick to chance.
// A kind with no card for this head count falls back to random.
const cardOf = (kind, n) => {
  const cards = SETUPS.filter((x) => x.players === n && x.id.slice(2).startsWith(kind === "mix" ? "mix" : kind));
  return kind === "random" || !cards.length ? "random" : cards[Math.floor(Math.random() * cards.length)].id;
};

export function configure(s, o, roster = []) {
  const setup = cardOf(o.setup ?? "random", s.players.length);
  act(s, s.host, { type: "opts", opts: { leaders: o.leaders ?? "all", legacies: o.legacies ?? "all", setup, expert: !!o.expert } });
  const taken = new Set();
  roster.forEach((r, i) => { const c = r.c?.color; if (Number.isInteger(c) && c >= 0 && c < COLORS.length && !taken.has(c)) { s.players[i].color = c; taken.add(c); } });
}

// A latecomer changes the head count the setup card was chosen for, so the card follows to the same kind (or random).
export function partyJoin(s, name, id) {
  join(s, name, id);
  const card = SETUPS.find((x) => x.id === s.opts.setup);
  if (card && card.players !== s.players.length) s.opts = { ...s.opts, setup: cardOf(card.id.slice(2).replace(/-\d+$/, ""), s.players.length) };
}
