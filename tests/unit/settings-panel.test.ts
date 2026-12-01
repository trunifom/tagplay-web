// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createConfigStore } from '../../src/domain/config/config-store';
import type { ConfigStore } from '../../src/domain/config/config-store';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import { renderSettingsPanel } from '../../src/ui/advanced/settings-panel';
import type { SettingsPanelDeps } from '../../src/ui/advanced/settings-panel';
import { MemoryRepository, loadBundle } from './helpers';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

let store: ConfigStore;
let root: HTMLElement;
let dialogRoot: HTMLElement;
const save = vi.fn<SettingsPanelDeps['save']>();

const field = (path: string) =>
  document.getElementById(`setting-${path}`) as HTMLInputElement & HTMLSelectElement;
const rowOf = (path: string) => field(path).closest('div.flex-col') as HTMLElement;
const status = () => root.querySelector('section > p[role=status]')?.textContent ?? '';
const alertBox = () => root.querySelector<HTMLElement>('section > p[role=alert]') as HTMLElement;
const button = (scope: ParentNode, text: string) =>
  [...scope.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement;
const change = async (path: string, value: string) => {
  const input = field(path);
  input.value = value;
  input.dispatchEvent(new Event('change'));
  await flush();
};

async function mount(overrides: Partial<SettingsPanelDeps> = {}) {
  store = await createConfigStore({
    project: loadBundle(),
    environment: 'dev',
    repository: new MemoryRepository(),
  });
  root = document.createElement('div');
  dialogRoot = document.createElement('div');
  document.body.replaceChildren(root, dialogRoot);
  return renderSettingsPanel(root, {
    store,
    save,
    readFile: (file) => file.text(),
    dialogRoot,
    now: () => new Date('2026-11-30T09:05:07Z'),
    ...overrides,
  });
}

beforeEach(() => {
  save.mockReset().mockResolvedValue(ok(undefined));
});

describe('structure', () => {
  it("shows every category; the experts' groups start collapsed", async () => {
    await mount();
    const groups = [...root.querySelectorAll('details')].filter((d) =>
      d.querySelector('summary')?.className.includes('text-lg'),
    );
    expect(groups.map((g) => g.querySelector('summary')?.textContent)).toEqual([
      'Design & Bedienung',
      'NFC-Verhalten',
      'Medien & Wiedergabe',
      'Speicher, Verlauf & Backup',
      'Funktionen & Diagnose',
      'Web-App (nur dieser Prototyp)',
    ]);
    expect(groups.map((g) => g.open)).toEqual([true, true, true, true, false, false]);
    expect(root.textContent).toContain('Experten-Bereich');
    expect(root.textContent).toContain('Kindersicherung');
  });

  it('labels every control for assistive technology', async () => {
    await mount();
    for (const label of root.querySelectorAll('label[for]')) {
      expect(document.getElementById(label.getAttribute('for') ?? '')).not.toBeNull();
    }
  });

  it('shows the current values and no change markers at the start', async () => {
    await mount();
    expect(field('nfc.debounceMs').value).toBe('2000');
    expect(field('nfc.vibrateOnScan').checked).toBe(true);
    expect(field('ui.simple.gridColumns').value).toBe('0');
    expect(field('pwa.modifiers.sleepTimerPresetsMin').value).toBe('15, 30, 45, 60');
    expect(rowOf('nfc.debounceMs').querySelector<HTMLElement>('.rounded-full')?.hidden).toBe(true);
    expect(button(root, 'Alle Einstellungen zurücksetzen').hidden).toBe(true);
  });
});

describe('editing', () => {
  it('saves a boolean at once and marks it as changed with the default', async () => {
    await mount();
    const box = field('nfc.vibrateOnScan');
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    await flush();
    expect(store.getSnapshot().effective.nfc.vibrateOnScan).toBe(false);
    expect(status()).toBe('Gespeichert.');
    const row = rowOf('nfc.vibrateOnScan');
    expect(row.textContent).toContain('geändert');
    expect(row.textContent).toContain('Standard: an');
    expect(row.querySelector<HTMLElement>('.rounded-full')?.hidden).toBe(false);
    expect(button(root, 'Alle Einstellungen zurücksetzen').hidden).toBe(false);
  });

  it('saves choices, including numeric ones, by option label', async () => {
    await mount();
    await change('nfc.sameTagPolicy', '1'); // "Neu starten"
    expect(store.getSnapshot().effective.nfc.sameTagPolicy).toBe('restart');
    expect(rowOf('nfc.sameTagPolicy').textContent).toContain('Standard: Pause / Weiter');
    await change('ui.simple.gridColumns', '1'); // 3 columns (a number)
    expect(store.getSnapshot().effective.ui.simple.gridColumns).toBe(3);
    expect(field('ui.simple.gridColumns').value).toBe('1');
  });

  it('saves numbers, including decimals, and shows the unit hint of the default', async () => {
    await mount();
    await change('nfc.debounceMs', '3000');
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(3000);
    expect(rowOf('nfc.debounceMs').textContent).toContain('Standard: 2000 ms');
    await change('ui.simple.buttonSizeScale', '1.3');
    expect(store.getSnapshot().effective.ui.simple.buttonSizeScale).toBe(1.3);
  });

  it('explains invalid numbers and puts the stored value back', async () => {
    await mount();
    await change('nfc.debounceMs', '');
    expect(alertBox().hidden).toBe(false);
    expect(alertBox().textContent).toBe('Bitte eine gültige Zahl eingeben.');
    expect(field('nfc.debounceMs').value).toBe('2000');
    await change('nfc.debounceMs', '10');
    expect(alertBox().textContent).toBe('Erlaubt sind Werte von 500 bis 5000.');
    await change('nfc.debounceMs', '9999');
    expect(alertBox().textContent).toContain('500 bis 5000');
    await change('nfc.debounceMs', '1500.5'); // not a whole number
    expect(alertBox().textContent).toContain('500 bis 5000');
    expect(store.getSnapshot().overrides).toEqual({});
    await change('nfc.debounceMs', '2500');
    expect(alertBox().hidden).toBe(true);
  });

  it('edits lists of whole numbers and rejects bad lists', async () => {
    await mount();
    await change('pwa.modifiers.sleepTimerPresetsMin', '10, 20 ,90');
    expect(store.getSnapshot().effective.pwa.modifiers.sleepTimerPresetsMin).toEqual([10, 20, 90]);
    expect(field('pwa.modifiers.sleepTimerPresetsMin').value).toBe('10, 20, 90');
    for (const bad of ['', 'a, b', '10, 0', '10, 5000', '1.5']) {
      await change('pwa.modifiers.sleepTimerPresetsMin', bad);
      expect(alertBox().textContent, bad).toContain('ganze Zahlen');
      expect(field('pwa.modifiers.sleepTimerPresetsMin').value).toBe('10, 20, 90');
    }
  });

  it('shows a friendly error when the store refuses a value', async () => {
    await mount();
    const original = store.setOverride.bind(store);
    store.setOverride = () => Promise.resolve(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    await change('nfc.debounceMs', '3000');
    expect(alertBox().textContent).toContain('Speicher ist voll');
    expect(field('nfc.debounceMs').value).toBe('2000');
    store.setOverride = original;
  });
});

describe('resetting', () => {
  it('resets one value', async () => {
    await mount();
    await change('nfc.debounceMs', '3000');
    (rowOf('nfc.debounceMs').querySelector('button') as HTMLButtonElement).click();
    await flush();
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(2000);
    expect(field('nfc.debounceMs').value).toBe('2000');
    expect(status()).toBe('Zurückgesetzt.');
    expect(rowOf('nfc.debounceMs').querySelector<HTMLElement>('.rounded-full')?.hidden).toBe(true);
  });

  it('resets a whole category and nothing else', async () => {
    await mount();
    await change('nfc.debounceMs', '3000');
    await change('media.seekStepSeconds', '30');
    const reset = root.querySelector<HTMLButtonElement>(
      '[aria-label="Bereich zurücksetzen: NFC-Verhalten"]',
    );
    expect(reset?.hidden).toBe(false);
    expect(
      [...root.querySelectorAll('button')].find(
        (b) => b.getAttribute('aria-label') === 'Bereich zurücksetzen: Speicher, Verlauf & Backup',
      )?.hidden,
    ).toBe(true);
    reset?.click();
    await flush();
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(2000);
    expect(store.getSnapshot().effective.media.seekStepSeconds).toBe(30);
  });

  it('resets everything only after confirmation', async () => {
    await mount();
    await change('nfc.debounceMs', '3000');
    button(root, 'Alle Einstellungen zurücksetzen').click();
    expect(dialogRoot.querySelector('[role=alertdialog]')?.textContent).toContain(
      'Zuordnungen und Verlauf bleiben erhalten',
    );
    button(dialogRoot, 'Abbrechen').click();
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(3000);
    button(root, 'Alle Einstellungen zurücksetzen').click();
    dialogRoot.firstElementChild?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(dialogRoot.querySelector('[role=alertdialog]')).toBeNull();
    button(root, 'Alle Einstellungen zurücksetzen').click();
    button(dialogRoot, 'Ja, zurücksetzen').click();
    await flush();
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(2000);
    expect(button(root, 'Alle Einstellungen zurücksetzen').hidden).toBe(true);
  });

  it('shows errors of failing resets', async () => {
    await mount();
    await change('nfc.debounceMs', '3000');
    const failing = () => Promise.resolve(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    store.resetOverride = failing;
    (rowOf('nfc.debounceMs').querySelector('button') as HTMLButtonElement).click();
    await flush();
    expect(alertBox().hidden).toBe(false);
    alertBox().hidden = true;
    root
      .querySelector<HTMLButtonElement>('[aria-label="Bereich zurücksetzen: NFC-Verhalten"]')
      ?.click();
    await flush();
    expect(alertBox().hidden).toBe(false);
    alertBox().hidden = true;
    store.resetAll = failing;
    button(root, 'Alle Einstellungen zurücksetzen').click();
    button(dialogRoot, 'Ja, zurücksetzen').click();
    await flush();
    expect(alertBox().hidden).toBe(false);
  });
});

describe('profiles', () => {
  const pickFile = async (content: string) => {
    const input = root.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [new File([content], 'profil.json')],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    await flush();
  };

  it('exports the profile as a time-stamped JSON file', async () => {
    await mount();
    await change('nfc.debounceMs', '3000');
    button(root, 'Profil exportieren').click();
    await flush();
    const file = save.mock.calls[0]?.[0];
    expect(file?.fileName).toBe('tagplay-settings-2026-11-30-09-05-07.json');
    const profile = JSON.parse(file?.content ?? '{}') as {
      kind: string;
      overrides: { nfc: { debounceMs: number } };
    };
    expect(profile.kind).toBe('tagplay-config-profile');
    expect(profile.overrides.nfc.debounceMs).toBe(3000);
    expect(status()).toBe('Das Profil wurde gespeichert.');
  });

  it('reports a failing save', async () => {
    save.mockResolvedValue(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    await mount();
    button(root, 'Profil exportieren').click();
    await flush();
    expect(alertBox().hidden).toBe(false);
  });

  it('imports a profile (merge) and refreshes the controls', async () => {
    await mount();
    await change('nfc.debounceMs', '3000');
    const exported = JSON.stringify(store.exportProfile());
    await store.resetAll();
    await pickFile(exported);
    expect(status()).toBe('1 Einstellungen importiert.');
    expect(field('nfc.debounceMs').value).toBe('3000');
  });

  it('replace mode removes values that are not in the profile', async () => {
    await mount();
    await change('nfc.debounceMs', '3000');
    const exported = JSON.stringify(store.exportProfile());
    await change('media.seekStepSeconds', '30');
    (
      root.querySelectorAll('select')[
        root.querySelectorAll('select').length - 1
      ] as HTMLSelectElement
    ).value = 'replace';
    await pickFile(exported);
    expect(store.getSnapshot().effective.media.seekStepSeconds).toBe(15);
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(3000);
  });

  it('counts rejected values', async () => {
    await mount();
    const profile = store.exportProfile();
    const withBad = { ...profile, overrides: { nfc: { debounceMs: 100, vibrateOnScan: false } } };
    await pickFile(JSON.stringify(withBad));
    expect(status()).toBe('1 Einstellungen importiert, 1 ungültige Werte wurden übersprungen.');
  });

  it('rejects files that are not JSON or not a profile', async () => {
    await mount();
    await pickFile('{ kaputt');
    expect(alertBox().textContent).toBe('Die Datei ist kein gültiges Einstellungsprofil.');
    await pickFile('{"hello": 1}');
    expect(alertBox().hidden).toBe(false);
    expect(store.getSnapshot().overrides).toEqual({});
  });

  it('ignores an empty file selection', async () => {
    await mount();
    const input = root.querySelector('input[type=file]') as HTMLInputElement;
    input.dispatchEvent(new Event('change'));
    await flush();
    expect(status()).toBe('');
  });
});

describe('live updates', () => {
  it('follows changes made elsewhere (e.g. the kids card) and keeps what the user is typing', async () => {
    await mount();
    document.body.append(root); // focus needs a connected element
    await store.setOverride('nfc.debounceMs', 4000);
    expect(field('nfc.debounceMs').value).toBe('4000');
    expect(rowOf('nfc.debounceMs').textContent).toContain('geändert');

    const typing = field('nfc.debounceMs');
    typing.focus();
    typing.value = '12';
    await store.setOverride('nfc.sameTagPolicy', 'ignore'); // another change arrives while typing
    expect(typing.value).toBe('12');
    typing.blur();
  });

  it('refresh() re-reads everything on demand', async () => {
    const handle = await mount();
    field('nfc.debounceMs').value = '777';
    handle.refresh();
    expect(field('nfc.debounceMs').value).toBe('2000');
  });

  it('works with the real clock when none is injected', async () => {
    await mount({ now: undefined });
    button(root, 'Profil exportieren').click();
    await flush();
    expect(save.mock.calls[0]?.[0].fileName).toMatch(
      /^tagplay-settings-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.json$/,
    );
  });
});

describe('a refused value snaps back even while the field has focus', () => {
  it('pressing Enter with an out-of-range number shows the stored value again', async () => {
    await mount();
    document.body.append(root);
    const input = field('nfc.debounceMs');
    input.focus();
    input.value = '10';
    input.dispatchEvent(new Event('change')); // what Enter / leaving the field does
    await flush();
    expect(alertBox().textContent).toContain('500 bis 5000');
    expect(input.value).toBe('2000');
  });

  it('a checkbox the store refused is switched back although it still has the focus', async () => {
    await mount();
    document.body.append(root);
    const box = field('features.enableTagSimulator');
    const before = box.checked;
    box.focus();
    const original = store.setOverride.bind(store);
    store.setOverride = () => Promise.resolve(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    box.checked = !before; // what the click did
    box.dispatchEvent(new Event('change'));
    await flush();
    expect(alertBox().textContent).toContain('Speicher ist voll');
    expect(document.activeElement).toBe(box);
    expect(box.checked).toBe(before);
    store.setOverride = original;
  });
});
