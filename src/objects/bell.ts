// Bell: a gold bell with a face. On pop it rings (the ring visual and the
// bell sound come from the 'popped' event) and shoves nearby objects away.
import { CONFIG } from '../config';
import type { ObjectTypeDef } from '../types';
import { OUTLINE, darken, face, highlight, outlineWidth } from './sticker';

// The pattern slot picks one of three gold tones.
const GOLDS = ['#ffd24a', '#ffc93c', '#ffbf2e'] as const;

export const bellDef: ObjectTypeDef = {
  type: 'bell',
  looks: 3,
  weight: 1,
  draw(ctx, obj, pad) {
    const r = obj.r;
    const cx = pad;
    const cy = pad;
    const color = GOLDS[obj.variant % GOLDS.length];
    const lw = outlineWidth(r);

    // Clapper, drawn first so the rim overlaps it.
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.92, r * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = darken(color, 0.25);
    ctx.fill();
    ctx.lineWidth = lw * 0.8;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Dome flaring out to the rim.
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.98, cy + r * 0.52);
    ctx.quadraticCurveTo(cx - r * 0.9, cy - r * 0.55, cx - r * 0.34, cy - r * 0.78);
    ctx.quadraticCurveTo(cx, cy - r * 0.95, cx + r * 0.34, cy - r * 0.78);
    ctx.quadraticCurveTo(cx + r * 0.9, cy - r * 0.55, cx + r * 0.98, cy + r * 0.52);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();

    // Crescent shading inside the dome, clipped to it.
    ctx.save();
    ctx.clip();
    const cres = r * 0.16;
    ctx.beginPath();
    ctx.arc(cx + r * 0.1, cy + r * 0.05, r * 0.85, -0.3, Math.PI / 2 + 0.4);
    ctx.lineWidth = cres;
    ctx.lineCap = 'round';
    ctx.strokeStyle = darken(color, 0.15);
    ctx.stroke();
    ctx.restore();

    // Dome outline.
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.98, cy + r * 0.52);
    ctx.quadraticCurveTo(cx - r * 0.9, cy - r * 0.55, cx - r * 0.34, cy - r * 0.78);
    ctx.quadraticCurveTo(cx, cy - r * 0.95, cx + r * 0.34, cy - r * 0.78);
    ctx.quadraticCurveTo(cx + r * 0.9, cy - r * 0.55, cx + r * 0.98, cy + r * 0.52);
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Rim band.
    ctx.beginPath();
    ctx.moveTo(cx - r * 1.04, cy + r * 0.52);
    ctx.lineTo(cx + r * 1.04, cy + r * 0.52);
    ctx.lineTo(cx + r * 0.92, cy + r * 0.78);
    ctx.lineTo(cx - r * 0.92, cy + r * 0.78);
    ctx.closePath();
    ctx.fillStyle = darken(color, 0.1);
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Hanging loop on top.
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.98, r * 0.14, 0, Math.PI * 2);
    ctx.lineWidth = lw * 0.8;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Face on the dome, clear of the shading crescent.
    face(ctx, cx - r * 0.05, cy - r * 0.05, r * 0.62);
    highlight(ctx, cx - r * 0.42, cy - r * 0.5, r * 0.18, r * 0.1);
  },
  onPop(ctx, obj) {
    // Ring visual and sound come from the 'popped' event; the bell also
    // shoves nearby objects away.
    ctx.game.pushNearby(
      obj.x,
      obj.y,
      obj.r * CONFIG.bell.pushRadiusMult,
      CONFIG.bell.pushStrength,
    );
  },
};