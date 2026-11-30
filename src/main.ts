import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { createConfigStore } from './domain/config/config-store';
import { TagPlayDb } from './storage/db';
import { currentEnvironment, projectConfig } from './storage/project-config';
import { DexieOverrideRepository } from './storage/settings-repository';
import { applyTheme } from './ui/shared/theme';
import { renderStatus } from './ui/shared/status-view';

async function main(): Promise<void> {
  const root = document.getElementById('app');
  if (root === null) throw new Error('#app container missing in index.html');

  const environment = currentEnvironment(import.meta.env.PROD);
  const store = await createConfigStore({
    project: projectConfig,
    environment,
    repository: new DexieOverrideRepository(new TagPlayDb()),
    // Bis zum DiagnosticLogger (P1-02) gehen Konfigurationsprobleme in die Konsole.
    onIssue: (issue) => {
      console.warn(`[config] ${issue.code}: ${String(issue.technicalDetail)}`);
    },
  });

  const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');
  const refresh = (): void => {
    const snapshot = store.getSnapshot();
    applyTheme(document.documentElement, snapshot.effective, colorScheme.matches);
    renderStatus(root, snapshot, environment);
  };

  store.subscribe(refresh); // Live-Update ohne Neustart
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
