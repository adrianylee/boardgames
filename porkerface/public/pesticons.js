// One flat silhouette per pest, drawn on a 100x100 grid with the head at the top. Each shape is built around the
// feature that tells it apart: the mosquito's needle nose and stilt legs, the fly's goggle eyes and round wings, the
// scorpion's raised tail, the rat's side profile and tail, the spider's eight bent legs, the stink bug's shield.
const TAU = Math.PI * 2;

function legs(g, pairs, w = 3.2) {
  g.lineWidth = w;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const pts of pairs) for (const side of [1, -1]) {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(50 + (x - 50) * side, y) : g.moveTo(50 + (x - 50) * side, y)));
    g.stroke();
  }
}
const oval = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };

const SHAPES = {
  cockroach(g) {
    oval(g, 50, 60, 17, 29);
    oval(g, 50, 28, 9, 7);
    legs(g, [[[36, 48], [20, 40], [14, 30]], [[35, 62], [16, 64], [10, 70]], [[38, 76], [22, 88], [18, 97]]]);
    legs(g, [[[46, 22], [36, 10], [22, 2]]], 2.4);
  },
  mosquito(g) {
    oval(g, 50, 58, 5, 22);
    oval(g, 50, 32, 7, 6);
    g.globalAlpha *= 0.75;
    oval(g, 33, 44, 17, 6, -0.45);
    oval(g, 67, 44, 17, 6, 0.45);
    g.globalAlpha /= 0.75;
    legs(g, [[[50, 26], [50, 2]]], 2.6);
    legs(g, [[[46, 40], [24, 52], [8, 72]], [[47, 46], [30, 66], [18, 96]], [[48, 50], [40, 74], [34, 98]]], 2);
  },
  fly(g) {
    g.globalAlpha *= 0.75;
    oval(g, 30, 62, 19, 12, 0.7);
    oval(g, 70, 62, 19, 12, -0.7);
    g.globalAlpha /= 0.75;
    oval(g, 50, 62, 14, 20);
    oval(g, 50, 36, 12, 10);
    oval(g, 39, 31, 9, 9);
    oval(g, 61, 31, 9, 9);
    legs(g, [[[40, 52], [26, 48]], [[40, 68], [28, 78]]], 2.6);
  },
  lice(g) {
    g.beginPath();
    g.moveTo(50, 24);
    g.bezierCurveTo(76, 26, 80, 70, 64, 90);
    g.quadraticCurveTo(50, 98, 36, 90);
    g.bezierCurveTo(20, 70, 24, 26, 50, 24);
    g.fill();
    oval(g, 50, 18, 8, 7);
    legs(g, [[[30, 40], [16, 34], [14, 26]], [[28, 54], [12, 54], [8, 46]], [[30, 68], [14, 74], [12, 84]]], 3.4);
    // Segment gaps cut through the body.
    g.save();
    g.globalCompositeOperation = "destination-out";
    g.lineWidth = 3;
    for (const y of [48, 62, 76]) { g.beginPath(); g.moveTo(32, y); g.quadraticCurveTo(50, y + 5, 68, y); g.stroke(); }
    g.restore();
  },
  rat(g) {
    oval(g, 54, 60, 27, 17);
    g.beginPath();
    g.moveTo(36, 50);
    g.lineTo(8, 62);
    g.lineTo(36, 72);
    g.fill();
    oval(g, 32, 46, 8, 8);
    legs(g, [[[40, 74], [36, 86]], [[66, 74], [70, 86]]], 4);
    g.lineWidth = 3.5;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(80, 62);
    g.bezierCurveTo(98, 60, 96, 36, 84, 30);
    g.stroke();
  },
  scorpion(g) {
    oval(g, 50, 66, 14, 20);
    oval(g, 50, 42, 10, 8);
    for (const s of [1, -1]) {
      g.beginPath();
      g.ellipse(50 + s * 26, 22, 11, 8, s * 0.5, 0, TAU);
      g.fill();
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(50 + s * 8, 38);
      g.lineTo(50 + s * 22, 28);
      g.stroke();
      g.save();
      g.globalCompositeOperation = "destination-out";
      g.beginPath();
      g.moveTo(50 + s * 22, 22);
      g.lineTo(50 + s * 34, 10);
      g.lineTo(50 + s * 36, 22);
      g.fill();
      g.restore();
    }
    legs(g, [[[38, 58], [22, 52]], [[38, 70], [22, 74]], [[40, 80], [26, 90]]], 2.8);
    g.lineWidth = 7;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(50, 84);
    g.bezierCurveTo(50, 100, 80, 100, 82, 78);
    g.bezierCurveTo(84, 62, 74, 56, 70, 58);
    g.stroke();
    g.beginPath();
    g.moveTo(70, 52);
    g.lineTo(62, 62);
    g.lineTo(74, 62);
    g.fill();
  },
  spider(g) {
    oval(g, 50, 64, 17, 19);
    oval(g, 50, 38, 10, 9);
    legs(g, [[[42, 34], [24, 20], [14, 4]], [[41, 40], [18, 34], [4, 26]], [[41, 44], [18, 54], [4, 66]], [[43, 48], [26, 74], [18, 94]]], 3);
  },
  stinkbug(g) {
    g.beginPath();
    g.moveTo(50, 28);
    g.lineTo(80, 42);
    g.lineTo(74, 76);
    g.lineTo(50, 94);
    g.lineTo(26, 76);
    g.lineTo(20, 42);
    g.closePath();
    g.fill();
    oval(g, 50, 24, 8, 7);
    legs(g, [[[24, 52], [10, 50]], [[26, 66], [12, 72]], [[32, 80], [22, 92]]], 3.2);
    legs(g, [[[46, 18], [38, 8], [30, 6]]], 2.4);
    g.save();
    g.globalCompositeOperation = "destination-out";
    g.beginPath();
    g.moveTo(34, 46);
    g.lineTo(50, 60);
    g.lineTo(66, 46);
    g.lineWidth = 3;
    g.stroke();
    g.restore();
  },
  joker(g) {
    g.beginPath();
    g.moveTo(22, 92);
    g.lineTo(22, 52);
    g.bezierCurveTo(22, 20, 78, 20, 78, 52);
    g.lineTo(78, 92);
    for (let i = 0; i < 4; i++) g.quadraticCurveTo(78 - i * 14 - 7, 82, 78 - (i + 1) * 14, 92);
    g.fill();
    g.save();
    g.globalCompositeOperation = "destination-out";
    oval(g, 40, 52, 6, 8);
    oval(g, 60, 52, 6, 8);
    g.restore();
    g.beginPath();
    g.moveTo(34, 26);
    g.lineTo(38, 8);
    g.lineTo(46, 18);
    g.lineTo(50, 4);
    g.lineTo(54, 18);
    g.lineTo(62, 8);
    g.lineTo(66, 26);
    g.fill();
  },
  blank(g) {
    g.font = "bold 80px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("?", 50, 54);
  },
};

// Icons erase their own gaps (segments, seams, eyes), so they are always drawn on their own canvas and then stamped.
const canvases = new Map();
export function pestIconCanvas(kind, color, size = 96) {
  const key = kind + color + size;
  if (!canvases.has(key)) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    g.scale(size / 100, size / 100);
    g.fillStyle = g.strokeStyle = color;
    (SHAPES[kind] ?? SHAPES.blank)(g);
    canvases.set(key, c);
  }
  return canvases.get(key);
}

export function drawPestIcon(g, kind, x, y, size, color, rot = 0) {
  g.save();
  g.translate(x + size / 2, y + size / 2);
  g.rotate(rot);
  g.drawImage(pestIconCanvas(kind, color, Math.max(48, Math.round(size * 2))), -size / 2, -size / 2, size, size);
  g.restore();
}

const urls = new Map();
export const pestIconUrl = (kind, color, size = 96) => urls.get(kind + color + size) ?? urls.set(kind + color + size, pestIconCanvas(kind, color, size).toDataURL("image/png")).get(kind + color + size);
