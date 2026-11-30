import type { FeedbackSoundProfile } from '../domain/config/types';

/** Minimal slice of the WebAudio API used for the short feedback tones. */
export interface AudioContextLike {
  currentTime: number;
  destination: unknown;
  createOscillator(): {
    frequency: { value: number };
    type: string;
    connect(node: unknown): void;
    start(when?: number): void;
    stop(when?: number): void;
  };
  createGain(): {
    gain: {
      value: number;
      setValueAtTime(value: number, when: number): void;
      exponentialRampToValueAtTime(value: number, when: number): void;
    };
    connect(node: unknown): void;
  };
  resume?(): Promise<void>;
}

/** Notes (Hz) per tone and profile: "gentle" = soft sine, "playful" = brighter two-step chirp. */
const NOTES: Record<Exclude<FeedbackSoundProfile, 'off'>, Record<string, readonly number[]>> = {
  gentle: {
    success: [523],
    pause: [392],
    unknown: [330],
    problem: [220],
    blocked: [220],
    rest: [392, 330],
  },
  playful: {
    success: [523, 784],
    pause: [784, 523],
    unknown: [440, 554],
    problem: [294, 220],
    blocked: [294, 220],
    rest: [330, 262],
  },
};

const NOTE_SECONDS = 0.14;
const VOLUME = 0.15;

/**
 * Creates the function that plays a short tone for a feedback kind. The AudioContext is created lazily (browsers
 * only allow it after a user gesture) and every failure is swallowed: sound is a nice-to-have.
 */
export function createToneSynth(
  createContext: (() => AudioContextLike) | undefined,
): (profile: FeedbackSoundProfile, tone: string) => void {
  let context: AudioContextLike | null = null;
  return (profile, tone) => {
    if (createContext === undefined || profile === 'off') return;
    const notes = NOTES[profile][tone] ?? [];
    try {
      context ??= createContext();
      const ctx = context;
      void ctx.resume?.();
      notes.forEach((frequency, index) => {
        const start = ctx.currentTime + index * NOTE_SECONDS;
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(VOLUME, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + NOTE_SECONDS);
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start(start);
        oscillator.stop(start + NOTE_SECONDS);
      });
    } catch {
      // No audio device or blocked by autoplay policy: stay silent.
      context = null;
    }
  };
}
