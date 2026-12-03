import * as THREE from 'three';

// Hidden easter egg: a little red button above the old console TV turns on
// disco mode. The mirror ball over the workstations spins, coloured lamps on
// the floor fire beams at it, coloured spots swirl round the room off the
// ball, the house lights dim and a disco loop plays. The party is on the
// east side, so Bill keeps to the quiet post side while it's on.

const COLORS = ['#ff2bd6', '#2be4ff', '#ffe02b', '#4bff6b', '#ff6a2b', '#8a5bff'];


// Mirror-tile look for the ball: a grid of facets with random brightness and
// a few hot glints, used as both colour and glow so it sparkles in any mode.
function mirrorTiles() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  let seed = 5;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#1a1c20';
  g.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 8) for (let x = 0; x < 512; x += 8) {
    const v = 90 + r() * 140;
    const tint = r() < 0.15 ? COLORS[Math.floor(r() * COLORS.length)] : null;
    g.fillStyle = tint || `rgb(${v},${v},${v + 8})`;
    if (r() < 0.04) g.fillStyle = '#ffffff';
    g.fillRect(x + 1, y + 1, 6.5, 6.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The room the ball sits in, as a box (inner faces of the outer walls, floor
// and ceiling). Reflected spots land on it; furniture and partitions in front
// hide them naturally through the depth test.
const ROOM = { x0: 36.9, x1: 68.0, z0: 0.3, z1: 59.2, y0: 0.02, y1: 14.96 };
const DOTS = 1100;

export const DISCO_BUTTON = { x: 36.86, y: 4.55, z: 33.7 };

export function buildDiscoButton() {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: '#e9e6df', roughness: 0.6 }));
  g.add(plate);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#d0201a', emissive: '#7a0a06', emissiveIntensity: 0.6, roughness: 0.3 }),
  );
  cap.rotation.z = -Math.PI / 2;
  cap.position.x = 0.03;
  g.add(cap);
  g.position.set(DISCO_BUTTON.x, DISCO_BUTTON.y, DISCO_BUTTON.z);
  g.userData.cap = cap;
  return g;
}

export class Disco {
  constructor(scene, ball, fills) {
    this.scene = scene;
    this.ball = ball;
    this.fills = fills;
    this.on = false;
    this.t = 0;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    const at = new THREE.Vector3();
    ball.getWorldPosition(at);
    this.at = at;

    // Coloured cans on the floor, each firing a visible beam at the ball.
    this.beams = [];
    const cans = [
      [at.x - 9, at.z - 7],
      [at.x + 9, at.z - 6],
      [at.x - 8, at.z + 7],
      [at.x + 8, at.z + 7],
    ];
    cans.forEach(([x, z], i) => {
      const color = new THREE.Color(COLORS[i]);
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.5, 12), new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.4 }));
      can.position.set(x, 0.25, z);
      this.group.add(can);
      const from = new THREE.Vector3(x, 0.5, z);
      const dir = at.clone().sub(from);
      const len = dir.length();
      const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.12, len, 16, 1, true), beamMat);
      beam.position.copy(from).add(at).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
      beam.userData.backdrop = true; // never casts shadows
      this.group.add(beam);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 12), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      lens.position.set(x, 0.51, z);
      lens.rotation.x = -Math.PI / 2;
      this.group.add(lens);
      this.beams.push({ beam, lens, color, phase: i * 1.7 });
    });

    // Spots thrown off the spinning ball, sweeping the floor and walls.
    this.spots = [];
    for (let i = 0; i < 3; i++) {
      const s = new THREE.SpotLight(COLORS[i], 0, 60, 0.32, 0.5, 1.2);
      s.position.copy(at);
      this.group.add(s, s.target);
      this.spots.push(s);
    }
    // Hundreds of little reflected spots sprayed over the floor, walls and
    // ceiling, wheeling round as the ball turns (one instanced draw call).
    this.dirs = [];
    this.dotColors = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < DOTS; i++) {
      const y = 1 - (2 * (i + 0.5)) / DOTS;
      const rad = Math.sqrt(1 - y * y);
      const a = i * golden;
      this.dirs.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
      this.dotColors.push(new THREE.Color(COLORS[(i * 7) % COLORS.length]));
    }
    const dotTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.55, 'rgba(255,255,255,0.85)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    this.dots = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: dotTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }),
      DOTS,
    );
    this.dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dots.frustumCulled = false;
    this.dots.userData.backdrop = true;
    for (let i = 0; i < DOTS; i++) this.dots.setColorAt(i, this.dotColors[i]);
    this.group.add(this.dots);
    this._m = new THREE.Matrix4();
    this._d = new THREE.Vector3();
    this._n = new THREE.Vector3();
    this._u = new THREE.Vector3();
    this._v = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._c = new THREE.Color();

    // Mirror tiles on the ball itself.
    const tiles = mirrorTiles();
    ball.material = new THREE.MeshStandardMaterial({ map: tiles, emissiveMap: tiles, emissive: '#ffffff', emissiveIntensity: 0.25, metalness: 0.9, roughness: 0.2, flatShading: true });
    this.ballMat = ball.material;

    this.glow = new THREE.PointLight('#ff2bd6', 0, 30, 1.5);
    this.glow.position.copy(at);
    this.group.add(this.glow);
  }

  toggle() {
    this.on = !this.on;
    this.group.visible = this.on;
    // Dim the house fill light (restoring whatever the quality setting had).
    if (this.on) {
      this.saved = this.fills.map(([light]) => light.intensity);
      for (const [light] of this.fills) light.intensity *= 0.35;
    } else if (this.saved) {
      this.fills.forEach(([light], i) => (light.intensity = this.saved[i]));
    }
    if (!this.on) for (const s of this.spots) s.intensity = 0;
    return this.on;
  }

  // Cast every reflected ray from the turning ball to the room box and lay a
  // spot where it lands: bigger further away, stretched at glancing angles.
  updateDots(t, beat) {
    const { at } = this;
    const ang = t * 0.9;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const d = this._d;
    const n = this._n;
    const u = this._u;
    const v = this._v;
    const p = this._p;
    for (let i = 0; i < DOTS; i++) {
      const s0 = this.dirs[i];
      d.set(s0.x * ca - s0.z * sa, s0.y, s0.x * sa + s0.z * ca);
      let best = Infinity;
      const tryPlane = (num, den, nx, ny, nz) => {
        if (Math.abs(den) < 1e-6) return;
        const tt = num / den;
        if (tt > 0.5 && tt < best) {
          best = tt;
          n.set(nx, ny, nz);
        }
      };
      tryPlane(ROOM.y0 - at.y, d.y, 0, 1, 0);
      tryPlane(ROOM.y1 - at.y, d.y, 0, -1, 0);
      tryPlane(ROOM.x0 - at.x, d.x, 1, 0, 0);
      tryPlane(ROOM.x1 - at.x, d.x, -1, 0, 0);
      tryPlane(ROOM.z0 - at.z, d.z, 0, 0, 1);
      tryPlane(ROOM.z1 - at.z, d.z, 0, 0, -1);
      p.copy(at).addScaledVector(d, best).addScaledVector(n, 0.02);
      const cos = Math.max(0.2, Math.abs(d.dot(n)));
      u.copy(d).addScaledVector(n, -d.dot(n));
      if (u.lengthSq() < 1e-6) u.set(n.y !== 0 ? 1 : 0, n.y !== 0 ? 0 : 1, 0);
      u.normalize();
      v.crossVectors(n, u);
      const size = 0.12 + best * 0.017;
      this._m.makeBasis(u.multiplyScalar(size / cos), v.multiplyScalar(size), n);
      this._m.setPosition(p);
      this.dots.setMatrixAt(i, this._m);
      const twinkle = 0.75 + 0.25 * Math.sin(t * 9 + i * 1.7);
      const fall = 1.6 / (1 + best * 0.035);
      this._c.copy(this.dotColors[(i + Math.floor(t * 2) * 3) % DOTS]).multiplyScalar(fall * twinkle * (0.8 + 0.4 * beat));
      this.dots.setColorAt(i, this._c);
    }
    this.dots.instanceMatrix.needsUpdate = true;
    this.dots.instanceColor.needsUpdate = true;
  }

  update(dt) {
    if (!this.on) return;
    this.t += dt;
    const t = this.t;
    this.ball.rotation.y += dt * 1.6;
    const beat = (Math.sin(t * Math.PI * 4) + 1) / 2; // 120 bpm pulse
    this.spots.forEach((s, i) => {
      const a = t * (0.9 + i * 0.35) + (i * Math.PI * 2) / 3;
      const r = 10 + 4 * Math.sin(t * 0.7 + i);
      s.target.position.set(this.at.x + Math.cos(a) * r, 0, this.at.z + Math.sin(a) * r);
      s.color.set(COLORS[(Math.floor(t * 2) + i) % COLORS.length]);
      s.intensity = 90 + 50 * beat;
    });
    this.ballMat.emissiveIntensity = 0.6 + 0.5 * beat;
    this.updateDots(t, beat);
    this.glow.color.set(COLORS[Math.floor(t * 2) % COLORS.length]);
    this.glow.intensity = 6 + 6 * beat;
    for (const b of this.beams) {
      b.beam.material.opacity = 0.1 + 0.1 * ((Math.sin(t * 6 + b.phase) + 1) / 2);
    }
  }
}
