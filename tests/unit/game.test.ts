import { CONFIG } from '../../src/config';
import { EventBus, type GameEvent } from '../../src/events';
import { Game } from '../../src/game';
import type { FxApi, GameObject } from '../../src/types';

function stubFx(): FxApi {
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

function makeGame(w = 390, h = 844, seed = 42, fill = true): { game: Game; bus: EventBus; events: GameEvent[] } {
  const bus = new EventBus();
  const events: GameEvent[] = [];
  bus.on((e) => events.push(e));
  const game = new Game({ width: w, height: h, seed, bus, fx: stubFx(), fill });
  return { game, bus, events };
}

function popped(events: GameEvent[]) {
  return events.filter((e) => e.type === 'popped');
}

describe('game: spawning', () => {
  it('starts with a full screen', () => {
    const { game } = makeGame();
    expect(game.objects.length).toBe(game.targetCount);
    expect(game.objects.length).toBeGreaterThanOrEqual(CONFIG.spawn.minCount);
  });

  it('starts full at all three test viewports', () => {
    for (const [w, h] of [[390, 844], [844, 390], [320, 568]] as const) {
      const { game } = makeGame(w, h);
      expect(game.objects.length).toBe(game.targetCount);
    }
  });

  it('spawns deterministically from the seed', () => {
    const a = makeGame(390, 844, 7);
    const b = makeGame(390, 844, 7);
    expect(a.game.objects.map((o) => [o.x, o.y, o.type])).toEqual(
      b.game.objects.map((o) => [o.x, o.y, o.type]),
    );
  });

  it('objects rise and are replaced when they escape off the top', () => {
    const { game } = makeGame();
    const o = game.objects[0];
    const y0 = o.y;
    game.step(1 / 60);
    expect(o.y).toBeLessThan(y0);
    // Put an object just off the top and step: it is removed, no consequence.
    o.y = -o.r * 2;
    game.step(1 / 60);
    expect(game.objects.includes(o)).toBe(false);
  });

  it('replacement timer rises from the bottom', () => {
    const { game } = makeGame();
    // Pop everything so replacements must come.
    for (const o of [...game.objects]) game.tapAt(o.x, o.y);
    const alive = () => game.objects.filter((o) => !o.gone).length;
    expect(alive()).toBeLessThan(6);
    game.step(0.01); // sweep the gone objects out of the array
    expect(alive()).toBe(0);
    // Step in small slices: growers appear on screen first (below min).
    for (let i = 0; i < 30; i += 1) game.step(0.04);
    expect(alive()).toBeGreaterThan(0);
    expect(alive()).toBeGreaterThanOrEqual(CONFIG.spawn.minVisible);
  });
});

describe('game: popping', () => {
  it('pops the closest object within touch radius on tap', () => {
    const { game, events } = makeGame();
    const o = game.objects[0];
    const hit = game.tapAt(o.x, o.y);
    expect(hit).toBe(o);
    expect(o.gone).toBe(true);
    expect(popped(events).length).toBe(1);
  });

  it('the very first touch pops the nearest object wherever he taps', () => {
    const { game, events } = makeGame();
    // Corner tap, far from everything, but first touch still pops.
    game.tapAt(2, 2);
    expect(popped(events).length).toBe(1);
    expect(game.totalPops).toBe(1);
  });

  it('later empty taps emit emptyTap instead', () => {
    const { game, events } = makeGame(390, 844, 42, false);
    game.spawn('bauble', 200, 400);
    // First touch pops the nearest (the bauble), wherever we tap.
    game.tapAt(5, 5);
    expect(popped(events).length).toBe(1);
    // Now tap genuinely empty sky.
    const tr = game.touchRadius;
    game.tapAt(380, 20);
    const empties = events.filter((e) => e.type === 'emptyTap');
    expect(empties.length).toBe(1);
    expect(empties[0]).toMatchObject({ type: 'emptyTap' });
    void tr;
  });

  it('combo climbs within the window and resets after it', () => {
    const { game, events } = makeGame(390, 844, 42, false);
    const a = game.spawn('bauble', 100, 400)!;
    const b = game.spawn('bauble', 200, 400)!;
    const c = game.spawn('bauble', 300, 400)!;
    game.tapAt(a.x, a.y);
    game.step(0.2);
    game.tapAt(b.x, b.y);
    game.step(0.2);
    game.tapAt(c.x, c.y);
    const combos = popped(events).map((e) => e.combo);
    expect(combos).toEqual([1, 2, 3]);
    // Wait past the combo window.
    game.step(CONFIG.pop.comboWindow + 0.5);
    const d = game.spawn('bauble', 150, 500)!;
    game.tapAt(d.x, d.y);
    const all = popped(events);
    expect(all[all.length - 1].combo).toBe(1);
  });

  it('swipe pops everything along the line between the two positions', () => {
    const { game } = makeGame(390, 844, 42, false);
    game.spawn('bauble', 100, 400);
    game.spawn('bauble', 200, 400);
    game.spawn('bauble', 300, 400);
    const hit = game.swipeAlong(50, 400, 350, 400);
    expect(hit.length).toBe(3);
    // Gone objects are swept from the array on the next step.
    game.step(1 / 60);
    expect(game.objects.length).toBe(0);
  });

  it('swipe that hits nothing is an empty tap', () => {
    const { game, events } = makeGame(390, 844, 42, false);
    game.spawn('bauble', 200, 200);
    const hit = game.swipeAlong(10, 800, 30, 820);
    expect(hit.length).toBe(0);
    expect(events.filter((e) => e.type === 'emptyTap').length).toBe(1);
  });

  it('chain pops are queued, never recursive, and gone objects no-op', () => {
    const { game } = makeGame(390, 844, 42, false);
    const a = game.spawn('bauble', 100, 400)!;
    const b = game.spawn('bauble', 150, 400)!;
    game.queuePop(b, CONFIG.pop.chainStagger);
    game.queuePop(b, CONFIG.pop.chainStagger); // duplicate: harmless
    game.step(CONFIG.pop.chainStagger / 2);
    expect(b.gone).toBe(false); // not yet due
    game.step(CONFIG.pop.chainStagger);
    expect(b.gone).toBe(true);
    // Popping the already-gone object does nothing.
    const before = game.totalPops;
    game.queuePop(b, 0);
    game.step(0.1);
    expect(game.totalPops).toBe(before);
    void a;
  });
});

describe('game: minimum visible rule', () => {
  it('never stays below 6 objects for longer than 0.5s', () => {
    const { game } = makeGame();
    // Pop five quickly.
    const victims = game.objects.slice(0, 5);
    for (const o of victims) game.tapAt(o.x, o.y);
    expect(game.objects.filter((o) => !o.gone).length).toBeLessThan(6);
    let worst = 0;
    for (let i = 0; i < 100; i += 1) {
      game.step(0.01);
      worst = Math.max(worst, game.belowMinFor);
    }
    expect(worst).toBeLessThanOrEqual(CONFIG.spawn.minVisibleGrace);
    expect(game.objects.length).toBeGreaterThanOrEqual(CONFIG.spawn.minVisible);
  });

  it('grows new ones in on screen at the emptiest position', () => {
    const { game } = makeGame(390, 844, 42, false);
    // One object in a corner; growers should appear away from it.
    game.spawn('bauble', 30, 30);
    for (let i = 0; i < 40; i += 1) game.step(0.04);
    expect(game.objects.length).toBeGreaterThanOrEqual(CONFIG.spawn.minVisible);
    const nearCorner = game.objects.filter(
      (o) => Math.hypot(o.x - 30, o.y - 30) < game.objectRadius,
    );
    // Not every grower crowds the existing one; at least most land away.
    expect(game.objects.length - nearCorner.length).toBeGreaterThan(0);
  });
});

describe('game: physics', () => {
  it('overlapping objects gently push apart', () => {
    const { game } = makeGame(390, 844, 42, false);
    const a = game.spawn('bauble', 190, 400)!;
    const b = game.spawn('bauble', 200, 400)!; // heavy overlap
    const d0 = Math.hypot(a.x - b.x, a.y - b.y);
    for (let i = 0; i < 60; i += 1) game.step(1 / 60);
    const d1 = Math.hypot(a.x - b.x, a.y - b.y);
    expect(d1).toBeGreaterThan(d0);
  });

  it('resize keeps progress and bounds objects', () => {
    const { game } = makeGame();
    const n = game.objects.length;
    game.resize(844, 390);
    expect(game.objects.length).toBe(n);
    for (const o of game.objects) {
      expect(o.x).toBeLessThanOrEqual(844);
      expect(o.r).toBe(game.objectRadius);
    }
  });

  it('outside the spawn grace, overlap never exceeds 10% of a diameter', () => {
    const { game } = makeGame(390, 844, 42, false);
    const a = game.spawn('bauble', 190, 700)!;
    const b = game.spawn('bauble', 200, 700)!; // heavy overlap, low enough to stay on screen
    // Step through the grace window and well past it.
    for (let i = 0; i < 120; i += 1) game.step(1 / 60);
    const ra = a.r * a.growScale;
    const rb = b.r * b.growScale;
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const overlap = ra + rb - dist;
    const maxOverlap = CONFIG.object.maxOverlapFrac * (ra + rb);
    expect(overlap).toBeLessThanOrEqual(maxOverlap + 1); // +1px slack for sway
    // Keep stepping: the bound must hold at every moment, not just at the end.
    for (let i = 0; i < 240; i += 1) {
      game.step(1 / 60);
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      expect(ra + rb - d).toBeLessThanOrEqual(maxOverlap + 1);
    }
  });

  it('every pair respects the overlap bound in all three viewports', () => {
    const grace = CONFIG.object.pushGraceSeconds;
    for (const [w, h] of [[390, 844], [844, 390], [320, 568]] as const) {
      const { game } = makeGame(w, h);
      let worst = 0;
      let worstAt = '';
      for (let i = 0; i < 600; i += 1) {
        game.step(1 / 60);
        const objs = game.objects.filter((o) => !o.gone);
        for (let a = 0; a < objs.length; a += 1) {
          for (let b = a + 1; b < objs.length; b += 1) {
            const A = objs[a];
            const B = objs[b];
            if (game.time - A.born < grace || game.time - B.born < grace) continue;
            const ra = A.r * A.growScale;
            const rb = B.r * B.growScale;
            const d = Math.hypot(A.x - B.x, A.y - B.y);
            // Fraction of a diameter of overlap; the rule allows maxOverlapFrac.
            const frac = (ra + rb - d) / (ra + rb);
            if (frac > worst) {
              worst = frac;
              worstAt = `step ${i} t=${game.time.toFixed(2)} A(${A.id},${A.x.toFixed(0)},${A.y.toFixed(
                0,
              )},g${A.growScale.toFixed(2)},born${A.born.toFixed(2)}) B(${B.id},${B.x.toFixed(
                0,
              )},${B.y.toFixed(0)},g${B.growScale.toFixed(2)},born${B.born.toFixed(2)}) d=${d.toFixed(0)}`;
            }
          }
        }
      }
      // +0.02 slack: sway re-introduces ~1px of drift between corrections.
      expect(worst, `viewport ${w}x${h}: ${worstAt}`).toBeLessThanOrEqual(
        CONFIG.object.maxOverlapFrac + 0.02,
      );
    }
  });

  it('keeps every object full width on screen, including sway, wobble and outline', () => {
    const { game } = makeGame(320, 568, 42);
    const edge = CONFIG.object.edgeMarginFrac;
    for (let i = 0; i < 900; i += 1) {
      game.step(1 / 60);
      // Pop something every second to force replacements too.
      if (i % 60 === 59) {
        const o = game.objects.find((x) => !x.gone);
        if (o) game.tapAt(o.x, o.y);
      }
      for (const o of game.objects) {
        if (o.gone) continue;
        const m = o.r * edge * o.growScale;
        expect(o.x).toBeGreaterThanOrEqual(m - 0.5);
        expect(o.x).toBeLessThanOrEqual(320 - m + 0.5);
      }
    }
  });

  it('hintTap pops without counting as a user touch', () => {
    const { game } = makeGame();
    const t0 = game.lastTouchTime;
    const o: GameObject = game.objects[0];
    game.hintTap(o.x, o.y);
    expect(o.gone).toBe(true);
    expect(game.lastTouchTime).toBe(t0);
    expect(game.hasTouched).toBe(false);
  });
});

describe('game: colour bag', () => {
  it('draws all six colours before repeating, in shuffled batches', () => {
    const { game } = makeGame(390, 844, 42, false);
    const colors: number[] = [];
    for (let i = 0; i < 12; i += 1) {
      const o = game.spawn('bauble', 40 + (i % 4) * 90, 120 + Math.floor(i / 4) * 200)!;
      colors.push(Math.floor(o.variant / 3) % 6);
    }
    // Each batch of six holds every colour exactly once.
    expect(new Set(colors.slice(0, 6)).size).toBe(6);
    expect(new Set(colors.slice(6, 12)).size).toBe(6);
    // The batches are shuffled, not the fixed order 0..5.
    expect(colors.slice(0, 6)).not.toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('a full screen already holds a shuffled spread of colours', () => {
    const { game } = makeGame(390, 844, 7);
    const colors = game.objects.map((o) => Math.floor(o.variant / 3) % 6);
    // With 8+ objects the first six must cover all colours.
    expect(new Set(colors.slice(0, 6)).size).toBe(6);
  });
});