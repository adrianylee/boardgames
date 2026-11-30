// Pest Poker card faces in the style of the original deck: a near-black card with rounded corners, a torn-edged
// picture panel washed in each pest's colours, the pest itself in the middle, and a small silhouette of the pest in
// every corner. No text, so the colours and silhouettes do the identifying.
import * as THREE from "three";
import { makePest } from "./pests.js";
import { drawPestIcon } from "./pesticons.js";

export const CARD_RADIUS = 22;
const W = 256, H = 360, INK = "#15141c";
// Panel gradient (top light, bottom dark), an extra glow colour for variation, and the corner silhouette colour.
export const LOOK = {
  cockroach: { top: "#ffb347", bottom: "#c2361b", glow: "#ffd37a", icon: "#ff5a36" },
  mosquito: { top: "#b8c4f2", bottom: "#2e3f94", glow: "#e2dcff", icon: "#b49cf2" },
  fly: { top: "#9df0ee", bottom: "#127c94", glow: "#e6fffd", icon: "#3fd4e4" },
  lice: { top: "#fbf38a", bottom: "#b8a51e", glow: "#fffbd0", icon: "#c9d53a" },
  rat: { top: "#f6e4c4", bottom: "#a8805a", glow: "#fff4e0", icon: "#e8a88a" },
  scorpion: { top: "#fbf7e2", bottom: "#b9b48a", glow: "#ffffff", icon: "#a6e6c6" },
  spider: { top: "#eef3f8", bottom: "#6d7a8e", glow: "#ffffff", icon: "#f4f6fa" },
  stinkbug: { top: "#e6f57a", bottom: "#3f9a34", glow: "#f6ffc4", icon: "#f0e63a" },
  joker: { top: "#4a3d63", bottom: "#100c1a", glow: "#7a5fa6", icon: "#ffd84a" },
  blank: { top: "#cfd2d8", bottom: "#7d828c", glow: "#eef0f4", icon: "#c4c8d0" },
};

let rig = null;
function snapshot(info, view) {
  if (!rig) {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(220, 220);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x554455, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(2, 3, 2);
    scene.add(sun);
    rig = { renderer, scene, cam };
  }
  const { renderer, scene, cam } = rig, pest = makePest(info.k, info.royal);
  if (info.k === "rat" || info.k === "scorpion") pest.root.scale.setScalar(0.8);
  pest.root.rotation.y = -0.55;
  cam.position.set(0.95, 1.05, 1.5);
  cam.lookAt(0, 0.26, 0);
  cam.fov = 30;
  cam.updateProjectionMatrix();
  pest.update(0.3);
  scene.add(pest.root);
  renderer.render(scene, cam);
  scene.remove(pest.root);
  const c = document.createElement("canvas");
  c.width = c.height = 220;
  c.getContext("2d").drawImage(renderer.domElement, 0, 0);
  return c;
}
const arts = new Map();

// Crops the render to the pest itself and adds a dark ink outline, like the drawn originals.
function inked(src) {
  const d = src.getContext("2d").getImageData(0, 0, src.width, src.height).data;
  let x0 = src.width, y0 = src.height, x1 = 0, y1 = 0;
  for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) if (d[(y * src.width + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const w = Math.max(1, x1 - x0 + 1), h = Math.max(1, y1 - y0 + 1), pad = 6;
  const out = document.createElement("canvas");
  out.width = w + pad * 2; out.height = h + pad * 2;
  const g = out.getContext("2d"), ink = document.createElement("canvas");
  ink.width = out.width; ink.height = out.height;
  const ig = ink.getContext("2d");
  ig.drawImage(src, x0, y0, w, h, pad, pad, w, h);
  ig.globalCompositeOperation = "source-in";
  ig.fillStyle = "#15121c";
  ig.fillRect(0, 0, ink.width, ink.height);
  for (let a = 0; a < 8; a++) g.drawImage(ink, Math.cos(a * Math.PI / 4) * 3, Math.sin(a * Math.PI / 4) * 3);
  g.drawImage(src, x0, y0, w, h, pad, pad, w, h);
  return out;
}
const cached = (map, key, make) => map.get(key) ?? map.set(key, make()).get(key);

const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const seedOf = (info) => [...info.k].reduce((a, ch) => a + ch.charCodeAt(0) * 31, 7) + (info.royal ? 99 : 0);
// The torn picture panel: a ragged inset rectangle with notches cut at the corners for the silhouettes.
function panelPath(g, seed) {
  const rand = seeded(seed), x0 = 30, y0 = 44, x1 = W - 30, y1 = H - 44, notch = 34;
  const pts = [];
  const edge = (ax, ay, bx, by, n) => { for (let i = 0; i < n; i++) { const t = i / n; pts.push([ax + (bx - ax) * t + (rand() - 0.5) * 7, ay + (by - ay) * t + (rand() - 0.5) * 7]); } };
  edge(x0 + notch, y0, x1 - notch, y0, 14);
  pts.push([x1 - notch + 4, y0 + 6], [x1 - 6, y0 + notch - 4]);
  edge(x1, y0 + notch, x1, y1 - notch, 20);
  pts.push([x1 - 6, y1 - notch + 4], [x1 - notch + 4, y1 - 6]);
  edge(x1 - notch, y1, x0 + notch, y1, 14);
  pts.push([x0 + notch - 4, y1 - 6], [x0 + 6, y1 - notch + 4]);
  edge(x0, y1 - notch, x0, y0 + notch, 20);
  pts.push([x0 + 6, y0 + notch - 4], [x0 + notch - 4, y0 + 6]);
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

export function drawPestCardFace(g, info) {
  const k = LOOK[info.k] ? info.k : "blank", look = LOOK[k], seed = seedOf({ ...info, k });
  g.clearRect(0, 0, W, H);
  g.beginPath();
  g.roundRect(0, 0, W, H, CARD_RADIUS);
  g.fillStyle = info.royal ? "#2a2010" : INK;
  g.fill();
  if (info.royal) { g.lineWidth = 6; g.strokeStyle = "#f4c430"; g.beginPath(); g.roundRect(3, 3, W - 6, H - 6, CARD_RADIUS - 2); g.stroke(); }

  g.save();
  panelPath(g, seed);
  g.clip();
  const grad = g.createLinearGradient(0, 40, 0, H - 40);
  grad.addColorStop(0, look.top);
  grad.addColorStop(1, look.bottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // A soft glow behind the pest and a darker floor wash, for the painted depth of the originals.
  const glow = g.createRadialGradient(W * 0.45, H * 0.38, 10, W * 0.45, H * 0.38, 150);
  glow.addColorStop(0, look.glow + "cc");
  glow.addColorStop(1, look.glow + "00");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(0,0,0,0.18)";
  g.beginPath();
  g.ellipse(W / 2, H - 70, 120, 34, 0, 0, Math.PI * 2);
  g.fill();
  if (k === "blank") {
    g.fillStyle = "rgba(255,255,255,0.55)";
    g.font = "bold 120px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("?", W / 2, H / 2);
    g.textBaseline = "alphabetic";
  } else {
    // Scaled to sit wholly inside the torn panel, with a margin, whatever the pest's shape.
    const art = cached(arts, k + (info.royal ? "*" : ""), () => inked(snapshot({ ...info, k }, "art")));
    const boxW = 164, boxH = 200, scale = Math.min(boxW / art.width, boxH / art.height);
    const aw = art.width * scale, ah = art.height * scale;
    g.drawImage(art, (W - aw) / 2, 64 + (H - 128 - ah) / 2, aw, ah);
  }
  g.restore();
  g.lineWidth = 3;
  g.strokeStyle = "rgba(0,0,0,0.35)";
  panelPath(g, seed);
  g.stroke();

  if (k !== "blank") {
    const s = 40;
    for (const [x, y, r] of [[8, 8, 0], [W - 8 - s, 8, 0], [8, H - 8 - s, Math.PI], [W - 8 - s, H - 8 - s, Math.PI]]) drawPestIcon(g, k, x, y, s, look.icon, r);
  }
}

export function drawPestCardBack(g) {
  g.clearRect(0, 0, W, H);
  g.beginPath();
  g.roundRect(0, 0, W, H, CARD_RADIUS);
  g.fillStyle = "#5c5c66";
  g.fill();
  g.strokeStyle = "#17161d";
  g.lineCap = "round";
  for (const [x0, y0, x1, y1, w] of [[128, 40, 128, 320, 16], [60, 130, 196, 122, 14], [64, 236, 192, 244, 14]]) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
}
