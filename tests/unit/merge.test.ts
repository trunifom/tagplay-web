import { describe, expect, it } from 'vitest';
import { deepMerge } from '../../src/domain/config/merge';
import type { JsonObject } from '../../src/domain/json';

describe('deepMerge (Merge-Prioritaet)', () => {
  it('spaetere Ebenen ueberschreiben fruehere: defaults < env < GUI', () => {
    const defaults: JsonObject = { nfc: { debounceMs: 2000, sameTagPolicy: 'toggle_pause' } };
    const env: JsonObject = { nfc: { debounceMs: 1000 } };
    const gui: JsonObject = { nfc: { sameTagPolicy: 'restart' } };
    expect(deepMerge(defaults, env, gui)).toEqual({
      nfc: { debounceMs: 1000, sameTagPolicy: 'restart' },
    });
  });

  it('mergt tief und laesst unberuehrte Geschwister stehen', () => {
    const a: JsonObject = { ui: { simple: { gridColumns: 2, showCoverArt: true }, mode: 'a' } };
    const b: JsonObject = { ui: { simple: { gridColumns: 3 } } };
    expect(deepMerge(a, b)).toEqual({
      ui: { simple: { gridColumns: 3, showCoverArt: true }, mode: 'a' },
    });
  });

  it('ersetzt Arrays komplett statt sie zu mischen', () => {
    expect(deepMerge({ list: [1, 2, 3] }, { list: [9] })).toEqual({ list: [9] });
  });

  it('erlaubt null als ueberschreibenden Wert', () => {
    expect(deepMerge({ pin: 'x' }, { pin: null })).toEqual({ pin: null });
  });

  it('ersetzt ein Objekt durch einen Skalar und umgekehrt', () => {
    expect(deepMerge({ a: { b: 1 } }, { a: 5 })).toEqual({ a: 5 });
    expect(deepMerge({ a: 5 }, { a: { b: 1 } })).toEqual({ a: { b: 1 } });
  });

  it('ueberspringt undefined-Schichten und undefined-Werte', () => {
    const withUndefined = { a: undefined, b: 2 } as unknown as JsonObject;
    expect(deepMerge({ a: 1 }, undefined, withUndefined)).toEqual({ a: 1, b: 2 });
  });

  it('liefert {} ohne Schichten', () => {
    expect(deepMerge()).toEqual({});
  });

  it('veraendert die Eingaben nicht und teilt keine Referenzen', () => {
    const base: JsonObject = { a: { b: [1] } };
    const over: JsonObject = { c: { d: 1 } };
    const merged = deepMerge(base, over);
    (merged['a'] as JsonObject)['x'] = 1;
    (merged['c'] as JsonObject)['y'] = 1;
    expect(base).toEqual({ a: { b: [1] } });
    expect(over).toEqual({ c: { d: 1 } });
  });

  it('ist gegen Prototype Pollution gehaertet', () => {
    const malicious = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":{"x":1},"safe":1}',
    ) as JsonObject;
    const merged = deepMerge({ a: 1 }, malicious);
    expect(merged).toEqual({ a: 1, safe: 1 });
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
});
