// Phase 4: the specials — sprout, cracker, gingerbread man and star.
// Spawn rules (locked before 3 pops, capped on screen, never the same twice
// in a row), the sprout's float and contact pops, the cracker's staggered
// chain, the gingerbread's split and its children, the star's full-screen
// chain, and the min-6 guarantee surviving a star.
import { CONFIG, objectRadius } from '../../src/config';
import { EventBus, type GameEvent } from '../../src/events';
import { Game } from '../../src/game';
import { getDef } from '../../src/objects/registry';
import type { FxApi } from '../../src/types';

const VIEWPORTS = [
  [390, 844],
  [844, 390],
  [320, 568],
] as const;

interface FxCalls {
  puffs: { x: number; y: number }[];
  confetti: { x: number; y: number; count: number }[];
}

/** fx double: records sprout puffs and cracker confetti, ignores the rest. */
function worldFx(): FxApi & { calls: FxCalls } {
  const calls: FxCalls = { puffs: [], confetti: [] };
  return {
    calls,
    ring: () => {},
    sparkleBurst: () => {},
    starBurst: () => {},
    shake: () => {},
    toyJump: () => {},
    splat: () => {},
    puff: (x, y) => {
      calls.puffs.push({ x, y });
    },
    confetti: (x, y, count) => {
      calls.confetti.push({ x, y, count });
    },
    shardBurst: () => {},
    fireworks: () => {},
  };
}

function makeWorld(w: number, h: number, seed = 42, fill = false) {
  const bus = new EventBus();
  const events: GameEvent[] = [];
  bus.on((e) => events.push(e));
  const fx = worldFx();
  const game = new Game({ width: w, height: h, seed, bus, fx, fill });
  return { bus, events, fx, game };
}

function poppedIds(events: GameEvent[]): number[] {
  const out: number[] = [];
  for (const e of events) if (e.type === 'popped') out.push(e.objectId);
  return out;
}

/** Spawn and pop n baubles at the centre so specials unlock. The spawned
 * bauble sits at distance 0 from the tap point, so it is always the one
 * popped — even in a filled world. */
function popN(game: Game, n: number): void {
  for (let i = 0; i < n; i += 1) {
    const o = game.spawn('bauble', game.width / 2, game.height / 2);
    expect(o).not.toBeNull();
    game.popAt(o!.x, o!.y, o!.r + 4);
  }
}

describe('phase 4: special spawn rules', () => {
  it('no specials before the minimum pops, then roughly a fifth of spawns', () => {
    for (const [w, h] of VIEWPORTS) {
      const { game } = makeWorld(w, h);
      // Before minPopsBefore: nothing spawns as a special, not even on request.
      for (let i = 0; i < 100; i += 1) {
        const o = game.spawn();
        expect(o).not.toBeNull();
        expect(getDef(o!.type).special).toBeFalsy();
      }
      expect(game.spawn('sprout')).toBeNull();
      expect(game.spawn('cracker')).toBeNull();
      expect(game.spawn('gingerbread')).toBeNull();
      expect(game.spawn('star')).toBeNull();

      popN(game, CONFIG.special.minPopsBefore);

      // Now specials appear at about CONFIG.special.chance of spawns. Each
      // special is removed as it appears so the on-screen cap cannot stop
      // further ones.
      let specials = 0;
      const seq: string[] = [];
      for (let i = 0; i < 400; i += 1) {
        const o = game.spawn();
        expect(o).not.toBeNull();
        if (getDef(o!.type).special) {
          specials += 1;
          seq.push(o!.type);
          game.objects = game.objects.filter((x) => x.id !== o!.id);
        }
      }
      const expected = 400 * CONFIG.special.chance;
      expect(specials).toBeGreaterThan(expected * 0.4);
      expect(specials).toBeLessThan(expected * 1.8);
      // Never the same special type twice in a row.
      for (let i = 1; i < seq.length; i += 1) {
        expect(seq[i]).not.toBe(seq[i - 1]);
      }
    }
  });

  it('caps specials on screen, and ignoreSpecialRules bypasses the cap', () => {
    for (const [w, h] of VIEWPORTS) {
      const { game } = makeWorld(w, h);
      popN(game, CONFIG.special.minPopsBefore);
      const a = game.spawn('sprout', w / 2, h / 2);
      expect(a).not.toBeNull();
      const b = game.spawn('cracker', w / 4, h / 2);
      expect(b).not.toBeNull();
      // The cap is reached: further specials are refused...
      expect(game.spawn('star', (3 * w) / 4, h / 2)).toBeNull();
      expect(game.spawn('gingerbread', w / 2, h / 4)).toBeNull();
      // ...unless explicitly asked to ignore the rules (gingerbread children).
      const free = game.spawn('star', w / 2, (3 * h) / 4, { ignoreSpecialRules: true });
      expect(free).not.toBeNull();
    }
  });
});

describe('phase 4: the sprout', () => {
  it('once popped loose: floats, puffs, stays on screen, pops what it touches, then itself', () => {
    for (const [w, h] of VIEWPORTS) {
      const { events, fx, game } = makeWorld(w, h);
      popN(game, CONFIG.special.minPopsBefore);
      // No replacements: another special among them could end the flight early.
      Object.assign(game, { growTimer: -1e9, replaceTimer: -1e9 });
      const tied = game.spawn('sprout', w / 2, h / 2);
      expect(tied).not.toBeNull();
      const r = tied!.r;
      // Popping it lets it loose; the flying one takes its place.
      expect(game.popAt(tied!.x, tied!.y, r + 4)).toBe(tied);
      expect(events.filter((e) => e.type === 'sproutLaunched').length).toBe(1);
      const sprout = game.objects.find((o) => o.type === 'sprout' && !o.gone);
      expect(sprout).toBeDefined();
      // A neighbour right next to it gets popped by contact.
      const neighbour = game.spawn('bauble', w / 2 + r * 0.5, h / 2);
      expect(neighbour).not.toBeNull();
      // It has been in the sky a while: brand new arrivals are left alone.
      neighbour!.born -= CONFIG.spawn.contactGraceSeconds;

      const x0 = sprout!.x;
      const y0 = sprout!.y;
      const dt = 1 / 60;
      // Slack for one frame of wander plus push-apart kicks; the update clamps
      // back inside the margin on the next frame.
      const slack = 8;
      const m = r * CONFIG.object.edgeMarginFrac;
      let moved = 0;
      let steps = 0;
      const maxSteps = Math.ceil((CONFIG.sprout.seconds + 0.5) / dt);
      while (!sprout!.gone && steps < maxSteps) {
        game.step(dt);
        steps += 1;
        expect(sprout!.x).toBeGreaterThanOrEqual(m - slack);
        expect(sprout!.x).toBeLessThanOrEqual(w - m + slack);
        expect(sprout!.y).toBeGreaterThanOrEqual(m - slack);
        expect(sprout!.y).toBeLessThanOrEqual(h - m + slack);
        moved = Math.max(moved, Math.hypot(sprout!.x - x0, sprout!.y - y0));
      }
      // Contact-pop: the neighbour is gone.
      expect(neighbour!.gone).toBe(true);
      // It actually wandered.
      expect(moved).toBeGreaterThan(10);
      // It puffed green clouds along the way (one per puffEvery seconds).
      expect(fx.calls.puffs.length).toBeGreaterThanOrEqual(10);
      // Self-pop right at the end of its float, with a second popped event
      // (the first one was the tap that let it loose).
      expect(sprout!.gone).toBe(true);
      expect(steps * dt).toBeGreaterThanOrEqual(CONFIG.sprout.seconds - 0.05);
      expect(steps * dt).toBeLessThanOrEqual(CONFIG.sprout.seconds + 0.1);
      const self = events.filter((e) => e.type === 'popped' && e.objectType === 'sprout');
      expect(self.length).toBe(2);
    }
  });
});

describe('phase 4: the cracker', () => {
  it('bangs confetti and pops nearby objects nearest-first, staggered', () => {
    for (const [w, h] of VIEWPORTS) {
      const { events, fx, game } = makeWorld(w, h);
      popN(game, CONFIG.special.minPopsBefore);
      const r = objectRadius(w, h);
      const cx = w / 2;
      const cy = h / 2;
      const cracker = game.spawn('cracker', cx, cy);
      expect(cracker).not.toBeNull();
      // All three fit on screen at every viewport, and the far one is well
      // outside the blast radius.
      const near1 = game.spawn('bauble', cx + r * 1.5, cy);
      const near2 = game.spawn('bauble', cx, cy - r * 2.5);
      const far = game.spawn('bauble', w * 0.92, h * 0.92);
      expect(near1).not.toBeNull();
      expect(near2).not.toBeNull();
      expect(far).not.toBeNull();
      const baseline = events.length; // ignore the popN setup pops

      // Pop the cracker: it is the only poppable within r + 4 of its centre.
      const popped = game.popAt(cx, cy, r + 4);
      expect(popped?.id).toBe(cracker!.id);
      expect(cracker!.gone).toBe(true);

      // Confetti at the cracker's position.
      expect(fx.calls.confetti.length).toBe(1);
      expect(fx.calls.confetti[0].count).toBe(CONFIG.cracker.paperCount);
      expect(Math.abs(fx.calls.confetti[0].x - cx)).toBeLessThan(1);
      expect(Math.abs(fx.calls.confetti[0].y - cy)).toBeLessThan(1);

      // Staggered chain, nearest first: 0.07s, then 0.14s. The far one is
      // outside the radius and never joins.
      game.step(0.05); // before the first stagger
      expect(near1!.gone).toBe(false);
      expect(near2!.gone).toBe(false);
      game.step(0.03); // t = 0.08 >= 0.07: near1 pops, near2 not yet
      expect(near1!.gone).toBe(true);
      expect(near2!.gone).toBe(false);
      game.step(0.07); // t = 0.15 >= 0.14
      expect(near2!.gone).toBe(true);
      expect(far!.gone).toBe(false);

      expect(poppedIds(events.slice(baseline))).toEqual([cracker!.id, near1!.id, near2!.id]);
    }
  });
});

describe('phase 4: the gingerbread man', () => {
  it('splits into three unpoppable children that fly apart, and children do not split', () => {
    for (const [w, h] of VIEWPORTS) {
      const { events, game } = makeWorld(w, h);
      popN(game, CONFIG.special.minPopsBefore);
      const r = objectRadius(w, h);
      const gb = game.spawn('gingerbread', w / 2, h / 2);
      expect(gb).not.toBeNull();
      game.popAt(w / 2, h / 2, r + 4);
      expect(gb!.gone).toBe(true);
      // The giggle sound is driven by the popped event.
      const gigglePop = events.find((e) => e.type === 'popped' && e.objectType === 'gingerbread');
      expect(gigglePop).toBeDefined();

      const children = game.objects.filter((o) => o.type === 'gingerbread' && !o.gone);
      expect(children.length).toBe(CONFIG.gingerbread.children);
      for (const c of children) {
        expect(c.r).toBeCloseTo(r * CONFIG.gingerbread.childScale, 1);
        // Not poppable for a moment...
        expect(game.canPop(c)).toBe(false);
      }
      expect(game.popAllWithin(w / 2, h / 2, r * 3, gb!.id).length).toBe(0);

      // ...then they fly apart and become poppable.
      game.step(0.3);
      for (const c of children) {
        expect(game.canPop(c)).toBe(true);
      }
      let maxSep = 0;
      for (let i = 0; i < children.length; i += 1) {
        for (let j = i + 1; j < children.length; j += 1) {
          const d = Math.hypot(children[i].x - children[j].x, children[i].y - children[j].y);
          maxSep = Math.max(maxSep, d);
        }
      }
      expect(maxSep).toBeGreaterThan(r * 0.3);

      // A child pops without spawning grandchildren.
      const before = game.objects.filter((o) => o.type === 'gingerbread' && !o.gone).length;
      const child = children[0];
      game.popAt(child.x, child.y, child.r + 4);
      expect(child.gone).toBe(true);
      const after = game.objects.filter((o) => o.type === 'gingerbread' && !o.gone).length;
      expect(after).toBe(before - 1);
    }
  });
});

describe('phase 4: the smiling star', () => {
  it('pops everything visible, nearest first', () => {
    for (const [w, h] of VIEWPORTS) {
      const { events, game } = makeWorld(w, h);
      popN(game, CONFIG.special.minPopsBefore);
      const r = objectRadius(w, h);
      const cx = w / 2;
      const cy = h / 2;
      const star = game.spawn('star', cx, cy);
      expect(star).not.toBeNull();
      const baseline = events.length; // ignore the popN setup pops
      // Eight baubles scattered well away from the star and each other.
      const spots: [number, number][] = [
        [0.5, 0.12],
        [0.5, 0.88],
        [0.12, 0.5],
        [0.88, 0.5],
        [0.2, 0.2],
        [0.8, 0.2],
        [0.2, 0.8],
        [0.8, 0.8],
      ];
      const bobs = spots.map(([fx2, fy2]) => game.spawn('bauble', w * fx2, h * fy2));
      for (const b of bobs) expect(b).not.toBeNull();
      for (const b of bobs) {
        expect(Math.hypot(b!.x - cx, b!.y - cy)).toBeGreaterThan(r + 4);
      }

      // Expected order: distance from the star at pop time.
      const expected = bobs
        .map((b) => ({ id: b!.id, d: Math.hypot(b!.x - cx, b!.y - cy) }))
        .sort((a, b) => a.d - b.d)
        .map((e) => e.id);

      const popped = game.popAt(cx, cy, r + 4);
      expect(popped?.id).toBe(star!.id);
      expect(star!.gone).toBe(true);

      // Staggered chain: nothing pops in the first 0.05s, and eight bobs at
      // 0.07s apart are all gone by 0.56s + one frame.
      game.step(0.05);
      for (const b of bobs) expect(b!.gone).toBe(false);
      game.step(0.6);
      for (const b of bobs) expect(b!.gone).toBe(true);

      const order = poppedIds(events.slice(baseline));
      expect(order[0]).toBe(star!.id);
      expect(order.slice(1)).toEqual(expected);
    }
  });

  it('never leaves fewer than 6 objects for longer than the grace period', () => {
    for (const [w, h] of VIEWPORTS) {
      const { game } = makeWorld(w, h, 42, true);
      popN(game, CONFIG.special.minPopsBefore);
      const r = objectRadius(w, h);
      // Find a spot at least 1.2r from every object so the pop tap can only
      // hit the star.
      let sx = 0;
      let sy = 0;
      let found = false;
      for (let gx = 1; gx <= 7 && !found; gx += 1) {
        for (let gy = 1; gy <= 7 && !found; gy += 1) {
          const x = (w * gx) / 8;
          const y = (h * gy) / 8;
          let clear = true;
          for (const o of game.objects) {
            if (!o.gone && Math.hypot(o.x - x, o.y - y) < r * 1.2) {
              clear = false;
              break;
            }
          }
          if (clear) {
            sx = x;
            sy = y;
            found = true;
          }
        }
      }
      expect(found).toBe(true);
      const star = game.spawn('star', sx, sy);
      expect(star).not.toBeNull();
      const popped = game.popAt(sx, sy, r + 4);
      expect(popped?.id).toBe(star!.id);

      // The star chains everything away; growers and replacements must refill
      // the sky within the min-visible grace.
      const dt = 1 / 60;
      let maxBelow = 0;
      for (let i = 0; i < 180; i += 1) {
        game.step(dt);
        maxBelow = Math.max(maxBelow, game.belowMinFor);
      }
      expect(maxBelow).toBeLessThan(CONFIG.spawn.minVisibleGrace);
      const alive = game.objects.filter((o) => !o.gone).length;
      expect(alive).toBeGreaterThanOrEqual(CONFIG.spawn.minVisible);
    }
  });
});