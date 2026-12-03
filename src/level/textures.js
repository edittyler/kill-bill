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

// Vertical wood boards with dark grooves, for the logo wall. Drawn for one
// 5.8 x 12 ft wall face: 8 boards across, grain running up the boards.
function woodPanel() {
  const [c, g] = canvas(512, 1024);
  const r = rng(21);
  const boards = 8;
  const bw = 512 / boards;
  for (let b = 0; b < boards; b++) {
    const x = b * bw;
    g.fillStyle = shade('#a8683a', 0.88 + r() * 0.22);
    g.fillRect(x, 0, bw, 1024);
    for (let k = 0; k < 14; k++) {
      const gx = x + 4 + r() * (bw - 8);
      g.strokeStyle = `rgba(70,35,12,${0.08 + r() * 0.12})`;
      g.lineWidth = 1 + r() * 2;
      g.beginPath();
      g.moveTo(gx, 0);
      for (let y = 0; y <= 1024; y += 64) g.lineTo(gx + Math.sin(y * 0.01 + k) * 3 * r(), y);
      g.stroke();
    }
    // Groove between boards, with a little highlight on the edge.
    g.fillStyle = 'rgba(30,14,4,0.85)';
    g.fillRect(x, 0, 3, 1024);
    g.fillStyle = 'rgba(255,220,170,0.18)';
    g.fillRect(x + 3, 0, 2, 1024);
  }
  return finish(c);
}

// Shaggy off-white rug from the meeting room photos.
function shag() {
  const [c, g] = canvas(512, 512);
  const r = rng(33);
  g.fillStyle = '#cfc3b0';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26000; i++) {
    const v = 150 + r() * 105;
    g.strokeStyle = `rgba(${v},${v - 10},${v - 25},0.55)`;
    g.lineWidth = 1 + r() * 2;
    const x = r() * 512;
    const y = r() * 512;
    const a = r() * Math.PI * 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7);
    g.stroke();
  }
  return finish(c);
}

// Stand-ins for the small-office art (painted from the photos).
function poster(draw, w = 256, h = 336) {
  const [c, g] = canvas(w, h);
  draw(g, w, h);
  return finish(c);
}
function newport() {
  return poster((g, w, h) => {
    g.fillStyle = '#f3ecd9'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f6f8b'; g.fillRect(16, 16, w - 32, h - 32);
    g.fillStyle = '#e9c46a'; g.fillRect(16, h * 0.55, w - 32, h * 0.2);
    g.fillStyle = '#d9472b'; g.beginPath(); g.ellipse(w / 2, h * 0.5, 40, 70, -0.3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c98a2e'; g.beginPath(); g.ellipse(w / 2 - 10, h * 0.42, 34, 22, -0.6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f2e6c4'; g.font = 'bold 30px system-ui'; g.textAlign = 'center';
    g.fillText('NEWPORT FOLK', w / 2, h - 46);
  });
}
function whiteboard() {
  return poster((g, w, h) => {
    g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2a5bd7'; g.lineWidth = 3;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(20, 30 + i * 34); g.lineTo(60 + ((i * 53) % 150), 30 + i * 34); g.stroke(); }
    g.strokeStyle = '#d33'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(40, 230 + i * 26); g.lineTo(200, 230 + i * 26); g.stroke(); }
  }, 256, 186);
}
function bluePhoto(seed) {
  return poster((g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#5f7f86'); gr.addColorStop(1, '#0f1d24');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8ecea'; g.beginPath(); g.arc(w * 0.55, h * 0.35, seed ? 14 : 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#26363c'; g.beginPath(); g.ellipse(w * 0.55, h * 0.6, w * 0.25, h * 0.08, 0, 0, Math.PI * 2); g.fill();
  }, seed ? 400 : 220, 250);
}
function diamond() {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#1d1d22'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(220,220,225,0.55)'; g.lineWidth = 3;
  for (let i = -512; i < 1024; i += 48) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 512, 512); g.stroke();
    g.beginPath(); g.moveTo(i, 512); g.lineTo(i + 512, 0); g.stroke();
  }
  return finish(c);
}

// ---- West-wing stand-in art (painted after the office photos) ----
function abstractPaint(seed, palette, w = 384, h = 384, dark = false) {
  return poster((g) => {
    const r = rng(seed);
    g.fillStyle = dark ? '#1b1a1f' : '#f1ece2';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = palette[Math.floor(r() * palette.length)];
      g.globalAlpha = 0.75;
      g.beginPath();
      const x = r() * w, y = r() * h;
      g.ellipse(x, y, 20 + r() * 70, 12 + r() * 50, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.strokeStyle = '#141414';
    g.lineWidth = 5;
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.moveTo(r() * w, r() * h);
      for (let k = 0; k < 4; k++) g.quadraticCurveTo(r() * w, r() * h, r() * w, r() * h);
      g.stroke();
    }
  }, w, h);
}
function filmPoster(title, sub, bg, fg, w = 256, h = 364) {
  return poster((g) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, bg[0]);
    gr.addColorStop(1, bg[1]);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.beginPath();
    g.ellipse(w * 0.45, h * 0.55, w * 0.22, h * 0.3, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = fg;
    g.textAlign = 'center';
    const lines = title.split('\n');
    g.font = 'bold 34px system-ui, sans-serif';
    lines.forEach((l, i) => g.fillText(l, w / 2, 60 + i * 38));
    g.font = '13px system-ui, sans-serif';
    g.fillText(sub, w / 2, h - 24);
  }, w, h);
}
function desert() {
  return poster((g, w, h) => {
    g.fillStyle = '#9ec3cf'; g.fillRect(0, 0, w, h * 0.3);
    g.fillStyle = '#7a5a9a'; g.fillRect(0, h * 0.28, w, h * 0.06);
    g.fillStyle = '#d9612e'; g.fillRect(0, h * 0.34, w, h);
    g.fillStyle = '#4f8a4a';
    for (const x of [0.25, 0.32, 0.62]) { g.fillRect(w * x, h * 0.25, 12, h * 0.45); g.fillRect(w * x - 14, h * 0.4, 14, 8); g.fillRect(w * x - 14, h * 0.3, 6, 18); }
    g.fillStyle = '#3e6fa8'; g.beginPath(); g.ellipse(w * 0.45, h * 0.78, 34, 20, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3c8f8a'; g.beginPath(); g.ellipse(w * 0.85, h * 0.6, 30, 48, 0, 0, Math.PI * 2); g.fill();
  }, 512, 208);
}
function electWomen() {
  return poster((g, w, h) => {
    g.fillStyle = '#f2e27a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d6332b'; g.textAlign = 'center';
    g.font = 'bold 40px Georgia, serif'; g.fillText('ELECT', w / 2, 80);
    g.font = 'italic 24px Georgia, serif'; g.fillText('more', w / 2, 116);
    g.font = 'bold 40px Georgia, serif'; g.fillText('WOMEN', w / 2, 168);
  }, 180, 250);
}
function moose() {
  const [c, g] = canvas(256, 330);
  g.fillStyle = '#4a2c18';
  g.beginPath(); g.moveTo(80, 170); g.lineTo(176, 170); g.lineTo(150, 320); g.lineTo(106, 320); g.closePath(); g.fill(); // plaque
  g.fillStyle = '#6b4226';
  g.beginPath(); g.ellipse(128, 200, 40, 80, 0, 0, Math.PI * 2); g.fill(); // neck/head
  g.beginPath(); g.ellipse(150, 140, 34, 24, 0.3, 0, Math.PI * 2); g.fill(); // snout
  g.strokeStyle = '#5a3620'; g.lineWidth = 10; g.lineCap = 'round';
  for (const sx of [-1, 1]) {
    g.beginPath(); g.moveTo(128 + sx * 20, 120); g.lineTo(128 + sx * 80, 30); g.stroke();
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(128 + sx * (35 + k * 12), 95 - k * 18); g.lineTo(128 + sx * (60 + k * 18), 80 - k * 20); g.stroke(); }
  }
  g.fillStyle = '#f4f1ea'; g.beginPath(); g.arc(112, 128, 7, 0, 7); g.arc(140, 124, 7, 0, 7); g.fill();
  return finish(c);
}
function gong() {
  return poster((g, w, h) => {
    g.fillStyle = '#2a2622'; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    gr.addColorStop(0, '#d9b45a'); gr.addColorStop(0.7, '#c49a45'); gr.addColorStop(0.72, '#3a332b'); gr.addColorStop(1, '#2a2622');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(w / 2, h / 2, 18, 0, 7); g.fill();
    g.font = 'italic bold 30px Georgia, serif'; g.textAlign = 'center'; g.fillText('Zildjian', w / 2, h * 0.38);
  }, 256, 256);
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

// Red Persian-style kilim (Edit Suite photos): brick-red field, a stepped
// blue/rose medallion, rows of small cream-and-navy motifs and a stepped
// border with tassels at the short ends. Drawn for a 5 x 7 ft rug.
function kilimRed() {
  const [c, g] = canvas(512, 716);
  const W = 512;
  const H = 716;
  g.fillStyle = '#a8322a';
  g.fillRect(0, 0, W, H);
  const step = (cx, cy, rx, ry, color, n = 6) => {
    g.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const w = rx * (1 - i / n);
      const h = ry / n;
      g.fillRect(cx - w, cy - ry + i * h, w * 2, h + 1);
      g.fillRect(cx - w, cy + ry - (i + 1) * h, w * 2, h + 1);
    }
  };
  step(W / 2, H / 2, 210, 300, '#2c3f78', 9);
  step(W / 2, H / 2, 175, 255, '#d8877a', 9);
  step(W / 2, H / 2, 140, 210, '#a8322a', 9);
  step(W / 2, H / 2, 95, 150, '#3a5a9a', 8);
  step(W / 2, H / 2, 55, 90, '#efe2cc', 7);
  step(W / 2, H / 2, 28, 45, '#1f2a4a', 5);
  // Small motifs in the field corners.
  for (const [x, y] of [[90, 120], [422, 120], [90, 596], [422, 596], [70, 358], [442, 358]]) {
    step(x, y, 26, 16, '#efe2cc', 3);
    step(x, y, 13, 8, '#1f2a4a', 2);
  }
  // Stepped border.
  g.fillStyle = '#1f2a4a';
  g.fillRect(0, 0, W, 26);
  g.fillRect(0, H - 26, W, 26);
  g.fillRect(0, 0, 26, H);
  g.fillRect(W - 26, 0, 26, H);
  g.fillStyle = '#d8877a';
  for (let x = 30; x < W - 30; x += 40) {
    g.fillRect(x, 30, 20, 12);
    g.fillRect(x, H - 42, 20, 12);
  }
  for (let y = 50; y < H - 50; y += 40) {
    g.fillRect(30, y, 12, 20);
    g.fillRect(W - 42, y, 12, 20);
  }
  g.fillStyle = '#e9ddc6';
  for (let x = 2; x < W; x += 6) {
    g.fillRect(x, 0, 2, 8);
    g.fillRect(x, H - 8, 2, 8);
  }
  return finish(c);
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

// The old wooden console TV's new screen: our number and address.
function addressScreen() {
  const [c, g] = canvas(640, 320);
  const grad = g.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, '#f4f7fb');
  grad.addColorStop(1, '#dde6f0');
  g.fillStyle = grad;
  g.fillRect(0, 0, 640, 320);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#d0213f';
  g.font = '900 74px system-ui, sans-serif';
  g.fillText('857-400-8870', 320, 104);
  g.font = '800 46px system-ui, sans-serif';
  g.fillText('230 SOMERVILLE AVE', 320, 162);
  g.font = '800 33px system-ui, sans-serif';
  g.fillText('SOMERVILLE, MASSACHUSETTS', 320, 210);
  g.font = 'italic 38px "Brush Script MT", "Segoe Script", cursive';
  g.fillStyle = '#c42a3f';
  g.fillText('\u201Cit\u2019s gonna be great!\u201D', 320, 272);
  return finish(c);
}

// "*Flower Power*" in big red-orange retro script (production floor wall).
function flowerPower() {
  const [c, g] = canvas(1024, 460);
  g.clearRect(0, 0, 1024, 460);
  g.fillStyle = '#e8461f';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'italic 900 170px "Cooper Black", Georgia, serif';
  g.save();
  g.translate(512, 130);
  g.rotate(-0.06);
  g.fillText('Flower', 0, 0);
  g.restore();
  g.save();
  g.translate(540, 320);
  g.rotate(-0.06);
  g.fillText('Power', 0, 0);
  g.restore();
  g.font = '900 120px system-ui, sans-serif';
  g.fillText('*', 120, 330);
  g.fillText('*', 900, 120);
  g.fillText('*', 930, 380);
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

// Decor images: [name, file]. The two PNGs have transparent backgrounds.
const IMAGE_DECOR = [
  ['lincoln', 'lincoln.jpg'],
  ['collage', 'collage.jpg'],
  ['tv-edit', 'tv-edit.jpg'],
  ['vagrants-logo', 'vagrants-logo.png'],
  ['films-hit-different', 'films-hit-different.png'],
  // Meeting room art, straightened from the office photos.
  ...['goat', 'publics', 'smallbw', 'whitemtn', 'madeback', 'cat', 'goldframe', 'plaque1', 'plaque2', 'woman', 'face', 'tvleft', 'tvright'].map((n) => [`m-${n}`, `meeting/${n}.jpg`]),
  ['m-figure1', 'meeting/figure1.png'],
  // West wing and small-office art, straightened from the office photos.
  ...['poster-attention', 'poster-normal', 'poster-caretaker', 'poster-english', 'poster-honeydew', 'paint-diptych', 'paint-clown', 'paint-dark', 'paint-desert', 'newport', 'bluephoto1', 'bluephoto2', 'elect-women', 'gong', 'palm-print', 'corkboard', 'paint-cactus'].map((n) => [n, `west/${n}.jpg`]),
  ['moose', 'west/moose.png'],
  ['castle', 'west/castle.png'],
  ['surfsup', 'west/surfsup.jpg'],
  ['ufo', 'west/ufo.jpg'],
  ['vagrants-logo-white', 'west/vagrants-logo-white.png'],
  ['vagrants-tv', 'west/vagrants-tv.jpg'],
  ['flowers-green', 'flowers/cluster-green.png'],
  ...['cluster-left', 'cluster-mid', 'cluster-right', 'cluster-hall'].map((n) => [`flowers-${n.slice(8)}`, `flowers/${n}.png`]),
  ['m-figure2', 'meeting/figure2.png'],
  // Kitchen gallery wall and big-table wall, straightened from the kitchen photos.
  ...'ABCDEFGHIJKLMNO'.split('').map((n) => [`lino-${n}`, `kitchen/lino-${n}.jpg`]),
  ['polaroids', 'kitchen/polaroids.jpg'],
  ['flowers-wall-left', 'kitchen/flowers-wall-left.png'],
  ['flowers-wall-right', 'kitchen/flowers-wall-right.png'],
];

export async function loadTextures() {
  const loader = new THREE.TextureLoader();
  const base = import.meta.env.BASE_URL;
  const images = await Promise.all(
    IMAGE_DECOR.map(
      ([name, file]) =>
        new Promise((resolve) => {
          loader.load(
            `${base}textures/${file}`,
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

  // Photo textures win over the drawn stand-ins; stand-ins cover any photo that fails to load.
  const photos = Object.fromEntries(images.filter(([, t]) => t));
  const tex = {};
  Object.assign(tex, {
    wood: woodPlanks('#c99d6e', 3),
    woodLight: woodPlanks('#cdbfae', 5),
    concrete: concrete(),
    kilim: kilim(),
    kilimRed: kilimRed(),
    zebra: zebra(),
    geo: geo(),
    stripe: stripe(),
    woodPanel: woodPanel(),
    shag: shag(),
    grayWall: poster((g, w, h) => { g.fillStyle = '#7f8388'; g.fillRect(0, 0, w, h); }, 32, 32),
    // Elongated white "picket" tile, as in the kitchen photos.
    hextile: poster((g, w, h) => {
      g.fillStyle = '#f7f6f2'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#b9b8b2'; g.lineWidth = 2;
      const tw = 18, th = 84;
      for (let row = -1; row < h / (th * 0.75) + 1; row++) for (let col = -1; col < w / tw + 1; col++) {
        const x = col * tw + (row % 2 ? tw / 2 : 0), y = row * th * 0.75;
        g.beginPath();
        g.moveTo(x, y); g.lineTo(x + tw / 2, y + th * 0.25); g.lineTo(x + tw / 2, y + th * 0.75);
        g.lineTo(x, y + th); g.lineTo(x - tw / 2, y + th * 0.75); g.lineTo(x - tw / 2, y + th * 0.25); g.closePath();
        g.stroke();
      }
    }, 1024, 200),
    marble: poster((g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2fb3c4'); gr.addColorStop(0.5, '#7fd6de'); gr.addColorStop(1, '#1f8fa6');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 4;
      for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(0, i * 40); g.bezierCurveTo(w * 0.3, i * 40 + 60, w * 0.6, i * 40 - 50, w, i * 40 + 30); g.stroke(); }
    }, 256, 320),
    jungle: poster((g, w, h) => {
      g.fillStyle = '#121a16'; g.fillRect(0, 0, w, h);
      const r = rng(77);
      for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(${30 + r() * 30},${60 + r() * 50},${40 + r() * 30},0.8)`; g.beginPath(); g.ellipse(r() * w, r() * h, 8 + r() * 26, 3 + r() * 8, r() * 3, 0, Math.PI * 2); g.fill(); }
    }, 256, 420),
    neon: (() => { const [c, g] = canvas(512, 112); g.font = 'bold 76px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ff2a2a'; g.shadowBlur = 18; g.fillStyle = '#ff5a4a'; g.fillText('DO EPIC SHIT', 256, 58); return finish(c); })(),
    mirror: poster((g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#dfe8ec'); gr.addColorStop(1, '#8a9aa2'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = '#b89a5a'; g.lineWidth = 14; g.strokeRect(0, 0, w, h); }, 128, 128),
    herring: poster((g, w, h) => {
      g.fillStyle = '#cfcac0'; g.fillRect(0, 0, w, h); g.fillStyle = '#efece6';
      for (let y = -32; y < h + 32; y += 32) for (let x = 0; x < w; x += 32) { g.save(); g.translate(x, y); g.rotate(((x / 32) % 2 ? 1 : -1) * Math.PI / 4); g.fillRect(-14, -5, 28, 10); g.restore(); }
    }, 256, 320),
    hexfloor: poster((g, w, h) => {
      g.fillStyle = '#bdbab2'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2f1ec';
      for (let y = 0; y < h + 20; y += 13) for (let x = 0; x < w + 20; x += 15) { const ox = (y / 13) % 2 ? 7.5 : 0; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; g.lineTo(x + ox + Math.cos(a) * 7, y + Math.sin(a) * 7); } g.fill(); }
    }, 256, 320),
    acoustic: poster((g, w, h) => { g.fillStyle = '#e9e6df'; g.fillRect(0, 0, w, h); }, 64, 96),
    diamond: diamond(),
    newport: newport(),
    whiteboard: whiteboard(),
    bluephoto1: bluePhoto(0),
    bluephoto2: bluePhoto(1),
    'paint-diptych': abstractPaint(41, ['#3a4fc4', '#8b6fd1', '#e8c33a', '#2c2c7a', '#f2f2f2'], 640, 368),
    'paint-clown': abstractPaint(42, ['#f2d23a', '#e5413b', '#7fd1c1', '#f29fb0', '#1a1a1a']),
    'paint-dark': abstractPaint(43, ['#e5413b', '#f2d23a', '#7fd1c1', '#f2f2f2'], 300, 400, true),
    'paint-scribble': abstractPaint(44, ['#cfcfcf', '#9a9a9a', '#f2d23a'], 280, 360),
    'palm-print': abstractPaint(45, ['#f29fb0', '#f28a3a', '#2c5a3a', '#f2e6d0'], 220, 300),
    'poster-attention': filmPoster('YOUR\nATTENTION\nPLEASE', 'RECLAIMING HUMANITY IN THE DIGITAL AGE', ['#3c6d6a', '#0f2a2e'], '#f2efe6'),
    'poster-normal': filmPoster('BEYOND\nNORMAL', 'MADE BACK EAST', ['#5a5a5a', '#111111'], '#f2f2f2'),
    'poster-caretaker': filmPoster('THE\nCARETAKER', 'MadeBackEast', ['#2a3570', '#1a2048'], '#e8ecf4'),
    'poster-english': filmPoster('it was\nenglish', 'A FILM BY BRIAN PETCHERS', ['#2d4a5a', '#0f1a22'], '#f2f2f2'),
    'poster-honeydew': filmPoster('HONEYDEW', 'YOU MUST BE STARVING', ['#2a2e3a', '#0c0e14'], '#e8e4da'),
    'paint-desert': desert(),
    'elect-women': electWomen(),
    moose: moose(),
    gong: gong(),
    tv: blankTv(),
    'address-screen': addressScreen(),
    'flower-power': flowerPower(),
    art1: art(1, false),
    art2: art(2, true),
    art3: art(3, false),
    art4: art(4, true),
    art5: art(5, false),
  });
  Object.assign(tex, photos);
  return tex;
}
