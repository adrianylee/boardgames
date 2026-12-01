# Theme contract

Every circuit shares one look (the Long Shot toy diorama: flat-shaded low-poly three.js on a rounded plinth, warm
sun, frosted cream HUD) and gets its own scenery from one theme module. The kit draws everything a race needs. A
theme only dresses the board around it. The kit owner implements this contract exactly. Theme authors code only
against it, so a change here goes through the lead, not a theme author.

## Who draws what

`public/kit.js` (core) draws: the plinth sized to the track, the ground, the track ribbon with space dividers and
two lanes, sand or grass verges, kerbs on every corner, the corner line, a corner sign at each corner showing the
**turn number and speed limit** (e.g. a round limit disc with a small "T3" plate), the chequered start/finish with a
gantry, the grid boxes, the race podium near the start line, the track's **name sign** (a big postcard-style
billboard with the track name and place, like the title postcards on the printed boards), lights, sky, fog,
shadows, and the cars. A theme never draws any of those.

`public/themes/<theme>.js` draws: scenery (buildings, trees, water, animals, vehicles, landmarks) and animated props.
It may recolour the shared parts through `palette`.

## Module shape

```js
export default {
  id: 'forest',                     // matches tracks.js `theme`
  palette: {
    sky: ['#9fd0ea', '#cfe7e9', '#f4e6cb'],   // page gradient top, middle, bottom (also the scene background)
    fog: '#f2e3c7',
    grass: '#7dbb58', soil: '#b07a4b', base: '#8c6a55',   // plinth layers, top to bottom
    verge: '#e8d2a0',                 // strip beside the asphalt
    asphalt: '#5b5550', line: '#fffaf0',
    kerb: ['#e2453c', '#fffaf1'],
    accent: '#d8463a',                // name sign, HUD accent for this map
    sun: {color: '#ffdcaa', intensity: 2.5},                 // optional: the key light
    hemi: {sky: '#fff1d8', ground: '#7dbb58', intensity: 1.35},  // optional: the sky light; ground defaults to grass
  },
  build(kit) {
    // add meshes to kit.group; return optional hooks
    return { update(dt, time) {}, onEvent(e) {} };
  },
};
```

`update` runs every frame (animate windmills, balloons, waves, flags). `onEvent` receives each race event as the
table plays it (`cross`, `spinout`, `finish`, `over`, ...) so scenery can react (crowds cheer, a plane takes off).
Both are optional.

## The kit object passed to `build`

All positions are in **track units** (one space = one unit) on the ground plane. y on the track is the map's y.

- `THREE`: the three.js module (r160).
- `group`: a `THREE.Group` to add scenery to. It is already transformed so that `kit.place(mesh, x, y)` puts a
  mesh at track coordinates.
- `track`: the `getTrack()` result (`length`, `corners`, `at(d)`, `spacePose`, `bounds`, `points`, `name`, `place`).
- `ground`: `{minX, maxX, minY, maxY}`, the plinth's flat top in track units (bounds plus a margin). Its corners
  are rounded (radius 1.7), so use `edgeDist` rather than the box to keep scenery on the board.
- `center`: `{x, y}`, the middle of `ground`. `size`: `{w, h}`, its width and depth.
- `podium`: `{x, y, spots}`, where the kit put the race podium. `spots` are the six `{x, y, h, rot}` places the
  finishers stand. Its ground is already reserved.
- `palette`: the theme's palette merged over the defaults, with `sun` and `hemi` filled in.
- `rng()`: seeded per track, so scenery is identical on every screen and every reload. `pick(list)` and
  `between(a, b)` draw from it.
- `CLEAR`: 0.95.

### Free ground

The kit reserves the ground under the podium, the name sign, the corner signs and the gantry posts. The track's
clear zone covers the grid. Ask the kit whether ground is free; never rebuild those footprints in a theme.

- `distToTrack(x, y)`: distance from the centreline. The asphalt edge is at about 0.55. Keep scenery beyond
  `kit.CLEAR` (0.95) so nothing sits on the verge or blocks a corner sign.
- `closestD(x, y)`: the track distance `d` of the centreline point nearest (x, y).
- `inside(x, y)`: true inside the loop (the infield).
- `edgeDist(x, y)`: distance in from the plinth's rounded edge. Negative is off the board.
- `room(x, y)`: the radius of open ground around (x, y): the distance to the nearest of the plinth edge (less 0.2),
  the track's clear zone and every reserved area. Negative when the point is taken.
- `isFree(x, y, r = 0)`: true when a disc of radius r at (x, y) fits, that is `room(x, y) >= r`.
- `reserved(x, y, r = 0)`: true when that disc touches a reserved area. It ignores the track and the edge, for
  things that cross the road or run off the board (a stream, a canal).
- `reserve(x, y, radius)`: marks ground as taken so later `scatter` calls, the free-ground queries and the kit avoid
  it. Use it for big landmarks so trees do not grow through them.
- `scatter(count, {where = 'any' | 'inside' | 'outside', min = kit.CLEAR, max = Infinity, spacing = 0.6})`:
  seeded points on the plinth that keep `min..max` from the centreline and `spacing` from each other and from
  every point already reserved. Returns `[{x, y}]`.
- `freeSpot(radius, {where})`: the largest open place (for a lake, a castle, a runway apron). Returns `{x, y, r}`.
- `nearestFree(x, y, r, reach = 8)`: the nearest free spot of radius r within `reach`, or null.
- `byCorner(name, r)`: a spot of radius r on the outside of the named corner when there is room, otherwise the
  largest open ground. The spot comes back reserved.
- `alongTrack(d, lateral)`: a point beside the track at distance `d`, offset `lateral` units to the left (negative
  is right), with its `angle`. Use it for grandstands, fences and crowds that follow the road.
- `toward(x, y, tx, ty)`: the `rot` that turns an object's front (local +z) at (x, y) toward (tx, ty).
- `angleDiff(a, b)`: the signed turn from angle a to angle b, in -π..π.

### Coasts

- `edges`: the plinth's four edges, `{left, right, bottom, top}`. Each has its inward normal `nx, ny`, its `len`,
  `at(t)` (the point t along it), `dist(x, y)` (how far in a point is) and `t(x, y)` (where along it a point is). t
  runs with +x on bottom and top and with +y on left and right. The name sign stands on `top`.
- `openDepth(edge, t, max = 6)`: how far in from the edge at t the ground stays clear of the track (by CLEAR + 0.5)
  and of every reserved area. With no t, the least such depth along the whole edge.
- `coast({seas, water, bands})`: water along one or more edges with flat bands drawn under it. Each sea is
  `{edge, depth, beach?, wobble?(t), from?, to?}`: `depth` is how far the water reaches in, `wobble(t)` bends the
  shoreline, `from..to` limits it to part of the edge (square ends). `water` is `{shallow, deep = shallow, fade =
  1.3, h = 0.05}`, coloured from shallow at the shore to deep `fade` units out. Each band is `{extra, h, color}`,
  `extra` (a number or `sea => number`) being how much further in than the water it reaches: wet sand, beach,
  promenade. The coast reserves its ground. Returns `{seas, shore(sea, t, extra = 0), ripple(time, amp = 0.011)}`:
  `shore` is the shoreline point at t pushed `extra` inland (negative is out to sea) with the yaws `along` and
  `seaward`; call `ripple` from `update` to roll the water.

### Building and placing

- `mat(color, {emissive, emissiveIntensity, opacity, vertexColors, double})`: cached flat-shaded
  `MeshStandardMaterial` (roughness .82, metalness 0). `vertexColors` uses the geometry's `color` attribute (pass
  white); `double` draws both faces. Never mutate a cached material.
- `mesh(geometry, m, x, y, z)`, `box(w, h, d, m, x, y, z)`, `cyl(rTop, rBottom, h, m, x, y, z, segments = 8)`,
  `ico(r, m, x, y, z)`: a mesh at local (x, y, z). `m` is a material or a colour for `mat`.
- `gable`: a unit gable-roof geometry, 1 long on x, 1 deep on z, 1 high, base at 0. `prism(len, h, deep, m, x, y,
  z)` is a mesh of it scaled to size.
- `stripes(geometry, colors, n)`: a copy of a round geometry with its n radial segments coloured in turn (balloon,
  carousel and maypole stripes). Draw it with `mat('#ffffff', {vertexColors: true})`.
- `canvasTex(w, h, draw(ctx, w, h))`: a colour-managed `CanvasTexture`.
- `label(text, {size, color, bg})`: a flat Fredoka sign as a mesh, for shop names and signposts.
- `noCast(object)`: marks it to receive shadows but not cast them (flat water, decals, small flowers). Returns it.
- `place(object, x, y, {h = 0, rot = 0, scale = 1})`: positions an object at track coordinates, `h` up, `rot`
  radians about the vertical axis. Returns the object (already added to `group`).
- `instanced(geometry, material, list, options)`: one `InstancedMesh` for many copies. `list` is
  `[{x, y, h, rot, rx, rz, scale, color?}]`: yaw `rot`, then pitch `rx` and roll `rz` in the copy's own frame;
  `scale` is a number or `[x, y, z]`. `options` is the parent object (default `group`) or `{parent, live}`. Inside a
  parent, `x`, `h` and `-y` are the parent's local x, y and z. Mark a mesh `live` when `update` re-poses it.
- `matrix(item, out?)`: the `Matrix4` for one such item, for re-posing a live mesh with `setMatrixAt`.
- `rig(parts, n, {parent})`: n copies of a body made of instanced parts that move together (flamingos, boats,
  gulls). Each part is `{geo, mat or color, at, colors?, key?, cast?}`, `at` its rest pose as an item. Returns
  `{pose(i, base, over), done()}`: `pose` places copy i at matrix `base`, and `over` swaps a part's rest matrix by
  its `key` (a wing mid-flap). Call `done()` after posing.

Scenery stays inside `ground` and casts and receives shadows. Keep it low poly: primitives (boxes, cones,
cylinders, icosahedrons, extrusions), flat shading, at most about 4,000 meshes or instances per theme, and nothing
taller than about 6 units near the track so the follow camera never hides a car.

## Previewing a theme

`tools/theme-preview.html?track=<track id>` renders one track with its theme, the kit, and a few parked cars, with
orbit controls and a "drive" button that sends a car round the lap. Theme authors work against that page.
