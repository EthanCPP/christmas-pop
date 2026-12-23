import { CONFIG } from '../../src/config';
import { EventBus } from '../../src/events';
import { Game } from '../../src/game';
import { HintHand } from '../../src/hand';
import { mulberry32 } from '../../src/rng';
import type { FxApi } from '../../src/types';

function stubFx(): FxApi {
  return {
    ring: () => {}, sparkleBurst: () => {}, starBurst: () => {}, shake: () => {},
    toyJump: () => {}, splat: () => {}, puff: () => {}, confetti: () => {},
    shardBurst: () => {}, fireworks: () => {},
  };
}

function make() {
  const bus = new EventBus();
  const game = new Game({ width: 390, height: 844, seed: 3, bus, fx: stubFx() });
  const hand = new HintHand(game, mulberry32(99));
  return { game, hand };
}

describe('hint hand', () => {
  it('appears before the first touch', () => {
    const { game, hand } = make();
    expect(hand.active).toBe(false);
    hand.step(1 / 60); // idle is already true (never touched)
    expect(hand.active).toBe(true);
    expect(game.totalPops).toBe(0);
  });

  it('taps a real object after moving and tapping', () => {
    const { game, hand } = make();
    // Move (0.55s) then tap (0.12s).
    for (let i = 0; i < 45; i += 1) hand.step(1 / 60);
    for (let i = 0; i < 10; i += 1) hand.step(1 / 60);
    expect(game.totalPops).toBe(1);
  });

  it('appears again after 5s without a touch', () => {
    const { game, hand } = make();
    game.tapAt(game.objects[0].x, game.objects[0].y); // user touched
    for (let i = 0; i < 30; i += 1) hand.step(1 / 60);
    expect(hand.active).toBe(false);
    // Advance past the idle window.
    game.step(CONFIG.hint.idleSeconds + 0.1);
    hand.step(1 / 60);
    expect(hand.active).toBe(true);
  });

  it('disappears when the user touches', () => {
    const { game, hand } = make();
    hand.step(1 / 60);
    expect(hand.active).toBe(true);
    game.tapAt(game.objects[0].x, game.objects[0].y);
    for (let i = 0; i < 30; i += 1) hand.step(1 / 60);
    expect(hand.active).toBe(false);
  });
});