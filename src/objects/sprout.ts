// Sprout: a smiley green balloon that rises like anything else. Popping it
// lets it loose: it farts around the screen for a moment (wandering, puffing,
// bouncing off the edges), pops whatever it touches and then pops itself.
// The fart sound comes from the 'sproutLaunched' event. Tapping
// it in flight gives another fart ('sproutBoosted') and a burst of speed, up
// to CONFIG.sprout.boosts times; after that a tap pops it like anything else.
import { CONFIG } from '../config';
import { randRange } from '../rng';
import type { ObjectTypeDef } from '../types';
import { OUTLINE, darken, face, highlight, outlineWidth } from './sticker';

// The pattern slot picks one of three green tones.
const GREENS = ['#5ecb63', '#4cb854', '#71d977'] as const;

export const sproutDef: ObjectTypeDef = {
  type: 'sprout',
  looks: 3,
  weight: 1,
  special: true,
  draw(ctx, obj, pad) {
    const r = obj.r;
    const cx = pad;
    const cy = pad;
    const color = GREENS[obj.variant % GREENS.length];
    const lw = outlineWidth(r);

    // Two leaves on top, behind the body.
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + s * r * 0.3, cy - r * 0.95, r * 0.34, r * 0.16, s * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = darken(color, 0.12);
      ctx.fill();
      ctx.lineWidth = lw * 0.8;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }

    // Balloon body, a touch taller than wide.
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.05, r * 0.92, r * 0.98, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    // Crescent shading inside the body, clipped to it.
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.arc(cx + r * 0.12, cy + r * 0.1, r * 0.8, -0.3, Math.PI / 2 + 0.4);
    ctx.lineWidth = r * 0.16;
    ctx.lineCap = 'round';
    ctx.strokeStyle = darken(color, 0.15);
    ctx.stroke();
    ctx.restore();

    // Body outline.
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.05, r * 0.92, r * 0.98, 0, 0, Math.PI * 2);
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();

    // Smiley face and highlight.
    face(ctx, cx, cy + r * 0.08, r * 0.6);
    highlight(ctx, cx - r * 0.45, cy - r * 0.42, r * 0.18, r * 0.1);
  },
  // Self-powered once loose: wanders, puffs, bounces off the edges and pops
  // what it touches. Runs before rise and sway each step.
  update(ctx, obj, dt) {
    const cfg = CONFIG.sprout;
    const d = obj.data;
    if (d.flying !== true) return; // still tied up: just rises
    if (typeof d.t !== 'number') {
      d.t = 0;
      d.angle = ctx.rng() * Math.PI * 2;
      d.turnT = 0;
      d.puffT = 0;
    }
    // A loose balloon: it does not rise.
    obj.riseFactor = 0;

    const t = (d.t as number) + dt;
    d.t = t;
    if (t >= cfg.seconds) {
      // The float is over: pop itself (processed by the same step).
      ctx.game.queuePop(obj, 0);
      return;
    }

    // Wander: turn the heading now and then, then set velocity from it.
    // Velocity is set (never accumulated) so push-apart damping cannot eat
    // the wander.
    let angle = d.angle as number;
    let turnT = (d.turnT as number) + dt;
    if (turnT >= cfg.turnEvery) {
      turnT -= cfg.turnEvery;
      angle += randRange(ctx.rng, -cfg.turnJitter, cfg.turnJitter);
    }
    d.turnT = turnT;
    // A tapped sprout speeds up for a moment. The velocity is reassigned
    // from the wander angle every step, so the boost lives here as a
    // countdown, not as a one-off velocity kick.
    let boostT = (d.boostT as number | undefined) ?? 0;
    if (boostT > 0) {
      boostT = Math.max(0, boostT - dt);
      d.boostT = boostT;
    }
    const speed =
      cfg.speedFrac *
      Math.min(ctx.game.width, ctx.game.height) *
      (boostT > 0 ? cfg.boostMult : 1);

    // Green puffs behind the fart.
    let puffT = (d.puffT as number) + dt;
    while (puffT >= cfg.puffEvery) {
      puffT -= cfg.puffEvery;
      ctx.fx.puff(obj.x, obj.y);
    }
    d.puffT = puffT;

    // Bounce off the edges, keeping the full sprite on screen.
    const m = obj.r * CONFIG.object.edgeMarginFrac;
    let bounced = false;
    if (obj.x < m) {
      obj.x = m;
      angle = Math.PI - angle;
      bounced = true;
    } else if (obj.x > ctx.game.width - m) {
      obj.x = ctx.game.width - m;
      angle = Math.PI - angle;
      bounced = true;
    }
    if (obj.y < m) {
      obj.y = m;
      angle = -angle;
      bounced = true;
    } else if (obj.y > ctx.game.height - m) {
      obj.y = ctx.game.height - m;
      angle = -angle;
      bounced = true;
    }
    if (bounced) angle = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    d.angle = angle;
    obj.vx = Math.cos(angle) * speed;
    obj.vy = Math.sin(angle) * speed;

    // Pop whatever it touches (contact = the two radii together).
    const objs = ctx.game.objects;
    for (const o of objs) {
      if (o.gone || o.id === obj.id) continue;
      if (ctx.time - o.born < CONFIG.spawn.contactGraceSeconds) continue;
      const dist = Math.hypot(o.x - obj.x, o.y - obj.y);
      if (dist <= (obj.r + o.r) * cfg.hitRadiusFrac) ctx.game.queuePop(o, 0);
    }
  },
  // A tap in flight: another fart and a speed burst, while boosts remain.
  // Once they are used up the tap falls through and pops the sprout.
  onTap(ctx, obj) {
    const d = obj.data;
    if (d.flying !== true) return false; // the first tap pops it loose
    // The tap can land before the first update runs, so the counters are
    // read with a fallback rather than assumed to be initialised.
    const boosts = (d.boosts as number | undefined) ?? 0;
    if (boosts >= CONFIG.sprout.boosts) return false;
    d.boosts = boosts + 1;
    d.boostT = CONFIG.sprout.boostSeconds;
    ctx.emit({ type: 'sproutBoosted', x: obj.x, y: obj.y });
    return true;
  },
  onPop(ctx, obj) {
    if (obj.data.flying === true) return; // flight over
    // Popped by a tap, a swipe or a chain: the balloon comes loose.
    const loose = ctx.game.spawn('sprout', obj.x, obj.y, { ignoreSpecialRules: true });
    if (!loose) return;
    loose.variant = obj.variant;
    loose.data.flying = true;
    loose.poppableAt = ctx.time + CONFIG.sprout.launchGraceSeconds;
    ctx.emit({ type: 'sproutLaunched', x: obj.x, y: obj.y });
  },
};