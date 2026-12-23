# Phase 1 — Baubles only

Goal: popping plain baubles must feel great before anything else is added.
Full input, pop feedback, particles, sound and combo, built on the core
architecture.

## Scope
- Project setup: Vite, strict TypeScript, Canvas 2D, Vitest, Playwright.
  No game engine. No runtime network requests.
- Architecture foundations that every later phase reuses:
  - Object registry: each type is one file with its weight, `draw()` and
    `onPop()`. Adding a type must not mean editing the main loop.
  - Rules emit events (`popped`, `lightLanded`, `partyStarted` — the last
    two can be declared now, fired later). Audio, particles and tree listen.
    Rules never import drawing or audio.
  - Fixed 60Hz simulation step, separate from drawing, with capped
    catch-up.
  - Seeded random generator, so tests can be replayed.
  - Queue chain reactions, never pop recursively. Popping an object that is
    already gone does nothing.
  - Pool particles and cap them at 400. Cap every other effect.
  - `window.__game` (state, step, seed, spawn) in test builds only.
- Bauble object type: six bright colours with stripes, dots or a star.
  Bursts into shards and sparkles on pop.
- Spawning and feel (all values in `config.ts`):
  - Object radius: 15.5% of the short screen side, clamped to 46–74 CSS px.
  - Touch radius: 1.3x the object radius.
  - Rise: one screen height in about 7.5s, varied by up to 20% per object,
    with a slow side-to-side sway. Escaping off the top has no consequence.
  - Number on screen: width x height / 40000, clamped to 8–14.
  - Replacements rise from the bottom, one every 0.22s. If fewer than 6 are
    visible, grow new ones in on screen instead, one every 0.04s. Try 9
    random positions and use the emptiest.
  - Overlapping objects gently push apart. All wobble and squash slightly.
  - Start with a full screen of objects.
- Input:
  - Pop on pointerdown, never on release.
  - A tap pops only the closest object. A swipe pops everything along the
    line between the last two finger positions.
  - Track each finger by pointerId. A resting palm must never block others.
  - The very first touch pops the nearest object, wherever he taps.
  - Empty sky gives a small star burst, a ring and a soft high tinkle.
  - Before the first touch, and after 5s without one, an animated hand taps
    on a real object.
  - Block scrolling, zooming, text selection and long-press menus.
- Pop feedback, all starting in the same frame:
  - Remove the object. Expanding, fading ring plus 15–25 particles that
    shoot out fast, slow down, then fall.
  - Bounce the screen by up to 4px for 0.2s.
  - Pop sound plus one musical note. Each pop within 1.5s of the last
    climbs a C major pentatonic scale. After a combo of 5, extra sparkles.
- Sound (Web Audio, all synthesised):
  - Pop: sine sliding 900→170Hz over 0.09s, plus a 0.05s burst of filtered
    noise. Vary pitch by about 10%. Note: soft triangle wave, 0.3s. Tinkle
    for empty sky: soft and high.
  - Create or resume audio on pointerdown AND touchend. Resume after calls,
    locking or switching apps. Set `navigator.audioSession.type =
    'playback'` where supported.
  - Quiet master volume, then a limiter. Cap at 30 voices. Give low sounds
    some higher harmonics. The game must work normally if audio fails.
- Art: everything drawn in code, original designs. Rounded sticker style:
  bright flat colours, thick dark purple outline (#33204a, about 5% of
  object width), one white highlight, simple shading. Faces: two oval eyes
  with a white glint, pink cheeks, a small smile. Cache object art as
  sprites.
- Background: softer and darker than the objects — gentle falling snow, a
  moon and hills. Fill the screen in both orientations. Draw each
  background once per resize.
- Cap device pixel ratio at 2. If average frame time stays above 20ms for
  2s, halve new particles. Never reduce objects or slow the touch response.
- Safety: no strobing or full-screen flashes; never more than 3 bright
  flashes a second in one place. `prefers-reduced-motion`: no screen
  bounce, no falling snow.

## Tests to add at this phase
At 390x844, 844x390 and 320x568:
- pops happen on touch down, before release
- a fast swipe pops several, and three fingers work together
- never fewer than 6 objects for longer than 0.5s

## Done when
Type checking, all tests and the build pass. Screenshot a bauble burst.
Commit and tag this step.