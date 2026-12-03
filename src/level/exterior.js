import * as THREE from 'three';

// What you see out of the office windows: four painted backdrops standing
// around the building plus the ground below, drawn from the street view of
// 230 Somerville Ave and the views in the office photos (not copied from any
// imagery). Second-floor office: the street is 12 ft below the office floor.
//
//   north (back, kitchen photo): tan apartment blocks, bare trees, a blue
//     steel bridge railing.
//   east (meeting room photo): dark modern apartment blocks and the beige
//     triple-decker with its zig-zag fire escape next door.
//   south (Somerville Ave): brick shops and triple-deckers across the street,
//     utility poles, cobra-head streetlights.
//   west: the low brick neighbour with a red sign band, then houses.

const GROUND = -12;
const TOP = 48;
const H = TOP - GROUND;
const BOX = { x0: -30, x1: 100, z0: -40, z1: 90 };
const PX = 15; // canvas pixels per foot

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// A canvas `len` feet wide covering GROUND..TOP, drawn in feet.
function sheet(len, night, draw, seed) {
  const c = document.createElement('canvas');
  c.width = Math.min(4096, Math.round(len * PX));
  c.height = Math.round(H * PX);
  const g = c.getContext('2d');
  const k = c.width / len;
  // Feet -> pixels: x from the left, y is height above the street.
  const X = (x) => x * k;
  const Y = (y) => c.height - y * k;
  const r = rng(seed);
  // Sky.
  const sky = g.createLinearGradient(0, 0, 0, c.height);
  if (night) {
    sky.addColorStop(0, '#060b18');
    sky.addColorStop(0.55, '#14203a');
    sky.addColorStop(0.8, '#3a3240'); // city glow near the horizon
  } else {
    sky.addColorStop(0, '#8fb4d9');
    sky.addColorStop(0.7, '#cfe0ee');
    sky.addColorStop(0.85, '#e8eef2');
  }
  g.fillStyle = sky;
  g.fillRect(0, 0, c.width, c.height);
  if (night) {
    g.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 40; i++) g.fillRect(r() * c.width, r() * c.height * 0.35, 1.5, 1.5);
  }
  draw({ g, X, Y, k, r, night, len });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---- building blocks (feet) -------------------------------------------------

const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};

function windowsGrid(ctx, x, w, y0, floors, floorH, cols, ww, wh, opts = {}) {
  const { g, X, Y, k, r, night } = ctx;
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < cols; i++) {
      const cx = x + (w * (i + 0.5)) / cols;
      const wy = y0 + f * floorH + (opts.sill ?? 3);
      const lit = night && r() < (opts.lit ?? 0.35);
      g.fillStyle = night ? (lit ? (r() < 0.25 ? '#cfe3ff' : '#f6c978') : '#0d1426') : '#5f7488';
      g.fillRect(X(cx - ww / 2), Y(wy + wh), ww * k, wh * k);
      if (lit) {
        g.fillStyle = 'rgba(255,210,140,0.18)';
        g.fillRect(X(cx - ww / 2 - 0.6), Y(wy + wh + 0.6), (ww + 1.2) * k, (wh + 1.2) * k);
        if (r() < 0.5) {
          g.fillStyle = 'rgba(80,50,30,0.55)'; // half-drawn shade
          g.fillRect(X(cx - ww / 2), Y(wy + wh), ww * k, wh * 0.35 * k);
        }
      }
      if (!opts.noTrim) {
        g.fillStyle = opts.trim || (night ? '#2a2c33' : '#efece4');
        g.fillRect(X(cx - ww / 2 - 0.25), Y(wy), (ww + 0.5) * k, 0.3 * k);
        g.fillRect(X(cx - ww / 2 - 0.25), Y(wy + wh + 0.3), (ww + 0.5) * k, 0.3 * k);
      }
    }
  }
}

function brick(ctx, x, w, h, opts = {}) {
  const { g, X, Y, k, night } = ctx;
  const base = opts.color || '#8b4430';
  g.fillStyle = night ? shade(base, 0.28) : base;
  g.fillRect(X(x), Y(h), w * k, h * k);
  // Mortar courses.
  g.fillStyle = night ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.07)';
  for (let y = 0.6; y < h; y += 0.6) g.fillRect(X(x), Y(y), w * k, 0.06 * k);
  // Coping along the roof.
  g.fillStyle = night ? '#2a2a2e' : '#cfcac0';
  g.fillRect(X(x - 0.2), Y(h + 0.4), (w + 0.4) * k, 0.4 * k);
  const floors = Math.max(1, Math.floor(h / 11));
  if (opts.store) {
    // Ground-floor storefront with a sign band.
    g.fillStyle = opts.band || (night ? '#3a1414' : '#b3261e');
    g.fillRect(X(x + 1), Y(12), (w - 2) * k, 1.6 * k);
    g.fillStyle = ctx.night ? 'rgba(255,220,170,0.75)' : '#6f8496';
    g.fillRect(X(x + 2), Y(9.5), (w - 4) * k, 7 * k);
    g.fillStyle = night ? '#141414' : '#2a2a2a';
    for (let i = 1; i < 4; i++) g.fillRect(X(x + 2 + ((w - 4) * i) / 4), Y(9.5), 0.25 * k, 7 * k);
    if (opts.sign) {
      g.fillStyle = night ? '#ffd9a8' : '#ffffff';
      g.font = `bold ${Math.round(1.1 * k)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.fillText(opts.sign, X(x + w / 2), Y(10.6));
    }
    if (floors > 1) windowsGrid(ctx, x, w, 11, floors - 1, 11, Math.max(2, Math.round(w / 9)), 3.2, 4.6);
  } else {
    windowsGrid(ctx, x, w, 0, floors, 11, Math.max(2, Math.round(w / 9)), 3.4, 4.8);
  }
}

function tripleDecker(ctx, x, w, opts = {}) {
  const { g, X, Y, k, night } = ctx;
  const h = 34;
  const base = opts.color || '#d8cbae';
  g.fillStyle = night ? shade(base, 0.25) : base;
  g.fillRect(X(x), Y(h), w * k, h * k);
  g.fillStyle = night ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.06)';
  for (let y = 0.5; y < h; y += 0.5) g.fillRect(X(x), Y(y), w * k, 0.05 * k);
  // Gable / flat roof cornice.
  g.fillStyle = night ? '#1c1c20' : '#efeae0';
  g.fillRect(X(x - 0.8), Y(h + 1.2), (w + 1.6) * k, 1.2 * k);
  windowsGrid(ctx, x + w * 0.35, w * 0.65, 0, 3, 11, 2, 2.6, 5, { lit: 0.45 });
  // Stacked porches on the left third.
  const pw = w * 0.32;
  for (let f = 0; f < 3; f++) {
    const y = f * 11 + 1.5;
    g.fillStyle = night ? '#191a1e' : '#f2eee6';
    g.fillRect(X(x + 0.5), Y(y + 0.5), pw * k, 0.5 * k);
    g.fillRect(X(x + 0.5), Y(y + 3.4), pw * k, 0.25 * k);
    for (let i = 0; i <= 6; i++) g.fillRect(X(x + 0.5 + (pw * i) / 6), Y(y + 3.4), 0.15 * k, 3 * k);
    g.fillRect(X(x + 0.5), Y(y + 10.5), 0.5 * k, 10 * k);
    g.fillRect(X(x + 0.5 + pw - 0.5), Y(y + 10.5), 0.5 * k, 10 * k);
  }
  if (opts.fireEscape) fireEscape(ctx, x + w - 1, 3);
}

function fireEscape(ctx, x, floors) {
  const { g, X, Y, k } = ctx;
  g.strokeStyle = ctx.night ? '#050507' : '#141414';
  g.lineWidth = 0.25 * k;
  for (let f = 0; f < floors; f++) {
    const y = f * 11 + 11;
    g.beginPath();
    g.moveTo(X(x - 8), Y(y));
    g.lineTo(X(x), Y(y));
    g.moveTo(X(x - 8), Y(y + 3));
    g.lineTo(X(x), Y(y + 3));
    // Stair down to the landing below.
    g.moveTo(X(f % 2 ? x - 8 : x), Y(y));
    g.lineTo(X(f % 2 ? x : x - 8), Y(y - 11));
    g.stroke();
    for (let i = 0; i <= 8; i += 1) {
      g.beginPath();
      g.moveTo(X(x - 8 + i), Y(y));
      g.lineTo(X(x - 8 + i), Y(y + 3));
      g.stroke();
    }
  }
}

function modern(ctx, x, w, h, opts = {}) {
  const { g, X, Y, k, night } = ctx;
  g.fillStyle = night ? '#16181d' : opts.color || '#4a4e56';
  g.fillRect(X(x), Y(h), w * k, h * k);
  g.fillStyle = night ? '#1f2229' : '#5c616a';
  for (let y = 10; y < h; y += 10) g.fillRect(X(x), Y(y), w * k, 0.4 * k);
  windowsGrid(ctx, x, w, 0, Math.floor(h / 10), 10, Math.round(w / 6), 4.2, 6, { sill: 2, lit: 0.4, noTrim: true });
}

function garage(ctx, x, w) {
  const { g, X, Y, k, night } = ctx;
  g.fillStyle = night ? '#24242a' : '#b8b2a8';
  g.fillRect(X(x), Y(14), w * k, 14 * k);
  g.fillStyle = night ? '#2f3036' : '#9a968e';
  g.fillRect(X(x + 2), Y(10), (w - 4) * k, 10 * k);
  g.fillStyle = night ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.12)';
  for (let y = 0.6; y < 10; y += 0.6) g.fillRect(X(x + 2), Y(y), (w - 4) * k, 0.06 * k);
}

function tree(ctx, x, h) {
  const { g, X, Y, k, r, night } = ctx;
  g.strokeStyle = night ? '#08090c' : '#4a3a2c';
  const branch = (x0, y0, len, ang, depth) => {
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    g.lineWidth = Math.max(1, depth * 0.12 * k);
    g.beginPath();
    g.moveTo(X(x0), Y(y0));
    g.lineTo(X(x1), Y(y1));
    g.stroke();
    if (depth > 1) for (let i = 0; i < 2; i++) branch(x1, y1, len * (0.62 + r() * 0.15), ang + (i ? 0.45 : -0.45) + (r() - 0.5) * 0.3, depth - 1);
  };
  branch(x, 0, h * 0.32, Math.PI / 2, 6);
}

function pole(ctx, x, wiresTo) {
  const { g, X, Y, k, night } = ctx;
  g.fillStyle = night ? '#0b0b0d' : '#5a4a3a';
  g.fillRect(X(x - 0.35), Y(34), 0.7 * k, 34 * k);
  g.fillRect(X(x - 3), Y(31), 6 * k, 0.4 * k);
  g.strokeStyle = night ? 'rgba(10,10,12,0.9)' : 'rgba(30,30,30,0.8)';
  g.lineWidth = Math.max(1, 0.08 * k);
  if (wiresTo != null) {
    for (const [dy, dx] of [[31, -2.6], [31, 2.6], [28, 0]]) {
      g.beginPath();
      g.moveTo(X(x + dx), Y(dy));
      g.quadraticCurveTo(X((x + wiresTo) / 2), Y(dy - 2.5), X(wiresTo + dx), Y(dy));
      g.stroke();
    }
  }
}

function streetlight(ctx, x, dir = 1) {
  const { g, X, Y, k, night } = ctx;
  g.fillStyle = night ? '#0b0b0d' : '#6b6b6b';
  g.fillRect(X(x - 0.25), Y(26), 0.5 * k, 26 * k);
  g.fillRect(X(Math.min(x, x + dir * 7)), Y(26), 7 * k, 0.35 * k);
  const hx = x + dir * 7;
  g.fillRect(X(hx - 1.2), Y(26.2), 2.4 * k, 0.7 * k);
  if (night) {
    const glow = g.createRadialGradient(X(hx), Y(25.4), 2, X(hx), Y(25.4), 9 * k);
    glow.addColorStop(0, 'rgba(255,190,110,0.85)');
    glow.addColorStop(0.15, 'rgba(255,160,80,0.35)');
    glow.addColorStop(1, 'rgba(255,150,70,0)');
    g.fillStyle = glow;
    g.fillRect(X(hx - 9), Y(34), 18 * k, 18 * k);
    g.fillStyle = '#ffe2b0';
    g.fillRect(X(hx - 0.9), Y(25.6), 1.8 * k, 0.3 * k);
  }
}

function car(ctx, x, color) {
  const { g, X, Y, k, night } = ctx;
  g.fillStyle = night ? shade(color, 0.35) : color;
  g.beginPath();
  g.moveTo(X(x), Y(1.2));
  g.lineTo(X(x + 15), Y(1.2));
  g.lineTo(X(x + 15), Y(3));
  g.lineTo(X(x + 12), Y(3.4));
  g.lineTo(X(x + 10), Y(5));
  g.lineTo(X(x + 4), Y(5));
  g.lineTo(X(x + 2), Y(3.4));
  g.lineTo(X(x), Y(3));
  g.closePath();
  g.fill();
  g.fillStyle = night ? '#0a0d14' : '#3a4654';
  g.fillRect(X(x + 4.4), Y(4.7), 5.3 * k, 1.3 * k);
  g.fillStyle = '#0c0c0e';
  for (const wx of [x + 3, x + 12]) {
    g.beginPath();
    g.arc(X(wx), Y(1.2), 1.1 * k, 0, Math.PI * 2);
    g.fill();
  }
}

function fence(ctx, x0, x1, h = 6) {
  const { g, X, Y, k, night } = ctx;
  g.strokeStyle = night ? 'rgba(90,95,105,0.6)' : 'rgba(110,110,110,0.7)';
  g.lineWidth = 1;
  for (let x = x0; x < x1; x += 0.7) {
    g.beginPath();
    g.moveTo(X(x), Y(0));
    g.lineTo(X(x + 0.7), Y(h));
    g.moveTo(X(x + 0.7), Y(0));
    g.lineTo(X(x), Y(h));
    g.stroke();
  }
}


// Large light civic block (the police station across Somerville Ave): pale
// panels, long ribbon windows, flat roof with rooftop units, a flagpole.
function civic(ctx, x, w, h) {
  const { g, X, Y, k, r, night } = ctx;
  g.fillStyle = night ? '#2a2d33' : '#e4e2dc';
  g.fillRect(X(x), Y(h), w * k, h * k);
  g.fillStyle = night ? '#23262b' : '#cfccc4';
  for (let px = x; px < x + w; px += 6) g.fillRect(X(px), Y(h), 0.15 * k, h * k);
  for (let f = 0; f < Math.floor(h / 12); f++) {
    const y = 4 + f * 12;
    g.fillStyle = night ? '#0d1426' : '#6f8596';
    g.fillRect(X(x + 2), Y(y + 4), (w - 4) * k, 4 * k);
    if (night) for (let px = x + 2; px < x + w - 4; px += 5) if (r() < 0.4) {
      g.fillStyle = r() < 0.5 ? '#dfe9ff' : '#f3d79a';
      g.fillRect(X(px), Y(y + 4), 4.4 * k, 4 * k);
    }
  }
  g.fillStyle = night ? '#1c1e22' : '#b9b6ae';
  for (const ux of [x + w * 0.2, x + w * 0.55, x + w * 0.8]) g.fillRect(X(ux), Y(h + 3), 6 * k, 3 * k);
  g.fillStyle = night ? '#0b0b0d' : '#8a8a8a';
  g.fillRect(X(x + w - 3), Y(h + 14), 0.2 * k, 14 * k);
  g.fillStyle = night ? '#3a1d22' : '#b22234';
  g.fillRect(X(x + w - 2.8), Y(h + 14), 3 * k, 1.8 * k);
  // Entrance canopy and lit lobby.
  g.fillStyle = night ? '#ffe0b0' : '#5b6f80';
  g.fillRect(X(x + w * 0.4), Y(8), 10 * k, 8 * k);
  g.fillStyle = night ? '#16181c' : '#8f8c85';
  g.fillRect(X(x + w * 0.4 - 2), Y(9), 14 * k, 1 * k);
}

// Brick fire station: tall red apparatus bay doors, windows above.
function fireStation(ctx, x, w, h) {
  const { g, X, Y, k, night } = ctx;
  brick(ctx, x, w, h, { color: '#8c3a2a' });
  const bays = 3;
  for (let i = 0; i < bays; i++) {
    const bx = x + 2 + ((w - 4) * i) / bays;
    const bw = (w - 4) / bays - 1.5;
    g.fillStyle = night ? '#3a0f0c' : '#b3261e';
    g.fillRect(X(bx), Y(12), bw * k, 12 * k);
    g.fillStyle = night ? 'rgba(255,210,150,0.55)' : '#7d97ab';
    g.fillRect(X(bx + 0.8), Y(9), (bw - 1.6) * k, 1.4 * k);
    g.fillStyle = night ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.15)';
    for (let y = 1; y < 12; y += 1.5) g.fillRect(X(bx), Y(y), bw * k, 0.1 * k);
  }
}

// Low auto shop / collision centre: wide pale block with roll-up bays.
function autoShop(ctx, x, w, h = 16) {
  const { g, X, Y, k, night } = ctx;
  g.fillStyle = night ? '#25262b' : '#d6d2c8';
  g.fillRect(X(x), Y(h), w * k, h * k);
  g.fillStyle = night ? '#2a1414' : '#2f5d8a';
  g.fillRect(X(x), Y(h), w * k, 1.6 * k);
  const n = Math.max(2, Math.floor(w / 13));
  for (let i = 0; i < n; i++) {
    const bx = x + 1.5 + ((w - 3) * i) / n;
    g.fillStyle = night ? '#303138' : '#a9a59c';
    g.fillRect(X(bx), Y(10), ((w - 3) / n - 2) * k, 10 * k);
    g.fillStyle = night ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.12)';
    for (let y = 0.7; y < 10; y += 0.7) g.fillRect(X(bx), Y(y), ((w - 3) / n - 2) * k, 0.06 * k);
  }
}

function parking(ctx, x0, x1) {
  const colors = ['#2b2f36', '#9a1f24', '#c9c9c9', '#3a4a5c', '#1d1d1f'];
  let i = 0;
  for (let x = x0; x < x1 - 14; x += 16) car(ctx, x, colors[i++ % colors.length]);
}

// ---- the four sides ------------------------------------------------------------

// Matched to the satellite view of 230 Somerville Ave. In the game the street
// side is +z; real compass: game +z = north-east (Somerville Ave), game +x =
// north-west, game -z = south-west, game -x = south-east.
const SIDES = {
  // Behind the building (back, kitchen window): dense triple-deckers and the
  // auto collision centre; seen looking -z, left = game -x.
  north(ctx) {
    autoShop(ctx, 0, 30, 17);
    tree(ctx, 32, 28);
    tripleDecker(ctx, 36, 22, { color: '#9fb1bb' });
    // Tan apartment block straight out the kitchen window (kitchen photo).
    brick(ctx, 60, 32, 40, { color: '#c4a77c' });
    tree(ctx, 74, 26);
    tripleDecker(ctx, 95, 22, { color: '#d9c9a4' });
    tripleDecker(ctx, 119, 22, { color: '#b6bfae' });
    fence(ctx, 0, ctx.len, 6);
  },
  // North-west along Somerville Ave: the beige triple-decker with the fire
  // escape next door (street end, right) and the towers toward Union Square
  // behind (meeting room photo). Looking +x, left = game -z (back).
  east(ctx) {
    modern(ctx, 0, 40, 60);
    modern(ctx, 44, 30, 70, { color: '#3e434b' });
    modern(ctx, 78, 24, 52);
    tripleDecker(ctx, 104, 24, { color: '#d6c8a8', fireEscape: true });
    fence(ctx, 100, 130, 6);
    pole(ctx, 128);
  },
  // Across Somerville Ave (Edit Suite and Studio windows): parking and an
  // auto body shop, the brick fire station, the long white police station,
  // Merriam St, then triple-deckers and the florist on the corner. Looking
  // +z, left = game +x (north-west).
  south(ctx) {
    autoShop(ctx, 0, 20, 15);
    parking(ctx, 20, 26);
    fireStation(ctx, 24, 26, 26);
    civic(ctx, 52, 50, 30);
    tripleDecker(ctx, 108, 22, { color: '#a9b8bd' });
    brick(ctx, 104, 4, 12, { color: '#7a3c2c' });
    brick(ctx, 120, 12, 14, { color: '#8a4532', store: true, sign: 'FLORIST', band: '#3c5a3a' });
    for (const x of [6, 46, 86, 126]) pole(ctx, x, x + 40 < 130 ? x + 40 : null);
    for (const x of [20, 70, 112]) streetlight(ctx, x, -1);
    car(ctx, 56, '#3a4a5c');
    car(ctx, 88, '#c9c9c9');
  },
  // South-east along Somerville Ave: the low brick neighbour with the red
  // band (street view), the auto centre and the sports club beyond. Looking
  // -x, left = game +z (street).
  west(ctx) {
    brick(ctx, 0, 38, 16, { color: '#9a5a42', store: true, sign: '', band: '#c0392b' });
    tree(ctx, 42, 28);
    autoShop(ctx, 46, 34, 18);
    tripleDecker(ctx, 84, 22, { color: '#cdbf9e' });
    tripleDecker(ctx, 108, 22, { color: '#b9c3b6' });
    streetlight(ctx, 6, 1);
    pole(ctx, 2, 40);
    pole(ctx, 40, null);
    const { g, X, Y, k, night } = ctx;
    for (const x of [3, 9, 15]) {
      g.fillStyle = night ? '#5a2a10' : '#e8661a';
      g.fillRect(X(x), Y(3.2), 1.8 * k, 3.2 * k);
      g.fillStyle = night ? '#8a8a8a' : '#ffffff';
      g.fillRect(X(x), Y(2.4), 1.8 * k, 0.4 * k);
      g.fillRect(X(x), Y(1.2), 1.8 * k, 0.4 * k);
    }
  },
};

function groundTexture(night) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const W = BOX.x1 - BOX.x0;
  const D = BOX.z1 - BOX.z0;
  const X = (x) => ((x - BOX.x0) / W) * 1024;
  const Z = (z) => ((z - BOX.z0) / D) * 1024;
  g.fillStyle = night ? '#121317' : '#55565a';
  g.fillRect(0, 0, 1024, 1024);
  // Sidewalks around the building and along the far side of the street.
  g.fillStyle = night ? '#1c1d21' : '#9d9b95';
  g.fillRect(X(BOX.x0), Z(62), 1024, Z(68) - Z(62));
  g.fillRect(X(BOX.x0), Z(84), 1024, Z(90) - Z(84));
  // Somerville Ave: lane lines.
  g.fillStyle = night ? '#6a5a20' : '#e3c13a';
  g.fillRect(X(BOX.x0), Z(75.8), 1024, 3);
  g.fillRect(X(BOX.x0), Z(76.4), 1024, 3);
  g.fillStyle = night ? '#55555a' : '#f2f2f2';
  for (let x = BOX.x0; x < BOX.x1; x += 12) g.fillRect(X(x), Z(70.5), (X(x + 6) - X(x)), 2);
  if (night) {
    for (const x of [-4, 46, 82]) {
      const gl = g.createRadialGradient(X(x), Z(80), 2, X(x), Z(80), 90);
      gl.addColorStop(0, 'rgba(255,170,90,0.45)');
      gl.addColorStop(1, 'rgba(255,170,90,0)');
      g.fillStyle = gl;
      g.fillRect(X(x) - 90, Z(80) - 90, 180, 180);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildExterior(night) {
  const group = new THREE.Group();
  group.name = 'exterior';
  const W = BOX.x1 - BOX.x0;
  const D = BOX.z1 - BOX.z0;
  const mk = (tex) => new THREE.MeshBasicMaterial({ map: tex, fog: false, toneMapped: false, color: night ? '#ffffff' : '#f2f2f2' });
  const side = (name, len, seed, place) => {
    const tex = sheet(len, night, (ctx) => SIDES[name](ctx), seed);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, H), mk(tex));
    place(m);
    m.position.y = GROUND + H / 2;
    m.userData.backdrop = true;
    group.add(m);
  };
  side('north', W, 11, (m) => m.position.set((BOX.x0 + BOX.x1) / 2, 0, BOX.z0));
  side('south', W, 12, (m) => {
    m.rotation.y = Math.PI;
    m.position.set((BOX.x0 + BOX.x1) / 2, 0, BOX.z1);
  });
  side('east', D, 13, (m) => {
    m.rotation.y = -Math.PI / 2;
    m.position.set(BOX.x1, 0, (BOX.z0 + BOX.z1) / 2);
  });
  side('west', D, 14, (m) => {
    m.rotation.y = Math.PI / 2;
    m.position.set(BOX.x0, 0, (BOX.z0 + BOX.z1) / 2);
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mk(groundTexture(night)));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((BOX.x0 + BOX.x1) / 2, GROUND, (BOX.z0 + BOX.z1) / 2);
  ground.userData.backdrop = true;
  group.add(ground);
  return group;
}
