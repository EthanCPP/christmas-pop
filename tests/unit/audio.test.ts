// The audio engine against a fake AudioContext: sounds must survive a slow
// unlock, an interrupted iPhone session and a finger dragging over the sky.
import { AudioEngine } from '../../src/audio';
import { CONFIG } from '../../src/config';
import { EventBus, type GameEvent } from '../../src/events';

class FakeContext {
  static last: FakeContext;
  static initial = 'running';
  state = FakeContext.initial;
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  started = 0;
  onstatechange: (() => void) | null = null;
  constructor() {
    FakeContext.last = this;
  }
  private node(): unknown {
    const param = {
      value: 0,
      setValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
      setTargetAtTime: () => {},
    };
    return new Proxy(
      { connect: () => {}, stop: () => {}, start: () => { this.started += 1; } } as Record<string, unknown>,
      { get: (t, k) => (k in t ? t[k as string] : param), set: () => true },
    );
  }
  createGain = () => this.node();
  createOscillator = () => this.node();
  createBiquadFilter = () => this.node();
  createDynamicsCompressor = () => this.node();
  createBufferSource = () => this.node();
  createBuffer = (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) });
  resume = () => {
    this.state = 'running';
    return Promise.resolve();
  };
  suspend = () => {
    this.state = 'suspended';
    return Promise.resolve();
  };
}

const pop: GameEvent = {
  type: 'popped', objectId: 1, objectType: 'bauble', x: 0, y: 0, radius: 60, variant: 0, combo: 1,
};

function makeAudio(initial: string) {
  FakeContext.initial = initial;
  vi.stubGlobal('window', { AudioContext: FakeContext, setTimeout });
  const bus = new EventBus();
  return { bus, audio: new AudioEngine(bus) };
}

describe('audio engine', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('the very first pop is heard even when the phone starts audio suspended', async () => {
    const { bus, audio } = makeAudio('suspended');
    audio.unlock(); // same order as a real touch: unlock, then the pop
    FakeContext.last.state = 'suspended'; // resume() has not finished yet
    bus.emit(pop);
    expect(FakeContext.last.started).toBe(0);
    FakeContext.last.state = 'running';
    await Promise.resolve();
    await Promise.resolve();
    expect(FakeContext.last.started).toBeGreaterThan(0);
  });

  it('comes back after a call leaves the iPhone session "interrupted"', () => {
    const { audio } = makeAudio('running');
    audio.unlock();
    FakeContext.last.state = 'interrupted';
    audio.unlock();
    expect(FakeContext.last.state).toBe('running');
  });

  it('goes quiet while the app is hidden', () => {
    const { audio } = makeAudio('running');
    audio.unlock();
    audio.sleep();
    expect(FakeContext.last.state).toBe('suspended');
    audio.unlock();
    expect(FakeContext.last.state).toBe('running');
  });

  it('a finger dragging over empty sky never mutes a pop', () => {
    const { bus, audio } = makeAudio('running');
    audio.unlock();
    for (let i = 0; i < 60; i += 1) bus.emit({ type: 'emptyTap', x: 0, y: 0 });
    const before = audio.voiceCount;
    bus.emit(pop);
    expect(audio.voiceCount - before).toBe(2); // the pop and its note
    expect(audio.voiceCount).toBeLessThanOrEqual(CONFIG.audio.voiceCap);
  });
});
