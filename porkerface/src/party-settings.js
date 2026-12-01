import { act, MAX } from "./engine.js";

// Applies the hub lobby's options (porkerface/party.json) through the engine's "opts" action. A party too big for the
// chosen game opens on Hogshit, the only game that seats more than six.
export function configure(s, o) {
  const mode = o.mode in MAX && s.players.length <= MAX[o.mode] ? o.mode : "hs";
  act(s, s.host, { type: "opts", mode, royal: !!o.royal, loseAt: o.loseAt ?? 4, standard: !!o.standard, jokers: !!o.jokers, decks: o.twoDecks ? 2 : 1 });
}
