// The stats rules, kept pure so they can be tested without a database.
// A game reports one Result when it ends (shared/party/README.md has the shape). Only seats on the match roster are
// people; any other seat is a bot. Guests are on the roster with no account, so they count as opponents but get no row.

const ids = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string");

export function parseResult(r) {
  const mode = r?.mode == null ? "standard" : String(r.mode).slice(0, 40);
  if (r?.kind === "versus" && Array.isArray(r.sides) && r.sides.length >= 2 && r.sides.every((s) => ids(s.players) && Number.isInteger(s.place) && s.place >= 1))
    return { kind: "versus", mode, sides: r.sides.map((s) => ({ players: s.players, place: s.place })) };
  if (r?.kind === "coop" && ids(r.players) && typeof r.success === "boolean")
    return { kind: "coop", mode, players: r.players, success: r.success, reached: Number(r.reached) || 0, goal: Number(r.goal) || 0, of: Number(r.of) || 0 };
  throw Error("Malformed result.");
}

// roster: Map of seat id -> account id (null for a guest). Returns one { userId, won } per account that counts.
// Versus: a seat counts only if at least one person (account or guest) sits on another side. Wins against bots alone
// never count. First place, shared or not, is a win. Co-op: counts when at least two people played together.
export function outcomes(result, roster) {
  const person = (id) => roster.has(id);
  if (result.kind === "coop") {
    const people = result.players.filter(person);
    if (people.length < 2) return [];
    return people.filter((id) => roster.get(id)).map((id) => ({ userId: roster.get(id), won: result.success }));
  }
  const out = [];
  result.sides.forEach((side, i) => {
    const opponents = result.sides.some((other, j) => j !== i && other.players.some(person));
    if (!opponents) return;
    for (const id of side.players) if (roster.get(id)) out.push({ userId: roster.get(id), won: side.place === 1 });
  });
  return out;
}
