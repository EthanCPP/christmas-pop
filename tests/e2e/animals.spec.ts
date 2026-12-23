// Phase 8 e2e: the snowman (real taps: hat off, then snowball burst) and the
// penguin (slides on its tummy and pops what it touches). Screenshots of both
// go to /screenshots.
import { expect, test } from '@playwright/test';
import { dismissHand, gameEval, open } from './helpers';

/** Stage a quiet world: no objects, replacement timers parked, fx cleared. */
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

/** A real tap dispatched inside the page at the given object's fresh centre. */
function tapObject(page: import('@playwright/test').Page, type: string): Promise<unknown> {
  return page.evaluate((objType) => {
    const g = (window as any).__game;
    const o = g.state.objects.find((x: any) => x.type === objType && !x.gone);
    if (!o) return false;
    const c = document.getElementById('game') as HTMLCanvasElement;
    for (const t of ['pointerdown', 'pointerup']) {
      c.dispatchEvent(
        new PointerEvent(t, {
          clientX: o.x,
          clientY: o.y,
          pointerId: 7,
          pointerType: 'touch',
          bubbles: true,
          cancelable: true,
          isPrimary: true,
        }),
      );
    }
    return true;
  }, type);
}

test('snowman: hat off on the first tap, snowball burst on the second', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await dismissHand(page); // spends the "first touch pops nearest" grant

  // Count the hat announcements on the bus.
  await page.evaluate(() => {
    const w = window as any;
    w.__hats = 0;
    w.__game.state.bus.on((e: any) => {
      if (e.type === 'snowmanHat') w.__hats += 1;
    });
  });

  await stage(page);
  await gameEval(page, (g) => {
    g.spawn('snowman', g.state.width * 0.5, g.state.height * 0.35, { ignoreSpecialRules: true });
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'screenshots/phase8-snowman.png' });

  // First tap: the hat comes off with a sparkle, he stays on screen.
  expect(await tapObject(page, 'snowman')).toBe(true);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => (window as any).__hats)).toBe(1);
  expect(
    await gameEval(page, (g) => {
      const s = g.state.objects.find((o: any) => o.type === 'snowman');
      return s ? (s.data.hatOff === true && !s.gone) : false;
    }),
  ).toBe(true);
  await page.screenshot({ path: 'screenshots/phase8-snowman-hat-off.png' });

  // Second tap: he bursts into snowballs — ordinary poppable objects.
  expect(await tapObject(page, 'snowman')).toBe(true);
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => (window as any).__hats)).toBe(1);
  const state = await gameEval(page, (g) => ({
    snowmanGone: !g.state.objects.some((o: any) => o.type === 'snowman' && !o.gone),
    snowballs: g.state.objects.filter((o: any) => o.type === 'snowball' && !o.gone).length,
  }));
  expect(state.snowmanGone).toBe(true);
  expect(state.snowballs).toBe(6);
  await page.screenshot({ path: 'screenshots/phase8-snowball-burst.png' });
  expect(errors).toEqual([]);
});

test('penguin: slides across and pops what it hits', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await dismissHand(page);

  await page.evaluate(() => {
    const w = window as any;
    w.__baublePops = 0;
    w.__game.state.bus.on((e: any) => {
      if (e.type === 'popped' && e.objectType === 'bauble') w.__baublePops += 1;
    });
  });

  await stage(page);
  await gameEval(page, (g) => {
    g.spawn('penguin', g.state.width * 0.3, g.state.height * 0.55, { ignoreSpecialRules: true });
  });
  await page.waitForTimeout(150); // one frame fixes the direction
  await page.screenshot({ path: 'screenshots/phase8-penguin.png' });

  // Park a bauble in the penguin's slide path, then let it slide into it.
  await gameEval(page, (g) => {
    const p = g.state.objects.find((o: any) => o.type === 'penguin');
    const dir = (p?.data.dir as number) ?? 1;
    const b = g.spawn('bauble', p!.x + dir * p!.r * 2.5, p!.y);
    b!.born -= 1; // in the sky a while: brand new arrivals are left alone
  });
  await page.waitForTimeout(700);

  expect(await page.evaluate(() => (window as any).__baublePops)).toBeGreaterThanOrEqual(1);
  const after = await gameEval(page, (g) => ({
    baubleGone: !g.state.objects.some((o: any) => o.type === 'bauble' && !o.gone),
    penguinAlive: g.state.objects.some((o: any) => o.type === 'penguin' && !o.gone),
  }));
  expect(after.baubleGone).toBe(true);
  expect(after.penguinAlive).toBe(true);
  expect(errors).toEqual([]);
});