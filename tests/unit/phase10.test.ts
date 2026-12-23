// Phase 10: the wind-down moment. After every third party a calm window
// starts: objects rise slower for ~20s, popping keeps working, and the
// window never starts early — only on every third party.
//
// The rise-speed measurement runs in a quiet world (no party grid): the
// burst fills the sky on a dense grid whose push-apart settle would kick
// any freshly spawned object around, contaminating the measurement. The
// party-driven world still proves the trigger, the duration and that
// popping keeps working inside the window.
import { CONFIG } from '../../src/config';
import { EventBus, type GameEvent } from '../../src/events';
import { Game } from '../../src/game';
import type { FxApi } from '../../src/types';

const VIEWPORTS = [
  [390, 844],
  [844, 390],
  [320, 568],
] as const;

/** fx double: ignores everything. */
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
  return { bus, events, game };
}

/** One full party, the way the tree emits it. */
function party(bus: EventBus): void {
  bus.emit({ type: 'partyStarted' });
  bus.emit({ type: 'partyEnded' });
}

/**
 * Fill the sky quietly: targetCount baubles just below the bottom edge —
 * exactly where real replacements rise from — with the spawn timers parked,
 * because objects below the edge do not count as being on screen, plus one
 * lone object mid-sky for a clean rise measurement. The fillers stay far below it (half a screen or more)
 * and share one y, so the push-apart settle can never reach the measured
 * object within the measurement window.
 */
function quietWorld(w: number, h: number) {
  const world = makeWorld(w, h);
  const { game } = world;
  const r = game.objectRadius;
  for (let i = 0; i < game.targetCount; i += 1) {
    game.spawn('bauble', ((i + 0.5) / game.targetCount) * w, h + r);
  }
  Object.assign(game, { growTimer: -1e9, replaceTimer: -1e9 });
  return world;
}

const DT = 1 / 60;

describe('phase 10: the wind-down moment', () => {
  it('starts only on the third party, lasts ~20s and keeps popping working', () => {
    for (const [w, h] of VIEWPORTS) {
      const { bus, events, game } = makeWorld(w, h);
      const cfg = CONFIG.windDown;
      // Two parties: no window yet, and no started event.
      party(bus);
      party(bus);
      expect(game.windDownT).toBe(0);
      expect(game.windDownActive).toBe(false);
      expect(events.filter((e) => e.type === 'windDownStarted').length).toBe(0);
      // The third party opens the window.
      party(bus);
      expect(game.partyCount).toBe(3);
      expect(game.windDownT).toBe(cfg.seconds);
      expect(game.windDownActive).toBe(true);
      expect(events.filter((e) => e.type === 'windDownStarted').length).toBe(1);

      // Popping still works throughout the window. The party burst clamps
      // every object to 0.58h, so 0.8h is clear of the grid and of the
      // touch radius around it.
      const o = game.spawn('bauble', w / 2, h * 0.8)!;
      const hit = game.tapAt(o.x, o.y);
      expect(hit).toBe(o);
      expect(o.gone).toBe(true);

      // The window ends on its own, ~cfg.seconds after the party.
      let t = 0;
      while (game.windDownActive && t < cfg.seconds + 2) {
        game.step(DT);
        t += DT;
      }
      expect(t).toBeGreaterThanOrEqual(cfg.seconds - 0.1);
      expect(t).toBeLessThanOrEqual(cfg.seconds + 0.2);
      expect(game.windDownT).toBe(0);
      expect(game.windDownActive).toBe(false);
      expect(events.filter((e) => e.type === 'windDownEnded').length).toBe(1);
    }
  });

  it('objects rise by exactly riseMult during the window and normally outside it', () => {
    for (const [w, h] of VIEWPORTS) {
      const cfg = CONFIG.windDown;
      const normalSpeed = h / CONFIG.object.riseSeconds;
      // During the window the rise is exactly riseMult of normal. The
      // window is opened directly here: the trigger path is proven above,
      // and a party-filled sky would contaminate the measurement.
      const slow = quietWorld(w, h);
      slow.game.windDownT = cfg.seconds;
      const o = slow.game.spawn('bauble', w / 2, h * 0.5)!;
      const y0 = o.y;
      for (let i = 0; i < 60; i += 1) slow.game.step(DT);
      const dy = y0 - o.y;
      expect(dy).toBeCloseTo(normalSpeed * o.riseFactor * cfg.riseMult * 1.0, 3);
      expect(dy).toBeLessThan(normalSpeed * o.riseFactor * 1.0);
      // Outside the window (a fresh quiet world) the rise is back to
      // normal. Each phase gets its own world so the fillers' slow rise
      // cannot close the gap onto the next measured object.
      const normal = quietWorld(w, h);
      const o2 = normal.game.spawn('bauble', w / 2, h * 0.5)!;
      const y1 = o2.y;
      for (let i = 0; i < 60; i += 1) normal.game.step(DT);
      expect(y1 - o2.y).toBeCloseTo(normalSpeed * o2.riseFactor * 1.0, 3);
    }
  });

  it('recurs only on every third party', () => {
    const { bus, game } = makeWorld(390, 844);
    const cfg = CONFIG.windDown;
    party(bus);
    party(bus);
    party(bus); // third: window opens
    expect(game.windDownActive).toBe(true);
    // Let it run out.
    for (let i = 0; i < Math.ceil((cfg.seconds + 0.5) / DT); i += 1) game.step(DT);
    expect(game.windDownActive).toBe(false);
    // Parties four and five: still quiet.
    party(bus);
    expect(game.windDownActive).toBe(false);
    expect(game.windDownT).toBe(0);
    party(bus);
    expect(game.windDownActive).toBe(false);
    // The sixth party opens the next window.
    party(bus);
    expect(game.partyCount).toBe(6);
    expect(game.windDownT).toBe(cfg.seconds);
    expect(game.windDownActive).toBe(true);
  });
});