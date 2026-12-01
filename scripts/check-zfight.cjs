// Finds surfaces that would flicker (z-fight): two faces from different
// meshes lying on (almost) the same plane, facing the same way, overlapping.
// Run against the dev server:  URL=http://localhost:5173/ node scripts/check-zfight.cjs
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  await page.goto((process.env.URL || 'http://localhost:5173/') + '?view=top');
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  const out = await page.evaluate(async () => {
    const THREE = await import('/node_modules/.vite/deps/three.js');
    const office = (await import('/src/level/office.json')).default;
    const { buildLevel } = await import('/src/level/buildLevel.js');
    const { loadTextures } = await import('/src/level/textures.js');
    const tex = await loadTextures();
    const { staticRoot, ceilingRoot } = buildLevel(office, tex, { night: true, inspect: true });
    const results = [];
    for (const [label, root] of [['level', staticRoot], ['ceiling', ceilingRoot]]) {
      root.updateMatrixWorld(true);
      const faces = []; // {n:[3], d, box2d, meshId, name}
      let meshId = 0;
      root.traverse((o) => {
        if (!o.isMesh) return;
        meshId++;
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
        const pos = g.attributes.position;
        const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
        const name = describe(o);
        for (let i = 0; i < pos.count; i += 3) {
          for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, i + k).applyMatrix4(o.matrixWorld);
          const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0]));
          const area = n.length() / 2;
          if (area < 1e-4) continue;
          n.normalize();
          // Only axis-aligned faces (walls, floors, box furniture) — curved
          // shapes rarely fight.
          const axis = [0, 1, 2].find((a) => Math.abs(Math.abs(n.getComponent(a)) - 1) < 1e-3);
          if (axis === undefined) continue;
          const sign = Math.sign(n.getComponent(axis));
          const d = v[0].getComponent(axis);
          const [u, w] = [0, 1, 2].filter((a) => a !== axis);
          const us = v.map((p) => p.getComponent(u));
          const ws = v.map((p) => p.getComponent(w));
          faces.push({ axis, sign, d, minU: Math.min(...us), maxU: Math.max(...us), minW: Math.min(...ws), maxW: Math.max(...ws), meshId, name, mat: o.material.uuid, transparent: o.material.transparent, double: o.material.side === THREE.DoubleSide });
        }
      });
      // Bucket by axis + coarse plane position, then compare neighbours.
      const buckets = new Map();
      for (const f of faces) {
        const key = `${f.axis}|${Math.round(f.d * 20)}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(f);
      }
      const seen = new Set();
      for (const f of faces) {
        for (const dk of [-1, 0, 1]) {
          const list = buckets.get(`${f.axis}|${Math.round(f.d * 20) + dk}`) || [];
          for (const g of list) {
            if (g.meshId <= f.meshId) continue;
            const gap = Math.abs(g.d - f.d);
            if (gap > 0.02) continue;
            if (g.sign !== f.sign && !f.double && !g.double) continue;
            // Undersides resting on the floor can't be seen.
            if (f.axis === 1 && f.sign < 0 && f.d < 0.05) continue;
            // Same material + same facing = identical pixels: no visible flicker.
            if (f.mat === g.mat && f.sign === g.sign) continue;
            const ou = Math.min(f.maxU, g.maxU) - Math.max(f.minU, g.minU);
            const ow = Math.min(f.maxW, g.maxW) - Math.max(f.minW, g.minW);
            if (ou <= 0.01 || ow <= 0.01) continue;
            const key = [f.name, g.name, f.axis, f.d.toFixed(2)].sort().join(' ~ ');
            if (seen.has(key)) continue;
            seen.add(key);
            results.push({ where: label, a: f.name, b: g.name, axis: 'xyz'[f.axis], plane: +f.d.toFixed(3), gap: +gap.toFixed(4), overlap: +(ou * ow).toFixed(3), sameMaterial: f.mat === g.mat });
          }
        }
      }
    }
    function describe(o) {
      // Walk up to the nearest named/positioned group for a readable label.
      let p = o;
      while (p.parent && !p.parent.userData.label && p.parent.parent) p = p.parent;
      const top = p.parent?.userData.label ? p.parent : p;
      const wp = new THREE.Vector3();
      top.getWorldPosition(wp);
      return `${top.userData.label || o.geometry.type}@${wp.x.toFixed(1)},${wp.y.toFixed(1)},${wp.z.toFixed(1)}`;
    }
    return results;
  });
  out.sort((a, b) => b.overlap - a.overlap);
  console.log(`${out.length} overlapping coplanar pairs`);
  for (const r of out) console.log(JSON.stringify(r));
  await browser.close();
})();
