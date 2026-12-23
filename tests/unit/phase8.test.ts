// Phase 8: the snowman (first tap knocks the hat off, second bursts him
// into poppable snowballs) and the penguin (slides across on its tummy,
// popping what it hits).
import { CONFIG } from '../../src/config';
import { EventBus, type GameEvent } from '../../src/events';
import { Game } from '../../src/game';
import { getDef } from '../../src/objects/registry';
import type { FxApi } from '../../src/types';

const VIEWPORTS = [
  [390, 844],
  [844, 390],
  [320, 568],
] as const;

/** fx double: counts the sparkle sprays the penguin leaves behind. */
function worldFx(sparkles: number[]): FxApi {
  return {
    ring: () => {},
    sparkleBurst: () => sparkles.push(1),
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
  const sparkles: number[] = [];
  bus.on((e) => events.push(e));
  const game = new Game({
    width: w,
    height: h,
    seed,
    bus,
    fx: worldFx(sparkles),
    fill: false,
  });
  return { events, game, sparkles };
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

describe('phase 8: snowman and penguin', () => {
  it('snowman: hat off on the first tap, snowball burst on the second', () => {
    for (const [w, h] of VIEWPORTS) {
      const { events, game } = makeWorld(w, h);
      popN(game, CONFIG.special.minPopsBefore);
      const s = game.spawn('snowman', w / 2, h / 2)!;
      expect(s).not.toBeNull();
      const dt = 1 / 60;

      // First tap: the hat comes off, he survives, the sprite state changes.
      expect(getDef('snowman').spriteSuffix!(s)).toBe('hat');
      expect(game.tapAt(s.x, s.y)).toBe(s);
      expect(s.gone).toBe(false);
      expect(s.data.hatOff).toBe(true);
      expect(getDef('snowman').spriteSuffix!(s)).toBe('noHat');
      expect(count(events, 'snowmanHat')).toBe(1);
      expect(count(events, 'popped', 'snowman')).toBe(0);

      // Second tap: he bursts into snowballs (and no second hat event).
      expect(game.tapAt(s.x, s.y)).toBe(s);
      expect(s.gone).toBe(true);
      expect(count(events, 'popped', 'snowman')).toBe(1);
      expect(count(events, 'snowmanHat')).toBe(1); // no second hat event

      // The burst: poppable snowballs flying outward, ordinary objects.
      const balls = game.objects.filter((o) => o.type === 'snowball' && !o.gone);
      expect(balls.length).toBe(CONFIG.snowman.snowballs);
      const minSide = Math.min(w, h);
      const sp = CONFIG.snowman.burstSpeedFrac * minSide;
      for (const b of balls) {
        // The tap that burst him cannot also eat the surprise.
        expect(game.canPop(b)).toBe(false);
        const dist = Math.hypot(b.x - w / 2, b.y - h / 2);
        expect(dist).toBeCloseTo(s.r * CONFIG.snowman.burstOffsetFrac, 0);
        expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(sp, 0);
      }

      // And after a moment they behave like poppable objects: a tap pops one.
      for (let t = 0; t < CONFIG.snowman.unpoppableSeconds; t += dt) game.step(dt);
      for (const b of balls) expect(game.canPop(b)).toBe(true);
      const target = balls[0];
      expect(game.tapAt(target.x, target.y)?.type).toBe('snowball');
      expect(target.gone).toBe(true);

      // Steps do not disturb any of this (the burst balls just rise).
      for (let i = 0; i < Math.ceil(0.5 / dt); i += 1) game.step(dt);
      expect(s.gone).toBe(true);
    }
  });

  it('penguin: slides across, popping what it hits, turning at the edges', () => {
    for (const [w, h] of VIEWPORTS) {
      const { events, game, sparkles } = makeWorld(w, h);
      const dt = 1 / 60;
      // No replacements: a bell among them would shove the penguin about.
      Object.assign(game, { growTimer: -1e9, replaceTimer: -1e9 });
      const p = game.spawn('penguin', w / 2, h * 0.5, { ignoreSpecialRules: true })!;
      expect(p).not.toBeNull();

      // One step fixes the direction and the slide speed.
      game.step(dt);
      const dir = p.data.dir as number;
      expect(dir === 1 || dir === -1).toBe(true);
      const speed = CONFIG.penguin.speedFrac * Math.min(w, h);
      expect(Math.abs(p.vx)).toBeGreaterThan(speed * 0.5);

      // It keeps sliding: half a second of steps moves it a real distance.
      const x0 = p.x;
      for (let i = 0; i < 30; i += 1) game.step(dt);
      const travel = p.x - x0;
      expect(Math.sign(travel)).toBe(dir);
      expect(Math.abs(travel)).toBeGreaterThan(speed * 0.3);

      // It sprays sparkles behind the slide.
      expect(sparkles.length).toBeGreaterThan(0);

      // A bauble parked in its path gets popped as it passes.
      const m = p.r * CONFIG.object.edgeMarginFrac;
      const ahead = Math.min(Math.max(p.x + dir * p.r * 3, m), w - m);
      const bait = game.spawn('bauble', ahead, p.y)!;
      expect(bait).not.toBeNull();
      let steps = 0;
      while (steps < 90 && !baubleGone(game, bait)) {
        game.step(dt);
        steps += 1;
      }
      expect(baubleGone(game, bait)).toBe(true);
      expect(count(events, 'popped', 'bauble')).toBeGreaterThanOrEqual(1);
      // The penguin itself slides on, unpopped.
      expect(p.gone).toBe(false);

      // Edges turn it around: pinned at each edge, the slide reverses
      // (the update hook checks the position before the clamp runs).
      const edge = game.spawn('penguin', w - m, h * 0.7, { ignoreSpecialRules: true })!;
      game.step(dt);
      expect(edge.data.dir).toBe(-1);
      expect(edge.vx).toBeLessThan(0);
      const edge2 = game.spawn('penguin', m, h * 0.7, { ignoreSpecialRules: true })!;
      game.step(dt);
      expect(edge2.data.dir).toBe(1);
      expect(edge2.vx).toBeGreaterThan(0);
    }
  });
});

/** True when the bait has been popped (gone objects leave the array). */
function baubleGone(game: Game, bait: { id: number }): boolean {
  return !game.objects.some((o) => o.id === bait.id && !o.gone);
}