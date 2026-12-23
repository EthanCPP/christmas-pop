import type { GameEvent } from './events';
import type { RNG } from './rng';

// A poppable object in the world.
export interface GameObject {
  id: number;
  type: string; // registry key
  x: number; // centre, CSS px
  y: number;
  r: number;
  variant: number; // picks colours / decorations from the def
  born: number; // game time when spawned
  riseFactor: number; // 1 +/- riseVariation
  swayPhase: number;
  wobblePhase: number;
  growScale: number; // 0..1, for on-screen growers (starts at 1)
  vx: number; // push-apart velocity
  vy: number;
  gone: boolean;
  poppable: boolean;
  poppableAt: number; // game time before which it cannot be popped
  data: Record<string, number | boolean>; // per-type state
}

// What an object's onPop() may use. Created by the rules layer; object files
// never import drawing or audio engines directly.
export interface PopContext {
  game: {
    time: number;
    width: number;
    height: number;
    rng: RNG;
    objects: readonly GameObject[];
    queuePop(obj: GameObject, delay: number): void;
    popAt(x: number, y: number, radius: number, excludeId?: number): GameObject | null;
    popAllWithin(x: number, y: number, radius: number, excludeId?: number): GameObject[];
    pushNearby(x: number, y: number, radius: number, strength: number): void;
    spawn(
      type?: string,
      x?: number,
      y?: number,
      opts?: { grow?: boolean; ignoreSpecialRules?: boolean },
    ): GameObject | null;
  };
  fx: FxApi;
  emit(event: GameEvent): void;
  rng: RNG;
  time: number;
}

// Effects API implemented by fx.ts (particles, rings, toys, splats, ...).
export interface FxApi {
  ring(x: number, y: number, radius: number, color: string): void;
  sparkleBurst(x: number, y: number, count: number): void;
  starBurst(x: number, y: number): void; // empty-sky tap
  shake(px: number, seconds: number): void;
  toyJump(x: number, y: number, radius: number, variant: number): void;
  splat(x: number, y: number, radius: number): void;
  puff(x: number, y: number): void;
  confetti(x: number, y: number, count: number): void;
  shardBurst(x: number, y: number, radius: number, variant: number): void;
  fireworks(x: number, y: number): void;
}

// One object type. Each type is one file; adding a type must not mean
// editing the main loop.
export interface ObjectTypeDef {
  type: string;
  weight: number; // relative weight inside the common pool
  looks?: number; // how many variants draw differently; all of them if unset
  special?: boolean; // specials follow their own spawn rules
  // Draw the object centred at (0,0) with the given radius, on a canvas of
  // size 2*pad. Used to build cached sprites.
  draw(ctx: CanvasRenderingContext2D, obj: GameObject, pad: number): void;
  onPop(ctx: PopContext, obj: GameObject): void;
  // Optional per-frame hook, called from the game step before rise and sway
  // are applied. Used by types that move under their own power (sprout).
  update?(ctx: PopContext, obj: GameObject, dt: number): void;
  // Optional tap hook, called when a tap lands on this object. Return true
  // when the tap is consumed (the object is not popped). Used by the sprout:
  // early taps boost it instead of popping it; by the snowman: the first tap
  // only knocks the hat off.
  onTap?(ctx: PopContext, obj: GameObject): boolean;
  // Optional sprite-cache discriminator. The renderer caches one sprite per
  // (type, variant, radius); return a short state string here when the
  // drawing changes without the variant changing, so the cache does not
  // serve the stale picture. Used by the snowman: hat on vs hat off.
  spriteSuffix?(obj: GameObject): string;
}