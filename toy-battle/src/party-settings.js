import { act } from "./engine.js";

// Applies the hub lobby's options (toy-battle/party.json) through the engine's "setup" action.
export function configure(s, o) {
  const random = o.map === "random";
  act(s, s.host, { type: "setup", ...(random ? {} : { terrain: o.map ?? "meadow" }), random, baseEffects: o.baseEffects ?? true });
}
