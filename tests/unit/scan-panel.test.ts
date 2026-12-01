// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createError } from '../../src/domain/errors';
import type { TagInputSource } from '../../src/domain/nfc/tag-input';
import { err, ok } from '../../src/domain/result';
import type { ScanOutcomeEvent, ScanOutcomeListener } from '../../src/domain/scan/pipeline';
import { renderScanPanel } from '../../src/ui/shared/scan-panel';
import type { ScanPanelDeps } from '../../src/ui/shared/scan-panel';
import { makeMapping } from './factories';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

/** A controllable input source: `supported`/`active` can be changed by tests, start/stop are spies. */
function fakeSource(
  kind: TagInputSource['kind'],
  supported = true,
): TagInputSource & {
  supported: boolean;
  active: boolean;
  startResult: ReturnType<typeof ok> | ReturnType<typeof err>;
} {
  const source = {
    kind,
    supported,
    active: false,
    startResult: ok(undefined) as ReturnType<typeof ok> | ReturnType<typeof err>,
    isSupported: () => source.supported,
    isActive: () => source.active,
    start: vi.fn(async () => {
      if (source.startResult.ok) source.active = true;
      return source.startResult as never;
    }),
    stop: vi.fn(() => {
      source.active = false;
    }),
    onEvent: () => () => undefined,
  };
  return source;
}

interface Harness {
  root: HTMLElement;
  nfc: ReturnType<typeof fakeSource>;
  qr: ReturnType<typeof fakeSource>;
  features: { enableQrFallback: boolean };
  emit: ScanOutcomeListener;
  deps: ScanPanelDeps;
  controller: ReturnType<typeof renderScanPanel>;
  q: <T extends HTMLElement>(selector: string) => T;
  button: (text: string) => HTMLButtonElement;
}

function mount(
  options: { nfcSupported?: boolean; qrSupported?: boolean; withAssign?: boolean } = {},
): Harness {
  document.body.replaceChildren();
  const nfc = fakeSource('web_nfc', options.nfcSupported ?? true);
  const qr = fakeSource('qr', options.qrSupported ?? true);
  const features = { enableQrFallback: true };
  let emit: ScanOutcomeListener = () => undefined;
  const deps: ScanPanelDeps = {
    nfc,
    qr,
    pipeline: {
      onOutcome: (listener) => {
        emit = listener;
        return () => undefined;
      },
    },
    getFeatures: () => features,
    qrVideo: document.createElement('video'),
    ...(options.withAssign === false ? {} : { onAssign: vi.fn() }),
  };
  const root = document.createElement('div');
  document.body.append(root);
  const controller = renderScanPanel(root, deps);
  return {
    root,
    nfc,
    qr,
    features,
    emit: (outcome) => emit(outcome),
    deps,
    controller,
    q: <T extends HTMLElement>(selector: string): T => {
      const node = root.querySelector<T>(selector);
      if (node === null) throw new Error(`missing ${selector}`);
      return node;
    },
    button: (text) => {
      const found = [...root.querySelectorAll('button')].find((b) => b.textContent === text);
      if (found === undefined) throw new Error(`no button ${text}`);
      return found;
    },
  };
}

const tag = {
  tagKey: 'uid:04112233445566',
  uidHex: '04112233445566',
  byteLength: 7,
  isRandomUid: false,
  techHint: 'NFC_A_NTAG',
} as const;
const mapping = makeMapping({ label: 'Pumuckl' });

beforeEach(() => {
  document.body.replaceChildren();
});

describe('renderScanPanel: availability hints', () => {
  it('invites to start when NFC works', () => {
    const h = mount();
    expect(h.q('[role="status"]').textContent).toContain('Starte den Scan');
    expect(h.button('NFC-Scan starten').disabled).toBe(false);
  });

  it('explains honestly why NFC is unavailable and offers the QR route', () => {
    const h = mount({ nfcSupported: false });
    expect(h.button('NFC-Scan starten').disabled).toBe(true);
    expect(h.q('[role="status"]').textContent).toContain('nur in Chrome auf Android');
    expect(h.button('QR-Code scannen').hidden).toBe(false);
  });

  it('says that scanning is impossible when neither NFC nor QR is available', () => {
    const h = mount({ nfcSupported: false, qrSupported: false });
    expect(h.q('[role="status"]').textContent).toContain('kein Scan möglich');
    expect(h.button('QR-Code scannen').hidden).toBe(true);
  });

  it('hides the QR button when the feature flag is off and shows it after refresh()', () => {
    const h = mount();
    h.features.enableQrFallback = false;
    h.controller.refresh();
    expect(h.button('QR-Code scannen').hidden).toBe(true);
    h.features.enableQrFallback = true;
    h.controller.refresh();
    expect(h.button('QR-Code scannen').hidden).toBe(false);
  });
});

describe('renderScanPanel: starting and stopping', () => {
  it('starts NFC inside the click handler, shows the scanning state and offers stop', async () => {
    const h = mount();
    h.button('NFC-Scan starten').click();
    await flush();
    expect(h.nfc.start).toHaveBeenCalledOnce();
    expect(h.q('[role="status"]').textContent).toContain('NFC-Scan läuft');
    h.button('NFC-Scan beenden').click();
    await flush();
    expect(h.nfc.stop).toHaveBeenCalled();
    expect(h.q('[role="status"]').textContent).toContain('Starte den Scan');
  });

  it('shows a friendly alert when the start fails and clears it on the next attempt', async () => {
    const h = mount();
    h.nfc.startResult = err(createError('ERR_NFC_PERMISSION_DENIED'));
    h.button('NFC-Scan starten').click();
    await flush();
    const alert = h.q('[role="alert"]');
    expect(alert.hidden).toBe(false);
    expect(alert.textContent).toContain('NFC-Zugriff wurde nicht erlaubt');
    h.nfc.startResult = ok(undefined);
    h.button('NFC-Scan starten').click();
    await flush();
    expect(alert.hidden).toBe(true);
  });

  it('shows the QR preview while QR scanning and stops NFC first (one source at a time)', async () => {
    const h = mount();
    h.button('NFC-Scan starten').click();
    await flush();
    h.button('QR-Code scannen').click();
    await flush();
    expect(h.nfc.stop).toHaveBeenCalled();
    expect(h.nfc.active).toBe(false);
    expect(h.deps.qrVideo.hidden).toBe(false);
    expect(h.q('[role="status"]').textContent).toContain('Kamera aktiv');
    h.button('NFC-Scan starten').click();
    await flush();
    expect(h.qr.active).toBe(false); // starting NFC stopped QR again
    expect(h.deps.qrVideo.hidden).toBe(true);
  });

  it('keeps the preview hidden when the camera cannot start', async () => {
    const h = mount();
    h.qr.startResult = err(createError('ERR_NFC_PERMISSION_DENIED'));
    h.button('QR-Code scannen').click();
    await flush();
    expect(h.deps.qrVideo.hidden).toBe(true);
    expect(h.q('[role="alert"]').hidden).toBe(false);
  });
});

describe('renderScanPanel: result card', () => {
  const show = (h: Harness, outcome: unknown): string => {
    h.emit(outcome as ScanOutcomeEvent);
    return h.root.querySelector('h3')?.parentElement?.textContent ?? '';
  };

  it('is hidden until the first outcome', () => {
    const h = mount();
    expect(h.root.querySelector('h3')?.parentElement?.hidden).toBe(true);
  });

  it('shows what started, restarted or toggled', () => {
    const h = mount();
    expect(show(h, { kind: 'started', tag, mapping, source: 'web_nfc' })).toContain(
      'Gestartet: Pumuckl',
    );
    expect(show(h, { kind: 'restarted', tag, mapping, source: 'web_nfc' })).toContain(
      'Neu gestartet: Pumuckl',
    );
    expect(show(h, { kind: 'toggled', tag, mapping, source: 'web_nfc' })).toContain(
      'Pause/Weiter: Pumuckl',
    );
  });

  it('shows what a per-tag rule did: stopped or skipped to the next track', () => {
    const h = mount();
    expect(
      show(h, { kind: 'controlled', control: 'stop', tag, mapping, source: 'web_nfc' }),
    ).toContain('Gestoppt: Pumuckl');
    expect(
      show(h, { kind: 'controlled', control: 'next', tag, mapping, source: 'web_nfc' }),
    ).toContain('Nächster Titel: Pumuckl');
  });

  it('offers "assign now" for an unknown tag and calls onAssign with its key', () => {
    const h = mount();
    expect(show(h, { kind: 'unknown_tag', tag, source: 'web_nfc' })).toContain(
      `Neuer Tag erkannt: ${tag.tagKey}`,
    );
    const assign = h.button('Jetzt zuordnen');
    expect(assign.hidden).toBe(false);
    assign.click();
    expect(h.deps.onAssign).toHaveBeenCalledWith(tag.tagKey);
  });

  it('hides the assign button again after the next outcome', () => {
    const h = mount();
    h.emit({ kind: 'unknown_tag', tag, source: 'web_nfc' });
    h.emit({ kind: 'started', tag, mapping, source: 'web_nfc' });
    expect(h.button('Jetzt zuordnen').hidden).toBe(true);
    h.button('Jetzt zuordnen').click(); // stale click does nothing
    expect(h.deps.onAssign).not.toHaveBeenCalled();
  });

  it('keeps the assign offer when the tag is removed (the user needs time to tap it)', () => {
    const h = mount();
    h.emit({ kind: 'unknown_tag', tag, source: 'simulator' });
    h.emit({ kind: 'tag_lost', source: 'simulator' });
    expect(h.button('Jetzt zuordnen').hidden).toBe(false);
    h.button('Jetzt zuordnen').click();
    expect(h.deps.onAssign).toHaveBeenCalledWith(tag.tagKey);
  });

  it('does not offer assignment when the app provides no assign handler yet', () => {
    const h = mount({ withAssign: false });
    h.emit({ kind: 'unknown_tag', tag, source: 'web_nfc' });
    expect(h.button('Jetzt zuordnen').hidden).toBe(true);
  });

  it('explains why a scan was ignored', () => {
    const h = mount();
    expect(show(h, { kind: 'ignored', reason: 'debounced', tag, source: 'qr' })).toContain(
      'gerade erst gelesen',
    );
    expect(show(h, { kind: 'ignored', reason: 'same_tag_policy', tag, source: 'qr' })).toContain(
      'ignoriert',
    );
    expect(show(h, { kind: 'ignored', reason: 'disabled', tag, source: 'qr' })).toContain(
      'deaktiviert',
    );
  });

  it('shows unsupported actions, removed tags and problems in plain German', () => {
    const h = mount();
    expect(
      show(h, {
        kind: 'unsupported_action',
        actionType: 'local_audio',
        mapping,
        source: 'web_nfc',
      }),
    ).toContain('local_audio');
    expect(show(h, { kind: 'tag_lost', source: 'simulator' })).toContain('Tag entfernt');
    const rejected = show(h, {
      kind: 'rejected',
      error: createError('ERR_NFC_RANDOM_UID'),
      tag,
      source: 'web_nfc',
    });
    expect(rejected).toContain('Bankkarte');
    const failed = show(h, {
      kind: 'error',
      error: createError('ERR_NFC_NON_NDEF_WEB', 'readingerror'),
      source: 'web_nfc',
    });
    expect(failed).toContain('NDEF');
    expect(failed).not.toContain('readingerror'); // technical detail stays out of the UI
  });

  it('colours the card by tone (success, neutral, problem)', () => {
    const h = mount();
    const card = h.root.querySelector('h3')?.parentElement;
    h.emit({ kind: 'started', tag, mapping, source: 'web_nfc' });
    expect(card?.className).toContain('--tp-success');
    h.emit({ kind: 'tag_lost', source: 'web_nfc' });
    expect(card?.className).toContain('--tp-text-secondary');
    h.emit({ kind: 'error', error: createError('ERR_YT_OFFLINE'), source: 'web_nfc' });
    expect(card?.className).toContain('--tp-error');
  });
});

describe('renderScanPanel: accessibility', () => {
  it('labels the region and announces state and results politely', () => {
    const h = mount();
    expect(h.q('section').getAttribute('aria-labelledby')).toBe('scan-title');
    expect(h.q('h2').id).toBe('scan-title');
    expect(h.q('[role="status"]').getAttribute('aria-live')).toBe('polite');
    expect(h.q('[role="alert"]').hidden).toBe(true);
  });
});
