// Phase 7 e2e: real taps on a flying sprout. The first three taps boost it
// (the bus hears a sproutBoosted each time) without popping it; the fourth
// tap, with the boosts used up, pops it.
import { expect, test } from '@playwright/test';
import { dismissHand, gameEval, open } from './helpers';

test('tapping a flying sprout boosts it three times, then pops it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await dismissHand(page); // spends the "first touch pops nearest" grant

  // Count the boost announcements on the bus.
  await page.evaluate(() => {
    const w = window as any;
    w.__boosts = 0;
    w.__game.state.bus.on((e: any) => {
      if (e.type === 'sproutBoosted') w.__boosts += 1;
    });
  });

  const id = await gameEval(page, (g) => {
    const s = g.spawn('sprout', g.state.width * 0.5, g.state.height * 0.45, {
      ignoreSpecialRules: true,
    });
    // The first pop lets it loose; the taps below are for the flying one.
    g.state.tapAt(s!.x, s!.y);
    return g.state.objects.find((o) => o.data.flying === true)!.id;
  });
  await page.waitForTimeout(260); // the launching touch cannot also boost it

  // One tap right on the sprout, dispatched inside the page so the position
  // is fresh — the sprout zooms at ~300 px/s between round trips. The tap
  // point is the sprout's centre, so it is always the nearest object.
  const tapSprout = (): Promise<{ boosts: number; gone: boolean } | 'gone'> =>
    page.evaluate((sproutId) => {
      const g = (window as any).__game;
      const s = g.state.objects.find((o: any) => o.id === sproutId && !o.gone);
      if (!s) return 'gone';
      const c = document.getElementById('game') as HTMLCanvasElement;
      for (const type of ['pointerdown', 'pointerup']) {
        c.dispatchEvent(
          new PointerEvent(type, {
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
      return { boosts: (s.data.boosts as number | undefined) ?? 0, gone: s.gone as boolean };
    }, id);

  // Taps one to three: each boosts, none pops — and the whole sequence
  // must land inside the sprout's 1.6s float.
  for (let i = 1; i <= 3; i += 1) {
    expect(await tapSprout()).toEqual({ boosts: i, gone: false });
  }
  expect(await page.evaluate(() => (window as any).__boosts)).toBe(3);

  // The fourth tap: boosts are used up, so the sprout pops and the bus
  // hears no further boost.
  await tapSprout();
  // The id rides along as the arg: closures do not survive serialisation.
  const alive = await gameEval(
    page,
    (g, sproutId) => g.state.objects.some((o) => o.id === sproutId && !o.gone),
    id,
  );
  expect(alive).toBe(false);
  expect(await page.evaluate(() => (window as any).__boosts)).toBe(3);
  expect(errors).toEqual([]);
});