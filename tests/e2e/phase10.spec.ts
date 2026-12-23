// Phase 10: the wind-down moment in the browser. Three parties' worth of
// events (the tree emits the same pair when the tree is lit) open the calm
// window: it must not start early, it lasts its full ~20s, tapping still
// pops, and the yawning moon appears. The exact slow-rise factor is proven
// in the unit tests at every viewport; here the browser proves the window
// itself opens, runs and ends while play continues.
import { expect, test } from '@playwright/test';
import { dismissHand, gameEval, open } from './helpers';

const VIEWPORTS = [
  [390, 844],
  [844, 390],
  [320, 568],
] as const;

for (const [w, h] of VIEWPORTS) {
  test(`the wind-down at ${w}x${h}: yawning moon, slow rise, popping still works`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));
    await open(page, 42);
    await page.setViewportSize({ width: w, height: h });
    await dismissHand(page);

    // Two parties: the window must not start early.
    const afterTwo = await gameEval(page, (g) => {
      for (let i = 0; i < 2; i += 1) {
        g.state.bus.emit({ type: 'partyStarted' });
        g.state.bus.emit({ type: 'partyEnded' });
      }
      return g.state.windDownT;
    });
    expect(afterTwo).toBe(0);

    // The third party opens the window at its full ~20s length.
    const opened = await gameEval(page, (g) => {
      g.state.bus.emit({ type: 'partyStarted' });
      g.state.bus.emit({ type: 'partyEnded' });
      return { partyCount: g.state.partyCount, windDownT: g.state.windDownT };
    });
    expect(opened.partyCount).toBe(3);
    expect(opened.windDownT).toBeGreaterThan(15);

    // Two seconds of play later the window is still wide open.
    await page.waitForTimeout(2000);
    const mid = await gameEval(page, (g) => g.state.windDownT);
    expect(mid).toBeGreaterThan(15);

    // Clear the party grid out of the way and capture the very next frame
    // so the yawning moon is unobscured in the screenshot.
    await gameEval(page, (g) => {
      g.state.objects.length = 0;
    });
    if (w === 390) {
      await page.screenshot({ path: 'screenshots/phase10-yawning-moon.png' });
    }

    // Popping still works inside the window.
    const popped = await gameEval(page, (g) => {
      const o = g.spawn('bauble', g.state.width / 2, g.state.height * 0.7);
      if (!o) return false;
      const hit = g.state.tapAt(o.x, o.y);
      return hit !== null && o.gone === true;
    });
    expect(popped).toBe(true);

    // The window ends on its own after ~20s of play.
    await expect
      .poll(() => gameEval(page, (g) => g.state.windDownT), { timeout: 25000 })
      .toBe(0);
    expect(errors).toEqual([]);
  });
}