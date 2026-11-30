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
    shareController,
    registry,
    pipeline,
  };
}

export type ActionStack = ReturnType<typeof createActionStack>;
