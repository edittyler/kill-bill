import * as THREE from 'three';

// Bill: a low-poly brown rat, about a foot long plus tail. Faces local +x.
// The game sets position/heading each frame and calls animate().

const fur = new THREE.MeshStandardMaterial({ color: '#5e4d40', roughness: 0.95 });
const belly = new THREE.MeshStandardMaterial({ color: '#8a7766', roughness: 0.95 });
const pink = new THREE.MeshStandardMaterial({ color: '#d89a92', roughness: 0.7 });

export function buildRat() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), fur);
  torso.scale.set(1.45, 0.82, 0.9);
  torso.position.set(0, 0.27, 0);
  body.add(torso);
  const under = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), belly);
  under.scale.set(1.3, 0.5, 0.8);
  under.position.set(0.02, 0.17, 0);
  body.add(under);

  const head = new THREE.Group();
  head.position.set(0.42, 0.32, 0);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), fur);
  skull.scale.set(1.1, 0.95, 0.95);
  head.add(skull);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 10), fur);
  snout.rotation.z = -Math.PI / 2;
  snout.position.set(0.2, -0.03, 0);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), pink);
  nose.position.set(0.35, -0.03, 0);
  head.add(nose);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), pink);
    ear.position.set(-0.02, 0.15, s * 0.1);
    ear.rotation.y = s * 0.6 + Math.PI / 2;
    ear.material = new THREE.MeshStandardMaterial({ color: '#c98b84', side: THREE.DoubleSide });
    head.add(ear);
  }
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#ff3b1f', emissiveIntensity: 0, roughness: 0.2 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), eyeMat);
    eye.position.set(0.12, 0.05, s * 0.09);
    head.add(eye);
  }

  const legs = [];
  for (const [x, z] of [
    [0.22, 0.13],
    [0.22, -0.13],
    [-0.2, 0.14],
    [-0.2, -0.14],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.05), pink);
    leg.geometry.translate(0, -0.08, 0);
    leg.position.set(x, 0.16, z);
    body.add(leg);
    legs.push(leg);
  }

  // Tail: a chain of tapering segments so it can wave.
  const tail = [];
  let parent = body;
  let pos = new THREE.Vector3(-0.42, 0.22, 0);
  for (let i = 0; i < 8; i++) {
    const seg = new THREE.Group();
    seg.position.copy(pos);
    const r = 0.04 * (1 - i / 9);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, 0.14, 6), pink);
    m.rotation.z = Math.PI / 2;
    m.position.x = -0.07;
    seg.add(m);
    parent.add(seg);
    tail.push(seg);
    parent = seg;
    pos = new THREE.Vector3(-0.14, 0, 0);
  }

  root.userData = { body, head, legs, tail, eyeMat, t: 0 };
  return root;
}

// state: 'move' | 'climb' | 'dig' | 'eat' | 'idle' | 'caught'
export function animateRat(rat, dt, state, speed, lit) {
  const u = rat.userData;
  u.t += dt;
  const t = u.t;
  const { body, head, legs, tail } = u;
  u.eyeMat.emissiveIntensity = THREE.MathUtils.lerp(u.eyeMat.emissiveIntensity, lit ? 3 : 0, Math.min(1, dt * 8));

  body.rotation.set(0, 0, 0);
  body.position.set(0, 0, 0);
  head.rotation.set(0, 0, 0);

  if (state === 'caught') {
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.12;
    tail.forEach((s) => s.rotation.set(0, 0, 0));
    legs.forEach((l) => (l.rotation.z = 0.8));
    return;
  }
  if (state === 'move' || state === 'climb') {
    const f = 6 + speed * 1.6;
    body.position.y = Math.abs(Math.sin(t * f)) * 0.04;
    legs.forEach((l, i) => (l.rotation.z = Math.sin(t * f + (i % 2 ? Math.PI : 0) + (i > 1 ? 1.3 : 0)) * 0.9));
    if (state === 'climb') body.rotation.z = 0.7;
  } else {
    legs.forEach((l) => (l.rotation.z = 0));
  }
  u.kicking = false;
  if (state === 'dig') {
    // Digs like a dog, in bursts: nose down, rump up, front paws scraping
    // fast and alternately, hind legs braced, tail up.
    const phase = t % 1.5;
    const busy = phase < 1.1;
    u.kicking = busy;
    const f = 27;
    body.rotation.z = busy ? -0.5 : -0.25;
    body.position.y = busy ? 0.06 + Math.abs(Math.sin(t * f)) * 0.02 : 0.02;
    body.position.x = busy ? Math.sin(t * f) * 0.02 : 0;
    head.rotation.z = busy ? -0.3 + Math.sin(t * f * 0.5) * 0.08 : 0.1 + Math.sin(t * 3) * 0.05;
    if (!busy) head.rotation.y = Math.sin(t * 2.2) * 0.4; // a quick look around
    legs[0].rotation.z = busy ? Math.sin(t * f) * 1.5 : 0.2;
    legs[1].rotation.z = busy ? Math.sin(t * f + Math.PI) * 1.5 : 0.2;
    legs[2].rotation.z = busy ? -0.45 + Math.sin(t * f) * 0.12 : -0.1;
    legs[3].rotation.z = busy ? -0.45 - Math.sin(t * f) * 0.12 : -0.1;
    tail.forEach((s, i) => {
      s.rotation.y = Math.sin(t * 6 - i * 0.6) * 0.25;
      s.rotation.z = busy ? 0.18 - i * 0.03 : 0.02;
    });
    return;
  } else if (state === 'eat') {
    body.rotation.z = 0.25;
    head.rotation.z = Math.sin(t * 14) * 0.12;
  } else if (state === 'idle') {
    head.rotation.y = Math.sin(t * 1.7) * 0.4;
    head.position.y = 0.32 + Math.sin(t * 9) * 0.008;
  }
  const wave = state === 'move' ? 7 : 2.5;
  const amp = state === 'move' ? 0.22 : 0.12;
  tail.forEach((s, i) => {
    s.rotation.y = Math.sin(t * wave - i * 0.7) * amp;
    s.rotation.z = -0.05 - (state === 'climb' ? 0.1 : 0);
  });
}
