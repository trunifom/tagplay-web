import { removeModeOf, rescanModeOf } from '../actions/playback-options';
import type { ExecutionContext } from '../actions/registry';
import type { ActionType, TagAction, TagRescanMode } from '../actions/tag-action';
import type { HistoryEntry, TagMapping } from '../backup/types';
import type { SameTagPolicy } from '../config/types';
import { mapDomError } from '../error-mapper';
import type { TagPlayError } from '../errors';
import { DebounceStateMachine } from '../nfc/debounce';
import type { ScanDecision } from '../nfc/debounce';
import { admitTag, normalizeTag } from '../nfc/normalizer';
import type { NfcProfiles, NormalizedTag } from '../nfc/normalizer';
import type { TagInputEvent, TagInputKind, TagInputSource } from '../nfc/tag-input';
import type { Result } from '../result';

/** Live settings the pipeline reads on every event (nfc.*). */
export interface PipelineSettings {
  rejectRandomUid08: boolean;
  sameTagPolicy: SameTagPolicy;
  debounceMs: number;
  pauseOnTagRemoved: boolean;
}

/** What the UI shows after an input event. One outcome per processed event. */
export type ScanOutcomeEvent =
  /** A known tag started its action. */
  | { kind: 'started'; tag: NormalizedTag; mapping: TagMapping; source: TagInputKind }
  /** Same tag again, policy `restart`: the action ran again. */
  | { kind: 'restarted'; tag: NormalizedTag; mapping: TagMapping; source: TagInputKind }
  /** Same tag again, policy `toggle_pause`. */
  | { kind: 'toggled'; tag: NormalizedTag; mapping: TagMapping; source: TagInputKind }
  /** Same tag again and the tag asks for `stop` or `next` (per-tag setting): the playback was stopped / skipped. */
  | {
      kind: 'controlled';
      control: 'stop' | 'next';
      tag: NormalizedTag;
      mapping: TagMapping;
      source: TagInputKind;
    }
  /** No mapping exists yet - offer "assign now". */
  | { kind: 'unknown_tag'; tag: NormalizedTag; source: TagInputKind }
  /** Event intentionally not acted on (duplicate scan, policy `ignore`, disabled mapping). */
  | {
      kind: 'ignored';
      reason: 'debounced' | 'same_tag_policy' | 'disabled';
      tag: NormalizedTag;
      source: TagInputKind;
    }
  /** The tag was refused (e.g. random-UID bank card). */
  | { kind: 'rejected'; error: TagPlayError; tag: NormalizedTag; source: TagInputKind }
  /** The mapping exists but no executor is registered for its action type yet. */
  | {
      kind: 'unsupported_action';
      actionType: ActionType;
      mapping: TagMapping;
      source: TagInputKind;
    }
  /** Edit mode is on: the tag was only looked up (`mapping` is null for a new tag), nothing was played. */
  | { kind: 'edit_requested'; tag: NormalizedTag; mapping: TagMapping | null; source: TagInputKind }
  /** The tag left the reader. */
  | { kind: 'tag_lost'; source: TagInputKind }
  /** Reading failed or the action failed. */
  | { kind: 'error'; error: TagPlayError; source: TagInputKind };

export type ScanOutcomeListener = (outcome: ScanOutcomeEvent) => void;

export interface ScanPipelineDeps {
  getProfiles: () => NfcProfiles;
  getSettings: () => PipelineSettings;
  mappings: { getByTagKey(tagKey: string): Promise<Result<TagMapping | null>> };
  history: {
    record(entry: {
      tagKey: string;
      mappingId: string | null;
      labelSnapshot: string;
      triggeredBy: HistoryEntry['triggeredBy'];
      outcome: HistoryEntry['outcome'];
      errorCode?: HistoryEntry['errorCode'];
    }): Promise<Result<HistoryEntry | null>>;
  };
  executor: {
    has(type: ActionType): boolean;
    execute(action: TagAction, context: ExecutionContext): Promise<Result<void>>;
  };
  playback: {
    togglePause(): Promise<Result<void>>;
    pause(): Promise<Result<void>>;
    /** Stops the playback and releases the file (a repeated scan with the per-tag mode `stop`). */
    stop(): Promise<Result<void>>;
    /** Skips to the next track (per-tag mode `next`; a random queue yields the next random track). */
    next(): Promise<Result<void>>;
    /** True while something is loaded and not finished (playing or paused). */
    isActive(): boolean;
  };
  /** Monotonic clock in milliseconds (performance.now() in the browser). */
  nowMs: () => number;
  /** Diagnostic hook for failures that have no other place to go (history write, listener errors). */
  onIssue?: (issue: TagPlayError) => void;
}

const TRIGGER_BY_SOURCE: Record<TagInputKind, HistoryEntry['triggeredBy']> = {
  web_nfc: 'nfc',
  simulator: 'simulator',
  qr: 'qr',
};

/**
 * The path from "a tag was read" to "the action started" (SLA L02: < 300 ms):
 *   normalise UID -> block random UIDs -> debounce / same-tag policy -> look up mapping ->
 *   write history -> run action. Every step reports failures as outcomes; nothing throws.
 * Events are processed strictly one after another so rapid scans keep their order.
 */
/** The general policy's decision plus the two per-tag-only reactions to a repeated scan. */
type PipelineDecision = ScanDecision | { kind: 'stop' } | { kind: 'next' };

/** Translates a tag's own rescan mode into a decision. */
function decisionForRescan(mode: TagRescanMode): PipelineDecision {
  if (mode === 'ignore') return { kind: 'ignore', reason: 'same_tag_policy' };
  return { kind: mode };
}

/** True for actions that play local media, the only ones a repeated scan can pause, resume or restart. */
function isLocalPlayback(action: TagAction): boolean {
  return action.type.startsWith('local_');
}

export class ScanPipeline {
  private readonly deps: ScanPipelineDeps;
  private readonly debounce: DebounceStateMachine;
  private readonly listeners = new Set<ScanOutcomeListener>();
  private queue: Promise<void> = Promise.resolve();
  /** True after a tag removal paused the playback: the same tag shown again then RESUMES, whatever the same-tag policy. */
  private pausedByRemoval = false;
  /** The mapping that ran last: its per-tag "when removed" mode decides what the next tag removal does. */
  private lastMapping: TagMapping | null = null;
  /** Edit mode: a scanned tag is looked up and reported (`edit_requested`) instead of being played. */
  private editMode = false;

  constructor(deps: ScanPipelineDeps) {
    this.deps = deps;
    this.debounce = new DebounceStateMachine(() => {
      const { debounceMs, sameTagPolicy } = deps.getSettings();
      return { debounceMs, sameTagPolicy };
    });
  }

  /**
   * Switches edit mode on or off. While it is on, a scanned tag runs nothing, is not written to the history and
   * ignores the debounce time: the UI opens the tag for (re)programming. Random-UID cards are still refused.
   */
  setEditMode(enabled: boolean): void {
    this.editMode = enabled;
  }

  isEditMode(): boolean {
    return this.editMode;
  }

  /** Subscribes to outcomes (feedback, toasts, history views); returns the unsubscribe function. */
  onOutcome(listener: ScanOutcomeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Connects an input source; returns a function that disconnects it again. */
  attach(source: TagInputSource): () => void {
    return source.onEvent((event) => {
      void this.handle(event);
    });
  }

  /** Processes one input event. Resolves when the event (and all earlier ones) are done. */
  handle(event: TagInputEvent): Promise<void> {
    const run = this.queue.then(() => this.process(event));
    // The queue itself must never reject, otherwise one failure would block all later scans.
    this.queue = run.catch((error: unknown) => {
      // The event died halfway: whatever was recorded as "started" did not happen.
      this.debounce.markNotStarted();
      this.deps.onIssue?.(mapDomError(error, 'config'));
    });
    return this.queue;
  }

  private emit(outcome: ScanOutcomeEvent): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(outcome);
      } catch (error) {
        this.deps.onIssue?.(mapDomError(error, 'config'));
      }
    }
  }

  private async process(event: TagInputEvent): Promise<void> {
    if (event.type === 'error') {
      this.emit({ kind: 'error', error: event.error, source: event.source });
      return;
    }
    if (event.type === 'tag_lost') {
      // The tag that played last may have its own rule ("pause" / "keep playing"); otherwise the general setting.
      const own = this.lastMapping === null ? null : removeModeOf(this.lastMapping.action);
      const pauseOnRemoval =
        own === null ? this.deps.getSettings().pauseOnTagRemoved : own === 'pause';
      if (!this.editMode && pauseOnRemoval) {
        const paused = await this.deps.playback.pause();
        if (!paused.ok) this.emit({ kind: 'error', error: paused.error, source: event.source });
        else this.pausedByRemoval = true;
      }
      this.emit({ kind: 'tag_lost', source: event.source });
      return;
    }

    const { source } = event;
    const normalized = normalizeTag(
      { uid: event.uid, techList: event.techList, isRawAndroidBytes: event.isRawAndroidBytes },
      this.deps.getProfiles(),
    );
    if (!normalized.ok) {
      this.emit({ kind: 'error', error: normalized.error, source });
      return;
    }
    const tag = normalized.value;

    const admitted = admitTag(tag, this.deps.getSettings().rejectRandomUid08);
    if (!admitted.ok) {
      await this.record(tag, null, '', source, 'error', admitted.error);
      this.emit({ kind: 'rejected', error: admitted.error, tag, source });
      return;
    }

    if (this.editMode) {
      const known = await this.deps.mappings.getByTagKey(tag.tagKey);
      if (!known.ok) this.emit({ kind: 'error', error: known.error, source });
      else this.emit({ kind: 'edit_requested', tag, mapping: known.value, source });
      return;
    }

    let decision: PipelineDecision = this.debounce.onScan(tag.tagKey, this.deps.nowMs());
    // Toggling or ignoring only makes sense while something is playing. If the playback was stopped, ended
    // or failed in the meantime, the same tag simply starts again (otherwise the user would be stuck).
    const repeatsIdlePlayer =
      decision.kind === 'toggle_pause' ||
      (decision.kind === 'ignore' && decision.reason === 'same_tag_policy');
    if (repeatsIdlePlayer && !this.deps.playback.isActive()) decision = { kind: 'start' };
    // The playback was paused because the tag was taken away: showing it again means "continue", also with the
    // "ignore" policy (otherwise the playback would stay paused for good).
    const afterRemoval = this.pausedByRemoval;
    if (afterRemoval && decision.kind === 'ignore' && decision.reason === 'same_tag_policy') {
      decision = { kind: 'toggle_pause' };
    }
    this.pausedByRemoval = false;
    // A real repeat scan of a playing tag: the general policy has decided so far, the tag itself may overrule it
    // below, once its mapping is known. Not after a removal pause: then the same tag always continues, whatever
    // rule it has (otherwise a "stop" or "ignore" tag would stay paused for good).
    const isRepeatScan =
      !afterRemoval &&
      (decision.kind === 'toggle_pause' ||
        decision.kind === 'restart' ||
        (decision.kind === 'ignore' && decision.reason === 'same_tag_policy'));
    if (decision.kind === 'ignore' && decision.reason === 'debounced') {
      this.emit({ kind: 'ignored', reason: decision.reason, tag, source });
      return;
    }

    const found = await this.deps.mappings.getByTagKey(tag.tagKey);
    if (!found.ok) {
      this.debounce.markNotStarted();
      this.emit({ kind: 'error', error: found.error, source });
      return;
    }
    const mapping = found.value;
    if (mapping === null) {
      this.debounce.markNotStarted();
      await this.record(tag, null, '', source, 'unknown');
      this.emit({ kind: 'unknown_tag', tag, source });
      return;
    }
    if (!mapping.enabled) {
      this.debounce.markNotStarted();
      this.emit({ kind: 'ignored', reason: 'disabled', tag, source });
      return;
    }

    // Toggle / restart / ignore describe what to do with a RUNNING PLAYBACK. Every other action (admin card, "next"
    // card, sleep timer, webhook, YouTube card) is simply run again - an admin card must always switch the mode.
    if (decision.kind !== 'start' && !isLocalPlayback(mapping.action)) decision = { kind: 'start' };
    // Per-tag "scan again" rule: wins over the general setting (only while the tag really plays).
    const own = rescanModeOf(mapping.action);
    if (isRepeatScan && own !== null) decision = decisionForRescan(own);
    if (decision.kind === 'ignore') {
      this.emit({ kind: 'ignored', reason: decision.reason, tag, source });
      return;
    }

    if (decision.kind === 'toggle_pause') {
      const toggled = await this.deps.playback.togglePause();
      if (!toggled.ok) {
        await this.record(tag, mapping, mapping.label, source, 'error', toggled.error);
        this.emit({ kind: 'error', error: toggled.error, source });
        return;
      }
      await this.record(tag, mapping, mapping.label, source, 'success');
      this.lastMapping = mapping;
      this.emit({ kind: 'toggled', tag, mapping, source });
      return;
    }

    if (decision.kind === 'stop' || decision.kind === 'next') {
      const control = decision.kind;
      const done =
        control === 'stop' ? await this.deps.playback.stop() : await this.deps.playback.next();
      if (!done.ok) {
        await this.record(tag, mapping, mapping.label, source, 'error', done.error);
        this.emit({ kind: 'error', error: done.error, source });
        return;
      }
      await this.record(tag, mapping, mapping.label, source, 'success');
      this.lastMapping = mapping;
      this.emit({ kind: 'controlled', control, tag, mapping, source });
      return;
    }

    if (!this.deps.executor.has(mapping.action.type)) {
      this.debounce.markNotStarted();
      this.emit({ kind: 'unsupported_action', actionType: mapping.action.type, mapping, source });
      return;
    }
    const context: ExecutionContext = {
      tagKey: tag.tagKey,
      triggeredBy: TRIGGER_BY_SOURCE[source],
      // "Start over" means from the beginning, not from the saved position.
      ...(decision.kind === 'restart' ? { fresh: true } : {}),
    };
    const executed = await this.deps.executor.execute(mapping.action, context);
    if (!executed.ok) {
      this.debounce.markNotStarted();
      await this.record(tag, mapping, mapping.label, source, 'error', executed.error);
      this.emit({ kind: 'error', error: executed.error, source });
      return;
    }
    await this.record(tag, mapping, mapping.label, source, 'success');
    this.lastMapping = mapping;
    this.emit({
      kind: decision.kind === 'restart' ? 'restarted' : 'started',
      tag,
      mapping,
      source,
    });
  }

  /** Writes a history row. A failing history must never block playback, so errors only go to the hook. */
  private async record(
    tag: NormalizedTag,
    mapping: TagMapping | null,
    label: string,
    source: TagInputKind,
    outcome: HistoryEntry['outcome'],
    error?: TagPlayError,
  ): Promise<void> {
    const result = await this.deps.history.record({
      tagKey: tag.tagKey,
      mappingId: mapping?.id ?? null,
      labelSnapshot: label,
      triggeredBy: TRIGGER_BY_SOURCE[source],
      outcome,
      errorCode: error?.code ?? null,
    });
    if (!result.ok) this.deps.onIssue?.(result.error);
  }
}
