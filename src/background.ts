// Backgrounds: drawn once per resize and cached. Softer and darker than the
// objects so objects stand out. Plus gentle falling snow (off under
// prefers-reduced-motion, which render decides).
import { starPath } from './objects/sticker';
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

/** Blend two #rrggbb colours; t is clamped to 0..1. Used to crossfade the
 *  tree colour together with the scene during a crossfade. */
export function lerpHex(a: string, b: string, t: number): string {
  const k = Math.min(1, Math.max(0, t));
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const mix = (shift: number): number => {
    const ca = (pa >> shift) & 255;
    const cb = (pb >> shift) & 255;
    return Math.round(ca + (cb - ca) * k);
  };
  const v = (mix(16) << 16) | (mix(8) << 8) | mix(0);
  return `#${v.toString(16).padStart(6, '0')}`;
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

function drawHouse(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  s: number,
  rng: RNG,
): void {
  // A small muted house with a snow-capped roof and two warm windows.
  // s is the house width; everything else scales from it.
  const bw = s;
  const bh = s * 0.62;
  const left = x - bw / 2;
  const top = baseY - bh;
  // Body.
  ctx.fillStyle = '#463a55';
  ctx.fillRect(left, top, bw, bh);
  // Chimney (drawn before the roof so the roof covers its base).
  const side = rng() < 0.5 ? -1 : 1;
  ctx.fillStyle = '#372c47';
  ctx.fillRect(x + side * bw * 0.28 - s * 0.07, top - bh * 0.55, s * 0.14, bh * 0.5);
  // Roof.
  ctx.fillStyle = '#372c47';
  ctx.beginPath();
  ctx.moveTo(left - bw * 0.12, top);
  ctx.lineTo(x, top - bh * 0.62);
  ctx.lineTo(left + bw * 1.12, top);
  ctx.closePath();
  ctx.fill();
  // Snow along the roof edges.
  ctx.strokeStyle = '#e9eefb';
  ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(left - bw * 0.1, top - s * 0.02);
  ctx.lineTo(x, top - bh * 0.62 + s * 0.02);
  ctx.lineTo(left + bw * 1.1, top - s * 0.02);
  ctx.stroke();
  // Two warm windows.
  ctx.fillStyle = '#ffd98a';
  const ww = bw * 0.2;
  ctx.fillRect(x - bw * 0.26 - ww / 2, top + bh * 0.3, ww, ww);
  ctx.fillRect(x + bw * 0.26 - ww / 2, top + bh * 0.3, ww, ww);
}

function drawAurora(ctx: CanvasRenderingContext2D, w: number, h: number, rng: RNG): void {
  // Three soft curtain bands across the upper sky. Static (cached with the
  // background), so there is no shimmering and no flash-safety concern.
  const bands: [string, number][] = [
    ['84, 224, 161', 0], // green
    ['89, 199, 224', 1], // teal
    ['154, 125, 224', 2], // violet
  ];
  for (const [rgb, i] of bands) {
    const baseY = h * (0.1 + i * 0.085);
    const amp = h * (0.035 + i * 0.01);
    const depth = h * (0.16 - i * 0.03);
    const freq = 1.6 + i * 0.5;
    const phase = rng() * Math.PI * 2;
    const grad = ctx.createLinearGradient(0, baseY - amp, 0, baseY + depth);
    grad.addColorStop(0, `rgba(${rgb}, 0)`);
    grad.addColorStop(0.35, `rgba(${rgb}, 0.3)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    const steps = 16;
    ctx.beginPath();
    for (let s = 0; s <= steps; s += 1) {
      const x = (s / steps) * w;
      const y = baseY + Math.sin((x / w) * Math.PI * 2 * freq + phase) * amp;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let s = steps; s >= 0; s -= 1) {
      const x = (s / steps) * w;
      const y = baseY + depth + Math.sin((x / w) * Math.PI * 2 * freq + phase + 0.6) * amp;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
}

function drawSparkles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rng: RNG,
  count: number,
): void {
  // A few bigger four-point twinkles among the small stars.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < count; i += 1) {
    const x = randRange(rng, w * 0.05, w * 0.95);
    const y = randRange(rng, h * 0.05, h * 0.62);
    const r = randRange(rng, 3, 7);
    ctx.globalAlpha = randRange(rng, 0.5, 0.95);
    ctx.beginPath();
    starPath(ctx, x, y, r, r * 0.38);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function cloudPuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.fillStyle = color;
  for (const [dx, dy, s] of [
    [0, 0, 1],
    [-0.9, 0.25, 0.7],
    [0.9, 0.25, 0.75],
    [0.35, -0.35, 0.6],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x + dx * r, y + dy * r, r * s, r * s * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawClouds(ctx: CanvasRenderingContext2D, w: number, h: number, rng: RNG): void {
  const base = Math.min(w, h);
  // Soft lavender puffs drifting through the mid sky.
  const clusters: [number, number, number][] = [
    [0.16, 0.28, 1],
    [0.55, 0.2, 0.75],
    [0.86, 0.36, 1.05],
    [0.34, 0.5, 0.65],
    [0.7, 0.58, 0.8],
  ];
  for (const [fx, fy, s] of clusters) {
    cloudPuff(ctx, w * fx + randRange(rng, -w * 0.03, w * 0.03), h * fy, base * 0.085 * s, 'rgba(190, 164, 232, 0.3)');
  }
  // A bank of clouds along the bottom for the tree to stand on.
  for (let x = -0.05 * w; x <= w * 1.05; x += w * 0.16) {
    cloudPuff(ctx, x + randRange(rng, -w * 0.02, w * 0.02), h * 0.99, base * 0.13, '#8f6fc9');
  }
  for (let x = -0.05 * w; x <= w * 1.05; x += w * 0.2) {
    cloudPuff(ctx, x + randRange(rng, -w * 0.03, w * 0.03), h * 1.01, base * 0.11, '#a98ad9');
  }
}

// Scene 0: snowy night — the phase 1–3 look, now with a little village on
// the hills. The sky lightens towards the horizon so the dark outline, cap
// and loop stay clearly visible against the whole sky.
const snowyNight: Scene = {
  id: 'snowy-night',
  skyTop: '#233584',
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
    // The village: four houses toward the edges, so the centred tree stays
    // the star in portrait while landscape shows them all.
    const s = Math.min(w, h) * 0.085;
    const spots: [number, number][] = [
      [0.08, 0.9],
      [0.2, 0.945],
      [0.8, 0.945],
      [0.92, 0.9],
    ];
    for (const [fx, fy] of spots) {
      drawHouse(ctx, w * fx, h * fy, s * randRange(rng, 0.85, 1.15), rng);
    }
  },
};

// Scene 1: the North Pole — northern lights over an ice field, pink tree.
const northPole: Scene = {
  id: 'north-pole',
  // Light enough for the dark object outlines to show.
  skyTop: '#1a3a78',
  skyMid: '#2c5f9f',
  skyBottom: '#7fa3da',
  treeColor: '#dd7aa2',
  hasSnow: true,
  drawStatic(ctx, w, h, rng) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, this.skyTop);
    grad.addColorStop(0.55, this.skyMid);
    grad.addColorStop(1, this.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    drawStars(ctx, w, h, rng, Math.round((w * h) / 13000));
    drawAurora(ctx, w, h, rng);
    drawHills(ctx, w, h, ['#cfe0f4', '#eef5fd']);
  },
};

// Scene 2: a purple starry sky with clouds and a blue tree. No snow here —
// falling snow is for the two snowy scenes.
const starryPurple: Scene = {
  id: 'starry-purple',
  // Light enough for the dark object outlines to show.
  skyTop: '#45318c',
  skyMid: '#6549ae',
  skyBottom: '#9c80d6',
  treeColor: '#3f6fce',
  hasSnow: false,
  drawStatic(ctx, w, h, rng) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, this.skyTop);
    grad.addColorStop(0.55, this.skyMid);
    grad.addColorStop(1, this.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    drawStars(ctx, w, h, rng, Math.round((w * h) / 5200));
    drawSparkles(ctx, w, h, rng, Math.max(3, Math.round((w * h) / 60000)));
    drawClouds(ctx, w, h, rng);
  },
};

export const SCENES: Scene[] = [snowyNight, northPole, starryPurple];

/** Paint a scene to an offscreen canvas, once per resize. */
export function paintBackground(
  w: number,
  h: number,
  scene: Scene,
  seed: number,
  scale = 1,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(scale, scale);
    scene.drawStatic(ctx, w, h, mulberryish(seed));
  }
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