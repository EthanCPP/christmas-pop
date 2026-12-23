// Cracker: bangs, throws paper confetti and pops nearby objects in a
// staggered chain (nearest first). The bang sound comes from 'popped'.
import { CONFIG } from '../config';
import type { ObjectTypeDef } from '../types';
import { OUTLINE, darken, face, highlight, outlineWidth } from './sticker';

// The pattern slot picks one of three wrapper colours.
const WRAPS = ['#ff4d5e', '#3ddc84', '#4dc9ff'] as const;

export const crackerDef: ObjectTypeDef = {
  type: 'cracker',
  looks: 3,
  weight: 1,
  special: true,
  draw(ctx, obj, pad) {
    const r = obj.r;
    const cx = pad;
    const cy = pad;
    const color = WRAPS[obj.variant % WRAPS.length];
    const lw = outlineWidth(r);

    // Twisted ends, drawn first so the body overlaps them.
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + s * r * 0.6, cy - r * 0.28);
      ctx.lineTo(cx + s * r * 1.12, cy - r * 0.44);
      ctx.lineTo(cx + s * r * 0.98, cy);
      ctx.lineTo(cx + s * r * 1.12, cy + r * 0.44);
      ctx.lineTo(cx + s * r * 0.6, cy + r * 0.28);
      ctx.closePath();
      ctx.fillStyle = darken(color, 0.18);
      ctx.fill();
      ctx.lineWidth = lw * 0.8;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }

    // Body capsule.
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.78, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    // Crescent shading inside the body, clipped to it.
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.3, r * 0.8, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = darken(color, 0.14);
    ctx.fill();
    ctx.restore();

    // Body outline.
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.78, r * 0.52, 0, 0, Math.PI * 2);
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Face and highlight.
    face(ctx, cx, cy - r * 0.02, r * 0.5);
    highlight(ctx, cx - r * 0.42, cy - r * 0.24, r * 0.16, r * 0.09);
  },
  onPop(ctx, obj) {
    // Paper confetti, then pop nearby objects nearest-first, staggered so
    // the chain ripples out instead of vanishing in one frame.
    ctx.fx.confetti(obj.x, obj.y, CONFIG.cracker.paperCount);
    const hits = ctx.game.popAllWithin(
      obj.x,
      obj.y,
      obj.r * CONFIG.cracker.radiusMult,
      obj.id,
    );
    hits.forEach((o, i) => ctx.game.queuePop(o, CONFIG.pop.chainStagger * (i + 1)));
  },
};