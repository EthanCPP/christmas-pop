// Phase 6 e2e: the performance guarantees — DPR capped at 2, the adaptive
// particle rule, sprite/background caching, and a full party on a simulated
// mid-range device (4x CPU throttle) staying inside every effect cap.
import { expect, test } from '@playwright/test';
import { dismissHand, open } from './helpers';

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

test.describe('device pixel ratio', () => {
  // A 3x screen (high-end phone): the canvas must still render at 2x.
  // The viewport must be set too — the default fixture is 1280x720.
  test.use({ deviceScaleFactor: 3, viewport: { width: 390, height: 844 } });

  test('the canvas caps at 2x even on a 3x screen', async ({ page }) => {
    await page.goto('/');
    const dims = await page.evaluate(() => {
      const c = document.getElementById('game') as HTMLCanvasElement;
      return { w: c.width, h: c.height, dpr: window.devicePixelRatio };
    });
    expect(dims.dpr).toBe(3);
    expect(dims.w).toBe(390 * 2);
    expect(dims.h).toBe(844 * 2);
  });
});

test('slow frames halve new particles and fast frames restore them', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__game);

  // 25ms frames: past the 2s slow budget the rule halves new particles.
  await page.evaluate(() => {
    const g = (window as any).__game;
    for (let i = 0; i < 200; i += 1) g.renderer.noteFrame(25);
  });
  expect(await page.evaluate(() => (window as any).__game.fx.particleMult)).toBe(0.5);

  // 10ms frames: past the 4s fast budget it goes back to full.
  await page.evaluate(() => {
    const g = (window as any).__game;
    for (let i = 0; i < 500; i += 1) g.renderer.noteFrame(10);
  });
  expect(await page.evaluate(() => (window as any).__game.fx.particleMult)).toBe(1);
});

test('sprites are cached across draws and the background repaints per resize', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__game);

  const first = await page.evaluate(() => {
    const g = (window as any).__game;
    for (let i = 0; i < 10; i += 1) g.renderer.draw();
    return { sprites: g.renderer.sprites.size, bg: g.renderer.bgCache !== null };
  });
  expect(first.bg).toBe(true); // the background is cached, not repainted
  expect(first.sprites).toBeGreaterThan(0);

  // Thirty more draws of the same screen: no new sprite canvases.
  const second = await page.evaluate(() => {
    const g = (window as any).__game;
    for (let i = 0; i < 30; i += 1) g.renderer.draw();
    return g.renderer.sprites.size;
  });
  expect(second).toBe(first.sprites);

  // A resize invalidates the background cache (it repaints once per resize).
  const cleared = await page.evaluate(() => {
    const g = (window as any).__game;
    g.renderer.draw(); // ensure the cache exists again
    const before = g.renderer.bgCache !== null;
    g.renderer.resize();
    return { before, after: g.renderer.bgCache === null };
  });
  expect(cleared.before).toBe(true);
  expect(cleared.after).toBe(true);
});

test('a full party on a 4x-slower CPU stays inside every cap', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page);
  await dismissHand(page);

  // Simulated mid-range device: 4x CPU throttle.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  // Watch every effect list ten times a second for cap violations.
  await page.evaluate(() => {
    const w = window as any;
    const fx = w.__game.fx;
    const caps: [string, number, string][] = [
      ['particles', 400, 'particleCount'],
      ['rings', 24, 'rings'],
      ['toys', 6, 'toys'],
      ['splats', 4, 'splats'],
      ['puffs', 60, 'puffs'],
      ['confetti', 120, 'confettiParts'],
      ['fireworks', 4, 'fireworkBursts'],
      ['flyingLights', 30, 'flyingLights'],
    ];
    w.__violations = [] as string[];
    w.__capTimer = setInterval(() => {
      for (const [name, cap, field] of caps) {
        const n =
          field === 'particleCount'
            ? fx.particleCount
            : (fx[field] as any[]).filter((x) => x.active).length;
        if (n > cap) w.__violations.push(`${name}=${n}>${cap}`);
      }
      if (w.__game.state.objects.length > 40) {
        w.__violations.push(`objects=${w.__game.state.objects.length}`);
      }
    }, 100);
  });

  // The whole party: fireworks, up to 18 party objects, lots of particles.
  await lightAllBulbs(page);
  await page.waitForFunction(() => (window as any).__game.tree.partyActive, null, {
    timeout: 20_000,
  });
  // The lights fly, the party runs its 8 seconds (slower under throttle) and
  // ends on its own.
  await page.waitForFunction(() => !(window as any).__game.tree.partyActive, null, {
    timeout: 45_000,
  });

  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const violations = await page.evaluate(() => {
    clearInterval((window as any).__capTimer);
    return (window as any).__violations as string[];
  });
  expect(violations).toEqual([]);
  expect(errors).toEqual([]);
});