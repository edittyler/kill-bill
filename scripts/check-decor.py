"""Check every wall decoration (posters, art, wallpaper, cutouts) stays on its
wall: not past the wall's ends, not into a perpendicular wall, and not over a
door or window. Run: python3 scripts/check-decor.py"""
import json, sys
d = json.load(open('src/level/office.json'))
walls = d['walls']
DOOR_TOP, SILL, WTOP = 7.2, 3.2, 8.4
FN = {'N': (0, -1), 'S': (0, 1), 'E': (1, 0), 'W': (-1, 0)}
bad = []
for o in d['decor']:
    if 'rot' in o:
        continue  # angled pieces on the diagonal walls are placed by hand
    horiz = o['face'] in 'NS'
    pad = 0 if o.get('flat') else (0.15 if o.get('frame') else 0.0)
    a0, a1 = (o['x'] if horiz else o['z']) - o['w'] / 2 - pad, (o['x'] if horiz else o['z']) + o['w'] / 2 - pad * 0 + pad
    y0 = (o['y'] if not o.get('base') else o['y'] + o['h'] / 2) - o['h'] / 2 - pad
    y1 = y0 + o['h'] + 2 * pad
    line = o['z'] if horiz else o['x']
    # collinear wall pieces this item could hang on
    segs = []
    for w in walls:
        if horiz and abs(w['z1'] - w['z2']) < .01 and abs(w['z1'] - line) < .05:
            segs.append((min(w['x1'], w['x2']), max(w['x1'], w['x2']), w))
        if not horiz and abs(w['x1'] - w['x2']) < .01 and abs(w['x1'] - line) < .05:
            segs.append((min(w['z1'], w['z2']), max(w['z1'], w['z2']), w))
    host = [s for s in segs if s[0] - 0.01 <= a0 and a1 <= s[1] + 0.01]
    if not host:
        bad.append((o['tex'], o['x'], o['z'], f'runs past the wall end ({a0:.2f}..{a1:.2f})')); continue
    lo, hi, w = host[0]
    t = w['t'] / 2
    for op in w.get('openings', []):
        oa, ob = lo + op['a'], lo + op['b']
        oy0, oy1 = (0, DOOR_TOP) if 'door' in op['kind'] else (SILL, WTOP)
        if a0 < ob and a1 > oa and y0 < oy1 and y1 > oy0:
            bad.append((o['tex'], o['x'], o['z'], f"covers a {op['kind']} ({oa:.1f}-{ob:.1f})"))
    # perpendicular walls touching this face within the item's span
    nx, nz = FN[o['face']]
    for p in walls:
        if horiz and abs(p['x1'] - p['x2']) < .01:
            c = p['x1']; s0, s1 = sorted((p['z1'], p['z2']))
            probe = line + nz * (t + 0.05)
            if a0 < c + p['t'] / 2 and a1 > c - p['t'] / 2 and s0 - 0.01 <= probe <= s1 + 0.01:
                bad.append((o['tex'], o['x'], o['z'], f"runs into wall {p['id']}"))
        if not horiz and abs(p['z1'] - p['z2']) < .01:
            c = p['z1']; s0, s1 = sorted((p['x1'], p['x2']))
            probe = line + nx * (t + 0.05)
            if a0 < c + p['t'] / 2 and a1 > c - p['t'] / 2 and s0 - 0.01 <= probe <= s1 + 0.01:
                bad.append((o['tex'], o['x'], o['z'], f"runs into wall {p['id']}"))
    if y0 < 0 or y1 > w['h']:
        bad.append((o['tex'], o['x'], o['z'], f'runs past floor/top ({y0:.1f}..{y1:.1f}, wall {w["h"]})'))
for b in bad: print(*b)
print(len(bad), 'problems'); sys.exit(1 if bad else 0)
