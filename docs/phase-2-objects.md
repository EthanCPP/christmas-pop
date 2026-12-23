# Phase 2 — Present, snowball and bell

Goal: add the remaining common object types to the bauble-only core.

## Scope
- Weighted spawn mix: common types at 80%, with baubles and presents twice
  as likely as the others.
- Three new object types, each one registry file (weight, `draw()`,
  `onPop()`), no main-loop edits:
  - **Present**: paper flies off, and a teddy, car, rocket or duck jumps
    out, bounces once at the bottom and falls away.
  - **Snowball** with a smiley face: leaves a splat that slides down for
    1.3s. Sound: falling noise.
  - **Bell**: rings, and pushes nearby objects away. Sound: sines at
    1180Hz and at 2.76x and 5.4x that, each quieter, 0.8s fade.
- Art in the established sticker style (see phase 1): present wrapping
  paper, simple toy shapes, smiley snowball, bell with a face.
- Reuse from phase 1: pop feedback (ring, particles, screen bounce), the
  pentatonic combo, particle caps, event queueing for chain reactions.

## Tests to add at this phase
At 390x844, 844x390 and 320x568:
- each object does what its description says (present toy jump, snowball
  splat, bell pushes nearby objects away)

## Done when
Type checking, all tests and the build pass. Screenshot every object in
/screenshots. Commit and tag this step.