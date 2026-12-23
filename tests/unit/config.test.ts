import { objectRadius, targetObjectCount, touchRadius, CONFIG } from '../../src/config';

describe('config helpers', () => {
  it('object radius is 15.5% of the short side, clamped to 46-74', () => {
    expect(objectRadius(390, 844)).toBeCloseTo(390 * 0.155, 5); // 60.45
    expect(objectRadius(844, 390)).toBeCloseTo(390 * 0.155, 5);
    expect(objectRadius(320, 568)).toBeCloseTo(320 * 0.155, 5); // 49.6
    expect(objectRadius(1920, 1080)).toBe(CONFIG.object.radiusMax); // clamped
    expect(objectRadius(200, 200)).toBe(CONFIG.object.radiusMin); // clamped
  });

  it('touch radius is 1.3x object radius', () => {
    expect(touchRadius(60)).toBeCloseTo(78, 5);
  });

  it('target count is area/40000 clamped to 8-14', () => {
    expect(targetObjectCount(390, 844)).toBe(8); // 8.23 -> 8
    expect(targetObjectCount(320, 568)).toBe(8); // 4.5 -> clamp min
    expect(targetObjectCount(2000, 2000)).toBe(14); // clamp max
    expect(targetObjectCount(1000, 600)).toBe(14); // 15 -> clamp
  });
});