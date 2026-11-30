import { spawnSync } from 'node:child_process';
import path from 'node:path';
import type { Plugin } from 'vite';

/**
 * Fuehrt den Build-Sync (scripts/sync-config-cli.ts) als Kindprozess aus. Dadurch importiert die
 * Vite-Konfiguration keinen TypeScript-Domaenencode und bleibt mit dem nativen Config-Loader kompatibel.
 */
function runSync(root: string): { ok: boolean; output: string } {
  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', path.join('scripts', 'sync-config-cli.ts')],
    { cwd: root, encoding: 'utf8' },
  );
  const output =
    `${result.stdout}${result.stderr}${result.error ? String(result.error) : ''}`.trim();
  return { ok: result.status === 0, output };
}

/**
 * Vite-Plugin: validiert config/*.json beim Start von Dev-Server/Build/Tests und bricht bei ungueltigen
 * Settingdateien sofort ab (Pflichtenheft 6.1). Im Dev-Server wird bei Aenderungen neu synchronisiert.
 */
export function configSyncPlugin(): Plugin {
  return {
    name: 'tagplay-config-sync',
    buildStart() {
      const result = runSync(process.cwd());
      if (!result.ok) {
        this.error(`Config-Sync fehlgeschlagen (config/*.json ungueltig):\n${result.output}`);
      }
    },
    configureServer(server) {
      const configDir = path.resolve(server.config.root, 'config');
      server.watcher.add(configDir);
      server.watcher.on('change', (file) => {
        if (!path.resolve(file).startsWith(configDir)) return;
        const result = runSync(server.config.root);
        if (result.ok) {
          server.config.logger.info('[config-sync] config/*.json neu synchronisiert');
          server.ws.send({ type: 'full-reload' });
        } else {
          server.config.logger.error(`[config-sync] ungueltig:\n${result.output}`);
        }
      });
    },
  };
}
