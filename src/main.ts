import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { createConfigStore } from './domain/config/config-store';
import type { ConfigStore } from './domain/config/config-store';
import { DEFAULT_LOG_CAPACITY, DiagnosticLogger } from './domain/diagnostics/logger';
import { TagPlayDb } from './storage/db';
import { currentEnvironment, projectConfig } from './storage/project-config';
import { DexieOverrideRepository } from './storage/settings-repository';
import { applyTheme } from './ui/shared/theme';
import { renderStatus } from './ui/shared/status-view';

async function main(): Promise<void> {
  const root = document.getElementById('app');
  if (root === null) throw new Error('#app container missing in index.html');

  const environment = currentEnvironment(import.meta.env.PROD);
  // Die Log-Stufe stammt aus der Config (debug.logLevel); bis der Store existiert gilt der Standard.
  let store: ConfigStore | null = null;
  const logger = new DiagnosticLogger({
    getLevel: () => store?.getSnapshot().effective.debug.logLevel ?? 'warn',
    // Ring-buffer size comes from config (pwa.diagnostics.logBufferSize); default until the store exists.
    getCapacity: () =>
      store?.getSnapshot().effective.pwa.diagnostics.logBufferSize ?? DEFAULT_LOG_CAPACITY,
  });
  store = await createConfigStore({
    project: projectConfig,
    environment,
    repository: new DexieOverrideRepository(new TagPlayDb()),
    onIssue: (issue) => {
      logger.logError(issue);
    },
  });
  const configStore = store;

  const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');
  const refresh = (): void => {
    const snapshot = configStore.getSnapshot();
    applyTheme(document.documentElement, snapshot.effective, colorScheme.matches);
    renderStatus(root, snapshot, environment);
  };

  configStore.subscribe(refresh); // Live-Update ohne Neustart
  colorScheme.addEventListener('change', refresh);
  refresh();

  registerSW({
    immediate: true,
    onRegisterError: (error) => {
      console.error('[pwa] Service-Worker-Registrierung fehlgeschlagen', error);
    },
  });
}

main().catch((error: unknown) => {
  console.error('[app] Start fehlgeschlagen', error);
  document.body.textContent = 'TagPlay konnte nicht gestartet werden.';
});
