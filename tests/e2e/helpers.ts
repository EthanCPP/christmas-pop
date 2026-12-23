// Shared helpers for e2e tests. The game exposes window.__game in dev/test
// builds; these helpers drive it and synthesise pointer events.
import { expect, type Page } from '@playwright/test';
import type { EventBus } from '../../src/events';

export interface ObjState {
  id: number;
  x: number;
  y: number;
  r: number;
  gone: boolean;
  born: number;
  data: Record<string, number | boolean>;
}

export interface TestGame {
  state: {
    totalPops: number;
    time: number;
    width: number;
    height: number;
    targetCount: number;
    belowMinFor: number;
    objects: ObjState[];
    tapAt(x: number, y: number): ObjState | null;
    sleighIn: number;
    sleigh: { active: boolean; x: number; y: number; dir: number };
    partyCount: number;
    windDownT: number;
    bus: EventBus;
  };
  fx: { particleCount: number };
  hand: { active: boolean };
  tree: {
    partyActive: boolean;
    litCount: number;
    partyT: number;
    bulbPositions: { x: number; y: number }[];
  };
  seed: number;
  spawn(type?: string, x?: number, y?: number, opts?: { grow?: boolean; ignoreSpecialRules?: boolean }): ObjState | null;
  step(n?: number): void;
}

/** Run a function against window.__game inside the page. */
export async function gameEval<T>(page: Page, fn: (g: TestGame, a: any) => T, arg?: unknown): Promise<T> {
  return page.evaluate(
    ([src, a]) => {
      const g = (window as any).__game;
      if (!g) throw new Error('window.__game not available');
      // The test function is serialised as source and re-created in the page.
      // eslint-disable-next-line no-new-func
      return new Function('g', 'a', `return (${src})(g, a)`)(g, a);
    },
    [fn.toString(), arg] as const,
  );
}

export type PointerType = 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel';

/** Dispatch a synthetic pointer event on the game canvas. */
export async function pointer(
  page: Page,
  type: PointerType,
  x: number,
  y: number,
  id = 1,
): Promise<void> {
  await page.evaluate(
    ({ type, x, y, id }) => {
      const c = document.getElementById('game') as HTMLCanvasElement;
      c.dispatchEvent(
        new PointerEvent(type, {
          clientX: x,
          clientY: y,
          pointerId: id,
          pointerType: 'touch',
          bubbles: true,
          cancelable: true,
          isPrimary: id === 1,
        }),
      );
    },
    { type, x, y, id },
  );
}

/** Load the game with a fixed seed and wait for the test hook. */
export async function open(page: Page, seed = 42): Promise<void> {
  await page.goto(`/?seed=${seed}`);
  await page.waitForFunction(() => !!(window as any).__game);
}

/** Spend the "first touch pops nearest" grant and let the hint hand fade. */
export async function dismissHand(page: Page): Promise<void> {
  const pos = await gameEval(page, (g) => {
    const o = g.state.objects.find((o) => !o.gone);
    return o ? { x: o.x, y: o.y } : null;
  });
  if (pos) await pointer(page, 'pointerdown', pos.x, pos.y, 1);
  await page.waitForTimeout(400); // hand fades out, particles die down
}

/** Pop happens synchronously in the pointerdown handler. */
export async function expectPops(page: Page, before: number): Promise<void> {
  await expect
    .poll(() => gameEval(page, (g) => g.state.totalPops), { timeout: 2000 })
    .toBeGreaterThanOrEqual(before);
}