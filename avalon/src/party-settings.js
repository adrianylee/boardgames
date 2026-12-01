import { join, MODULES, ROLE_OPTIONS, PLOT_DECK_SMALL, PLOT_DECK_LARGE } from "./engine.js";

const referenceDeck = (n) => [...(n <= 6 ? PLOT_DECK_SMALL : PLOT_DECK_LARGE)];
const isReference = (deck) => [PLOT_DECK_SMALL, PLOT_DECK_LARGE].some((d) => d.length === deck.length && d.every((k, i) => k === deck[i]));

// Applies the hub lobby's options (avalon/party.json). The table is still taking latecomers, so the role quotas and the
// Plot deck size are not checked here: the host's own Start checks them against the final table.
export function configure(s, o) {
  const modules = MODULES.filter((m) => o[m.id]).map((m) => m.id);
  const roles = ROLE_OPTIONS.filter((r) => o[r.id]).map((r) => r.id);
  s.config = { roles, modules, assassinRole: o.assassinRole ?? "assassin", plotDeck: modules.includes("plots") ? referenceDeck(s.players.length) : [] };
}

// A latecomer can move the table across the six-player line, so an untouched reference Plot deck follows the head count.
export function partyJoin(s, name, id) {
  join(s, name, id);
  if (isReference(s.config.plotDeck)) s.config.plotDeck = referenceDeck(s.players.length);
}
