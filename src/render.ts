// Drawing only. Fixed 60Hz simulation lives in game.ts; this renders state
// with cached sprites and a cached background, capped DPR, and an adaptive
// particle rule.
import { CONFIG } from './config';
import { lerpHex, paintBackground, SCENES, Snowfall, type Scene } from './background';
import type { Fx } from './fx';
import type { Game } from './game';
import type { HintHand } from './hand';
import { getDef } from './objects/registry';
import { face, stickerPath, OUTLINE } from './objects/sticker';
import type { Tree } from './tree';
import type { GameObject } from './types';

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private bgCache: HTMLCanvasElement | null = null;
  private prevCache: HTMLCanvasElement | null = null;
  private prevScene: Scene | null = null;
  private fadeT = 1;
  private sprites = new Map<string, HTMLCanvasElement>();
  private scene: Scene = SCENES[0];
  snow: Snowfall;
  dpr = 1;

  // Adaptive particle rule.
  private emaFrameMs = 16;
  private slowTime = 0;
  private fastTime = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private game: Game,
    private fx: Fx,
    private hand: HintHand,
    private tree: Tree,
    private reducedMotion: () => boolean,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D unavailable');
    this.ctx = ctx;
    this.snow = new Snowfall(this.game.width, this.game.height);
    this.resize();
  }

  setScene(index: number): void {
    this.scene = SCENES[index % SCENES.length];
    this.bgCache = null;
  }

  get sceneIndex(): number {
    return SCENES.indexOf(this.scene);
  }

  get fading(): boolean {
    return this.fadeT < 1;
  }

  /** Crossfade to the next scene in the rotation, wrapping around. The
   *  outgoing scene (background and tree colour) fades out on top. */
  crossfadeToNext(): void {
    const next = (this.sceneIndex + 1) % SCENES.length;
    this.prevCache = this.bgCache;
    this.prevScene = this.scene;
    this.setScene(next);
    this.fadeT = 0;
  }

  resize(): void {
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.render.dprCap);
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.game.resize(cssW, cssH);
    this.fx.resize(cssW, cssH);
    this.tree.resize(cssW, cssH);
    this.snow.resize(cssW, cssH);
    this.bgCache = null; // redraw once per resize
    this.sprites.clear(); // radius may have changed
  }

  /** Track frame times for the adaptive particle rule. */
  noteFrame(dtMs: number): void {
    // Back from another app: that gap says nothing about this phone's speed.
    if (dtMs > CONFIG.render.pauseMs) return;
    // Scene crossfade runs on real frame time, like the rest of the visuals.
    if (this.fadeT < 1) {
      this.fadeT = Math.min(1, this.fadeT + dtMs / 1000 / CONFIG.render.sceneFadeSeconds);
      if (this.fadeT >= 1) {
        this.prevCache = null;
        this.prevScene = null;
      }
    }
    this.emaFrameMs = this.emaFrameMs * 0.9 + dtMs * 0.1;
    if (this.emaFrameMs > CONFIG.render.slowFrameMs) {
      this.slowTime += dtMs / 1000;
      this.fastTime = 0;
      if (this.slowTime >= CONFIG.render.slowFrameSeconds) {
        this.fx.particleMult = 0.5; // halve new particles; never objects
        this.slowTime = 0;
      }
    } else if (this.emaFrameMs < CONFIG.render.fastFrameMs) {
      this.fastTime += dtMs / 1000;
      this.slowTime = 0;
      if (this.fastTime >= CONFIG.render.fastFrameSeconds) {
        this.fx.particleMult = 1;
        this.fastTime = 0;
      }
    } else {
      this.slowTime = 0;
      this.fastTime = 0;
    }
  }

  private spriteFor(obj: GameObject): HTMLCanvasElement {
    const def = getDef(obj.type);
    // Types whose drawing changes without the variant changing (the
    // snowman's missing hat) add a state string to the cache key.
    const state = def.spriteSuffix ? def.spriteSuffix(obj) : '';
    // Variants that draw the same share one sprite: at 2x they are big.
    const look = def.looks ? obj.variant % def.looks : obj.variant;
    const key = `${obj.type}:${look}:${Math.round(obj.r)}${state ? `:${state}` : ''}`;
    let sprite = this.sprites.get(key);
    if (sprite) return sprite;
    const pad = Math.ceil(obj.r * 1.45);
    const c = document.createElement('canvas');
    c.width = Math.round(pad * 2 * this.dpr);
    c.height = c.width;
    const sctx = c.getContext('2d');
    if (sctx) {
      sctx.scale(this.dpr, this.dpr);
      def.draw(sctx, obj, pad);
    }
    this.sprites.set(key, c);
    return c;
  }

  draw(): void {
    const ctx = this.ctx;
    const w = this.game.width;
    const h = this.game.height;

    ctx.save();
    // Screen bounce.
    ctx.translate(this.fx.shakeX, this.fx.shakeY);

    // Background (cached per resize).
    if (!this.bgCache) this.bgCache = paintBackground(w, h, this.scene, this.game.seed, this.dpr);
    ctx.drawImage(this.bgCache, 0, 0, w, h);
    // Crossfade: the outgoing scene fades out on top of the new one.
    if (this.prevCache && this.fadeT < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - this.fadeT;
      ctx.drawImage(this.prevCache, 0, 0, w, h);
      ctx.restore();
    }

    // Wind-down: the yawning moon takes the sky's moon position.
    if (this.game.windDownActive) this.drawYawningMoon(ctx, w, h);

    // Gentle falling snow (never under prefers-reduced-motion).
    if (this.scene.hasSnow && !this.reducedMotion()) this.snow.draw(ctx);

    // The tree stands behind the objects, on the hill. During a crossfade
    // its colour blends from the outgoing scene's to the incoming one.
    const treeColor =
      this.prevScene && this.fadeT < 1
        ? lerpHex(this.prevScene.treeColor, this.scene.treeColor, this.fadeT)
        : this.scene.treeColor;
    this.tree.draw(ctx, treeColor, this.game.time);

    // Objects.
    for (const o of this.game.objects) {
      if (o.gone) continue;
      const sprite = this.spriteFor(o);
      const pad = sprite.width / 2 / this.dpr;
      const wob = Math.sin(
        (this.game.time / CONFIG.object.wobblePeriod) * Math.PI * 2 + o.wobblePhase,
      );
      const sx = (1 + CONFIG.object.wobbleAmpFrac * wob) * o.growScale;
      const sy = (1 - CONFIG.object.squashAmpFrac * wob) * o.growScale;
      const rot = wob * 0.05;
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(rot);
      ctx.scale(sx, sy);
      ctx.drawImage(sprite, -pad, -pad, pad * 2, pad * 2);
      ctx.restore();
    }

    // Santa's sleigh flies above everything (decorative crossing).
    this.drawSleigh(ctx);

    // Effects on top.
    this.fx.draw(ctx);

    // Hint hand on top of everything.
    this.hand.draw(ctx);

    ctx.restore();
  }

  // --- Wind-down (the yawning moon) ------------------------------------------

  /** The calm window's moon: the same anchor and palette as the village
   *  scene's moon, but asleep on the job — closed eyes, a big yawn, rosy
   *  cheeks. Sticker style; no text or timers anywhere. */
  private drawYawningMoon(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const cfg = CONFIG.windDown;
    const x = w * cfg.moonXFrac;
    const y = h * cfg.moonYFrac;
    const r = Math.min(w, h) * cfg.moonRFrac;
    // Soft glow and disc, same palette as the background moon.
    const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 3);
    glow.addColorStop(0, 'rgba(255,244,200,0.25)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#f6eecb';
    ctx.fill();
    // Closed, sleepy eyes: two shallow lid arcs.
    ctx.strokeStyle = '#6b5a3e';
    ctx.lineWidth = Math.max(1.5, r * 0.07);
    ctx.lineCap = 'round';
    for (const ex of [-0.34, 0.34]) {
      ctx.beginPath();
      ctx.arc(x + ex * r, y - 0.06 * r, r * 0.16, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    // Rosy cheeks.
    ctx.fillStyle = 'rgba(232,150,130,0.4)';
    for (const cx of [-0.52, 0.52]) {
      ctx.beginPath();
      ctx.arc(x + cx * r, y + 0.16 * r, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    // The yawn: a big open oval with a lighter tongue inside.
    ctx.beginPath();
    ctx.ellipse(x, y + 0.34 * r, r * 0.22, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#8a6a4a';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y + 0.44 * r, r * 0.12, r * 0.12, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#d98878';
    ctx.fill();
  }

  // --- Sleigh (decorative crossing) -----------------------------------------

  private drawSleigh(ctx: CanvasRenderingContext2D): void {
    const s = this.game.sleigh;
    if (!s.active) return;
    const r = this.game.objectRadius;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(s.dir, 1);

    // Harness line from the sled to the lead reindeer (behind the bodies).
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = Math.max(1.5, r * 0.045);
    ctx.beginPath();
    ctx.moveTo(-0.05 * r, -0.1 * r);
    ctx.lineTo(1.3 * r, 0.05 * r);
    ctx.stroke();

    // Two reindeer: the far one smaller and lower, drawn first.
    this.drawReindeer(ctx, r, 0.6 * r, 0.12 * r, 0.8);
    this.drawReindeer(ctx, r, 1.35 * r, -0.12 * r, 0.95);

    // Sleigh hull: a red scoop.
    stickerPath(
      ctx,
      () => {
        ctx.moveTo(-1.3 * r, -0.45 * r);
        ctx.quadraticCurveTo(-1.38 * r, 0.08 * r, -1.0 * r, 0.18 * r);
        ctx.lineTo(-0.45 * r, 0.18 * r);
        ctx.quadraticCurveTo(-0.08 * r, 0.14 * r, -0.02 * r, -0.52 * r);
        ctx.quadraticCurveTo(-0.55 * r, -0.22 * r, -1.3 * r, -0.45 * r);
      },
      '#d84335',
      r * 0.9,
    );

    // Gold runner with an upturned front.
    ctx.beginPath();
    ctx.moveTo(-1.42 * r, 0.42 * r);
    ctx.lineTo(-0.3 * r, 0.42 * r);
    ctx.quadraticCurveTo(-0.05 * r, 0.42 * r, 0.0 * r, 0.2 * r);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = Math.max(2, r * 0.09);
    ctx.lineCap = 'round';
    ctx.stroke();

    // The sack of presents.
    stickerPath(
      ctx,
      () => {
        ctx.ellipse(-0.98 * r, -0.52 * r, 0.3 * r, 0.26 * r, -0.2, 0, Math.PI * 2);
      },
      '#6a4c93',
      r * 0.9,
    );

    // Santa: head, face, hat with trim and pom-pom.
    const hx = -0.42 * r;
    const hy = -0.62 * r;
    stickerPath(
      ctx,
      () => {
        ctx.arc(hx, hy, 0.2 * r, 0, Math.PI * 2);
      },
      '#ffd9b3',
      r * 0.9,
    );
    face(ctx, hx, hy, 0.2 * r);
    stickerPath(
      ctx,
      () => {
        ctx.moveTo(hx - 0.22 * r, hy - 0.1 * r);
        ctx.quadraticCurveTo(hx - 0.02 * r, hy - 0.58 * r, hx + 0.32 * r, hy - 0.36 * r);
        ctx.quadraticCurveTo(hx + 0.1 * r, hy - 0.24 * r, hx + 0.2 * r, hy - 0.1 * r);
      },
      '#d84335',
      r * 0.9,
    );
    ctx.beginPath();
    ctx.ellipse(hx, hy - 0.12 * r, 0.24 * r, 0.07 * r, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx + 0.34 * r, hy - 0.38 * r, 0.08 * r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.restore();
  }

  private drawReindeer(
    ctx: CanvasRenderingContext2D,
    r: number,
    x: number,
    y: number,
    k: number,
  ): void {
    // Body.
    stickerPath(
      ctx,
      () => {
        ctx.ellipse(x, y, 0.36 * r * k, 0.24 * r * k, 0, 0, Math.PI * 2);
      },
      '#9a6a45',
      r * k,
    );
    // Head.
    const hx = x + 0.34 * r * k;
    const hy = y - 0.2 * r * k;
    stickerPath(
      ctx,
      () => {
        ctx.arc(hx, hy, 0.17 * r * k, 0, Math.PI * 2);
      },
      '#9a6a45',
      r * k,
    );
    // Antlers.
    ctx.strokeStyle = '#5d3a22';
    ctx.lineWidth = Math.max(1.5, r * 0.05 * k);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - 0.05 * r * k, hy - 0.14 * r * k);
    ctx.lineTo(hx - 0.12 * r * k, hy - 0.34 * r * k);
    ctx.moveTo(hx + 0.06 * r * k, hy - 0.15 * r * k);
    ctx.lineTo(hx + 0.14 * r * k, hy - 0.32 * r * k);
    ctx.stroke();
    // Eye.
    ctx.beginPath();
    ctx.arc(hx + 0.05 * r * k, hy - 0.03 * r * k, Math.max(1, 0.035 * r * k), 0, Math.PI * 2);
    ctx.fillStyle = OUTLINE;
    ctx.fill();
    // Red nose.
    ctx.beginPath();
    ctx.arc(hx + 0.16 * r * k, hy + 0.03 * r * k, 0.06 * r * k, 0, Math.PI * 2);
    ctx.fillStyle = '#e5533d';
    ctx.fill();
  }
}