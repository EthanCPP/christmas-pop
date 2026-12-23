// Smiling gold star: pops everything on screen, nearest first, in a
// staggered chain. Each chained pop fires its own 'popped' event, so the
// sounds and effects ripple out on their own.
import { CONFIG } from '../config';
import type { ObjectTypeDef } from '../types';
import { OUTLINE, darken, face, highlight, outlineWidth, starPath } from './sticker';

export const starDef: ObjectTypeDef = {
  type: 'star',
  looks: 1,
  weight: 1,
  special: true,
  draw(ctx, obj, pad) {
    const r = obj.r;
    const cx = pad;
    const cy = pad;
    const color = '#ffd24a';
    const lw = outlineWidth(r);

    // Five-point star.
    starPath(ctx, cx, cy, r * 1.02, r * 0.54);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // A smaller darker star inside for depth.
    starPath(ctx, cx, cy + r * 0.04, r * 0.62, r * 0.32);
    ctx.fillStyle = darken(color, 0.12);
    ctx.fill();

    // Face in the middle and a highlight on the top point.
    face(ctx, cx, cy + r * 0.04, r * 0.5);
    highlight(ctx, cx - r * 0.16, cy - r * 0.62, r * 0.14, r * 0.08, -0.9);
  },
  onPop(ctx, obj) {
    // Everything visible, nearest first, staggered so the chain ripples.
    const g = ctx.game;
    const reach = Math.hypot(g.width, g.height);
    const hits = g
      .popAllWithin(obj.x, obj.y, reach, obj.id)
      .filter((o) => o.y - o.r < g.height && o.y + o.r > 0);
    hits.forEach((o, i) => g.queuePop(o, CONFIG.pop.chainStagger * (i + 1)));
  },
};