import { describe, expect, it } from 'vitest';
import { DEFAULT_PLAYBACK_OPTIONS } from '../../src/domain/actions/playback-options';
import {
  PLAYBACK_PRESET_IDS,
  matchPreset,
  presetOptions,
  presetsFor,
} from '../../src/domain/actions/playback-presets';

describe('playback presets', () => {
  it('offers music only for folders; story and lullaby for both', () => {
    expect(presetsFor(true)).toEqual(['story', 'music', 'lullaby']);
    expect(presetsFor(false)).toEqual(['story', 'lullaby']);
  });

  it('sets several options at once for a folder', () => {
    expect(presetOptions('story', true, DEFAULT_PLAYBACK_OPTIONS)).toEqual({
      repeat: 'off',
      shuffle: 'off',
      rescan: 'toggle_pause',
      remove: null,
    });
    expect(presetOptions('music', true, DEFAULT_PLAYBACK_OPTIONS)).toEqual({
      repeat: 'all',
      shuffle: 'on',
      rescan: 'next',
      remove: null,
    });
    expect(presetOptions('lullaby', true, DEFAULT_PLAYBACK_OPTIONS)).toEqual({
      repeat: 'all',
      shuffle: 'off',
      rescan: 'stop',
      remove: null,
    });
  });

  it('a single file never gets random order or "next track"', () => {
    for (const id of presetsFor(false)) {
      const options = presetOptions(id, false, DEFAULT_PLAYBACK_OPTIONS);
      expect(options.shuffle).toBe('default');
      expect(options.rescan).not.toBe('next');
    }
    expect(presetOptions('lullaby', false, DEFAULT_PLAYBACK_OPTIONS)).toMatchObject({
      repeat: 'one',
      rescan: 'stop',
    });
  });

  it('a profile that is not offered for this kind yields plain defaults', () => {
    expect(presetOptions('music', false, DEFAULT_PLAYBACK_OPTIONS)).toEqual(
      DEFAULT_PLAYBACK_OPTIONS,
    );
  });

  it('keeps the tag\'s own "when removed" choice', () => {
    const current = { ...DEFAULT_PLAYBACK_OPTIONS, remove: 'continue' as const };
    expect(presetOptions('story', true, current).remove).toBe('continue');
  });

  it('recognises the profile the options equal, and nothing for a custom mix', () => {
    for (const folder of [true, false]) {
      for (const id of presetsFor(folder)) {
        expect(matchPreset(presetOptions(id, folder, DEFAULT_PLAYBACK_OPTIONS), folder)).toBe(id);
      }
    }
    expect(matchPreset(DEFAULT_PLAYBACK_OPTIONS, true)).toBeNull();
    expect(matchPreset({ ...DEFAULT_PLAYBACK_OPTIONS, repeat: 'all' }, true)).toBeNull();
  });

  it('"when removed" does not affect the match', () => {
    const options = {
      ...presetOptions('music', true, DEFAULT_PLAYBACK_OPTIONS),
      remove: 'pause' as const,
    };
    expect(matchPreset(options, true)).toBe('music');
  });

  it('knows exactly the documented ids', () => {
    expect([...PLAYBACK_PRESET_IDS]).toEqual(['story', 'music', 'lullaby']);
  });
});
