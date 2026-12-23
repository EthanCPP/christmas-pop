// Gingerbread man: giggles and splits into three smaller gingerbread
// children that fly apart. The children cannot be popped for a moment, so
// one swipe cannot waste the surprise. The giggle comes from 'popped'.
import { CONFIG } from '../config';
import type { ObjectTypeDef } from '../types';
import { OUTLINE, darken, face, outlineWidth } from './sticker';

// The pattern slot picks one of three biscuit tones.
const BROWN = ['#c98850', '#b8763f', '#d69a63'] as const;

export const gingerbreadDef: ObjectTypeDef = {
  type: 'gingerbread',
  looks: 3,
  weight: 1,
  special: true,
  draw(ctx, obj, pad) {
    const r = obj.r;
    const cx = pad;
    const cy = pad;
    const color = BROWN[obj.variant % BROWN.length];
    const lw = outlineWidth(r);
    const limbW = r * 0.3;

    const limbs = (): void => {
      // Arms angled up, legs angled down.
      ctx.moveTo(cx - r * 0.28, cy + r * 0.02);
      ctx.lineTo(cx - r * 0.92, cy - r * 0.38);
      ctx.moveTo(cx + r * 0.28, cy + r * 0.02);
      ctx.lineTo(cx + r * 0.92, cy - r * 0.38);
      ctx.moveTo(cx - r * 0.16, cy + r * 0.44);
      ctx.lineTo(cx - r * 0.5, cy + r * 0.98);
      ctx.moveTo(cx + r * 0.16, cy + r * 0.44);
      ctx.lineTo(cx + r * 0.5, cy + r * 0.98);
    };

    // Limbs in two passes: a wider outline pass, then the colour pass, so
    // the round caps read as sticker limbs.
    ctx.lineCap = 'round';
    ctx.beginPath();
    limbs();
    ctx.lineWidth = limbW + lw * 2;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.beginPath();
    limbs();
    ctx.lineWidth = limbW;
    ctx.strokeStyle = color;
    ctx.stroke();

    // Torso.
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.18, r * 0.4, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    // Shading on one side of the torso, clipped to it.
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.34, cy + r * 0.3, r * 0.3, r * 0.42, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = darken(color, 0.14);
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.18, r * 0.4, r * 0.46, 0, 0, Math.PI * 2);
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Head.
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.52, r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Two buttons.
    for (const dy of [0.06, 0.32]) {
      ctx.beginPath();
      ctx.arc(cx, cy + r * dy, r * 0.075, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = lw * 0.55;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }

    // Face on the head.
    face(ctx, cx, cy - r * 0.5, r * 0.4);
  },
  onPop(ctx, obj) {
    // Children (split products) do not split again: one surprise per
    // gingerbread man, so swiping the children cannot cascade into dozens.
    if (obj.data.isChild === 1) return;
    // Split into children flying apart. They bypass the special spawn rules
    // (children are not new surprises for the spawn rules) and cannot be
    // popped for a moment.
    const cfg = CONFIG.gingerbread;
    const minSide = Math.min(ctx.game.width, ctx.game.height);
    for (let i = 0; i < cfg.children; i += 1) {
      const child = ctx.game.spawn('gingerbread', obj.x, obj.y, {
        ignoreSpecialRules: true,
      });
      if (!child) continue;
      child.r = obj.r * cfg.childScale;
      child.data.isChild = 1;
      const a = (i / cfg.children) * Math.PI * 2 + ctx.rng() * 0.9;
      const off = obj.r * cfg.splitOffsetFrac;
      child.x = obj.x + Math.cos(a) * off;
      child.y = obj.y + Math.sin(a) * off;
      const sp = cfg.splitSpeedFrac * minSide;
      child.vx = Math.cos(a) * sp;
      child.vy = Math.sin(a) * sp;
      child.poppableAt = ctx.time + cfg.unpoppableSeconds;
    }
  },
};