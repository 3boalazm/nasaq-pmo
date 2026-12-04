/**
 * A Firestore that can only be read, for tests.
 *
 * It answers the two reads the optimization routes make — one user document,
 * one organization's projects — and records them. It has no set, update, add,
 * delete, batch or transaction at all: code that tries to write fails loudly.
 */
import type { Firestore } from 'firebase-admin/firestore';

export interface FakeDb {
  db: Firestore;
  /** every read, in order: 'doc users/u1', 'collection organizations/org-1/projects select status,ref,…' */
  reads: string[];
}

export function fakeDb(data: {
  users?: Record<string, Record<string, unknown>>;
  /** organization id -> project id -> the stored document */
  projects?: Record<string, Record<string, Record<string, unknown>>>;
}): FakeDb {
  const reads: string[] = [];
  const projectsOf = (path: string) => {
    const m = /^organizations\/([^/]+)\/projects$/.exec(path);
    return m ? data.projects?.[m[1]] ?? {} : null;
  };
  const db = {
    collection(path: string) {
      return {
        doc(id: string) {
          return {
            async get() {
              reads.push(`doc ${path}/${id}`);
              const found = path === 'users' ? data.users?.[id] : undefined;
              return { exists: found !== undefined, data: () => found };
            },
          };
        },
        select(...fields: string[]) {
          return {
            async get() {
              reads.push(`collection ${path} select ${fields.join(',')}`);
              const docs = projectsOf(path);
              if (docs === null) throw new Error(`unexpected collection ${path}`);
              return {
                docs: Object.keys(docs).map(id => ({
                  id,
                  // Firestore returns only the selected fields
                  data: () => Object.fromEntries(Object.entries(docs[id]).filter(([k]) => fields.includes(k))),
                })),
              };
            },
          };
        },
      };
    },
  };
  return { db: db as unknown as Firestore, reads };
}
