import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { saveTextFile } from './adapters/file-saver';
import type { SaveFileEnv } from './adapters/file-saver';
import { createConfigStore } from './domain/config/config-store';
import type { ConfigStore } from './domain/config/config-store';
import { DEFAULT_LOG_CAPACITY, DiagnosticLogger } from './domain/diagnostics/logger';
import { TagPlayDb } from './storage/db';
import { currentEnvironment, projectConfig } from './storage/project-config';
import { DexieOverrideRepository } from './storage/settings-repository';
import { createStorageServices } from './storage/services';
import { renderBackupPanel } from './ui/shared/backup-panel';
import { renderStatus } from './ui/shared/status-view';
import { applyTheme } from './ui/shared/theme';

/** MIME type of the JSON v1 backup file. */
const BACKUP_MIME_TYPE = 'application/json';

/**
 * Application entry point: wires configuration, persistence, diagnostics and the (temporary) shell UI.
 * The real simple/advanced UIs replace the shell in P1-07/P1-08; the wiring below stays the same.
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

  // Layout: the status card is re-rendered on every config change, the backup panel keeps its own state.
  const statusRoot = document.createElement('div');
  const panelRoot = document.createElement('div');
  panelRoot.className = 'mx-auto max-w-md px-6 pb-10';
  root.append(statusRoot, panelRoot);

  const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');
  const refresh = (): void => {
    const snapshot = configStore.getSnapshot();
    applyTheme(document.documentElement, snapshot.effective, colorScheme.matches);
    renderStatus(statusRoot, snapshot, environment);
  };
  configStore.subscribe(refresh); // live update without a restart
  colorScheme.addEventListener('change', refresh);
  refresh();

  const saveEnv: SaveFileEnv = {
    // `showSaveFilePicker` exists on Chromium only; the saver falls back to a download link otherwise.
    showSaveFilePicker: (
      window as unknown as { showSaveFilePicker?: SaveFileEnv['showSaveFilePicker'] }
    ).showSaveFilePicker?.bind(window),
    document,
    url: URL,
  };
  renderBackupPanel(panelRoot, {
    backup: services.backup,
    health: services.health,
    save: (file) => saveTextFile(file.fileName, file.content, BACKUP_MIME_TYPE, saveEnv),
    getSettings: () => configStore.getSnapshot().effective.pwa.backup,
    readFile: (file) => file.text(),
  });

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
