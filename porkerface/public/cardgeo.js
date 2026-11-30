// One rounded-corner card shape for every card in the game: group 0 is the face, group 1 the back. `facing` "y" lies
// flat on the table with the face up; "z" stands up facing +z (cards held in hooves).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function roundedCard(w, h, r, facing = "y") {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const side = (flip) => {
    const g = new THREE.ShapeGeometry(s, 6), pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = (pos.getX(i) - x) / w;
      uv.setXY(i, flip ? 1 - u : u, (pos.getY(i) - y) / h);
    }
    if (flip) g.rotateY(Math.PI);
    g.translate(0, 0, flip ? -0.001 : 0.001);
    return g;
  };
  const card = mergeGeometries([side(false), side(true)], true);
  if (facing === "y") card.rotateX(-Math.PI / 2);
  return card;
}
