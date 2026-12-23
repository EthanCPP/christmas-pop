// The rules layer. Pure logic — no DOM, no drawing, no audio. Emits events;
// audio, particles and tree listen elsewhere.
import {
  CONFIG,
  objectRadius,
  partyObjectCount,
  targetObjectCount,
  touchRadius,
} from './config';
import { EventBus } from './events';
import { getDef, commonDefs, specialDefs } from './objects/registry';
import { mulberry32, pick, randInt, randRange, type RNG } from './rng';
import type { FxApi, GameObject, ObjectTypeDef, PopContext } from './types';

interface QueuedPop {
  obj: GameObject;
  at: number;
}

export interface GameOptions {
  width: number;
  height: number;
  seed?: number;
  bus?: EventBus;
  fx?: FxApi; // only handed to object onPop via PopContext
  fill?: boolean; // start with a full screen (default true)
}

export class Game {
  readonly bus: EventBus;
  rng: RNG;
  seed: number;
  time = 0;
  width: number;
  height: number;
  objects: GameObject[] = [];
  private nextId = 1;
  private queuedPops: QueuedPop[] = [];

  // Combo state.
  comboCount = 0;
  lastPopTime = -Infinity;

  // Counters for spawn rules.
  totalPops = 0;
  private lastSpecialType: string | null = null;

  // Input state.
  hasTouched = false;
  lastTouchTime = -Infinity;

  // Santa's sleigh: a decorative crossing along the top of the screen. It is
  // never in the object list. Public (with its timer) so tests can force the
  // next crossing.
  sleigh = { active: false, x: 0, y: 0, dir: 1 };
  sleighIn = 0;

  // Wind-down: after every third party a calm window — slower rise, softer
  // sounds, a yawning moon. Public so tests and the renderer can read it.
  partyCount = 0;
  windDownT = 0;
  private partyOn = false;

  /** True while the calm wind-down window is running. */
  get windDownActive(): boolean {
    return this.windDownT > 0;
  }

  // Spawn timers.
  private replaceTimer = 0;
  private growTimer = 0;
  // How long the screen has had fewer than minVisible objects.
  belowMinTime = 0;

  private fx: FxApi | null;
  // The sleigh draws from its own RNG stream so its timer and direction never
  // shift the seeded spawn/wander streams the rest of the game depends on.
  private sleighRng: RNG;

  constructor(opts: GameOptions) {
    this.width = opts.width;
    this.height = opts.height;
    this.seed = opts.seed ?? 1225;
    this.rng = mulberry32(this.seed);
    this.bus = opts.bus ?? new EventBus();
    this.fx = opts.fx ?? null;
    this.bus.on((e) => {
      if (e.type === 'partyStarted') {
        this.partyCount += 1;
        this.partyOn = true;
        this.spawnPartyBurst();
      }
      if (e.type === 'partyEnded') this.partyOn = false;
      if (e.type === 'partyEnded' && this.partyCount > 0) {
        // Every third party is followed by the calm wind-down window.
        if (this.partyCount % CONFIG.windDown.everyParties === 0) {
          this.windDownT = CONFIG.windDown.seconds;
          this.bus.emit({ type: 'windDownStarted' });
        }
      }
    });
    this.sleighRng = mulberry32((this.seed ^ 0x5deece66d) >>> 0);
    this.sleighIn = randRange(
      this.sleighRng,
      CONFIG.sleigh.minGapSeconds,
      CONFIG.sleigh.maxGapSeconds,
    );
    if (opts.fill !== false) this.fillScreen();
  }

  /** The party brings the sky up to partyObjects objects. As many as fit
   *  without piling up grow in at the emptiest spots; the rest queue below
   *  the screen and rise in behind them. Popping goes on as normal. */
  private spawnPartyBurst(): void {
    const alive = this.objects.filter((o) => !o.gone).length;
    const n = CONFIG.tree.partyObjects - alive;
    const room = partyObjectCount(this.width, this.height) - this.onScreen().length;
    const r = this.objectRadius;
    for (let i = 0; i < n; i += 1) {
      if (i < room) this.spawnGrowing();
      else this.spawnRising(this.height + r * (1 + (i - room) * 0.7));
    }
  }

  /** Objects whose centre is on the screen. Those still on their way up from
   *  below do not count: he cannot see them, let alone pop them. */
  private onScreen(): GameObject[] {
    return this.objects.filter((o) => !o.gone && o.y >= 0 && o.y <= this.height);
  }

  get objectRadius(): number {
    return objectRadius(this.width, this.height);
  }

  get touchRadius(): number {
    return touchRadius(this.objectRadius);
  }

  get targetCount(): number {
    return targetObjectCount(this.width, this.height);
  }

  // --- Spawning -----------------------------------------------------------

  private fillScreen(): void {
    const n = this.targetCount;
    const r = this.objectRadius;
    for (let i = 0; i < n; i += 1) {
      const spot = this.emptiestSpot(r, this.height - r);
      this.spawn(undefined, spot.x, spot.y);
    }
  }

  // Shuffled colour bag: every one of the six colours appears once per bag,
  // refilled (and reshuffled) when empty, so runs never repeat colours.
  private colorBag: number[] = [];

  private nextColor(): number {
    if (this.colorBag.length === 0) {
      this.colorBag = [0, 1, 2, 3, 4, 5];
      for (let i = this.colorBag.length - 1; i > 0; i -= 1) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.colorBag[i], this.colorBag[j]] = [this.colorBag[j], this.colorBag[i]];
      }
    }
    return this.colorBag.pop()!;
  }

  /** Spawn an object. Without a type, the weighted mix picks one.
   *  ignoreSpecialRules skips the special spawn rules (gingerbread children
   *  use it: one swipe must not waste the surprise by hitting the cap). */
  spawn(
    type?: string | ObjectTypeDef,
    x?: number,
    y?: number,
    opts?: { grow?: boolean; ignoreSpecialRules?: boolean },
  ): GameObject | null {
    const def = typeof type === 'string' ? getDef(type) : (type ?? pickType(this.rng, this));
    const r = this.objectRadius;
    const margin = r * CONFIG.object.edgeMarginFrac;
    if (def.special && !opts?.ignoreSpecialRules && !this.specialAllowed(def)) return null;
    const px = x ?? randRange(this.rng, margin, this.width - margin);
    const py = y ?? this.height + r; // rise from the bottom by default
    const obj: GameObject = {
      id: this.nextId++,
      type: def.type,
      x: px,
      y: py,
      r,
      variant: this.nextColor() * 3 + randInt(this.rng, 0, 2),
      born: this.time,
      riseFactor: randRange(this.rng, 1 - CONFIG.object.riseVariation, 1 + CONFIG.object.riseVariation),
      swayPhase: randRange(this.rng, 0, Math.PI * 2),
      wobblePhase: randRange(this.rng, 0, Math.PI * 2),
      growScale: opts?.grow ? 0 : 1,
      vx: 0,
      vy: 0,
      gone: false,
      poppable: true,
      poppableAt: 0,
      data: {},
    };
    this.objects.push(obj);
    if (def.special && !opts?.ignoreSpecialRules) this.lastSpecialType = def.type;
    this.bus.emit({ type: 'spawned', objectType: def.type, x: px, y: py });
    return obj;
  }

  private specialAllowed(def: ObjectTypeDef): boolean {
    return this.specialAllowedFor(def);
  }

  /** Public view of the special spawn rules (used by type picking). */
  specialAllowedFor(_def: ObjectTypeDef): boolean {
    if (this.totalPops < CONFIG.special.minPopsBefore) return false;
    const onScreen = this.objects.filter((o) => !o.gone && getDef(o.type).special).length;
    if (onScreen >= CONFIG.special.maxOnScreen) return false;
    return true;
  }

  lastSpecialTypeFor(): string | null {
    return this.lastSpecialType;
  }

  /** Resize keeps all progress: objects stay, bounds update. */
  resize(width: number, height: number): void {
    const kx = width / this.width;
    const ky = height / this.height;
    const oldR = this.objectRadius;
    this.width = width;
    this.height = height;
    const kr = this.objectRadius / oldR;
    for (const o of this.objects) {
      // Scale, so the sky stays evenly filled and small ones stay small.
      o.r *= kr;
      const m = o.r * CONFIG.object.edgeMarginFrac;
      o.x = Math.min(Math.max(o.x * kx, m), width - m);
      o.y *= ky;
    }
    this.sleigh.x *= kx;
    this.sleigh.y *= ky;
  }

  // --- Stepping -----------------------------------------------------------

  step(dt: number): void {
    this.time += dt;
    const cfg = CONFIG.object;

    // Grow on-screen replacements when below the minimum.
    if (this.onScreen().filter(bigEnough).length < CONFIG.spawn.minVisible) {
      this.belowMinTime += dt;
      this.growTimer += dt;
      while (this.growTimer >= CONFIG.spawn.growInterval) {
        this.growTimer -= CONFIG.spawn.growInterval;
        this.spawnGrowing();
      }
    } else {
      this.belowMinTime = 0;
      this.growTimer = 0;
    }

    // Replacements rise from the bottom.
    this.replaceTimer += dt;
    while (this.replaceTimer >= CONFIG.spawn.replaceInterval) {
      this.replaceTimer -= CONFIG.spawn.replaceInterval;
      const count = this.onScreen().length;
      if (this.partyOn) {
        // Party top-ups appear in the sky, so the dancing tree stays in view.
        if (count < partyObjectCount(this.width, this.height)) this.spawnGrowing();
      } else if (count < this.targetCount) {
        const rising = this.objects.filter((o) => !o.gone && o.y > this.height).length;
        if (rising < CONFIG.spawn.maxRising) this.spawnRising(this.height + this.objectRadius);
      }
    }

    // The decorative sleigh crossing.
    this.stepSleigh(dt);

    // Wind-down countdown: the calm window ends with exactly one event.
    if (this.windDownT > 0) {
      this.windDownT -= dt;
      if (this.windDownT <= 0) {
        this.windDownT = 0;
        this.bus.emit({ type: 'windDownEnded' });
      }
    }

    // Rise, sway, push apart, grow in. The wind-down slows the rise only —
    // tapping still works exactly as before.
    const riseSpeed =
      (this.height / CONFIG.object.riseSeconds) *
      (this.windDownActive ? CONFIG.windDown.riseMult : 1);
    const swayOmega = (Math.PI * 2) / CONFIG.object.swayPeriod;
    let updateCtx: PopContext | null = null;
    for (const o of this.objects) {
      if (o.gone) continue;
      // Self-powered types move first, so a riseFactor of 0 takes effect the
      // same frame. One context per step, built lazily.
      const def = getDef(o.type);
      if (def.update) {
        if (!updateCtx) updateCtx = this.makePopContext();
        def.update(updateCtx, o, dt);
        if (o.gone) continue;
      }
      o.y -= riseSpeed * o.riseFactor * dt;
      o.x += Math.cos(this.time * swayOmega + o.swayPhase) * cfg.swayAmpFrac * o.r * swayOmega * dt;
      if (o.growScale < 1) {
        o.growScale = Math.min(1, o.growScale + dt / CONFIG.spawn.growDuration);
      }
      // Escaping off the top has no consequence: just remove and replace.
      if (o.y < -o.r * 1.6) o.gone = true;
      // Santa's presents fall instead, and leave through the bottom.
      if (o.riseFactor < 0 && o.y > this.height + o.r) o.gone = true;
    }
    this.pushApart(dt);

    // Process queued chain pops.
    if (this.queuedPops.length > 0) {
      const due = this.queuedPops.filter((q) => q.at <= this.time);
      if (due.length > 0) {
        this.queuedPops = this.queuedPops.filter((q) => q.at > this.time);
        for (const q of due) this.pop(q.obj);
      }
    }

    // Drop gone objects.
    this.objects = this.objects.filter((o) => !o.gone);
  }

  /** Spawn an on-screen grower in the emptiest spot. */
  private spawnGrowing(): GameObject | null {
    const margin = this.objectRadius * CONFIG.object.edgeMarginFrac;
    // Prefer open sky: stay off the bottom, where the tree stands.
    const zone = this.partyOn ? CONFIG.tree.partyZoneFrac : CONFIG.spawn.treeZoneFrac;
    const spot = this.emptiestSpot(margin, this.height * zone);
    return this.spawn(undefined, spot.x, spot.y, { grow: true });
  }

  /** A replacement from below, starting at height y in the emptiest column. */
  private spawnRising(y: number): GameObject | null {
    return this.spawn(undefined, this.emptiestSpot(y, y).x, y);
  }

  /** The emptiest of a few random positions between two heights. */
  private emptiestSpot(yMin: number, yMax: number): { x: number; y: number } {
    const margin = this.objectRadius * CONFIG.object.edgeMarginFrac;
    let best = { x: this.width / 2, y: yMin };
    let bestScore = -1;
    for (let i = 0; i < CONFIG.spawn.growCandidates; i += 1) {
      const x = randRange(this.rng, margin, this.width - margin);
      const y = randRange(this.rng, yMin, yMax);
      let nearest = Infinity;
      for (const o of this.objects) {
        if (!o.gone) nearest = Math.min(nearest, Math.hypot(o.x - x, o.y - y));
      }
      if (nearest > bestScore) {
        best = { x, y };
        bestScore = nearest;
      }
    }
    return best;
  }

  /** Keep an object's full width on screen. */
  private keepOnScreen(o: GameObject): void {
    const m = o.r * CONFIG.object.edgeMarginFrac * o.growScale;
    o.x = Math.min(this.width - m, Math.max(m, o.x));
  }

  private pushApart(dt: number): void {
    const objs = this.objects;
    const grace = CONFIG.object.pushGraceSeconds;
    const minDist = (a: GameObject, b: GameObject): number => {
      const ra = a.r * a.growScale;
      const rb = b.r * b.growScale;
      return (ra + rb) * (1 - CONFIG.object.maxOverlapFrac);
    };
    const eligible = (a: GameObject, b: GameObject): boolean =>
      !a.gone &&
      !b.gone &&
      // Freshly spawned objects may overlap while they settle.
      this.time - a.born >= grace &&
      this.time - b.born >= grace;

    // Velocity kick: once per overlapping pair per step, so repeated passes
    // do not multiply the impulse.
    for (let i = 0; i < objs.length; i += 1) {
      for (let j = i + 1; j < objs.length; j += 1) {
        const a = objs[i];
        const b = objs[j];
        if (!eligible(a, b)) continue;
        const minD = minDist(a, b);
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= minD) continue;
        if (d < 0.001) {
          dx = this.rng() - 0.5;
          dy = this.rng() - 0.5;
          d = Math.hypot(dx, dy) || 1;
        }
        const overlap = (minD - d) / minD;
        const push = CONFIG.object.pushStrength * overlap * dt;
        const nx = dx / d;
        const ny = dy / d;
        a.vx -= nx * push;
        a.vy -= ny * push;
        b.vx += nx * push;
        b.vy += ny * push;
      }
    }

    // Kicks and the screen edge come before the correction, not after it, or
    // they undo it: at the edge, pairs were pushed apart and clamped back.
    const damp = Math.pow(CONFIG.object.pushDamping, dt * 60);
    for (const o of objs) {
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.vx *= damp;
      o.vy *= damp;
      this.keepOnScreen(o);
    }

    // Positional correction, relaxed over several passes: correcting one pair
    // can shove an object into a neighbour that was already processed, so a
    // single sweep leaves chains (A–B–C) overlapping. Passes repeat until no
    // pair needs correction, keeping the 10% overlap bound within one step.
    for (let pass = 0; pass < CONFIG.object.pushPasses; pass += 1) {
      let moved = false;
      for (let i = 0; i < objs.length; i += 1) {
        for (let j = i + 1; j < objs.length; j += 1) {
          const a = objs[i];
          const b = objs[j];
          if (!eligible(a, b)) continue;
          const minD = minDist(a, b);
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let d = Math.hypot(dx, dy);
          if (d >= minD) continue;
          if (d < 0.001) {
            dx = this.rng() - 0.5;
            dy = this.rng() - 0.5;
            d = Math.hypot(dx, dy) || 1;
          }
          moved = true;
          const correct = ((minD - d) * CONFIG.object.pushCorrect) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * correct;
          a.y -= ny * correct;
          b.x += nx * correct;
          b.y += ny * correct;
          this.keepOnScreen(a);
          this.keepOnScreen(b);
        }
      }
      if (!moved) break;
    }
  }

  // --- Sleigh (decorative crossing) -----------------------------------------

  private stepSleigh(dt: number): void {
    const cfg = CONFIG.sleigh;
    const halfW = this.objectRadius * cfg.halfWidthFrac;
    if (this.sleigh.active) {
      this.sleigh.y = this.height * cfg.yFrac;
      this.sleigh.x += this.sleigh.dir * ((this.width + halfW * 2) / cfg.crossSeconds) * dt;
      const exited =
        this.sleigh.dir > 0
          ? this.sleigh.x > this.width + halfW
          : this.sleigh.x < -halfW;
      if (exited) {
        this.sleigh.active = false;
        this.sleighIn = randRange(this.sleighRng, cfg.minGapSeconds, cfg.maxGapSeconds);
      }
    } else {
      this.sleighIn -= dt;
      if (this.sleighIn <= 0) {
        this.sleigh.active = true;
        this.sleigh.dir = this.sleighRng() < 0.5 ? -1 : 1;
        this.sleigh.y = this.height * cfg.yFrac;
        this.sleigh.x = this.sleigh.dir > 0 ? -halfW : this.width + halfW;
      }
    }
  }

  private sleighHits(x: number, y: number): boolean {
    if (!this.sleigh.active) return false;
    const r = this.objectRadius;
    // Generous, but not so generous it swallows taps meant for nearby objects.
    const grace = this.touchRadius * 0.5;
    return (
      Math.abs(x - this.sleigh.x) <= r * CONFIG.sleigh.halfWidthFrac + grace &&
      Math.abs(y - this.sleigh.y) <= r * CONFIG.sleigh.halfHeightFrac + grace
    );
  }

  /** A tap on the sleigh drops presents. A crowded sky gets sparkles
   *  instead — a drop must never push the object count up without bound. */
  private dropPresents(): void {
    const cfg = CONFIG.sleigh;
    const r = this.objectRadius;
    const halfW = r * cfg.halfWidthFrac;
    const alive = this.objects.filter((o) => !o.gone).length;
    if (alive >= cfg.crowdCap) {
      this.fx?.sparkleBurst(this.sleigh.x, this.sleigh.y + r * 0.5, 6);
      this.bus.emit({
        type: 'sleighDropped',
        x: this.sleigh.x,
        y: this.sleigh.y,
        presents: 0,
      });
      return;
    }
    for (let i = 0; i < cfg.presents; i += 1) {
      const t = i / Math.max(1, cfg.presents - 1);
      const px = this.sleigh.x + (t - 0.5) * halfW * 2 * cfg.dropSpreadFrac;
      const o = this.spawn('present', px, this.sleigh.y + r * 1.1);
      // The tap that dropped them must not pop its own presents a moment
      // later: a short grace keeps the drop alive.
      if (!o) continue;
      o.poppableAt = this.time + cfg.dropGraceSeconds;
      o.riseFactor *= -cfg.dropFallMult;
    }
    this.bus.emit({
      type: 'sleighDropped',
      x: this.sleigh.x,
      y: this.sleigh.y,
      presents: cfg.presents,
    });
  }

  // --- Popping -------------------------------------------------------------

  /** Pop on tap: closest object within touch radius, else empty sky. */
  tapAt(x: number, y: number): GameObject | null {
    this.hasTouched = true;
    this.lastTouchTime = this.time;
    // The sleigh is decorative: a tap on it drops presents and then keeps
    // going — the crossing never blocks the objects underneath.
    const sleighDrop = this.sleighHits(x, y);
    if (sleighDrop) this.dropPresents();
    const tr = this.touchRadius;
    let best: GameObject | null = null;
    let bestD = Infinity;
    for (const o of this.objects) {
      if (o.gone || !this.canPop(o)) continue;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    // The very first touch pops the nearest object, wherever he taps.
    const firstTouch = CONFIG.touch.firstTouchPopsNearest && !this.hadRealTouch;
    if (best && (firstTouch || bestD <= tr)) {
      this.hadRealTouch = true;
      // Some types answer a tap themselves (the sprout boosts instead of
      // popping); a true from the hook means the tap was consumed.
      const def = getDef(best.type);
      if (def.onTap && def.onTap(this.makePopContext(), best)) return best;
      this.pop(best);
      return best;
    }
    this.hadRealTouch = true;
    // A sleigh drop already made the tap fun; no empty-sky tinkle on top.
    if (!sleighDrop) this.bus.emit({ type: 'emptyTap', x, y });
    return null;
  }

  private hadRealTouch = false;

  /** Swipe: pop everything along the segment between two finger positions.
   *  Input passes sparkle = false to pace the empty-sky answer. */
  swipeAlong(x0: number, y0: number, x1: number, y1: number, sparkle = true): GameObject[] {
    this.hasTouched = true;
    this.lastTouchTime = this.time;
    this.hadRealTouch = true;
    const tr = this.touchRadius;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    const hit: GameObject[] = [];
    for (const o of this.objects) {
      if (o.gone || !this.canPop(o)) continue;
      let t = 0;
      if (len2 > 0) {
        t = ((o.x - x0) * dx + (o.y - y0) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
      }
      const px = x0 + t * dx;
      const py = y0 + t * dy;
      if (Math.hypot(o.x - px, o.y - py) <= tr) hit.push(o);
    }
    for (const o of hit) this.pop(o);
    if (hit.length === 0 && sparkle) this.bus.emit({ type: 'emptyTap', x: x1, y: y1 });
    return hit;
  }

  /** A pop attempt from the hint hand — pops the object it points at,
   *  falling back to the nearest poppable object. Does not count as a user
   *  touch (the hint timer keeps running). */
  hintTap(x?: number, y?: number): GameObject | null {
    const px = x ?? this.width / 2;
    const py = y ?? this.height / 2;
    let best: GameObject | null = null;
    let bestD = Infinity;
    for (const o of this.objects) {
      if (o.gone || !this.canPop(o)) continue;
      const d = Math.hypot(o.x - px, o.y - py);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    if (best) this.pop(best);
    return best;
  }

  canPop(o: GameObject): boolean {
    return o.poppable && this.time >= o.poppableAt && bigEnough(o);
  }

  /** Queue a pop with a delay. Never pops recursively; gone objects no-op. */
  queuePop(obj: GameObject, delay: number): void {
    if (obj.gone) return;
    this.queuedPops.push({ obj, at: this.time + delay });
  }

  popAt(x: number, y: number, radius: number, excludeId?: number): GameObject | null {
    let best: GameObject | null = null;
    let bestD = Infinity;
    for (const o of this.objects) {
      if (o.gone || o.id === excludeId || !this.canPop(o)) continue;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d <= radius && d < bestD) {
        bestD = d;
        best = o;
      }
    }
    if (best) this.pop(best);
    return best;
  }

  popAllWithin(x: number, y: number, radius: number, excludeId?: number): GameObject[] {
    const out: GameObject[] = [];
    for (const o of this.objects) {
      if (o.gone || o.id === excludeId || !this.canPop(o)) continue;
      if (Math.hypot(o.x - x, o.y - y) <= radius) out.push(o);
    }
    out.sort((a, b) =>
      Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
    );
    return out;
  }

  pushNearby(x: number, y: number, radius: number, strength: number): void {
    for (const o of this.objects) {
      if (o.gone) continue;
      const dx = o.x - x;
      const dy = o.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 0.001) continue;
      const fall = 1 - d / radius;
      o.vx += (dx / d) * strength * fall;
      o.vy += (dy / d) * strength * fall;
    }
  }

  private pop(obj: GameObject): void {
    if (obj.gone) return; // popping what is already gone does nothing
    if (!this.canPop(obj)) return;
    obj.gone = true;
    this.totalPops += 1;

    // Combo: each pop within the window of the last climbs the scale.
    if (this.time - this.lastPopTime <= CONFIG.pop.comboWindow) {
      this.comboCount += 1;
    } else {
      this.comboCount = 1;
    }
    this.lastPopTime = this.time;

    this.bus.emit({
      type: 'popped',
      objectId: obj.id,
      objectType: obj.type,
      x: obj.x,
      y: obj.y,
      radius: obj.r,
      variant: obj.variant,
      combo: this.comboCount,
    });

    const ctx = this.makePopContext();
    getDef(obj.type).onPop(ctx, obj);
  }

  private makePopContext(): PopContext {
    const game = this;
    return {
      game: {
        time: this.time,
        width: this.width,
        height: this.height,
        rng: this.rng,
        objects: this.objects,
        queuePop: (o, d) => game.queuePop(o, d),
        popAt: (x, y, r, e) => game.popAt(x, y, r, e),
        popAllWithin: (x, y, r, e) => game.popAllWithin(x, y, r, e),
        pushNearby: (x, y, r, s) => game.pushNearby(x, y, r, s),
        spawn: (t, x, y, o) => game.spawn(t, x, y, o),
      },
      fx: this.fx as FxApi,
      emit: (e) => this.bus.emit(e),
      rng: this.rng,
      time: this.time,
    };
  }

  /** How long the screen has had fewer than minVisible objects (for tests). */
  get belowMinFor(): number {
    return this.belowMinTime;
  }
}

/** Grown in far enough to be seen and popped. */
function bigEnough(o: GameObject): boolean {
  return o.growScale > 0.3;
}

// Weighted type choice: common pool 80% (baubles and presents twice as
// likely as the others once phase 2 lands), special pool 20% with its rules.
function pickType(rng: RNG, game: Game): ObjectTypeDef {
  const specials = specialDefs().filter((d) => game.specialAllowedFor(d));
  if (specials.length > 0 && rng() < CONFIG.special.chance) {
    const allowed = specials.filter((d) => d.type !== game.lastSpecialTypeFor());
    const pool = allowed.length > 0 ? allowed : specials;
    return pick(rng, pool);
  }
  const commons = commonDefs();
  const total = commons.reduce((s, d) => s + d.weight, 0);
  let roll = rng() * total;
  for (const d of commons) {
    roll -= d.weight;
    if (roll <= 0) return d;
  }
  return commons[commons.length - 1];
}