import { describe, expect, it } from 'vitest';
import { canonicalJson, sha256Of } from '@/lib/optimization/canonical';

describe('canonical JSON', () => {
  it('sorts keys at every level and writes no whitespace', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: null, y: true }], c: 'x' } }))
      .toBe('{"a":{"c":"x","d":[3,{"y":true,"z":null}]},"b":1}');
  });

  it('is the same for the same data whatever order the keys were written in', () => {
    const one = { kind: 'k', n: 5, inner: { x: 1, y: [1, 2] } };
    const two = { inner: { y: [1, 2], x: 1 }, n: 5, kind: 'k' };
    expect(canonicalJson(one)).toBe(canonicalJson(two));
    expect(sha256Of(one)).toBe(sha256Of(two));
  });

  it('keeps array order: arrays are ordered by the builder, not here', () => {
    expect(canonicalJson([2, 1])).toBe('[2,1]');
    expect(sha256Of({ a: [1, 2] })).not.toBe(sha256Of({ a: [2, 1] }));
  });

  it('changes when any value changes', () => {
    expect(sha256Of({ cost_minor: 435000000 })).not.toBe(sha256Of({ cost_minor: 434999999 }));
  });

  it('writes text as UTF-8, unescaped', () => {
    expect(canonicalJson({ ref: 'مشروع-١', q: 'a"b\\c\n' })).toBe('{"q":"a\\"b\\\\c\\n","ref":"مشروع-١"}');
  });

  it('writes large integers in full', () => {
    expect(canonicalJson({ n: 9007199254740991 })).toBe('{"n":9007199254740991}');
    expect(canonicalJson({ n: 9999999900000 })).toBe('{"n":9999999900000}');
  });

  it.each([0.5, 4.35, NaN, Infinity, 9007199254740992, -0.1])('refuses the number %p', (n) => {
    expect(() => canonicalJson({ n })).toThrow(/integer/);
  });

  it('writes negative zero as zero', () => {
    expect(canonicalJson({ n: -0 })).toBe('{"n":0}');
  });

  it.each([
    ['undefined', { a: undefined }],
    ['a function', { a: () => 1 }],
    ['a date', { a: new Date(0) }],
    ['a bigint', { a: BigInt(1) }],
    ['a map', { a: new Map() }],
  ])('refuses %s', (_name, value) => {
    expect(() => canonicalJson(value)).toThrow();
  });

  it('hashes to sha256:<64 hex>', () => {
    expect(sha256Of({})).toBe('sha256:44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a');
    expect(sha256Of({ a: 1 })).toMatch(/^sha256:[0-9a-f]{64}$/);
  });
});
