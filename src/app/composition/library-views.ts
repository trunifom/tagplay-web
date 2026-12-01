import type { TagAction } from '../../domain/actions/tag-action';
import type { TagMapping } from '../../domain/backup/types';
import { parseYouTubeUrl } from '../../domain/youtube/url-parser';
import { openAssignDialog } from '../../ui/advanced/assign-dialog';
import type { AssignDialogHandle } from '../../ui/advanced/assign-dialog';
import type { GeneralPlayback } from '../../ui/advanced/playback-options';
import { actionSummary } from '../../domain/library/filter';
import { renderHistoryPanel } from '../../ui/advanced/history-panel';
import { renderLibraryPanel } from '../../ui/advanced/library-panel';
import { renderRecentPanel } from '../../ui/advanced/recent-panel';
import { LibraryController } from '../library-controller';
import { actionFromShare } from '../share-controller';
import type { ActionStack } from './action-stack';
import type { AppContext } from './context';
import type { Layout } from './layout';
import type { CoverStack } from './cover-stack';
import type { MediaStack } from './media-stack';

/**
 * The library side of the advanced mode: the LibraryController, the assign dialog (new tag / re-link) and the
 * three lists that depend on the mappings and the scan history (library, history, "recently used").
 */
export function createLibraryViews(
  ctx: AppContext,
  layout: Layout,
  media: MediaStack,
  actions: ActionStack,
  covers: CoverStack,
) {
  const { config, services } = ctx;
  const { dialogRoot } = layout;

  const library = new LibraryController({
    mappings: services.mappings,
    history: services.history,
    run: (action: TagAction, context) => actions.registry.execute(action, context),
  });

  const youtubeAction = (url: string) => {
    const parsed = parseYouTubeUrl(url, config().nfcProfiles.allowedUrlSchemes);
    return parsed.ok
      ? { ok: true as const, value: actionFromShare({ title: '', parsed: parsed.value }) }
      : parsed;
  };

  /** What "Default" means in the playback options: the general settings the tag falls back to, read live. */
  const getGeneralPlayback = (): GeneralPlayback => ({
    repeat: config().pwa.media.repeatMode,
    shuffle: config().pwa.media.shuffle,
    rescan: config().nfc.sameTagPolicy,
    pauseOnRemove: config().nfc.pauseOnTagRemoved,
    showRemove: config().pwa.tagEditor.showRemoveBehavior,
  });

  let openDialog: AssignDialogHandle | null = null;

  /**
   * Opens the assign dialog for a tag. New tag: `assign`. Existing mapping: `relink` (a moved file, local media
   * only) or `reprogram` (any new action). A dialog that is still open is closed first, so scanning one tag
   * after the other in edit mode never stacks dialogs.
   */
  const openAssign = (
    tagKey: string,
    existing?: TagMapping,
    mode: 'relink' | 'reprogram' = 'relink',
  ): void => {
    openDialog?.close();
    openDialog = openAssignDialog(dialogRoot, {
      mode: existing ? mode : 'assign',
      tagKey,
      currentLabel: existing?.label,
      currentSummary: existing ? actionSummary(existing.action) : undefined,
      current: existing?.action,
      getGeneralPlayback,
      browse: () => media.mediaController.browse(),
      pickerSupported: () => media.mediaController.isPickerSupported(),
      fileAction: (path, kind) => media.mediaController.fileAction(path, kind),
      folderAction: (path) => media.mediaController.folderAction(path),
      youtubeAction,
      defaultSleepMinutes: config().media.defaultSleepTimerMin,
      ...(config().features.enableWebhooks
        ? { webhooks: { timeoutMs: Math.min(5000, config().pwa.webhooks.maxTimeoutMs) } }
        : {}),
      ...(covers.oembed.isEnabled()
        ? {
            youtubeMeta: async (url: string) => {
              const parsed = parseYouTubeUrl(url, config().nfcProfiles.allowedUrlSchemes);
              return parsed.ok ? covers.oembed.fetch(parsed.value) : parsed;
            },
          }
        : {}),
      submit: async (action, label) => {
        if (existing) {
          const updated = await library.relink(existing.id, action);
          if (!updated.ok) return updated;
          // Reprogramming may also rename (a typed name wins; empty keeps the old one).
          if (mode === 'reprogram' && label !== '' && label !== existing.label) {
            const renamed = await library.edit(existing.id, { label });
            return renamed.ok
              ? { ok: true as const, value: { label: renamed.value.label } }
              : renamed;
          }
          return { ok: true as const, value: { label: updated.value.label } };
        }
        // A new tag gets a cover automatically (YouTube thumbnail or the cover.jpg of the media folder).
        const coverImageRef = await covers.coverRefFor(action);
        const created = await library.assign(tagKey, action, {
          label,
          visual: coverImageRef === null ? null : { icon: '', colorToken: '', coverImageRef },
        });
        return created.ok ? { ok: true as const, value: { label: created.value.label } } : created;
      },
      onDone: (message) => {
        layout.showFeedback(message);
      },
    });
  };
  const relink = (mapping: TagMapping): void => {
    openAssign(mapping.tagKey, mapping, 'relink');
  };
  const reprogram = (mapping: TagMapping): void => {
    openAssign(mapping.tagKey, mapping, 'reprogram');
  };

  let brokenIds = new Set<string>();

  const libraryPanel = renderLibraryPanel(layout.libraryRoot, {
    load: () => library.load(),
    play: (mapping) => library.play(mapping),
    edit: (id, patch) => library.edit(id, patch),
    remove: (id) => library.remove(id),
    relink,
    reprogram,
    getGeneralPlayback,
    covers: {
      resolve: (ref) => covers.service.resolve(ref),
      add: (file) => covers.service.addFromFile(file),
    },
    getSettings: () => config().pwa.library,
    bulk: {
      setEnabled: (ids, enabled) => library.setEnabledMany(ids, enabled),
      remove: (ids) => library.removeMany(ids),
    },
    dialogRoot,
  });
  const historyPanel = renderHistoryPanel(layout.history.historyRoot, {
    list: (options) => library.history(options),
    count: () => library.historyCount(),
    clear: () => library.clearHistory(),
    findMapping: async (id) => {
      const found = await services.mappings.get(id);
      return found.ok ? found.value : null;
    },
    isBroken: (id) => brokenIds.has(id),
    relink,
    findByTagKey: async (tagKey) => {
      const found = await services.mappings.getByTagKey(tagKey);
      return found.ok ? found.value : null;
    },
    assign: (tagKey) => {
      openAssign(tagKey);
    },
    reprogram,
    getPageSize: () => config().pwa.history.pageSize,
    dialogRoot,
  });
  const recentPanel = renderRecentPanel(layout.start.recentRoot, {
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
    resolveCover: (ref) => covers.service.resolve(ref),
  });

  // Refreshes are coalesced: scans and edits that arrive while a refresh runs cause exactly one more run
  // afterwards (not one per event), and nothing runs in the kids view where these panels are hidden.
  let running = false;
  let pending = false;
  const refresh = async (): Promise<void> => {
    if (config().ui.mode === 'simple') return; // refreshed when the advanced mode opens
    if (running) {
      pending = true;
      return;
    }
    running = true;
    try {
      do {
        pending = false;
        const loaded = await library.load();
        if (loaded.ok) brokenIds = loaded.value.brokenIds;
        await Promise.all([libraryPanel.refresh(), historyPanel.refresh(), recentPanel.refresh()]);
      } while (pending);
    } finally {
      running = false;
    }
  };

  // Images that no mapping uses any more (deleted tag, replaced cover, replaced backup) are removed.
  let collecting = false;
  library.subscribe(() => {
    void refresh();
    if (collecting) return;
    collecting = true;
    void covers.service.collectGarbage().then((removed) => {
      collecting = false;
      if (!removed.ok) ctx.reportIssue(removed.error);
    });
  });
  layout.onTabSelected(() => {
    void refresh();
  });
  // New scans change the history, the recent list and the broken-link flags.
  actions.pipeline.onOutcome((outcome) => {
    if (outcome.kind !== 'tag_lost' && outcome.kind !== 'ignored') void refresh();
  });

  return { library, openAssign, reprogram, refresh };
}

export type LibraryViews = ReturnType<typeof createLibraryViews>;
