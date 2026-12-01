// Every circuit, as one list of straights and turns. The same list draws the track, places the corner lines and
// numbers the turns, so the rules and the picture cannot disagree. Imported by the engine, the worker and the browser.
//
// Segments: {s: length} is a straight, {t: degrees, r: radius} a turn (positive turns left). A turn with a `limit`
// is a corner: its corner line sits at the apex and it gets the next turn number. Two straights marked `flex` are
// stretched or shrunk so the loop closes exactly. Distance 0 is the start/finish line at the start of the first
// segment, and the last segment must be a straight long enough to hold the starting grid.

export const TRACKS = [
  {
    id: 'mesa',
    name: 'Mesa Mile',
    place: 'Red Rock Desert',
    blurb: 'A dusty desert loop past a water tower, an oil derrick and a freight line. Fast sweepers, one nasty hook.',
    theme: 'desert',
    laps: [2, 3],
    layout: [
      {s: 11},
      {t: 75, r: 3, limit: 5, name: 'Derrick'},
      {s: 2, flex: true},
      {t: 45, r: 4},
      {s: 3},
      {t: 60, r: 2.6, limit: 4, name: 'Water Tower'},
      {s: 6},
      {t: 125, r: 1.4, limit: 2, name: 'Rattlesnake'},
      {s: 6},
      {t: -155, r: 1.5, limit: 3, name: 'Canyon'},
      {s: 7, flex: true},
      {t: 30, r: 4},
      {s: 1},
      {t: 90, r: 2.6, limit: 4, name: 'Freight Yard'},
      {s: 2},
      {t: 90, r: 2.6, limit: 6, name: 'Mesa Top'},
      {s: 4},
    ],
  },
  {
    id: 'schwarzwald',
    name: 'Schwarzwald Ring',
    place: 'The Black Forest',
    blurb: 'A long ribbon through pine forest and fog, past a ruined castle, a hot-air balloon and a village carousel.',
    theme: 'forest',
    laps: [1, 2],
    layout: [
      {s: 8},
      {t: -20, r: 6},
      {s: 2},
      {t: 45, r: 3.5, limit: 6, name: 'Schwalbenschwanz'},
      {s: 2},
      {t: -25, r: 5},
      {s: 2},
      {t: 80, r: 2.6, limit: 4, name: 'Mühle'},
      {s: 2},
      {t: 35, r: 4},
      {s: 2},
      {t: -55, r: 2.4, limit: 4, name: 'Brücke'},
      {s: 2},
      {t: 110, r: 1.8, limit: 3, name: 'Hexenkessel'},
      {s: 3, flex: true},
      {t: 20, r: 6},
      {s: 2},
      {t: -20, r: 6},
      {s: 2},
      {t: 60, r: 3, limit: 5, name: 'Burg'},
      {s: 3},
      {t: -100, r: 2.2, limit: 3, name: 'Ruine'},
      {s: 4, flex: true},
      {t: -25, r: 4},
      {s: 2},
      {t: 25, r: 4},
      {s: 3},
      {t: 60, r: 4},
      {s: 5},
      {t: 170, r: 1.6, limit: 2, name: 'Karussell'},
      {s: 4},
      {t: -120, r: 2, limit: 4, name: 'Ballon'},
      {s: 2},
      {t: -30, r: 3},
      {t: 80, r: 2.4, limit: 5, name: 'Fuchsröhre'},
      {s: 2},
      {t: -50, r: 3},
      {s: 2},
      {t: 120, r: 2.6, limit: 5, name: 'Nebel'},
      {s: 5},
    ],
  },
  {
    id: 'lagoa',
    name: 'Costa Lagoa',
    place: 'Tropical Coast',
    blurb: 'Palms, flamingo lagoons and a samba grandstand. A twisting infield of esses wrapped in a fast outer loop.',
    theme: 'tropical',
    laps: [1, 2],
    layout: [
      {s: 11},
      {t: 55, r: 4, limit: 5, name: 'Praia'},
      {s: 2},
      {t: 35, r: 5},
      {s: 5, flex: true},
      {t: 90, r: 3.5, limit: 6, name: 'Flamingo'},
      {s: 5, flex: true},
      {t: -15, r: 8},
      {s: 2},
      {t: 30, r: 8},
      {s: 2},
      {t: -15, r: 8},
      {s: 2},
      {t: 60, r: 3, limit: 4, name: 'Coqueiro'},
      {s: 2},
      {t: 40, r: 3},
      {s: 2},
      {t: 80, r: 2, limit: 3, name: 'Mangue'},
      {s: 2},
      {t: 45, r: 2.5},
      {s: 2},
      {t: -90, r: 2.2, limit: 4, name: 'Lagoa'},
      {s: 2},
      {t: 45, r: 2.5},
      {s: 5},
      {t: -180, r: 2.5, limit: 3, name: 'Tucano'},
      {s: 2},
      {t: -40, r: 3},
      {s: 2},
      {t: 80, r: 2.4, limit: 4, name: 'Samba'},
      {s: 2},
      {t: -40, r: 3},
      {s: 5},
      {t: 180, r: 1.6, limit: 2, name: 'Carnaval'},
      {s: 6},
    ],
  },
  {
    id: 'borgo',
    name: 'Borgo Marino',
    place: 'Riviera Hill Town',
    blurb: 'A seaside sprint around a terracotta hill town, with one tight hairpin tongue cut into the cliffs.',
    theme: 'riviera',
    laps: [2, 3],
    layout: [
      {s: 7},
      {t: 60, r: 3.5, limit: 4, name: 'Faro'},
      {s: 2},
      {t: 45, r: 4},
      {s: 3},
      {t: 75, r: 3, limit: 5, name: 'Campanile'},
      {s: 5, flex: true},
      {t: -12, r: 8},
      {s: 2},
      {t: 12, r: 8},
      {s: 4},
      {t: 50, r: 3.5, limit: 6, name: 'Porto'},
      {s: 2},
      {t: 40, r: 3.5, limit: 4, name: 'Scogliera'},
      {s: 2, flex: true},
      {t: 170, r: 1.4, limit: 3, name: 'Tornante'},
      {s: 5},
      {t: -175, r: 1.2, limit: 2, name: 'Ago'},
      {s: 4},
      {t: 95, r: 1.8, limit: 3, name: 'Lungomare'},
      {s: 4},
    ],
  },
  {
    id: 'polder',
    name: 'Polder Park',
    place: 'Tulip Lowlands',
    blurb: 'Windmills, canals and stripes of tulips. Wide open and fast, so the only danger is braking too late.',
    theme: 'polder',
    laps: [2, 3],
    layout: [
      {s: 10},
      {t: 25, r: 6},
      {s: 3},
      {t: 130, r: 2.4, limit: 4, name: 'Molen'},
      {s: 5, flex: true},
      {t: -20, r: 5},
      {s: 2},
      {t: 20, r: 5, limit: 7, name: 'Dijk'},
      {s: 4},
      {t: 120, r: 1.3, limit: 2, name: 'Tulp'},
      {s: 3},
      {t: -35, r: 4, limit: 5, name: 'Gracht'},
      {s: 3, flex: true},
      {t: 120, r: 2.4, limit: 4, name: 'Klomp'},
      {s: 5},
    ],
  },
  {
    id: 'fjord',
    name: 'Fjordflyg',
    place: 'Nordic Airfield',
    blurb: 'A runway straight as long as the sky, then a snaking climb through birch woods and red cabins by the fjord.',
    theme: 'airfield',
    laps: [1, 2],
    layout: [
      {s: 16},
      {t: 80, r: 3, limit: 4, name: 'Hangar'},
      {s: 2},
      {t: 100, r: 2.2, limit: 3, name: 'Tårn'},
      {s: 6},
      {t: -160, r: 1.5, limit: 2, name: 'Björk'},
      {s: 4, flex: true},
      {t: 160, r: 1.8, limit: 3, name: 'Stuga'},
      {s: 6},
      {t: 55, r: 3},
      {s: 4},
      {t: -55, r: 3, limit: 4, name: 'Älg'},
      {s: 3},
      {t: -45, r: 3},
      {s: 2},
      {t: 90, r: 2.4, limit: 4, name: 'Fjord'},
      {s: 3},
      {t: 45, r: 3, limit: 5, name: 'Bastu'},
      {s: 2, flex: true},
      {t: 90, r: 3, limit: 6, name: 'Propell'},
      {s: 6},
    ],
  },
];

export const TRACK_BY_ID = Object.fromEntries(TRACKS.map(t => [t.id, t]));
export const LONG_TRACK = 80;

const STEP = 0.05;
const rad = d => d * Math.PI / 180;

function trace(layout) {
  const pts = [];
  const apexes = [];
  const flexAt = [];
  let x = 0, y = 0, h = 0;
  pts.push({x, y, h});
  layout.forEach((seg, i) => {
    if (seg.s !== undefined) {
      if (seg.flex) flexAt.push({i, h});
      const n = Math.max(1, Math.round(seg.s / STEP));
      const st = seg.s / n;
      for (let k = 0; k < n; k++) { x += Math.cos(h) * st; y += Math.sin(h) * st; pts.push({x, y, h, seg: i}); }
    } else {
      const arc = Math.abs(rad(seg.t)) * seg.r;
      const n = Math.max(2, Math.round(arc / STEP));
      const dh = rad(seg.t) / n, st = arc / n;
      for (let k = 0; k < n; k++) {
        h += dh / 2; x += Math.cos(h) * st; y += Math.sin(h) * st; h += dh / 2;
        pts.push({x, y, h, seg: i, turn: true});
        if (seg.limit && k === Math.floor(n / 2)) apexes.push({at: pts.length - 1, seg, i});
      }
    }
  });
  return {pts, apexes, flexAt, end: {x, y, h}};
}

// Solve the two flex straights so the end lands exactly on the start.
export function closeLayout(layout) {
  const turns = layout.reduce((a, s) => a + (s.t || 0), 0);
  if (Math.abs(turns - 360) > 1e-6) throw new Error(`turns sum to ${turns}, not 360`);
  const {end, flexAt} = trace(layout);
  if (flexAt.length !== 2) throw new Error('need exactly two flex straights');
  const [A, B] = flexAt;
  const ax = Math.cos(A.h), ay = Math.sin(A.h), bx = Math.cos(B.h), by = Math.sin(B.h);
  const det = ax * by - ay * bx;
  if (Math.abs(det) < 0.2) throw new Error('flex straights are nearly parallel');
  const gx = -end.x, gy = -end.y;
  const a = (gx * by - gy * bx) / det, b = (ax * gy - ay * gx) / det;
  const out = layout.map(s => ({...s}));
  out[A.i].s += a;
  out[B.i].s += b;
  if (out[A.i].s < 1 || out[B.i].s < 1) throw new Error(`flex straight too short (${out[A.i].s.toFixed(2)}, ${out[B.i].s.toFixed(2)})`);
  return out;
}

const cache = new Map();

export function getTrack(id) {
  if (cache.has(id)) return cache.get(id);
  const def = TRACK_BY_ID[id];
  if (!def) throw new Error('unknown track ' + id);
  const layout = closeLayout(def.layout);
  const {pts, apexes} = trace(layout);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = cum[cum.length - 1];
  const length = Math.round(total);
  const k = length / total;
  // Scale so one space is exactly one unit and the lap is a whole number of spaces.
  pts.forEach(p => { p.x *= k; p.y *= k; });
  for (let i = 0; i < cum.length; i++) cum[i] *= k;
  const index = d => {
    const t = ((d % length) + length) % length;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < t) lo = mid + 1; else hi = mid; }
    return lo;
  };
  const at = d => {
    const i = index(d);
    if (i === 0) return {x: pts[0].x, y: pts[0].y, angle: pts[0].h};
    const t = ((d % length) + length) % length;
    const f = (t - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
    const a = pts[i - 1], b = pts[i];
    return {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: a.h + (b.h - a.h) * f};
  };
  const corners = apexes.map(({at: idx, seg}, n) => ({
    n: n + 1,
    line: Math.round(cum[idx]),
    limit: seg.limit,
    name: seg.name,
    turn: seg.t,
    radius: seg.r * k,
  }));
  const LANE = 0.24;
  const spacePose = (space, spot = 0) => {
    const c = at(space + 0.5);
    const off = spot === 0 ? LANE : -LANE;
    return {x: c.x - Math.sin(c.angle) * off, y: c.y + Math.cos(c.angle) * off, angle: c.angle};
  };
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const bounds = {minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys)};
  const track = {...def, length, corners, at, spacePose, bounds, points: pts, long: length >= LONG_TRACK};
  cache.set(id, track);
  return track;
}

// Smallest distance between two stretches of centreline more than `gap` spaces apart along the lap. Tracks that
// pass closer than about 1.7 would overlap their asphalt.
export function clearance(track, gap = 4) {
  const n = Math.ceil(track.length * 4);
  const s = [...Array(n)].map((_, i) => ({d: i / 4, ...track.at(i / 4)}));
  let best = Infinity, where = null;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const along = Math.min(j - i, n - (j - i)) / 4;
    if (along < gap) continue;
    const dist = Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y);
    if (dist < best) { best = dist; where = [s[i].d, s[j].d]; }
  }
  return {min: best, where};
}
