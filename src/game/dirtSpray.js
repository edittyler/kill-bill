import * as THREE from 'three';

// Dirt Bill kicks out of a planter while he digs, dog-style: clods fly back
// between his hind legs, arc over the rim and land on the floor around the
// pot, where they stay a while as fresh evidence.

const MAX = 320;
const GRAVITY = 32; // ft/s²
const STAY = 45; // seconds a landed clod stays before fading
const FADE = 6;
const POT = { fiddle: 0.9, stand: 0.6, bonsai: 0.5 };

export class DirtSpray {
  constructor(scene) {
    const geo = new THREE.IcosahedronGeometry(0.032, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#3b2817', roughness: 1 });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.p = [];
    this.next = 0;
    this.carry = 0;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.s = new THREE.Vector3();
    this.v = new THREE.Vector3();
    this.e = new THREE.Euler();
  }

  // Bill at pos facing heading (radians, forward = (cos h, sin h)) digging in planter.
  kick(dt, pos, heading, planter, rng = Math.random) {
    this.carry += dt * 55;
    const fx = Math.cos(heading);
    const fz = Math.sin(heading);
    const r = POT[planter.kind] ?? 0.75;
    const outside = planter.y > 0.5 ? planter.y + 0.02 : 0.01;
    while (this.carry >= 1) {
      this.carry -= 1;
      const back = 3.2 + rng() * 3.2;
      const side = (rng() - 0.5) * 2.4;
      const p = {
        x: pos.x + fx * 0.25 + (rng() - 0.5) * 0.12,
        y: pos.y + 0.08,
        z: pos.z + fz * 0.25 + (rng() - 0.5) * 0.12,
        vx: -fx * back - fz * side,
        vy: 2.2 + rng() * 3.2,
        vz: -fz * back + fx * side,
        cx: planter.x,
        cz: planter.z,
        r,
        soil: pos.y,
        outside,
        landed: -1,
        size: 0.6 + rng() * 1.1,
        rx: rng() * 6,
        ry: rng() * 6,
      };
      if (this.p.length < MAX) this.p.push(p);
      else this.p[this.next] = p;
      this.next = (this.next + 1) % MAX;
    }
  }

  update(dt, time) {
    let n = 0;
    for (const p of this.p) {
      if (p.landed < 0) {
        p.vy -= GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += dt * 9;
        const inPot = Math.hypot(p.x - p.cx, p.z - p.cz) < p.r;
        const ground = inPot ? p.soil : p.outside;
        if (p.vy < 0 && p.y <= ground + 0.02) {
          p.y = ground + 0.02;
          p.landed = time;
        }
      }
      let k = 1;
      if (p.landed >= 0) {
        const age = time - p.landed;
        if (age > STAY + FADE) continue;
        if (age > STAY) k = 1 - (age - STAY) / FADE;
      }
      this.e.set(p.rx, p.ry, 0);
      this.q.setFromEuler(this.e);
      const sc = p.size * k;
      this.s.set(sc, sc * (p.landed >= 0 ? 0.5 : 1), sc);
      this.m.compose(this.v.set(p.x, p.y, p.z), this.q, this.s);
      this.mesh.setMatrixAt(n++, this.m);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
