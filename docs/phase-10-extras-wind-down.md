# Phase 10 — Extra: the wind-down moment

Extras only if everything above passes. One commit.

## Scope
- After every third party: 20s of slower objects, softer sounds and a
  yawning moon — an easy moment for a parent to stop the game.
- He can still pop throughout; nothing is locked, skipped or paused
  (standing rule 3).
- Softer sounds: lower volume and gentler timbres for the window; the game
  must still work normally if audio fails.
- Visuals: slower rise speed, a yawning moon in the background (sticker
  style). No text or timers explaining it.

## Tests to add at this phase
- after the third party, objects rise slower for ~20s and popping still
  works
- the window does not start early (only every third party)

## Done when
Type checking, all tests and the build pass. Screenshot the yawning moon in
/screenshots. Commit and tag. Then write the final README and NOTES.md
(see docs/README.md "Final deliverables").