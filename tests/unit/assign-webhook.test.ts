// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TagAction } from '../../src/domain/actions/tag-action';
import { ok } from '../../src/domain/result';
import { openAssignDialog } from '../../src/ui/advanced/assign-dialog';
import type { AssignDialogDeps } from '../../src/ui/advanced/assign-dialog';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

describe('assign dialog: webhook type', () => {
  let root: HTMLElement;
  const submit = vi.fn<AssignDialogDeps['submit']>();
  const stub: TagAction = { type: 'modifier_admin_mode' };

  const open = (webhooks: boolean, mode: 'assign' | 'relink' = 'assign') =>
    openAssignDialog(root, {
      mode,
      tagKey: 'uid:0485C85A402B80',
      browse: () => Promise.resolve(ok([])),
      fileAction: () => Promise.reject(new Error('unused')),
      folderAction: () => stub,
      youtubeAction: () => ok(stub),
      submit,
      onDone: () => undefined,
      ...(webhooks ? { webhooks: { timeoutMs: 4000 } } : {}),
    });
  const typeOptions = () =>
    [...(root.querySelectorAll('select')[0]?.querySelectorAll('option') ?? [])].map((o) => o.value);
  const pick = (value: string) => {
    const select = root.querySelectorAll('select')[0] as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  const submitForm = async () => {
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
  };
  const alertText = () => root.querySelector('[role=alert]')?.textContent ?? '';

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    submit.mockReset().mockImplementation((_a, l) => Promise.resolve(ok({ label: l })));
  });

  it('offers the webhook type only when webhooks are switched on, and never for a re-link', () => {
    open(false);
    expect(typeOptions()).not.toContain('webhook');
    root.replaceChildren();
    open(true);
    expect(typeOptions()).toContain('webhook');
    root.replaceChildren();
    open(true, 'relink');
    expect(typeOptions()).not.toContain('webhook');
  });

  it('builds a webhook action from address, method and the ask-first box', async () => {
    open(true);
    pick('webhook');
    expect(root.textContent).toContain('Backup');
    (root.querySelector('input[type=url]') as HTMLInputElement).value =
      'https://home.example.org/hook/abc';
    (root.querySelectorAll('select')[1] as HTMLSelectElement).value = 'GET';
    await submitForm();
    expect(submit).toHaveBeenCalledWith(
      {
        type: 'webhook_http',
        url: 'https://home.example.org/hook/abc',
        method: 'GET',
        timeoutMs: 4000,
        requiresConfirmation: true,
      },
      '',
    );
    // a second tag without the safety question
    root.replaceChildren();
    open(true);
    pick('webhook');
    (root.querySelector('input[type=url]') as HTMLInputElement).value = 'https://x.example.org/';
    (root.querySelector('input[type=checkbox]') as HTMLInputElement).checked = false;
    await submitForm();
    expect(submit.mock.calls[1]?.[0]).toMatchObject({ method: 'GET', requiresConfirmation: false });
  });

  it('explains an empty or unsafe address instead of saving it', async () => {
    open(true);
    pick('webhook');
    await submitForm();
    expect(alertText()).toContain('Link');
    const url = root.querySelector('input[type=url]') as HTMLInputElement;
    for (const bad of ['http://home.example.org/x', 'https://user:pw@home.example.org/x']) {
      url.value = bad;
      await submitForm();
      expect(alertText()).toContain('https://');
    }
    expect(submit).not.toHaveBeenCalled();
  });
});
