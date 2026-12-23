import { objectRadius, targetObjectCount, touchRadius, CONFIG } from '../../src/config';

describe('config helpers', () => {
  it('object radius is 12% of the short side, clamped to 38-56', () => {
    expect(objectRadius(390, 844)).toBeCloseTo(390 * 0.12, 5); // 46.8
    expect(objectRadius(844, 390)).toBeCloseTo(390 * 0.12, 5);
    expect(objectRadius(320, 568)).toBeCloseTo(320 * 0.12, 5); // 38.4
    expect(objectRadius(1920, 1080)).toBe(CONFIG.object.radiusMax); // clamped
    expect(objectRadius(200, 200)).toBe(CONFIG.object.radiusMin); // clamped
  });

  it('touch radius is 1.4x object radius', () => {
    expect(touchRadius(60)).toBeCloseTo(84, 5);
  });

  it('target count is area/40000 clamped to 8-14', () => {
    expect(targetObjectCount(390, 844)).toBe(8); // 8.23 -> 8
    expect(targetObjectCount(320, 568)).toBe(8); // 4.5 -> clamp min
    expect(targetObjectCount(2000, 2000)).toBe(14); // clamp max
    expect(targetObjectCount(1000, 600)).toBe(14); // 15 -> clamp
  });
});