// Snowman: rises like anything else. The first tap knocks his hat off
// ('snowmanHat'); the second tap pops him, bursting him into snowballs that
// behave like poppable objects. The hat-off state changes the drawing, so
// the def provides a sprite-cache discriminator (spriteSuffix).
import { CONFIG } from '../config';
import type { GameObject, ObjectTypeDef, PopContext } from '../types';
import { OUTLINE, darken, face, highlight, outlineWidth, stickerPath } from './sticker';

// The pattern slot picks a subtle tint so repeat snowmen still differ.
const SNOW = ['#ffffff', '#eef5ff', '#f7f2ff'] as const;

const RED = '#e5533d';

function hatOff(obj: GameObject): boolean {
  return obj.data.hatOff === true;
}

export const snowmanDef: ObjectTypeDef = {
  type: 'snowman',
  looks: 3,
  weight: 1, // weights only steer the common pool; this is a special
  special: true,
  draw(ctx, obj, pad) {
    const r = obj.r;
    const cx = pad;
    const cy = pad;
    const color = SNOW[obj.variant % SNOW.length];
    const lw = outlineWidth(r);

    // Bottom snowball.
    stickerPath(
      ctx,
      () => ctx.ellipse(cx, cy + r * 0.34, r * 0.62, r * 0.58, 0, 0, Math.PI * 2),
      color,
      r,
    );
    // Shading hugging the lower-right rim, clipped to the bottom ball.
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.arc(cx + r * 0.1, cy + r * 0.38, r * 0.5, -0.35, Math.PI / 2 + 0.35);
    ctx.lineWidth = r * 0.14;
    ctx.lineCap = 'round';
    ctx.strokeStyle = darken(color === '#ffffff' ? '#d8e6f5' : color, 0.15);
    ctx.stroke();
    ctx.restore();
    // Re-stroke the outline the clip pass may have covered.
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.34, r * 0.62, r * 0.58, 0, 0, Math.PI * 2);
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Head.
    stickerPath(
      ctx,
      () => ctx.arc(cx, cy - r * 0.42, r * 0.42, 0, Math.PI * 2),
      color,
      r,
    );

    // Two coal buttons on the belly.
    for (const dy of [0.18, 0.46]) {
      ctx.beginPath();
      ctx.arc(cx, cy + r * dy, r * 0.07, 0, Math.PI * 2);
      ctx.fillStyle = OUTLINE;
      ctx.fill();
    }

    // Face and carrot nose.
    face(ctx, cx, cy - r * 0.44, r * 0.42);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.02, cy - r * 0.38);
    ctx.lineTo(cx + r * 0.34, cy - r * 0.3);
    ctx.lineTo(cx - r * 0.02, cy - r * 0.26);
    ctx.closePath();
    ctx.fillStyle = '#f5a03c';
    ctx.fill();
    ctx.lineWidth = lw * 0.6;
    ctx.strokeStyle = OUTLINE;
    ctx.lineJoin = 'round';
    ctx.stroke();

    highlight(ctx, cx - r * 0.3, cy - r * 0.62, r * 0.16, r * 0.09);

    // Santa hat, unless it has been knocked off.
    if (!hatOff(obj)) {
      const trimY = cy - r * 0.74;
      // Cone leaning to the right.
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.3, trimY);
      ctx.quadraticCurveTo(cx - r * 0.1, cy - r * 1.2, cx + r * 0.42, cy - r * 1.08);
      ctx.quadraticCurveTo(cx + r * 0.24, cy - r * 0.92, cx + r * 0.3, trimY);
      ctx.closePath();
      ctx.fillStyle = RED;
      ctx.fill();
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUTLINE;
      ctx.lineJoin = 'round';
      ctx.stroke();
      // White trim band across the head.
      ctx.beginPath();
      ctx.ellipse(cx, trimY, r * 0.36, r * 0.12, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      // Pom-pom on the tip.
      ctx.beginPath();
      ctx.arc(cx + r * 0.44, cy - r * 1.08, r * 0.13, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = lw * 0.8;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }
  },
  spriteSuffix(obj) {
    return hatOff(obj) ? 'noHat' : 'hat';
  },
  // The first tap only knocks the hat off; the second falls through and
  // pops him. A tap can land before the first update (there is no update),
  // so the state is read straight from data.
  onTap(ctx: PopContext, obj: GameObject): boolean {
    if (hatOff(obj)) return false;
    obj.data.hatOff = true;
    const hx = obj.x;
    const hy = obj.y - obj.r * 0.9;
    ctx.fx.sparkleBurst(hx, hy, 10);
    ctx.emit({ type: 'snowmanHat', x: hx, y: hy });
    return true;
  },
  onPop(ctx, obj) {
    // Burst into snowballs: ordinary poppable objects flying outward. The
    // pop sound and ring come from the 'popped' event.
    const cfg = CONFIG.snowman;
    const minSide = Math.min(ctx.game.width, ctx.game.height);
    for (let i = 0; i < cfg.snowballs; i += 1) {
      const ball = ctx.game.spawn('snowball', obj.x, obj.y);
      if (!ball) continue;
      const a = (i / cfg.snowballs) * Math.PI * 2 + ctx.rng() * 0.9;
      const off = obj.r * cfg.burstOffsetFrac;
      ball.x = obj.x + Math.cos(a) * off;
      ball.y = obj.y + Math.sin(a) * off;
      const sp = cfg.burstSpeedFrac * minSide;
      ball.vx = Math.cos(a) * sp;
      ball.vy = Math.sin(a) * sp;
      ball.poppableAt = ctx.time + cfg.unpoppableSeconds;
    }
  },
};