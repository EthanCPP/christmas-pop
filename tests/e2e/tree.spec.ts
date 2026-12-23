// Phase 3 e2e: the tree lights up from real pops, the party runs end to
// end (including through a rotation), the scene crossfades when it ends,
// and screenshots of the tree, a light in flight and the party.
import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { dismissHand, gameEval, open, pointer } from './helpers';

const VIEWPORTS = [
  { w: 390, h: 844 }, // portrait phone
  { w: 844, h: 390 }, // landscape phone
  { w: 320, h: 568 }, // smallest phone
];

/** Record every bus event type from here on. */
async function recordEvents(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as any;
    w.__events = [];
    w.__game.state.bus.on((e: any) => w.__events.push(e.type));
  });
}

async function readEvents(page: import('@playwright/test').Page): Promise<string[]> {
  return page.evaluate(() => (window as any).__events as string[]);
}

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

for (const vp of VIEWPORTS) {
  test(`25 pops light the tree, the party runs through a rotation at ${vp.w}x${vp.h}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize({ width: vp.w, height: vp.h });
    await open(page);
    await dismissHand(page);
    await recordEvents(page);

    await lightAllBulbs(page);
    // The lights fly for ~0.5s, then all 25 bulbs are lit.
    await page.waitForFunction(() => (window as any).__game.tree.partyActive, null, {
      timeout: 4000,
    });
    const t = await gameEval(page, (g) => ({
      lit: g.tree.litCount,
      bulbs: g.tree.bulbPositions.length,
    }));
    expect(t.lit).toBe(25);
    expect(t.bulbs).toBe(25);
    let events = await readEvents(page);
    expect(events.filter((e) => e === 'lightLanded').length).toBe(25);
    expect(events).toContain('partyStarted');

    // Popping keeps working during the party: the tap pops the bauble we
    // just spawned. (The global pop count can also rise on its own — a
    // wandering sprout replacement pops whatever it touches, by design —
    // so we check the tapped object by id, not the total.)
    const before = await gameEval(page, (g) => g.state.totalPops);
    const pos = await gameEval(page, (g) => {
      const o = g.spawn('bauble', g.state.width * 0.5, g.state.height * 0.3);
      return { x: o!.x, y: o!.y, id: o!.id };
    });
    await pointer(page, 'pointerdown', pos.x, pos.y, 2);
    await page.waitForFunction(
      (id) => {
        const g = (window as any).__game;
        return !g.state.objects.some((o: any) => o.id === id);
      },
      pos.id,
      { timeout: 2000 },
    );
    const after = await gameEval(page, (g) => g.state.totalPops);
    expect(after).toBeGreaterThanOrEqual(before + 1);

    // Rotate mid-party: nothing breaks, the party carries on.
    await page.setViewportSize({ width: vp.h, height: vp.w });
    await page.waitForTimeout(400);
    expect(errors).toEqual([]);
    const stillParty = await gameEval(page, (g) => g.tree.partyActive);
    expect(stillParty).toBe(true);

    // The party ends after its duration and the scene crossfades.
    await page.waitForFunction(() => !(window as any).__game.tree.partyActive, null, {
      timeout: 12000,
    });
    events = await readEvents(page);
    expect(events.filter((e) => e === 'partyEnded').length).toBe(1);
    expect(events).toContain('sceneChanged');
    // The crossfade landed on the next scene in the rotation (phase 5:
    // village -> North Pole -> starry purple -> village).
    expect(
      await page.evaluate(() => (window as any).__game.renderer.sceneIndex),
    ).toBe(1);
    expect(errors).toEqual([]);
  });
}

test('phase 3 screenshots: the tree, a light in flight and the party', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);

  // The tree in the night scene, hint hand faded, play settled.
  await dismissHand(page);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'screenshots/phase3-tree.png' });

  // A light in flight: pop a bauble with a real pointer and grab the frame
  // at 250ms, while the light is still travelling to the tree.
  await page.evaluate(() => {
    const w = window as any;
    w.__shots = [];
    const marks = [250];
    const canvas = document.querySelector('canvas') as HTMLCanvasElement | null;
    if (!canvas) throw new Error('no canvas');
    w.__startRecorder = () => {
      const t0 = performance.now();
      let next = 0;
      const tick = () => {
        const el = performance.now() - t0;
        while (next < marks.length && el >= marks[next]) {
          w.__shots.push({ t: marks[next], data: canvas.toDataURL('image/png') });
          next += 1;
        }
        if (next < marks.length) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
  });
  const spot = await gameEval(page, (g) => {
    const o = g.spawn('bauble', g.state.width * 0.5, g.state.height * 0.6);
    return { x: o?.x ?? 0, y: o?.y ?? 0 };
  });
  await pointer(page, 'pointerdown', spot.x, spot.y, 5);
  await page.evaluate(() => (window as any).__startRecorder());
  await page.waitForFunction(() => (window as any).__shots.length >= 1, null, { timeout: 5000 });
  const shots = await page.evaluate(() => (window as any).__shots as { t: number; data: string }[]);
  writeFileSync(
    `screenshots/phase3-bulb-flight-${shots[0].t}ms.png`,
    Buffer.from(shots[0].data.split(',')[1], 'base64'),
  );

  // The party: light every bulb, wait for the party, let the fireworks and
  // the dance run a moment, then shoot. (Under the hint-hand idle timeout,
  // so the hand stays away.)
  await lightAllBulbs(page);
  await page.waitForFunction(() => (window as any).__game.tree.partyActive, null, {
    timeout: 4000,
  });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'screenshots/phase3-party.png' });
});