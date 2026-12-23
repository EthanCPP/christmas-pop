// The animated hint hand. Before the first touch, and after 5s without one,
// it taps on a real object so he learns by watching.
import { CONFIG } from './config';
import { getDef } from './objects/registry';
import { OUTLINE } from './objects/sticker';
import { pick, type RNG } from './rng';
import type { Game } from './game';

type Phase = 'hidden' | 'moving' | 'tapping' | 'resting';

export class HintHand {
  private phase: Phase = 'hidden';
  private t = 0;
  private tx = 0;
  private ty = 0;
  private startX = 0;
  private startY = 0;
  private targetId = -1;
  private alpha = 0;
  private wait = 0; // pause before the next demonstration

  constructor(private game: Game, private rng: RNG) {}

  /** Call once per simulation step. */
  step(dt: number): void {
    const idle = this.game.time - this.game.lastTouchTime >= CONFIG.hint.idleSeconds;
    const hasTarget = this.game.objects.some((o) => !o.gone);

    if (!idle || !hasTarget) {
      // Fade out if the user touched or nothing is poppable.
      if (this.phase !== 'hidden') {
        this.alpha = Math.max(0, this.alpha - dt * 4);
        if (this.alpha === 0) this.phase = 'hidden';
      }
      this.wait = 0;
      return;
    }

    // Track the target: it keeps rising while we approach, so the fingertip
    // stays glued to its centre instead of pointing at where it used to be.
    if (this.phase === 'moving' || this.phase === 'tapping') {
      const obj = this.game.objects.find((o) => o.id === this.targetId && !o.gone);
      if (!obj || obj.y < 0) {
        this.phase = 'hidden';
        this.alpha = 0;
        return;
      }
      this.tx = obj.x;
      this.ty = obj.y;
    }

    switch (this.phase) {
      case 'hidden': {
        this.wait -= dt;
        if (this.wait > 0) break;
        this.t = 0;
        this.alpha = 0;
        // Mid-band only: the bauble keeps rising while we approach, and a
        // tap near the top edge would look like the hand pointing at nothing.
        const objs = this.game.objects.filter(
          (o) =>
            !o.gone &&
            !getDef(o.type).special && // the surprises are his to find
            o.y > this.game.height * 0.3 &&
            o.y < this.game.height - 40,
        );
        if (objs.length === 0) break;
        const target = pick(this.rng, objs);
        this.phase = 'moving';
        this.targetId = target.id;
        this.tx = target.x;
        this.ty = target.y;
        // Come in from a bottom corner.
        this.startX = target.x < this.game.width / 2 ? this.game.width * 0.9 : this.game.width * 0.1;
        this.startY = this.game.height + 40;
        break;
      }
      case 'moving': {
        this.t += dt;
        this.alpha = Math.min(1, this.alpha + dt * 4);
        if (this.t >= CONFIG.hint.moveSeconds) {
          this.phase = 'tapping';
          this.t = 0;
        }
        break;
      }
      case 'tapping': {
        this.t += dt;
        if (this.t >= CONFIG.hint.tapSeconds) {
          // Tap the real object it points at.
          const obj = this.game.objects.find((o) => o.id === this.targetId);
          if (obj) this.game.hintTap(obj.x, obj.y);
          this.phase = 'resting';
          this.t = 0;
        }
        break;
      }
      case 'resting': {
        this.t += dt;
        this.alpha = Math.max(0, 1 - this.t / CONFIG.hint.restSeconds);
        if (this.t >= CONFIG.hint.restSeconds) {
          this.phase = 'hidden';
          this.alpha = 0;
          this.wait = CONFIG.hint.pauseSeconds;
        }
        break;
      }
    }
  }

  /** True while the hand is visible or on its way out. */
  get active(): boolean {
    return this.phase !== 'hidden';
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.alpha <= 0.01) return;
    const H = this.gloveH;
    // Hover a little below the object, lunge up onto it, then draw back, so
    // the tap itself is the movement he notices.
    const hover = H * 0.4;
    let away = hover;
    let k = 1;
    if (this.phase === 'moving') {
      k = Math.min(1, this.t / CONFIG.hint.moveSeconds);
    } else if (this.phase === 'tapping') {
      const p = Math.min(1, this.t / CONFIG.hint.tapSeconds);
      away = hover * (1 - p * p);
    } else {
      away = hover * Math.min(1, (this.t / CONFIG.hint.restSeconds) * 2);
    }
    const ease = k * k * (3 - 2 * k);
    const x = this.startX + (this.tx + away * 0.35 - this.startX) * ease;
    const y = this.startY + (this.ty + away - this.startY) * ease;

    // A cartoon glove pointing up, fingertip at (0,0). Each part is a
    // capsule: [x0, y0, x1, y1, width], all in glove heights.
    const thumb = [-0.02, 0.72, -0.24, 0.5, 0.15] as const;
    const pointer = [0, 0.08, 0, 0.6, 0.17] as const;
    const curled = [
      [0.15, 0.47, 0.15, 0.62, 0.16],
      [0.29, 0.49, 0.29, 0.64, 0.155],
      [0.42, 0.54, 0.42, 0.66, 0.14],
    ] as const;
    const palm = [-0.085, 0.52, 0.575, 0.34, 0.14] as const; // x, y, w, h, corner
    const cuff = [-0.1, 0.84, 0.6, 0.18, 0.06] as const;
    const ol = H * 0.045; // outline thickness

    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(x, y);
    ctx.rotate(-0.18 + Math.sin(this.game.time * 2.2) * 0.03);
    ctx.scale(H, H);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const capsule = (c: readonly [number, number, number, number, number], extra: number): void => {
      ctx.lineWidth = c[4] + extra;
      ctx.beginPath();
      ctx.moveTo(c[0], c[1]);
      ctx.lineTo(c[2], c[3]);
      ctx.stroke();
    };
    const box = (b: readonly [number, number, number, number, number]): void => {
      ctx.beginPath();
      ctx.roundRect(...b);
    };
    const edge = (ol * 2) / H;

    // Outline first, then the white glove on top, leaves one thick contour.
    ctx.strokeStyle = OUTLINE;
    for (const c of [thumb, pointer, ...curled]) capsule(c, edge);
    ctx.lineWidth = edge;
    box(palm);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    capsule(thumb, 0);
    box(palm);
    ctx.fill();
    // Each finger keeps its own thin outline, so they read as fingers.
    for (const c of [...curled].reverse()) {
      ctx.strokeStyle = OUTLINE;
      capsule(c, edge * 0.5);
      ctx.strokeStyle = '#ffffff';
      capsule(c, 0);
    }
    ctx.strokeStyle = OUTLINE;
    capsule(pointer, edge * 0.5);
    ctx.strokeStyle = '#ffffff';
    capsule(pointer, 0);
    // Red cuff.
    box(cuff);
    ctx.lineWidth = edge;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.fillStyle = '#e6394a';
    ctx.fill();
    ctx.restore();
  }

  /** Glove height: a little taller than one bauble. */
  private get gloveH(): number {
    return this.game.objectRadius * 2.3;
  }
}