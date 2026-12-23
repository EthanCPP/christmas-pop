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

    switch (this.phase) {
      case 'hidden': {
        this.phase = 'moving';
        this.t = 0;
        this.alpha = 0;
        const objs = this.game.objects.filter((o) => !o.gone && o.y > 40 && o.y < this.game.height - 40);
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
    const press = this.phase === 'tapping' ? Math.sin((this.t / 0.12) * Math.PI) * 10 : 0;
    const x = this.startX + (this.tx - this.startX) * ease;
    const y = this.startY + (this.ty - this.startY) * ease + press;
    const r = 26;

    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.translate(x, y);
    ctx.rotate(-0.3);
    // Mitten hand.
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.05, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fff4e3';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    // Finger.
    ctx.beginPath();
    ctx.ellipse(-r * 0.5, r * 0.75, r * 0.3, r * 0.55, 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff4e3';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.restore();
  }
}