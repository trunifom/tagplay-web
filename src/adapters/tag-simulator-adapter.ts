import { createError } from '../domain/errors';
import type { TagPlayError } from '../domain/errors';
import { TagInputEmitter } from '../domain/nfc/tag-input';
import type { TagInputKind, TagInputListener, TagInputSource } from '../domain/nfc/tag-input';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

/** A realistic tag the simulator can "hold against the phone". */
export interface SimulatorProfile {
  id: string;
  label: string;
  /** Short explanation shown in the developer drawer. */
  description: string;
  /** UID exactly as the platform would deliver it. */
  uid: string;
  techList: readonly string[];
  /** True when the bytes are raw Android `Tag.getId()` bytes (NfcV is LSB-first there). */
  isRawAndroidBytes: boolean;
}

/** The profiles of Pflichtenheft 8.1; UIDs are the shared test-fixture values. */
export const SIMULATOR_PROFILES: readonly SimulatorProfile[] = [
  {
    id: 'ntag215',
    label: 'NTAG215 Sticker',
    description: '7 Byte, NDEF - der Standardfall für Web NFC',
    uid: '04:85:c8:5a:40:2b:80',
    techList: ['android.nfc.tech.NfcA', 'android.nfc.tech.Ndef'],
    isRawAndroidBytes: false,
  },
  {
    id: 'tonie',
    label: 'Tonie-Figur',
    description: 'ICODE SLIX-L (ISO 15693), UID beginnt mit E00403',
    uid: 'E7:21:01:35:32:03:04:E0',
    techList: ['android.nfc.tech.NfcV'],
    isRawAndroidBytes: true,
  },
  {
    id: 'hotel_card',
    label: 'Hotelkarte (MIFARE Classic)',
    description: '4 Byte, statische UID',
    uid: '1a:2b:3c:4d',
    techList: ['android.nfc.tech.NfcA', 'android.nfc.tech.MifareClassic'],
    isRawAndroidBytes: true,
  },
  {
    id: 'bank_card',
    label: 'Bankkarte (Random UID 08)',
    description: '4 Byte mit Präfix 08 - muss abgelehnt werden',
    uid: '08:A1:B2:C3',
    techList: ['android.nfc.tech.NfcA', 'android.nfc.tech.IsoDep'],
    isRawAndroidBytes: true,
  },
  {
    id: 'seven_byte_08',
    label: '7-Byte-UID mit 08',
    description: 'Darf NICHT als Random UID abgelehnt werden',
    uid: '08:11:22:33:44:55:66',
    techList: ['android.nfc.tech.NfcA'],
    isRawAndroidBytes: true,
  },
  {
    id: 'unknown_ntag',
    label: 'Neuer, unbekannter Tag',
    description: 'NTAG ohne Zuordnung - löst "Jetzt zuordnen" aus',
    uid: '04:de:ad:be:ef:12:34',
    techList: ['android.nfc.tech.NfcA', 'android.nfc.tech.Ndef'],
    isRawAndroidBytes: false,
  },
];

/** Live settings (features.enableTagSimulator and pwa.input.simulator*). */
export interface SimulatorSettings {
  enabled: boolean;
  /** Delay until the simulated tag "leaves" the reader after a tap. */
  removeDelayMs: number;
  /** Gap between the two taps of a double tap. */
  doubleTapGapMs: number;
}

/** Timer seam: returns a function that cancels the scheduled task. */
export type Scheduler = (task: () => void, delayMs: number) => () => void;

export interface TagSimulatorDeps {
  getSettings: () => SimulatorSettings;
  schedule?: Scheduler;
  onIssue?: (issue: TagPlayError) => void;
}

const defaultScheduler: Scheduler = (task, delayMs) => {
  const handle = setTimeout(task, delayMs);
  return () => {
    clearTimeout(handle);
  };
};

/**
 * Developer tag source: produces the same events as real hardware (tag, tag removed, read error) so the
 * whole app can be exercised on a desktop without NFC hardware. Gated by `features.enableTagSimulator`.
 */
export class TagSimulatorAdapter implements TagInputSource {
  readonly kind: TagInputKind = 'simulator';
  private readonly deps: TagSimulatorDeps;
  private readonly emitter: TagInputEmitter;
  private readonly schedule: Scheduler;
  private active = false;
  /** Cancel functions of everything still scheduled (auto-removal, second tap of a double tap). */
  private pending = new Set<() => void>();

  constructor(deps: TagSimulatorDeps) {
    this.deps = deps;
    this.emitter = new TagInputEmitter(deps.onIssue);
    this.schedule = deps.schedule ?? defaultScheduler;
  }

  isSupported(): boolean {
    return this.deps.getSettings().enabled;
  }

  isActive(): boolean {
    return this.active;
  }

  onEvent(listener: TagInputListener): () => void {
    return this.emitter.subscribe(listener);
  }

  start(): Promise<Result<void>> {
    if (!this.isSupported()) {
      return Promise.resolve(
        err(
          createError(
            'ERR_NFC_UNSUPPORTED',
            'tag simulator is disabled (features.enableTagSimulator)',
          ),
        ),
      );
    }
    this.active = true;
    return Promise.resolve(ok(undefined));
  }

  stop(): void {
    this.active = false;
    this.cancelPending();
  }

  /** Holds a profile against the reader; the tag leaves again after `removeDelayMs`. */
  tapProfile(profileId: string): Result<void> {
    const profile = SIMULATOR_PROFILES.find((candidate) => candidate.id === profileId);
    if (profile === undefined) {
      return err(
        createError('ERR_CONFIG_SCHEMA_INVALID', `unknown simulator profile: ${profileId}`),
      );
    }
    return this.tap(profile.uid, profile.techList, profile.isRawAndroidBytes);
  }

  /** Holds an arbitrary UID against the reader (tag inspector / manual testing). */
  tap(uid: string, techList?: readonly string[], isRawAndroidBytes?: boolean): Result<void> {
    const ready = this.requireActive();
    if (!ready.ok) return ready;
    this.emitter.emit({ type: 'tag', source: this.kind, uid, techList, isRawAndroidBytes });
    // The removal is scheduled once per tap; a newer tap replaces nothing (each tap leaves on its own).
    this.later(this.deps.getSettings().removeDelayMs, () => {
      this.emitter.emit({ type: 'tag_lost', source: this.kind });
    });
    return ok(undefined);
  }

  /** Two quick taps of the same profile (tests debouncing). */
  doubleTapProfile(profileId: string): Result<void> {
    const first = this.tapProfile(profileId);
    if (!first.ok) return first;
    this.later(this.deps.getSettings().doubleTapGapMs, () => {
      this.tapProfile(profileId);
    });
    return ok(undefined);
  }

  /** Takes the tag away immediately (cancels the automatic removal). */
  removeTag(): Result<void> {
    const ready = this.requireActive();
    if (!ready.ok) return ready;
    this.cancelPending();
    this.emitter.emit({ type: 'tag_lost', source: this.kind });
    return ok(undefined);
  }

  /** Simulates the Web NFC `readingerror` of a tag that is not NDEF-readable. */
  triggerReadingError(): Result<void> {
    const ready = this.requireActive();
    if (!ready.ok) return ready;
    this.emitter.emit({
      type: 'error',
      source: this.kind,
      error: createError('ERR_NFC_NON_NDEF_WEB', 'simulated readingerror'),
    });
    return ok(undefined);
  }

  private requireActive(): Result<void> {
    return this.active && this.isSupported()
      ? ok(undefined)
      : err(createError('ERR_NFC_UNSUPPORTED', 'simulator is not started'));
  }

  private later(delayMs: number, task: () => void): void {
    const cancel = this.schedule(() => {
      this.pending.delete(cancel);
      task();
    }, delayMs);
    this.pending.add(cancel);
  }

  private cancelPending(): void {
    for (const cancel of this.pending) cancel();
    this.pending = new Set();
  }
}
