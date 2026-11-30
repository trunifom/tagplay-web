// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import { renderPrivacyPanel } from '../../src/ui/advanced/privacy-panel';
import type { PrivacySettings } from '../../src/ui/advanced/privacy-panel';
import { setLanguage } from '../../src/ui/shared/i18n';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

const ALL_ON: PrivacySettings = {
  embeddedYouTubePlayer: true,
  youtubePrivacyMode: true,
  fetchTitles: true,
  youtubeThumbnails: true,
  webhooks: true,
};

describe('privacy panel', () => {
  let root: HTMLElement;
  let settings: PrivacySettings;
  const eraseAll = vi.fn<() => Promise<ReturnType<typeof ok<void>> | ReturnType<typeof err>>>();
  const mount = () => {
    const handle = renderPrivacyPanel(root, {
      getSettings: () => settings,
      eraseAll: eraseAll as never,
      dialogRoot: root,
    });
    return handle;
  };
  const badgeOf = (label: string): string | null | undefined => {
    const item = [...root.querySelectorAll('li')].find((li) => li.textContent?.includes(label));
    return item?.querySelector('[data-state]')?.textContent;
  };
  const button = (text: string): HTMLButtonElement => {
    const found = [...root.querySelectorAll('button')].find((b) => b.textContent === text);
    if (found === undefined) throw new Error(`no button ${text}`);
    return found;
  };

  beforeEach(() => {
    setLanguage('de');
    root = document.createElement('div');
    document.body.replaceChildren(root);
    settings = { ...ALL_ON };
    eraseAll.mockReset().mockResolvedValue(ok(undefined));
  });

  it('explains what is stored and when the app goes online, with the live state of each feature', () => {
    settings = { ...ALL_ON, webhooks: false, fetchTitles: false };
    const handle = mount();
    expect(root.textContent).toContain('kein Konto');
    expect(root.textContent).toContain('Deine Tag-Zuordnungen');
    expect(root.textContent).toContain('i.ytimg.com');
    expect(badgeOf('Webhooks')).toBe('Aus');
    expect(badgeOf('YouTube-Titel nachladen')).toBe('Aus');
    expect(badgeOf('YouTube-Player in der App')).toBe('An');

    settings = { ...ALL_ON };
    handle.refresh();
    expect(badgeOf('Webhooks')).toBe('An');
  });

  it('is available in English too', () => {
    setLanguage('en');
    mount();
    expect(root.textContent).toContain('no account');
    expect(button('Delete all local data')).toBeDefined();
    setLanguage('de');
  });

  it('asks before deleting; cancelling or Escape deletes nothing', async () => {
    mount();
    button('Alle lokalen Daten löschen').click();
    expect(root.querySelector('[role=alertdialog]')).not.toBeNull();
    button('Abbrechen').click();
    expect(root.querySelector('[role=alertdialog]')).toBeNull();

    button('Alle lokalen Daten löschen').click();
    root
      .querySelector('[role=alertdialog]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(root.querySelector('[role=alertdialog]')).toBeNull();
    expect(eraseAll).not.toHaveBeenCalled();
  });

  it('deletes after the confirmation and says so', async () => {
    mount();
    button('Alle lokalen Daten löschen').click();
    button('Ja, alles löschen').click();
    await flush();
    expect(eraseAll).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[role=status]')?.textContent).toContain('gelöscht');
    expect(root.querySelector('[role=alertdialog]')).toBeNull();
  });

  it('shows a friendly error when deleting fails', async () => {
    eraseAll.mockResolvedValue(err(createError('ERR_STORAGE_UNAVAILABLE')));
    mount();
    button('Alle lokalen Daten löschen').click();
    button('Ja, alles löschen').click();
    await flush();
    const alert = root.querySelector<HTMLElement>('[role=alert]');
    expect(alert?.hidden).toBe(false);
    expect(alert?.textContent).toContain('lokale Speicher');
  });
});
