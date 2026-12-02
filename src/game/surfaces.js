import * as THREE from 'three';
import { footprint } from '../level/furniture.js';

// Invisible, simple boxes used for aiming: where is the player looking, and
// is that a flat surface a trap can sit on? Far cheaper to raycast than the
// merged visual meshes.

function topOf(f) {
  const y = f.y || 0;
  switch (f.t) {
    case 'uppercab':
      return y + f.h + 0.02;
    case 'plank':
      return y + 0.14;
    case 'sofa':
      return 1.65;
    case 'armchair':
      return 1.8;
    case 'chair':
      return 1.7;
    case 'eggchair':
      return 2.4;
    case 'lamp':
      return 5;
    case 'bin':
      return 1.3;
    case 'desk':
      return f.h || 2.5;
    default:
      return f.h ? y + f.h : null;
  }
}

const SKIP = new Set(['pendant', 'linear', 'imac', 'laptop', 'bottles', 'hood']);

export function buildSurfaces(data, colliders, planters = data.planters) {
  const group = new THREE.Group();
  group.visible = false;
  const material = new THREE.MeshBasicMaterial();
  const add = (cx, cz, w, d, bottom, top, rotDeg = 0, kind = 'furniture') => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, top - bottom, d), material);
    m.position.set(cx, (top + bottom) / 2, cz);
    m.rotation.y = (-rotDeg * Math.PI) / 180;
    m.userData.kind = kind;
    group.add(m);
  };

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 70), material);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(34, 0, 30);
  floor.userData.kind = 'floor';
  group.add(floor);

  for (const b of colliders) {
    if (!b.wall) continue;
    add(b.cx, b.cz, b.hw * 2, b.hd * 2, 0, 15, (Math.atan2(b.sin, b.cos) * 180) / Math.PI, 'wall');
  }
  for (const f of data.furniture) {
    if (SKIP.has(f.t)) continue;
    const fp = footprint(f);
    const top = topOf(f);
    if (!fp || top == null) continue;
    const bottom = f.t === 'uppercab' || f.t === 'plank' ? f.y : 0;
    add(f.x, f.z, fp[0], fp[1], bottom, top, f.rot || 0);
  }
  // Every planter's soil is a trap spot, at the real soil height.
  const POT = { fiddle: 0.9, stand: 0.6, bonsai: 0.5 };
  for (const p of planters) {
    const r = POT[p.kind] ?? 0.75;
    const top = p.soilY ?? (p.y || 0) + 1.3;
    add(p.x, p.z, r * 1.7, r * 1.7, p.y > 0.5 ? p.y : 0, top, 0, 'planter');
  }
  group.updateMatrixWorld(true);
  return group;
}

const ray = new THREE.Raycaster();
const center = new THREE.Vector2(0, 0);
const normal = new THREE.Vector3();

// What is the crosshair on? Returns {point, normal, kind, distance} or null.
export function aim(camera, surfaces, far = 8) {
  ray.setFromCamera(center, camera);
  ray.far = far;
  const hit = ray.intersectObject(surfaces, true)[0];
  if (!hit) return null;
  normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
  return { point: hit.point.clone(), normal: normal.clone(), kind: hit.object.userData.kind, distance: hit.distance };
}

export function aimAt(camera, objects, far = 7) {
  ray.setFromCamera(center, camera);
  ray.far = far;
  return ray.intersectObjects(objects, true)[0] || null;
}
