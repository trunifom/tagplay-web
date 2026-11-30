import { createToneSynth } from '../../adapters/feedback-sound';
import type { AudioContextLike } from '../../adapters/feedback-sound';
import { openParentalGateDialog } from '../../ui/simple/parental-gate-dialog';
import { ScanFeedback } from '../../ui/simple/scan-feedback';
import { renderSimpleView } from '../../ui/simple/simple-view';
import type { ActionStack } from './action-stack';
import type { AppContext } from './context';
import type { CoverStack } from './cover-stack';
import type { InputStack } from './input-stack';
import type { Layout } from './layout';
import type { MediaStack } from './media-stack';

/**
 * The kids mode: big single-tap tiles and player, scan feedback (ring, vibration, sound) and the way back to
 * the administration through the parental gate. Quick tiles run through the same registry as scanned tags.
 */
export function mountKidsView(
  ctx: AppContext,
  layout: Layout,
  media: MediaStack,
  input: InputStack,
  actions: ActionStack,
  covers: CoverStack,
) {
  const { config, services, reportIssue } = ctx;
  const { parental } = actions;

  const AudioContextCtor = (window as unknown as { AudioContext?: new () => AudioContextLike })
    .AudioContext;
  const feedback = new ScanFeedback(
    {
      vibrate: typeof navigator.vibrate === 'function' ? (ms) => navigator.vibrate(ms) : undefined,
      playTone: createToneSynth(AudioContextCtor ? () => new AudioContextCtor() : undefined),
    },
    () => ({
      vibrateOnScan: config().nfc.vibrateOnScan,
      feedbackSoundProfile: config().nfc.feedbackSoundProfile,
      vibrationMs: config().pwa.simple.vibrationMs,
    }),
  );

  // The single <video> element lives in the media panel (advanced) or in the kids view, depending on the mode.
  const videoSlot = document.createElement('div');
  const videoHome = { parent: media.video.parentElement, next: media.video.nextSibling };

  const view = renderSimpleView(layout.simpleRoot, {
    player: media.mediaPlayer,
    mappings: services.mappings,
    runTile: (mapping) =>
      actions.registry.execute(mapping.action, {
        tagKey: mapping.tagKey,
        triggeredBy: 'quick_tile',
      }),
    nfc: input.nfc,
    onOutcome: (listener) => actions.pipeline.onOutcome(listener),
    feedback,
    getSettings: () => ({
      showTrackTitles: config().ui.simple.showTrackTitles,
      showCoverArt: config().ui.simple.showCoverArt,
      gridColumns: config().ui.simple.gridColumns,
      allowQuickTilesWithoutTag: config().kids.allowQuickTilesWithoutTag,
      lockButtonsMode: config().kids.lockButtonsMode,
      blockExternalLinks: config().kids.blockExternalLinks,
      maxTiles: config().pwa.simple.maxTiles,
      feedbackDurationMs: config().pwa.simple.feedbackDurationMs,
    }),
    videoSlot,
    resolveCover: (ref) => covers.service.resolve(ref),
    onParentRequest: () => {
      // Remembered unlock or no gate: open directly; otherwise ask.
      if (!parental.needsChallenge()) {
        void parental.openAdvanced().then((opened) => {
          if (!opened.ok) reportIssue(opened.error);
        });
        return;
      }
      openParentalGateDialog(layout.gateRoot, {
        challenge: () => parental.challenge(),
        unlock: async (challenge, response) => {
          const result = await parental.unlock(challenge, response);
          if (!result.ok) reportIssue(result.error);
          return result;
        },
        lockedForMs: () => parental.lockedForMs(),
        attemptsLeft: () => parental.attemptsLeft(),
        onUnlocked: () => undefined, // the mode switch itself re-renders through the config subscription
      });
    },
  });

  actions.onRest(() => {
    view.showRest();
  });

  return {
    /** Shows or hides the view and moves the video element to where the visible mode needs it. */
    show(simple: boolean): void {
      layout.simpleRoot.hidden = !simple;
      if (simple) {
        if (media.video.parentElement !== videoSlot) videoSlot.append(media.video);
      } else if (videoHome.parent !== null && media.video.parentElement !== videoHome.parent) {
        videoHome.parent.insertBefore(media.video, videoHome.next);
      }
    },
    /** Tiles and the crawler mode follow the settings. */
    refresh: () => view.refresh(),
  };
}

export type KidsView = ReturnType<typeof mountKidsView>;
