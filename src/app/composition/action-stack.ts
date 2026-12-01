import { Pbkdf2PinHasher } from '../../adapters/pin-hasher';
import type { CryptoLike } from '../../adapters/pin-hasher';
import { ActionExecutorRegistry } from '../../domain/actions/registry';
import { ParentalGate } from '../../domain/parental/gate';
import { ScanPipeline } from '../../domain/scan/pipeline';
import { ModifierController } from '../modifier-controller';
import { ParentalController } from '../parental-controller';
import { ShareController } from '../share-controller';
import { YouTubeController } from '../youtube-controller';
import { WebhookController } from '../webhook-controller';
import { PlayTimeTracker } from '../play-time-tracker';
import { createAttemptStore } from '../attempt-store';
import { createError } from '../../domain/errors';
import type { ActionType } from '../../domain/actions/tag-action';
import type { RestReason } from '../../domain/kids/safety';
import { askWebhookConfirm } from '../../ui/shared/webhook-confirm';
import type { AppContext } from './context';
import type { InputStack } from './input-stack';
import type { MediaStack } from './media-stack';

/**
 * Everything that reacts to a tag: YouTube cards, modification cards, the parental gate, shared links, the
 * registry with one executor per action type and the scan pipeline that connects the input sources to it.
 */
export function createActionStack(ctx: AppContext, media: MediaStack, input: InputStack) {
  const { config, configStore, services, logger, reportIssue } = ctx;
  const { mediaController, mediaPlayer } = media;

  const youtubeController = new YouTubeController({
    mappings: services.mappings,
    playback: mediaController,
    getSettings: () => {
      const { ui, kids, media: mediaSettings, features, pwa } = config();
      return { ui, kids, media: mediaSettings, features, pwa: { youtube: pwa.youtube } };
    },
    isAndroid: () => /android/i.test(navigator.userAgent),
    // No "noopener" feature: it would make window.open return null even when the tab opened (blocked and opened
    // could not be told apart). The opener is cut off by hand instead.
    openLink: (url) => {
      const opened = window.open(url, '_blank');
      if (opened === null) return false;
      opened.opener = null;
      return true;
    },
  });

  // Parental gate (kids mode <-> advanced mode). The admin NFC tag bypasses the challenge.
  const pinHasher = new Pbkdf2PinHasher(
    globalThis.crypto as unknown as CryptoLike,
    () => config().pwa.parental.pinHashIterations,
  );
  const parentalGate = new ParentalGate({
    getSettings: () => ({
      parentalGateType: config().kids.parentalGateType,
      pinHash: config().kids.pinHash,
      ...config().pwa.parental,
    }),
    nowMs: () => performance.now(),
    // The wrong-answer counter and a running lock survive a reload (wall clock, key-value table).
    wallMs: () => Date.now(),
    attempts: createAttemptStore(services.kv),
    onIssue: reportIssue,
    random: () => Math.random(),
    hasher: pinHasher,
  });
  const parental = new ParentalController({
    gate: parentalGate,
    hasher: pinHasher,
    getSettings: () => ({ kids: config().kids }),
    setUiMode: (mode) => configStore.setOverride('ui.mode', mode),
    setKidsSetting: (key, value) => configStore.setOverride(`kids.${key}`, value),
  });

  const modifierController = new ModifierController({
    player: mediaPlayer,
    getSettings: () => {
      const { features, media: mediaSettings, ui } = config();
      return { features, media: mediaSettings, ui };
    },
    setUiMode: (mode) =>
      mode === 'advanced' ? parental.unlockWithAdminTag() : parental.enterKidsMode(),
    nowMs: () => performance.now(),
    schedule: (task, delayMs) => {
      const handle = setTimeout(task, delayMs);
      return () => {
        clearTimeout(handle);
      };
    },
  });

  const shareController = new ShareController({
    mappings: services.mappings,
    isEnabled: () => config().pwa.share.enabled,
    basePath: import.meta.env.BASE_URL,
  });

  const webhookController = new WebhookController({
    getSettings: () => {
      const { features, ui, pwa } = config();
      return { features, ui, webhooks: pwa.webhooks };
    },
    confirm: (request) => askWebhookConfirm(ctx.root, request),
    fetchFn: (url, init) => fetch(url, init),
  });

  // One registry for every action type: local media, YouTube, the modification cards and webhooks.
  const registry = new ActionExecutorRegistry(logger);
  for (const registered of [
    mediaController.registerExecutors(registry),
    youtubeController.registerExecutors(registry),
    modifierController.registerExecutors(registry),
    webhookController.registerExecutors(registry),
  ]) {
    if (!registered.ok) reportIssue(registered.error);
  }

  // Kids safety limits: daily play time and quiet hours. The guard refuses media starts in kids mode while the
  // kids mode must rest; the tracker counts local playback and stops it when the budget is used up.
  const isKidsMode = (): boolean => config().ui.mode === 'simple';
  const restListeners = new Set<(reason: RestReason) => void>();
  const playTime = new PlayTimeTracker({
    getSettings: () => config().pwa.kidsSafety,
    isKidsMode,
    kv: services.kv,
    subscribe: (listener) => mediaPlayer.subscribe(listener),
    stopPlayback: () => {
      mediaPlayer.stop();
    },
    onRest: (reason) => {
      for (const listener of restListeners) listener(reason);
    },
    now: () => new Date(),
    nowMs: () => performance.now(),
    onIssue: reportIssue,
  });
  // Hiding or closing the page must not lose the seconds since the last save (the counter is saved every 10 s).
  window.addEventListener('pagehide', () => {
    void playTime.flush();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void playTime.flush();
  });
  const RESTRICTED: ReadonlySet<ActionType> = new Set([
    'local_audio',
    'local_video',
    'local_folder_playlist',
    'youtube_video',
    'youtube_music_track',
    'youtube_playlist',
  ]);
  registry.addGuard((action) => {
    if (!isKidsMode() || !RESTRICTED.has(action.type)) return null;
    const reason = playTime.restReason();
    if (reason === null) return null;
    return createError(
      reason === 'quiet_hours' ? 'ERR_KIDS_QUIET_HOURS' : 'ERR_KIDS_TIME_LIMIT',
      reason,
    );
  });

  const pipeline = new ScanPipeline({
    getProfiles: () => config().nfcProfiles,
    getSettings: () => config().nfc,
    mappings: services.mappings,
    history: services.history,
    executor: registry,
    playback: mediaController,
    nowMs: () => performance.now(),
    onIssue: reportIssue,
  });
  pipeline.attach(input.nfc);
  pipeline.attach(input.qr);
  pipeline.attach(input.simulator);

  return {
    youtubeController,
    parental,
    modifierController,
    webhookController,
    playTime,
    /** Calls `listener` when playback was stopped by the safety limits (the kids view shows a hint). */
    onRest: (listener: (reason: RestReason) => void): void => {
      restListeners.add(listener);
    },
    shareController,
    registry,
    pipeline,
  };
}

export type ActionStack = ReturnType<typeof createActionStack>;
