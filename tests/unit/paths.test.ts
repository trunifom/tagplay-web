import { describe, expect, it } from 'vitest';
import {
  cloneJson,
  deleteAtPath,
  flattenLeaves,
  getAtPath,
  jsonEqual,
  pickKeys,
  setAtPath,
} from '../../src/domain/config/paths';
import type { JsonObject } from '../../src/domain/json';
import { isJsonObject } from '../../src/domain/json';

describe('getAtPath', () => {
  const obj: JsonObject = { a: { b: { c: 1 } }, n: null, list: [1, 2] };
  it('liest verschachtelte Werte', () => {
    expect(getAtPath(obj, 'a.b.c')).toBe(1);
    expect(getAtPath(obj, 'a.b')).toEqual({ c: 1 });
    expect(getAtPath(obj, 'n')).toBeNull();
  });
  it('liefert undefined fuer fehlende Pfade und Nicht-Objekte', () => {
    expect(getAtPath(obj, 'a.x')).toBeUndefined();
    expect(getAtPath(obj, 'a.b.c.d')).toBeUndefined();
    expect(getAtPath(obj, 'list.0')).toBeUndefined();
  });
  it('folgt keiner Prototype-Kette', () => {
    expect(getAtPath(obj, 'toString')).toBeUndefined();
    expect(getAtPath(obj, '__proto__')).toBeUndefined();
  });
});

describe('setAtPath', () => {
  it('legt Zwischenobjekte an', () => {
    const o: JsonObject = {};
    expect(setAtPath(o, 'a.b.c', 5)).toBe(true);
    expect(o).toEqual({ a: { b: { c: 5 } } });
  });
  it('ueberschreibt bestehende Blaetter', () => {
    const o: JsonObject = { a: { b: 1 } };
    expect(setAtPath(o, 'a.b', 2)).toBe(true);
    expect(o).toEqual({ a: { b: 2 } });
  });
  it('verweigert gefaehrliche Schluessel', () => {
    const o: JsonObject = {};
    expect(setAtPath(o, '__proto__.polluted', true)).toBe(false);
    expect(setAtPath(o, 'a.constructor', 1)).toBe(false);
    expect(setAtPath(o, 'prototype', 1)).toBe(false);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
  it('verweigert Pfade durch Nicht-Objekte', () => {
    const o: JsonObject = { a: 1 };
    expect(setAtPath(o, 'a.b', 2)).toBe(false);
    expect(o).toEqual({ a: 1 });
  });
});

describe('deleteAtPath', () => {
  it('entfernt Blaetter und raeumt leere Eltern auf', () => {
    const o: JsonObject = { a: { b: { c: 1 } }, keep: 1 };
    expect(deleteAtPath(o, 'a.b.c')).toBe(true);
    expect(o).toEqual({ keep: 1 });
  });
  it('behaelt Eltern mit weiteren Kindern', () => {
    const o: JsonObject = { a: { b: 1, c: 2 } };
    expect(deleteAtPath(o, 'a.b')).toBe(true);
    expect(o).toEqual({ a: { c: 2 } });
  });
  it('entfernt ganze Teilbaeume', () => {
    const o: JsonObject = { a: { b: 1, c: 2 } };
    expect(deleteAtPath(o, 'a')).toBe(true);
    expect(o).toEqual({});
  });
  it('meldet false bei fehlenden Pfaden', () => {
    const o: JsonObject = { a: { b: 1 } };
    expect(deleteAtPath(o, 'x')).toBe(false);
    expect(deleteAtPath(o, 'a.x')).toBe(false);
    expect(deleteAtPath(o, 'a.b.c')).toBe(false);
  });
});

describe('flattenLeaves', () => {
  it('liefert Blattpfade, Arrays gelten als Blaetter', () => {
    expect(flattenLeaves({ a: { b: 1, c: [1, 2] }, d: null })).toEqual([
      ['a.b', 1],
      ['a.c', [1, 2]],
      ['d', null],
    ]);
  });
  it('ignoriert leere Objekte', () => {
    expect(flattenLeaves({ a: {} })).toEqual([]);
  });
});

describe('jsonEqual', () => {
  it('vergleicht strukturell', () => {
    expect(jsonEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(jsonEqual(1, 1)).toBe(true);
    expect(jsonEqual(null, null)).toBe(true);
  });
  it('erkennt Unterschiede', () => {
    expect(jsonEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(jsonEqual({ a: 1 }, { b: 1 })).toBe(false);
    expect(jsonEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(jsonEqual([1, 2], [1])).toBe(false);
    expect(jsonEqual([1], { 0: 1 })).toBe(false);
    expect(jsonEqual({ a: 1 }, [1])).toBe(false);
    expect(jsonEqual(1, '1')).toBe(false);
    expect(jsonEqual(null, {})).toBe(false);
    expect(jsonEqual([1, 2], [1, 3])).toBe(false);
  });
});

describe('cloneJson', () => {
  it('erzeugt tiefe Kopien', () => {
    const src: JsonObject = { a: { b: [1, { c: 2 }] } };
    const copy = cloneJson(src);
    expect(copy).toEqual(src);
    expect(copy).not.toBe(src);
    expect(getAtPath(copy as JsonObject, 'a')).not.toBe(src['a']);
  });
  it('laesst Primitive unveraendert', () => {
    expect(cloneJson(3)).toBe(3);
    expect(cloneJson(null)).toBeNull();
  });
  it('ueberspringt gefaehrliche Schluessel', () => {
    const parsed = JSON.parse('{"__proto__":{"x":1},"ok":1}') as JsonObject;
    const copy = cloneJson(parsed);
    expect(isJsonObject(copy) && Object.keys(copy)).toEqual(['ok']);
  });
});

describe('pickKeys', () => {
  it('copies only the requested top-level keys (deeply)', () => {
    const source: JsonObject = { ui: { mode: 'simple' }, pwa: { a: 1 }, nfc: { debounceMs: 1 } };
    const picked = pickKeys(source, ['ui', 'nfc', 'missing']);
    expect(picked).toEqual({ ui: { mode: 'simple' }, nfc: { debounceMs: 1 } });
    (picked['ui'] as JsonObject)['mode'] = 'advanced';
    expect(source['ui']).toEqual({ mode: 'simple' });
  });

  it('ignores inherited keys', () => {
    expect(pickKeys({}, ['toString'])).toEqual({});
  });
});
