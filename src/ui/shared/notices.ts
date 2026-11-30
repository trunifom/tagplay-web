import type { BackupReminderController } from '../../app/backup-reminder-controller';
import type { MediaAccessMonitor } from '../../app/media-access-monitor';
import { NOTICE_TEXT as N } from '../advanced/texts';
import { KIDS_ACCESS_TEXT as K } from '../simple/texts';
import { createBanner } from './banner';

export interface NoticeHandle {
  /** Re-evaluates the notice (the app calls it on start, tab change and when the page becomes visible). */
  refresh(): Promise<void>;
}

/**
 * Backup reminder: shows "last backup N days ago" with "Back up now" / "Remind me tomorrow" when due.
 * A cancelled save dialog keeps the reminder; a saved file clears it.
 */
export function renderBackupReminder(
  root: HTMLElement,
  controller: Pick<BackupReminderController, 'status' | 'backupNow' | 'snooze' | 'subscribe'>,
): NoticeHandle {
  const banner = createBanner(root, { icon: '💾' });

  async function refresh(): Promise<void> {
    const status = await controller.status();
    if (!status.ok || !status.value.due) {
      banner.hide();
      return;
    }
    const { daysSince, neverBackedUp } = status.value;
    banner.show({
      text: neverBackedUp ? N.backupNever : N.backupDays(daysSince),
      primary: {
        label: N.backupNow,
        run: async () => {
          const saved = await controller.backupNow();
          if (saved.ok && saved.value === 'cancelled') return { ok: true };
          return saved.ok ? { ok: true } : { ok: false, error: saved.error };
        },
        doneText: N.backupSaved,
      },
      secondary: {
        label: N.backupLater,
        run: async () => {
          const snoozed = await controller.snooze(1);
          return snoozed.ok ? { ok: true } : { ok: false, error: snoozed.error };
        },
      },
    });
  }
  controller.subscribe(() => {
    void refresh();
  });
  void refresh();
  return { refresh };
}

/**
 * Media access notice: ONE button renews every folder that needs permission. `variant: 'kids'` is the big
 * version for the kids view (a parent only has to confirm the browser prompt).
 */
export function renderMediaAccessNotice(
  root: HTMLElement,
  monitor: Pick<MediaAccessMonitor, 'check' | 'renewAll' | 'subscribe' | 'current'>,
  variant: 'normal' | 'kids' = 'normal',
): NoticeHandle {
  const banner = createBanner(root, { variant, icon: '🔓' });

  function paint(needing: number): void {
    if (needing === 0) {
      banner.hide();
      return;
    }
    banner.show({
      text: variant === 'kids' ? K.message : needing === 1 ? N.accessOne : N.accessMany(needing),
      primary: {
        label: variant === 'kids' ? K.button : N.accessRenew,
        run: async () => {
          const renewed = await monitor.renewAll();
          return renewed.ok ? { ok: true } : { ok: false, error: renewed.error };
        },
        doneText: variant === 'kids' ? K.done : N.accessDone,
      },
    });
  }
  monitor.subscribe((status) => {
    paint(status.needing.length);
  });
  paint(monitor.current().needing.length);
  return {
    refresh: async () => {
      await monitor.check();
    },
  };
}
