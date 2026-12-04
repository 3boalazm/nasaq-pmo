/**
 * A small in-memory Firestore for tests: documents by path, subcollections,
 * auto ids, and transactions whose writes land together or not at all.
 *
 * It keeps a log of every write, so a test can say exactly what an event
 * changed — or that it changed nothing.
 */
import type { Firestore } from 'firebase-admin/firestore';

export interface MemDb {
  db: Firestore;
  /** path -> document */
  docs: Map<string, Record<string, unknown>>;
  /** every write, in order: 'set optimizationRuns/r1', 'create optimizationRuns/r1/audit/auto-3', … */
  writes: string[];
  get(path: string): Record<string, unknown> | undefined;
  /** the documents directly inside a collection, in insertion order */
  list(collection: string): Record<string, unknown>[];
  /** paths that were written, without the run's own event markers and audit trail */
  writtenOutside(prefix: string): string[];
}

type Write = { op: 'set' | 'update' | 'create'; path: string; data: Record<string, unknown>; merge?: boolean };

export function memDb(seed: Record<string, Record<string, unknown>> = {}): MemDb {
  const docs = new Map<string, Record<string, unknown>>(Object.entries(seed).map(([k, v]) => [k, { ...v }]));
  const writes: string[] = [];
  let auto = 0;

  const apply = (w: Write) => {
    if (w.op === 'create' && docs.has(w.path)) throw new Error(`ALREADY_EXISTS: ${w.path}`);
    if (w.op === 'update' && !docs.has(w.path)) throw new Error(`NOT_FOUND: ${w.path}`);
    const merged = w.op === 'update' || (w.op === 'set' && w.merge);
    docs.set(w.path, merged ? { ...(docs.get(w.path) || {}), ...w.data } : { ...w.data });
    writes.push(`${w.op} ${w.path}`);
  };

  const snap = (path: string) => {
    const data = docs.get(path);
    return { exists: data !== undefined, id: path.split('/').pop()!, data: () => (data ? { ...data } : undefined), ref: docRef(path) };
  };

  function docRef(path: string): any {
    return {
      path,
      id: path.split('/').pop(),
      get: async () => snap(path),
      set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => apply({ op: 'set', path, data, merge: opts?.merge }),
      update: async (data: Record<string, unknown>) => apply({ op: 'update', path, data }),
      create: async (data: Record<string, unknown>) => apply({ op: 'create', path, data }),
      collection: (name: string) => collectionRef(`${path}/${name}`),
    };
  }

  function collectionRef(path: string): any {
    const inside = () => Array.from(docs.keys()).filter(k => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/'));
    const query = (filters: [string, unknown][]): any => ({
      where: (field: string, _op: string, value: unknown) => query([...filters, [field, value]]),
      get: async () => ({ docs: inside().filter(k => filters.every(([f, v]) => docs.get(k)?.[f] === v)).map(snap) }),
    });
    return {
      path,
      doc: (id?: string) => docRef(`${path}/${id ?? `auto-${++auto}`}`),
      where: (field: string, _op: string, value: unknown) => query([[field, value]]),
      get: async () => ({ docs: inside().map(snap) }),
    };
  }

  const db = {
    doc: (path: string) => docRef(path),
    collection: (path: string) => collectionRef(path),
    async runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      const pending: Write[] = [];
      const tx = {
        get: async (ref: { path: string }) => snap(ref.path),
        set: (ref: { path: string }, data: Record<string, unknown>, opts?: { merge?: boolean }) => { pending.push({ op: 'set', path: ref.path, data, merge: opts?.merge }); },
        update: (ref: { path: string }, data: Record<string, unknown>) => { pending.push({ op: 'update', path: ref.path, data }); },
        create: (ref: { path: string }, data: Record<string, unknown>) => { pending.push({ op: 'create', path: ref.path, data }); },
      };
      const result = await fn(tx);
      // All or nothing: check every write can land before any does.
      pending.forEach((w) => {
        if (w.op === 'create' && docs.has(w.path)) throw new Error(`ALREADY_EXISTS: ${w.path}`);
        if (w.op === 'update' && !docs.has(w.path)) throw new Error(`NOT_FOUND: ${w.path}`);
      });
      pending.forEach(apply);
      return result;
    },
  };

  return {
    db: db as unknown as Firestore,
    docs,
    writes,
    get: path => docs.get(path),
    list: collection => Array.from(docs.keys())
      .filter(k => k.startsWith(`${collection}/`) && !k.slice(collection.length + 1).includes('/')).map(k => docs.get(k)!),
    writtenOutside: prefix => writes.map(w => w.split(' ')[1]).filter(p => !p.startsWith(prefix)),
  };
}
