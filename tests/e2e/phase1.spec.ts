// Phase 1 e2e: baubles in the night sky. The rules that beat everything:
// every touch does something, the screen never empties for long, nothing
// stops him tapping.
import { expect, test } from '@playwright/test';
import { dismissHand, gameEval, open, pointer } from './helpers';

const VIEWPORTS = [
  { w: 390, h: 844 }, // portrait phone
  { w: 844, h: 390 }, // landscape phone
  { w: 320, h: 568 }, // smallest phone
];

for (const vp of VIEWPORTS) {
  test(`starts with a full screen at ${vp.w}x${vp.h} and a tap pops`, async ({ page }) => {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    await open(page);
    const s = await gameEval(page, (g) => ({
      alive: g.state.objects.filter((o) => !o.gone).length,
      target: g.state.targetCount,
      width: g.state.width,
      height: g.state.height,
    }));
    expect(s.width).toBe(vp.w);
    expect(s.height).toBe(vp.h);
    expect(s.alive).toBe(s.target);
    expect(s.alive).toBeGreaterThanOrEqual(6);

    await dismissHand(page);
    const before = await gameEval(page, (g) => g.state.totalPops);
    const pos = await gameEval(page, (g) => {
      const o = g.state.objects.find((o) => !o.gone)!;
      return { x: o.x, y: o.y };
    });
    await pointer(page, 'pointerdown', pos.x, pos.y);
    await expect
      .poll(() => gameEval(page, (g) => g.state.totalPops))
      .toBe(before + 1);
  });
}

test('pops on pointerdown, never on release', async ({ page }) => {
  await open(page);
  await dismissHand(page);
  const before = await gameEval(page, (g) => g.state.totalPops);
  const pos = await gameEval(page, (g) => {
    const o = g.state.objects.find((o) => !o.gone)!;
    return { x: o.x, y: o.y };
  });
  await pointer(page, 'pointerdown', pos.x, pos.y);
  // The pop already happened at press time.
  const during = await gameEval(page, (g) => g.state.totalPops);
  expect(during).toBe(before + 1);
  // Releasing must not pop anything else.
  await pointer(page, 'pointerup', pos.x, pos.y);
  await page.waitForTimeout(120);
  const after = await gameEval(page, (g) => g.state.totalPops);
  expect(after).toBe(before + 1);
});

test('a fast swipe pops everything along its path', async ({ page }) => {
  await open(page);
  await dismissHand(page);
  const ids = await gameEval(page, (g) => {
    const y = g.state.height * 0.55;
    const xs = [g.state.width * 0.2, g.state.width * 0.5, g.state.width * 0.8];
    return xs.map((x) => g.spawn('bauble', x, y)?.id ?? -1);
  });
  const y = await gameEval(page, (g) => g.state.height * 0.55);
  // Press at the left, then drag quickly across the whole screen.
  await pointer(page, 'pointerdown', 5, y, 1);
  for (const fx of [0.25, 0.5, 0.75, 1.0]) {
    await pointer(page, 'pointermove', await page.viewportSize()!.width * fx, y, 1);
  }
  await pointer(page, 'pointerup', await page.viewportSize()!.width, y, 1);
  const remaining = await gameEval(
    page,
    (g, ids: number[]) => g.state.objects.filter((o) => !o.gone && ids.includes(o.id)).length,
    ids,
  );
  expect(remaining).toBe(0);
});

test('three fingers pop together and a held palm does not block', async ({ page }) => {
  await open(page);
  await dismissHand(page);
  const spots = await gameEval(page, (g) => {
    const y = g.state.height * 0.5;
    const xs = [g.state.width * 0.2, g.state.width * 0.5, g.state.width * 0.8];
    return xs.map((x) => {
      const o = g.spawn('bauble', x, y);
      return { id: o?.id ?? -1, x, y };
    });
  });
  // A palm rests down in a corner (id 90) and never lifts.
  await pointer(page, 'pointerdown', 4, 4, 90);
  // Three fingers press simultaneously at their own objects.
  for (const [i, s] of spots.entries()) {
    await pointer(page, 'pointerdown', s.x, s.y, i + 1);
  }
  const remaining = await gameEval(
    page,
    (g, ids: number[]) => g.state.objects.filter((o) => !o.gone && ids.includes(o.id)).length,
    spots.map((s) => s.id),
  );
  expect(remaining).toBe(0);
  // The palm is still held: a new finger must still pop.
  const extra = await gameEval(page, (g) => {
    const o = g.spawn('bauble', g.state.width * 0.5, g.state.height * 0.75);
    return { id: o?.id ?? -1, x: o?.x ?? 0, y: o?.y ?? 0 };
  });
  await pointer(page, 'pointerdown', extra.x, extra.y, 3);
  const gone = await gameEval(
    page,
    (g, id: number) => !g.state.objects.some((o) => !o.gone && o.id === id),
    extra.id,
  );
  expect(gone).toBe(true);
});

test('never fewer than 6 objects for longer than 0.5s', async ({ page }) => {
  await open(page);
  await dismissHand(page);
  // Mass-pop six objects in one burst.
  await gameEval(page, async (g) => {
    const victims = g.state.objects.filter((o) => !o.gone).slice(0, 6);
    for (const o of victims) g.state.tapAt(o.x, o.y);
    return victims.length;
  });
  // Watch the real-time loop for 2s: the count must recover quickly and the
  // below-minimum streak must never pass the 0.5s grace.
  const result = await page.evaluate(async () => {
    const g = (window as any).__game;
    let worstStreak = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < 2000) {
      worstStreak = Math.max(worstStreak, g.state.belowMinFor);
      await new Promise((r) => setTimeout(r, 40));
    }
    return {
      worstStreak,
      endAlive: g.state.objects.filter((o: any) => !o.gone).length,
    };
  });
  // 40ms sampling plus frame timing: allow a small margin over 0.5s.
  expect(result.worstStreak).toBeLessThanOrEqual(0.6);
  expect(result.endAlive).toBeGreaterThanOrEqual(6);
});

test('an empty tap still does something (ring and sparkles)', async ({ page }) => {
  await open(page);
  await dismissHand(page);
  // Park every object far from the corner we are about to tap.
  await gameEval(page, (g) => {
    for (const o of g.state.objects) {
      if (!o.gone) {
        o.x = g.state.width * 0.5;
        o.y = g.state.height * 0.85;
      }
    }
  });
  await page.waitForTimeout(1100); // let pop particles from the grant die
  const before = await gameEval(page, (g) => ({
    pops: g.state.totalPops,
    particles: g.fx.particleCount,
  }));
  await pointer(page, 'pointerdown', 6, 6, 1);
  const after = await gameEval(page, (g) => ({
    pops: g.state.totalPops,
    particles: g.fx.particleCount,
  }));
  expect(after.pops).toBe(before.pops); // nothing was popped…
  expect(after.particles).toBeGreaterThan(before.particles); // …but the sky answered
});

test('the hint hand appears and pops on its own before any touch', async ({ page }) => {
  await open(page, 7);
  await page.waitForFunction(() => (window as any).__game.hand.active, undefined, {
    timeout: 2000,
  });
  // With no touch at all, the hand finds and pops a real object by itself.
  await page.waitForFunction(() => (window as any).__game.state.totalPops >= 1, undefined, {
    timeout: 4000,
  });
});

test('long-press menus, selection and drags are blocked', async ({ page }) => {
  await open(page);
  const prevented = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    const fire = (target: EventTarget, type: string) =>
      !target.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
    return {
      contextmenu: fire(c, 'contextmenu'),
      selectstart: fire(document, 'selectstart'),
      dragstart: fire(c, 'dragstart'),
    };
  });
  expect(prevented.contextmenu).toBe(true);
  expect(prevented.selectstart).toBe(true);
  expect(prevented.dragstart).toBe(true);
});