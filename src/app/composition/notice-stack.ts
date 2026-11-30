import { renderBackupReminder, renderMediaAccessNotice } from '../../ui/shared/notices';
import { BackupReminderController } from '../backup-reminder-controller';
import { MediaAccessMonitor } from '../media-access-monitor';
import type { ActionStack } from './action-stack';
import type { AppContext } from './context';
import type { Layout } from './layout';
import type { MediaStack } from './media-stack';

/**
 * Notices that keep the app dependable in daily use: the backup reminder and the "media folders need
 * permission" banner (advanced view and a big variant in the kids view). They re-check on start, when a tab
 * opens, when the page becomes visible again and when a scan failed because of a missing permission.
 */
export function createNoticeStack(
  ctx: AppContext,
  layout: Layout,
  media: MediaStack,
  actions: ActionStack,
) {
  const { services, config, saveFile } = ctx;

  const reminder = new BackupReminderController({
    kv: services.kv,
    countMappings: () => services.mappings.count(),
    getReminderDays: () => config().storage.backupReminderDays,
    now: () => new Date(),
    exportFile: () => services.backup.exportFile(),
    save: saveFile,
  });
  const monitor = new MediaAccessMonitor({ controller: media.mediaController });

  void reminder.init().then((result) => {
    if (!result.ok) ctx.reportIssue(result.error);
  });
  const reminderView = renderBackupReminder(layout.start.noticeRoot, reminder);
  const accessView = renderMediaAccessNotice(layout.start.noticeRoot, monitor);
  const kidsAccessView = renderMediaAccessNotice(layout.kidsNoticeRoot, monitor, 'kids');
  void kidsAccessView; // renders itself from the monitor's updates

  const refresh = async (): Promise<void> => {
    await Promise.all([reminderView.refresh(), accessView.refresh()]);
  };
  void refresh();

  layout.onTabSelected(() => {
    void refresh();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refresh();
  });
  // A scan that failed for lack of permission: show the banner right away.
  actions.pipeline.onOutcome((outcome) => {
    if (outcome.kind === 'error' && outcome.error.code === 'ERR_MEDIA_PERMISSION_REVOKED') {
      void monitor.check();
    }
  });

  return { reminder, monitor, refresh };
}

export type NoticeStack = ReturnType<typeof createNoticeStack>;
