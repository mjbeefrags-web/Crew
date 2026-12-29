# Walk into the Art Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every entry to a world starts at the whole art, walks into it through a doorway drawn in it, and only then comes alive.

**Architecture:** The camera (`scene.ts`) starts at travel 0 instead of 1.5. The print is drawn at depth 1 from its existing file; a new small mask per art says where its objects are lifted out and where its doorway is. Objects stand behind it, as they already do. The tunnel (`passage.ts`) is kept between worlds, and the world itself flies its pieces into place behind it.

**Tech Stack:** React 19, TypeScript, raw WebGL 1, Vitest, Playwright; Python with OpenCV for the masks.

**Spec:** `docs/superpowers/specs/2026-12-29-walk-into-the-art-design.md`

## Global Constraints

- Whole art still for about half a second; about 3 seconds in all, about 2 for "Carry me".
- No hole, burning rim or circle cut into the picture; the CREW hole is not seen until you are through.
- Nothing blinks, spins or plays before the doorway.
- Existing print and cutout files stay byte for byte as they are.
- Nothing past the entry changes: rules, sounds, the hole, the ride's pace.
- Reduced motion: whole art, then a plain fade inside. No WebGL: as today.

## Review Focus

- Letting go half-way through the doorway: settles to a good picture, never a blurred one.
- "Carry me" pressed while still in front of the art: walks in from there, no jump.
- The print or mask file fails to load: the world still opens (today's fallback).
- Scrolling back out to the whole art after being inside: the exact print again.
- The tab hidden, or the window resized, during the walk.

### Task 1: Masks

**Files:** Modify `scripts/cut-worlds.py`; Create `public/images/worlds/mind-0N-lift.webp` (512x1024; red = lifted objects, green = the doorway's inside).

- [ ] `python scripts/cut-worlds.py --lift` writes only the masks, from the same shapes; objects grown by about a pixel and a half to take their outlines.
- [ ] Doorways: glass interior, whirlpool disc, white middle of the TVs, the record, the night arch.
- [ ] `git status public/images/worlds` shows only new files. Look at a preview of all five.

### Task 2: The camera and its timing (`src/crew/world/scene.ts`)

**Produces:** `ENTER = 1.5` (where the ride starts), `INSIDE`, `walk(seconds, pace?) -> travel`, `walkFrom(travel) -> seconds`, `WALK` (seconds), `settled(travel) -> travel`, `alive(travel)`, `lift(travel)`, `door(travel)`, `world(travel)`, `farHole(travel)`, all 0 to 1 but the first five. `opening` and `BURN` go.

- [ ] Tests first in `scene.test.ts`: `walk(0..0.5) = 0`; it never goes back; `walk(WALK) = INSIDE`; `walk(walkFrom(x))` is x; at travel 0 `lift`, `door`, `world`, `alive`, `farHole` are all 0; at `ENTER` all but `farHole` are 1; `alive(0.75) = 0`; `settled` leaves nothing between 0.7 and 1.3.

### Task 3: Drawing it (`art.ts`, `artWorld.ts`, `space.ts`)

**Produces:** `printOf(id)`, `liftOf(id)`; `Moment.gather` (0 to 1).

- [ ] Print quad at depth 1 with its own small program: alpha times `1 - red * lift`, times `1 - green * door`; drawn after what is behind it.
- [ ] Laws read `alive(travel)` instead of `travel / 0.9`; the things past the print appear with `world(travel)`.
- [ ] `gather` below 1: pieces come in on a spiral, the print fades in last.

### Task 4: Moving through it (`WorldCanvas.tsx`, `World.tsx`, `world.css`)

- [ ] Starts at 0; walks when not held; any control takes over; settles when let go; the ride walks at pace 1.5 and carries on without slowing.
- [ ] The slider covers 0 to `JOURNEY`; a third place, "In front of the art".
- [ ] No tunnel from a piece's page; the plain print stands in while loading, in the same place.
- [ ] Reduced motion: 0, then `INSIDE` with a fade.

### Task 5: Proof

- [ ] `e2e/crew-site.spec.ts`: starts in front of the art; End and Home go to the hole and back to the art; art to art starts in front of the next one.
- [ ] Frame strips of all five entries at desktop and phone size, looked at by eye.
- [ ] Frame times against the current worlds on the same machine.
- [ ] All unit tests, lint, types and format; then commit, pull request, checks, merge, live check.
