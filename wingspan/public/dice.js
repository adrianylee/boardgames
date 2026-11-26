// Featherfield food dice, thrown with the Machi Koro 2 dice physics.
// The server logs each roll as { id, faces, kind, at, duration, seed } and has already applied the result. Here a seeded 100-sample
// simulation (position, height, spin) becomes Web Animations keyframes on a CSS 3D cube. The spin ends on whole turns, so the rolled
// face points at the viewer when the die stops, and a flat copy of that face cross-fades in over the cube.
import { FOOD_SVG } from "./paint.js";

export const REST_MS = { feeder: 1000, outside: 3000 };
export const FADE_MS = { feeder: 450, outside: 600 };
export const SAMPLES = 100;
const DIE = 40, MARGIN = 12;

// Opposite faces on the physical dice.
export const OPPOSITES = {
  base: [["w", "m"], ["s", "b"], ["f", "w/s"]],
  oceania: [["w", "m"], ["s/n", "b/n"], ["f", "w/s"]],
};
export const LOOKS = { base: "wood", oceania: "pearl" };

/** The faces on the front, back, right, left, top and bottom of a die showing `face`. */
export function dieFaces(face, set) {
  const pairs = OPPOSITES[set], at = pairs.findIndex((p) => p.includes(face));
  const [front, back] = pairs[at][0] === face ? pairs[at] : [...pairs[at]].reverse();
  const [side, top] = pairs.filter((_, i) => i !== at);
  return [front, back, side[0], side[1], top[0], top[1]];
}

const NAMES = ["front", "back", "right", "left", "top", "bottom"];
const icons = (face) => face.split("/").map((k) => `<i class="td-ico">${FOOD_SVG[k]}</i>`).join("");
const sideHTML = (face) => `<b class="td-art ${face.includes("/") ? "split" : ""}">${icons(face)}</b>`;
const cubeHTML = (face, set) => `<span class="td-cube" aria-hidden="true">
  ${["td-inner", ""].flatMap((layer) => NAMES.map((n) => `<span class="td-core ${layer} td-${n}"></span>`)).join("")}
  ${dieFaces(face, set).map((f, i) => `<span class="td-side td-${NAMES[i]}">${sideHTML(f)}</span>`).join("")}</span>`;

export function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

// Machi Koro 2's constants. Height values scale with the die (k = size / 76, the size the originals were tuned for).
export function throwFrames(width, height, size, random) {
  const k = size / 76;
  const edge = Math.floor(random() * 4);
  let x = edge === 0 ? 0 : edge === 1 ? width : random() * width;
  let y = edge === 2 ? 0 : edge === 3 ? height : random() * height;
  const force = .036 + random() * .023;
  let vx = (edge === 0 ? 1 : edge === 1 ? -1 : random() < .5 ? -1 : 1) * width * force;
  let vy = (edge === 2 ? 1 : edge === 3 ? -1 : random() < .5 ? -1 : 1) * height * force;
  let lift = (23 + random() * 14) * k;
  let vz = (2 + random() * 2) * k;
  let angularSpeed = 1;
  let tumble = 0;
  const frames = Array.from({ length: SAMPLES + 1 }, (_, frame) => {
    if (frame > 0) {
      if (lift > 0 || vz > 0) {
        vz -= .64 * k;
        lift += vz;
        if (lift <= 0) {
          lift = 0;
          vz = vz < -2.6 * k ? -vz * .44 : 0;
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
    return { offset: frame / SAMPLES, x, y, lift, tumble };
  });
  // End on whole rotations so the rolled face is already up before the flat die appears.
  const pitch = random() < .5 ? -1080 : 1080;
  const yaw = random() < .5 ? -720 : 720;
  const total = frames.at(-1).tumble || 1;
  return {
    travel: frames.map(({ offset, x, y, lift }) => ({ offset, transform: `translate3d(${x}px,${y - lift * .4}px,${lift}px)` })),
    shadow: frames.map(({ offset, x, y, lift }) => ({ offset, transform: `translate(${x}px,${y}px) scale(${1 + lift / (110 * k)})`, opacity: Math.max(.3, 1 - lift / (60 * k)) })),
    spin: frames.map(({ offset, tumble }) => {
      const progress = tumble / total;
      return { offset, transform: `translateZ(${-size / 2}px) rotateX(${38 + (pitch - 38) * progress}deg) rotateY(${-26 + (yaw + 26) * progress}deg) rotateZ(${16 + 344 * progress}deg)` };
    }),
  };
}

/** How long a roll stays on screen, from its start. */
export const lifeOf = (roll) => roll.duration + REST_MS[roll.kind] + FADE_MS[roll.kind];

/**
 * Throws the dice of `roll` over `host` (a position: relative element, which becomes the tray).
 * `age()` is the roll's true age in ms, so a late joiner sees the same flight as everyone else.
 * onRest fires when the rest period ends and the fade begins; onEnd when the dice are gone.
 */
export function throwDice(host, roll, { set, age, onRest = () => {}, onEnd = () => {} }) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rest = REST_MS[roll.kind], fade = FADE_MS[roll.kind];
  const flight = document.createElement("div");
  flight.className = "td-flight";
  flight.dataset.look = LOOKS[set];
  flight.setAttribute("role", "img");
  flight.setAttribute("aria-label", `Rolled ${roll.faces.join(", ")}`);
  flight.innerHTML = roll.faces.map(() => `<span class="td-shadow"></span>`).join("") +
    roll.faces.map((f) => `<span class="td-die">${cubeHTML(f, set)}<span class="td-flat td-side">${sideHTML(f)}</span></span>`).join("");
  host.append(flight);
  const elapsed = age();
  const { width, height } = { width: host.offsetWidth, height: host.offsetHeight };
  const shadows = flight.querySelectorAll(".td-shadow");
  const animations = [...flight.querySelectorAll(".td-die")].flatMap((piece, index) => {
    const random = seeded(roll.seed + index * 719);
    const { travel, spin, shadow } = throwFrames(Math.max(0, width - DIE - MARGIN * 2), Math.max(0, height - DIE - MARGIN * 2), DIE, random);
    const last = travel.at(-1).transform, resting = shadow.at(-1);
    const run = (el, frames, opts, at) => { const a = el.animate(frames, { fill: "both", ...opts }); a.currentTime = at; return a; };
    const settledAt = Math.min(elapsed, roll.duration);
    const out = [
      run(piece, reduce ? [{ transform: last }, { transform: last }] : travel, { duration: roll.duration }, settledAt),
      run(piece.querySelector(".td-cube"), spin, { duration: roll.duration }, reduce ? roll.duration : settledAt),
      run(piece, [{ opacity: 1 }, { opacity: 0 }], { delay: roll.duration + rest, duration: fade, fill: "forwards" }, elapsed),
    ];
    const cast = shadows[index];
    out.push(run(cast, reduce ? [resting, resting] : shadow, { duration: roll.duration }, settledAt),
      run(cast, [{ opacity: resting.opacity }, { opacity: 0 }], { delay: roll.duration + rest, duration: fade, fill: "forwards" }, elapsed));
    return out;
  });
  const timers = [];
  const after = (ms, fn) => timers.push(setTimeout(fn, Math.max(0, ms)));
  after(reduce ? 0 : roll.duration - elapsed, () => { flight.dataset.settled = ""; });
  after(roll.duration + rest - elapsed, onRest);
  after(roll.duration + rest + fade - elapsed, () => { stop(); onEnd(); });
  function stop() { timers.forEach(clearTimeout); animations.forEach((a) => a.cancel()); flight.remove(); }
  return stop;
}
