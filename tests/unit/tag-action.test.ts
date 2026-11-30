import { describe, expect, it } from 'vitest';
import backupSample from '../../test-fixtures/backup-v1.sample.json';
import backupSchema from '../../schemas/backup.v1.schema.json';
import { ACTION_TYPES, validateTagAction } from '../../src/domain/actions/tag-action';

const ID = 'dQw4w9WgXcQ';
const PLAYLIST = 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI';

const VALID: Record<string, unknown> = {
  local_audio: {
    type: 'local_audio',
    relativePath: 'Hoerspiele/Pumuckl/folge_01.mp3',
    fileName: 'folge_01.mp3',
    fileSizeBytes: 42819044,
    mimeType: 'audio/mpeg',
    resumePlayback: true,
    platformHints: { pwaOrigin: 'fsa_directory', androidContentUri: null },
  },
  local_video: {
    type: 'local_video',
    relativePath: 'Filme/clip.mp4',
    fileName: 'clip.mp4',
    fileSizeBytes: 1000,
    mimeType: 'video/mp4',
    resumePlayback: false,
    preferredPiP: true,
  },
  local_folder_playlist: {
    type: 'local_folder_playlist',
    relativeFolderPath: 'Hoerspiele/Pumuckl',
    sortMode: 'name',
    shuffle: false,
    resumeTrackIndex: 2,
    resumePositionMs: 1500,
  },
  youtube_video: { type: 'youtube_video', videoId: ID, startSeconds: 30, openMode: 'native_app' },
  youtube_music_track: { type: 'youtube_music_track', videoId: ID, playlistId: PLAYLIST },
  youtube_playlist: {
    type: 'youtube_playlist',
    playlistId: PLAYLIST,
    firstVideoId: ID,
    targetService: 'youtube_music',
    shuffle: false,
    autoplayHint: true,
  },
  modifier_sleep_timer: {
    type: 'modifier_sleep_timer',
    durationMinutes: 30,
    finishCurrentTrack: true,
  },
  modifier_playback_control: { type: 'modifier_playback_control', command: 'toggle_pause' },
  modifier_admin_mode: { type: 'modifier_admin_mode' },
  webhook_http: {
    type: 'webhook_http',
    url: 'https://home.example/api/webhook/abc',
    method: 'POST',
    timeoutMs: 5000,
    requiresConfirmation: true,
    credentialRef: null,
  },
};

function without(value: unknown, key: string): Record<string, unknown> {
  const copy = { ...(value as Record<string, unknown>) };
  delete copy[key];
  return copy;
}

describe('TagAction: Vertrag mit backup.v1.schema.json', () => {
  it('deckt exakt die Aktionstypen des geteilten Schemas ab', () => {
    const schemaTypes =
      backupSchema.properties.mappings.items.properties.action.properties.type.enum;
    expect([...ACTION_TYPES].sort()).toEqual([...schemaTypes].sort());
  });

  it('akzeptiert die Aktion aus dem Referenz-Backup', () => {
    const result = validateTagAction(backupSample.mappings[0]?.action);
    expect(result.ok).toBe(true);
  });

  it('hat fuer jeden Typ ein gueltiges Testbeispiel', () => {
    expect(Object.keys(VALID).sort()).toEqual([...ACTION_TYPES].sort());
  });
});

describe('validateTagAction: gueltige Aktionen', () => {
  for (const [type, action] of Object.entries(VALID)) {
    it(type, () => {
      const result = validateTagAction(action);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value.type).toBe(type);
    });
  }

  it('akzeptiert optionale Felder als fehlend oder null', () => {
    expect(validateTagAction({ type: 'youtube_music_track', videoId: ID }).ok).toBe(true);
    expect(
      validateTagAction({ type: 'youtube_music_track', videoId: ID, playlistId: null }).ok,
    ).toBe(true);
    expect(validateTagAction(without(VALID['youtube_playlist'], 'firstVideoId')).ok).toBe(true);
    expect(validateTagAction(without(VALID['local_audio'], 'platformHints')).ok).toBe(true);
    expect(
      validateTagAction({ ...(VALID['webhook_http'] as object), credentialRef: undefined }).ok,
    ).toBe(true);
  });

  it('akzeptiert startSeconds = null', () => {
    expect(
      validateTagAction({ ...(VALID['youtube_video'] as object), startSeconds: null }).ok,
    ).toBe(true);
  });
});

describe('validateTagAction: ungueltige Aktionen (ERR_BACKUP_INVALID_JSON)', () => {
  const code = (raw: unknown): string | null => {
    const result = validateTagAction(raw);
    return result.ok ? null : result.error.code;
  };

  it('weist Nicht-Objekte und unbekannte Typen ab', () => {
    for (const raw of [null, undefined, 5, 'x', [], {}, { type: 5 }, { type: 'format_disk' }]) {
      expect(code(raw)).toBe('ERR_BACKUP_INVALID_JSON');
    }
  });

  it('weist fehlende und falsch typisierte Pflichtfelder ab', () => {
    const base = VALID['local_audio'] as Record<string, unknown>;
    expect(code({ ...base, relativePath: undefined })).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code({ ...base, relativePath: '' })).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code({ ...base, fileSizeBytes: '12' })).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code({ ...base, fileSizeBytes: -1 })).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code({ ...base, fileSizeBytes: 1.5 })).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code({ ...base, resumePlayback: 'yes' })).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code({ ...base, platformHints: 'x' })).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code({ ...base, platformHints: { pwaOrigin: 5 } })).toBe('ERR_BACKUP_INVALID_JSON');
  });

  it('benennt das fehlerhafte Feld im technicalDetail', () => {
    const result = validateTagAction({ ...(VALID['local_audio'] as object), fileName: 5 });
    expect(!result.ok && result.error.technicalDetail).toContain('fileName');
  });

  it('prueft Enums', () => {
    expect(code({ ...(VALID['youtube_video'] as object), openMode: 'popup' })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code({ ...(VALID['youtube_playlist'] as object), targetService: 'vimeo' })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code({ type: 'modifier_playback_control', command: 'format' })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
  });

  it('prueft YouTube-IDs', () => {
    expect(code({ ...(VALID['youtube_video'] as object), videoId: 'x' })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code({ ...(VALID['youtube_music_track'] as object), playlistId: '!' })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code({ ...(VALID['youtube_playlist'] as object), firstVideoId: 'bad' })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code({ ...(VALID['youtube_playlist'] as object), playlistId: 'x y' })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
  });

  it('prueft Zahlenbereiche', () => {
    expect(code({ ...(VALID['youtube_video'] as object), startSeconds: -1 })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code({ ...(VALID['modifier_sleep_timer'] as object), durationMinutes: 0 })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code({ ...(VALID['local_folder_playlist'] as object), resumeTrackIndex: -1 })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(code({ ...(VALID['webhook_http'] as object), timeoutMs: 0 })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
  });

  it('erlaubt bei Webhooks nur GET und POST', () => {
    const base = VALID['webhook_http'] as Record<string, unknown>;
    expect(code({ ...base, method: 'GET' })).toBeNull();
    for (const method of ['DELETE', 'PUT', 'post', '']) {
      expect(code({ ...base, method }), method).toBe('ERR_BACKUP_INVALID_JSON');
    }
  });

  it('erlaubt Webhooks ausschliesslich ueber https', () => {
    const base = VALID['webhook_http'] as Record<string, unknown>;
    expect(code({ ...base, url: 'http://home.example/hook' })).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code({ ...base, url: 'javascript:alert(1)' })).toBe('ERR_BACKUP_INVALID_JSON');
    expect(code({ ...base, url: 'not a url' })).toBe('ERR_BACKUP_INVALID_JSON');
  });

  it('weist Webhooks mit eingebetteten Zugangsdaten ab (keine Secrets in Backups)', () => {
    const base = VALID['webhook_http'] as Record<string, unknown>;
    expect(code({ ...base, url: 'https://user:secret@home.example/hook' })).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
  });
});
