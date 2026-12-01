// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { YouTubeCard } from '../../src/app/youtube-controller';
import { SleepTimer } from '../../src/domain/media/sleep-timer';
import type { ShareIntent } from '../../src/domain/youtube/share';
import { SHARE_TARGET_PATH, parseShareParams } from '../../src/domain/youtube/share';
import { SHARE_TARGET, createManifest } from '../../src/pwa/manifest';
import { renderSharePanel } from '../../src/ui/shared/share-panel';
import { renderSleepTimerPanel } from '../../src/ui/shared/sleep-timer-panel';
import { renderYouTubeCard } from '../../src/ui/shared/youtube-card';
import { unwrap } from './db-helper';

const baseCard: YouTubeCard = {
  title: 'Lied',
  service: 'youtube',
  href: 'https://www.youtube.com/watch?v=abc',
  httpsUrl: 'https://www.youtube.com/watch?v=abc',
  intentUri: 'intent://x',
  autoOpenBlocked: false,
  embed: null,
};

describe('youtube card', () => {
  let root: HTMLElement;
  let listener: (c: YouTubeCard | null) => void;
  let current: YouTubeCard | null;
  const dismiss = vi.fn();
  const mount = () =>
    renderYouTubeCard(root, {
      onCard: (l) => {
        listener = l;
        return () => undefined;
      },
      current: () => current,
      dismiss,
    });
  beforeEach(() => {
    root = document.createElement('div');
    current = null;
    dismiss.mockClear();
  });

  it('is hidden without a card', () => {
    mount();
    expect(root.querySelector('section')?.hidden).toBe(true);
  });

  it('shows link, no secondary link when href equals https url, and closes', () => {
    current = baseCard;
    const handle = mount();
    expect(root.querySelectorAll('a')).toHaveLength(1);
    expect(root.querySelector('iframe')).toBeNull();
    root.querySelector('button')?.click();
    expect(dismiss).toHaveBeenCalled();
    listener(null);
    expect(root.querySelector('section')?.hidden).toBe(true);
    current = baseCard;
    handle.refresh();
    expect(root.querySelector('section')?.hidden).toBe(false);
  });

  it('says so when the browser blocked the automatic opening', () => {
    current = { ...baseCard, autoOpenBlocked: true };
    mount();
    expect(root.querySelector('[role=status]')?.textContent).toContain('blockiert');
    current = { ...baseCard, autoOpenBlocked: false };
    root.replaceChildren();
    mount();
    expect(root.querySelector('[role=status]')).toBeNull();
  });

  it('makes the player fill the card but keeps the configured size as the minimum', () => {
    current = {
      ...baseCard,
      embed: { url: 'https://www.youtube-nocookie.com/embed/abc', widthPx: 640, heightPx: 360 },
    };
    mount();
    const frame = root.querySelector('iframe') as HTMLIFrameElement;
    expect(frame.style.width).toBe('100%');
    expect(frame.style.minWidth).toBe('320px'); // never wider than a phone screen forces
    expect(frame.style.maxWidth).toBe('1280px');
    expect(frame.height).toBe('360'); // the 200 px policy minimum is kept by the height attribute
  });

  it('shows intent link plus browser fallback and a sized iframe for music', () => {
    current = {
      ...baseCard,
      service: 'youtube_music',
      href: 'intent://music',
      embed: { url: 'https://www.youtube-nocookie.com/embed/abc', widthPx: 320, heightPx: 240 },
    };
    mount();
    expect(root.querySelectorAll('a')).toHaveLength(2);
    const frame = root.querySelector('iframe');
    expect(frame?.width).toBe('320');
    expect(frame?.height).toBe('240');
    expect(root.textContent).toContain('YouTube Music');
  });
});

describe('sleep timer panel', () => {
  it('starts presets, ticks while running and cleans up', () => {
    let now = 0;
    const timer = new SleepTimer({
      nowMs: () => now,
      schedule: () => () => undefined,
      onExpire: () => undefined,
    });
    const intervals: Array<() => void> = [];
    const cleared = vi.fn();
    const start = vi.fn((minutes: number, finish: boolean) => {
      timer.start(minutes, finish);
      return { ok: true };
    });
    const root = document.createElement('div');
    let presets = [15, 30];
    const handle = renderSleepTimerPanel(root, {
      timer,
      start,
      getSettings: () => ({ presetsMin: presets, finishTrackDefault: true }),
      setIntervalFn: (task) => {
        intervals.push(task);
        return {};
      },
      clearIntervalFn: cleared,
    });
    const buttons = root.querySelectorAll<HTMLButtonElement>('section > div button');
    expect(buttons).toHaveLength(2);
    buttons[1]?.click();
    expect(start).toHaveBeenCalledWith(30, true);
    expect(intervals).toHaveLength(1);
    now = 60_000;
    intervals[0]?.();
    expect(root.querySelector('[role=status]')?.textContent).toContain('29');
    presets = [5];
    handle.refresh();
    expect(root.querySelectorAll('section > div button')).toHaveLength(1);
    const cancel = [...root.querySelectorAll('button')].at(-1);
    cancel?.click();
    expect(cleared).toHaveBeenCalled();
    expect(timer.state().status).toBe('idle');
  });

  it('shows an alert when the start fails and uses the default tick', () => {
    const timer = new SleepTimer({
      nowMs: () => 0,
      schedule: () => () => undefined,
      onExpire: () => undefined,
    });
    const root = document.createElement('div');
    renderSleepTimerPanel(root, {
      timer,
      start: () => ({ ok: false }),
      getSettings: () => ({ presetsMin: [10], finishTrackDefault: false }),
    });
    root.querySelector<HTMLButtonElement>('section > div button')?.click();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
    timer.start(1, false);
    timer.cancel();
  });
});

describe('share panel', () => {
  it('shows a pending share and discards it', () => {
    const root = document.createElement('div');
    let pending: ShareIntent | null = unwrap(
      parseShareParams('?title=Hallo&url=' + encodeURIComponent('https://youtu.be/dQw4w9WgXcQ')),
    );
    let listener: (p: ShareIntent | null) => void = () => undefined;
    const clear = vi.fn();
    renderSharePanel(root, {
      onPending: (l) => {
        listener = l;
        return () => undefined;
      },
      pending: () => pending,
      clear,
    });
    expect(root.querySelector('section')?.hidden).toBe(false);
    expect(root.textContent).toContain('Hallo');
    root.querySelector('button')?.click();
    expect(clear).toHaveBeenCalled();
    pending = null;
    listener(null);
    expect(root.querySelector('section')?.hidden).toBe(true);
  });
});

describe('manifest', () => {
  const manifest = createManifest({ primary: '#111111', background: '#ffffff' });
  it('registers the share target on the path the app parses', () => {
    expect(manifest.share_target).toBe(SHARE_TARGET);
    expect(SHARE_TARGET.action).toBe(SHARE_TARGET_PATH);
    expect(SHARE_TARGET.method).toBe('GET');
    expect(Object.values(SHARE_TARGET.params).sort()).toEqual(['text', 'title', 'url']);
  });
  it('has colours, scope and maskable icon', () => {
    expect(manifest.theme_color).toBe('#111111');
    expect(manifest.background_color).toBe('#ffffff');
    expect(manifest.scope).toBe('/');
    expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  });
});
