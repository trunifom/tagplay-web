// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { CATEGORIES, SETTINGS_CATALOG } from '../../src/domain/config/catalog';
import { createConfigStore } from '../../src/domain/config/config-store';
import { SETTINGS_LAYOUT } from '../../src/domain/config/settings-layout';
import {
  CATEGORY_EN,
  ENTRY_EN,
  GROUP_EN,
  OPTION_EN,
  UNIT_EN,
  categoryText,
  entryText,
  groupText,
  optionLabel,
  unitLabel,
} from '../../src/ui/advanced/catalog-texts';
import { renderSettingsPanel } from '../../src/ui/advanced/settings-panel';
import { setLanguage } from '../../src/ui/shared/i18n';
import { MemoryRepository, loadBundle } from './helpers';

const GERMAN_CHARS = /[äöüßÄÖÜ]/;

afterEach(() => setLanguage('de'));

describe('English catalogue texts', () => {
  it('has an entry text for exactly the catalogue paths', () => {
    expect(Object.keys(ENTRY_EN).sort()).toEqual(SETTINGS_CATALOG.map((e) => e.path).sort());
  });

  it('has a text for every category', () => {
    expect(Object.keys(CATEGORY_EN).sort()).toEqual(CATEGORIES.map((c) => c.id).sort());
  });

  it('has a label for every choice option and nothing else', () => {
    const choices = SETTINGS_CATALOG.filter((e) => e.control.kind === 'choice');
    expect(Object.keys(OPTION_EN).sort()).toEqual(choices.map((e) => e.path).sort());
    for (const entry of choices) {
      if (entry.control.kind !== 'choice') continue;
      expect(Object.keys(OPTION_EN[entry.path] ?? {}).sort()).toEqual(
        entry.control.options.map((o) => JSON.stringify(o.value).replace(/^"|"$/g, '')).sort(),
      );
    }
  });

  it('only translates units that occur in the catalogue', () => {
    const units = new Set<string>();
    for (const entry of SETTINGS_CATALOG) {
      if ('unit' in entry.control && entry.control.unit !== undefined)
        units.add(entry.control.unit);
    }
    for (const unit of Object.keys(UNIT_EN)) expect(units.has(unit)).toBe(true);
  });

  it('has no empty strings and no German umlauts', () => {
    const texts: string[] = [
      ...Object.values(ENTRY_EN).flatMap((t) => [t.label, t.help]),
      ...Object.values(CATEGORY_EN).flatMap((t) => [t.title, t.description]),
      ...Object.values(OPTION_EN).flatMap((o) => Object.values(o)),
      ...Object.values(UNIT_EN),
    ];
    for (const text of texts) {
      expect(text.trim()).not.toBe('');
      expect(text).not.toMatch(GERMAN_CHARS);
    }
  });
});

describe('helpers', () => {
  const entry = SETTINGS_CATALOG.find((e) => e.path === 'nfc.sameTagPolicy')!;
  const category = CATEGORIES[1]!;

  it('return the German originals in de', () => {
    setLanguage('de');
    expect(entryText(entry)).toEqual({ label: entry.label, help: entry.help });
    expect(categoryText(category)).toEqual({
      title: category.title,
      description: category.description,
    });
    if (entry.control.kind !== 'choice') throw new Error('choice expected');
    const option = entry.control.options[0]!;
    expect(optionLabel(entry, option)).toBe(option.label);
    expect(unitLabel('Uhr')).toBe('Uhr');
  });

  it('return the English texts in en', () => {
    setLanguage('en');
    expect(entryText(entry)).toEqual(ENTRY_EN['nfc.sameTagPolicy']);
    expect(categoryText(category)).toEqual(CATEGORY_EN.nfc);
    if (entry.control.kind !== 'choice') throw new Error('choice expected');
    expect(optionLabel(entry, entry.control.options[1]!)).toBe('Restart');
    expect(unitLabel('Uhr')).toBe('h');
    expect(unitLabel('min')).toBe('min');
  });
});

describe('settings panel in English', () => {
  it('shows English labels, options and category titles', async () => {
    setLanguage('en');
    const store = await createConfigStore({
      project: loadBundle(),
      environment: 'dev',
      repository: new MemoryRepository(),
    });
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    renderSettingsPanel(root, {
      store,
      save: () => Promise.resolve({ ok: true, value: undefined }),
      readFile: (file) => file.text(),
      dialogRoot: document.createElement('div'),
    });
    const label = document.querySelector('label[for="setting-nfc.debounceMs"]');
    expect(label?.textContent).toBe('Debounce time');
    const select = document.getElementById('setting-nfc.sameTagPolicy');
    expect([...(select?.querySelectorAll('option') ?? [])].map((o) => o.textContent)).toEqual([
      'Pause / Resume',
      'Restart',
      'Ignore',
    ]);
    const titles = [...root.querySelectorAll('summary')].map((s) => s.textContent ?? '');
    expect(titles.some((t) => t.startsWith('Tags & scanning'))).toBe(true);
    expect(titles.some((t) => t.startsWith('For advanced users'))).toBe(true);
  });
});

describe('layout group texts', () => {
  it('has an English text for every layout group and nothing left over', () => {
    const ids = SETTINGS_LAYOUT.groups.map((group) => group.id).sort();
    expect(Object.keys(GROUP_EN).sort()).toEqual(ids);
    for (const text of Object.values(GROUP_EN)) {
      expect(text.title.trim()).not.toBe('');
      expect(text.description.trim()).not.toBe('');
      expect(text.title + text.description).not.toMatch(GERMAN_CHARS);
    }
  });

  it('returns the German original in de and the English text in en', () => {
    const group = SETTINGS_LAYOUT.groups[0]!;
    setLanguage('de');
    expect(groupText(group)).toEqual({ title: group.title, description: group.description });
    setLanguage('en');
    expect(groupText(group)).toEqual(GROUP_EN[group.id]);
    // a group without a translation falls back to German
    expect(groupText({ id: 'new', title: 'Neu', description: 'Beschreibung' })).toEqual({
      title: 'Neu',
      description: 'Beschreibung',
    });
    setLanguage('de');
  });
});
