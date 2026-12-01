const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  await page.goto('(process.env.URL || 'http://localhost:5173/') + '?view=top'');
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  const res = await page.evaluate(async () => {
    const { circleHitsAny, roomAt } = await import('/src/level/collision.js');
    const { level } = window.__game;
    const R = 0.9, step = 0.5;
    const W = Math.ceil(70 / step), H = Math.ceil(61 / step);
    const seen = new Uint8Array(W * H);
    const ok = (i, j) => !circleHitsAny(i * step, j * step, R, level.colliders) && roomAt(level.rooms, i * step, j * step);
    const si = Math.round(level.spawn.x / step), sj = Math.round(level.spawn.z / step);
    const q = [[si, sj]]; seen[sj * W + si] = 1;
    const rooms = {};
    while (q.length) {
      const [i, j] = q.pop();
      const r = roomAt(level.rooms, i * step, j * step); rooms[r] = (rooms[r] || 0) + 1;
      for (const [di, dj] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= W || b >= H || seen[b * W + a]) continue;
        seen[b * W + a] = 1;
        if (ok(a, b)) q.push([a, b]);
      }
    }
    // Planters reachable: some reachable cell within 2.5 ft of planter.
    const planters = {};
    const reachable = (x, z) => { const i = Math.round(x/step), j = Math.round(z/step); return seen[j*W+i] && ok(i,j); };
    for (const p of level.planters) {
      let best = Infinity;
      for (let dx = -3; dx <= 3; dx += 0.5) for (let dz = -3; dz <= 3; dz += 0.5)
        if (reachable(p.x + dx, p.z + dz)) best = Math.min(best, Math.hypot(dx, dz));
      planters[p.id] = best === Infinity ? 'UNREACHABLE' : best.toFixed(1) + ' ft';
    }
    return { rooms, allRooms: level.rooms.map(r => r.name), planters };
  });
  console.log(JSON.stringify(res, null, 1));
  await browser.close();
})();
