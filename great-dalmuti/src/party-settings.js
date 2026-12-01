import { act, DEFAULT_OPTS } from "./engine.js";

// Applies the hub lobby's options (great-dalmuti/party.json) through the engine's own "opts" action.
export function configure(s, o) {
  const pick = (k) => o[k] ?? DEFAULT_OPTS[k];
  act(s, s.host, { type: "opts", opts: { stripped: pick("stripped"), firstRevolution: pick("firstRevolution"), scoring: pick("scoring"), hands: pick("hands"), exchange: pick("exchange") } });
}
