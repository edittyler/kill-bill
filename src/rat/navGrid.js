import { pushOut } from '../level/collision.js';

// Bill's floor navigation: a 0.5 ft grid over the office. Bill is small, so
// he runs under chairs, tables, desks, sofas and credenzas; only walls and
// solid furniture block him.

export const CELL = 0.5;
export const RAT_RADIUS = 0.3;

// Furniture Bill cannot pass under or through.
const BLOCKS_RAT = new Set(['fridge', 'counter', 'box', 'cubby', 'bookshelf', 'planter', 'bin']);

export function ratBlockers(colliders) {
  return colliders.filter((b) => b.wall || BLOCKS_RAT.has(b.tag));
}

export function buildNavGrid(colliders, { width = 70, depth = 61, inside = () => true } = {}) {
  const W = Math.ceil(width / CELL);
  const H = Math.ceil(depth / CELL);
  const free = new Uint8Array(W * H);
  const blockers = ratBlockers(colliders);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = i * CELL;
      const z = j * CELL;
      if (!inside(x, z)) continue;
      let ok = true;
      for (const b of blockers) {
        if (pushOut(b, x, z, RAT_RADIUS)) {
          ok = false;
          break;
        }
      }
      free[j * W + i] = ok ? 1 : 0;
    }
  }
  return { W, H, free, blockers };
}

export function cellOf(x, z) {
  return [Math.round(x / CELL), Math.round(z / CELL)];
}

export function isFree(grid, i, j) {
  return i >= 0 && j >= 0 && i < grid.W && j < grid.H && grid.free[j * grid.W + i] === 1;
}

// Closest free cell to a point (breadth-first ring search).
export function nearestFree(grid, x, z, maxRadius = 12) {
  const [ci, cj] = cellOf(x, z);
  if (isFree(grid, ci, cj)) return [ci, cj];
  for (let r = 1; r <= maxRadius; r++) {
    let best = null;
    let bestD = Infinity;
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = ci + di;
        const j = cj + dj;
        if (!isFree(grid, i, j)) continue;
        const d = di * di + dj * dj;
        if (d < bestD) {
          bestD = d;
          best = [i, j];
        }
      }
    }
    if (best) return best;
  }
  return null;
}

// Binary min-heap keyed on f-score.
class Heap {
  constructor() {
    this.items = [];
  }
  push(node, f) {
    const a = this.items;
    a.push([f, node]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top[1];
  }
  get size() {
    return this.items.length;
  }
}

const DIRS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

// A* from (x1,z1) to (x2,z2). `extraCost(x, z)` adds per-cell penalties
// (near the player, near remembered danger). Returns [[x, z], ...] or null.
export function findPath(grid, x1, z1, x2, z2, extraCost = null) {
  const start = nearestFree(grid, x1, z1);
  const goal = nearestFree(grid, x2, z2);
  if (!start || !goal) return null;
  const { W } = grid;
  const sIdx = start[1] * W + start[0];
  const gIdx = goal[1] * W + goal[0];
  const g = new Float32Array(grid.free.length).fill(Infinity);
  const came = new Int32Array(grid.free.length).fill(-1);
  const closed = new Uint8Array(grid.free.length);
  const h = (i, j) => Math.hypot(i - goal[0], j - goal[1]);
  const heap = new Heap();
  g[sIdx] = 0;
  heap.push(sIdx, h(start[0], start[1]));
  while (heap.size) {
    const cur = heap.pop();
    if (cur === gIdx) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const ci = cur % W;
    const cj = (cur / W) | 0;
    for (const [di, dj, step] of DIRS) {
      const ni = ci + di;
      const nj = cj + dj;
      if (!isFree(grid, ni, nj)) continue;
      // No cutting corners past walls.
      if (di && dj && (!isFree(grid, ci + di, cj) || !isFree(grid, ci, cj + dj))) continue;
      const n = nj * W + ni;
      if (closed[n]) continue;
      const extra = extraCost ? extraCost(ni * CELL, nj * CELL) : 0;
      const cost = g[cur] + step * (1 + extra);
      if (cost < g[n]) {
        g[n] = cost;
        came[n] = cur;
        heap.push(n, cost + h(ni, nj));
      }
    }
  }
  if (came[gIdx] === -1 && gIdx !== sIdx) return null;
  const cells = [];
  for (let c = gIdx; c !== -1; c = came[c]) cells.push([(c % W) * CELL, ((c / W) | 0) * CELL]);
  cells.reverse();
  return smooth(grid, cells, extraCost);
}

// Can Bill run straight from a to b without leaving free cells?
// If `extraCost` is given, the shortcut must also stay out of ground that
// costs more than its two ends (so smoothing never cuts through danger).
export function clearLine(grid, ax, az, bx, bz, extraCost = null) {
  const d = Math.hypot(bx - ax, bz - az);
  const n = Math.ceil(d / (CELL * 0.5));
  const limit = extraCost ? Math.max(extraCost(ax, az), extraCost(bx, bz)) + 0.5 : Infinity;
  for (let k = 0; k <= n; k++) {
    const t = n ? k / n : 0;
    const x = ax + (bx - ax) * t;
    const z = az + (bz - az) * t;
    const [i, j] = cellOf(x, z);
    if (!isFree(grid, i, j)) return false;
    if (extraCost && extraCost(x, z) > limit) return false;
  }
  return true;
}

// String-pull the cell path so Bill runs in straight lines between turns.
export function smooth(grid, pts, extraCost = null) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  let anchor = 0;
  for (let k = 2; k < pts.length; k++) {
    if (!clearLine(grid, pts[anchor][0], pts[anchor][1], pts[k][0], pts[k][1], extraCost)) {
      out.push(pts[k - 1]);
      anchor = k - 1;
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
