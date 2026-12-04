"use client";

export const SOUND_MUTE_KEY = "hamsterhub_sound_muted";

let audioCtx: AudioContext | null = null;
let mutedCache: boolean | null = null;

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export function isSoundMuted(): boolean {
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage?.getItem(SOUND_MUTE_KEY);
      if (stored === "1" || stored === "true") {
        mutedCache = true;
        return true;
      }
      if (stored === "0" || stored === "false") {
        mutedCache = false;
        return false;
      }
    } catch {
      // Fall back to in-memory cache when storage is restricted
    }
  }
  return mutedCache ?? false;
}

export function setSoundMuted(muted: boolean): void {
  mutedCache = Boolean(muted);
  if (typeof window !== "undefined") {
    try {
      window.localStorage?.setItem(SOUND_MUTE_KEY, mutedCache ? "1" : "0");
    } catch {
      // Ignore storage write errors in restricted environments
    }
  }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  return next;
}

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;

  if (audioCtx && audioCtx.state === "closed") {
    audioCtx = null;
  }

  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      audioCtx = new AudioContextClass();
    } catch {
      audioCtx = null;
      return null;
    }
  }

  if (audioCtx.state === "suspended") {
    try {
      const resumePromise = audioCtx.resume();
      if (resumePromise && typeof resumePromise.catch === "function") {
        resumePromise.catch(() => {});
      }
    } catch {
      // Ignore autoplay resume failures
    }
  }

  return audioCtx;
}

function attachNodeCleanup(osc: OscillatorNode, gain: GainNode): void {
  osc.onended = () => {
    try {
      osc.disconnect();
    } catch {
      // Ignore already-disconnected oscillator
    }
    try {
      gain.disconnect();
    } catch {
      // Ignore already-disconnected gain
    }
  };
}

export function playTickSound(): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    attachNodeCleanup(osc, gain);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  } catch {
    // Ignore transient Web Audio errors
  }
}

export function playJackpotChime(): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const base = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = base + idx * 0.08;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      attachNodeCleanup(osc, gain);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  } catch {
    // Ignore transient Web Audio errors
  }
}

export function playBoostBlip(): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.045);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    attachNodeCleanup(osc, gain);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  } catch {
    // Ignore transient Web Audio errors
  }
}

export function playBetLockSound(): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const freqs = [440, 660];
    const base = ctx.currentTime;
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = base + idx * 0.04;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.06, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.07);
      attachNodeCleanup(osc, gain);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.08);
    });
  } catch {
    // Ignore transient Web Audio errors
  }
}

export function playUiSnap(): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.024);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    attachNodeCleanup(osc, gain);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.028);
  } catch {
    // Ignore transient Web Audio errors
  }
}

export function playWarpInSound(): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const base = ctx.currentTime;

    const sweepOsc = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    sweepOsc.type = "sine";
    sweepOsc.frequency.setValueAtTime(220, base);
    sweepOsc.frequency.exponentialRampToValueAtTime(880, base + 0.18);
    sweepGain.gain.setValueAtTime(0.06, base);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, base + 0.2);
    attachNodeCleanup(sweepOsc, sweepGain);
    sweepOsc.connect(sweepGain);
    sweepGain.connect(ctx.destination);
    sweepOsc.start(base);
    sweepOsc.stop(base + 0.21);

    const arpeggio = [587.33, 880, 1174.66, 1760];
    arpeggio.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = base + 0.1 + idx * 0.055;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.065, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      attachNodeCleanup(osc, gain);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch {
    // Ignore transient Web Audio errors
  }
}
