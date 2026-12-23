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

## Phase 2 — presents, snowballs, bells

- **Registry-only extension.** Three new files (`src/objects/present.ts`,
  `snowball.ts`, `bell.ts`) registered in `registry.ts`; the main loop was
  not touched, per the docs rule that adding a type must not edit `game.ts`.
- **Variant encoding.** All types use `variant = colourBagIndex * 3 +
  pattern(0..2)` from the spawn site; each def decodes it its own way —
  present: wrap colour from the six-colour bauble palette + ribbon style
  (`variant % 3`), snowball: one of three white tints, bell: one of three
  golds. Keeps the shared `nextColor()` bag working for every type.
- **Weights.** Bauble 2, present 2, snowball 1, bell 1 — "baubles and
  presents twice as likely as the others". Unit-tested by spawn counts
  (3 seeds × 200 untyped spawns) and by the def weights directly.
- **Pop behaviours.** Present: confetti (`CONFIG.present.paperCount = 14`)
  plus a toy jump — teddy, car, rocket or duck by `variant % 4`, drawn in
  the sticker style in `fx.drawToy`. Snowball: a splat that slides and
  fades (fx) plus a falling-noise sound. Bell: no particles of its own —
  it rings (audio) and shoves everything within
  `r * CONFIG.bell.pushRadiusMult (2.6)` with `pushStrength 430`, via
  `game.pushNearby`.
- **Audio.** Bell ring is one claimed voice with three sine partials
  (`bellBase 1180 Hz`, ratios 1 / 2.76 / 5.4, gains 0.3 / 0.15 / 0.075,
  0.8s fade). Snowfall is a loop-free noise burst through a lowpass swept
  2400 → 350 Hz over 0.55s. Both routed from the `popped` event by object
  type, so rules stay out of audio.
- **Screenshot staging gotcha.** `step()` resets `growTimer` to 0 whenever
  the screen is at or above `minVisible`, so pinning the spawn timers at
  staging time is not enough for the pop-frames shot: the pin is wiped
  before the pops empty the screen, and the growers (`growInterval 0.04s`)
  refill it within 300ms. The test now re-pins `growTimer`/`replaceTimer`
  after popping, and clears fx entity arrays (runtime-accessible despite
  TS `private`) so the hand-dismiss pop's toy/confetti can't bleed in.
  Also fixed: `popAt(x, y, r, excludeId)` — the fourth argument excludes,
  so passing the object's own id popped nothing.

## Phase 3 — tree, flying lights, party

- **Tree is a coordinator, not rules or drawing.** `src/tree.ts` listens for
  `popped`, claims a random unlit, unreserved bulb, and asks fx to send a
  light from the pop to the bulb. The bulb lights when the light lands
  (`lightLanded`); at 25 it emits `partyStarted`, runs the party for
  `CONFIG.tree.partySeconds` (8s), then `partyEnded` and the bulbs go out.
  It imports no drawing or audio engine; fx satisfies a structural `TreeFx`
  interface (`sendLight`, `fireworks`).
- **Reserve before send.** `fx.sendLight` calls `onArrive()` synchronously
  when its in-flight cap (30) is full, so the bulb is added to the reserved
  set before the call, never after.
- **Party burst lives in game.ts.** `game.ts` listens for `partyStarted`
  and spawns up to `CONFIG.tree.partyObjects` (18) growers on a 6-column
  grid in the top half, so the tree module never touches the rules layer.
- **Tune scheduling respects the voice cap.** Scheduling all 32 tune steps
  at once would claim ~70 voices against `voiceCap` 30 and starve pop
  sounds, so `audio.ts` schedules with a 1.2s lookahead on a 250ms tick.
  Melody is Jingle Bells' opening phrase in triangle waves with a sine bass
  and a noise shaker; all frequencies and gains live in `config.ts`.
- **Scene crossfade.** `Renderer.crossfadeToNext()` caches the previous
  background, swaps scene and fades over `CONFIG.render.sceneFadeSeconds`
  (1.2s). `main.ts` wires `partyEnded` → crossfade → `sceneChanged`. With
  one scene today this is a fade back to the same scene; phase 5 adds more.
- **Party time is sim time.** `tree.step(dt)` drives the party clock, so a
  hidden tab (rAF stopped) pauses the party instead of skipping it; unit
  test "pauses when not stepped" pins this.
- **Flash safety.** Fireworks fire at `partyFireworkEvery` (0.5s → two per
  second) at random spots inside `CONFIG.tree.fireworkArea` (upper sky),
  on top of fx's cap of 4 concurrent bursts — inside the "max 3 bright
  flashes/sec in one place" rule because the spots spread.
- **Rotation mid-party.** `renderer.resize()` now also calls
  `tree.resize()`, which relayouts the 25 bulbs; the party keeps running.
  E2E rotates every viewport mid-party and asserts no page errors.

## Phase status

- Phase 1: complete. Typecheck clean, 35 unit tests, 13 e2e tests,
  production build OK. Tagged `phase-1-baubles`, review fixes tagged
  `step-1b`.
- Phase 2: complete. Typecheck clean, 40 unit tests, 15 e2e tests,
  production build OK (41.5 kB JS). Tagged `phase-2-objects`.
- Phase 3: complete. Typecheck clean, 43 unit tests, 19 e2e tests,
  production build OK (48.9 kB JS). Tagged `phase-3-tree-party`.