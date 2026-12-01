// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askWebhookConfirm } from '../../src/ui/shared/webhook-confirm';

afterEach(() => {
  document.body.replaceChildren();
});

const REQUEST = { host: 'home.example.org', method: 'POST' } as const;

function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll('button')].find((b) => b.textContent === name);
  if (found === undefined) throw new Error(`no button ${name}`);
  return found;
}

describe('askWebhookConfirm', () => {
  it('shows the host and the method but nothing else, and focuses "Abbrechen"', async () => {
    const answer = askWebhookConfirm(document.body, REQUEST);
    const dialog = document.querySelector('[role="alertdialog"]');
    expect(dialog?.textContent).toContain('home.example.org');
    expect(dialog?.textContent).toContain('POST');
    expect(document.activeElement).toBe(button('Abbrechen'));
    button('Senden').click();
    expect(await answer).toBe(true);
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('resolves false for cancel and for Escape', async () => {
    const cancelled = askWebhookConfirm(document.body, REQUEST);
    button('Abbrechen').click();
    expect(await cancelled).toBe(false);

    const escaped = askWebhookConfirm(document.body, REQUEST);
    document
      .querySelector('[role="alertdialog"]')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(await escaped).toBe(false);
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('counts a click on the backdrop as "no", but not a click inside the dialog', async () => {
    const answer = askWebhookConfirm(document.body, REQUEST);
    const dialog = document.querySelector('[role="alertdialog"]') as HTMLElement;
    dialog.click(); // inside: nothing happens
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
    (dialog.parentElement as HTMLElement).click(); // the backdrop
    expect(await answer).toBe(false);
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('counts an unanswered question as "no" after the timeout, so it cannot block later scans', async () => {
    vi.useFakeTimers();
    try {
      const answer = askWebhookConfirm(document.body, REQUEST, 5000);
      await vi.advanceTimersByTimeAsync(4999);
      expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(await answer).toBe(false);
      expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('answers once: a late timeout does not change an answer already given', async () => {
    vi.useFakeTimers();
    try {
      const answer = askWebhookConfirm(document.body, REQUEST, 5000);
      button('Senden').click();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(await answer).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
