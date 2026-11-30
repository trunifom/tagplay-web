import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { Pbkdf2PinHasher } from '../../src/adapters/pin-hasher';
import type { CryptoLike } from '../../src/adapters/pin-hasher';
import { ModifierController } from '../../src/app/modifier-controller';
import { ParentalController } from '../../src/app/parental-controller';
import { YouTubeController } from '../../src/app/youtube-controller';
import { ActionExecutorRegistry } from '../../src/domain/actions/registry';
import { createConfigStore } from '../../src/domain/config/config-store';
import type { ConfigStore } from '../../src/domain/config/config-store';
import { ParentalGate } from '../../src/domain/parental/gate';
import { ok } from '../../src/domain/result';
import { errorCode } from './db-helper';
import { MemoryRepository, loadBundle } from './helpers';

/**
 * Kids mode / parental gate end to end at domain level with the real ConfigStore: PIN setup, gate, mode switch,
 * persistence across a restart, admin tag and the kids-mode link block.
 */
let repository: MemoryRepository;
let store: ConfigStore;
let nowMs: number;

const config = () => store.getSnapshot().effective;

async function boot() {
  store = await createConfigStore({ project: loadBundle(), environment: 'dev', repository });
  const hasher = new Pbkdf2PinHasher(webcrypto as unknown as CryptoLike, () => 1000);
  const gate = new ParentalGate({
    getSettings: () => ({
      parentalGateType: config().kids.parentalGateType,
      pinHash: config().kids.pinHash,
      ...config().pwa.parental,
    }),
    nowMs: () => nowMs,
    random: () => 0, // question "2 + 2"
    hasher,
  });
  const parental = new ParentalController({
    gate,
    hasher,
    getSettings: () => ({ kids: config().kids }),
    setUiMode: (mode) => store.setOverride('ui.mode', mode),
    setKidsSetting: (key, value) => store.setOverride(`kids.${key}`, value),
  });
  return { parental, gate };
}

beforeEach(async () => {
  repository = new MemoryRepository();
  nowMs = 0;
});

describe('kids mode and parental gate', () => {
  it('the default is the advanced mode with a maths gate; entering the kids mode persists', async () => {
    const { parental } = await boot();
    expect(config().ui.mode).toBe('advanced');
    expect(config().kids.parentalGateType).toBe('math_challenge');
    expect((await parental.enterKidsMode()).ok).toBe(true);
    expect(config().ui.mode).toBe('simple');

    // "Restart": a new store on the same repository still starts in the kids mode.
    await boot();
    expect(config().ui.mode).toBe('simple');
  });

  it('the maths gate opens the advanced mode only with the right answer', async () => {
    const { parental } = await boot();
    await parental.enterKidsMode();
    const challenge = parental.challenge();
    expect(challenge).toMatchObject({ type: 'math', question: '2 + 2' });
    expect(errorCode(await parental.unlock(challenge, { type: 'math', answer: '5' }))).toBe(
      'ERR_PARENTAL_GATE_FAILED',
    );
    expect(config().ui.mode).toBe('simple');
    expect((await parental.unlock(challenge, { type: 'math', answer: '4' })).ok).toBe(true);
    expect(config().ui.mode).toBe('advanced');
  });

  it('too many wrong answers lock the gate until the lockout time has passed', async () => {
    const { parental } = await boot();
    await parental.enterKidsMode();
    const challenge = parental.challenge();
    const max = config().pwa.parental.maxFailedAttempts;
    for (let i = 0; i < max; i += 1)
      await parental.unlock(challenge, { type: 'math', answer: '0' });
    expect(parental.lockedForMs()).toBe(config().pwa.parental.lockoutSeconds * 1000);
    expect((await parental.unlock(challenge, { type: 'math', answer: '4' })).ok).toBe(false);
    expect(config().ui.mode).toBe('simple');
    nowMs += config().pwa.parental.lockoutSeconds * 1000;
    expect((await parental.unlock(challenge, { type: 'math', answer: '4' })).ok).toBe(true);
  });

  it('sets a PIN (only the hash is stored), switches to the PIN gate and survives a restart', async () => {
    const { parental } = await boot();
    expect((await parental.setPin('4711')).ok).toBe(true);
    expect((await parental.setGateType('pin')).ok).toBe(true);
    expect(config().kids.pinHash).toMatch(/^pbkdf2-sha256\$1000\$/);
    expect(JSON.stringify(config().kids)).not.toContain('4711');

    const restarted = await boot();
    await restarted.parental.enterKidsMode();
    const challenge = restarted.parental.challenge();
    expect(challenge.type).toBe('pin');
    expect(
      errorCode(await restarted.parental.unlock(challenge, { type: 'pin', pin: '0000' })),
    ).toBe('ERR_PARENTAL_GATE_FAILED');
    expect((await restarted.parental.unlock(challenge, { type: 'pin', pin: '4711' })).ok).toBe(
      true,
    );
    expect(config().ui.mode).toBe('advanced');
  });

  it('the unlock session skips the question for the configured time, then asks again', async () => {
    const { parental } = await boot();
    await parental.enterKidsMode();
    await parental.unlock(parental.challenge(), { type: 'math', answer: '4' });
    await parental.enterKidsMode(); // starting the kids mode locks the gate again
    expect(parental.needsChallenge()).toBe(true);
    await parental.unlock(parental.challenge(), { type: 'math', answer: '4' });
    await store.setOverride('ui.mode', 'simple'); // e.g. the child pressed back; session still valid
    expect(parental.needsChallenge()).toBe(false);
    nowMs += config().pwa.parental.unlockSessionMinutes * 60_000;
    expect(parental.needsChallenge()).toBe(true);
  });

  it('the admin tag switches both ways without a question', async () => {
    const { parental } = await boot();
    await parental.enterKidsMode();
    const modifiers = new ModifierController({
      player: {
        subscribe: () => () => undefined,
        isActive: () => false,
        snapshot: () => ({ status: 'idle' as const }),
        togglePause: () => Promise.resolve(ok(undefined)),
        pause: () => Promise.resolve(ok(undefined)),
        next: () => Promise.resolve(ok(undefined)),
        previous: () => Promise.resolve(ok(undefined)),
        stop: () => undefined,
        stopAfterCurrentTrack: () => undefined,
        isVolumeCapEnabled: () => true,
        setVolumeCapEnabled: () => undefined,
      },
      getSettings: () => {
        const { features, media, ui } = config();
        return { features, media, ui };
      },
      setUiMode: (mode) =>
        mode === 'advanced' ? parental.unlockWithAdminTag() : parental.enterKidsMode(),
      nowMs: () => nowMs,
      schedule: () => () => undefined,
    });
    const registry = new ActionExecutorRegistry();
    modifiers.registerExecutors(registry);
    const context = { tagKey: 'uid:04AABBCCDD', triggeredBy: 'nfc' } as const;

    expect((await registry.execute({ type: 'modifier_admin_mode' }, context)).ok).toBe(true);
    expect(config().ui.mode).toBe('advanced');
    expect((await registry.execute({ type: 'modifier_admin_mode' }, context)).ok).toBe(true);
    expect(config().ui.mode).toBe('simple');
    expect(parental.needsChallenge()).toBe(true); // back in the kids mode the gate is armed again
  });

  it('a damaged PIN gate setting never locks the parents out (falls back to maths)', async () => {
    await boot();
    await store.setOverride('kids.parentalGateType', 'pin'); // type pin but no PIN hash
    const { parental } = await boot();
    expect(parental.challenge().type).toBe('math');
  });

  it('kids mode blocks YouTube links, the advanced mode does not', async () => {
    const { parental } = await boot();
    const youtube = new YouTubeController({
      mappings: { getByTagKey: () => Promise.resolve(ok(null)) },
      playback: { pause: () => Promise.resolve(ok(undefined)) },
      getSettings: () => {
        const { ui, kids, media, features, pwa } = config();
        return { ui, kids, media, features, pwa: { youtube: pwa.youtube } };
      },
      isAndroid: () => true,
    });
    const registry = new ActionExecutorRegistry();
    youtube.registerExecutors(registry);
    const action = {
      type: 'youtube_video',
      videoId: 'dQw4w9WgXcQ',
      openMode: 'native_app',
    } as const;
    const context = { tagKey: 'uid:04AABBCCDD', triggeredBy: 'quick_tile' } as const;

    await parental.enterKidsMode();
    expect(errorCode(await registry.execute(action, context))).toBe('ERR_YT_BLOCKED_IN_KIDS_MODE');
    await store.setOverride('kids.blockExternalLinks', false);
    expect((await registry.execute(action, context)).ok).toBe(true);
  });
});

describe('settings of the kids mode', () => {
  it('invalid values fall back to the defaults (one value at a time)', async () => {
    await boot();
    await store.setOverride('pwa.parental.maxFailedAttempts', 0);
    await store.setOverride('pwa.parental.holdDurationMs', 100);
    await store.setOverride('pwa.simple.maxTiles', 5);
    await boot();
    expect(config().pwa.parental.maxFailedAttempts).toBe(5);
    expect(config().pwa.parental.holdDurationMs).toBe(3000);
    expect(config().pwa.simple.maxTiles).toBe(5);
  });
});
