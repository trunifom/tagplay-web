import { describe, expect, it, vi } from 'vitest';
import { ActionExecutorRegistry } from '../../src/domain/actions/registry';
import type { WebhookAction } from '../../src/domain/actions/tag-action';
import { WebhookController, hostAllowed } from '../../src/app/webhook-controller';
import type { WebhookSettings } from '../../src/app/webhook-controller';

const ACTION: WebhookAction = {
  type: 'webhook_http',
  url: 'https://Home.Example.org/api/webhook/secret-token?x=1',
  method: 'POST',
  timeoutMs: 5000,
  requiresConfirmation: false,
};

function settings(patch: Partial<WebhookSettings['webhooks']> = {}, on = true, mode = 'advanced') {
  return (): WebhookSettings => ({
    features: { enableWebhooks: on },
    ui: { mode: mode as 'simple' | 'advanced' },
    webhooks: {
      allowedHosts: [],
      confirmBeforeSend: false,
      maxTimeoutMs: 10000,
      allowInKidsMode: false,
      ...patch,
    },
  });
}

function setup(getSettings = settings(), answer = true) {
  const fetchFn = vi.fn<(url: string, init: RequestInit) => Promise<unknown>>(() =>
    Promise.resolve({}),
  );
  const confirm = vi.fn(() => Promise.resolve(answer));
  return { controller: new WebhookController({ getSettings, confirm, fetchFn }), fetchFn, confirm };
}

const code = (result: { ok: boolean; error?: { code: string } }): string | undefined =>
  result.ok ? undefined : result.error?.code;

describe('hostAllowed', () => {
  it('matches the host and its sub domains only', () => {
    expect(hostAllowed('example.org', ['example.org'])).toBe(true);
    expect(hostAllowed('a.b.example.org', ['example.org'])).toBe(true);
    expect(hostAllowed('badexample.org', ['example.org'])).toBe(false);
    expect(hostAllowed('example.org.evil.com', ['example.org'])).toBe(false);
    expect(hostAllowed('x.org', [])).toBe(false);
  });
});

describe('WebhookController', () => {
  it('sends one plain request: no cookies, no referrer, no CORS preflight', async () => {
    const { controller, fetchFn } = setup();
    expect((await controller.run(ACTION)).ok).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe(ACTION.url);
    expect(init).toMatchObject({
      method: 'POST',
      mode: 'no-cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    });
    // The Fetch standard forbids any redirect mode but "follow" together with "no-cors": setting one would make
    // every webhook fail with a TypeError (found by the browser test).
    expect(init?.redirect).toBeUndefined();
    expect(init?.headers).toBeUndefined();
    expect(init?.body).toBeUndefined();
  });

  it('does nothing while the feature is off (default)', async () => {
    const { controller, fetchFn } = setup(settings({}, false));
    expect(code(await controller.run(ACTION))).toBe('ERR_ACTION_UNAVAILABLE');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('is blocked in kids mode unless explicitly allowed', async () => {
    const blocked = setup(settings({}, true, 'simple'));
    expect(code(await blocked.controller.run(ACTION))).toBe('ERR_ACTION_UNAVAILABLE');
    expect(blocked.fetchFn).not.toHaveBeenCalled();
    const allowed = setup(settings({ allowInKidsMode: true }, true, 'simple'));
    expect((await allowed.controller.run(ACTION)).ok).toBe(true);
  });

  it('refuses addresses that are not plain https', async () => {
    const { controller, fetchFn } = setup();
    for (const url of [
      'http://home.example.org/x',
      'https://user:pw@home.example.org/x',
      'javascript:alert(1)',
      'not a url',
    ]) {
      expect(code(await controller.run({ ...ACTION, url })), url).toBe('ERR_ACTION_UNAVAILABLE');
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('enforces the host list, matching the host case-insensitively', async () => {
    const ok = setup(settings({ allowedHosts: ['example.org'] }));
    expect((await ok.controller.run(ACTION)).ok).toBe(true);
    const denied = setup(settings({ allowedHosts: ['other.example.net'] }));
    const result = await denied.controller.run(ACTION);
    expect(code(result)).toBe('ERR_ACTION_UNAVAILABLE');
    expect(denied.fetchFn).not.toHaveBeenCalled();
  });

  it('asks first when the tag or the setting requires it; "no" is not an error', async () => {
    const perTag = setup(settings(), false);
    expect((await perTag.controller.run({ ...ACTION, requiresConfirmation: true })).ok).toBe(true);
    expect(perTag.confirm).toHaveBeenCalledWith({ host: 'home.example.org', method: 'POST' });
    expect(perTag.fetchFn).not.toHaveBeenCalled();

    const global = setup(settings({ confirmBeforeSend: true }), true);
    expect((await global.controller.run(ACTION)).ok).toBe(true);
    expect(global.fetchFn).toHaveBeenCalledTimes(1);

    const silent = setup();
    await silent.controller.run(ACTION);
    expect(silent.confirm).not.toHaveBeenCalled();
  });

  it('reports network failures without leaking the address', async () => {
    const { controller, fetchFn } = setup();
    fetchFn.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const result = await controller.run(ACTION);
    expect(code(result)).toBe('ERR_WEBHOOK_FAILED');
    const detail = result.ok ? '' : (result.error.technicalDetail ?? '');
    expect(detail).toContain('home.example.org');
    expect(detail).not.toContain('secret-token');
    fetchFn.mockRejectedValueOnce('boom');
    expect(code(await controller.run(ACTION))).toBe('ERR_WEBHOOK_FAILED');
  });

  it('aborts after the shorter of tag timeout and maximum', async () => {
    vi.useFakeTimers();
    try {
      const { controller, fetchFn } = setup(settings({ maxTimeoutMs: 2000 }));
      fetchFn.mockImplementationOnce(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
              reject(new DOMException('aborted', 'AbortError'));
            });
          }),
      );
      const pending = controller.run({ ...ACTION, timeoutMs: 60000 });
      await vi.advanceTimersByTimeAsync(2000);
      const result = await pending;
      expect(code(result)).toBe('ERR_WEBHOOK_FAILED');
      expect(result.ok ? '' : result.error.technicalDetail).toContain('timeout');
    } finally {
      vi.useRealTimers();
    }
  });

  it('registers exactly one executor for webhook_http', async () => {
    const { controller, fetchFn } = setup();
    const registry = new ActionExecutorRegistry();
    expect(controller.registerExecutors(registry).ok).toBe(true);
    expect(registry.has('webhook_http')).toBe(true);
    expect(controller.registerExecutors(registry).ok).toBe(false);
    const result = await registry.execute(ACTION, { tagKey: 'k', triggeredBy: 'nfc' });
    expect(result.ok).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
