// Phase 4 e2e: the specials through the real loop — a sprout floats, pops
// its neighbour and pops itself; a star chain never leaves the sky below
// min-visible for longer than the grace; and screenshots of all four
// specials plus a floating sprout.
import { expect, test } from '@playwright/test';
import { dismissHand, gameEval, open, pointer } from './helpers';

/** Pop baubles with real taps until the specials are unlocked. */
async function unlockSpecials(page: import('@playwright/test').Page, extra = 2): Promise<void> {
  for (let i = 0; i < extra; i += 1) {
    // The y fraction rides along as the arg: closures do not survive
    // serialisation into the page.
    const pos = await gameEval(
      page,
      (g, frac: number) => {
        const o = g.spawn('bauble', g.state.width * 0.3, g.state.height * frac);
        return { x: o!.x, y: o!.y };
      },
      0.25 + 0.25 * i,
    );
    await pointer(page, 'pointerdown', pos.x, pos.y, 2);
    await page.waitForTimeout(150);
  }
  const pops = await gameEval(page, (g) => g.state.totalPops);
  expect(pops).toBeGreaterThanOrEqual(3);
}

/** True once no live object with this id remains (popped objects are
 * removed from the list each step). */
function noLongerAlive(id: number): boolean {
  const g = (window as any).__game;
  return !g.state.objects.some((o: any) => o.id === id);
}

test('a popped sprout flies off, pops its neighbour and pops itself', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await dismissHand(page);
  await unlockSpecials(page);

  // A sprout with a bauble right next to it.
  const ids = await gameEval(page, (g) => {
    const s = g.spawn('sprout', g.state.width / 2, g.state.height / 2);
    const b = g.spawn('bauble', g.state.width / 2 + s!.r * 0.5, g.state.height / 2);
    b!.born -= 1; // in the sky a while: brand new arrivals are left alone
    // He pops it: the tied-up sprout is replaced by the loose, flying one.
    g.state.tapAt(s!.x, s!.y);
    const loose = g.state.objects.find((o) => o.data.flying === true);
    return { sprout: loose!.id, bauble: b!.id };
  });

  // Contact pops the neighbour within a few frames.
  await page.waitForFunction(noLongerAlive, ids.bauble, { timeout: 2000 });
  // The sprout pops itself at the end of its float (~1.6s).
  await page.waitForFunction(noLongerAlive, ids.sprout, { timeout: 4000 });
  expect(errors).toEqual([]);
});

const VIEWPORTS = [
  { w: 390, h: 844 },
  { w: 844, h: 390 },
  { w: 320, h: 568 },
];

for (const vp of VIEWPORTS) {
  test(`a star chain never leaves fewer than 6 objects for the grace at ${vp.w}x${vp.h}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize({ width: vp.w, height: vp.h });
    await open(page);
    await dismissHand(page);
    await unlockSpecials(page);

    // Find a clear spot (all objects share one radius) and plant the star.
    const spot = await gameEval(page, (g) => {
      const st = g.state;
      const first = st.objects.find((o) => !o.gone);
      const r = first ? first.r : 60;
      for (let gx = 1; gx <= 7; gx += 1) {
        for (let gy = 1; gy <= 7; gy += 1) {
          const x = (st.width * gx) / 8;
          const y = (st.height * gy) / 8;
          let clear = true;
          for (const o of st.objects) {
            if (!o.gone && Math.hypot(o.x - x, o.y - y) < r * 1.2) {
              clear = false;
              break;
            }
          }
          if (clear) {
            const star = g.spawn('star', x, y);
            return star ? { x, y, id: star.id } : null;
          }
        }
      }
      return null;
    });
    expect(spot).not.toBeNull();

    // Record the longest below-min stretch from the next frame on.
    await page.evaluate(() => {
      const w = window as any;
      w.__maxBelow = 0;
      const tick = () => {
        w.__maxBelow = Math.max(w.__maxBelow, w.__game.state.belowMinFor);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    // A real tap pops the star; the chain sweeps the screen.
    await pointer(page, 'pointerdown', spot!.x, spot!.y, 3);

    await page.waitForTimeout(2500);
    const maxBelow = await page.evaluate(() => (window as any).__maxBelow as number);
    const alive = await gameEval(page, (g) => g.state.objects.filter((o) => !o.gone).length);
    expect(maxBelow).toBeLessThan(0.5);
    expect(alive).toBeGreaterThanOrEqual(6);
    expect(errors).toEqual([]);
  });
}

test('phase 4 screenshots: the four specials and a floating sprout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await dismissHand(page);
  await unlockSpecials(page);

  // The four specials in a 2x2 grid. ignoreSpecialRules lifts the on-screen
  // cap so all four can stand together for the photo.
  await gameEval(page, (g) => {
    const st = g.state;
    st.objects.length = 0;
    const opts = { ignoreSpecialRules: true };
    g.spawn('sprout', st.width * 0.22, st.height * 0.22, opts);
    g.spawn('cracker', st.width * 0.78, st.height * 0.22, opts);
    g.spawn('gingerbread', st.width * 0.22, st.height * 0.62, opts);
    g.spawn('star', st.width * 0.78, st.height * 0.62, opts);
  });
  // Let the sprout drift and puff a little; replacements rising from the
  // bottom edge are part of normal play and fine in the shot.
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'screenshots/phase4-specials.png' });

  // A sprout mid-float on its own.
  await gameEval(page, (g) => {
    const st = g.state;
    st.objects.length = 0;
    const s = g.spawn('sprout', st.width * 0.5, st.height * 0.45, { ignoreSpecialRules: true });
    st.tapAt(s!.x, s!.y);
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'screenshots/phase4-sprout-float.png' });
});