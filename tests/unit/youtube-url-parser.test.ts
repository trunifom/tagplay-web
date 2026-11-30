import { describe, expect, it } from 'vitest';
import fixtures from '../../test-fixtures/youtube-urls.fixtures.json';
import { parseYouTubeUrl } from '../../src/domain/youtube/url-parser';
import type { ParsedYouTubeUrl } from '../../src/domain/youtube/url-parser';

const ALLOWED = ['https', 'vnd.youtube'];
const ID = 'dQw4w9WgXcQ';
const PLAYLIST = 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI';

function parse(input: string, schemes: readonly string[] = ALLOWED): ParsedYouTubeUrl {
  const result = parseYouTubeUrl(input, schemes);
  if (!result.ok) throw new Error(`expected success for ${input}: ${result.error.code}`);
  return result.value;
}

function errorCode(input: string, schemes: readonly string[] = ALLOWED): string | null {
  const result = parseYouTubeUrl(input, schemes);
  return result.ok ? null : result.error.code;
}

describe('parseYouTubeUrl: geteilte Fixtures (youtube-urls.fixtures.json)', () => {
  for (const testCase of fixtures.cases) {
    it(testCase.name, () => {
      const result = parseYouTubeUrl(testCase.input, ALLOWED);
      if ('expectedError' in testCase) {
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error.code).toBe(testCase.expectedError);
        return;
      }
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.service).toBe(testCase.expectedService);
      if ('expectedVideoId' in testCase)
        expect(result.value.videoId).toBe(testCase.expectedVideoId);
      if ('expectedPlaylistId' in testCase)
        expect(result.value.playlistId).toBe(testCase.expectedPlaylistId);
      if ('expectedStartSeconds' in testCase) {
        expect(result.value.startSeconds).toBe(testCase.expectedStartSeconds);
      }
    });
  }
});

describe('parseYouTubeUrl: unterstuetzte Formate', () => {
  it('watch?v=', () => {
    expect(parse(`https://www.youtube.com/watch?v=${ID}`)).toMatchObject({
      service: 'youtube',
      kind: 'video',
      videoId: ID,
      playlistId: null,
      startSeconds: null,
    });
  });

  it('youtu.be/', () => {
    expect(parse(`https://youtu.be/${ID}`)).toMatchObject({ service: 'youtube', videoId: ID });
  });

  it('/shorts/, /embed/ und /live/', () => {
    for (const path of ['shorts', 'embed', 'live']) {
      expect(parse(`https://www.youtube.com/${path}/${ID}`)).toMatchObject({ videoId: ID });
    }
  });

  it('music.youtube.com watch', () => {
    expect(parse(`https://music.youtube.com/watch?v=${ID}`)).toMatchObject({
      service: 'youtube_music',
      kind: 'video',
      videoId: ID,
    });
  });

  it('playlist?list=', () => {
    expect(parse(`https://www.youtube.com/playlist?list=${PLAYLIST}`)).toMatchObject({
      service: 'youtube',
      kind: 'playlist',
      videoId: null,
      playlistId: PLAYLIST,
    });
  });

  it('kombiniertes v= + list=', () => {
    expect(parse(`https://www.youtube.com/watch?v=${ID}&list=${PLAYLIST}`)).toMatchObject({
      kind: 'video_in_playlist',
      videoId: ID,
      playlistId: PLAYLIST,
    });
  });

  it('akzeptiert m.youtube.com und youtube.com ohne www', () => {
    expect(parse(`https://m.youtube.com/watch?v=${ID}`).videoId).toBe(ID);
    expect(parse(`https://youtube.com/watch?v=${ID}`).videoId).toBe(ID);
  });

  it('akzeptiert vnd.youtube-Links (mit und ohne //)', () => {
    expect(parse(`vnd.youtube:${ID}`)).toMatchObject({ service: 'youtube', videoId: ID });
    expect(parse(`vnd.youtube://${ID}`)).toMatchObject({ service: 'youtube', videoId: ID });
  });

  it('trimmt Leerraum um die Eingabe', () => {
    expect(parse(`  https://youtu.be/${ID}\n`).videoId).toBe(ID);
  });
});

describe('parseYouTubeUrl: Bereinigung (?si= entfernen, v/list/t behalten)', () => {
  it('entfernt si und baut eine kanonische URL', () => {
    expect(parse(`https://music.youtube.com/watch?v=${ID}&si=abc`).canonicalUrl).toBe(
      `https://music.youtube.com/watch?v=${ID}`,
    );
    expect(parse(`https://youtu.be/${ID}?si=stripme&t=90`).canonicalUrl).toBe(
      `https://www.youtube.com/watch?v=${ID}&t=90`,
    );
  });

  it('behaelt list und t', () => {
    expect(
      parse(`https://www.youtube.com/watch?si=x&t=90&list=${PLAYLIST}&v=${ID}`).canonicalUrl,
    ).toBe(`https://www.youtube.com/watch?v=${ID}&list=${PLAYLIST}&t=90`);
  });

  it('baut Playlist-URLs ohne Video', () => {
    expect(parse(`https://music.youtube.com/playlist?list=${PLAYLIST}&si=test`).canonicalUrl).toBe(
      `https://music.youtube.com/playlist?list=${PLAYLIST}`,
    );
  });

  it('entfernt fremde Tracking-Parameter', () => {
    expect(
      parse(`https://www.youtube.com/watch?v=${ID}&utm_source=x&feature=share`).canonicalUrl,
    ).toBe(`https://www.youtube.com/watch?v=${ID}`);
  });
});

describe('parseYouTubeUrl: Startzeit', () => {
  const seconds = (suffix: string): number | null =>
    parse(`https://youtu.be/${ID}?${suffix}`).startSeconds;

  it('versteht Sekunden, Suffixe und zusammengesetzte Angaben', () => {
    expect(seconds('t=90')).toBe(90);
    expect(seconds('t=90s')).toBe(90);
    expect(seconds('t=1m30s')).toBe(90);
    expect(seconds('t=1h2m3s')).toBe(3723);
    expect(seconds('start=45')).toBe(45);
    expect(seconds('t=0')).toBe(0);
  });

  it('ignoriert ungueltige Zeitangaben', () => {
    expect(seconds('t=abc')).toBeNull();
    expect(seconds('t=')).toBeNull();
    expect(seconds('t=-5')).toBeNull();
    expect(seconds('t=1x')).toBeNull();
  });
});

describe('parseYouTubeUrl: Ablehnung unsicherer oder ungueltiger Eingaben (ERR_YT_INVALID_URL)', () => {
  it('weist unsichere Schemata ab', () => {
    for (const input of [
      'javascript:alert(1)',
      'file:///etc/passwd',
      'data:text/html,<script>alert(1)</script>',
      'ftp://youtube.com/watch?v=' + ID,
      `http://www.youtube.com/watch?v=${ID}`,
    ]) {
      expect(errorCode(input)).toBe('ERR_YT_INVALID_URL');
    }
  });

  it('nutzt die erlaubten Schemata aus nfc.profiles.json', () => {
    expect(errorCode(`vnd.youtube:${ID}`, ['https'])).toBe('ERR_YT_INVALID_URL');
    expect(errorCode(`http://www.youtube.com/watch?v=${ID}`, ['http', 'https'])).toBeNull();
  });

  it('weist fremde Hosts ab (auch Lookalikes)', () => {
    for (const input of [
      `https://evil.com/watch?v=${ID}`,
      `https://youtube.com.evil.com/watch?v=${ID}`,
      `https://notyoutube.com/watch?v=${ID}`,
      `https://example.com/${ID}`,
    ]) {
      expect(errorCode(input)).toBe('ERR_YT_INVALID_URL');
    }
  });

  it('weist URLs mit Zugangsdaten ab', () => {
    expect(errorCode(`https://user:pw@www.youtube.com/watch?v=${ID}`)).toBe('ERR_YT_INVALID_URL');
  });

  it('weist leere, kaputte und inhaltslose Eingaben ab', () => {
    for (const input of [
      '',
      '   ',
      'kein link',
      'https://',
      'https://www.youtube.com/',
      'https://www.youtube.com/watch',
    ]) {
      expect(errorCode(input)).toBe('ERR_YT_INVALID_URL');
    }
  });

  it('weist ungueltige IDs ab', () => {
    for (const input of [
      'https://www.youtube.com/watch?v=short',
      `https://www.youtube.com/watch?v=${ID}extra`,
      'https://www.youtube.com/watch?v=<script>',
      `https://www.youtube.com/playlist?list=a`,
      'https://youtu.be/',
      'https://www.youtube.com/embed/',
      'https://www.youtube.com/channel/UC123',
      'vnd.youtube:bad',
    ]) {
      expect(errorCode(input)).toBe('ERR_YT_INVALID_URL');
    }
  });

  it('weist eine Playlist-Seite ohne list ab', () => {
    expect(errorCode('https://www.youtube.com/playlist')).toBe('ERR_YT_INVALID_URL');
  });
});
