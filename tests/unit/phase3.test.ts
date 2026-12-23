// Phase 3: the tree, its flying lights and the party. Lights land, the
// party runs for its duration with fireworks inside the safe sky area,
// pops keep working during it, rotation mid-party is safe, and a second
// round starts clean.
import { CONFIG } from '../../src/config';
import { EventBus, type GameEvent } from '../../src/events';
import { Game } from '../../src/game';
import { mulberry32 } from '../../src/rng';
import { Tree, type TreeFx } from '../../src/tree';
import type { FxApi } from '../../src/types';

const VIEWPORTS = [
  [390, 844],
  [844, 390],
  [320, 568],
] as const;

interface FxCalls {
  fireworks: { x: number; y: number }[];
  sendLight: { onArrive: () => void }[];
}

/** fx double: records what the tree sends, ignores everything else. */
function worldFx(): FxApi & TreeFx & { calls: FxCalls } {
  const calls: FxCalls = { fireworks: [], sendLight: [] };
  return {
    calls,
    ring: () => {},
    sparkleBurst: () => {},
    starBurst: () => {},
    shake: () => {},
    toyJump: () => {},
    splat: () => {},
    puff: () => {},
    confetti: () => {},
    shardBurst: () => {},
    fireworks: (x, y) => {
      calls.fireworks.push({ x, y });
    },
    sendLight: (_x0, _y0, _x1, _y1, onArrive) => {
      calls.sendLight.push({ onArrive });
    },
  };
}

function makeWorld(w: number, h: number, seed = 42) {
  const bus = new EventBus();
  const events: GameEvent[] = [];
  bus.on((e) => events.push(e));
  const fx = worldFx();
  const game = new Game({ width: w, height: h, seed, bus, fx, fill: false });
  const tree = new Tree({
    bus,
    fx,
    rng: mulberry32(seed ^ 0x7f4a7c15),
    width: w,
    height: h,
  });
  return { bus, events, fx, game, tree };
}

type World = ReturnType<typeof makeWorld>;

/** Pop 25 baubles (one light each), then land every light in order. */
function lightAllBulbs(world: World, w: number, h: number): void {
  const { game, fx } = world;
  for (let i = 0; i < CONFIG.tree.bulbs; i += 1) {
    const o = game.spawn('bauble', w / 2, h / 2);
    expect(o).not.toBeNull();
    game.popAt(o!.x, o!.y, o!.r + 4);
  }
  const pending = fx.calls.sendLight.splice(0, fx.calls.sendLight.length);
  expect(pending.length).toBe(CONFIG.tree.bulbs);
  for (const l of pending) l.onArrive();
}

function count(events: GameEvent[], type: string): number {
  return events.filter((e) => e.type === type).length;
}

describe('phase 3: lights start the party', () => {
  it('25 lights light every bulb, burst the sky and run for partySeconds', () => {
    for (const [w, h] of VIEWPORTS) {
      const world = makeWorld(w, h);
      const { events, fx, game, tree } = world;
      expect(tree.bulbPositions.length).toBe(CONFIG.tree.bulbs);

      lightAllBulbs(world, w, h);
      expect(tree.partyActive).toBe(true);
      expect(tree.litCount).toBe(CONFIG.tree.bulbs);
      expect(count(events, 'lightLanded')).toBe(CONFIG.tree.bulbs);
      expect(count(events, 'partyStarted')).toBe(1);

      // The party burst fills the sky up to partyObjects (the screen was
      // empty before: fill:false and every pop removed its object).
      const alive = game.objects.filter((o) => !o.gone).length;
      expect(alive).toBe(CONFIG.tree.partyObjects);

      // Run the party out on sim time.
      const dt = 1 / 60;
      const steps = Math.ceil(CONFIG.tree.partySeconds / dt) + 2;
      for (let i = 0; i < steps; i += 1) tree.step(dt);

      expect(tree.partyActive).toBe(false);
      expect(tree.litCount).toBe(0); // bulbs go out after the party
      expect(count(events, 'partyEnded')).toBe(1);

      // Roughly two fireworks per second for the whole party, each inside
      // the safe sky area (the flash-safety rule).
      const expected = Math.floor(CONFIG.tree.partySeconds / CONFIG.tree.partyFireworkEvery);
      expect(Math.abs(fx.calls.fireworks.length - expected)).toBeLessThanOrEqual(1);
      const a = CONFIG.tree.fireworkArea;
      for (const f of fx.calls.fireworks) {
        expect(f.x).toBeGreaterThanOrEqual(a.xMin * w - 0.001);
        expect(f.x).toBeLessThanOrEqual(a.xMax * w + 0.001);
        expect(f.y).toBeGreaterThanOrEqual(a.yMin * h - 0.001);
        expect(f.y).toBeLessThanOrEqual(a.yMax * h + 0.001);
      }
    }
  });
});

describe('phase 3: the party never stops the tapping', () => {
  it('pops keep counting during the party and no more lights are sent', () => {
    for (const [w, h] of VIEWPORTS) {
      const world = makeWorld(w, h);
      const { events, fx, game, tree } = world;
      lightAllBulbs(world, w, h);
      expect(tree.partyActive).toBe(true);
      fx.calls.sendLight.length = 0;

      const popsBefore = game.totalPops;
      for (let i = 0; i < 3; i += 1) {
        const o = game.spawn('bauble', w / 2, h * 0.3);
        expect(game.popAt(o!.x, o!.y, o!.r + 4)).not.toBeNull();
      }
      expect(game.totalPops).toBe(popsBefore + 3);
      expect(count(events, 'popped')).toBe(popsBefore + 3);
      // Every bulb is already lit: a pop must not queue another light.
      expect(fx.calls.sendLight.length).toBe(0);

      // The party carries on regardless.
      tree.step(0.5);
      expect(tree.partyActive).toBe(true);
    }
  });
});

describe('phase 3: rotation and the second round', () => {
  it('pauses when not stepped, survives a rotation and restarts clean', () => {
    for (const [w, h] of VIEWPORTS) {
      const [w2, h2] = [h, w];
      const world = makeWorld(w, h);
      const { events, fx, game, tree } = world;
      lightAllBulbs(world, w, h);
      expect(tree.partyActive).toBe(true);

      // Party time only advances on step: a hidden tab simply pauses it.
      expect(tree.partyT).toBe(0);
      expect(fx.calls.fireworks.length).toBe(0);
      tree.step(0.25);
      expect(tree.partyT).toBeGreaterThan(0.2);
      expect(tree.partyT).toBeLessThan(0.3);

      // Rotate mid-party: bulbs relayout inside the new bounds and the
      // party keeps running.
      tree.resize(w2, h2);
      expect(tree.bulbPositions.length).toBe(CONFIG.tree.bulbs);
      for (const b of tree.bulbPositions) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x).toBeLessThanOrEqual(w2);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeLessThanOrEqual(h2);
      }
      expect(tree.partyActive).toBe(true);

      // Run the party out; it ended once, cleanly.
      const dt = 1 / 60;
      for (let i = 0; i < Math.ceil(CONFIG.tree.partySeconds / dt); i += 1) {
        tree.step(dt);
      }
      expect(tree.partyActive).toBe(false);
      expect(count(events, 'partyEnded')).toBe(1);
      expect(fx.calls.fireworks.length).toBeGreaterThan(0);

      // Second round: one pop sends exactly one light, it lands, and no
      // party starts before all 25 are lit again.
      fx.calls.sendLight.length = 0;
      const o = game.spawn('bauble', w2 / 2, h2 / 2);
      expect(game.popAt(o!.x, o!.y, o!.r + 4)).not.toBeNull();
      expect(fx.calls.sendLight.length).toBe(1);
      fx.calls.sendLight[0].onArrive();
      expect(tree.litCount).toBe(1);
      expect(tree.partyActive).toBe(false);
    }
  });
});