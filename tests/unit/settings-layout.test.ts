import { describe, expect, it } from 'vitest';
import { SETTINGS_CATALOG } from '../../src/domain/config/catalog';
import {
  SETTINGS_LAYOUT,
  resolveLayout,
  validateLayout,
} from '../../src/domain/config/settings-layout';
import type { SettingsLayout } from '../../src/domain/config/settings-layout';

describe('settings layout', () => {
  it('places every catalogue entry exactly once (or hides it on purpose)', () => {
    expect(validateLayout()).toEqual([]);
  });

  it('keeps the groups small enough to read (at most 13 entries) and the first group open', () => {
    for (const group of SETTINGS_LAYOUT.groups) {
      expect(group.entries.length, group.id).toBeLessThanOrEqual(13);
    }
    expect(SETTINGS_LAYOUT.groups[0]?.open).toBe(true);
    expect(SETTINGS_LAYOUT.groups.filter((g) => g.open === true)).toHaveLength(1);
  });

  it('has the everyday groups first and the expert groups after them', () => {
    const levels = SETTINGS_LAYOUT.groups.map((g) => g.level);
    const firstExpert = levels.indexOf('expert');
    expect(firstExpert).toBeGreaterThan(0);
    expect(levels.slice(firstExpert).every((level) => level === 'expert')).toBe(true);
  });

  it('puts all playback defaults into one group', () => {
    const playback = SETTINGS_LAYOUT.groups.find((g) => g.id === 'playback');
    for (const path of [
      'pwa.media.repeatMode',
      'pwa.media.shuffle',
      'nfc.sameTagPolicy',
      'nfc.pauseOnTagRemoved',
    ]) {
      expect(playback?.entries).toContain(path);
    }
  });

  it('resolves entries in layout order', () => {
    const resolved = resolveLayout();
    expect(resolved.map((g) => g.id)).toEqual(SETTINGS_LAYOUT.groups.map((g) => g.id));
    expect(resolved[0]?.entries.map((e) => e.path)).toEqual([
      ...SETTINGS_LAYOUT.groups[0]!.entries,
    ]);
    const total = resolved.reduce((sum, g) => sum + g.entries.length, 0);
    expect(total).toBe(SETTINGS_CATALOG.length);
  });

  it('hides entries and drops groups that become empty; unknown paths are skipped', () => {
    const layout: SettingsLayout = {
      groups: [
        {
          id: 'a',
          level: 'main',
          title: 'A',
          description: '',
          entries: ['nfc.debounceMs', 'nope'],
        },
        { id: 'b', level: 'main', title: 'B', description: '', entries: ['nfc.vibrateOnScan'] },
      ],
      hidden: ['nfc.vibrateOnScan'],
    };
    const resolved = resolveLayout(layout);
    expect(resolved.map((g) => g.id)).toEqual(['a']);
    expect(resolved[0]?.entries.map((e) => e.path)).toEqual(['nfc.debounceMs']);
  });

  it('reports every kind of mistake', () => {
    const layout: SettingsLayout = {
      groups: [
        {
          id: 'a',
          level: 'main',
          title: 'A',
          description: '',
          entries: ['nfc.debounceMs', 'nope', 'nfc.debounceMs'],
        },
        { id: 'a', level: 'main', title: 'A2', description: '', entries: ['nfc.vibrateOnScan'] },
      ],
      hidden: ['nfc.vibrateOnScan', 'also-nope'],
    };
    const problems = validateLayout(layout);
    expect(problems).toContain('duplicate group id: a');
    expect(problems).toContain('unknown path in a: nope');
    expect(problems.some((p) => p.startsWith('placed twice: nfc.debounceMs'))).toBe(true);
    expect(problems).toContain('unknown hidden path: also-nope');
    expect(problems).toContain('hidden and placed: nfc.vibrateOnScan');
    expect(problems).toContain('not placed: nfc.sameTagPolicy');
  });

  it('a deliberately hidden entry is not a problem', () => {
    const all = SETTINGS_LAYOUT.groups.map((g) => ({
      ...g,
      entries: g.entries.filter((p) => p !== 'pwa.share.enabled'),
    }));
    expect(validateLayout({ groups: all, hidden: ['pwa.share.enabled'] })).toEqual([]);
  });
});
