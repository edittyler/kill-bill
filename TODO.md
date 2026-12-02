# Kill Bill: remaining work

Saved 2026-12-01. Start a new Claude session with this repo and say
"continue the TODO.md list". Reference photos of the office are NOT in the
repo (it's public); attach the two Archive zips again when they're needed.

## Done (2026-12-02)
- Big walnut + white table, Eames chairs, dome pendants, rattan credenza.
- Flower art + camo jacket around the two small offices' doors (cut from photo).
- Color Suite: gray walls, slat/acoustic panels, three monitors, TV, carpet.

## Done (2026-12-02, later)
- Back hall: flower art, round mirror, motorcycle, wood surfboard; bike in the
  poster hall; real palm print; corkboard in the north office.
- Photo audit additions: glass call-booth doors, Edit Suite front wall split
  into glass + white wall with interior window, castle wall sculpture,
  workstation rows (white/black desks, monitors), butcher-block half wall,
  lounge shelving + marble table + jute rug, more flower art on main-floor walls.

## Still to build
- **Graphics upgrade (later):** 1) lighting pass: shadows, ambient occlusion,
  bloom on bulbs/neon/Surfs Up sign, reflections on concrete/metal, SMAA, and a
  Low/High quality toggle for phones; 2) real PBR textures (Poly Haven /
  ambientCG CC0): concrete, butcher block, walnut, leather, boucle, painted
  block; 3) real furniture models + a better animated Bill; 4) optional baked
  lightmaps via Blender; 5) optional iPhone scan (Polycam/Luma) of the office.
1. Optional: the studio scribble painting is still a drawn stand-in (the fig
   blocks it in every photo); a straight-on photo would fix it.
2. Optional: the pink flower canvas leaning on the half wall is a plain pink
   panel; a straight-on photo would let it be cropped in.

Leaderboard: done (Supabase project `mrdjqqlbriatfwxpcgxt`, table `scores`).

## Measurements: done (2026-12-02)
All walls, doors and windows were checked against the framing plan
(`FINAL_230SOMERVILLEAVE-FRAMING.pdf`) and corrected; room contents moved to
fit. Keep using the plan as the source for any future wall changes.

## How updates get published
GitHub isn't linked to Claude, so changes come back as a zip. Unzip it and
upload **every folder in it** (Add file → Upload files), then commit. The
GitHub Action runs the tests and publishes to
https://edittyler.github.io/kill-bill/ when they pass.
