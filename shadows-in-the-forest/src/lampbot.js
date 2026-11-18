// The bot lantern, used when its holder is a bot or offline. It only uses what a human Seeker knows: the forest, its own
// lantern and the Shadowlings it has frozen. It sweeps the board on a fixed patrol, an outer loop
// then an inner loop, and breaks off to circle a frozen Shadowling, where rescuers have to come.
// It also hears punched obstacles: a hard lantern always goes to look, a normal one half the time.
import { BOARD, LAMP_R, walkable } from "../public/shared/map.js";

const LOOPS = [0.72, 0.4], STOPS = 12;

function patrol(map) {
  const out = [];
  for (const [li, f] of LOOPS.entries()) for (let k = 0; k < STOPS; k++) {
    const i = Math.round(((li % 2 ? STOPS - k : k) / STOPS) * BOARD.length) % BOARD.length;
    let p = { x: BOARD[i][0] * f, z: BOARD[i][1] * f };
    for (let shrink = 0; !walkable(map, p.x, p.z, LAMP_R + 0.3) && shrink < 12; shrink++) p = { x: p.x * 0.95, z: p.z * 0.95 };
    out.push(p);
  }
  return out;
}

export function makeLampBot(rnd = Math.random) {
  const m = { route: null, seed: null, k: 0, detour: null, until: 0, last: null, stuck: 0, seenFrozen: 0, heard: new Set() };
  return function steer(map, lamp, frozen, t, dt, { level = "normal", pings = [] } = {}) {
    for (const o of pings) {
      if (m.heard.has(o.id)) continue;
      m.heard.add(o.id);
      if (level === "hard" || rnd() < 0.5) { m.detour = { f: o, a: Math.atan2(lamp.z - o.z, lamp.x - o.x) }; m.until = t + 6; }
    }
    if (!pings.length) m.heard.clear();
    if (m.seed !== map.seed) { m.seed = map.seed; m.route = patrol(map); m.k = Math.floor(rnd() * m.route.length); }
    if (m.last) m.stuck = Math.hypot(lamp.x - m.last.x, lamp.z - m.last.z) < dt * 0.3 ? m.stuck + dt : 0;
    m.last = { x: lamp.x, z: lamp.z };
    if (frozen.length > m.seenFrozen || (frozen.length && !m.detour && t > m.until + 8 && rnd() < dt * 0.3)) {
      const f = frozen[Math.floor(rnd() * frozen.length)];
      m.detour = { f, a: rnd() * Math.PI * 2 };
      m.until = t + 7;
    }
    m.seenFrozen = frozen.length;
    let target;
    if (m.detour && t < m.until) {
      m.detour.a += dt * 0.5;
      target = { x: m.detour.f.x + Math.cos(m.detour.a) * 4, z: m.detour.f.z + Math.sin(m.detour.a) * 4 };
      if (m.stuck > 0.5) { m.detour.a += 1.2; m.stuck = 0; }
    } else {
      m.detour = null;
      target = m.route[m.k];
      if (Math.hypot(target.x - lamp.x, target.z - lamp.z) < 1.2 || m.stuck > 0.6) { m.k = (m.k + 1) % m.route.length; m.stuck = 0; target = m.route[m.k]; }
    }
    const dx = target.x - lamp.x, dz = target.z - lamp.z, d = Math.hypot(dx, dz) || 1;
    return { x: dx / d, z: dz / d };
  };
}
