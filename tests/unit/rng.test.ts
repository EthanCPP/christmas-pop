import { mulberry32, pick, randInt, randRange } from '../../src/rng';

describe('seeded rng', () => {
  it('is deterministic for the same seed', () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    for (let i = 0; i < 100; i += 1) expect(a()).toBe(b());
  });

  it('differs for different seeds', () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    let same = 0;
    for (let i = 0; i < 50; i += 1) if (a() === b()) same += 1;
    expect(same).toBeLessThan(5);
  });

  it('stays in [0,1)', () => {
    const r = mulberry32(9);
    for (let i = 0; i < 1000; i += 1) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('randRange respects bounds', () => {
    const r = mulberry32(5);
    for (let i = 0; i < 500; i += 1) {
      const v = randRange(r, 10, 20);
      expect(v).toBeGreaterThanOrEqual(10);
      expect(v).toBeLessThan(20);
    }
  });

  it('randInt is inclusive on both ends', () => {
    const r = mulberry32(6);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i += 1) seen.add(randInt(r, 1, 4));
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });

  it('pick returns members', () => {
    const r = mulberry32(7);
    const items = ['a', 'b', 'c'];
    for (let i = 0; i < 100; i += 1) expect(items).toContain(pick(r, items));
  });
});