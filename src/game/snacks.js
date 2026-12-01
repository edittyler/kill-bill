import * as THREE from 'three';

// Office snacks left on desks and counters. Bill raids them; you can grab
// them first and use them as bait (his favourite).

const KINDS = [
  { color: '#d8382f', band: '#f2c230', w: 0.45, h: 0.12, d: 0.6 }, // chips bag
  { color: '#3a6fd8', band: '#e9e4d8', w: 0.5, h: 0.08, d: 0.18 }, // granola bar
  { color: '#7a3f1f', band: '#f0d9a8', w: 0.35, h: 0.1, d: 0.35 }, // cookie pack
];

function snackMesh(i) {
  const k = KINDS[i % KINDS.length];
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(k.w, k.h, k.d), new THREE.MeshStandardMaterial({ color: k.color, roughness: 0.35, metalness: 0.2 }));
  body.position.y = k.h / 2;
  g.add(body);
  const band = new THREE.Mesh(new THREE.BoxGeometry(k.w + 0.01, k.h + 0.01, k.d * 0.3), new THREE.MeshStandardMaterial({ color: k.band, roughness: 0.4 }));
  band.position.y = k.h / 2;
  g.add(band);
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
