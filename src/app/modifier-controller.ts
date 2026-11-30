import type { PlayerEvent, PlayerSnapshot } from '../adapters/media-player';
import type { ActionExecutorRegistry } from '../domain/actions/registry';
import type { PlaybackControlAction, SleepTimerAction } from '../domain/actions/tag-action';
import type { EffectiveConfig, UiMode } from '../domain/config/types';
import { createError } from '../domain/errors';
import { SleepTimer } from '../domain/media/sleep-timer';
import type { SleepScheduler } from '../domain/media/sleep-timer';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

/** What the modifier cards need from the player. */
export interface ModifierPlayer {
  subscribe(listener: (event: PlayerEvent) => void): () => void;
  isActive(): boolean;
  snapshot(): Pick<PlayerSnapshot, 'status'>;
  togglePause(): Promise<Result<void>>;
  pause(): Promise<Result<void>>;
  next(): Promise<Result<void>>;
  previous(): Promise<Result<void>>;
  stop(): void;
  stopAfterCurrentTrack(enabled: boolean): void;
  isVolumeCapEnabled(): boolean;
  setVolumeCapEnabled(enabled: boolean): void;
}

/** Live settings the controller reads. */
export interface ModifierSettings {
  features: Pick<EffectiveConfig['features'], 'enableModificationCards' | 'enableAdminTag'>;
  media: Pick<EffectiveConfig['media'], 'defaultSleepTimerMin' | 'sleepTimerFinishTrack'>;
  ui: Pick<EffectiveConfig['ui'], 'mode'>;
}

export interface ModifierControllerDeps {
  player: ModifierPlayer;
  getSettings: () => ModifierSettings;
  /** Switches the UI mode (ConfigStore.setOverride('ui.mode', ...)). */
  setUiMode: (mode: UiMode) => Promise<Result<unknown>>;
  nowMs: () => number;
  schedule: SleepScheduler;
}

const disabled = (feature: string): Result<never> =>
  err(createError('ERR_CONFIG_SCHEMA_INVALID', `feature disabled: ${feature}`));

/**
 * Executors for the modification cards: sleep timer, playback control and admin mode.
 * - Sleep timer: with `finishCurrentTrack` the running track ends first (the player does not advance), then
 *   the timer completes; otherwise playback is paused at once (so the position is kept for resume).
 * - Playback control: toggle pause, stop, next, previous, volume cap on/off.
 * - Admin card: switches between the simple and the advanced mode (only with `features.enableAdminTag`).
 * Cards are gated by `features.enableModificationCards` / `features.enableAdminTag`.
 */
export class ModifierController {
  /** The sleep timer; the UI subscribes to it for the countdown. */
  readonly sleepTimer: SleepTimer;
  private readonly deps: ModifierControllerDeps;

  constructor(deps: ModifierControllerDeps) {
    this.deps = deps;
    this.sleepTimer = new SleepTimer({
      nowMs: deps.nowMs,
      schedule: deps.schedule,
      onExpire: (info) => void this.onExpire(info.finishCurrentTrack),
    });
    // When the track that was allowed to finish has ended (or playback stopped), the timer is done.
    deps.player.subscribe((event) => {
      // A new track starts loading while the timer waits for the old one to end: the listener deliberately
      // started something else, so the timer is over (otherwise it would stay "finishing" forever).
      if (
        event.type === 'state' &&
        event.snapshot.status === 'loading' &&
        this.sleepTimer.state().status === 'finishing'
      ) {
        this.sleepTimer.complete();
        return;
      }
      if (
        event.type === 'state' &&
        (event.snapshot.status === 'ended' || event.snapshot.status === 'idle')
      ) {
        this.sleepTimer.complete();
      }
    });
  }

  registerExecutors(registry: ActionExecutorRegistry): Result<void> {
    const results = [
      registry.register('modifier_sleep_timer', (action) =>
        Promise.resolve(this.runSleepTimer(action)),
      ),
      registry.register('modifier_playback_control', (action) => this.runPlaybackControl(action)),
      registry.register('modifier_admin_mode', () => this.runAdminMode()),
    ];
    return results.find((result) => !result.ok) ?? ok(undefined);
  }

  /** Starts the timer from the UI; defaults come from `media.defaultSleepTimerMin` / `sleepTimerFinishTrack`. */
  startSleepTimer(minutes?: number, finishCurrentTrack?: boolean): Result<void> {
    const { media } = this.deps.getSettings();
    return this.sleepTimer.start(
      minutes ?? media.defaultSleepTimerMin,
      finishCurrentTrack ?? media.sleepTimerFinishTrack,
    );
  }

  private runSleepTimer(action: SleepTimerAction): Result<void> {
    if (!this.deps.getSettings().features.enableModificationCards)
      return disabled('enableModificationCards');
    return this.sleepTimer.start(action.durationMinutes, action.finishCurrentTrack);
  }

  private async runPlaybackControl(action: PlaybackControlAction): Promise<Result<void>> {
    if (!this.deps.getSettings().features.enableModificationCards)
      return disabled('enableModificationCards');
    const { player } = this.deps;
    switch (action.command) {
      case 'toggle_pause':
        return player.togglePause();
      case 'next':
        return player.next();
      case 'previous':
        return player.previous();
      case 'stop':
        player.stop();
        return ok(undefined);
      case 'volume_cap_toggle':
        player.setVolumeCapEnabled(!player.isVolumeCapEnabled());
        return ok(undefined);
    }
  }

  private async runAdminMode(): Promise<Result<void>> {
    const settings = this.deps.getSettings();
    if (!settings.features.enableAdminTag) {
      return err(
        createError('ERR_PARENTAL_GATE_FAILED', 'admin tag is disabled (features.enableAdminTag)'),
      );
    }
    const switched = await this.deps.setUiMode(
      settings.ui.mode === 'simple' ? 'advanced' : 'simple',
    );
    return switched.ok ? ok(undefined) : err(switched.error as never);
  }

  private async onExpire(finishCurrentTrack: boolean): Promise<void> {
    const { player } = this.deps;
    if (finishCurrentTrack && player.isActive()) {
      player.stopAfterCurrentTrack(true); // the player ends the queue after the running track
      return;
    }
    if (finishCurrentTrack)
      this.sleepTimer.complete(); // nothing is playing: nothing to wait for
    else if (player.snapshot().status === 'loading') {
      // pause() does nothing before playback has begun, the audio would start after the timer: stop instead.
      player.stop();
      this.sleepTimer.complete();
    } else await player.pause();
  }
}
