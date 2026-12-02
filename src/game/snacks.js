import * as THREE from 'three';

// Office snacks left on desks and counters. Bill raids them; you can grab
// them first and use them as bait (his favourite).

// Puffy chip bags, a cookie sleeve and a candy bar, each with a printed label,
// so they read as snacks from across the room.
const KINDS = [
  { type: 'bag', bg: '#e8332a', band: '#ffd23f', text: 'CHIPS', sub: 'NACHO' },
  { type: 'bag', bg: '#1e6fd9', band: '#ffffff', text: 'CHIPS', sub: 'COOL RANCH' },
  { type: 'bag', bg: '#ff8c1a', band: '#7a1d8c', text: 'CHEESE', sub: 'PUFFS' },
  { type: 'sleeve', bg: '#3a2414', band: '#f2e6c8', text: 'COOKIES', sub: 'CHOC CHIP' },
  { type: 'bar', bg: '#5b2a86', band: '#ffd23f', text: 'CANDY', sub: 'BAR' },
];

function label(k) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = k.bg;
  g.fillRect(0, 0, 256, 320);
  g.fillStyle = k.band;
  g.fillRect(0, 118, 256, 84);
  g.fillStyle = k.bg;
  g.font = 'bold 60px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(k.text, 128, 162);
  g.fillStyle = k.band;
  g.font = 'bold 30px system-ui, sans-serif';
  g.fillText(k.sub, 128, 250);
  // a few chips/crumbs drawn on the front
  g.fillStyle = '#f0c24a';
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(40 + i * 50, 70);
    g.lineTo(70 + i * 50, 40);
    g.lineTo(84 + i * 50, 86);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function snackMesh(i) {
  const k = KINDS[i % KINDS.length];
  const g = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({ map: label(k), roughness: 0.35, metalness: 0.15 });
  const plain = new THREE.MeshStandardMaterial({ color: k.bg, roughness: 0.35, metalness: 0.2 });
  if (k.type === 'bag') {
    // pillow-shaped bag lying on its back, label facing up, crimped ends
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), plain);
    body.scale.set(0.62, 0.22, 0.9);
    body.position.y = 0.11;
    g.add(body);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.66), face);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.225;
    g.add(top);
    for (const s of [-1, 1]) {
      const crimp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.08), plain);
      crimp.position.set(0, 0.06, s * 0.46);
      g.add(crimp);
    }
  } else if (k.type === 'sleeve') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.75, 16), plain);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.14;
    g.add(body);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.26), face);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.285;
    g.add(top);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.22), plain);
    body.position.y = 0.04;
    g.add(body);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.2), face);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.082;
    g.add(top);
  }
  g.rotation.y = i * 1.3;
  return g;
}

export class Snacks {
  constructor(scene, ratData) {
    this.list = ratData.snacks.map((s, i) => {
      const end = ratData.routes[s.route].at(-1);
      const mesh = snackMesh(i);
      mesh.position.set(end[0], end[2], end[1]);
      mesh.visible = !!s.start;
      scene.add(mesh);
      const snack = { id: s.id, route: s.route, x: end[0], z: end[1], y: end[2], active: !!s.start, mesh };
      mesh.traverse((o) => (o.userData.snack = snack));
      return snack;
    });
    this.restockIn = 60;
  }

  get meshes() {
    return this.list.filter((s) => s.active).map((s) => s.mesh);
  }

  remove(snack) {
    snack.active = false;
    snack.mesh.visible = false;
  }

  // Someone always leaves another snack out eventually.
  update(dt, rng = Math.random) {
    this.restockIn -= dt;
    if (this.restockIn > 0) return null;
    this.restockIn = 55 + rng() * 40;
    const idle = this.list.filter((s) => !s.active);
    if (this.list.length - idle.length >= 4 || !idle.length) return null;
    const s = idle[Math.floor(rng() * idle.length)];
    s.active = true;
    s.mesh.visible = true;
    return s;
  }
}
