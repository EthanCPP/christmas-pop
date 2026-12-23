// Snowball: a smiley white ball. On pop it leaves a splat that slides
// down for 1.3s; the falling-noise sound is the audio engine's job
// (it listens for the 'popped' event).
import type { ObjectTypeDef } from '../types';
import { OUTLINE, darken, face, highlight, outlineWidth } from './sticker';

// The pattern slot picks a subtle tint so repeat snowballs still differ.
const TINTS = ['#ffffff', '#eef5ff', '#f7f2ff'] as const;

export const snowballDef: ObjectTypeDef = {
  type: 'snowball',
  looks: 3,
  weight: 1,
  draw(ctx, obj, pad) {
    const r = obj.r;
    const cx = pad;
    const cy = pad;
    const color = TINTS[obj.variant % TINTS.length];
    const lw = outlineWidth(r);

    // Ball.
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    // Crescent shading hugging the lower-right rim, like the bauble's.
    ctx.save();
    ctx.clip();
    const cres = r * 0.16;
    ctx.beginPath();
    ctx.arc(cx, cy, r - cres / 2, -0.35, Math.PI / 2 + 0.35);
    ctx.lineWidth = cres;
    ctx.lineCap = 'round';
    ctx.strokeStyle = darken(color === '#ffffff' ? '#d8e6f5' : color, 0.15);
    ctx.stroke();
    ctx.restore();

    // Outline on top.
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    highlight(ctx, cx - r * 0.42, cy - r * 0.45, r * 0.2, r * 0.11);
    face(ctx, cx, cy + r * 0.12, r * 0.82);
  },
  onPop(ctx, obj) {
    // The ring comes from the 'popped' event; the splat slides down.
    ctx.fx.splat(obj.x, obj.y, obj.r);
  },
};