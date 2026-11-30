// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BackupReminderController,
  KV_FIRST_RUN,
  KV_LAST_BACKUP,
  KV_SNOOZED_UNTIL,
} from '../../src/app/backup-reminder-controller';
import { MediaAccessMonitor } from '../../src/app/media-access-monitor';
import type { RootInfo } from '../../src/app/media-controller';
import { backupReminderStatus } from '../../src/domain/backup/reminder';
import type { ReminderInput } from '../../src/domain/backup/reminder';
import type { JsonValue } from '../../src/domain/json';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { createBanner } from '../../src/ui/shared/banner';
import { renderBackupReminder, renderMediaAccessNotice } from '../../src/ui/shared/notices';
import { errorCode } from './db-helper';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 15; i += 1) await Promise.resolve();
};
const day = 86_400_000;
const NOW = new Date('2026-11-30T12:00:00Z');
const ago = (days: number): string => new Date(NOW.getTime() - days * day).toISOString();

describe('backupReminderStatus (pure rules)', () => {
  const base: ReminderInput = {
    reminderDays: 30,
    now: NOW,
    lastBackupAt: ago(40),
    firstRunAt: ago(100),
    snoozedUntil: null,
    mappingCount: 5,
  };
  it('is due after the configured number of days since the last backup', () => {
    expect(backupReminderStatus(base)).toEqual({ due: true, daysSince: 40, neverBackedUp: false });
    expect(backupReminderStatus({ ...base, lastBackupAt: ago(29) })).toEqual({ due: false });
    expect(backupReminderStatus({ ...base, lastBackupAt: ago(30) }).due).toBe(true);
  });
  it('uses the first start as the reference when no backup exists', () => {
    expect(backupReminderStatus({ ...base, lastBackupAt: null })).toEqual({
      due: true,
      daysSince: 100,
      neverBackedUp: true,
    });
    expect(backupReminderStatus({ ...base, lastBackupAt: null, firstRunAt: ago(3) }).due).toBe(
      false,
    );
    expect(backupReminderStatus({ ...base, lastBackupAt: null, firstRunAt: null }).due).toBe(false);
  });
  it('is off for reminderDays 0 and for an empty library', () => {
    expect(backupReminderStatus({ ...base, reminderDays: 0 }).due).toBe(false);
    expect(backupReminderStatus({ ...base, mappingCount: 0 }).due).toBe(false);
  });
  it('respects a snooze that is still running, not an expired one', () => {
    expect(
      backupReminderStatus({ ...base, snoozedUntil: new Date(NOW.getTime() + day).toISOString() })
        .due,
    ).toBe(false);
    expect(backupReminderStatus({ ...base, snoozedUntil: ago(1) }).due).toBe(true);
  });
  it('treats unparsable dates as not set and never reports negative days', () => {
    expect(
      backupReminderStatus({ ...base, lastBackupAt: 'garbage', firstRunAt: 'garbage' }).due,
    ).toBe(false);
    expect(
      backupReminderStatus({
        ...base,
        reminderDays: 1,
        lastBackupAt: new Date(NOW.getTime() + day).toISOString(),
      }).due,
    ).toBe(false);
  });
});

function kvMemory(initial: Record<string, JsonValue> = {}) {
  const data = new Map<string, JsonValue>(Object.entries(initial));
  return {
    data,
    get: vi.fn((key: string) =>
      Promise.resolve(ok(data.get(key) ?? null) as Result<JsonValue | null>),
    ),
    set: vi.fn((key: string, value: JsonValue) => {
      data.set(key, value);
      return Promise.resolve(ok(undefined) as Result<void>);
    }),
  };
}

describe('BackupReminderController', () => {
  let kv: ReturnType<typeof kvMemory>;
  let exportFile: ReturnType<typeof vi.fn>;
  let save: ReturnType<typeof vi.fn>;
  let controller: BackupReminderController;
  let count: Result<number>;
  const make = () =>
    new BackupReminderController({
      kv,
      countMappings: () => Promise.resolve(count),
      getReminderDays: () => 30,
      now: () => NOW,
      exportFile: exportFile as never,
      save: save as never,
    });
  beforeEach(() => {
    kv = kvMemory();
    count = ok(3);
    exportFile = vi.fn(() => Promise.resolve(ok({ fileName: 'b.json', content: '{}' })));
    save = vi.fn(() => Promise.resolve(ok('saved')));
    controller = make();
  });

  it('remembers the first start once', async () => {
    await controller.init();
    await controller.init();
    expect(kv.data.get(KV_FIRST_RUN)).toBe(NOW.toISOString());
    expect(kv.set).toHaveBeenCalledTimes(1);
  });

  it('reports a failing storage on init and status', async () => {
    kv.get.mockResolvedValue(err(createError('ERR_STORAGE_UNAVAILABLE')));
    expect(errorCode(await controller.init())).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await controller.status())).toBe('ERR_STORAGE_UNAVAILABLE');
  });

  it('is due once the reference date is old enough', async () => {
    kv.data.set(KV_FIRST_RUN, ago(45));
    const status = await controller.status();
    expect(status.ok && status.value).toEqual({ due: true, daysSince: 45, neverBackedUp: true });
  });

  it('treats a damaged stored date as not set; a failing count means no reminder', async () => {
    kv.data.set(KV_LAST_BACKUP, 12345);
    kv.data.set(KV_FIRST_RUN, ago(45));
    expect((await controller.status()).ok).toBe(true);
    count = err(createError('ERR_STORAGE_UNAVAILABLE'));
    expect(errorCode(await controller.status())).toBe('ERR_STORAGE_UNAVAILABLE');
  });

  it('a saved backup is remembered, ends a snooze and notifies', async () => {
    const listener = vi.fn();
    controller.subscribe(listener);
    kv.data.set(KV_SNOOZED_UNTIL, 'x');
    expect((await controller.backupNow()).ok).toBe(true);
    expect(kv.data.get(KV_LAST_BACKUP)).toBe(NOW.toISOString());
    expect(kv.data.get(KV_SNOOZED_UNTIL)).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('a cancelled save dialog is not a backup; failures are passed on', async () => {
    save.mockResolvedValueOnce(ok('cancelled'));
    expect((await controller.backupNow()).ok).toBe(true);
    expect(kv.data.has(KV_LAST_BACKUP)).toBe(false);
    save.mockResolvedValueOnce(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    expect(errorCode(await controller.backupNow())).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
    exportFile.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    expect(errorCode(await controller.backupNow())).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('markBackedUp reports a failing store', async () => {
    kv.set.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    expect(errorCode(await controller.markBackedUp())).toBe('ERR_STORAGE_UNAVAILABLE');
  });

  it('snooze postpones by the given days; invalid days and storage failures are errors', async () => {
    const listener = vi.fn();
    const off = controller.subscribe(listener);
    expect((await controller.snooze(2)).ok).toBe(true);
    expect(kv.data.get(KV_SNOOZED_UNTIL)).toBe(new Date(NOW.getTime() + 2 * day).toISOString());
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    await controller.snooze();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(errorCode(await controller.snooze(0))).toBe('ERR_CONFIG_VALUE_OUT_OF_RANGE');
    kv.set.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    expect(errorCode(await controller.snooze(1))).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});

describe('MediaAccessMonitor', () => {
  const roots = (...states: RootInfo['access'][]): RootInfo[] =>
    states.map((access, i) => ({ id: `r${i}`, label: `Ordner ${i}`, access }));

  it('lists the folders that need permission and tells subscribers', async () => {
    const listRoots = vi.fn(() =>
      Promise.resolve(ok(roots('granted', 'prompt', 'denied', 'unsupported'))),
    );
    const monitor = new MediaAccessMonitor({ controller: { listRoots, renewAccess: vi.fn() } });
    const listener = vi.fn();
    const off = monitor.subscribe(listener);
    const checked = await monitor.check();
    expect(checked.ok && checked.value.needing.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(checked.ok && checked.value.total).toBe(4);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(monitor.current().needing).toHaveLength(2);
    off();
    await monitor.check();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('passes a failing folder list on', async () => {
    const monitor = new MediaAccessMonitor({
      controller: {
        listRoots: () => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE'))),
        renewAccess: vi.fn(),
      },
    });
    expect(errorCode(await monitor.check())).toBe('ERR_STORAGE_UNAVAILABLE');
  });

  it('renews every folder in one go and rechecks; the first error is reported but all are tried', async () => {
    let state = roots('prompt', 'prompt', 'granted');
    const renewAccess = vi.fn((id: string) => {
      if (id !== 'r1')
        state = state.map((r) => (r.id === id ? { ...r, access: 'granted' as const } : r));
      return Promise.resolve(
        id === 'r1' ? err(createError('ERR_MEDIA_PERMISSION_REVOKED')) : ok(undefined),
      );
    });
    const monitor = new MediaAccessMonitor({
      controller: { listRoots: () => Promise.resolve(ok(state)), renewAccess },
    });
    await monitor.check();
    expect(errorCode(await monitor.renewAll())).toBe('ERR_MEDIA_PERMISSION_REVOKED');
    expect(renewAccess).toHaveBeenCalledTimes(2);
    expect(monitor.current().needing.map((r) => r.id)).toEqual(['r1']);
  });

  it('renewAll succeeds when everything was renewed', async () => {
    let state = roots('denied');
    const monitor = new MediaAccessMonitor({
      controller: {
        listRoots: () => Promise.resolve(ok(state)),
        renewAccess: () => {
          state = roots('granted');
          return Promise.resolve(ok(undefined));
        },
      },
    });
    await monitor.check();
    expect((await monitor.renewAll()).ok).toBe(true);
    expect(monitor.current().needing).toEqual([]);
  });

  it('renewAll reports a failing recheck', async () => {
    let calls = 0;
    const monitor = new MediaAccessMonitor({
      controller: {
        listRoots: () => {
          calls += 1;
          return Promise.resolve(
            calls === 1 ? ok(roots('prompt')) : err(createError('ERR_STORAGE_UNAVAILABLE')),
          );
        },
        renewAccess: () => Promise.resolve(ok(undefined)),
      },
    });
    await monitor.check();
    expect(errorCode(await monitor.renewAll())).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});

describe('banner', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
  });

  it('is hidden until shown, then shows the text, buttons and results', async () => {
    const banner = createBanner(root, { icon: '💾' });
    expect(banner.element.hidden).toBe(true);
    const run = vi.fn(() => Promise.resolve({ ok: true as const }));
    const second = vi.fn(() => Promise.resolve({ ok: true as const }));
    banner.show({
      text: 'Hallo',
      primary: { label: 'Los', run, doneText: 'Erledigt' },
      secondary: { label: 'Später', run: second },
    });
    expect(banner.element.hidden).toBe(false);
    expect(root.textContent).toContain('💾 Hallo');
    const buttons = root.querySelectorAll('button');
    expect(buttons).toHaveLength(2);
    buttons[0]?.click();
    expect(buttons[0]?.disabled).toBe(true); // no double click while running
    await flush();
    expect(buttons[0]?.disabled).toBe(false);
    expect(root.querySelector('[role=status]')?.textContent).toBe('Erledigt');
    buttons[1]?.click();
    await flush();
    expect(second).toHaveBeenCalled();
    banner.hide();
    expect(banner.element.hidden).toBe(true);
    expect(root.querySelector('[role=status]')?.textContent).toBe('');
  });

  it('shows failures as friendly messages and works without icon and secondary button', async () => {
    const banner = createBanner(root, { variant: 'kids' });
    banner.show({
      text: 'Bitte',
      primary: {
        label: 'Los',
        run: () =>
          Promise.resolve({
            ok: false as const,
            error: createError('ERR_MEDIA_PERMISSION_REVOKED'),
          }),
      },
    });
    expect(root.textContent).toContain('Bitte');
    expect(root.querySelectorAll('button')).toHaveLength(1);
    root.querySelector('button')?.click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Medienordner');
    root.querySelector('button')?.click();
  });
});

describe('notices', () => {
  it('backup reminder: shows when due, saves, snoozes and hides otherwise', async () => {
    const root = document.createElement('div');
    let due: Result<{ due: boolean; daysSince?: number; neverBackedUp?: boolean }> = ok({
      due: true,
      daysSince: 31,
      neverBackedUp: false,
    });
    let notify: () => void = () => undefined;
    const controller = {
      status: vi.fn(() => Promise.resolve(due as never)),
      backupNow: vi.fn(() => Promise.resolve(ok('saved' as const))),
      snooze: vi.fn(() => Promise.resolve(ok(undefined))),
      subscribe: (l: () => void) => {
        notify = l;
        return () => undefined;
      },
    };
    const handle = renderBackupReminder(root, controller);
    await flush();
    expect(root.textContent).toContain('31 Tage alt');
    const [save, later] = [...root.querySelectorAll('button')];
    save?.click();
    await flush();
    expect(controller.backupNow).toHaveBeenCalled();
    expect(root.querySelector('[role=status]')?.textContent).toContain('Backup gespeichert');
    later?.click();
    await flush();
    expect(controller.snooze).toHaveBeenCalledWith(1);

    due = ok({ due: true, daysSince: 1, neverBackedUp: true });
    await handle.refresh();
    expect(root.textContent).toContain('noch kein Backup');
    due = ok({ due: true, daysSince: 1, neverBackedUp: false });
    await handle.refresh();
    expect(root.textContent).toContain('1 Tag alt');

    due = ok({ due: false });
    notify(); // a saved backup elsewhere hides it
    await flush();
    expect(root.querySelector('section')?.hidden).toBe(true);
    due = err(createError('ERR_STORAGE_UNAVAILABLE'));
    await handle.refresh();
    expect(root.querySelector('section')?.hidden).toBe(true);
  });

  it('backup reminder: cancelled dialog and failures', async () => {
    const root = document.createElement('div');
    const controller = {
      status: () =>
        Promise.resolve(ok({ due: true, daysSince: 40, neverBackedUp: false }) as never),
      backupNow: vi.fn(() => Promise.resolve(ok('cancelled' as const))),
      snooze: vi.fn(() => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE')))),
      subscribe: () => () => undefined,
    };
    renderBackupReminder(root, controller);
    await flush();
    const [save, later] = [...root.querySelectorAll('button')];
    save?.click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(true);
    later?.click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
    controller.backupNow.mockResolvedValueOnce(
      err(createError('ERR_STORAGE_QUOTA_EXCEEDED')) as never,
    );
    save?.click();
    await flush();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Speicher');
  });

  it('media access notice: appears for folders that need permission, renews them and disappears', async () => {
    const root = document.createElement('div');
    let status: { needing: RootInfo[]; total: number } = {
      needing: [{ id: 'a', label: 'A', access: 'prompt' }],
      total: 1,
    };
    let push: (s: typeof status) => void = () => undefined;
    const monitor = {
      check: vi.fn(() => Promise.resolve(ok(status))),
      renewAll: vi.fn(() => Promise.resolve(ok(undefined))),
      subscribe: (l: typeof push) => {
        push = l;
        return () => undefined;
      },
      current: () => status,
    };
    const handle = renderMediaAccessNotice(root, monitor);
    expect(root.textContent).toContain('Ein Medienordner braucht neue Freigabe');
    root.querySelector('button')?.click();
    await flush();
    expect(monitor.renewAll).toHaveBeenCalled();
    expect(root.querySelector('[role=status]')?.textContent).toContain('freigegeben');

    status = {
      needing: [...status.needing, { id: 'b', label: 'B', access: 'denied' }],
      total: 2,
    };
    push(status);
    expect(root.textContent).toContain('2 Medienordner brauchen');
    push({ needing: [], total: 2 });
    expect(root.querySelector('section')?.hidden).toBe(true);
    await handle.refresh();
    expect(monitor.check).toHaveBeenCalled();
  });

  it('media access notice: kids variant uses the short big version and reports failures', async () => {
    const root = document.createElement('div');
    const monitor = {
      check: vi.fn(() => Promise.resolve(ok({ needing: [], total: 0 }))),
      renewAll: vi.fn(() => Promise.resolve(err(createError('ERR_MEDIA_PERMISSION_REVOKED')))),
      subscribe: () => () => undefined,
      current: () => ({ needing: [{ id: 'a', label: 'A', access: 'denied' as const }], total: 1 }),
    };
    renderMediaAccessNotice(root, monitor, 'kids');
    expect(root.textContent).toContain('Die Musik braucht einmal „Erlauben“.');
    expect(root.textContent).toContain('🔓 Freigeben');
    root.querySelector('button')?.click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
  });
});
