import { makeBox, segmentBox } from './collision.js';
import { collides, footprint } from './furniture.js';

// Collision boxes for the whole office, computed straight from office.json so
// they can be used (and unit-tested) without a browser. Wall boxes carry
// `wall: true`; furniture boxes carry the furniture type as `tag`.
export function levelColliders(data) {
  const out = [];
  const wall = (b) => {
    b.wall = true;
    out.push(b);
  };

  for (const w of data.walls) {
    const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
    const t = w.t;
    if (w.style === 'slats') {
      wall(segmentBox(w.x1, w.z1, w.x2, w.z2, 0, len, t, w.id));
      continue;
    }
    const openings = [...(w.openings || [])].sort((p, q) => p.a - q.a);
    let cursor = 0;
    const ext = t / 2;
    for (const o of openings) {
      if (o.a > cursor) wall(segmentBox(w.x1, w.z1, w.x2, w.z2, cursor === 0 ? -ext : cursor, o.a, t, w.id));
      // Windows and closed doors block; open doorways do not.
      if (o.kind !== 'door') wall(segmentBox(w.x1, w.z1, w.x2, w.z2, o.a, o.b, t, `${w.id}:${o.kind}`));
      cursor = o.b;
    }
    if (cursor < len) wall(segmentBox(w.x1, w.z1, w.x2, w.z2, cursor === 0 ? -ext : cursor, len + ext, t, w.id));
  }

  for (const f of data.furniture) {
    if (!collides(f)) continue;
    const fp = footprint(f);
    if (fp) out.push(makeBox(f.x, f.z, fp[0], fp[1], f.rot || 0, f.t));
  }

  for (const p of data.planters) {
    if (!(p.y > 0.5)) out.push(makeBox(p.x, p.z, 1.5, 1.5, 0, 'planter'));
  }
  return out;
}
