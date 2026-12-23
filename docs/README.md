# Christmas Pop — Build Plan

Build order and phase details for the game. Each phase has its own doc;
build and test them in order. Every phase is committed and tagged when its
checks pass.

| Phase | Doc | Summary |
|---|---|---|
| 1 | [phase-1-baubles.md](phase-1-baubles.md) | Baubles only — full input, pop, particles, sound, combo |
| 2 | [phase-2-objects.md](phase-2-objects.md) | Present, snowball and bell |
| 3 | [phase-3-tree-party.md](phase-3-tree-party.md) | Tree, flying lights and the party |
| 4 | [phase-4-specials.md](phase-4-specials.md) | The four special objects |
| 5 | [phase-5-scenes.md](phase-5-scenes.md) | The three scenes |
| 6 | [phase-6-pwa-perf.md](phase-6-pwa-perf.md) | Offline PWA with icons + performance pass |
| 7 | [phase-7-extras-sprout.md](phase-7-extras-sprout.md) | Extra: tapping a flying sprout |
| 8 | [phase-8-extras-animals.md](phase-8-extras-animals.md) | Extra: snowman and penguin |
| 9 | [phase-9-extras-sleigh.md](phase-9-extras-sleigh.md) | Extra: Santa's sleigh |
| 10 | [phase-10-extras-wind-down.md](phase-10-extras-wind-down.md) | Extra: wind-down period after every third party |

## Rules that beat everything else (all phases)
1. Every touch does something fun within 50ms, even on empty sky.
2. There are always things to pop: never fewer than 6 for longer than 0.5s.
3. Nothing ever stops him tapping: no start screen, cutscenes, pauses or
   locked input.
4. No text, menus, scores, visible timers, failure, sad sounds, ads, links
   or tracking.

## Standing requirements (all phases)
- Keep every feel value in one `config.ts`.
- After every phase: run type checking, all tests and the build. Never
  delete, skip or weaken a test to make it pass.
- After three failed attempts at the same goal, log it in NOTES.md and
  return to the last passing tag. Move on only if later steps don't depend
  on it.
- Work only in the project folder. Do not push or deploy.
- Save screenshots of every object, scene and party in /screenshots as
  each feature lands.
- Expose `window.__game` (state, step, seed, spawn) in test builds only.

## Final deliverables (after phase 10 or the last passing phase)
- README with commands to install, test, build and open it on a phone over
  Wi-Fi.
- NOTES.md ending with: what works, what doesn't, the last passing tag, and
  what to check by hand.