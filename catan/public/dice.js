// The Machi Koro 2 dice (machi-dice skill) as ported in catan/prototypes/c.html: a seeded throw simulation driving
// Web Animations, a WebGL ray-marched rounded cube, and splashes wherever a die touches the sea. The server picks
// the seed and duration; every client replays the same throw (die i uses seed + i * 719).
import { hudScale, waterPoint, onLand, dust, splash, foamRing, collar, sea, tableTop, liveDice, reduced } from "./scene.js";

/** Half-widths of the square the die is drawn into, in die half-sizes: room for a cube seen corner-on. */
const DIE_CANVAS_SCALE = 1.75;
const vertex = "attribute vec2 corner; void main() { gl_Position = vec4(corner, 0., 1.); }";
// Axes follow CSS (x right, y down, z toward the viewer) so the cube's computed transform can be used as is.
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

float boxCover(vec2 at, vec2 center, vec2 half_, float blur) {
  vec2 d = abs(at - center) - half_;
  return 1. - smoothstep(-blur, blur, max(d.x, d.y));
}

vec4 symbol(float value, vec2 at, float blur) {
  if (value < 7.5) {
    float hull = 1. - smoothstep(-blur, blur, max(abs(at.y - .35) - .15, abs(at.x) - (.62 - (at.y - .2) * .7333)));
    float rig = max(boxCover(at, vec2(0., -.2), vec2(.04, .4), blur), boxCover(at, vec2(0., -.24), vec2(.44, .28), blur));
    return vec4(.169, .169, .2, max(hull, rig));
  }
  vec3 ink = value < 8.5 ? vec3(.878, .667, .118) : value < 9.5 ? vec3(.247, .455, .788) : vec3(.243, .604, .341);
  float wall = max(max(boxCover(at, vec2(0., .14), vec2(.5, .42), blur), boxCover(at, vec2(0., -.42), vec2(.12, .14), blur)),
    max(boxCover(at, vec2(-.38, -.42), vec2(.12, .14), blur), boxCover(at, vec2(.38, -.42), vec2(.12, .14), blur)));
  float door = max(boxCover(at, vec2(0., .38), vec2(.17, .18), blur), 1. - smoothstep(-blur, blur, length(at - vec2(0., .2)) - .17));
  return vec4(ink, wall * (1. - door));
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
  vec3 color;
  if (value > 6.5) { vec4 mark = symbol(value, at, 3. * EXTENT / size); color = mix(base, mark.rgb, mark.a); }
  else color = mix(base, pip, pipCover(value, at, 3. * EXTENT / size));
  vec3 facing = turn * normal;
  vec3 light = normalize(vec3(-.35, -.5, .8));
  float shade = clamp(.64 + .36 * dot(facing, light) / light.z, .46, 1.07);
  float shine = pow(max(dot(reflect(-light, facing), vec3(0., 0., 1.)), 0.), 26.) * .2;
  gl_FragColor = vec4(color * shade + shine, 1.);
}`;

let dieRenderer;
function createDieRenderer() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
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
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name) => gl.getUniformLocation(program, name);
  canvas.addEventListener("webglcontextlost", () => { dieRenderer = null; });
  return { canvas, gl, uniforms: { size: uniform("size"), turn: uniform("turn"), base: uniform("base"), pip: uniform("pip"), faces: uniform("faces") } };
}
function rgb(hex) {
  const value = Number.parseInt(hex.trim().replace("#", ""), 16);
  return [(value >> 16 & 255) / 255, (value >> 8 & 255) / 255, (value & 255) / 255];
}
/** The rotation part of a computed CSS transform, column by column. */
function rotation(transform) {
  const values = transform.slice(transform.indexOf("(") + 1).match(/-?[\d.]+(?:e-?\d+)?/g)?.map(Number);
  if (values?.length === 16) return [values[0], values[1], values[2], values[4], values[5], values[6], values[8], values[9], values[10]];
  if (values?.length === 6) return [values[0], values[1], 0, values[2], values[3], 0, 0, 0, 1];
  return [1, 0, 0, 0, 1, 0, 0, 0, 1];
}
/** Paints the die into `target` as turned by `transform`. Returns false when WebGL is unavailable. */
function drawDie(target, transform, faces, base, pip) {
  if (dieRenderer === undefined) {
    try { dieRenderer = createDieRenderer(); } catch { dieRenderer = null; }
  }
  const context = target.getContext("2d");
  if (!dieRenderer || !context || dieRenderer.gl.isContextLost()) return false;
  const { canvas, gl, uniforms } = dieRenderer;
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
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, size, size, 0, 0, target.width, target.height);
  return true;
}

const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const faces = ["front", "back", "right", "left", "top", "bottom"];
export const EVENT_FACE = { ship: 7, trade: 8, politics: 9, science: 10 };
const GATE_INK = { 8: "#e0aa1e", 9: "#3f74c9", 10: "#3e9a57" };
export function Pips(face) {
  if (face === 7) return '<svg class="die-sym" viewBox="-1 -1 2 2"><g fill="#2b2b33"><path d="M-.62 .2H.62L.4 .5H-.4z"/><rect x="-.04" y="-.6" width=".08" height=".8"/><rect x="-.44" y="-.52" width=".88" height=".56"/></g></svg>';
  if (face > 7) return `<svg class="die-sym" viewBox="-1 -1 2 2"><g fill="${GATE_INK[face]}"><rect x="-.5" y="-.28" width="1" height=".84"/><rect x="-.5" y="-.56" width=".24" height=".3"/><rect x="-.12" y="-.56" width=".24" height=".3"/><rect x=".26" y="-.56" width=".24" height=".3"/></g><path fill="#f4efe6" d="M-.17 .56V.2a.17 .17 0 0 1 .34 0V.56z"/></svg>`;
  return pips[face].map((pip) => `<i style="grid-area:${Math.floor(pip / 3) + 1} / ${pip % 3 + 1}"></i>`).join("");
}
/** The values on the front, back, right, left, top, and bottom of a die showing `face`. */
function dieFaces(face) {
  if (face > 6) { const gates = [8, 9, 10].filter((gate) => gate !== face); return face === 7 ? [7, 8, 7, 9, 10, 7] : [face, 7, gates[0], gates[1], 7, 7]; }
  const side = face === 1 || face === 6 ? 2 : 1;
  const top = [1, 2, 3].find((number) => ![face, 7 - face, side, 7 - side].includes(number)) ?? 3;
  return [face, 7 - face, side, 7 - side, top, 7 - top];
}
function Die(face, color) {
  return `<span class="die-cube" data-die-color="${color}" aria-hidden="true">${
    ["die-inner", ""].flatMap((layer) => faces.map((name) => `<span class="die-core ${layer} die-${name}"></span>`)).join("")}${
    dieFaces(face).map((number, i) => `<span class="die-side die-${faces[i]}">${Pips(number)}</span>`).join("")}</span>`;
}
function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
function throwPath(width, height, random) {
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
  const impacts = [];
  const frames = Array.from({ length: samples + 1 }, (_, frame) => {
    if (frame > 0) {
      if (lift > 0 || vz > 0) {
        vz -= .64;
        lift += vz;
        if (lift <= 0) {
          impacts.push({ frame, speed: -vz });
          lift = 0;
          vz = vz < -2.6 ? -vz * .44 : 0;
          vx *= .78;
          vy *= .78;
          angularSpeed *= .74;
        }
      }
      x += vx;
      y += vy;
      if (x < 0 || x > width) { x = x < 0 ? -x : 2 * width - x; vx *= -.62; angularSpeed *= .85; }
      if (y < 0 || y > height) { y = y < 0 ? -y : 2 * height - y; vy *= -.62; angularSpeed *= .85; }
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
  return { frames, impacts };
}
function throwFrames(width, height, size, random) {
  const { frames, impacts } = throwPath(width, height, random);
  const pitch = random() < .5 ? -1080 : 1080;
  const yaw = random() < .5 ? -720 : 720;
  const total = frames.at(-1).tumble;
  return {
    frames, impacts,
    travel: frames.map(({ offset, x, y, lift }) => ({ offset, transform: `translate3d(${x}px,${y - lift * .4}px,${lift}px)` })),
    shadow: frames.map(({ offset, x, y, lift }) => ({ offset, transform: `translate(${x}px,${y}px) scale(${1 + lift / 110})`, opacity: Math.max(.3, 1 - lift / 60) })),
    spin: frames.map(({ offset, tumble }) => {
      const progress = tumble / total;
      return { offset, transform: `translateZ(${-size / 2}px) rotateX(${38 + (pitch - 38) * progress}deg) rotateY(${-26 + (yaw + 26) * progress}deg) rotateZ(${16 + 344 * progress}deg)` };
    }),
  };
}

const DICE_REST_MS = 7000;
const DIE_MARGIN = 32;
const DIE_SIZE = 76;
const diceTray = document.querySelector("#diceTray");
const liveRolls = new Set();

function rollAge({ view, receivedAt }) {
  return Math.max(0, (view.serverNow ?? receivedAt) - view.dicePresentation.startedAt) + Math.max(0, Date.now() - receivedAt);
}
/** Dice.tsx's RolledDice without React: mounts one roll in the tray, runs its animations, and removes it after the rest and fade. */
function RolledDice(roll) {
  const { view } = roll;
  const presentation = view.dicePresentation;
  const element = document.createElement("div");
  element.className = "dice-flight";
  element.setAttribute("role", "img");
  element.setAttribute("aria-label", `Rolled ${view.label}`);
  element.innerHTML = view.dice.map(() => '<span class="die-shadow"></span>').join("") + view.dice.map((face, index) => {
    const color = view.dieColors?.[index] ?? (index ? "green" : "pink");
    return `<span class="flying-die" data-face="${face}" data-solid><canvas class="die-canvas" aria-hidden="true"></canvas>${Die(face, color)}<span class="die-flat" data-die-color="${color}">${Pips(face)}</span></span>`;
  }).join("");
  diceTray.append(element);
  liveRolls.add(roll); liveDice.count = liveRolls.size;
  roll.element = element;
  roll.sims = [];
  const age = rollAge(roll);
  const remaining = Math.max(0, presentation.duration - age);
  const settle = setTimeout(() => { element.dataset.settled = ""; roll.settled = true; roll.onSettle?.(); }, reduced ? 0 : remaining);
  const hide = setTimeout(() => roll.remove(), remaining + Math.max(0, presentation.duration + DICE_REST_MS + 600 - Math.max(age, presentation.duration)));
  let animations = [];
  let frame = 0;
  function paint() {
    const scale = Math.min(devicePixelRatio || 1, 3);
    for (const piece of element.querySelectorAll(".flying-die")) {
      const cube = piece.querySelector(".die-cube");
      const canvas = piece.querySelector("canvas");
      if (!cube || !canvas) return;
      const pixels = Math.round(piece.offsetWidth * DIE_CANVAS_SCALE * scale);
      if (pixels && canvas.width !== pixels) canvas.width = canvas.height = pixels;
      const style = getComputedStyle(cube);
      if (!drawDie(canvas, style.transform, dieFaces(Number(piece.dataset.face)),
        style.getPropertyValue("--die-base"), style.getPropertyValue("--die-pip"))) return element.querySelectorAll(".flying-die").forEach((die) => die.removeAttribute("data-solid"));
    }
  }
  function follow() {
    paint();
    if (!reduced) roll.onFrame?.(rollAge(roll));
    if (!reduced && rollAge(roll) < presentation.duration + 200) frame = requestAnimationFrame(follow);
  }
  function place() {
    animations.forEach((animation) => animation.cancel());
    const elapsed = rollAge(roll);
    // offsetWidth, not getBoundingClientRect: the HUD is CSS-scaled to the window and the simulation works in layout pixels.
    const width = element.offsetWidth, height = element.offsetHeight;
    const shadows = element.querySelectorAll(".die-shadow");
    animations = Array.from(element.querySelectorAll(".flying-die")).flatMap((piece, index) => {
      const random = seeded(presentation.seed + index * 719);
      const sim = throwFrames(Math.max(0, width - piece.offsetWidth - DIE_MARGIN * 2), Math.max(0, height - piece.offsetHeight - DIE_MARGIN * 2), piece.offsetWidth, random);
      const { travel, spin, shadow } = sim;
      roll.sims[index] = sim;
      const last = travel.at(-1).transform;
      const movement = piece.animate(reduced ? [{ transform: last }, { transform: last }] : travel, { duration: presentation.duration, fill: "both" });
      movement.currentTime = Math.min(elapsed, presentation.duration);
      const rotationAnim = piece.querySelector(".die-cube").animate(spin, { duration: presentation.duration, fill: "both" });
      rotationAnim.currentTime = reduced ? presentation.duration : Math.min(elapsed, presentation.duration);
      const fade = piece.animate([{ opacity: 1 }, { opacity: 0 }], { delay: presentation.duration + DICE_REST_MS, duration: 600, fill: "forwards" });
      fade.currentTime = elapsed;
      const cast = shadows[index];
      if (!cast) return [movement, rotationAnim, fade];
      const resting = shadow.at(-1);
      const ground = cast.animate(reduced ? [resting, resting] : shadow, { duration: presentation.duration, fill: "both" });
      ground.currentTime = Math.min(elapsed, presentation.duration);
      const groundFade = cast.animate([{ opacity: resting.opacity }, { opacity: 0 }], { delay: presentation.duration + DICE_REST_MS, duration: 600, fill: "forwards" });
      groundFade.currentTime = elapsed;
      return [movement, rotationAnim, fade, ground, groundFade];
    });
    paint();
  }
  const observer = new ResizeObserver(place);
  observer.observe(element);
  place();
  follow();
  roll.remove = () => {
    observer.disconnect(); cancelAnimationFrame(frame); animations.forEach((animation) => animation.cancel());
    clearTimeout(settle); clearTimeout(hide);
    element.remove(); liveRolls.delete(roll); liveDice.count = liveRolls.size; roll.onRemove?.();
  };
}

/* ---------- dice on the sea ---------- */
let trayRect = null;
function dieScreen(sample) {
  const r = trayRect || diceTray.getBoundingClientRect();
  return { x: r.left + (DIE_MARGIN + sample.x + DIE_SIZE / 2) * hudScale, y: r.top + (DIE_MARGIN + sample.y + DIE_SIZE / 2) * hudScale };
}
const dieWorld = (sample) => { const s = dieScreen(sample); return waterPoint(s.x, s.y); };
function dieRadius(sample, p) { const s = dieScreen(sample), q = waterPoint(s.x + (DIE_SIZE / 2) * hudScale, s.y); return q ? Math.max(0.5, q.distanceTo(p)) : 0.9; }

/** The Machi Koro 2 roll cue (sound.ts): six triangle clacks, stretched across the throw. */
let audioContext;
function audio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context || window.soundOn?.() === false) return null;
  try { audioContext ??= new Context(); if (audioContext.state === "suspended") void audioContext.resume().catch(() => {}); } catch { return null; }
  return audioContext;
}
addEventListener("pointerdown", () => { audio(); }, { capture: true });
const rollCue = [[210, 0, .07], [155, .20, .08], [230, .39, .06], [160, .75, .08], [260, 1.08, .06], [180, 1.34, .06]];
function rollSound(duration, age) {
  const context = audio();
  if (!context) return;
  const stretch = duration / 1650;
  for (const [frequency, offset, length] of rollCue) {
    const at = offset * stretch - age / 1000;
    if (at < 0) continue;
    const note = context.createOscillator(), gain = context.createGain(), start = context.currentTime + at;
    note.type = "triangle"; note.frequency.value = frequency;
    gain.gain.setValueAtTime(.001, start);
    gain.gain.exponentialRampToValueAtTime(.058, start + .012);
    gain.gain.exponentialRampToValueAtTime(.001, start + length);
    note.connect(gain); gain.connect(context.destination); note.start(start); note.stop(start + length);
  }
}
let noiseBuffer;
/** A soft splash under the clack: a short band of filtered noise that sinks in pitch, plus a low plop. */
function splashSound(k) {
  const context = audio();
  if (!context) return;
  if (!noiseBuffer) { noiseBuffer = context.createBuffer(1, context.sampleRate * 0.7, context.sampleRate); const data = noiseBuffer.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1; }
  const now = context.currentTime, length = 0.26 + 0.3 * k;
  const hiss = context.createBufferSource(), band = context.createBiquadFilter(), gain = context.createGain();
  hiss.buffer = noiseBuffer; band.type = "bandpass"; band.Q.value = 0.7;
  band.frequency.setValueAtTime(1500 + 900 * k, now); band.frequency.exponentialRampToValueAtTime(420, now + length);
  gain.gain.setValueAtTime(.001, now); gain.gain.exponentialRampToValueAtTime(.035 + .06 * k, now + .018); gain.gain.exponentialRampToValueAtTime(.001, now + length);
  hiss.connect(band); band.connect(gain); gain.connect(context.destination); hiss.start(now); hiss.stop(now + length);
  const plop = context.createOscillator(), low = context.createGain();
  plop.type = "sine"; plop.frequency.setValueAtTime(230, now); plop.frequency.exponentialRampToValueAtTime(80, now + .16);
  low.gain.setValueAtTime(.001, now); low.gain.exponentialRampToValueAtTime(.02 + .035 * k, now + .012); low.gain.exponentialRampToValueAtTime(.001, now + .18);
  plop.connect(low); low.connect(context.destination); plop.start(now); plop.stop(now + .2);
}

/** Hooks one mounted roll to the sea: a splash (or dust over land) at every touchdown, a wake while it skims, a foam collar at rest. */
function wireSplashes(roll) {
  const duration = roll.view.dicePresentation.duration;
  const mine = [];
  roll.onFrame = (age) => {
    const at = (age / duration) * 100;
    roll.sims.forEach((sim) => {
      for (const hit of sim.impacts) {
        if (hit.done || at < hit.frame) continue;
        hit.done = true;
        if (at - hit.frame > 8) continue;
        const sample = sim.frames[hit.frame], p = dieWorld(sample);
        if (!p) continue;
        const k = Math.max(0.2, Math.min(1, (hit.speed - 0.6) / 6.5));
        if (onLand(p)) dust(tableTop(p), 7 + Math.round(5 * k), 0xe9dcc0);
        else { splash(p, k, dieRadius(sample, p)); splashSound(k); }
      }
      const step = Math.floor(at), here = sim.frames[step], next = sim.frames[step + 1];
      if (here && next && here.lift === 0 && step % 3 === 0 && sim.wake !== step && Math.hypot(next.x - here.x, next.y - here.y) > 2) {
        sim.wake = step;
        const p = dieWorld(here);
        if (p && !onLand(p)) { const R = dieRadius(here, p); foamRing(p, R * 0.9, R * 1.5, 0.4, 650, true); sea.ripples.push({ x: p.x, z: p.z, t0: performance.now() / 1000, amp: 0.03, life: 1 }); }
      }
    });
  };
  roll.onSettle = () => {
    roll.sims.forEach((sim, index) => {
      const sample = sim.frames.at(-1), p = dieWorld(sample);
      if (!p || onLand(p)) return;
      const floater = { p, R: dieRadius(sample, p), collar: collar(p), phase: index * 2.1, born: performance.now() / 1000, next: performance.now() / 1000 + 0.5 + index * 0.4 };
      sea.floaters.push(floater); mine.push(floater);
    });
  };
  roll.onRemove = () => { mine.forEach((f) => f.collar.remove()); sea.floaters = sea.floaters.filter((f) => !mine.includes(f)); };
}
/** Landed dice are screen-fixed, so they leave as soon as the view under them is about to move or a new throw starts. */
export function dismissDice(all = false) {
  for (const roll of [...liveRolls]) {
    if (!all && !roll.settled) continue;
    if (all || reduced) { roll.remove(); continue; }
    if (roll.leaving) continue;
    roll.leaving = true;
    roll.element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: "forwards" }).finished.then(() => roll.remove(), () => roll.remove());
  }
}
/**
 * Replays the server's throw. `dice` is state.dice, `serverNow` the frame's clock, `receivedAt` the local arrival time.
 * Resolves when the dice land (at once for a throw that already landed).
 */
export function throwDice(dice, serverNow, receivedAt, ck) {
  dismissDice(true);
  const list = [...dice.values, ...(ck && dice.event ? [EVENT_FACE[dice.event]] : [])];
  // Catan's red die keeps the prototype's pink, its yellow die the green; the event die is the cream one.
  const dieColors = ck ? ["green", "pink", "event"] : ["pink", "green"];
  const view = { dice: list, dieColors, serverNow, label: `${dice.values.join(" and ")}${dice.event ? ", " + (dice.event === "ship" ? "barbarian ship" : dice.event + " gate") : ""}`, dicePresentation: dice.presentation };
  const roll = { view, receivedAt };
  wireSplashes(roll);
  RolledDice(roll);
  const age = rollAge(roll);
  if (!reduced && age < dice.presentation.duration) rollSound(dice.presentation.duration, age);
  return new Promise((res) => setTimeout(res, reduced ? 0 : Math.max(0, dice.presentation.duration - age)));
}
export function warmDice() { drawDie(Object.assign(document.createElement("canvas"), { width: 8, height: 8 }), "none", dieFaces(1), "#ff69ae", "#30203a"); }
