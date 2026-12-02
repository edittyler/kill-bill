import { describe, expect, it } from 'vitest';
import office from '../src/level/office.json';
import ratData from '../src/rat/ratData.json';
import { levelColliders } from '../src/level/colliders.js';
import { lineOfSight, roomAt } from '../src/level/collision.js';
import { buildNavGrid, findPath, nearestFree, cellOf, isFree } from '../src/rat/navGrid.js';
import { RatAI } from '../src/rat/ratAI.js';

const colliders = levelColliders(office);
const walls = colliders.filter((b) => b.wall);
const grid = buildNavGrid(colliders, { inside: (x, z) => roomAt(office.rooms, x, z) !== null });
const planters = office.planters.map((p) => ({ ...p, soilY: (p.y || 0) + 1.25 }));

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const home = ratData.routes['kitchen-top'][0];

describe("Bill's navigation", () => {
  it('can reach every hideout, route start and planter from the kitchen', () => {
    const targets = [
      ...ratData.hideouts.filter((h) => h.entry).map((h) => [h.id, h.entry]),
      ...Object.entries(ratData.routes).map(([k, r]) => [k, r[0]]),
    ];
    for (const [id, [x, z]] of targets) {
      const [i, j] = cellOf(x, z);
      expect(isFree(grid, i, j), `${id} start cell is free`).toBe(true);
      expect(findPath(grid, home[0], home[1], x, z), `${id} reachable`).not.toBeNull();
    }
    const ai = new RatAI({ grid, data: ratData, planters, rng: seeded(1) });
    for (const p of ai.planters) {
      const a = p.route[0];
      expect(findPath(grid, home[0], home[1], a.x, a.z), `${p.id} reachable`).not.toBeNull();
    }
  });

  it('never runs through walls', () => {
    const path = findPath(grid, 2, 30, 66, 57); // edit suite -> far corner of the east wing
    expect(path).not.toBeNull();
    for (let k = 1; k < path.length; k++) {
      const [ax, az] = path[k - 1];
      const [bx, bz] = path[k];
      expect(lineOfSight(walls, ax, az, bx, bz), `leg ${k}`).toBe(true);
    }
  });

  it('detours around a spot where a trap went off', () => {
    // Closest approach along the path's segments, not just its corners.
    const minDist = (path, x, z) => {
      let best = Infinity;
      for (let k = 1; k < path.length; k++) {
        const [ax, az] = path[k - 1];
        const [bx, bz] = path[k];
        for (let t = 0; t <= 1; t += 0.02) best = Math.min(best, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
      }
      return best;
    };
    const plain = findPath(grid, 40, 36, 60, 36);
    const mid = [50, 36];
    const ai = new RatAI({ grid, data: ratData, planters, rng: seeded(2) });
    ai.dangers.push({ x: mid[0], z: mid[1], r: 6, until: 1e9 });
    const world = { player: { x: 5, z: 5 }, traps: [], time: 0 };
    const avoided = findPath(grid, 40, 36, 60, 36, ai.costFn(world, false));
    expect(minDist(plain, mid[0], mid[1])).toBeLessThan(1);
    expect(minDist(avoided, mid[0], mid[1])).toBeGreaterThan(4);
  });
});

describe("Bill's behaviour", () => {
  const baseWorld = (over = {}) => ({
    player: { x: 30, z: 4, moving: false, running: false, onStool: false },
    traps: [],
    snacks: ratData.snacks.map((s) => {
      const end = ratData.routes[s.route].at(-1);
      return { ...s, x: end[0], z: end[1], y: end[2], active: !!s.start };
    }),
    time: 0,
    lit: false,
    los: (ax, az, bx, bz) => lineOfSight(walls, ax, az, bx, bz),
    ...over,
  });

  it('roams, digs in planters and raids snacks when left alone', () => {
    const events = [];
    const ai = new RatAI({ grid, data: ratData, planters, rng: seeded(7), emit: (e) => events.push(e) });
    const world = baseWorld();
    for (let t = 0; t < 900; t += 0.05) {
      world.time = t;
      ai.update(0.05, world);
      for (const e of events.splice(0)) {
        if (e === 'ate') world.snacks.forEach((s) => s.active && (s.active = s.id !== ai.goal?.snack?.id));
        world.events = (world.events || []).concat(e);
      }
      expect(Number.isFinite(ai.pos.x) && Number.isFinite(ai.pos.z)).toBe(true);
    }
    const seen = new Set(world.events);
    expect(seen.has('dug')).toBe(true);
    expect(seen.has('eatStart')).toBe(true);
    expect(seen.has('hide')).toBe(true);
  });

  it('runs away when you get close', () => {
    const events = [];
    const ai = new RatAI({ grid, data: ratData, planters, rng: seeded(3), emit: (e) => events.push(e) });
    ai.state = 'travel';
    ai.pos = { x: 45, y: 0, z: 40 };
    ai.down = null;
    ai.path = [{ x: 50, y: 0, z: 40 }];
    ai.goal = { kind: 'dig', planter: ai.planters[0], downAfter: [] };
    ai.update(0.05, baseWorld({ player: { x: 48, z: 40, moving: true, running: false } }));
    expect(ai.state).toBe('flee');
    expect(events).toContain('squeak');
  });

  it('remembers missed traps and gets warier of that trap type', () => {
    const events = [];
    const ai = new RatAI({ grid, data: ratData, planters, rng: () => 0.99, emit: (e) => events.push(e) });
    const trap = { id: 't1', type: 'snap', bait: 'cheese', armed: true, x: 45, y: 0, z: 40 };
    const before = ai.catchChance(trap, true);
    ai.pos = { x: 45, y: 0, z: 40 };
    ai.goal = { kind: 'bait', trap, downAfter: [] };
    ai.spring(baseWorld({ traps: [trap] }), trap, true);
    expect(events).toContain('trapMiss');
    expect(ai.wariness.snap).toBe(1);
    expect(ai.wariness.glue).toBe(0);
    expect(ai.catchChance(trap, true)).toBeLessThan(before);
    expect(ai.inDanger(46, 41, 10)).toBe(true);
    expect(ai.state).toBe('flee');
  });

  it('can be caught on top of the kitchen cabinets', () => {
    const ai = new RatAI({ grid, data: ratData, planters, rng: seeded(5) });
    const trap = { id: 'top', type: 'snap', bait: 'snack', armed: true, x: 44.6, y: 7.62, z: 6.2 };
    const goal = ai.trapGoal(trap);
    expect(goal).not.toBeNull();
    expect(goal.route).toBe(ai.routes['kitchen-top']);
    // The cabinet top is the best spot in the office: better odds than the
    // same trap and bait on the floor.
    const floorChance = ai.catchChance({ ...trap, y: 0 }, true);
    expect(ai.catchChance(trap, true)).toBeGreaterThan(floorChance);
    expect(ai.catchChance(trap, true)).toBeGreaterThan(0.75);
    // A trap floating in mid-air nowhere near a route is unreachable.
    expect(ai.trapGoal({ ...trap, x: 20, z: 20, y: 5 })).toBeNull();
  });

  it('makes the Havahart live trap the hardest to catch him with', () => {
    const ai = new RatAI({ grid, data: ratData, planters, rng: seeded(12) });
    for (const bait of ['none', 'cheese', 'pb', 'snack']) {
      const spot = { x: 45, y: 0, z: 40, bait };
      const cage = ai.catchChance({ ...spot, type: 'cage' }, true);
      expect(cage).toBeLessThan(ai.catchChance({ ...spot, type: 'glue' }, true));
      expect(cage).toBeLessThan(ai.catchChance({ ...spot, type: 'snap' }, true));
    }
    expect(ai.catchChance({ x: 43.6, y: 7.62, z: 6, bait: 'snack', type: 'cage' }, true)).toBeLessThanOrEqual(0.35);
  });

  it('accepts a trap in the soil of every planter', () => {
    const ai = new RatAI({ grid, data: ratData, planters, rng: seeded(11) });
    for (const p of ai.planters) {
      const soil = p.route.at(-1);
      const goal = ai.trapGoal({ id: p.id, type: 'snap', bait: 'pb', armed: true, x: p.x, y: soil.y, z: p.z });
      expect(goal, p.id).not.toBeNull();
    }
  });

  it('starts at home on top of the kitchen cabinets', () => {
    const ai = new RatAI({ grid, data: ratData, planters, rng: seeded(9) });
    expect(ai.state).toBe('hide');
    expect(ai.hideout.home).toBe(true);
    expect(ai.pos.y).toBeGreaterThan(7);
    expect(nearestFree(grid, ai.down.at(-1).x, ai.down.at(-1).z)).not.toBeNull();
  });
});
