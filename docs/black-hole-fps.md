# Black hole flight: frame drops

Measured 21–22 December 2026 on the production build, in Chromium, on one
desktop PC (RTX 4060). "Phone" below is a phone-sized window on that same PC.
**No real phone or weak graphics card has been tested.**

## What was wrong

The flight ran at 60 fps except for a freeze as the first card came out of the
hole. JavaScript was not the cause (about 1 ms a frame). The first time Chrome
paints a new kind of effect it has to build a small graphics program for it, and
the first card asked for several at once, mid-flight:

| Effect on the card                     | Time to build |
| -------------------------------------- | ------------- |
| Light sweep over the card, straight    | 172 ms        |
| Light sweep over the card, turned      | 97 ms         |
| Glow and blur round the print cut-outs | about 120 ms  |

## What was fixed

1. **The programs are built before the flight.** While the page settles, a copy
   of the first card is painted for a few frames at 0.1% opacity, then removed
   (`src/crew/horizon/warmPaint.ts`). It is skipped if the flight has already
   started.
2. **Changing resolution costs less.** A step now resizes only the hole's own
   canvas. It used to re-measure the page and resize the dust canvas too
   (`sizeSky` in `src/crew/horizon/Voyage.tsx`). No frame-rate gain was
   measured from this on the test PC.

| 11-second flight | Before           | After          |
| ---------------- | ---------------- | -------------- |
| Desktop, average | 58.1–58.3 fps    | 59.7–59.8 fps  |
| Desktop, worst   | 167–183 ms frame | 50–67 ms frame |
| Phone, average   | 57.6–57.8 fps    | 59.6–59.9 fps  |
| Phone, worst     | 183–250 ms frame | 33–67 ms frame |

Two runs before and four after, each in a fresh browser.

## Does it look the same?

Yes. The shader, colours, timing and motion code are unchanged. With the page
held still, screenshots with and without the hidden copy have 0 differing
pixels on both sizes. The same copy at full opacity does show up, so the test
can see it.

## Tried and rejected

- **A shortcut in the light-bending maths.** About 5% less graphics work on the
  phone size and no clear gain on desktop, but it altered up to 1% of pixels.
- **Simpler colours for the light sweep.** Up to 3 levels out of 255 different,
  and not needed once the programs are built early.

## What is left

- **One frame of about 50 ms at the first scroll.** Chrome builds a program for drawing
  an outline. Which element asks for it has not been traced.
- **Someone who scrolls into the flight at once** can get there before the
  programs are ready, and would still see the old freeze.
- **Slow phones.** There the shader itself is likely to be the limit. The flight
  already lowers its resolution when frames run long. Test on a real mid-range
  Android phone before changing anything more.
