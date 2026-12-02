import * as THREE from 'three';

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
      box(g, f.w * 0.75, 0.01, f.d * 0.55, '#1a1a1a', 0, h + 0.02, 0.1);
      for (const sx of [-1, 1]) {
        box(g, 0.1, h - 0.12, f.d - 0.1, '#151515', sx * (f.w / 2 - 0.1), 0, 0, { metalness: 0.5, roughness: 0.4 });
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

  bookshelf(f) {
    const g = new THREE.Group();
    const c = '#7a4a2a';
    box(g, f.w, f.h, 0.1, c, 0, 0, -f.d / 2 + 0.05);
    box(g, 0.12, f.h, f.d, c, -f.w / 2 + 0.06);
    box(g, 0.12, f.h, f.d, c, f.w / 2 - 0.06);
    const colors = ['#b23a2c', '#2f5d7c', '#e2b23a', '#3a7a4a', '#ece6d6', '#222'];
    let n = 0;
    for (let s = 0; s < 4; s++) {
      const y = s * (f.h / 4);
      box(g, f.w, 0.1, f.d, c, 0, y, 0);
      let x = -f.w / 2 + 0.3;
      while (x < f.w / 2 - 0.5) {
        const bw = 0.15 + ((n * 37) % 10) / 50;
        const bh = 0.8 + ((n * 13) % 7) / 20;
        box(g, bw, bh, f.d * 0.7, colors[n % colors.length], x + bw / 2, y + 0.1, 0);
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
    box(g, f.w, f.h - 0.15, f.d - 0.1, f.c, 0, 0, -0.05);
    box(g, f.w - 0.01, 0.15, f.d, f.top || '#ecebe8', 0, f.h - 0.15, 0, { roughness: 0.4 });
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
  laddershelf(f) {
    const g = new THREE.Group();
    const wood = '#6b3f22';
    for (const sx of [-1, 1]) {
      const rail = box(g, 0.12, f.h, 0.12, wood, sx * (f.w / 2 - 0.06), 0, 0);
      rail.rotation.x = 0.12;
    }
    const colors = ['#b23a2c', '#2f5d7c', '#e2b23a', '#3a7a4a', '#ece6d6', '#222', '#c46a8a'];
    for (let i = 0; i < 4; i++) {
      const y = 0.6 + i * 1.4;
      const d = f.d * (1 - i * 0.18);
      box(g, f.w - 0.2, 0.1, d, wood, 0, y, (f.d - d) / -2 + 0.1);
      if (i === 2) for (let k = 0; k < 14; k++) box(g, 0.13, 0.85 + (k % 3) * 0.08, d * 0.7, colors[k % colors.length], -f.w / 2 + 0.25 + k * 0.15, y + 0.1, 0);
    }
    box(g, 0.9, 0.45, 0.7, '#1c1c1c', -0.3, 2.1, 0.05);
    return g;
  },

  // Reclaimed-wood monkey sculpture on a wooden base.
  monkey() {
    const g = new THREE.Group();
    const w1 = '#8a6440';
    const w2 = '#6f8296';
    box(g, 2.0, 0.2, 1.7, '#6b4a2e');
    for (const sx of [-1, 1]) box(g, 0.2, 2.0, 0.22, w1, sx * 0.3, 0.2, 0);
    box(g, 1.2, 1.4, 0.9, w2, 0, 2.1, 0);
    box(g, 1.3, 0.4, 1.0, w1, 0, 3.2, 0.05);
    box(g, 1.3, 1.0, 1.1, '#c9b089', 0, 3.6, 0.15);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 14), mat(w1));
      ear.rotation.x = Math.PI / 2;
      ear.position.set(sx * 0.8, 4.1, 0);
      g.add(ear);
      box(g, 0.18, 1.5, 0.18, w1, sx * 0.75, 1.9, 0.1);
    }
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

  // Guitar amp stack with a red electric guitar leaning on it.
  amp() {
    const g = new THREE.Group();
    box(g, 2.0, 1.6, 1.0, '#2a2622');
    box(g, 2.0, 0.9, 0.9, '#3a3530', 0, 1.6, 0);
    box(g, 1.8, 0.15, 0.02, '#c9c9c9', 0, 2.25, 0.46);
    const body = box(g, 0.9, 1.2, 0.15, '#b3241c', -0.6, 0.1, 0.7);
    body.rotation.x = -0.15;
    const neck = box(g, 0.12, 1.6, 0.06, '#d9b072', -0.6, 1.25, 0.6);
    neck.rotation.x = -0.15;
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

  // Black electric moto-style bike (back hall).
  motorcycle() {
    const g = new THREE.Group();
    for (const x of [-1.35, 1.35]) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.2, 10, 24), mat('#141414', { roughness: 0.9 }));
      tire.position.set(x, 0.95, 0);
      g.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 12), mat('#888', { metalness: 0.7 }));
      hub.rotation.x = Math.PI / 2;
      hub.position.set(x, 0.95, 0);
      g.add(hub);
    }
    box(g, 2.0, 0.8, 0.5, '#1c1c1c', -0.1, 1.1, 0);
    box(g, 1.5, 0.25, 0.6, '#2a2018', -0.4, 1.95, 0);
    const fork = box(g, 0.12, 1.8, 0.12, '#222', 1.2, 0.95, 0);
    fork.rotation.z = 0.35;
    box(g, 0.12, 0.12, 1.6, '#111', 0.95, 2.65, 0);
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
    box(g, 2.6, 2.6, 1.7, f.c, 0, 0.3, 0);
    box(g, 2.4, 2.2, 0.03, front, 0, 0.5, 0.86);
    box(g, 2.7, 0.15, 1.8, '#f2f2f0', 0, 2.9, 0, { roughness: 0.2 });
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
    g.add(ball);
    return g;
  },

  // Countertop gear from the kitchen photos.
  sink() {
    const g = new THREE.Group();
    box(g, 1.9, 0.06, 1.4, '#f4f4f2', 0, 0, 0, { roughness: 0.2 });
    box(g, 1.6, 0.02, 1.1, '#d9dcde', 0, 0.06, 0, { roughness: 0.2 });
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

  // Black surfboard leaning against the wall.
  surfboard(f) {
    const g = new THREE.Group();
    const board = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat(f.c || '#1b1b1d', { roughness: 0.5 }));
    board.scale.set(f.w / 2, f.h / 2, 0.12);
    board.position.set(0, f.h / 2, 0);
    board.rotation.x = -0.12;
    g.add(board);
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
  fan() {
    const g = new THREE.Group();
    cyl(g, 0.04, 0.04, 15 - 11.8, '#111', 0, 0.3, 0, 6);
    cyl(g, 0.35, 0.3, 0.35, '#111', 0, 0, 0, 16);
    for (let i = 0; i < 3; i++) {
      const blade = box(g, 2.3, 0.04, 0.42, '#8a4a28', 0, 0.1, 0);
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
      return [2.0, 1.7];
    case 'speaker':
      return [0.9, 0.9];
    case 'amp':
      return [2.0, 1.2];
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
