// All-synthesised Web Audio. The game must work normally if audio fails,
// so every entry point is wrapped and failures mute the engine.
import { CONFIG } from './config';
import type { EventBus, GameEvent } from './events';

type WinAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
  AudioContext?: typeof AudioContext;
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private voices = 0;
  private broken = false;
  // Wind-down window: quieter master and a lowpass for gentler timbres.
  private soft = false;
  // Sounds asked for while the phone is still starting audio up.
  private held: { event: GameEvent; at: number }[] = [];

  constructor(bus: EventBus) {
    // iPhone silent switch: ask for playback audio session where supported.
    try {
      const nav = navigator as Navigator & {
        audioSession?: { type: string };
      };
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch {
      // Not supported; fine.
    }
    bus.on((e) => {
      if (this.broken) return;
      if (e.type === 'windDownStarted') this.setSoft(true);
      if (e.type === 'windDownEnded') this.setSoft(false);
      if (this.ctx && !this.canPlay()) this.hold(e);
      else this.play(e);
    });
  }

  private play(e: GameEvent): void {
    if (e.type === 'popped') this.onPopped(e);
    if (e.type === 'emptyTap') this.tinkle(e.x, e.y);
    if (e.type === 'partyStarted') this.partyTune();
    if (e.type === 'sproutLaunched') this.fart();
    if (e.type === 'sproutBoosted') this.fart();
    if (e.type === 'snowmanHat') this.pop();
    if (e.type === 'sleighDropped') {
      // Presents falling: a cheerful bell ring. A crowded-sky sparkle
      // drop gets the soft tinkle instead.
      if (e.presents > 0) this.ring();
      else this.tinkle(e.x, e.y);
    }
  }

  /** Phones start audio a moment after the first touch. Keep the newest few
   *  sounds so that first pop is still heard, a beat late. */
  private hold(event: GameEvent): void {
    this.held.push({ event, at: Date.now() });
    if (this.held.length > 12) this.held.shift();
  }

  private playHeld = (): void => {
    if (!this.canPlay()) return;
    const oldest = Date.now() - CONFIG.audio.heldSoundSeconds * 1000;
    for (const h of this.held.splice(0)) if (h.at >= oldest) this.play(h.event);
  };

  /** Silence while the app is hidden. The game clock stops then too, so the
   *  party tune picks up where it left off; unlock() wakes it. */
  sleep(): void {
    if (this.ctx?.state === 'running') this.ctx.suspend().catch(() => {});
  }

  /** Create or resume audio. Call on pointerdown AND touchend. */
  unlock(): void {
    if (this.broken) return;
    try {
      if (!this.ctx) {
        const W = window as WinAudio;
        const Ctor = W.AudioContext ?? W.webkitAudioContext;
        if (!Ctor) {
          this.broken = true;
          return;
        }
        this.ctx = new Ctor();
        this.ctx.onstatechange = this.playHeld;
        // Quiet master volume, then a limiter.
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.knee.value = 0;
        limiter.ratio.value = 12;
        limiter.attack.value = 0.002;
        limiter.release.value = 0.12;
        this.master = this.ctx.createGain();
        this.master.gain.value =
          CONFIG.audio.masterVolume * (this.soft ? CONFIG.windDown.softVolume : 1);
        // Lowpass between master and limiter: wide open normally, pulled
        // down during the wind-down for gentler timbres.
        this.filter = this.ctx.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.frequency.value = this.soft
          ? CONFIG.windDown.softCutoffHz
          : CONFIG.windDown.openCutoffHz;
        this.master.connect(this.filter);
        this.filter.connect(limiter);
        limiter.connect(this.ctx.destination);
        // One shared noise buffer.
        const len = Math.floor(this.ctx.sampleRate * 0.5);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      }
      // Not just 'suspended': an iPhone says 'interrupted' after a call.
      if (this.ctx.state !== 'running') this.ctx.resume().then(this.playHeld, () => {});
    } catch {
      this.broken = true;
    }
  }

  /** Wind-down: quieter master and a lowpass for gentler timbres. Safe to
   * call before unlock — the flag is applied when the engine is created, and
   * a broken engine simply never gets here. */
  private setSoft(on: boolean): void {
    this.soft = on;
    if (!this.ctx || !this.master || !this.filter) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(
      CONFIG.audio.masterVolume * (on ? CONFIG.windDown.softVolume : 1),
      t,
      0.15,
    );
    this.filter.frequency.setTargetAtTime(
      on ? CONFIG.windDown.softCutoffHz : CONFIG.windDown.openCutoffHz,
      t,
      0.2,
    );
  }

  private canPlay(): boolean {
    return !this.broken && this.ctx !== null && this.master !== null && this.ctx.state === 'running';
  }

  /** Register a voice against the cap; returns false if we are full. Minor
   *  sounds pass a reserve: voices they must leave free for the pops. */
  private claimVoice(endTime: number, reserve = 0): boolean {
    if (this.voices >= CONFIG.audio.voiceCap - reserve) return false;
    this.voices += 1;
    const release = () => {
      this.voices = Math.max(0, this.voices - 1);
    };
    const ctx = this.ctx;
    if (ctx) {
      const ms = Math.max(0, (endTime - ctx.currentTime) * 1000) + 30;
      setTimeout(release, ms);
    }
    return true;
  }

  private onPopped(e: Extract<GameEvent, { type: 'popped' }>): void {
    this.pop();
    this.note(e.combo);
    // Type-specific layer on top of the shared pop + combo note.
    if (e.objectType === 'bell') this.ring();
    if (e.objectType === 'snowball') this.snowfall();
    if (e.objectType === 'cracker') this.bang();
    if (e.objectType === 'gingerbread') this.giggle();
    // The snowman burst: the falling-snow whoosh under the shared pop.
    if (e.objectType === 'snowman') this.snowfall();
  }

  /** Sprout fart: a sawtooth wandering in pitch for 1.6s, fluttered by a
   *  square wave that slows down, low-passed so it reads as a raspberry. */
  fart(): void {
    if (!this.canPlay() || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    try {
      const A = CONFIG.audio;
      const dur = A.fartSeconds;
      const end = t + dur + 0.05;
      if (!this.claimVoice(end)) return;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = A.fartBaseHz;

      // Wander: a slow sine LFO moving the pitch around the base.
      const wander = ctx.createOscillator();
      wander.type = 'sine';
      wander.frequency.value = A.fartWanderRateHz;
      const wanderGain = ctx.createGain();
      wanderGain.gain.value = A.fartWanderDepthHz;
      wander.connect(wanderGain);
      wanderGain.connect(osc.frequency);

      // Flutter: a square LFO slowing from 30Hz to 14Hz over the float.
      const flutter = ctx.createOscillator();
      flutter.type = 'square';
      flutter.frequency.setValueAtTime(A.fartFlutterFromHz, t);
      flutter.frequency.linearRampToValueAtTime(A.fartFlutterToHz, t + dur);
      const flutterGain = ctx.createGain();
      flutterGain.gain.value = A.fartFlutterDepthHz;
      flutter.connect(flutterGain);
      flutterGain.connect(osc.frequency);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = A.fartLowpassHz;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(A.fartGain, t + 0.05);
      g.gain.setValueAtTime(A.fartGain, t + dur - A.fartFadeSeconds);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(end);
      wander.start(t);
      wander.stop(end);
      flutter.start(t);
      flutter.stop(end);
    } catch {
      this.broken = true;
    }
  }

  /** Cracker: a short noise burst plus a square wave falling in pitch. */
  bang(): void {
    if (!this.canPlay() || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    try {
      const A = CONFIG.audio;
      const sqEnd = t + A.crackerSquareSeconds;
      const end = Math.max(sqEnd, t + A.crackerNoiseSeconds) + 0.05;
      if (!this.claimVoice(end)) return;
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1400;
        const g = ctx.createGain();
        g.gain.setValueAtTime(A.crackerNoiseGain, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + A.crackerNoiseSeconds);
        src.connect(lp);
        lp.connect(g);
        g.connect(this.master);
        src.start(t);
        src.stop(t + A.crackerNoiseSeconds + 0.02);
      }
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(A.crackerSquareFromHz, t);
      osc.frequency.exponentialRampToValueAtTime(A.crackerSquareToHz, sqEnd);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.exponentialRampToValueAtTime(A.crackerSquareGain, t + 0.012);
      g2.gain.exponentialRampToValueAtTime(0.001, sqEnd);
      osc.connect(g2);
      g2.connect(this.master);
      osc.start(t);
      osc.stop(end);
    } catch {
      this.broken = true;
    }
  }

  /** Gingerbread: five quick alternating high chirps. */
  giggle(): void {
    if (!this.canPlay() || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    try {
      const A = CONFIG.audio;
      const n = A.giggleChirps;
      const end = t + (n - 1) * A.giggleSpacing + A.giggleChirpSeconds + 0.05;
      if (!this.claimVoice(end)) return;
      for (let i = 0; i < n; i += 1) {
        const start = t + i * A.giggleSpacing;
        const f = A.giggleFreqs[i % A.giggleFreqs.length];
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        // A slight upward chirp.
        osc.frequency.setValueAtTime(f * 0.85, start);
        osc.frequency.exponentialRampToValueAtTime(f * 1.2, start + A.giggleChirpSeconds);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(A.giggleGain, start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, start + A.giggleChirpSeconds);
        osc.connect(g);
        g.connect(this.master);
        osc.start(start);
        osc.stop(start + A.giggleChirpSeconds + 0.02);
      }
    } catch {
      this.broken = true;
    }
  }

  /** Bell: sines at 1180Hz and at 2.76x and 5.4x, each quieter, 0.8s fade. */
  ring(): void {
    if (!this.canPlay() || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    try {
      const end = t + CONFIG.audio.bellFadeSeconds + 0.05;
      if (!this.claimVoice(end)) return;
      for (let i = 0; i < CONFIG.audio.bellPartials.length; i += 1) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = CONFIG.audio.bellBase * CONFIG.audio.bellPartials[i];
        const g = ctx.createGain();
        const peak = CONFIG.audio.bellGains[i];
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + CONFIG.audio.bellFadeSeconds);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(end);
      }
    } catch {
      this.broken = true;
    }
  }

  /** Snowball: a burst of noise sweeping down in pitch, like falling snow. */
  snowfall(): void {
    if (!this.canPlay() || !this.ctx || !this.master || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(CONFIG.audio.snowNoiseFromHz, t);
      lp.frequency.exponentialRampToValueAtTime(CONFIG.audio.snowNoiseToHz, t + CONFIG.audio.snowNoiseSeconds);
      const g = ctx.createGain();
      g.gain.setValueAtTime(CONFIG.audio.snowNoiseGain, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + CONFIG.audio.snowNoiseSeconds);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      const end = t + CONFIG.audio.snowNoiseSeconds + 0.05;
      if (this.claimVoice(end)) {
        src.start(t);
        src.stop(end);
      }
    } catch {
      this.broken = true;
    }
  }

  /** Pop: sine sliding 900→170Hz over 0.09s plus a filtered noise burst. */
  pop(): void {
    if (!this.canPlay() || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    try {
      const variation = 1 + (Math.random() * 2 - 1) * CONFIG.audio.popPitchVariation;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(CONFIG.audio.popFreqStart * variation, t);
      osc.frequency.exponentialRampToValueAtTime(CONFIG.audio.popFreqEnd * variation, t + CONFIG.audio.popSlideSeconds);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + CONFIG.audio.popSlideSeconds + 0.03);
      osc.connect(g);
      g.connect(this.master);
      const end = t + CONFIG.audio.popSlideSeconds + 0.05;
      if (this.claimVoice(end)) {
        osc.onended = () => {};
        osc.start(t);
        osc.stop(end);
      }

      // 0.05s burst of filtered noise.
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1800 * variation;
        bp.Q.value = 0.8;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.5, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + CONFIG.audio.popNoiseSeconds);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.master);
        src.start(t);
        src.stop(t + CONFIG.audio.popNoiseSeconds + 0.02);
      }
    } catch {
      this.broken = true;
    }
  }

  /** One musical note: soft triangle wave, 0.3s. Combo climbs the scale. */
  note(combo: number): void {
    if (!this.canPlay() || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    try {
      const scale = CONFIG.audio.pentatonic;
      const idx = (Math.max(1, combo) - 1) % scale.length;
      const freq = scale[idx];
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.32, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + CONFIG.audio.noteSeconds);
      // Give it a little higher harmonic so phone speakers carry it.
      const h = ctx.createOscillator();
      h.type = 'sine';
      h.frequency.value = freq * 2;
      const hg = ctx.createGain();
      hg.gain.value = 0.08;
      osc.connect(g);
      h.connect(hg);
      hg.connect(g);
      g.connect(this.master);
      const end = t + CONFIG.audio.noteSeconds + 0.05;
      if (this.claimVoice(end)) {
        osc.start(t);
        osc.stop(end);
        h.start(t);
        h.stop(end);
      }
    } catch {
      this.broken = true;
    }
  }

  /** Jingle Bells for the party: 32 equal steps spread over the whole
   *  party, scheduled ahead in short chunks so the voice cap stays honest
   *  (scheduling all 32 steps at once would claim every voice up front and
   *  starve the pop sounds). A new party restarts the tune. */
  private tuneTimer: number | null = null;

  private partyTune(): void {
    if (!this.canPlay() || !this.ctx || !this.master) return;
    if (this.tuneTimer !== null) {
      clearTimeout(this.tuneTimer);
      this.tuneTimer = null;
    }
    const ctx = this.ctx;
    const stepSec = CONFIG.tree.partySeconds / CONFIG.audio.tuneNotes.length;
    const t0 = ctx.currentTime + 0.1;
    let next = 0;
    const tick = (): void => {
      this.tuneTimer = null;
      if (this.broken || !this.ctx || !this.master) return;
      const now = ctx.currentTime;
      while (
        next < CONFIG.audio.tuneNotes.length &&
        t0 + next * stepSec < now + CONFIG.audio.tuneLookaheadSeconds
      ) {
        this.tuneStep(t0 + next * stepSec, next, stepSec);
        next += 1;
      }
      if (next < CONFIG.audio.tuneNotes.length) {
        this.tuneTimer = window.setTimeout(tick, CONFIG.audio.tuneTickMs);
      }
    };
    tick();
  }

  /** One 32nd-note of the tune: melody triangle, bass sine, light shaker. */
  private tuneStep(t: number, i: number, stepSec: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    try {
      const mel = CONFIG.audio.tuneNotes[i];
      if (mel > 0) {
        const end = t + CONFIG.audio.tuneNoteSeconds;
        if (this.claimVoice(end)) {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = mel;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(CONFIG.audio.tuneNoteGain, t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.001, end);
          osc.connect(g);
          g.connect(this.master);
          osc.start(t);
          osc.stop(end + 0.02);
        }
      }
      const bass = CONFIG.audio.tuneBass[i];
      if (bass > 0) {
        const end = t + stepSec * 0.85;
        if (this.claimVoice(end)) {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.value = bass;
          const g = ctx.createGain();
          const h = ctx.createOscillator();
          h.type = 'sine';
          h.frequency.value = bass * CONFIG.audio.tuneBassHarmonic;
          const hg = ctx.createGain();
          hg.gain.value = CONFIG.audio.tuneBassHarmonicGain;
          h.connect(hg);
          hg.connect(g);
          h.start(t);
          h.stop(end + 0.02);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(CONFIG.audio.tuneBassGain, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, end);
          osc.connect(g);
          g.connect(this.master);
          osc.start(t);
          osc.stop(end + 0.02);
        }
      }
      if (this.noiseBuffer) {
        const end = t + CONFIG.audio.shakerSeconds;
        if (this.claimVoice(end)) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 5200;
          const g = ctx.createGain();
          g.gain.setValueAtTime(CONFIG.audio.shakerGain, t);
          g.gain.exponentialRampToValueAtTime(0.001, end);
          src.connect(hp);
          hp.connect(g);
          g.connect(this.master);
          src.start(t);
          src.stop(end + 0.02);
        }
      }
    } catch {
      this.broken = true;
    }
  }

  /** Empty sky: a soft high tinkle. */
  tinkle(_x: number, _y: number): void {
    if (!this.canPlay() || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    try {
      const freqs = [1567.98, 2093.0, 2637.0];
      for (let i = 0; i < 2; i += 1) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freqs[(i + Math.floor(Math.random() * 3)) % freqs.length];
        const g = ctx.createGain();
        const start = t + i * 0.06;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.12, start + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);
        osc.connect(g);
        g.connect(this.master);
        const end = start + 0.3;
        if (this.claimVoice(end, CONFIG.audio.popReserve)) {
          osc.start(start);
          osc.stop(end);
        }
      }
    } catch {
      this.broken = true;
    }
  }

  get voiceCount(): number {
    return this.voices;
  }
}