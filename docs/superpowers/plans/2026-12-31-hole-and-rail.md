# The hole that ate the art, and a picture of the rail: build plan

**Goal:** Home's black hole in the five prints' colours, eating their objects,
sharp and fast on phones; then one picture of the Shop's rail for the owner to
judge.

**Spec:** `docs/superpowers/specs/2026-12-31-hole-and-rail-design.md` (approved
by the owner, 2026-12-31). The Shop itself gets its own plan once the owner has
seen the picture (step 2 of the spec's order).

**Built here, in this session.** Nothing is committed: the owner asks for that.

**Approach.** A ray's path round a non-spinning hole lies in a plane and depends
only on how close it passes (its impact parameter b). So paths are traced once,
on the CPU, into a small table: how far out the ray is at each angle round the
hole. The shader works out at which angles a pixel's ray meets the disk's plane
and looks the radius up. Any tilt, any size, no tracing per frame. The gas is a
picture made offline from the prints' own colours.

## Limits every task keeps

- WebGL 1, no new packages. The other holes (cart, account, about, 404, product
  world) keep their own colours; the flight's shader isn't touched.
- The hole never becomes a picture. Reduced motion, data saver, small phones and
  software graphics keep the 2D hole.
- `npm run typecheck`, lint, the CSS check, unit tests, `e2e/crew-site.spec.ts`.

## Task 1. The table of paths

Create `src/crew/horizon/bend.ts`, test `bend.test.ts`.

- `buildBend(): { paths: Uint8Array; pathsWidth: number; pathsHeight: number;
sky: Uint8Array; skyWidth: number }`: 16-bit values in pairs of bytes, so any
  phone can read them.
- `radiusAt(b: number, chi: number): number` and `skyAt(b: number): { x: number;
forward: number }`, the table read back the way the shader reads it.
- Tests, against a finely stepped trace: radius of the first and second meeting
  with the disk within 0.03 M; sky position within 0.05 M for b from 6 to 60;
  captured below 3√3 and not above; building it takes under 150 ms.

## Task 2. The shader reads the table

Rewrite the fragment shader in `src/crew/horizon/webgl.ts`; same exports, plus
`uploadGas`, `uploadThings`.

- Same picture as before with the gas picture's colours switched off: compare
  screenshots of the old and new hole side by side.
- `Horizon.tsx`: 2 buffer pixels per CSS pixel at most, adapting down to 0.8.
- `graphicsBudget.ts`: a `hole` budget of 60 a second; `startAmbientLoop` takes
  `fps` as a function so a 90 or 120 Hz screen can go to its full rate after
  5 calm seconds, and back for good at the first late stretch.

## Task 3. The arts' colours

- `scripts/paint-hole.py` writes `public/images/hole/gas.webp` (wraps round;
  strands owned by one print each, colours sampled from the prints) and
  `public/images/hole/things.webp` (eight objects).
- `Horizon` prop `ate`: on for Home, the guide, 404, log in and About.
- Pointing at a print: its strands brighten and widen, the rest dim a little.
- The 2D hole and the CSS first paint use the same colours.

## Task 4. What it eats

Create `src/crew/horizon/feast.ts`, test `feast.test.ts`.

- `createFeast({ most }: { most: 1 | 2 })` with `at(time): Meal[]` and
  `throwIn(time)`; a `Meal` is `{ cell, x, y, turn, stretch, size, alpha }` on the
  sky behind the hole, so gravity bends it like everything else there.
- When a meal ends it hands its colour to the flare that runs round the disk.
- Tests: never more than `most`; every print has its turn before one repeats; the
  distance to the hole only shrinks; a tab left hidden for a minute doesn't
  come back to a queue.

## Task 5. Check it

Old against new at 1440 x 900 and 390 x 844 at 3x; time per frame of each on
this PC's graphics chip and in software; the other pages' holes unchanged; full
tests; a look at every picture at full size.

## Task 6. Hoodies cut again

`scripts/cut-hoodies.py`: all 25 at 2x inspection; soft, true edges; missing
hems rebuilt from cloth in the same photo; the print untouched.

## Task 7. One picture of the rail

`scratchpad` render first, then what the Shop will use: steel, hanger, three
hoodies, wall, floor, light, the opening with the far hole. Shown to the owner.
Stop there.

## Most likely to go wrong

- Seams where the gas picture wraps round, on the left of the disk.
- Stars or the bent CREW mark shaking near the bright ring from rounding.
- An object crossing the headline on a narrow or very wide screen.
- Colours blending to brown where strands get thinner than a pixel.
- A phone that heats up at 120 a second.
