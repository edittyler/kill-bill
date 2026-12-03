# Kill Bill

A first-person browser game set in Vagrants HQ. Bill the rat lived in the
office for eight months, ate the snacks, dug up the planters and hid on top of the
kitchen cabinets. Your job is to find him.

## Status

**Build 2: Bill is in.** It's after hours at Vagrants HQ and Bill is loose.

- **Bill** lives on top of the kitchen cabinets and climbs up via the counter
  and the open shelves. He roams the office to dig in the planters, raid snacks
  and hide: under the fridge, under the restroom, booth and stairwell doors,
  and under the sofas and the bar credenza. If he sees or hears you (running is
  loud, and so is your flashlight), he bolts for a hideout.
- **Clues:** dirt kicked out of planters (his signature), chewed snack
  wrappers and droppings. Fresh clues are dark and fade with time; look at one
  to see how old it is. His scurrying, digging, crinkling and squeaks are 3D
  sounds, with captions.
- **Traps:** snap, glue and Havahart live traps (the Havahart is the hardest to catch him with), baited with cheese, peanut butter or office
  snacks (his favourite; grab them off desks before he does). Every trap that
  misses teaches him to avoid that spot and that trap type, so mix things up.
  Traps he watched you set don't fool him.
- **The cabinet tops:** climb a kitchen stool to reach them. It's the best
  trap spot in the office, but he spots you up there from 8 ft away.
- **"244 Days of Bill"** (eight months + one day) counts up one day per 30 seconds of hunting. Catch him
  and you get your time, traps set and near misses, plus your best time on
  this device.

Still to come: the shared online leaderboard and deploying to a public URL.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (collision + layout)
npm run build      # static site in dist/
```

URL switches for testing: `?view=top` shows an overhead map, `?debug` shows your
position and Bill's state, `?day` uses daytime lighting, and
`?shot=x,z,yaw,pitch` places the camera at a fixed spot.

## Where things live

- `src/level/office.json` holds the whole floor plan as data: walls, doors,
  windows, furniture, planters, decor and room names. Units are feet.
- `src/level/buildLevel.js` turns that data into 3D meshes and collision boxes.
- `src/level/furniture.js` builds the low-poly furniture and planters.
- `src/player.js` handles first-person movement, collision and stool climbing.
- `src/rat/ratData.json` is Bill's world: his hideouts, climbing routes
  (including the cabinet-top route) and snack spots.
- `src/rat/ratAI.js` is Bill's brain (what he wants, what he notices, how he
  learns from traps). `TUNING` at the top holds every difficulty number.
- `src/rat/navGrid.js` is his pathfinding; `src/rat/ratModel.js` his 3D model.
- `src/game/` holds traps, snacks, clues and aiming; `src/audio.js` the
  synthesised sounds.
- `public/textures/` holds the decor cropped from the renders: the Lincoln
  portrait, the VAGRANTS wall, the collage wall and the edit-suite TV.
- `scripts/check-reach.cjs` is a Playwright check that every room and planter
  can be reached on foot (run it against `npm run dev`).

## Easter eggs

In the Storage Office (the room with three cardboard boxes, north wall next to
the Color Suite), face the single box on the left and press **E** to open it.
Inside is a kid's squirt gun loaded with liquid rat poison. Take it, then
**click** (hold to keep spraying; R also works, or the Squirt button on phones) to squirt. Each hit
slows Bill down; three hits and he's dead. The tank never runs dry.

**Disco mode.** Above the old wooden console TV (the one showing our number and
address) is a little red button. Look right at it and press **E**. The mirror
ball over the workstations spins, coloured lamps fire beams at it, coloured
spots sweep the room, the lights dim and a disco beat plays. The party is on
the main floor, so Bill keeps to the quiet post side (everything west of the
doorway by the phone booths and kitchen) until you press it again.

## Graphics

The menu has a **Graphics: High / Low** button (remembered per device).
High adds soft shadows from the nearest lamps, ambient occlusion, glow on
bulbs/neon/signs/screens and subtle reflections on the polished concrete.
Phones and tablets start on Low. `?fx=on` / `?fx=off` in the URL override it.

