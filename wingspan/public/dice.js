// Featherfield food dice, thrown with the Machi Koro 2 dice physics.
// The server logs each roll as { id, faces, kind, at, duration, seed } and has already applied the result. Here a seeded 100-sample
// simulation (position, height, spin) becomes Web Animations keyframes on a CSS 3D cube. The spin ends on whole turns, so the rolled
// face points at the viewer when the die stops, and a flat copy of that face cross-fades in over the cube. A feeder roll then glides
// each flat die into its slot in the Birdfeeder and hands over to the static die there. All dice rules live in dice.css.
import { FOOD_SVG } from "./paint.js";
import { FOOD } from "./rules.js";

export const REST_MS = { feeder: 700, outside: 2500 };
export const GLIDE_MS = 560, STAGGER_MS = 70, FADE_MS = 600;
export const SAMPLES = 100;
const MARGIN = 6;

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

/**
 * One die face, shared by the static feeder die, the six faces of the thrown cube and the flat landed face.
 * A double face ("w/s") holds two small icons, upper-left and lower-right, split by a diagonal rule. `half(k, i)` makes a half
 * a button (its hit area is clipped to its triangle) and returns { live, attrs }; without it the halves are plain art.
 */
export function faceHTML(face, { cls = "", half } = {}) {
  const parts = face.split("/"), two = parts.length > 1;
  const halves = parts.map((k, i) => {
    const place = two ? (i ? "lr" : "ul") : "whole", ico = `<i class="df-ico">${FOOD_SVG[k]}</i>`, a = half?.(k, i);
    return a
      ? `<button type="button" class="df-half ${place} ${a.live ? "live" : ""}" ${a.attrs}>${ico}</button>`
      : `<span class="df-half ${place}">${ico}</span>`;
  }).join("");
  return `<span class="df ${two ? "split" : ""} ${cls}">${halves}</span>`;
}

const NAMES = ["front", "back", "right", "left", "top", "bottom"];
const cubeHTML = (face, set) => `<span class="td-cube" aria-hidden="true">
  ${["td-inner", ""].flatMap((layer) => NAMES.map((n) => `<span class="td-core ${layer} td-${n}"></span>`)).join("")}
  ${dieFaces(face, set).map((f, i) => faceHTML(f, { cls: `td-side td-${NAMES[i]}` })).join("")}</span>`;

/** The five fixed slots of the Birdfeeder. `ok(k)` says whether a food may be taken now; `held` lists slots whose die is still in flight. */
export function slotsHTML(feeder, { ok, asking, held }) {
  return Array.from({ length: 5 }, (_, i) => {
    const f = feeder[i];
    if (!f) return `<div class="fslot empty" data-spot="${i}"></div>`;
    const live = f.split("/").some(ok);
    const face = faceHTML(f, {
      cls: live ? "live" : asking ? "dim" : "",
      half: (k) => {
        const on = ok(k), label = `${on ? "Take " : ""}${FOOD[k].name}`;
        return { live: on, attrs: `data-die="${i}" data-f="${k}" aria-label="${label}" title="${label}" ${on ? "" : 'tabindex="-1" aria-disabled="true"'}` };
      },
    });
    return `<div class="fslot ${held.has(i) ? "held" : ""}" data-spot="${i}">${face}</div>`;
  }).join("");
}

export function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

// Machi Koro 2's constants, scaled to the die (k = size / 76, the size the originals were tuned for). The throw area is as wide as the
// whole top row, so speeds follow the die, not the area; dice enter from a random edge and bounce off the walls.
export function throwFrames(width, height, size, random) {
  const k = size / 76;
  const edge = Math.floor(random() * 4);
  let x = edge === 0 ? 0 : edge === 1 ? width : random() * width;
  let y = edge === 2 ? 0 : edge === 3 ? height : random() * height;
  const speed = size * (.2 + random() * .13), aim = random() < .5 ? -1 : 1;
  let vx = (edge === 0 ? 1 : edge === 1 ? -1 : aim) * speed;
  let vy = (edge === 2 ? 1 : edge === 3 ? -1 : random() < .5 ? -1 : 1) * speed * .55;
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
export const lifeOf = (roll) => roll.duration + REST_MS[roll.kind] + (roll.kind === "feeder" ? GLIDE_MS + STAGGER_MS * (roll.faces.length - 1) : FADE_MS);

// `host` is the stage-sized throw zone, so its layout px are the stage's logical px whatever scale the stage is drawn at.
const scaleOf = (host) => host.getBoundingClientRect().width / host.offsetWidth || 1;
function rectIn(host, el) {
  const h = host.getBoundingClientRect(), r = el.getBoundingClientRect(), k = scaleOf(host);
  return { x: (r.left - h.left) / k, y: (r.top - h.top) / k, w: r.width / k, h: r.height / k };
}

/**
 * Throws the dice of `roll` over `area()` (an element inside `host`, an absolutely positioned layer the size of the stage).
 * `age()` is the roll's true age in ms, so a late joiner sees the same flight as everyone else.
 * A feeder roll glides each die into `slot(i)` and calls onDock(i) in the frame its flat copy is removed; other rolls fade.
 */
export function throwDice(host, roll, { set, age, area, slot = () => null, onDock = () => {}, onEnd = () => {} }) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const feeder = roll.kind === "feeder", rest = REST_MS[roll.kind];
  const flight = document.createElement("div");
  flight.className = "td-flight";
  flight.dataset.look = LOOKS[set];
  flight.setAttribute("role", "img");
  flight.setAttribute("aria-label", `Rolled ${roll.faces.map((f) => f.split("/").map((k) => FOOD[k].name).join(" or ")).join(", ")}`);
  flight.innerHTML = roll.faces.map(() => `<span class="td-shadow"></span>`).join("") +
    roll.faces.map((f) => `<span class="td-die">${cubeHTML(f, set)}${faceHTML(f, { cls: "td-flat" })}</span>`).join("");
  const box = rectIn(host, area()), first = feeder ? slot(0) : null;
  const size = first ? rectIn(host, first).w : parseFloat(getComputedStyle(host).getPropertyValue("--die")) || 54;
  Object.assign(flight.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
  flight.style.setProperty("--die-size", `${size}px`);
  host.append(flight);
  const elapsed = age();
  const shadows = [...flight.querySelectorAll(".td-shadow")], pieces = [...flight.querySelectorAll(".td-die")];
  for (const el of [...shadows, ...pieces]) Object.assign(el.style, { left: `${MARGIN}px`, top: `${MARGIN}px` });
  const rests = [];
  const run = (el, frames, opts, at) => { const a = el.animate(frames, { fill: "both", ...opts }); a.currentTime = at; return a; };
  const animations = pieces.flatMap((piece, index) => {
    const random = seeded(roll.seed + index * 719);
    const { travel, spin, shadow } = throwFrames(Math.max(0, box.w - size - MARGIN * 2), Math.max(0, box.h - size - MARGIN * 2), size, random);
    const last = travel.at(-1).transform, resting = shadow.at(-1);
    rests[index] = { last, resting };
    const settledAt = Math.min(elapsed, roll.duration);
    const out = [
      run(piece, reduce ? [{ transform: last }, { transform: last }] : travel, { duration: roll.duration }, settledAt),
      run(piece.querySelector(".td-cube"), spin, { duration: roll.duration }, reduce ? roll.duration : settledAt),
    ];
    const cast = shadows[index];
    out.push(run(cast, reduce ? [resting, resting] : shadow, { duration: roll.duration }, settledAt));
    if (!feeder) {
      out.push(run(piece, [{ opacity: 1 }, { opacity: 0 }], { delay: roll.duration + rest, duration: FADE_MS, fill: "forwards" }, elapsed),
        run(cast, [{ opacity: resting.opacity }, { opacity: 0 }], { delay: roll.duration + rest, duration: FADE_MS, fill: "forwards" }, elapsed));
    }
    return out;
  });
  const timers = [], gliding = [];
  const after = (ms, fn) => timers.push(setTimeout(fn, Math.max(0, ms)));
  let docked = 0;
  const dock = (index) => {
    onDock(index);
    pieces[index].remove();
    shadows[index].remove();
    if (++docked === pieces.length) { stop(); onEnd(); }
  };
  // Re-measured when each die starts to glide, so a resized stage still sends it to the right slot.
  const startGlide = (index) => {
    const el = slot(index);
    if (!el || reduce) return dock(index);
    const to = rectIn(host, el), b = { x: to.x - box.x - MARGIN, y: to.y - box.y - MARGIN };
    const opts = { duration: GLIDE_MS, easing: "cubic-bezier(.2,.75,.25,1)", fill: "forwards" };
    const { last, resting } = rests[index];
    const a = pieces[index].animate([{ transform: last }, { transform: `translate3d(${b.x}px,${b.y}px,0)` }], opts);
    const s = shadows[index].animate([{ transform: resting.transform, opacity: resting.opacity }, { transform: `translate(${b.x}px,${b.y}px) scale(1)`, opacity: resting.opacity }], opts);
    const since = Math.max(0, age() - (roll.duration + rest + index * STAGGER_MS));
    for (const x of [a, s]) { x.currentTime = since; gliding.push(x); }
    after(GLIDE_MS - since, () => dock(index));
  };
  after(reduce ? 0 : roll.duration - elapsed, () => { flight.dataset.settled = ""; });
  if (feeder) pieces.forEach((_, i) => after(roll.duration + rest + i * STAGGER_MS - elapsed, () => startGlide(i)));
  else after(roll.duration + rest + FADE_MS - elapsed, () => { stop(); onEnd(); });
  function stop() { timers.forEach(clearTimeout); [...animations, ...gliding].forEach((x) => x.cancel()); flight.remove(); }
  return stop;
}
