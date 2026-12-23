# Phase 3 — Tree, flying lights and the party

Goal: the long-term reward loop — every pop sends a light to the tree, and
25 lights trigger the party.

## Scope
- Tree: 25 unlit bulbs, bottom centre, about a third of the screen height.
  Draw it behind the objects. It never blocks touches.
- Flying light on every pop: a glowing light travels to the tree, arrives
  in 0.55s, lights a bulb and makes the tree bounce. Use the `lightLanded`
  event.
- Party when all 25 bulbs are lit, lasting 8s:
  - the tree dances, its star spins
  - fireworks go off every 0.5s
  - Jingle Bells plays (synthesised; see sound spec below)
  - up to 18 objects appear, spread out so they don't pile up and hide the
    tree. He keeps popping throughout.
  - fire the `partyStarted` event.
- After the party the bulbs go out, and the scene and tree colour
  crossfade to the next scene. For this phase the crossfade can cycle back
  to the same scene; the three scenes land in phase 5.
- Sound — party tune in 32 equal steps over 8s, "-" is a rest:
  `E E E - E E E - E G C D E - - - F F F F F E E E E D D E D - G -`
  Add a simple bass note on every second step and a light shaker.
- Safety: fireworks must respect the flash rules (no strobing, never more
  than 3 bright flashes a second in one place). Cap particles and effects
  as before.

## Tests to add at this phase
At 390x844, 844x390 and 320x568:
- 25 lights start a party, and the scene changes afterwards
- pops still work during the party
- rotating or hiding the app mid-party breaks nothing

## Done when
Type checking, all tests and the build pass. Screenshot the tree, a lit
bulb flight and the party in /screenshots. Commit and tag this step.