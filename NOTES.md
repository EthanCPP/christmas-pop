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

## Step 1b — review fixes (Ethan, 2026-12-23)

- **Crescent shading.** The dark oval behind the face is gone; baubles are
  clipped to the circle and get a crescent along the lower-right edge, 15%
  darker than the base colour. The crescent band sits outside the face area,
  so it never touches eyes, cheeks or mouth.
- **Sky contrast.** Gradient `#17235a` (top) → `#3a51a8` (middle) →
  `#8f9be0` (horizon); outline/cap/loop stay `#33204a` and read clearly
  against the lightened sky.
- **Hint hand.** Redrawn as a white cartoon glove (thick outline, one long
  finger, rounded fist, red cuff), about one bauble tall. It now tracks its
  target live (`hand.ts` re-reads the object's x/y each step while moving or
  tapping), so the fingertip stays on the bauble centre as it rises; targets
  are only picked from the mid-band of the screen so the hand never chases an
  object off the top edge.
- **Overlap bound (≤10% of a diameter outside the 0.3s spawn grace).** The
  first implementation applied one positional correction per pair per step
  (`pushCorrect: 0.6`), which failed a stress test at 37% overlap: two
  replacements spawning near the bottom exit the grace deep-overlapped, and a
  single sweep also can't fix chains — correcting pair B–C shoves B into a
  pair A–B that was already processed. Fix in `game.ts pushApart`: the
  velocity kick stays once per pair per step, but positional correction now
  relaxes over up to `CONFIG.object.pushPasses` (6) sweeps with
  `pushCorrect: 0.8`, repeating until no pair needs correction. Covered by
  `tests/unit/game.test.ts` "every pair respects the overlap bound in all
  three viewports" (600 steps × 3 viewports, every pair every step, +0.02
  slack for sway drift between corrections).
- **Edges.** The edge clamp keeps `r * 1.15 * growScale` clear of each side,
  so sway, wobble and outline stay on screen; stress-tested at 320×568.
- **Burst.** 20–25 shards, 8–16px, in the bauble colour mixed with white and
  gold; fully opaque for the first 60% of life then linear fade; ring starts
  thick (lineWidth 13) and thins to 4. Shard travel ≥ 1.5× the largest
  diameter (222px): with drag D=2.6 and no shard gravity, travel =
  v0(1−e^(−DL))/D, worst case (v0=760, L=0.6s) ≈ 231px, so `shardSpeed`
  was raised to [760, 1150].
- **Colour bag.** `nextColor()` draws from a shuffled bag of all six colours
  refilled when empty (two unit tests: first six distinct, second six
  distinct, and not the ordered sequence).
- **Screenshot technique.** The pop frames at 0/80/200/400ms use an in-page
  rAF recorder (`__startPopRecorder` in the e2e spec) so marks are
  frame-exact; the variant grid is staged by clearing `state.objects` and
  spawning the nine GRID_VARIANTS without stepping, then waiting 120ms —
  stepping would let the replacement timer add stray baubles.

## Phase status

- Phase 1: complete. Typecheck clean, 35 unit tests, 13 e2e tests,
  production build OK. Tagged `phase-1-baubles`, review fixes tagged
  `step-1b`.