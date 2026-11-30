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

  constructor(getSettings: () => DebounceSettings) {
    this.getSettings = getSettings;
  }

  onScan(tagKey: string, nowMs: number): ScanDecision {
    const { debounceMs, sameTagPolicy } = this.getSettings();
    const sameTag = tagKey === this.lastTagKey;
    const withinWindow = nowMs - this.lastSeenAtMs < debounceMs;
    this.lastTagKey = tagKey;
    this.lastSeenAtMs = nowMs;

    if (!sameTag) return { kind: 'start' };
    if (withinWindow) return { kind: 'ignore', reason: 'debounced' };
    if (sameTagPolicy === 'toggle_pause') return { kind: 'toggle_pause' };
    if (sameTagPolicy === 'restart') return { kind: 'restart' };
    return { kind: 'ignore', reason: 'same_tag_policy' };
  }

  /** Nach Stopp/Tag-Entfernung: der naechste Scan startet wieder normal. */
  reset(): void {
    this.lastTagKey = null;
  }
}
