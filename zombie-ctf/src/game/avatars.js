// Low-poly blocky hazmat figures for teammates standing in the 360° room.
// Each avatar's helmet turns to wherever that player is actually looking (sent over the socket).
import * as THREE from "three";

const SUIT = 0xc9a227;

function nameSprite(name, color) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d");
  g.font = "bold 54px 'Share Tech Mono', monospace";
  const w = Math.min(500, g.measureText(name).width + 50);
  g.fillStyle = "rgba(0,0,0,0.65)";
  g.beginPath();
  g.roundRect((512 - w) / 2, 20, w, 84, 18);
  g.fill();
  g.strokeStyle = color;
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(name, 256, 64, 470);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(0.9, 0.225, 1);
  s.renderOrder = 10;
  return s;
}

export function makeAvatar(name, accent = "#4fd1c5") {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const suit = new THREE.MeshLambertMaterial({ color: SUIT });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1c1f22 });
  const band = new THREE.MeshLambertMaterial({ color: new THREE.Color(accent), emissive: new THREE.Color(accent), emissiveIntensity: 0.35 });
  const visor = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).lerp(new THREE.Color(0xffffff), 0.3) });
  const box = (w, h, d, m, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    return mesh;
  };
  const legL = box(0.17, 0.78, 0.2, suit, -0.11, 0.39, 0);
  const legR = box(0.17, 0.78, 0.2, suit, 0.11, 0.39, 0);
  body.add(legL, legR, box(0.19, 0.08, 0.26, dark, -0.11, 0.04, -0.03), box(0.19, 0.08, 0.26, dark, 0.11, 0.04, -0.03));
  body.add(box(0.5, 0.62, 0.3, suit, 0, 1.1, 0));
  body.add(box(0.52, 0.08, 0.32, band, 0, 1.18, 0)); // team-colour chest band
  body.add(box(0.34, 0.4, 0.14, dark, 0, 1.12, 0.21)); // air tank
  const armL = box(0.14, 0.62, 0.16, suit, -0.33, 1.08, 0);
  const armR = box(0.14, 0.62, 0.16, suit, 0.33, 1.08, 0);
  body.add(armL, armR);
  const head = new THREE.Group();
  head.position.set(0, 1.55, 0);
  head.add(box(0.36, 0.36, 0.36, suit, 0, 0, 0));
  head.add(box(0.28, 0.14, 0.02, visor, 0, 0.02, -0.185)); // visor faces -Z (forward)
  body.add(head);
  const tag = nameSprite(name, accent);
  tag.position.set(0, 2.02, 0);
  root.add(tag);
  root.userData = { body, head, armL, armR, phase: Math.random() * 10, yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0 };
  return root;
}

export function disposeAvatar(a) {
  a.traverse((o) => {
    o.geometry?.dispose();
    if (o.material) {
      o.material.map?.dispose();
      o.material.dispose();
    }
  });
}

// per-frame idle animation + smooth head turning
export function animateAvatar(a, t) {
  const u = a.userData;
  const k = 0.12;
  let dy = u.targetYaw - u.yaw;
  while (dy > Math.PI) dy -= 2 * Math.PI;
  while (dy < -Math.PI) dy += 2 * Math.PI;
  u.yaw += dy * k;
  u.pitch += (u.targetPitch - u.pitch) * k;
  // the head turns up to ~70°; past that the whole body shuffles round to follow
  let rel = u.yaw - u.body.rotation.y;
  while (rel > Math.PI) rel -= 2 * Math.PI;
  while (rel < -Math.PI) rel += 2 * Math.PI;
  const LIM = 1.2;
  if (Math.abs(rel) > LIM) {
    const push = (Math.abs(rel) - LIM) * Math.sign(rel);
    u.body.rotation.y += push * 0.15;
    rel -= push * 0.15;
  }
  u.head.rotation.set(Math.max(-0.7, Math.min(0.7, u.pitch)), Math.max(-LIM, Math.min(LIM, rel)), 0, "YXZ");
  const b = Math.sin(t * 1.6 + u.phase);
  u.body.position.y = b * 0.012;
  u.armL.rotation.x = b * 0.06;
  u.armR.rotation.x = -b * 0.06;
}
