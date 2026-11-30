import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { detectBrowserCapabilities } from './adapters/browser-capabilities';
import { createCamera } from './adapters/camera';
import type { VideoLike } from './adapters/camera';
import { saveTextFile } from './adapters/file-saver';
import type { SaveFileEnv } from './adapters/file-saver';
import { QrBarcodeAdapter } from './adapters/qr-barcode-adapter';
import { SIMULATOR_PROFILES, TagSimulatorAdapter } from './adapters/tag-simulator-adapter';
import { WebNfcAdapter } from './adapters/web-nfc-adapter';
import { ActionExecutorRegistry } from './domain/actions/registry';
import { createConfigStore } from './domain/config/config-store';
import type { ConfigStore } from './domain/config/config-store';
import { DEFAULT_LOG_CAPACITY, DiagnosticLogger } from './domain/diagnostics/logger';
import { ok } from './domain/result';
import { ScanPipeline } from './domain/scan/pipeline';
import { TagPlayDb } from './storage/db';
import { currentEnvironment, projectConfig } from './storage/project-config';
import { DexieOverrideRepository } from './storage/settings-repository';
import { createStorageServices } from './storage/services';
import { renderBackupPanel } from './ui/shared/backup-panel';
import { renderScanPanel } from './ui/shared/scan-panel';
import { renderSimulatorDrawer } from './ui/shared/simulator-drawer';
import { renderStatus } from './ui/shared/status-view';
import { applyTheme } from './ui/shared/theme';

/** MIME type of the JSON v1 backup file. */
const BACKUP_MIME_TYPE = 'application/json';

/**
 * Application entry point: wires configuration, persistence, tag input, diagnostics and the (temporary)
 * shell UI. The real simple/advanced UIs replace the shell in P1-07/P1-08; the wiring stays the same.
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

  // Executors are registered by the media/YouTube tasks (P1-05/P1-06); until then known tags report
  // "action not available yet". Playback control is a placeholder until the player exists (P1-05).
  const registry = new ActionExecutorRegistry(logger);
  const pipeline = new ScanPipeline({
    getProfiles: () => config().nfcProfiles,
    getSettings: () => config().nfc,
    mappings: services.mappings,
    history: services.history,
    executor: registry,
    playback: {
      togglePause: () => Promise.resolve(ok(undefined)),
      pause: () => Promise.resolve(ok(undefined)),
    },
    nowMs: () => performance.now(),
    onIssue: reportIssue,
  });
  pipeline.attach(nfc);
  pipeline.attach(qr);
  pipeline.attach(simulator);

  // --- layout -----------------------------------------------------------------------------------------
  // The status card is re-rendered on every config change; the panels keep their own state.
  const statusRoot = document.createElement('div');
  const panelsRoot = document.createElement('div');
  panelsRoot.className = 'mx-auto flex max-w-md flex-col gap-6 px-6 pb-10';
  root.append(statusRoot, panelsRoot);

  const scanRoot = document.createElement('div');
  const simulatorRoot = document.createElement('div');
  const backupRoot = document.createElement('div');
  panelsRoot.append(scanRoot, simulatorRoot, backupRoot);

  const scanPanel = renderScanPanel(scanRoot, {
    nfc,
    qr,
    pipeline,
    getFeatures: () => config().features,
    qrVideo,
  });
  const simulatorDrawer = renderSimulatorDrawer(simulatorRoot, {
    simulator,
    profiles: SIMULATOR_PROFILES,
  });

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
