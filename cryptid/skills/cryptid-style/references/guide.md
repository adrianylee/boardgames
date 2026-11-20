# Cryptid style reference ("Lantern Expedition")

Source: `board-games/cryptid/public/` (`index.html`, `style.css`, `scene.js`, `app.js`, `sound.js`, `favicon.svg`). Line refs are to those files. The 3D table replaced an earlier flat SVG "Field Journal" look in commit `ab1a5a7` ("Cryptid: Lantern Expedition low-poly 3D table"); it was direction B of three low-poly prototypes in `prototypes/lowpoly.html` (A was a sunny daytime diorama, C a warm brown papercraft table).

## 1. Identity

The screen is a moonlit forest clearing at night, seen from a lantern-lit camp: a raised low-poly hex diorama ringed by pines, fog banks, a glowing moon, drifting fireflies and pairs of yellow eyes blinking in the treeline. Each player is a lantern on a post around the clearing, and the HUD is an expedition field journal: typewriter labels, a torn paper clue slip in handwriting, and dark translucent panels edged in faint gold. Recognisable at a glance by the navy-black night, the five saturated terrain hexes that stay bright under moonlight, gold typewriter "C R Y P T I D" with a warm glow, and warm amber lantern light everywhere.

## 2. Tokens

### Colour variables (`style.css:2-7`)

```css
:root {
  --night:#0b121e; --night2:#14203a; --panel:rgba(12,18,28,.88); --panel-line:rgba(243,215,154,.22);
  --ink:#e9dfc8; --muted:#9fb0c6; --gold:#f3d79a; --amber:#ffc66b; --paper:#eadbb8; --paper-ink:#2b2016; --red:#e0533f;
  --water:#2a7cc8; --swamp:#7a52ae; --desert:#dcaa45; --forest:#2d8c48; --mountain:#9a9eae;
  --font-type:"Special Elite",monospace; --font-hand:Caveat,cursive; --font-body:Lora,Georgia,serif;
}
```

| Token | Value | Role |
|---|---|---|
| `--night` / `--night2` | `#0b121e` / `#14203a` | night base tones (declared; page uses the gradient below) |
| `--panel` | `rgba(12,18,28,.88)` | every HUD card and modal |
| `--panel-line` | `rgba(243,215,154,.22)` | 1px faint-gold hairline on panels, inputs, pills |
| `--ink` | `#e9dfc8` | body text, warm parchment white |
| `--muted` | `#9fb0c6` | secondary text, cool moonlit blue-grey |
| `--gold` | `#f3d79a` | headings, labels, logo, primary button fill, focus, active tab |
| `--amber` | `#ffc66b` | focus outline, nudge accents; same as 3D `ACCENT` |
| `--paper` / `--paper-ink` | `#eadbb8` / `#2b2016` | the clue slip |
| `--red` | `#e0533f` | error toast edge, unread badge |
| terrains | water `#2a7cc8`, swamp `#7a52ae`, desert `#dcaa45`, forest `#2d8c48`, mountain `#9a9eae` | hex tops (identical in `scene.js:9-15`) |

Other literal colours: page background `radial-gradient(120% 80% at 30% 0%,#1d3250 0%,#0e1828 55%,#080d16 100%) fixed` (`style.css:10`); `<meta name="theme-color" content="#0e1828">` (`index.html:6`); primary button text `#1a1208`, hover fill `#ffe2a8`; non-primary button text `#f3e6c6`; error text `#ff8a7a`; firefly dot `#ffe9a8`; toggle track `#2a3446`, checked `#a8741f`, knob `#cfd6e2`/`#fff3cf`; log text `#c6cfdc`; clue small caps `#7a5b3a`; clue toggle `#5a4630`, `accent-color:#1d8f9a`.

Player seat colours (`src/engine.js:8`), passed to CSS as `--pc` and to 3D as lantern colour: `#c0392b` red, `#2f7d4f` green, `#2f63b8` blue, `#d58a1b` orange, `#7a4fa3` purple.

Structure colours (`scene.js:16-18`, `style.css:110`): white `#f6f3ea`, green `#25b06e`, blue `#3d86ff`, black `#25252c`; glow rings `#fffbe8`, `#4dffa6`, `#66a8ff`, `#d8cff0`. Territory lines: bear `#fff1c9` (dashed), cougar `#ff4a3d` (solid), both over a `#07080c`/`#05060a` under-stroke.

Light/dark: dark only, no light theme and no theme switch. No per-theme sets.

### Fonts (`index.html:12`)

```
https://fonts.googleapis.com/css2?family=Special+Elite&family=Caveat:wght@600;700&family=Lora:ital,wght@0,400;0,600;1,400&display=swap
```

- **Special Elite** 400 (`--font-type`): typewriter. Logo, brand, every button, pill, tab, label, `<small>` caps, modal headings, 3D name tags (canvas `28px 'Special Elite'`, `scene.js:349`).
- **Caveat** 700 (`--font-hand`): handwriting. The secret clue text and results-modal clues only.
- **Lora** 400/600/italic (`--font-body`): body copy, inputs, player names (600), log.

Type scale actually used: 52px home logo (`.logo.big`, letter-spacing .32em); 28px logo; 22px brand (letter-spacing .4em); `clamp(30px,6vw,56px)` banner (letter-spacing .3em); 25px clue (21px mobile); 22px results clue; 18px lede and room code; 16px body and banner subline; 15px player names, `.now p`, primary seat button; 14px buttons and toasts; 13.5px log; 13px labels, maptip, `h2.label`; 12.5px icon buttons, legend, counts; 11.5px tabs; 11px small caps and `.tag`; 10.5px legend title; 10px "on watch". Uppercase small caps always carry letter-spacing .14em to .16em.

### Radii, borders, shadows (`style.css`)

```css
.card { background:var(--panel); border:1px solid var(--panel-line); border-radius:8px; box-shadow:0 18px 40px rgba(0,0,0,.5); }   /* :14 */
.now, .logcard { padding:12px 14px; background:var(--panel); border:1px solid var(--panel-line); border-radius:6px; }               /* :118 */
.logo { ... color:var(--gold); text-shadow:0 0 18px rgba(255,190,90,.5); }                                                          /* :15 */
:focus-visible { outline:3px solid var(--amber); outline-offset:2px; }                                                              /* :13 */
```

Radii: 8px cards/modals, 6px HUD panels, toasts, maptip, team rows; 5px buttons and inputs; 99px pills (icon buttons, tags, badges, switch); 2-3px swatches. Shadows: panels `0 18px 40px rgba(0,0,0,.5)`, toasts/maptip `0 10px 24px rgba(0,0,0,.45-.5)`, clue `0 8px 20px rgba(0,0,0,.5)`. Glow is the signature: gold text-shadow `0 0 18px rgba(255,190,90,.5)`, banner `0 0 30px rgba(255,190,90,.9)`, colour-mixed inset glow on buttons.

Textures: none in CSS (no noise or grain). Texture comes from the 3D scene (fog, per-face colour jitter). The clue slip gets its torn edge from `clip-path` (below).

### Z-layering

`.sky` 0 (`:29`), `.screen` 1, `#stage` canvas 1 (`:76`), toggled legend 5, `.hud` 10 (`:77`), legal note 30 (`legal.js`), `.maptip` 35, `.banner` 40, `#toasts` 60, `.modal` 80.

## 3. Layout

### Desktop (over 1080px)

Full-bleed fixed WebGL canvas under a `pointer-events:none` HUD; only `.hit` children take input.

```
+------------------------------------------------------------------------------------+
| [Key][Rules][Sound on]            C R Y P T I D                                    |
|                              Expedition GRKV · 4 experts       +-----------------+ |
| +----------------+                                              | YOUR CLUE ...   | |
| |o Maya (you) on |                                              | handwritten clue| |  torn paper slip,
| |  []3 (o)2 watch|          3D clearing: hex diorama            | [ ] Mark spaces | |  rotated 1deg
| +----------------+          framed into the free centre         +-----------------+ |
| |o Theo          |          (camera viewOffset fits the         | YOUR TURN       | |
| +----------------+           gap between team and journal)      | status + actions| |
| |o Iris          |                                              +-----------------+ |
| +----------------+                                              | FIELD NOTES|CHAT| |
|  team 220px                                                     | log (flex:1)    | |
| +--------------+                                                |                 | |
| | KEY legend   |                                                |                 | |
| | 250px        |                                                +-----------------+ |
| +--------------+                                                   journal 330px    |
+------------------------------------------------------------------------------------+
```

Exact geometry (`style.css:80-112`):

```css
.top { position:absolute; left:0; right:0; top:10px; text-align:center; pointer-events:none; }
.tools { position:absolute; left:16px; top:14px; display:flex; gap:6px; }
.team { position:absolute; left:16px; top:64px; width:220px; display:flex; flex-direction:column; gap:8px; }
.legend { position:absolute; left:16px; bottom:16px; width:250px; padding:10px 12px 12px; ... }
.journal { position:absolute; right:16px; top:60px; bottom:16px; width:330px; display:flex; flex-direction:column; gap:12px; }
```

The journal stacks clue (`flex:none`), now card (`flex:none`), log card (`flex:1 1 auto; min-height:120px`). Home and lobby use `.screen { min-height:100vh; display:grid; place-items:center; padding:24px 16px 96px; }` with cards `width:min(440px,100%)` (lobby `min(540px,100%)`) over the firefly `.sky`.

### How the board scales

No CSS scaling. `app.js:140-145` measures the free rectangle and hands it to the scene:

```js
const sheet = j.top > H * 0.3;
table.setFrame(sheet ? { left: 0, top: Math.max(top.bottom, t.bottom) + 4, right: W, bottom: j.top - 4 }
                     : { left: t.right + 8, top: top.bottom, right: j.left - 8, bottom: H - 8 });
```

`scene.js:573-589` then fits the camera: pitch `REST.phi = lerp(0.62, 1.0, clamp((fw/fh - 0.6)/0.9))` (taller frames look more top-down), iterates the orbit radius so the board's 8 corner points fill 97% width / 95% height of the frame (radius clamped 16 to 70), and recentres with `camera.setViewOffset`. A ResizeObserver on journal and team refits.

### Breakpoints (`style.css:180-204`)

- `@media (max-width: 1080px)`: legend hidden; Key button toggles `body.legend-flip`, which shows the legend top-right (`right:16px; top:56px`).
- `@media (max-width: 820px)`: brand left-aligned 16px; tools move top-right; team becomes a horizontal scroll row (`left:8px; right:8px; top:48px; flex-direction:row; overflow-x:auto`), "on watch" label and slide hidden; journal becomes a bottom sheet:

```css
.journal { left:0; right:0; bottom:0; top:auto; width:auto; height:44vh; height:44dvh; gap:8px;
  padding:10px 10px calc(10px + env(safe-area-inset-bottom)); overflow-y:auto;
  background:linear-gradient(180deg,rgba(8,13,22,.0),rgba(8,13,22,.92) 14px); }
.logcard { min-height:150px; flex:none; height:190px; }
```

  Clue loses its rotation; banner moves to `top:18%`. The camera reframes into the strip between team row and sheet.
- `@media (prefers-reduced-motion: reduce)`: all animation and transition durations .001s; fireflies held at opacity .7; 3D sway, parallax, drops and arcs disabled in `scene.js`.

## 4. Components

**Buttons** (`style.css:19-26`). Outline typewriter buttons whose glow takes the player colour via `--pc`:

```css
.btn { cursor:pointer; font-family:var(--font-type); font-size:14px; padding:9px 15px; border:1px solid var(--pc,var(--gold)); border-radius:5px; background:rgba(243,215,154,.06); color:#f3e6c6; box-shadow:inset 0 0 14px color-mix(in srgb,var(--pc,var(--gold)) 28%,transparent); transition:transform .12s, background .12s, box-shadow .12s; }
.btn.primary { background:var(--gold); color:#1a1208; border-color:var(--gold); box-shadow:0 0 18px rgba(255,198,107,.35); }
.btn:not(:disabled):hover { transform:translateY(-1px); box-shadow:inset 0 0 18px color-mix(in srgb,var(--pc,var(--gold)) 45%,transparent), 0 0 14px color-mix(in srgb,var(--pc,var(--gold)) 35%,transparent); }
.icon-btn { cursor:pointer; font-family:var(--font-type); font-size:12.5px; letter-spacing:.06em; background:rgba(12,18,28,.72); color:var(--gold); border:1px solid var(--panel-line); border-radius:99px; padding:6px 12px; white-space:nowrap; }
```

"Ask <name>" buttons are `.btn` with `style="--pc:<player colour>"`; primary buttons may hold a `<small>` subline in Lora.

**Lantern tag** (`style.css:72-73`). One flickering lamp per player, used in team rows and lobby:

```css
.lamp { flex:none; display:inline-block; width:14px; height:19px; border-radius:40% 40% 30% 30%; background:radial-gradient(circle at 50% 60%,#fff6d0 0,var(--pc) 48%,color-mix(in srgb,var(--pc) 40%,#000) 100%); box-shadow:0 0 12px var(--pc); animation:flick 2.3s infinite; }
```

**Team rows** (`style.css:85-96`). Gradient dark row, lamp spanning two lines, name in Lora 600 15px, counts of mini cube (square) and mini disc (round) icons:

```css
.team li { position:relative; display:grid; grid-template-columns:auto 1fr; align-items:center; column-gap:10px; padding:9px 12px; border-radius:6px; background:linear-gradient(90deg,rgba(14,20,30,.92),rgba(14,20,30,.66)); border:1px solid var(--panel-line); transition:border-color .3s, box-shadow .3s, transform .3s; }
.team li.turn { border-color:var(--pc); box-shadow:0 0 22px color-mix(in srgb,var(--pc) 45%,transparent); transform:translateX(4px); }
.team li.turn::after { content:"on watch"; position:absolute; right:10px; top:8px; font-family:var(--font-type); font-size:10px; color:var(--gold); letter-spacing:.12em; }
.mini { display:inline-block; width:11px; height:11px; background:var(--pc,#ccc); border:1.5px solid #05060a; box-shadow:0 0 0 1px rgba(255,255,255,.35); }
.mini.disci { border-radius:50%; }
```

**Clue slip** (`style.css:113-117`). The one paper object in the HUD:

```css
.clue { flex:none; padding:12px 16px 12px; background:var(--paper); color:var(--paper-ink); clip-path:polygon(0 4%,8% 0,22% 3%,40% 0,60% 2%,78% 0,100% 3%,98% 100%,80% 97%,55% 100%,30% 97%,10% 100%,0 96%); transform:rotate(1deg); box-shadow:0 8px 20px rgba(0,0,0,.5); }
.clue small { display:block; font-size:11px; letter-spacing:.14em; color:#7a5b3a; margin-bottom:2px; text-transform:uppercase; }
.clue b { display:block; font-family:var(--font-hand); font-weight:700; font-size:25px; line-height:1.08; }
```

**Now card** (`style.css:118-129`). Panel with uppercase gold `<small>` title; on your turn it gets `.pulse`: `border-color:var(--gold); box-shadow:0 0 0 1px rgba(243,215,154,.3), 0 0 26px rgba(255,190,90,.22);`. Selected space name shows as `.where` (typewriter 12.5px gold). Actions are a wrapping flex row, gap 8px.

**Field notes / chat** (`style.css:135-146`). Tabs are typewriter uppercase 11.5px with a 2px gold underline on the selected one; unread badge is a red pill. Log entries carry the actor's colour as a left rule:

```css
.log li { margin:5px 0; padding-left:10px; border-left:2px solid var(--pc,#45506a); }
.log li.typed { animation:type .9s steps(26) both; }
```

Player names inline are `<b class="pn" style="--pc:…">` with `color:color-mix(in srgb,var(--pc) 55%,#fff)`.

**Legend / Key** (`style.css:98-110`). Panel, two-column grid of swatches: terrain `.sw` 16x12 rects, territory swatches as dashed cream or solid red borders, structure glyphs drawn with `clip-path` (stone `polygon(30% 0,70% 0,100% 30%,100% 100%,0 100%,0 30%)`, shack `polygon(50% 0,100% 45%,100% 100%,0 100%,0 45%)`), structure colour dots.

**Map tooltip** (`style.css:148-151`): `rgba(12,18,28,.94)`, border `rgba(243,215,154,.32)`, radius 6, max 270px, gold capitalised title; follows the pointer at +18px and flips at viewport edges (`app.js:153-163`).

**Toasts** (`style.css:154-159`). Bottom-right stack, never over the board centre:

```css
.toast { max-width:100%; padding:10px 14px; border-radius:6px; font-size:14px; background:rgba(12,18,28,.95); border:1px solid rgba(243,215,154,.32); border-left:4px solid var(--gold); box-shadow:0 10px 24px rgba(0,0,0,.5); animation:tin .35s cubic-bezier(.2,1.3,.4,1) both; transition:opacity .4s, transform .4s; }
.toast.bad { border-left-color:var(--red); } .toast.nudge { border-left-color:var(--amber); box-shadow:0 0 24px rgba(255,190,90,.35); }
```

**Banner** (`style.css:161-166`). Huge glowing typewriter word at 13% from top ("THE HUNT BEGINS", "FOUND IT") over a small panel subline; shown 2.8s.

**Home and lobby** (`index.html:18-45`, `style.css:39-69`). Centred `.card.home-card` with a CSS-drawn lantern (`.lamp-icon`: dark cap, glowing radial body `#fff6d0 → #ffc66b → #a8611a`, dark post), 52px logo, lede in Lora 18px, gold typewriter labels over dark inputs (`background:rgba(0,0,0,.35)`), full-width gold primary. Lobby lists seats as rows with lamps; empty seats are dashed, italic, muted; leader gets a typewriter pill `.tag`. Advanced mode is a custom switch (42x24 track, amber when on).

**Modal / results** (`style.css:168-177`). Backdrop `rgba(4,7,12,.62)` with `backdrop-filter:blur(3px)`; card `min(560px,100%)`; gold typewriter h2/h3. Results list each player's clue as a row with a 4px `--pc` left border and the clue in Caveat 22px `--paper` colour; winner gets "★".

**Legal footer** (`legal.js`): fixed bottom-centre pill on the home screen only, `rgba(17,17,17,.74)`, system-ui 12px, link `#ffd166`.

**Favicon** (`favicon.svg`): a cryptid eye. Brown rounded square `#3a2418`, gold ring `#c9a35a`, dark socket, orange iris ellipse `#f08a24` with a vertical slit pupil and a cream glint.

## 5. Art direction

Technique: procedural low-poly 3D in three.js r128 (`https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js`, `index.html:82`). No raster art, no emoji. Every object is built from primitive geometries (cylinder, cone, box, dodecahedron, icosahedron, extruded triangle) merged per hex into one flat-shaded, vertex-coloured mesh with per-face colour jitter (default ±3.5%), so the faceting shows.

Drawing grid: flat-top hexes, 12 columns x 9 rows (108), radius `R = 0.94`, centres at `x = c*1.5 - 8.25`, `z = (r + (c&1)*0.5)*√3 - 7.36` (`scene.js:21`). Each terrain is a hex prism with its own height, so the board reads as stepped plateaus: water .22, swamp .36, desert .5, forest .62, mountain .9 (plus ±.03 noise). Top faces get the terrain colour, the top 0.1 of the sides `shade(top, .62)`, the rest of the sides `#2b313c` (`scene.js:298-299`).

Palette ramp: terrain tops as in tokens. Props: pine trunk `#3a2a20`, pine tiers `#1f5a35 #26693e #1b4f2f`, mountain peak `#767b8e` with snow cap `#e8ecf8`, reeds `#9cbf62` with `#6b4a2a` heads, swamp pool `#3e2b5e`, will-o-wisps `#86f2d4` (glowing), dune `#f6d27e`, rocks `#6c6252`, clearing floor `#16241f`, lantern posts `#3b2c22`/`#1c1714`, shack window `#ffcf6b` (glowing).

Lighting and atmosphere (`scene.js:159-168`, `173-204`): hemisphere `#b9c8ef`/`#2a2a24` at .78; moon directional `#dfe6ff` .7 from (-12,20,-10) casting soft PCF shadows (desktop only); warm fill `#ffe2b8` .35; camp point light `#ffae5a` at the front; `FogExp2("#121c2c", 0.012)`. The world shader adds a base self-light (`uBase = 0.15`) so terrain hues survive the dark: "readability beats mood". Scenery: 120 pines and 30 rocks in a ring (radius 12.5 to 31, gap at the front), a moon sprite plus disc at (-26,22,-55), 14 drifting fog sprites (`#a9bcd6`, opacity .06 over the board, .16 to .24 at the rim), 5 pairs of blinking eyes `#ffd75a`, 140 additive fireflies. Pieces: player-coloured cubes (0.4) and discs (r .34, h .15) with emissive 42% of their colour, a Fresnel rim toward white, and a back-face `#05060a` hull for an outline. Seats: a lantern post per player on a ring of radius ~11.8, local player front, with additive glow halo and a canvas-text name tag (dark plate, colour underline, Special Elite).

Core helper, verbatim (`scene.js:41-74`, trimmed to the colouring path):

```js
// Merges primitives into one vertex-coloured, flat-shaded geometry (one draw call per hex).
class Builder {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.r = mulberry(seed); }
  add(geo, m, color, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); geo.dispose();
    if (m) g.applyMatrix4(m);
    const P = g.attributes.position, Nn = g.attributes.normal, col = new T.Color();
    const va = new T.Vector3(), vb = new T.Vector3(), vc = new T.Vector3(), sum = new T.Vector3();
    for (let t = 0; t < P.count; t += 3) {
      va.fromBufferAttribute(P, t); vb.fromBufferAttribute(P, t + 1); vc.fromBufferAttribute(P, t + 2);
      const fn = vc.clone().sub(vb).cross(va.clone().sub(vb)).normalize();
      sum.set(Nn.getX(t) + Nn.getX(t + 1) + Nn.getX(t + 2), Nn.getY(t) + Nn.getY(t + 1) + Nn.getY(t + 2), Nn.getZ(t) + Nn.getZ(t + 1) + Nn.getZ(t + 2));
      if (fn.dot(sum) < 0) fn.negate();
      col.set(typeof color === "function" ? color((va.y + vb.y + vc.y) / 3, fn.y) : color);
      const j = 1 + (this.r() - 0.5) * (o.jit ?? 0.07); col.r *= j; col.g *= j; col.b *= j;
      for (let v = t; v < t + 3; v++) { this.p.push(P.getX(v), P.getY(v), P.getZ(v)); this.n.push(fn.x, fn.y, fn.z); this.c.push(col.r, col.g, col.b); }
    }
    g.dispose(); return this;
  }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g;
  }
}
const M4 = (x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
function pine(b, x, y, z, s) {
  s *= 1.25; const r = b.r;
  b.add(new T.CylinderGeometry(0.04 * s, 0.06 * s, 0.2 * s, 5), M4(x, y + 0.1 * s, z), "#3a2a20");
  const greens = ["#1f5a35", "#26693e", "#1b4f2f"];
  for (let k = 0; k < 3; k++) b.add(new T.ConeGeometry((0.3 - k * 0.075) * s, 0.36 * s, 6), M4(x, y + (0.32 + k * 0.2) * s, z, r() * 3), greens[k], { sway: 1, swayBase: y, swayH: 1 * s });
}
```

The full Builder also writes `aSway`, `aWave` and `aGlow` attributes that `worldMat` (`scene.js:98-114`) reads in an `onBeforeCompile` patch on `MeshPhongMaterial({ vertexColors:true, specular:0, shininess:0 })`: foliage sways with `sin(uTime*1.7 + x*.8 + z*.6)`, water tops bob and shimmer, glow vertices flicker and add emissive. Hover, dim and selected states swap the hex material (`hover` emissive `#5a3d12`, `dim` colour `#4a4a58`). Selection is an additive amber hex ring (`RingGeometry(0.78,0.97,6)`, `#ffc66b`) plus a radial glow decal and a point light. Territory borders are unlit thin boxes along hex edges: dark under-stroke, then cream dashes (bear) or a solid red line (cougar) (`scene.js:272-288`).

HUD-side art is pure CSS: radial-gradient lamps, `clip-path` paper and legend glyphs, one inline stroke SVG (the nudge bell, `app.js:218`).

## 6. Motion and feedback

CSS (`style.css`):
- `fly` 9s ease-in-out infinite: 12 home-screen fireflies drift 30px/-24px and fade, staggered negative delays (`:29-36`).
- `rise` .6s (home card), .35s (modal): fade up from 14px (`:40-42`, `:169`).
- `flick` 2.3s infinite: lantern opacity 1 → .78 → .95 → .84 (`:73`).
- `type` .9s `steps(26)`: new log lines reveal like a typewriter via `clip-path:inset(0 100% 0 0)` (`:143-144`).
- `tin` .35s `cubic-bezier(.2,1.3,.4,1)`: toasts slide in from 40px right with overshoot; leave with `.out` after 4.2s (`:154-158`, `app.js:178-181`).
- `bin` .7s `cubic-bezier(.2,1.4,.4,1)` then `bout` .5s ease-in after 2.3s: banner pops up from scale .7 and fades (`:164-166`).
- `shake` .45s linear on the HUD when nudged (±7px) (`:159`); `pop` .25s on the nudge counter (`:133-134`).
- Team row turn change transitions border, glow and a 4px slide over .3s; buttons lift 1px on hover over .12s.

3D (`scene.js`, custom tween clock with easings outCubic, inOut cubic, inQuad, outBack, outBounce at `:28-32`):
- Intro (`:593-608`): hexes rise from -3.5 out of the fog over 1.4s, staggered by row (`(z+8)*0.09s`), while the camera sweeps 3.4s from a low side angle to rest; seats pop in with outBack after 1.8s plus 0.12s each.
- Hover: hex lifts 0.32 (selected 0.18) with exponential smoothing; a warm glow decal and point light fade in.
- Question (`:442-489`): a glowing additive tube arc in the asker's colour grows from lantern to hex (0.9s), then from hex to the answerer (0.7s), carrying a moving light; the answerer's halo flares; a small lantern stake drops onto the hex with outBounce.
- Disc drop (`:416-426`): falls 5 units with outBounce over .9s, squashes on each bounce, coloured ripple ring at impact.
- Cube drop (`:428-438`): tumbles 7 units with inQuad over .38s, then dust burst of 22 grey icosahedra, camera shake .16, hex dips -0.12 and neighbours -0.05, other pieces hop.
- Turn change (`:620-626`): an ember (glow sprite, no tube) flies .75s from the previous lantern to the next; active lantern's halo grows and a watch light follows it.
- Reveal (`:521-562`): firefly footprints step toward the habitat (0.22s per hex), scene dims to 45%, camera pushes in 20% and orbits .35 rad over 2s, all 140 fireflies swarm and turn mint, an amber light pillar and expanding hex ring rise, the hex bumps up with outBack, then everything eases back.
- Ambient: lantern lights flicker (`0.88 + 0.12*sin(10t)*sin(6.3t)`), selection ring pulses, eyes blink on a 9s cycle, fog drifts, mouse parallax tilts the camera slightly.
- Event batches play in order; a backlog speeds playback by 1.5x per queued batch; hidden tabs skip to the end state.

Sound cues (`sound.js`, all synthesised): `tick` on selecting a space, `page` at game start, `ask` on a question, `whoosh` with each arc, `disc` and `cube` on landing, `search` on a search, `owe` when a cube is owed, `flame` on turn handoff, `turn` when it becomes your turn, `rise` during the intro, `found` and `swarm` at the reveal, `bell` on being nudged, `chat` on a new message. Night ambience loops quietly: lowpassed wind, cricket chirps, an occasional owl.

## 7. Skill prompt

```md
Build this game's UI in the "Lantern Expedition" style: a moonlit forest clearing at night, seen from a lantern-lit camp, with an expedition field journal as the HUD. Dark only; there is no light theme.

Tokens. Put these on :root and use nothing else for chrome:
--panel:rgba(12,18,28,.88); --panel-line:rgba(243,215,154,.22); --ink:#e9dfc8; --muted:#9fb0c6; --gold:#f3d79a; --amber:#ffc66b; --paper:#eadbb8; --paper-ink:#2b2016; --red:#e0533f.
Body background: radial-gradient(120% 80% at 30% 0%,#1d3250 0%,#0e1828 55%,#080d16 100%) fixed. theme-color #0e1828. Player colours: #c0392b, #2f7d4f, #2f63b8, #d58a1b, #7a4fa3, passed to every per-player element as the CSS variable --pc. Board colours must stay saturated under night lighting (reference: water #2a7cc8, swamp #7a52ae, desert #dcaa45, forest #2d8c48, rock #9a9eae).

Fonts. Load https://fonts.googleapis.com/css2?family=Special+Elite&family=Caveat:wght@600;700&family=Lora:ital,wght@0,400;0,600;1,400&display=swap. Special Elite (typewriter) for the logo, every button, tab, pill, label and uppercase small caps (11px, letter-spacing .14em to .16em, gold). Caveat 700 only for secret or handwritten notes. Lora for body text (16px), names (600) and logs (13.5px). Logo: Special Elite, gold, letter-spacing .32em to .4em, text-shadow 0 0 18px rgba(255,190,90,.5); 52px on the home screen, 22px in game.

Layout. In game, a full-bleed fixed WebGL canvas (z 1) sits under a pointer-events:none HUD (z 10) whose panels opt back in. Centred brand at top. Pill tool buttons top-left at 16px. Player list top-left at top 64px, 220px wide, column, gap 8px. Legend bottom-left, 250px. Journal on the right: right 16px, top 60px, bottom 16px, 330px wide, column, gap 12px: a paper note, a "now" card, then a tabbed log that takes the remaining height. Measure the free rectangle between those panels and fit the 3D camera into it with setViewOffset; never let a panel cover the board. At 1080px and below, hide the legend behind a Key toggle. At 820px and below, the player list becomes a horizontal scroll row under the brand, tools move top-right, and the journal becomes a 44dvh bottom sheet with a gradient top edge and safe-area padding. Home and lobby are one centred card (max 440px, lobby 540px) over 12 CSS fireflies.

Components. Panels: var(--panel), 1px var(--panel-line), radius 6px (cards 8px), shadow 0 18px 40px rgba(0,0,0,.5). Buttons: Special Elite 14px, radius 5px, 1px border in var(--pc,var(--gold)), faint gold fill, inset glow color-mix(in srgb,var(--pc,var(--gold)) 28%,transparent), lift 1px and glow outward on hover. Primary: solid gold, text #1a1208, outer glow. Pill buttons: radius 99px, gold text on rgba(12,18,28,.72). Each player is a flickering lantern: 14x19px, border-radius 40% 40% 30% 30%, radial-gradient(#fff6d0, var(--pc) 48%, darker), box-shadow 0 0 12px var(--pc). The active player's row borders and glows in its colour, slides 4px right and shows a tiny typewriter "on watch". The secret note is a paper slip: var(--paper), torn edge via a jagged polygon clip-path, rotate(1deg), Caveat 25px. Log lines carry a 2px left rule in the actor's colour. Toasts: dark panel, 4px gold left edge (red for errors). Banners: huge glowing Special Elite word near the top. Modals: blurred backdrop, gold headings.

Art. Use three.js r128 from cdnjs. Build everything from primitives merged per tile into one flat-shaded vertex-coloured mesh with ±3.5% per-face colour jitter. Tiles are prisms whose height varies by type. Ring the board with low-poly pines and rocks; add a moon sprite, drifting fog sprites, FogExp2 #121c2c, additive fireflies and blinking yellow eyes. Light with a cool hemisphere, a moon directional and warm lantern point lights, plus slight terrain self-illumination so hues read. Seats are lanterns on posts with glowing halos and typewriter name tags. Pieces are self-lit in player colour with a dark back-face outline.

Motion. Lanterns flicker. Tiles rise out of the fog on load while the camera sweeps in. Actions travel as glowing arcs in the actor's colour. Pieces drop with bounce, squash, dust and a slight camera shake. Turn handoff is an ember flying between lanterns. New log lines type in with steps(). Respect prefers-reduced-motion everywhere.

Do not:
- add a light theme, white panels, or flat material-style cards;
- use system fonts or a sans-serif for chrome;
- use emoji or raster art for the board;
- light the scene so dark that tile colours merge, or bloom it so bright that it loses the night;
- put notices or panels over the centre of the board;
- use smooth shading or textures on the low-poly meshes.
```
