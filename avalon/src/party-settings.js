import { act, MODULES, ROLE_OPTIONS, PLOT_DECK_SMALL, PLOT_DECK_LARGE } from "./engine.js";

// Applies the hub lobby's options (avalon/party.json) through the engine's own "configure" action, so role and module rules still run.
export function configure(s, o) {
  const modules = MODULES.filter((m) => o[m.id]).map((m) => m.id);
  const roles = ROLE_OPTIONS.filter((r) => o[r.id]).map((r) => r.id);
  const plotDeck = modules.includes("plots") ? [...(s.players.length <= 6 ? PLOT_DECK_SMALL : PLOT_DECK_LARGE)] : [];
  act(s, s.host, { type: "configure", roles, modules, assassinRole: o.assassinRole ?? "assassin", plotDeck });
}
