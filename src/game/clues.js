import * as THREE from 'three';

// Signs Bill leaves behind: dirt kicked out of planters (his signature),
// snack wrappers, droppings, and fur on a glue trap. Fresh clues are dark and
// crisp; they fade as they age, so the freshest trail leads to Bill.

const LIFE = { dirt: 240, wrapper: 300, dropping: 150 };
const LABEL = {
  dirt: 'Dirt kicked out of a planter',
  wrapper: 'A chewed-open snack wrapper',
  dropping: 'Rat droppings',
};

export function ageText(age) {
  if (age < 20) return 'fresh — Bill was just here';
  if (age < 70) return 'about a minute old';
  if (age < 150) return 'a couple of minutes old';
  return 'old';
}

export class Clues {
  constructor(scene, rng = Math.random) {
    this.scene = scene;
    this.rng = rng;
    this.list = [];
  }

  get meshes() {
    return this.list.map((c) => c.mesh);
  }

  add(kind, mesh, time, where) {
    mesh.userData.clue = true;
    const clue = { kind, mesh, born: time, where, materials: [] };
    mesh.traverse((o) => {
      o.userData.clueRef = clue;
      if (o.material) {
        o.material = o.material.clone();
        o.material.transparent = true;
        clue.materials.push(o.material);
      }
    });
    this.scene.add(mesh);
    this.list.push(clue);
    if (this.list.length > 160) this.remove(this.list[0]);
    return clue;
  }

  remove(clue) {
    clue.mesh.removeFromParent();
    clue.materials.forEach((m) => m.dispose());
    this.list = this.list.filter((c) => c !== clue);
  }

  // Dirt scattered on the floor around a planter, thrown toward the side
  // Bill dug from, plus a few clumps on the rim.
  dirt(planter, time, label) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: '#3b2817', roughness: 1 });
    const ax = planter.route[0].x - planter.x;
    const az = planter.route[0].z - planter.z;
    const base = Math.atan2(az, ax);
    const onDesk = planter.y > 0.5;
    const floorY = onDesk ? planter.y + 0.02 : 0.065;
    const n = 10 + Math.floor(this.rng() * 6);
    for (let i = 0; i < n; i++) {
      const a = base + (this.rng() - 0.5) * 2.2;
      const r = (onDesk ? 0.5 : 0.95) + this.rng() * (onDesk ? 0.6 : 1.4);
      const s = new THREE.Mesh(new THREE.CircleGeometry(0.06 + this.rng() * 0.14, 7), mat);
      s.rotation.x = -Math.PI / 2;
      s.position.set(planter.x + Math.cos(a) * r, floorY, planter.z + Math.sin(a) * r);
      s.scale.set(1, 0.6 + this.rng() * 0.8, 1);
      g.add(s);
    }
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.05 + this.rng() * 0.04, 6, 4), mat);
      const a = base + (this.rng() - 0.5) * 1.2;
      c.position.set(planter.x + Math.cos(a) * 0.85, onDesk ? floorY : 0.07, planter.z + Math.sin(a) * 0.85);
      c.scale.y = 0.5;
      g.add(c);
    }
    return this.add('dirt', g, time, label);
  }

  wrapper(snack, time, label) {
    const g = new THREE.Group();
    const color = snack.mesh.children[0].material.color;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.16), mat);
      p.rotation.set(-Math.PI / 2 + (this.rng() - 0.5) * 0.8, this.rng() * 3, (this.rng() - 0.5) * 0.8);
      p.position.set(snack.x + (this.rng() - 0.5) * 0.4, snack.y + 0.04, snack.z + (this.rng() - 0.5) * 0.4);
      g.add(p);
    }
    const crumbs = new THREE.MeshStandardMaterial({ color: '#d9b77a' });
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.03), crumbs);
      c.position.set(snack.x + (this.rng() - 0.5) * 0.7, snack.y + 0.01, snack.z + (this.rng() - 0.5) * 0.7);
      g.add(c);
    }
    return this.add('wrapper', g, time, label);
  }

  dropping(x, z, time, label) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: '#1e1610', roughness: 0.6 });
    for (let i = 0; i < 3 + Math.floor(this.rng() * 3); i++) {
      const p = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.05, 3, 6), mat);
      p.rotation.set(Math.PI / 2, 0, this.rng() * 3);
      p.position.set(x + (this.rng() - 0.5) * 0.25, 0.07, z + (this.rng() - 0.5) * 0.25);
      g.add(p);
    }
    return this.add('dropping', g, time, label);
  }

  describe(clue, time) {
    return `${LABEL[clue.kind]}${clue.where ? ` (${clue.where})` : ''} — ${ageText(time - clue.born)}`;
  }

  update(time) {
    for (const c of [...this.list]) {
      const age = time - c.born;
      const life = LIFE[c.kind];
      if (age > life) {
        this.remove(c);
        continue;
      }
      // Hold full strength for the first third, then fade.
      const k = Math.min(1, Math.max(0, (life - age) / (life * 0.66)));
      for (const m of c.materials) m.opacity = 0.25 + 0.75 * k;
    }
  }
}
