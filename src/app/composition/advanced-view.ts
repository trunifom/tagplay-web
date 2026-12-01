import { SIMULATOR_PROFILES } from '../../adapters/tag-simulator-adapter';
import { renderDiagnosticsPanel } from '../../ui/advanced/diagnostics-panel';
import { renderKidsSettingsPanel } from '../../ui/advanced/kids-settings-panel';
import { renderSettingsPanel } from '../../ui/advanced/settings-panel';
import { renderPrivacyPanel } from '../../ui/advanced/privacy-panel';
import { renderBackupPanel } from '../../ui/shared/backup-panel';
import { clearLanguageMirror } from '../../ui/shared/language-boot';
import { renderMediaPanel } from '../../ui/shared/media-panel';
import { renderScanPanel } from '../../ui/shared/scan-panel';
import { renderSharePanel } from '../../ui/shared/share-panel';
import { renderSimulatorDrawer } from '../../ui/shared/simulator-drawer';
import { renderSleepTimerPanel } from '../../ui/shared/sleep-timer-panel';
import { renderStatus } from '../../ui/shared/status-view';
import { messageForError, SHARE_TEXT } from '../../ui/shared/strings';
import type { ActionStack } from './action-stack';
import type { AppContext } from './context';
import type { InputStack } from './input-stack';
import type { Layout } from './layout';
import type { LibraryViews } from './library-views';
import type { MediaStack } from './media-stack';
import type { NoticeStack } from './notice-stack';

/**
 * The advanced mode (administration): start tab (share banner, scan, simulator, player, sleep timer), the
 * settings tab (status, media folders, settings GUI, kids card, backup) and the diagnostics part of the
 * history tab. The library lists are created by `createLibraryViews`.
 */
export function mountAdvancedView(
  ctx: AppContext,
  layout: Layout,
  media: MediaStack,
  input: InputStack,
  actions: ActionStack,
  libraryViews: LibraryViews,
  notices: NoticeStack,
) {
  const { config, configStore, services, logger, reportIssue, saveFile } = ctx;

  // --- start tab --------------------------------------------------------------------------------------
  // Shared links: banner + feedback line (assignment result or error).
  renderSharePanel(layout.start.shareRoot, actions.shareController);
  // A link shared to the installed app arrives as /share-target?title=&text=&url= (see manifest).
  const received = actions.shareController.consumeLocation(window.location, (url) => {
    window.history.replaceState(null, '', url);
  });
  if (!received.ok) {
    reportIssue(received.error);
    layout.showFeedback(messageForError(received.error));
  }

  // Edit mode: a scanned tag is opened for (re)programming instead of being played.
  actions.pipeline.onOutcome((outcome) => {
    if (outcome.kind !== 'edit_requested') return;
    if (outcome.mapping === null) libraryViews.openAssign(outcome.tag.tagKey);
    else libraryViews.reprogram(outcome.mapping);
  });

  const scanPanel = renderScanPanel(layout.start.scanRoot, {
    editMode: {
      isOn: () => actions.pipeline.isEditMode(),
      set: (enabled) => {
        actions.pipeline.setEditMode(enabled);
      },
    },
    nfc: input.nfc,
    qr: input.qr,
    pipeline: actions.pipeline,
    getFeatures: () => config().features,
    qrVideo: input.qrVideo,
    // "Assign now": a pending shared link is assigned directly, otherwise the assign dialog opens.
    onAssign: (tagKey) => {
      if (actions.shareController.pending() === null) {
        libraryViews.openAssign(tagKey);
        return;
      }
      void actions.shareController.assignTo(tagKey).then((assigned) => {
        if (assigned.ok) {
          layout.showFeedback(SHARE_TEXT.assigned(assigned.value.label));
          libraryViews.library.notifyChanged();
        } else {
          reportIssue(assigned.error);
          layout.showFeedback(messageForError(assigned.error));
        }
      });
    },
  });
  const simulatorDrawer = renderSimulatorDrawer(layout.start.simulatorRoot, {
    simulator: input.simulator,
    profiles: SIMULATOR_PROFILES,
  });
  const sleepPanel = renderSleepTimerPanel(layout.start.sleepRoot, {
    timer: actions.modifierController.sleepTimer,
    start: (minutes, finishTrack) =>
      actions.modifierController.startSleepTimer(minutes, finishTrack),
    getSettings: () => ({
      presetsMin: config().pwa.modifiers.sleepTimerPresetsMin,
      finishTrackDefault: config().media.sleepTimerFinishTrack,
    }),
  });
  // The mini player lives on the start tab, the folder management in the settings tab (two halves of one panel).
  const mediaPanelDeps = {
    controller: media.mediaController,
    player: media.mediaPlayer,
    video: media.video,
    getSeekStepSeconds: () => config().media.seekStepSeconds,
    // Repeat and shuffle buttons of the player store their choice as settings (so it also holds for the next tag).
    setPlayMode: {
      repeat: (mode: 'off' | 'one' | 'all') => {
        // The button is the listener's explicit choice: it wins over what the running tag asked for.
        media.mediaPlayer.setRepeatOverride(null);
        return configStore.setOverride('pwa.media.repeatMode', mode);
      },
      shuffle: (enabled: boolean) => configStore.setOverride('pwa.media.shuffle', enabled),
    },
  };
  renderMediaPanel(layout.start.mediaRoot, { ...mediaPanelDeps, part: 'player' });
  renderMediaPanel(layout.settings.mediaFoldersRoot, { ...mediaPanelDeps, part: 'folders' });

  // --- history tab (diagnostics part) ---------------------------------------------------------------------
  const diagnosticsPanel = renderDiagnosticsPanel(layout.history.diagnosticsRoot, {
    onTag: (listener) =>
      actions.pipeline.onOutcome((outcome) => {
        if ('tag' in outcome) listener(outcome.tag);
      }),
    getFlags: () => ({
      showTagInspector: config().debug.showTagInspector,
      enableLogExport: config().features.enableDiagnosticLogExport,
    }),
    log: {
      count: () => logger.getEntries().length,
      exportJson: () => logger.exportJson(),
      clear: () => {
        logger.clear();
      },
    },
    save: saveFile,
  });

  // --- settings tab -----------------------------------------------------------------------------------
  const settingsPanel = renderSettingsPanel(layout.settings.settingsRoot, {
    store: configStore,
    save: saveFile,
    readFile: (file) => file.text(),
    dialogRoot: layout.dialogRoot,
  });
  const kidsPanel = renderKidsSettingsPanel(layout.settings.kidsRoot, {
    controller: actions.parental,
    getKids: () => config().kids,
    playTime: { status: () => actions.playTime.status(), reset: () => actions.playTime.reset() },
    setKids: (key, value) => configStore.setOverride(`kids.${key}`, value),
  });
  renderBackupPanel(layout.settings.backupRoot, {
    backup: services.backup,
    health: services.health,
    save: saveFile,
    getSettings: () => config().pwa.backup,
    readFile: (file) => file.text(),
    // Imported data changes the library; a saved backup resets the reminder.
    onChanged: () => {
      libraryViews.library.notifyChanged();
    },
    onExported: () => {
      void notices.reminder.markBackedUp();
    },
  });

  const privacyPanel = renderPrivacyPanel(layout.settings.privacyRoot, {
    getSettings: () => {
      const { features, media: mediaSettings, pwa } = config();
      return {
        embeddedYouTubePlayer:
          features.enableEmbeddedYouTubePlayer || pwa.youtube.playerMode === 'embedded',
        youtubePrivacyMode: pwa.youtube.embedPrivacyMode,
        fetchTitles: mediaSettings.fetchOEmbedMetadata,
        youtubeThumbnails: pwa.covers.youtubeThumbnails && mediaSettings.fetchOEmbedMetadata,
        webhooks: features.enableWebhooks,
      };
    },
    dialogRoot: layout.dialogRoot,
    eraseAll: async () => {
      const cleared = await media.opfsCache.clear();
      if (!cleared.ok) ctx.reportIssue(cleared.error); // the database is erased anyway
      clearLanguageMirror();
      const erased = await services.erase();
      if (erased.ok) location.reload();
      return erased;
    },
  });

  return {
    /** Re-reads everything that follows the configuration (called on every config change). */
    refresh(): void {
      const snapshot = configStore.getSnapshot();
      renderStatus(layout.settings.statusRoot, snapshot, ctx.environment);
      media.mediaPlayer.notifySettingsChanged(); // repeat mode may have changed
      scanPanel.refresh(); // feature flags may have changed (QR fallback)
      void simulatorDrawer.refresh(); // simulator follows features.enableTagSimulator
      sleepPanel.refresh(); // preset buttons follow pwa.modifiers.sleepTimerPresetsMin
      kidsPanel.refresh();
      privacyPanel.refresh();
      diagnosticsPanel.refresh();
      settingsPanel.refresh();
    },
  };
}

export type AdvancedView = ReturnType<typeof mountAdvancedView>;
