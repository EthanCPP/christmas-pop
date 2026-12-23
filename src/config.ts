// Every feel value for the game lives here. Nothing else hard-codes numbers
// that describe how the game feels.

export const CONFIG = {
  sim: {
    hz: 60,
    maxCatchUpSteps: 5,
  },
  object: {
    // Radius as a fraction of the short screen side, clamped to CSS px.
    radiusFrac: 0.155,
    radiusMin: 46,
    radiusMax: 74,
    // Rise: one screen height in ~7.5s, varied by up to 20% per object.
    riseSeconds: 7.5,
    riseVariation: 0.2,
    // Slow side-to-side sway.
    swayAmpFrac: 0.22, // fraction of radius
    swayPeriod: 3.4, // seconds
    // Wobble and squash.
    wobbleAmpFrac: 0.05,
    wobblePeriod: 1.1,
    squashAmpFrac: 0.045,
    // Gentle push-apart when overlapping.
    pushStrength: 260, // px/s of separation at full overlap
    pushDamping: 0.86,
  },
  touch: {
    radiusMult: 1.3, // touch radius = 1.3x object radius
    firstTouchPopsNearest: true,
  },
  spawn: {
    screenDivisor: 40_000, // width*height / divisor = target count
    minCount: 8,
    maxCount: 14,
    minVisible: 6, // never fewer than this...
    minVisibleGrace: 0.5, // ...for longer than this many seconds
    replaceInterval: 0.22, // seconds between replacements rising from bottom
    growInterval: 0.04, // seconds between on-screen growers when below min
    growCandidates: 9, // random positions tried; emptiest wins
    growDuration: 0.35, // seconds to scale a grown object in
  },
  pop: {
    particlesMin: 15,
    particlesMax: 25,
    particleSpeed: [220, 520], // px/s launch speed range
    particleGravity: 900, // px/s^2, after they slow down
    particleDrag: 2.6, // exponential slowdown
    particleLife: [0.55, 0.95],
    ringDuration: 0.38,
    ringGrow: 2.1, // ring final radius = r * this
    shakeMaxPx: 4,
    shakeDuration: 0.2,
    comboWindow: 1.5, // seconds between pops to keep the combo
    comboSparkleAfter: 5, // extra sparkles once combo is past this
    chainStagger: 0.07, // seconds between chained pops
  },
  particleCap: 400,
  effectCaps: {
    rings: 24,
    flyingLights: 30,
    toys: 6,
    splats: 4,
    puffs: 60,
    confetti: 120,
    fireworks: 4,
    floatTexts: 0,
  },
  render: {
    dprCap: 2,
    // If average frame time stays above this for this long, halve particles.
    slowFrameMs: 20,
    slowFrameSeconds: 2,
    fastFrameMs: 12,
    fastFrameSeconds: 4,
  },
  hint: {
    idleSeconds: 5, // show the animated hand after this long without a touch
  },
  audio: {
    masterVolume: 0.4,
    voiceCap: 30,
    popFreqStart: 900,
    popFreqEnd: 170,
    popSlideSeconds: 0.09,
    popNoiseSeconds: 0.05,
    popPitchVariation: 0.1,
    noteSeconds: 0.3,
    // C major pentatonic: C5 D5 E5 G5 A5
    pentatonic: [523.25, 587.33, 659.25, 783.99, 880.0],
  },
  special: {
    chance: 0.2, // fraction of spawns that are special
    maxOnScreen: 2,
    minPopsBefore: 3,
    // No same special type twice in a row (spawned, not popped).
  },
  tree: {
    bulbs: 25,
    heightFrac: 1 / 3,
    lightTravel: 0.55, // seconds for a pop's light to reach the tree
    partySeconds: 8,
    partyObjects: 18,
    partyFireworkEvery: 0.5,
    treeBounce: 0.45, // seconds of bounce when a light lands
  },
  performance: {
    // Adaptive: handled in render via CONFIG.render.slowFrame*.
  },
} as const;

export type Config = typeof CONFIG;

// Computed helpers ---------------------------------------------------------

export function shortSide(w: number, h: number): number {
  return Math.min(w, h);
}

export function objectRadius(w: number, h: number): number {
  const raw = shortSide(w, h) * CONFIG.object.radiusFrac;
  return Math.min(CONFIG.object.radiusMax, Math.max(CONFIG.object.radiusMin, raw));
}

export function targetObjectCount(w: number, h: number): number {
  const n = Math.round((w * h) / CONFIG.spawn.screenDivisor);
  return Math.min(CONFIG.spawn.maxCount, Math.max(CONFIG.spawn.minCount, n));
}

export function touchRadius(objectR: number): number {
  return objectR * CONFIG.touch.radiusMult;
}