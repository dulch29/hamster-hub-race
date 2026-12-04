import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface RecordedOscillator {
  type: OscillatorType;
  startTime: number;
  stopTime: number;
  onended: (() => void) | null;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  frequency: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
}

interface RecordedGain {
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  gain: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
}

function createAudioMockEnv(options?: {
  initialState?: AudioContextState;
  currentTime?: number;
  useWebkitOnly?: boolean;
  throwOnConstruct?: boolean;
  initialMutedStorage?: string | null;
  throwingStorage?: boolean;
}) {
  const createdContexts: Array<{
    state: AudioContextState;
    currentTime: number;
    resume: ReturnType<typeof vi.fn>;
    oscillators: RecordedOscillator[];
    gains: RecordedGain[];
  }> = [];

  class MockAudioContext {
    state: AudioContextState = options?.initialState ?? "running";
    currentTime: number = options?.currentTime ?? 10;
    destination = {};
    resume = vi.fn().mockResolvedValue(undefined);
    oscillators: RecordedOscillator[] = [];
    gains: RecordedGain[] = [];

    constructor() {
      if (options?.throwOnConstruct) {
        throw new Error("AudioContext blocked");
      }
      createdContexts.push(this);
    }

    createOscillator() {
      const osc: RecordedOscillator = {
        type: "sine",
        startTime: this.currentTime,
        stopTime: this.currentTime,
        onended: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn((when?: number) => {
          osc.startTime = when ?? this.currentTime;
        }),
        stop: vi.fn((when?: number) => {
          osc.stopTime = when ?? this.currentTime;
        }),
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
      };
      this.oscillators.push(osc);
      return osc;
    }

    createGain() {
      const gain: RecordedGain = {
        connect: vi.fn(),
        disconnect: vi.fn(),
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
      };
      this.gains.push(gain);
      return gain;
    }
  }

  const storageMap = new Map<string, string>();
  if (options?.initialMutedStorage !== undefined && options.initialMutedStorage !== null) {
    storageMap.set("hamsterhub_sound_muted", options.initialMutedStorage);
  }

  const localStorageMock = options?.throwingStorage
    ? {
        getItem: vi.fn(() => {
          throw new Error("storage read denied");
        }),
        setItem: vi.fn(() => {
          throw new Error("storage write denied");
        }),
      }
    : {
        getItem: vi.fn((key: string) => storageMap.get(key) ?? null),
        setItem: vi.fn((key: string, val: string) => {
          storageMap.set(key, val);
        }),
      };

  const windowStub: Record<string, unknown> = {
    localStorage: localStorageMock,
  };

  if (options?.useWebkitOnly) {
    windowStub.webkitAudioContext = MockAudioContext;
  } else {
    windowStub.AudioContext = MockAudioContext;
  }

  vi.stubGlobal("window", windowStub);

  return { createdContexts, storageMap, localStorageMock };
}

async function loadSoundModule() {
  vi.resetModules();
  return import("./sound");
}

describe("sound.ts", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("handles SSR safely when window is undefined", async () => {
    const sound = await loadSoundModule();
    expect(typeof window).toBe("undefined");

    expect(sound.isSoundMuted()).toBe(false);
    expect(() => sound.playTickSound()).not.toThrow();
    expect(() => sound.playJackpotChime()).not.toThrow();
    expect(() => sound.playBoostBlip()).not.toThrow();
    expect(() => sound.playBetLockSound()).not.toThrow();
    expect(() => sound.playUiSnap()).not.toThrow();
    expect(() => sound.playWarpInSound()).not.toThrow();

    sound.setSoundMuted(true);
    expect(sound.isSoundMuted()).toBe(true);
    expect(sound.toggleSoundMuted()).toBe(false);
    expect(sound.isSoundMuted()).toBe(false);
  });

  it("reuses a singleton AudioContext and resumes suspended contexts", async () => {
    const env = createAudioMockEnv({ initialState: "suspended" });
    const sound = await loadSoundModule();

    sound.playUiSnap();
    sound.playTickSound();

    expect(env.createdContexts).toHaveLength(1);
    expect(env.createdContexts[0].resume).toHaveBeenCalledTimes(2);
  });

  it("falls back to webkitAudioContext when AudioContext is missing", async () => {
    const env = createAudioMockEnv({ useWebkitOnly: true });
    const sound = await loadSoundModule();

    sound.playUiSnap();

    expect(env.createdContexts).toHaveLength(1);
    expect(env.createdContexts[0].oscillators).toHaveLength(1);
  });

  it("does not throw if AudioContext constructor throws", async () => {
    createAudioMockEnv({ throwOnConstruct: true });
    const sound = await loadSoundModule();

    expect(() => sound.playUiSnap()).not.toThrow();
    expect(() => sound.playWarpInSound()).not.toThrow();
  });

  it("re-creates AudioContext when existing context state becomes closed", async () => {
    const env = createAudioMockEnv({ initialState: "running" });
    const sound = await loadSoundModule();

    sound.playUiSnap();
    expect(env.createdContexts).toHaveLength(1);

    env.createdContexts[0].state = "closed";
    sound.playUiSnap();
    expect(env.createdContexts).toHaveLength(2);
  });

  it("plays crisp ~25-30ms UI snap without setTimeout", async () => {
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    const env = createAudioMockEnv({ currentTime: 5 });
    const sound = await loadSoundModule();

    sound.playUiSnap();

    expect(setTimeoutSpy).not.toHaveBeenCalled();
    const ctx = env.createdContexts[0];
    expect(ctx.oscillators).toHaveLength(1);
    expect(ctx.gains).toHaveLength(1);
    const osc = ctx.oscillators[0];
    expect(osc.type).toBe("triangle");
    expect(osc.stopTime - osc.startTime).toBeGreaterThan(0.02);
    expect(osc.stopTime - osc.startTime).toBeLessThanOrEqual(0.035);
  });

  it("schedules playWarpInSound strictly via ctx.currentTime with zero setTimeout calls", async () => {
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    const env = createAudioMockEnv({ currentTime: 12 });
    const sound = await loadSoundModule();

    sound.playWarpInSound();

    expect(setTimeoutSpy).not.toHaveBeenCalled();
    const ctx = env.createdContexts[0];
    expect(ctx.oscillators).toHaveLength(5);
    expect(ctx.gains).toHaveLength(5);

    const startTimes = ctx.oscillators.map((o) => o.startTime);
    expect(startTimes[0]).toBe(12);
    for (let i = 1; i < startTimes.length; i++) {
      expect(startTimes[i]).toBeGreaterThan(startTimes[i - 1]);
    }
  });

  it.each([
    "playTickSound",
    "playJackpotChime",
    "playBoostBlip",
    "playBetLockSound",
    "playUiSnap",
    "playWarpInSound",
  ] as const)("disconnects oscillator and gain on onended for %s", async (fnName) => {
    const env = createAudioMockEnv();
    const sound = await loadSoundModule();

    sound[fnName]();

    const ctx = env.createdContexts[0];
    expect(ctx.oscillators.length).toBeGreaterThan(0);
    expect(ctx.oscillators.length).toBe(ctx.gains.length);

    ctx.oscillators.forEach((osc, index) => {
      const gain = ctx.gains[index];
      expect(typeof osc.onended).toBe("function");
      osc.onended?.();
      expect(osc.disconnect).toHaveBeenCalledTimes(1);
      expect(gain.disconnect).toHaveBeenCalledTimes(1);
    });
  });

  it("persists mute state in localStorage and blocks audio playback while muted", async () => {
    const env = createAudioMockEnv();
    const sound = await loadSoundModule();

    expect(sound.isSoundMuted()).toBe(false);
    sound.setSoundMuted(true);
    expect(sound.isSoundMuted()).toBe(true);
    expect(env.storageMap.get("hamsterhub_sound_muted")).toBe("1");

    sound.playUiSnap();
    sound.playWarpInSound();
    sound.playTickSound();
    sound.playJackpotChime();
    sound.playBoostBlip();
    sound.playBetLockSound();
    expect(env.createdContexts).toHaveLength(0);

    expect(sound.toggleSoundMuted()).toBe(false);
    expect(env.storageMap.get("hamsterhub_sound_muted")).toBe("0");
    sound.playUiSnap();
    expect(env.createdContexts).toHaveLength(1);
  });

  it("reads pre-seeded mute state from localStorage on module load", async () => {
    createAudioMockEnv({ initialMutedStorage: "1" });
    const sound = await loadSoundModule();

    expect(sound.isSoundMuted()).toBe(true);
  });

  it("survives localStorage read/write exceptions and preserves in-memory mute state", async () => {
    const env = createAudioMockEnv({ throwingStorage: true });
    const sound = await loadSoundModule();

    expect(sound.isSoundMuted()).toBe(false);
    expect(() => sound.setSoundMuted(true)).not.toThrow();
    expect(sound.isSoundMuted()).toBe(true);

    sound.playUiSnap();
    expect(env.createdContexts).toHaveLength(0);

    expect(sound.toggleSoundMuted()).toBe(false);
    expect(sound.isSoundMuted()).toBe(false);
  });
});
