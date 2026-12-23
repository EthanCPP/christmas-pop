// Gameplay review: what the child actually sees and feels, not just what the
// counters say. "On screen" here is always measured from positions, never
// from the game's own bookkeeping.
import { CONFIG } from '../../src/config';
import { EventBus, type GameEvent } from '../../src/events';
import { Fx } from '../../src/fx';
import { Game } from '../../src/game';
import { HintHand } from '../../src/hand';
import { mulberry32 } from '../../src/rng';
import { Tree } from '../../src/tree';
import type { GameObject } from '../../src/types';

const DT = 1 / 60;
const VIEWPORTS = [
  [390, 844],
  [844, 390],
  [320, 568],
] as const;
const FREE = { ignoreSpecialRules: true };

function makeWorld(w: number, h: number, seed = 42, fill = true) {
  const bus = new EventBus();
  const events: GameEvent[] = [];
  bus.on((e) => events.push(e));
  const fx = new Fx({ bus, rng: mulberry32(seed + 1), width: w, height: h, reducedMotion: () => false });
  const game = new Game({ width: w, height: h, seed, bus, fx, fill });
  const tree = new Tree({ bus, fx, rng: mulberry32(seed + 2), width: w, height: h });
  const step = (n = 1): void => {
    for (let i = 0; i < n; i += 1) {
      game.step(DT);
      fx.step(DT);
      tree.step(DT);
    }
  };
  return { bus, events, fx, game, tree, step };
}

/** Objects he can see and pop: centre on the screen, grown in. */
function onScreen(game: Game): GameObject[] {
  return game.objects.filter(
    (o) => !o.gone && o.y >= 0 && o.y <= game.height && o.growScale > 0.3,
  );
}

/** Keep the sky quiet so one object can be measured alone. */
function quiet(game: Game): void {
  Object.assign(game, { growTimer: -1e9, replaceTimer: -1e9 });
}

function countOf(events: GameEvent[], type: string, objectType?: string): number {
  return events.filter(
    (e) => e.type === type && (!objectType || (e as { objectType?: string }).objectType === objectType),
  ).length;
}

describe('the sky never runs empty', () => {
  for (const [w, h] of VIEWPORTS) {
    it(`keeps 6 objects on screen while he mashes at ${w}x${h}`, () => {
      const { game, step } = makeWorld(w, h);
      let below = 0;
      let worst = 0;
      for (let i = 0; i < 60 * 40; i += 1) {
        step();
        // Eight hits a second.
        if (i % 7 === 0) {
          const seen = onScreen(game);
          if (seen.length > 0) game.tapAt(seen[i % seen.length].x, seen[i % seen.length].y);
        }
        below = onScreen(game).length < CONFIG.spawn.minVisible ? below + DT : 0;
        worst = Math.max(worst, below);
      }
      expect(worst).toBeLessThanOrEqual(CONFIG.spawn.minVisibleGrace);
    });

    it(`the party sky stays fuller than normal play for all 8s at ${w}x${h}`, () => {
      const { bus, game, step } = makeWorld(w, h);
      step(120);
      bus.emit({ type: 'partyStarted' });
      step(30);
      let sum = 0;
      let below = 0;
      const n = Math.round((CONFIG.tree.partySeconds - 0.5) * 60);
      for (let i = 0; i < n; i += 1) {
        step();
        if (i % 30 === 0) {
          const seen = onScreen(game);
          game.tapAt(seen[0].x, seen[0].y);
        }
        const count = onScreen(game).length;
        sum += count;
        below = count < CONFIG.spawn.minVisible ? below + DT : 0;
        expect(below).toBeLessThanOrEqual(CONFIG.spawn.minVisibleGrace);
      }
      expect(sum / n).toBeGreaterThan(game.targetCount);
    });

    it(`nothing starts in a pile, in play or at a party, at ${w}x${h}`, () => {
      for (const seed of [1, 2, 3, 4, 5]) {
        const { bus, game, step } = makeWorld(w, h, seed);
        const worstOverlap = (): number => {
          const seen = onScreen(game);
          let worst = 0;
          for (const a of seen) {
            for (const b of seen) {
              if (a.id >= b.id) continue;
              worst = Math.max(worst, 1 - Math.hypot(a.x - b.x, a.y - b.y) / (a.r + b.r));
            }
          }
          return worst;
        };
        expect(worstOverlap()).toBeLessThan(0.45);
        step(120);
        bus.emit({ type: 'partyStarted' });
        step(8); // just grown in, before the push-apart starts
        expect(worstOverlap()).toBeLessThan(0.55);
      }
    });
  }

  it('sprouts and penguins leave brand new arrivals for him to pop', () => {
    const { game, step } = makeWorld(390, 844);
    game.objects.length = 0;
    Object.assign(game, { growTimer: -1e9, replaceTimer: -1e9 });
    const p = game.spawn('penguin', 195, 400, FREE)!;
    step(60);
    const fresh = game.spawn('bauble', p.x, p.y)!;
    step(6);
    expect(fresh.gone).toBe(false);
    const old = game.spawn('bauble', p.x, p.y)!;
    old.born -= CONFIG.spawn.contactGraceSeconds;
    step(2);
    expect(old.gone).toBe(true);
  });

  it('objects never pile up, at the screen edges either, on any seed', () => {
    const grace = CONFIG.object.pushGraceSeconds;
    for (const [w, h] of VIEWPORTS) {
      for (let seed = 1; seed <= 25; seed += 1) {
        const { game, step } = makeWorld(w, h, seed);
        let worst = 0;
        for (let i = 0; i < 600; i += 1) {
          step(1);
          const seen = game.objects.filter((o) => !o.gone && game.time - o.born >= grace);
          for (const a of seen) {
            for (const b of seen) {
              if (a.id >= b.id) continue;
              const reach = a.r * a.growScale + b.r * b.growScale;
              worst = Math.max(worst, 1 - Math.hypot(a.x - b.x, a.y - b.y) / reach);
            }
          }
        }
        expect(worst, `${w}x${h}, seed ${seed}`).toBeLessThan(CONFIG.object.maxOverlapFrac + 0.02);
      }
    }
  });

  it('rotating keeps the objects spread over the new screen and in proportion', () => {
    for (const [w, h] of VIEWPORTS) {
      const { game, step } = makeWorld(w, h);
      step(180);
      const before = game.objects.map((o) => [o.x / w, o.y / h]);
      const parent = game.spawn('gingerbread', w / 2, h / 2, FREE)!;
      game.tapAt(parent.x, parent.y);
      const child = game.objects.find((o) => o.data.isChild === 1)!;
      const scale = child.r / game.objectRadius;
      game.resize(h, w);
      expect(child.r / game.objectRadius).toBeCloseTo(scale, 5);
      before.forEach(([fx, fy], i) => {
        const o = game.objects[i];
        const m = o.r * CONFIG.object.edgeMarginFrac;
        expect(o.x).toBeCloseTo(Math.min(Math.max(fx * h, m), h - m), 3);
        expect(o.y).toBeCloseTo(fy * w, 3);
      });
    }
  });
});

describe('every object does its trick, and he is the one who sets it off', () => {
  it('a sprout waits to be popped, then zooms off farting', () => {
    for (const [w, h] of VIEWPORTS) {
      const { events, game, step } = makeWorld(w, h, 42, false);
      quiet(game);
      const sprout = game.spawn('sprout', w / 2, h * 0.6, FREE)!;
      step(60);
      // Left alone he just floats up like everything else.
      expect(sprout.gone).toBe(false);
      expect(sprout.y).toBeLessThan(h * 0.6);
      expect(countOf(events, 'sproutLaunched')).toBe(0);

      game.tapAt(sprout.x, sprout.y);
      expect(countOf(events, 'sproutLaunched')).toBe(1);
      const flyer = game.objects.find((o) => o.type === 'sprout' && !o.gone)!;
      let path = 0;
      let last = { x: flyer.x, y: flyer.y };
      for (let i = 0; i < 90; i += 1) {
        step();
        path += Math.hypot(flyer.x - last.x, flyer.y - last.y);
        last = { x: flyer.x, y: flyer.y };
      }
      // A loose balloon crosses the short side of the screen, not a crawl.
      expect(path).toBeGreaterThan(Math.min(w, h) * 0.9);
    }
  });

  it('a chain reaction sets a sprout flying too, exactly once', () => {
    const { events, game, step } = makeWorld(390, 844, 42, false);
    quiet(game);
    const star = game.spawn('star', 100, 400, FREE)!;
    const sprout = game.spawn('sprout', 280, 400, FREE)!;
    game.queuePop(sprout, 0.05); // hit twice in the same frame by two chains
    game.queuePop(sprout, 0.05);
    game.tapAt(star.x, star.y);
    step(30);
    expect(countOf(events, 'sproutLaunched')).toBe(1);
  });

  it('a bell visibly shoves its neighbours', () => {
    for (const [w, h] of VIEWPORTS) {
      const { game, step } = makeWorld(w, h, 42, false);
      quiet(game);
      const bell = game.spawn('bell', w / 2, h / 2)!;
      const next = game.spawn('bauble', w / 2, h / 2 + bell.r * 1.9)!;
      const alone = makeWorld(w, h, 42, false);
      quiet(alone.game);
      const ref = alone.game.spawn('bauble', w / 2, h / 2 + bell.r * 1.9)!;
      ref.riseFactor = next.riseFactor;
      game.tapAt(bell.x, bell.y);
      step(30);
      alone.step(30);
      expect(next.y - ref.y).toBeGreaterThan(bell.r * 0.8);
    }
  });

  it('gingerbread children and snowman snowballs really fly apart', () => {
    for (const [type, piece] of [['gingerbread', 'gingerbread'], ['snowman', 'snowball']] as const) {
      const { game, step } = makeWorld(390, 844, 42, false);
      quiet(game);
      const o = game.spawn(type, 195, 420, FREE)!;
      game.swipeAlong(195, 420, 196, 420);
      const [x, y] = [o.x, o.y];
      const pieces = game.objects.filter((q) => q.type === piece && !q.gone);
      for (const p of pieces) p.riseFactor = 0; // measure the burst, not the rise
      step(18);
      for (const p of pieces) {
        expect(Math.hypot(p.x - x, p.y - y)).toBeGreaterThan(o.r * 1.4);
      }
    }
  });

  it('one swipe cannot eat the snowballs it just released', () => {
    const { game, step } = makeWorld(390, 844, 42, false);
    quiet(game);
    game.spawn('snowman', 195, 420, FREE);
    game.swipeAlong(100, 420, 195, 420);
    step(2);
    game.swipeAlong(195, 420, 290, 420);
    expect(game.objects.filter((o) => o.type === 'snowball' && !o.gone).length).toBe(
      CONFIG.snowman.snowballs,
    );
    step(20);
    expect(game.swipeAlong(100, 420, 290, 420).length).toBeGreaterThan(0);
  });

  it("Santa's presents fall down through the sky and then leave the bottom", () => {
    for (const [w, h] of VIEWPORTS) {
      const { game, step } = makeWorld(w, h, 42, false);
      quiet(game);
      Object.assign(game.sleigh, { active: true, x: w / 2, y: h * CONFIG.sleigh.yFrac });
      game.tapAt(w / 2, game.sleigh.y);
      const dropped = game.objects.filter((o) => o.type === 'present');
      const y0 = dropped.map((o) => o.y);
      step(60);
      dropped.forEach((o, i) => expect(o.y).toBeGreaterThan(y0[i] + h * 0.1));
      for (let i = 0; i < 60 * 15; i += 1) {
        quiet(game);
        step();
      }
      expect(dropped.every((o) => o.gone)).toBe(true);
    }
  });

  it('a star spends its chain on what he can see, not on objects below the screen', () => {
    const { game, step } = makeWorld(390, 844, 42, false);
    quiet(game);
    const hidden = game.spawn('bauble', 195, 844 + 200)!;
    const seen = game.spawn('bauble', 195, 700)!;
    const star = game.spawn('star', 195, 300, FREE)!;
    game.tapAt(star.x, star.y);
    step(12);
    expect(seen.gone).toBe(true);
    expect(hidden.gone).toBe(false);
  });
});

describe('effects and the hint', () => {
  it('the newest pop always gets its ring and toy, however busy it is', () => {
    const { fx } = makeWorld(390, 844, 42, false);
    const lists = fx as unknown as Record<string, { active: boolean; x: number; y: number }[]>;
    for (let i = 0; i < 40; i += 1) {
      fx.ring(i, 0, 50, '#ffffff');
      fx.toyJump(i, 0, 50, 0);
      fx.splat(i, 0, 50);
    }
    fx.ring(300, 300, 50, '#ffffff');
    fx.toyJump(300, 300, 50, 0);
    fx.splat(300, 300, 50);
    for (const k of ['rings', 'toys', 'splats']) {
      expect(lists[k].some((r) => r.active && r.x === 300 && r.y === 300), k).toBe(true);
    }
    // The particle pool gives its slots to the newest burst too.
    for (let i = 0; i < 60; i += 1) fx.sparkleBurst(10, 10, 20);
    fx.sparkleBurst(300, 300, 20);
    expect(lists.particles.filter((p) => p.active && p.x === 300).length).toBe(20);
    expect(fx.particleCount).toBeLessThanOrEqual(CONFIG.particleCap);
  });

  it('the hint hand shows him how without playing the whole game for him', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { events, game, step } = makeWorld(390, 844, seed);
      const hand = new HintHand(game, mulberry32(seed));
      for (let i = 0; i < 60 * 30; i += 1) {
        step();
        hand.step(DT);
      }
      expect(countOf(events, 'popped')).toBeGreaterThan(4); // it does teach
      expect(countOf(events, 'partyStarted')).toBe(0); // the party is his
    }
  });
});

describe('the party tune', () => {
  it('is Jingle Bells in one octave: C and D sit below E', () => {
    const N: Record<string, number> = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99, '-': 0 };
    const tune = 'E E E - E E E - E G C D E - - - F F F F F E E E E D D E D - G -';
    expect([...CONFIG.audio.tuneNotes]).toEqual(tune.split(' ').map((n) => N[n]));
  });
});
