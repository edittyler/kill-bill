import * as THREE from 'three';

// Procedural canvas textures for floors, rugs, art and signs, plus loaders
// for the decor images cropped from the Vagrants HQ renders.

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

// Small deterministic PRNG so textures look the same on every load.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finish(c, repeat = null) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  return t;
}

function woodPlanks(base, seed) {
  const [c, g] = canvas(512, 512);
  const r = rng(seed);
  const plankH = 512 / 8;
  for (let row = 0; row < 8; row++) {
    let x = -r() * 300;
    while (x < 512) {
      const len = 220 + r() * 260;
      const l = 0.9 + r() * 0.2;
      g.fillStyle = shade(base, l);
      g.fillRect(x, row * plankH, len, plankH);
      g.strokeStyle = 'rgba(60,35,15,0.10)';
      for (let k = 0; k < 6; k++) {
        const y = row * plankH + r() * plankH;
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x + len * 0.3, y + r() * 6 - 3, x + len * 0.6, y + r() * 6 - 3, x + len, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(40,25,10,0.35)';
      g.fillRect(x, row * plankH, 2, plankH);
      x += len;
    }
    g.fillStyle = 'rgba(40,25,10,0.30)';
    g.fillRect(0, row * plankH, 512, 2);
  }
  return finish(c, true);
}

function concrete() {
  const [c, g] = canvas(512, 512);
  const r = rng(7);
  g.fillStyle = '#b4b1ab';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 150 + r() * 60;
    g.fillStyle = `rgba(${v},${v - 2},${v - 6},0.18)`;
    g.fillRect(r() * 512, r() * 512, 2 + r() * 3, 2 + r() * 3);
  }
  for (let i = 0; i < 25; i++) {
    g.fillStyle = `rgba(90,88,84,${0.04 + r() * 0.05})`;
    g.beginPath();
    g.arc(r() * 512, r() * 512, 20 + r() * 70, 0, Math.PI * 2);
    g.fill();
  }
  return finish(c, true);
}

function shade(hex, l) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(l);
  return `#${c.getHexString()}`;
}

function kilim() {
  const [c, g] = canvas(512, 512);
  const colors = ['#c23b2c', '#e9b13b', '#2a6f8f', '#3c3c3c', '#3f8a55', '#d9734a'];
  g.fillStyle = '#efe6d2';
  g.fillRect(0, 0, 512, 512);
  const r = rng(11);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 6; col++) {
      const cx = 42 + col * 85;
      const cy = 32 + row * 64;
      g.fillStyle = colors[(row + col * 2) % colors.length];
      g.beginPath();
      g.moveTo(cx, cy - 24);
      g.lineTo(cx + 34, cy);
      g.lineTo(cx, cy + 24);
      g.lineTo(cx - 34, cy);
      g.closePath();
      g.fill();
      g.fillStyle = colors[(row * 3 + col + 1) % colors.length];
      g.fillRect(cx - 8, cy - 8, 16, 16);
      if (r() > 0.5) {
        g.fillStyle = '#efe6d2';
        g.fillRect(cx - 3, cy - 3, 6, 6);
      }
    }
  }
  g.strokeStyle = '#2b2b2b';
  g.lineWidth = 14;
  g.strokeRect(7, 7, 498, 498);
  return finish(c);
}

function zebra() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#f2efe8';
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#1b1b1b';
  for (let i = 0; i < 18; i++) {
    g.lineWidth = 10 + (i % 3) * 4;
    g.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.05) {
      const rad = 18 + i * 15 + Math.sin(a * 5 + i) * 6;
      const x = 256 + Math.cos(a) * rad;
      const y = 256 + Math.sin(a) * rad * 0.9;
      if (a === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  return finish(c);
}

function geo() {
  const [c, g] = canvas(512, 512);
  const colors = ['#d6453c', '#2d2d2d', '#e8d9b5', '#9bb39a', '#e9a37a'];
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 10; col++) {
      g.fillStyle = colors[(row * 3 + col * 7) % colors.length];
      const x = col * 51.2;
      const y = row * 51.2;
      g.beginPath();
      g.moveTo(x, y + 25);
      g.lineTo(x + 25, y);
      g.lineTo(x + 51, y + 25);
      g.lineTo(x + 25, y + 51);
      g.closePath();
      g.fill();
    }
  }
  return finish(c);
}

function stripe() {
  const [c, g] = canvas(512, 512);
  const colors = ['#efe2c6', '#e6d3ad', '#d86b5b', '#5aa6b0', '#efe2c6', '#e2c98f'];
  for (let i = 0; i < 64; i++) {
    g.fillStyle = colors[i % colors.length];
    g.fillRect(i * 8, 0, 8, 512);
  }
  return finish(c);
}

function art(seed, dark) {
  const [c, g] = canvas(256, 320);
  const r = rng(seed);
  g.fillStyle = dark ? '#e9e6df' : '#f3efe6';
  g.fillRect(0, 0, 256, 320);
  g.strokeStyle = '#1b1b1b';
  g.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    g.beginPath();
    const y = 30 + i * 6.5;
    g.moveTo(20, y);
    for (let x = 20; x <= 236; x += 12) g.lineTo(x, y + Math.sin(x * 0.05 + seed + i * 0.2) * 10 * r());
    g.stroke();
  }
  return finish(c);
}

function blankTv() {
  const [c, g] = canvas(256, 144);
  const grad = g.createLinearGradient(0, 0, 256, 144);
  grad.addColorStop(0, '#141a22');
  grad.addColorStop(1, '#05070a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 144);
  return finish(c);
}

export function signTexture(text, bg = '#b3261e', fg = '#ffffff') {
  const [c, g] = canvas(256, 96);
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 96);
  g.fillStyle = fg;
  g.font = 'bold 54px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 50);
  return finish(c);
}

const IMAGE_DECOR = ['lincoln', 'vagrants', 'collage', 'tv-edit'];

export async function loadTextures() {
  const loader = new THREE.TextureLoader();
  const base = import.meta.env.BASE_URL;
  const images = await Promise.all(
    IMAGE_DECOR.map(
      (name) =>
        new Promise((resolve) => {
          loader.load(
            `${base}textures/${name}.jpg`,
            (t) => {
              t.colorSpace = THREE.SRGBColorSpace;
              t.anisotropy = 8;
              resolve([name, t]);
            },
            undefined,
            () => resolve([name, null]),
          );
        }),
    ),
  );

  const tex = Object.fromEntries(images);
  Object.assign(tex, {
    wood: woodPlanks('#c99d6e', 3),
    woodLight: woodPlanks('#cdbfae', 5),
    concrete: concrete(),
    kilim: kilim(),
    zebra: zebra(),
    geo: geo(),
    stripe: stripe(),
    tv: blankTv(),
    art1: art(1, false),
    art2: art(2, true),
    art3: art(3, false),
    art4: art(4, true),
    art5: art(5, false),
  });
  return tex;
}
