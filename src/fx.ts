// Effects layer: particles, rings, screen shake, and the per-type effect
// entities (toy jumps, splats, puffs, confetti, fireworks, flying lights).
// Listens on the event bus; the rules layer never imports this.
import { CONFIG } from './config';
import type { EventBus, GameEvent } from './events';
import { baubleColor } from './objects/bauble';
import { OUTLINE, starPath } from './objects/sticker';
import { randInt, randRange, type RNG } from './rng';
import type { FxApi } from './types';

interface Particle {
  active: boolean;
  kind: 'dot' | 'shard' | 'sparkle' | 'star' | 'puff' | 'confetti';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  rot: number;
  vrot: number;
  gravity: boolean;
}

interface Ring {
  active: boolean;
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  maxLife: number;
  color: string;
}

interface Toy {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  variant: number; // teddy / car / rocket / duck
  bounced: boolean;
  rot: number;
  vrot: number;
}

interface Splat {
  active: boolean;
  x: number;
  y: number;
  r: number;
  life: number;
}

interface Firework {
  active: boolean;
  x: number;
  y: number;
  life: number;
  color: string;
}

interface FlyingLight {
  active: boolean;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  onArrive: (() => void) | null;
}

export interface FxOptions {
  bus: EventBus;
  rng: RNG;
  width: number;
  height: number;
  reducedMotion: () => boolean;
}

export class Fx implements FxApi {
  private rng: RNG;
  private bus: EventBus;
  private height: number;
  private reducedMotion: () => boolean;

  // Particle pool, capped.
  private particles: Particle[] = [];
  private nextParticle = 0;
  private rings: Ring[] = [];
  private toys: Toy[] = [];
  private splats: Splat[] = [];
  private puffs: Particle[] = [];
  private confettiParts: Particle[] = [];
  private fireworkBursts: Firework[] = [];
  private flyingLights: FlyingLight[] = [];

  // Screen shake.
  private shakeLeft = 0;
  private shakeDur = 0;
  private shakeMag = 0;
  shakeX = 0;
  shakeY = 0;

  // Halved while the frame budget is blown (set by render).
  particleMult = 1;

  constructor(opts: FxOptions) {
    this.bus = opts.bus;
    this.rng = opts.rng;
    this.height = opts.height;
    this.reducedMotion = opts.reducedMotion;
    for (let i = 0; i < CONFIG.particleCap; i += 1) {
      this.particles.push({
        active: false, kind: 'dot', x: 0, y: 0, vx: 0, vy: 0, life: 0,
        maxLife: 1, size: 1, color: '#fff', rot: 0, vrot: 0, gravity: true,
      });
    }
    this.bus.on((e) => {
      if (e.type === 'popped') this.onPopped(e);
      if (e.type === 'emptyTap') this.onEmptyTap(e);
    });
  }

  resize(_width: number, height: number): void {
    this.height = height;
  }

  // --- Event reactions ------------------------------------------------------

  private onPopped(e: Extract<GameEvent, { type: 'popped' }>): void {
    // Ring and spray colour per type: the bauble's own colour, snow white
    // for the snowball, gold for everything else.
    const color =
      e.objectType === 'bauble'
        ? baubleColor(e.variant)
        : e.objectType === 'snowball'
          ? '#ffffff'
          : '#ffd76a';
    this.ring(e.x, e.y, e.radius, color);
    // Baubles get their pieces from the shard burst in onPop; everything
    // else gets the generic dot spray.
    if (e.objectType !== 'bauble') {
      const n = randInt(this.rng, CONFIG.pop.particlesMin, CONFIG.pop.particlesMax);
      this.spawnParticles(e.x, e.y, n, color, 'dot');
    }
    this.shake(CONFIG.pop.shakeMaxPx, CONFIG.pop.shakeDuration);
    if (e.combo > CONFIG.pop.comboSparkleAfter) {
      this.sparkleBurst(e.x, e.y, 5);
    }
  }

  private onEmptyTap(e: { x: number; y: number }): void {
    // Small star burst plus a ring; the tinkle sound is audio's job.
    this.ring(e.x, e.y, CONFIG.pop.emptyTapRing, '#ffffff');
    this.spawnParticles(e.x, e.y, 7, '#fff7cf', 'star');
  }

  // --- FxApi ----------------------------------------------------------------

  /** A slot for a new effect. When the list is full the one closest to
   *  finished gives up its place, so the newest pop never goes without. */
  private claim<T extends { active: boolean }>(
    list: T[],
    cap: number,
    make: () => T,
    left: (item: T) => number,
  ): T {
    let slot = list.find((s) => !s.active);
    if (!slot && list.length < cap) {
      slot = make();
      list.push(slot);
    }
    return slot ?? list.reduce((a, b) => (left(b) < left(a) ? b : a));
  }

  ring(x: number, y: number, radius: number, color: string): void {
    const slot = this.claim(
      this.rings,
      CONFIG.effectCaps.rings,
      () => ({ active: false, x: 0, y: 0, r0: 0, r1: 0, life: 0, maxLife: 1, color: '#fff' }),
      (r) => r.life,
    );
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.r0 = radius * CONFIG.pop.ringStart;
    slot.r1 = radius * CONFIG.pop.ringGrow;
    slot.maxLife = CONFIG.pop.ringDuration;
    slot.life = slot.maxLife;
    slot.color = color;
  }

  sparkleBurst(x: number, y: number, count: number): void {
    this.spawnParticles(x, y, count, '#fff3b0', 'sparkle');
  }

  starBurst(x: number, y: number): void {
    this.spawnParticles(x, y, 8, '#ffffff', 'star');
  }

  shake(px: number, seconds: number): void {
    if (this.reducedMotion()) return;
    this.shakeMag = px;
    this.shakeDur = seconds;
    this.shakeLeft = seconds;
  }

  shardBurst(x: number, y: number, _radius: number, variant: number): void {
    const color = baubleColor(variant);
    const count = randInt(this.rng, CONFIG.pop.shardCount[0], CONFIG.pop.shardCount[1]);
    this.spawnParticles(x, y, count, color, 'shard', {
      size: CONFIG.pop.shardSize,
      speed: CONFIG.pop.shardSpeed,
      life: CONFIG.pop.shardLife,
      colors: [color, '#ffffff', '#ffd76a'], // bauble colour mixed with white and gold
    });
  }

  toyJump(x: number, y: number, radius: number, variant: number): void {
    const slot = this.claim(
      this.toys,
      CONFIG.effectCaps.toys,
      () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 10, variant: 0, bounced: false, rot: 0, vrot: 0 }),
      (t) => (t.bounced ? 0 : 1) * this.height - t.y, // lowest and already bounced goes first
    );
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.r = radius * CONFIG.present.toyScale;
    slot.variant = variant % 4;
    slot.vx = randRange(this.rng, -60, 60);
    slot.vy = -randRange(this.rng, 320, 460);
    slot.bounced = false;
    slot.rot = 0;
    slot.vrot = randRange(this.rng, -4, 4);
  }

  splat(x: number, y: number, radius: number): void {
    const slot = this.claim(
      this.splats,
      CONFIG.effectCaps.splats,
      () => ({ active: false, x: 0, y: 0, r: 10, life: 0 }),
      (s) => s.life,
    );
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.r = radius * 0.8;
    slot.life = 1.3;
  }

  puff(x: number, y: number): void {
    const active = this.puffs.filter((p) => p.active).length;
    if (active >= CONFIG.effectCaps.puffs) return;
    let slot = this.puffs.find((p) => !p.active);
    if (!slot) {
      if (this.puffs.length >= CONFIG.effectCaps.puffs) return;
      slot = this.makeParticle('puff');
      this.puffs.push(slot);
    }
    slot.active = true;
    slot.x = x + randRange(this.rng, -6, 6);
    slot.y = y + randRange(this.rng, -6, 6);
    slot.vx = randRange(this.rng, -30, 30);
    slot.vy = randRange(this.rng, -50, -10);
    slot.size = randRange(this.rng, 7, 14);
    slot.color = '#7ce07c';
    slot.life = slot.maxLife = randRange(this.rng, 0.5, 0.9);
    slot.gravity = false;
    slot.rot = 0;
    slot.vrot = 0;
  }

  confetti(x: number, y: number, count: number): void {
    const colors = ['#ff4d5e', '#ffc93c', '#3ddc84', '#4dc9ff', '#b06bff', '#ff8c42'];
    for (let i = 0; i < count; i += 1) {
      const slot = this.claim(
        this.confettiParts,
        CONFIG.effectCaps.confetti,
        () => this.makeParticle('confetti'),
        (c) => c.life / c.maxLife,
      );
      slot.active = true;
      slot.x = x;
      slot.y = y;
      const a = randRange(this.rng, 0, Math.PI * 2);
      const sp = randRange(this.rng, 120, 420);
      slot.vx = Math.cos(a) * sp;
      slot.vy = Math.sin(a) * sp - 120;
      slot.size = randRange(this.rng, 5, 9);
      slot.color = colors[randInt(this.rng, 0, colors.length - 1)];
      slot.life = slot.maxLife = randRange(this.rng, 1.0, 1.8);
      slot.gravity = true;
      slot.rot = randRange(this.rng, 0, Math.PI * 2);
      slot.vrot = randRange(this.rng, -8, 8);
    }
  }

  fireworks(x: number, y: number): void {
    const active = this.fireworkBursts.filter((f) => f.active).length;
    if (active >= CONFIG.effectCaps.fireworks) return;
    let slot = this.fireworkBursts.find((f) => !f.active);
    if (!slot) {
      if (this.fireworkBursts.length >= CONFIG.effectCaps.fireworks) return;
      slot = { active: false, x: 0, y: 0, life: 0, color: '#fff' };
      this.fireworkBursts.push(slot);
    }
    const colors = ['#ff4d5e', '#ffc93c', '#3ddc84', '#4dc9ff', '#b06bff'];
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.life = 0.9;
    slot.color = colors[randInt(this.rng, 0, colors.length - 1)];
    this.spawnParticles(x, y, CONFIG.tree.fireworkStars, slot.color, 'star', {
      size: CONFIG.tree.fireworkSize,
      speed: CONFIG.tree.fireworkSpeed,
      life: CONFIG.tree.fireworkLife,
      colors: [slot.color, slot.color, '#fff3b0'],
    });
  }

  /** A glowing light travels from (x0,y0) to the tree; onArrive fires on landing. */
  sendLight(x0: number, y0: number, x1: number, y1: number, onArrive: () => void): void {
    const active = this.flyingLights.filter((l) => l.active).length;
    if (active >= CONFIG.effectCaps.flyingLights) {
      onArrive(); // never lose a light to the cap
      return;
    }
    let slot = this.flyingLights.find((l) => !l.active);
    if (!slot) {
      if (this.flyingLights.length >= CONFIG.effectCaps.flyingLights) {
        onArrive();
        return;
      }
      slot = { active: false, x0: 0, y0: 0, x1: 0, y1: 0, t: 0, onArrive: null };
      this.flyingLights.push(slot);
    }
    slot.active = true;
    slot.x0 = x0;
    slot.y0 = y0;
    slot.x1 = x1;
    slot.y1 = y1;
    slot.t = 0;
    slot.onArrive = onArrive;
  }

  // --- internals ------------------------------------------------------------

  private makeParticle(kind: Particle['kind']): Particle {
    return {
      active: false, kind, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1,
      size: 4, color: '#fff', rot: 0, vrot: 0, gravity: true,
    };
  }

  /** Round and round the pool: a full pool gives up its oldest particle, so
   *  a busy screen never swallows the newest burst. */
  private takeParticle(): Particle {
    // Refill first, in case something has emptied the pool.
    if (this.particles.length < CONFIG.particleCap) this.particles.push(this.makeParticle('dot'));
    this.nextParticle = (this.nextParticle + 1) % this.particles.length;
    return this.particles[this.nextParticle];
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    kind: Particle['kind'],
    opts?: {
      size?: readonly [number, number];
      speed?: readonly [number, number];
      life?: readonly [number, number];
      colors?: string[];
    },
  ): void {
    const n = Math.round(count * this.particleMult);
    const speed = opts?.speed ?? CONFIG.pop.particleSpeed;
    const life = opts?.life ?? CONFIG.pop.particleLife;
    const size =
      opts?.size ??
      (kind === 'sparkle' || kind === 'star' ? CONFIG.pop.sparkleSize : CONFIG.pop.particleSize);
    for (let i = 0; i < n; i += 1) {
      const slot = this.takeParticle();
      slot.active = true;
      slot.kind = kind;
      slot.x = x;
      slot.y = y;
      const a = randRange(this.rng, 0, Math.PI * 2);
      const sp = randRange(this.rng, speed[0], speed[1]);
      slot.vx = Math.cos(a) * sp;
      slot.vy = Math.sin(a) * sp;
      slot.size = randRange(this.rng, size[0], size[1]);
      slot.color = opts?.colors ? opts.colors[randInt(this.rng, 0, opts.colors.length - 1)] : color;
      slot.life = slot.maxLife = randRange(this.rng, life[0], life[1]);
      // Shards ignore gravity so their travel distance stays predictable.
      slot.gravity = kind !== 'sparkle' && kind !== 'star' && kind !== 'shard';
      slot.rot = randRange(this.rng, 0, Math.PI * 2);
      slot.vrot = randRange(this.rng, -10, 10);
    }
  }

  step(dt: number): void {
    // Screen shake decay.
    if (this.shakeLeft > 0) {
      this.shakeLeft -= dt;
      const k = Math.max(0, this.shakeLeft / this.shakeDur);
      this.shakeX = randRange(this.rng, -1, 1) * this.shakeMag * k;
      this.shakeY = randRange(this.rng, -1, 1) * this.shakeMag * k;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    const drag = Math.exp(-CONFIG.pop.particleDrag * dt);
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vx *= drag;
      p.vy *= drag;
      if (p.gravity) p.vy += CONFIG.pop.particleGravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) r.active = false;
    }
    for (const t of this.toys) {
      if (!t.active) continue;
      t.vy += CONFIG.pop.particleGravity * 0.8 * dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.rot += t.vrot * dt;
      const floor = this.height - t.r;
      if (!t.bounced && t.vy > 0 && t.y >= floor) {
        t.y = floor;
        t.vy = -t.vy * 0.55; // bounce once at the bottom
        t.bounced = true;
      }
      if (t.bounced && t.y > this.height + t.r * 2) t.active = false;
      if (t.y > this.height + t.r * 4) t.active = false;
    }
    for (const s of this.splats) {
      if (!s.active) continue;
      s.life -= dt;
      s.y += 90 * dt; // slides down
      if (s.life <= 0) s.active = false;
    }
    const pdrag = Math.exp(-1.5 * dt);
    for (const p of this.puffs) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vx *= pdrag;
      p.vy *= pdrag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += 12 * dt;
    }
    for (const c of this.confettiParts) {
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        continue;
      }
      c.vx *= drag;
      c.vy = c.vy * drag + 500 * dt;
      c.x += c.vx * dt + Math.sin(c.life * 12) * 30 * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
      if (c.y > this.height + 20) c.active = false;
    }
    for (const f of this.fireworkBursts) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) f.active = false;
    }
    for (const l of this.flyingLights) {
      if (!l.active) continue;
      l.t += dt / CONFIG.tree.lightTravel;
      if (l.t >= 1) {
        l.active = false;
        if (l.onArrive) l.onArrive();
        l.onArrive = null;
      }
    }
  }

  // --- drawing --------------------------------------------------------------

  draw(ctx: CanvasRenderingContext2D): void {
    // The soft glow behind each firework burst.
    for (const f of this.fireworkBursts) {
      if (!f.active) continue;
      const k = f.life / 0.9;
      const rad = CONFIG.tree.fireworkGlowPx * (1.3 - 0.6 * k);
      const glow = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad);
      glow.addColorStop(0, f.color);
      glow.addColorStop(1, `${f.color}00`);
      ctx.globalAlpha = 0.45 * k;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Rings.
    for (const r of this.rings) {
      if (!r.active) continue;
      const k = 1 - r.life / r.maxLife;
      const rad = r.r0 + (r.r1 - r.r0) * k;
      ctx.beginPath();
      ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
      // Thickest right as the ring appears, thinning as it expands.
      ctx.lineWidth = 4 + 9 * (1 - k);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = 0.8 * (1 - k);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Splats (under objects visually, but fine here).
    for (const s of this.splats) {
      if (!s.active) continue;
      const k = s.life / 1.3;
      ctx.globalAlpha = 0.75 * k;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.r * (1.3 - 0.3 * k), s.r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(s.x - s.r * 0.7, s.y + s.r * 0.2, s.r * 0.3, s.r * 0.2, 0, 0, Math.PI * 2);
      ctx.ellipse(s.x + s.r * 0.8, s.y - s.r * 0.1, s.r * 0.22, s.r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Toys.
    for (const t of this.toys) {
      if (!t.active) continue;
      drawToy(ctx, t.x, t.y, t.r, t.variant, t.rot);
    }
    // Puffs.
    for (const p of this.puffs) {
      if (!p.active) continue;
      const k = p.life / p.maxLife;
      ctx.globalAlpha = 0.55 * k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Confetti.
    for (const c of this.confettiParts) {
      if (!c.active) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 3, c.size, c.size * 0.66);
      ctx.restore();
    }
    // Particles.
    for (const p of this.particles) {
      if (!p.active) continue;
      const k = p.life / p.maxLife;
      // Shards stay fully opaque for the first 60% of their life, then fade.
      ctx.globalAlpha = p.kind === 'shard' ? (k >= 0.4 ? 1 : k / 0.4) : Math.min(1, k * 1.6);
      ctx.fillStyle = p.color;
      if (p.kind === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.8, p.size * 0.6);
        ctx.lineTo(-p.size * 0.8, p.size * 0.4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'star') {
        starPath(ctx, p.x, p.y, p.size * (0.6 + k * 0.6), p.size * (0.27 + k * 0.27), 5, p.rot);
        ctx.fill();
      } else if (p.kind === 'sparkle') {
        starPath(ctx, p.x, p.y, p.size * (0.6 + k * 0.8), p.size * (0.2 + k * 0.28), 4, p.rot);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + k * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Flying lights.
    for (const l of this.flyingLights) {
      if (!l.active) continue;
      const t = l.t;
      // Arc toward the tree.
      const mx = (l.x0 + l.x1) / 2;
      const my = Math.min(l.y0, l.y1) - 120;
      const x = (1 - t) * (1 - t) * l.x0 + 2 * (1 - t) * t * mx + t * t * l.x1;
      const y = (1 - t) * (1 - t) * l.y0 + 2 * (1 - t) * t * my + t * t * l.y1;
      const rad = CONFIG.tree.lightGlowPx;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, rad);
      glow.addColorStop(0, 'rgba(255,240,170,0.95)');
      glow.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, rad * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = '#fffbe8';
      ctx.fill();
    }
  }

  get particleCount(): number {
    return this.particles.filter((p) => p.active).length;
  }
}

// The four presents' toys: teddy, car, rocket, duck. Simple sticker shapes
// in the same style as the objects themselves.
function drawToy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  variant: number,
  rot: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const lw = Math.max(2, r * 0.12);
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUTLINE;
  ctx.lineJoin = 'round';
  const shape = (fill: string, path: () => void) => {
    ctx.beginPath();
    path();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  if (variant === 0) {
    // Teddy.
    shape('#c98850', () => {
      ctx.arc(-r * 0.72, -r * 0.72, r * 0.32, 0, Math.PI * 2);
      ctx.arc(r * 0.72, -r * 0.72, r * 0.32, 0, Math.PI * 2);
    });
    shape('#c98850', () => ctx.arc(0, 0, r, 0, Math.PI * 2));
    shape('#e8c8a0', () => ctx.ellipse(0, r * 0.38, r * 0.42, r * 0.3, 0, 0, Math.PI * 2));
    ctx.fillStyle = OUTLINE;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * r * 0.36, -r * 0.18, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, r * 0.28, r * 0.13, r * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 1) {
    // Car.
    shape('#ff4d5e', () => {
      ctx.moveTo(-r * 0.6, -r * 0.2);
      ctx.quadraticCurveTo(-r * 0.55, -r * 0.8, 0, -r * 0.8);
      ctx.quadraticCurveTo(r * 0.55, -r * 0.8, r * 0.6, -r * 0.2);
      ctx.closePath();
    });
    shape('#bfe9ff', () => ctx.rect(-r * 0.38, -r * 0.62, r * 0.76, r * 0.4));
    shape('#ff4d5e', () => ctx.rect(-r, -r * 0.2, r * 2, r * 0.7));
    for (const s of [-1, 1]) {
      shape('#33204a', () => ctx.arc(s * r * 0.55, r * 0.5, r * 0.28, 0, Math.PI * 2));
      shape('#c9c9d4', () => ctx.arc(s * r * 0.55, r * 0.5, r * 0.11, 0, Math.PI * 2));
    }
  } else if (variant === 2) {
    // Rocket.
    shape('#ff8c42', () => {
      ctx.moveTo(-r * 0.2, r * 0.8);
      ctx.lineTo(0, r * 1.25);
      ctx.lineTo(r * 0.2, r * 0.8);
      ctx.closePath();
    });
    for (const s of [-1, 1]) {
      shape('#ff4d5e', () => {
        ctx.moveTo(s * r * 0.45, r * 0.2);
        ctx.lineTo(s * r * 0.85, r * 0.85);
        ctx.lineTo(s * r * 0.45, r * 0.75);
        ctx.closePath();
      });
    }
    shape('#ff4d5e', () => {
      ctx.moveTo(-r * 0.45, -r * 0.5);
      ctx.lineTo(0, -r * 1.15);
      ctx.lineTo(r * 0.45, -r * 0.5);
      ctx.closePath();
    });
    shape('#e8e8f0', () => ctx.rect(-r * 0.45, -r * 0.5, r * 0.9, r * 1.3));
    shape('#4dc9ff', () => ctx.arc(0, -r * 0.05, r * 0.22, 0, Math.PI * 2));
  } else {
    // Duck.
    shape('#ffc93c', () => ctx.ellipse(0, r * 0.2, r, r * 0.72, 0, 0, Math.PI * 2));
    shape('#ffc93c', () => ctx.arc(r * 0.5, -r * 0.55, r * 0.48, 0, Math.PI * 2));
    shape('#ff8c42', () => ctx.ellipse(r * 0.95, -r * 0.45, r * 0.28, r * 0.13, 0, 0, Math.PI * 2));
    shape('#e8b52e', () => ctx.ellipse(-r * 0.2, r * 0.15, r * 0.4, r * 0.25, -0.3, 0, Math.PI * 2));
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(r * 0.55, -r * 0.68, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}