// Bauble: six bright colours with stripes, dots or a star.
// Bursts into shards and sparkles on pop.
import type { ObjectTypeDef } from '../types';
import { OUTLINE, darken, face, highlight, outlineWidth, starPath } from './sticker';

export const BAUBLE_COLORS = [
  '#ff4d5e', // red
  '#ffc93c', // gold
  '#3ddc84', // green
  '#4dc9ff', // blue
  '#b06bff', // purple
  '#ff8c42', // orange
] as const;

const PATTERNS = ['stripes', 'dots', 'star'] as const;

// variant encodes colour*3 + pattern (the colour comes from a shuffled bag).
function colorOf(variant: number): string {
  return BAUBLE_COLORS[Math.floor(variant / 3) % BAUBLE_COLORS.length];
}
function patternOf(variant: number): string {
  return PATTERNS[variant % PATTERNS.length];
}

export const baubleDef: ObjectTypeDef = {
  type: 'bauble',
  weight: 2, // baubles and presents are twice as likely as the others
  draw(ctx, obj, pad) {
    const r = obj.r;
    // The ball centre sits exactly at the pad centre; the cap fits inside
    // because callers pass pad >= r * 1.4.
    const cx = pad;
    const cy = pad;
    const color = colorOf(obj.variant);
    const lw = outlineWidth(r);

    // Cap and hook.
    ctx.beginPath();
    ctx.rect(cx - r * 0.18, cy - r - r * 0.16, r * 0.36, r * 0.24);
    ctx.fillStyle = '#e8c86a';
    ctx.fill();
    ctx.lineWidth = lw * 0.7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - r - r * 0.24, r * 0.12, Math.PI, 0);
    ctx.lineWidth = lw * 0.7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Ball.
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    // Pattern, clipped to the ball.
    ctx.save();
    ctx.clip();
    const pattern = patternOf(obj.variant);
    if (pattern === 'stripes') {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.5);
      for (let i = -2; i <= 2; i += 1) {
        ctx.fillRect(-r * 1.2, i * r * 0.44 - r * 0.09, r * 2.4, r * 0.18);
      }
      ctx.restore();
    } else if (pattern === 'dots') {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      const dots: [number, number][] = [
        [-0.55, -0.45], [0.5, -0.55], [-0.62, 0.35], [0.6, 0.4], [0, 0.72], [-0.15, -0.05],
      ];
      for (const [dx, dy] of dots) {
        ctx.beginPath();
        ctx.arc(cx + dx * r, cy + dy * r, r * 0.11, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      starPath(ctx, cx, cy - r * 0.05, r * 0.55, r * 0.24);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fill();
    }
    // Crescent shading hugging the lower-right rim. The face sits well
    // inside r * 0.84, so the crescent never touches eyes, cheeks or mouth.
    const cres = r * 0.16;
    ctx.beginPath();
    ctx.arc(cx, cy, r - cres / 2, -0.35, Math.PI / 2 + 0.35);
    ctx.lineWidth = cres;
    ctx.lineCap = 'round';
    ctx.strokeStyle = darken(color, 0.15);
    ctx.stroke();
    ctx.restore();

    // Outline on top of everything.
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    highlight(ctx, cx - r * 0.42, cy - r * 0.45, r * 0.2, r * 0.11);
    face(ctx, cx, cy + r * 0.12, r * 0.82);
  },
  onPop(ctx, obj) {
    // The ring comes from the 'popped' event; the shards (20-25 pieces in the
    // bauble's colour, white and gold) are the burst.
    ctx.fx.shardBurst(obj.x, obj.y, obj.r, obj.variant);
  },
};

export { colorOf as baubleColor, patternOf as baublePattern };