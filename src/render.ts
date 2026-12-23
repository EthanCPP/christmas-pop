// Drawing only. Fixed 60Hz simulation lives in game.ts; this renders state
// with cached sprites and a cached background, capped DPR, and an adaptive
// particle rule.
import { CONFIG } from './config';
import { lerpHex, paintBackground, SCENES, Snowfall, type Scene } from './background';
import type { Fx } from './fx';
import type { Game } from './game';
import type { HintHand } from './hand';
import { getDef } from './objects/registry';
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
    const key = `${obj.type}:${obj.variant}:${Math.round(obj.r)}${state ? `:${state}` : ''}`;
    let sprite = this.sprites.get(key);
    if (sprite) return sprite;
    const pad = Math.ceil(obj.r * 1.45);
    const c = document.createElement('canvas');
    c.width = pad * 2;
    c.height = pad * 2;
    const sctx = c.getContext('2d');
    if (sctx) def.draw(sctx, obj, pad);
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
    if (!this.bgCache) this.bgCache = paintBackground(w, h, this.scene, this.game.seed);
    ctx.drawImage(this.bgCache, 0, 0, w, h);
    // Crossfade: the outgoing scene fades out on top of the new one.
    if (this.prevCache && this.fadeT < 1) {
      ctx.save();
      ctx.globalAlpha = this.fadeT;
      ctx.drawImage(this.prevCache, 0, 0, w, h);
      ctx.restore();
    }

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
      const pad = sprite.width / 2;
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
      ctx.drawImage(sprite, -pad, -pad);
      ctx.restore();
    }

    // Effects on top.
    this.fx.draw(ctx);

    // Hint hand on top of everything.
    this.hand.draw(ctx);

    ctx.restore();
  }
}