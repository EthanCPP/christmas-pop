# NOTES.md — build notes for Christmas Pop

Decisions and surprises, recorded as the build moves through the phases in
plan.md. This file ends (when the build is finished) with what works, what
doesn't, the last passing tag, and what to check by hand.

## Phase 1 — baubles

- **Faces on baubles.** Every bauble gets a simple face (two eyes, a smile,
  blush cheeks) drawn inside its cached sprite. A four-year-old who can't read
  should see living characters, not ornaments.
- **Combo sparkle strictly after 5.** `CONFIG.pop.comboSparkleAfter = 5`;
  extra sparkles only while the combo count is past 5, so early taps stay
  calm and the reward builds.
- **Sprite cache padding.** Each object is drawn once to an offscreen canvas
  of `2 * ceil(r * 1.45)` px, centred. The 1.45× radius margin covers cap,
  shine and glow so nothing clips. Cache key includes type, radius, variant
  and DPR; DPR is capped at 2.
- **Test hook gating.** `window.__game` is exposed only when
  `import.meta.env.DEV || import.meta.env.MODE === 'test'` (src/main.ts:98).
  Verified: the string `__game` appears 0 times in the production bundle.
- **Hint-hand semantics.** The hint hand taps by itself when idle. Its tap
  counts as a pop but does not set `lastTouchTime` / `hadRealTouch`, so the
  hand keeps offering itself until the child really touches; the first real
  touch retires it for good.
- **Vitest globals workaround (suspected upstream bug).** On this machine
  (vitest 5.1.2 + vite 8.4.5 + node 26) test files that do
  `import { describe } from 'vitest'` die during collection with
  `TypeError: Cannot read properties of undefined (reading 'config')`.
  Reading the vitest dist showed two vitest runtime instances: the collect
  runner sets a module-level `runner` in one instance, but the `describe` the
  test file imports comes from the other, where `runner` is undefined.
  Tried and failed: `pool: 'forks'`, `pool: 'threads'`, dropping the test
  config, and vitest 5.2.0-beta.3 (reverted). Fix in use: `globals: true` in
  the test block of vite.config.ts, no vitest imports in test files, and
  `vitest/globals` in tsconfig `types`. This is a workaround, not a fix —
  revisit after a vitest/vite upgrade.
- **E2E pointer synthesis.** Playwright's `touchscreen` can't easily do
  simultaneous multi-touch or a held palm, so e2e tests dispatch synthetic
  `PointerEvent`s (pointerType `touch`, pointerIds tracked per finger)
  straight at the canvas. The input layer only consumes PointerEvents, so the
  real code path is exercised. True multi-touch on a real phone still needs a
  hand check (listed at the end of this file).

## Phase status

- Phase 1: complete. Typecheck clean, 30 unit tests, 11 e2e tests,
  production build OK. Tagged `phase-1-baubles`.