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