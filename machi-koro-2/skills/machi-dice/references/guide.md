# Machi Koro 2 (Dice Mogul 2) dice

How the dice in `board-games/machi-koro-2` look, move and render, with every line of code involved, so they can be lifted into another game.

The short version. There is no physics engine and no three.js in the dice. The server rolls the numbers first. The client runs a small hand-written 2D-plus-height simulation (100 samples, seeded from the server) to build Web Animations API keyframes for position, spin and shadow. A shared WebGL context ray-marches a signed-distance rounded cube, reading the rotation straight out of a hidden CSS 3D cube's computed transform, and copies the image into each die's own 2D canvas. The spin always ends on whole turns, so the rolled face points at the viewer when the die stops. A flat CSS die then cross-fades in at the same size and place.

Source of truth, all read on 2026-11-19:

- `src/client/Dice.tsx` (252 lines). Tray buttons, throw simulation, timing sync, DOM.
- `src/client/dieRenderer.ts` (152 lines). WebGL ray-marched rounded cube.
- `src/client/style.css` lines 505 to 541 and 705. Die sizes, colours, CSS fallback cube, shadow, cross-fade.
- `src/game/match.ts` lines 37, 38 and 262 to 289. `DICE_REST_MS`, `DicePresentation`, `performRoll`.
- `src/game/turn.ts` lines 22, 23 and 31 to 40. `rollDice`.
- `src/game/view.ts`. Fields sent to clients, including `serverNow`.
- `src/client/sound.ts`. The roll sound, stretched to the throw duration.
- `src/client/References.tsx` and `src/client/GameTable.tsx`. Result highlight and the "Rolled X + Y" label.

The monorepo copies of `Dice.tsx` and `dieRenderer.ts` are byte-identical to the standalone repo `~/boardgames/machikoro2` (checked with `diff -q`).

## 1. What the player sees, moment by moment

The throw duration is random per roll, between 3000 and 5000 ms (`3000 + Math.floor(Math.random() * 2001)`, server side). Call it `D`. The simulation has 100 samples spread over `D`, so one sample is 30 to 50 ms.

1. **Choose and throw (active player only).** Under the turn heading are two small toggle buttons drawn as SVG dice glyphs (one die, two dice) and a primary button labelled "Click to throw die". Choosing a count is sent to the server (`dice-select`) so other players see the odds table switch. Clicking throw sends `{ type: 'roll', dice }`, disables the controls and changes the label to "Throwing…" for up to 2500 ms.
2. **Entry, t = 0.** The die (76 x 76 px) appears at a random point on one of the four edges of the Market panel. That panel is the dice tray. It starts tilted (rotateX 38°, rotateY -26°, rotateZ 16°) and lifted 23 to 37 px toward the viewer, so it looks bigger and higher up. With two dice, die 0 is pink and die 1 is green. A single die is pink or green at random.
3. **Flight and tumble.** The die flies inward at 3.6 to 5.9 % of the tray width or height per sample. It arcs up and drops under gravity. It turns 3 full turns about X, 2 about Y and 1 about Z, in a random direction for X and Y. The spin's progress follows a simulated angular speed, so it spins fast in the air and slows hard on each landing. The soft table shadow stays on the table and grows and fades as the die rises (scale up to about 1.3, opacity down to 0.3).
4. **Bounces.** On each touchdown that is faster than 2.6 units per sample, the die bounces back up at 44 % of its fall speed, and loses 22 % of its travel speed and 26 % of its spin. When it reaches a tray edge (32 px inside the panel border), it reflects off the wall at 62 % speed with 15 % of its spin lost. On the table it slides and slows by 11 % per sample.
5. **Settle, t = D.** The die stops. Its rotation is now exactly whole turns, so the rolled number faces the viewer, sitting half a die deep so the top face is at the table plane. About 100 ms after `D` (the server's `resolution.at`), the game moves on to the red-card stage.
6. **Flat swap, D to D + 250 ms.** A flat CSS face (rounded square, CSS-grid pips) fades in over the 3D die in 250 ms ease-out. The 3D canvas and cube are hidden after that 250 ms, so there is no pop.
7. **Result highlight, D + about 100 ms.** Once the server leaves the `roll` stage, the turn panel shows "Rolled 3 + 5 = 8" (or "Rolled 4" with one die). The odds tables highlight the rolled total's column header and the cell for that total and dice count in `--highlight` colours. Nothing glows on the die itself.
8. **Rest and fade.** The flat dice stay on the market for `DICE_REST_MS` = 7000 ms, then fade out over 600 ms together with their shadows. They are gone at `D + 7600` ms.

Sound. Six short triangle-wave clacks (210, 155, 230, 160, 260 and 180 Hz) at 0, 0.20, 0.39, 0.75, 1.08 and 1.34 s, with every offset scaled by `D / 1650`. The clacks therefore spread across the whole throw.

Reduced motion (`prefers-reduced-motion: reduce`). The die is placed at its resting spot with its final rotation at once, `settled` is set immediately, the flat face appears with no transition, and the rAF repaint loop runs only once.

Late joiners and slow clients. Every animation is seeked to the roll's true age, so a player who reconnects at 2 s sees the die mid-air at the same spot as everyone else.

Several rolls in quick succession. `DiceBoard` keeps a list keyed by `rollVersion` and keeps an older roll on screen until its own 7.6 s fade ends.

## 2. Rendering

**Technique.** These are hybrid DOM and WebGL dice, layered like this.

- `.dice-flight` is an absolutely positioned layer over the whole Market panel (`inset: 0`, `z-index: 8`, `perspective: 850px`, `pointer-events: none`). It is clipped to the panel's 16 px rounded corners.
- Each `.flying-die` is a 76 px box with `transform-style: preserve-3d`. Its Web Animation moves it with `translate3d(x, y - lift*0.4, lift)`. The `y - lift*0.4` term makes a rising die drift up the screen as well as grow, which fakes a camera looking slightly down the table.
- Inside it, `.die-cube` is a real CSS 3D cube. Its Web Animation drives the rotation. Normally it is `visibility: hidden` and serves only as a **rotation source**. Each animation frame, `getComputedStyle(cube).transform` returns a `matrix3d(...)`. Its 3x3 rotation goes to the shader.
- `.die-canvas` is a 2D canvas, 175 % of the die size and centred (`inset: -37.5%`) so a corner-on cube is not clipped. Its pixel size is `round(76 * 1.75 * min(devicePixelRatio, 3))`.
- `dieRenderer.ts` keeps **one** off-screen WebGL 1 canvas (antialias off) for every die. It draws at twice the target size, then `drawImage`s the result down into each die's 2D canvas with `imageSmoothingQuality = 'high'`. That gives 2x supersampled edges, and one context serves any number of dice without hitting browser context limits.
- `.die-flat` is a flat CSS die face (grid pips). It fades in at rest, then the 3D layers are hidden.
- `.die-shadow` is a sibling blurred rounded square, animated separately so it stays on the table.

**Fallback.** If WebGL is missing, the shader fails to compile, or the context is lost, `drawDie` returns false. `RolledDice` then sets `solid = false`, and the CSS cube shows instead. That cube has six faces with pips, plus two inner "core" layers (a rounded shell at 47.5 % depth and a square block at 42 %) that fill the gaps the rounded corners would leave. Each face has a fixed shade: sides 9 % darker, top 12 % lighter, bottom 16 % darker.

**Geometry (shader).** Rounded box SDF with half-size 1 and corner radius `RADIUS = 0.34` half-sizes. That is 17 % of the full side, which matches the flat face's `border-radius: 17%`. The view is orthographic. Rays start at z = 3 and go along -z in die space (the rotation is applied to origin and direction), with up to 48 march steps, a hit below 0.0015, and a cut-off at 6. Normals come from central differences with eps 0.002. Axes follow CSS (x right, y down, z toward the viewer), so the computed CSS matrix can be used as is.

**Pips.** A 3x3 grid on each face, with step `PIP_STEP = 0.5067` and pip radius `PIP_RADIUS = 0.157` (half-size units). These come from the flat face. Its 12 % padding leaves a 76 % grid of 25.33 % cells, and each pip is 62 % of a cell wide. Cells are numbered 0 to 8, row-major from the top left:

| Value | Cells lit |
|---|---|
| 1 | 4 |
| 2 | 0, 8 |
| 3 | 0, 4, 8 |
| 4 | 0, 2, 6, 8 |
| 5 | 0, 2, 4, 6, 8 |
| 6 | 0, 2, 3, 5, 6, 8 |

Pip edges are anti-aliased with `smoothstep` over `3 * EXTENT / size`. The CSS `pips` array in `Dice.tsx` uses the same table.

**Face layout.** `dieFaces(face)` returns the values on front, back, right, left, top and bottom. Front is the rolled face. Opposite faces sum to 7. The side is 2 when the roll is 1 or 6, otherwise 1. The top is the smallest of 1, 2 and 3 not already used.

**Colours.** CSS custom properties are read by the shader through `getComputedStyle`.

| Die | `--die-base` | `--die-pip` |
|---|---|---|
| pink (default) | `#ff69ae` | `#30203a` |
| green | `#14864d` | `#fff8ee` |

Flat and CSS faces also get a 1 px inset outline 14 % darker than the base.

**Lighting.** One directional light at `normalize(-0.35, -0.5, 0.8)`, which is upper left and toward the viewer. Diffuse is `shade = clamp(0.64 + 0.36 * dot(N, L) / L.z, 0.46, 1.07)`, scaled so a face pointing straight at the viewer gets exactly 1.0. The landed die is therefore exactly the flat die's colour. Specular is `pow(max(dot(reflect(-L, N), viewZ), 0), 26) * 0.2`, added on top. The output is opaque where the ray hits and transparent elsewhere.

**Shadow.** `.die-shadow` is 76 px, `margin-top: 8px`, `border-radius: 22%`, `background: #0000004d` (black at 30 %), `filter: blur(7px)`. It is animated with `translate(x, y) scale(1 + lift/110)` and `opacity: max(0.3, 1 - lift/60)`. It does not take the `-lift*0.4` screen offset, so it stays on the table while the die rises above it.

**Libraries and versions** (from `package.json`). No library draws the dice. They use browser APIs only: WebGL 1, Canvas 2D, the Web Animations API (`Element.animate`), `ResizeObserver`, `matchMedia` and Web Audio.

| Package | Version | Role for dice |
|---|---|---|
| react | 19.3.1 | Components (`DiceTray`, `DiceBoard`, `RolledDice`) |
| react-dom | 19.3.1 | Rendering |
| three | 0.187.0 | **Not used by dice.** Only the 3D city (`src/client/city3d/*`) |
| @fontsource-variable/dm-sans | 5.3.0 | UI font only |
| @fontsource/dm-serif-text | 5.3.0 | UI font only |
| typescript (dev) | 7.0.2 | |
| vite (dev) | 8.3.8 | |
| @types/react, @types/react-dom (dev) | 19.3.0 | |
| @types/three (dev) | 0.187.0 | |
| @playwright/test (dev) | 1.65.0 | `e2e/turn-flow.spec.ts` checks the keyframes and the settled flat face |
| wrangler (dev) | 4.160.1 | Cloudflare Worker that owns the roll |

## 3. Physics

**Engine.** None. `throwFrames()` in `Dice.tsx` is a hand-written, deterministic, fixed-step integrator. It runs 100 steps once per die per layout, then becomes keyframes. The browser interpolates between keyframes linearly (the WAAPI default). Units are pixels per sample for x and y, and "lift" units per sample for height.

**Random source.** An LCG seeded per die, `seed = seed * 1664525 + 1013904223 (mod 2^32)`. Die `i` uses `presentation.seed + i * 719`. The seed is a server-chosen 32-bit integer, so every client builds the same throw.

**Constants**, all per sample:

| Quantity | Value |
|---|---|
| Tray (area for the die's top-left corner) | `width = panelWidth - 76 - 64`, `height = panelHeight - 76 - 64` (32 px margin per side), measured from a 32 px origin |
| Start | random edge (0 left, 1 right, 2 top, 3 bottom), random position along it |
| Launch speed | `force = 0.036 + random * 0.023` (3.6 to 5.9 % of the tray size per sample), sent inward from the chosen edge; the other axis gets a random sign |
| Initial lift | `23 + random * 14` |
| Initial upward speed `vz` | `2 + random * 2` |
| Gravity | `vz -= 0.64` each sample while airborne |
| Floor bounce | if impact `vz < -2.6`, then `vz = -vz * 0.44`; otherwise the die stops vertically |
| Floor impact losses | `vx, vy *= 0.78`; `angularSpeed *= 0.74` |
| Wall bounce | reflect position; `v *= -0.62`; `angularSpeed *= 0.85` |
| Drag | airborne `v *= 0.987`, spin `*= 0.965`; on the table `v *= 0.89`, spin `*= 0.89` |
| Stop thresholds | on the table, speed `< 0.18` sets v to 0; spin `< 0.009` sets spin to 0 |
| Spin | `angularSpeed` starts at 1; `tumble += angularSpeed` each sample |
| Rotation path | `rotateX(38 → ±1080°) rotateY(-26 → ±720°) rotateZ(16 → 360°)`, interpolated by `tumble / totalTumble` |
| Depth offset | `translateZ(-38px)` (half the die), so the face that lands up is at the table plane at full size |

There is no die-to-die collision. Two dice fly through each other if their paths cross.

**Forcing the outcome.** The server decides the outcome. The animation only shows it.

1. The Worker gets `roll`. `performRoll` calls `rollDice(count, random)` (`Math.floor(random() * 6) + 1` per die) and stores `game.roll`. In the same step it sets `dicePresentation = { startedAt: Date.now(), duration, seed }` and `dieColors`.
2. The client puts the rolled value on the cube's **front** (+z, facing the viewer) through `dieFaces(face)`, which fills the shader's `faces[6]` uniform and the fallback cube's faces.
3. The rotation keyframes end at whole turns (1080° or -1080°, 720° or -720°, 360°), which is the identity matrix. Whatever the tumble did, the front face (the rolled value) points at the viewer on the last frame. The code comment reads: "End on whole rotations so the server-selected face is already up before the flat die appears."
4. The flat `.die-flat` shows `<Pips face={face} />` at the same size and spot, so the swap is invisible.

**Timing sync with game state.**

- The server sends `serverNow: Date.now()` in every view. The client's roll age is `max(0, serverNow - startedAt) + max(0, Date.now() - receivedAt)`. That is server-side elapsed time plus local time since the message arrived, so clock skew between machines cancels out.
- Each Web Animation is seeked with `animation.currentTime = min(age, D)`. Fades are seeked with `currentTime = age`.
- A `ResizeObserver` on the tray re-runs `place()` when the panel resizes. It cancels and rebuilds the keyframes for the new size, at the same age.
- The game state waits for the dice. With pacing on (`delay >= 500`), `performRoll` sets `resolvingStep = 'roll'` and schedules the red stage at `D + 100` ms. The UI hides the result (the "Rolled" label and the odds highlight) while `resolutionStage === 'roll'`.
- `settled` is set by `setTimeout(remaining)`, and the dice are removed at `D + 7000 + 600` ms.
- The roll sound's note offsets are multiplied by `D / 1650`.
- `throwMotion` (a clamped `{x, y}` in -1 to 1) is accepted by the Worker and stored, but the current client sends no motion and `Dice.tsx` never reads it. It is a vestigial hook.

## 4. Complete code, verbatim

Each file below is copied byte for byte from the repo's `machi-koro-2` folder. Excerpts are marked with their line ranges.

### src/client/dieRenderer.ts (whole file)

```ts
// Draws a die as one solid rounded cube. A single shared WebGL context ray-marches the shape and
// the result is copied into each die's own 2D canvas, so any number of dice can be on the table.

/** Half-widths of the square the die is drawn into, in die half-sizes: room for a cube seen corner-on. */
export const DIE_CANVAS_SCALE = 1.75;

const vertex = 'attribute vec2 corner; void main() { gl_Position = vec4(corner, 0., 1.); }';

// Axes follow CSS (x right, y down, z toward the viewer) so the cube's computed transform can be used as is.
// The corner radius and pip layout match the flat .die-flat face that takes over once the die has landed.
const fragment = `
precision highp float;
uniform float size;
uniform mat3 turn;
uniform vec3 base;
uniform vec3 pip;
uniform float faces[6];
const float RADIUS = .34;
const float EXTENT = ${DIE_CANVAS_SCALE.toFixed(2)};
const float PIP_STEP = .5067;
const float PIP_RADIUS = .157;

float body(vec3 p) {
  vec3 q = abs(p) - (1. - RADIUS);
  return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - RADIUS;
}

float pipCover(float value, vec2 at, float blur) {
  vec2 cell = clamp(floor(at / PIP_STEP + .5), -1., 1.);
  float index = (cell.y + 1.) * 3. + cell.x + 1.;
  bool center = index == 4.;
  bool falling = index == 0. || index == 8.;
  bool rising = index == 2. || index == 6.;
  bool middle = index == 3. || index == 5.;
  bool shown = value < 1.5 ? center : value < 2.5 ? falling : value < 3.5 ? (falling || center)
    : value < 4.5 ? (falling || rising) : value < 5.5 ? (falling || rising || center) : (falling || rising || middle);
  if (!shown) return 0.;
  return 1. - smoothstep(PIP_RADIUS - blur, PIP_RADIUS + blur, length(at - cell * PIP_STEP));
}

void main() {
  vec2 screen = (gl_FragCoord.xy / size * 2. - 1.) * EXTENT;
  screen.y = -screen.y;
  vec3 origin = vec3(screen, 3.) * turn;
  vec3 ray = vec3(0., 0., -1.) * turn;
  float travelled = 0.;
  bool hit = false;
  for (int step = 0; step < 48; step++) {
    float gap = body(origin + ray * travelled);
    if (gap < .0015) { hit = true; break; }
    travelled += gap;
    if (travelled > 6.) break;
  }
  if (!hit) { gl_FragColor = vec4(0.); return; }
  vec3 p = origin + ray * travelled;
  vec2 e = vec2(.002, 0.);
  vec3 normal = normalize(vec3(body(p + e.xyy) - body(p - e.xyy), body(p + e.yxy) - body(p - e.yxy), body(p + e.yyx) - body(p - e.yyx)));
  vec3 a = abs(p);
  float value;
  vec2 at;
  if (a.z >= a.x && a.z >= a.y) {
    if (p.z > 0.) { value = faces[0]; at = p.xy; } else { value = faces[1]; at = vec2(-p.x, p.y); }
  } else if (a.x >= a.y) {
    if (p.x > 0.) { value = faces[2]; at = vec2(-p.z, p.y); } else { value = faces[3]; at = vec2(p.z, p.y); }
  } else {
    if (p.y < 0.) { value = faces[4]; at = vec2(p.x, p.z); } else { value = faces[5]; at = vec2(p.x, -p.z); }
  }
  vec3 color = mix(base, pip, pipCover(value, at, 3. * EXTENT / size));
  vec3 facing = turn * normal;
  vec3 light = normalize(vec3(-.35, -.5, .8));
  // A face pointing straight at the viewer keeps its exact base color, so the landed die matches the flat one.
  float shade = clamp(.64 + .36 * dot(facing, light) / light.z, .46, 1.07);
  float shine = pow(max(dot(reflect(-light, facing), vec3(0., 0., 1.)), 0.), 26.) * .2;
  gl_FragColor = vec4(color * shade + shine, 1.);
}`;

interface Renderer {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  uniforms: Record<'size' | 'turn' | 'base' | 'pip' | 'faces', WebGLUniformLocation | null>;
}

let renderer: Renderer | null | undefined;

function create(): Renderer | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader || !program) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
  }
  if (!program) return null;
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  canvas.addEventListener('webglcontextlost', () => { renderer = null; });
  return { canvas, gl, uniforms: { size: uniform('size'), turn: uniform('turn'), base: uniform('base'), pip: uniform('pip'), faces: uniform('faces') } };
}

function rgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.trim().replace('#', ''), 16);
  return [(value >> 16 & 255) / 255, (value >> 8 & 255) / 255, (value & 255) / 255];
}

/** The rotation part of a computed CSS transform, column by column. */
function rotation(transform: string) {
  const values = transform.slice(transform.indexOf('(') + 1).match(/-?[\d.]+(?:e-?\d+)?/g)?.map(Number);
  if (values?.length === 16) return [values[0], values[1], values[2], values[4], values[5], values[6], values[8], values[9], values[10]];
  if (values?.length === 6) return [values[0], values[1], 0, values[2], values[3], 0, 0, 0, 1];
  return [1, 0, 0, 0, 1, 0, 0, 0, 1];
}

/**
 * Paints the die into `target` as it is currently turned by `transform` (a computed CSS transform).
 * `faces` lists the values on the front, back, right, left, top, and bottom. Returns false when WebGL is unavailable.
 */
export function drawDie(target: HTMLCanvasElement, transform: string, faces: number[], base: string, pip: string) {
  if (renderer === undefined) {
    try { renderer = create(); } catch { renderer = null; }
  }
  const context = target.getContext('2d');
  if (!renderer || !context || renderer.gl.isContextLost()) return false;
  const { canvas, gl, uniforms } = renderer;
  // Rendering at twice the size and scaling down smooths the die's outline.
  const size = target.width * 2;
  if (canvas.width !== size) canvas.width = canvas.height = size;
  gl.viewport(0, 0, size, size);
  gl.uniform1f(uniforms.size, size);
  gl.uniformMatrix3fv(uniforms.turn, false, rotation(transform));
  gl.uniform3fv(uniforms.base, rgb(base));
  gl.uniform3fv(uniforms.pip, rgb(pip));
  gl.uniform1fv(uniforms.faces, faces);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  context.clearRect(0, 0, target.width, target.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(canvas, 0, 0, size, size, 0, 0, target.width, target.height);
  return true;
}
```

### src/client/Dice.tsx (whole file)

```tsx
import { useEffect, useRef, useState } from 'react';
import { DICE_REST_MS } from '../game/match.ts';
import type { GameView } from '../game/view.ts';
import { DIE_CANVAS_SCALE, drawDie } from './dieRenderer.ts';

const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const faces = ['front', 'back', 'right', 'left', 'top', 'bottom'];
type Color = 'pink' | 'green';

function Pips({ face }: { face: number }) {
  return pips[face].map(pip => <i key={pip} style={{ gridArea: `${Math.floor(pip / 3) + 1} / ${pip % 3 + 1}` }} />);
}

/** The values on the front, back, right, left, top, and bottom of a die showing `face`. */
function dieFaces(face: number) {
  const side = face === 1 || face === 6 ? 2 : 1;
  const top = [1, 2, 3].find(number => ![face, 7 - face, side, 7 - side].includes(number)) ?? 3;
  return [face, 7 - face, side, 7 - side, top, 7 - top];
}

// The canvas draws the die as a true rounded cube. The cube of flat faces carries the tumble
// animation the canvas follows, and is what shows if WebGL is unavailable.
function Die({ face, color }: { face: number; color: Color }) {
  return <span className="die-cube" data-die-color={color} aria-hidden="true">
    {['die-inner', ''].flatMap(layer => faces.map(name => <span className={`die-core ${layer} die-${name}`} key={layer + name} />))}
    {dieFaces(face).map((number, i) => <span className={`die-side die-${faces[i]}`} key={i}>
      <Pips face={number} />
    </span>)}
  </span>;
}

export function DiceGlyph({ count }: { count: 1 | 2 }) {
  return <svg className="dice-glyph" viewBox={count === 1 ? '0 0 16 16' : '0 0 31 16'} aria-hidden="true">
    {Array.from({ length: count }, (_, index) => <g key={index} transform={`translate(${index * 15} 0)`}>
      <rect x="1" y="1" width="13" height="13" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="5" cy="5" r="1" fill="currentColor" /><circle cx="10" cy="10" r="1" fill="currentColor" />
      {index === 0 && <circle cx="7.5" cy="7.5" r="1" fill="currentColor" />}
    </g>)}
  </svg>;
}

export function DiceTray({ selected, onSelect, onThrow }: {
  selected?: 1 | 2;
  onSelect: (dice: 1 | 2) => boolean;
  onThrow: (dice: 1 | 2) => boolean;
}) {
  const [count, setCount] = useState<1 | 2>(selected ?? 1);
  const [pending, setPending] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timeout.current), []);
  function throwDice() {
    if (pending || !onThrow(count)) return;
    setPending(true);
    timeout.current = setTimeout(() => setPending(false), 2500);
  }
  return <div className="dice-tray">
    <div className="dice-choices" role="group" aria-label="Dice count">
      {([1, 2] as const).map(value => <button key={value} type="button" className="dice-choice"
        disabled={pending} aria-pressed={count === value} aria-label={value === 1 ? 'Select one die' : 'Select two dice'}
        onClick={() => { if (onSelect(value)) setCount(value); }}><DiceGlyph count={value} /></button>)}
    </div>
    <button className="primary throw-dice" type="button" disabled={pending} onClick={throwDice}>
      {pending ? 'Throwing…' : 'Click to throw die'}
    </button>
  </div>;
}

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function throwFrames(width: number, height: number, size: number, random: () => number) {
  const edge = Math.floor(random() * 4);
  let x = edge === 0 ? 0 : edge === 1 ? width : random() * width;
  let y = edge === 2 ? 0 : edge === 3 ? height : random() * height;
  const force = .036 + random() * .023;
  let vx = (edge === 0 ? 1 : edge === 1 ? -1 : random() < .5 ? -1 : 1) * width * force;
  let vy = (edge === 2 ? 1 : edge === 3 ? -1 : random() < .5 ? -1 : 1) * height * force;
  let lift = 23 + random() * 14;
  let vz = 2 + random() * 2;
  let angularSpeed = 1;
  let tumble = 0;
  const samples = 100;
  const frames = Array.from({ length: samples + 1 }, (_, frame) => {
    if (frame > 0) {
      if (lift > 0 || vz > 0) {
        vz -= .64;
        lift += vz;
        if (lift <= 0) {
          lift = 0;
          vz = vz < -2.6 ? -vz * .44 : 0;
          vx *= .78;
          vy *= .78;
          angularSpeed *= .74;
        }
      }
      x += vx;
      y += vy;
      if (x < 0 || x > width) {
        x = x < 0 ? -x : 2 * width - x;
        vx *= -.62;
        angularSpeed *= .85;
      }
      if (y < 0 || y > height) {
        y = y < 0 ? -y : 2 * height - y;
        vy *= -.62;
        angularSpeed *= .85;
      }
      const airborne = lift > 0;
      vx *= airborne ? .987 : .89;
      vy *= airborne ? .987 : .89;
      angularSpeed *= airborne ? .965 : .89;
      if (!airborne && Math.hypot(vx, vy) < .18) vx = vy = 0;
      if (!airborne && angularSpeed < .009) angularSpeed = 0;
      tumble += angularSpeed;
    }
    return { offset: frame / samples, x, y, lift, tumble };
  });
  // End on whole rotations so the server-selected face is already up before the flat die appears.
  const pitch = random() < .5 ? -1080 : 1080;
  const yaw = random() < .5 ? -720 : 720;
  const total = frames.at(-1)!.tumble;
  return {
    travel: frames.map(({ offset, x, y, lift }) => ({
      offset, transform: `translate3d(${x}px,${y - lift * .4}px,${lift}px)`,
    })),
    // The table shadow stays on the surface, spreading and fading while the die is in the air.
    shadow: frames.map(({ offset, x, y, lift }) => ({
      offset, transform: `translate(${x}px,${y}px) scale(${1 + lift / 110})`, opacity: Math.max(.3, 1 - lift / 60),
    })),
    // The cube sits half its depth behind the table plane, so the face that lands up is drawn at the flat die's exact size and position.
    spin: frames.map(({ offset, tumble }) => {
      const progress = tumble / total;
      return { offset, transform: `translateZ(${-size / 2}px) rotateX(${38 + (pitch - 38) * progress}deg) rotateY(${-26 + (yaw + 26) * progress}deg) rotateZ(${16 + 344 * progress}deg)` };
    }),
  };
}

interface ReceivedRoll { game: GameView; receivedAt: number }

function rollAge({ game, receivedAt }: ReceivedRoll) {
  return Math.max(0, (game.serverNow ?? receivedAt) - game.dicePresentation!.startedAt) + Math.max(0, Date.now() - receivedAt);
}

export function DiceBoard({ game }: { game: GameView }) {
  const [rolls, setRolls] = useState<ReceivedRoll[]>(() => game.dicePresentation ? [{ game, receivedAt: Date.now() }] : []);
  const at = game.dicePresentation?.startedAt;
  useEffect(() => {
    setRolls(previous => {
      if (!game.dicePresentation) return previous.length ? [] : previous;
      const live = previous.filter(roll => rollAge(roll) < roll.game.dicePresentation!.duration + DICE_REST_MS + 600);
      return live.some(roll => roll.game.rollVersion === game.rollVersion) ? live : [...live, { game, receivedAt: Date.now() }];
    });
  }, [game.rollVersion, at]);
  return rolls.map(roll => <RolledDice key={roll.game.rollVersion} roll={roll} />);
}

function RolledDice({ roll }: { roll: ReceivedRoll }) {
  const { game } = roll;
  const board = useRef<HTMLDivElement>(null);
  const presentation = game.dicePresentation;
  const [visible, setVisible] = useState(() => !!presentation && rollAge(roll) < presentation.duration + DICE_REST_MS + 600);
  const [settled, setSettled] = useState(false);
  const [solid, setSolid] = useState(true);
  useEffect(() => {
    const element = board.current;
    if (!element || !presentation) return;
    const age = rollAge(roll);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const remaining = Math.max(0, presentation.duration - age);
    const settle = setTimeout(() => setSettled(true), reduce ? 0 : remaining);
    const hide = setTimeout(() => setVisible(false), remaining + Math.max(0, presentation.duration + DICE_REST_MS + 600 - Math.max(age, presentation.duration)));
    let animations: Animation[] = [];
    let frame = 0;
    function paint() {
      if (!element) return;
      const scale = Math.min(devicePixelRatio || 1, 3);
      for (const piece of element.querySelectorAll<HTMLElement>('.flying-die')) {
        const cube = piece.querySelector<HTMLElement>('.die-cube');
        const canvas = piece.querySelector('canvas');
        if (!cube || !canvas) return;
        const pixels = Math.round(piece.offsetWidth * DIE_CANVAS_SCALE * scale);
        if (pixels && canvas.width !== pixels) canvas.width = canvas.height = pixels;
        const style = getComputedStyle(cube);
        if (!drawDie(canvas, style.transform, dieFaces(Number(piece.dataset.face)),
          style.getPropertyValue('--die-base'), style.getPropertyValue('--die-pip'))) return setSolid(false);
      }
    }
    function follow() {
      paint();
      if (!reduce && rollAge(roll) < presentation!.duration + 200) frame = requestAnimationFrame(follow);
    }
    function place() {
      if (!element) return;
      animations.forEach(animation => animation.cancel());
      const elapsed = rollAge(roll);
      const { width, height } = element.getBoundingClientRect();
      const shadows = element.querySelectorAll<HTMLElement>('.die-shadow');
      animations = Array.from(element.querySelectorAll<HTMLElement>('.flying-die')).flatMap((piece, index) => {
        const margin = 32;
        const random = seeded(presentation!.seed + index * 719);
        const { travel, spin, shadow } = throwFrames(Math.max(0, width - piece.offsetWidth - margin * 2),
          Math.max(0, height - piece.offsetHeight - margin * 2), piece.offsetWidth, random);
        const last = travel.at(-1)!.transform;
        const movement = piece.animate(reduce ? [{ transform: last }, { transform: last }] : travel,
          { duration: presentation!.duration, fill: 'both' });
        movement.currentTime = Math.min(elapsed, presentation!.duration);
        const cube = piece.querySelector('.die-cube')!;
        const rotation = cube.animate(spin, { duration: presentation!.duration, fill: 'both' });
        rotation.currentTime = reduce ? presentation!.duration : Math.min(elapsed, presentation!.duration);
        const fade = piece.animate([{ opacity: 1 }, { opacity: 0 }], {
          delay: presentation!.duration + DICE_REST_MS, duration: 600, fill: 'forwards',
        });
        fade.currentTime = elapsed;
        const cast = shadows[index];
        if (!cast) return [movement, rotation, fade];
        const resting = shadow.at(-1)!;
        const ground = cast.animate(reduce ? [resting, resting] : shadow, { duration: presentation!.duration, fill: 'both' });
        ground.currentTime = Math.min(elapsed, presentation!.duration);
        const groundFade = cast.animate([{ opacity: resting.opacity }, { opacity: 0 }], {
          delay: presentation!.duration + DICE_REST_MS, duration: 600, fill: 'forwards',
        });
        groundFade.currentTime = elapsed;
        return [movement, rotation, fade, ground, groundFade];
      });
      paint();
    }
    const observer = new ResizeObserver(place);
    observer.observe(element);
    place();
    follow();
    return () => {
      observer.disconnect(); cancelAnimationFrame(frame); animations.forEach(animation => animation.cancel());
      clearTimeout(settle); clearTimeout(hide);
    };
  }, [presentation?.startedAt, presentation?.duration, presentation?.seed]);
  if (!visible || !game.dice?.length) return null;
  return <div className="dice-flight" ref={board} data-settled={settled || undefined} role="img" aria-label={`Rolled ${game.dice.join(' and ')}`}>
    {game.dice.map((_, index) => <span className="die-shadow" key={`shadow-${index}`} />)}
    {game.dice.map((face, index) => {
      const color = game.dieColors?.[index] ?? (index ? 'green' : 'pink');
      return <span className="flying-die" key={index} data-face={face} data-solid={solid || undefined}>
        <canvas className="die-canvas" aria-hidden="true" />
        <Die face={face} color={color} />
        <span className="die-flat" data-die-color={color}><Pips face={face} /></span>
      </span>;
    })}
  </div>;
}
```

### src/client/style.css, lines 505-541 (dice block)

```css

/* ───────────── Dice ───────────── */
.dice-flight { pointer-events: none; position: absolute; inset: 0; z-index: 8; perspective: 850px; clip-path: inset(0 round var(--radius-xl)); }
.flying-die, .die-shadow { --die-size: 76px; position: absolute; top: 32px; left: 32px; width: var(--die-size); height: var(--die-size); }
.flying-die { display: block; transform-style: preserve-3d; }
.die-shadow { margin-top: 8px; border-radius: 22%; background: #0000004d; filter: blur(7px); }
.die-cube, .die-flat { --die-base: #ff69ae; --die-pip: #30203a; }
:is(.die-cube, .die-flat)[data-die-color="green"] { --die-base: #14864d; --die-pip: #fff8ee; }
.die-cube { position: relative; display: block; width: var(--die-size); height: var(--die-size); transform-style: preserve-3d; }
.die-side, .die-flat, .die-core { position: absolute; inset: 0; }
.die-side, .die-flat {
  display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); place-items: center; padding: 12%; border-radius: 17%;
  background: var(--die-base); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--die-base), #000 14%);
}
.die-side i, .die-flat i { width: 62%; aspect-ratio: 1; border-radius: 50%; background: var(--die-pip); }
.die-side, .die-core { --depth: calc(var(--die-size) / 2); backface-visibility: hidden; }
/* Two nested bodies inside the faces close the gaps the rounded corners leave: a rounded shell just under the surface, then a square block. */
.die-core { --depth: calc(var(--die-size) * .475); inset: 2.5%; border-radius: 15%; background: color-mix(in srgb, var(--die-base), #000 7%); }
.die-core.die-inner { --depth: calc(var(--die-size) * .42); inset: 8%; border-radius: 0; background: color-mix(in srgb, var(--die-base), #000 12%); }
.die-front { transform: translateZ(var(--depth)); }
.die-back { transform: rotateY(180deg) translateZ(var(--depth)); }
.die-right { transform: rotateY(90deg) translateZ(var(--depth)); }
.die-left { transform: rotateY(-90deg) translateZ(var(--depth)); }
.die-top { transform: rotateX(90deg) translateZ(var(--depth)); }
.die-bottom { transform: rotateX(-90deg) translateZ(var(--depth)); }
/* Fixed shading per face gives the tumble depth; the face that lands up keeps the flat die's exact color. */
.die-side:is(.die-right, .die-left) { background: color-mix(in srgb, var(--die-base), #000 9%); }
.die-side.die-top { background: color-mix(in srgb, var(--die-base), #fff 12%); }
.die-side.die-bottom { background: color-mix(in srgb, var(--die-base), #000 16%); }
/* The canvas shows the die as one solid rounded cube; it is drawn larger than the die so a corner-on view fits. */
.die-canvas { display: none; position: absolute; inset: -37.5%; width: 175%; height: 175%; }
.flying-die[data-solid] .die-canvas { display: block; }
.flying-die[data-solid] .die-cube { visibility: hidden; }
/* Once landed, the flat face fades in over the identical top-down view, then the 3D die is dropped. */
.die-flat { opacity: 0; transform: translateZ(.5px); transition: opacity .25s ease-out; }
.dice-flight[data-settled] .die-flat { opacity: 1; }
.dice-flight[data-settled] :is(.die-cube, .die-canvas) { visibility: hidden; transition: visibility 0s .25s; }
```

### src/client/style.css, lines 703-708 (reduced motion, dice line is 705)

```css
  .confetti { display: none; }
  .card-preview { animation-duration: .01s !important; }
  .die-flat, .dice-flight[data-settled] :is(.die-cube, .die-canvas) { transition: none; }
  .modifier-pulse { animation-timing-function: steps(1, end); animation-name: modifier-steady; }
  @keyframes modifier-steady { from { opacity: 1; } to { opacity: 0; } }
}
```

### src/client/style.css, line 31 (token used by .dice-flight)

```css
  --radius-xl: 16px;
```

### src/client/style.css, lines 236-238 (result highlight in odds table)

```css
.odds-table td[data-zero]:not([data-hit]) { color: var(--muted); }
.odds-table td[data-payout] { position: relative; background: var(--odds-payout-bg); color: var(--ink); font-weight: 700; cursor: help; }
.odds-table [data-hit], .odds-table td[data-payout][data-hit] { background: var(--highlight); color: var(--highlight-ink); font-weight: 700; }
```

### src/game/turn.ts, lines 22-40 (the authoritative roll)

```ts
type Die = 1 | 2 | 3 | 4 | 5 | 6;
type Dice = [Die] | [Die, Die];

export interface Roll {
  dice: Dice;
  total: number;
  doubles: boolean;
}

export function rollDice(count: 1 | 2, random: () => number): Roll {
  if (count !== 1 && count !== 2) throw new Error('Choose one or two dice.');
  const die = () => (Math.floor(random() * 6) + 1) as Die;
  const dice: Dice = count === 1 ? [die()] : [die(), die()];
  return {
    dice,
    total: dice.reduce<number>((sum, face) => sum + face, 0),
    doubles: dice.length === 2 && dice[0] === dice[1],
  };
}
```

### src/game/match.ts, lines 37-38 (constants)

```ts
export const DICE_REST_MS = 7000;
export interface DicePresentation { startedAt: number; duration: number; seed: number }
```

### src/game/match.ts, lines 256-289 (scheduleResolution, performRoll)

```ts
function scheduleResolution(game: Match, stage: NonNullable<Match['resolution']>['stage'], delay: number) {
  game.choice = null;
  game.phase = 'resolve';
  game.resolution = { stage, at: Date.now() + delay };
}

function performRoll(game: Match, dice: 1 | 2, random: () => number, delay: number, motion?: ThrowMotion) {
  const roll = rollDice(dice, random);
  game.roll = roll;
  game.rollCoinChanges = {};
  delete game.landmarkTriggers;
  delete game.propertyActivations;
  game.rollVersion = game.version + 1;
  game.receivedCoins = false;
  const active = activePlayer(game);
  const stats = playerStats(game, active.id);
  if (stats.rollCount === undefined) {
    const history = rollHistory(game, active.id);
    if (history.diceUsed === stats.diceCount) stats.rollCount = history.count;
  }
  log(game, active, `rolls ${roll.dice.join(' + ')}${dice === 2 ? ` = ${roll.total}` : ''}.`, 'roll');
  game.throwMotion = motion;
  delete game.diceSelection;
  game.dicePresentation = { startedAt: Date.now(), duration: 3000 + Math.floor(Math.random() * 2001), seed: Math.floor(Math.random() * 2 ** 32) };
  game.dieColors = dice === 2 ? ['pink', 'green'] : [Math.random() < .5 ? 'pink' : 'green'];
  if (stats.rollCount !== undefined) stats.rollCount++;
  stats.lastDice = dice;
  stats.diceTotal += roll.total;
  stats.diceCount += dice;
  if (delay) {
    game.resolvingStep = 'roll';
    scheduleResolution(game, 'red', delay >= 500 ? game.dicePresentation.duration + 100 : delay);
  } else resolveEstablishments(game, undefined, 0);
}
```

### src/game/view.ts, lines 34-42 (GameView dice fields)

```ts
  dice: number[] | null;
  rollVersion?: number;
  rollCoinChanges?: Record<string, number>;
  dicePresentation?: DicePresentation;
  serverNow?: number;
  diceSelection?: 1 | 2;
  dieColors?: ('pink' | 'green')[];
  throwMotion?: ThrowMotion;
  resolutionStage?: ResolutionStage | 'roll';
```

### src/game/view.ts, lines 132-133 (fields filled per view)

```ts
    dieColors: game.dieColors, throwMotion: game.throwMotion, resolutionStage: game.resolvingStep,
    dicePresentation: game.dicePresentation, diceSelection: game.phase === 'roll' ? game.diceSelection ?? lastDice : game.diceSelection, serverNow: Date.now(),
```

### src/worker/game-commands.ts, lines 42-59 (dice-select and roll commands)

```ts
    case 'dice-select': {
      const game = room.game;
      if (game.phase !== 'roll' || game.players[game.activeSeat].id !== playerId || (data.dice !== 1 && data.dice !== 2)) {
        throw new RuleError('Choose dice on your turn.');
      }
      if (game.diceSelection === data.dice) return false;
      game.diceSelection = data.dice;
      break;
    }
    case 'roll':
      if (data.dice !== 1 && data.dice !== 2) throw new RuleError('Choose one or two dice.');
      const input = data.motion;
      const component = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
        ? Math.max(-1, Math.min(1, value)) : 0;
      const motion = input && typeof input === 'object' && 'x' in input && 'y' in input
        ? { x: component(input.x), y: component(input.y) } : undefined;
      applyMatchAction(room.game, playerId, { type: 'roll', dice: data.dice, motion }, random, delay);
      break;
```

### src/client/GameTable.tsx, lines 140-144 (roll label and tray)

```tsx
      {game.dice && game.phase !== 'roll' && game.resolutionStage !== 'roll' && <span className="roll-total">Rolled {game.dice.join(' + ')}{game.dice.length === 2 && ` = ${game.dice[0] + game.dice[1]}`}</span>}
      <div className="turn-actions">
        {turnStart !== undefined && <TurnClock start={turnStart} serverNow={game.serverNow} />}
        {online && isActive && game.phase === 'roll' && <DiceTray selected={game.diceSelection} onSelect={dice => send({ type: 'dice-select', dice })}
          onThrow={dice => send({ type: 'roll', dice })} />}
```

### src/client/GameTable.tsx, line 171 (DiceBoard inside the Market panel, .market is position: relative)

```tsx
      <DiceBoard game={game} />
```

### src/client/References.tsx, lines 32-34 (result hidden until dice land)

```tsx
  // The Worker advances past the roll only after the dice have settled.
  const revealed = game && !waitingForRoll && game.phase !== 'opening' && game.resolutionStage !== 'roll';
  const total = revealed ? game.dice?.reduce((sum, die) => sum + die, 0) : undefined;
```

### src/client/sound.ts, lines 7-9 (roll cue)

```ts
type Cue = 'roll' | 'income' | 'taken' | 'spent' | 'win' | 'activation';
const cues: Record<Cue, readonly [frequency: number, start: number, length: number][]> = {
  roll: [[210, 0, .07], [155, .20, .08], [230, .39, .06], [160, .75, .08], [260, 1.08, .06], [180, 1.34, .06]],
```

### src/client/sound.ts, lines 174-189 (cue playback, roll stretched to duration)

```ts
    for (const sound of sounds) {
      for (const [frequency, offset, length] of cues[sound]) {
        const note = context.createOscillator();
        const gain = context.createGain();
        const stretch = sound === 'roll' ? (lobby?.game?.dicePresentation?.duration ?? 1650) / 1650 : 1;
        const start = context.currentTime + offset * stretch;
        note.type = sound === 'roll' || sound === 'taken' || sound === 'activation' ? 'triangle' : 'sine';
        note.frequency.value = frequency;
        gain.gain.setValueAtTime(.001, start);
        gain.gain.exponentialRampToValueAtTime(sound === 'activation' ? .018 : .058, start + .012);
        gain.gain.exponentialRampToValueAtTime(.001, start + length);
        note.connect(gain);
        gain.connect(context.destination);
        note.start(start);
        note.stop(start + length);
      }
```

## 5. History

The dice were built in the standalone repository `~/boardgames/machikoro2` (WSL), which has 20 commits. They were then copied into the monorepo in `795bf30` ("Import five board games into a monorepo", 2026-11-14). In the monorepo, no commit since the import has touched `Dice.tsx` or `dieRenderer.ts`. The two later commits that touch `machi-koro-2` (`c3cbebb`, 3D city, and `b5383d1`, rename to Dice Mogul 2) do not change the dice.

These are the standalone-repo commits that touched `Dice.tsx`, `dieRenderer.ts`, or the dice parts of `style.css` and `match.ts`, oldest first. Messages are verbatim, with `git log` dates.

- `7940532` 2026-11-11 19:25. "Implement verified base-game cards and multiplayer match flow". This is the server roll and match flow (`match.ts` +336). `Dice.tsx` did not exist yet.
- `fe05c40` 2026-11-11 19:46. "Complete private table UI and gate Cloudflare releases in GitHub Actions"
- `ea525e0` 2026-11-11. "Polish dice, market cards, and the rematch screen (#1)". At this point the dice lived in `GameTable.tsx` and `style.css`.
- `cebf6a7` 2026-11-12 00:22. Creates `Dice.tsx` (+92). Message:
  ```
  Refresh the table and pace multiplayer turns (#2)

  * Refresh the table and pace multiplayer turns

  * Show rankings when a game ends

  * Target the highlighted turn reference in the live check

  * Base the vote threshold on connected seats
  ```
- `d85b292` 2026-11-12 02:23. "Brighten the table and animate dice, coins, and purchases (#3)". 182 lines changed in `Dice.tsx`, 74 in `match.ts`. No body.
- `65d6e84` 2026-11-12 02:32. Message:
  ```
  Synchronize dice playback and add the browser icon (#4)

  * Reveal dice odds from the shared game phase

  * Anchor dice playback to the room clock

  * Add the Machi Koro 2 browser icon
  ```
- `32e858f` 2026-11-12 04:10. Message:
  ```
  Polish room controls and celebrate finished games (#5)

  * Polish room controls and celebrate finished games

  * Keep mobile awards clear of the congratulations button
  ```
- `f45e361` 2026-11-12 05:12. "Refine card previews and add live standings" (style and match only)
- `7545ecf` 2026-11-12 12:34. "Keep card popouts on top and settle dice sooner" (79 lines changed in `Dice.tsx`)
- `2434ec0` 2026-11-12 15:14. "Add roll forecasts, property earnings, and table feedback" (odds table)
- `94271d8` 2026-11-12 15:46. "Show per-roll coin changes and refine table controls"
- `93c225f` 2026-11-13 11:04. Creates `dieRenderer.ts` (+152) and changes `Dice.tsx` (69 lines). This is the current look. Message:
  ```
  Polish the table UI, solid 3D dice, and natural confetti (#16)

  - Rebuild the stylesheet on one set of design tokens for type, spacing,
    radii, and colors; merge layered overrides and drop unused rules
  - Draw rolling dice as solid rounded cubes with a shared WebGL renderer,
    add table shadows, and land exactly on the flat 2D face
  - Give each confetti piece its own drift, sway, and tumble
  - Show the player's coin total as a large coin in the turn banner
  - Remove the Coins column from the detailed statistics

  Co-authored-by: Claude Fable 5.2 <noreply@anthropic.com>
  ```
- `07002cb` 2026-11-13. "Pick establishments from full cards and always show your coins (#17)" (style only)
- `795bf30` 2026-11-14 00:16 (monorepo). Message:
  ```
  Import five board games into a monorepo

  Beananza, Decrypto, Machi Koro 2, Quacks and Wits & Wagers, each copied
  from its standalone repository into its own folder.

  Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
  ```
- `988e122` 2026-11-14 (monorepo). Its body has one dice line, verbatim: "Machi Koro 2: market refill tests and a dice distribution script." That is `scripts/dice-distribution.mjs`, a statistics script that does not touch the visuals.

**Prompt text.** Not recoverable from the repo. `README.md`, `ARTWORK.md`, `AGENTS.md` and `RULES_AUDIT.md`, in both the monorepo and the standalone repo, have no dice brief. The only dice mention in any of them is the rules text in `RULES_AUDIT.md`. The commit messages above are the closest record of intent. I did not search Claude session transcripts.

## 6. Portable version

**Minimal file set** (React, no other runtime dependencies):

1. `dieRenderer.ts`. Copy as is. It is framework-free and exports `drawDie` and `DIE_CANVAS_SCALE`.
2. `Dice.tsx`. Copy `pips`, `faces`, `Pips`, `dieFaces`, `Die`, `seeded`, `throwFrames`, `rollAge`, `DiceBoard` and `RolledDice`. `DiceTray` and `DiceGlyph` are optional UI. Replace the `GameView` import with a small type of your own, and define `DICE_REST_MS` locally.
3. The CSS block "Dice" (`style.css` lines 505 to 541) plus the reduced-motion line. It needs `--radius-xl` (16 px here) or a literal value.
4. On the server, or the host in a peer game, per roll: `{ dice: number[], rollVersion: number, dicePresentation: { startedAt: Date.now(), duration: 3000 + rand(0..2000), seed: rand32() }, dieColors?: ('pink'|'green')[], serverNow: Date.now() }`. Hold game resolution until `startedAt + duration`.
5. Mount `<DiceBoard game={view} />` inside any `position: relative` element. That element becomes the tray.

To carry over:

- More colours: add `[data-die-color="..."]` rules with `--die-base` and `--die-pip` as 6-digit hex. The shader's `rgb()` parses only `#rrggbb`.
- A different die size: change `--die-size` (76 px). The shader is size-independent.
- Single-player or offline: set `serverNow` to `undefined` and use `startedAt = Date.now()`.

**Interface the components read** (from `GameView`): `dice: number[] | null`, `rollVersion?: number`, `dicePresentation?: { startedAt: number; duration: number; seed: number }`, `serverNow?: number`, `dieColors?: ('pink' | 'green')[]`.

**Prompt to recreate it.**

> Build reusable dice for a browser board game in React + TypeScript with no physics or 3D library. The server (or host) rolls the values and broadcasts `{ dice, rollVersion, dicePresentation: { startedAt, duration (3 to 5 s random), seed (uint32) }, serverNow }`. Each client overlays the play area with a `perspective: 850px` layer clipped to the panel's rounded corners. For each die, run a seeded (LCG) 100-step hand-written simulation. The die enters from a random tray edge, lifts and falls under gravity, bounces off the floor and the tray walls with restitution and friction, and slows its spin with the speed. Turn the samples into Web Animations API keyframes for position (`translate3d(x, y - lift*0.4, lift)`), a separate table shadow (scale and fade with height), and rotation that ends on whole turns (±1080° X, ±720° Y, 360° Z) so the rolled value, placed on the front face, faces the viewer at rest. Seek every animation to `(serverNow - startedAt) + (now - receivedAt)` so all clients match, including late joiners. Render the die by ray-marching a rounded-box SDF (corner radius 17 % of the side) in one shared off-screen WebGL canvas, 2x supersampled. Read the 3x3 rotation each frame from a hidden CSS 3D cube's computed transform, draw standard pip layouts per face (opposites sum to 7), and use one directional light normalised so a face pointing at the viewer keeps its exact base colour. Copy the result into a per-die 2D canvas at 175 % of the die size. Fall back to the visible CSS cube when WebGL fails. When it lands, cross-fade in 250 ms to a flat CSS die face at the same size and spot, keep it for 7 s, then fade it over 600 ms. Colours: pink `#ff69ae` with pips `#30203a`, green `#14864d` with pips `#fff8ee`; two dice are pink and green. Respect `prefers-reduced-motion` by jumping to the resting state. Hold game resolution until the dice land, and only then show the total.
