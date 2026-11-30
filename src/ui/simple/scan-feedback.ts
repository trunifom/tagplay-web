import type { FeedbackSoundProfile } from '../../domain/config/types';
import type { ScanOutcomeEvent } from '../../domain/scan/pipeline';

/** How an outcome feels to a child: a colour/ring, an icon and (optionally) a haptic pulse and a sound. */
export type FeedbackTone = 'success' | 'pause' | 'unknown' | 'problem' | 'blocked';

export interface FeedbackSpec {
  tone: FeedbackTone;
  /** Emoji shown in the ring (kids read symbols, not messages). */
  icon: string;
  /** Whether the outcome deserves a vibration. Quiet outcomes (duplicates) stay silent. */
  vibrate: boolean;
}

const SPECS: Record<FeedbackTone, Omit<FeedbackSpec, 'tone'>> = {
  success: { icon: '▶️', vibrate: true },
  pause: { icon: '⏸️', vibrate: true },
  unknown: { icon: '❓', vibrate: true },
  problem: { icon: '📡', vibrate: false }, // antenna: "try again", never a technical message
  blocked: { icon: '🔒', vibrate: false },
};

/** The visual spec of a tone (also used for feedback that does not come from a scan, e.g. a tile tap). */
export const toneSpec = (tone: FeedbackTone): FeedbackSpec => ({ tone, ...SPECS[tone] });
const spec = toneSpec;

/**
 * Maps a pipeline outcome to child-friendly feedback. Returns `null` for outcomes that must stay silent
 * (debounced duplicates, tag removal, disabled mappings): feedback for those would only confuse.
 */
export function feedbackFor(outcome: ScanOutcomeEvent): FeedbackSpec | null {
  switch (outcome.kind) {
    case 'started':
    case 'restarted':
      return spec('success');
    case 'toggled':
      return spec('pause');
    case 'unknown_tag':
      return spec('unknown');
    case 'rejected':
    case 'unsupported_action':
      return spec('problem');
    case 'error':
      // An action refused by the kids-mode link block is a friendly lock, not a malfunction.
      return outcome.error.code === 'ERR_YT_BLOCKED_IN_KIDS_MODE'
        ? spec('blocked')
        : spec('problem');
    default:
      return null;
  }
}

/** Haptics and sound seams (navigator.vibrate and a WebAudio synthesiser in the app). */
export interface FeedbackDevice {
  vibrate?: (durationMs: number) => void;
  playTone?: (profile: FeedbackSoundProfile, tone: FeedbackTone) => void;
}

export interface ScanFeedbackSettings {
  vibrateOnScan: boolean;
  feedbackSoundProfile: FeedbackSoundProfile;
  vibrationMs: number;
}

/**
 * Immediate multimodal feedback for every scan (Pflichtenheft 7.1): the caller shows the visual part
 * (`spec`), this class adds the haptic and acoustic parts according to the live settings. Device failures
 * are swallowed on purpose: feedback must never break scanning.
 */
export class ScanFeedback {
  constructor(
    private readonly device: FeedbackDevice,
    private readonly getSettings: () => ScanFeedbackSettings,
  ) {}

  /** Plays haptics/sound for the outcome and returns the visual spec (or null for silent outcomes). */
  trigger(outcome: ScanOutcomeEvent): FeedbackSpec | null {
    const result = feedbackFor(outcome);
    if (result === null) return null;
    const settings = this.getSettings();
    if (result.vibrate && settings.vibrateOnScan)
      this.safely(() => this.device.vibrate?.(settings.vibrationMs));
    if (settings.feedbackSoundProfile !== 'off') {
      this.safely(() => this.device.playTone?.(settings.feedbackSoundProfile, result.tone));
    }
    return result;
  }

  private safely(action: () => void): void {
    try {
      action();
    } catch {
      // Haptics/audio can be blocked by the browser (no user activation yet); scanning must go on.
    }
  }
}
