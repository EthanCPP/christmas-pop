// Phase 6 e2e: the production build (served from dist-test by the second
// webServer) loads, caches itself with the service worker, and keeps playing
// with the network switched off.
import { expect, test } from '@playwright/test';
import { pointer } from './helpers';

const PROD = 'http://localhost:4174';

test('the production build caches itself and plays offline', async ({ browser }) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => requests.push(r.url()));

  // First (online) visit: the app boots and the service worker installs.
  await page.goto(PROD);
  await page.waitForFunction(() => !!(window as any).__game, null, { timeout: 10_000 });

  // No runtime network beyond the app's own assets: every request the page
  // made went to the app's own origin.
  expect(requests.length).toBeGreaterThan(0);
  for (const url of requests) {
    expect(url.startsWith(PROD)).toBe(true);
  }

  // Wait until a service worker is active (registration happens on load).
  await page.waitForFunction(
    async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      return !!(reg && reg.active);
    },
    null,
    { timeout: 10_000 },
  );
  // The worker claims the page at activation, a beat after it goes active.
  // Until the page is controlled, an offline reload has nothing to answer it
  // and Chromium fails the navigation outright.
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, {
    timeout: 10_000,
  });

  // Kill the network and reload: everything must come from the cache.
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => !!(window as any).__game, null, { timeout: 10_000 });

  // It plays offline: a tap pops a bauble.
  const before = await page.evaluate(() => (window as any).__game.state.totalPops);
  const pos = await page.evaluate(() => {
    const g = (window as any).__game;
    const o = g.spawn('bauble', g.state.width * 0.5, g.state.height * 0.3);
    return { x: o!.x, y: o!.y, id: o!.id };
  });
  await pointer(page, 'pointerdown', pos.x, pos.y, 2);
  await page.waitForFunction(
    (id: number) => {
      const g = (window as any).__game;
      return !g.state.objects.some((o: any) => o.id === id);
    },
    pos.id,
    { timeout: 3000 },
  );
  const after = await page.evaluate(() => (window as any).__game.state.totalPops);
  expect(after).toBeGreaterThanOrEqual(before + 1);

  expect(errors).toEqual([]);
  await context.setOffline(false);
  await context.close();
});