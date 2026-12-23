// The animated hint hand. Before the first touch, and after 5s without one,
// it taps on a real object so he learns by watching.
import { CONFIG } from './config';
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
        this.phase = 'moving';
        this.t = 0;
        this.alpha = 0;
        // Mid-band only: the bauble keeps rising while we approach, and a
        // tap near the top edge would look like the hand pointing at nothing.
        const objs = this.game.objects.filter(
          (o) => !o.gone && o.y > this.game.height * 0.3 && o.y < this.game.height - 40,
        );
        const target = objs.length > 0 ? pick(this.rng, objs) : this.game.objects[0];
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
        if (this.t >= 0.55) {
          this.phase = 'tapping';
          this.t = 0;
        }
        break;
      }
      case 'tapping': {
        this.t += dt;
        if (this.t >= 0.12) {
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
        this.alpha = Math.max(0, this.alpha - dt * 3);
        if (this.t >= 0.5) {
          this.phase = 'hidden';
          this.alpha = 0;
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
    const k = this.phase === 'moving' ? Math.min(1, this.t / 0.55) : 1;
    const ease = k * k * (3 - 2 * k);
    // A tap dips the fingertip up into the bauble and back.
    const press =
      this.phase === 'tapping' ? -Math.sin((this.t / 0.12) * Math.PI) * this.gloveH * 0.05 : 0;
    const bob = Math.sin(this.game.time * 3) * this.gloveH * 0.015;
    const x = this.startX + (this.tx - this.startX) * ease;
    const y = this.startY + (this.ty - this.startY) * ease + press + bob;

    const H = this.gloveH; // about as tall as a bauble
    const fw = H * 0.14; // finger width
    const ol = H * 0.05; // outline thickness
    const fingerTop = 0;
    const fingerBottom = H * 0.52;
    const shapes = [
      [-H * 0.17, H * 0.66, H * 0.1, H * 0.15, 0.5], // thumb
      [0, H * 0.72, H * 0.24, H * 0.22, 0], // fist
    ] as const;
    const cuff = [-H * 0.18, H * 0.92, H * 0.36, H * 0.16, H * 0.06] as const;

    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(x, y);
    ctx.rotate(Math.sin(this.game.time * 2.2) * 0.04);
    ctx.lineJoin = 'round';

    // Outline pass: every shape stroked first, so the fills below cover the
    // inner half of each stroke and leave one thick outer contour.
    ctx.strokeStyle = OUTLINE;
    ctx.lineCap = 'round';
    ctx.lineWidth = fw + ol * 2;
    ctx.beginPath();
    ctx.moveTo(0, fingerTop);
    ctx.lineTo(0, fingerBottom);
    ctx.stroke();
    for (const [ex, ey, rx, ry, rot] of shapes) {
      ctx.lineWidth = ol * 2;
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, rot, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = ol * 2;
    ctx.beginPath();
    ctx.roundRect(...cuff);
    ctx.stroke();

    // Fill pass: white glove, red cuff.
    ctx.lineCap = 'round';
    ctx.lineWidth = fw;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, fingerTop);
    ctx.lineTo(0, fingerBottom);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const [ex, ey, rx, ry, rot] of shapes) {
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e6394a';
    ctx.beginPath();
    ctx.roundRect(...cuff);
    ctx.fill();
    ctx.restore();
  }

  /** Glove height: about as tall as one bauble. */
  private get gloveH(): number {
    return this.game.objectRadius * 2;
  }
}