// Wiring and the frame loop. Rules step at a fixed 60Hz with capped
// catch-up; drawing happens once per animation frame.
import { AudioEngine } from './audio';
import { CONFIG } from './config';
import { EventBus } from './events';
import { Fx } from './fx';
import { Game } from './game';
import { HintHand } from './hand';
import { Input } from './input';
import { Renderer } from './render';
import { mulberry32 } from './rng';
import { Tree } from './tree';
import type { GameObject } from './types';

const canvas = document.getElementById('game') as HTMLCanvasElement | null;
if (!canvas) throw new Error('#game canvas not found');

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seed = seedParam !== null ? (parseInt(seedParam, 10) || 1) : (Math.random() * 2 ** 31) | 0;

const reducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const bus = new EventBus();
const fxRng = mulberry32(seed ^ 0x9e3779b9);
const fx = new Fx({
  bus,
  rng: fxRng,
  width: window.innerWidth,
  height: window.innerHeight,
  reducedMotion,
});
const game = new Game({ width: window.innerWidth, height: window.innerHeight, seed, bus, fx });
const audio = new AudioEngine(bus);
const hand = new HintHand(game, mulberry32(seed ^ 0x51ed270b));
const tree = new Tree({
  bus,
  fx,
  rng: mulberry32(seed ^ 0x7f4a7c15),
  width: window.innerWidth,
  height: window.innerHeight,
});
const renderer = new Renderer(canvas, game, fx, hand, tree, reducedMotion);
new Input(canvas, game, audio);

// When the party ends the bulbs go out and the world crossfades to the next
// scene in the three-scene rotation (village, North Pole, starry purple).
// The fade itself — background and tree colour together — is renderer-side.
bus.on((e) => {
  if (e.type === 'partyEnded') {
    renderer.crossfadeToNext();
    bus.emit({ type: 'sceneChanged', scene: renderer.sceneIndex });
  }
});

// First audio unlock needs a user gesture; also retry on touchend/visibility.
const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock, { passive: true });
window.addEventListener('touchend', unlock, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') unlock();
});

window.addEventListener('resize', () => renderer.resize());
window.addEventListener('orientationchange', () => setTimeout(() => renderer.resize(), 120));

// --- Frame loop -------------------------------------------------------------

const STEP = 1 / CONFIG.sim.hz;
let last = performance.now();
let acc = 0;

function frame(now: number): void {
  const dtMs = now - last;
  last = now;
  renderer.noteFrame(dtMs);

  acc += Math.min(dtMs / 1000, 0.25);
  let steps = 0;
  while (acc >= STEP && steps < CONFIG.sim.maxCatchUpSteps) {
    game.step(STEP);
    fx.step(STEP);
    tree.step(STEP);
    if (!reducedMotion()) renderer.snow.step(STEP);
    hand.step(STEP);
    acc -= STEP;
    steps += 1;
  }
  if (steps >= CONFIG.sim.maxCatchUpSteps) acc = 0; // capped catch-up

  renderer.draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// --- Test hook ---------------------------------------------------------------

export interface GameHook {
  state: Game;
  fx: Fx;
  audio: AudioEngine;
  hand: HintHand;
  tree: Tree;
  renderer: Renderer;
  seed: number;
  version: number;
  spawn(type?: string, x?: number, y?: number, opts?: { grow?: boolean; ignoreSpecialRules?: boolean }): GameObject | null;
  step(n?: number): void;
}

declare global {
  interface Window {
    __game?: GameHook;
  }
}

// Offline play: the service worker caches the app's own assets. Registered
// in production builds only, so it never interferes with dev tests.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // If the worker cannot register the game still plays (online); never
      // let a caching failure block the game.
    });
  });
}

// Test builds only (vite dev, or a build with --mode test).
if (import.meta.env.DEV || import.meta.env.MODE === 'test') {
  window.__game = {
    state: game,
    fx,
    audio,
    hand,
    tree,
    renderer,
    seed,
    version: 1,
    spawn: (type, x, y, opts) => game.spawn(type, x, y, opts),
    step: (n = 1) => {
      for (let i = 0; i < n; i += 1) {
        game.step(STEP);
        fx.step(STEP);
        tree.step(STEP);
        if (!reducedMotion()) renderer.snow.step(STEP);
        hand.step(STEP);
      }
    },
  };
}