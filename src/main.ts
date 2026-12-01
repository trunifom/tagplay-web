import './styles.css';
import './ui/shared/language-boot';
import { registerSW } from 'virtual:pwa-register';
import { saveTextFile } from './adapters/file-saver';
import type { SaveFileEnv } from './adapters/file-saver';
import { createActionStack } from './app/composition/action-stack';
import { mountAdvancedView } from './app/composition/advanced-view';
import type { AppContext } from './app/composition/context';
import { createCoverStack } from './app/composition/cover-stack';
import { createInputStack } from './app/composition/input-stack';
import { mountKidsView } from './app/composition/kids-view';
import { createLayout } from './app/composition/layout';
import { createLibraryViews } from './app/composition/library-views';
import { createMediaStack } from './app/composition/media-stack';
import { createNoticeStack } from './app/composition/notice-stack';
import { createConfigStore } from './domain/config/config-store';
import type { ConfigStore } from './domain/config/config-store';
import { DEFAULT_LOG_CAPACITY, DiagnosticLogger } from './domain/diagnostics/logger';
import { TagPlayDb } from './storage/db';
import { currentEnvironment, projectConfig } from './storage/project-config';
import { DexieOverrideRepository } from './storage/settings-repository';
import { createStorageServices } from './storage/services';
import { startLanguageSync } from './ui/shared/language-sync';
import { applyTheme } from './ui/shared/theme';
import { renderYouTubeCard } from './ui/shared/youtube-card';

/** MIME type of saved text files (JSON backup, settings profile, diagnostic log). */
const SAVE_MIME_TYPE = 'application/json';

/**
 * Builds the application context: live configuration (3 levels), logging, persistence and file saving.
 * Everything else is created by the composition modules in src/app/composition.
 */
async function createContext(root: HTMLElement): Promise<AppContext> {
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

  const saveEnv: SaveFileEnv = {
    // `showSaveFilePicker` exists on Chromium only; the saver falls back to a download link otherwise.
    showSaveFilePicker: (
      window as unknown as { showSaveFilePicker?: SaveFileEnv['showSaveFilePicker'] }
    ).showSaveFilePicker?.bind(window),
    document,
    url: URL,
  };

  return {
    root,
    environment,
    configStore,
    config: () => configStore.getSnapshot().effective,
    logger,
    reportIssue: (issue) => {
      logger.logError(issue);
    },
    services,
    saveFile: (file) => saveTextFile(file.fileName, file.content, SAVE_MIME_TYPE, saveEnv),
  };
}

/**
 * Application entry point: creates the context and the stacks (media, input, actions), mounts the two views
 * (kids = simple, administration = advanced) and keeps them in step with the live configuration.
 */
async function main(): Promise<void> {
  const root = document.getElementById('app');
  if (root === null) throw new Error('#app container missing in index.html');

  const ctx = await createContext(root);
  startLanguageSync({
    getSetting: () => ctx.config().pwa.language,
    subscribe: (listener) => ctx.configStore.subscribe(listener),
    doc: document,
    languages: navigator.languages,
    reload: () => {
      location.reload();
    },
  });
  const media = createMediaStack(ctx);
  const input = createInputStack(ctx);
  const actions = createActionStack(ctx, media, input);
  await actions.playTime.init();
  const layout = createLayout(ctx);

  renderYouTubeCard(layout.youtubeRoot, actions.youtubeController);
  const covers = createCoverStack(ctx, media);
  const libraryViews = createLibraryViews(ctx, layout, media, actions, covers);
  const notices = createNoticeStack(ctx, layout, media, actions);
  const advanced = mountAdvancedView(ctx, layout, media, input, actions, libraryViews, notices);
  // The kids view must be mounted after the advanced one: it remembers where the video element lives there.
  const kids = mountKidsView(ctx, layout, media, input, actions, covers);

  const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');
  let previousMode = ctx.config().ui.mode;
  const refresh = (): void => {
    const config = ctx.config();
    applyTheme(document.documentElement, config, colorScheme.matches);
    media.mediaPlayer.applyVolume(); // kids.maxVolumePercent applies to the running playback at once
    advanced.refresh();

    const simple = config.ui.mode === 'simple';
    if (previousMode === 'simple' && !simple) void libraryViews.refresh(); // panels were skipped meanwhile
    if (previousMode !== 'simple' && simple) {
      // Entering the kids mode: whatever the adult left open must not stay reachable. The YouTube card (an embedded
      // player or an app link would get around `kids.blockExternalLinks`) and the administration dialogs (assign,
      // relink, import, ...) go away; the parental gate and the webhook question live in other containers.
      actions.youtubeController.dismiss();
      actions.pipeline.setEditMode(false); // a child's scan must never open an edit dialog
      layout.dialogRoot.replaceChildren();
    }
    previousMode = config.ui.mode;
    layout.advancedRoot.hidden = simple;
    kids.show(simple);
    void kids.refresh();
  };
  ctx.configStore.subscribe(refresh); // live update without a restart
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
  document.body.textContent = 'TagPlay konnte nicht gestartet werden. / TagPlay could not start.';
});
