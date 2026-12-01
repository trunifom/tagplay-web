import type { ActionExecutorRegistry } from '../domain/actions/registry';
import { webhookHost } from '../domain/actions/tag-action';
import type { WebhookAction } from '../domain/actions/tag-action';
import type { EffectiveConfig } from '../domain/config/types';
import { createError } from '../domain/errors';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

/** Live settings the controller reads. */
export interface WebhookSettings {
  features: Pick<EffectiveConfig['features'], 'enableWebhooks'>;
  ui: Pick<EffectiveConfig['ui'], 'mode'>;
  webhooks: EffectiveConfig['pwa']['webhooks'];
}

/** What the user is asked to confirm. The full address is never shown or logged (it may hold a secret). */
export interface WebhookConfirmRequest {
  host: string;
  method: WebhookAction['method'];
}

export interface WebhookControllerDeps {
  getSettings: () => WebhookSettings;
  /** Asks the user; resolves to true for "send". */
  confirm: (request: WebhookConfirmRequest) => Promise<boolean>;
  fetchFn: (url: string, init: RequestInit) => Promise<unknown>;
}

const unavailable = (detail: string): Result<never> =>
  err(createError('ERR_ACTION_UNAVAILABLE', detail));

/** True when `host` is one of `allowed` or a sub domain of one (`a.example.org` matches `example.org`). */
export function hostAllowed(host: string, allowed: readonly string[]): boolean {
  return allowed.some((entry) => host === entry || host.endsWith(`.${entry}`));
}

/**
 * Executor of `webhook_http` tags: sends one plain HTTPS request (GET or POST, no headers, no body, no cookies,
 * no referrer) when a tag is scanned. Safety rules, in this order:
 * 1. `features.enableWebhooks` must be on (off by default) - else ERR_ACTION_UNAVAILABLE.
 * 2. In kids mode nothing is sent unless `pwa.webhooks.allowInKidsMode` is on.
 * 3. The address must be https without credentials and (when `allowedHosts` is not empty) on the host list.
 * 4. The user confirms (per tag flag or `confirmBeforeSend`); declining is a normal outcome, not an error.
 * 5. The request is cancelled after the tag's timeout, capped by `maxTimeoutMs`.
 *    A `no-cors` request must follow redirects (the Fetch standard rejects any other redirect mode), so an allowed
 *    host could forward the request to another host; the host list checks the address of the tag only (risk R-18).
 * The request uses `no-cors` because home-automation endpoints rarely send CORS headers: a sent request
 * cannot be told apart from an answered one, so only network failures and timeouts are reported
 * (ERR_WEBHOOK_FAILED). The address stays out of logs and error details; only the host is mentioned.
 */
export class WebhookController {
  private readonly deps: WebhookControllerDeps;

  constructor(deps: WebhookControllerDeps) {
    this.deps = deps;
  }

  registerExecutors(registry: ActionExecutorRegistry): Result<void> {
    return registry.register('webhook_http', (action) => this.run(action));
  }

  /** Sends the webhook (see the class comment). Never throws. */
  async run(action: WebhookAction): Promise<Result<void>> {
    const settings = this.deps.getSettings();
    if (!settings.features.enableWebhooks) return unavailable('feature disabled: enableWebhooks');
    if (settings.ui.mode === 'simple' && !settings.webhooks.allowInKidsMode) {
      return unavailable('webhooks are blocked in kids mode');
    }
    const host = webhookHost(action.url);
    if (host === null) return unavailable('webhook address must be https without credentials');
    if (
      settings.webhooks.allowedHosts.length > 0 &&
      !hostAllowed(host, settings.webhooks.allowedHosts)
    ) {
      return unavailable(`webhook host not allowed: ${host}`);
    }

    if (action.requiresConfirmation || settings.webhooks.confirmBeforeSend) {
      const approved = await this.deps.confirm({ host, method: action.method });
      if (!approved) return ok(undefined);
    }

    const controller = new AbortController();
    const timeoutMs = Math.min(action.timeoutMs, settings.webhooks.maxTimeoutMs);
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);
    try {
      await this.deps.fetchFn(action.url, {
        method: action.method,
        mode: 'no-cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: controller.signal,
      });
      return ok(undefined);
    } catch (error) {
      const reason = controller.signal.aborted ? 'timeout' : errorName(error);
      return err(createError('ERR_WEBHOOK_FAILED', `${host}: ${reason}`));
    } finally {
      clearTimeout(timer);
    }
  }
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : 'unknown error';
}
