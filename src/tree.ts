// The tree, its flying lights and the party. This is neither rules nor
// drawing: it coordinates the reward loop. It listens for pops, sends each
// pop's light to the next unlit bulb through fx, lights bulbs as they land,
// and runs the party when all 25 are lit. It emits lightLanded,
// partyStarted and partyEnded; render.ts draws what draw() is given.
import { CONFIG } from './config';
import type { EventBus, GameEvent } from './events';
import { darken, OUTLINE, starPath } from './objects/sticker';
import { mulberry32, randRange, type RNG } from './rng';

/** The slice of fx the tree needs; Fx satisfies it structurally. */
export interface TreeFx {
  sendLight(x0: number, y0: number, x1: number, y1: number, onArrive: () => void): void;
  fireworks(x: number, y: number): void;
  sparkleBurst(x: number, y: number, count: number): void;
}

export interface TreeOptions {
  bus: EventBus;
  fx: TreeFx;
  rng?: RNG;
  width: number;
  height: number;
}

export interface BulbPos {
  x: number;
  y: number;
}

export class Tree {
  private bus: EventBus;
  private lit: boolean[] = [];
  private reserved = new Set<number>();
  private bulbs: BulbPos[] = [];
  private width: number;
  private height: number;
  private fx: TreeFx;
  private rng: RNG;

  litCount = 0;
  partyActive = false;
  partyT = 0;
  private fwT = 0;
  private bounceT = 0;
  private starAngle = 0;

  constructor(opts: TreeOptions) {
    this.bus = opts.bus;
    this.fx = opts.fx;
    this.rng = opts.rng ?? mulberry32(1225);
    this.width = opts.width;
    this.height = opts.height;
    this.lit = new Array<boolean>(CONFIG.tree.bulbs).fill(false);
    this.layout();
    this.bus.on((e) => {
      if (e.type === 'popped') this.onPopped(e);
    });
  }

  /** Bulb slot positions, for tests and drawing. */
  get bulbPositions(): readonly BulbPos[] {
    return this.bulbs;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.layout();
  }

  /** 25 bulb slots in rows across the triangle, narrowest at the top. */
  private layout(): void {
    const cfg = CONFIG.tree;
    const treeH = this.height * cfg.heightFrac;
    const baseY = this.height * 0.965;
    const topY = baseY - treeH;
    const cx = this.width / 2;
    const maxHalf = Math.min(this.width * 0.42, treeH * 0.6);
    const total = cfg.bulbRows.reduce((s, n) => s + n, 0);
    if (total !== cfg.bulbs) {
      throw new Error(`CONFIG.tree.bulbRows totals ${total}, expected ${cfg.bulbs}`);
    }
    this.bulbs = [];
    for (let row = 0; row < cfg.bulbRows.length; row += 1) {
      const count = cfg.bulbRows[row];
      // Rows sit between 24% and 90% of the way down the tree.
      const frac = 0.24 + (row / (cfg.bulbRows.length - 1)) * (0.9 - 0.24);
      const y = topY + treeH * frac;
      const half = maxHalf * ((y - topY) / treeH) * 0.92;
      for (let i = 0; i < count; i += 1) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        this.bulbs.push({ x: cx + (t - 0.5) * 2 * half, y });
      }
    }
  }

  // --- Event reactions ------------------------------------------------------

  private onPopped(e: Extract<GameEvent, { type: 'popped' }>): void {
    if (this.partyActive) return; // every bulb is already lit
    const bulb = this.nextBulb();
    if (bulb < 0) return;
    const pos = this.bulbs[bulb];
    // Reserve before sending: the fx cap can call onArrive synchronously.
    this.reserved.add(bulb);
    this.fx.sendLight(e.x, e.y, pos.x, pos.y, () => this.lightBulb(bulb));
  }

  /** A random bulb that is neither lit nor already claimed by a light. */
  private nextBulb(): number {
    const open: number[] = [];
    for (let i = 0; i < this.lit.length; i += 1) {
      if (!this.lit[i] && !this.reserved.has(i)) open.push(i);
    }
    if (open.length === 0) return -1;
    return open[Math.floor(this.rng() * open.length)];
  }

  private lightBulb(i: number): void {
    this.reserved.delete(i);
    if (this.lit[i]) return;
    this.lit[i] = true;
    this.litCount += 1;
    this.bounceT = CONFIG.tree.treeBounce;
    this.fx.sparkleBurst(this.bulbs[i].x, this.bulbs[i].y, CONFIG.tree.lightLandSparkles);
    this.bus.emit({ type: 'lightLanded', bulb: i });
    if (this.litCount >= CONFIG.tree.bulbs) this.startParty();
  }

  private startParty(): void {
    this.partyActive = true;
    this.partyT = 0;
    this.fwT = CONFIG.tree.partyFireworkEvery; // the first one goes off at once
    this.bus.emit({ type: 'partyStarted' });
  }

  private endParty(): void {
    this.partyActive = false;
    this.partyT = 0;
    this.lit.fill(false);
    this.reserved.clear();
    this.litCount = 0;
    this.bus.emit({ type: 'partyEnded' });
  }

  // --- Stepping ---------------------------------------------------------------

  step(dt: number): void {
    if (this.bounceT > 0) this.bounceT = Math.max(0, this.bounceT - dt);
    if (!this.partyActive) return;
    this.partyT += dt;
    // Fireworks every partyFireworkEvery seconds at a random spot in the
    // sky area: two per second at spread-out places, inside the flash
    // safety rule. fx caps concurrent bursts on top of that.
    this.fwT += dt;
    while (this.fwT >= CONFIG.tree.partyFireworkEvery) {
      this.fwT -= CONFIG.tree.partyFireworkEvery;
      const a = CONFIG.tree.fireworkArea;
      this.fx.fireworks(
        randRange(this.rng, a.xMin * this.width, a.xMax * this.width),
        randRange(this.rng, a.yMin * this.height, a.yMax * this.height),
      );
    }
    this.starAngle += dt * CONFIG.tree.starSpinPerSecond;
    if (this.partyT >= CONFIG.tree.partySeconds) this.endParty();
  }

  // --- Drawing ------------------------------------------------------------------

  /** Sticker-style tree with bulbs, drawn behind the objects. */
  draw(ctx: CanvasRenderingContext2D, treeColor: string, time: number): void {
    const cfg = CONFIG.tree;
    const treeH = this.height * cfg.heightFrac;
    const baseY = this.height * 0.965;
    const topY = baseY - treeH;
    const cx = this.width / 2;
    const maxHalf = Math.min(this.width * 0.42, treeH * 0.6);

    ctx.save();
    // Bounce (squash anchored at the base) plus the party dance.
    let sx = 1;
    let sy = 1;
    let rot = 0;
    if (this.bounceT > 0) {
      const p = 1 - this.bounceT / cfg.treeBounce; // 0 -> 1 over the bounce
      const k = Math.sin(p * Math.PI * 2.5) * (1 - p) * 0.12;
      sy = 1 + k;
      sx = 1 - k * 0.6;
    }
    if (this.partyActive) {
      rot = Math.sin(time * 5.5) * cfg.danceTilt;
    }
    ctx.translate(cx, baseY);
    ctx.rotate(rot);
    ctx.scale(sx, sy);
    ctx.translate(-cx, -baseY);

    // Trunk.
    const trunkW = treeH * 0.09;
    ctx.fillStyle = '#6b4a2f';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(cx - trunkW / 2, baseY - treeH * 0.1, trunkW, treeH * 0.12);
    ctx.fill();
    ctx.stroke();

    // Three foliage tiers, biggest at the bottom, each with an outline.
    const tiers: [number, number, number][] = [
      // [apexY fraction, baseY fraction, half-width fraction] of treeH
      [0.5, 1.0, 1.0],
      [0.26, 0.74, 0.72],
      [0.02, 0.46, 0.46],
    ];
    for (const [apexF, baseF, halfF] of tiers) {
      ctx.beginPath();
      ctx.moveTo(cx, topY + treeH * apexF);
      ctx.lineTo(cx - maxHalf * halfF, topY + treeH * baseF);
      ctx.lineTo(cx + maxHalf * halfF, topY + treeH * baseF);
      ctx.closePath();
      ctx.fillStyle = treeColor;
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3;
      ctx.stroke();
      // A darker inner shade for depth.
      ctx.beginPath();
      ctx.moveTo(cx, topY + treeH * (apexF + 0.06));
      ctx.lineTo(cx - maxHalf * halfF * 0.55, topY + treeH * (baseF - 0.03));
      ctx.lineTo(cx + maxHalf * halfF * 0.55, topY + treeH * (baseF - 0.03));
      ctx.closePath();
      ctx.fillStyle = darken(treeColor, 0.25);
      ctx.fill();
    }

    // Star on top; it spins while the tree dances.
    const starR = treeH * 0.085;
    const starY = topY - starR * 0.7;
    ctx.save();
    ctx.translate(cx, starY);
    ctx.rotate(this.starAngle);
    ctx.beginPath();
    starPath(ctx, 0, 0, starR, starR * 0.45);
    ctx.fillStyle = '#ffd76a';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
    // Soft glow around the star.
    const glow = ctx.createRadialGradient(cx, starY, starR * 0.3, cx, starY, starR * 2.2);
    glow.addColorStop(0, 'rgba(255, 215, 106, 0.5)');
    glow.addColorStop(1, 'rgba(255, 215, 106, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, starY, starR * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Bulbs: dim when unlit, warm glow when lit.
    const bulbR = Math.min(9, Math.max(5, treeH * 0.035));
    for (let i = 0; i < this.bulbs.length; i += 1) {
      const b = this.bulbs[i];
      if (this.lit[i]) {
        const g = ctx.createRadialGradient(b.x, b.y, bulbR * 0.2, b.x, b.y, bulbR * 3);
        g.addColorStop(0, 'rgba(255, 233, 168, 0.85)');
        g.addColorStop(1, 'rgba(255, 233, 168, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, bulbR * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(b.x, b.y, bulbR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = darken(treeColor, 0.45);
        ctx.beginPath();
        ctx.arc(b.x, b.y, bulbR * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}