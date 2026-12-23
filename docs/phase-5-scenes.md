# Phase 5 — The three scenes

Goal: after each party the world crossfades to a new scene, then repeats.

## Scope
- Three scenes in rotation (the crossfade machinery exists from phase 3):
  1. Snowy village with a green tree (the phase 1–3 look, if not already)
  2. North Pole with northern lights and a pink tree
  3. Purple starry sky with clouds and a blue tree
- Each scene: background drawn once per resize (cached), softer and darker
  than the objects so they stand out, fills the screen in both orientations.
- Tree colour per scene; the tree itself is unchanged.
- Crossfade the scene and tree colour after the party ends.
- Gentle falling snow where appropriate (and off under
  `prefers-reduced-motion`, per phase 1).

## Tests to add at this phase
At 390x844, 844x390 and 320x568:
- 25 lights start a party, and the scene changes afterwards (extend the
  phase 3 test to check the next scene in rotation, and that it repeats
  after three parties)

## Done when
Type checking, all tests and the build pass. Screenshot all three scenes
(in both orientations) in /screenshots. Commit and tag this step.