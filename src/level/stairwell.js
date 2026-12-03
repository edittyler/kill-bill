import * as THREE from 'three';
import { makeBox } from './collision.js';

// The street-level stairwell: you come in the red-logo glass door at the
// bottom and climb to the office's entry door (the poster-hall EXIT door).
// Built in a local frame (x along the stairwell from the top end wall, z
// across it with the building wall at z≈0) and placed along the outside of
// the east wall per the framing plan: 6'2" wide, ~29 ft long, the office door
// on your left at the top, the street door at the south end.
const PLACE = { x: 68.3, z: 4.2, rot: -Math.PI / 2 };
const toWorld = (lx, lz) => [PLACE.x - lz, lx + PLACE.z];
const toLocal = (wx, wz) => [wz - PLACE.z, PLACE.x - wx];
export const STAIRS = {
  x0: 26.4, // west end wall (UFO mural)
  topEnd: 31.4, // top landing runs x0..topEnd at y 0
  bottomStart: 44.15, // stairs descend from topEnd to here
  x1: 55.3, // end wall with the street door
  zN: -5.9, // inner face of the stairwell's north wall
  zS: -0.3, // inner face of the building's north wall
  bottomY: -12,
  steps: 15,
};
const S = STAIRS;
const WALL = '#ece8e1';

export function groundAt(wx, wz) {
  const [x, z] = toLocal(wx, wz);
  if (z > 0 || z < S.zN - 0.3 || x < S.x0 || x > S.x1) return 0;
  if (x <= S.topEnd) return 0;
  if (x >= S.bottomStart) return S.bottomY;
  return (S.bottomY * (x - S.topEnd)) / (S.bottomStart - S.topEnd);
}

const mats = new Map();
const mat = (c, o = {}) => {
  const k = c + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o }));
  return mats.get(k);
};
function box(g, w, h, d, m, x, y, z) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof m === 'string' ? mat(m) : m);
  b.position.set(x, y, z);
  g.add(b);
  return b;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function decal(g, map, w, h, x, y, z, rotY) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.9, transparent: true }));
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  g.add(m);
  return m;
}

// "Far from ordinary films." mural (orange, with black scribbles).
function farFromOrdinary() {
  return canvasTex(1024, 640, (g, w, h) => {
    g.fillStyle = WALL;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ec4a24';
    g.font = '500 150px system-ui, "Helvetica Neue", sans-serif';
    g.textBaseline = 'alphabetic';
    g.fillText('Far from', 120, 170);
    g.fillText('ordinary', 120, 330);
    g.fillText('films.', 120, 490);
    g.strokeStyle = '#151515';
    g.lineWidth = 8;
    g.beginPath();
    g.ellipse(205, 120, 105, 80, -0.2, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(110, 70);
    g.bezierCurveTo(20, 40, 10, 150, 60, 230);
    g.stroke();
    g.beginPath();
    g.moveTo(40, 200);
    g.lineTo(60, 232);
    g.lineTo(92, 205);
    g.stroke();
    g.beginPath();
    for (let i = 0; i < 9; i++) g.lineTo(110 + i * 38, 570 + (i % 2 ? -22 : 22));
    g.stroke();
    g.fillStyle = '#151515';
    g.font = '600 40px system-ui, sans-serif';
    g.fillText('VAGRANTS', 620, 590);
  });
}

// Block-letter VAGRANTS sign with "← SECOND FLOOR" underneath.
function secondFloor(logo) {
  return canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = WALL;
    g.fillRect(0, 0, w, h);
    // The Vagrants logo, recoloured white (black shadow kept), as painted on the wall.
    if (logo) g.drawImage(logo, 40, 30, 933 * 0.98, 342 * 0.98);
    g.fillStyle = '#141414';
    g.font = '500 56px system-ui, sans-serif';
    g.textBaseline = 'alphabetic';
    g.fillText('SECOND FLOOR', 450, 450);
    g.strokeStyle = '#d6241c';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(430, 430);
    g.lineTo(330, 430);
    g.moveTo(360, 410);
    g.lineTo(330, 430);
    g.lineTo(360, 450);
    g.stroke();
  });
}

export function buildStairwell(scene, tex, colliders, signTexture) {
  const g = new THREE.Group();
  g.name = 'stairwell';
  const zMid = (S.zN + S.zS) / 2;
  const width = S.zS - S.zN;
  const run = S.bottomStart - S.topEnd;
  const rise = -S.bottomY;
  const slope = Math.atan2(rise, run);
  const len = Math.hypot(run, rise);
  const midX = (S.topEnd + S.bottomStart) / 2;
  const midY = S.bottomY / 2;

  // Top landing (solid block down to the bottom) and bottom landing floor.
  box(g, S.topEnd - S.x0, 12.5, width, '#55575c', (S.x0 + S.topEnd) / 2, -6.25, zMid);
  // Landing floor: polished concrete like the office, with a dark nosing strip
  // where the stairs drop away.
  box(g, S.topEnd - S.x0 - 0.02, 0.02, width - 0.02, '#a7a49e', (S.x0 + S.topEnd) / 2, 0, zMid, { roughness: 0.55 });
  box(g, 0.14, 0.03, width - 0.1, '#3a3b3f', S.topEnd - 0.07, 0, zMid);
  box(g, S.x1 - S.bottomStart, 0.5, width, '#55575c', (S.bottomStart + S.x1) / 2, S.bottomY - 0.25, zMid);
  box(g, S.x1 - S.bottomStart - 0.02, 0.02, width - 0.02, '#a7a49e', (S.bottomStart + S.x1) / 2, S.bottomY + 0.01, zMid, { roughness: 0.55 });

  // Steps: white treads with dark nosings, dark risers.
  const stepRun = run / S.steps;
  const stepRise = rise / S.steps;
  for (let i = 0; i < S.steps; i++) {
    const top = -(i + 1) * stepRise;
    const x = S.topEnd + stepRun * (i + 0.5);
    box(g, stepRun, top - S.bottomY + 0.5, width, '#4a4c51', x, (top + S.bottomY - 0.5) / 2, zMid);
    box(g, stepRun - 0.12, 0.04, width - 0.1, '#e6e6e2', x + 0.04, top + 0.02, zMid);
    box(g, 0.14, 0.06, width - 0.1, '#4a4c50', x - stepRun / 2 + 0.07, top + 0.03, zMid);
  }

  // Walls: stairwell north wall, both end walls, building wall below floor level.
  const H0 = S.bottomY - 0.5;
  const wallH = 15 - H0;
  box(g, S.x1 - S.x0 + 0.4, wallH, 0.4, WALL, (S.x0 + S.x1) / 2, H0 + wallH / 2, S.zN - 0.2);
  box(g, 0.4, wallH, width + 0.6, WALL, S.x0 - 0.2, H0 + wallH / 2, zMid);
  box(g, 0.4, wallH, width + 0.6, WALL, S.x1 + 0.2, H0 + wallH / 2, zMid);
  box(g, S.x1 - S.topEnd, -H0, 0.3, WALL, (S.x1 + S.topEnd) / 2, H0 / 2, -0.15);

  // Ceiling with white slats.
  box(g, S.x1 - S.x0 + 0.8, 0.2, width + 0.8, '#dcd8cf', (S.x0 + S.x1) / 2, 15.1, zMid);
  for (let x = S.x0 + 0.6; x < S.x1; x += 0.9) box(g, 0.35, 0.18, width, '#f2efe8', x, 14.9, zMid);

  // Black lower walls: a solid panel on each side whose top edge follows the
  // stairs (as in the photos), with a wooden handrail on brackets above it.
  const dado = 3.0;
  const railH = dado + 0.35;
  const shape = new THREE.Shape();
  shape.moveTo(S.x0, H0);
  shape.lineTo(S.x0, dado);
  shape.lineTo(S.topEnd, dado);
  shape.lineTo(S.bottomStart, S.bottomY + dado);
  shape.lineTo(S.x1, S.bottomY + dado);
  shape.lineTo(S.x1, H0);
  shape.lineTo(S.x0, H0);
  const dadoGeo = new THREE.ShapeGeometry(shape);
  // The wall with the entrance door: same panel but with the doorway cut out
  // (door spans world z 32.2-34.9, i.e. local x DOOR_A..DOOR_B).
  const DOOR_A = 32.2 - PLACE.z - 0.05;
  const DOOR_B = 34.9 - PLACE.z + 0.05;
  const doorSide = new THREE.Shape();
  doorSide.moveTo(S.x0, H0);
  doorSide.lineTo(S.x0, dado);
  doorSide.lineTo(DOOR_A, dado);
  doorSide.lineTo(DOOR_A, 0);
  doorSide.lineTo(DOOR_B, 0);
  doorSide.lineTo(DOOR_B, dado);
  doorSide.lineTo(S.topEnd, dado);
  doorSide.lineTo(S.bottomStart, S.bottomY + dado);
  doorSide.lineTo(S.x1, S.bottomY + dado);
  doorSide.lineTo(S.x1, H0);
  doorSide.lineTo(S.x0, H0);
  const doorSideGeo = new THREE.ShapeGeometry(doorSide);
  const dadoMat = mat('#6b6e73', { side: THREE.DoubleSide }); // charcoal, not black: reads as paint in Low quality too
  const wood = mat('#c98c4a', { roughness: 0.45 });
  const steel = mat('#9a9ea3', { metalness: 0.7, roughness: 0.35 });
  for (const [z, face] of [
    [S.zN + 0.02, 1],
    [S.zS - 0.02, -1],
  ]) {
    const panel = new THREE.Mesh(face < 0 ? doorSideGeo : dadoGeo, dadoMat);
    panel.position.z = z;
    g.add(panel);
    // handrail runs the length of the stairs, a little past each end
    const railZ = z + face * 0.32;
    const a = [S.topEnd - 0.6, railH];
    const b = [S.bottomStart + 0.6, S.bottomY + railH];
    const along = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, along, 12), wood);
    rail.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, railZ);
    rail.rotation.z = Math.PI / 2 - slope;
    g.add(rail);
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      const bx = a[0] + (b[0] - a[0]) * t;
      const by = a[1] + (b[1] - a[1]) * t - 0.12;
      const arm = box(g, 0.06, 0.06, 0.3, steel, bx, by, z + face * 0.16);
      arm.castShadow = false;
      box(g, 0.06, 0.22, 0.06, steel, bx, by - 0.08, railZ);
    }
  }

  // Murals.
  decal(g, tex.ufo, 4.2, 4.6, S.x0 + 0.03, 8.0, zMid, Math.PI / 2);
  box(g, 0.03, dado, width, '#6b6e73', S.x0 + 0.03, dado / 2, zMid);
  decal(g, farFromOrdinary(), 7.6, 4.75, 38.8, 1.6, S.zS - 0.05, Math.PI);
  decal(g, secondFloor(tex['vagrants-logo-white']?.image), 6.4, 3.2, 47.8, S.bottomY + 6.6, S.zN + 0.05, 0);

  // Street door: glass with the red VAGRANTS logo.
  const dz = zMid;
  box(g, 0.2, 7.6, 3.6, '#1a1a1a', S.x1 - 0.05, S.bottomY + 3.8, dz);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 6.9), mat('#dbe8f2', { emissive: '#c9dced', emissiveIntensity: 0.9, roughness: 0.05 }));
  glass.position.set(S.x1 - 0.17, S.bottomY + 3.75, dz);
  glass.rotation.y = -Math.PI / 2;
  g.add(glass);
  if (tex['vagrants-logo']) decal(g, tex['vagrants-logo'], 2.6, 0.95, S.x1 - 0.19, S.bottomY + 4.6, dz, -Math.PI / 2).material.alphaTest = 0.5;
  box(g, 0.3, 0.12, 0.12, mat('#c9c9c9', { metalness: 0.8, roughness: 0.3 }), S.x1 - 0.3, S.bottomY + 3.4, dz + 1.1);

  if (false && signTexture) {
    const sm = new THREE.MeshBasicMaterial({ map: signTexture('EXIT', '#b3261e') });
    for (const [z, r] of [
      [0.34, 0],
      [-0.34, Math.PI],
    ]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.52), sm);
      s.position.set(29.3, 7.8, z);
      s.rotation.y = r;
      g.add(s);
    }
  }

  // Pendant lights.
  for (const [x, y] of [
    [28.8, 12.6],
    [38.0, 9.5],
    [52.6, -3.4], // under the storage nook that roofs the bottom landing
  ]) {
    const shade = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#151515', { side: THREE.DoubleSide }));
    shade.position.set(x, y, zMid);
    g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), mat('#fff3d6', { emissive: '#ffe1a8', emissiveIntensity: 2 }));
    bulb.position.set(x, y - 0.1, zMid);
    g.add(bulb);
    const top = x > 49.5 ? -0.5 : 15;
    const cord = box(g, 0.03, top - y, 0.03, '#111', x, (top + y) / 2, zMid);
    cord.castShadow = false;
    const l = new THREE.PointLight('#ffd9a0', 22, 22, 1.4);
    l.position.set(x, y - 0.8, zMid);
    g.add(l);
  }

  g.position.set(PLACE.x, 0, PLACE.z);
  g.rotation.y = PLACE.rot;
  scene.add(g);

  // Collision (local boxes turned into world boxes: length runs along z).
  const wall = (lx, lz, w, d) => {
    const [x, z] = toWorld(lx, lz);
    const b = makeBox(x, z, d, w, 0, 'stairwell');
    b.wall = true;
    colliders.push(b);
  };
  wall((S.x0 + S.x1) / 2, S.zN - 0.2, S.x1 - S.x0 + 0.4, 0.4);
  wall(S.x0 - 0.2, zMid, 0.4, width + 0.6);
  wall(S.x1 + 0.2, zMid, 0.4, width + 0.6);
  return g;
}
