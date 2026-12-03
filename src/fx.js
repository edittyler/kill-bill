import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// High-quality lighting for the whole office:
//  - the two lamps nearest the player cast real soft shadows (two shadow
//    lights hop from lamp to lamp, so the cost stays constant)
//  - ambient occlusion: soft darkening in corners and under furniture
//  - bloom: glow on bulbs, neon, signs and screens
//  - a soft environment map for reflections on metal and polished concrete
// Low quality turns all of it off (phones default to Low).
const SHADOW_LAMPS = 2;

export function setupFx(renderer, scene, camera, { night, flashlight, fills }) {
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const glowing = m && m.emissiveIntensity > 0.5;
    o.castShadow = !o.userData.mirror && !o.userData.backdrop && !glowing && !(m && m.transparent);
    o.receiveShadow = true;
  });

  // Reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  // Every lamp in the building (not the flashlight).
  const lamps = [];
  scene.traverse((o) => {
    if (o.isPointLight) {
      o.userData.base = o.intensity;
      lamps.push(o);
    }
  });
  const casters = [];
  for (let i = 0; i < SHADOW_LAMPS; i++) {
    const l = new THREE.PointLight('#ffe1b0', 0, 26, 1.4);
    l.castShadow = true;
    l.shadow.mapSize.set(512, 512);
    l.shadow.camera.near = 0.3;
    l.shadow.camera.far = 28;
    l.shadow.bias = -0.004;
    l.shadow.normalBias = 0.06;
    l.shadow.radius = 5;
    l.userData.lamp = null;
    scene.add(l);
    casters.push(l);
  }
  // (Flashlight shadows were tried but the beam shadowed itself; lamps cast them instead.)
  flashlight.castShadow = false;

  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, size.x, size.y);
  ao.updateGtaoMaterial({ radius: 2.4, distanceFallOff: 1.0, thickness: 1.5, scale: 1.2 });
  ao.blendIntensity = 1.0;
  composer.addPass(ao);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(size.x, size.y), night ? 0.16 : 0.08, 0.2, 1.4)); // only true light sources glow
  composer.addPass(new OutputPass());

  let high = false;
  const baseExposure = renderer.toneMappingExposure;
  const flashBase = flashlight.intensity;
  const flashPenumbra = flashlight.penumbra;
  let pick = 0;
  const pos = new THREE.Vector3();

  function assign(force = false) {
    camera.getWorldPosition(pos);
    const nearest = lamps
      .filter((l) => l.userData.base > 0)
      .map((l) => [l.getWorldPosition(new THREE.Vector3()).distanceToSquared(pos), l])
      .sort((a, b) => a[0] - b[0])
      .slice(0, SHADOW_LAMPS)
      .map(([, l]) => l);
    if (!force && nearest.every((l) => casters.some((c) => c.userData.lamp === l))) return;
    for (const l of lamps) l.intensity = l.userData.base;
    casters.forEach((c, i) => {
      const l = nearest[i];
      c.userData.lamp = l || null;
      if (!l) {
        c.intensity = 0;
        return;
      }
      l.getWorldPosition(c.position);
      c.color.copy(l.color);
      c.distance = l.distance;
      c.decay = l.decay;
      c.intensity = l.userData.base;
      l.intensity = 0; // the shadow light stands in for this lamp
    });
  }

  function setQuality(on) {
    high = on;
    renderer.shadowMap.enabled = on;
    scene.environmentIntensity = on ? (night ? 0.07 : 0.3) : 0;
    renderer.toneMappingExposure = baseExposure * (on ? 0.85 : 1);
    // Softer flashlight in High so close-up surfaces don't blow out.
    flashlight.intensity = flashBase * (on ? 0.78 : 1);
    flashlight.penumbra = on ? 0.75 : flashPenumbra;
    // Darker ambient fill when real shadows and AO are doing the work.
    for (const [light, base] of fills) light.intensity = base * (on ? 0.6 : 1);
    if (on) assign(true);
    else {
      for (const l of lamps) l.intensity = l.userData.base;
      for (const c of casters) c.intensity = 0;
    }
    scene.traverse((o) => {
      if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true;
    });
  }

  return {
    setQuality,
    get high() {
      return high;
    },
    render(overhead) {
      if (overhead) {
        renderer.render(scene, overhead);
        return;
      }
      if (high && ++pick % 15 === 0) assign();
      if (high) composer.render();
      else renderer.render(scene, camera);
    },
    resize(w, h) {
      composer.setSize(w, h);
    },
  };
}
