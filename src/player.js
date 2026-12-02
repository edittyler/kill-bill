import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { resolveCircle } from './level/collision.js';

const EYE = 5.4; // feet
const RADIUS = 0.9;
const WALK = 10; // ft/s
const RUN = 16;
const LOOK_TOUCH = 0.0045;
const HALF_PI = Math.PI / 2 - 0.05;

export class Player {
  constructor(camera, dom, colliders) {
    this.camera = camera;
    this.colliders = colliders;
    this.controls = new PointerLockControls(camera, dom);
    this.keys = new Set();
    this.touch = { x: 0, y: 0 };
    this.bob = 0;
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.onStool = null;
    this.moving = false;
    this.running = false;
    this.frozen = false;
    this.ground = () => 0;

    addEventListener('keydown', (e) => this.keys.add(e.code));
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  get x() {
    return this.camera.position.x;
  }

  get z() {
    return this.camera.position.z;
  }

  get eyeY() {
    return EYE + (this.onStool ? this.onStool.h : 0);
  }

  // Step up onto the nearest stool (to reach the cabinet tops), or back down.
  toggleStool(stools) {
    if (this.onStool) {
      this.stepOff();
      return 'off';
    }
    let best = null;
    for (const s of stools) {
      const d = Math.hypot(s.x - this.x, s.z - this.z);
      if (d < 2.6 && (!best || d < best.d)) best = { s, d };
    }
    if (!best) return null;
    this.onStool = best.s;
    this.camera.position.set(best.s.x, this.eyeY, best.s.z);
    return 'on';
  }

  stepOff(dirX = 0, dirZ = 0) {
    const s = this.onStool;
    this.onStool = null;
    const len = Math.hypot(dirX, dirZ);
    const [ux, uz] = len > 0.01 ? [dirX / len, dirZ / len] : [-1, 0];
    let x = s.x + ux * 1.7;
    let z = s.z + uz * 1.7;
    [x, z] = resolveCircle(x, z, RADIUS, this.colliders);
    this.camera.position.set(x, EYE, z);
  }

  spawn(x, z, yawDeg = 0) {
    this.onStool = null;
    this.camera.position.set(x, EYE + this.ground(x, z), z);
    // Compass yaw: 0 = looking north (-z), 90 = east, 180 = south.
    this.euler.set(0, -(yawDeg * Math.PI) / 180, 0);
    this.camera.quaternion.setFromEuler(this.euler);
  }

  // Touch look: same YXZ convention PointerLockControls uses.
  look(dx, dy) {
    this.euler.setFromQuaternion(this.camera.quaternion);
    this.euler.y -= dx * LOOK_TOUCH;
    this.euler.x -= dy * LOOK_TOUCH;
    this.euler.x = Math.max(-HALF_PI, Math.min(HALF_PI, this.euler.x));
    this.camera.quaternion.setFromEuler(this.euler);
  }

  update(dt) {
    const k = this.keys;
    let fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let side = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    fwd += -this.touch.y;
    side += this.touch.x;
    const mag = Math.hypot(fwd, side);
    if (mag > 1) {
      fwd /= mag;
      side /= mag;
    }
    if (this.frozen) fwd = side = 0;
    const run = k.has('ShiftLeft') || k.has('ShiftRight');
    const speed = run ? RUN : WALK;
    this.moving = Math.hypot(fwd, side) > 0.1;
    this.running = this.moving && run;

    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.y = 0;
    dir.normalize();
    const right = new THREE.Vector3(-dir.z, 0, dir.x);

    if (this.onStool) {
      // Any movement steps you down off the stool.
      if (this.moving) this.stepOff(dir.x * fwd + right.x * side, dir.z * fwd + right.z * side);
      else return;
    }

    let x = this.camera.position.x + (dir.x * fwd + right.x * side) * speed * dt;
    let z = this.camera.position.z + (dir.z * fwd + right.z * side) * speed * dt;
    [x, z] = resolveCircle(x, z, RADIUS, this.colliders);

    const moving = Math.min(1, Math.hypot(fwd, side));
    this.bob += dt * speed * 0.9 * moving;
    this.camera.position.set(x, EYE + this.ground(x, z) + Math.sin(this.bob) * 0.08 * moving, z);
  }
}
