// Helpers shared by the two 3D prototypes (B and C): SVG to texture, card faces,
// a light orbit camera, raycast picking and the HTML overlay (hand, food, log).
import { CARDS, FOODS, FOOD_SVG, NEST_SVG, HABITATS, POWER_COLORS, creatureSVG } from "./mock.js";
import { cardHTML } from "./table2d.js";

const T = window.THREE;
export const imgCache = new Map();
export function svgImage(svg) {
  if (imgCache.has(svg)) return imgCache.get(svg);
  const p = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.includes("xmlns") ? svg : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"')); });
  imgCache.set(svg, p); return p;
}
export function tex(canvas) { const t = new T.CanvasTexture(canvas); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; }

function wrap(ctx, text, x, y, w, lh) {
  const words = text.split(" "); let line = "";
  for (const wd of words) { const t = line ? line + " " + wd : wd; if (ctx.measureText(t).width > w && line) { ctx.fillText(line, x, y); y += lh; line = wd; } else line = t; }
  ctx.fillText(line, x, y); return y;
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

// Portrait card face, 300×420.
const faceCache = new Map();
export async function cardTexture(id, style = "flat", theme = {}) {
  const key = id + style; if (faceCache.has(key)) return faceCache.get(key);
  const c = CARDS[id]; const W = 300, H = 420;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d");
  const paper = theme.paper ?? "#fbf8ef", ink = theme.ink ?? "#1f2a30", serif = theme.font ?? "Georgia, serif";
  g.fillStyle = paper; rr(g, 0, 0, W, H, 18); g.fill();
  g.lineWidth = 4; g.strokeStyle = theme.edge ?? "#c9bfa6"; rr(g, 6, 6, W - 12, H - 12, 14); g.stroke();
  // habitat dots
  c.hab.forEach((h, i) => { g.fillStyle = HABITATS[h].color; g.beginPath(); g.arc(28 + i * 22, 32, 8, 0, 7); g.fill(); });
  // cost
  for (let i = 0; i < c.cost.length; i++) { const im = await svgImage(FOOD_SVG[c.cost[c.cost.length - 1 - i]]); if (im) g.drawImage(im, W - 50 - i * 32, 14, 34, 34); }
  g.fillStyle = ink; g.font = `600 26px ${serif}`; g.textBaseline = "top"; const ny = wrap(g, c.name, 18, 54, W - 36, 28);
  g.font = `italic 15px ${serif}`; g.globalAlpha = .7; g.fillText(c.latin, 18, ny + 30); g.globalAlpha = 1;
  // art panel
  const grad = g.createRadialGradient(W / 2, 190, 10, W / 2, 190, 150); grad.addColorStop(0, HABITATS[c.hab[0]].color + "55"); grad.addColorStop(1, paper);
  g.fillStyle = grad; g.fillRect(14, 120, W - 28, 150);
  const art = await svgImage(creatureSVG(id, style)); if (art) g.drawImage(art, 18, 122, W - 36, (W - 36) * 0.6);
  // stats
  g.font = `700 34px ${serif}`; g.fillText(String(c.pts), 20, 276);
  const nest = await svgImage(NEST_SVG[c.nest].replace('viewBox="0 0 24 24"', `viewBox="0 0 24 24" color="${ink}" style="color:${ink}"`).replaceAll("currentColor", ink)); if (nest) g.drawImage(nest, 54, 280, 28, 28);
  g.font = `16px ${serif}`; g.fillText(`egg limit ${c.eggs}  ·  ${c.len} cm${c.predator ? "  ·  predator" : ""}${c.school ? "  ·  schooling" : ""}`, 90, 287);
  // power band
  const pw = POWER_COLORS[c.power.c]; g.fillStyle = pw.bg; rr(g, 14, 318, W - 28, 88, 8); g.fill();
  g.fillStyle = pw.fg; g.font = `700 14px ${serif}`; g.fillText(pw.label.toUpperCase(), 24, 326); g.font = `15px ${serif}`; wrap(g, c.power.t, 24, 346, W - 48, 18);
  const t = tex(cv); faceCache.set(key, t); return t;
}
export async function foodTexture(food, bg = "#fbf8ef", size = 128) {
  const cv = document.createElement("canvas"); cv.width = cv.height = size; const g = cv.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, size, size);
  const parts = food.split("/");
  for (let i = 0; i < parts.length; i++) { const im = await svgImage(FOOD_SVG[parts[i]]); const s = parts.length > 1 ? size * 0.5 : size * 0.74; const x = parts.length > 1 ? (i ? size * 0.48 : size * 0.04) : (size - s) / 2; const y = parts.length > 1 ? (i ? size * 0.46 : size * 0.06) : (size - s) / 2; if (im) g.drawImage(im, x, y, s, s); }
  if (parts.length > 1) { g.strokeStyle = "#0004"; g.lineWidth = 3; g.beginPath(); g.moveTo(size * .8, size * .15); g.lineTo(size * .2, size * .85); g.stroke(); }
  return tex(cv);
}
export function linearize(root) { root.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) if (m.color && !m.map && !m.userData.lin && !m.isShaderMaterial) { m.color.convertSRGBToLinear(); m.userData.lin = 1; } }); }
export function eggGeometry() {
  const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; const a = t * Math.PI; pts.push(new T.Vector2(Math.sin(a) * (0.8 - 0.18 * Math.cos(a)) * 0.5, -Math.cos(a) * 0.62)); }
  return new T.LatheGeometry(pts, 20);
}

// Minimal orbit: drag to turn, wheel to zoom, limited so the table never flips.
export function orbit(camera, dom, target, { radius = 12, theta = 0, phi = 0.9, minPhi = 0.35, maxPhi = 1.25, minR = 7, maxR = 18, spin = 0 } = {}) {
  const st = { radius, theta, phi, drag: null, moved: 0 };
  const apply = () => { camera.position.set(target.x + st.radius * Math.sin(st.phi) * Math.sin(st.theta), target.y + st.radius * Math.cos(st.phi), target.z + st.radius * Math.sin(st.phi) * Math.cos(st.theta)); camera.lookAt(target); };
  dom.addEventListener("pointerdown", (e) => { st.drag = [e.clientX, e.clientY]; st.moved = 0; });
  addEventListener("pointerup", () => (st.drag = null));
  addEventListener("pointermove", (e) => { if (!st.drag) return; const dx = e.clientX - st.drag[0], dy = e.clientY - st.drag[1]; st.moved += Math.abs(dx) + Math.abs(dy); st.drag = [e.clientX, e.clientY]; st.theta -= dx * 0.005; st.theta = Math.max(-0.9, Math.min(0.9, st.theta)); st.phi = Math.max(minPhi, Math.min(maxPhi, st.phi - dy * 0.004)); apply(); });
  dom.addEventListener("wheel", (e) => { e.preventDefault(); st.radius = Math.max(minR, Math.min(maxR, st.radius + e.deltaY * 0.01)); apply(); }, { passive: false });
  apply(); return st;
}
export function picker(camera, dom, scene, onPick, orb) {
  const ray = new T.Raycaster(), v = new T.Vector2();
  let hover = null;
  const hit = (e) => { const r = dom.getBoundingClientRect(); v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(v, camera); const h = ray.intersectObjects(scene.children, true).find((x) => { let o = x.object; while (o && !o.userData.pick) o = o.parent; return o; }); if (!h) return null; let o = h.object; while (!o.userData.pick) o = o.parent; return o; };
  dom.addEventListener("click", (e) => { if (orb && orb.moved > 6) return; const o = hit(e); if (o) onPick(o.userData.pick, o); });
  dom.addEventListener("pointermove", (e) => { const o = hit(e); dom.style.cursor = o ? "pointer" : "grab"; if (hover !== o) { if (hover?.userData.hoverOff) hover.userData.hoverOff(); hover = o; if (o?.userData.hoverOn) o.userData.hoverOn(); } });
}

// HTML overlay shared by both 3D tables.
export function hud(root, T2, style, labels = {}) {
  const S = T2.state;
  root.querySelector("#h-round").innerHTML = `Round <b>${S.round}</b> of 4 · <b>${S.cubesLeft}</b> actions left · You <b>${T2.score()}</b> pts`;
  root.querySelector("#h-food").innerHTML = Object.entries(S.food).map(([k, n]) => `<span class="food ${n ? "" : "zero"}" title="${FOODS[k].name}">${FOOD_SVG[k]}<b>${n}</b></span>`).join("");
  root.querySelector("#h-hand").innerHTML = S.hand.map((id) => cardHTML(id, style, { cls: `inhand ${S.selected === id ? "sel" : ""} ${T2.canAfford(id) ? "" : "poor"}`, attrs: `data-hand="${id}"` })).join("");
  root.querySelector("#h-rivals").innerHTML = S.rivals.map((r) => `<div class="rv" style="--pc:${r.color}"><b>${r.name}</b> ${r.score} pts · ${r.eggs} eggs</div>`).join("");
  root.querySelector("#h-log").innerHTML = S.log.slice(0, 4).map(([w, c, t]) => `<li>${w ? `<b style="color:${c}">${w}</b> ` : ""}${t}</li>`).join("");
  root.querySelector("#h-goal").innerHTML = `<b>Round goal</b> ${S.goals[S.round - 1].text} <em>${S.goals[S.round - 1].scores.join(" · ")}</em>`;
  const tt = root.querySelector("#h-toast"); tt.textContent = S.toast || (S.pending ? "" : "Pick an action row, or a card in your hand to play it."); tt.hidden = !tt.textContent;
}
export const HUD_HTML = `
<div class="hud">
  <header class="h-bar"><h1>Finspan</h1><p id="h-round"></p><div id="h-rivals"></div></header>
  <div class="h-left"><div class="h-panel"><h4>Your food</h4><div id="h-food" class="foods"></div></div><div class="h-panel" id="h-goal"></div><ol id="h-log" class="h-panel"></ol></div>
  <p id="h-toast" role="status"></p>
  <div id="h-hand" class="hand"></div>
  <p class="h-tip">Drag to turn the table · scroll to zoom</p>
</div>`;
