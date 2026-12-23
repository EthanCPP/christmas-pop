// Phase 9 e2e: Santa's sleigh crosses the top of the screen (forced via its
// countdown), a real tap on it drops three presents, and the crossing never
// blocks the objects underneath. Screenshots of the sleigh and a drop go to
// /screenshots.
import { expect, test } from '@playwright/test';
import { dismissHand, gameEval, open } from './helpers';

/** Stage a quiet sky: no objects, spawn timers parked, fx cleared. */
function stage(page: import('@playwright/test').Page): Promise<unknown> {
  return page.evaluate(() => {
    const g = (window as any).__game;
    g.state.objects.length = 0;
    g.state.growTimer = -1e9;
    g.state.replaceTimer = -1e9;
    const fx = g.fx;
    for (const k of ['particles', 'rings', 'toys', 'splats', 'puffs', 'confettiParts', 'fireworkBursts', 'flyingLights']) {
      fx[k].length = 0;
    }
  });
}

test('sleigh: crosses on its timer, taps drop three presents, nothing is blocked', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await dismissHand(page); // spends the "first touch pops nearest" grant

  // Count the drop announcements on the bus.
  await page.evaluate(() => {
    const w = window as any;
    w.__drops = [];
    w.__game.state.bus.on((e: any) => {
      if (e.type === 'sleighDropped') w.__drops.push({ presents: e.presents });
    });
  });

  // The countdown brings the crossing (unit tests cover the 30–45s window;
  // here we force the timer so the e2e stays quick).
  await stage(page);
  await gameEval(page, (g) => {
    g.state.sleighIn = 0.05;
  });
  await page.waitForFunction(() => (window as any).__game.state.sleigh.active, undefined, {
    timeout: 5000,
  });
  // Normalise the flight for a clean, repeatable screenshot.
  await gameEval(page, (g) => {
    const s = g.state.sleigh;
    s.dir = 1;
    s.x = g.state.width * 0.3;
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'screenshots/phase9-sleigh.png' });

  // A real tap on the sleigh — at its fresh position, with a bait object
  // parked right underneath it in the same frame (no steps run in between).
  const result = await page.evaluate(() => {
    const g = (window as any).__game;
    const s = g.state.sleigh;
    if (!s.active) return { tapped: false, poppedBait: false };
    const before = g.state.totalPops;
    // The bait sits well inside the 1.3×r touch radius of the tap point.
    g.spawn('bauble', s.x, s.y + 40);
    const c = document.getElementById('game') as HTMLCanvasElement;
    for (const t of ['pointerdown', 'pointerup']) {
      c.dispatchEvent(
        new PointerEvent(t, {
          clientX: s.x,
          clientY: s.y,
          pointerId: 7,
          pointerType: 'touch',
          bubbles: true,
          cancelable: true,
          isPrimary: true,
        }),
      );
    }
    return { tapped: true, poppedBait: g.state.totalPops > before };
  });
  expect(result.tapped).toBe(true);
  // Nothing was blocked: the bait under the sleigh popped on the same tap.
  expect(result.poppedBait).toBe(true);

  // Exactly three presents dropped, with the drop event to match.
  await expect
    .poll(() => gameEval(page, (g) => g.state.objects.filter((o: any) => o.type === 'present' && !o.gone).length), {
      timeout: 2000,
    })
    .toBe(3);
  expect(await page.evaluate(() => (window as any).__drops)).toEqual([{ presents: 3 }]);
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'screenshots/phase9-sleigh-drop.png' });

  expect(errors).toEqual([]);
});