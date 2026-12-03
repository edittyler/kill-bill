import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Simple low-poly furniture built from primitives. Each builder returns a
// Group in local space: origin on the floor at the item's centre, width along
// local x, depth along local z, and the "front" (where you sit) facing +z.

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts }));
  }
  return matCache.get(key);
}

function box(g, w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? mat(color, opts) : color);
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}

function cyl(g, rTop, rBot, h, color, x = 0, y = 0, z = 0, seg = 16, opts) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), typeof color === 'string' ? mat(color, opts) : color);
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}

function sphere(g, r, color, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)), mat(color));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  g.add(m);
  return m;
}

// A round tube between two points (local space of g).
const _up = new THREE.Vector3(0, 1, 0);
function tubeTo(g, a, b, r, material, seg = 8) {
  const A = new THREE.Vector3(...a);
  const Bv = new THREE.Vector3(...b);
  const dir = Bv.clone().sub(A);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), seg), typeof material === 'string' ? mat(material) : material);
  m.position.copy(A).add(Bv).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(_up, dir.normalize());
  g.add(m);
  return m;
}

// Board finish: glued wood strips with grain for wood boards, otherwise the
// board colour with a thin wood stringer down the middle. Mapped in feet
// across the board (u) and along it (v).
const boardTextures = new Map();
function boardTexture(f) {
  const key = `${f.wood ? 'wood' : f.c || '#1b1b1d'}`;
  if (boardTextures.has(key)) return boardTextures.get(key).clone();
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 1024;
  const x = c.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (f.wood) {
    const woods = ['#b98a55', '#a87447', '#c49a64', '#9a6a3e', '#b07d4c', '#c8a06c', '#8f5f37'];
    const strips = 11;
    const sw = c.width / strips;
    for (let i = 0; i < strips; i++) {
      x.fillStyle = i === (strips - 1) / 2 ? '#6b4426' : woods[Math.floor(rnd() * woods.length)];
      x.fillRect(i * sw, 0, sw, c.height);
      // Grain: long, slightly wavy lines.
      for (let k = 0; k < 9; k++) {
        const gx = i * sw + rnd() * sw;
        x.strokeStyle = `rgba(60,35,15,${0.08 + rnd() * 0.14})`;
        x.lineWidth = 0.6 + rnd() * 1.2;
        x.beginPath();
        x.moveTo(gx, 0);
        for (let y = 0; y <= c.height; y += 64) x.lineTo(gx + Math.sin(y / 90 + k) * 1.6, y);
        x.stroke();
      }
      x.fillStyle = 'rgba(50,28,12,0.55)';
      x.fillRect(i * sw, 0, 1.2, c.height);
    }
  } else {
    x.fillStyle = f.c || '#1b1b1d';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#b48a5a';
    x.fillRect(c.width / 2 - 2, 0, 4, c.height);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  boardTextures.set(key, t);
  return t.clone();
}

// A box with a rectangular hole straight through it (for sink cut-outs).
// The hole is centred at (hx, hz) relative to the box centre.
function holedBox(g, w, h, d, color, x, y, z, hx, hz, hw, hd, opts) {
  const a0 = hx - hw / 2;
  const a1 = hx + hw / 2;
  const b0 = hz - hd / 2;
  const b1 = hz + hd / 2;
  const parts = [
    [-w / 2, a0, -d / 2, d / 2],
    [a1, w / 2, -d / 2, d / 2],
    [a0, a1, b1, d / 2],
    [a0, a1, -d / 2, b0],
  ];
  for (const [x0, x1, z0, z1] of parts) {
    if (x1 - x0 > 0.001 && z1 - z0 > 0.001) box(g, x1 - x0, h, z1 - z0, color, x + (x0 + x1) / 2, y, z + (z0 + z1) / 2, opts);
  }
}

// An open-topped basin hanging below y (inner size w x d, given depth).
function basin(g, x, y, z, w, d, depth, color, opts) {
  const t = 0.02;
  box(g, w + 2 * t, t, d + 2 * t, color, x, y - depth, z, opts);
  for (const s of [-1, 1]) {
    box(g, t, depth, d + 2 * t, color, x + s * (w / 2 + t / 2), y - depth, z, opts);
    box(g, w, depth, t, color, x, y - depth, z + s * (d / 2 + t / 2), opts);
  }
  const drain = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), mat('#2a2a2a', { metalness: 0.6, roughness: 0.4 }));
  drain.rotation.x = -Math.PI / 2;
  drain.position.set(x, y - depth + t + 0.01, z);
  g.add(drain);
}

let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 2, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,214,140,0.95)');
  gr.addColorStop(0.35, 'rgba(255,190,110,0.45)');
  gr.addColorStop(1, 'rgba(255,170,90,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

// Cognac leather sofa (Edit Suite photos): piped seat cushions with button
// tufting, two back cushions, a bolster on one arm, a yellow pillow and a grey
// throw over the other arm, on short dark legs. Front faces +z.
function leatherSofa(f) {
  const g = new THREE.Group();
  const W = f.w;
  const D = f.d;
  const leather = mat(f.c || '#b9783f', { roughness: 0.45 });
  const dark = mat(shadeHex(f.c || '#b9783f', 0.82), { roughness: 0.5 });
  const legs = mat('#2a2018', { roughness: 0.6 });
  const arm = 0.55;
  const r = (w, h, d, m, x, y, z, rad = 0.08) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, rad), m);
    mesh.position.set(x, y + h / 2, z);
    g.add(mesh);
    return mesh;
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.14, 0.45, 0.14, '#2a2018', sx * (W / 2 - 0.3), 0, sz * (D / 2 - 0.3));
  r(W - 0.06, 0.55, D - 0.04, dark, 0, 0.42, 0, 0.06);
  const seatW = (W - 2 * arm) / 2;
  for (const sx of [-1, 1]) {
    r(seatW - 0.04, 0.42, D - 0.85, leather, sx * seatW / 2, 0.95, 0.3, 0.12);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), dark);
      b.position.set(sx * seatW / 2 + (i - 1) * seatW * 0.28, 1.38, 0.05 + j * 0.6);
      g.add(b);
    }
    const back = r(seatW - 0.06, 1.25, 0.6, leather, sx * seatW / 2, 1.15, -D / 2 + 0.55, 0.16);
    back.rotation.x = -0.12;
  }
  r(W - 0.05, 1.45, 0.42, dark, 0, 0.42, -D / 2 + 0.215, 0.08);
  for (const sx of [-1, 1]) r(arm, 0.95, D, leather, sx * (W / 2 - arm / 2), 0.42, 0, 0.12);
  // Bolster on the left arm.
  const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, D - 1.1, 16), leather);
  bol.rotation.x = Math.PI / 2;
  bol.position.set(-W / 2 + arm + 0.28, 1.62, 0.05);
  g.add(bol);
  // Yellow pillow and grey throw on the right.
  const pillow = r(0.95, 0.85, 0.25, mat('#e9cf2e', { roughness: 0.9 }), W / 2 - arm - 0.6, 1.3, -D / 2 + 0.95, 0.12);
  pillow.rotation.set(-0.35, -0.25, 0.1);
  const throwM = mat('#8f9296', { roughness: 0.95 });
  box(g, arm + 0.1, 0.05, D * 0.8, throwM, W / 2 - arm / 2, 1.38, 0.1);
  box(g, 0.05, 1.0, D * 0.8, throwM, W / 2 + 0.03, 0.45, 0.1);
  return g;
}

// Big live-edge walnut dining slab (big-table photo): an irregular dark slab
// with bark voids along the edges and a long crack, on two splayed black
// steel legs, with the props that live on it (paper towels, red tray of
// markers, remotes). Long axis along local x.
function slabTable(f) {
  const g = new THREE.Group();
  const L = f.w;
  const D = f.d;
  const h = f.h || 2.5;
  const T = 0.18;
  const shape = new THREE.Shape();
  const N = 40;
  const e = (t, s) => (D / 2) * (0.9 + 0.07 * Math.sin(t * 13 + s * 1.7) + 0.05 * Math.sin(t * 31 + s) - (s > 0 && t > 0.82 ? 0.25 * Math.sin((t - 0.82) * 17) ** 2 : 0) - (s < 0 && t > 0.05 && t < 0.16 ? 0.12 : 0));
  shape.moveTo(-L / 2, -e(0, -1));
  for (let i = 0; i <= N; i++) shape.lineTo(-L / 2 + (L * i) / N, -e(i / N, -1));
  for (let i = N; i >= 0; i--) shape.lineTo(-L / 2 + (L * i) / N, e(i / N, 1));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  geo.rotateX(Math.PI / 2);
  const walnut = new THREE.MeshStandardMaterial({ map: slabGrain(), roughness: 0.4 });
  walnut.map.repeat.set(1 / L, 1 / D);
  walnut.map.offset.set(0.5, 0.5);
  const slab = new THREE.Mesh(geo, walnut);
  slab.position.y = h;
  g.add(slab);
  const steel = mat('#151515', { roughness: 0.5, metalness: 0.4 });
  for (const sx of [-1, 1]) {
    const x = sx * (L / 2 - 1.3);
    for (const sz of [-1, 1]) tubeTo(g, [x + sx * 0.5, 0, sz * (D / 2 - 0.35)], [x - sx * 0.05, h - T, sz * 0.25], 0.08, steel, 6);
    box(g, 0.14, 0.1, D * 0.55, steel, x, h - T - 0.1, 0);
  }
  // Props.
  const top = h + 0.01;
  cyl(g, 0.16, 0.16, 0.03, '#151515', -0.6, top, -0.1, 16);
  cyl(g, 0.012, 0.012, 1.0, '#151515', -0.6, top, -0.1, 6);
  cyl(g, 0.21, 0.21, 0.8, '#f6f5f0', -0.6, top + 0.05, -0.1, 18, { roughness: 0.9 });
  cyl(g, 0.45, 0.42, 0.08, '#c8202a', 0.75, top, -0.2, 28, { roughness: 0.4 });
  for (let i = 0; i < 6; i++) {
    const mk = box(g, 0.05, 0.05, 0.5, ['#2a7a3a', '#111', '#c8202a', '#2a4f9a', '#e0a020', '#8a2f9a'][i], 0.6 + i * 0.06, top + 0.08, -0.2);
    mk.rotation.y = 0.4 + i * 0.15;
  }
  box(g, 0.3, 0.22, 0.24, '#5a3a24', 0.95, top + 0.08, -0.35);
  box(g, 0.12, 0.03, 0.55, '#f2f2f2', -0.05, top, 0.15).rotation.y = 0.5;
  box(g, 0.14, 0.03, 0.4, '#151515', 0.2, top, 0.25).rotation.y = -0.2;
  return g;
}

let grainTex = null;
function slabGrain() {
  if (grainTex) return grainTex.clone();
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#3a2416');
  gr.addColorStop(0.5, '#5a3a24');
  gr.addColorStop(1, '#3f2818');
  x.fillStyle = gr;
  x.fillRect(0, 0, 1024, 256);
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 70; k++) {
    const y0 = rnd() * 256;
    x.strokeStyle = `rgba(${20 + rnd() * 40},${10 + rnd() * 20},5,${0.15 + rnd() * 0.25})`;
    x.lineWidth = 0.8 + rnd() * 2.5;
    x.beginPath();
    for (let px = 0; px <= 1024; px += 32) x.lineTo(px, y0 + Math.sin(px / 140 + k) * 8 + Math.sin(px / 37 + k * 2) * 2);
    x.stroke();
  }
  // A long natural crack and a couple of dark knots.
  x.strokeStyle = 'rgba(12,6,2,0.9)';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(60, 150);
  for (let px = 60; px < 560; px += 20) x.lineTo(px, 150 + Math.sin(px / 60) * 5 + (px - 60) * 0.03);
  x.stroke();
  for (const [kx, ky] of [[720, 90], [880, 170]]) {
    x.fillStyle = 'rgba(15,8,3,0.8)';
    x.beginPath();
    x.ellipse(kx, ky, 14, 6, 0, 0, Math.PI * 2);
    x.fill();
  }
  grainTex = new THREE.CanvasTexture(c);
  grainTex.colorSpace = THREE.SRGBColorSpace;
  grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping;
  return grainTex.clone();
}

// Woven Pellicle-style mesh: a fine dark weave you can partly see through.
let meshTex = null;
function aeronMesh() {
  if (!meshTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(0,0,0,0)';
    x.clearRect(0, 0, 64, 64);
    x.fillStyle = 'rgba(255,255,255,1)';
    for (let i = 0; i < 64; i += 4) {
      x.fillRect(i, 0, 2, 64);
      x.fillRect(0, i, 64, 1.5);
    }
    meshTex = new THREE.CanvasTexture(c);
    meshTex.wrapS = meshTex.wrapT = THREE.RepeatWrapping;
    meshTex.repeat.set(6, 6);
  }
  return new THREE.MeshStandardMaterial({ color: '#141416', alphaMap: meshTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8 });
}

// A closed tube loop through points (frames of the Aeron seat and back).
function loop(g, pts, r, m) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), true, 'catmullrom', 0.35);
  const t = new THREE.Mesh(new THREE.TubeGeometry(curve, 72, r, 8, true), m);
  g.add(t);
  return curve;
}

// A mesh panel filling a 4-corner (possibly curved) frame: bilinear patch with
// an optional sag/bow toward +z (back) or down (seat).
function patch(g, c00, c10, c11, c01, bow, axis, m, seg = 12) {
  const geo = new THREE.PlaneGeometry(1, 1, seg, seg);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5;
    const w = pos.getY(i) + 0.5;
    v.set(0, 0, 0)
      .addScaledVector(new THREE.Vector3(...c00), (1 - u) * (1 - w))
      .addScaledVector(new THREE.Vector3(...c10), u * (1 - w))
      .addScaledVector(new THREE.Vector3(...c11), u * w)
      .addScaledVector(new THREE.Vector3(...c01), (1 - u) * w);
    const s = Math.sin(Math.PI * u) * Math.sin(Math.PI * w) * bow;
    if (axis === 'y') v.y -= s;
    else v.z += s;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, m));
}

// Herman Miller Aeron, Classic: graphite frame, black Pellicle mesh seat and
// back, the curved back frame wider at the shoulders, the Y-shaped spine,
// loop arms on posts, tilt housing, gas lift and a five-star base on twin-
// wheel casters. Sitter faces +z.
function aeronChair() {
  const g = new THREE.Group();
  const frame = mat('#2a2b2e', { roughness: 0.45, metalness: 0.25 });
  const black = mat('#151517', { roughness: 0.55 });
  const net = aeronMesh();
  // Base: five curved spokes and casters.
  const hubY = 0.42;
  cyl(g, 0.13, 0.16, 0.16, '#2a2b2e', 0, hubY - 0.08, 0, 14);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 5;
    const ex = Math.sin(a) * 1.05;
    const ez = Math.cos(a) * 1.05;
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, hubY, 0), new THREE.Vector3(ex * 0.55, hubY + 0.04, ez * 0.55), new THREE.Vector3(ex, 0.26, ez));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.06, 6), frame));
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12), black);
      w.rotation.z = Math.PI / 2;
      w.position.set(ex + Math.cos(a) * s * 0.04, 0.09, ez - Math.sin(a) * s * 0.04);
      g.add(w);
    }
    cyl(g, 0.03, 0.03, 0.12, '#2a2b2e', ex, 0.14, ez, 6);
  }
  // Gas lift and tilt housing.
  cyl(g, 0.06, 0.06, 0.85, '#3a3b3e', 0, hubY, 0, 10, { metalness: 0.5 });
  cyl(g, 0.09, 0.09, 0.3, '#151517', 0, hubY, 0, 10);
  box(g, 0.55, 0.22, 0.75, '#1d1e20', 0, 1.25, -0.05);
  // Seat: frame loop (waterfall front) with sagging mesh.
  const sy = 1.6;
  loop(g, [[-0.78, sy, -0.6], [0, sy + 0.02, -0.66], [0.78, sy, -0.6], [0.86, sy, 0.1], [0.72, sy - 0.04, 0.68], [0, sy - 0.1, 0.78], [-0.72, sy - 0.04, 0.68], [-0.86, sy, 0.1]], 0.06, frame);
  patch(g, [-0.78, sy, -0.58], [0.78, sy, -0.58], [0.7, sy - 0.06, 0.66], [-0.7, sy - 0.06, 0.66], 0.07, 'y', net);
  box(g, 1.5, 0.1, 1.2, '#1d1e20', 0, sy - 0.2, 0);
  // Back: tall frame, wider at the shoulders, curved and reclined.
  const bz = (y) => -0.72 - (y - sy) * 0.18 - Math.sin(((y - sy) / 2.3) * Math.PI) * 0.06;
  const pts = [];
  for (const [x, y] of [[-0.55, sy + 0.25], [-0.68, sy + 0.9], [-0.82, sy + 1.7], [-0.75, sy + 2.25], [0, sy + 2.38], [0.75, sy + 2.25], [0.82, sy + 1.7], [0.68, sy + 0.9], [0.55, sy + 0.25], [0, sy + 0.15]]) {
    pts.push([x, y, bz(y) + Math.abs(x) * 0.18]);
  }
  loop(g, pts, 0.065, frame);
  const bq = (x, y) => [x, y, bz(y) + Math.abs(x) * 0.18];
  patch(g, bq(-0.6, sy + 0.25), bq(0.6, sy + 0.25), bq(0.74, sy + 2.25), bq(-0.74, sy + 2.25), -0.08, 'z', net);
  // Y spine from the seat's back to the back frame.
  tubeTo(g, [0, 1.35, -0.4], [0, sy + 0.05, bz(sy + 0.05) - 0.1], 0.09, frame, 8);
  for (const sx of [-1, 1]) tubeTo(g, [0, sy + 0.05, bz(sy + 0.05) - 0.1], [sx * 0.5, sy + 0.3, bz(sy + 0.3) + 0.05], 0.06, frame, 8);
  // Lumbar pad across the lower back.
  const lum = box(g, 1.05, 0.28, 0.08, '#1d1e20', 0, sy + 0.6, bz(sy + 0.74) + 0.12);
  lum.rotation.x = -0.18;
  // Loop arms: posts rising from under the seat sides, curving to the pads.
  for (const sx of [-1, 1]) {
    const arm = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.6, sy - 0.15, -0.35),
      new THREE.Vector3(sx * 0.98, sy + 0.05, -0.45),
      new THREE.Vector3(sx * 1.0, sy + 0.75, -0.35),
      new THREE.Vector3(sx * 0.95, sy + 0.85, 0.05),
      new THREE.Vector3(sx * 0.9, sy + 0.7, 0.35),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(arm, 24, 0.055, 8), frame));
    const pad = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.08, 0.75, 2, 0.035), black);
    pad.position.set(sx * 0.96, sy + 0.9, -0.05);
    g.add(pad);
  }
  return g;
}

// Cherry bookcase with sliding doors below and open shelves above (the
// production-floor divider units). Front faces +z. kind: 'merch' | 'stuff'.
let teeTex = null;
function teeTexture() {
  if (teeTex) return teeTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#141414';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ff3d9a';
  g.font = 'italic 900 52px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('VAGRANTS', 128, 120);
  g.fillStyle = '#f2d23a';
  g.font = '700 22px system-ui, sans-serif';
  g.fillText('FILMS HIT DIFFERENT', 128, 160);
  teeTex = new THREE.CanvasTexture(c);
  teeTex.colorSpace = THREE.SRGBColorSpace;
  return teeTex;
}
function cherryCase(g, x, z, w, d, h, kind, flip) {
  const cherry = mat('#9a5a32', { roughness: 0.5 });
  const inner = mat('#8a4e2a', { roughness: 0.6 });
  const s = flip ? -1 : 1; // which way the front faces (+z or -z)
  const fz = z + s * (d / 2);
  box(g, 0.06, h, d, cherry, x - w / 2 + 0.03, 0, z);
  box(g, 0.06, h, d, cherry, x + w / 2 - 0.03, 0, z);
  box(g, w, 0.06, d, cherry, x, h - 0.06, z);
  box(g, w - 0.12, h - 0.1, 0.04, inner, x, 0.05, z - s * (d / 2 - 0.03));
  box(g, w - 0.12, 0.08, d - 0.06, cherry, x, 0, z);
  // Sliding doors on the lower third.
  const doorH = h * 0.3;
  for (const dx of [-w / 4, w / 4]) {
    box(g, w / 2 - 0.1, doorH, 0.04, cherry, x + dx, 0.12, fz - s * 0.04);
    const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), mat('#c8c8c8', { metalness: 0.8 }));
    pull.rotation.x = Math.PI / 2;
    pull.position.set(x + dx + (dx < 0 ? w / 4 - 0.25 : -w / 4 + 0.25), 0.12 + doorH * 0.5, fz - s * 0.01);
    g.add(pull);
  }
  box(g, w - 0.12, 0.04, 0.03, '#c8c8c8', x, 0.12 + doorH, fz - s * 0.02, { metalness: 0.8 });
  const shelves = [0.12 + doorH + 0.05, 0.12 + doorH + (h - doorH) * 0.33, 0.12 + doorH + (h - doorH) * 0.64];
  for (const y of shelves) box(g, w - 0.12, 0.06, d - 0.08, cherry, x, y, z);
  let seed = Math.round((x * 13 + z * 7) * 10) >>> 0;
  const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const front = (o) => fz - s * o;
  shelves.forEach((y, i) => {
    const top = y + 0.06;
    if (kind === 'merch') {
      if (i === 2) {
        // Black caps along the top shelf, plus a framed tee on display.
        for (let k = 0; k < 4; k++) {
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(k % 3 === 2 ? '#e9e6df' : '#141414'));
          cap.position.set(x - w / 2 + 0.45 + k * 0.55, top, front(0.45));
          g.add(cap);
          box(g, 0.32, 0.03, 0.22, k % 3 === 2 ? '#e9e6df' : '#141414', x - w / 2 + 0.45 + k * 0.55, top, front(0.2));
        }
      } else if (i === 1) {
        const tee = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.1), new THREE.MeshStandardMaterial({ map: teeTexture(), roughness: 0.9 }));
        tee.position.set(x + w / 4, top + 0.6, front(0.35));
        if (flip) tee.rotation.y = Math.PI;
        g.add(tee);
        for (let k = 0; k < 2; k++) box(g, 0.7, 0.35, 0.6, k ? '#ece7dc' : '#141414', x - w / 4 + (k - 0.5) * 0.8, top, front(0.45));
      } else {
        // Stacks of folded tees in black and cream.
        for (let k = 0; k < 4; k++) box(g, 0.75, 0.22 + r() * 0.2, 0.7, ['#141414', '#ece7dc', '#2b2b2b', '#c9c2b2'][k], x - w / 2 + 0.55 + k * 0.95, top, front(0.45));
      }
    } else {
      if (i === 0) {
        // A run of yellow-spined books and binders.
        let bx = x - w / 2 + 0.2;
        let n = 0;
        while (bx < x + w / 2 - 0.4) {
          const bw = 0.1 + r() * 0.08;
          box(g, bw, 0.8 + r() * 0.25, 0.75, n % 7 === 0 ? '#1a1a1a' : n % 5 === 0 ? '#c43c2c' : '#e7c23a', bx + bw / 2, top, front(0.5));
          bx += bw + 0.01;
          n++;
        }
      } else if (i === 1) {
        box(g, 0.9, 0.3, 0.7, '#1c1c1c', x - w / 4, top, front(0.45));
        box(g, 1.2, 0.18, 0.8, '#ece7dc', x + w / 4, top, front(0.45));
        for (let k = 0; k < 5; k++) box(g, 0.18, 0.45, 0.25, '#f0c419', x + w / 4 - 0.5 + k * 0.2, top + 0.18, front(0.4));
      } else {
        // Cameras: polaroids and old film cameras along the top shelf.
        for (let k = 0; k < 5; k++) {
          box(g, 0.42, 0.32, 0.32, k % 2 ? '#2a2a2a' : '#e9e6df', x - w / 2 + 0.5 + k * 0.78, top, front(0.4));
          const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), mat('#111'));
          lens.rotation.x = Math.PI / 2;
          lens.position.set(x - w / 2 + 0.5 + k * 0.78, top + 0.16, front(0.22));
          g.add(lens);
        }
      }
    }
  });
}

const B = {
  box(f) {
    const g = new THREE.Group();
    box(g, f.w, f.h, f.d, f.c || '#999');
    return g;
  },

  // Thick "waterfall" wood desk like the ones in the renders.
  desk(f) {
    const g = new THREE.Group();
    const h = f.h || 2.5;
    const c = f.c || '#8a4b2a';
    if (f.style === 'hairpin') {
      box(g, f.w, 0.12, f.d, f.c, 0, h - 0.12, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const leg = box(g, 0.04, h - 0.12, 0.04, '#111', sx * (f.w / 2 - 0.25), 0, sz * (f.d / 2 - 0.2));
        leg.rotation.x = sz * 0.08;
      }
      return g;
    }
    if (f.style === 'frame') {
      box(g, f.w, 0.12, f.d, f.c, 0, h - 0.12, 0, { roughness: 0.5 });
      // Desk mats: one per seat (a shared desk seats people on both sides).
      if (f.shared) for (const sz of [-1, 1]) box(g, f.w * 0.55, 0.01, f.d * 0.3, '#1a1a1a', 0, h + 0.005, sz * f.d * 0.27);
      else box(g, f.w * 0.75, 0.01, f.d * 0.55, '#1a1a1a', 0, h + 0.005, 0.1);
      // Open black steel end frames: two legs, a foot bar and a top rail.
      const steel = { metalness: 0.5, roughness: 0.4 };
      for (const sx of [-1, 1]) {
        const x = sx * (f.w / 2 - 0.12);
        for (const sz of [-1, 1]) box(g, 0.1, h - 0.12, 0.1, '#151515', x, 0, sz * (f.d / 2 - 0.12), steel);
        box(g, 0.1, 0.1, f.d - 0.24, '#151515', x, 0, 0, steel);
        box(g, 0.1, 0.1, f.d - 0.24, '#151515', x, h - 0.22, 0, steel);
      }
      box(g, 1.4, h - 0.6, f.d * 0.8, '#ecebe7', f.w / 2 - 1.0, 0.1, 0); // drawer unit
      return g;
    }
    if (f.style === 'glass') {
      box(g, f.w, 0.12, f.d, '#f3efe6', 0, h - 0.12, 0, { roughness: 0.3 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.06, 0.06, h - 0.12, '#c9c9c9', sx * (f.w / 2 - 0.2), 0, sz * (f.d / 2 - 0.2), 8, { metalness: 0.8, roughness: 0.3 });
      return g;
    }
    box(g, f.w, 0.22, f.d, c, 0, h - 0.22, 0);
    box(g, 0.22, h - 0.22, f.d, c, -f.w / 2 + 0.11);
    box(g, 0.22, h - 0.22, f.d, c, f.w / 2 - 0.11);
    if (f.w > 3.5 && f.d > 3.5) box(g, f.w - 0.5, h - 0.4, 0.15, c, 0, 0, 0);
    return g;
  },

  table(f) {
    if (f.style === 'slab') return slabTable(f);
    const g = new THREE.Group();
    const h = f.h || 2.5;
    box(g, f.w, 0.16, f.d, f.c, 0, h - 0.16, 0);
    if (f.inlay) box(g, f.w * 0.18, 0.02, f.d * 0.86, f.inlay, 0, h, 0);
    const lx = f.w / 2 - 0.25;
    const lz = f.d / 2 - 0.35;
    if (f.d > 7) {
      box(g, 0.25, h - 0.16, 0.25, '#2b2b2b', 0, 0, -lz + 0.6);
      box(g, 0.25, h - 0.16, 0.25, '#2b2b2b', 0, 0, lz - 0.6);
      box(g, f.w * 0.5, 0.1, 0.4, '#2b2b2b', 0, 0, -lz + 0.6);
      box(g, f.w * 0.5, 0.1, 0.4, '#2b2b2b', 0, 0, lz - 0.6);
    } else {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.16, h - 0.16, 0.16, '#3a2a1e', sx * lx, 0, sz * lz);
    }
    return g;
  },

  roundtable(f) {
    const g = new THREE.Group();
    cyl(g, f.r, f.r, 0.12, f.c, 0, f.h - 0.12, 0, 24);
    cyl(g, 0.08, 0.08, f.h - 0.12, '#444', 0, 0, 0, 8);
    cyl(g, f.r * 0.5, f.r * 0.5, 0.1, '#444', 0, 0, 0, 16);
    return g;
  },

  sofa(f) {
    const g = new THREE.Group();
    const c = f.c || '#777';
    if (f.style === 'leather') return leatherSofa(f);
    box(g, f.w - 0.06, 1.0, f.d - 0.06, shadeHex(c, 0.85), 0, 0.3, 0);
    box(g, f.w - 1.0, 0.35, f.d - 0.7, c, 0, 1.3, 0.3);
    box(g, f.w, 1.6, 0.7, c, 0, 1.0, -f.d / 2 + 0.35);
    box(g, 0.5, 1.0, f.d, c, -f.w / 2 + 0.25, 1.3, 0);
    box(g, 0.5, 1.0, f.d, c, f.w / 2 - 0.25, 1.3, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.15, 0.3, 0.15, '#2a2018', sx * (f.w / 2 - 0.3), 0, sz * (f.d / 2 - 0.3));
    return g;
  },

  armchair(f) {
    const g = new THREE.Group();
    const c = f.c || '#888';
    if (f.style === 'wing') {
      box(g, 2.3, 0.9, 2.2, c, 0, 0.45, 0);
      box(g, 2.3, 2.8, 0.5, c, 0, 1.2, -0.85);
      box(g, 0.45, 1.6, 1.9, c, -0.95, 1.2, -0.1);
      box(g, 0.45, 1.6, 1.9, c, 0.95, 1.2, -0.1);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.12, 0.45, 0.12, '#2a2018', sx * 0.95, 0, sz * 0.9);
      return g;
    }
    sphere(g, 1.25, c, 0, 1.35, 0, 1, 0.55, 1);
    box(g, 2.3, 1.4, 0.5, c, 0, 1.2, -0.85);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.05, 0.05, 0.75, '#3a2a1e', sx * 0.8, 0, sz * 0.8, 6);
    return g;
  },

  eggchair(f) {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      mat('#7a3b22', { roughness: 0.45, side: THREE.DoubleSide }),
    );
    shell.rotation.x = -Math.PI / 2 - 0.35;
    shell.position.set(0, 2.4, -0.2);
    g.add(shell);
    box(g, 2, 0.4, 1.8, '#7a3b22', 0, 1.3, 0.2);
    cyl(g, 0.07, 0.07, 1.3, '#bbbbbb', 0, 0, 0, 8, { metalness: 0.8, roughness: 0.3 });
    cyl(g, 0.9, 0.9, 0.06, '#bbbbbb', 0, 0, 0, 4, { metalness: 0.8, roughness: 0.3 });
    return g;
  },

  chair(f) {
    const g = new THREE.Group();
    if (f.style === 'wishbone') {
      const w = '#d9b98a';
      box(g, 1.5, 0.12, 1.4, w, 0, 1.45, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.05, 0.05, 1.45, w, sx * 0.6, 0, sz * 0.55, 6);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 6, 16, Math.PI), mat(w));
      arc.position.set(0, 2.4, -0.55);
      arc.rotation.x = Math.PI;
      g.add(arc);
      box(g, 0.08, 0.8, 0.08, w, 0, 1.55, -0.6);
      return g;
    }
    if (f.style === 'eames' || f.style === 'metal') {
      const c = f.c || '#f4f3ef';
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.8, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(c, { side: THREE.DoubleSide, roughness: 0.4 }));
      shell.scale.set(1, 0.5, 1);
      shell.position.y = 1.85;
      g.add(shell);
      box(g, 1.5, 0.9, 0.08, c, 0, 1.75, -0.65);
      const leg = f.style === 'metal' ? c : '#d9b07a';
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const l = box(g, 0.06, 1.5, 0.06, leg, sx * 0.5, 0, sz * 0.5);
        l.rotation.set(sz * 0.12, 0, -sx * 0.12);
      }
      return g;
    }
    if (f.style === 'aeron') return aeronChair();
    if (f.style === 'mesh') {
      // Aeron-style task chair: mesh seat and tall curved mesh back, arms,
      // gas lift and five-star base on casters.
      const blk = mat('#1b1b1d', { roughness: 0.55 });
      const mesh = mat('#2a2b2e', { roughness: 0.8 });
      const seat = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.18, 1.5, 3, 0.08), mesh);
      seat.position.set(0, 1.55, 0.05);
      g.add(seat);
      const back = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.9, 18, 1, true, Math.PI - 0.6, 1.2), mat('#232427', { side: THREE.DoubleSide, roughness: 0.8 }));
      back.position.set(0, 2.65, 0.45);
      back.rotation.x = -0.12;
      g.add(back);
      for (const sx of [-1, 1]) {
        tubeTo(g, [sx * 0.72, 1.6, -0.5], [sx * 0.72, 2.35, -0.2], 0.05, blk, 6);
        box(g, 0.18, 0.08, 0.8, '#1b1b1d', sx * 0.72, 2.32, 0.05);
      }
      cyl(g, 0.07, 0.07, 1.4, '#555', 0, 0.15, 0, 8, { metalness: 0.6 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        tubeTo(g, [0, 0.2, 0], [Math.sin(a) * 0.95, 0.12, Math.cos(a) * 0.95], 0.06, blk, 6);
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), blk);
        w.position.set(Math.sin(a) * 0.95, 0.09, Math.cos(a) * 0.95);
        g.add(w);
      }
      return g;
    }
    if (f.style === 'school') {
      const w = f.c || '#d6b689';
      box(g, 1.4, 0.1, 1.4, w, 0, 1.5, 0);
      box(g, 1.4, 0.6, 0.08, w, 0, 2.3, -0.65);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.04, 0.04, 1.5, '#2b2b2b', sx * 0.6, 0, sz * 0.6, 6);
      for (const sx of [-1, 1]) cyl(g, 0.04, 0.04, 0.9, '#2b2b2b', sx * 0.6, 1.5, -0.65, 6);
      return g;
    }
    const c = f.c || '#2b2c2e';
    const back = f.style === 'exec' ? 2.2 : 1.7;
    box(g, 1.6, 0.3, 1.6, c, 0, 1.4, 0);
    box(g, 1.5, back, 0.2, c, 0, 1.75, -0.75);
    cyl(g, 0.08, 0.08, 1.4, '#555', 0, 0, 0, 8);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leg = box(g, 0.12, 0.1, 1.0, '#333', Math.sin(a) * 0.45, 0.05, Math.cos(a) * 0.45);
      leg.rotation.y = a;
    }
    return g;
  },

  stool(f) {
    const g = new THREE.Group();
    const h = f.h || 2.5;
    const c = f.c || '#c89b6a';
    if (f.style === 'step') {
      // Wooden two-step kitchen step stool.
      box(g, 1.4, 0.12, 1.1, c, 0, h - 0.12, 0);
      box(g, 1.4, 0.1, 0.55, c, 0, h * 0.5, 0.45);
      for (const sx of [-1, 1]) {
        box(g, 0.1, h, 1.1, c, sx * 0.65, 0, 0);
      }
      box(g, 1.3, 0.1, 0.08, c, 0, h * 0.25, -0.5);
      return g;
    }
    if (f.style === 'wire') {
      box(g, 1.3, 0.08, 1.3, c, 0, h, 0);
      box(g, 1.3, 1.1, 0.08, c, 0, h, -0.6);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(g, 0.04, 0.04, h, c, sx * 0.55, 0, sz * 0.55, 6);
      return g;
    }
    cyl(g, 0.65, 0.6, 0.18, c, 0, h - 0.18, 0, 18);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = cyl(g, 0.06, 0.08, h - 0.18, c, Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4, 6);
      leg.rotation.set(Math.cos(a) * 0.08, 0, -Math.sin(a) * 0.08);
    }
    return g;
  },

  pouf(f) {
    const g = new THREE.Group();
    if (f.square) box(g, f.r * 2, f.h, f.r * 2, f.c);
    else cyl(g, f.r, f.r, f.h, f.c, 0, 0, 0, 18);
    return g;
  },

  lamp() {
    const g = new THREE.Group();
    cyl(g, 0.5, 0.5, 0.08, '#1a1a1a', 0, 0, 0, 16);
    cyl(g, 0.05, 0.05, 4.8, '#b08a5a', 0, 0, 0, 8);
    cyl(g, 0.55, 0.7, 1.0, '#151515', 0, 4.6, 0, 20, { side: THREE.DoubleSide });
    return g;
  },

  pendant(f) {
    const g = new THREE.Group();
    const top = 15 - (f.y || 9.5);
    cyl(g, 0.02, 0.02, top, '#111', 0, 0.9, 0, 4);
    const shade = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      mat('#141414', { side: THREE.DoubleSide, roughness: 0.4 }),
    );
    shade.position.y = 0.2;
    g.add(shade);
    const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.95, 18), mat('#fff3d6', { emissive: '#fff1cc', emissiveIntensity: 2 }));
    bulb.rotation.x = Math.PI / 2;
    bulb.position.y = 0.22;
    g.add(bulb);
    return g;
  },

  dome(f) {
    const g = new THREE.Group();
    cyl(g, 0.02, 0.02, 15 - f.y, '#111', 0, 1.0, 0, 4);
    const shade = new THREE.Mesh(new THREE.SphereGeometry(1.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#161616', { side: THREE.DoubleSide, roughness: 0.4 }));
    shade.scale.y = 0.75;
    g.add(shade);
    const bulb = new THREE.Mesh(new THREE.CircleGeometry(1.35, 20), mat('#fff3d6', { emissive: '#fff1cc', emissiveIntensity: 2 }));
    bulb.rotation.x = Math.PI / 2;
    bulb.position.y = 0.02;
    g.add(bulb);
    return g;
  },

  linear(f) {
    const g = new THREE.Group();
    const top = 15 - f.y;
    cyl(g, 0.02, 0.02, top, '#111', -f.w / 2 + 0.3, 0, 0, 4);
    cyl(g, 0.02, 0.02, top, '#111', f.w / 2 - 0.3, 0, 0, 4);
    box(g, f.w, 0.2, 0.35, '#202020');
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(f.w - 0.2, 0.2), mat('#fff3d6', { emissive: '#fff1cc', emissiveIntensity: 2 }));
    strip.rotation.x = Math.PI / 2;
    strip.position.y = -0.01;
    g.add(strip);
    return g;
  },

  credenza(f) {
    const g = new THREE.Group();
    const legH = 0.6;
    const bodyH = f.h - legH;
    box(g, f.w, bodyH, f.d, f.c, 0, legH, 0);
    if (f.rattan) {
      const doors = Math.max(2, Math.round(f.w / 1.4));
      for (let i = 0; i < doors; i++) box(g, f.w / doors - 0.15, bodyH - 0.3, 0.03, '#c9a46a', -f.w / 2 + (f.w / doors) * (i + 0.5), legH + 0.15, f.d / 2 + 0.01);
    } else if (f.open) {
      box(g, f.w - 0.3, bodyH - 0.3, 0.05, '#2b1a12', 0, legH + 0.15, f.d / 2 + 0.01);
    } else {
      const doors = Math.max(2, Math.round(f.w / 2));
      for (let i = 1; i < doors; i++) box(g, 0.04, bodyH - 0.2, 0.03, '#3a2416', -f.w / 2 + (f.w / doors) * i, legH + 0.1, f.d / 2 + 0.01);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.12, legH, 0.12, '#2a1a10', sx * (f.w / 2 - 0.3), 0, sz * (f.d / 2 - 0.2));
    return g;
  },

  cubby(f) {
    const g = new THREE.Group();
    box(g, f.w, f.h, f.d, '#1e1e1e');
    const cols = 6;
    const rows = 2;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        box(g, f.w / cols - 0.18, f.h / rows - 0.18, 0.05, '#3a3a3a', -f.w / 2 + (f.w / cols) * (i + 0.5), (f.h / rows) * j + 0.09, f.d / 2 + 0.01);
      }
    }
    return g;
  },

  // Wood bookcase. Back, shelves and top sit between the side panels and
  // the books stand clear of the back, so no two faces share a plane.
  bookshelf(f) {
    const g = new THREE.Group();
    const c = '#7a4a2a';
    const side = 0.12;
    const inW = f.w - 2 * side;
    box(g, inW, f.h - 0.02, 0.06, c, 0, 0.01, -f.d / 2 + 0.03);
    box(g, side, f.h, f.d, c, -f.w / 2 + side / 2);
    box(g, side, f.h, f.d, c, f.w / 2 - side / 2);
    box(g, inW, 0.1, f.d - 0.07, c, 0, f.h - 0.1, 0.035);
    const colors = ['#b23a2c', '#2f5d7c', '#e2b23a', '#3a7a4a', '#ece6d6', '#222'];
    const bookD = Math.min(f.d * 0.7, f.d - 0.25);
    let n = 0;
    for (let s = 0; s < 4; s++) {
      const y = s * (f.h / 4);
      box(g, inW, 0.1, f.d - 0.07, c, 0, y, 0.035);
      let x = -f.w / 2 + 0.3;
      while (x < f.w / 2 - 0.5) {
        const bw = 0.15 + ((n * 37) % 10) / 50;
        const bh = Math.min(0.8 + ((n * 13) % 7) / 20, f.h / 4 - 0.2);
        box(g, bw, bh, bookD - ((n * 7) % 3) * 0.03, colors[n % colors.length], x + bw / 2, y + 0.105, 0.06);
        x += bw + 0.02;
        n++;
        if (n % 9 === 0) x += 0.6;
      }
    }
    return g;
  },

  fridge(f) {
    const g = new THREE.Group();
    box(g, f.w, f.h, f.d, '#c9ccd0', 0, 0, 0, { metalness: 0.6, roughness: 0.35 });
    box(g, f.w - 0.1, 0.03, 0.04, '#8c9096', 0, f.h * 0.62, f.d / 2 + 0.01);
    box(g, 0.08, 1.6, 0.12, '#8c9096', f.w / 2 - 0.3, f.h * 0.68, f.d / 2 + 0.05);
    box(g, 0.08, 1.2, 0.12, '#8c9096', f.w / 2 - 0.3, f.h * 0.4, f.d / 2 + 0.05);
    return g;
  },

  counter(f) {
    const g = new THREE.Group();
    if (f.hole) {
      // Cut-out for an undermount sink: the top and the upper part of the
      // cabinet open up so the sink's basin (built by the sink) shows.
      const [hx, hz, hw, hd] = f.hole;
      const band = 0.8;
      box(g, f.w, f.h - 0.15 - band, f.d - 0.1, f.c, 0, 0, -0.05);
      holedBox(g, f.w, band, f.d - 0.1, f.c, 0, f.h - 0.15 - band, -0.05, hx, hz + 0.05, hw + 0.08, hd + 0.08);
      holedBox(g, f.w - 0.01, 0.15, f.d, f.top || '#ecebe8', 0, f.h - 0.15, 0, hx, hz, hw, hd, { roughness: 0.4 });
    } else {
      box(g, f.w, f.h - 0.15, f.d - 0.1, f.c, 0, 0, -0.05);
      box(g, f.w - 0.01, 0.15, f.d, f.top || '#ecebe8', 0, f.h - 0.15, 0, { roughness: 0.4 });
    }
    const doors = Math.max(1, Math.round(f.w / 1.6));
    for (let i = 1; i < doors; i++) box(g, 0.04, f.h - 0.5, 0.03, shadeHex(f.c, 0.75), -f.w / 2 + (f.w / doors) * i, 0.2, f.d / 2 - 0.08);
    return g;
  },

  uppercab(f) {
    const g = new THREE.Group();
    // Light-grey gloss like the kitchen render. The top surface is Bill's
    // favourite hideout, so it gets a slightly darker, dusty finish.
    box(g, f.w, f.h, f.d, f.c || '#cfccc6', 0, 0, 0, { roughness: 0.2, metalness: 0.1 });
    box(g, f.w - 0.04, 0.02, f.d - 0.04, '#a9a49b', 0, f.h, 0, { roughness: 1 });
    const doors = Math.max(1, Math.round(f.w / 1.3));
    for (let i = 1; i < doors; i++) box(g, 0.05, f.h - 0.1, 0.03, '#8f8b84', -f.w / 2 + (f.w / doors) * i, 0.05, f.d / 2 + 0.01);
    for (let i = 0; i < doors; i++) box(g, 0.5, 0.06, 0.06, '#7d7a74', -f.w / 2 + (f.w / doors) * (i + 0.5), 0.25, f.d / 2 + 0.03, { metalness: 0.7, roughness: 0.3 });
    return g;
  },

  hood() {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 0.9, 4, 1), mat('#dcdcdc', { metalness: 0.5, roughness: 0.4 }));
    m.rotation.y = Math.PI / 4;
    m.position.y = 0.45;
    g.add(m);
    return g;
  },

  plank(f) {
    const g = new THREE.Group();
    box(g, f.w, 0.14, f.d, '#d58b4c');
    return g;
  },

  imac() {
    const g = new THREE.Group();
    box(g, 0.5, 0.04, 0.45, '#c8c8c8', 0, 0, 0, { metalness: 0.7, roughness: 0.3 });
    box(g, 0.12, 0.9, 0.08, '#c8c8c8', 0, 0, -0.1, { metalness: 0.7, roughness: 0.3 });
    box(g, 1.75, 1.15, 0.08, '#cfcfcf', 0, 0.7, 0, { metalness: 0.6, roughness: 0.3 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.95), mat('#1d3c66', { emissive: '#1a3a6a', emissiveIntensity: 0.8 }));
    screen.position.set(0, 1.3, 0.07);
    g.add(screen);
    return g;
  },

  laptop() {
    const g = new THREE.Group();
    box(g, 1.1, 0.05, 0.75, '#d6d6d8', 0, 0, 0, { metalness: 0.6, roughness: 0.3 });
    const lid = new THREE.Group();
    box(lid, 1.1, 0.75, 0.04, '#d6d6d8', 0, 0, 0, { metalness: 0.6, roughness: 0.3 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.65), mat('#2a4d9a', { emissive: '#3a5fbf', emissiveIntensity: 0.6 }));
    screen.position.set(0, 0.38, 0.025);
    lid.add(screen);
    lid.position.set(0, 0.05, -0.37);
    lid.rotation.x = -0.25;
    g.add(lid);
    return g;
  },

  bottles() {
    const g = new THREE.Group();
    const colors = ['#e8e4d8', '#c25a2a', '#2f6d3a', '#1c1c1c', '#d9b13b', '#8a1d1d', '#3a5a8a'];
    for (let i = 0; i < 7; i++) {
      const x = -1.6 + i * 0.5;
      cyl(g, 0.12, 0.14, 0.9 + (i % 3) * 0.15, colors[i], x, 0, 0, 8, { roughness: 0.2 });
      cyl(g, 0.04, 0.05, 0.3, colors[i], x, 0.9 + (i % 3) * 0.15, 0, 6, { roughness: 0.2 });
    }
    return g;
  },

  // Leaning walnut ladder bookshelf with books and a typewriter.
  // Mid-century walnut leaning shelf (Studio photo): A-frame sides with a
  // crossing brace, a drawer desk section holding an old typewriter, a shelf
  // of books, a speaker shelf and a pale sculpture on top. Front faces +z.
  laddershelf(f) {
    const g = new THREE.Group();
    const walnut = mat('#6b4126', { roughness: 0.55 });
    const walnutDark = mat('#4e2f1b', { roughness: 0.6 });
    const W = f.w;
    const H = f.h;
    const D = f.d;
    const up = new THREE.Vector3(0, 1, 0);
    const rail = (x, a, b, w = 0.1) => {
      const A = new THREE.Vector3(x, a[1], a[0]);
      const Bv = new THREE.Vector3(x, b[1], b[0]);
      const dir = Bv.clone().sub(A);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, dir.length(), w * 1.1), walnut);
      m.position.copy(A).add(Bv).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(up, dir.normalize());
      g.add(m);
    };
    // Front rails lean back toward the wall; the back legs stand nearly
    // upright; a brace rises from the back leg and crosses the front rail.
    const zFront = (y) => D / 2 - 0.05 - (y / (H + 0.15)) * (D * 0.55);
    const zBack = -D / 2 + 0.06;
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 - 0.05);
      rail(x, [zFront(0), 0], [zFront(H + 0.15), H + 0.15]);
      rail(x, [zBack, 0], [zBack + 0.05, H * 0.62]);
      rail(x, [zBack + 0.04, H * 0.5], [zFront(H) + 0.18, H + 0.2], 0.08);
    }
    const shelf = (y, t = 0.07) => {
      const front = zFront(y) + 0.04;
      const depth = front - (zBack - 0.02);
      box(g, W - 0.1, t, depth, walnut, 0, y, front - depth / 2);
      return { front, depth };
    };
    // Bottom shelf with a few magazines lying flat.
    const s0 = shelf(0.45);
    for (let i = 0; i < 4; i++) box(g, 0.75, 0.04, 0.55, ['#2a2a2a', '#c9c1b0', '#3d6a7a', '#b23a2c'][i], 0.25, 0.52 + i * 0.045, s0.front - 0.45);
    box(g, 0.18, 0.06, 0.12, '#151515', -0.6, 0.52, s0.front - 0.3);
    // Drawer desk section.
    const deskY = 2.05;
    const dk = shelf(deskY, 0.08);
    box(g, W - 0.14, 0.5, dk.depth - 0.04, walnutDark, 0, deskY - 0.5, dk.front - dk.depth / 2 - 0.02);
    box(g, W - 0.24, 0.38, 0.04, walnut, 0, deskY - 0.45, dk.front + 0.0);
    box(g, 0.25, 0.04, 0.05, '#2b1a10', 0, deskY - 0.27, dk.front + 0.03);
    // Typewriter: body, keyboard rows, platen roller and paper rest.
    const tw = new THREE.Group();
    tw.position.set(-0.45, deskY + 0.08, dk.front - 0.5);
    g.add(tw);
    const black = mat('#141414', { roughness: 0.35, metalness: 0.2 });
    const tb = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.32, 0.75), black);
    tb.position.set(0, 0.16, -0.05);
    tw.add(tb);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.35), black);
    deck.position.set(0, 0.05, 0.42);
    deck.rotation.x = 0.25;
    tw.add(deck);
    const keyMat = mat('#d8d2c0', { roughness: 0.5 });
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 11 - (r % 2); c++) {
        const key = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 8), keyMat);
        key.position.set(-0.4 + c * 0.08 + (r % 2) * 0.04, 0.12 + r * 0.03, 0.55 - r * 0.07);
        tw.add(key);
      }
    }
    const platen = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 14), black);
    platen.rotation.z = Math.PI / 2;
    platen.position.set(0, 0.36, -0.25);
    tw.add(platen);
    for (const sx of [-1, 1]) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12), mat('#2a2a2a'));
      knob.rotation.z = Math.PI / 2;
      knob.position.set(sx * 0.6, 0.36, -0.25);
      tw.add(knob);
    }
    // Magazines and cards beside it.
    box(g, 0.6, 0.05, 0.45, '#26262b', 0.62, deskY + 0.08, dk.front - 0.4).rotation.y = 0.12;
    box(g, 0.45, 0.03, 0.35, '#e8e2d2', 0.6, deskY + 0.13, dk.front - 0.4).rotation.y = -0.1;
    // Book shelf: a full row of mixed spines.
    const bkY = 3.1;
    const bk = shelf(bkY);
    const spines = ['#ece6d6', '#1d1d1f', '#b23a2c', '#2f5d7c', '#e2b23a', '#3a7a4a', '#d9d4c8', '#7a2e3b', '#5fd0b8', '#e98aa8', '#f2f0ea', '#24303a'];
    let x = -W / 2 + 0.16;
    let n = 0;
    while (x < W / 2 - 0.2) {
      const bw = 0.06 + ((n * 37) % 7) / 70;
      const bh = 0.72 + ((n * 13) % 9) / 30;
      const book = box(g, bw, bh, 0.5 + ((n * 5) % 3) * 0.06, spines[(n * 7) % spines.length], x + bw / 2, bkY + 0.07, bk.front - 0.35);
      if (n % 11 === 6) book.rotation.z = 0.12;
      x += bw + 0.008;
      n++;
    }
    // Speaker shelf: a black speaker and a small framed print leaning back.
    const spY = 4.15;
    const sp = shelf(spY);
    const spk = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.55, 0.38, 3, 0.1), mat('#1a1a1a', { roughness: 0.6 }));
    spk.position.set(0.62, spY + 0.35, sp.front - 0.3);
    g.add(spk);
    const print = box(g, 0.5, 0.62, 0.03, '#efe9dc', -0.45, spY + 0.07, sp.front - 0.45);
    print.rotation.x = -0.15;
    box(g, 0.38, 0.42, 0.06, '#2b2b2b', -0.55, spY + 0.07, sp.front - 0.3);
    // Top shelf with a pale abstract sculpture.
    const tpY = 5.25;
    const tp = shelf(tpY);
    const stone = mat('#d8d0bf', { roughness: 0.95 });
    const sculpt = new THREE.Group();
    sculpt.position.set(-0.35, tpY + 0.07, tp.front - 0.25);
    g.add(sculpt);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.5, 8), stone);
    stem.position.y = 0.25;
    sculpt.add(stem);
    for (const [px, py, rz, sc] of [[0.12, 0.55, -0.7, 1], [-0.1, 0.8, 0.6, 0.85], [0.08, 1.05, -0.4, 0.75]]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), stone);
      leaf.scale.set(1.1 * sc, 0.45 * sc, 0.5 * sc);
      leaf.position.set(px, py, 0);
      leaf.rotation.z = rz;
      sculpt.add(leaf);
    }
    box(g, 0.9, 0.18, 0.03, '#efe6d8', 0.45, tpY + 0.07, tp.front - tp.depth + 0.06).rotation.x = -0.08;
    return g;
  },

  // Reclaimed-wood monkey sculpture on a wooden base.
  // Reclaimed-wood monkey sculpture (Studio photos): a slatted barrel head
  // with a stave muzzle and pale plywood face, round plywood ears with a
  // carved spiral, a louvered rib-cage torso with a gray-blue painted
  // panel, long stick limbs with slat fingers and toes, a bent-wood tail and
  // a plank base. Front faces +z; built about 5.3 ft tall.
  monkey() {
    const g = new THREE.Group();
    const woods = ['#8a6440', '#a47a50', '#6b4a2e', '#9c7650', '#7a5636', '#b48a5e', '#5f432c'];
    let k = 0;
    const wood = () => mat(woods[k++ % woods.length], { roughness: 0.85 });
    const ply = mat('#d9c29b', { roughness: 0.8 });
    const plyDark = mat('#b08a5e', { roughness: 0.8 });
    const blue = mat('#6f808c', { roughness: 0.8 });
    const up = new THREE.Vector3(0, 1, 0);
    // A square wooden stick between two points.
    const stick = (a, b, w, m = wood()) => {
      const A = new THREE.Vector3(...a);
      const Bv = new THREE.Vector3(...b);
      const dir = Bv.clone().sub(A);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, dir.length(), w * 0.8), m);
      mesh.position.copy(A).add(Bv).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(up, dir.normalize());
      g.add(mesh);
      return mesh;
    };
    // Slat fingers or toes fanning out from a palm.
    const digits = (x, y, z, dirx, dirz, len, down, n = 4) => {
      for (let i = 0; i < n; i++) {
        const spread = (i - (n - 1) / 2) * 0.09;
        const ex = x + dirx * len - dirz * spread * 1.3;
        const ez = z + dirz * len + dirx * spread * 1.3;
        stick([x - dirz * spread, y, z + dirx * spread], [ex, y - down, ez], 0.06);
      }
    };

    // Plank base.
    const planks = 5;
    for (let i = 0; i < planks; i++) {
      const pw = 2.2 / planks;
      box(g, pw - 0.02, 0.16 + (i % 2) * 0.02, 1.75, woods[(i * 3) % woods.length], -1.1 + pw * (i + 0.5), 0, 0, { roughness: 0.9 });
    }
    for (const z of [-0.7, 0.7]) box(g, 2.25, 0.08, 0.14, '#4f3a26', 0, 0.12, z);
    const top = 0.2;

    // Feet: flat palms on the base with long slat toes.
    const hip = 2.75;
    for (const sx of [-1, 1]) {
      const fx = sx * 0.42;
      box(g, 0.32, 0.06, 0.38, woods[2], fx, top, 0.2);
      digits(fx, top + 0.04, 0.38, sx * 0.25, 0.95, 0.42, 0.02, 4);
      // Legs: thigh and shin, knees slightly out.
      const knee = [sx * 0.4, 1.45, 0.12];
      stick([sx * 0.2, hip, -0.05], knee, 0.13);
      stick(knee, [fx, top + 0.06, 0.15], 0.12);
    }

    // Torso: louvered horizontal slats around a dark core, widest at the chest.
    box(g, 0.75, 1.45, 0.55, '#3b2c20', 0, hip - 0.05, -0.02);
    const rows = 14;
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1);
      const y = hip + t * 1.4;
      const w = 0.62 + Math.sin(Math.PI * (0.25 + 0.6 * t)) * 0.34;
      const d = 0.5 + Math.sin(Math.PI * (0.2 + 0.6 * t)) * 0.3;
      const tilt = 0.18;
      const front = box(g, w, 0.075, 0.05, woods[(i * 2) % woods.length], 0, y, d / 2);
      front.rotation.x = -tilt;
      for (const sx of [-1, 1]) {
        const side = box(g, 0.05, 0.075, d, woods[(i * 5 + (sx > 0 ? 1 : 3)) % woods.length], (sx * w) / 2, y, 0);
        side.rotation.z = sx * tilt * 0.6;
      }
      box(g, w * 0.92, 0.075, 0.05, woods[(i * 3 + 1) % woods.length], 0, y, -d / 2);
    }
    // Gray-blue painted panel across the upper chest and shoulder.
    const panel = box(g, 0.5, 0.75, 0.04, blue, -0.2, hip + 0.75, 0.43);
    panel.rotation.y = -0.25;
    box(g, 0.04, 0.6, 0.45, blue, -0.5, hip + 0.85, 0.05);
    // Shoulder yoke.
    box(g, 1.05, 0.12, 0.6, woods[0], 0, hip + 1.42, 0);

    // Arms: long sticks hanging forward, hands with slat fingers.
    const sh = hip + 1.35;
    for (const sx of [-1, 1]) {
      const elbow = [sx * 0.62, sh - 0.75, 0.25];
      const wrist = sx > 0 ? [sx * 0.55, sh - 1.5, 0.55] : [sx * 0.62, sh - 1.55, 0.35];
      stick([sx * 0.5, sh, 0], elbow, 0.11);
      stick(elbow, wrist, 0.1);
      const palm = box(g, 0.08, 0.26, 0.2, woods[4], wrist[0], wrist[1] - 0.22, wrist[2]);
      palm.rotation.x = 0.2;
      digits(wrist[0], wrist[1] - 0.2, wrist[2] + 0.05, 0, 1, 0.26, 0.28, 4);
    }

    // Tail: a bent-wood curl rising off the hip to one side.
    const tailPts = [[-0.3, hip + 0.1, -0.3], [-0.75, hip - 0.1, -0.35], [-1.12, hip + 0.25, -0.35], [-1.08, hip + 0.75, -0.3], [-0.82, hip + 0.88, -0.28], [-0.7, hip + 0.68, -0.28]];
    const tail = new THREE.CatmullRomCurve3(tailPts.map((p) => new THREE.Vector3(...p)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(tail, 40, 0.05, 6), plyDark));

    // Head, turned a little toward the room.
    const head = new THREE.Group();
    head.position.set(0.05, hip + 2.05, 0.12);
    head.rotation.y = 0.3;
    head.scale.setScalar(1.2); // the head is oversized on the real sculpture
    g.add(head);
    // A drum of staves (axis along x) with plywood end caps.
    const drum = (r, len, n, cx, cy, cz, axis, capMat) => {
      const d = new THREE.Group();
      d.position.set(cx, cy, cz);
      if (axis === 'z') d.rotation.y = Math.PI / 2;
      head.add(d);
      const sw = ((2 * Math.PI * r) / n) * 0.92;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const st = new THREE.Mesh(new THREE.BoxGeometry(len * (0.96 + ((i * 7) % 5) * 0.012), 0.05, sw), wood());
        st.position.set(0, Math.cos(a) * r, Math.sin(a) * r);
        st.rotation.x = a;
        d.add(st);
      }
      for (const sx of [-1, 1]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.02, r - 0.02, 0.04, 24), capMat);
        c.rotation.z = Math.PI / 2;
        c.position.x = (sx * len) / 2;
        d.add(c);
      }
      return d;
    };
    drum(0.48, 1.25, 18, 0, 0.08, -0.12, 'x', plyDark); // cranium
    drum(0.36, 0.75, 14, 0.02, -0.38, 0.38, 'z', ply); // muzzle, pale face forward
    // Pale plywood face plate over the brow and a heavy brow band.
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 28), ply);
    face.rotation.x = Math.PI / 2;
    face.scale.set(1, 1, 0.75);
    face.position.set(0, 0.0, 0.36);
    head.add(face);
    box(head, 1.05, 0.12, 0.16, woods[0], 0, 0.22, 0.38).rotation.x = -0.25;
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat('#2a1d12', { roughness: 0.5 }));
      eye.position.set(sx * 0.2, 0.08, 0.4);
      eye.scale.z = 0.5;
      head.add(eye);
      // Ears: round plywood discs with a dark rim and a carved spiral.
      const ear = new THREE.Group();
      ear.position.set(sx * 0.72, 0.02, -0.05);
      ear.rotation.y = sx * 0.35;
      head.add(ear);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 28), plyDark);
      disc.rotation.z = Math.PI / 2;
      ear.add(disc);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 32), mat('#4a3a2e'));
      rim.rotation.y = Math.PI / 2;
      ear.add(rim);
      const spiral = [];
      for (let i = 0; i <= 30; i++) {
        const a = i * 0.42;
        const r = 0.04 + i * 0.008;
        spiral.push(new THREE.Vector3(sx * 0.035, Math.sin(a) * r, Math.cos(a) * r));
      }
      ear.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiral), 40, 0.018, 5), mat('#5a4330')));
    }
    return g;
  },

  // Walnut bar stool with a curved black leather seat and low back (call
  // booths, Edit Suite). Not a "stool": those are the climbable kind.
  barstool(f) {
    const g = new THREE.Group();
    const walnut = mat(f.wood || '#5a3a24', { roughness: 0.55 });
    const leather = mat(f.c || '#1c1b1a', { roughness: 0.45 });
    const seatY = f.h || 2.45;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      tubeTo(g, [sx * 0.42, 0, sz * 0.4], [sx * 0.3, seatY - 0.08, sz * 0.27], 0.045, walnut, 6);
    }
    for (const [a, b] of [[[-0.38, 0.75, 0.36], [0.38, 0.75, 0.36]], [[-0.38, 0.75, -0.36], [0.38, 0.75, -0.36]], [[-0.38, 0.75, 0.36], [-0.38, 0.75, -0.36]], [[0.38, 0.75, 0.36], [0.38, 0.75, -0.36]]]) tubeTo(g, a, b, 0.03, walnut, 6);
    box(g, 0.78, 0.08, 0.72, f.wood || '#5a3a24', 0, seatY - 0.1, 0);
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.16, 0.82, 3, 0.07), leather);
    seat.position.set(0, seatY + 0.06, 0.02);
    g.add(seat);
    // Low curved walnut back with leather facing.
    for (const sx of [-1, 1]) tubeTo(g, [sx * 0.3, seatY - 0.05, -0.32], [sx * 0.33, seatY + 0.85, -0.42], 0.04, walnut, 6);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.6, 20, 1, true, Math.PI - 0.62, 1.24), mat(f.wood || '#5a3a24', { side: THREE.DoubleSide, roughness: 0.55 }));
    back.position.set(0, seatY + 0.6, 0.3);
    g.add(back);
    return g;
  },

  // Inside of a call booth (photos IMG_3398-3401): oak slat acoustic panels
  // on the upper walls, a floating white desk shelf with a grey felt top, a
  // yellow lamp and power strip, a bar stool, a black ceiling spot with a warm
  // pool of light on the slats, a vent, dark carpet and a ceiling. Local x is
  // the booth's width, local -z the back wall (the door is at +z).
  // f.w = width, f.d = depth, f.h = ceiling height. f.storage = storage room.
  booth(f) {
    const g = new THREE.Group();
    const W = f.w;
    const D = f.d;
    const H = f.h || 8.95;
    box(g, W, 0.12, D, '#f3f1ec', 0, H - 0.12, 0, { roughness: 0.8 });
    box(g, W - 0.02, 0.012, D - 0.02, f.storage ? '#5d5a55' : '#2a2c2e', 0, 0.03, 0, { roughness: 1 });
    if (f.storage) {
      box(g, W - 0.3, 6.0, 1.2, '#d9d6cf', 0, 0, -D / 2 + 0.65);
      for (const [x, y, z, w, h, c] of [[-0.6, 6.0, -1.8, 1.0, 0.8, '#b48a5e'], [0.5, 6.0, -1.8, 0.9, 0.7, '#c79c68'], [-0.4, 0, 0.6, 1.2, 1.0, '#b48a5e'], [0.4, 1.0, 0.7, 0.9, 0.8, '#a67c50']]) box(g, w, h, 0.9, c, x, y, z);
      return g;
    }
    // Slat panels: thin oak boards over a dark felt backing.
    const lo = 3.25;
    const oak = [mat('#c9a06a', { roughness: 0.6 }), mat('#bf955f', { roughness: 0.6 }), mat('#d1aa75', { roughness: 0.6 })];
    const dark = mat('#2a2622', { roughness: 1 });
    const slatH = H - 0.12 - lo;
    const panel = (len, place) => {
      const n = Math.floor(len / 0.135);
      const start = -((n - 1) * 0.135) / 2;
      const backing = new THREE.Mesh(new THREE.BoxGeometry(len, slatH, 0.025), dark);
      backing.position.set(0, lo + slatH / 2, 0.0125);
      const grp = new THREE.Group();
      grp.add(backing);
      for (let i = 0; i < n; i++) {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(0.085, slatH, 0.05), oak[(i * 7) % 3]);
        sl.position.set(start + i * 0.135, lo + slatH / 2, 0.05);
        grp.add(sl);
      }
      place(grp);
      g.add(grp);
    };
    panel(W - 0.04, (p) => p.position.set(0, 0, -D / 2 + 0.01));
    for (const sx of [-1, 1]) {
      panel(D - 0.45, (p) => {
        p.rotation.y = -sx * Math.PI / 2;
        p.position.set(sx * (W / 2 - 0.01), 0, -0.2);
      });
    }
    // Floating desk shelf.
    const shelfD = 1.45;
    box(g, W - 0.04, 0.26, shelfD, '#f2f1ec', 0, 3.0, -D / 2 + 0.1 + shelfD / 2, { roughness: 0.6 });
    box(g, W - 0.1, 0.02, shelfD - 0.08, '#8e8b85', 0, 3.26, -D / 2 + 0.1 + shelfD / 2, { roughness: 1 });
    const lampX = -W / 2 + 0.45;
    const lz = -D / 2 + 0.45;
    cyl(g, 0.08, 0.1, 0.12, '#e8c534', lampX, 3.28, lz, 14, { roughness: 0.5 });
    cyl(g, 0.13, 0.13, 0.26, '#f0cf3c', lampX, 3.4, lz, 18, { roughness: 0.5, emissive: '#7a5a10', emissiveIntensity: 0.25 });
    box(g, 0.95, 0.07, 0.2, '#ecebe6', 0.15, 3.28, lz);
    for (let i = 0; i < 4; i++) box(g, 0.08, 0.01, 0.06, '#9a9894', -0.2 + i * 0.22, 3.35, lz);
    // Ceiling spot and vent.
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 14), mat('#141414', { roughness: 0.5 }));
    can.rotation.x = 0.9;
    can.position.set(W / 2 - 0.5, H - 0.32, D / 2 - 1.0);
    g.add(can);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.08, 14), mat('#fff3d6', { emissive: '#ffd58a', emissiveIntensity: 1.6 }));
    lens.position.set(W / 2 - 0.5, H - 0.42, D / 2 - 1.12);
    lens.rotation.x = 0.9 - Math.PI / 2 + Math.PI;
    g.add(lens);
    box(g, 0.9, 0.03, 0.9, '#eceae4', -0.3, H - 0.15, D / 2 - 1.4);
    for (let i = 0; i < 4; i++) box(g, 0.8, 0.02, 0.04, '#bcb9b2', -0.3, H - 0.17, D / 2 - 1.75 + i * 0.22);
    // Warm pool of light from the spot on the back slats (painted, no real light).
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55, toneMapped: false }));
    glow.position.set(W / 2 - 0.9, H - 2.1, -D / 2 + 0.095);
    g.add(glow);
    // Bar stool tucked at the desk.
    const stool = B.barstool({});
    stool.position.set(0.15, 0, -D / 2 + 1.95);
    stool.rotation.y = Math.PI + 0.35;
    g.add(stool);
    return g;
  },

  // Live-edge wood slab console (behind the Edit Suite sofa): an irregular
  // slab with a bark edge on black steel U-legs. Long axis along local x.
  liveedge(f) {
    const g = new THREE.Group();
    const L = f.w;
    const D = f.d;
    const h = f.h || 2.65;
    const shape = new THREE.Shape();
    const N = 24;
    const edge = (t, side) => (D / 2) * (0.86 + 0.14 * Math.sin(t * 9.1 + side * 2) + 0.06 * Math.sin(t * 23 + side));
    shape.moveTo(-L / 2, -edge(0, -1));
    for (let i = 0; i <= N; i++) shape.lineTo(-L / 2 + (L * i) / N, -edge(i / N, -1));
    for (let i = N; i >= 0; i--) shape.lineTo(-L / 2 + (L * i) / N, edge(i / N, 1));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.15, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
    geo.rotateX(Math.PI / 2);
    const slab = new THREE.Mesh(geo, mat('#93623d', { roughness: 0.45 }));
    slab.position.y = h;
    g.add(slab);
    // Darker bark band under the top along the long edges.
    const bark = mat('#3f2a1a', { roughness: 0.9 });
    for (const s of [-1, 1]) box(g, L * 0.96, 0.08, 0.06, bark, 0, h - 0.2, s * (D / 2 - 0.08));
    const steel = mat('#151515', { roughness: 0.5, metalness: 0.4 });
    for (const sx of [-1, 1]) {
      const x = sx * (L / 2 - 0.6);
      for (const sz of [-1, 1]) box(g, 0.1, h - 0.17, 0.1, steel, x, 0, sz * (D / 2 - 0.25));
      box(g, 0.1, 0.1, D - 0.4, steel, x, 0, 0);
      box(g, 0.1, 0.1, D - 0.4, steel, x, h - 0.27, 0);
    }
    return g;
  },

  // Lift-top coffee table: mango-wood box on a black frame, with the props
  // from the photos (pencil cup, polaroid, a boxed set of books, magazines).
  lifttable(f) {
    const g = new THREE.Group();
    const W = f.w;
    const D = f.d;
    const h = f.h || 1.55;
    const wood = mat('#c49a62', { roughness: 0.6 });
    const steel = mat('#151515', { roughness: 0.5, metalness: 0.4 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.07, h - 0.6, 0.07, steel, sx * (W / 2 - 0.06), 0, sz * (D / 2 - 0.06));
    for (const sz of [-1, 1]) box(g, W - 0.1, 0.06, 0.06, steel, 0, 0.12, sz * (D / 2 - 0.06));
    box(g, W - 0.1, 0.06, D - 0.1, '#b38a55', 0, 0.12, 0);
    box(g, W, 0.62, D, '#b38a55', 0, h - 0.62, 0, { roughness: 0.6 });
    box(g, W + 0.02, 0.1, D * 0.55 - 0.02, wood, 0, h - 0.08, -D * 0.22);
    box(g, W + 0.02, 0.1, D * 0.45 - 0.02, wood, 0, h - 0.07, D * 0.275);
    const top = h + 0.03;
    cyl(g, 0.12, 0.11, 0.3, '#e8e6e0', W * 0.25, top, D * 0.35, 12, { roughness: 0.3, transparent: true, opacity: 0.7 });
    for (let i = 0; i < 7; i++) {
      const p = tubeTo(g, [W * 0.25 + Math.cos(i) * 0.05, top + 0.1, D * 0.35 + Math.sin(i) * 0.05], [W * 0.25 + Math.cos(i) * 0.09, top + 0.62, D * 0.35 + Math.sin(i) * 0.09], 0.012, i % 2 ? '#e0313b' : '#f07090', 5);
      p.castShadow = false;
    }
    box(g, 0.45, 0.42, 0.42, '#f2efe6', -W * 0.2, top, -D * 0.32);
    for (let i = 0; i < 6; i++) box(g, 0.05, 0.36, 0.03, ['#3a3a3a', '#c7a36b', '#5c7a8c'][i % 3], -W * 0.2 - 0.15 + i * 0.06, top + 0.03, -D * 0.32 + 0.21);
    const pol = box(g, 0.32, 0.4, 0.03, '#f6f6f2', -W * 0.15, top, -D * 0.08);
    pol.rotation.x = -0.25;
    box(g, 0.24, 0.24, 0.035, '#5d7d9a', -W * 0.15, top + 0.1, -D * 0.08 + 0.01).rotation.x = -0.25;
    box(g, 0.7, 0.03, 0.55, '#24272c', W * 0.18, top, -D * 0.05).rotation.y = 0.2;
    box(g, 0.6, 0.03, 0.5, '#d9d4c8', W * 0.12, top + 0.03, D * 0.1).rotation.y = -0.15;
    return g;
  },

  // Edit desk (SW corner): an oak drawer cube on black legs with a big
  // monitor, a Mac Studio, a boom-arm podcast mic, keyboard, tablet, a purple
  // ball and a few books. Vintage suitcases and a road case sit beside it.
  // Front (where the editor sits) faces +z.
  editdesk(f) {
    const g = new THREE.Group();
    const W = f.w;
    const D = f.d;
    const h = 2.55;
    const oak = mat('#c79b62', { roughness: 0.55 });
    const steel = mat('#151515', { roughness: 0.5, metalness: 0.4 });
    for (const sx of [-1, 1]) {
      box(g, 0.1, 1.0, 0.1, steel, sx * (W / 2 - 0.25), 0, D / 2 - 0.25);
      box(g, 0.1, 1.0, 0.1, steel, sx * (W / 2 - 0.25), 0, -D / 2 + 0.25);
      box(g, 0.1, 0.1, D - 0.4, steel, sx * (W / 2 - 0.25), 0, 0);
    }
    box(g, W, h - 1.07, D, oak, 0, 1.0, 0);
    for (const sx of [-1, 1]) {
      box(g, W / 2 - 0.15, 0.55, 0.03, '#b88c55', sx * (W / 4), 1.65, D / 2 + 0.005);
      box(g, 0.4, 0.04, 0.04, '#5a4430', sx * (W / 4), 1.95, D / 2 + 0.03);
    }
    box(g, W + 0.04, 0.06, D + 0.04, '#b88c55', 0, h - 0.06, 0);
    const blk = mat('#141414', { roughness: 0.4 });
    // Monitor on a stand, facing the chair.
    box(g, 0.3, 0.05, 0.35, '#222', 0, h, -0.35);
    box(g, 0.08, 0.7, 0.08, '#222', 0, h, -0.45);
    box(g, 2.0, 1.2, 0.08, blk, 0, h + 0.55, -0.42);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.1), mat('#1d2530', { emissive: '#15324a', emissiveIntensity: 0.5, roughness: 0.2 }));
    scr.position.set(0, h + 1.15, -0.37);
    g.add(scr);
    box(g, 0.6, 0.3, 0.6, '#d0d2d4', -W / 2 + 0.55, h, -0.4, { metalness: 0.6, roughness: 0.35 });
    box(g, 1.3, 0.04, 0.45, '#1c1c1c', 0.1, h, 0.45);
    box(g, 0.8, 0.02, 0.55, '#2a2a2a', -0.95, h, 0.35);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), mat('#7a2fc4', { roughness: 0.35 }));
    ball.position.set(0.95, h + 0.17, 0.1);
    g.add(ball);
    for (let i = 0; i < 4; i++) box(g, 0.08, 0.5, 0.36, ['#3a6fb0', '#2bb39a', '#e0a020', '#ece6d6'][i], 0.6 + i * 0.09, h, -0.3);
    // Boom-arm podcast mic clamped to the left side.
    tubeTo(g, [-W / 2 + 0.15, h, -0.5], [-W / 2 + 0.2, h + 1.1, -0.2], 0.03, blk, 6);
    tubeTo(g, [-W / 2 + 0.2, h + 1.1, -0.2], [-W / 2 + 0.75, h + 0.9, 0.35], 0.03, blk, 6);
    const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.45, 12), blk);
    mic.rotation.x = 1.2;
    mic.position.set(-W / 2 + 0.85, h + 0.78, 0.45);
    g.add(mic);
    // Luggage beside the desk: two vintage suitcases and a black road case.
    const sx = W / 2 + 0.6;
    box(g, 1.0, 1.7, 1.9, '#2b2420', sx, 0, -0.1, { roughness: 0.7 });
    box(g, 1.1, 0.75, 1.6, '#5a3a25', sx + 0.05, 1.7, -0.1, { roughness: 0.7 });
    for (const z of [-0.6, 0.4]) box(g, 1.12, 0.06, 0.08, '#c9a25a', sx + 0.05, 2.0, z, { metalness: 0.6 });
    box(g, 1.3, 1.1, 1.6, '#111', -W / 2 + 0.7, 0, -D / 2 - 0.9, { roughness: 0.5 });
    return g;
  },

  // Old narrow wooden console TV (big-table wall photo), refitted with a
  // modern screen (the screen picture itself is wall decor placed in front of
  // the bezel). Woven speaker grilles either side, two knobs below, splayed
  // legs. Front faces +z.
  tvconsole(f) {
    const g = new THREE.Group();
    const W = f.w;
    const D = f.d;
    const H = f.h || 3.0;
    const legH = 0.75;
    const wood = mat('#5a3a22', { roughness: 0.5 });
    const dark = mat('#3a2616', { roughness: 0.55 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      tubeTo(g, [sx * (W / 2 - 0.35), legH, sz * (D / 2 - 0.3)], [sx * (W / 2 - 0.2), 0, sz * (D / 2 - 0.15)], 0.05, mat('#c9b48e', { roughness: 0.5 }), 8);
    }
    box(g, W, H - legH, D, wood, 0, legH, 0);
    box(g, W + 0.06, 0.08, D + 0.06, dark, 0, H - 0.06, 0);
    const front = D / 2 + 0.005;
    const grille = mat('#4a3626', { roughness: 0.95 });
    for (const sx of [-1, 1]) {
      const gr = box(g, W * 0.17, (H - legH) * 0.78, 0.02, grille, sx * W * 0.38, legH + 0.22, front);
      for (let i = 0; i < 14; i++) box(g, W * 0.15, 0.015, 0.025, '#2d1f15', sx * W * 0.38, legH + 0.3 + i * 0.11, front + 0.01);
      gr.castShadow = false;
    }
    // Screen bezel; the lit screen picture sits just in front of it.
    box(g, W * 0.56, (H - legH) * 0.55, 0.06, '#1a120c', 0, legH + (H - legH) * 0.32, front);
    box(g, W * 0.56, 0.35, 0.03, dark, 0, legH + 0.08, front + 0.01);
    for (const sx of [-1, 1]) {
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 14), mat('#2a2a2a', { metalness: 0.5, roughness: 0.4 }));
      k.rotation.x = Math.PI / 2;
      k.position.set(sx * 0.12, legH + 0.25, front + 0.04);
      g.add(k);
    }
    return g;
  },

  // Birch stacking chair with a perforated moulded seat and back on chrome
  // legs (the chairs at the narrow wall table).
  perfchair(f) {
    const g = new THREE.Group();
    const birch = mat(f.c || '#c9a66e', { roughness: 0.55 });
    const holes = mat('#3b2c1e', { roughness: 0.9 });
    const chrome = mat('#c8c8c8', { metalness: 0.85, roughness: 0.3 });
    const seatY = f.h || 2.25;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) tubeTo(g, [sx * 0.55, 0, sz * 0.55], [sx * 0.45, seatY - 0.05, sz * 0.42], 0.035, chrome, 6);
    tubeTo(g, [-0.55, 0.65, 0.55], [0.55, 0.65, 0.55], 0.025, chrome, 6);
    const seat = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.08, 1.1, 2, 0.04), birch);
    seat.position.set(0, seatY, 0);
    g.add(seat);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 1.05, 18, 1, true, Math.PI - 0.42, 0.84), mat(f.c || '#c9a66e', { roughness: 0.55, side: THREE.DoubleSide }));
    back.position.set(0, seatY + 0.85, 0.88);
    back.rotation.x = -0.1;
    g.add(back);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const h = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), holes);
      const a = Math.PI + (c - 1) * 0.24;
      h.position.set(Math.sin(a) * 1.395, seatY + 0.55 + r * 0.25, 0.88 + Math.cos(a) * 1.395 + 0.005);
      h.rotation.y = a;
      g.add(h);
    }
    for (const sx of [-1, 1]) tubeTo(g, [sx * 0.42, seatY, -0.4], [sx * 0.42, seatY + 0.5, -0.52], 0.03, chrome, 6);
    return g;
  },

  // The production-floor divider: two pairs of back-to-back cherry bookcases
  // with a tall black pedestal at each end. Long axis along local x; the
  // merchandise faces -z (the lounge side), books and cameras face +z.
  divider(f) {
    const g = new THREE.Group();
    const caseW = (f.w - 2 * 1.4) / 2;
    const d = 1.3;
    const h = f.h || 5.6;
    for (const i of [0, 1]) {
      const x = -f.w / 2 + 1.4 + caseW * (i + 0.5);
      cherryCase(g, x, -d / 2, caseW, d, h, 'merch', true);
      cherryCase(g, x, d / 2, caseW, d, h, 'stuff', false);
    }
    for (const sx of [-1, 1]) box(g, 1.3, 3.6, 2.4, '#1b1b1d', sx * (f.w / 2 - 0.7), 0, 0, { roughness: 0.6 });
    return g;
  },

  // White drawer island with a butcher-block top (the entrance desk), with a
  // pink "Flower Power" show card standing on it. Front faces +z.
  island(f) {
    const g = new THREE.Group();
    const W = f.w;
    const D = f.d;
    const H = f.h || 3.1;
    box(g, W, H - 0.15, D, '#f4f3ef', 0, 0, 0, { roughness: 0.5 });
    box(g, W + 0.06, 0.15, D + 0.06, '#b5773e', 0, H - 0.15, 0, { roughness: 0.45 });
    const cols = 2;
    const rows = 3;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const dx = -W / 2 + (W / cols) * (c + 0.5);
      const dy = 0.15 + ((H - 0.4) / rows) * r;
      box(g, W / cols - 0.08, (H - 0.4) / rows - 0.06, 0.03, '#fbfaf7', dx, dy, D / 2 + 0.01, { roughness: 0.5 });
      box(g, W / cols * 0.5, 0.05, 0.05, '#151515', dx, dy + (H - 0.4) / rows - 0.25, D / 2 + 0.04);
    }
    if (f.sign) {
      box(g, 1.5, 1.9, 0.06, '#e2556b', -W / 2 + 0.9, H, -D / 2 + 0.35);
      const fl = new THREE.Mesh(new THREE.CircleGeometry(0.45, 5), mat('#f6c7cf'));
      fl.position.set(-W / 2 + 0.9, H + 0.85, -D / 2 + 0.39);
      g.add(fl);
      const ctr = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), mat('#e2556b'));
      ctr.position.set(-W / 2 + 0.9, H + 0.85, -D / 2 + 0.4);
      g.add(ctr);
    }
    return g;
  },

  // Open cherry bookcase (beside the entrance desk). Front faces +z.
  openshelf(f) {
    const g = new THREE.Group();
    const cherry = mat('#9a5a32', { roughness: 0.5 });
    const W = f.w;
    const D = f.d;
    const H = f.h;
    for (const sx of [-1, 1]) box(g, 0.08, H - 0.08, D - 0.02, cherry, sx * (W / 2 - 0.04), 0, 0);
    box(g, W, 0.08, D - 0.03, cherry, 0, H - 0.08, 0.015);
    box(g, W - 0.16, H - 0.1, 0.04, '#8a4e2a', 0, 0, -D / 2 + 0.02);
    for (let i = 0; i < 4; i++) box(g, W - 0.16, 0.06, D - 0.05, cherry, 0, 0.1 + (i * (H - 0.3)) / 3, 0);
    box(g, 1.2, 0.06, 0.5, '#1a1a1a', -0.6, 0.1 + (H - 0.3) / 3 + 0.06, 0.1);
    for (let k = 0; k < 3; k++) box(g, 0.8, 0.05, 0.6, ['#e9e6df', '#d23a3a', '#2b5f8a'][k], 0.5, 0.1 + (2 * (H - 0.3)) / 3 + 0.06 + k * 0.05, 0);
    return g;
  },

  // Mid-century lounge chair: walnut frame with flat arms and a seat and
  // back cushion. Front faces +z.
  loungechair(f) {
    const g = new THREE.Group();
    const wood = mat('#6b3f24', { roughness: 0.5 });
    const cush = f.c || '#b9bcbf';
    for (const sx of [-1, 1]) {
      tubeTo(g, [sx * 0.95, 0, 0.75], [sx * 0.95, 1.95, 0.6], 0.06, wood, 6);
      tubeTo(g, [sx * 0.95, 0, -0.8], [sx * 0.95, 1.55, -0.6], 0.06, wood, 6);
      box(g, 0.18, 0.08, 1.9, wood, sx * 0.95, 1.95, -0.05);
      tubeTo(g, [sx * 0.95, 1.95, -0.95], [sx * 0.9, 2.9, -1.25], 0.06, wood, 6);
    }
    box(g, 1.7, 0.1, 1.5, wood, 0, 1.0, 0);
    const seat = new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.45, 1.6, 3, 0.12), mat(cush, { roughness: 0.9 }));
    seat.position.set(0, 1.32, 0.05);
    g.add(seat);
    const back = new THREE.Mesh(new RoundedBoxGeometry(1.7, 1.6, 0.4, 3, 0.12), mat(cush, { roughness: 0.9 }));
    back.position.set(0, 2.2, -0.85);
    back.rotation.x = -0.28;
    g.add(back);
    return g;
  },

  // Butcher-block electric standing desk on a black frame with casters and a
  // big black monitor (or two). Sitter on the +z side.
  standdesk(f) {
    const g = new THREE.Group();
    const W = f.w;
    const D = f.d;
    const h = f.h || 2.5;
    const blk = mat('#1b1b1d', { roughness: 0.5 });
    box(g, W, 0.1, D, f.c || '#d9b07a', 0, h - 0.1, 0, { roughness: 0.5 });
    for (const sx of [-1, 1]) {
      box(g, 0.18, h - 0.1, 0.18, blk, sx * (W / 2 - 0.4), 0, 0);
      box(g, 0.14, 0.1, D - 0.2, blk, sx * (W / 2 - 0.4), 0.15, 0);
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), blk);
        w.position.set(sx * (W / 2 - 0.4), 0.07, sz * (D / 2 - 0.15));
        g.add(w);
      }
    }
    box(g, W - 0.8, 0.12, 0.12, blk, 0, h - 0.3, -D / 4);
    const screens = f.screens ?? 1;
    for (let i = 0; i < screens; i++) {
      const x = screens === 1 ? 0 : (i - (screens - 1) / 2) * 1.9;
      box(g, 0.45, 0.04, 0.35, '#2a2a2a', x, h, -D / 4);
      box(g, 0.1, 0.75, 0.08, '#2a2a2a', x, h, -D / 4 - 0.05);
      box(g, 1.85, 1.1, 0.08, '#111', x, h + 0.55, -D / 4);
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.0), mat('#1a2332', { emissive: '#16263a', emissiveIntensity: 0.6, roughness: 0.2 }));
      sc.position.set(x, h + 1.1, -D / 4 + 0.05);
      g.add(sc);
    }
    box(g, 1.2, 0.04, 0.4, '#2a2a2a', 0, h, D / 6);
    if (f.lamp) {
      cyl(g, 0.12, 0.14, 0.03, '#c8c8c8', W / 2 - 0.5, h, -D / 4, 12, { metalness: 0.7 });
      cyl(g, 0.02, 0.02, 0.6, '#c8c8c8', W / 2 - 0.5, h, -D / 4, 6, { metalness: 0.7 });
      cyl(g, 0.2, 0.12, 0.15, '#d9dde2', W / 2 - 0.5, h + 0.6, -D / 4, 14, { transparent: true, opacity: 0.6 });
    }
    return g;
  },

  // Tall black free-standing arched floor mirror, leaning back a little on
  // two legs that prop off the back of the frame to the floor. The frame
  // stands at local +z, the leg feet at -z; front faces +z.
  archmirror(f) {
    const g = new THREE.Group();
    const W = f.w || 2.4;
    const H = f.h || 6.2;
    const tilt = 0.14;
    const lean = new THREE.Group();
    lean.rotation.x = -tilt;
    lean.position.z = 0.55;
    g.add(lean);
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, 0);
    shape.lineTo(W / 2, 0);
    shape.lineTo(W / 2, H - W / 2);
    shape.absarc(0, H - W / 2, W / 2, 0, Math.PI, false);
    shape.lineTo(-W / 2, 0);
    const black = mat('#121212', { roughness: 0.4 });
    const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false, curveSegments: 24 }), black);
    frame.position.z = -0.08;
    lean.add(frame);
    const inner = new THREE.Shape();
    const iw = W - 0.18;
    inner.moveTo(-iw / 2, 0.09);
    inner.lineTo(iw / 2, 0.09);
    inner.lineTo(iw / 2, H - W / 2);
    inner.absarc(0, H - W / 2, iw / 2, 0, Math.PI, false);
    inner.lineTo(-iw / 2, 0.09);
    const glass = new THREE.Mesh(new THREE.ShapeGeometry(inner, 24), mat('#dfe6ea', { metalness: 0.2, roughness: 0.08, emissive: '#8f9aa3', emissiveIntensity: 0.35 }));
    glass.position.z = 0.005;
    lean.add(glass);
    // Two legs hinged high on the back of the frame, propped to the floor.
    const hingeY = H * 0.62;
    for (const sx of [-1, 1]) {
      const top = [sx * W * 0.3, hingeY * Math.cos(tilt), 0.55 - 0.1 - hingeY * Math.sin(tilt)];
      tubeTo(g, top, [sx * W * 0.34, 0, -0.6], 0.035, black, 6);
      box(g, 0.12, 0.05, 0.2, '#121212', sx * W * 0.34, 0, -0.6);
    }
    return g;
  },

  // Little storage area behind the arched mirror (east wall, south end): a
  // floor over the stairwell's bottom landing, a wall closing it off from
  // the stairwell, and film gear on wire shelving. Local x = world x (width),
  // local z = world z (depth); the doorway is on the -x side.
  storagenook(f) {
    const g = new THREE.Group();
    const W = f.w;
    const D = f.d;
    box(g, W, 0.5, D, '#bdbab3', 0, -0.5, 0, { roughness: 0.8 });
    box(g, W, 15.5, 0.3, '#ece8e1', 0, -0.5, -D / 2 - 0.15);
    // Wire shelving unit against the back (east) wall with boxes and cases.
    const wire = mat('#b9bcbf', { metalness: 0.7, roughness: 0.4 });
    const sx = W / 2 - 0.9;
    for (const dz of [-1.6, 1.6]) for (const dx of [-0.7, 0.7]) cyl(g, 0.04, 0.04, 6.2, wire, sx + dx, 0, dz, 6);
    for (const y of [0.3, 1.9, 3.5, 5.1]) box(g, 1.5, 0.05, 3.3, wire, sx, y, 0);
    let seed = 9;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const y of [0.35, 1.95, 3.55, 5.15]) {
      for (let k = 0; k < 3; k++) {
        const h = 0.6 + r() * 0.7;
        const c = ['#b5895a', '#141414', '#c49a68', '#2a2a2a', '#9a6a3e'][Math.floor(r() * 5)];
        box(g, 1.2, h, 0.9, c, sx, y, -1.1 + k * 1.1);
      }
    }
    // C-stands and a light stand with a softbox.
    const blk = mat('#1a1a1a', { roughness: 0.5, metalness: 0.3 });
    for (const [x, z] of [[-0.6, -1.4], [0.1, -1.8]]) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        tubeTo(g, [x, 0, z], [x + Math.cos(a) * 0.7, 0.05, z + Math.sin(a) * 0.7], 0.03, wire, 5);
      }
      tubeTo(g, [x, 0, z], [x, 6.5, z], 0.035, wire, 6);
      tubeTo(g, [x, 6.0, z], [x + 1.4, 6.3, z + 0.4], 0.025, wire, 5);
    }
    tubeTo(g, [-0.3, 0, 1.4], [-0.3, 5.8, 1.4], 0.04, blk, 6);
    const soft = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.9, 1.0, 8), mat('#111', { roughness: 0.8 }));
    soft.rotation.z = Math.PI / 2;
    soft.position.set(-0.8, 5.9, 1.4);
    g.add(soft);
    // Rolled paper backdrop leaning in the corner and a step ladder.
    tubeTo(g, [-W / 2 + 0.7, 0, D / 2 - 0.5], [-W / 2 + 1.0, 7.5, D / 2 - 0.4], 0.22, mat('#e9e4d8', { roughness: 0.9 }), 12);
    for (const dx of [-0.5, 0.5]) tubeTo(g, [0.9 + dx, 0, 1.9], [0.9 + dx * 0.6, 4.5, 2.2], 0.04, wire, 5);
    for (let i = 1; i < 5; i++) box(g, 0.9, 0.05, 0.25, wire, 0.9, i * 0.9, 1.95 + i * 0.06);
    // A bare bulb so it isn't pitch black back there.
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), mat('#fff3d6', { emissive: '#ffe1a8', emissiveIntensity: 1.6 }));
    bulb.position.set(0, 9.0, 0);
    g.add(bulb);
    cyl(g, 0.015, 0.015, 6, '#111', 0, 9.1, 0, 4);
    return g;
  },

  // Black metal-mesh media console with a wood top.
  console(f) {
    const g = new THREE.Group();
    box(g, f.w, f.h - 0.12, f.d, '#151515', 0, 0, 0, { metalness: 0.4, roughness: 0.6 });
    box(g, f.w + 0.05, 0.12, f.d + 0.05, '#6b3f22', 0, f.h - 0.12, 0);
    for (let i = 0; i < 3; i++) box(g, f.w / 3 - 0.2, f.h - 0.5, 0.02, '#2a2a2a', -f.w / 3 + (f.w / 3) * i, 0.3, f.d / 2 + 0.01);
    box(g, 1.0, 0.2, 0.3, '#888', 0.4, f.h, 0); // conference camera
    return g;
  },

  // White studio monitor on a black stand.
  speaker() {
    const g = new THREE.Group();
    box(g, 0.9, 0.08, 0.9, '#111');
    box(g, 0.2, 2.4, 0.2, '#111', 0, 0.08, 0);
    box(g, 0.8, 1.2, 0.9, '#f2f0ea', 0, 2.48, 0);
    const cone = new THREE.Mesh(new THREE.CircleGeometry(0.28, 20), mat('#1a1a1a'));
    cone.position.set(0, 2.9, 0.46);
    g.add(cone);
    return g;
  },

  // Two Fender-style amps stacked on a cab (black tolex, silver-sparkle grille
  // cloth, chrome control panel, white logo), with a red Telecaster on a
  // stand in front. Front faces +z.
  amp() {
    const g = new THREE.Group();
    const tolex = mat('#1a1918', { roughness: 0.75 });
    const grille = mat('#b9b7b0', { roughness: 0.8 });
    const chrome = mat('#cfcfcf', { metalness: 0.8, roughness: 0.3 });
    const amp1 = (y, w, h, d) => {
      box(g, w, h, d, tolex, 0, y, 0);
      box(g, w - 0.24, h * 0.6, 0.02, grille, 0, y + 0.08, d / 2 + 0.005);
      box(g, w - 0.2, 0.22, 0.02, chrome, 0, y + h - 0.32, d / 2 + 0.005);
      for (let i = 0; i < 8; i++) cyl(g, 0.035, 0.035, 0.04, '#151515', -w / 2 + 0.35 + i * ((w - 0.7) / 7), y + h - 0.24, d / 2 + 0.02, 8).rotation.x = Math.PI / 2;
      box(g, 0.35, 0.08, 0.02, '#f2f2f2', -w / 2 + 0.45, y + h * 0.55, d / 2 + 0.012);
      box(g, 0.5, 0.06, 0.12, '#151515', 0, y + h, 0);
    };
    amp1(0, 2.1, 1.45, 1.0);
    amp1(1.45, 2.0, 0.95, 0.9);
    box(g, 0.9, 0.3, 0.5, '#111', 0.5, 2.45, 0);
    // Red Telecaster on a stand.
    const tg = new THREE.Group();
    tg.position.set(-0.45, 0, 0.95);
    tg.rotation.x = -0.18;
    g.add(tg);
    const red = mat('#b3201a', { roughness: 0.3 });
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.95, 1.2, 0.15, 3, 0.2), red);
    body.position.set(0, 0.95, 0);
    tg.add(body);
    box(tg, 0.6, 0.5, 0.02, '#f4f2ea', 0.05, 0.85, 0.08);
    box(tg, 0.14, 1.55, 0.07, '#d9b072', 0, 1.55, 0.02);
    box(tg, 0.2, 0.32, 0.06, '#d9b072', 0.03, 3.1, 0.02);
    box(tg, 0.36, 0.06, 0.04, '#cfcfcf', 0, 0.7, 0.09);
    for (const sx of [-1, 1]) tubeTo(g, [-0.45 + sx * 0.3, 0, 1.25], [-0.45, 0.55, 1.05], 0.025, '#151515', 5);
    tubeTo(g, [-0.45, 0, 0.75], [-0.45, 0.55, 1.05], 0.025, '#151515', 5);
    return g;
  },

  popcorn() {
    const g = new THREE.Group();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.08, 2.4, 0.08, '#d22', sx * 0.6, 0, sz * 0.45);
    box(g, 1.4, 0.1, 1.1, '#c11', 0, 2.4, 0);
    box(g, 1.4, 1.5, 1.1, '#e8e0c8', 0, 2.5, 0, { transparent: true, opacity: 0.5 });
    box(g, 1.5, 0.3, 1.2, '#c11', 0, 4.0, 0);
    return g;
  },

  minifridge() {
    const g = new THREE.Group();
    box(g, 1.6, 2.7, 1.6, '#9ea3a8', 0, 0, 0, { metalness: 0.6, roughness: 0.3 });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.2), mat('#1f3a44', { emissive: '#28505c', emissiveIntensity: 0.5 }));
    glass.position.set(0, 1.4, 0.83);
    g.add(glass);
    return g;
  },

  // Black electric moto-style bike from the back hall photos: fat knobby
  // tires on spoked rims, a long bench seat over a battery box, inverted
  // fork, twin rear coil shocks, pedals and a round headlight. Front is +x.
  motorcycle() {
    const g = new THREE.Group();
    const black = mat('#161616', { roughness: 0.55, metalness: 0.3 });
    const satin = mat('#2a2a2c', { roughness: 0.4, metalness: 0.6 });
    const steel = mat('#9a9ea3', { roughness: 0.3, metalness: 0.9 });
    const rubber = mat('#121212', { roughness: 0.95 });
    const R = 0.98; // outer tire radius (20 x 4 in. tires)
    const front = [1.38, R];
    const rear = [-1.38, R];
    const wheel = ([x, y], disc) => {
      const w = new THREE.Group();
      w.position.set(x, y, 0);
      g.add(w);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(R - 0.17, 0.17, 14, 48), rubber);
      tire.scale.z = 1.15;
      w.add(tire);
      // Knobby tread: two staggered rows of blocks around the tire.
      const knob = new THREE.BoxGeometry(0.1, 0.07, 0.11);
      for (let k = 0; k < 36; k++) {
        const a = (k / 36) * Math.PI * 2;
        for (const side of [-1, 1]) {
          const m = new THREE.Mesh(knob, rubber);
          const aa = a + (side > 0 ? Math.PI / 36 : 0);
          m.position.set(Math.cos(aa) * (R - 0.01), Math.sin(aa) * (R - 0.01), side * 0.09);
          m.rotation.z = aa + Math.PI / 2;
          w.add(m);
        }
      }
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.33, 0.035, 8, 48), black);
      rim.scale.z = 3.5;
      w.add(rim);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 16), satin);
      hub.rotation.x = Math.PI / 2;
      w.add(hub);
      // Laced spokes, alternating sides of the hub.
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const side = k % 2 ? 1 : -1;
        tubeTo(w, [0, 0, side * 0.14], [Math.cos(a + 0.25 * side) * (R - 0.36), Math.sin(a + 0.25 * side) * (R - 0.36), side * 0.03], 0.008, steel, 4);
      }
      if (disc) {
        const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.015, 32), steel);
        rotor.rotation.x = Math.PI / 2;
        rotor.position.z = -0.2;
        w.add(rotor);
        box(w, 0.16, 0.12, 0.06, '#1c1c1c', 0.22, 0.1, -0.24);
      }
      // Axle nuts.
      for (const z of [-0.2, 0.2]) {
        const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6), steel);
        nut.rotation.x = Math.PI / 2;
        nut.position.z = z;
        w.add(nut);
      }
    };
    wheel(front, true);
    wheel(rear, true);

    // Steering head and inverted fork (thick upper legs, thin lowers).
    const head = [0.98, 2.62];
    const crown = [1.06, 2.35];
    for (const z of [-0.22, 0.22]) {
      tubeTo(g, [front[0], front[1], z], [front[0] - 0.11, front[1] + 0.7, z], 0.035, steel);
      tubeTo(g, [front[0] - 0.11, front[1] + 0.7, z], [head[0] + 0.03, head[1] + 0.1, z], 0.06, black);
    }
    box(g, 0.2, 0.08, 0.6, '#1c1c1c', crown[0] - 0.02, crown[1], 0);
    box(g, 0.2, 0.08, 0.6, '#1c1c1c', head[0] + 0.02, head[1] + 0.05, 0);
    tubeTo(g, [head[0] + 0.07, head[1] - 0.25, 0], [head[0] - 0.02, head[1] + 0.2, 0], 0.07, black);
    // Moto handlebar on risers, with grips and levers.
    const barY = head[1] + 0.48;
    for (const z of [-0.12, 0.12]) tubeTo(g, [head[0], head[1] + 0.15, z], [head[0] - 0.05, barY, z], 0.03, satin);
    const bar = new THREE.CatmullRomCurve3([
      new THREE.Vector3(head[0] - 0.25, barY + 0.08, -1.0),
      new THREE.Vector3(head[0] - 0.08, barY, -0.55),
      new THREE.Vector3(head[0] - 0.05, barY, 0),
      new THREE.Vector3(head[0] - 0.08, barY, 0.55),
      new THREE.Vector3(head[0] - 0.25, barY + 0.08, 1.0),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(bar, 24, 0.028, 8), satin));
    for (const z of [-1, 1]) {
      tubeTo(g, [head[0] - 0.24, barY + 0.08, z * 0.98], [head[0] - 0.28, barY + 0.09, z * 0.66], 0.045, rubber, 10);
      tubeTo(g, [head[0] - 0.12, barY + 0.03, z * 0.62], [head[0] + 0.05, barY - 0.02, z * 0.95], 0.012, steel, 4);
    }
    // Round headlight with a glowing lens, on a small bracket.
    const lampGeo = new THREE.CylinderGeometry(0.21, 0.17, 0.2, 24);
    const lamp = new THREE.Mesh(lampGeo, black);
    lamp.rotation.z = Math.PI / 2;
    lamp.position.set(head[0] + 0.24, head[1] - 0.05, 0);
    g.add(lamp);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.18, 24), mat('#f3f1e6', { emissive: '#fff6d8', emissiveIntensity: 0.35, roughness: 0.1 }));
    lens.rotation.y = Math.PI / 2;
    lens.position.set(head[0] + 0.345, head[1] - 0.05, 0);
    g.add(lens);

    // Frame: top tube under the seat and a down tube to the cradle.
    const seatBack = [-1.05, 2.42];
    const pivot = [-0.12, 1.12];
    const bb = [0.05, 0.95];
    for (const z of [-0.1, 0.1]) {
      tubeTo(g, [head[0], head[1] - 0.05, z * 0.5], [-0.3, 2.3, z], 0.055, black);
      tubeTo(g, [-0.3, 2.3, z], [seatBack[0], seatBack[1], z * 1.2], 0.045, black);
      tubeTo(g, [head[0] + 0.02, head[1] - 0.28, z * 0.5], [0.35, 1.0, z], 0.055, black);
      tubeTo(g, [0.35, 1.0, z], [pivot[0], pivot[1], z * 1.4], 0.05, black);
      tubeTo(g, [pivot[0], pivot[1], z * 1.4], [-0.3, 2.3, z], 0.05, black);
    }
    // Battery box between the tubes.
    const battery = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.72, 0.36, 3, 0.06), satin);
    battery.position.set(0.32, 1.72, 0);
    battery.rotation.z = -0.32;
    g.add(battery);
    box(g, 0.5, 0.04, 0.37, '#3a3a3c', 0.32, 1.9, 0).rotation.z = -0.32;
    // Long bench seat.
    const seat = new THREE.Mesh(new RoundedBoxGeometry(1.45, 0.24, 0.52, 4, 0.1), mat('#1d1a17', { roughness: 0.8 }));
    seat.position.set(-0.45, 2.52, 0);
    seat.rotation.z = 0.04;
    g.add(seat);
    box(g, 1.3, 0.05, 0.42, '#0e0e0e', -0.45, 2.36, 0);
    // Tail light.
    box(g, 0.08, 0.08, 0.22, '#5a0d0d', seatBack[0] - 0.12, seatBack[1] - 0.06, 0, { emissive: '#ff2a1a', emissiveIntensity: 0.4 });

    // Swingarm and twin coil-over shocks.
    for (const z of [-0.24, 0.24]) {
      tubeTo(g, [pivot[0], pivot[1], z * 0.6], [rear[0], rear[1], z], 0.045, black);
      const lo = [rear[0] + 0.28, rear[1] + 0.12, z];
      const hi = [seatBack[0] + 0.25, seatBack[1] - 0.1, z * 0.75];
      tubeTo(g, lo, hi, 0.03, steel);
      const dir = new THREE.Vector3(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      const len = dir.length();
      dir.normalize();
      const pts = [];
      for (let k = 0; k <= 80; k++) {
        const t = k / 80;
        const a = t * Math.PI * 2 * 8;
        pts.push(new THREE.Vector3(Math.cos(a) * 0.075, 0.15 * len + t * 0.6 * len, Math.sin(a) * 0.075));
      }
      const spring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.014, 5), mat('#c4c6c8', { metalness: 0.85, roughness: 0.3 }));
      spring.position.set(...lo);
      spring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      g.add(spring);
    }
    // Motor, crank, chainring, pedals and chain.
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 24), satin);
    motor.rotation.x = Math.PI / 2;
    motor.position.set(-0.05, 1.18, 0);
    g.add(motor);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 32), steel);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(bb[0], bb[1], -0.2);
    g.add(ring);
    for (const [s, z] of [[1, -0.24], [-1, 0.24]]) {
      const end = [bb[0] + s * 0.18, bb[1] - s * 0.48, z * 1.4];
      tubeTo(g, [bb[0], bb[1], z], end, 0.03, satin);
      box(g, 0.3, 0.05, 0.2, '#111', end[0], end[1] - 0.025, end[2] + (z > 0 ? 0.08 : -0.08));
    }
    for (const dy of [0.27, -0.27]) tubeTo(g, [bb[0], bb[1] + dy, -0.2], [rear[0], rear[1] + dy * 0.45, -0.2], 0.012, mat('#3a3a3a', { metalness: 0.7 }), 4);
    // Kickstand, out to the left and touching the floor.
    tubeTo(g, [-0.2, 1.0, 0.18], [-0.55, 0.02, 0.62], 0.03, black);
    // Built at real size; scaled to fit the back hall beside the restroom door.
    g.scale.setScalar(0.75);
    return g;
  },

  bicycle(f) {
    const g = new THREE.Group();
    const c = f.c || '#151515';
    for (const x of [-1.5, 1.5]) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.06, 6, 28), mat('#111'));
      tire.position.set(x, 1.2, 0);
      g.add(tire);
    }
    const bar = (x1, y1, x2, y2) => {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const m = box(g, len, 0.08, 0.08, c, (x1 + x2) / 2, (y1 + y2) / 2 - 0.04, 0);
      m.rotation.z = Math.atan2(y2 - y1, x2 - x1);
    };
    bar(-1.7, 1.2, 0, 1.2); bar(0, 1.2, 1.4, 2.6); bar(-0.6, 2.7, 1.4, 2.6); bar(-1.7, 1.2, -0.6, 2.7); bar(0, 1.2, -0.6, 2.7); bar(1.7, 1.2, 1.4, 2.6);
    box(g, 0.6, 0.1, 0.25, '#111', -0.7, 2.85, 0);
    box(g, 0.08, 0.08, 1.4, '#111', 1.4, 2.7, 0);
    return g;
  },

  toilet() {
    const g = new THREE.Group();
    const white = '#f4f4f2';
    box(g, 1.3, 1.3, 0.6, white, 0, 1.1, -0.55);
    cyl(g, 0.38, 0.3, 1.3, white, 0, 0, 0.15, 16);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 18), mat(white));
    seat.scale.z = 1.25;
    seat.position.set(0, 1.34, 0.2);
    g.add(seat);
    return g;
  },

  vanity(f) {
    const g = new THREE.Group();
    const front = f.style === 'rattan' ? '#c9a46a' : '#6b4426';
    // Cabinet, opened at the top for the integrated basin.
    box(g, 2.6, 2.0, 1.7, f.c, 0, 0.3, 0);
    holedBox(g, 2.6, 0.6, 1.7, f.c, 0, 2.3, 0, 0, 0.1, 1.48, 1.03);
    box(g, 2.4, 2.2, 0.03, front, 0, 0.5, 0.86);
    holedBox(g, 2.7, 0.15, 1.8, '#f2f2f0', 0, 2.9, 0, 0, 0.1, 1.4, 0.95, { roughness: 0.2 });
    basin(g, 0, 3.05, 0.1, 1.33, 0.88, 0.5, '#f2f2f0', { roughness: 0.2 });
    holedBox(g, 1.5, 0.02, 1.05, '#f7f7f5', 0, 3.055, 0.1, 0, 0, 1.33, 0.88, { roughness: 0.2 });
    cyl(g, 0.04, 0.04, 0.5, '#b89a5a', 0, 3.05, -0.55, 8, { metalness: 0.8, roughness: 0.3 });
    return g;
  },

  // Vertical wood-board TV wall with a wall-mounted TV (Edit Suite, on the diagonal wall).
  tvwall(f) {
    const g = new THREE.Group();
    const boards = 9;
    for (let i = 0; i < boards; i++) {
      const bw = f.w / boards;
      box(g, bw - 0.03, f.h, 0.06, i % 2 ? '#b0703a' : '#a8683a', -f.w / 2 + bw * (i + 0.5), 0, 0);
    }
    box(g, f.w + 0.2, 0.15, 0.1, '#7a4a28', 0, f.h, 0);
    for (const sx of [-1, 1]) box(g, 0.1, f.h, 0.1, '#7a4a28', sx * (f.w / 2 + 0.05), 0, 0);
    box(g, f.w * 0.82, 2.4, 0.12, '#0b0b0b', 0, 3.4, 0.1);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(f.w * 0.79, 2.25), mat('#14161c', { emissive: '#0e1016', emissiveIntensity: 1, roughness: 0.2 }));
    screen.position.set(0, 4.6, 0.17);
    g.add(screen);
    return g;
  },

  // Invisible anchor for the Surfs Up sign's warm glow (light added by the level).
  discoball(f) {
    const g = new THREE.Group();
    cyl(g, 0.02, 0.02, 15 - f.y, '#111', 0, 0.7, 0, 4);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 12), new THREE.MeshStandardMaterial({ color: '#d9dde2', metalness: 1, roughness: 0.15, flatShading: true }));
    ball.name = 'discoball';
    ball.userData.keep = true; // not merged: disco mode spins it
    g.add(ball);
    return g;
  },

  // Countertop gear from the kitchen photos.
  // Stainless undermount sink: a deep basin below the counter's cut-out, a
  // thin steel lip around it and a black gooseneck faucet.
  sink() {
    const g = new THREE.Group();
    const steel = { metalness: 0.6, roughness: 0.35 };
    // Basin sits just inside the counter's cut-out (no shared faces) and the
    // thin steel lip rests clearly above the counter top.
    basin(g, 0, 0, 0, 1.52, 1.02, 0.7, '#c4c8cb', steel);
    holedBox(g, 1.78, 0.025, 1.28, '#d4d7da', 0, 0.015, 0, 0, 0, 1.52, 1.02, steel);
    const arm = cyl(g, 0.05, 0.05, 1.1, '#151515', 0, 0.06, -0.7, 8, { metalness: 0.4, roughness: 0.4 });
    arm.castShadow = false;
    const spout = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 16, Math.PI), mat('#151515', { metalness: 0.4, roughness: 0.4 }));
    spout.position.set(0, 1.16, -0.42);
    spout.rotation.y = Math.PI / 2;
    g.add(spout);
    return g;
  },
  coffee() {
    const g = new THREE.Group();
    box(g, 0.8, 1.3, 0.9, '#1b1b1d', 0, 0, 0, { roughness: 0.4 });
    box(g, 0.5, 0.1, 0.5, '#7a7d80', 0.05, 0.05, 0.35, { metalness: 0.7 });
    cyl(g, 0.22, 0.25, 0.75, '#d9dcde', 1.0, 0, 0.05, 14, { metalness: 0.8, roughness: 0.25 });
    return g;
  },
  sodamaker() {
    const g = new THREE.Group();
    box(g, 0.75, 0.05, 1.1, '#f0efeb', 0, 0, 0);
    cyl(g, 0.24, 0.28, 1.6, '#151517', 0, 0.05, -0.15, 16, { roughness: 0.35 });
    box(g, 0.2, 0.5, 0.25, '#151517', 0, 1.0, 0.2);
    return g;
  },
  dishwasher(f) {
    const g = new THREE.Group();
    box(g, 2.0, 2.7, 0.06, '#a7abaf', 0, 0.15, 0, { metalness: 0.75, roughness: 0.3 });
    box(g, 1.6, 0.07, 0.08, '#6e7276', 0, 2.55, 0.05, { metalness: 0.8 });
    return g;
  },
  pantry(f) {
    const g = new THREE.Group();
    box(g, f.w, f.h, f.d, '#1d2228', 0, 0, 0, { roughness: 0.6 });
    box(g, 0.04, f.h - 0.4, 0.03, '#11151a', 0, 0.2, f.d / 2 + 0.01);
    for (const y of [3.2, 5.8]) box(g, 0.06, 0.6, 0.08, '#0b0b0b', 0.25, y, f.d / 2 + 0.05, { metalness: 0.6 });
    return g;
  },

  surfglow() {
    return new THREE.Group();
  },

  // Board-and-batten wainscoting on the lower wall (small offices).
  wainscot(f) {
    const g = new THREE.Group();
    const h = f.h || 3.1;
    box(g, f.w, h, 0.06, f.c);
    box(g, f.w, 0.12, 0.12, f.c, 0, h - 0.06, 0.03);
    const n = Math.max(1, Math.round(f.w / 2));
    for (let i = 0; i <= n; i++) box(g, 0.14, h - 0.1, 0.1, f.c, -f.w / 2 + 0.07 + ((f.w - 0.14) / n) * i, 0, 0.04);
    box(g, f.w, 0.3, 0.1, f.c, 0, 0, 0.04);
    return g;
  },

  nightstand(f) {
    const g = new THREE.Group();
    box(g, f.w, f.h - 0.3, f.d, '#b8823f', 0, 0.3, 0);
    box(g, f.w - 0.2, (f.h - 0.4) * 0.45, 0.03, '#d9c08e', 0, 0.45, f.d / 2 + 0.01); // rattan front
    box(g, f.w - 0.2, 0.05, 0.03, '#7a5326', 0, f.h * 0.62, f.d / 2 + 0.02);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.1, 0.3, 0.1, '#6b4520', sx * (f.w / 2 - 0.12), 0, sz * (f.d / 2 - 0.12));
    return g;
  },

  desklamp() {
    const g = new THREE.Group();
    cyl(g, 0.22, 0.25, 0.05, '#111', 0, 0, 0, 16);
    cyl(g, 0.03, 0.03, 0.9, '#111', 0, 0.05, 0, 6);
    sphere(g, 0.16, '#cfcfcf', 0.05, 1.0, 0, 1, 0.8, 1);
    return g;
  },

  // Surfboard standing on its tail and leaning back against the wall: a real
  // outline (pointed nose, squash tail) with rounded rails, a varnished
  // finish and a stringer. Wood boards get glued wood strips (back hall photo).
  surfboard(f) {
    const g = new THREE.Group();
    const L = f.h;
    const W = f.w;
    const T = 0.07; // core thickness; bevels round the rails
    const shape = new THREE.Shape();
    const N = 48;
    const hw = (t) => (W / 2) * Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * t)), 0.6);
    shape.moveTo(0, 0);
    for (let k = 0; k <= N; k++) shape.lineTo(hw(k / N), (k / N) * L);
    for (let k = N - 1; k >= 0; k--) shape.lineTo(-hw(k / N), (k / N) * L);
    shape.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 5, curveSegments: 4 });
    geo.translate(0, 0, -T / 2);
    const finish = new THREE.MeshPhysicalMaterial({ map: boardTexture(f), roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    finish.map.repeat.set(1 / W, 1 / L);
    finish.map.offset.set(0.5, 0);
    const board = new THREE.Mesh(geo, finish);
    // Lean so the nose rests on the wall behind and the tail sits on the floor.
    const pivot = new THREE.Group();
    const d = f.d || 0.5;
    pivot.position.set(0, 0.02, d / 2 - 0.05);
    pivot.rotation.x = -Math.asin(Math.min(0.2, Math.max(0.03, (d - 0.15 - T) / L)));
    pivot.add(board);
    // Fin on the back near the tail.
    const fin = new THREE.Shape();
    fin.moveTo(0, 0);
    fin.quadraticCurveTo(0.12, 0.05, 0.34, 0);
    fin.lineTo(0.02, -0.42);
    fin.quadraticCurveTo(-0.02, -0.2, 0, 0);
    const finMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.02, bevelEnabled: false }), mat('#1a1a1a', { roughness: 0.4 }));
    finMesh.rotation.y = Math.PI / 2;
    finMesh.rotation.x = Math.PI / 2;
    finMesh.position.set(0.01, 0.35, -T / 2 - 0.05);
    pivot.add(finMesh);
    g.add(pivot);
    return g;
  },

  // Surfboard-shaped black coffee table with a wood edge.
  ovaltable(f) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.1, 48), mat(f.c || '#151517', { roughness: 0.6 }));
    top.scale.set(f.w / 2, 1, f.d / 2);
    top.position.y = f.h - 0.05;
    g.add(top);
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.06, 48), mat(f.edge || '#a0683a'));
    edge.scale.set(f.w / 2 + 0.02, 1, f.d / 2 + 0.02);
    edge.position.y = f.h - 0.13;
    g.add(edge);
    if (f.legs === 'splay') {
      // Four tapered wooden legs splayed out and crossing under the top.
      const oak = mat('#d6b585', { roughness: 0.55 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        tubeTo(g, [sx * f.w * 0.33, 0, sz * f.d * 0.42], [-sx * f.w * 0.05, f.h - 0.14, -sz * f.d * 0.05], 0.06, oak, 8);
      }
      return g;
    }
    for (const sx of [-1, 1]) box(g, 0.12, f.h - 0.16, f.d * 0.5, '#111', sx * f.w * 0.28, 0, 0);
    return g;
  },

  // Wooden director's chair with "PRODUCER / JILL WYMAN" on the back.
  directorchair() {
    const g = new THREE.Group();
    const wood = '#6b4423';
    for (const sx of [-1, 1]) {
      const a = box(g, 0.08, 2.4, 0.08, wood, sx * 0.75, 0, 0);
      a.rotation.x = 0.35;
      const b = box(g, 0.08, 2.4, 0.08, wood, sx * 0.75, 0, 0);
      b.rotation.x = -0.35;
      box(g, 0.08, 1.6, 0.08, wood, sx * 0.75, 2.0, -0.55);
    }
    box(g, 1.5, 0.05, 1.2, '#151515', 0, 1.8, 0);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    const x = c.getContext('2d');
    x.fillStyle = '#121212';
    x.fillRect(0, 0, 256, 96);
    x.fillStyle = '#f2f2f2';
    x.textAlign = 'center';
    x.font = 'bold 26px Georgia, serif';
    x.fillText('PRODUCER', 128, 40);
    x.font = 'bold 30px Georgia, serif';
    x.fillText('JILL WYMAN', 128, 76);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.6, 0.04), new THREE.MeshStandardMaterial({ map: t }));
    back.position.set(0, 3.2, -0.55);
    g.add(back);
    return g;
  },

  succulent() {
    const g = new THREE.Group();
    cyl(g, 0.28, 0.22, 0.3, '#e9e5dc', 0, 0, 0, 14);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.4, 5), mat('#6f9a6a'));
      leaf.position.set(Math.cos(a) * 0.08, 0.45, Math.sin(a) * 0.08);
      leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      g.add(leaf);
    }
    return g;
  },

  // White glass globe pendant (meeting room).
  globe(f) {
    const g = new THREE.Group();
    cyl(g, 0.02, 0.02, 15 - f.y, '#111', 0, 0.55, 0, 4);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#111'));
    top.position.y = 0.02;
    g.add(top);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 14), mat('#fff8ea', { emissive: '#fff1d0', emissiveIntensity: 1.4 })));
    return g;
  },

  // Ceiling fan with three wood blades.
  fan(f) {
    const g = new THREE.Group();
    cyl(g, 0.04, 0.04, 15 - 11.8, f.hub || '#111', 0, 0.3, 0, 6);
    cyl(g, 0.35, 0.3, 0.35, f.hub || '#111', 0, 0, 0, 16);
    for (let i = 0; i < 3; i++) {
      const blade = box(g, 2.3, 0.04, 0.42, f.c || '#8a4a28', 0, 0.1, 0);
      blade.geometry.translate(1.35, 0, 0);
      blade.position.set(0, 0.12, 0);
      blade.rotation.y = (i / 3) * Math.PI * 2 + 0.4;
    }
    return g;
  },

  bin() {
    const g = new THREE.Group();
    cyl(g, 0.55, 0.45, 1.3, '#9a9a9a', 0, 0, 0, 16, { wireframe: false, metalness: 0.6, roughness: 0.5, transparent: true, opacity: 0.85 });
    return g;
  },
};

// Planters: pot plus a plant. Returned group also exposes `soilY`, the height
// of the soil surface, so later phases can show Bill digging there.
export function buildPlanter(p) {
  const g = new THREE.Group();
  const kind = p.kind;
  let soilY;
  const soil = (r, y) => {
    const s = new THREE.Mesh(new THREE.CircleGeometry(r, 16), mat('#3b2a1c', { roughness: 1 }));
    s.rotation.x = -Math.PI / 2;
    s.position.y = y;
    g.add(s);
    soilY = y;
  };
  if (kind === 'bonsai') {
    cyl(g, 0.55, 0.45, 0.3, '#5a5a58', 0, 0, 0, 16);
    soil(0.5, 0.33);
    cyl(g, 0.06, 0.12, 0.6, '#5a3a22', 0, 0.3, 0, 6);
    sphere(g, 0.55, '#2f6b2a', 0.1, 1.05, 0, 1.2, 0.6, 1);
    sphere(g, 0.35, '#3a7a30', -0.3, 0.85, 0.1, 1.1, 0.6, 1);
  } else if (kind === 'stand') {
    const c = '#d9b98a';
    cyl(g, 0.7, 0.7, 0.08, c, 0, 1.6, 0, 16);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      cyl(g, 0.04, 0.04, 1.6, c, Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6, 6);
    }
    cyl(g, 0.6, 0.45, 0.8, '#b0603a', 0, 1.68, 0, 16);
    soil(0.55, 2.51);
    cyl(g, 0.16, 0.18, 2.6, '#4f7a3a', 0, 2.46, 0, 10);
    cyl(g, 0.12, 0.14, 1.4, '#557f3d', 0.3, 3.0, 0.05, 10);
    cyl(g, 0.12, 0.14, 1.0, '#557f3d', -0.28, 3.2, -0.05, 10);
  } else {
    const potR = kind === 'fiddle' ? 0.9 : 0.75;
    const potH = kind === 'fiddle' ? 1.6 : 1.3;
    const potC = kind === 'palm' ? '#8a6a4a' : kind === 'spiky' ? '#2d2d2d' : '#d8cbb7';
    cyl(g, potR, potR * 0.78, potH, potC, 0, 0, 0, 18);
    soil(potR * 0.92, potH + 0.03); // just above the pot's top so it's visible
    const top = potH;
    if (kind === 'cactus') {
      cyl(g, 0.22, 0.25, 3.6, '#4f7a3a', 0, top, 0, 10);
      cyl(g, 0.15, 0.16, 1.4, '#557f3d', 0.42, top + 1.4, 0, 10);
      box(g, 0.42, 0.25, 0.25, '#557f3d', 0.2, top + 1.35, 0);
      cyl(g, 0.15, 0.16, 1.1, '#557f3d', -0.4, top + 2.0, 0, 10);
      box(g, 0.4, 0.25, 0.25, '#557f3d', -0.2, top + 1.95, 0);
    } else if (kind === 'spiky') {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.08, 2.4, 4), mat('#6f8f6a'));
        leaf.position.set(Math.cos(a) * 0.3, top + 1.1, Math.sin(a) * 0.3);
        leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        g.add(leaf);
      }
    } else if (kind === 'palm') {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const stem = cyl(g, 0.02, 0.03, 2.6 + (i % 3) * 0.5, '#5a7a3a', Math.cos(a) * 0.15, top, Math.sin(a) * 0.15, 5);
        stem.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
        const frond = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), mat(i % 2 ? '#3f7a34' : '#2f6b2a'));
        frond.scale.set(1.5, 0.15, 0.6);
        frond.position.set(Math.cos(a) * 1.0, top + 2.6 + (i % 3) * 0.45, Math.sin(a) * 1.0);
        frond.rotation.y = -a;
        g.add(frond);
      }
    } else if (kind === 'fiddle') {
      cyl(g, 0.06, 0.08, 4.4, '#5a3a22', 0, top, 0, 6);
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4;
        const y = top + 1.8 + (i / 11) * 3.2;
        sphere(g, 0.45, i % 2 ? '#2f6b2a' : '#3b7d34', Math.cos(a) * 0.45, y, Math.sin(a) * 0.45, 1, 1.3, 0.35);
      }
    } else {
      for (let i = 0; i < 9; i++) {
        const a = i * 2.1;
        const r = 0.35 + (i % 3) * 0.2;
        sphere(g, 0.55, i % 2 ? '#3f8a3a' : '#2f6b2a', Math.cos(a) * r, top + 0.8 + (i % 4) * 0.45, Math.sin(a) * r, 1.4, 0.45, 0.8);
      }
    }
  }
  g.userData.soilY = soilY;
  return g;
}

export function shadeHex(hex, l) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(l);
  return `#${c.getHexString()}`;
}

export function buildFurniture(f) {
  const builder = B[f.t];
  if (!builder) throw new Error(`Unknown furniture type: ${f.t}`);
  return builder(f);
}

// Footprint used for collision, in local space (before rotation).
export function footprint(f) {
  switch (f.t) {
    case 'chair':
      return [1.6, 1.6];
    case 'armchair':
      return [2.3, 2.2];
    case 'eggchair':
      return [2.6, 2.6];
    case 'stool':
      return [1.3, 1.3];
    case 'barstool':
      return [1.0, 1.0];
    case 'divider':
      return [f.w, 2.6];
    case 'island':
    case 'openshelf':
    case 'standdesk':
      return [f.w, f.d];
    case 'loungechair':
      return [2.1, 2.1];
    case 'archmirror':
      return [f.w || 2.4, 1.4];
    case 'storagenook':
      return null;
    case 'perfchair':
      return [1.2, 1.2];
    case 'tvconsole':
      return [f.w, f.d];
    case 'liveedge':
    case 'lifttable':
      return [f.w, f.d];
    case 'editdesk':
      return [f.w + 2.0, f.d];
    case 'booth':
      return null;
    case 'pouf':
    case 'roundtable':
      return [f.r * 2, f.r * 2];
    case 'lamp':
      return [1.0, 1.0];
    case 'directorchair':
      return [1.7, 1.5];
    case 'motorcycle':
      return [3.0, 0.6];
    case 'bicycle':
      return [4.6, 0.5];
    case 'pantry':
      return [f.w, f.d];
    case 'toilet':
      return [1.2, 1.6];
    case 'vanity':
      return [2.6, 1.7];
    case 'tvwall':
      return null;
    case 'monkey':
      return [2.2, 1.75];
    case 'speaker':
      return [0.9, 0.9];
    case 'amp':
      return [2.2, 2.4];
    case 'popcorn':
      return [1.4, 1.1];
    case 'minifridge':
      return [1.6, 1.6];
    case 'bin':
      return [1.1, 1.1];
    case 'fridge':
    case 'counter':
      return [f.w, f.d];
    default:
      return f.w && f.d ? [f.w, f.d] : null;
  }
}

// Things that never block the player: hanging lights, items sitting on
// desks, and anything mounted above head-clearance-of-a-shin.
const NO_COLLIDE = new Set(['sink', 'coffee', 'sodamaker', 'dishwasher', 'discoball', 'surfglow', 'dome', 'wainscot', 'pendant', 'linear', 'imac', 'laptop', 'bottles', 'hood', 'plank', 'uppercab', 'globe', 'fan', 'desklamp', 'succulent']);
export function collides(f) {
  return !NO_COLLIDE.has(f.t) && !(f.y > 0.5);
}
