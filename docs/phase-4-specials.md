# Phase 4 — The four specials

Goal: rare objects with chain reactions and big surprises.

## Scope
- Special spawn rules: 20% of spawns, at most two on screen, never the same
  one twice in a row, and none until he has popped three things.
- Four special object types (registry files, no main-loop edits):
  - **Sprout** with a smiley face: farts around the screen for 1.6s like a
    loose balloon, leaving green puffs, bouncing off edges and popping what
    it hits. Sound: sawtooth wandering between 65 and 210Hz for 1.6s, pitch
    fluttered by a square wave slowing from 30 to 14Hz, low-passed at
    1200Hz.
  - **Cracker**: bang, lots of paper confetti, and it pops nearby objects.
    Sound: noise bang plus a falling square wave.
  - **Gingerbread man**: giggles and splits into three small ones that fly
    apart. They can't be popped for 0.22s, so one swipe doesn't waste the
    surprise. Sound: five quick alternating high chirps.
  - **Smiling gold star**: pops everything visible, nearest first.
- Chain reactions: stagger by 0.07s so each pop is seen and heard. Use the
  existing queue (never pop recursively; popping an already-gone object does
  nothing).
- Art in the sticker style; green puffs, confetti pieces, small gingerbread
  children, a gold star with the standard face.

## Tests to add at this phase
At 390x844, 844x390 and 320x568:
- each special does what its description says (sprout floats and pops
  things it hits; cracker pops nearby; gingerbread splits into three
  unpoppable-then-poppable ones; star pops everything nearest first)
- never fewer than 6 objects for longer than 0.5s, even after a star

## Done when
Type checking, all tests and the build pass. Screenshot every special in
/screenshots. Commit and tag this step.