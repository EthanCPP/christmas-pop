// Phase 6 unit: the stress test. Ten simulated minutes of random tapping per
// seed, on the real Game, Fx and Tree (all DOM-free), with the invariants
// checked ten times a second: no stuck objects, the screen never below the
// minimum for longer than the grace, and every effect list inside its cap.
import { CONFIG } from '../../src/config';
import { EventBus } from '../../src/events';
import { Fx } from '../../src/fx';
import { Game } from '../../src/game';
import { mulberry32 } from '../../src/rng';
import { Tree } from '../../src/tree';

const STEP = 1 / CONFIG.sim.hz;
const MINUTES = 10;
const SEEDS = [1, 7, 42, 1225, 20261225];

// Nothing on screen lives longer than this: a rise is ~7.5s across a screen
// (+20% variation, spawned below the bottom), and every special that lingers
// (sprout) pops itself well before. 20s is a generous stuck-object bound.
const STUCK_SECONDS = 20;

function runStress(seed: number): void {
  const W = 390;
  const H = 844;
  const bus = new EventBus();
  const fx = new Fx({
    bus,
    rng: mulberry32(seed ^ 0x9e3779b9),
    width: W,
    height: H,
    reducedMotion: () => false,
  });
  const game = new Game({ width: W, height: H, seed, bus, fx });
  const tree = new Tree({
    bus,
    fx,
    rng: mulberry32(seed ^ 0x7f4a7c15),
    width: W,
    height: H,
  });
  const tapRng = mulberry32(seed ^ 0x51ed270b);
  const firstSeen = new Map<number, number>();
  const fxAny = fx as unknown as Record<string, { active: boolean }[]>;

  const steps = MINUTES * 60 * 60;
  for (let i = 0; i < steps; i += 1) {
    game.step(STEP);
    fx.step(STEP);
    tree.step(STEP);

    // Random tapping, the way a 4-year-old does it: a few taps a second,
    // mostly landing on something, sometimes on empty sky.
    if (tapRng() < 0.08) {
      const alive = game.objects.filter((o) => !o.gone);
      if (alive.length > 0 && tapRng() < 0.7) {
        const o = alive[Math.floor(tapRng() * alive.length)];
        game.tapAt(o.x, o.y);
      } else {
        game.tapAt(tapRng() * W, tapRng() * H);
      }
    }

    // Housekeeping ten times a second.
    if (i % 6 !== 0) continue;

    // No stuck objects.
    const aliveIds = new Set<number>();
    for (const o of game.objects) {
      if (o.gone) continue;
      aliveIds.add(o.id);
      const seen = firstSeen.get(o.id);
      if (seen === undefined) {
        firstSeen.set(o.id, game.time);
      } else if (game.time - seen > STUCK_SECONDS) {
        throw new Error(
          `seed ${seed}: object ${o.id} (${o.type}) stuck for ${(game.time - seen).toFixed(1)}s`,
        );
      }
    }
    for (const id of [...firstSeen.keys()]) {
      if (!aliveIds.has(id)) firstSeen.delete(id);
    }

    // Never fewer than minVisible for longer than the grace.
    expect(game.belowMinFor).toBeLessThanOrEqual(CONFIG.spawn.minVisibleGrace + 2 * STEP);

    // Every effect list stays inside its cap.
    expect(fx.particleCount).toBeLessThanOrEqual(CONFIG.particleCap);
    const caps: [string, number][] = [
      ['rings', CONFIG.effectCaps.rings],
      ['toys', CONFIG.effectCaps.toys],
      ['splats', CONFIG.effectCaps.splats],
      ['puffs', CONFIG.effectCaps.puffs],
      ['confettiParts', CONFIG.effectCaps.confetti],
      ['fireworkBursts', CONFIG.effectCaps.fireworks],
      ['flyingLights', CONFIG.effectCaps.flyingLights],
    ];
    for (const [field, cap] of caps) {
      const list = fxAny[field] ?? [];
      expect(list.filter((x) => x.active).length, `${field} over cap`).toBeLessThanOrEqual(cap);
    }

    // Object-list sanity bound: party objects (18) + a full screen (14) +
    // gingerbread children (3) + slack. A runaway spawner breaks this.
    expect(game.objects.length).toBeLessThanOrEqual(40);
  }

  // The tapping actually popped things.
  expect(game.totalPops).toBeGreaterThan(0);

  // The screen is still full: when the tapping stops, quiet steps (well past
  // the below-min grace) must bring it back to at least minVisible. The old
  // end-of-run instantaneous count was a timing artefact, not the invariant:
  // the spec says "never fewer than 6 for longer than 0.5s", checked ten
  // times a second above, and a legal dip (a few taps popping a fresh
  // snowman burst, say) can straddle any snapshot. Seed 1225 started landing
  // inside such a dip once the phase-8 specials shifted the tap trajectory.
  for (let i = 0; i < Math.ceil(2 / STEP); i += 1) {
    game.step(STEP);
    fx.step(STEP);
    tree.step(STEP);
  }
  expect(game.objects.filter((o) => !o.gone).length).toBeGreaterThanOrEqual(
    CONFIG.spawn.minVisible,
  );
}

describe('phase 6: the stress test', () => {
  for (const seed of SEEDS) {
    it(`ten simulated minutes of random tapping, seed ${seed}`, () => {
      runStress(seed);
    }, 180_000);
  }
});

describe('phase 6: the performance guarantees in config', () => {
  it('caps the device pixel ratio at 2', () => {
    expect(CONFIG.render.dprCap).toBe(2);
  });

  it('halves particles after 2s above 20ms frames', () => {
    expect(CONFIG.render.slowFrameMs).toBe(20);
    expect(CONFIG.render.slowFrameSeconds).toBe(2);
  });

  it('caps the particle pool at 400 and every effect list', () => {
    expect(CONFIG.particleCap).toBe(400);
    expect(CONFIG.effectCaps.rings).toBe(24);
    expect(CONFIG.effectCaps.flyingLights).toBe(30);
    expect(CONFIG.effectCaps.toys).toBe(6);
    expect(CONFIG.effectCaps.splats).toBe(4);
    expect(CONFIG.effectCaps.puffs).toBe(60);
    expect(CONFIG.effectCaps.confetti).toBe(120);
    expect(CONFIG.effectCaps.fireworks).toBe(4);
  });
});