// Present: a wrapped gift with a bow and a face. On pop the paper flies
// off as confetti and a toy (teddy/car/rocket/duck) jumps out.
import { CONFIG } from '../config';
import type { ObjectTypeDef } from '../types';
import { BAUBLE_COLORS } from './bauble';
import { OUTLINE, darken, face, highlight, outlineWidth } from './sticker';

// The colour bag index picks the wrapping paper; the pattern slot picks
// the ribbon colour.
function wrapColorOf(variant: number): string {
  return BAUBLE_COLORS[Math.floor(variant / 3) % BAUBLE_COLORS.length];
}
const RIBBONS = ['#ffd76a', '#ffffff', '#ff5c8a'] as const;
function ribbonOf(variant: number): string {
  return RIBBONS[variant % RIBBONS.length];
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rad: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export const presentDef: ObjectTypeDef = {
  type: 'present',
  weight: 2, // baubles and presents are twice as likely as the others
  draw(ctx, obj, pad) {
    const r = obj.r;
    const cx = pad;
    const cy = pad;
    const hw = r * 0.92; // box half width
    const hh = r * 0.74; // box half height (below the bow)
    const top = cy - hh;
    const color = wrapColorOf(obj.variant);
    const ribbon = ribbonOf(obj.variant);
    const lw = outlineWidth(r);

    // Box.
    roundedRect(ctx, cx - hw, top, hw * 2, hh * 2, r * 0.14);
    ctx.fillStyle = color;
    ctx.fill();

    // Ribbon bands, clipped to the box.
    ctx.save();
    ctx.clip();
    ctx.fillStyle = ribbon;
    ctx.fillRect(cx - r * 0.14, top, r * 0.28, hh * 2); // vertical band
    ctx.fillRect(cx - hw, cy - r * 0.14, hw * 2, r * 0.28); // horizontal band
    // Crescent shading hugging the lower-right of the box.
    ctx.beginPath();
    ctx.moveTo(cx + hw, top + hh * 0.4);
    ctx.quadraticCurveTo(cx + hw - r * 0.1, cy + hh, cx + hw - hw * 0.9, cy + hh);
    ctx.lineWidth = r * 0.16;
    ctx.lineCap = 'round';
    ctx.strokeStyle = darken(color, 0.15);
    ctx.stroke();
    ctx.restore();

    // Box outline.
    roundedRect(ctx, cx - hw, top, hw * 2, hh * 2, r * 0.14);
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Bow: two loops and a knot, sitting on the top edge.
    const loopR = r * 0.3;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + s * loopR * 0.9, top - loopR * 0.55, loopR, loopR * 0.66, s * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = ribbon;
      ctx.fill();
      ctx.lineWidth = lw * 0.8;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, top - loopR * 0.28, r * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = darken(ribbon, 0.12);
    ctx.fill();
    ctx.lineWidth = lw * 0.8;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Face on the lower half of the box, clear of both ribbon bands.
    face(ctx, cx, cy + hh * 0.52, r * 0.52);
    highlight(ctx, cx - hw * 0.55, top + r * 0.18, r * 0.18, r * 0.1);
  },
  onPop(ctx, obj) {
    // The ring comes from the 'popped' event. Paper flies off as confetti
    // and the toy jumps out, bounces once at the bottom and falls away.
    ctx.fx.confetti(obj.x, obj.y, CONFIG.present.paperCount);
    ctx.fx.toyJump(obj.x, obj.y, obj.r, obj.variant);
  },
};