export { act, createRoom, join } from "../public/engine.js";

export function result(state) {
  if (state.phase !== "done") return null;
  const scores = Object.fromEntries(state.players.map(({ id, score }) => [id, score]));
  const sides = state.players.map(({ id, score }) => ({
    players: [id],
    place: 1 + state.players.filter((player) => player.score > score).length,
  }));
  return { kind: "versus", mode: null, sides, scores };
}
