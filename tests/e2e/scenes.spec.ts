// Phase 5 e2e: after each party the world crossfades to the next scene in
// the rotation and repeats after three parties (at every test viewport),
// plus screenshots of all three scenes in both orientations.
import { expect, test } from '@playwright/test';
import { dismissHand, open } from './helpers';

const VIEWPORTS = [
  { w: 390, h: 844 }, // portrait phone
  { w: 844, h: 390 }, // landscape phone
  { w: 320, h: 568 }, // smallest phone
];

const SCENE_IDS = ['snowy-night', 'north-pole', 'starry-purple'];

/** Pop 25 baubles; each pop sends a light that flies and lands by itself. */
async function lightAllBulbs(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => {
    const g = (window as any).__game;
    for (let i = 0; i < 25; i += 1) {
      const o = g.spawn('bauble', g.state.width * 0.5, g.state.height * 0.5);
      g.state.popAt(o.x, o.y, o.r + 4);
    }
  });
}

function sceneIndexOf(page: import('@playwright/test').Page): Promise<number> {
  return page.evaluate(() => (window as any).__game.renderer.sceneIndex);
}

for (const vp of VIEWPORTS) {
  test(`three parties walk the whole scene rotation and repeat at ${vp.w}x${vp.h}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize({ width: vp.w, height: vp.h });
    await open(page);
    await dismissHand(page);
    await page.evaluate(() => {
      const w = window as any;
      w.__scenes = [];
      w.__game.state.bus.on((e: any) => {
        if (e.type === 'sceneChanged') w.__scenes.push(e.scene);
      });
    });

    expect(await sceneIndexOf(page)).toBe(0);
    for (let i = 1; i <= 3; i += 1) {
      await lightAllBulbs(page);
      // The 25 lights fly for ~0.55s, then the party runs 8s and ends.
      await page.waitForFunction(() => (window as any).__game.tree.partyActive, null, {
        timeout: 6000,
      });
      await page.waitForFunction((n) => (window as any).__scenes.length >= n, i, {
        timeout: 20000,
      });
    }

    // The rotation: village -> North Pole -> starry purple -> village again.
    const scenes = await page.evaluate(() => (window as any).__scenes as number[]);
    expect(scenes).toEqual([1, 2, 0]);
    expect(await sceneIndexOf(page)).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('phase 5 screenshots: all three scenes in both orientations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await dismissHand(page);

  for (let i = 0; i < SCENE_IDS.length; i += 1) {
    // Jump straight to the scene; the background repaints on the next frame.
    await page.evaluate((idx) => {
      (window as any).__game.renderer.setScene(idx);
    }, i);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `screenshots/phase5-${SCENE_IDS[i]}-portrait.png` });

    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `screenshots/phase5-${SCENE_IDS[i]}-landscape.png` });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
  }

  // Sanity: the renderer really walked the three scenes.
  const idx = await page.evaluate(() => (window as any).__game.renderer.sceneIndex);
  expect(idx).toBe(2);
});