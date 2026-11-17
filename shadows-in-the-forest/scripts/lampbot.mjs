// A stand-in Seeker for balance runs and manual testing. It only uses what a human Seeker sees:
// the forest, its own lantern and the Shadowlings it has frozen. It roams from spot to spot and
// keeps coming back to circle frozen Shadowlings, where rescuers have to show up. Otherwise it
// hunts between the known start spots, where the Shadowlings have to pass to meet.
import { EXTENT, LAMP_R, walkable } from "../public/shared/map.js";

export function makeLampBot(rnd = Math.random) {
  const m = { target: null, until: 0, last: null, stuck: 0 };
  return function steer(map, lamp, frozen, t, dt) {
    if (m.last) m.stuck = Math.hypot(lamp.x - m.last.x, lamp.z - m.last.z) < 0.02 ? m.stuck + dt : 0;
    m.last = { x: lamp.x, z: lamp.z };
    if (!m.target || t >= m.until || m.stuck > 0.6 || Math.hypot(m.target.x - lamp.x, m.target.z - lamp.z) < 0.8) {
      for (let tries = 0; tries < 60; tries++) {
        let p;
        if (frozen.length && rnd() < 0.55) { const f = frozen[Math.floor(rnd() * frozen.length)], a = rnd() * 2 * Math.PI, r = 3 + rnd() * 5; p = { x: f.x + Math.cos(a) * r, z: f.z + Math.sin(a) * r }; }
        else if (rnd() < 0.7) { const k = Math.floor(rnd() * map.spawns.length), a = map.spawns[k], b = map.spawns[(k + 1) % map.spawns.length], u = 0.2 + rnd() * 0.6, pull = 0.55 + rnd() * 0.4; p = { x: (a.x + (b.x - a.x) * u) * pull, z: (a.z + (b.z - a.z) * u) * pull }; }
        else p = { x: (rnd() * 2 - 1) * EXTENT.x, z: (rnd() * 2 - 1) * EXTENT.z };
        if (walkable(map, p.x, p.z, LAMP_R)) { m.target = p; break; }
      }
      m.until = t + 9; m.stuck = 0;
    }
    const dx = m.target.x - lamp.x, dz = m.target.z - lamp.z, d = Math.hypot(dx, dz) || 1;
    return { x: dx / d, z: dz / d };
  };
}
