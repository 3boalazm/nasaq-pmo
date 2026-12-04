/**
 * Canonical JSON and its hash — server only (node:crypto).
 *
 * The same data must always give the same bytes, here and in the engine, which
 * recomputes the hash on receipt (Python: json.dumps(sort_keys=True,
 * separators=(",", ":"), ensure_ascii=False), UTF-8). So: object keys sorted at
 * every level, no whitespace, text written unescaped, integers only.
 *
 * Arrays keep the order they are given. Putting them in a defined order is the
 * snapshot builder's job (snapshot.ts).
 *
 * Keys are compared by UTF-16 code unit, Python compares by code point. The two
 * agree for every key the contracts use (ASCII); a key outside the Basic
 * Multilingual Plane is refused rather than risk a different order.
 */
import { createHash } from 'node:crypto';

function write(value: unknown, path: string): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new TypeError(`canonical JSON: ${path} is not a safe integer`);
    return String(value === 0 ? 0 : value);
  }
  if (Array.isArray(value)) return `[${value.map((v, i) => write(v, `${path}[${i}]`)).join(',')}]`;
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${keys.map((k) => {
      if (/[\ud800-\udfff]/.test(k)) throw new TypeError(`canonical JSON: key ${JSON.stringify(k)} at ${path} is not supported`);
      return `${JSON.stringify(k)}:${write(obj[k], `${path}.${k}`)}`;
    }).join(',')}}`;
  }
  throw new TypeError(`canonical JSON: ${path} holds a ${value === undefined ? 'undefined' : typeof value} value`);
}

/** The canonical text of a JSON value. Throws on anything that is not plain, integer-only JSON. */
export function canonicalJson(value: unknown): string {
  return write(value, '$');
}

/** "sha256:" + hex of the canonical text, as UTF-8. */
export function sha256Of(value: unknown): string {
  return `sha256:${createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex')}`;
}
