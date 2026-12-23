// Phase 5: the three scenes. Rotation order and identity, scene metadata
// (valid distinct colours, snow only where it belongs), and the tree-colour
// blend used by the crossfade.
import { lerpHex, SCENES } from '../../src/background';
import { darken } from '../../src/objects/sticker';

const HEX = /^#[0-9a-f]{6}$/i;

describe('phase 5: the three scenes', () => {
  it('holds exactly three scenes in rotation order', () => {
    expect(SCENES).toHaveLength(3);
    expect(SCENES.map((s) => s.id)).toEqual(['snowy-night', 'north-pole', 'starry-purple']);
    expect(new Set(SCENES.map((s) => s.id)).size).toBe(3);
  });

  it('every scene colour is a valid hex and the tree colours are distinct', () => {
    for (const s of SCENES) {
      expect(s.skyTop).toMatch(HEX);
      expect(s.skyMid).toMatch(HEX);
      expect(s.skyBottom).toMatch(HEX);
      expect(s.treeColor).toMatch(HEX);
    }
    expect(new Set(SCENES.map((s) => s.treeColor)).size).toBe(3);
  });

  it('gives each tree colour to the tree shading without breaking it', () => {
    // tree.draw shades with darken(); every scene colour must survive that.
    for (const s of SCENES) {
      const [r, g, b] = s.treeColor
        .slice(1)
        .match(/../g)!
        .map((h) => parseInt(h, 16));
      const shaded = darken(s.treeColor, 0.45);
      const m = shaded.match(/^rgb\((\d+),(\d+),(\d+)\)$/);
      expect(m).not.toBeNull();
      const [sr, sg, sb] = [Number(m![1]), Number(m![2]), Number(m![3])];
      expect(sr).toBeLessThanOrEqual(r);
      expect(sg).toBeLessThanOrEqual(g);
      expect(sb).toBeLessThanOrEqual(b);
    }
  });

  it('falls snow only in the two snowy scenes', () => {
    expect(SCENES.map((s) => s.hasSnow)).toEqual([true, true, false]);
  });

  it('lerpHex blends colours and clamps t', () => {
    expect(lerpHex('#000000', '#ffffff', 0)).toBe('#000000');
    expect(lerpHex('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(lerpHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(lerpHex('#dd7aa2', '#3f6fce', 0.5)).toBe('#8e75b8');
    // Clamped outside 0..1.
    expect(lerpHex('#000000', '#ffffff', -0.5)).toBe('#000000');
    expect(lerpHex('#000000', '#ffffff', 1.5)).toBe('#ffffff');
    // Every blend of the scene tree colours stays a valid hex.
    const [a, b] = [SCENES[1].treeColor, SCENES[2].treeColor];
    for (let t = 0; t <= 1.0001; t += 0.1) {
      expect(lerpHex(a, b, t)).toMatch(HEX);
    }
  });
});