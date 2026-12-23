# Christmas Pop

Build a phone game from scratch for a 4-year-old who can't read. Christmas
things float up a night sky and he pops them. The fun is the pop itself:
instant, juicy and a bit different every time.

I'm asleep, so don't ask questions. Pick the simplest option, note it in
NOTES.md and continue. Don't add features that aren't listed.

## Rules that beat everything else
1. Every touch does something fun within 50ms, even on empty sky.
2. There are always things to pop: never fewer than 6 for longer than 0.5s.
3. Nothing ever stops him tapping: no start screen, cutscenes, pauses or
   locked input.
4. No text, menus, scores, visible timers, failure, sad sounds, ads, links or
   tracking.

## Feel (keep every value in one config.ts)
- Object radius: 15.5% of the short screen side, clamped to 46-74 CSS px.
- Touch radius: 1.3x the object radius. Small fingers miss.
- Rise: one screen height in about 7.5s, varied by up to 20% per object, with
  a slow side-to-side sway. Escaping off the top has no consequence.
- Number on screen: width x height / 40000, clamped to 8-14.
- Replacements rise from the bottom, one every 0.22s. If fewer than 6 are
  visible, grow new ones in on screen instead, one every 0.04s. Try 9 random
  positions and use the emptiest.
- Overlapping objects gently push apart. All wobble and squash slightly.
- Start with a full screen of objects.

## Input
- Pop on pointerdown, never on release.
- A tap pops only the closest object. A swipe pops everything along the line
  between the last two finger positions, so fast swipes don't miss.
- Track each finger by pointerId. A resting palm must never block others.
- The very first touch pops the nearest object, wherever he taps.
- Empty sky gives a small star burst, a ring and a soft high tinkle.
- Before the first touch, and after 5s without one, an animated hand taps on
  a real object.
- Block scrolling, zooming, text selection and long-press menus.

## Every pop, all starting in the same frame
- Remove the object. Show an expanding, fading ring and 15-25 particles that
  shoot out fast, slow down, then fall.
- Bounce the screen by up to 4px for 0.2s.
- Play the pop sound plus one musical note. Each pop within 1.5s of the last
  climbs a C major pentatonic scale, so any sequence sounds good. After a
  combo of 5, add extra sparkles.
- Send a glowing light to the tree. It arrives in 0.55s, lights a bulb, and
  makes the tree bounce.

## Things to pop
Common (80%), with baubles and presents twice as likely as the others:
- Bauble: six bright colours with stripes, dots or a star. Bursts into shards
  and sparkles.
- Present: paper flies off, and a teddy, car, rocket or duck jumps out,
  bounces once at the bottom and falls away.
- Snowball with a smiley face: leaves a splat that slides down for 1.3s.
- Bell: rings, and pushes nearby objects away.
Special (20%): at most two on screen, never the same one twice in a row, and
none until he has popped three things:
- Sprout with a smiley face: farts around the screen for 1.6s like a loose
  balloon, leaving green puffs, bouncing off edges and popping what it hits.
- Cracker: bang, lots of paper confetti, and it pops nearby objects.
- Gingerbread man: giggles and splits into three small ones that fly apart.
  They can't be popped for 0.22s, so one swipe doesn't waste the surprise.
- Smiling gold star: pops everything visible, nearest first.
Stagger chain reactions by 0.07s so each pop is seen and heard.

## Tree and party
- A tree with 25 unlit bulbs stands at the bottom centre, about a third of the
  screen height. Draw it behind the objects. It never blocks touches.
- 25 lights start an 8s party: the tree dances, its star spins, fireworks go
  off every 0.5s, Jingle Bells plays, and up to 18 objects appear. Spread them
  out so they don't pile up and hide the tree. He keeps popping throughout.
- Afterwards the bulbs go out, and the scene and tree colour crossfade to the
  next: snowy village with a green tree, North Pole with northern lights and a
  pink tree, purple starry sky with clouds and a blue tree. Then repeat.

## Art
- Draw everything in code. Original designs only.
- Rounded sticker style: bright flat colours, a thick dark purple outline
  (#33204a, about 5% of object width), one white highlight, simple shading.
- Faces: two oval eyes with a white glint, pink cheeks, a small smile.
- Backgrounds are softer and darker than the objects, so objects stand out.
- Gentle falling snow, a moon and hills. Fill the screen in both orientations.

## Sound (Web Audio, all synthesised)
- Pop: sine sliding 900 to 170Hz over 0.09s, plus a 0.05s burst of filtered
  noise. Vary the pitch by about 10%. Note: soft triangle wave, 0.3s.
- Fart: sawtooth wandering between 65 and 210Hz for 1.6s, with its pitch
  fluttered by a square wave slowing from 30 to 14Hz, low-passed at 1200Hz.
- Bell: sines at 1180Hz and at 2.76x and 5.4x that, each quieter, 0.8s fade.
- Snowball: falling noise. Cracker: noise bang plus a falling square wave.
  Gingerbread man: five quick alternating high chirps.
- Party tune in 32 equal steps over 8s, "-" is a rest:
  E E E - E E E - E G C D E - - - F F F F F E E E E D D E D - G -
  Add a simple bass note on every second step and a light shaker.
- Create or resume audio on pointerdown AND touchend, as phones may refuse the
  first. Resume after calls, locking or switching apps.
- Where supported, set navigator.audioSession.type = 'playback' so an iPhone's
  silent switch doesn't mute it.
- Quiet master volume, then a limiter. Cap at 30 voices. Give low sounds some
  higher harmonics, as phone speakers can't play deep bass.
- The game must work normally if audio fails.

## Architecture
- Vite, strict TypeScript, Canvas 2D, Vitest, Playwright. No game engine.
  No runtime network requests.
- Object registry: each type is one file with its weight, draw() and onPop().
  Adding a type must not mean editing the main loop.
- Rules emit events (popped, lightLanded, partyStarted). Audio, particles and
  tree listen. Rules never import drawing or audio.
- Fixed 60Hz simulation step, separate from drawing, with capped catch-up.
- Seeded random generator, so tests can be replayed.
- Queue chain reactions, never pop recursively. Popping an object that is
  already gone does nothing.
- Pool particles and cap them at 400. Cap every other effect. Cache object art
  as sprites, and draw each background once per resize.
- Cap device pixel ratio at 2. If average frame time stays above 20ms for 2s,
  halve new particles. Never reduce objects or slow the touch response.
- Rotating the phone must keep all progress.

## Safety and comfort
- No strobing or full-screen flashes. Never more than 3 bright flashes a
  second in one place.
- With prefers-reduced-motion: no screen bounce, no falling snow.
- Never pressure him to continue: no streaks, daily rewards or "come back".

## Build order (test, commit and tag each step)
1. Baubles only, with the full input, pop, particles, sound and combo. Popping
   plain baubles must feel great before you add anything else.
2. Present, snowball and bell.
3. Tree, flying lights and party.
4. The four specials.
5. The three scenes.
6. Offline PWA with icons, plus a performance pass.
Extras, only if everything above passes, one commit each:
7. Tapping a flying sprout gives another fart and a speed boost, three at most.
8. Snowman (first tap knocks his hat off, second bursts him into snowballs)
   and penguin (slides across on its tummy, popping what it hits).
9. Every 30-45s Santa's sleigh crosses the top. Each tap drops three presents.
10. After every third party, 20s of slower objects, softer sounds and a
    yawning moon, to give a parent an easy moment to stop. He can still pop.

## Tests
Touch tests at 390x844, 844x390 and 320x568. Add each at the step where its
feature exists:
- pops happen on touch down, before release
- a fast swipe pops several, and three fingers work together
- pops still work with a palm held down and during the party
- each object does what its description says
- never fewer than 6 objects for longer than 0.5s, even after a star
- 25 lights start a party, and the scene changes afterwards
- rotating or hiding the app mid-party breaks nothing
- 10 simulated minutes of random tapping with 5 seeds: no errors, no stuck
  objects, and every list stays under its cap
- the production build loads and plays offline
Expose window.__game (state, step, seed, spawn) in test builds only. Save
screenshots of every object, scene and party in /screenshots.

After every step, run type checking, all tests and the build. Never delete,
skip or weaken a test to make it pass. After three failed attempts, log it in
NOTES.md and return to the last passing tag. Move on only if later steps don't
depend on it.

## Finish
Work only in this folder. Do not push or deploy. Write a README with commands
to install, test, build and open it on a phone over Wi-Fi. End NOTES.md with
what works, what doesn't, the last passing tag, and what I should check by
hand.