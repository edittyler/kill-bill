import * as THREE from 'three';

// Snap traps, glue traps and bait. The player carries a small inventory,
// places traps on any flat spot Bill actually visits, and can pick them back
// up to re-arm or move them.

export const TRAP_NAMES = { snap: 'Snap trap', glue: 'Glue trap', cage: 'Havahart trap' };
export const TRAP_ORDER = ['snap', 'glue', 'cage'];
export const BAIT_NAMES = { none: 'No bait', cheese: 'Cheese', pb: 'Peanut butter', snack: 'Office snack' };
export const BAIT_ORDER = ['none', 'cheese', 'pb', 'snack'];

const m = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...opts });
const MATS = {
  wood: m('#c9a36b'),
  steel: m('#b9bcc0', { metalness: 0.8, roughness: 0.3 }),
  glue: m('#e8d36a', { roughness: 0.15 }),
  tray: m('#2b2b2b'),
  cheese: m('#f2c230'),
  pb: m('#8a5a2b', { roughness: 0.5 }),
  snack: m('#d8382f'),
  ghostOk: new THREE.MeshBasicMaterial({ color: '#58d26b', transparent: true, opacity: 0.45, depthWrite: false }),
  ghostBad: new THREE.MeshBasicMaterial({ color: '#e0453a', transparent: true, opacity: 0.45, depthWrite: false }),
  fur: m('#5e4d40'),
};

function box(g, w, h, d, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y + h / 2, z);
  g.add(mesh);
  return mesh;
}

function trapMesh(type, bait) {
  const g = new THREE.Group();
  if (type === 'snap') {
    box(g, 0.75, 0.05, 0.38, MATS.wood);
    const bar = new THREE.Group();
    const b = box(bar, 0.36, 0.025, 0.32, MATS.steel, 0.18, 0, 0);
    b.material = MATS.steel;
    bar.position.set(0, 0.06, 0);
    bar.rotation.z = Math.PI * 0.92; // cocked back
    g.add(bar);
    box(g, 0.04, 0.03, 0.3, MATS.steel, 0, 0.05, 0);
    g.userData.bar = bar;
  } else if (type === 'cage') {
    // Havahart live trap: galvanised wire cage with a drop door at one end.
    const L = 1.4, W = 0.5, H = 0.5;
    const wire = MATS.steel;
    box(g, L, 0.02, W, MATS.tray);
    for (let i = 0; i <= 10; i++) {
      const x = -L / 2 + (L / 10) * i;
      box(g, 0.012, H, 0.012, wire, x, 0, -W / 2);
      box(g, 0.012, H, 0.012, wire, x, 0, W / 2);
      box(g, 0.012, 0.012, W, wire, x, H, 0);
    }
    for (const y of [0.15, 0.32, H]) {
      box(g, L, 0.012, 0.012, wire, 0, y, -W / 2);
      box(g, L, 0.012, 0.012, wire, 0, y, W / 2);
    }
    box(g, 0.012, H, W, wire, -L / 2, 0, 0);
    box(g, 0.35, 0.04, 0.1, MATS.tray, 0, H + 0.04, 0); // carry handle
    const door = new THREE.Group();
    box(door, 0.02, H, W, wire, 0, -H, 0);
    door.position.set(L / 2, H, 0);
    door.rotation.z = -1.35; // propped open
    g.add(door);
    g.userData.door = door;
  } else {
    box(g, 0.8, 0.04, 0.55, MATS.tray);
    box(g, 0.72, 0.012, 0.47, MATS.glue, 0, 0.04, 0);
  }
  if (bait !== 'none') {
    const b = new THREE.Group();
    if (bait === 'cheese') box(b, 0.14, 0.09, 0.12, MATS.cheese);
    if (bait === 'pb') {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), MATS.pb);
      b.add(s);
    }
    if (bait === 'snack') box(b, 0.14, 0.05, 0.1, MATS.snack);
    b.position.set(type === 'snap' ? 0.22 : 0, type === 'snap' ? 0.05 : 0.05, 0);
    g.add(b);
    g.userData.bait = b;
  }
  return g;
}

export class Traps {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.inventory = { snap: 4, glue: 3, cage: 2 };
    this.bait = { none: Infinity, cheese: 2, pb: 2, snack: 0 };
    this.type = 'snap';
    this.baitSel = 'pb';
    this.nextId = 1;
    this.placed = 0;
    this.misses = 0;

    this.ghost = new THREE.Group();
    this.ghostMesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.5), MATS.ghostOk);
    this.ghostMesh.position.y = 0.03;
    this.ghost.add(this.ghostMesh);
    this.ghost.visible = false;
    scene.add(this.ghost);
  }

  get meshes() {
    return this.list.map((t) => t.mesh);
  }

  cycleType(to) {
    this.type = to || TRAP_ORDER[(TRAP_ORDER.indexOf(this.type) + 1) % TRAP_ORDER.length];
  }

  cycleBait() {
    const i = BAIT_ORDER.indexOf(this.baitSel);
    for (let k = 1; k <= BAIT_ORDER.length; k++) {
      const next = BAIT_ORDER[(i + k) % BAIT_ORDER.length];
      if (this.bait[next] > 0) {
        this.baitSel = next;
        return;
      }
    }
  }

  // Bait that's actually available right now.
  currentBait() {
    return this.bait[this.baitSel] > 0 ? this.baitSel : 'none';
  }

  showGhost(spot, ok) {
    this.ghost.visible = !!spot;
    if (!spot) return;
    this.ghost.position.set(spot.x, spot.y, spot.z);
    this.ghost.rotation.y = spot.yaw;
    this.ghostMesh.material = ok ? MATS.ghostOk : MATS.ghostBad;
  }

  place(spot) {
    if (this.inventory[this.type] <= 0) return null;
    const bait = this.currentBait();
    this.inventory[this.type]--;
    if (bait !== 'none') this.bait[bait]--;
    // Out of that bait? Switch to the best bait still in your pocket.
    if (this.bait[this.baitSel] <= 0) this.baitSel = ['snack', 'pb', 'cheese'].find((b) => this.bait[b] > 0) || 'none';
    const mesh = trapMesh(this.type, bait);
    mesh.position.set(spot.x, spot.y + 0.005, spot.z);
    mesh.rotation.y = spot.yaw;
    this.scene.add(mesh);
    const trap = { id: `t${this.nextId++}`, type: this.type, bait, armed: true, x: spot.x, y: spot.y, z: spot.z, mesh };
    mesh.userData.trap = trap;
    mesh.traverse((o) => (o.userData.trap = trap));
    this.list.push(trap);
    this.placed++;
    return trap;
  }

  pickUp(trap) {
    trap.removed = true;
    trap.armed = false;
    trap.mesh.removeFromParent();
    this.list = this.list.filter((t) => t !== trap);
    this.inventory[trap.type]++;
    if (trap.bait !== 'none' && !trap.sprung) this.bait[trap.bait]++;
  }

  // Bill got away: the trap is spent and the bait is gone.
  spring(trap) {
    trap.armed = false;
    trap.sprung = true;
    this.misses++;
    if (trap.mesh.userData.bait) trap.mesh.userData.bait.visible = false;
    trap.bait = 'none';
    if (trap.type === 'snap') trap.mesh.userData.bar.rotation.z = 0.05;
    else if (trap.type === 'cage') trap.mesh.userData.door.rotation.z = 0;
    else {
      // A tuft of fur stuck in the glue.
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), MATS.fur);
      tuft.scale.set(1.4, 0.5, 1);
      tuft.position.set(0.1, 0.06, 0.05);
      trap.mesh.add(tuft);
    }
  }

  // Bill caught: snap the bar shut on him.
  close(trap) {
    trap.armed = false;
    if (trap.mesh.userData.bait) trap.mesh.userData.bait.visible = false;
    if (trap.type === 'snap') trap.mesh.userData.bar.rotation.z = 0.05;
    if (trap.type === 'cage') trap.mesh.userData.door.rotation.z = 0;
  }
}
