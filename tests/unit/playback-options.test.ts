// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_PLAYBACK_OPTIONS,
  isLocalMediaAction,
  overriddenOptions,
  playbackOptionsOf,
  removeModeOf,
  rescanModeOf,
  resolveShuffle,
  supportsShuffle,
  withPlaybackOptions,
} from '../../src/domain/actions/playback-options';
import { validateTagAction } from '../../src/domain/actions/tag-action';
import type {
  LocalAudioAction,
  LocalFolderPlaylistAction,
  LocalVideoAction,
  TagAction,
} from '../../src/domain/actions/tag-action';
import { classifyFile, mimeTypeFor } from '../../src/domain/media/library';
import type { SameTagPolicy } from '../../src/domain/config/types';
import { youtubeUrlOf } from '../../src/domain/youtube/action-url';
import { setLanguage } from '../../src/ui/shared/i18n';
import { renderPlaybackOptions } from '../../src/ui/advanced/playback-options';
import { errorCode, unwrap } from './db-helper';

const audio: LocalAudioAction = {
  type: 'local_audio',
  relativePath: 'a/b.mp3',
  fileName: 'b.mp3',
  fileSizeBytes: 1,
  mimeType: 'audio/mpeg',
  resumePlayback: true,
};
const video: LocalVideoAction = {
  type: 'local_video',
  relativePath: 'a/b.mp4',
  fileName: 'b.mp4',
  fileSizeBytes: 1,
  mimeType: 'video/mp4',
  resumePlayback: true,
  preferredPiP: false,
};
const folder: LocalFolderPlaylistAction = {
  type: 'local_folder_playlist',
  relativeFolderPath: 'Hoerspiele',
  sortMode: 'name',
  shuffle: false,
  resumeTrackIndex: 3,
  resumePositionMs: 500,
};
const admin: TagAction = { type: 'modifier_admin_mode' };

describe('playback options of an action', () => {
  it('reads the options of local media; other actions have none', () => {
    expect(playbackOptionsOf(audio)).toEqual({
      repeat: null,
      shuffle: 'default',
      rescan: null,
      remove: null,
    });
    expect(playbackOptionsOf({ ...video, repeatMode: 'one' })).toEqual({
      repeat: 'one',
      shuffle: 'default',
      rescan: null,
      remove: null,
    });
    expect(playbackOptionsOf(folder)).toEqual({
      repeat: null,
      shuffle: 'default',
      rescan: null,
      remove: null,
    });
    expect(playbackOptionsOf(admin)).toBeNull();
    expect(isLocalMediaAction(admin)).toBe(false);
    expect(isLocalMediaAction(folder)).toBe(true);
    expect(supportsShuffle(folder)).toBe(true);
    expect(supportsShuffle(audio)).toBe(false);
  });

  it('understands the old contract flag: shuffle=true means "random"', () => {
    expect(playbackOptionsOf({ ...folder, shuffle: true })?.shuffle).toBe('on');
    expect(playbackOptionsOf({ ...folder, shuffle: true, shuffleMode: 'off' })?.shuffle).toBe(
      'off',
    );
  });

  it('writes the options and removes what is back at "default"', () => {
    const repeated = withPlaybackOptions(audio, {
      repeat: 'one',
      shuffle: 'default',
      rescan: null,
      remove: null,
    });
    expect(repeated).toEqual({ ...audio, repeatMode: 'one' });
    expect(
      withPlaybackOptions(repeated, {
        repeat: null,
        shuffle: 'default',
        rescan: null,
        remove: null,
      }),
    ).toEqual(audio);

    const random = withPlaybackOptions(folder, {
      repeat: 'all',
      shuffle: 'on',
      rescan: null,
      remove: null,
    });
    expect(random).toMatchObject({ repeatMode: 'all', shuffle: true, shuffleMode: 'on' });
    const ordered = withPlaybackOptions(random, {
      repeat: 'all',
      shuffle: 'off',
      rescan: null,
      remove: null,
    });
    expect(ordered).toMatchObject({ shuffle: false, shuffleMode: 'off' });
    const back = withPlaybackOptions(ordered, {
      repeat: null,
      shuffle: 'default',
      rescan: null,
      remove: null,
    });
    expect(back).toEqual(folder);
    expect('shuffleMode' in back).toBe(false);
    // the resume position is not touched
    expect(random).toMatchObject({ resumeTrackIndex: 3, resumePositionMs: 500 });
  });

  it('leaves other actions unchanged', () => {
    expect(
      withPlaybackOptions(admin, { repeat: 'one', shuffle: 'on', rescan: null, remove: null }),
    ).toBe(admin);
  });

  it('a single file has no random order: the shuffle part is ignored', () => {
    expect(
      withPlaybackOptions(audio, { repeat: null, shuffle: 'on', rescan: null, remove: null }),
    ).toEqual(audio);
  });

  it('lets the tag win over the general shuffle setting', () => {
    expect(resolveShuffle(folder, true)).toBe(true);
    expect(resolveShuffle(folder, false)).toBe(false);
    expect(resolveShuffle({ ...folder, shuffleMode: 'on' }, false)).toBe(true);
    expect(resolveShuffle({ ...folder, shuffleMode: 'off' }, true)).toBe(false);
  });

  it('reports which options a tag overrides', () => {
    const none = { repeat: false, shuffle: false, rescan: false, remove: false };
    expect(overriddenOptions(folder)).toEqual(none);
    expect(
      overriddenOptions({
        ...folder,
        repeatMode: 'all',
        shuffleMode: 'on',
        rescanMode: 'next',
        removeMode: 'continue',
      }),
    ).toEqual({ repeat: true, shuffle: true, rescan: true, remove: true });
    expect(overriddenOptions(admin)).toEqual(none);
  });

  it('reads and writes the scan-again and when-removed options', () => {
    const own = withPlaybackOptions(folder, {
      repeat: null,
      shuffle: 'default',
      rescan: 'next',
      remove: 'continue',
    });
    expect(own).toMatchObject({ rescanMode: 'next', removeMode: 'continue' });
    expect(playbackOptionsOf(own)).toMatchObject({ rescan: 'next', remove: 'continue' });
    expect(rescanModeOf(own)).toBe('next');
    expect(removeModeOf(own)).toBe('continue');
    expect(rescanModeOf(admin)).toBeNull();
    expect(removeModeOf(admin)).toBeNull();
    expect(rescanModeOf(folder)).toBeNull();
    // back at "default" the fields disappear again (an old reader sees the old tag)
    const back = withPlaybackOptions(own, DEFAULT_PLAYBACK_OPTIONS);
    expect(back).toEqual(folder);
    expect('rescanMode' in back).toBe(false);
    expect('removeMode' in back).toBe(false);
  });

  it('"next track" needs a playlist: it is dropped for a single file', () => {
    const file = withPlaybackOptions(audio, { ...DEFAULT_PLAYBACK_OPTIONS, rescan: 'next' });
    expect(file).toEqual(audio);
    const stop = withPlaybackOptions(audio, { ...DEFAULT_PLAYBACK_OPTIONS, rescan: 'stop' });
    expect(stop).toMatchObject({ rescanMode: 'stop' });
  });
});

describe('validation of the optional fields', () => {
  it('accepts valid options and keeps them', () => {
    const checked = unwrap(
      validateTagAction({ ...folder, repeatMode: 'all', shuffleMode: 'off' }),
    ) as LocalFolderPlaylistAction;
    expect(checked).toMatchObject({ repeatMode: 'all', shuffleMode: 'off' });
    expect(unwrap(validateTagAction({ ...audio, repeatMode: null }))).toMatchObject({
      repeatMode: null,
    });
  });

  it('accepts the media folder itself (empty folder path) as a playlist', () => {
    expect(unwrap(validateTagAction({ ...folder, relativeFolderPath: '' }))).toMatchObject({
      relativeFolderPath: '',
    });
    expect(errorCode(validateTagAction({ ...folder, relativeFolderPath: 5 }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
  });

  it('accepts and keeps rescanMode and removeMode, rejects unknown values', () => {
    const checked = unwrap(
      validateTagAction({ ...folder, rescanMode: 'next', removeMode: 'pause' }),
    );
    expect(checked).toMatchObject({ rescanMode: 'next', removeMode: 'pause' });
    expect(unwrap(validateTagAction({ ...audio, rescanMode: 'stop' }))).toMatchObject({
      rescanMode: 'stop',
    });
    expect(errorCode(validateTagAction({ ...audio, rescanMode: 'dance' }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(errorCode(validateTagAction({ ...folder, removeMode: 'explode' }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
  });

  it('accepts old actions without them', () => {
    expect(unwrap(validateTagAction(audio))).toEqual(audio);
  });

  it('rejects unknown values', () => {
    expect(errorCode(validateTagAction({ ...audio, repeatMode: 'forever' }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(errorCode(validateTagAction({ ...folder, shuffleMode: 'maybe' }))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
  });
});

describe('YouTube link of an action', () => {
  it('rebuilds the link for every YouTube action', () => {
    expect(
      youtubeUrlOf({ type: 'youtube_video', videoId: 'dQw4w9WgXcQ', openMode: 'native_app' }),
    ).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(
      youtubeUrlOf({
        type: 'youtube_video',
        videoId: 'dQw4w9WgXcQ',
        startSeconds: 90,
        openMode: 'native_app',
      }),
    ).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90');
    expect(youtubeUrlOf({ type: 'youtube_music_track', videoId: 'dQw4w9WgXcQ' })).toBe(
      'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
    );
    expect(
      youtubeUrlOf({ type: 'youtube_music_track', videoId: 'dQw4w9WgXcQ', playlistId: 'PLabc' }),
    ).toBe('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc');
    const playlist = {
      type: 'youtube_playlist',
      playlistId: 'PLabcdefghij',
      targetService: 'youtube',
      shuffle: false,
      autoplayHint: true,
    } as const;
    expect(youtubeUrlOf(playlist)).toBe('https://www.youtube.com/playlist?list=PLabcdefghij');
    expect(
      youtubeUrlOf({ ...playlist, targetService: 'youtube_music', firstVideoId: 'dQw4w9WgXcQ' }),
    ).toBe('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabcdefghij');
  });

  it('is null for everything else', () => {
    expect(youtubeUrlOf(admin)).toBeNull();
    expect(youtubeUrlOf(audio)).toBeNull();
  });
});

describe('more audio formats', () => {
  const settings = {
    audioExtensions: ['mp3', 'm4b', 'weba', 'amr', '3gp', 'wave', 'mka', 'mp2', 'mpga'],
    videoExtensions: ['mp4'],
  };
  it('knows the MIME type of the added extensions', () => {
    expect(mimeTypeFor('buch.m4b', '', 'audio')).toBe('audio/mp4');
    expect(mimeTypeFor('a.weba', '', 'audio')).toBe('audio/webm');
    expect(mimeTypeFor('a.amr', '', 'audio')).toBe('audio/amr');
    expect(mimeTypeFor('a.3gp', '', 'audio')).toBe('audio/3gpp');
    expect(mimeTypeFor('a.wave', '', 'audio')).toBe('audio/wav');
    expect(mimeTypeFor('a.mka', '', 'audio')).toBe('audio/x-matroska');
    expect(mimeTypeFor('a.mp2', '', 'audio')).toBe('audio/mpeg');
    expect(mimeTypeFor('a.mpga', '', 'audio')).toBe('audio/mpeg');
  });
  it('lists them as audio', () => {
    for (const name of ['a.m4b', 'a.weba', 'a.amr', 'a.3gp', 'a.wave', 'a.mka']) {
      expect(classifyFile(name, '', settings)).toBe('audio');
    }
  });
});

describe('playback options block (UI)', () => {
  beforeEach(() => document.body.replaceChildren());
  const baseGeneral = {
    rescan: 'toggle_pause' as SameTagPolicy,
    pauseOnRemove: true,
    showRemove: false,
  } as const;
  const general = { ...baseGeneral, repeat: 'off', shuffle: false } as const;
  /** The option selects without the template picker (the first select of the block). */
  const selects = (root: HTMLElement) => [...root.querySelectorAll('select')].slice(1);

  it('a file offers "Default" and "endless", names the general setting and returns null for default', () => {
    const field = renderPlaybackOptions({
      folder: false,
      initial: { repeat: null, shuffle: 'default', rescan: null, remove: null },
      general: { ...baseGeneral, repeat: 'all', shuffle: false },
    });
    document.body.append(field.element);
    expect(selects(field.element)).toHaveLength(2); // repeat and scan again; no random order for a single file
    const options = [...(selects(field.element)[0]?.options ?? [])].map((o) => o.textContent);
    expect(options).toEqual([
      'Standard (aktuell: endlos)',
      'Einmal abspielen, dann stoppen',
      'Endlos wiederholen',
    ]);
    expect(field.read()).toEqual({ repeat: null, shuffle: 'default', rescan: null, remove: null });
    const select = selects(field.element)[0] as HTMLSelectElement;
    select.value = 'one';
    expect(field.read().repeat).toBe('one');
  });

  it('a stored "all" is shown as "endless" for a single file', () => {
    const field = renderPlaybackOptions({
      folder: false,
      initial: { repeat: 'all', shuffle: 'default', rescan: null, remove: null },
      general,
    });
    expect((selects(field.element)[0] as HTMLSelectElement).value).toBe('one');
  });

  it('a folder offers repeat one/all and random order, preselected with what the tag has', () => {
    const field = renderPlaybackOptions({
      folder: true,
      initial: { repeat: 'all', shuffle: 'on', rescan: null, remove: null },
      general: { ...baseGeneral, repeat: 'one', shuffle: true },
    });
    const [repeat, shuffle] = selects(field.element);
    expect([...(repeat?.options ?? [])].map((o) => o.textContent)).toEqual([
      'Standard (aktuell: ein Titel)',
      'Nach dem letzten Titel stoppen',
      'Jeden Titel endlos wiederholen',
      'Ganze Playlist endlos wiederholen',
    ]);
    expect([...(shuffle?.options ?? [])].map((o) => o.textContent)).toEqual([
      'Standard (aktuell: zufällig)',
      'Zufällige Reihenfolge',
      'Immer der Reihe nach',
    ]);
    expect(field.read()).toEqual({ repeat: 'all', shuffle: 'on', rescan: null, remove: null });
    (shuffle as HTMLSelectElement).value = 'off';
    expect(field.read().shuffle).toBe('off');
    expect(field.element.textContent).toContain('Wiedergabe – erweitert');
  });

  it('is a collapsible section named by its heading; closed while nothing deviates', () => {
    const field = renderPlaybackOptions({
      folder: true,
      initial: { repeat: null, shuffle: 'default', rescan: null, remove: null },
      general,
    });
    const details = field.element as HTMLDetailsElement;
    expect(details.tagName).toBe('DETAILS');
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')?.textContent).toContain('Wiedergabe – erweitert');
  });

  it('summarises the state in the closed header and counts what deviates', () => {
    const field = renderPlaybackOptions({
      folder: true,
      initial: { repeat: null, shuffle: 'default', rescan: null, remove: null },
      general,
      title: '3 · Wiedergabe – erweitert',
    });
    document.body.append(field.element);
    const summary = field.element.querySelector('summary') as HTMLElement;
    expect(summary.textContent).toContain('3 · Wiedergabe – erweitert');
    expect(summary.textContent).toContain('Wiederholen: Standard · Reihenfolge: Standard');
    expect(summary.textContent).not.toContain('eigene');

    const [repeat, shuffle] = selects(field.element);
    (repeat as HTMLSelectElement).value = 'all';
    (shuffle as HTMLSelectElement).value = 'on';
    field.element.querySelector('div')?.dispatchEvent(new Event('change', { bubbles: true }));
    (repeat as HTMLSelectElement).dispatchEvent(new Event('change', { bubbles: true }));
    expect(summary.textContent).toContain('Wiederholen: Playlist endlos · Reihenfolge: zufällig');
    expect(summary.textContent).toContain('2 eigene');
  });

  it('opens by itself when the tag deviates and resets everything to "Standard"', () => {
    const field = renderPlaybackOptions({
      folder: true,
      initial: { repeat: 'one', shuffle: 'off', rescan: null, remove: null },
      general,
    });
    document.body.append(field.element);
    const details = field.element as HTMLDetailsElement;
    expect(details.open).toBe(true);
    expect(details.querySelector('summary')?.textContent).toContain(
      'Wiederholen: Titel endlos · Reihenfolge: der Reihe nach',
    );
    const reset = [...field.element.querySelectorAll('button')].find(
      (b) => b.textContent === 'Alles auf Standard',
    ) as HTMLButtonElement;
    expect(reset.hidden).toBe(false);
    reset.click();
    expect(field.read()).toEqual({ repeat: null, shuffle: 'default', rescan: null, remove: null });
    expect(details.querySelector('summary')?.textContent).not.toContain('eigene');
    expect(reset.hidden).toBe(true);
  });

  it('explains each field behind an (i) button', () => {
    const field = renderPlaybackOptions({
      folder: true,
      initial: { repeat: null, shuffle: 'default', rescan: null, remove: null },
      general,
    });
    document.body.append(field.element);
    const infos = [...field.element.querySelectorAll('button[aria-expanded]')] as HTMLElement[];
    expect(infos.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Hilfe: Vorlage',
      'Hilfe: Wiederholen',
      'Hilfe: Reihenfolge',
      'Hilfe: Erneut scannen',
    ]);
    infos[1]?.click();
    expect(field.element.textContent).toContain('Beispiel: „Ganze Playlist endlos“');
  });

  it('shows the file wording for a single file', () => {
    const field = renderPlaybackOptions({
      folder: false,
      initial: { repeat: 'one', shuffle: 'default', rescan: null, remove: null },
      general,
    });
    expect(field.element.querySelector('summary')?.textContent).toContain('Wiederholen: endlos');
    expect(field.element.querySelectorAll('button[aria-expanded]')).toHaveLength(3);
  });

  it('offers what a repeated scan does; "next track" only for a folder', () => {
    const folderField = renderPlaybackOptions({
      folder: true,
      initial: DEFAULT_PLAYBACK_OPTIONS,
      general: { ...baseGeneral, repeat: 'off', shuffle: false, rescan: 'restart' },
    });
    const rescan = selects(folderField.element)[2] as HTMLSelectElement;
    expect([...rescan.options].map((o) => o.textContent)).toEqual([
      'Standard (aktuell: von vorn)',
      'Pause / Weiter',
      'Stoppen',
      'Von vorn starten',
      'Nächster Titel',
      'Nichts tun',
    ]);
    rescan.value = 'next';
    expect(folderField.read().rescan).toBe('next');

    const fileField = renderPlaybackOptions({
      folder: false,
      initial: DEFAULT_PLAYBACK_OPTIONS,
      general,
    });
    const fileRescan = selects(fileField.element)[1] as HTMLSelectElement;
    expect([...fileRescan.options].map((o) => o.value)).toEqual([
      '',
      'toggle_pause',
      'stop',
      'restart',
      'ignore',
    ]);
  });

  it('counts the scan-again choice and shows it in the summary', () => {
    const field = renderPlaybackOptions({
      folder: true,
      initial: { ...DEFAULT_PLAYBACK_OPTIONS, rescan: 'stop' },
      general,
    });
    expect(field.element.querySelector('summary')?.textContent).toContain('Erneut scannen: Stopp');
    expect(field.element.querySelector('summary')?.textContent).toContain('1 eigene');
    expect((field.element as HTMLDetailsElement).open).toBe(true);
  });

  it('hides "When removed" until it is switched on in the settings', () => {
    const hidden = renderPlaybackOptions({
      folder: true,
      initial: DEFAULT_PLAYBACK_OPTIONS,
      general,
    });
    expect(hidden.element.textContent).not.toContain('Beim Entfernen');
    expect(hidden.read().remove).toBeNull();

    const shown = renderPlaybackOptions({
      folder: true,
      initial: DEFAULT_PLAYBACK_OPTIONS,
      general: { ...general, showRemove: true, pauseOnRemove: false },
    });
    const remove = selects(shown.element)[3] as HTMLSelectElement;
    expect([...remove.options].map((o) => o.textContent)).toEqual([
      'Standard (aktuell: weiterspielen)',
      'Pausieren',
      'Weiterspielen',
    ]);
    remove.value = 'pause';
    remove.dispatchEvent(new Event('change', { bubbles: true }));
    expect(shown.read().remove).toBe('pause');
    expect(shown.element.querySelector('summary')?.textContent).toContain(
      'Beim Entfernen: pausieren',
    );
  });

  it('a tag that already has "When removed" shows it even when it is switched off', () => {
    const field = renderPlaybackOptions({
      folder: true,
      initial: { ...DEFAULT_PLAYBACK_OPTIONS, remove: 'continue' },
      general,
    });
    expect(field.element.textContent).toContain('Beim Entfernen');
    expect(field.read().remove).toBe('continue');
    const reset = [...field.element.querySelectorAll('button')].find(
      (b) => b.textContent === 'Alles auf Standard',
    ) as HTMLButtonElement;
    reset.click();
    expect(field.read().remove).toBeNull();
  });

  describe('templates', () => {
    const picker = (root: HTMLElement) => root.querySelector('select') as HTMLSelectElement;
    const pick = (root: HTMLElement, value: string): void => {
      picker(root).value = value;
      picker(root).dispatchEvent(new Event('change', { bubbles: true }));
    };

    it('offers the templates of a folder, in order, with "custom" last', () => {
      const field = renderPlaybackOptions({
        folder: true,
        initial: DEFAULT_PLAYBACK_OPTIONS,
        general,
      });
      expect([...picker(field.element).options].map((o) => o.value)).toEqual([
        'default',
        'story',
        'music',
        'lullaby',
        'custom',
      ]);
      expect([...picker(field.element).options].map((o) => o.textContent)).toEqual([
        'Alles Standard',
        'Hörspiel / Hörbuch',
        'Musik-Playlist',
        'Einschlaflied',
        'Eigene Einstellung',
      ]);
      expect(picker(field.element).value).toBe('default');
    });

    it('a single file is not offered the music template', () => {
      const field = renderPlaybackOptions({
        folder: false,
        initial: DEFAULT_PLAYBACK_OPTIONS,
        general,
      });
      expect([...picker(field.element).options].map((o) => o.value)).toEqual([
        'default',
        'story',
        'lullaby',
        'custom',
      ]);
    });

    it('picking a template sets several fields at once, explains it and names it in the summary', () => {
      const field = renderPlaybackOptions({
        folder: true,
        initial: DEFAULT_PLAYBACK_OPTIONS,
        general,
      });
      document.body.append(field.element);
      pick(field.element, 'music');
      expect(field.read()).toEqual({ repeat: 'all', shuffle: 'on', rescan: 'next', remove: null });
      expect(field.element.textContent).toContain('Zufällige Reihenfolge, Playlist endlos');
      const summary = field.element.querySelector('summary')?.textContent ?? '';
      expect(summary).toContain('Vorlage: Musik-Playlist');
      expect(summary).toContain('3 eigene');
      expect(selects(field.element).map((s) => s.value)).toEqual(['all', 'on', 'next']);
    });

    it('the values stay adjustable: changing one turns the template into "custom"', () => {
      const field = renderPlaybackOptions({
        folder: true,
        initial: DEFAULT_PLAYBACK_OPTIONS,
        general,
      });
      document.body.append(field.element);
      pick(field.element, 'story');
      const repeat = selects(field.element)[0] as HTMLSelectElement;
      repeat.value = 'one';
      repeat.dispatchEvent(new Event('change', { bubbles: true }));
      expect(picker(field.element).value).toBe('custom');
      expect(field.element.querySelector('summary')?.textContent).not.toContain('Vorlage:');
      // choosing "custom" itself changes nothing
      pick(field.element, 'custom');
      expect(field.read().repeat).toBe('one');
    });

    it('recognises the template a tag already has when the block opens', () => {
      const field = renderPlaybackOptions({
        folder: true,
        initial: { repeat: 'all', shuffle: 'off', rescan: 'stop', remove: null },
        general,
      });
      expect(picker(field.element).value).toBe('lullaby');
      expect(field.element.textContent).toContain(
        'Endlos, der Reihe nach. Erneut scannen: Stoppen.',
      );
    });

    it('"All default" clears the three fields but keeps a set "when removed"', () => {
      const field = renderPlaybackOptions({
        folder: true,
        initial: { repeat: 'all', shuffle: 'on', rescan: 'next', remove: 'continue' },
        general,
      });
      pick(field.element, 'default');
      expect(field.read()).toEqual({
        repeat: null,
        shuffle: 'default',
        rescan: null,
        remove: 'continue',
      });
    });

    it('a template leaves "when removed" alone', () => {
      const field = renderPlaybackOptions({
        folder: true,
        initial: { ...DEFAULT_PLAYBACK_OPTIONS, remove: 'pause' },
        general,
      });
      pick(field.element, 'story');
      expect(field.read().remove).toBe('pause');
    });

    it('is explained by an (i) and the file templates use the file wording', () => {
      const field = renderPlaybackOptions({
        folder: false,
        initial: DEFAULT_PLAYBACK_OPTIONS,
        general,
      });
      document.body.append(field.element);
      pick(field.element, 'lullaby');
      expect(field.read()).toEqual({
        repeat: 'one',
        shuffle: 'default',
        rescan: 'stop',
        remove: null,
      });
      const info = field.element.querySelector(
        'button[aria-label="Hilfe: Vorlage"]',
      ) as HTMLElement;
      info.click();
      expect(field.element.textContent).toContain('Eine Vorlage setzt mehrere Werte auf einmal');
    });

    it('speaks English', () => {
      setLanguage('en');
      try {
        const field = renderPlaybackOptions({
          folder: true,
          initial: DEFAULT_PLAYBACK_OPTIONS,
          general,
        });
        expect([...picker(field.element).options].map((o) => o.textContent)).toContain(
          'Music playlist',
        );
      } finally {
        setLanguage('de');
      }
    });
  });
});
