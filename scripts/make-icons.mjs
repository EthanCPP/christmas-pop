// Generates the PWA icons: a sticker-style red bauble, matching the one in
// the game (src/objects/bauble.ts). Run with: node scripts/make-icons.mjs
//
// The drawing happens on a canvas inside headless Chromium (the same engine
// the game renders with); the PNG comes back as a data URL and is written to
// public/icons/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { chromium } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'public', 'icons');

const SPECS = [
  { file: 'icon-192.png', size: 192, bg: null, scale: 1.0 },
  { file: 'icon-512.png', size: 512, bg: null, scale: 1.0 },
  // Maskable icons need the art inside the central safe zone (~80% circle).
  { file: 'icon-maskable-512.png', size: 512, bg: '#141a3d', scale: 0.72 },
  { file: 'apple-touch-icon.png', size: 180, bg: '#141a3d', scale: 0.86 },
];

// Plain-browser drawing code: the sticker bauble from bauble.ts — cap and
// hook, red ball with white stripes, crescent shading, outline, highlight
// and a little face.
const DRAW = `
(size, bg, scale) => {
  const OUT = '#33204a';
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);
  }
  const cx = size / 2;
  const cy = size * 0.56;
  const r = size * 0.33 * scale;
  const lw = Math.max(2, r * 0.09);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Hook.
  ctx.beginPath();
  ctx.arc(cx, cy - r - r * 0.24, r * 0.12, Math.PI, 0);
  ctx.lineWidth = lw * 0.7;
  ctx.strokeStyle = OUT;
  ctx.stroke();

  // Cap.
  ctx.beginPath();
  ctx.rect(cx - r * 0.18, cy - r - r * 0.16, r * 0.36, r * 0.24);
  ctx.fillStyle = '#e8c86a';
  ctx.fill();
  ctx.lineWidth = lw * 0.7;
  ctx.strokeStyle = OUT;
  ctx.stroke();

  // Ball.
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#ff4d5e';
  ctx.fill();

  // Stripes, clipped to the ball, then the crescent shading.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.5);
  for (let i = -2; i <= 2; i += 1) {
    ctx.fillRect(-r * 1.2, i * r * 0.44 - r * 0.09, r * 2.4, r * 0.18);
  }
  ctx.restore();
  const cres = r * 0.16;
  ctx.beginPath();
  ctx.arc(cx, cy, r - cres / 2, -0.35, Math.PI / 2 + 0.35);
  ctx.lineWidth = cres;
  ctx.strokeStyle = '#d94150'; // darken('#ff4d5e', 0.15)
  ctx.stroke();
  ctx.restore();

  // Outline on top of everything.
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUT;
  ctx.stroke();

  // Highlight.
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.42, cy - r * 0.45, r * 0.2, r * 0.11, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();

  // Face: two eyes and a smile, in the game's sticker style.
  const fy = cy + r * 0.12;
  ctx.fillStyle = OUT;
  ctx.beginPath();
  ctx.arc(cx - r * 0.3, fy - r * 0.12, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + r * 0.3, fy - r * 0.12, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, fy + r * 0.02, r * 0.22, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.lineWidth = r * 0.07;
  ctx.strokeStyle = OUT;
  ctx.stroke();

  return c.toDataURL('image/png');
}
`;

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const spec of SPECS) {
  const dataUrl = await page.evaluate(
    ({ size, bg, scale, drawSrc }) => {
      const draw = new Function(`return (${drawSrc})`)();
      return draw(size, bg, scale);
    },
    { ...spec, drawSrc: DRAW },
  );
  const b64 = dataUrl.split(',')[1];
  writeFileSync(join(outDir, spec.file), Buffer.from(b64, 'base64'));
  console.log(`wrote public/icons/${spec.file} (${spec.size}x${spec.size})`);
}
await browser.close();