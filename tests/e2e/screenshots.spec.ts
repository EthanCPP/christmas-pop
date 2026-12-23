// Phase 1 screenshots: the night scene with the hint hand, every bauble
// colour and pattern, and a pop burst. Saved to /screenshots.
import { test } from '@playwright/test';
import { dismissHand, gameEval, open, pointer } from './helpers';

test('phase 1 screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);

  // The scene, with the hint hand mid-cycle (it appears before first touch).
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'screenshots/phase1-scene-with-hand.png' });

  // Spend the first-touch grant so the hand stays away.
  await dismissHand(page);

  // Every colour and pattern in one frame. Sweep the random initial objects
  // away and lay out a grid in the same evaluate so the live loop cannot
  // sneak replacements in between.
  await page.evaluate(() => {
    const g = (window as any).__game;
    for (const o of g.state.objects) o.y = -500;
    g.step(2); // off the top, swept away; timers too short for replacements
    const W = g.state.width;
    const H = g.state.height;
    const cols = [W * 0.17, W * 0.5, W * 0.83];
    const rows = [H * 0.28, H * 0.46, H * 0.7];
    // 6 colours (stripes), then the 3 patterns on one colour.
    const variants = [0, 1, 2, 3, 4, 5, 0, 6, 12];
    let i = 0;
    for (const y of rows) {
      for (const x of cols) {
        const o = g.spawn('bauble', x, y);
        if (o) o.variant = variants[i++ % variants.length];
      }
    }
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'screenshots/phase1-baubles.png' });

  // A pop burst, early (particles flying) and late (ring spreading).
  const spot = await gameEval(page, (g) => {
    const o = g.spawn('bauble', g.state.width * 0.5, g.state.height * 0.88);
    return { x: o?.x ?? 0, y: o?.y ?? 0 };
  });
  await pointer(page, 'pointerdown', spot.x, spot.y, 5);
  await page.waitForTimeout(130);
  await page.screenshot({ path: 'screenshots/phase1-burst-early.png' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'screenshots/phase1-burst-late.png' });

  // Landscape scene.
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page);
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'screenshots/phase1-scene-landscape.png' });
});