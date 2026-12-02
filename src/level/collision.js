// 2D collision on the floor plane (x, z), in feet.
// Every obstacle is an oriented box; the player is a circle.
//
// Rotation convention (shared with the level builder): a box rotated by
// `rotDeg` has its local x axis pointing along (cos θ, sin θ) in world (x, z)
// and its local z axis along (-sin θ, cos θ).

export function makeBox(cx, cz, w, d, rotDeg = 0, tag = null) {
  const th = (rotDeg * Math.PI) / 180;
  return { cx, cz, hw: w / 2, hd: d / 2, cos: Math.cos(th), sin: Math.sin(th), tag };
}

// Box covering a straight wall piece from distance a to b along a segment.
export function segmentBox(x1, z1, x2, z2, a, b, thickness, tag = null) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const ux = (x2 - x1) / len;
  const uz = (z2 - z1) / len;
  const mid = (a + b) / 2;
  const rot = (Math.atan2(uz, ux) * 180) / Math.PI;
  return makeBox(x1 + ux * mid, z1 + uz * mid, b - a, thickness, rot, tag);
}

function toLocal(box, x, z) {
  const dx = x - box.cx;
  const dz = z - box.cz;
  return [dx * box.cos + dz * box.sin, -dx * box.sin + dz * box.cos];
}

function toWorld(box, lx, lz) {
  return [box.cx + lx * box.cos - lz * box.sin, box.cz + lx * box.sin + lz * box.cos];
}

// Push a circle at (x, z) with radius r out of one box.
// Returns the corrected position, or null if there was no overlap.
export function pushOut(box, x, z, r) {
  const [lx, lz] = toLocal(box, x, z);
  const qx = Math.max(-box.hw, Math.min(box.hw, lx));
  const qz = Math.max(-box.hd, Math.min(box.hd, lz));
  const ox = lx - qx;
  const oz = lz - qz;
  const dist2 = ox * ox + oz * oz;
  if (dist2 >= r * r) return null;

  let nx;
  let nz;
  if (dist2 > 1e-10) {
    // Centre is outside the box: push along the closest-point normal.
    const dist = Math.sqrt(dist2);
    nx = qx + (ox / dist) * r;
    nz = qz + (oz / dist) * r;
  } else {
    // Centre is inside the box: leave by the shallowest side.
    const px = box.hw - Math.abs(lx);
    const pz = box.hd - Math.abs(lz);
    if (px < pz) {
      nx = Math.sign(lx || 1) * (box.hw + r);
      nz = lz;
    } else {
      nx = lx;
      nz = Math.sign(lz || 1) * (box.hd + r);
    }
  }
  return toWorld(box, nx, nz);
}

// Resolve a circle against all boxes. A few passes settle corners where
// two boxes meet.
export function resolveCircle(x, z, r, boxes, passes = 4) {
  for (let p = 0; p < passes; p++) {
    let moved = false;
    for (const box of boxes) {
      const out = pushOut(box, x, z, r);
      if (out) {
        x = out[0];
        z = out[1];
        moved = true;
      }
    }
    if (!moved) break;
  }
  return [x, z];
}

export function circleHitsAny(x, z, r, boxes) {
  return boxes.some((b) => pushOut(b, x, z, r) !== null);
}

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function roomAt(rooms, x, z) {
  for (const room of rooms) {
    if (room.rect) {
      const [x1, z1, x2, z2] = room.rect;
      if (x >= x1 && x <= x2 && z >= z1 && z <= z2) return room.name;
    } else if (room.poly && pointInPoly(x, z, room.poly)) {
      return room.name;
    }
  }
  return null;
}

// Does the segment (x1,z1)-(x2,z2) pass through the box? Slab test in the
// box's local frame.
export function segmentHitsBox(box, x1, z1, x2, z2) {
  const [ax, az] = toLocal(box, x1, z1);
  const [bx, bz] = toLocal(box, x2, z2);
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;
  for (const [p, d, h] of [
    [ax, dx, box.hw],
    [az, dz, box.hd],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (p < -h || p > h) return false;
    } else {
      let ta = (-h - p) / d;
      let tb = (h - p) / d;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta);
      t1 = Math.min(t1, tb);
      if (t0 > t1) return false;
    }
  }
  return true;
}

export function lineOfSight(boxes, x1, z1, x2, z2) {
  return !boxes.some((b) => segmentHitsBox(b, x1, z1, x2, z2));
}
