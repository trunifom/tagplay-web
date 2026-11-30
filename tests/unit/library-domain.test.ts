import { describe, expect, it } from 'vitest';
import type { TagAction } from '../../src/domain/actions/tag-action';
import {
  ACTION_BADGES,
  LIBRARY_FILTERS,
  actionSummary,
  brokenMappingIds,
  matchesFilter,
  searchLibrary,
} from '../../src/domain/library/filter';
import { inspectTag } from '../../src/domain/library/inspector';
import type { NormalizedTag } from '../../src/domain/nfc/normalizer';
import { ACTION_TYPES } from '../../src/domain/actions/tag-action';
import { makeHistory, makeMapping } from './factories';

const audio: TagAction = {
  type: 'local_audio',
  relativePath: 'Hoerspiele/pumuckl_01.mp3',
  fileName: 'pumuckl_01.mp3',
  fileSizeBytes: 1,
  mimeType: 'audio/mpeg',
  resumePlayback: true,
};
const video: TagAction = {
  type: 'local_video',
  relativePath: 'Filme/film.mp4',
  fileName: 'film.mp4',
  fileSizeBytes: 1,
  mimeType: 'video/mp4',
  resumePlayback: true,
  preferredPiP: false,
};
const folder: TagAction = {
  type: 'local_folder_playlist',
  relativeFolderPath: 'Hoerspiele',
  sortMode: 'default',
  shuffle: false,
  resumeTrackIndex: 0,
  resumePositionMs: 0,
};
const yt: TagAction = { type: 'youtube_video', videoId: 'dQw4w9WgXcQ', openMode: 'native_app' };
const ytm: TagAction = { type: 'youtube_music_track', videoId: 'dQw4w9WgXcQ', playlistId: null };
const plYt: TagAction = {
  type: 'youtube_playlist',
  playlistId: 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI',
  firstVideoId: null,
  targetService: 'youtube',
  shuffle: false,
  autoplayHint: true,
};
const plYtm: TagAction = { ...plYt, targetService: 'youtube_music' };
const sleep: TagAction = {
  type: 'modifier_sleep_timer',
  durationMinutes: 20,
  finishCurrentTrack: true,
};
const control: TagAction = { type: 'modifier_playback_control', command: 'stop' };
const admin: TagAction = { type: 'modifier_admin_mode' };
const hook: TagAction = {
  type: 'webhook_http',
  url: 'https://example.org/hook',
  method: 'POST',
  timeoutMs: 1000,
  requiresConfirmation: true,
};

describe('filters', () => {
  const none = new Set<string>();
  const cases: Array<[string, TagAction, string[]]> = [
    ['audio', audio, ['all', 'audio']],
    ['folder playlist', folder, ['all', 'audio']],
    ['video', video, ['all', 'video']],
    ['youtube video', yt, ['all', 'youtube']],
    ['youtube music track', ytm, ['all', 'youtube_music']],
    ['youtube playlist', plYt, ['all', 'youtube']],
    ['youtube music playlist', plYtm, ['all', 'youtube_music']],
    ['sleep timer', sleep, ['all', 'modifier']],
    ['playback control', control, ['all', 'modifier']],
    ['admin card', admin, ['all', 'modifier']],
    ['webhook', hook, ['all']],
  ];
  for (const [name, action, expected] of cases) {
    it(`${name} is in: ${expected.join(', ')}`, () => {
      const mapping = makeMapping({ action });
      const hits = LIBRARY_FILTERS.filter((f) => matchesFilter(mapping, f, none));
      expect(hits).toEqual(LIBRARY_FILTERS.filter((f) => expected.includes(f)));
    });
  }

  it('"broken" uses the supplied ids', () => {
    const mapping = makeMapping({ action: audio });
    expect(matchesFilter(mapping, 'broken', new Set([mapping.id]))).toBe(true);
    expect(matchesFilter(mapping, 'broken', none)).toBe(false);
  });

  it('every action type has a badge and a summary', () => {
    for (const type of ACTION_TYPES) expect(ACTION_BADGES[type].icon).not.toBe('');
    for (const action of [audio, video, folder, yt, ytm, plYt, sleep, control, admin, hook]) {
      expect(actionSummary(action)).not.toBe('');
    }
    expect(actionSummary({ ...folder, relativeFolderPath: '' })).toBe('/');
  });
});

describe('brokenMappingIds', () => {
  it('flags mappings whose latest scan could not reach the media', () => {
    const history = [
      makeHistory({
        mappingId: 'a',
        outcome: 'error',
        errorCode: 'ERR_MEDIA_FILE_NOT_FOUND',
        scannedAt: '2026-11-30T10:00:00Z',
      }),
      makeHistory({
        mappingId: 'b',
        outcome: 'error',
        errorCode: 'ERR_MEDIA_PERMISSION_REVOKED',
        scannedAt: '2026-11-30T10:00:00Z',
      }),
      makeHistory({
        mappingId: 'c',
        outcome: 'error',
        errorCode: 'ERR_NFC_TAG_LOST',
        scannedAt: '2026-11-30T10:00:00Z',
      }),
      makeHistory({ mappingId: 'd', outcome: 'success', errorCode: null }),
      makeHistory({ mappingId: null, outcome: 'unknown', errorCode: null }),
    ];
    expect([...brokenMappingIds(history)].sort()).toEqual(['a', 'b']);
  });

  it('a later success repairs the flag, whatever the order of the list', () => {
    const failed = makeHistory({
      mappingId: 'a',
      outcome: 'error',
      errorCode: 'ERR_MEDIA_FILE_NOT_FOUND',
      scannedAt: '2026-11-30T10:00:00Z',
    });
    const fixed = makeHistory({
      mappingId: 'a',
      outcome: 'success',
      errorCode: null,
      scannedAt: '2026-11-30T11:00:00Z',
    });
    expect(brokenMappingIds([failed, fixed]).size).toBe(0);
    expect(brokenMappingIds([fixed, failed]).size).toBe(0);
    const later = { ...failed, id: 'x', scannedAt: '2026-11-30T12:00:00Z' };
    expect(brokenMappingIds([fixed, later, failed]).has('a')).toBe(true);
  });
});

describe('searchLibrary', () => {
  const mappings = [
    makeMapping({ label: 'Pumuckl Folge 1', action: audio }),
    makeMapping({ label: 'Urlaubsfilm', action: video }),
    makeMapping({ label: 'Tanzlied', action: yt }),
  ];
  const run = (query: string, filter: 'all' | 'audio' | 'video' = 'all') =>
    searchLibrary(mappings, { query, filter, brokenIds: new Set() }).map((m) => m.label);

  it('finds by label, case-insensitive and by every word', () => {
    expect(run('pumuckl')).toEqual(['Pumuckl Folge 1']);
    expect(run('FOLGE pumuckl')).toEqual(['Pumuckl Folge 1']);
    expect(run('pumuckl film')).toEqual([]);
  });
  it('finds by file name, video id, tag key and action type', () => {
    expect(run('pumuckl_01')).toEqual(['Pumuckl Folge 1']);
    expect(run('dQw4w9')).toEqual(['Tanzlied']);
    expect(run(mappings[1]?.tagKey ?? '')).toEqual(['Urlaubsfilm']);
    expect(run('local_video')).toEqual(['Urlaubsfilm']);
  });
  it('combines text and chip, ignores blanks', () => {
    expect(run('  ', 'audio')).toEqual(['Pumuckl Folge 1']);
    expect(run('film', 'audio')).toEqual([]);
    expect(run('')).toHaveLength(3);
  });
  it('stays far below 50 ms for 2000 mappings', () => {
    const many = Array.from({ length: 2000 }, (_, i) =>
      makeMapping({ label: `Titel ${i}`, action: audio }),
    );
    const start = performance.now();
    const hits = searchLibrary(many, { query: 'titel 19', filter: 'audio', brokenIds: new Set() });
    expect(performance.now() - start).toBeLessThan(50);
    expect(hits.length).toBeGreaterThan(0);
  });
});

describe('inspectTag', () => {
  const tag = (uidHex: string, isRandomUid: boolean): NormalizedTag => ({
    tagKey: `uid:${uidHex}`,
    uidHex,
    byteLength: uidHex.length / 2,
    isRandomUid,
    techHint: 'NFC_A_NTAG',
  });

  it('shows MSB and LSB order and the byte length', () => {
    expect(inspectTag(tag('0485C85A402B80', false))).toMatchObject({
      uidMsb: '04:85:C8:5A:40:2B:80',
      uidLsb: '80:2B:40:5A:C8:85:04',
      byteLength: 7,
      randomUidNote: null,
    });
  });
  it('explains random UIDs', () => {
    const result = inspectTag(tag('08A1B2C3', true));
    expect(result.isRandomUid).toBe(true);
    expect(result.randomUidNote).toContain('Zufalls-UID');
    expect(result.uidLsb).toBe('C3:B2:A1:08');
  });
  it('handles an empty UID', () => {
    expect(inspectTag({ ...tag('', false), byteLength: 0 }).uidMsb).toBe('');
  });
});
