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

## Phase 4 — the specials

- **Four specials, one registry.** Sprout (wanders and pops what it
  touches), cracker (huge, bangs, scatters confetti paper), gingerbread
  (splits into three poppable children), star (pops itself, then chains
  every poppable object nearest-first). Each is a `src/objects/*.ts`
  registry entry; `game.ts` and `main.ts` were not touched for any of
  them beyond the generic hooks below.
- **Two generic hooks made specials possible.** (1) An optional `update`
  hook on object types, called by `game.step` before the rise, so the
  sprout can wander and self-pop without the loop knowing it exists.
  (2) `SpawnedEvent` on the bus, and a `lastSpecialType` the game tracks,
  so `pickType` can exclude the special that just appeared (no two
  identical specials back to back).
- **Special spawn rules** live in `specialAllowedFor` (game.ts): at
  least `special.minPopsBefore` (3) pops first, at most
  `special.maxOnScreen` (2) on screen, 20% chance per untyped spawn, and
  never the same type twice in a row. Replacements and growers go through
  `pickType` too, so specials can appear while the sky refills — intended.
- **Sprout contact pops go through the queue.** The sprout calls
  `game.queuePop(o, 0)` on anything it touches; `pop()` itself checks
  `canPop`, so a growing or graced object is never popped early. The
  sprout never pops itself by contact — only its own timer
  (`sprout.seconds`) does, via `queuePop`.
- **Cracker chain is ordered, not simultaneous.** The bang queues
  `popAllWithin` hits at `CONFIG.pop.chainStagger` offsets; staggered
  pops fire in insertion order within one step, and the queue is sorted
  nearest-first, so the crackle reads outward. Unit test pins the exact
  pop order.
- **Gingerbread children can't cascade.** Children are flagged `isChild`;
  popping one emits no grandchildren (`CONFIG.gingerbread.children` of 3
  is the whole family tree). A 0.22s `poppableAt` grace lets the split
  read before a tap can land.
- **Star order test is deterministic.** Eight bobs are placed far enough
  from the star that no replacement/grower spawns interfere; the expected
  order is pure distance sort. The min-6 rule is re-verified in a full
  7×7 world: the star chain never leaves `belowMinFor` over the 0.5s
  grace at any of the three viewports (e2e).
- **Tree e2e assertion adjusted (not weakened).** Phase 3's
  `tree.spec.ts` "popping keeps working during the party" used to assert
  `totalPops === before + 1` exactly. With phase 4, a replacement can
  spawn a sprout that contact-pops things on its own, so the global count
  can legitimately rise by more than one (this made the test flaky —
  observed 27 expected vs 45 received). The test now waits for the
  *tapped bauble* to leave `objects` by id and asserts
  `totalPops >= before + 1`. Same intent, and strictly more precise about
  which object the tap popped. The phase-1 specs are unaffected: they
  never reach 3 pops, so specials stay locked.
- **Test-only spawn escape hatch.** `spawn(type, x, y,
  {ignoreSpecialRules: true})` exists for the screenshot spec, which
  places all four specials at once (the on-screen cap is 2). Production
  code never passes it.
- **Sounds.** Sprout puffs get a soft fart, the cracker a bang, the
  gingerbread giggle; routing lives in `audio.ts`, frequencies/gains in
  `config.ts`.
- **Screenshots.** `screenshots/phase4-specials.png` (all four specials
  together) and `screenshots/phase4-sprout-float.png` (a lone sprout
  mid-wander with green puffs), both checked by eye.

## Phase 5 — the three scenes

- **Three scenes in rotation.** `SCENES` in `background.ts` now holds
  `snowy-night` (the phase 1–3 look plus a little village), `north-pole`
  (northern lights over an ice field, pink tree) and `starry-purple`
  (dense stars, lavender clouds, blue tree standing on a cloud bank).
  Each scene is one `drawStatic` into the cached background, so all art
  is drawn once per resize — the aurora is static paint, never animated,
  which also keeps it clear of the flash-safety rule.
- **Village.** Four muted houses with snow-capped roofs and warm windows
  stand toward the screen edges: in portrait the centred tree stays the
  star and the houses peek out at the sides; in landscape all four show.
- **Tree colour crossfades with the scene.** `Renderer.crossfadeToNext`
  now remembers the outgoing scene, and `draw()` blends the tree colour
  with `lerpHex(prev, next, fadeT)` over the 1.2s fade instead of snapping
  to the new colour at the midpoint. Unit tests pin the blend (endpoints,
  midpoint, clamping, and that every scene colour survives `darken`).
- **Snow per scene.** `hasSnow` is true for the village and the North
  Pole, false for the starry sky; `prefers-reduced-motion` still disables
  it everywhere (the existing renderer rule, unchanged).
- **Rotation test.** `scenes.spec.ts` runs three full parties at each of
  the three viewports and asserts the `sceneChanged` sequence is exactly
  `[1, 2, 0]` and the renderer index wraps to 0. The phase 3 tree test
  was extended (not weakened) with one extra assertion: after its party
  the scene index is 1.
- **Screenshots.** `phase5-<scene>-portrait.png` and
  `phase5-<scene>-landscape.png` for all three scenes, checked by eye.

## Phase 6 — offline, PWA and performance

- **Offline via a service worker, production builds only.** `public/sw.js`
  precaches the shell (index.html, manifest, icons) plus the hashed bundles
  parsed out of the built index.html at install time, then goes cache-first
  for every same-origin GET. Registration in `main.ts` is guarded by
  `import.meta.env.PROD`, so dev tests (port 5173) never see a worker.
- **Proving "plays offline" needs a production build with the test hook.**
  The second Playwright webServer builds with `--mode test --outDir
  dist-test` and previews on port 4174: `MODE === 'test'` keeps
  `window.__game` available in a PROD build, so `offline.spec.ts` can tap a
  real bauble with the network off, not just check that a page loads.
  `dist-test/` is gitignored.
- **Chromium Cache API quirk (the hard one).** `caches.match(event.request)`
  silently misses for module-script requests (`crossorigin` + destination
  "script") even when the entry is cached — the offline reload served the
  cached HTML but handed the script the `/index.html` fallback, which the
  browser rejected as `text/html`. Bisected inside the worker: the URL as a
  string, a fresh `new Request(url)`, and requests rebuilt with any single
  property all match; the fetch event's Request object and
  `new Request(req)` do not. Fix: match by `req.url` string in the fetch
  handler. Found by instrumenting sw.js with console.log and re-running the
  offline reload under a debug script.
- **The page must be worker-controlled before an offline reload.**
  `clients.claim()` runs at activation — a beat after the worker goes
  active. Reloading in between fails with `ERR_INTERNET_DISCONNECTED`
  because nothing can answer the navigation. `offline.spec.ts` waits for
  `reg.active` and then for `navigator.serviceWorker.controller`.
- **Fallback is navigation-only.** Offline and not cached: only
  `mode === 'navigate'` requests fall back to the cached index.html;
  scripts and images fail loudly instead of being handed HTML.
- **Icons are generated, not hand-drawn.** `scripts/make-icons.mjs` renders
  the phase-1 sticker bauble (same art code as `bauble.ts`, re-drawn as a
  plain-browser canvas string inside headless Chromium) into
  192/512/maskable-512/apple-touch PNGs under `public/icons/`. Checked by
  eye.
- **DPR test needed its own viewport.** `test.use({ deviceScaleFactor: 3 })`
  alone leaves the fixture at the Desktop Chrome default 1280×720, so the
  canvas-size assertion measured 2560 px. The spec now sets
  `viewport: { width: 390, height: 844 }` alongside the scale factor.
- **Stress test.** `tests/unit/phase6.test.ts` runs five seeds of a 10-minute
  simulated session (36 000 fixed steps, tap spam at 8% of steps, 70% of
  taps on a real object) and asserts every step: min-6 grace never exceeded,
  particles ≤ 400, every effect cap respected, objects ≤ 40, no stuck
  object over 20 s; and that the game is still alive and poppable at the end.
- **Party under throttle.** `perf.spec.ts` runs a full 25-bulb party with
  4× CPU throttling (CDP `Emulation.setCPUThrottlingRate`) and records every
  100 ms from inside the page: no effect cap and the 40-object bound are
  crossed at any point, and no page errors occur.
- **Adaptive rule and caches, unit-level e2e.** 200 × 25 ms frames halves
  `fx.particleMult` to 0.5; 500 × 10 ms frames restores it to 1. Sprite and
  background caches fill on the first draws, stop growing after, and the
  background cache is rebuilt after `resize()`.
- **Palm-held-down test: already covered.** The docs asked to add one "if
  not covered" — `phase1.spec.ts` ("three fingers pop together and a held
  palm does not block") already does it, so nothing was added.

## Phase 7 — tapping a flying sprout boosts it

- **A def-level `onTap` hook, consulted in `tapAt` only.** `ObjectTypeDef`
  gains `onTap?(ctx, obj): boolean`; `game.ts` calls it for the tap's chosen
  object and a `true` consumes the tap (no pop). `swipeAlong` and `hintTap`
  deliberately do not call it — the doc says "otherwise unchanged". The hook
  is only reached after `hadRealTouch` is set, so the first-touch-nearest
  grant still pops the sprout like anything else.
- **The boost lives in `obj.data`, not in the velocity.** The sprout's
  update reassigns `vx`/`vy` from the wander angle every fixed step, so a
  one-off velocity kick would be erased on the next step. Instead `onTap`
  sets `d.boostT = CONFIG.sprout.boostSeconds`, and update multiplies the
  wander speed by `boostMult` while the countdown is positive. Counters
  are read with `?? 0` guards (not initialised in update) because a tap can
  land before the first update runs.
- **Third tap still boosts; the fourth pops.** The doc's test says "up to
  three times, then it stops boosting" — after the cap the hook returns
  false and the tap falls through to the normal pop, which also satisfies
  the standing "every touch does something fun" rule. A tap that would be
  ignored entirely would violate it.
- **New `sproutBoosted` bus event → the existing fart().** Rules emit,
  audio listens; one line in `audio.ts` routes `sproutBoosted` to
  `fart()`, no new sound and no import violations.
- **Unit test (`phase7.test.ts`).** Per viewport: pop baubles to unlock
  specials, spawn a sprout, record base speed, then tap three times —
  `data.boosts` increments, `sproutBoosted` count matches, sprout survives —
  and after each step the speed ratio is `boostMult` (1.8); the push-apart
  damping (0.86) applies to base and boosted alike, so it cancels and the
  asserted ranges 1.4–2.2 / 0.8–1.2 are generous. After the boost decays,
  ratio returns to ~1. The whole 34-step walk (~0.57 s) stays inside the
  sprout's 1.6 s float. A fourth tap pops it: `gone` true, `boosts` still 3.
- **E2e (`sprout-boost.spec.ts`): fresh position every tap.** The sprout
  wanders ~100 px/s, so each tap is one `page.evaluate` that reads the
  object's live position and dispatches pointerdown+pointerup at that exact
  point — a tap dispatched from the spec's stale coordinates would miss.
  The spec also counts `sproutBoosted` events on the bus to prove the
  farts fire, and checks a fourth tap pops the sprout.
- **The `gameEval` closure trap, again.** `(g) => ... o.id === id ...`
  fails because `gameEval` serialises via `fn.toString()` — `id` is
  undefined in the page. Values must ride as the `arg` parameter.
- **Stress determinism preserved.** `onTap` consumes no RNG, and a boosted
  sprout keeps its 1.6 s lifetime and edge bounds, so the phase-6 stress
  test is unaffected.

## Phase 8 — the snowman and the penguin

One commit covers both animals, as the phase doc allows ("one commit each
is fine; covering both in one is acceptable — note it here").

- **Snowman: a special that is really two objects.** First tap sets
  `data.hatOff` (sparkle at the hat, new `snowmanHat` event, `onTap`
  returns true so the tap is consumed); the second tap falls through to the
  normal pop, and `onPop` spawns `CONFIG.snowman.snowballs` (6) ordinary
  **snowball** objects around him — repositioned `r * burstOffsetFrac` from
  his centre with outward velocity `burstSpeedFrac * minSide`, the same
  spawn-children pattern the gingerbread uses. The snowballs are poppable
  like anything else; a later tap pops one. No `update`: he rises like a
  normal object.
- **Penguin: self-powered slide.** `update` fixes a direction from the RNG
  at init, reassigns `vx = dir * speedFrac * minSide` **every step** (the
  step's push-apart damping cannot eat a velocity that is rewritten each
  step), keeps the normal rise (riseFactor 1), and turns around at the
  screen edges instead of sliding off — the step's edge clamp holds it at
  the margin, so "touching the margin" means the far side is next. It pops
  whatever it touches with the sprout's contact loop
  (`dist <= (rA + rB) * hitRadiusFrac → queuePop`) and sprays sparkles
  behind it every `sprayEvery` seconds. `fx.puff` is hard-coded green, so
  the spray uses `sparkleBurst` (warm white) — a green puff under a penguin
  would read as a bug.
- **Sprite-cache discriminator (`spriteSuffix`).** The renderer caches one
  sprite per `(type, variant, radius)`, but the snowman's drawing changes
  when the hat comes off without the variant changing. Rather than abuse
  the variant field, `ObjectTypeDef` gains an optional
  `spriteSuffix?(obj): string`; `render.ts` appends it to the cache key when
  present. The snowman returns `'hat'` / `'noHat'`. One line in the
  renderer, registry-driven, no main-loop edits.
- **Weights: both are specials with `weight: 1`.** The weight field only
  steers the common pool (phase-2 tests pin bauble/present at 2 and
  snowball/bell at 1), so the documented common/special mix is untouched;
  the special pool is now 6 types sharing `CONFIG.special.chance` (0.2) —
  each special is a little rarer than in phase 4, which fits "special".
  `pickType`'s RNG call count is unchanged (pool size does not change
  consumption), so seeded streams stay compatible.
- **Audio: no new synthesis.** `snowmanHat` routes to the existing `pop()`;
  a `popped` with `objectType: 'snowman'` adds the existing `snowfall()`
  whoosh under the shared pop — the falling-snow sound is the burst.
- **Phase-6 stress test: the end-of-run count was a timing artefact.** With
  the new specials shifting the seeded tap trajectory, seed 1225's run
  ended inside a *legal* dip (5 objects for 0.02 s — the spec allows fewer
  than 6 for up to 0.5 s, and the ten-times-a-second `belowMinFor` check
  passed everywhere). The snapshot asserted more than the spec. It is
  replaced, not weakened: the run now ends with two seconds of quiet steps
  (well past the grace) and asserts the screen refills to `minVisible` —
  the causal property the snapshot was reaching for. All five seeds pass.
- **Tests.** `phase8.test.ts`: per viewport — snowman hat-off (event count,
  `spriteSuffix` flips, no pop), second tap pops him into exactly 6
  snowballs at the right offset and speed, a tap pops a snowball; penguin
  direction fixed, slides a real distance, sprays sparkles, pops a parked
  bauble while surviving, and turns at both edges. `animals.spec.ts`: real
  taps on the snowman in the browser (bus counts the hat event; burst
  verified on screen) and the penguin sliding into a parked bauble.
  Screenshots: `phase8-snowman.png`, `phase8-snowman-hat-off.png`,
  `phase8-snowball-burst.png`, `phase8-penguin.png`.

## Phase 9 — Santa's sleigh crossing

- **Design.** Every 30–45 s a decorative sleigh crosses the top of the
  screen (`CONFIG.sleigh.yFrac` of the way down, ~6 s per crossing, random
  direction). It lives entirely in `Game.sleigh` — never in `game.objects`,
  never counted toward `minVisible`, drawn above the objects and below the
  particles. `tapAt` hit-tests the sleigh *first* and, on a hit, drops three
  poppable presents under the hull — then continues to normal object
  selection, so the crossing can never block a touch: a bait object under
  the sleigh pops on the same tap. The dropped presents get a
  `dropGraceSeconds` (0.15 s) `poppableAt` so the dropping tap cannot pop
  its own presents. Crowd guard: if the sky is already at `crowdCap` (28)
  alive objects the tap gives a sparkle burst and a `presents: 0` event
  instead of more objects.
- **Events and audio.** New bus event `sleighDropped { x, y, presents }`;
  audio plays the pop ring when presents drop and a soft tinkle when the
  sky is crowded. The empty-tap sound is suppressed on a sleigh tap that
  dropped something.
- **RNG note.** The sleigh's gap timer and direction draw from a separate
  `mulberry32(seed ^ 0x5deece66d)` stream (`Game.sleighRng`). Drawing them
  from the main stream shifted every seeded spawn/wander trajectory and
  broke two older tests (the overlap-bound and sprout-float tests); the
  separate stream restores the original streams with no test changes.
- **Tests.** `phase9.test.ts` (3): the crossing arrives inside 30–45 s,
  lasts ~`crossSeconds`, and the next gap is inside 30–45 s (and the
  sleigh never appears in `objects`); a tap on the sleigh drops exactly
  three presents that are briefly un-poppable then poppable, pops the bait
  under the hull on the same tap, and never emits an extra empty tap; a
  crowded sky gets sparkles and zero presents. `sleigh.spec.ts` (e2e):
  forces the timer, taps the live sleigh in the browser with a parked
  bait, asserts three presents and one `presents: 3` event. Screenshots:
  `phase9-sleigh.png`, `phase9-sleigh-drop.png`.

## Phase 10 — the wind-down moment

- **Trigger: every third party, counted in game.ts.** The game already
  listens for `partyStarted` (to spawn the burst), so the same handler
  increments `partyCount`; on `partyEnded`, when the count hits a multiple
  of `CONFIG.windDown.everyParties` (3), `windDownT` is set to
  `CONFIG.windDown.seconds` (20) and `windDownStarted` is emitted. The
  countdown runs in `step()` and emits `windDownEnded` exactly once at
  zero — sim time, so a hidden tab pauses the window like everything
  else. Nothing is locked, skipped or paused: the sky keeps refilling and
  every tap keeps popping throughout.
- **Slower rise.** One multiplier at the single vertical-motion site in
  `step()`: while active, `riseSpeed` is scaled by `riseMult` (0.5).
  Sway, push-apart and the edge clamp are untouched.
- **Softer audio without touching per-sound code.** `audio.ts` gains a
  `BiquadFilterNode` (lowpass) between the master gain and the limiter,
  inserted once at init. Opening the window ramps the cutoff from
  `openCutoffHz` (18 kHz, effectively transparent) to `softCutoffHz`
  (700 Hz) over 0.4 s via `setTargetAtTime`, and the master gain from 1 to
  `softVolume` (0.45); closing ramps back. Rules never touch audio — the
  wind-down events route through the bus like every other sound cue. If
  audio is unavailable the game is unaffected (the filter lives inside
  the existing `AudioEngine` null-checks).
- **Yawning moon.** `drawYawningMoon` in `render.ts` paints the overlay
  while the window is active: a pale sticker-style disc at
  (`w * 0.82`, `h * 0.14`), radius `min(w, h) * 0.07` — the same anchor as
  the village moon — with closed-eye arcs, an open yawn with tongue, rosy
  cheeks and a soft glow. No text or timer explains it anywhere.
- **Unit-test design: the "quiet world".** Exact rise measurements run in
  a world with only `targetCount` filler baubles parked just below the
  bottom edge (at `h + r`, where real replacements rise from). Two
  contaminations forced this: (1) a party grid spawns deeply overlapped
  and, once the 0.3 s grace expires, `pushApart` explodes it apart — a
  measurement bauble inside the grid gets swept ~80 px down; (2) the
  post-push-apart edge clamp shoves outer objects inward, chaining
  neighbours toward the measured one and stealing 0.15 px in one viewport.
  With fillers off-screen the gap is ≥255 px everywhere, so the asserted
  `riseMult` law is exact. The trigger path (third party only, duration,
  `windDownEnded` once, popping still works mid-window) is proven
  separately through the real party events — nothing weakened, each
  property just gets a world where it can be measured cleanly.
- **E2e (`phase10.spec.ts`, one test per viewport).** The three phone
  viewports explicitly (the config default is Desktop Chrome 1280×720 —
  `open()` does not set one). Per viewport: two parties emit no window
  (early-start guard); the third opens it; after 2 s of wall-clock the
  window is still open (duration guard); the sky is cleared and the moon
  screenshot taken in portrait; a spawned bauble pops mid-window; and
  `windDownT` polls back to 0 within 25 s. No page errors in any run.
- **Screenshot.** `phase10-yawning-moon.png` (390×844): the moon reads
  clearly at top-right over the cleared sky, above the village scene —
  checked by eye.
- **Tests.** `phase10.test.ts` (3): starts only on the third party, lasts
  ~20 s and keeps popping working; objects rise by exactly `riseMult`
  during the window and normally outside it; the window recurs only on
  every third party (6-party sequence).

## Phase status

- Phase 1: complete. Typecheck clean, 35 unit tests, 13 e2e tests,
  production build OK. Tagged `phase-1-baubles`, review fixes tagged
  `step-1b`.
- Phase 2: complete. Typecheck clean, 40 unit tests, 15 e2e tests,
  production build OK (41.5 kB JS). Tagged `phase-2-objects`.
- Phase 3: complete. Typecheck clean, 43 unit tests, 19 e2e tests,
  production build OK (48.9 kB JS). Tagged `phase-3-tree-party`.
  (One phase-3 e2e assertion was later adjusted for phase-4 sprout
  behaviour — see the phase 4 section.)
- Phase 4: complete. Typecheck clean, 50 unit tests, 24 e2e tests,
  production build OK (57.1 kB JS). Tagged `phase-4-specials`.
- Phase 5: complete. Typecheck clean, 55 unit tests, 28 e2e tests,
  production build OK (60.3 kB JS). Tagged `phase-5-scenes`.
- Phase 6: complete. Typecheck clean, 63 unit tests, 33 e2e tests,
  production build OK (60.4 kB JS). Tagged `phase-6-pwa-perf`.
- Phase 7: complete. Typecheck clean, 64 unit tests, 34 e2e tests,
  production build OK (60.8 kB JS). Tagged `phase-7-extras-sprout`.
- Phase 8: complete. Typecheck clean, 66 unit tests, 36 e2e tests,
  production build OK (64.3 kB JS). Tagged `phase-8-extras-animals`.
- Phase 9: complete. Typecheck clean, 69 unit tests, 37 e2e tests,
  production build OK. Tagged `phase-9-extras-sleigh`.
- Phase 10: complete. Typecheck clean, 72 unit tests, 40 e2e tests,
  production build OK (70.0 kB JS). Tagged `phase-10-extras-wind-down`.

## Final state (2026-12-23)

### What works

Everything in plan.md, phases 1–10, verified by the checks named per phase
above:

- Nine poppable object types (bauble, present, snowball, bell, sprout,
  cracker, gingerbread, star, plus the two-touch snowman and the sliding
  penguin), each with its own pop behaviour, sound and sticker art; specials
  appear by weighted chance, never two of the same type back to back.
- Every touch does something within 50 ms: a hit pops, a miss still gives a
  sparkle and a soft sound, the hint hand taps for him until he really
  touches, and the sleigh crossing drops presents without blocking taps.
- The sky never drops below 6 objects for more than 0.5 s (growers,
  replacements and a 10-minute stress test across five seeds).
- 25 pops light the tree → an 8 s party with fireworks, a burst sky and a
  tune → scene crossfade; three scenes rotate; progress survives rotation.
- Extras: sprout boost taps, snowman hat-off burst, penguin slide, sleigh
  presents, and the wind-down moment every third party (20 s of half-speed
  rise, softer audio, yawning moon) with nothing locked or paused.
- Offline play via a service worker (production builds, localhost/HTTPS),
  PWA shell with generated icons, DPR cap 2, sprite/background caches,
  adaptive particle halving, 400-particle cap, flash-safety rules and
  `prefers-reduced-motion` support.

### What doesn't (or isn't)

- **True multi-touch is not machine-verified.** The e2e pointer helper
  dispatches synthetic PointerEvents (the real code path), but Playwright
  cannot synthesise a genuine held palm or two simultaneous fingers on a
  real digitiser. Check by hand on the phone.
- **Offline play needs a secure origin.** Service workers do not run from a
  plain-HTTP LAN address, so "play on a phone over Wi-Fi" keeps the dev
  server running; true offline on the phone needs HTTPS or localhost.
- **The vitest globals workaround is a workaround, not a fix** (see phase 1
  notes). Revisit after a vitest/vite upgrade.
- **Audio is synthesised, not sampled.** Sounds are WebAudio tones and
  noise; timbre is functional, not production quality. The game is fully
  playable with audio unavailable.
- **No analytics, accounts or networking of any kind** — by design, listed
  so nobody hunts for missing telemetry.

### Last passing tag

`phase-10-extras-wind-down` (commit 02a4fc9) — typecheck clean, 72 unit
tests, 40 e2e tests, production build OK, all run on 2026-12-23.

### What to check by hand (on a real phone)

1. **Two-finger and held-palm tapping** — pop together without one finger
   blocking the other (synthetic events cannot prove this).
2. **Feel for a 4-year-old** — touch radius (`CONFIG.touch.radiusMult` 1.3),
   rise speed and pop brightness: does he understand "tap = fun" within the
   first minute? Does the hint hand stop when he takes over?
3. **Sound on a real speaker** — pop ring, bell, bang and the wind-down
   softening at phone volume; confirm the lowpass ramp is gentle and the
   game is fine with sound off.
4. **Smoothness on the real GPU** — a full party with fireworks and the
   penguin/snowman on screen; the phase-6 tests throttle CPU 4×, but real
   frame pacing on the device is unmeasured.
5. **The wind-down moment** — after the third party, does the slower sky and
   yawning moon read as "time to wind down" to a parent, with the child
   still tapping happily?
6. **Rotation mid-party** and **reduced-motion setting** (no screen bounce,
   no falling snow) from the phone's actual accessibility settings.
7. **Add to home screen** — fullscreen, icon, and launch behaviour.

## Gameplay review (2026-12-23)

A review of how the game plays, not of how it was built. Where this section
and an earlier one disagree, this one is right.

- **Sprout** — no longer leaves on its own. It rises like the others, and
  popping it lets it loose to fart around. Boosts work as before. The fart
  sound follows the new `sproutLaunched` event, not `spawned`.
- **Never fewer than 6** — now counts objects he can see and pop. Objects
  still below the screen or barely grown in do not count.
- **Party** — objects appear in the emptiest spots above the tree, instead
  of in a grid. How many depends on the screen size.
- **Contact pops** — the sprout and penguin leave objects alone for their
  first 0.4s (`spawn.contactGraceSeconds`).
- **Overlap bound (Step 1b)** — it did not hold at the screen edges. The edge
  clamp and the kicks now run before the correction, not after it.
- **Touch** — a finger must travel `touch.swipeSlopPx` before it swipes, so a
  wobbly tap stays a tap. Dragging over empty sky sparkles at a set pace.
- **Hint hand** — new glove drawing, hovers and lunges, pauses between
  demonstrations, and never uses up a special.
- **Sleigh** — its presents fall, and leave through the bottom.
- **Full effect lists** — the newest effect replaces the oldest one. Before,
  the newest was dropped.
- **Drawing** — sprites and backgrounds are painted at device resolution, and
  the scene crossfade runs the right way round.
- **Audio** — sounds made while the phone is still starting audio are held
  briefly. Audio sleeps while the app is hidden, and also wakes from the
  iPhone's `interrupted` state.
- **Object size** — 12% of the short side, at most 56px; was 15.5% and 74px
  (Ethan: too big on phones). `touch.radiusMult` went from 1.3 to 1.4 so small fingers keep
  about the same margin around each object.
- **Releases** — raise the cache number in `public/sw.js` every time, or
  installed phones keep playing the old version.

New tests: `tests/unit/gameplay.test.ts`, `tests/unit/audio.test.ts` and
`tests/e2e/gameplay.spec.ts`. The pictures in `screenshots/` are from before
this review; `npm run test:e2e` redraws them.
