// Seeded random generator (mulberry32) so tests can be replayed.

export type RNG = () => number;

export function mulberry32(seed: number): RNG {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randRange(rng: RNG, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function randInt(rng: RNG, min: number, max: number): number {
  // Inclusive of both ends.
  return min + Math.floor(rng() * (max - min + 1));
}

export function pick<T>(rng: RNG, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}