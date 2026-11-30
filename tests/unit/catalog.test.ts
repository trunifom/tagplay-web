import { beforeAll, describe, expect, it } from 'vitest';
import { CATEGORIES, SETTINGS_CATALOG, entriesOf } from '../../src/domain/config/catalog';
import { createConfigStore } from '../../src/domain/config/config-store';
import type { ConfigStore } from '../../src/domain/config/config-store';
import { getAtPath } from '../../src/domain/config/paths';
import { MemoryRepository, loadBundle } from './helpers';

let store: ConfigStore;
beforeAll(async () => {
  store = await createConfigStore({
    project: loadBundle(),
    environment: 'dev',
    repository: new MemoryRepository(),
  });
});

describe('settings catalogue', () => {
  it('has unique paths and a known category for every entry', () => {
    const paths = SETTINGS_CATALOG.map((entry) => entry.path);
    expect(new Set(paths).size).toBe(paths.length);
    const ids = new Set(CATEGORIES.map((category) => category.id));
    for (const entry of SETTINGS_CATALOG) expect(ids.has(entry.category)).toBe(true);
    for (const category of CATEGORIES) expect(entriesOf(category.id).length).toBeGreaterThan(0);
  });

  it('has a label and a help text for every entry', () => {
    for (const entry of SETTINGS_CATALOG) {
      expect(entry.label.trim()).not.toBe('');
      expect(entry.help.trim()).not.toBe('');
    }
  });

  it('only lists settings that exist, with a matching value type', () => {
    for (const entry of SETTINGS_CATALOG) {
      const value = getAtPath(store.getSnapshot().effective as never, entry.path);
      expect(value, entry.path).not.toBeUndefined();
      switch (entry.control.kind) {
        case 'boolean':
          expect(typeof value, entry.path).toBe('boolean');
          break;
        case 'number':
          expect(typeof value, entry.path).toBe('number');
          expect(value as number, entry.path).toBeGreaterThanOrEqual(entry.control.min);
          expect(value as number, entry.path).toBeLessThanOrEqual(entry.control.max);
          break;
        case 'choice':
          expect(
            entry.control.options.map((o) => o.value),
            entry.path,
          ).toContain(value);
          break;
        case 'color':
          expect(value, entry.path).toMatch(/^#[0-9a-fA-F]{6}$/);
          break;
        case 'intList':
        case 'hostList':
          expect(Array.isArray(value), entry.path).toBe(true);
          break;
      }
    }
  });

  it('only offers values the config engine accepts (bounds, options and lists)', async () => {
    for (const entry of SETTINGS_CATALOG) {
      const candidates: unknown[] = [];
      const { control } = entry;
      if (control.kind === 'boolean') candidates.push(true, false);
      if (control.kind === 'choice') candidates.push(...control.options.map((o) => o.value));
      if (control.kind === 'number') candidates.push(control.min, control.max);
      if (control.kind === 'color') candidates.push('#000000', '#FFFFFF', '#1a73e8');
      if (control.kind === 'hostList')
        candidates.push([], ['example.org'], ['a.example.org', 'b-1.local']);
      if (control.kind === 'intList')
        candidates.push([control.min], [control.max], [control.min, control.max]);
      for (const candidate of candidates) {
        const result = await store.setOverride(entry.path, candidate as never);
        expect(result.ok, `${entry.path} = ${JSON.stringify(candidate)}`).toBe(true);
        expect(store.getSnapshot().issues, entry.path).toHaveLength(0);
      }
    }
    expect((await store.resetAll()).ok).toBe(true);
  });

  it('rejects values just outside the bounds for the exactly bounded settings', async () => {
    for (const path of [
      'nfc.debounceMs',
      'storage.historyMaxEntries',
      'pwa.youtube.embedWidthPx',
    ]) {
      const entry = SETTINGS_CATALOG.find((e) => e.path === path);
      if (entry?.control.kind !== 'number') throw new Error(`${path} is not numeric`);
      expect((await store.setOverride(path, entry.control.min - 1)).ok, path).toBe(false);
      expect((await store.setOverride(path, entry.control.max + 1)).ok, path).toBe(false);
    }
  });

  it('category reset paths cover real roots', async () => {
    for (const category of CATEGORIES) {
      for (const path of category.resetPaths) {
        const reset = await store.resetOverride(path);
        expect(reset.ok, path).toBe(true);
      }
    }
  });

  it('puts every entry into exactly one reset scope', () => {
    for (const entry of SETTINGS_CATALOG) {
      const scopes = CATEGORIES.filter((category) =>
        category.resetPaths.some(
          (root) => entry.path === root || entry.path.startsWith(`${root}.`),
        ),
      );
      expect(
        scopes.map((s) => s.id),
        entry.path,
      ).toEqual([entry.category]);
    }
  });
});
