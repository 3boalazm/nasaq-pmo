/**
 * A small in-memory Firestore for tests: documents by path, subcollections,
 * auto ids, and transactions whose writes land together or not at all.
 *
 * It refuses what Firestore refuses and a plain object would take: undefined
 * anywhere, an array directly inside an array, more than 500 writes in one
 * transaction, and a read after a write inside a transaction. Transactions run
 * one at a time, as contended ones end up doing.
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

type Write = { op: 'set' | 'update' | 'create' | 'delete'; path: string; data?: Record<string, unknown>; merge?: boolean };

export const MAX_TRANSACTION_WRITES = 500;

function check(value: unknown, where: string, inArray: boolean) {
  if (value === undefined) throw new Error(`INVALID_ARGUMENT: undefined at ${where}`);
  if (Array.isArray(value)) {
    if (inArray) throw new Error(`INVALID_ARGUMENT: an array directly inside an array at ${where}`);
    value.forEach((v, i) => check(v, `${where}[${i}]`, true));
  } else if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    Object.entries(value).forEach(([k, v]) => check(v, `${where}.${k}`, false));
  }
}

export function memDb(seed: Record<string, Record<string, unknown>> = {}): MemDb {
  const docs = new Map<string, Record<string, unknown>>();
  Object.entries(seed).forEach(([k, v]) => { check(v, k, false); docs.set(k, { ...v }); });
  const writes: string[] = [];
  let auto = 0;
  let queue: Promise<unknown> = Promise.resolve();

  const verify = (w: Write) => {
    if (w.data) check(w.data, w.path, false);
    if (w.op === 'create' && docs.has(w.path)) throw new Error(`ALREADY_EXISTS: ${w.path}`);
    if (w.op === 'update' && !docs.has(w.path)) throw new Error(`NOT_FOUND: ${w.path}`);
  };

  const apply = (w: Write) => {
    verify(w);
    if (w.op === 'delete') docs.delete(w.path);
    else {
      const merged = w.op === 'update' || (w.op === 'set' && w.merge);
      docs.set(w.path, merged ? { ...(docs.get(w.path) || {}), ...w.data } : { ...w.data });
    }
    writes.push(`${w.op} ${w.path}`);
  };

  const snap = (path: string, fields?: string[]) => {
    const data = docs.get(path);
    const read = () => (data === undefined ? undefined
      : fields ? Object.fromEntries(Object.entries(data).filter(([k]) => fields.includes(k))) : { ...data });
    return { exists: data !== undefined, id: path.split('/').pop()!, data: read, ref: docRef(path) };
  };

  function docRef(path: string): any {
    return {
      path,
      id: path.split('/').pop(),
      get: async () => snap(path),
      set: async (data: Record<string, unknown>, opts?: { merge?: boolean }) => apply({ op: 'set', path, data, merge: opts?.merge }),
      update: async (data: Record<string, unknown>) => apply({ op: 'update', path, data }),
      create: async (data: Record<string, unknown>) => apply({ op: 'create', path, data }),
      delete: async () => apply({ op: 'delete', path }),
      collection: (name: string) => collectionRef(`${path}/${name}`),
    };
  }

  function collectionRef(path: string): any {
    const inside = () => Array.from(docs.keys()).filter(k => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/'));
    const query = (filters: [string, unknown][], fields?: string[]): any => ({
      where: (field: string, _op: string, value: unknown) => query([...filters, [field, value]], fields),
      select: (...names: string[]) => query(filters, names),
      get: async () => ({ docs: inside().filter(k => filters.every(([f, v]) => docs.get(k)?.[f] === v)).map(k => snap(k, fields)) }),
    });
    return {
      path,
      doc: (id?: string) => docRef(`${path}/${id ?? `auto-${++auto}`}`),
      ...query([]),
    };
  }

  async function transact<T>(fn: (tx: any) => Promise<T>): Promise<T> {
    const pending: Write[] = [];
    const tx = {
      get: async (target: { path?: string; get(): Promise<unknown> }) => {
        if (pending.length) throw new Error('INVALID_ARGUMENT: all reads must come before all writes in a transaction');
        return target.get();
      },
      set: (ref: { path: string }, data: Record<string, unknown>, opts?: { merge?: boolean }) => { pending.push({ op: 'set', path: ref.path, data, merge: opts?.merge }); },
      update: (ref: { path: string }, data: Record<string, unknown>) => { pending.push({ op: 'update', path: ref.path, data }); },
      create: (ref: { path: string }, data: Record<string, unknown>) => { pending.push({ op: 'create', path: ref.path, data }); },
      delete: (ref: { path: string }) => { pending.push({ op: 'delete', path: ref.path }); },
    };
    const result = await fn(tx);
    if (pending.length > MAX_TRANSACTION_WRITES) throw new Error(`INVALID_ARGUMENT: ${pending.length} writes in one transaction`);
    pending.forEach(verify);                              // all or nothing: every write can land before any does
    pending.forEach(apply);
    return result;
  }

  const db = {
    doc: (path: string) => docRef(path),
    collection: (path: string) => collectionRef(path),
    runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      const run = queue.then(() => transact(fn));
      queue = run.catch(() => undefined);
      return run;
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
