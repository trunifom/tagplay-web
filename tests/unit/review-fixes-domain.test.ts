import { describe, expect, it } from 'vitest';
import { validateTagAction } from '../../src/domain/actions/tag-action';
import { EXTRA_CONSTRAINTS, checkConstraint } from '../../src/domain/config/constraints';
import { brokenMappingIds, sortLibrary } from '../../src/domain/library/filter';
import { cleanTitle } from '../../src/domain/youtube/oembed';
import { parseShareParams } from '../../src/domain/youtube/share';
import { MAX_START_SECONDS, parseYouTubeUrl } from '../../src/domain/youtube/url-parser';
import { makeHistory, makeMapping } from './factories';
import { errorCode, unwrap } from './db-helper';

/** Regression tests for the findings of the content review of the domain layer. */

const ID = 'dQw4w9WgXcQ';
const link = `https://youtu.be/${ID}`;

describe('share target: empty or sloppy parameters', () => {
  it('uses the link in "text" when "url" is present but empty (Chrome sends unused fields empty)', () => {
    const search = `?title=&text=${encodeURIComponent(`Look at this ${link}`)}&url=`;
    const share = unwrap(parseShareParams(search));
    expect(share.parsed.videoId).toBe(ID);
    expect(share.title).toBe('Look at this');
  });

  it('treats a blank "url" like a missing one and prefers a filled "url"', () => {
    expect(
      unwrap(parseShareParams(`?url=%20%20&text=${encodeURIComponent(link)}`)).parsed.videoId,
    ).toBe(ID);
    const both = unwrap(
      parseShareParams(
        `?url=${encodeURIComponent(link)}&text=${encodeURIComponent('https://youtu.be/AAAAAAAAAAA')}`,
      ),
    );
    expect(both.parsed.videoId).toBe(ID);
  });

  it('drops the punctuation a sentence puts behind a link', () => {
    for (const tail of ['.', '!', ')', '…', '.)', ',']) {
      const text = encodeURIComponent(`Watch ${link}${tail}`);
      expect(unwrap(parseShareParams(`?text=${text}`)).parsed.videoId, tail).toBe(ID);
    }
  });

  it('still refuses a blank share', () => {
    expect(errorCode(parseShareParams('?url=&text='))).toBe('ERR_YT_INVALID_URL');
  });
});

describe('YouTube start offsets', () => {
  const start = (query: string) =>
    unwrap(parseYouTubeUrl(`${link}?${query}`, ['https'])).startSeconds;

  it('keeps plausible offsets', () => {
    expect(start('t=90')).toBe(90);
    expect(start('t=1h2m3s')).toBe(3723);
    expect(start(`t=${MAX_START_SECONDS}`)).toBe(MAX_START_SECONDS);
  });

  it('drops absurd offsets instead of producing "&t=1e+23"', () => {
    expect(start(`t=${MAX_START_SECONDS + 1}`)).toBeNull();
    const huge = unwrap(parseYouTubeUrl(`${link}?t=99999999999999999999999`, ['https']));
    expect(huge.startSeconds).toBeNull();
    expect(huge.canonicalUrl).not.toContain('e+');
  });

  it('a stored action is limited the same way', () => {
    const action = { type: 'youtube_video', videoId: ID, openMode: 'native_app' };
    expect(validateTagAction({ ...action, startSeconds: MAX_START_SECONDS }).ok).toBe(true);
    expect(validateTagAction({ ...action, startSeconds: MAX_START_SECONDS + 1 }).ok).toBe(false);
    expect(validateTagAction({ ...action, startSeconds: 1e23 }).ok).toBe(false);
  });
});

describe('imported platform hints', () => {
  const audio = {
    type: 'local_audio',
    relativePath: 'a.mp3',
    fileName: 'a.mp3',
    fileSizeBytes: 1,
    mimeType: 'audio/mpeg',
    resumePlayback: true,
  };

  it('keeps only the two known fields', () => {
    const hints = JSON.parse(
      '{"pwaOrigin":"fsa_directory","androidContentUri":null,"extra":{"deep":[1]},"__proto__":{"x":1}}',
    ) as unknown;
    const action = unwrap(validateTagAction({ ...audio, platformHints: hints }));
    expect(action).toMatchObject({
      platformHints: { pwaOrigin: 'fsa_directory', androidContentUri: null },
    });
    const kept = (action as { platformHints: object }).platformHints;
    expect(Object.keys(kept).sort()).toEqual(['androidContentUri', 'pwaOrigin']);
    expect(Object.getPrototypeOf(kept)).toBe(Object.prototype);
  });

  it('accepts an empty hints object', () => {
    const action = unwrap(validateTagAction({ ...audio, platformHints: {} }));
    expect((action as { platformHints: object }).platformHints).toEqual({});
  });
});

describe('oEmbed titles from outside', () => {
  it('removes bidirectional overrides, zero-width and C1 control characters', () => {
    expect(cleanTitle('safe‮gnp.exe‬')).toBe('safe gnp.exe');
    expect(cleanTitle('a​b⁦c⁩d﻿e\u0085f')).toBe('a b c d e f');
  });

  it('shortens by code points and never cuts an emoji in half', () => {
    const cut = cleanTitle('😀'.repeat(200));
    expect(cut.endsWith('…')).toBe(true);
    expect(cut.includes('�')).toBe(false);
    expect([...cut].every((char) => char === '😀' || char === '…')).toBe(true);
  });
});

describe('timestamps of imported data are compared as instants', () => {
  it('sorts the library by the real creation time (offsets, fractions)', () => {
    const a = makeMapping({ id: 'a', label: 'A', createdAt: '2026-11-30T10:00:00Z' });
    const b = makeMapping({ id: 'b', label: 'B', createdAt: '2026-11-30T10:00:00.500Z' });
    const c = makeMapping({ id: 'c', label: 'C', createdAt: '2026-11-30T12:00:00+02:00' }); // = 10:00:00Z
    const d = makeMapping({ id: 'd', label: 'D', createdAt: '2026-11-30T11:00:00Z' });
    // Text comparison would put "...10:00:00Z" after "...10:00:00.500Z" and "12:00+02:00" after "11:00Z".
    expect(sortLibrary([a, b, c, d], 'oldest').map((m) => m.id)).toEqual(['a', 'c', 'b', 'd']);
    expect(sortLibrary([a, b, c, d], 'newest').map((m) => m.id)).toEqual(['d', 'b', 'a', 'c']);
  });

  it('an unreadable timestamp counts as the oldest', () => {
    const bad = makeMapping({ id: 'bad', label: 'Bad', createdAt: 'not a date' });
    const ok = makeMapping({ id: 'ok', label: 'Ok', createdAt: '2026-01-01T00:00:00Z' });
    expect(sortLibrary([ok, bad], 'oldest').map((m) => m.id)).toEqual(['bad', 'ok']);
  });

  it('the latest scan decides whether a tile is broken, also across offsets', () => {
    const failed = makeHistory({
      mappingId: 'a',
      outcome: 'error',
      errorCode: 'ERR_MEDIA_FILE_NOT_FOUND',
      scannedAt: '2026-11-30T10:00:00.500Z',
    });
    const repaired = makeHistory({
      mappingId: 'a',
      outcome: 'success',
      errorCode: null,
      scannedAt: '2026-11-30T12:00:01+02:00', // = 10:00:01Z, later than the failure
    });
    expect(brokenMappingIds([failed, repaired]).size).toBe(0);
    expect(brokenMappingIds([repaired, failed]).size).toBe(0);
  });
});

describe('setting ranges that the settings screen and the domain agree on', () => {
  const accepts = (path: string, value: number) =>
    checkConstraint(value, EXTRA_CONSTRAINTS[path] ?? {}) === null;

  it.each([
    ['media.defaultSleepTimerMin', 1440, 1441], // the sleep timer itself refuses more than 24 h
    ['media.seekStepSeconds', 120, 121],
    ['media.resumeSaveIntervalSec', 120, 121],
    ['nfc.presenceCheckDelayMs', 5000, 5001],
    ['storage.backupReminderDays', 365, 366],
    ['storage.pwaOpfsCacheLimitMb', 5000, 5001],
  ])('%s: %i is the largest accepted value', (path, largest, tooLarge) => {
    expect(accepts(path, largest)).toBe(true);
    expect(accepts(path, tooLarge)).toBe(false);
  });
});
