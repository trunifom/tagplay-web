import type { SameTagPolicy } from '../config/types';

export interface DebounceSettings {
  debounceMs: number;
  sameTagPolicy: SameTagPolicy;
}

export type ScanDecision =
  | { kind: 'start' }
  | { kind: 'toggle_pause' }
  | { kind: 'restart' }
  | { kind: 'ignore'; reason: 'debounced' | 'same_tag_policy' };

/**
 * Entprellung und Same-Tag-Policy.
 * - Anderer Tag: startet sofort, auch innerhalb des Entprellfensters.
 * - Gleicher Tag innerhalb `debounceMs`: unterdrueckt. Jede Sichtung verlaengert das Fenster
 *   (liegt der Tag weiter auf dem Leser, loest er nicht erneut aus).
 * - Gleicher Tag nach Ablauf: `ignore` | `toggle_pause` | `restart` gemaess Config.
 * Die Einstellungen werden bei jedem Scan neu gelesen (Live-Update aus dem ConfigStore).
 */
export class DebounceStateMachine {
  private readonly getSettings: () => DebounceSettings;
  private lastTagKey: string | null = null;
  private lastSeenAtMs = 0;
  /**
   * Whether the last accepted scan really started an action. If it did not (unknown tag, failing
   * action, ...), the next scan of the same tag after the window must START, not toggle/restart.
   */
  private started = false;

  constructor(getSettings: () => DebounceSettings) {
    this.getSettings = getSettings;
  }

  onScan(tagKey: string, nowMs: number): ScanDecision {
    const { debounceMs, sameTagPolicy } = this.getSettings();
    const sameTag = tagKey === this.lastTagKey;
    const withinWindow = nowMs - this.lastSeenAtMs < debounceMs;
    this.lastTagKey = tagKey;
    this.lastSeenAtMs = nowMs;

    if (!sameTag) {
      this.started = true; // optimistic: the pipeline calls markNotStarted() if nothing actually started
      return { kind: 'start' };
    }
    if (withinWindow) return { kind: 'ignore', reason: 'debounced' };
    if (!this.started) {
      this.started = true;
      return { kind: 'start' };
    }
    if (sameTagPolicy === 'toggle_pause') return { kind: 'toggle_pause' };
    if (sameTagPolicy === 'restart') return { kind: 'restart' };
    return { kind: 'ignore', reason: 'same_tag_policy' };
  }

  /**
   * Tells the state machine that the last 'start'/'restart' decision did not lead to a running action
   * (no mapping, disabled, action failed). The debounce window stays active, but the next scan after it
   * starts normally instead of toggling a playback that never began.
   */
  markNotStarted(): void {
    this.started = false;
  }

  /** After stop/tag removal: the next scan starts normally again. */
  reset(): void {
    this.lastTagKey = null;
  }
}
