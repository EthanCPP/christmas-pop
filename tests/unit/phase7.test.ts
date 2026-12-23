// Phase 7: tapping a flying sprout — another fart and a speed boost, at most
// three per sprout. After the boosts are used up a tap pops it like any
// other object; everything else about the sprout is unchanged (phase 4).
import { CONFIG } from '../../src/config';
import { EventBus, type GameEvent } from '../../src/events';
import { Game } from '../../src/game';
import type { FxApi } from '../../src/types';

const VIEWPORTS = [
  [390, 844],
  [844, 390],
  [320, 568],
] as const;

/** fx double: the sprout only puffs; everything is ignored. */
function worldFx(): FxApi {
  return {
    ring: () => {},
    sparkleBurst: () => {},
    starBurst: () => {},
    shake: () => {},
    toyJump: () => {},
    splat: () => {},
    puff: () => {},
    confetti: () => {},
    shardBurst: () => {},
    fireworks: () => {},
  };
}

function makeWorld(w: number, h: number, seed = 42) {
  const bus = new EventBus();
  const events: GameEvent[] = [];
  bus.on((e) => events.push(e));
  const game = new Game({ width: w, height: h, seed, bus, fx: worldFx(), fill: false });
  return { events, game };
}

/** Spawn and pop n baubles at the centre so specials unlock. */
function popN(game: Game, n: number): void {
  for (let i = 0; i < n; i += 1) {
    const o = game.spawn('bauble', game.width / 2, game.height / 2);
    expect(o).not.toBeNull();
    game.popAt(o!.x, o!.y, o!.r + 4);
  }
}

function count(events: GameEvent[], type: string, objectType?: string): number {
  return events.filter(
    (e) => e.type === type && (objectType === undefined || (e as { objectType?: string }).objectType === objectType),
  ).length;
}

describe('phase 7: tapping a flying sprout', () => {
  it('boosts it up to three times, then it stops boosting (and pops)', () => {
    for (const [w, h] of VIEWPORTS) {
      const { events, game } = makeWorld(w, h);
      popN(game, CONFIG.special.minPopsBefore);
      const tied = game.spawn('sprout', w / 2, h / 2)!;
      expect(tied).not.toBeNull();
      const dt = 1 / 60;
      // The first pop lets it loose. Wait out the launch grace, during which
      // the same touch cannot also hit the flying one.
      expect(game.popAt(tied.x, tied.y, tied.r + 4)).toBe(tied);
      const s = game.objects.find((o) => o.type === 'sprout' && !o.gone)!;
      for (let t = 0; t < CONFIG.sprout.launchGraceSeconds; t += dt) game.step(dt);
      const launched = count(events, 'popped', 'sprout');
      expect(launched).toBe(1);

      // The wander speed before any tap. The step ends with push-apart
      // damping the velocity, but the same factor applies to every reading.
      game.step(dt);
      const baseSpeed = Math.hypot(s.vx, s.vy);
      expect(baseSpeed).toBeGreaterThan(0);

      // Taps one to three: each boosts, none pops.
      for (let i = 1; i <= 3; i += 1) {
        expect(game.tapAt(s.x, s.y)).toBe(s);
        expect(s.gone).toBe(false);
        expect(s.data.boosts).toBe(i);
        expect(count(events, 'sproutBoosted')).toBe(i);
        expect(count(events, 'popped', 'sprout')).toBe(launched);
      }

      // The boost is real: the sprout moves faster while it lasts.
      game.step(dt);
      const boostedSpeed = Math.hypot(s.vx, s.vy);
      expect(boostedSpeed / baseSpeed).toBeGreaterThan(1.4);
      expect(boostedSpeed / baseSpeed).toBeLessThan(2.2);

      // ...and it wears off after boostSeconds. (48 steps total is well
      // inside the sprout's 1.6s float, so it cannot pop itself here.)
      for (let i = 0; i < Math.ceil(CONFIG.sprout.boostSeconds / dt) + 1; i += 1) {
        game.step(dt);
      }
      expect(s.data.boostT).toBe(0);
      game.step(dt);
      const calmSpeed = Math.hypot(s.vx, s.vy);
      expect(calmSpeed / baseSpeed).toBeGreaterThan(0.8);
      expect(calmSpeed / baseSpeed).toBeLessThan(1.2);
      expect(s.gone).toBe(false);

      // The fourth tap: the boosts are used up, so it pops like anything
      // else and no further boost is announced.
      expect(game.tapAt(s.x, s.y)).toBe(s);
      expect(s.gone).toBe(true);
      expect(s.data.boosts).toBe(3);
      expect(count(events, 'sproutBoosted')).toBe(3);
      expect(count(events, 'popped', 'sprout')).toBe(launched + 1);
    }
  });
});