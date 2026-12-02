# Kill Bill: remaining work

Saved 2026-12-01. Start a new Claude session with this repo and say
"continue the TODO.md list". Reference photos of the office are NOT in the
repo (it's public); attach the two Archive zips again when they're needed.

## Still to build
1. **Big walnut table** (main floor, east wing, ~x 45, z 28): live-edge walnut
   table joined to a white rounded table, white Eames-style chairs plus two
   yellow metal chairs, black dome pendant. Replaces the orange table,
   wishbone chairs and kilim rug there now. Photos: IMG_3331–3334, 3369.
2. **Flower art wall**: the 3D flower artworks and the camo jacket on the
   main-floor wall around the two small offices' doors, plus the back hall.
   Photos: IMG_3335, 3336, 3369. Also round mirror, motorcycle and wood
   surfboard at the back-hall end.
3. **Color Suite (room 2)**: gray walls, wood-slat acoustic panels, editing
   desk with several monitors, black office chair, carpet. Photo: IMG_3353.
4. **Online leaderboard**: needs a Supabase project. Send the Project URL and
   the anon public key (never the service-role key or DB password).
5. Optional: replace the two remaining drawn stand-ins (studio scribble
   painting, small palm print) with crops from straight-on photos.

## Measurements: use the framing plan
The original graph-paper drawing (`FINAL_230SOMERVILLEAVE-FRAMING.pdf`) has the
real dimensions of the space. Treat it as the source for wall positions,
room sizes and door/window locations; use the photos for what's in each room.
The outer shell already follows it, but several interior changes were placed
by eye from photos and should be checked against it: the two small offices
and their doors, the three call booths, the Studio/North Meeting Room/Color
Suite doors, the Edit Suite window, the restroom divider, and the kitchen
cabinet run. Attach the PDF to the session (it isn't in the repo).

## How updates get published
GitHub isn't linked to Claude, so changes come back as a zip. Unzip it and
upload **every folder in it** (Add file → Upload files), then commit. The
GitHub Action runs the tests and publishes to
https://edittyler.github.io/kill-bill/ when they pass.
