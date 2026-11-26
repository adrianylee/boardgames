// Watercolour painter for Featherfield. Every bird is drawn from a pose preset and three
// colours (back, belly, accent), then run through paper-bleed filters so it reads as a wash.
let uid = 0;
const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hash = (s) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 2147483646; return h + 1; };
const R = (n) => Math.round(n * 10) / 10;

// Pose presets. angle: body tilt in degrees (0 level, 60 upright). legs: perch|ground|wade|float|cling|fly.
const POSE = {
  song:   { rx: 30, ry: 20, angle: 22, head: 14, beak: [12, 7], tail: [30, 9], legs: "perch" },
  crest:  { rx: 30, ry: 20, angle: 22, head: 14, beak: [11, 7], tail: [32, 9], legs: "perch", crest: 1 },
  corvid: { rx: 40, ry: 24, angle: 18, head: 16, beak: [20, 9], tail: [36, 11], legs: "perch", beakC: "#1d1d1d" },
  raptor: { rx: 34, ry: 25, angle: 52, head: 15, beak: [12, 9], tail: [34, 12], legs: "perch", hook: 1, beakC: "#3a332b" },
  owl:    { rx: 30, ry: 28, angle: 75, head: 22, beak: [6, 6], tail: [14, 10], legs: "perch", owl: 1, beakC: "#5a4a3a" },
  wood:   { rx: 28, ry: 18, angle: 62, head: 14, beak: [18, 6], tail: [26, 8], legs: "cling", beakC: "#2b2b2b" },
  dove:   { rx: 34, ry: 22, angle: 14, head: 11, beak: [8, 4], tail: [32, 10], legs: "ground", beakC: "#3a332b" },
  swift:  { rx: 30, ry: 14, angle: 8, head: 12, beak: [6, 4], tail: [30, 10], legs: "fly", fork: 1, beakC: "#1d1d1d" },
  humm:   { rx: 18, ry: 11, angle: 30, head: 10, beak: [26, 2.4], tail: [16, 6], legs: "fly", flower: 1, beakC: "#1d1d1d" },
  game:   { rx: 40, ry: 27, angle: 10, head: 12, beak: [8, 6], tail: [26, 14], legs: "ground", beakC: "#5a4a3a" },
  plover: { rx: 28, ry: 18, angle: 10, head: 12, beak: [10, 4], tail: [18, 7], legs: "ground", legLen: 30, beakC: "#2b2b2b" },
  wader:  { rx: 28, ry: 17, angle: 12, head: 11, beak: [34, 3.6], tail: [18, 7], legs: "wade", legLen: 36, neck: 10, beakC: "#2b2b2b" },
  heron:  { rx: 30, ry: 17, angle: 30, head: 11, beak: [30, 6], tail: [18, 7], legs: "wade", legLen: 32, neck: 22, beakAcc: 1 },
  duck:   { rx: 38, ry: 20, angle: 4, head: 14, beak: [16, 7], tail: [18, 9], legs: "float", flat: 1, beakAcc: 1 },
  sea:    { rx: 36, ry: 20, angle: 8, head: 14, beak: [18, 6], tail: [22, 8], legs: "float", beakAcc: 1 },
  pelican:{ rx: 42, ry: 22, angle: 8, head: 14, beak: [48, 9], tail: [16, 8], legs: "float", pouch: 1, beakAcc: 1, neck: 12 },
  kingf:  { rx: 26, ry: 18, angle: 28, head: 17, beak: [26, 8], tail: [18, 7], legs: "perch", beakC: "#2b2b2b" },
  parrot: { rx: 28, ry: 20, angle: 48, head: 15, beak: [10, 11], tail: [46, 9], legs: "perch", hook: 1, beakC: "#3a332b" },
  ratite: { rx: 36, ry: 26, angle: 6, head: 11, beak: [12, 5], tail: [14, 12], legs: "ground", legLen: 30, neck: 28, beakC: "#3a332b" },
  penguin:{ rx: 22, ry: 32, angle: 80, head: 15, beak: [14, 5], tail: [10, 8], legs: "ground", beakC: "#2b2b2b", penguin: 1 },
};

function birdShapes(b, ink) {
  const P = POSE[b.art] ?? POSE.song, [c0, c1, c2] = b.cols, rand = rng(hash(b.id + b.name));
  const out = [], under = [];
  const th = (P.angle * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th);
  const ground = P.legs === "float" ? 104 : P.legs === "wade" ? 128 : 126;
  let bx = 108, by = P.legs === "float" ? 92 : P.legs === "wade" ? 128 - (P.legLen ?? 30) - P.ry : P.legs === "ground" ? ground - (P.legLen ?? 10) - P.ry : P.legs === "fly" ? 70 : 84 - P.ry * 0.2;
  if (P.angle > 40) by -= 4;
  const fx = bx - P.rx * cos, fy = by - P.rx * sin, rx = bx + P.rx * cos, ry = by + P.rx * sin;
  const neck = P.neck ?? 0;
  const hx = fx - P.head * 0.2 - neck * 0.35, hy = fy - P.head * 0.55 - neck;
  const S = `stroke="${ink}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"`;
  const beakC = P.beakAcc ? c2 : P.beakC ?? "#5a4a3a";

  // ground, perch, water
  if (P.legs === "perch") under.push(`<path d="M18,${R(by + P.ry + 10)} C70,${R(by + P.ry + 4)} 140,${R(by + P.ry + 14)} 196,${R(by + P.ry + 8)}" stroke="#7a5a3a" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M150,${R(by + P.ry + 12)} q14,-12 30,-14" stroke="#7a5a3a" stroke-width="3" fill="none"/><ellipse cx="176" cy="${R(by + P.ry - 4)}" rx="9" ry="4" fill="#7fa05a" transform="rotate(-30 176 ${R(by + P.ry - 4)})"/>`);
  if (P.legs === "cling") under.push(`<rect x="${R(rx + 6)}" y="6" width="26" height="140" rx="6" fill="#8a6a4a"/><path d="M${R(rx + 12)},20 v110 M${R(rx + 22)},10 v126" stroke="#6a4e34" stroke-width="1.5"/>`);
  if (P.legs === "ground") under.push(`<path d="M8,${ground} C60,${ground - 4} 140,${ground + 3} 194,${ground - 2}" stroke="#9a8a5a" stroke-width="3" fill="none"/>${Array.from({ length: 9 }, (_, i) => `<path d="M${20 + i * 20},${ground} l${-2 + rand() * 4},-${6 + rand() * 8}" stroke="#7fa05a" stroke-width="1.6"/>`).join("")}`);
  if (P.legs === "wade") under.push(`<path d="M4,${ground - 10} q24,-5 48,0 t48,0 t48,0 t48,0" stroke="#7aa7cf" stroke-width="2.5" fill="none" opacity=".8"/><rect x="0" y="${ground - 10}" width="200" height="40" fill="#bcd3e6" opacity=".55"/>`);
  if (P.flower) under.push(`<path d="M24,140 C30,110 26,90 36,70" stroke="#5f8f5a" stroke-width="3" fill="none"/>${[0, 1, 2, 3, 4].map((k) => `<ellipse cx="${R(36 + Math.cos(k * 1.26) * 9)}" cy="${R(66 + Math.sin(k * 1.26) * 9)}" rx="7" ry="4.5" fill="#d64a6a" transform="rotate(${k * 72} ${R(36 + Math.cos(k * 1.26) * 9)} ${R(66 + Math.sin(k * 1.26) * 9)})"/>`).join("")}<circle cx="36" cy="66" r="4" fill="#f0c43a"/>`);

  // legs
  const legC = P.legs === "wade" || P.legs === "ground" ? (P.beakAcc ? c2 : "#6a5a4a") : ink;
  if (P.legs === "perch") out.push(`<path d="M${R(bx - 4)},${R(by + P.ry - 2)} l-2,12 M${R(bx + 6)},${R(by + P.ry - 3)} l2,12" stroke="${ink}" stroke-width="2.2" fill="none"/>`);
  if (P.legs === "ground" || P.legs === "wade") { const top = by + P.ry * 0.8; out.push(`<path d="M${R(bx - 6)},${R(top)} L${R(bx - 10)},${ground} l-8,2 M${R(bx + 6)},${R(top)} L${R(bx + 10)},${ground} l8,1" stroke="${legC}" stroke-width="${P.legs === "wade" ? 2.4 : 3}" fill="none" stroke-linecap="round"/>`); }

  // tail
  const tl = P.tail[0], tw = P.tail[1];
  const tx = rx + tl * cos, ty = ry + tl * sin, nx = -sin, ny = cos;
  const tail = P.fork ? `M${R(rx + nx * tw * 0.4)},${R(ry + ny * tw * 0.4)} L${R(tx + nx * tw)},${R(ty + ny * tw)} L${R(rx + tl * 0.55 * cos)},${R(ry + tl * 0.55 * sin)} L${R(tx - nx * tw)},${R(ty - ny * tw)} L${R(rx - nx * tw * 0.4)},${R(ry - ny * tw * 0.4)} Z`
    : `M${R(rx + nx * tw * 0.5)},${R(ry + ny * tw * 0.5)} L${R(tx + nx * tw * 0.7)},${R(ty + ny * tw * 0.7)} Q${R(tx + cos * 4)},${R(ty + sin * 4)} ${R(tx - nx * tw * 0.7)},${R(ty - ny * tw * 0.7)} L${R(rx - nx * tw * 0.5)},${R(ry - ny * tw * 0.5)} Z`;
  out.push(`<path d="${tail}" fill="${c0}" ${S}/>`);

  // flight wings behind the body
  if (P.legs === "fly") out.push(`<path d="M${R(bx + 4)},${R(by - 6)} C${R(bx - 10)},${R(by - 50)} ${R(bx + 30)},${R(by - 64)} ${R(bx + 64)},${R(by - 60)} C${R(bx + 40)},${R(by - 40)} ${R(bx + 24)},${R(by - 20)} ${R(bx + 14)},${R(by - 2)} Z" fill="${c0}" ${S} opacity=".9"/>`);

  // neck
  if (neck) out.push(`<path d="M${R(fx + 4)},${R(fy + 4)} C${R(fx - 2)},${R(fy - neck * 0.4)} ${R(hx + 6)},${R(hy + neck * 0.4)} ${R(hx + 2)},${R(hy + 4)}" stroke="${ink}" stroke-width="${P.head * 1.05 + 2}" fill="none" stroke-linecap="round"/><path d="M${R(fx + 4)},${R(fy + 4)} C${R(fx - 2)},${R(fy - neck * 0.4)} ${R(hx + 6)},${R(hy + neck * 0.4)} ${R(hx + 2)},${R(hy + 4)}" stroke="${c1}" stroke-width="${P.head * 1.05}" fill="none" stroke-linecap="round"/>`);

  // body with belly wash and wing
  const id = `bd${++uid}`;
  const body = `<ellipse cx="${bx}" cy="${R(by)}" rx="${P.rx}" ry="${P.ry}" transform="rotate(${P.angle} ${bx} ${R(by)})"`;
  out.push(`<defs><clipPath id="${id}">${body}/></clipPath></defs>${body} fill="${c0}" ${S}/>`);
  const belly = P.penguin ? `<rect x="${R(bx - P.rx * 1.4)}" y="0" width="${R(P.rx * 1.1)}" height="200" fill="${c1}"/>` : `<ellipse cx="${R(bx - P.rx * 0.3)}" cy="${R(by + P.ry * 0.7)}" rx="${R(P.rx * 1.05)}" ry="${R(P.ry * 0.85)}" fill="${c1}"/>`;
  const marks = Array.from({ length: 7 }, () => `<path d="M${R(bx - P.rx * 0.6 + rand() * P.rx)},${R(by + rand() * P.ry * 0.7)} q2,3 4,0" stroke="${c0}" stroke-width="1" fill="none" opacity=".5"/>`).join("");
  out.push(`<g clip-path="url(#${id})">${belly}${marks}</g>`);
  if (P.legs !== "fly" && !P.owl && !P.penguin) {
    const wx = bx + P.rx * 0.2 * cos, wy = by - P.ry * 0.15;
    out.push(`<ellipse cx="${R(wx)}" cy="${R(wy)}" rx="${R(P.rx * 0.82)}" ry="${R(P.ry * 0.55)}" transform="rotate(${P.angle + 6} ${R(wx)} ${R(wy)})" fill="${c0}" ${S} opacity=".96"/>`);
    out.push(`<path d="M${R(wx - P.rx * 0.2)},${R(wy + 2)} q${R(P.rx * 0.4)},4 ${R(P.rx * 0.8)},${R(P.rx * 0.25)} M${R(wx - P.rx * 0.1)},${R(wy + 7)} q${R(P.rx * 0.35)},4 ${R(P.rx * 0.7)},${R(P.rx * 0.22)}" stroke="${ink}" stroke-width=".9" fill="none" opacity=".55"/>`);
    if (b.art === "song" || b.art === "crest") out.push(`<path d="M${R(wx - 6)},${R(wy - 3)} l12,2" stroke="${c1}" stroke-width="2" opacity=".7"/>`);
  }
  if (P.legs === "float") out.push(`<path d="M0,${R(by + P.ry * 0.35)} q20,-4 40,0 t40,0 t40,0 t40,0 t40,0 V150 H0 Z" fill="#a9c6df" opacity=".85"/><path d="M6,${R(by + P.ry * 0.35 + 8)} q16,-3 32,0 M120,${R(by + P.ry * 0.35 + 14)} q16,-3 32,0" stroke="#6f97bd" stroke-width="1.5" fill="none"/>`);

  // head
  if (P.owl) {
    out.push(`<circle cx="${R(hx + 8)}" cy="${R(hy + 6)}" r="${P.head}" fill="${c0}" ${S}/><ellipse cx="${R(hx + 1)}" cy="${R(hy + 8)}" rx="${R(P.head * 0.62)}" ry="${R(P.head * 0.7)}" fill="${c1}" stroke="${c2}" stroke-width="1.5"/><ellipse cx="${R(hx + 17)}" cy="${R(hy + 8)}" rx="${R(P.head * 0.62)}" ry="${R(P.head * 0.7)}" fill="${c1}" stroke="${c2}" stroke-width="1.5"/>`);
    out.push(`<circle cx="${R(hx + 2)}" cy="${R(hy + 6)}" r="4.2" fill="#1b1b1b"/><circle cx="${R(hx + 16)}" cy="${R(hy + 6)}" r="4.2" fill="#1b1b1b"/><circle cx="${R(hx + 1)}" cy="${R(hy + 5)}" r="1.2" fill="#fff"/><circle cx="${R(hx + 15)}" cy="${R(hy + 5)}" r="1.2" fill="#fff"/><path d="M${R(hx + 9)},${R(hy + 10)} l-3,6 l3,2 l3,-2 z" fill="${beakC}"/>`);
    return { under: under.join(""), body: out.join("") };
  }
  out.push(`<circle cx="${R(hx)}" cy="${R(hy)}" r="${P.head}" fill="${c0}" ${S}/>`);
  // cap / face accent
  if (!P.beakAcc) out.push(`<path d="M${R(hx - P.head * 0.95)},${R(hy - P.head * 0.15)} A${P.head},${P.head} 0 0 1 ${R(hx + P.head * 0.9)},${R(hy - P.head * 0.4)} Q${R(hx)},${R(hy - P.head * 0.5)} ${R(hx - P.head * 0.95)},${R(hy - P.head * 0.15)} Z" fill="${c2}" opacity=".9"/>`);
  out.push(`<path d="M${R(hx - P.head * 0.9)},${R(hy + P.head * 0.3)} A${P.head},${P.head} 0 0 0 ${R(hx + P.head * 0.5)},${R(hy + P.head * 0.85)} Q${R(hx - P.head * 0.1)},${R(hy + P.head * 0.35)} ${R(hx - P.head * 0.9)},${R(hy + P.head * 0.3)} Z" fill="${c1}"/>`);
  if (P.crest) out.push(`<path d="M${R(hx + 2)},${R(hy - P.head * 0.9)} l${R(P.head * 0.6)},${R(-P.head * 0.9)} l${R(-P.head * 0.1)},${R(P.head * 1.1)} Z" fill="${c0}" ${S}/>`);
  // beak
  const [bl, bd] = P.beak, bxp = hx - P.head * 0.85, byp = hy + P.head * 0.05;
  let beak;
  if (P.hook) beak = `M${R(bxp + 2)},${R(byp - bd / 2)} C${R(bxp - bl)},${R(byp - bd / 2)} ${R(bxp - bl - 2)},${R(byp + bd * 0.4)} ${R(bxp - bl * 0.6)},${R(byp + bd * 0.8)} L${R(bxp + 2)},${R(byp + bd / 2)} Z`;
  else if (P.flat) beak = `M${R(bxp + 2)},${R(byp - bd / 2)} C${R(bxp - bl)},${R(byp - bd / 2)} ${R(bxp - bl - 2)},${R(byp + bd / 2)} ${R(bxp + 2)},${R(byp + bd / 2)} Z`;
  else beak = `M${R(bxp + 2)},${R(byp - bd / 2)} L${R(bxp - bl)},${R(byp + (b.art === "wader" ? 3 : 0.5))} L${R(bxp + 2)},${R(byp + bd / 2)} Z`;
  out.push(`<path d="${beak}" fill="${beakC}" ${S}/>`);
  if (P.pouch) out.push(`<path d="M${R(bxp)},${R(byp + bd / 2)} Q${R(bxp - bl * 0.5)},${R(byp + bd * 2.6)} ${R(bxp - bl * 0.95)},${R(byp + bd / 2)}" fill="${c2}" opacity=".7" ${S}/>`);
  out.push(`<circle cx="${R(hx - P.head * 0.3)}" cy="${R(hy - P.head * 0.15)}" r="${R(Math.max(2, P.head * 0.17))}" fill="#151515"/><circle cx="${R(hx - P.head * 0.36)}" cy="${R(hy - P.head * 0.22)}" r=".8" fill="#fff"/>`);
  return { under: under.join(""), body: out.join("") };
}

// style: "water" (default) or "flat" (no filters, used for tiny thumbnails).
export function birdSVG(b, style = "water") {
  const n = ++uid, ink = "#3a3328";
  const { under, body } = birdShapes(b, ink);
  if (style === "flat") return `<svg viewBox="0 0 200 150" xmlns="http://www.w3.org/2000/svg">${under}${body}</svg>`;
  const wash = b.cols[0];
  return `<svg viewBox="0 0 200 150" xmlns="http://www.w3.org/2000/svg"><defs>
    <filter id="wc${n}" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="${n % 50}"/><feDisplacementMap in="SourceGraphic" scale="6"/><feGaussianBlur stdDeviation="0.45"/></filter>
    <filter id="wb${n}" x="-25%" y="-25%" width="150%" height="150%"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="${(n * 7) % 50}"/><feDisplacementMap in="SourceGraphic" scale="16"/><feGaussianBlur stdDeviation="4"/></filter>
    <filter id="gr${n}"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="${n % 40}" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.55 1.15" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>
  </defs>
  <ellipse cx="104" cy="84" rx="82" ry="52" fill="${wash}" opacity=".16" filter="url(#wb${n})"/>
  <g filter="url(#wc${n})" opacity=".85">${under}</g>
  <g filter="url(#wb${n})" opacity=".3">${body.replace(/<defs>.*?<\/defs>/gs, "")}</g>
  <g filter="url(#wc${n})" opacity=".92" style="mix-blend-mode:multiply"><g filter="url(#gr${n})">${body}</g></g></svg>`;
}

export const FOOD_SVG = {
  w: '<svg viewBox="0 0 24 24"><path d="M4 17c2-5 5-1 7-5s5-5 9-3" fill="none" stroke="#6b3e2a" stroke-width="4.2" stroke-linecap="round"/><path d="M4 17c2-5 5-1 7-5s5-5 9-3" fill="none" stroke="#c98a6a" stroke-width="2.6" stroke-linecap="round"/><circle cx="19.5" cy="9" r=".9" fill="#3a2016"/></svg>',
  s: '<svg viewBox="0 0 24 24"><path d="M12 22V9" stroke="#8a6a2a" stroke-width="1.5"/><g fill="#d8b24a" stroke="#6b5310" stroke-width="1"><ellipse cx="12" cy="5" rx="2.4" ry="3.4"/><ellipse cx="8.4" cy="10" rx="2.2" ry="3.2" transform="rotate(-30 8.4 10)"/><ellipse cx="15.6" cy="10" rx="2.2" ry="3.2" transform="rotate(30 15.6 10)"/><ellipse cx="8.6" cy="15.5" rx="2.1" ry="3" transform="rotate(-30 8.6 15.5)"/><ellipse cx="15.4" cy="15.5" rx="2.1" ry="3" transform="rotate(30 15.4 15.5)"/></g></svg>',
  f: '<svg viewBox="0 0 24 24"><path d="M2.5 12c4-6 11-6 15 0-4 6-11 6-15 0z" fill="#6f9cc4" stroke="#24445f" stroke-width="1.3"/><path d="M17.5 12l4-4v8z" fill="#4a7fb0" stroke="#24445f" stroke-width="1.3" stroke-linejoin="round"/><circle cx="7" cy="11" r="1.2" fill="#13202b"/></svg>',
  b: '<svg viewBox="0 0 24 24"><path d="M12 6c1-3 4-4 6-3-1 2-3 3-6 3z" fill="#5f8f5a"/><g fill="#b2344e" stroke="#5a1424" stroke-width="1.1"><circle cx="8" cy="13" r="4.2"/><circle cx="15.5" cy="12" r="4.2"/><circle cx="12" cy="18" r="4"/></g><circle cx="7" cy="12" r="1" fill="#fff" opacity=".6"/></svg>',
  m: '<svg viewBox="0 0 24 24"><path d="M4 16c0-5 4-8 9-8 4 0 7 3 7 6 0 2-2 3-5 3H6c-1 0-2-.4-2-1z" fill="#9a8472" stroke="#3e2e22" stroke-width="1.3"/><circle cx="16" cy="8" r="2.4" fill="#c9a8a0" stroke="#3e2e22" stroke-width="1.1"/><circle cx="18.2" cy="12" r=".9" fill="#1b1b1b"/><path d="M4 16c-2 0-3 1-2.5 3" fill="none" stroke="#3e2e22" stroke-width="1.2" stroke-linecap="round"/></svg>',
  n: '<svg viewBox="0 0 24 24"><path d="M12 3c3 5 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12z" fill="#e48fcf" stroke="#6d1f5a" stroke-width="1.3"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5" stroke="#fff" stroke-width="1.3" fill="none" opacity=".8"/></svg>',
  "*": '<svg viewBox="0 0 24 24"><g stroke="#3a3328" stroke-width="1"><path d="M12 2.5l2.5 6.6 7 .5-5.4 4.4 1.8 6.9L12 17l-5.9 3.9 1.8-6.9L2.5 9.6l7-.5z" fill="#f2d16b"/></g></svg>',
  egg: '<svg viewBox="0 0 24 24"><path d="M12 2.5c4 0 7 6.5 7 11a7 7 0 0 1-14 0c0-4.5 3-11 7-11z" fill="#f4eee0" stroke="#7b6f57" stroke-width="1.4"/></svg>',
  card: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2" fill="#e8eef2" stroke="#3b5163" stroke-width="1.4"/><path d="M8 14c3-3 5-3 8 0" stroke="#3b5163" stroke-width="1.6" fill="none"/></svg>',
};
export const NEST_SVG = {
  cup: '<svg viewBox="0 0 24 24"><path d="M3 10h18a9 8 0 0 1-18 0z" fill="#a47a4a" stroke="#4a3220" stroke-width="1.3"/><path d="M5 13c4 1 10 1 14 0" stroke="#4a3220" stroke-width=".9" fill="none"/></svg>',
  cavity: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="19" rx="6" fill="#8a6a4a" stroke="#3e2a1a" stroke-width="1.3"/><ellipse cx="12" cy="11" rx="3.4" ry="4" fill="#2a1a10"/></svg>',
  ground: '<svg viewBox="0 0 24 24"><path d="M2 17h20" stroke="#6a5a3a" stroke-width="1.6"/><path d="M4 17c2-5 14-5 16 0" fill="#c9b07a" stroke="#6a5a3a" stroke-width="1.2"/><ellipse cx="10" cy="15" rx="1.8" ry="2.2" fill="#f4eee0"/><ellipse cx="14" cy="15" rx="1.8" ry="2.2" fill="#f4eee0"/></svg>',
  platform: '<svg viewBox="0 0 24 24"><g stroke="#5a3e22" stroke-width="2" stroke-linecap="round"><path d="M3 14l18-2M4 17l16 1M5 11l14 3M6 19l13-5"/></g></svg>',
  any: '<svg viewBox="0 0 24 24"><path d="M12 3l2.4 5.8 6.1.5-4.7 4 1.5 6L12 16.1l-5.3 3.2 1.5-6-4.7-4 6.1-.5z" fill="#d9b24a" stroke="#6b5310" stroke-width="1.1"/></svg>',
  none: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="#6d6658" stroke-width="1.6"/><path d="M6.5 17.5l11-11" stroke="#6d6658" stroke-width="1.6"/></svg>',
};

// Card-footer range map: seven rough continent outlines (equirectangular), native ones filled.
const LAND = {
  N: ["2.7,3.2 7.1,2.1 15.1,1.7 18.7,3.9 21.3,6.4 17.8,10.3 14.8,11.6 13.3,12.4 11,10.3 9.8,6.9 5.3,4.7"],
  C: ["13.2,12.2 14.8,12.4 16.5,12.6 17.4,15 18.3,15.4 16.9,14.1 15.1,13.7 13.3,12.9"],
  S: ["17.8,15 21,15 23.1,17.1 25.8,18.6 24.9,21.9 21.7,25.3 19.9,28.9 19,26.8 19.4,21 17.6,18.2"],
  E: ["30.2,9.4 30.2,7.7 31.1,4.7 32.9,3.9 35.6,2.1 39.1,2.6 40,7.5 37,8.4 34.7,9 32.9,7.9"],
  F: ["28.9,12.6 31.1,9.6 33.8,9.2 37.9,10.5 39.6,14.6 40.9,14.8 39.1,20.4 35.6,24.6 34.1,19.3 33.4,16.3 30.6,16.1 28.9,14.1"],
  A: ["39.1,2.6 44.4,1.3 51.6,0.9 56.9,1.7 62.2,3 60.4,4.7 56.9,7.5 53.7,10.7 51.2,13.3 49.8,15.4 48,12.4 45.7,15.4 44.1,12 41.9,11.6 40.9,10.7 38.2,9.6 40,7.5"],
  O: ["52.3,21.9 55.1,19.7 57.2,19.5 59.2,23 58.1,25.3 56,24.6 52.4,24.4", "62.6,24.6 63.6,25.3 61.9,27 61.7,26.6", "55.5,17.6 58.7,18.4 57.1,19.1"],
};
export const rangeSVG = (range, label) => `<svg class="rm" viewBox="0 0 64 30" role="img" aria-label="${label}">${Object.entries(LAND).map(([k, polys]) =>
  polys.map((pts) => `<polygon points="${pts}"${range.includes(k) ? ' class="on"' : ""}/>`).join("")).join("")}</svg>`;
