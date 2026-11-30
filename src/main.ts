import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { detectBrowserCapabilities } from './adapters/browser-capabilities';
import { createCamera } from './adapters/camera';
import type { VideoLike } from './adapters/camera';
import { saveTextFile } from './adapters/file-saver';
import type { SaveFileEnv } from './adapters/file-saver';
import type { DirectoryPicker } from './adapters/fsa-adapter';
import { createToneSynth } from './adapters/feedback-sound';
import type { AudioContextLike } from './adapters/feedback-sound';
import { MediaPlayer } from './adapters/media-player';
import { MediaSessionAdapter } from './adapters/media-session-adapter';
import type { MediaSessionLike } from './adapters/media-session-adapter';
import { OpfsCache } from './adapters/opfs-cache';
import { Pbkdf2PinHasher } from './adapters/pin-hasher';
import type { CryptoLike } from './adapters/pin-hasher';
import { QrBarcodeAdapter } from './adapters/qr-barcode-adapter';
import { SIMULATOR_PROFILES, TagSimulatorAdapter } from './adapters/tag-simulator-adapter';
import { WebNfcAdapter } from './adapters/web-nfc-adapter';
import { LibraryController } from './app/library-controller';
import { MediaController } from './app/media-controller';
import { ModifierController } from './app/modifier-controller';
import { ParentalController } from './app/parental-controller';
import { ShareController, actionFromShare } from './app/share-controller';
import { YouTubeController } from './app/youtube-controller';
import { ActionExecutorRegistry } from './domain/actions/registry';
import type { TagAction } from './domain/actions/tag-action';
import type { TagMapping } from './domain/backup/types';
import { createConfigStore } from './domain/config/config-store';
import type { ConfigStore } from './domain/config/config-store';
import { DEFAULT_LOG_CAPACITY, DiagnosticLogger } from './domain/diagnostics/logger';
import { ParentalGate } from './domain/parental/gate';
import { parseYouTubeUrl } from './domain/youtube/url-parser';
import { ScanPipeline } from './domain/scan/pipeline';
import { TagPlayDb } from './storage/db';
import { currentEnvironment, projectConfig } from './storage/project-config';
import { DexieOverrideRepository } from './storage/settings-repository';
import { createStorageServices } from './storage/services';
import { openAssignDialog } from './ui/advanced/assign-dialog';
import { renderDiagnosticsPanel } from './ui/advanced/diagnostics-panel';
import { renderHistoryPanel } from './ui/advanced/history-panel';
import { renderKidsSettingsPanel } from './ui/advanced/kids-settings-panel';
import { renderLibraryPanel } from './ui/advanced/library-panel';
import { renderRecentPanel } from './ui/advanced/recent-panel';
import { renderSettingsPanel } from './ui/advanced/settings-panel';
import { renderTabShell } from './ui/advanced/tab-shell';
import { renderBackupPanel } from './ui/shared/backup-panel';
import { renderMediaPanel } from './ui/shared/media-panel';
import { renderScanPanel } from './ui/shared/scan-panel';
import { renderSharePanel } from './ui/shared/share-panel';
import { renderSimulatorDrawer } from './ui/shared/simulator-drawer';
import { renderSleepTimerPanel } from './ui/shared/sleep-timer-panel';
import { renderStatus } from './ui/shared/status-view';
import { messageForError, SHARE_TEXT } from './ui/shared/strings';
import { applyTheme } from './ui/shared/theme';
import { renderYouTubeCard } from './ui/shared/youtube-card';
import { openParentalGateDialog } from './ui/simple/parental-gate-dialog';
import { ScanFeedback } from './ui/simple/scan-feedback';
import { renderSimpleView } from './ui/simple/simple-view';

/** MIME type of the JSON v1 backup file. */
const BACKUP_MIME_TYPE = 'application/json';
const BYTES_PER_MB = 1024 * 1024;

/**
 * Application entry point: wires configuration, persistence, tag input, media playback, diagnostics and
 * the kids view (simple mode) and the four-tab administration (advanced mode).
 */
async function main(): Promise<void> {
  const root = document.getElementById('app');
  if (root === null) throw new Error('#app container missing in index.html');

  const environment = currentEnvironment(import.meta.env.PROD);
  // Log level and ring-buffer size come from the config; defaults apply until the store exists.
  let store: ConfigStore | null = null;
  const logger = new DiagnosticLogger({
    getLevel: () => store?.getSnapshot().effective.debug.logLevel ?? 'warn',
    getCapacity: () =>
      store?.getSnapshot().effective.pwa.diagnostics.logBufferSize ?? DEFAULT_LOG_CAPACITY,
  });

  const db = new TagPlayDb();
  store = await createConfigStore({
    project: projectConfig,
    environment,
    repository: new DexieOverrideRepository(db),
    onIssue: (issue) => {
      logger.logError(issue);
    },
  });
  const configStore = store;
  const config = () => configStore.getSnapshot().effective;
  const reportIssue = (issue: Parameters<DiagnosticLogger['logError']>[0]): void => {
    logger.logError(issue);
  };

  const services = createStorageServices({
    db,
    store: configStore,
    logger,
    appVersion: __APP_VERSION__,
    storageManager: navigator.storage,
  });

  // Protect local data against browser eviction (honours pwa.storage.requestPersistentStorage).
  void services.health.ensurePersistence().then((result) => {
    if (!result.ok) logger.logError(result.error);
  });

  // --- media: folders (File System Access), OPFS cache, player, media session -----------------------
  // One <video> element plays both audio and video; the media panel shows it only for video tracks.
  const video = document.createElement('video');
  video.setAttribute('playsinline', '');
  let player: MediaPlayer | null = null;
  const opfsCache = new OpfsCache({
    getRoot:
      typeof navigator.storage.getDirectory === 'function'
        ? () => navigator.storage.getDirectory()
        : undefined,
    getSettings: () => ({
      enabled: config().pwa.media.opfsCacheEnabled,
      maxFileBytes: config().pwa.media.opfsCacheMaxFileMb * BYTES_PER_MB,
      totalLimitBytes: config().storage.pwaOpfsCacheLimitMb * BYTES_PER_MB,
    }),
  });
  const mediaController = new MediaController({
    roots: services.mediaHandles,
    mappings: services.mappings,
    createPlayer: ({ onPosition }) => {
      player = new MediaPlayer({
        element: video,
        url: URL,
        getSettings: () => ({
          seekStepSeconds: config().media.seekStepSeconds,
          resumeSaveIntervalSec: config().media.resumeSaveIntervalSec,
          maxVolumePercent: config().kids.maxVolumePercent,
        }),
        onPosition,
        onIssue: reportIssue,
      });
      return player;
    },
    // `showDirectoryPicker` is Chromium-only; the controller hides the feature without it.
    picker: (
      window as unknown as { showDirectoryPicker?: DirectoryPicker }
    ).showDirectoryPicker?.bind(window),
    cache: opfsCache,
    getSettings: () => config().pwa.media,
    now: () => new Date(),
    random: () => Math.random(),
    onIssue: reportIssue,
  });
  // The controller creates the player in its constructor; TypeScript cannot see that assignment.
  const mediaPlayer = player as MediaPlayer | null;
  if (mediaPlayer === null) throw new Error('media player was not created');

  const mediaSession = new MediaSessionAdapter({
    mediaSession: (navigator as unknown as { mediaSession?: MediaSessionLike }).mediaSession,
    createMetadata:
      typeof MediaMetadata === 'function' ? (init) => new MediaMetadata(init) : undefined,
    getSettings: () => ({
      seekStepSeconds: config().media.seekStepSeconds,
      positionStateMinDurationSec: config().pwa.media.positionStateMinDurationSec,
    }),
    onIssue: reportIssue,
  });
  mediaSession.attach({
    subscribe: (listener) => mediaPlayer.subscribe(listener),
    play: () => mediaPlayer.play(),
    pause: () => mediaPlayer.pause(),
    stop: () => {
      mediaPlayer.stop();
    },
    next: () => mediaPlayer.next(),
    previous: () => mediaPlayer.previous(),
    seekBy: (seconds) => {
      mediaPlayer.seekBy(seconds);
    },
    seekTo: (ms) => {
      mediaPlayer.seekTo(ms);
    },
  });

  // --- tag input: Web NFC, QR fallback, developer simulator -> one pipeline -------------------------
  const capabilities = detectBrowserCapabilities(window);
  const nfc = new WebNfcAdapter({
    createReader: capabilities.createNdefReader,
    isSecureContext: capabilities.isSecureContext,
    onIssue: reportIssue,
  });
  const qrVideo = document.createElement('video');
  qrVideo.setAttribute('playsinline', ''); // keep the preview inline on iOS-like browsers
  qrVideo.muted = true;
  const qr = new QrBarcodeAdapter({
    createDetector: capabilities.createBarcodeDetector,
    camera: capabilities.hasCamera
      ? createCamera(qrVideo as unknown as VideoLike, navigator.mediaDevices)
      : undefined,
    getSettings: () => config().pwa.input,
    // Only the length is logged: a foreign QR code may contain personal data.
    onIgnored: (raw) => {
      logger.debug('Ignored a QR code that is not a TagPlay tag', { length: raw.length });
    },
    onIssue: reportIssue,
  });
  const simulator = new TagSimulatorAdapter({
    getSettings: () => ({
      enabled: config().features.enableTagSimulator,
      removeDelayMs: config().pwa.input.simulatorRemoveDelayMs,
      doubleTapGapMs: config().pwa.input.simulatorDoubleTapGapMs,
    }),
    onIssue: reportIssue,
  });

  // YouTube cards, modification cards (sleep timer, playback control, admin mode) and shared links.
  const youtubeController = new YouTubeController({
    mappings: services.mappings,
    playback: mediaController,
    getSettings: () => {
      const { ui, kids, media, features, pwa } = config();
      return { ui, kids, media, features, pwa: { youtube: pwa.youtube } };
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
      const { features, media, ui } = config();
      return { features, media, ui };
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

  // One registry for every action type: local media, YouTube and the modification cards.
  const registry = new ActionExecutorRegistry(logger);
  for (const registered of [
    mediaController.registerExecutors(registry),
    youtubeController.registerExecutors(registry),
    modifierController.registerExecutors(registry),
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
  pipeline.attach(nfc);
  pipeline.attach(qr);
  pipeline.attach(simulator);

  // --- layout -----------------------------------------------------------------------------------------
  // The status card is re-rendered on every config change; the panels keep their own state.
  const statusRoot = document.createElement('div');
  // Two exclusive views: the kids mode (simple) and the administration (advanced). The YouTube card is
  // shared, because a quick tile may open it in the kids mode as well.
  const youtubeRoot = document.createElement('div');
  youtubeRoot.className = 'mx-auto max-w-md px-4';
  const simpleRoot = document.createElement('div');
  const advancedRoot = document.createElement('div');
  const gateRoot = document.createElement('div');
  root.append(youtubeRoot, simpleRoot, advancedRoot, gateRoot);

  // Advanced mode: four tabs (Start & Scan, Library, History & Diagnostics, Settings & Data).
  const libraryRefreshers: Array<() => Promise<void> | void> = [];
  const tabs = renderTabShell(advancedRoot, {
    storage: (() => {
      try {
        return window.localStorage;
      } catch {
        return undefined; // blocked storage: the first tab is shown after every start
      }
    })(),
    onSelect: () => {
      for (const refreshTab of libraryRefreshers) void refreshTab();
    },
  });

  const shareRoot = document.createElement('div');
  const scanRoot = document.createElement('div');
  const kidsRoot = document.createElement('div');
  const mediaRoot = document.createElement('div');
  const mediaFoldersRoot = document.createElement('div');
  const sleepRoot = document.createElement('div');
  const recentRoot = document.createElement('div');
  const libraryRoot = document.createElement('div');
  const historyRoot = document.createElement('div');
  const diagnosticsRoot = document.createElement('div');
  const settingsRoot = document.createElement('div');
  const simulatorRoot = document.createElement('div');
  const backupRoot = document.createElement('div');
  tabs.panels.start.append(shareRoot, scanRoot, simulatorRoot, recentRoot, mediaRoot, sleepRoot);
  tabs.panels.library.append(libraryRoot);
  tabs.panels.history.append(historyRoot, diagnosticsRoot);
  tabs.panels.settings.append(statusRoot, mediaFoldersRoot, settingsRoot, kidsRoot, backupRoot);

  // Shared links: banner + feedback line (assignment result or error).
  renderSharePanel(shareRoot, shareController);
  const shareFeedback = document.createElement('p');
  shareFeedback.setAttribute('role', 'status');
  shareFeedback.className = 'text-sm font-medium';
  shareRoot.append(shareFeedback);
  const showShareFeedback = (text: string): void => {
    shareFeedback.textContent = text;
  };
  // A link shared to the installed app arrives as /share-target?title=&text=&url= (see manifest).
  const received = shareController.consumeLocation(window.location, (url) => {
    window.history.replaceState(null, '', url);
  });
  if (!received.ok) {
    reportIssue(received.error);
    showShareFeedback(messageForError(received.error));
  }

  const scanPanel = renderScanPanel(scanRoot, {
    nfc,
    qr,
    pipeline,
    getFeatures: () => config().features,
    qrVideo,
    // "Assign now": a pending shared link is assigned directly, otherwise the assign dialog opens.
    onAssign: (tagKey) => {
      if (shareController.pending() === null) {
        openAssign(tagKey);
        return;
      }
      void shareController.assignTo(tagKey).then((assigned) => {
        if (assigned.ok) {
          showShareFeedback(SHARE_TEXT.assigned(assigned.value.label));
          library.notifyChanged();
        } else {
          reportIssue(assigned.error);
          showShareFeedback(messageForError(assigned.error));
        }
      });
    },
  });
  renderYouTubeCard(youtubeRoot, youtubeController);
  const sleepPanel = renderSleepTimerPanel(sleepRoot, {
    timer: modifierController.sleepTimer,
    start: (minutes, finishTrack) => modifierController.startSleepTimer(minutes, finishTrack),
    getSettings: () => ({
      presetsMin: config().pwa.modifiers.sleepTimerPresetsMin,
      finishTrackDefault: config().media.sleepTimerFinishTrack,
    }),
  });
  // The mini player lives on the start tab, the folder management in the settings tab (two halves of one panel).
  const mediaPanelDeps = {
    controller: mediaController,
    player: mediaPlayer,
    video,
    getSeekStepSeconds: () => config().media.seekStepSeconds,
  };
  renderMediaPanel(mediaRoot, { ...mediaPanelDeps, part: 'player' });
  renderMediaPanel(mediaFoldersRoot, { ...mediaPanelDeps, part: 'folders' });
  const simulatorDrawer = renderSimulatorDrawer(simulatorRoot, {
    simulator,
    profiles: SIMULATOR_PROFILES,
  });

  // --- library, history, assignment ----------------------------------------------------------------
  const library = new LibraryController({
    mappings: services.mappings,
    history: services.history,
    run: (action: TagAction, context) => registry.execute(action, context),
  });
  const dialogRoot = document.createElement('div');
  root.append(dialogRoot);

  const youtubeAction = (url: string) => {
    const parsed = parseYouTubeUrl(url, config().nfcProfiles.allowedUrlSchemes);
    return parsed.ok
      ? { ok: true as const, value: actionFromShare({ title: '', parsed: parsed.value }) }
      : parsed;
  };
  /** Opens the assign dialog for a tag (new assignment) or an existing mapping (re-link a moved file). */
  const openAssign = (tagKey: string, existing?: TagMapping): void => {
    openAssignDialog(dialogRoot, {
      mode: existing ? 'relink' : 'assign',
      tagKey,
      currentLabel: existing?.label,
      browse: () => mediaController.browse(),
      fileAction: (path, kind) => mediaController.fileAction(path, kind),
      folderAction: (path) => mediaController.folderAction(path),
      youtubeAction,
      defaultSleepMinutes: config().media.defaultSleepTimerMin,
      submit: async (action, label) => {
        if (existing) {
          const updated = await library.relink(existing.id, action);
          return updated.ok
            ? { ok: true as const, value: { label: updated.value.label } }
            : updated;
        }
        const created = await library.assign(tagKey, action, { label });
        return created.ok ? { ok: true as const, value: { label: created.value.label } } : created;
      },
      onDone: (message) => {
        showShareFeedback(message);
      },
    });
  };
  const relink = (mapping: TagMapping): void => {
    openAssign(mapping.tagKey, mapping);
  };

  const libraryPanel = renderLibraryPanel(libraryRoot, {
    load: () => library.load(),
    play: (mapping) => library.play(mapping),
    edit: (id, patch) => library.edit(id, patch),
    remove: (id) => library.remove(id),
    relink,
    dialogRoot,
  });
  const historyPanel = renderHistoryPanel(historyRoot, {
    list: (options) => library.history(options),
    count: () => library.historyCount(),
    clear: () => library.clearHistory(),
    findMapping: async (id) => {
      const found = await services.mappings.get(id);
      return found.ok ? found.value : null;
    },
    isBroken: (id) => brokenIds.has(id),
    relink,
    getPageSize: () => config().pwa.history.pageSize,
    dialogRoot,
  });
  const recentPanel = renderRecentPanel(recentRoot, {
    recent: async (limit) => {
      const rows = await services.history.list({ limit: limit * 6 });
      const loaded = await library.load();
      if (!rows.ok || !loaded.ok) return [];
      const byId = new Map(loaded.value.mappings.map((m) => [m.id, m]));
      const seen = new Set<string>();
      const result: TagMapping[] = [];
      for (const row of rows.value) {
        const mapping = row.mappingId === null ? undefined : byId.get(row.mappingId);
        if (mapping === undefined || seen.has(mapping.id) || !mapping.enabled) continue;
        seen.add(mapping.id);
        result.push(mapping);
        if (result.length >= limit) break;
      }
      return result;
    },
    play: (mapping) => library.play(mapping),
  });
  let brokenIds = new Set<string>();
  // Refreshes are coalesced: scans and edits that arrive while a refresh runs cause exactly one more run
  // afterwards (not one per event), and nothing runs in the kids view where these panels are hidden.
  let libraryRefreshRunning = false;
  let libraryRefreshPending = false;
  const refreshLibraryViews = async (): Promise<void> => {
    if (config().ui.mode === 'simple') return; // refreshed when the advanced mode opens (see refresh())
    if (libraryRefreshRunning) {
      libraryRefreshPending = true;
      return;
    }
    libraryRefreshRunning = true;
    try {
      do {
        libraryRefreshPending = false;
        const loaded = await library.load();
        if (loaded.ok) brokenIds = loaded.value.brokenIds;
        await Promise.all([libraryPanel.refresh(), historyPanel.refresh(), recentPanel.refresh()]);
      } while (libraryRefreshPending);
    } finally {
      libraryRefreshRunning = false;
    }
  };
  let previousMode = config().ui.mode;
  library.subscribe(() => {
    void refreshLibraryViews();
  });
  libraryRefreshers.push(refreshLibraryViews);
  // New scans change the history, the recent list and the broken-link flags.
  pipeline.onOutcome((outcome) => {
    if (outcome.kind !== 'tag_lost' && outcome.kind !== 'ignored') void refreshLibraryViews();
  });

  const diagnosticsPanel = renderDiagnosticsPanel(diagnosticsRoot, {
    onTag: (listener) =>
      pipeline.onOutcome((outcome) => {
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
    save: (file) => saveTextFile(file.fileName, file.content, BACKUP_MIME_TYPE, saveEnv),
  });
  const settingsPanel = renderSettingsPanel(settingsRoot, {
    store: configStore,
    save: (file) => saveTextFile(file.fileName, file.content, BACKUP_MIME_TYPE, saveEnv),
    readFile: (file) => file.text(),
    dialogRoot,
  });

  const kidsPanel = renderKidsSettingsPanel(kidsRoot, {
    controller: parental,
    getKids: () => config().kids,
    setKids: (key, value) => configStore.setOverride(`kids.${key}`, value),
  });

  // Kids mode: quick tiles run through the same registry as scanned tags.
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
  const simpleVideoSlot = document.createElement('div');
  const simpleView = renderSimpleView(simpleRoot, {
    player: mediaPlayer,
    mappings: services.mappings,
    runTile: (mapping) =>
      registry.execute(mapping.action, { tagKey: mapping.tagKey, triggeredBy: 'quick_tile' }),
    nfc,
    onOutcome: (listener) => pipeline.onOutcome(listener),
    feedback,
    getSettings: () => ({
      showTrackTitles: config().ui.simple.showTrackTitles,
      gridColumns: config().ui.simple.gridColumns,
      allowQuickTilesWithoutTag: config().kids.allowQuickTilesWithoutTag,
      lockButtonsMode: config().kids.lockButtonsMode,
      blockExternalLinks: config().kids.blockExternalLinks,
      maxTiles: config().pwa.simple.maxTiles,
      feedbackDurationMs: config().pwa.simple.feedbackDurationMs,
    }),
    videoSlot: simpleVideoSlot,
    onParentRequest: () => {
      // Remembered unlock or no gate: open directly; otherwise ask.
      if (!parental.needsChallenge()) {
        void parental.openAdvanced().then((opened) => {
          if (!opened.ok) reportIssue(opened.error);
        });
        return;
      }
      openParentalGateDialog(gateRoot, {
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
  // The single <video> element lives in the media panel (advanced) or in the kids view, depending on the mode.
  const videoHome = { parent: video.parentElement, next: video.nextSibling };

  const saveEnv: SaveFileEnv = {
    // `showSaveFilePicker` exists on Chromium only; the saver falls back to a download link otherwise.
    showSaveFilePicker: (
      window as unknown as { showSaveFilePicker?: SaveFileEnv['showSaveFilePicker'] }
    ).showSaveFilePicker?.bind(window),
    document,
    url: URL,
  };
  renderBackupPanel(backupRoot, {
    backup: services.backup,
    health: services.health,
    save: (file) => saveTextFile(file.fileName, file.content, BACKUP_MIME_TYPE, saveEnv),
    getSettings: () => config().pwa.backup,
    readFile: (file) => file.text(),
  });

  const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');
  const refresh = (): void => {
    const snapshot = configStore.getSnapshot();
    applyTheme(document.documentElement, snapshot.effective, colorScheme.matches);
    renderStatus(statusRoot, snapshot, environment);
    scanPanel.refresh(); // feature flags may have changed (QR fallback)
    void simulatorDrawer.refresh(); // simulator follows features.enableTagSimulator
    mediaPlayer.applyVolume(); // kids.maxVolumePercent applies to the running playback at once
    sleepPanel.refresh(); // preset buttons follow pwa.modifiers.sleepTimerPresetsMin
    kidsPanel.refresh();
    diagnosticsPanel.refresh();
    settingsPanel.refresh();
    const simple = snapshot.effective.ui.mode === 'simple';
    if (previousMode === 'simple' && !simple) void refreshLibraryViews(); // panels were skipped meanwhile
    previousMode = snapshot.effective.ui.mode;
    simpleRoot.hidden = !simple;
    advancedRoot.hidden = simple;
    if (simple) {
      if (video.parentElement !== simpleVideoSlot) simpleVideoSlot.append(video);
    } else if (videoHome.parent !== null && video.parentElement !== videoHome.parent) {
      videoHome.parent.insertBefore(video, videoHome.next);
    }
    void simpleView.refresh(); // tiles and the crawler mode follow the settings
  };
  configStore.subscribe(refresh); // live update without a restart
  colorScheme.addEventListener('change', refresh);
  refresh();

  registerSW({
    immediate: true,
    onRegisterError: (error) => {
      console.error('[pwa] Service worker registration failed', error);
    },
  });
}

main().catch((error: unknown) => {
  console.error('[app] Startup failed', error);
  document.body.textContent = 'TagPlay konnte nicht gestartet werden.';
});
