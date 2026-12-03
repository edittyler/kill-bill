import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { buildFurniture, buildPlanter, mat } from './furniture.js';
import { levelColliders } from './colliders.js';
import { signTexture } from './textures.js';
import { buildExterior } from './exterior.js';

const WALL_COLOR = '#ece8e1';
const DOOR_TOP = 7.2;
const WINDOW_SILL = 3.2;
const WINDOW_TOP = 8.4;

const FACE_ROT = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 };
const FACE_NORMAL = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] };

// Place a local-space object (front facing +z) at x,z with the level's
// rotation convention (see office.json _notes).
function place(obj, x, z, rotDeg = 0, y = 0) {
  obj.position.set(x, y, z);
  obj.rotation.y = (-rotDeg * Math.PI) / 180;
  return obj;
}

function addBox(group, w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y + h / 2, z);
  group.add(m);
  return m;
}

// Build one wall segment: solid pieces, door gaps with headers, windows with
// glass, closed doors with panels. Pieces are built in a local frame that runs
// along +x from (x1,z1), then the whole frame is rotated into place.
function buildWall(w, opts = {}) {
  const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
  const frame = new THREE.Group();
  const t = w.t;
  const H = w.h;
  const wallMat = w.tex && opts.tex?.[w.tex]
    ? new THREE.MeshStandardMaterial({ map: opts.tex[w.tex], roughness: 0.7 })
    : mat(w.color || WALL_COLOR, { roughness: 0.9 });
  const openings = [...(w.openings || [])].sort((p, q) => p.a - q.a);

  if (w.style === 'slats') {
    const wood = mat('#9a5a30');
    const n = Math.floor(len / 0.55);
    for (let i = 0; i <= n; i++) addBox(frame, 0.22, H, t, wood, (i / n) * len, 0, 0);
    addBox(frame, len, 0.15, t + 0.05, wood, len / 2, 0, 0);
    addBox(frame, len, 0.15, t + 0.05, wood, len / 2, H - 0.15, 0);
  } else {
    // Solid ranges between openings.
    let cursor = 0;
    const solid = [];
    for (const o of openings) {
      if (o.a > cursor) solid.push([cursor, o.a]);
      cursor = o.b;
    }
    if (cursor < len) solid.push([cursor, len]);

    const ext = t / 2 - 0.03; // close corners, but stop just short of the wall we meet (avoids flicker)
    for (const [a, b] of solid) {
      const a2 = a === 0 && w.extStart !== false ? -ext : a;
      const b2 = b === len && w.extEnd !== false ? len + ext : b;
      if (w.style === 'glass') buildGlass(frame, a2, b2, H, t);
      else addBox(frame, b2 - a2, H, t, wallMat, (a2 + b2) / 2, 0, 0);
    }

    for (const o of openings) {
      const ow = o.b - o.a;
      const cx = (o.a + o.b) / 2;
      if (o.kind === 'door' || o.kind === 'closeddoor') {
        addBox(frame, ow, H - DOOR_TOP, t, w.style === 'glass' ? mat('#121212', { roughness: 0.5 }) : wallMat, cx, DOOR_TOP, 0);
        if (o.label) {
          const signMat = new THREE.MeshBasicMaterial({ map: signTexture(o.label, o.label === 'EXIT' ? '#b3261e' : '#2f3b45') });
          for (const s of [-1, 1]) {
            const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), signMat);
            sign.position.set(cx, DOOR_TOP + 0.6, s * (t / 2 + 0.05));
            if (s < 0) sign.rotation.y = Math.PI;
            frame.add(sign);
          }
        }
        if (o.leaf && o.kind === 'door') {
          // White painted door with a full glass panel, standing open into the
          // space on the wall's +z side, hinged at the opening's start.
          const lw = ow - 0.12;
          const hinge = new THREE.Group();
          hinge.position.set(o.a + 0.06, 0, t / 2 + 0.03);
          hinge.rotation.y = -((o.swing ?? 70) * Math.PI) / 180;
          frame.add(hinge);
          const white = mat('#f2f1ec', { roughness: 0.6 });
          const st = 0.3;
          for (const x of [st / 2, lw - st / 2]) addBox(hinge, st, DOOR_TOP - 0.05, 0.14, white, x, 0, 0);
          addBox(hinge, lw - 2 * st, 0.4, 0.14, white, lw / 2, DOOR_TOP - 0.45, 0);
          addBox(hinge, lw - 2 * st, 0.6, 0.14, white, lw / 2, 0, 0);
          if (o.leaf === 'glazed') addBox(hinge, lw - 2 * st, DOOR_TOP - 1.05, 0.03, mat('#cfe3ea', { roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false }), lw / 2, 0.6, 0);
          else addBox(hinge, lw - 2 * st, DOOR_TOP - 1.05, 0.1, white, lw / 2, 0.6, 0);
          for (const s of [-1, 1]) addBox(hinge, 0.06, 0.5, 0.05, mat('#151515', { metalness: 0.4, roughness: 0.45 }), lw - st / 2, 3.0, s * 0.11);
        }
        if (w.style === 'glass' && o.kind === 'door') {
          // Black steel glass door standing open into the room (Edit Suite photos).
          const lw = Math.min(ow - 0.2, 3.0);
          const hinge = new THREE.Group();
          hinge.position.set(o.b - 0.08, 0, t / 2 + 0.05);
          hinge.rotation.y = (o.swing ?? 80) * Math.PI / 180;
          frame.add(hinge);
          const steel = mat('#121212', { roughness: 0.5 });
          for (const x of [-0.06, -lw + 0.06]) addBox(hinge, 0.12, DOOR_TOP - 0.05, 0.12, steel, x, 0, 0);
          for (const y of [0, 2.6, 4.9, DOOR_TOP - 0.17]) addBox(hinge, lw, 0.12, 0.12, steel, -lw / 2, y, 0);
          addBox(hinge, lw - 0.2, DOOR_TOP - 0.3, 0.04, mat('#bcd3d6', { transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }), -lw / 2, 0.12, 0);
          addBox(hinge, 0.06, 0.9, 0.06, mat('#b8b8b8', { metalness: 0.8, roughness: 0.3 }), -lw + 0.22, 3.0, 0.1);
        }
        if (o.kind === 'closeddoor') {
          let door;
          if (o.glazed || o.panel) {
            // Booth doors from the photos: white painted stiles and rails with
            // either a full glass pane (pleated shade over the top) or two
            // raised panels, a white casing around the opening and black knobs.
            const white = mat(o.color || '#f2f1ec', { roughness: 0.6 });
            const dw = ow - 0.12;
            const dt = t * 0.45;
            const stile = 0.32;
            const top = 0.4;
            const bottom = 0.55;
            for (const s of [-1, 1]) addBox(frame, stile, DOOR_TOP, dt, white, cx + s * (dw / 2 - stile / 2), 0, 0);
            door = addBox(frame, dw - 2 * stile, top, dt, white, cx, DOOR_TOP - top, 0);
            addBox(frame, dw - 2 * stile, bottom, dt, white, cx, 0, 0);
            const inW = dw - 2 * stile;
            const inH = DOOR_TOP - top - bottom;
            if (o.glazed) {
              addBox(frame, inW, inH, 0.03, mat('#cfe3ea', { roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false }), cx, bottom, 0);
              // Pleated shade pulled down over the top third, on the inside face.
              // (The wall's local -z side is the booth's inside.)
              const shadeH = inH * 0.12;
              const pleat = mat('#ece8df', { roughness: 0.9 });
              const n = Math.round(shadeH / 0.045);
              for (let k = 0; k < n; k++) {
                const pl = addBox(frame, inW - 0.04, 0.048, 0.025, pleat, cx, DOOR_TOP - top - (k + 1) * (shadeH / n), -(dt / 2 + 0.02));
                pl.rotation.x = k % 2 ? 0.3 : -0.3;
              }
              addBox(frame, inW - 0.02, 0.04, 0.05, mat('#bdbab2'), cx, DOOR_TOP - top - shadeH - 0.04, -(dt / 2 + 0.03));
            } else {
              addBox(frame, inW, inH, dt * 0.6, white, cx, bottom, 0);
              for (const s of [-1, 1]) {
                for (const [py, ph] of [[bottom + 0.3, inH * 0.42], [bottom + inH * 0.5 + 0.1, inH * 0.42]]) {
                  addBox(frame, inW - 0.3, ph, 0.03, mat('#f6f5f1', { roughness: 0.55 }), cx, py, s * (dt * 0.3 + 0.02));
                }
              }
            }
            // Casing around the opening, both faces.
            const casing = mat('#f4f3ee', { roughness: 0.6 });
            for (const s of [-1, 1]) {
              for (const sx of [-1, 1]) addBox(frame, 0.22, DOOR_TOP + 0.22, 0.06, casing, cx + sx * (ow / 2 + 0.05), 0, s * (t / 2 + 0.03));
              addBox(frame, ow + 0.54, 0.22, 0.06, casing, cx, DOOR_TOP, s * (t / 2 + 0.03));
            }
            const knob = mat('#151515', { metalness: 0.4, roughness: 0.45 });
            for (const s of [-1, 1]) {
              const k = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), knob);
              k.position.set(cx + dw / 2 - stile / 2, 3.2, s * (dt / 2 + 0.12));
              frame.add(k);
              addBox(frame, 0.05, 0.05, 0.12, knob, cx + dw / 2 - stile / 2, 3.175, s * (dt / 2 + 0.06));
            }
            door.userData.door = true;
            continue;
          }
          door = addBox(frame, ow - 0.1, DOOR_TOP, t * 0.6, mat(o.color || (o.label === 'EXIT' ? '#ecebe6' : '#8a5a36')), cx, 0, 0);
          door.userData.door = true;
          // Handles on both faces.
          for (const s of [-1, 1]) addBox(frame, 0.1, 0.1, 0.25, mat('#c9c9c9', { metalness: 0.8, roughness: 0.3 }), cx + ow * 0.35, 3.3, s * (t * 0.3 + 0.1));
        }
      } else if (o.kind === 'window') {
        addBox(frame, ow, WINDOW_SILL, t, wallMat, cx, 0, 0);
        addBox(frame, ow, H - WINDOW_TOP, t, wallMat, cx, WINDOW_TOP, 0);
        // Clear glass: the painted street outside (exterior.js) shows through.
        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(ow, WINDOW_TOP - WINDOW_SILL, 0.06),
          opts.night
            ? mat('#9fb0c8', { transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false })
            : mat('#dfeaf5', { transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false }),
        );
        // Mullion cross and frame so it still reads as a window.
        const frameM = mat('#2a2c30', { roughness: 0.5 });
        addBox(frame, 0.12, WINDOW_TOP - WINDOW_SILL, 0.12, frameM, cx, WINDOW_SILL, 0);
        for (const sx of [-1, 1]) addBox(frame, 0.12, WINDOW_TOP - WINDOW_SILL, 0.12, frameM, cx + sx * (ow / 2 - 0.06), WINDOW_SILL, 0);
        addBox(frame, ow, 0.12, 0.12, frameM, cx, WINDOW_TOP - 0.12, 0);
        glass.position.set(cx, (WINDOW_SILL + WINDOW_TOP) / 2, 0);
        frame.add(glass);
        addBox(frame, ow, 0.12, t + 0.3, mat('#f6f4ef'), cx, WINDOW_SILL - 0.09, 0); // sits proud of the wall top
      }
    }
  }

  frame.position.set(w.x1, 0, w.z1);
  frame.rotation.y = -Math.atan2(w.z2 - w.z1, w.x2 - w.x1);
  return frame;
}

// Black steel-grid glass partition (the glass office in the renders).
function buildGlass(frame, a, b, H, t) {
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.01, b - a - 0.14), H, 0.06), // ends tuck inside the end mullions
    mat('#bcd3d6', { transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false }),
  );
  glass.position.set((a + b) / 2, H / 2, 0);
  glass.userData.transparent = true;
  frame.add(glass);
  const steel = mat('#121212', { roughness: 0.5 });
  const cols = Math.max(1, Math.round((b - a) / 2.6));
  // End mullions sit just inside the pane so they don't share a face with the walls they meet.
  for (let i = 0; i <= cols; i++) addBox(frame, 0.12, H, t, steel, Math.min(b - 0.07, Math.max(a + 0.07, a + ((b - a) / cols) * i)), 0, 0);
  for (const y of [0, 2.6, 5.4, 8.2, H - 0.12]) addBox(frame, b - a, 0.12, t, steel, (a + b) / 2, y, 0);
}

function buildFloor(f, tex, i) {
  const w = f.x2 - f.x1;
  const d = f.z2 - f.z1;
  const t = tex[f.tex].clone();
  t.needsUpdate = true;
  t.repeat.set(w / 12, d / 12);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: f.tex === 'concrete' ? 0.55 : 0.75, metalness: 0 /* polished concrete */ }));
  m.rotation.x = -Math.PI / 2;
  m.position.set((f.x1 + f.x2) / 2, 0, (f.z1 + f.z2) / 2); // floors never overlap
  return m;
}

function buildRug(r, tex) {
  const map = r.pattern !== 'plain' ? tex[r.pattern] : null;
  const material = new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : r.c, map, roughness: 1 });
  const geo = r.r ? new THREE.CircleGeometry(r.r, 40) : new THREE.PlaneGeometry(r.w, r.d);
  const m = new THREE.Mesh(geo, material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(r.x, 0.05, r.z);
  return m;
}

// Half-thickness of the wall a decor item hangs on (nearest wall running the
// matching direction), so it can sit exactly on the wall's surface.
// Which way a wall piece faces: N/S/E/W, or any angle via `rot` (degrees,
// same convention as furniture) for pieces on the diagonal walls.
function facing(d) {
  if (d.rot != null) {
    const ry = (-d.rot * Math.PI) / 180;
    return { n: [Math.sin(ry), Math.cos(ry)], ry };
  }
  return { n: FACE_NORMAL[d.face], ry: FACE_ROT[d.face] };
}

function wallHalf(walls, d) {
  if (d.rot != null) return d.wallT ?? 0.2;
  const horiz = d.face === 'N' || d.face === 'S';
  let best = null;
  for (const w of walls) {
    const isH = Math.abs(w.z2 - w.z1) < 0.01;
    const isV = Math.abs(w.x2 - w.x1) < 0.01;
    if (horiz ? !isH : !isV) continue;
    const dist = horiz ? Math.abs(w.z1 - d.z) : Math.abs(w.x1 - d.x);
    const along = horiz ? d.x : d.z;
    const lo = horiz ? Math.min(w.x1, w.x2) : Math.min(w.z1, w.z2);
    const hi = horiz ? Math.max(w.x1, w.x2) : Math.max(w.z1, w.z2);
    if (dist > 0.05 || along < lo - 0.5 || along > hi + 0.5) continue;
    if (!best || dist < best.dist) best = { dist, t: w.t };
  }
  return best ? best.t / 2 : 0.3;
}

// A real mirror: a live planar reflection with a thin black metal frame, as in
// the back hall and restroom photos. It skips post-processing passes (the AO
// normal pass) and never renders inside another mirror's reflection.
let mirrorBusy = false;
function buildMirror(d) {
  const g = new THREE.Group();
  const geo = d.round ? new THREE.CircleGeometry(d.w / 2, 64) : new THREE.PlaneGeometry(d.w, d.h);
  const px = 512;
  const glass = new Reflector(geo, {
    textureWidth: d.round ? px : Math.round(px * Math.min(1.5, d.w / d.h)),
    textureHeight: d.round ? px : Math.round(px * Math.min(1.5, d.h / d.w)),
    color: '#9a9ea2', // overlay tint: a hint of cool silver
    multisample: 0,
    clipBias: 0.003,
  });
  // 8-bit target: half-float colour targets aren't renderable on some iPads.
  glass.getRenderTarget().texture.type = THREE.UnsignedByteType;
  const update = glass.onBeforeRender;
  glass.onBeforeRender = function (renderer, scene, camera, ...rest) {
    if (mirrorBusy || scene.overrideMaterial || !camera.isPerspectiveCamera) return;
    mirrorBusy = true;
    try {
      update.call(this, renderer, scene, camera, ...rest);
    } finally {
      mirrorBusy = false;
    }
  };
  glass.userData.keep = true;
  glass.userData.mirror = true;
  glass.position.z = 0.03;
  g.add(glass);
  const metal = mat('#141414', { metalness: 0.7, roughness: 0.35 });
  if (d.round) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(d.w / 2 + 0.02, 0.05, 10, 72), metal);
    ring.position.z = 0.03;
    g.add(ring);
  } else {
    const t = 0.08;
    for (const [w, h, x, y] of [[d.w + 2 * t, t, 0, d.h / 2 + t / 2], [d.w + 2 * t, t, 0, -d.h / 2 - t / 2], [t, d.h, d.w / 2 + t / 2, 0], [t, d.h, -d.w / 2 - t / 2, 0]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), metal);
      bar.position.set(x, y, 0.03);
      g.add(bar);
    }
  }
  const back = new THREE.Mesh(d.round ? new THREE.CircleGeometry(d.w / 2 + 0.05, 48) : new THREE.PlaneGeometry(d.w + 0.16, d.h + 0.16), mat('#0d0d0d'));
  back.position.z = -0.008; // in front of wallpaper, behind the glass
  g.add(back);
  return g;
}

function buildDecor(d, tex, walls) {
  if (d.tex === 'mirror') {
    const g = buildMirror(d);
    const { n: [nx, nz], ry } = facing(d);
    const out = wallHalf(walls, d) + 0.05 + (d.proud || 0);
    g.position.set(d.x + nx * out, d.base ? d.y + d.h / 2 : d.y, d.z + nz * out);
    g.rotation.y = ry;
    return g;
  }
  if (d.neon) {
    const g = buildNeon(d);
    const { n: [nx, nz], ry } = facing(d);
    const out = wallHalf(walls, d) + 0.05; // clear of any wallpaper (+0.03)
    g.position.set(d.x + nx * out, d.y, d.z + nz * out);
    g.rotation.y = ry;
    return g;
  }
  const g = new THREE.Group();
  const map = tex[d.tex];
  if (d.frame && !d.flat) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(d.w + 0.3, d.h + 0.3, 0.12), mat(d.frame));
    frame.position.z = 0.06;
    g.add(frame);
  }
  const pic = new THREE.Mesh(
    d.round ? new THREE.CircleGeometry(d.w / 2, 40) : new THREE.PlaneGeometry(d.w, d.h),
    new THREE.MeshStandardMaterial({
      map,
      color: map ? '#ffffff' : '#222',
      roughness: 0.6,
      emissive: '#ffffff',
      emissiveMap: map,
      emissiveIntensity: d.glow ? 0.9 : d.cutout ? 0.1 : 0.25, // keep the logo red rich, not washed out
      // Cutouts (logos with transparent backgrounds) read like paint on the wall.
      ...(d.cutout ? { transparent: true, alphaTest: 0.5 } : {}),
    }),
  );
  pic.position.z = 0;
  g.add(pic);
  const { n: [nx, nz], ry } = facing(d);
  // Layer everything off the actual wall surface so nothing shares a plane:
  // wallpaper (flat) +0.03, art/cutouts/mirrors +0.07, frames sit behind their picture.
  const half = wallHalf(walls, d);
  const off = half + (d.flat ? 0.03 : d.cutout || d.round ? 0.07 : 0.05);
  if (!d.flat && !d.cutout && !d.round) pic.position.z = d.frame ? 0.14 : 0.03;
  const out = off + (d.proud || 0);
  g.position.set(d.x + nx * out, d.base ? d.y + d.h / 2 : d.y, d.z + nz * out);
  g.rotation.y = ry;
  return g;
}

// ---- Neon sign -------------------------------------------------------------
// Single-stroke capital letters on a 1-unit cap height, as polylines
// (arcs are sampled). Each letter: [width, strokes].
function arc(cx, cy, rx, ry, a0, a1, n = 14) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const a = a0 + ((a1 - a0) * k) / n;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}
const PI = Math.PI;
const GLYPHS = {
  D: [0.68, [[[0, 0], [0, 1], [0.2, 1], ...arc(0.2, 0.5, 0.48, 0.5, PI / 2, -PI / 2).slice(1), [0, 0]]]],
  O: [0.82, [arc(0.41, 0.5, 0.41, 0.5, 0, PI * 2, 28)]],
  E: [0.52, [[[0.52, 1], [0, 1], [0, 0], [0.52, 0]], [[0, 0.52], [0.42, 0.52]]]],
  P: [0.55, [[[0, 0], [0, 1], [0.3, 1], ...arc(0.3, 0.75, 0.25, 0.25, PI / 2, -PI / 2, 10).slice(1), [0, 0.5]]]],
  I: [0, [[[0, 0], [0, 1]]]],
  C: [0.72, [arc(0.45, 0.5, 0.45, 0.5, PI * 0.27, PI * 1.73, 22)]],
  S: [0.58, [[...arc(0.29, 0.75, 0.27, 0.25, PI * 0.15, PI * 1.5, 14), ...arc(0.29, 0.25, 0.29, 0.25, PI * 0.5, -PI * 0.85, 14).slice(1)]]],
  H: [0.62, [[[0, 0], [0, 1]], [[0.62, 0], [0.62, 1]], [[0, 0.5], [0.62, 0.5]]]],
  T: [0.64, [[[0, 1], [0.64, 1]], [[0.32, 1], [0.32, 0]]]],
  ' ': [0.32, []],
};

function neonStrokes(text, cap) {
  const gap = 0.3;
  const strokes = [];
  let x = 0;
  for (const ch of text) {
    const [w, ss] = GLYPHS[ch] || GLYPHS[' '];
    for (const st of ss) strokes.push(st.map(([px, py]) => [(x + px) * cap, py * cap]));
    x += w + gap;
  }
  const width = (x - gap) * cap;
  return { width, strokes: strokes.map((st) => st.map(([px, py]) => [px - width / 2, py - cap / 2])) };
}

// Real neon: glowing glass tubes bent into letters on a clear acrylic plate,
// with a soft red halo on the wall and a red light washing the room.
function buildNeon(d) {
  const g = new THREE.Group();
  const cap = d.cap || 0.5;
  const { width, strokes } = neonStrokes(d.neon, cap);
  const glass = new THREE.MeshStandardMaterial({ color: '#ff5a48', emissive: d.color || '#ff2414', emissiveIntensity: 7, roughness: 0.3 });
  for (const st of strokes) {
    const path = new THREE.CurvePath();
    for (let k = 1; k < st.length; k++) {
      path.add(new THREE.LineCurve3(new THREE.Vector3(st[k - 1][0], st[k - 1][1], 0.09), new THREE.Vector3(st[k][0], st[k][1], 0.09)));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(path, Math.max(4, st.length * 3), 0.022, 8, false), glass);
    g.add(tube);
    // Round caps where the tube ends.
    for (const [px, py] of [st[0], st[st.length - 1]]) {
      const capM = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), glass);
      capM.position.set(px, py, 0.09);
      g.add(capM);
    }
  }
  // Halo painted on a plane against the wall.
  const c = document.createElement('canvas');
  const pw = 1024;
  const ph = Math.round((pw * (cap + 1.2)) / (width + 1.2));
  c.width = pw;
  c.height = ph;
  const x = c.getContext('2d');
  const sx = pw / (width + 1.2);
  x.filter = 'blur(14px)';
  x.strokeStyle = 'rgba(255,40,24,0.9)';
  x.lineWidth = 10;
  x.lineCap = x.lineJoin = 'round';
  for (const st of strokes) {
    x.beginPath();
    st.forEach(([px, py], k) => (k ? x.lineTo : x.moveTo).call(x, pw / 2 + px * sx, ph / 2 - py * sx));
    x.stroke();
  }
  const haloTex = new THREE.CanvasTexture(c);
  haloTex.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 1.2, cap + 1.2),
    new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.85 }),
  );
  halo.position.z = 0.012;
  g.add(halo);
  // Clear acrylic backer with standoffs.
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.25, cap + 0.25, 0.02),
    new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, roughness: 0.1, depthWrite: false }),
  );
  plate.position.z = 0.06;
  g.add(plate);
  for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 8), mat('#c8c8c8', { metalness: 0.8, roughness: 0.3 }));
    post.rotation.x = PI / 2;
    post.position.set(px * (width / 2 + 0.05), py * (cap / 2 + 0.05), 0.03);
    g.add(post);
  }
  return g;
}

// Exposed steel roof trusses, as in every render.
function buildTrusses(bounds, ceiling) {
  const group = new THREE.Group();
  const steel = mat('#f1eee6', { roughness: 0.6 });
  const bottom = ceiling - 2.6;
  const top = ceiling - 0.4;
  const runs = [];
  for (let x = 4; x < 36; x += 8) runs.push([x, 0, 35]);
  for (let x = 40; x < 68; x += 8) runs.push([x, 0, 59.5]);
  for (const [x, z1, z2] of runs) {
    const len = z2 - z1;
    addBox(group, 0.18, 0.18, len, steel, x, bottom, (z1 + z2) / 2);
    addBox(group, 0.18, 0.18, len, steel, x, top, (z1 + z2) / 2);
    const step = 1.6;
    for (let z = z1; z < z2 - step; z += step) {
      const dy = top - bottom;
      const diag = Math.hypot(step, dy);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, diag, 0.1), steel);
      const up = Math.floor((z - z1) / step) % 2 === 0;
      m.position.set(x, (top + bottom) / 2, z + step / 2);
      m.rotation.x = (up ? 1 : -1) * Math.atan2(step, dy);
      group.add(m);
    }
  }
  // Purlins across the trusses.
  for (let z = 3; z < 59.5; z += 6) {
    const x2 = z < 35 ? 68.3 : 68.3;
    const x1 = z < 35 ? 0 : 36.6;
    addBox(group, x2 - x1, 0.14, 0.14, steel, (x1 + x2) / 2, top + 0.18, z);
  }
  return group;
}

function buildCeiling(ceiling) {
  const g = new THREE.Group();
  const m = mat('#f4f1ea', { side: THREE.DoubleSide, roughness: 1 });
  for (const [x1, z1, x2, z2] of [
    [0, 0, 36.6, 35],
    [36.6, 0, 68.3, 59.5],
  ]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), m);
    p.rotation.x = Math.PI / 2;
    p.position.set((x1 + x2) / 2, ceiling, (z1 + z2) / 2);
    g.add(p);
  }
  return g;
}

// Merge every static mesh that shares a material into one draw call.
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const keep = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.keep) {
      keep.push(o);
      return;
    }
    let geo = o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld);
    if (geo.index) geo = geo.toNonIndexed();
    for (const name of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    }
    if (!geo.attributes.uv) {
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((geo.attributes.position.count) * 2), 2));
    }
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(geo);
  });
  const out = new THREE.Group();
  for (const [material, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    const mesh = new THREE.Mesh(merged, material);
    if (material.transparent) mesh.renderOrder = 2;
    out.add(mesh);
  }
  for (const o of keep) {
    // Keep its place in the world when it leaves its parent group.
    o.matrixWorld.decompose(o.position, o.quaternion, o.scale);
    o.removeFromParent();
    out.add(o);
  }
  return out;
}

// opts.night: after-hours lighting (dark windows, fewer and dimmer lamps).
export function buildLevel(data, tex, opts = {}) {
  const colliders = levelColliders(data);
  const staticRoot = new THREE.Group();
  const ceilingRoot = new THREE.Group();

  const label = (o, name) => ((o.userData.label = name), o);
  data.floors.forEach((f, i) => staticRoot.add(label(buildFloor(f, tex, i), `floor:${f.tex}`)));
  for (const r of data.rugs) staticRoot.add(label(buildRug(r, tex), `rug:${r.pattern}`));
  for (const w of data.walls) staticRoot.add(label(buildWall(w, { ...opts, tex }), `wall:${w.id}`));

  const lights = [];
  for (const f of data.furniture) {
    if (f.egg) continue; // the easter-egg box is built (and opened) by the game
    const obj = place(buildFurniture(f), f.x, f.z, f.rot || 0, f.y || 0);
    staticRoot.add(label(obj, f.t));
    if (f.light && (!opts.night || f.night)) lights.push([f.x, f.y - 0.6, f.z]);
  }

  const planters = data.planters.map((p) => {
    const obj = place(buildPlanter(p), p.x, p.z, 0, p.y || 0);
    staticRoot.add(label(obj, `planter:${p.id}`));
    return { ...p, soilY: (p.y || 0) + obj.userData.soilY };
  });

  const glows = [];
  for (const d of data.decor) {
    staticRoot.add(label(buildDecor(d, tex, data.walls), `decor:${d.tex || 'neon'}`));
    if (d.neon) {
      const { n: [nx, nz] } = facing(d);
      const out = wallHalf(data.walls, d) + 0.9;
      glows.push([d.x + nx * out, d.y, d.z + nz * out, d.lightColor || '#ff2a1a', d.lightIntensity ?? 5]);
    }
  }

  ceilingRoot.add(buildCeiling(data.ceiling));
  ceilingRoot.add(buildTrusses(null, data.ceiling));

  const level = new THREE.Group();
  level.name = 'level';
  // Tests can ask for the unmerged scene to inspect individual surfaces.
  if (opts.inspect) return { staticRoot, ceilingRoot };
  const merged = mergeStatic(staticRoot);
  level.add(merged);
  const ceiling = mergeStatic(ceilingRoot);
  ceiling.name = 'ceiling';
  level.add(ceiling);
  level.add(buildExterior(!!opts.night));

  for (const [x, y, z] of lights) {
    const l = opts.night ? new THREE.PointLight('#ffd9a0', 18, 26, 1.5) : new THREE.PointLight('#ffe7c2', 26, 30, 1.4);
    l.position.set(x, y, z);
    level.add(l);
  }
  for (const [x, y, z, color, intensity] of glows) {
    const l = new THREE.PointLight(color, intensity, 10, 1.6);
    l.position.set(x, y, z);
    level.add(l);
  }

  const stools = data.furniture.filter((f) => f.t === 'stool').map((f) => ({ x: f.x, z: f.z, h: f.h || 2.5 }));
  return { group: level, ceiling, colliders, planters, stools, rooms: data.rooms, spawn: data.spawn };
}
