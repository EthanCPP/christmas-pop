// Penguin: rises like everything else while sliding sideways on its tummy,
// popping what it touches and spraying sparkles behind it. It turns around
// at the screen edges (push-apart keeps it on screen). Drawn facing the
// viewer so one cached sprite serves both directions.
import { CONFIG } from '../config';
import type { ObjectTypeDef } from '../types';
import { OUTLINE, face, highlight, outlineWidth, stickerPath } from './sticker';

const BODY = '#37476b';
const BEAK = '#f5a03c';

export const penguinDef: ObjectTypeDef = {
  type: 'penguin',
  looks: 1,
  weight: 1, // weights only steer the common pool; this is a special
  special: true,
  draw(ctx, obj, pad) {
    const r = obj.r;
    const cx = pad;
    const cy = pad;
    const lw = outlineWidth(r);

    // Flippers behind the body, angled out.
    for (const s of [-1, 1]) {
      stickerPath(
        ctx,
        () =>
          ctx.ellipse(cx + s * r * 0.72, cy + r * 0.02, r * 0.16, r * 0.44, s * 0.3, 0, Math.PI * 2),
        BODY,
        r,
      );
    }

    // Feet.
    for (const s of [-1, 1]) {
      stickerPath(
        ctx,
        () => ctx.ellipse(cx + s * r * 0.3, cy + r * 0.9, r * 0.2, r * 0.1, 0, 0, Math.PI * 2),
        BEAK,
        r,
      );
    }

    // Body: one dark blob with a white belly.
    stickerPath(
      ctx,
      () => ctx.ellipse(cx, cy + r * 0.05, r * 0.74, r * 0.9, 0, 0, Math.PI * 2),
      BODY,
      r,
    );
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.22, r * 0.48, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    // White face patches, so the dark eyes do not vanish into the dark head.
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + s * r * 0.19, cy - r * 0.34, r * 0.27, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Face and beak on the upper body.
    face(ctx, cx, cy - r * 0.34, r * 0.5);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.13, cy - r * 0.16);
    ctx.lineTo(cx + r * 0.13, cy - r * 0.16);
    ctx.lineTo(cx, cy + r * 0.06);
    ctx.closePath();
    ctx.fillStyle = BEAK;
    ctx.fill();
    ctx.lineWidth = lw * 0.6;
    ctx.strokeStyle = OUTLINE;
    ctx.lineJoin = 'round';
    ctx.stroke();

    highlight(ctx, cx - r * 0.42, cy - r * 0.5, r * 0.16, r * 0.09);
  },
  // Self-powered: slide sideways (turning at the edges) while the normal
  // rise carries it up. Runs before rise and sway each step.
  update(ctx, obj, dt) {
    const cfg = CONFIG.penguin;
    const d = obj.data;
    if (typeof d.dir !== 'number') {
      d.dir = ctx.rng() < 0.5 ? -1 : 1;
      d.sprayT = 0;
    }
    // Turn around at the edges: the step's edge clamp holds the penguin at
    // the margin, so touching it means the far side is next.
    const m = obj.r * CONFIG.object.edgeMarginFrac;
    let dir = d.dir as number;
    if (obj.x <= m + 0.5) dir = 1;
    else if (obj.x >= ctx.game.width - m - 0.5) dir = -1;
    d.dir = dir;
    // The velocity is set every step, so push-apart damping cannot eat the
    // slide (the next step reassigns it).
    obj.vx = dir * cfg.speedFrac * Math.min(ctx.game.width, ctx.game.height);

    // A spray of sparkles behind the slide.
    let sprayT = (d.sprayT as number) + dt;
    while (sprayT >= cfg.sprayEvery) {
      sprayT -= cfg.sprayEvery;
      ctx.fx.sparkleBurst(obj.x - dir * obj.r * 0.7, obj.y + obj.r * 0.4, 2);
    }
    d.sprayT = sprayT;

    // Pop whatever it touches (contact = the two radii together).
    const objs = ctx.game.objects;
    for (const o of objs) {
      if (o.gone || o.id === obj.id) continue;
      if (ctx.time - o.born < CONFIG.spawn.contactGraceSeconds) continue;
      const dist = Math.hypot(o.x - obj.x, o.y - obj.y);
      if (dist <= (obj.r + o.r) * cfg.hitRadiusFrac) ctx.game.queuePop(o, 0);
    }
  },
  onPop() {
    // The pop visuals and sound come from the 'popped' event; nothing extra.
  },
};