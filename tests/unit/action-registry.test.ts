import { describe, expect, it, vi } from 'vitest';
import { ActionExecutorRegistry } from '../../src/domain/actions/registry';
import type { ExecutionContext } from '../../src/domain/actions/registry';
import type { TagAction } from '../../src/domain/actions/tag-action';
import { DiagnosticLogger } from '../../src/domain/diagnostics/logger';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';

const ctx: ExecutionContext = { tagKey: 'uid:04112233445566', triggeredBy: 'nfc' };
const sleep: TagAction = {
  type: 'modifier_sleep_timer',
  durationMinutes: 15,
  finishCurrentTrack: true,
};
const audio: TagAction = {
  type: 'local_audio',
  relativePath: 'a/b.mp3',
  fileName: 'b.mp3',
  fileSizeBytes: 1,
  mimeType: 'audio/mpeg',
  resumePlayback: true,
};
const yt: TagAction = {
  type: 'youtube_video',
  videoId: 'dQw4w9WgXcQ',
  startSeconds: null,
  openMode: 'native_app',
};

describe('ActionExecutorRegistry', () => {
  it('leitet Aktionen typsicher an den registrierten Executor', async () => {
    const registry = new ActionExecutorRegistry();
    const executor = vi.fn((action: Extract<TagAction, { type: 'modifier_sleep_timer' }>) => {
      expect(action.durationMinutes).toBe(15);
      return Promise.resolve(ok(undefined));
    });
    expect(registry.register('modifier_sleep_timer', executor).ok).toBe(true);

    const result = await registry.execute(sleep, ctx);

    expect(result.ok).toBe(true);
    expect(executor).toHaveBeenCalledWith(sleep, ctx);
  });

  it('meldet registrierte Typen ueber has()', () => {
    const registry = new ActionExecutorRegistry();
    registry.register('modifier_admin_mode', () => Promise.resolve(ok(undefined)));
    expect(registry.has('modifier_admin_mode')).toBe(true);
    expect(registry.has('local_audio')).toBe(false);
  });

  it('weist Doppelregistrierung ab', () => {
    const registry = new ActionExecutorRegistry();
    const first = registry.register('local_audio', () => Promise.resolve(ok(undefined)));
    const second = registry.register('local_audio', () => Promise.resolve(ok(undefined)));
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.error.code).toBe('ERR_CONFIG_SCHEMA_INVALID');
  });

  it('liefert einen typisierten Fehler, wenn kein Executor registriert ist', async () => {
    const result = await new ActionExecutorRegistry().execute(audio, ctx);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('ERR_ACTION_UNAVAILABLE');
      expect(result.error.technicalDetail).toContain('local_audio');
    }
  });

  it('reicht Fehler-Results des Executors unveraendert durch', async () => {
    const registry = new ActionExecutorRegistry();
    registry.register('local_audio', () =>
      Promise.resolve(err(createError('ERR_MEDIA_FILE_NOT_FOUND'))),
    );
    const result = await registry.execute(audio, ctx);
    expect(!result.ok && result.error.code).toBe('ERR_MEDIA_FILE_NOT_FOUND');
  });

  it('faengt Exceptions ab, mappt sie nach Kontext und protokolliert sie', async () => {
    const logger = new DiagnosticLogger({ getLevel: () => 'debug' });
    const registry = new ActionExecutorRegistry(logger);
    registry.register('local_audio', () =>
      Promise.reject(new DOMException('weg', 'NotFoundError')),
    );
    registry.register('youtube_video', () => {
      throw new TypeError('Failed to fetch');
    });
    registry.register('modifier_sleep_timer', () => Promise.reject(new Error('kaputt')));

    const media = await registry.execute(audio, ctx);
    const youtube = await registry.execute(yt, ctx);
    const modifier = await registry.execute(sleep, ctx);

    expect(!media.ok && media.error.code).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    expect(!youtube.ok && youtube.error.code).toBe('ERR_YT_OFFLINE');
    // Unexpected exceptions of an action are an internal error, not a bad setting.
    expect(!modifier.ok && modifier.error.code).toBe('ERR_INTERNAL');
    expect(logger.getEntries()).toHaveLength(3);
  });

  it('arbeitet auch ohne Logger', async () => {
    const registry = new ActionExecutorRegistry();
    registry.register('local_audio', () => Promise.reject(new Error('x')));
    const result = await registry.execute(audio, ctx);
    expect(result.ok).toBe(false);
  });
});
