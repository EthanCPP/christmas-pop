// Phase 9: Santa's sleigh. A decorative crossing along the top of the
// screen every 30–45s; a tap on it drops three poppable presents and never
// blocks the objects underneath.
import { CONFIG } from '../../src/config';
import { EventBus, type GameEvent } from '../../src/events';
import { Game } from '../../src/game';
import type { FxApi } from '../../src/types';

const VIEWPORTS = [
  [390, 844],
  [844, 390],
  [320, 568],
] as const;

const DT = 1 / 60;

/** fx double: counts sparkle bursts (the crowded-sky drop uses one). */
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

function count(events: GameEvent[], type: string): number {
  return events.filter((e) => e.type === type).length;
}

/** Put the sleigh mid-screen right now, bypassing the countdown. */
function forceSleigh(game: Game): void {
  game.sleigh.active = true;
  game.sleigh.dir = 1;
  game.sleigh.x = game.width / 2;
  game.sleigh.y = game.height * CONFIG.sleigh.yFrac;
}

describe('phase 9: the sleigh', () => {
  it('crosses every 30–45 seconds, and only crosses for a few seconds', () => {
    for (const [w, h] of VIEWPORTS) {
      const { game } = makeWorld(w, h, 42);
      const cfg = CONFIG.sleigh;
      let prevActive = game.sleigh.active;
      let firstArrival: number | null = null;
      let firstDeparture: number | null = null;
      let secondArrival: number | null = null;
      // Worst case: 45s gap + 6s crossing + 45s gap, with room to spare.
      for (let i = 0; i < Math.ceil(120 / DT); i += 1) {
        game.step(DT);
        if (game.sleigh.active && !prevActive) {
          if (firstArrival === null) firstArrival = game.time;
          else if (secondArrival === null) {
            secondArrival = game.time;
            break;
          }
        }
        if (!game.sleigh.active && prevActive && firstDeparture === null) {
          firstDeparture = game.time;
        }
        prevActive = game.sleigh.active;
      }

      // The first crossing arrives inside the 30–45s window.
      expect(firstArrival).not.toBeNull();
      expect(firstArrival!).toBeGreaterThanOrEqual(cfg.minGapSeconds - 1e-9);
      expect(firstArrival!).toBeLessThan(cfg.maxGapSeconds + DT + 1e-9);

      // It crosses in about crossSeconds, then goes quiet for 30–45s.
      expect(firstDeparture).not.toBeNull();
      expect(firstDeparture! - firstArrival!).toBeCloseTo(cfg.crossSeconds, 1);
      expect(secondArrival).not.toBeNull();
      const gap = secondArrival! - firstDeparture!;
      expect(gap).toBeGreaterThanOrEqual(cfg.minGapSeconds - DT - 1e-9);
      expect(gap).toBeLessThan(cfg.maxGapSeconds + 2 * DT + 1e-9);

      // The sleigh is decorative: it is never an object in the list.
      expect(game.objects.some((o) => o.type === 'sleigh')).toBe(false);
    }
  });

  it('a tap on the sleigh drops exactly three poppable presents and never blocks', () => {
    for (const [w, h] of VIEWPORTS) {
      const { events, game } = makeWorld(w, h);
      // Spend the first-touch grant so object choice is distance-based.
      game.tapAt(-100, -100);
      const emptyBefore = count(events, 'emptyTap');

      forceSleigh(game);
      // A bait object right under the sleigh: the tap must pop it too.
      const bait = game.spawn('bauble', game.sleigh.x, game.sleigh.y + game.objectRadius)!;
      expect(bait).not.toBeNull();

      const tapped = game.tapAt(game.sleigh.x, game.sleigh.y);

      // Exactly three presents, dropped below the sleigh.
      const presents = game.objects.filter((o) => o.type === 'present' && !o.gone);
      expect(presents.length).toBe(CONFIG.sleigh.presents);
      for (const p of presents) {
        expect(p.y).toBeGreaterThan(game.sleigh.y);
        // The dropping tap must not pop its own presents...
        expect(p.gone).toBe(false);
        expect(game.canPop(p)).toBe(false); // ...they get a short grace first.
      }
      const dropEvents = events.filter((e) => e.type === 'sleighDropped');
      expect(dropEvents.length).toBe(1);
      expect((dropEvents[0] as { presents: number }).presents).toBe(CONFIG.sleigh.presents);

      // Nothing was blocked: the bait under the sleigh popped anyway, and
      // the drop replaced the empty-sky tinkle (no new emptyTap).
      expect(tapped).toBe(bait);
      expect(bait.gone).toBe(true);
      expect(count(events, 'emptyTap')).toBe(emptyBefore);

      // After the grace, the presents are ordinary poppable objects.
      for (let i = 0; i < Math.ceil((CONFIG.sleigh.dropGraceSeconds + 0.05) / DT); i += 1) {
        game.step(DT);
      }
      for (const p of presents) expect(game.canPop(p)).toBe(true);
      expect(game.tapAt(presents[0].x, presents[0].y)?.type).toBe('present');
      expect(presents[0].gone).toBe(true);

      // The sleigh itself survived the tap and keeps flying.
      expect(game.sleigh.active).toBe(true);
    }
  });

  it('a crowded sky gets sparkles instead of presents, never growth', () => {
    for (const [w, h] of VIEWPORTS) {
      const { events, game, sparkles } = makeWorld(w, h);
      // Spend the first-touch grant first: it pops the nearest object
      // wherever the tap lands, which would thin the crowd below.
      game.tapAt(-100, -100);
      const emptyBefore = count(events, 'emptyTap');
      // Park the sky at the cap, well away from the sleigh band.
      const m = game.objectRadius * CONFIG.object.edgeMarginFrac;
      for (let i = 0; i < CONFIG.sleigh.crowdCap; i += 1) {
        const x = m + ((i * 53) % Math.max(1, w - 2 * m));
        const y = h * 0.6 + (i % 7) * game.objectRadius * 0.4;
        expect(game.spawn('bauble', x, y)).not.toBeNull();
      }

      forceSleigh(game);
      game.tapAt(game.sleigh.x, game.sleigh.y);

      const dropEvents = events.filter((e) => e.type === 'sleighDropped');
      expect(dropEvents.length).toBe(1);
      expect((dropEvents[0] as { presents: number }).presents).toBe(0);
      expect(sparkles.length).toBeGreaterThan(0);
      // No presents, no new objects, no empty-sky tinkle on top.
      expect(game.objects.filter((o) => o.type === 'present').length).toBe(0);
      expect(game.objects.length).toBe(CONFIG.sleigh.crowdCap);
      expect(count(events, 'emptyTap')).toBe(emptyBefore);
    }
  });
});