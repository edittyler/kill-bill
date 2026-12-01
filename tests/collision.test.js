import { describe, expect, it } from 'vitest';
import office from '../src/level/office.json';
import { circleHitsAny, makeBox, pushOut, resolveCircle, roomAt, segmentBox } from '../src/level/collision.js';

describe('collision', () => {
  it('pushes a circle out of an axis-aligned box', () => {
    const box = makeBox(0, 0, 4, 2);
    const out = pushOut(box, 2.5, 0, 1);
    expect(out[0]).toBeCloseTo(3);
    expect(out[1]).toBeCloseTo(0);
  });

  it('leaves a circle alone when it does not touch', () => {
    expect(pushOut(makeBox(0, 0, 4, 2), 5, 5, 1)).toBeNull();
  });

  it('handles rotated boxes', () => {
    // A 10 x 1 wall rotated 90 degrees runs along z.
    const wall = makeBox(0, 0, 10, 1, 90);
    expect(pushOut(wall, 0, 4, 0.5)).not.toBeNull();
    expect(pushOut(wall, 3, 0, 0.5)).toBeNull();
  });

  it('builds wall pieces along a segment', () => {
    const b = segmentBox(0, 0, 0, 10, 2, 6, 0.5);
    expect(b.cx).toBeCloseTo(0);
    expect(b.cz).toBeCloseTo(4);
    expect(circleHitsAny(0, 4, 0.3, [b])).toBe(true);
    expect(circleHitsAny(0, 8, 0.3, [b])).toBe(false);
  });

  it('settles against a corner', () => {
    const boxes = [makeBox(0, 5, 10, 1), makeBox(5, 0, 1, 10)];
    const [x, z] = resolveCircle(4.4, 4.4, 0.5, boxes);
    expect(circleHitsAny(x, z, 0.5, boxes)).toBe(false);
  });
});

describe('office layout', () => {
  it('names the rooms players walk through', () => {
    expect(roomAt(office.rooms, 40, 8)).toBe('Kitchen');
    expect(roomAt(office.rooms, 26, 28)).toBe('The Edit Suite');
    expect(roomAt(office.rooms, 6, 28)).toBe('Studio');
    expect(roomAt(office.rooms, 60, 20)).toBe('North Office');
    expect(roomAt(office.rooms, 60, 26)).toBe('South Office');
    expect(roomAt(office.rooms, 45, 30)).toBe('Main Floor');
  });

  it('keeps every planter inside the building', () => {
    for (const p of office.planters) {
      expect(roomAt(office.rooms, p.x, p.z), p.id).not.toBeNull();
    }
  });
});
