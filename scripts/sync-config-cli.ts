import { syncConfig } from './sync-config';

const result = syncConfig();
if (result.ok) {
  console.warn(
    `[config-sync] OK${result.written ? ' (src/generated/project-config.json aktualisiert)' : ''}`,
  );
} else {
  console.error('[config-sync] FEHLER - ungueltige Konfiguration:');
  for (const error of result.errors) console.error(`  - ${error}`);
  process.exitCode = 1;
}
