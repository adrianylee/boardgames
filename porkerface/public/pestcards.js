// Plain Pest Poker cards: one solid colour per pest and a simple cream picture of the same 3D pest, so every card is
// easy to tell apart at a glance. Royal cards get a gold frame and keep their gold crown.
import * as THREE from "three";
import { makePest, PESTS } from "./pests.js";

const W = 256, H = 360;
let shot = null;
function snapshot(info) {
  if (!shot) {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(220, 220);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 2.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(2, 3, 2);
    scene.add(sun);
    cam.position.set(1.4, 1.5, 2.2);
    cam.lookAt(0, 0.28, 0);
    shot = { renderer, scene, cam, cream: new THREE.MeshStandardMaterial({ color: 0xfff4dc, roughness: 0.7, flatShading: true }) };
  }
  const pest = makePest(info.k, info.royal);
  pest.root.traverse((o) => {
    if (!o.isMesh || o.material.isMeshBasicMaterial || o.material.metalness >= 0.5) return;
    o.material = o.material.transparent ? new THREE.MeshStandardMaterial({ color: 0xfff4dc, transparent: true, opacity: 0.6, side: THREE.DoubleSide }) : shot.cream;
  });
  if (info.k === "rat" || info.k === "scorpion") pest.root.scale.setScalar(0.82);
  pest.root.rotation.y = -0.55;
  pest.update(0.3);
  shot.scene.add(pest.root);
  shot.renderer.render(shot.scene, shot.cam);
  shot.scene.remove(pest.root);
  return shot.renderer.domElement;
}

const rounded = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
function label(g, text, y, size) {
  g.font = `900 ${size}px Nunito, "Arial Rounded MT Bold", sans-serif`;
  g.textAlign = "center";
  g.lineJoin = "round";
  g.lineWidth = 7;
  g.strokeStyle = "rgba(20,14,30,0.85)";
  g.strokeText(text, W / 2, y, W - 34);
  g.fillStyle = "#ffffff";
  g.fillText(text, W / 2, y, W - 34);
}

export function drawSimplePestCard(g, info) {
  const p = PESTS[info.k] ?? PESTS.blank, gold = "#f4c430";
  g.clearRect(0, 0, W, H);
  rounded(g, 0, 0, W, H, 22);
  g.fillStyle = info.royal ? gold : "#fffaf0";
  g.fill();
  rounded(g, 10, 10, W - 20, H - 20, 16);
  g.fillStyle = info.k === "blank" ? "#9a9aa2" : p.color;
  g.fill();
  if (info.k !== "blank") g.drawImage(snapshot(info), 18, 34, 220, 220);
  else { g.strokeStyle = "rgba(255,255,255,0.6)"; g.setLineDash([10, 10]); g.lineWidth = 5; g.strokeRect(58, 70, 140, 170); g.setLineDash([]); }
  label(g, (info.royal ? "Royal " : "") + p.name, 300, info.royal ? 30 : 36);
  // A corner index, like a playing card, so the pest still reads when the card is mostly covered in your hand.
  const code = { cockroach: "ROACH", mosquito: "MOSQ", stinkbug: "STINK", scorpion: "SCORP", joker: "JOKER", blank: "NONE" }[info.k] ?? p.name.toUpperCase();
  g.save();
  g.translate(34, 30);
  g.rotate(Math.PI / 2);
  g.font = "900 24px Nunito, sans-serif";
  g.textAlign = "left";
  g.lineWidth = 6;
  g.strokeStyle = "rgba(20,14,30,0.85)";
  g.strokeText((info.royal ? "♛ " : "") + code, 0, 0);
  g.fillStyle = "#ffffff";
  g.fillText((info.royal ? "♛ " : "") + code, 0, 0);
  g.restore();
  if (info.k === "joker") label(g, "any pest but Royal", 334, 18);
  if (info.k === "blank") label(g, "always wrong", 334, 18);
}

export function drawSimplePestBack(g) {
  g.clearRect(0, 0, W, H);
  rounded(g, 0, 0, W, H, 22);
  g.fillStyle = "#1c1430";
  g.fill();
  g.strokeStyle = "#e0b54a";
  g.lineWidth = 8;
  rounded(g, 16, 16, W - 32, H - 32, 14);
  g.stroke();
  g.fillStyle = "#e0b54a";
  g.font = "bold 120px Georgia, serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("?", W / 2, H / 2 - 8);
  g.font = "900 22px Nunito, sans-serif";
  g.fillText("PEST POKER", W / 2, H - 52);
  g.textBaseline = "alphabetic";
}
