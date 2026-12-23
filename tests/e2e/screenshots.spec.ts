// Phase 1 screenshots: the night scene with the hint hand, every bauble
// colour and pattern, one pop captured at 0/80/200/400ms, and normal play
// after 10s in both orientations. Saved to /screenshots.
import { writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { dismissHand, gameEval, open, pointer } from './helpers';

// variant = colour*3 + pattern; patterns are 0 stripes, 1 dots, 2 star.
const GRID_VARIANTS = [0, 3, 6, 9, 12, 15, 4, 8, 11];

test('phase 1 scene and variant grid', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);

  // The scene, with the hint hand mid-cycle (it appears before first touch).
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'screenshots/phase1-scene-with-hand.png' });

  // Spend the first-touch grant so the hand stays away, then let its burst
  // shards expire so the reference frame is clean.
  await dismissHand(page);
  await page.waitForTimeout(1000);

  // Every colour and pattern in one frame. Empty the array directly (no
  // stepping, so the replacement timer cannot sneak spawns in) and lay out
  // the grid in the same evaluate as the spawn.
  await page.evaluate((variants: number[]) => {
    const g = (window as any).__game;
    g.state.objects.length = 0;
    const W = g.state.width;
    const H = g.state.height;
    const cols = [W * 0.17, W * 0.5, W * 0.83];
    const rows = [H * 0.28, H * 0.46, H * 0.7];
    let i = 0;
    for (const y of rows) {
      for (const x of cols) {
        const o = g.spawn('bauble', x, y);
        if (o) o.variant = variants[i++ % variants.length];
      }
    }
  }, GRID_VARIANTS);
  await page.waitForTimeout(120);
  await page.screenshot({ path: 'screenshots/phase1-baubles.png' });
});

test('phase 1 pop burst frames at 0, 80, 200 and 400ms', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await dismissHand(page);

  // In-page recorder: after the pop, grab the canvas at each mark. rAF keeps
  // the frames tied to real rendered frames, not setTimeout guesses.
  await page.evaluate(() => {
    const w = window as any;
    w.__shots = [];
    const marks = [0, 80, 200, 400];
    const canvas = document.querySelector('canvas') as HTMLCanvasElement | null;
    if (!canvas) throw new Error('no canvas');
    w.__startPopRecorder = () => {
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
    const o = g.spawn('bauble', g.state.width * 0.5, g.state.height * 0.55);
    return { x: o?.x ?? 0, y: o?.y ?? 0 };
  });
  await pointer(page, 'pointerdown', spot.x, spot.y, 5);
  await page.evaluate(() => (window as any).__startPopRecorder());
  await page.waitForFunction(() => (window as any).__shots.length >= 4, null, { timeout: 5000 });

  const shots = await page.evaluate(() => (window as any).__shots as { t: number; data: string }[]);
  for (const s of shots) {
    writeFileSync(`screenshots/phase1-pop-${s.t}ms.png`, Buffer.from(s.data.split(',')[1], 'base64'));
  }
});

test('phase 2 object grid: present, snowball, bell', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await dismissHand(page);
  await page.waitForTimeout(800);

  // Stage the grid without stepping so no replacements sneak in. Each row
  // shows one type in two variants.
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.state.objects.length = 0;
    // Park the replacement timers so nothing spawns during the wait, and
    // clear the fx the hand-dismiss pop may have left (toy, confetti).
    g.state.growTimer = -1e9;
    g.state.replaceTimer = -1e9;
    const fx = g.fx;
    for (const k of ['particles', 'rings', 'toys', 'splats', 'puffs', 'confettiParts', 'fireworkBursts', 'flyingLights']) {
      fx[k].length = 0;
    }
    const W = g.state.width;
    const H = g.state.height;
    const cols = [W * 0.22, W * 0.5, W * 0.78];
    const rows = [H * 0.3, H * 0.55];
    const plan: [string, number][] = [
      ['present', 0], ['snowball', 0], ['bell', 0],
      ['present', 7], ['snowball', 1], ['bell', 4],
    ];
    plan.forEach(([type, variant], i) => {
      const o = g.spawn(type, cols[i % 3], rows[Math.floor(i / 3)]);
      if (o) o.variant = variant;
    });
  });
  await page.waitForTimeout(120);
  await page.screenshot({ path: 'screenshots/phase2-objects.png' });
});

test('phase 2 pop frames: four presents, a snowball and a bell', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await dismissHand(page);

  // Frame-exact recorder, same technique as the phase 1 pop shots.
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

  await page.evaluate(() => {
    const g = (window as any).__game;
    g.state.objects.length = 0;
    // Park the replacement timers and clear leftover fx from the hand pop.
    g.state.growTimer = -1e9;
    g.state.replaceTimer = -1e9;
    const fx = g.fx;
    for (const k of ['particles', 'rings', 'toys', 'splats', 'puffs', 'confettiParts', 'fireworkBursts', 'flyingLights']) {
      fx[k].length = 0;
    }
    const W = g.state.width;
    const H = g.state.height;
    // Four presents (variants 0-3 jump out teddy, car, rocket, duck),
    // plus a snowball (splat) and a bell (ring + shove).
    for (let v = 0; v < 4; v += 1) {
      const o = g.spawn('present', W * (0.15 + v * 0.233), H * 0.3);
      if (o) o.variant = v;
    }
    const s = g.spawn('snowball', W * 0.3, H * 0.6);
    if (s) s.variant = 0;
    const b = g.spawn('bell', W * 0.7, H * 0.6);
    if (b) b.variant = 0;
  });
  await page.evaluate(() => {
    const g = (window as any).__game;
    // No excludeId: each call must pop the object it points at.
    for (const o of [...g.state.objects]) g.state.popAt(o.x, o.y, o.r + 4);
    // Re-pin: step() resets growTimer to 0 whenever the screen is at or
    // above the minimum, so the staging-time pin was wiped before the pop
    // emptied the screen and the growers started again.
    g.state.growTimer = -1e9;
    g.state.replaceTimer = -1e9;
  });
  await page.evaluate(() => (window as any).__startRecorder());
  await page.waitForFunction(() => (window as any).__shots.length >= 1, null, { timeout: 5000 });

  const shots = await page.evaluate(() => (window as any).__shots as { t: number; data: string }[]);
  writeFileSync(`screenshots/phase2-pops-${shots[0].t}ms.png`, Buffer.from(shots[0].data.split(',')[1], 'base64'));
});

test('phase 1 normal play after 10s in both orientations', async ({ page }) => {
  // Portrait.
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.waitForTimeout(10_000);
  await page.screenshot({ path: 'screenshots/phase1-play-10s-portrait.png' });

  // Landscape: same seed, fresh page state at the rotated viewport.
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page);
  await page.waitForTimeout(10_000);
  await page.screenshot({ path: 'screenshots/phase1-play-10s-landscape.png' });
});