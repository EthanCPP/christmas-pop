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
    // Fraction of the overlap deficit closed per relaxation pass.
    pushCorrect: 0.8,
    // Overlap resolution relaxes over several passes per step so a chain
    // (A shoves B into C) settles inside the same step and the 10% bound
    // holds from the first step after the spawn grace.
    pushPasses: 10,
    // Two objects may overlap by at most this fraction of a diameter...
    maxOverlapFrac: 0.1,
    // ...except during this long after spawning (grow-ins and bursts).
    pushGraceSeconds: 0.3,
    // Keep this fraction of the radius clear of the screen edge so the full
    // width stays on screen, including sway, wobble and outline.
    edgeMarginFrac: 1.15,
  },
  touch: {
    radiusMult: 1.3, // touch radius = 1.3x object radius
    firstTouchPopsNearest: true,
    // A finger must travel this far before it counts as a swipe. Small hands
    // wobble: without it a plain tap also swiped whatever was underneath.
    swipeSlopPx: 20,
    // A finger dragging over empty sky sparkles once per this much travel.
    swipeSparklePx: 45,
  },
  spawn: {
    screenDivisor: 40_000, // width*height / divisor = target count
    minCount: 8,
    maxCount: 14,
    maxRising: 3, // at most this many still on their way up from below
    minVisible: 6, // never fewer than this on screen...
    minVisibleGrace: 0.5, // ...for longer than this many seconds
    replaceInterval: 0.22, // seconds between replacements rising from bottom
    growInterval: 0.04, // seconds between on-screen growers when below min
    growCandidates: 32, // random positions tried; emptiest wins
    treeZoneFrac: 0.75, // growers avoid the tree, below this height fraction
    growDuration: 0.2, // seconds to scale a grown object in
    // Sprouts and penguins cannot pop anything newer than this, or they eat
    // the replacements as fast as they arrive and the sky runs thin.
    contactGraceSeconds: 0.4,
  },
  pop: {
    particlesMin: 15,
    particlesMax: 25,
    particleSpeed: [220, 520], // px/s launch speed range
    particleGravity: 900, // px/s^2, after they slow down
    particleDrag: 2.6, // exponential slowdown
    particleLife: [0.55, 0.95],
    particleSize: [5, 11], // px, the round bits
    sparkleSize: [6, 12], // px, sparkles and stars
    emptyTapRing: 26, // px; big enough to show around a fingertip
    // A bauble burst: 20-25 shards of 8-16px. Shards ignore gravity so each
    // one's travel is purely drag decay: at the slowest speed and shortest
    // life that is speed*(1-e^(-drag*life))/drag = ~231px, past 1.5x the
    // largest bauble diameter (2*74 = 222px).
    shardCount: [20, 25],
    shardSize: [8, 16], // px
    shardSpeed: [760, 1150], // px/s launch speed
    shardLife: [0.6, 0.9],
    ringDuration: 0.38,
    ringStart: 0.9, // ring first radius = r * this, so the object bursts outward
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
    fastFrameMs: 18, // a healthy 60Hz screen (16.7ms) must count as fast
    pauseMs: 250, // a longer frame is an app switch, not a slow phone
    fastFrameSeconds: 4,
    // Scene crossfade length after a party ends.
    sceneFadeSeconds: 1.2,
  },
  hint: {
    idleSeconds: 5, // show the animated hand after this long without a touch
    moveSeconds: 0.6, // glide in from a bottom corner to hover by the object
    tapSeconds: 0.22, // lunge from the hover onto the object
    restSeconds: 0.6, // draw back and fade
    pauseSeconds: 1.6, // leave him room to try before showing again
  },
  audio: {
    masterVolume: 0.4,
    voiceCap: 30,
    popReserve: 14, // voices empty-sky tinkles must leave free for pops
    heldSoundSeconds: 0.4, // a sound waiting for audio to start is dropped after this
    popFreqStart: 900,
    popFreqEnd: 170,
    popSlideSeconds: 0.09,
    popNoiseSeconds: 0.05,
    popPitchVariation: 0.1,
    noteSeconds: 0.3,
    // C major pentatonic: C5 D5 E5 G5 A5
    pentatonic: [523.25, 587.33, 659.25, 783.99, 880.0],
    // Bell ring: partials at 1x, 2.76x and 5.4x the base, each quieter.
    bellBase: 1180,
    bellPartials: [1, 2.76, 5.4],
    bellGains: [0.3, 0.15, 0.075],
    bellFadeSeconds: 0.8,
    // Snowball: falling noise sweeping down in pitch.
    snowNoiseSeconds: 0.55,
    snowNoiseFromHz: 2400,
    snowNoiseToHz: 350,
    snowNoiseGain: 0.35,
    // Party tune: Jingle Bells in 32 equal steps spread over
    // CONFIG.tree.partySeconds (step length is derived, never stored).
    // 0 = rest. Melody: E E E - E E E - E G C D E - - -
    //                   F F F F F E E E E D D E D - G -
    tuneNotes: [
      659.25, 659.25, 659.25, 0, 659.25, 659.25, 659.25, 0,
      659.25, 783.99, 523.25, 587.33, 659.25, 0, 0, 0,
      698.46, 698.46, 698.46, 698.46, 698.46, 659.25, 659.25, 659.25,
      659.25, 587.33, 587.33, 659.25, 587.33, 0, 783.99, 0,
    ],
    // Bass on every second step: C under the first two phrases, F under the
    // F F F F F line, C under the run-out, one last G at the end.
    tuneBass: [
      130.81, 0, 130.81, 0, 130.81, 0, 130.81, 0,
      130.81, 0, 130.81, 0, 130.81, 0, 130.81, 0,
      174.61, 0, 174.61, 0, 174.61, 0, 130.81, 0,
      130.81, 0, 130.81, 0, 130.81, 0, 98.0, 0,
    ],
    tuneNoteSeconds: 0.2,
    tuneNoteGain: 0.3,
    tuneBassGain: 0.2,
    // Phone speakers cannot play the bass itself, so a quieter tone two
    // octaves up carries the line.
    tuneBassHarmonic: 4,
    tuneBassHarmonicGain: 0.5,
    shakerSeconds: 0.045,
    shakerGain: 0.05,
    // The tune schedules ahead in short chunks so the voice cap stays
    // honest: scheduling all 32 steps at once would claim every voice up
    // front and starve the pop sounds.
    tuneLookaheadSeconds: 1.2,
    tuneTickMs: 250,
    // Cracker bang: a short noise burst plus a square wave falling in pitch.
    crackerNoiseSeconds: 0.18,
    crackerNoiseGain: 0.5,
    crackerSquareFromHz: 330,
    crackerSquareToHz: 55,
    crackerSquareSeconds: 0.3,
    crackerSquareGain: 0.28,
    // Gingerbread giggle: five quick alternating high chirps.
    giggleChirps: 5,
    giggleSpacing: 0.075,
    giggleChirpSeconds: 0.055,
    giggleFreqs: [1318.51, 1760.0], // E6, A6
    giggleGain: 0.16,
    // Sprout fart: a sawtooth wandering 65-210Hz for 1.6s, its pitch
    // fluttered by a square wave slowing from 30 to 14Hz, low-passed at
    // 1200Hz.
    fartSeconds: 1.6,
    fartBaseHz: 137.5,
    fartWanderDepthHz: 72.5, // base ± depth = 65..210
    fartWanderRateHz: 0.8,
    fartFlutterFromHz: 30,
    fartFlutterToHz: 14,
    fartFlutterDepthHz: 22,
    fartLowpassHz: 1200,
    fartGain: 0.65,
    fartFadeSeconds: 0.35, // full volume until this long before the end
  },
  present: {
    paperCount: 14, // confetti pieces of "paper" flying off the box
    toyScale: 0.75, // toy size, × the present's radius
  },
  bell: {
    // The bell shove: radius as a multiple of the bell radius, strength in
    // px/s at the centre (linear falloff to the edge).
    pushRadiusMult: 3.1,
    pushStrength: 1700,
  },
  // Sprout: rises like anything else until he pops it. Then it is a loose
  // green balloon that farts around the screen for a moment, popping whatever
  // it touches, and pops itself. Tapping it in flight gives another fart and
  // a burst of speed, a few times at most.
  sprout: {
    seconds: 1.6, // flies for this long, then pops itself
    launchGraceSeconds: 0.22, // the touch that launched it cannot also pop it
    speedFrac: 0.8, // wander speed, fraction of the short side per second
    turnEvery: 0.25, // seconds between wander direction changes
    turnJitter: 1.1, // max radians turned per change
    puffEvery: 0.1, // seconds between green puffs
    hitRadiusFrac: 1.0, // contact = (rA + rB) * this fraction
    boosts: 3, // at most this many speed boosts from taps...
    boostMult: 1.8, // ...this much faster...
    boostSeconds: 0.5, // ...for this long per tap
  },
  cracker: {
    radiusMult: 3.0, // pops objects within this × its radius
    paperCount: 28, // paper confetti pieces
  },
  gingerbread: {
    children: 3, // splits into this many smaller ones
    childScale: 0.62, // child radius as a fraction of the parent's
    splitOffsetFrac: 0.55, // children start this × parent radius from centre
    splitSpeedFrac: 1.9, // fly-apart speed, fraction of short side per second
    unpoppableSeconds: 0.22, // one swipe cannot waste the surprise
  },
  // Snowman: rises like anything else; the first tap knocks his hat off,
  // the second bursts him into snowballs.
  snowman: {
    snowballs: 6, // the burst makes this many snowballs
    burstOffsetFrac: 0.5, // they start this × his radius from his centre
    burstSpeedFrac: 1.6, // fly-apart speed, fraction of short side per second
    unpoppableSeconds: 0.22, // one swipe cannot waste the surprise
  },
  // Penguin: rises like everything while sliding sideways on its tummy,
  // popping what it touches. It turns around at the screen edges.
  penguin: {
    speedFrac: 0.42, // slide speed, fraction of short side per second
    sprayEvery: 0.12, // seconds between sparkle sprays behind it
    hitRadiusFrac: 1.0, // contact = (rA + rB) * this fraction
  },
  // Sleigh: decorative crossing along the top of the screen every 30–45s.
  // A tap on it drops presents; taps also pass through to the objects below,
  // so the crossing never blocks a touch. It is never in the object list
  // and never counts toward the minimum.
  sleigh: {
    minGapSeconds: 30, // quiet time between crossings...
    maxGapSeconds: 45, // ...stays inside this window
    yFrac: 0.13, // flight height, fraction of screen height
    crossSeconds: 6, // seconds to cross the width, entries and exits included
    halfWidthFrac: 1.6, // drawing and hitbox half-width, × object radius
    halfHeightFrac: 0.55, // hitbox half-height, × object radius
    presents: 3, // presents one tap drops
    dropSpreadFrac: 1.1, // the three spread this × half-width apart
    dropFallMult: 1.6, // they fall this × as fast as other objects rise
    dropGraceSeconds: 0.15, // the tap that drops must not pop its own presents
    crowdCap: 20, // at or above this many objects, drops become sparkles only
  },
  windDown: {
    everyParties: 3, // a calm window starts after every this-many-th party
    seconds: 20, // how long the calm window lasts
    riseMult: 0.5, // objects rise this much slower during the window
    softVolume: 0.45, // master volume multiplier during the window
    softCutoffHz: 2500, // lowpass cutoff during the window (gentler timbres)
    openCutoffHz: 18000, // cutoff the rest of the time
    moonXFrac: 0.82, // yawning moon anchor, fraction of width
    moonYFrac: 0.14, // ... fraction of height (matches the village moon)
    moonRFrac: 0.07, // ... radius, fraction of the short side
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
    lightGlowPx: 26, // glow radius of a flying light
    lightLandSparkles: 5, // sparkles where it lands
    partySeconds: 8,
    partyObjects: 18,
    // During the party the sky is kept about this full of objects (fraction
    // of the screen area); the rest of the eighteen rise in behind them.
    partyFill: 0.36,
    partyZoneFrac: 0.6, // party objects appear above this height fraction
    partyFireworkEvery: 0.5,
    treeBounce: 0.45, // seconds of bounce when a light lands
    // Bulb layout: rows from the top of the tree down; the totals must be
    // CONFIG.tree.bulbs (the layout throws otherwise).
    bulbRows: [4, 6, 8, 7],
    // Fireworks appear at random spots inside this fraction-of-screen area.
    // Two per second at spread-out places, well inside the flash-safety
    // rule of at most 3 bright flashes per second in one place.
    fireworkArea: { xMin: 0.1, xMax: 0.9, yMin: 0.08, yMax: 0.45 },
    fireworkStars: 26,
    fireworkSize: [9, 16], // px
    fireworkSpeed: [240, 520], // px/s
    fireworkLife: [0.8, 1.2], // seconds
    fireworkGlowPx: 90, // soft glow behind each burst
    danceTilt: 0.09, // radians the tree leans each way while it dances
    starSpinPerSecond: 3.5, // radians per second while the tree dances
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

/** How many objects the party keeps on screen: more than normal play, but
 *  never so many that they pile up and hide the tree. */
export function partyObjectCount(w: number, h: number): number {
  const r = objectRadius(w, h);
  const n = Math.floor((w * h * CONFIG.tree.partyFill) / (Math.PI * r * r));
  return Math.min(CONFIG.tree.partyObjects, Math.max(targetObjectCount(w, h) + 1, n));
}

export function touchRadius(objectR: number): number {
  return objectR * CONFIG.touch.radiusMult;
}