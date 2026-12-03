import * as THREE from 'three';

// Easter egg: a kid's squirt gun hidden in a storage-room box, filled with
// liquid rat poison. Three direct hits finishes Bill.

const m = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...opts });
const cardboard = m('#b9946a', { roughness: 0.9 });
const cardboardDark = m('#9c7a52', { roughness: 0.9 });

export const HITS_TO_KILL = 3;
export const TANK = 40;

// A cardboard box with four top flaps that swing open.
export function buildEggBox(f) {
  const g = new THREE.Group();
  const wall = 0.04;
  const h = f.h;
  const add = (w, hh, d, x, y, z, mat = cardboard) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), mat);
    b.position.set(x, y, z);
    g.add(b);
    return b;
  };
  add(f.w, 0.04, f.d, 0, 0.02, 0); // floor of the box
  add(f.w, h, wall, 0, h / 2, f.d / 2 - wall / 2);
  add(f.w, h, wall, 0, h / 2, -f.d / 2 + wall / 2);
  add(wall, h, f.d, f.w / 2 - wall / 2, h / 2, 0);
  add(wall, h, f.d, -f.w / 2 + wall / 2, h / 2, 0);
  // packing tape stripe
  add(0.25, 0.01, f.d + 0.01, 0, h + 0.006, 0, m('#d8c79a', { roughness: 0.3 })).visible = true;
  const flaps = [];
  const flap = (w, d, px, pz, axis, sign) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, h, pz);
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), cardboardDark);
    if (axis === 'x') p.position.set(0, 0.015, sign * d / 2);
    else p.position.set(sign * w / 2, 0.015, 0);
    pivot.add(p);
    g.add(pivot);
    flaps.push({ pivot, axis, sign });
  };
  flap(f.w, f.d / 2, 0, -f.d / 2, 'x', 1);
  flap(f.w, f.d / 2, 0, f.d / 2, 'x', -1);
  g.position.set(f.x, f.y || 0, f.z);
  g.rotation.y = (-(f.rot || 0) * Math.PI) / 180;
  g.userData = { flaps, openT: 0, opening: false, h };
  return g;
}

export function animateEggBox(box, dt) {
  const u = box.userData;
  if (!u.opening || u.openT >= 1) return;
  u.openT = Math.min(1, u.openT + dt * 2.2);
  const a = u.openT * 2.1;
  for (const f of u.flaps) {
    if (f.axis === 'x') f.pivot.rotation.x = -f.sign * a;
  }
}

// Held tools sit inches from the flashlight, which blew them out to white.
// They get a fixed soft-studio look baked into vertex colours (an unlit
// material: no lights, textures or environment involved), so they read as
// matte plastic and wood on every device and in both quality modes.
const KEY_LIGHT = new THREE.Vector3(-0.45, 0.8, 0.55).normalize();
export function viewModelLook(root, night = false) {
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const base = o.material.color.clone().multiplyScalar(night ? 0.6 : 0.9);
    const geo = o.geometry.clone();
    const normals = geo.attributes.normal;
    const colors = new Float32Array(normals.count * 3);
    const rot = new THREE.Matrix3().getNormalMatrix(o.matrix);
    for (let i = 0; i < normals.count; i++) {
      n.fromBufferAttribute(normals, i).applyMatrix3(rot).normalize();
      const k = 0.45 + 0.55 * Math.max(0, n.dot(KEY_LIGHT)) + 0.08 * Math.max(0, n.y);
      c.copy(base).multiplyScalar(k);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    o.geometry = geo;
    o.material = new THREE.MeshBasicMaterial({ vertexColors: true });
    o.castShadow = false;
  });
}

// Light green body, yellow tank, orange tip. Points along local -z.
export function buildSquirtGun() {
  const g = new THREE.Group();
  const green = m('#9be37a');
  const yellow = m('#f5d33b');
  const orange = m('#ff7a1a');
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.62), green);
  g.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.3, 10), green);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.45);
  g.add(barrel);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.08, 10), orange);
  tip.rotation.x = Math.PI / 2;
  tip.position.set(0, 0.02, -0.63);
  g.add(tip);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 14), yellow);
  tank.rotation.x = Math.PI / 2;
  tank.position.set(0, 0.17, 0.02);
  g.add(tank);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10), orange);
  cap.position.set(0, 0.29, 0.02);
  g.add(cap);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.13), green);
  grip.position.set(0, -0.18, 0.16);
  grip.rotation.x = 0.3;
  g.add(grip);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.05), orange);
  trigger.position.set(0, -0.1, 0.0);
  g.add(trigger);
  g.userData.tank = tank;
  return g;
}

const dropMat = new THREE.MeshStandardMaterial({ color: '#7dff5a', emissive: '#3fae2a', emissiveIntensity: 0.6, roughness: 0.2, transparent: true, opacity: 0.85 });
const dropGeo = new THREE.SphereGeometry(0.045, 6, 4);

export class SquirtGun {
  constructor(scene, camera, night = false) {
    this.scene = scene;
    this.camera = camera;
    this.held = false;
    this.ammo = Infinity; // unlimited poison
    this.hits = 0;
    this.drops = [];
    this.cool = 0;
    this.kick = 0;
    this.burst = 0;
    this.view = buildSquirtGun();
    viewModelLook(this.view, night);
    this.view.position.set(0.34, -0.32, -0.75);
    this.view.scale.setScalar(0.55);
    this.view.rotation.y = 0.12;
    this.view.visible = false;
    camera.add(this.view);
  }

  equip() {
    this.held = true;
    this.view.visible = true;
  }

  // Squeeze the trigger: a short burst of poison droplets.
  fire() {
    if (!this.held || this.cool > 0 || this.ammo <= 0) return false;
    this.cool = 0.18;
    this.kick = 1;
    this.burst++;
    this.camera.updateMatrixWorld();
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    const origin = new THREE.Vector3(0.22, -0.2, -1.0).applyMatrix4(this.camera.matrixWorld);
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(dropGeo, dropMat);
      mesh.position.copy(origin);
      const v = dir.clone().multiplyScalar(30 + Math.random() * 4);
      v.x += (Math.random() - 0.5) * 0.7;
      v.y += (Math.random() - 0.5) * 0.7 + 2.4;
      v.z += (Math.random() - 0.5) * 0.7;
      this.scene.add(mesh);
      this.drops.push({ mesh, v, life: 1.3, delay: i * 0.015, burst: this.burst });
    }
    return true;
  }

  // Move droplets; returns true if any hit Bill this frame.
  update(dt, target) {
    this.cool = Math.max(0, this.cool - dt);
    this.kick = Math.max(0, this.kick - dt * 6);
    this.view.position.z = -0.75 + this.kick * 0.08;
    this.view.rotation.x = this.kick * 0.12;
    let hit = false;
    for (const d of [...this.drops]) {
      if (d.delay > 0) {
        d.delay -= dt;
        continue;
      }
      d.v.y -= 12 * dt; // a pressurised stream arcs gently
      d.mesh.position.addScaledVector(d.v, dt);
      d.life -= dt;
      const p = d.mesh.position;
      if (target && !hit && p.distanceTo(target) < 0.85) {
        // One squirt counts once: the rest of that burst splashes harmlessly.
        hit = true;
        for (const o of this.drops) if (o.burst === d.burst) o.life = 0;
      }
      if (p.y < 0.03) d.life = Math.min(d.life, 0.05);
      if (d.life <= 0) {
        d.mesh.removeFromParent();
        this.drops.splice(this.drops.indexOf(d), 1);
      }
    }
    return hit;
  }
}
