// Azul bots. They read only public state plus their own board, and return a `take` action for the normal `act` path.
import { COLORS, FLOOR, legalLines, placementScore, wallCol } from "./engine.js";

export const ERR_RATE = { normal: 0.22, hard: 0.03 };

export const botToMove = (s) => (s.phase === "play" && s.players[s.turn]?.bot ? s.turn : null);

function moves(s, p) {
  const out = [], sources = s.factories.map((f, i) => [i, f]);
  sources.push(["centre", s.centre]);
  for (const [src, tiles] of sources) {
    for (const color of COLORS) {
      const n = tiles.filter((t) => t === color).length;
      if (!n) continue;
      for (const line of [...legalLines(p, color), "floor"]) out.push({ src, color, line, n });
    }
  }
  return out;
}

// Estimated points of a move: this round's wall score, the end-of-game bonus it moves towards, and floor penalties.
function value(s, p, m) {
  const first = m.src === "centre" && s.marker === "centre";
  const slot = p.floor.length + (first ? 1 : 0);
  let v = first ? 0.6 : 0;
  let dropped = m.n;
  if (m.line !== "floor") {
    const ln = p.lines[m.line], cap = m.line + 1, placed = Math.min(m.n, cap - ln.n), filled = ln.n + placed, c = wallCol(m.line, m.color);
    dropped = m.n - placed;
    const pts = placementScore(p.wall, m.line, c);
    const rows = p.wall[m.line].filter(Boolean).length + 1;
    const cols = p.wall.filter((row) => row[c]).length + 1;
    const colour = [0, 1, 2, 3, 4].filter((r) => p.wall[r][wallCol(r, m.color)]).length + 1;
    const bonus = 2 * (rows / 5) ** 2 + 3.5 * (cols / 5) ** 2 + 4 * (colour / 5) ** 2;
    v += filled === cap ? pts + bonus : (pts + bonus) * 0.7 * (filled / cap) ** 2;
  }
  for (let k = slot - (first ? 1 : 0); k < slot + dropped; k++) if (k < FLOOR.length) v += FLOOR[k];
  if (first) v += FLOOR[Math.min(p.floor.length, FLOOR.length - 1)];
  return v;
}

export function botMove(s, seat, rng = Math.random) {
  const p = s.players[seat], level = p.bot;
  const ranked = moves(s, p).map((m) => ({ m, v: value(s, p, m) })).sort((a, b) => b.v - a.v);
  let pick = 0;
  if (ranked.length > 1 && rng() < (ERR_RATE[level] ?? ERR_RATE.hard)) {
    const reach = level === "hard" ? Math.min(2, ranked.length - 1) : ranked.length - 1;
    pick = 1 + Math.floor(rng() * reach);
  }
  const { src, color, line } = ranked[pick].m;
  return { type: "take", src, color, line };
}

// The room's bot loop (shared/party/bots.js) asks each bot seat for its moves, best first.
export function botMoves(s, id, level, rng = Math.random) {
  const seat = botToMove(s);
  return seat !== null && s.players[seat].id === id ? [botMove(s, seat, rng)] : [];
}
