// Phase 2: present, snowball and bell. Each object does what its doc says,
// at all three test viewports, plus the weighted spawn mix.
import { EventBus, type GameEvent } from '../../src/events';
import { Game } from '../../src/game';
import { allDefs } from '../../src/objects/registry';
import type { FxApi } from '../../src/types';

const VIEWPORTS = [
  [390, 844],
  [844, 390],
  [320, 568],
] as const;

interface FxCalls {
  toyJump: { x: number; y: number; radius: number; variant: number }[];
  splat: { x: number; y: number; radius: number }[];
  confetti: { x: number; y: number; count: number }[];
}

function recordingFx(): FxApi & { calls: FxCalls } {
  const calls: FxCalls = { toyJump: [], splat: [], confetti: [] };
  return {
    calls,
    ring: () => {},
    sparkleBurst: () => {},
    starBurst: () => {},
    shake: () => {},
    toyJump: (x, y, radius, variant) => {
      calls.toyJump.push({ x, y, radius, variant });
    },
    splat: (x, y, radius) => {
      calls.splat.push({ x, y, radius });
    },
    puff: () => {},
    confetti: (x, y, count) => {
      calls.confetti.push({ x, y, count });
    },
    shardBurst: () => {},
    fireworks: () => {},
  };
}

function makeGame(
  w: number,
  h: number,
  seed = 42,
): { game: Game; bus: EventBus; events: GameEvent[]; fx: FxApi & { calls: FxCalls } } {
  const bus = new EventBus();
  const events: GameEvent[] = [];
  bus.on((e) => events.push(e));
  const fx = recordingFx();
  const game = new Game({ width: w, height: h, seed, bus, fx, fill: false });
  return { game, bus, events, fx };
}

describe('phase 2: present', () => {
  it('pops paper confetti and jumps a toy out at every viewport', () => {
    for (const [w, h] of VIEWPORTS) {
      const { game, events, fx } = makeGame(w, h);
      const present = game.spawn('present', w / 2, h / 2);
      expect(present).not.toBeNull();
      const popped = game.popAt(present!.x, present!.y, present!.r + 4);
      expect(popped?.type).toBe('present');
      expect(events.some((e) => e.type === 'popped' && e.objectType === 'present')).toBe(true);
      const calls = fx.calls;
      // Paper flies off...
      expect(calls.confetti.length).toBe(1);
      expect(calls.confetti[0].count).toBeGreaterThan(0);
      // ...and a toy jumps out from the box centre.
      expect(calls.toyJump.length).toBe(1);
      const tj = calls.toyJump[0];
      expect(tj.x).toBe(present!.x);
      expect(tj.y).toBe(present!.y);
      expect(tj.radius).toBe(present!.r);
      expect(tj.variant % 4).toBeGreaterThanOrEqual(0); // teddy/car/rocket/duck
    }
  });
});

describe('phase 2: snowball', () => {
  it('leaves a splat when it pops, at every viewport', () => {
    for (const [w, h] of VIEWPORTS) {
      const { game, events, fx } = makeGame(w, h);
      const ball = game.spawn('snowball', w / 2, h / 2);
      expect(ball).not.toBeNull();
      const popped = game.popAt(ball!.x, ball!.y, ball!.r + 4);
      expect(popped?.type).toBe('snowball');
      expect(events.some((e) => e.type === 'popped' && e.objectType === 'snowball')).toBe(true);
      const calls = fx.calls;
      expect(calls.splat.length).toBe(1);
      expect(calls.splat[0].x).toBe(ball!.x);
      expect(calls.splat[0].y).toBe(ball!.y);
      expect(calls.splat[0].radius).toBe(ball!.r);
    }
  });
});

describe('phase 2: bell', () => {
  it('pushes nearby objects away when it pops, at every viewport', () => {
    for (const [w, h] of VIEWPORTS) {
      const { game } = makeGame(w, h);
      const cx = w / 2;
      const cy = h / 2;
      const bell = game.spawn('bell', cx, cy)!;
      const spread = bell.r * 2; // inside the push radius (2.6x r)
      const left = game.spawn('bauble', cx - spread, cy)!;
      const right = game.spawn('bauble', cx + spread, cy)!;
      // A third object well outside the radius must not get any shove.
      const far = game.spawn('bauble', cx, cy + bell.r * 3.2)!;

      const popped = game.popAt(bell.x, bell.y, bell.r + 4);
      expect(popped?.type).toBe('bell');

      // The shove lands as velocity: neighbours fly outward, the far one
      // is untouched (sway drifts everything a little, so compare velocity).
      expect(left.vx).toBeLessThan(0);
      expect(right.vx).toBeGreaterThan(0);
      expect(far.vx).toBe(0);
      expect(far.vy).toBe(0);

      // Step a few frames: the push velocity carries the neighbours out.
      for (let i = 0; i < 10; i += 1) game.step(1 / 60);

      expect(left.x).toBeLessThan(cx - spread);
      expect(right.x).toBeGreaterThan(cx + spread);
    }
  });
});

describe('phase 2: spawn mix', () => {
  it('weights baubles and presents twice as likely as snowballs and bells', () => {
    const weights = Object.fromEntries(allDefs().map((d) => [d.type, d.weight]));
    expect(weights.bauble).toBe(2);
    expect(weights.present).toBe(2);
    expect(weights.snowball).toBe(1);
    expect(weights.bell).toBe(1);
  });

  it('spawns the documented mix across seeds', () => {
    const counts: Record<string, number> = { bauble: 0, present: 0, snowball: 0, bell: 0 };
    let total = 0;
    for (const seed of [11, 23, 37]) {
      const { game } = makeGame(390, 844, seed);
      for (let i = 0; i < 200; i += 1) {
        const o = game.spawn(); // no type: the weighted mix decides
        expect(o).not.toBeNull(); // specials are locked before 3 pops
        if (o) {
          counts[o.type] = (counts[o.type] ?? 0) + 1;
          total += 1;
        }
      }
    }
    // Expected shares: bauble and present 2/6 each, snowball and bell 1/6.
    expect(counts.bauble / total).toBeCloseTo(2 / 6, 1);
    expect(counts.present / total).toBeCloseTo(2 / 6, 1);
    expect(counts.snowball / total).toBeCloseTo(1 / 6, 1);
    expect(counts.bell / total).toBeCloseTo(1 / 6, 1);
    expect(counts.bauble).toBeGreaterThanOrEqual(counts.snowball);
    expect(counts.present).toBeGreaterThanOrEqual(counts.bell);
  });
});