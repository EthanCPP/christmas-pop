// Backgrounds: drawn once per resize and cached. Softer and darker than the
// objects so objects stand out. Plus gentle falling snow (off under
// prefers-reduced-motion, which render decides).
import { randRange, type RNG } from './rng';

export interface Scene {
  id: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  treeColor: string;
  hasSnow: boolean;
  drawStatic(ctx: CanvasRenderingContext2D, w: number, h: number, rng: RNG): void;
}

function drawMoon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
): void {
  // Soft glow.
  const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 3);
  glow.addColorStop(0, 'rgba(255,244,200,0.25)');
  glow.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#f6eecb';
  ctx.fill();
  // Craters, simple and soft.
  ctx.fillStyle = 'rgba(210,198,160,0.55)';
  for (const [dx, dy, cr] of [
    [-0.3, -0.2, 0.18],
    [0.25, 0.1, 0.13],
    [-0.05, 0.35, 0.1],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, cr * r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStars(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rng: RNG,
  count: number,
): void {
  for (let i = 0; i < count; i += 1) {
    const x = randRange(rng, 0, w);
    const y = randRange(rng, 0, h * 0.7);
    const r = randRange(rng, 0.6, 1.8);
    ctx.globalAlpha = randRange(rng, 0.3, 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHills(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  colors: [string, string],
): void {
  // Two soft rounded hill layers along the bottom.
  ctx.fillStyle = colors[0];
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.86);
  ctx.quadraticCurveTo(w * 0.25, h * 0.78, w * 0.5, h * 0.88);
  ctx.quadraticCurveTo(w * 0.75, h * 0.97, w, h * 0.84);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = colors[1];
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.94);
  ctx.quadraticCurveTo(w * 0.3, h * 0.87, w * 0.6, h * 0.95);
  ctx.quadraticCurveTo(w * 0.8, h * 1.0, w, h * 0.92);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

// Scene 0: snowy night — the phase 1–3 look. Village details land in phase 5.
// The sky lightens towards the horizon so the dark outline, cap and loop stay
// clearly visible against the whole sky.
const snowyNight: Scene = {
  id: 'snowy-night',
  skyTop: '#17235a',
  skyMid: '#3a51a8',
  skyBottom: '#8f9be0',
  treeColor: '#2e7d4f',
  hasSnow: true,
  drawStatic(ctx, w, h, rng) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, this.skyTop);
    grad.addColorStop(0.55, this.skyMid);
    grad.addColorStop(1, this.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    drawStars(ctx, w, h, rng, Math.round((w * h) / 9000));
    const mr = Math.min(w, h) * 0.07;
    drawMoon(ctx, w * 0.82, h * 0.14, mr);
    drawHills(ctx, w, h, ['#c8d4ee', '#e6ecfa']);
  },
};

export const SCENES: Scene[] = [snowyNight];

/** Paint a scene to an offscreen canvas, once per resize. */
export function paintBackground(w: number, h: number, scene: Scene, seed: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d');
  if (ctx) scene.drawStatic(ctx, w, h, mulberryish(seed));
  return canvas;
}

function mulberryish(seed: number): RNG {
  // Local copy of the seeded generator so the background is stable per seed.
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Snowfall {
  private flakes: { x: number; y: number; r: number; speed: number; drift: number; phase: number }[] = [];
  private time = 0;

  constructor(private w: number, private h: number) {
    this.resize(w, h);
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    const want = Math.min(90, Math.round((w * h) / 14000));
    while (this.flakes.length < want) {
      this.flakes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1 + Math.random() * 2.2,
        speed: 18 + Math.random() * 34,
        drift: 6 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.flakes.length = want;
  }

  step(dt: number): void {
    this.time += dt;
    for (const f of this.flakes) {
      f.y += f.speed * dt;
      f.x += Math.sin(this.time * 0.8 + f.phase) * f.drift * dt;
      if (f.y > this.h + 4) {
        f.y = -4;
        f.x = Math.random() * this.w;
      }
      if (f.x > this.w + 4) f.x = -4;
      if (f.x < -4) f.x = this.w + 4;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    for (const f of this.flakes) {
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}