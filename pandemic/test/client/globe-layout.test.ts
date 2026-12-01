import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PIECE, PILE_MAX, cubePiles, footprint, isCritical, labelPriority, markerRadius, overlaps, pawnRow, placeLabels, pulseAt, pulseRings, shownCubes, stationSpot,
} from '../../src/client/globe/layout.ts';
import type { Box, LabelItem } from '../../src/client/globe/layout.ts';

const cubes = (blue = 0, yellow = 0, black = 0, red = 0) => ({ blue, yellow, black, red });

test('markers grow with the worst colour and with the total', () => {
  assert.ok(markerRadius(cubes(1)) > markerRadius(cubes()));
  assert.ok(markerRadius(cubes(2)) > markerRadius(cubes(1, 1)), 'two of one colour outweighs one each of two');
  assert.ok(markerRadius(cubes(3)) > markerRadius(cubes(2)));
  assert.ok(markerRadius(cubes(3, 1)) > markerRadius(cubes(3)), 'extra colours still add');
  assert.ok(markerRadius(cubes(3)) >= 2 * markerRadius(cubes()), 'a 3-cube city at least doubles');
  assert.ok(isCritical(cubes(0, 3)) && !isCritical(cubes(2, 2, 2, 2)));
});

test('more cubes pulse faster and wider; each colour gets its own ring', () => {
  const [one] = pulseRings(cubes(1));
  const [two] = pulseRings(cubes(2));
  const [three] = pulseRings(cubes(3));
  assert.ok(one!.period > two!.period && two!.period > three!.period, 'frequency rises with cubes');
  assert.ok(one!.reach - one!.from < two!.reach - two!.from && two!.reach - two!.from < three!.reach - three!.from, 'radius rises with cubes');
  assert.deepEqual(pulseRings(cubes(1, 0, 2, 3)).map((r) => r.disease), ['blue', 'black', 'red']);
  assert.equal(pulseRings(cubes()).length, 0);
  const mixed = pulseRings(cubes(2, 2));
  assert.notEqual(mixed[0]!.phase, mixed[1]!.phase, 'two colours do not pulse in lockstep');
});

test('a pulse starts at the marker edge, grows to its reach and fades', () => {
  const [r] = pulseRings(cubes(2));
  const start = pulseAt(r!, -r!.phase);
  const late = pulseAt(r!, -r!.phase + r!.period * 0.95);
  assert.ok(Math.abs(start.radius - r!.from) < 1e-6 && start.alpha > 0.99);
  assert.ok(late.radius > r!.from + (r!.reach - r!.from) * 0.9 && late.alpha < 0.05);
});

test('held cubes are subtracted until released', () => {
  assert.deepEqual(shownCubes(cubes(3, 1), { blue: 2 }), cubes(1, 1));
  assert.deepEqual(shownCubes(cubes(1), { blue: 5 }), cubes(0));
  assert.deepEqual(shownCubes(cubes(2), undefined), cubes(2));
});

const ring = 0.03;
const STATION_HALF = PIECE.station * 0.6;

test('cube piles: one pile per colour east of the marker, cubes stacked one edge apart up the normal', () => {
  const spots = cubePiles(cubes(3, 0, 1, 2), ring);
  assert.equal(spots.length, 6);
  for (const s of spots) assert.ok(s.at.x - PIECE.cube / 2 >= ring, 'clear of the marker');
  const blue = spots.filter((s) => s.disease === 'blue').map((s) => s.at);
  assert.deepEqual(blue.map((p) => p.x), [blue[0]!.x, blue[0]!.x, blue[0]!.x], 'one column');
  assert.deepEqual(blue.map((p) => p.z / PIECE.cube), [0.5, 1.5, 2.5], 'resting on the surface and on each other');
  const xs = [...new Set(spots.map((s) => s.at.x))];
  assert.equal(xs.length, 3, 'blue, black, red piles');
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i]! - xs[i - 1]! >= PIECE.cube, 'piles do not touch');
  assert.equal(cubePiles(cubes(5), ring).length, PILE_MAX, 'never taller than the rules allow');
  assert.equal(cubePiles(cubes(), ring).length, 0);
});

test('pieces move out as the marker grows', () => {
  assert.ok(cubePiles(cubes(1), 0.06)[0]!.at.x > cubePiles(cubes(1), 0.02)[0]!.at.x);
  assert.ok(stationSpot(0.06).x < stationSpot(0.02).x);
  assert.ok(pawnRow(1, 0.06)[0]!.y > pawnRow(1, 0.02)[0]!.y);
});

test('pawn row: fanned east to west north of the city, never touching each other, cubes or the station', () => {
  const r = PIECE.pawnR;
  for (let n = 1; n <= 4; n++) {
    const row = pawnRow(n, ring);
    assert.equal(row.length, n);
    const mean = row.reduce((s, p) => s + p.x, 0) / n;
    assert.ok(Math.abs(mean) < 1e-12, 'centred on the city');
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(Math.hypot(row[i]!.x - row[j]!.x, row[i]!.y - row[j]!.y) >= 2 * r, 'pawns apart');
    for (const p of row) {
      assert.ok(p.z === 0 && p.y - r > 0, 'standing north of the city');
      assert.ok(Math.hypot(p.x, p.y) - r >= ring, 'clear of the marker');
      for (const c of cubePiles(cubes(3, 3, 3, 3), ring)) assert.ok(p.y - r >= c.at.y + PIECE.cube / 2 || Math.abs(p.x - c.at.x) >= r + PIECE.cube / 2, 'clear of cubes');
      assert.ok(p.y - r >= stationSpot(ring).y + STATION_HALF, 'clear of the station');
    }
  }
  assert.ok(pawnRow(3, ring)[0]!.y > pawnRow(3, ring)[1]!.y, 'outer pawns bow away from the city');
});

test('boosted pawns spread the row so they still do not touch or reach the marker', () => {
  const k = 1.45;
  const row = pawnRow(4, ring, k);
  for (let i = 1; i < row.length; i++) assert.ok(row[i]!.x - row[i - 1]!.x >= 2 * PIECE.pawnR * k);
  for (const p of row) assert.ok(Math.hypot(p.x, p.y) - PIECE.pawnR * k >= ring);
});

test('station stands west of the marker, opposite the cubes', () => {
  const s = stationSpot(ring);
  assert.ok(s.x + STATION_HALF <= -ring);
  assert.ok(s.y - STATION_HALF >= -ring, 'never reaches south of the marker, where the label goes');
  assert.equal(stationSpot(0.1).y, 0, 'centred on the city axis when the marker is larger than the station');
  for (const r of [0.012, 0.02, 0.03, 0.06]) for (const n of [2, 3, 4]) {
    const st = stationSpot(r);
    for (const c of cubePiles(cubes(3, 3, 3, 3), r)) assert.ok(c.at.x - PIECE.cube / 2 >= st.x + STATION_HALF, 'station and cube piles apart');
    for (const p of pawnRow(n, r, 1.45)) assert.ok(p.y - PIECE.pawnR * 1.45 >= st.y + STATION_HALF, 'station and pawns apart');
  }
});

test('footprint covers cubes and station, stays clear of the pawn row and the label band, and is empty for a bare city', () => {
  assert.equal(footprint(cubes(), false, ring), null);
  const fp = footprint(cubes(2, 0, 0, 3), true, ring)!;
  for (const c of cubePiles(cubes(2, 0, 0, 3), ring)) assert.ok(c.at.x + PIECE.cube / 2 <= fp.x1 + 1e-12 && c.at.z + PIECE.cube / 2 <= fp.h + 1e-12);
  assert.ok(stationSpot(ring).x - STATION_HALF >= fp.x0 - 1e-12);
  assert.ok(Math.abs(fp.h - PIECE.cube * 3) < 1e-12, 'a full pile is the tallest');
  for (const p of pawnRow(4, ring, 1.45)) assert.ok(p.y - PIECE.pawnR * 1.45 >= fp.y1, 'pawns stand outside it, even boosted');
  assert.ok(fp.y0 >= -ring - 1e-12, 'nothing reaches past the south edge of the marker, where the label goes');
});
const item = (id: string, x: number, y: number, priority: number): LabelItem => ({ id, x, y, r: 8, right: 8, top: 8, w: 80, h: 24, priority });
const bounds: Box = { x: 0, y: 0, w: 1000, h: 800 };

test('labels: priority cities never hide, even stacked on one spot', () => {
  const items = Array.from({ length: 6 }, (_, i) => item(`c${i}`, 500, 400, i % 2 ? 3 : 0));
  const placed = placeLabels(items, [], bounds);
  for (const it of items.filter((i) => i.priority > 0)) assert.ok(placed.some((p) => p.id === it.id), `${it.id} placed`);
});

test('labels: non-forced placements never overlap each other or obstacles', () => {
  const items = Array.from({ length: 30 }, (_, i) => item(`c${i}`, 300 + (i % 6) * 40, 200 + Math.floor(i / 6) * 30, i % 3));
  const obstacles: Box[] = [{ x: 380, y: 230, w: 30, h: 40 }];
  const placed = placeLabels(items, obstacles, bounds);
  const boxes = placed.filter((p) => !p.forced).map((p) => ({ x: p.x, y: p.y, w: 80 * p.scale, h: 24 * p.scale }));
  for (let i = 0; i < boxes.length; i++) {
    assert.ok(!overlaps(boxes[i]!, obstacles[0]!), 'clear of obstacles');
    for (let j = i + 1; j < boxes.length; j++) assert.ok(!overlaps(boxes[i]!, boxes[j]!), 'clear of other labels');
  }
});

test('labels: the higher priority wins the default spot; an optional loser hides', () => {
  const placed = placeLabels([item('quiet', 500, 400, 0), item('infected', 500, 400, 2)], [], bounds);
  const infected = placed.find((p) => p.id === 'infected')!;
  assert.equal(infected.x, 500 - 40);
  assert.equal(infected.y, 400 + 8 + 3);
  assert.equal(infected.scale, 1);
  const quiet = placed.find((p) => p.id === 'quiet');
  if (quiet) assert.ok(!overlaps({ x: quiet.x, y: quiet.y, w: 80, h: 24 }, { x: infected.x, y: infected.y, w: 80, h: 24 }));
});

test('labels: a priority label boxed in shrinks or takes a leader line rather than hiding', () => {
  const wall: Box[] = [{ x: 380, y: 330, w: 240, h: 140 }];
  const [p] = placeLabels([{ ...item('hot', 500, 400, 4), r: 2, right: 2, top: 2 }], wall, bounds);
  assert.ok(p, 'placed');
  assert.ok(p.leader || p.scale < 1 || p.forced);
  if (!p.forced) assert.ok(!overlaps({ x: p.x, y: p.y, w: 80 * p.scale, h: 24 * p.scale }, wall[0]!));
});

test('label priority order: picked, hovered, target or card, critical, pawn, infected, quiet', () => {
  const base = { picked: false, hovered: false, target: false, card: false, pawn: false, cubes: 0, critical: false };
  const ranks = [
    labelPriority({ ...base, picked: true }), labelPriority({ ...base, hovered: true }), labelPriority({ ...base, target: true }),
    labelPriority({ ...base, critical: true, cubes: 3 }), labelPriority({ ...base, pawn: true }), labelPriority({ ...base, cubes: 1 }), labelPriority(base),
  ];
  for (let i = 1; i < ranks.length; i++) assert.ok(ranks[i - 1]! > ranks[i]!, `rank ${i}`);
  assert.equal(labelPriority({ ...base, card: true }), labelPriority({ ...base, target: true }));
  assert.equal(labelPriority(base), 0);
});
