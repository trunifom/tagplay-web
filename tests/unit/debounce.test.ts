import { describe, expect, it } from 'vitest';
import { DebounceStateMachine } from '../../src/domain/nfc/debounce';
import type { DebounceSettings } from '../../src/domain/nfc/debounce';

function machine(settings: Partial<DebounceSettings> = {}): {
  m: DebounceStateMachine;
  settings: DebounceSettings;
} {
  const current: DebounceSettings = {
    debounceMs: 2000,
    sameTagPolicy: 'toggle_pause',
    ...settings,
  };
  return { m: new DebounceStateMachine(() => current), settings: current };
}

describe('DebounceStateMachine', () => {
  it('startet beim ersten Scan sofort', () => {
    expect(machine().m.onScan('uid:A', 0)).toEqual({ kind: 'start' });
  });

  it('unterdrueckt Mehrfach-Scans desselben Tags innerhalb von debounceMs (alle Policies)', () => {
    for (const sameTagPolicy of ['ignore', 'toggle_pause', 'restart'] as const) {
      const { m } = machine({ sameTagPolicy });
      m.onScan('uid:A', 0);
      expect(m.onScan('uid:A', 100)).toEqual({ kind: 'ignore', reason: 'debounced' });
      expect(m.onScan('uid:A', 1999)).toEqual({ kind: 'ignore', reason: 'debounced' });
    }
  });

  it('wendet nach Ablauf die Same-Tag-Policy an: ignore', () => {
    const { m } = machine({ sameTagPolicy: 'ignore' });
    m.onScan('uid:A', 0);
    expect(m.onScan('uid:A', 5000)).toEqual({ kind: 'ignore', reason: 'same_tag_policy' });
  });

  it('wendet nach Ablauf die Same-Tag-Policy an: toggle_pause', () => {
    const { m } = machine({ sameTagPolicy: 'toggle_pause' });
    m.onScan('uid:A', 0);
    expect(m.onScan('uid:A', 5000)).toEqual({ kind: 'toggle_pause' });
  });

  it('wendet nach Ablauf die Same-Tag-Policy an: restart', () => {
    const { m } = machine({ sameTagPolicy: 'restart' });
    m.onScan('uid:A', 0);
    expect(m.onScan('uid:A', 5000)).toEqual({ kind: 'restart' });
  });

  it('behandelt genau debounceMs als abgelaufen', () => {
    const { m } = machine();
    m.onScan('uid:A', 0);
    expect(m.onScan('uid:A', 2000)).toEqual({ kind: 'toggle_pause' });
  });

  it('startet einen anderen Tag ohne Verzoegerung, auch innerhalb des Fensters', () => {
    const { m } = machine();
    m.onScan('uid:A', 0);
    expect(m.onScan('uid:B', 10)).toEqual({ kind: 'start' });
  });

  it('startet den ersten Tag erneut, nachdem ein anderer Tag lief', () => {
    const { m } = machine();
    m.onScan('uid:A', 0);
    m.onScan('uid:B', 100);
    expect(m.onScan('uid:A', 200)).toEqual({ kind: 'start' });
  });

  it('verlaengert das Fenster mit jeder Sichtung (Tag bleibt auf dem Leser)', () => {
    const { m } = machine();
    m.onScan('uid:A', 0);
    expect(m.onScan('uid:A', 1500)).toEqual({ kind: 'ignore', reason: 'debounced' });
    expect(m.onScan('uid:A', 3000)).toEqual({ kind: 'ignore', reason: 'debounced' });
    expect(m.onScan('uid:A', 5000)).toEqual({ kind: 'toggle_pause' });
  });

  it('beginnt nach reset() wieder mit start', () => {
    const { m } = machine();
    m.onScan('uid:A', 0);
    m.reset();
    expect(m.onScan('uid:A', 10)).toEqual({ kind: 'start' });
  });

  it('liest die Einstellungen live (Config-Aenderung wirkt sofort)', () => {
    const { m, settings } = machine({ debounceMs: 2000 });
    m.onScan('uid:A', 0);
    expect(m.onScan('uid:A', 1000)).toEqual({ kind: 'ignore', reason: 'debounced' });
    settings.debounceMs = 500;
    settings.sameTagPolicy = 'restart';
    expect(m.onScan('uid:A', 1600)).toEqual({ kind: 'restart' });
  });

  it('behandelt rueckwaerts laufende Uhren als entprellt', () => {
    const { m } = machine();
    m.onScan('uid:A', 10_000);
    expect(m.onScan('uid:A', 5_000)).toEqual({ kind: 'ignore', reason: 'debounced' });
  });
});

describe('DebounceStateMachine.markNotStarted', () => {
  it('lets the next scan of the same tag START after the window (nothing was playing to toggle)', () => {
    const { m } = machine({ sameTagPolicy: 'toggle_pause' });
    m.onScan('uid:A', 0);
    m.markNotStarted();
    expect(m.onScan('uid:A', 5000)).toEqual({ kind: 'start' });
    // ...and from then on the normal policy applies again
    expect(m.onScan('uid:A', 10_000)).toEqual({ kind: 'toggle_pause' });
  });

  it('keeps the debounce window active', () => {
    const { m } = machine();
    m.onScan('uid:A', 0);
    m.markNotStarted();
    expect(m.onScan('uid:A', 500)).toEqual({ kind: 'ignore', reason: 'debounced' });
  });

  it('does not affect a different tag', () => {
    const { m } = machine();
    m.onScan('uid:A', 0);
    m.markNotStarted();
    expect(m.onScan('uid:B', 10)).toEqual({ kind: 'start' });
  });
});
