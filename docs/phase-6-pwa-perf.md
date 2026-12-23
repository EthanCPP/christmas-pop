# Phase 6 — Offline PWA with icons, plus a performance pass

Goal: it works on a phone with no network, and stays smooth.

## Scope
- Offline PWA: service worker, manifest, icons. No runtime network requests
  beyond the app's own assets. The production build loads and plays offline.
- Icons in the sticker style (a bauble or the tree works well).
- Performance pass:
  - Verify device pixel ratio is capped at 2.
  - Verify the adaptive particle rule: if average frame time stays above
    20ms for 2s, halve new particles. Never reduce objects or slow the
    touch response.
  - Verify particle cap of 400, all other effect caps, sprite caching and
    background caching per resize.
  - Profile a party (fireworks, up to 18 objects, many particles) on a
    simulated mid-range device and fix what's slow.
- Stress test: 10 simulated minutes of random tapping with 5 seeds — no
  errors, no stuck objects, and every list stays under its cap.

## Tests to add at this phase
- pops still work with a palm held down (add if not covered by phase 1's
  multi-finger test)
- the 10-minute, 5-seed random tapping stress test
- the production build loads and plays offline (Playwright against the
  built output with network offline)

## Done when
Type checking, all tests and the build pass. Commit and tag this step.