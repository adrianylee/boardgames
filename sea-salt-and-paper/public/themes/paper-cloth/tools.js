// Craft tools for the paper-and-cloth corkboard: fabric shears and a craft knife hung on thumbtacks,
// a sewing tape measure, a pin cushion, a spool and needle, a glue stick, a pencil, a bone folder and
// an origami paper pad. Each tool is one inline <svg> in px units, drawn like the cards: flat facets
// lit from the upper left, hairline paper edges, linen on the cloth parts, running stitches.
// On load this mounts the cork and thumbtack textures, the board's .pc-deco layer (tools in the side
// gutters only), the home and lobby scenes, and the card fans on those notes.
(() => {
const EDGE = "rgba(60,40,20,.35)", INK = "#3a2c1c";
const P = (pts) => pts.map((p) => `${+p[0].toFixed(2)},${+p[1].toFixed(2)}`).join(" ");
const facet = (pts, fill, w = 0.8) => `<polygon points="${P(pts)}" fill="${fill}" stroke="${EDGE}" stroke-width="${w}" stroke-linejoin="round"/>`;
const stitch = (d, color, w = 1) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-dasharray="3 2.2" stroke-linecap="round"/>`;
const linen = (shape, op = 0.5) => shape.replace(/fill="[^"]*"/, `fill="url(#pc-linen)" opacity="${op}"`).replace(/stroke="[^"]*"/, 'stroke="none"');
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// A push pin seen from above and in front: flange, grip and domed cap, with its shadow on the cork.
function tack(x, y, [lit, mid, dark], s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="4" cy="5" rx="9" ry="5" fill="rgba(40,20,5,.3)"/>`
    + `<ellipse cx="0" cy="1" rx="8.5" ry="4.4" fill="${dark}" stroke="${EDGE}" stroke-width=".7"/><ellipse cx="0" cy="0" rx="8.5" ry="4.4" fill="${mid}" stroke="${EDGE}" stroke-width=".7"/>`
    + `<path d="M-4.6-1V-9.5H4.6V-1Z" fill="${mid}" stroke="${EDGE}" stroke-width=".7"/><path d="M-4.6-1V-9.5H-.8V-1Z" fill="${lit}"/><path d="M2-1V-9.5H4.6V-1Z" fill="${dark}"/>`
    + `<ellipse cx="0" cy="-9.5" rx="5.6" ry="2.8" fill="${lit}" stroke="${EDGE}" stroke-width=".7"/><ellipse cx="-1.8" cy="-10.2" rx="1.6" ry=".8" fill="#fff" opacity=".7"/></g>`;
}
const TACK = { red: ["#f48b74", "#e5533a", "#b23a24"], teal: ["#6fd0c8", "#14a098", "#0c6f69"], yellow: ["#ffe08a", "#ffc928", "#c99512"], navy: ["#7d9ccc", "#2d5a9e", "#1d3b68"] };
const STEEL = { hi: "#f1f4f6", lit: "#d9dfe4", mid: "#b8c1c9", dark: "#8d969f" };

// Fabric shears, hanging from a tack through the thumb loop, blades down.
function shears() {
  const ring = (cx, cy, rx, ry, w, col) => `<path d="M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0ZM${cx - rx + w} ${cy}a${rx - w} ${ry - w} 0 1 1 ${(rx - w) * 2} 0a${rx - w} ${ry - w} 0 1 1 ${-(rx - w) * 2} 0Z" fill="${col}" fill-rule="evenodd" stroke="${EDGE}" stroke-width=".8"/>`;
  const shine = (cx, cy, rx, ry, w) => `<path d="M${cx - rx + w / 2} ${cy}A${rx - w / 2} ${ry - w / 2} 0 0 1 ${cx} ${cy - ry + w / 2}" fill="none" stroke="#f9a28c" stroke-width="${w * 0.45}" stroke-linecap="round"/>`
    + `<path d="M${cx + rx - w / 2} ${cy}A${rx - w / 2} ${ry - w / 2} 0 0 1 ${cx} ${cy + ry - w / 2}" fill="none" stroke="#a8321e" stroke-width="${w * 0.4}" stroke-linecap="round" opacity=".7"/>`;
  const loopStitch = (cx, cy, rx, ry, w) => stitch(`M${cx - rx + w / 2} ${cy}a${rx - w / 2} ${ry - w / 2} 0 1 0 ${(rx - w / 2) * 2} 0a${rx - w / 2} ${ry - w / 2} 0 1 0 ${-(rx - w / 2) * 2} 0`, "#fde3d6", 0.8);
  // A blade is wide at the pivot and tapers to the tip; the bevel splits it into a lit and a dark face.
  const blade = (root, tip, lean, [a, b]) => {
    const back = [root[0] + lean, root[1] + 8], belly = [root[0] + (tip[0] - root[0]) * 0.45 + lean * 0.6, root[1] + (tip[1] - root[1]) * 0.45], edge = [root[0] - lean * 0.7, root[1] + 12];
    return facet([root, back, belly, tip], a) + facet([root, tip, edge], b) + `<line x1="${root[0]}" y1="${root[1]}" x2="${tip[0]}" y2="${tip[1]}" stroke="#fff" stroke-width=".7" opacity=".6"/>`;
  };
  return `<svg class="tool t-shears" viewBox="0 0 100 262" style="left:4px;top:14px;width:100px;height:262px;rotate:4deg" aria-hidden="true">`
    + blade([53, 96], [32, 254], -11, [STEEL.hi, STEEL.mid]) + blade([47, 96], [64, 251], 11, [STEEL.lit, STEEL.dark])
    + facet([[14, 64], [36, 70], [56, 98], [44, 104]], "#e5533a") + facet([[58, 52], [76, 50], [57, 103], [45, 97]], "#c8442d")
    + stitch("M24 70L48 99", "#fde3d6", 0.8)
    + ring(30, 42, 21, 27, 8, "#e5533a") + shine(30, 42, 21, 27, 8) + loopStitch(30, 42, 21, 27, 8)
    + ring(68, 34, 14, 18, 7, "#e5533a") + shine(68, 34, 14, 18, 7) + loopStitch(68, 34, 14, 18, 7)
    + `<circle cx="50" cy="99" r="7.5" fill="${STEEL.mid}" stroke="${EDGE}" stroke-width=".8"/><circle cx="50" cy="99" r="4.6" fill="${STEEL.lit}"/><line x1="46.6" y1="101.4" x2="53.4" y2="96.6" stroke="${STEEL.dark}" stroke-width="1.3"/>`
    + tack(69, 19, TACK.teal) + `</svg>`;
}

// A craft knife: end cap, aluminium barrel, a cloth-wrapped grip, brass collet and blade, hung on a tack.
function knife() {
  const band = (x0, x1, y0, y1, [l, m, d]) => facet([[x0, y0], [x0 + (x1 - x0) * 0.35, y0], [x0 + (x1 - x0) * 0.35, y1], [x0, y1]], l) + facet([[x0 + (x1 - x0) * 0.35, y0], [x0 + (x1 - x0) * 0.7, y0], [x0 + (x1 - x0) * 0.7, y1], [x0 + (x1 - x0) * 0.35, y1]], m) + facet([[x0 + (x1 - x0) * 0.7, y0], [x1, y0], [x1, y1], [x0 + (x1 - x0) * 0.7, y1]], d);
  const knurl = Array.from({ length: 13 }, (_, i) => `<line x1="9" y1="${126 + i * 4}" x2="27" y2="${132 + i * 4}" stroke="#0c6f69" stroke-width=".9" opacity=".55"/>`).join("");
  return `<svg class="tool t-knife" viewBox="0 0 36 250" style="right:22px;top:20px;width:36px;height:250px;rotate:-9deg" aria-hidden="true">`
    + band(10, 26, 8, 22, ["#4b5260", "#2e333d", "#1e2229"]) + `<ellipse cx="18" cy="8" rx="8" ry="3" fill="#5c6472" stroke="${EDGE}" stroke-width=".7"/>`
    + band(9, 27, 22, 122, [STEEL.hi, STEEL.lit, STEEL.dark]) + `<line x1="13" y1="30" x2="13" y2="116" stroke="#fff" stroke-width="1.2" opacity=".7"/>`
    + band(8.5, 27.5, 122, 186, ["#4fc3b9", "#14a098", "#0c6f69"]) + `<rect x="8.5" y="122" width="19" height="64" fill="url(#pc-linen)" opacity=".5"/>` + knurl
    + stitch("M10.5 124V184M25.5 124V184", "#d8f3ef", 0.8)
    + band(8, 28, 186, 200, ["#f3cf7a", "#d9a441", "#a8781f"]) + `<path d="M12 188V198M18 188V198M24 188V198" stroke="#7d5612" stroke-width=".9"/>`
    + facet([[12, 200], [24, 200], [24, 213], [14, 240]], STEEL.lit) + facet([[12, 200], [16, 200], [16, 230], [14, 240]], STEEL.hi) + `<line x1="24" y1="213" x2="14" y2="240" stroke="${STEEL.dark}" stroke-width="1"/>`
    + tack(18, 46, TACK.yellow) + `</svg>`;
}

// A sewing tape measure: a fabric-covered case pinned to the cork and a soft tape hanging from it.
function tapeMeasure() {
  const ctrl = [[60, 70], [74, 120], [58, 180], [36, 232], [44, 290], [70, 330], [64, 362]];
  const pts = [];
  for (let i = 0; i < ctrl.length - 1; i++) { const p0 = ctrl[i - 1] ?? ctrl[i], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[i + 2] ?? p2; for (let s = 0; s < 14; s++) { const t = s / 14, t2 = t * t, t3 = t2 * t; pts.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); } }
  pts.push(ctrl.at(-1));
  const W = 7, N = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; });
  const side = (s) => pts.map((p, i) => [p[0] + N[i][0] * W * s, p[1] + N[i][1] * W * s]);
  const Lft = side(-1), Rgt = side(1), twist = [38, 50];
  let tape = facet([...Lft.slice(0, twist[0] + 1), ...Rgt.slice(0, twist[0] + 1).reverse()], "#fbf5e6")
    + facet([...Lft.slice(twist[0], twist[1] + 1), ...Rgt.slice(twist[0], twist[1] + 1).reverse()], "#e9dcc0")
    + facet([...Lft.slice(twist[1]), ...Rgt.slice(twist[1]).reverse()], "#fbf5e6");
  let len = 0, next = 0, n = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (len < next || (i > twist[0] && i < twist[1])) continue;
    next += 5; n++;
    const big = n % 5 === 0, a = Lft[i], b = lerp(Lft[i], Rgt[i], big ? 0.55 : 0.3);
    tape += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${INK}" stroke-width="${big ? 0.9 : 0.6}"/>`;
    if (n % 10 === 0) { const c = lerp(Lft[i], Rgt[i], 0.78), ang = (Math.atan2(N[i][1], N[i][0]) * 180) / Math.PI; tape += `<text transform="translate(${c[0].toFixed(1)} ${c[1].toFixed(1)}) rotate(${(ang - 90).toFixed(1)})" font-family="Nunito,sans-serif" font-weight="900" font-size="5.5" fill="#d93a26" text-anchor="middle" dominant-baseline="middle">${n / 10}</text>`; }
  }
  const tipI = pts.length - 1, tip = facet([Lft[tipI], Rgt[tipI], [Rgt[tipI][0] + N[tipI][1] * -6, Rgt[tipI][1] + 6], [Lft[tipI][0], Lft[tipI][1] + 6]], STEEL.mid);
  const disc = `<circle cx="52" cy="46" r="32" fill="#f0a9c0" stroke="${EDGE}" stroke-width=".8"/>`;
  const caseSvg = `<circle cx="54" cy="49" r="32" fill="#c9708e"/>` + disc + linen(disc, 0.55)
    + Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return `<ellipse cx="${52 + Math.cos(a) * 10}" cy="${46 + Math.sin(a) * 10}" rx="5.5" ry="3" transform="rotate(${(a * 180) / Math.PI} ${52 + Math.cos(a) * 10} ${46 + Math.sin(a) * 10})" fill="${i % 2 ? "#fbf5e6" : "#ffe7ef"}" stroke="${EDGE}" stroke-width=".5"/>`; }).join("")
    + `<circle cx="52" cy="46" r="4.5" fill="#ffc928" stroke="${EDGE}" stroke-width=".6"/>` + stitch("M52 18A28 28 0 1 1 51.9 18", "#fbf5e6", 1)
    + facet([[57, 74], [67, 74], [66, 80], [58, 80]], STEEL.mid);
  return `<svg class="tool t-tape" viewBox="0 0 100 372" style="right:2px;top:282px;width:100px;height:372px" aria-hidden="true">${tape}${tip}${caseSvg}${tack(52, 22, TACK.red)}</svg>`;
}

// A tomato pin cushion with its strawberry emery and five pins.
function pinCushion() {
  let tomato = `<ellipse cx="50" cy="66" rx="42" ry="33" fill="#d93a26" stroke="${EDGE}" stroke-width=".8"/>`;
  for (let i = 0; i < 6; i++) {
    const x0 = 8 + i * 14, x1 = x0 + 14, lit = i < 2 ? "#f06a50" : i < 4 ? "#e0452c" : "#b52f1d";
    tomato += `<path d="M50 34C${x0} 40 ${x0} 92 50 99C${x1} 92 ${x1} 40 50 34Z" fill="${lit}" stroke="#8f2414" stroke-width=".8" stroke-opacity=".6"/>`;
  }
  tomato += `<ellipse cx="50" cy="66" rx="42" ry="33" fill="url(#pc-linen)" opacity=".45"/>`;
  const leaves = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + 0.3; return facet([[50, 36], [50 + Math.cos(a - 0.35) * 7, 36 + Math.sin(a - 0.35) * 4], [50 + Math.cos(a) * 15, 36 + Math.sin(a) * 8], [50 + Math.cos(a + 0.35) * 7, 36 + Math.sin(a + 0.35) * 4]], i % 2 ? "#3f9a4d" : "#5bb866"); }).join("") + `<rect x="47.5" y="22" width="5" height="14" rx="2" fill="#3f9a4d" stroke="${EDGE}" stroke-width=".6"/>`;
  const pin = ([x, y, ang, col]) => { const a = (ang * Math.PI) / 180, hx = x + Math.cos(a) * 26, hy = y + Math.sin(a) * 26; return `<line x1="${x}" y1="${y}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="#9aa0a6" stroke-width="1.3"/><circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="4.2" fill="${col}" stroke="${EDGE}" stroke-width=".6"/><circle cx="${(hx - 1.3).toFixed(1)}" cy="${(hy - 1.3).toFixed(1)}" r="1.3" fill="#fff" opacity=".75"/>`; };
  const pins = [[26, 52, -150, "#ffc928"], [38, 44, -115, "#14a098"], [62, 46, -60, "#2d5a9e"], [74, 56, -25, "#fbf5e6"], [30, 74, 175, "#f0a9c0"]].map(pin).join("");
  const berry = `<path d="M70 98Q74 112 80 122" fill="none" stroke="#5bb866" stroke-width="1.2"/><path d="M73 122Q80 118 87 122Q88 134 80 142Q72 134 73 122Z" fill="#e5533a" stroke="${EDGE}" stroke-width=".7"/><path d="M80 122V142" stroke="#b23a24" stroke-width=".8" opacity=".6"/>`
    + [[77, 127], [83, 127], [79, 133], [84, 132], [80, 138]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx=".8" ry="1.2" fill="#ffe08a"/>`).join("") + facet([[73, 122], [80, 117], [87, 122], [80, 124]], "#5bb866", 0.6);
  return `<svg class="tool t-cushion" viewBox="0 0 104 146" style="left:-4px;top:640px;width:104px;height:146px;rotate:-6deg" aria-hidden="true">${pins}${tomato}${leaves}${berry}</svg>`;
}

// A wooden spool of thread, its loose end running to a needle stuck in the cork.
function spool() {
  const flange = (y) => `<ellipse cx="40" cy="${y + 3}" rx="30" ry="8" fill="#b9874d" stroke="${EDGE}" stroke-width=".8"/><ellipse cx="40" cy="${y}" rx="30" ry="8" fill="#e2b77b" stroke="${EDGE}" stroke-width=".8"/>`;
  const wound = `<path d="M14 30V96A26 7 0 0 0 66 96V30Z" fill="#14a098" stroke="${EDGE}" stroke-width=".8"/><path d="M14 30V96A26 7 0 0 0 30 102.6V36.6A26 7 0 0 1 14 30Z" fill="#4fc3b9"/><path d="M52 36.4V102.4A26 7 0 0 0 66 96V30A26 7 0 0 1 52 36.4Z" fill="#0c6f69"/>`
    + Array.from({ length: 16 }, (_, i) => `<path d="M14 ${34 + i * 4}Q40 ${41 + i * 4} 66 ${32 + i * 4}" fill="none" stroke="#0a5a55" stroke-width=".6" opacity=".45"/>`).join("");
  const top = flange(28) + `<ellipse cx="40" cy="28" rx="6" ry="2" fill="#7d5a2e"/>`;
  const thread = `<path d="M64 60C88 70 86 110 62 126S40 170 70 186" fill="none" stroke="#14a098" stroke-width="1.6" stroke-linecap="round"/>`;
  const needle = `<g transform="translate(70 186) rotate(-62)"><path d="M0-1.8 74-.4 78 0 74 .4 0 1.8Z" fill="${STEEL.lit}" stroke="${STEEL.dark}" stroke-width=".6"/><ellipse cx="6" cy="0" rx="3.6" ry=".9" fill="none" stroke="${STEEL.dark}" stroke-width=".8"/></g>`;
  return `<svg class="tool t-spool" viewBox="0 0 104 196" style="left:0;top:812px;width:104px;height:196px" aria-hidden="true">${flange(98)}${wound}${top}${thread}${needle}</svg>`;
}

// A glue stick: cap, printed label sleeve, twist base.
function glueStick() {
  const band = (x0, x1, y0, y1, [l, m, d]) => { const a = x0 + (x1 - x0) * 0.32, b = x0 + (x1 - x0) * 0.72; return facet([[x0, y0], [a, y0], [a, y1], [x0, y1]], l) + facet([[a, y0], [b, y0], [b, y1], [a, y1]], m) + facet([[b, y0], [x1, y0], [x1, y1], [b, y1]], d); };
  return `<svg class="tool t-glue" viewBox="0 0 44 132" style="right:30px;top:690px;width:44px;height:132px;rotate:14deg" aria-hidden="true">`
    + band(6, 38, 6, 42, ["#a78be0", "#7a5cc4", "#55409a"]) + `<ellipse cx="22" cy="6" rx="16" ry="4" fill="#b9a2ea" stroke="${EDGE}" stroke-width=".7"/>`
    + band(7, 37, 42, 108, ["#ffffff", "#eef0f2", "#c9cfd6"]) + band(7, 37, 58, 92, ["#ffe08a", "#ffc928", "#c99512"])
    + `<text x="22" y="78" font-family="Caveat,cursive" font-weight="700" font-size="15" fill="${INK}" text-anchor="middle">glue</text>`
    + band(8, 36, 108, 126, ["#a78be0", "#7a5cc4", "#55409a"]) + Array.from({ length: 5 }, (_, i) => `<line x1="${12 + i * 5}" y1="110" x2="${12 + i * 5}" y2="124" stroke="#3b2c6e" stroke-width=".8" opacity=".5"/>`).join("")
    + `</svg>`;
}

// A yellow hexagonal pencil, sharpened.
function pencil() {
  return `<svg class="tool t-pencil" viewBox="0 0 24 214" style="left:38px;top:404px;width:24px;height:214px;rotate:16deg" aria-hidden="true">`
    + facet([[4, 8], [8, 6], [8, 22], [4, 22]], "#f7a1b5") + facet([[8, 6], [16, 6], [16, 22], [8, 22]], "#f07f9a") + facet([[16, 6], [20, 8], [20, 22], [16, 22]], "#c95b76")
    + facet([[4, 22], [20, 22], [20, 38], [4, 38]], STEEL.lit) + `<path d="M4 26H20M4 30H20M4 34H20" stroke="${STEEL.dark}" stroke-width=".8"/><rect x="4" y="22" width="6" height="16" fill="#fff" opacity=".4"/>`
    + facet([[4, 38], [9, 38], [9, 176], [4, 176]], "#ffe08a") + facet([[9, 38], [15, 38], [15, 176], [9, 176]], "#ffc928") + facet([[15, 38], [20, 38], [20, 176], [15, 176]], "#d9a012")
    + `<path d="M4 176L7 181L10 177L14 182L17 177L20 176L12 206Z" fill="#ecc994" stroke="${EDGE}" stroke-width=".7"/><path d="M12 176L17 177L12 206Z" fill="#c9a06a"/>`
    + facet([[9.4, 196], [14.6, 196], [12, 208]], "#3a3f4b", 0.5) + `</svg>`;
}

// A bone folder: a flat creasing tool, rounded at one end and pointed at the other.
function boneFolder() {
  return `<svg class="tool t-folder" viewBox="0 0 40 196" style="right:24px;top:846px;width:40px;height:196px;rotate:-20deg" aria-hidden="true">`
    + `<path d="M8 22Q8 6 20 6Q32 6 32 22V150Q32 176 20 190Q8 176 8 150Z" fill="#efe3c8" stroke="${EDGE}" stroke-width=".8"/>`
    + `<path d="M8 22Q8 6 20 6Q14 10 13 22V150Q13 174 20 190Q8 176 8 150Z" fill="#fbf5e6"/>`
    + `<path d="M27 22V150Q27 172 20 190Q32 176 32 150V22Q32 8 22 6Q27 10 27 22Z" fill="#d9c9a3"/>`
    + `<path d="M20 30V140" stroke="#b9a57a" stroke-width=".9" stroke-dasharray="3 2.2"/><circle cx="20" cy="18" r="2.4" fill="#c9b88f"/></svg>`;
}

// An origami paper pad: a fanned stack of coloured sheets, the top one printed with a wave pattern
// and its corner folded back.
function paperPad() {
  const sheets = [["#2d5a9e", 8, 9], ["#ffc928", 5, 6], ["#f0a9c0", 2.5, 3], ["#14a098", 0, 0]];
  const wave = Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (_, c) => `<path d="M${6 + c * 13 + (r % 2) * 6.5} ${14 + r * 12}a6 6 0 0 1 12 0" fill="none" stroke="#bdeee9" stroke-width="1.1"/>`).join("")).join("");
  return `<svg class="tool t-pad" viewBox="0 0 96 96" style="left:6px;top:296px;width:96px;height:96px;rotate:-9deg" aria-hidden="true">`
    + sheets.map(([c, dx, dy]) => `<rect x="${4 + dx}" y="${4 + dy}" width="80" height="80" fill="${c}" stroke="${EDGE}" stroke-width=".8"/>`).join("")
    + `<rect x="4" y="4" width="80" height="80" fill="url(#pc-linen)" opacity=".35"/>${wave}`
    + `<path d="M58 84H84V58Z" fill="#f0a9c0"/>` + facet([[58, 84], [84, 58], [62, 62]], "#e9f7f5") + `<path d="M58 84L84 58" stroke="#0c6f69" stroke-width=".7" stroke-dasharray="2 1.6"/>`
    + `</svg>`;
}

const washi = (cls, style) => `<i class="washi ${cls}" style="${style}"></i>`;
function deco() {
  return [shears(), paperPad(), pencil(), pinCushion(), spool(), knife(), tapeMeasure(), glueStick(), boneFolder()].join("")
    + washi("wa1", "left:56px;top:290px;rotate:32deg;width:62px;height:20px") + washi("wa2", "right:10px;top:850px;rotate:-24deg;width:70px;height:20px") + washi("wa3", "right:40px;top:1060px;rotate:-8deg;width:84px");
}

// Moves a tool to another spot on the cork: its own left/right/top are replaced, size and tilt kept.
const at = (svg, pos) => svg.replace(/style="((?:(?:left|right|top):[^;]*;)*)/, `style="${pos};`);
// A card pinned to the cork with a tack through its top edge.
const PC = () => window.PaperCloth;
const pinned = (t, c, pos, tk = TACK.red) => `<span class="pc-pin" style="${pos}"><span class="pc-pincard">${PC().svgTag(t, c, "pcart")}</span>`
  + `<svg class="pc-pintack" viewBox="-14 -16 30 26" aria-hidden="true">${tack(0, 0, tk)}</svg></span>`;
// The home and lobby screens: craft tools and pinned cards in the margins around the notes.
function scene(kind) {
  const tools = [at(shears(), "left:2%;top:40px"), at(paperPad(), "left:8%;top:330px"), at(pencil(), "left:3%;top:470px"), at(spool(), "left:10%;top:auto;bottom:30px"),
    at(knife(), "right:5%;top:30px"), at(glueStick(), "right:11%;top:320px"), at(pinCushion(), "right:3%;top:470px"), at(boneFolder(), "right:14%;top:auto;bottom:40px")].join("");
  const cards = kind === "home"
    ? pinned("boat", "navy", "left:calc(50% - 440px);top:110px;rotate:-8deg") + pinned("octopus", "sky", "left:calc(50% - 400px);top:380px;rotate:6deg", TACK.teal)
      + pinned("mermaid", "white", "right:calc(50% - 440px);top:100px;rotate:7deg", TACK.yellow) + pinned("shell", "yellow", "right:calc(50% - 410px);top:370px;rotate:-5deg", TACK.navy)
    : ""; // the lobby note is wide enough to cover the margins; its tags carry the expansion cards
  return tools + cards + washi("wa1", "left:calc(50% - 300px);top:22px;rotate:-6deg;width:90px") + washi("wa2", "right:calc(50% - 320px);top:auto;bottom:60px;rotate:12deg;width:90px");
}
// A small fan of cards for the top of a note or an expansion tag.
const fanOf = (list) => list.map(([t, c], i) => `<span class="pc-fancard" style="--i:${i - (list.length - 1) / 2}">${PC().svgTag(t, c, "pcart")}</span>`).join("");
const HERO = { home: [["fish", "sky"], ["boat", "navy"], ["crab", "yellow"]], lobby: [["shell", "green"], ["penguin", "pink"], ["octopus", "purple"]] };
function mount() {
  const root = document.documentElement.style;
  const cork = (() => { const cv = document.createElement("canvas"), n = 160; cv.width = cv.height = n; const g = cv.getContext("2d"); let a = 7; const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1400; i++) { const x = r() * n, y = r() * n, s = 0.6 + r() * 2.4, d = r(); g.fillStyle = d < 0.55 ? `rgba(110,70,30,${0.12 + r() * 0.3})` : d < 0.85 ? `rgba(235,200,150,${0.12 + r() * 0.25})` : `rgba(70,40,15,${0.25 + r() * 0.3})`; g.beginPath(); g.ellipse(x, y, s, s * (0.5 + r() * 0.6), r() * Math.PI, 0, Math.PI * 2); g.fill(); }
    return cv.toDataURL(); })();
  root.setProperty("--cork", `url(${cork})`);
  root.setProperty("--log-tack", `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -16 30 26">${tack(0, 0, TACK.red)}</svg>`)}")`);
  if (!document.querySelector("body > .pc-deco")) document.body.insertAdjacentHTML("beforeend", `<div class="pc-deco" aria-hidden="true">${deco()}</div>`);
  for (const id of ["home", "lobby"]) {
    const screen = document.getElementById(id);
    if (screen && !screen.querySelector(".pc-scene")) screen.insertAdjacentHTML("afterbegin", `<div class="pc-scene" aria-hidden="true">${scene(id)}</div>`);
  }
  for (const el of document.querySelectorAll(".pc-hero")) if (!el.childElementCount) el.innerHTML = fanOf(HERO[el.dataset.hero] ?? HERO.home);
  for (const el of document.querySelectorAll(".pc-tagart")) if (!el.childElementCount) el.innerHTML = el.dataset.exp === "salt" ? fanOf([["jellyfish", "purple"], ["lobster", "black"], ["starfish", "green"]]) : PC().emblemSVG("chest", "rule");
}
if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount); else mount();

window.PaperClothTools = { deco, scene, shears, knife, tapeMeasure, pinCushion, spool, glueStick, pencil, boneFolder, paperPad, tack, TACK };
})();
