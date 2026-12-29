# Walk into the art

**Why.** The owner wants entering each of the five worlds to feel the way it
first did: you see the whole art, zoom into it, go inside, and it becomes
alive. That was lost on 25 December, when the picture of a print with a black
hole in it was taken out ("its lame") and the zoom went with it. You should
fall into the same art you would be wearing.

## What the visitor sees

1. **The whole art.** Exactly as on the garment, still, about half a second.
2. **Closer.** The view moves towards one place drawn in that art. The objects
   stand at different distances, so they slide apart as you come. They are
   still quiet: nothing blinks, spins or plays yet.
3. **The doorway.** The inside of that place opens onto the world behind it.
   Its edge is the drawn edge. No hole, no burning rim, no circle cut into the
   picture.
4. **Alive.** Once through, everything wakes: clocks run, eyes follow, sets
   change channel, the beat starts, tabs open. From here on the world is as it
   is today, down to its black hole at the end.

About 3 seconds in all.

| Art                     | The doorway                         |
| ----------------------- | ----------------------------------- |
| Time Doesn't Exist Here | the neck of the glass               |
| Life in Scroll          | the green whirlpool                 |
| Unfinished Evolution    | the white middle of the ring of TVs |
| Lost in the Frequency   | the record inside the head          |
| Too Many Tabs           | the night doorway with the moon     |

The whirlpool has a dark centre because it is drawn that way in the print. It
stays, with nothing added to it.

## Every way in

- **From a piece's page:** the page falls away as it does now, then the whole
  art is there. No tunnel first.
- **Art to art** (falling through the hole, or the dots at the top): the tunnel
  stays. At its end the flying pieces come together into the next whole art,
  each landing in its own place, and you walk into that.
- **From the home page's hole** ("Carry me"): the same, out of the crossing.
- **A shared link straight into a world:** the whole art first.

## Control

- Scrolling, dragging, the arrow keys and the slider all work from the first
  moment, and take over at once, at the visitor's own speed.
- The slider starts at the whole art. Going all the way back rests there.
  Stopping anywhere between is a good picture too.
- "Carry me" does the walk faster, about 2 seconds, so the ride stays quick.
- "Close world", choosing a size, and the way back are unchanged.

## Approaches considered

- **Walk into it (picked by the owner).** One place all the way: the art is its
  own objects standing in depth. Never cuts from a picture to a world. Costs
  careful work on each doorway.
- **Wake it first.** The whole art moves before you enter. Longer to enjoy, but
  the surprise comes too early and the ride waits five times.
- **Zoom the picture, fade to the world.** Quickest to build, but the swap shows.

The owner also chose to have the zoom on every entry, not only from a piece's
page.

## How it is made

Each world is already built from pieces cut from its print, placed so that
from the starting point they line up into the print exactly. The view now
starts there instead of already inside.

- **Two new files per art,** made by `scripts/cut-worlds.py` from the same
  print: the whole print, lettering and small things included (`-whole.webp`),
  and a small mask (`-lift.webp`) of where its objects come out of it and where
  the inside of its doorway is. Nothing is drawn or generated. What is black
  ink on the white paper is shown in the paper's colour, so it reads on the
  dark. The existing print and cutout files stay as they are.
- **Behind the gaps** is the world's own pattern, which already carries on from
  the print's.
- **While a world is loading,** the plain print stands in the same place, so
  the wait looks like step 1.

## Must hold

- At the start the picture matches the print, with no doubled edges or gaps.
- No black hole in the picture anywhere on the way in.
- The rest of each world, its rules, its sounds and the hole are not changed.
- Slow machines draw it softer, never as a swapped picture.
- With reduced motion: the whole art, still, then a plain fade inside when the
  visitor moves on.
- Without WebGL: as today.

## Not doing

No new art, no new sounds, no change to the product page, the home flight,
prices or checkout.

## Order of work

The hourglass first, complete, shown to the owner running locally. The other
four follow once it feels right. Nothing goes live without the owner's yes.

## Left to the builder

The exact easing, how far each object stands from the picture, how the pieces
gather at the end of the tunnel, and how the doorway's inside clears.

## Done when

- Tests cover: the start is the whole art, control from the first moment,
  resting at the start, art to art, reduced motion, and the keyboard staying in
  the dialog.
- Looked at by eye in all five, on a desktop and a phone size, in Edge, and at
  a slowed-down speed, frame by frame through the doorway.
- It is as smooth as the worlds are now on the same machine.
