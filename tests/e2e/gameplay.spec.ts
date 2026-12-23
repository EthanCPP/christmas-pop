// Gameplay review in the real browser: what a wobbly finger, a resting palm,
// an app switch and a scene change really do. Touches go in through the
// browser's own touch input, not hand-made pointer events.
import { expect, test, type Page } from '@playwright/test';
import { dismissHand, gameEval, open } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

type Finger = { x: number; y: number; id?: number };

async function touchscreen(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  return (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Finger[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
}

/** An empty sky with the spawners parked, and every bus event recorded. */
async function quietSky(page: Page): Promise<void> {
  await dismissHand(page);
  await page.evaluate(() => {
    const w = window as any;
    const g = w.__game;
    g.state.objects.length = 0;
    Object.assign(g.state, { growTimer: -1e9, replaceTimer: -1e9 });
    w.__events = [];
    g.state.bus.on((e: any) => w.__events.push(e.objectType ? `${e.type}:${e.objectType}` : e.type));
  });
}

const events = (page: Page): Promise<string[]> => page.evaluate(() => (window as any).__events);

test('a wobbly tap on the snowman only knocks his hat off', async ({ page }) => {
  await open(page);
  await quietSky(page);
  const touch = await touchscreen(page);
  const p = await gameEval(page, (g) => {
    const o = g.spawn('snowman', 195, 400, { ignoreSpecialRules: true })!;
    g.spawn('bauble', 195 + o.r * 1.85, 400);
    return { x: o.x + 10, y: o.y };
  });
  await touch('touchStart', [p]);
  for (const [dx, dy] of [[4, 2], [9, 3], [15, 1], [11, 5]]) {
    await touch('touchMove', [{ x: p.x + dx, y: p.y + dy }]);
  }
  await touch('touchEnd', []);
  const seen = await events(page);
  expect(seen).toContain('snowmanHat');
  expect(seen.filter((e) => e.startsWith('popped'))).toEqual([]);
});

test('a real swipe still pops everything on its path, start included', async ({ page }) => {
  await open(page);
  await quietSky(page);
  const touch = await touchscreen(page);
  await gameEval(page, (g) => {
    for (const x of [60, 195, 330]) g.spawn('bauble', x, 400);
  });
  await touch('touchStart', [{ x: 5, y: 400 }]);
  await touch('touchMove', [{ x: 200, y: 400 }]);
  await touch('touchMove', [{ x: 385, y: 400 }]);
  await touch('touchEnd', []);
  expect((await events(page)).filter((e) => e === 'popped:bauble').length).toBe(3);
});

test('a restless palm stays quiet and leaves the sound for the pops', async ({ page }) => {
  await open(page);
  await quietSky(page);
  const touch = await touchscreen(page);
  await touch('touchStart', [{ x: 60, y: 600, id: 9 }]);
  for (let i = 0; i < 40; i += 1) {
    await touch('touchMove', [{ x: 60 + (i % 3) * 2, y: 600 + (i % 2) * 3, id: 9 }]);
  }
  // One answer for the touch itself, none for the wobble.
  expect((await events(page)).filter((e) => e === 'emptyTap').length).toBe(1);
  await touch('touchEnd', []);
});

test('the scene fades from the old one to the new one, never back', async ({ page }) => {
  await open(page);
  await dismissHand(page);
  // A patch of sky, once per step of the fade.
  const greys = await page.evaluate(() => {
    const g = (window as any).__game;
    const canvas = document.getElementById('game') as HTMLCanvasElement;
    const patch = (): number[] => {
      g.state.objects.length = 0;
      g.fx.particles.forEach((p: any) => (p.active = false));
      g.renderer.draw();
      const d = canvas.getContext('2d')!.getImageData(40, 60, 20, 20).data;
      return [d[0], d[1], d[2]];
    };
    const from = patch();
    g.renderer.crossfadeToNext();
    const during = [patch()];
    for (let i = 0; i < 12; i += 1) {
      for (let k = 0; k < 6; k += 1) g.renderer.noteFrame(16.7);
      during.push(patch());
    }
    for (let k = 0; k < 20; k += 1) g.renderer.noteFrame(16.7);
    const to = patch();
    const dist = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
    return { whole: dist(from, to), left: during.map((c) => dist(c, to)) };
  });
  expect(greys.whole).toBeGreaterThan(10);
  expect(greys.left[0]).toBeGreaterThan(greys.whole * 0.9); // starts on the old scene
  for (let i = 1; i < greys.left.length; i += 1) {
    expect(greys.left[i]).toBeLessThanOrEqual(greys.left[i - 1] + 2); // only ever closer
  }
});

test('coming back from another app costs nothing, and a 60Hz phone recovers', async ({ page }) => {
  await open(page);
  const mult = await page.evaluate(() => {
    const g = (window as any).__game;
    for (let i = 0; i < 60; i += 1) g.renderer.noteFrame(16.7);
    g.renderer.noteFrame(30_000);
    for (let i = 0; i < 60; i += 1) g.renderer.noteFrame(16.7);
    const afterSwitch = g.fx.particleMult;
    for (let i = 0; i < 200; i += 1) g.renderer.noteFrame(30);
    const slow = g.fx.particleMult;
    for (let i = 0; i < 60 * 6; i += 1) g.renderer.noteFrame(16.7);
    return { afterSwitch, slow, recovered: g.fx.particleMult };
  });
  expect(mult).toEqual({ afterSwitch: 1, slow: 0.5, recovered: 1 });
});

test('objects are drawn at the screen\'s real sharpness', async ({ page }) => {
  await open(page);
  const s = await page.evaluate(() => {
    const g = (window as any).__game;
    g.renderer.draw();
    const sprite = [...g.renderer.sprites.values()][0] as HTMLCanvasElement;
    return { width: sprite.width, r: g.state.objectRadius, dpr: g.renderer.dpr };
  });
  expect(s.dpr).toBe(2);
  expect(s.width).toBeGreaterThanOrEqual(s.r * 2 * s.dpr);
});
